-- 003: instance disables as the console holds them (Connect
-- multi-organisation Phase 5). The instance is the authority on whether a
-- disable is in force (its own centre_instructions table and its
-- centre_disable record); this table is the console's record of what it
-- issued and what the instance answered, so the issuance screen can show
-- the state and a reinstatement can find its disable. One row per issued
-- instruction. A disable is instance-wide: it names no account.
CREATE TABLE IF NOT EXISTS centre_disables (
  instruction_id TEXT PRIMARY KEY,
  instance_id    TEXT NOT NULL REFERENCES centre_instances(id),
  reason         TEXT NOT NULL CHECK (reason IN ('safety', 'abuse')),
  admin_name     TEXT NOT NULL,
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  outcome        TEXT NOT NULL DEFAULT 'sent' CHECK (outcome IN ('sent', 'applied', 'refused', 'reinstated', 'reinstate_refused')),
  refusal        TEXT,
  reinstated_by  TEXT,
  reinstated_at  TIMESTAMPTZ,
  reinstate_instruction TEXT
);
CREATE INDEX IF NOT EXISTS centre_disables_instance ON centre_disables (instance_id, issued_at);
