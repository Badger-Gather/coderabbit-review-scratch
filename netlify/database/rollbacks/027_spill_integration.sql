-- Rollback for 027_spill_integration. Run by hand, only after removing netlify/actions/spill.mjs
-- from the router — the actions read every object this drops.
--
-- THE SUBJECT COLUMN IS KEPT ON PURPOSE. Badger SPILL has linked supporters' permanent records to
-- these values; dropping the column and re-adding it later would mint different ones, and every
-- SPILL supporter would arrive as a stranger. Drop it only if SPILL has been retired for good.

DROP TRIGGER IF EXISTS people_spill_tombstone ON people;
DROP FUNCTION IF EXISTS people_spill_tombstone();
DROP TABLE IF EXISTS spill_sso_codes;
DROP TABLE IF EXISTS spill_service_nonces;
DROP TABLE IF EXISTS spill_setup_links;
-- Kept for the record of what SPILL was told: spill_subject_tombstones, spill_subject_moves,
-- spill_accounts_made (which accounts SPILL made, for which application),
-- people.subject (with its immutability trigger) and people.spill_exported_at.
DELETE FROM kv WHERE key = 'spill_resource_publication';
