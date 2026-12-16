-- 069_onboarding_form — THE LEADERSHIP ONBOARDING FORM, ITS ANSWERS, AND ITS MAIL KIND
-- (The onboarding port, 23 November 2026: the Leadership Onboarding form moves from a
-- Google Form into Connect, as the design in ONBOARDING-PORT-AND-SYNC-AUDIT-2026-11-23.md
-- specifies and Nicholas's rulings of the same day settle.)
--
-- NUMBERED 069, NOT 068. The applicant branch this build stands on ends at
-- 068_hiring_missed_reminder, and a separate fix set also numbers a migration 068; a
-- migration number is a position in a sequence the platform replays in order, not a
-- name. The clash between the two 068s is named in the build's handoff, not resolved
-- here; this build takes the next free number after both.
--
-- THE FORM IS DATA. `onboarding_form_versions` holds one row per version of the form:
-- the year it serves and its questions as JSON. Directors add, remove, reword and
-- reorder questions by saving a new version; a version once saved is never edited, so
-- an answer always names the version it was given to. The built-in first version lives
-- in netlify/lib/onboarding.mjs and applies until the first row is saved.
--
-- ONE RESPONSE ROW PER FILING. `onboarding_responses` holds what a filing carried that
-- is not a profile field and not an acceptance: the task attestations and the closing
-- comment, the version answered, and whether the filing was complete when it was sent.
-- Profile answers are written to the person's own fields at submit and are not
-- duplicated here; agreements are acceptance rows in `acceptances`, not answers here.
--
-- THE MAIL KIND. onb_missing asks a person to fill in the answers Connect is missing.
-- Its words are built into netlify/lib/onboarding.mjs on the hir_access precedent — no
-- word keys a cycle owns. The outbox constraint is restated in full, as every kind
-- migration does, with onb_missing added last. hiring_lifecycle_change is NOT restated:
-- its mail shape check governs the hiring kinds only, and this is not one.
CREATE TABLE IF NOT EXISTS onboarding_form_versions (
  id         BIGSERIAL PRIMARY KEY,
  version    INTEGER NOT NULL UNIQUE,
  year       TEXT NOT NULL,
  questions  JSONB NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_responses (
  id           BIGSERIAL PRIMARY KEY,
  username     TEXT NOT NULL,
  year         TEXT NOT NULL,
  form_version INTEGER NOT NULL,
  answers      JSONB NOT NULL DEFAULT '{}'::jsonb,
  complete     BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS onboarding_responses_who_year
  ON onboarding_responses (username, year, submitted_at DESC, id DESC);

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing'));
