-- 058_web_admin_tier — A FOURTH TIER: WEB ADMINISTRATOR. 14 November 2026.
--
-- WHY. Nicholas's direction of 14 November 2026: a tier above super admin, held by
-- sinn@badgersupports.org, which alone can grant or revoke it, and the only tier that can
-- change a super admin's role or access — so that no super admin can remove another super
-- admin. The tier is a value in the same people.tier column the other three live in, not a
-- second field: readSession authorises from that row, and every door that writes tier or
-- active asks the one predicate (tierStatusRefusal in netlify/actions/people.mjs).
--
-- WHAT THIS DOES, in order:
--   1. Widens people_tier_known (001_init) to admit 'webadmin'.
--   2. Widens sessions_tier_known (023_shape_checks) the same way, keeping its NOT VALID
--      posture: a session row is a sign-in stamp, and an old stamp is not this migration's
--      to fail over.
--   3. Assigns the tier to sinn@badgersupports.org, in people and in any live session
--      stamps, so the account holds it from the moment the code that reads it is live. On
--      a database where the account does not exist yet (a fresh rig), the two UPDATEs
--      touch nothing and the tier simply waits to be granted through the doors.
--
-- Rollback: netlify/database/rollbacks/058_web_admin_tier.sql.

ALTER TABLE people DROP CONSTRAINT people_tier_known;
ALTER TABLE people ADD CONSTRAINT people_tier_known
  CHECK (tier IN ('member', 'director', 'super', 'webadmin'));

ALTER TABLE sessions DROP CONSTRAINT sessions_tier_known;
ALTER TABLE sessions ADD CONSTRAINT sessions_tier_known
  CHECK (tier IN ('member', 'director', 'super', 'webadmin')) NOT VALID;

UPDATE people SET tier = 'webadmin' WHERE username = 'sinn@badgersupports.org';
UPDATE sessions SET tier = 'webadmin' WHERE username = 'sinn@badgersupports.org';
