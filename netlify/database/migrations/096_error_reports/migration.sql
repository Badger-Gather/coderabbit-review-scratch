-- 096 · ERROR REPORTS (the owner, 6 December 2026: "when there is a something went wrong, there
-- should be an automatic report that is sent (be sure to prevent spam and abuse) so I can review
-- regularly"). One row per kind of server error (the E9xx class) still waiting to be reported:
-- the error's registry number and code, the action it happened in, the class of person who met
-- it, how many times it has happened, when it was first and last seen, and the incident codes of
-- the most recent few occurrences — the references a reviewer quotes to find the exact requests
-- in the logs.
--
-- Nothing else is stored, and the table refuses more by having no column for it: no person, no
-- address, no network address, no case reference, and never anything anyone typed (an error's
-- message can carry a submitted value verbatim — the rule lib/errors.mjs › errTag keeps). The
-- Confidential Concern pathway is sealed here as it is in the audit log: a concern error is
-- recorded under its number alone, with no code and no action.
--
-- is_test separates test activity from real use (the owner, 6 December 2026: "you need to be
-- careful not to confuse people"): an error met in Development Mode, in a practice or testing
-- action, by a fictional or test account, by a test applicant, or on a test SPILL is stored as
-- its own kind — test and real occurrences of the same error never share a row — and its line
-- in the morning summary is marked "Test". The evidence is read at record time from the
-- record's own marks (lib/error-reports.mjs › resolveTestOrigin), never guessed afterwards.
--
-- Identical errors fold into one row while it waits (the partial unique index below), so a fault
-- repeated a thousand times is one row with a count, never a thousand rows; the count itself is
-- capped in the recording code (lib/error-reports.mjs), and a day can only open so many new
-- kinds before further kinds fold into one overflow row. Once a morning summary has carried a
-- row it is stamped (reported_at) and kept 30 days as the record of what was reported, then the
-- digest pass sweeps it.
--
-- Numbered 096 because the submitter-rights branches already hold 094 and 095; if this lands
-- before them, the set assembly renumbers to keep the order.
-- Safe to run again: CREATE TABLE / INDEX IF NOT EXISTS throughout.

CREATE TABLE IF NOT EXISTS error_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number INT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  role_class TEXT NOT NULL DEFAULT 'public',
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  occurrences INT NOT NULL DEFAULT 1,
  capped BOOLEAN NOT NULL DEFAULT FALSE,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  incidents JSONB NOT NULL DEFAULT '[]'::jsonb,
  reported_at TIMESTAMPTZ
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE UNIQUE INDEX IF NOT EXISTS error_reports_open_signature_uidx
  ON error_reports (number, code, action, role_class, is_test) WHERE reported_at IS NULL;
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS error_reports_reported_idx ON error_reports (reported_at);
