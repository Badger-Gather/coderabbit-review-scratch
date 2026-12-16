-- 059_why_recording_removed -- NO ACTION ASKS WHY. 14 November 2026.
--
-- Nicholas's direction of 14 November 2026: a reason prompt that gates an action is an
-- unnecessary step, and Connect does not record why. This migration removes the stored
-- why values that existed only to hold a prompt's answer, and the database half of the
-- requirement that collected them:
--
--   hiring_cycle_change       no longer refuses a cycle change with no reason (the check
--                             migration 042 introduced and 047 kept). The function's other
--                             validations are unchanged, word for word.
--   hiring_settings_save      drops its fifth parameter, `reason`, which no version of the
--                             body ever read. The old five-argument form is dropped first,
--                             so no overload survives.
--   hiring_lifecycle_change   the attendance write no longer names a reason.
--   hiring_cycle_history      the `reason` column is dropped: the cycle history keeps kind,
--   hiring_lifecycle_history  target, version, who and when. The lifecycle history's column
--                             goes the same way, and so does the attendance record's.
--   vol_credits               the `reason` column is dropped: a hand-added entry keeps
--                             what, when, and who added or voided it. `void_reason` stays:
--                             it also holds the account merge's own note when a duplicate
--                             entry is voided by a merge, which is system text, not an answer.
--
-- The actions that fed these columns changed in the same pass (netlify/actions/hiring.mjs,
-- publicsite.mjs, volunteer.mjs; netlify/lib/hiring.mjs). Nothing here touches who/when
-- audit logging: the edits log, vol_audit and both history tables keep actor and time.
--
-- Rollback: netlify/database/rollbacks/059_why_recording_removed.sql. It restores the
-- columns empty (the values dropped here are not recoverable) and the functions as
-- migrations 043 and 047 left them. Run it only together with reverting the code.

DROP FUNCTION IF EXISTS hiring_settings_save(TEXT,INTEGER,JSONB,TEXT,TEXT);

