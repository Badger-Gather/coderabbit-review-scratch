-- Badger SPILL — purges reapplied after a restore. 2026-10-07.
--
-- A database restored from a backup taken before a purge would bring purged mappings back. The
-- restore procedure (docs/MIGRATION-AND-RECOVERY.md) reapplies every purge recorded in the identity
-- workbook's Purge Ledger with ops/reapply-purges.mjs before the site is reopened. Those reapplied
-- purge records have no human actor in this database, so performed_by may be empty for them.

ALTER TABLE identity_purges ALTER COLUMN performed_by DROP NOT NULL;
ALTER TABLE identity_purges ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'portal';

INSERT INTO spill_schema (id, version) VALUES (1, 4)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
