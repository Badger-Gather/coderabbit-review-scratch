-- Badger SPILL — stored one-off emails move into the email content. 2026-12-03.
--
-- The combine (the owner, 3 December 2026): Email Templates is the one place saved email
-- wording lives. The stored one-offs that lived in email_oneoffs (migration 041) move into
-- the published email content, under oneoffs.<templateKey> — one list per template, each
-- entry keeping its id, name, kind, subject, body and times — where the template editor
-- lists them under their template and edits them through its own save-and-publish path,
-- and the send preview reads the same lists. The move is one new published version of the
-- email content; nothing else in the data changes. The email_oneoffs table and its rows
-- stay in place, retired: nothing reads or writes the table after this migration, and it
-- is kept for the record. When there is no email content yet, when the content already
-- holds one-offs, or when there is nothing to move, it does nothing, so it is safe to run
-- again.
--
-- Only one-offs filed under a template that still exists move. The email content accepts
-- a one-off list only under a current template key (content.mjs › validateScopeData), and
-- every later publish validates the whole content — a list carried over under a retired
-- key would refuse every email publish from then on, and the editor could never remove
-- it. Rows under a retired key stay in the retired table, unmoved, for the record. The
-- key list below is the template registry as this migration ships (site/shared/
-- email-templates.mjs › TEMPLATE_KEYS).

DO $$
DECLARE
  h     INTEGER;
  d     JSONB;
  moved JSONB;
BEGIN
  SELECT version INTO h FROM content_heads WHERE scope = 'email';
  IF h IS NULL THEN RETURN; END IF;
  SELECT data INTO d FROM content_versions WHERE scope = 'email' AND version = h;
  IF d IS NULL OR jsonb_typeof(d) <> 'object' THEN RETURN; END IF;
  IF d ? 'oneoffs' THEN RETURN; END IF;
  SELECT jsonb_object_agg(template_key, items) INTO moved FROM (
    SELECT template_key, jsonb_agg(jsonb_build_object(
             'id', id::text, 'name', name, 'kind', kind, 'subject', subject, 'body', body,
             'createdAt', to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
             'updatedAt', to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
           ) ORDER BY name, created_at) AS items
      FROM email_oneoffs
     WHERE template_key IN ('intake_confirmation', 'assignment_offer', 'assignment_accepted',
       'decision_reminder', 'supporter_paused', 'response_reminder', 'revision_request',
       'assignment_cancelled', 'deadline_changed', 'practice_assignment', 'practice_accepted',
       'practice_decision_reminder', 'practice_response_reminder', 'practice_feedback',
       'practice_approved', 'activation_confirmation', 'final_response', 'recipient_link',
       'leadership_alert', 'coordinator_notice', 'question_asked', 'question_answered',
       'claim_reminder', 'requirements_reminder', 'held_mail_reminder', 'ops_alert',
       'delivery_alert', 'application_received', 'application_account_exists',
       'platform_signin', 'setup_test', 'application_invited', 'training_changed',
       'training_reminder', 'training_missed', 'application_declined', 'forms_open',
       'forms_reminder', 'connect_setup', 'connect_existing', 'connect_reminder',
       'applicant_link', 'application_transition', 'application_reminder',
       'supporter_transition', 'portal_update', 'applications_digest', 'advancement_appointed',
       'advancement_activated', 'advancement_open', 'recruitment_intro',
       'recruitment_preferences', 'recruitment_training', 'recruitment_summary',
       'recruitment_custom')
     GROUP BY template_key
  ) g;
  IF moved IS NULL THEN RETURN; END IF;
  INSERT INTO content_versions (scope, version, data, source, based_on, note)
    VALUES ('email', h + 1, d || jsonb_build_object('oneoffs', moved), 'publish', h,
            'Saved one-off emails moved into the email content (migration 091)');
  UPDATE content_heads SET version = h + 1, updated_at = NOW() WHERE scope = 'email';
END $$;

COMMENT ON TABLE email_oneoffs IS
  'Retired 2026-12-03 (migration 091): stored one-offs live in the email content under oneoffs.<templateKey>. Kept for the record; nothing reads or writes it.';