CREATE OR REPLACE FUNCTION hiring_settings_save(cycle TEXT,expected INTEGER,value JSONB,actor TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE old hiring_lifecycle_settings%ROWTYPE; activation TIMESTAMPTZ;
BEGIN
  PERFORM id FROM hiring_cycles WHERE id=cycle FOR UPDATE;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  SELECT * INTO old FROM hiring_lifecycle_settings WHERE cycle_id=cycle FOR UPDATE;
  IF COALESCE(old.version,0)<>expected THEN RETURN FALSE; END IF;
  activation := CASE WHEN COALESCE((value->>'enabled')::boolean,FALSE)
    THEN CASE WHEN COALESCE((old.settings->>'enabled')::boolean,FALSE) THEN old.enabled_since ELSE clock_timestamp() END ELSE NULL END;
  INSERT INTO hiring_lifecycle_settings(cycle_id,version,settings,enabled_since,updated_by)
   VALUES(cycle,expected+1,value,activation,actor)
   ON CONFLICT(cycle_id) DO UPDATE SET version=EXCLUDED.version,settings=EXCLUDED.settings,
    enabled_since=EXCLUDED.enabled_since,updated_by=actor,updated_at=clock_timestamp();
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION hiring_cycle_change(op TEXT,data JSONB,actor TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE state_version INTEGER; next_version INTEGER; at_time TIMESTAMPTZ; cycle TEXT;
        label_text TEXT; old_data JSONB; new_data JSONB; row_data public_form_submissions%ROWTYPE;
        forms TEXT[]; each_form TEXT; window_id TEXT; form_text TEXT; owner_text TEXT;
BEGIN
  cycle := NULLIF(COALESCE(data->>'cycleId',''),'');
  IF op='assign' THEN
    PERFORM id FROM hiring_cycle_state WHERE id=TRUE FOR UPDATE;
    SELECT * INTO row_data FROM public_form_submissions WHERE ref=data->>'ref' FOR UPDATE;
    IF NOT FOUND OR row_data.form NOT IN ('staff-application','volunteer-application','recommendation-letter') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','missing');
    END IF;
    IF row_data.updated_at::text IS DISTINCT FROM data->>'stamp' THEN RETURN jsonb_build_object('ok',FALSE,'problem','answer-stale'); END IF;
    IF cycle IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hiring_cycles WHERE id=cycle) THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
    old_data := jsonb_build_object('cycleId',COALESCE(row_data.cycle_id,''));
    BEGIN
      UPDATE public_form_submissions SET cycle_id=cycle,cycle_source='manual',updated_at=clock_timestamp() WHERE ref=row_data.ref;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN RETURN jsonb_build_object('ok',FALSE,'problem','linked'); END;
    SELECT version INTO state_version FROM hiring_cycle_state WHERE id=TRUE;
    RETURN jsonb_build_object('ok',TRUE,'target',row_data.ref,'version',state_version,'previous',old_data,
      'next',jsonb_build_object('cycleId',COALESCE(cycle,'')));
  END IF;
  SELECT version INTO state_version FROM hiring_cycle_state WHERE id=TRUE FOR UPDATE;
  IF state_version IS DISTINCT FROM (data->>'expectedVersion')::integer THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
  next_version := state_version+1;
  at_time := clock_timestamp();
  IF op='save' THEN
    label_text := trim(COALESCE(data->>'label',''));
    IF length(label_text)=0 OR length(label_text)>120 OR cycle IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','label'); END IF;
    SELECT jsonb_build_object('label',label) INTO old_data FROM hiring_cycles WHERE id=cycle;
    IF COALESCE((data->>'create')::boolean,FALSE) THEN
      IF old_data IS NOT NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
      INSERT INTO hiring_cycles(id,label,created_at,created_by,updated_at,updated_by) VALUES(cycle,label_text,at_time,actor,at_time,actor);
    ELSE
      IF old_data IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
      UPDATE hiring_cycles SET label=label_text,updated_at=at_time,updated_by=actor WHERE id=cycle;
    END IF;
    new_data := jsonb_build_object('label',label_text);
  ELSIF op='activate' THEN
    IF COALESCE((data->>'createCycle')::boolean,FALSE) THEN
      label_text := trim(COALESCE(data->>'label',''));
      IF length(label_text)=0 OR length(label_text)>120 OR cycle IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','label'); END IF;
    END IF;
    IF cycle IS NOT NULL AND NOT COALESCE((data->>'createCycle')::boolean,FALSE) AND NOT EXISTS(SELECT 1 FROM hiring_cycles WHERE id=cycle) THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
    SELECT array_agg(DISTINCT value ORDER BY value) INTO forms FROM jsonb_array_elements_text(data->'forms');
    IF COALESCE(cardinality(forms),0)=0 OR NOT forms <@ ARRAY['staff-application','volunteer-application','recommendation-letter']::text[] THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','forms');
    END IF;
    IF COALESCE((data->>'createCycle')::boolean,FALSE) THEN
      INSERT INTO hiring_cycles(id,label,created_at,created_by,updated_at,updated_by) VALUES(cycle,label_text,at_time,actor,at_time,actor);
    END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('cycleId',cycle_id,'form',form,'startsAt',starts_at)),'[]'::jsonb)
      INTO old_data FROM hiring_intake_windows WHERE form=ANY(forms) AND ends_at IS NULL;
    UPDATE hiring_intake_windows SET ends_at=at_time WHERE form=ANY(forms) AND ends_at IS NULL;
    IF cycle IS NOT NULL THEN
      FOREACH each_form IN ARRAY forms LOOP
        window_id := (data->>'windowId') || '-' || each_form;
        INSERT INTO hiring_intake_windows(id,cycle_id,form,starts_at) VALUES(window_id,cycle,each_form,at_time);
      END LOOP;
    END IF;
    new_data := jsonb_build_object('cycleId',COALESCE(cycle,''),'forms',to_jsonb(forms),'startsAt',at_time);
  ELSIF op='default' THEN
    form_text := COALESCE(data->>'form','');
    IF form_text NOT IN ('staff-application','volunteer-application','recommendation-letter') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','form');
    END IF;
    owner_text := trim(lower(COALESCE(data->>'owner','')));
    IF length(owner_text)>320 THEN RETURN jsonb_build_object('ok',FALSE,'problem','owner'); END IF;
    SELECT jsonb_build_object('form',form,'owner',owner) INTO old_data FROM hiring_form_defaults WHERE form=form_text;
    old_data := COALESCE(old_data,jsonb_build_object('form',form_text,'owner',''));
    INSERT INTO hiring_form_defaults(form,owner,updated_at,updated_by) VALUES(form_text,owner_text,at_time,actor)
      ON CONFLICT(form) DO UPDATE SET owner=EXCLUDED.owner,updated_at=at_time,updated_by=actor;
    cycle := form_text;
    new_data := jsonb_build_object('form',form_text,'owner',owner_text);
  ELSE RETURN jsonb_build_object('ok',FALSE,'problem','operation');
  END IF;
  UPDATE hiring_cycle_state SET version=next_version,updated_at=at_time WHERE id=TRUE;
  RETURN jsonb_build_object('ok',TRUE,'target',COALESCE(cycle,'hiring'),'version',next_version,
    'previous',COALESCE(old_data,'{}'::jsonb),'next',new_data);
END;
$$;

