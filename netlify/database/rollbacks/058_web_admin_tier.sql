-- Rollback for 058_web_admin_tier. Run it only together with reverting the code that
-- knows the tier (netlify/lib/store.mjs's WEB_ADMIN_TIER and isSuperTier, and every door
-- that reads them) — with the code reverted first, nothing writes 'webadmin' any more,
-- and this restores the two checks to the three tiers they held before.
-- What it does, in order: any account still holding the tier is put back to super admin
-- (the tier it inherits from, so nobody loses access they had before the pass), the
-- pinned account included; then both constraints are narrowed again. A web administrator
-- who was NOT sinn@badgersupports.org keeps super admin — who held the tier is recorded
-- in Change History (the adminSetTier entries), not in any column this rollback keeps.

UPDATE people SET tier = 'super' WHERE tier = 'webadmin';
UPDATE sessions SET tier = 'super' WHERE tier = 'webadmin';

ALTER TABLE people DROP CONSTRAINT people_tier_known;
ALTER TABLE people ADD CONSTRAINT people_tier_known
  CHECK (tier IN ('member', 'director', 'super'));

ALTER TABLE sessions DROP CONSTRAINT sessions_tier_known;
ALTER TABLE sessions ADD CONSTRAINT sessions_tier_known
  CHECK (tier IN ('member', 'director', 'super')) NOT VALID;
