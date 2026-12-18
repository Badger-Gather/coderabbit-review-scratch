-- 064: the central disable (multi-campus Phase 2, W7). A person row carries the
-- disable the centre imposed: when, why (safety or abuse — the only two grounds),
-- which named platform admin issued it, and the instruction that carried it. Campus
-- admins can see it and cannot lift it; only a central act clears it (no code path in
-- this phase clears it). Every instruction the instance has applied is kept, its id
-- the replay guard: an id is spent exactly once, in the same transaction that applies
-- it.
ALTER TABLE people ADD COLUMN IF NOT EXISTS central_disabled_at TIMESTAMPTZ;
ALTER TABLE people ADD COLUMN IF NOT EXISTS central_disabled_reason TEXT
  CHECK (central_disabled_reason IN ('safety', 'abuse'));
ALTER TABLE people ADD COLUMN IF NOT EXISTS central_disabled_by TEXT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS central_instruction_id TEXT;

CREATE TABLE IF NOT EXISTS central_instructions (
  instruction_id TEXT PRIMARY KEY,
  admin_name     TEXT NOT NULL,
  email          TEXT NOT NULL,
  reason         TEXT NOT NULL CHECK (reason IN ('safety', 'abuse')),
  issued_at      TIMESTAMPTZ NOT NULL,
  expires_at     TIMESTAMPTZ NOT NULL,
  applied_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_sha256 TEXT NOT NULL
);
