-- 058 · Uploaded files can be marked checked (workflow audit WF-19, owner ruling 21 November 2026).
--
-- An RRR screenshot or signed agreement counted as readiness evidence the moment it was
-- uploaded; nothing recorded that anyone had looked at the file. The evidence now waits:
-- submitForm holds the rrr/agreement events back, and marking the file checked (checked_by /
-- checked_at here) is what records them.
--
-- Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE form_files ADD COLUMN IF NOT EXISTS checked_by UUID REFERENCES people(id);
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS checked_at TIMESTAMPTZ;