CREATE OR REPLACE FUNCTION hiring_lifecycle_change(op TEXT,data JSONB,actor TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE app public_form_submissions%ROWTYPE; st hiring_application_state%ROWTYPE;
 cfg hiring_lifecycle_settings%ROWTYPE; mail_id TEXT; mail_kind TEXT; mail_state TEXT;
 ev TEXT; was JSONB; next_revision INTEGER; intended TEXT; payload JSONB; queued_count INTEGER:=0; invites JSONB;
BEGIN
  SELECT * INTO app FROM public_form_submissions WHERE ref=data->>'ref' FOR UPDATE;
  IF NOT FOUND OR app.form NOT IN ('staff-application','volunteer-application') THEN
    RETURN jsonb_build_object('ok',FALSE,'problem','missing');
  END IF;
  IF app.cycle_id IS DISTINCT FROM NULLIF(data->>'cycleId','') THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
  SELECT * INTO cfg FROM hiring_lifecycle_settings WHERE cycle_id=app.cycle_id FOR SHARE;
  IF COALESCE(cfg.version,0)<>COALESCE((data->>'settingsVersion')::integer,0) THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
  IF op IN ('receipt','access') THEN
    IF NOT COALESCE((cfg.settings->>'enabled')::boolean,FALSE) OR
      (op='receipt' AND (cfg.enabled_since IS NULL OR app.received_at<cfg.enabled_since)) THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','held');
    END IF;
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(app.files) f WHERE NOT EXISTS
      (SELECT 1 FROM public_form_files p WHERE p.ref=app.ref AND p.file_id=f->>'fileId')) THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','files');
    END IF;
    IF op='access' AND (SELECT count(*) FROM mail_outbox WHERE ref_hiring=app.ref AND kind='hir_access' AND created_at>NOW()-interval '1 day')>=8 THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','held');
    END IF;
  END IF;
  INSERT INTO hiring_application_state(ref) VALUES(app.ref) ON CONFLICT DO NOTHING;
  SELECT * INTO st FROM hiring_application_state WHERE ref=app.ref FOR UPDATE;
  was := jsonb_build_object('decision',st.decision,'trainingEventId',st.training_event_id,'revision',st.revision);
  next_revision := st.revision+1;
  IF op IN ('decision','training','attendance','revoke','bind','recover') AND st.revision<>COALESCE((data->>'expectedRevision')::integer,-1) THEN
    RETURN jsonb_build_object('ok',FALSE,'problem','stale');
  END IF;
  IF op='decision' THEN
    intended:=data->>'decision';
    IF intended NOT IN ('accepted','rejected') THEN RETURN jsonb_build_object('ok',FALSE,'problem','decision'); END IF;
    IF st.decision=intended THEN RETURN jsonb_build_object('ok',TRUE,'already',TRUE,'revision',st.revision); END IF;
    IF intended='rejected' THEN
      IF st.finishing_invite_id IS NOT NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','finishing'); END IF;
      PERFORM id FROM account_invites WHERE source_ref=app.ref AND state IN ('sent','held') ORDER BY id FOR UPDATE;
      IF EXISTS(SELECT 1 FROM account_invites WHERE source_ref=app.ref AND state IN ('sent','held') AND tier<>'member' AND created_by<>actor)
       AND NOT EXISTS(SELECT 1 FROM people WHERE username=actor AND tier='super' AND active=TRUE) THEN
        RETURN jsonb_build_object('ok',FALSE,'problem','invite-permission');
      END IF;
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'state',state,'links',links,'expiresAt',expires_at::text,'tier',tier,'createdBy',created_by) ORDER BY id),'[]'::jsonb)
       INTO invites FROM account_invites WHERE source_ref=app.ref AND state IN ('sent','held');
      IF invites IS DISTINCT FROM data->'inviteSnapshot' THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
      UPDATE account_invites SET state='cancelled',cancelled_at=clock_timestamp(),cancelled_by=actor,closed_at=clock_timestamp()
       WHERE source_ref=app.ref AND state IN ('sent','held');
      UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='application rejected'
       WHERE ref_invite IN (SELECT id FROM account_invites WHERE source_ref=app.ref AND state='cancelled') AND kind IN ('inv_invite','inv_remind') AND state IN ('pending','approved','failed');
    END IF;
    UPDATE hiring_application_state SET decision=intended,decision_revision=next_revision,decided_by=actor,decided_at=clock_timestamp(),revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
  ELSIF op IN ('training','attendance') THEN
    ev:=data->>'eventId';
    IF ev IS NULL OR ev='' OR NOT EXISTS(SELECT 1 FROM events e WHERE e.id=ev AND COALESCE(e.data->>'status','published')<>'withdrawn') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','event');
    END IF;
    IF op='attendance' THEN
      IF ev IS DISTINCT FROM COALESCE(st.training_event_id,cfg.settings->>'trainingEventId') THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
      INSERT INTO hiring_training_attendance(ref,event_id,completed,confirmed_by)
       VALUES(app.ref,ev,(data->>'completed')::boolean,actor)
       ON CONFLICT(ref,event_id) DO UPDATE SET completed=EXCLUDED.completed,confirmed_by=actor,confirmed_at=clock_timestamp();
    END IF;
    UPDATE hiring_application_state SET training_event_id=ev,revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
  ELSIF op='revoke' THEN
    UPDATE hiring_application_state SET token_revoked_at=clock_timestamp(),revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
    UPDATE hiring_applicant_sessions SET revoked_at=clock_timestamp() WHERE ref=app.ref AND revoked_at IS NULL;
    UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='' WHERE ref_hiring=app.ref AND kind IN ('hir_receipt','hir_access') AND state IN ('pending','approved','failed');
  ELSIF op='bind' THEN
    IF st.decision<>'accepted' OR NOT EXISTS(SELECT 1 FROM people WHERE username=data->>'username' AND active=TRUE) THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','account');
    END IF;
    UPDATE hiring_application_state SET account_username=data->>'username',revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
  ELSIF op='recover' THEN
    IF st.finishing_invite_id IS DISTINCT FROM data->>'inviteId' OR NOT EXISTS(
      SELECT 1 FROM account_invites WHERE id=st.finishing_invite_id AND state IN ('cancelled','expired','completed')) THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','finishing');
    END IF;
    UPDATE hiring_application_state SET finishing_invite_id=NULL,finish_reservation_hash=NULL,revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
  ELSIF op='event' THEN
    IF st.decision<>'accepted' OR data->>'eventId' IS DISTINCT FROM COALESCE(st.training_event_id,cfg.settings->>'trainingEventId') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','stale');
    END IF;
  ELSIF op NOT IN ('receipt','access') THEN RETURN jsonb_build_object('ok',FALSE,'problem','operation');
  END IF;
  FOR payload IN SELECT value FROM jsonb_array_elements(COALESCE(data->'mails',CASE WHEN data ? 'mail' THEN jsonb_build_array(data->'mail') ELSE '[]'::jsonb END)) LOOP
    mail_kind:=payload->>'kind'; mail_state:=payload->>'state';
    IF mail_kind NOT IN ('hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind') OR mail_state NOT IN ('pending','approved') OR
      lower(payload->>'to') IS DISTINCT FROM lower(app.answers->>'email') THEN RAISE EXCEPTION 'hiring.mail-shape'; END IF;
    INSERT INTO mail_outbox(id,kind,username,to_addr,state,subject,html,body,reply_to,from_name,created_by,approved_by,approved_at,send_after,dedupe_key,ref_hiring,meta)
     VALUES(payload->>'id',mail_kind,payload->>'actor',payload->>'to',mail_state,
      payload->>'subject',payload->>'html',payload->>'text','directors@badgersupports.org','Badger Supports Directors',actor,
      CASE WHEN mail_state='approved' THEN payload->>'actor' ELSE '' END,
      CASE WHEN mail_state='approved' THEN NOW() ELSE NULL END,COALESCE((payload->>'sendAfter')::timestamptz,NOW()),payload->>'dedupe',app.ref,
      COALESCE(payload->'meta','{}'::jsonb)||jsonb_build_object('cycleId',app.cycle_id))
     ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id INTO mail_id;
    IF mail_id IS NOT NULL AND op IN ('receipt','access') THEN
      UPDATE hiring_application_state SET token_hash=data->>'tokenHash',token_expires_at=(data->>'tokenExpiresAt')::timestamptz,token_used_at=NULL,token_revoked_at=NULL,updated_at=clock_timestamp() WHERE ref=app.ref;
      UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='hiring.link-replaced'
       WHERE ref_hiring=app.ref AND id<>mail_id AND kind IN ('hir_receipt','hir_access') AND state IN ('pending','approved','failed');
    END IF;
    IF mail_id IS NOT NULL THEN queued_count:=queued_count+1; END IF;
  END LOOP;
  RETURN jsonb_build_object('ok',TRUE,'revision',CASE WHEN op IN ('receipt','access','event') THEN st.revision ELSE next_revision END,'queued',queued_count,'mailState',mail_state,
   'detail',jsonb_build_object('previous',was,'revision',next_revision,'eventId',ev,'decision',intended));
END;
$$;

ALTER TABLE hiring_cycle_history DROP COLUMN IF EXISTS reason;
ALTER TABLE hiring_lifecycle_history DROP COLUMN IF EXISTS reason;
ALTER TABLE hiring_training_attendance DROP COLUMN IF EXISTS reason;
ALTER TABLE vol_credits DROP COLUMN IF EXISTS reason;
