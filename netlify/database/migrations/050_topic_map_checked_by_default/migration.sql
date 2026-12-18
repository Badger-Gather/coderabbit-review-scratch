-- Badger SPILL — topic → resource defaults: which suggested resources start out
-- selected in the coordinator's review (owner direction, 21 November 2026: "Match
-- Topics to Resources" moves to Settings, some suggestions are checked by default,
-- and the review itself carries a button to change the default).
--
-- Until now the map only said which categories a topic suggests; in the review
-- every suggestion waited behind its own Add button. The flag says, per
-- topic/category row, whether that category's resources open the review already
-- in the package. Existing rows take TRUE: everything the map suggests today is
-- what the review auto-suggests today, so the seeded defaults reproduce the
-- current screen exactly, and a coordinator can un-default a category in
-- Settings from there.
--
-- Safe to run again: the column is added only when missing.

ALTER TABLE topic_resource_map
  ADD COLUMN IF NOT EXISTS checked_by_default BOOLEAN NOT NULL DEFAULT TRUE;
