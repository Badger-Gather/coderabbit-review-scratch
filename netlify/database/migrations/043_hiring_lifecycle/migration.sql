-- Applicant records do not create roster accounts. Mail uses the existing transport and outbox.
CREATE TABLE IF NOT EXISTS hiring_lifecycle_settings (
  cycle_id TEXT PRIMARY KEY REFERENCES hiring_cycles(id),
  version INTEGER NOT NULL DEFAULT 1,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled_since TIMESTAMPTZ,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hiring_application_state (
  ref TEXT PRIMARY KEY REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 0,
  decision TEXT NOT NULL DEFAULT 'pending' CHECK(decision IN ('pending','accepted','rejected')),
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ,
  decision_revision INTEGER NOT NULL DEFAULT 0,
  training_event_id TEXT,
  token_hash TEXT UNIQUE,
  token_expires_at TIMESTAMPTZ,
  token_used_at TIMESTAMPTZ,
  token_revoked_at TIMESTAMPTZ,
  account_username TEXT REFERENCES people(username) ON DELETE SET NULL,
  finishing_invite_id TEXT,
  finish_reservation_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hiring_applicant_sessions (
  hash TEXT PRIMARY KEY,
  ref TEXT NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS hiring_applicant_sessions_expiry ON hiring_applicant_sessions(expires_at);
CREATE TABLE IF NOT EXISTS hiring_training_attendance (
  ref TEXT NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  completed BOOLEAN NOT NULL,
  confirmed_by TEXT NOT NULL,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  PRIMARY KEY(ref,event_id)
);
CREATE TABLE IF NOT EXISTS hiring_lifecycle_history (
  id BIGSERIAL PRIMARY KEY,
  ref TEXT NOT NULL DEFAULT '',
  cycle_id TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  actor TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL DEFAULT '',
  detail JSONB NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind'));
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS ref_hiring TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS mail_outbox_ref_hiring ON mail_outbox(ref_hiring) WHERE ref_hiring<>'';
-- The preexisting one-open rule belongs only to roster welcome/announcement mail.
DROP INDEX IF EXISTS mail_outbox_one_open_idx;
CREATE UNIQUE INDEX mail_outbox_one_open_idx ON mail_outbox(username,kind)
 WHERE state IN ('pending','approved','sending','failed') AND kind IN ('welcome','announce');

-- Locking the cycle makes first-save and subsequent settings changes one optimistic operation.
CREATE OR REPLACE FUNCTION hiring_settings_save(cycle TEXT,expected INTEGER,value JSONB,actor TEXT,reason TEXT)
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

-- One statement owns each state change and its mail intent. An existing reference is never
-- reclassified, and enabling mail cannot backfill older intake merely because it was retried.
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
      INSERT INTO hiring_training_attendance(ref,event_id,completed,confirmed_by,reason)
       VALUES(app.ref,ev,(data->>'completed')::boolean,actor,COALESCE(data->>'reason',''))
       ON CONFLICT(ref,event_id) DO UPDATE SET completed=EXCLUDED.completed,confirmed_by=actor,confirmed_at=clock_timestamp(),reason=EXCLUDED.reason;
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

-- New invitations cannot slip between a confirmed rejection and its cancellation pass.
-- Preexisting invitations remain usable unless a later explicit rejection is recorded.
CREATE OR REPLACE FUNCTION hiring_invite_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE decision_now TEXT;
BEGIN
  IF NEW.source_ref='' OR NEW.source NOT IN ('staff_application','volunteer_application') THEN RETURN NEW; END IF;
  SELECT decision INTO decision_now FROM hiring_application_state WHERE ref=NEW.source_ref FOR UPDATE;
  IF decision_now IS DISTINCT FROM 'accepted' THEN RAISE EXCEPTION 'hiring.accept-first' USING ERRCODE='P0001'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS hiring_invite_insert_guard ON account_invites;
CREATE TRIGGER hiring_invite_insert_guard BEFORE INSERT ON account_invites FOR EACH ROW EXECUTE FUNCTION hiring_invite_insert_guard();

-- The existing invitation completion uses several statements. A reservation spans that
-- explicit action so rejection cannot land halfway through creating a real account.
CREATE OR REPLACE FUNCTION hiring_invite_finish_begin(invite TEXT,reservation TEXT) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE reference TEXT; current_state hiring_application_state%ROWTYPE;
BEGIN
  SELECT source_ref INTO reference FROM account_invites WHERE id=invite AND state='sent' AND expires_at>NOW();
  IF NOT FOUND THEN RETURN FALSE; END IF;
  IF reference='' OR NOT EXISTS(SELECT 1 FROM public_form_submissions WHERE ref=reference AND form IN ('staff-application','volunteer-application')) THEN RETURN TRUE; END IF;
  PERFORM ref FROM public_form_submissions WHERE ref=reference FOR UPDATE;
  INSERT INTO hiring_application_state(ref) VALUES(reference) ON CONFLICT DO NOTHING;
  SELECT * INTO current_state FROM hiring_application_state WHERE ref=reference FOR UPDATE;
  IF current_state.decision='rejected' OR current_state.finishing_invite_id IS NOT NULL THEN RETURN FALSE; END IF;
  UPDATE hiring_application_state SET finishing_invite_id=invite,finish_reservation_hash=reservation WHERE ref=reference;
  RETURN TRUE;
END;
$$;
