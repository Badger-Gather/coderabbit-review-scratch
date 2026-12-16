-- 068_hiring_missed_reminder — THE MISSED-SESSION REMINDER KIND
-- (Stage 3 of the SPILL-to-Connect hiring plan, 23 November 2026: an accepted
-- applicant who does not attend their training session is reminded 1 day and
-- 4 days after it, while the step is still unfinished.)
--
-- The kind rides the mail registry like every other kind: one new kind,
-- hir_missed_remind, in the hiring family. Its words are built into
-- renderHiringMail, on the hir_access precedent — no cycle word keys. The
-- rows are queued by the sweep inside hiringClaimable and revalidated by
-- currentMail before the sender takes them, so a session since attended,
-- changed or moved ahead is never reminded about.
--
-- Two objects name the hiring kinds in full, and both are restated here:
-- the outbox constraint, in full as every kind migration does, with
-- hir_missed_remind added last; and hiring_lifecycle_change, whose mail
-- shape check would otherwise refuse the kind — migration 059's function
-- text verbatim except its one kind-list line.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind'));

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
    IF mail_kind NOT IN ('hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind','hir_missed_remind') OR mail_state NOT IN ('pending','approved') OR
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
