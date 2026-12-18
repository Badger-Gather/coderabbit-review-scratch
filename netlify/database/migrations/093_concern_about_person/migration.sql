-- 093 · The Report a Concern form gains a "person" answer (owner ruling, 5 December 2026).
--
-- The form's first field ("Concern about") listed the appendix's four answers, and migration
-- 086 held the stored value to those four with a CHECK. The owner added a fifth answer,
-- "person", between "practice" and "other": the form offers it, the filing code accepts it
-- (domain/concerns.mjs › ABOUT), and this migration widens the CHECK to the five so a filing
-- about a person can be stored. Existing rows keep their values; the table's other CHECKs
-- (anonymity, status) are untouched.
-- Safe to run again: DROP CONSTRAINT IF EXISTS, then the same constraint name re-added.

ALTER TABLE concerns DROP CONSTRAINT IF EXISTS concerns_about_is_an_appendix_value;
ALTER TABLE concerns ADD CONSTRAINT concerns_about_is_an_appendix_value
  CHECK (about IN ('assignment', 'response', 'practice', 'person', 'other'));
