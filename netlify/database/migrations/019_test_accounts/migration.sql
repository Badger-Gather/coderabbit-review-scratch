-- Badger SPILL — three test accounts for live testing. 2026-10-11.
--
-- The owner (11 October 2026): "I also want you to have an option to choose 3 test accounts always on, they can
-- have email addresses spill-test1-3@badgersupports.org. Allow them to use the admin sign in", and "Supporters but
-- able to respond to real spills, I will need to do live testing. These accounts can be disabled in operations".
--
-- people.account_kind 'test'   a test account's own row: no intranet subject, the Student Supporter label set by
--              SPILL (never by the intranet sync, which only reads 'intranet' rows), activated with a TEST-n SSID.
--              Never reported to the workbook, synced to Connect, listed in the directory or Membership.
-- test_accounts  one row per slot (1–3) once an Admin sets it up in Operations › Test Accounts. The password is
--              only ever stored here as an scrypt hash (lib/master.mjs › hashPassword), set by an Admin in the
--              portal: no password is written to this repository. Switching a slot off ends its sessions and
--              takes it out of matching; its row and history stay.
--
-- Safe to run again.

ALTER TABLE people DROP CONSTRAINT IF EXISTS people_account_kind_ck;
ALTER TABLE people ADD CONSTRAINT people_account_kind_ck CHECK (account_kind IN ('intranet', 'master', 'fixture', 'test'));

CREATE TABLE IF NOT EXISTS test_accounts (
  slot           INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
  person_id      UUID UNIQUE REFERENCES people(id),
  enabled        BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash  TEXT,
  password_set_at TIMESTAMPTZ,
  password_set_by UUID REFERENCES people(id),
  switched_at    TIMESTAMPTZ,
  switched_by    UUID REFERENCES people(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
