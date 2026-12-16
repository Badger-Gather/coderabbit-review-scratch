-- 025_reports — ISSUE REPORTS, 7 October 2026 (REPORTS-7OCT).
--
-- WHY. His message of 7 October: "give every question a unique ID so members can use it to report issues, have a
-- report option in the intranet that has them describe the issue or what needs to be fixed that collates in admin
-- where I can have you fix them". One row is one report: a member wrote what is wrong and pressed Send Report, from
-- Report an Issue under a quiz question or from Report a Bug in the footer. Nothing is written because a question, an
-- ID or the form was shown.
--
-- THE NAME IS KEPT, by his choice ("Keep the name"): a report nobody can follow up is a report nobody can fix. The
-- Privacy Notice sentence that describes this record is his to add in Admin › Privacy Notice.
--
-- `ref` is the question ID the member saw (C-…, F-…, W-…, T-…) or '' for a general report; `qkey` and `qtext` are the
-- question's own key and words as the browser drew them, so a report names its question even after the bank moves.
-- netlify/actions/reports.mjs bounds every column before it is written.
--
-- RETENTION. An open report is kept until a super admin closes it; a closed one (fixed or dismissed) is deleted 12
-- months after it was closed, the period sign-in and feature-use records get. Enforced by the read in
-- netlify/actions/reports.mjs, so it is visible in the code that reads the table.
--
-- ON DELETE CASCADE, the rule usage (014) follows: when an account is removed, what that person sent goes with it.
-- A merge moves the absorbed account's reports to the kept one first (netlify/actions/people.mjs).
--
-- ADDITIVE AND SAFE TO RE-RUN. `IF NOT EXISTS` makes a second run a no-op.

CREATE TABLE IF NOT EXISTS issue_reports (
  id         BIGSERIAL PRIMARY KEY,
  username   TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  ref        TEXT NOT NULL DEFAULT '',
  game       TEXT NOT NULL DEFAULT '',
  qkey       TEXT NOT NULL DEFAULT '',
  qtext      TEXT NOT NULL DEFAULT '',
  page       TEXT NOT NULL DEFAULT '',
  words      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fixed', 'dismissed')),
  status_by  TEXT NOT NULL DEFAULT '',
  status_at  TIMESTAMPTZ,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The reads this table has: the Admin list (open first, newest first), one member's last 24 hours (the send limit),
-- and the open reports on one Badger Compass question (Recognition's count).
CREATE INDEX IF NOT EXISTS issue_reports_status_at_idx ON issue_reports (status, at DESC);
CREATE INDEX IF NOT EXISTS issue_reports_username_at_idx ON issue_reports (username, at DESC);
