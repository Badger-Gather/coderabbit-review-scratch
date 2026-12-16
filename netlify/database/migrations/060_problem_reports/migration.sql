-- 060_problem_reports — PROBLEM REPORTS (14 November 2026).
--
-- WHAT IT ADDS. One table, `problem_reports`: the automatic record of a problem a member was
-- shown with a reference ID (ERR-002's per-request id, minted in netlify/functions/api.mjs).
-- A row is written by the router itself when an action fails (source 'server'), and by the
-- crash screen's own report when a failure happened in the browser and the server has no row
-- for that reference (source 'client'). One row per reference per source — the two unique
-- indexes below are what make a second report of the same problem a no-op. The record holds
-- the reference, when, who was signed in ('' when nobody was), what they were doing (the
-- server action, or the page the crash screen was on) and the error detail the server has.
-- Nothing here asks the member anything: there is no reason field, by his ruling of
-- 14 November 2026 against why-recording.
--
-- AND ONE MORE KIND. 'prob_alert' joins mail_outbox — the one email a burst of problems
-- sends (netlify/actions/problems.mjs) — widened onto the constraint the way 048, 050 and
-- 055 widened it: every earlier kind kept, the new one last.
-- Re-runnable.

CREATE TABLE IF NOT EXISTS problem_reports (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'server',
  username TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS problem_reports_server_ref ON problem_reports (ref) WHERE source = 'server';
CREATE UNIQUE INDEX IF NOT EXISTS problem_reports_client_ref ON problem_reports (ref) WHERE source = 'client';
CREATE INDEX IF NOT EXISTS problem_reports_created ON problem_reports (created_at DESC);

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert'));
