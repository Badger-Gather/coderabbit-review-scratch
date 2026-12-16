-- 071_hiring_notes_volunteer_import -- APPLICATION NOTES, THE VOLUNTEER AWARD,
-- AND THE SPREADSHEET IMPORT'S TRANSITION EMAIL.
--
-- Three changes, one hiring pass (23 November 2026):
--
--   hiring_application_notes  a list of dated notes per application replaces
--                             the single overwritable note the forms list
--                             carried. A note is never a decision and never
--                             leaves the building. `origin` says where the
--                             note came from: written in the review pane
--                             ('review'), carried in by the spreadsheet
--                             import ('import'), or carried over from the
--                             forms list's old single note ('legacy') — the
--                             partial unique index keeps the carry-over to
--                             one note per application, however often it runs.
--   the volunteer award       hiring_application_state.decision learns a
--                             third value, 'volunteer', beside accepted and
--                             rejected, and award_level holds which of the
--                             three volunteer levels the offer names:
--                             Volunteer, Peer Facilitator, or Coordinator.
--                             The level is the award's own fact; it becomes
--                             the person's roleLevel only when an invitation
--                             is created from the award. The lifecycle
--                             function takes the level on the decision op,
--                             treats a level change as a new decision (a
--                             fresh offer email, never "already"), clears
--                             the level on any other decision, and lets the
--                             bind and event ops run for a volunteer award
--                             as they do for an acceptance.
--   hir_transition            the import's email to an applicant whose
--                             application arrived on paper: it carries the
--                             private progress link and is queued by a new
--                             'transition' op in hiring_lifecycle_change,
--                             shaped like 'access' but behind neither the
--                             cycle-enabled gate nor the files gate — the
--                             application was received elsewhere, and its
--                             receipt was that office's. One per applicant
--                             ever: the op answers "already" when a
--                             transition row exists in any state.
--   hir_volunteer             the volunteer offer email kind.
--
-- The outbox constraint is restated in full, as every kind migration does,
-- with the two new kinds added last.
--
-- Rollback: netlify/database/rollbacks/071_hiring_notes_volunteer_import.sql.
-- It restores the function and the guard as migration 059 and 043 left them,
-- drops the notes table and the award_level column, and first moves any
-- 'volunteer' decision back to 'pending' — a rollback loses the awards, as
-- the 059 rollback loses the whys. Run it only together with reverting the code.

