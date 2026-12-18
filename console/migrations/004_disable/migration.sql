-- 003: central disables as the console holds them (multi-campus Phase 5, W4).
-- The instance is the authority on whether a disable is in force (its own
-- people record carries the central-disable columns); this table is the
-- console's record of what it issued and what the instance answered, so the
-- issuance screen can show the state and a reinstatement can find its
-- disable. One row per issued instruction.
CREATE TABLE IF NOT EXISTS console_disables (
  instruction_id TEXT PRIMARY KEY,
  instance_id    TEXT NOT NULL REFERENCES console_instances(id),
  email          TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS console_disables_instance ON console_disables (instance_id, issued_at);
