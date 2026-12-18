-- 083 · The SPILL Admin designee (owner ruling, 2 December 2026).
--
-- people.intranet_admin_designee: whether Connect names this person the one SPILL Admin
-- designee among its Managing Directors, as the intranet feed sends it
-- (docs/contracts/INTRANET-API.md §4). The Managing Director title (054) produces a SPILL
-- Admin grant only for the designee, and only once a current SPILL Admin confirms it
-- (netlify/lib/roles.mjs › ADMIN_TITLE). Everyone else's value stays false.
--
-- Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE people ADD COLUMN IF NOT EXISTS intranet_admin_designee BOOLEAN NOT NULL DEFAULT FALSE;
