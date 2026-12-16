-- 080_rrr_completions — THE RRR COMPLETION RECORD (3 December 2026).
--
-- RRR is Recognize, Respond, Refer, the University's Canvas course every member
-- takes once a program year. Until now Connect held no record of it at all: the
-- Onboarding screen's old "Training Not Done" stage measured only Connect's own
-- assigned items (and, for hiring applicants, in-person attendance), so a person
-- who had never done RRR read as finished. Nicholas's ruling, 3 December 2026:
-- RRR is its own stage on the Onboarding screen, proven two ways — the person
-- files a screenshot of their completion page, or an admin uploads a
-- spreadsheet of the email addresses of people who completed it.
--
-- ONE ROW PER PERSON PER PROGRAM YEAR, because the course is retaken yearly —
-- the same shape Badger SPILL's readiness evidence takes. `year` is the
-- onboarding form's year label for that program year (the "2026–27" string
-- currentOnboardingForm() reports), so the form stage and the RRR stage speak
-- of the same year and turn over together on 1 July.
--
-- `source` says which proof made the row: 'screenshot' (the person's own
-- filing, `screenshot` carries the image) or 'spreadsheet' (an admin's upload
-- matched the person's email address; no image). A spreadsheet upload never
-- overwrites a screenshot row — the person's own proof is the stronger record —
-- and a person's own filing replaces an earlier spreadsheet row for the same
-- year, because it is the fresher proof. `filed_by` is the username of whoever
-- made the row: the person themselves for a screenshot, the uploading admin for
-- a spreadsheet row.
--
-- The Onboarding read selects only username and created_at from this table;
-- the screenshot itself is read by nobody's list, only by the member's own
-- RRR card confirming what is on file. The UNIQUE constraint's own index is
-- the only index: at one row per person per year the table stays small, and
-- both reads (one person, or a year at a time) are served by it.
CREATE TABLE IF NOT EXISTS rrr_completions (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  year TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('screenshot', 'spreadsheet')),
  filed_by TEXT NOT NULL DEFAULT '',
  screenshot TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (username, year)
);