CREATE TABLE IF NOT EXISTS hiring_application_notes (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  body TEXT NOT NULL,
  author_username TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'review' CHECK (origin IN ('review','import','legacy')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS hiring_application_notes_ref ON hiring_application_notes(ref, created_at, id);
CREATE UNIQUE INDEX IF NOT EXISTS hiring_application_notes_legacy_once ON hiring_application_notes(ref) WHERE origin='legacy';

ALTER TABLE hiring_application_state ADD COLUMN IF NOT EXISTS award_level TEXT NOT NULL DEFAULT '';
ALTER TABLE hiring_application_state DROP CONSTRAINT IF EXISTS hiring_application_state_decision_check;
ALTER TABLE hiring_application_state ADD CONSTRAINT hiring_application_state_decision_check
  CHECK (decision IN ('pending','accepted','rejected','volunteer'));

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing','hir_transition','hir_volunteer'));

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
  was := jsonb_build_object('decision',st.decision,'awardLevel',st.award_level,'trainingEventId',st.training_event_id,'revision',st.revision);
  next_revision := st.revision+1;
  IF op IN ('decision','training','attendance','revoke','bind','recover') AND st.revision<>COALESCE((data->>'expectedRevision')::integer,-1) THEN
    RETURN jsonb_build_object('ok',FALSE,'problem','stale');
  END IF;
  IF op='decision' THEN
    intended:=data->>'decision';
    IF intended NOT IN ('accepted','rejected','volunteer') THEN RETURN jsonb_build_object('ok',FALSE,'problem','decision'); END IF;
    IF intended='volunteer' AND COALESCE(data->>'awardLevel','') NOT IN ('Volunteer','Peer Facilitator','Coordinator') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','decision');
    END IF;
    IF st.decision=intended AND (intended<>'volunteer' OR COALESCE(st.award_level,'')=COALESCE(data->>'awardLevel','')) THEN
      RETURN jsonb_build_object('ok',TRUE,'already',TRUE,'revision',st.revision);
    END IF;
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
    UPDATE hiring_application_state SET decision=intended,award_level=CASE WHEN intended='volunteer' THEN data->>'awardLevel' ELSE '' END,decision_revision=next_revision,decided_by=actor,decided_at=clock_timestamp(),revision=next_revision,updated_at=clock_timestamp() WHERE ref=app.ref;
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
    IF st.decision NOT IN ('accepted','volunteer') OR NOT EXISTS(SELECT 1 FROM people WHERE username=data->>'username' AND active=TRUE) THEN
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
    IF st.decision NOT IN ('accepted','volunteer') OR data->>'eventId' IS DISTINCT FROM COALESCE(st.training_event_id,cfg.settings->>'trainingEventId') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','stale');
    END IF;
  ELSIF op='transition' THEN
    IF EXISTS(SELECT 1 FROM mail_outbox WHERE ref_hiring=app.ref AND kind='hir_transition') THEN
      RETURN jsonb_build_object('ok',TRUE,'already',TRUE,'revision',st.revision);
    END IF;
  ELSIF op NOT IN ('receipt','access') THEN RETURN jsonb_build_object('ok',FALSE,'problem','operation');
  END IF;
  FOR payload IN SELECT value FROM jsonb_array_elements(COALESCE(data->'mails',CASE WHEN data ? 'mail' THEN jsonb_build_array(data->'mail') ELSE '[]'::jsonb END)) LOOP
    mail_kind:=payload->>'kind'; mail_state:=payload->>'state';
    IF mail_kind NOT IN ('hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind','hir_missed_remind','hir_transition','hir_volunteer') OR mail_state NOT IN ('pending','approved') OR
      lower(payload->>'to') IS DISTINCT FROM lower(app.answers->>'email') THEN RAISE EXCEPTION 'hiring.mail-shape'; END IF;
    INSERT INTO mail_outbox(id,kind,username,to_addr,state,subject,html,body,reply_to,from_name,created_by,approved_by,approved_at,send_after,dedupe_key,ref_hiring,meta)
     VALUES(payload->>'id',mail_kind,payload->>'actor',payload->>'to',mail_state,
      payload->>'subject',payload->>'html',payload->>'text','directors@badgersupports.org','Badger Supports Directors',actor,
      CASE WHEN mail_state='approved' THEN payload->>'actor' ELSE '' END,
      CASE WHEN mail_state='approved' THEN NOW() ELSE NULL END,COALESCE((payload->>'sendAfter')::timestamptz,NOW()),payload->>'dedupe',app.ref,
      COALESCE(payload->'meta','{}'::jsonb)||jsonb_build_object('cycleId',app.cycle_id))
     ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id INTO mail_id;
    IF mail_id IS NOT NULL AND op IN ('receipt','access','transition') THEN
      UPDATE hiring_application_state SET token_hash=data->>'tokenHash',token_expires_at=(data->>'tokenExpiresAt')::timestamptz,token_used_at=NULL,token_revoked_at=NULL,updated_at=clock_timestamp() WHERE ref=app.ref;
      UPDATE mail_outbox SET state='removed',closed_at=NOW(),html='',body='',error='hiring.link-replaced'
       WHERE ref_hiring=app.ref AND id<>mail_id AND kind IN ('hir_receipt','hir_access') AND state IN ('pending','approved','failed');
    END IF;
    IF mail_id IS NOT NULL THEN queued_count:=queued_count+1; END IF;
  END LOOP;
  RETURN jsonb_build_object('ok',TRUE,'revision',CASE WHEN op IN ('receipt','access','transition','event') THEN st.revision ELSE next_revision END,'queued',queued_count,'mailState',mail_state,
   'detail',jsonb_build_object('previous',was,'revision',next_revision,'eventId',ev,'decision',intended));
END;
$$;

CREATE OR REPLACE FUNCTION hiring_invite_insert_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE decision_now TEXT;
BEGIN
  IF NEW.source_ref='' OR NEW.source NOT IN ('staff_application','volunteer_application') THEN RETURN NEW; END IF;
  SELECT decision INTO decision_now FROM hiring_application_state WHERE ref=NEW.source_ref FOR UPDATE;
  IF decision_now IS DISTINCT FROM 'accepted' AND decision_now IS DISTINCT FROM 'volunteer' THEN RAISE EXCEPTION 'hiring.accept-first' USING ERRCODE='P0001'; END IF;
  RETURN NEW;
END;
$$;
