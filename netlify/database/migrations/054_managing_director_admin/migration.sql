-- 054 · The Managing Director title (owner ruling, 21 November 2026: "Managing Director should
-- grant SPILL Admin").
--
-- people.intranet_title: the person's current title on Connect, as the intranet feed sends it
-- (docs/contracts/INTRANET-API.md §4). SPILL reads exactly one value from it — Managing Director,
-- which carries SPILL Admin standing with it (netlify/lib/roles.mjs › ADMIN_TITLE). No other title
-- gives anything, and the title is used for nothing else.
--
-- Numbered 050 on its branch; renumbered to 054 at the publish assembly (21 November 2026),
-- clear of main's own 050s and 051s — directory name and header number only, SQL unchanged.
--
-- Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE people ADD COLUMN IF NOT EXISTS intranet_title TEXT NOT NULL DEFAULT '';
