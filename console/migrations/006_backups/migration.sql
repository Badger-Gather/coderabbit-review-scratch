-- Console W6 (multi-campus Phase 5): backup records. The console does not
-- take an instance's backups — each instance's own tooling does, in its own
-- place. What the centre holds is the record: when the last backup ran,
-- where it sits, its hash, and whether a verification or a restore drill
-- passed, so a campus whose backups quietly stopped is visible here before
-- it matters. A verification the console can perform itself (a backup file
-- on this machine, for a local instance) it performs; any other verification
-- is the recording admin's attestation, labelled as such in `detail`.
CREATE TABLE IF NOT EXISTS console_backups (
  id          TEXT PRIMARY KEY,
  instance_id TEXT NOT NULL REFERENCES console_instances(id),
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  location    TEXT NOT NULL DEFAULT '',
  size_bytes  BIGINT,
  sha         TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL,
  verified_at TIMESTAMPTZ,
  verified_by TEXT NOT NULL DEFAULT '',
  verify_ok   BOOLEAN,
  detail      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS console_backups_instance_idx ON console_backups (instance_id, at DESC);
CREATE TABLE IF NOT EXISTS console_restore_drills (
  id          TEXT PRIMARY KEY,
  instance_id TEXT NOT NULL REFERENCES console_instances(id),
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ok          BOOLEAN NOT NULL,
  detail      TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL
);
