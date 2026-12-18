-- 097 · The Activity Log marks test activity (owner ruling, 6 December 2026).
--
-- A reader of the Activity Log could not tell test activity from real activity: entries
-- written while Development Mode was on, entries by the test accounts and the fictional
-- people, entries about test SPILLs and entries about practice work all read exactly like
-- the real thing. audit_log gains is_test, recorded by the writer (netlify/lib/audit.mjs)
-- at the moment an entry is written: Development Mode on, a test or fictional actor, a
-- test record named as the target, or a testing / test-account / practice action.
--
-- Rows written before this migration keep FALSE; the Activity Log read (ops.audit) derives
-- their marking from the records they name and from the Development Mode history
-- (settings_history), so the older part of the log is marked by the same rules wherever
-- the evidence survives. Adds a column only; nothing is removed or renamed.
-- Safe to run again: ADD COLUMN IF NOT EXISTS.

ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
