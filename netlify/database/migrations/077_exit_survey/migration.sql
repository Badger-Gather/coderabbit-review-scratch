-- 077_exit_survey — GRADUATED AND FIRED, AND THE EXIT SURVEY. 29 November 2026.
--
-- WHY. His direction of 29 November 2026: besides "suspend account", Connect needs an option to mark a
-- member "graduated" and an ability to mark them "fired"; an exit survey (his PDF, the Badger Supports
-- Exit Survey) is sent to the person; sending always requires a confirmation prompt first; and because
-- the person will no longer have Connect access, the survey is filled through a unique per-person link
-- that identifies who is responding — no sign-in. The survey goes out as an automated email from
-- Connect: on confirm, Connect itself emails the link to the person's address on file.
--
--   people.exit_kind  '' while the account is active or plainly suspended; 'graduated' or 'fired' for
--                     the two new statuses. Access is still governed by `active` alone — marking either
--                     status sets active = false in the same statement that ends the person's sessions
--                     (adminSetExitStatus, netlify/actions/people.mjs, which follows adminSetActive's
--                     shape and guards) — so every existing reader that asks `active` behaves exactly
--                     as it does for a suspension. The column exists so the two statuses are shown as
--                     themselves, on the record and in lists, and so restoring is one fact to clear.
--                     adminSetActive clears it too, so Suspend / Reactivate can never leave a stale
--                     status standing beside the access it just changed.
--
--   exit_surveys      one row per send. `kind` is the exit kind at the moment of the send and gates
--                     the survey's graduating-alumni sections. The link's 256-bit token is in the link
--                     only; this row keeps its SHA-256 (domain-prefixed, the account_invites pattern),
--                     so a copy of the table opens nothing. `email_to` is the address the email went
--                     to, '' for a link copied by hand. `how` says which of the two the admin chose.
--                     States: sent (the link works), submitted (the person answered; `answers` holds
--                     the response, stored against the member from the link, never from a typed
--                     name), replaced (a newer send for the same exit took its place; the link is
--                     dead). A submitted row is never replaced. Rows are kept, never deleted, by
--                     anything a person presses. THERE IS NO 'opened': opening the link is being
--                     shown something, and the standing rule writes a flag only when somebody acts.
--
-- AND THE OUTBOX LEARNS ONE KIND: exit_survey. Its row's `username` is the admin who sent it, as an
-- invitation's is the inviter — the outbox refuses mail whose username is an inactive account, and
-- the person surveyed is inactive by definition; `to_addr` is the person, and the survey's id rides
-- in `meta`, which is how the sender's claim joins back (exitClaimable, netlify/actions/exitsurvey.mjs).
--
-- Additive. Rollback: netlify/database/rollbacks/077_exit_survey.sql. IF NOT EXISTS throughout, and
-- the kind CHECK is dropped and re-added as 071 does it, so a second run changes nothing.

-- migration-safety: waive index-not-concurrent — all three indexes are new, and all
--   three are on exit_surveys, the table this same migration creates empty; nothing is
--   dropped.
ALTER TABLE people ADD COLUMN IF NOT EXISTS exit_kind TEXT NOT NULL DEFAULT '';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'people_exit_kind_known') THEN
    ALTER TABLE people ADD CONSTRAINT people_exit_kind_known CHECK (exit_kind IN ('', 'graduated', 'fired'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS exit_surveys (
  id            TEXT        PRIMARY KEY,
  username      TEXT        NOT NULL,
  kind          TEXT        NOT NULL CHECK (kind IN ('graduated', 'fired')),
  token_hash    TEXT        NOT NULL,
  email_to      TEXT        NOT NULL DEFAULT '',
  how           TEXT        NOT NULL DEFAULT 'email' CHECK (how IN ('email', 'link')),
  state         TEXT        NOT NULL DEFAULT 'sent' CHECK (state IN ('sent', 'submitted', 'replaced')),
  created_by    TEXT        NOT NULL DEFAULT '',
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at  TIMESTAMPTZ,
  answers       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS exit_surveys_username_idx ON exit_surveys (username, created_at DESC);
CREATE INDEX IF NOT EXISTS exit_surveys_token_idx ON exit_surveys (token_hash);
-- At most one live link per person: a send replaces the open one before it makes its own.
CREATE UNIQUE INDEX IF NOT EXISTS exit_surveys_one_open_idx ON exit_surveys (username) WHERE state = 'sent';

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing','hir_transition','hir_volunteer',
 'exit_survey'));
