-- 066 · Available by default (owner ruling, 21 November 2026: "Have student supporters be
-- automatically available by default").
--
-- A Student Supporter is Available unless a pause says otherwise. Until now the year's switch too
-- often started off without anyone choosing that: the column default is 'Unavailable' (001_core),
-- a new program year's renewal rows were written 'Unavailable' (membership.startYear — its code now
-- writes the default this migration sets), and the workbook import read anything but the word
-- "available" as 'Unavailable'. A supporter could be activated, Active, and still never be offered
-- a SPILL until someone found the switch — the Coverage page read "Nobody can take offers yet" with
-- a full roster behind it.
--
-- Two parts:
--   1. The column default becomes 'Available', so a supporter_years row that names no availability
--      starts on. (Every insert in the code names the value; this guards the next one.)
--   2. The repair: the current program year's Active supporters whose switch is off with NO open
--      pause row are turned on. An open supporter_pauses row is the record that the offers were
--      turned off on purpose — by the supporter, by the automatic decline pause, or by a
--      coordinator — and those stay off; clearing the pause is what turns them back on. Only the
--      current year's rows move; earlier years are history and keep what they recorded.
--
-- One limit, stated plainly: the pause record exists only since 048 (19 November 2026). A supporter
-- who turned their own switch off before then left no row behind, and this repair cannot tell them
-- from a default — it turns them on with the rest, and the switch is theirs to turn off again.
--
-- Safe to run again: the UPDATE matches only rows still 'Unavailable'.

ALTER TABLE supporter_years ALTER COLUMN availability SET DEFAULT 'Available';

UPDATE supporter_years sy
   SET availability = 'Available', updated_at = now()
 WHERE sy.availability = 'Unavailable'
   AND sy.annual_status = 'Active'
   AND sy.program_year = (SELECT label FROM program_years WHERE is_current)
   AND NOT EXISTS (SELECT 1 FROM supporter_pauses sp
                    WHERE sp.person_id = sy.person_id AND sp.cleared_at IS NULL);
