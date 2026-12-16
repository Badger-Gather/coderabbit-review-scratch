-- 081: the centre channel's refusal record, separated from its applied
-- record (Connect multi-organisation Phase 5 fix round). Migration 080's
-- table holds APPLIED instructions only from this migration on: a refusal
-- is recorded here instead, keyed by the instruction's id, one row per id
-- ever (the first refusal is the record), so a refused envelope can never
-- occupy or block the applied slot for the genuine instruction that later
-- carries the same id. Operations data only: the authorising admin's name
-- as sent, the kind, the refusal reason, the times and the payload's hash —
-- never the payload, never member content.
CREATE TABLE IF NOT EXISTS centre_instruction_refusals (
  instruction_id TEXT PRIMARY KEY,
  kind           TEXT NOT NULL DEFAULT 'unknown',
  admin_name     TEXT NOT NULL DEFAULT '',
  reason         TEXT NOT NULL DEFAULT '',
  issued_at      TIMESTAMPTZ NOT NULL,
  expires_at     TIMESTAMPTZ,
  payload_sha256 TEXT NOT NULL DEFAULT '',
  refused_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
