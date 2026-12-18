-- 060 · Drop staff_sessions.connect_method (workflow audit WF-38, owner ruling 21 November 2026).
--
-- Migration 033 added the column so a Google-opened session would end when the signin.google
-- switch went off; migration 036 retired that switch. The column has been written on every
-- sign-in and read by nothing since. Dropping it removes dead state from every session row.
--
-- Numbering note: this migration was numbered 055 on the workflow-fix branch. At the
-- 22 November 2026 publish-set assembly it was renumbered to 060 so the Leadership
-- foundation migration keeps 055. Only the directory and this header changed; the SQL
-- below is unchanged.
--
-- Safe to run again: DROP COLUMN IF EXISTS changes nothing the second time.

ALTER TABLE staff_sessions DROP COLUMN IF EXISTS connect_method;
