-- 080: the centre channel's instruction record (Connect multi-organisation
-- Phase 5). One row per instruction the centre sent this instance: an
-- applied instruction carries applied_at, the moment its work was done in
-- the same work that spent the id, so a replayed instruction is refused;
-- a refused instruction is recorded with applied_at NULL and its reason
-- in `reason` as 'refused:<why>', so the refusal is durable without
-- spending the id. Operations data only: the authorising admin's name,
-- the instruction's kind and times, and the payload's hash — never the
-- payload, never member content.
CREATE TABLE IF NOT EXISTS centre_instructions (
  instruction_id TEXT PRIMARY KEY,
  kind           TEXT NOT NULL,
  admin_name     TEXT NOT NULL DEFAULT '',
  reason         TEXT NOT NULL DEFAULT '',
  issued_at      TIMESTAMPTZ NOT NULL,
  expires_at     TIMESTAMPTZ,
  payload_sha256 TEXT NOT NULL DEFAULT '',
  applied_at     TIMESTAMPTZ
);
-- migration-safety: waive index-not-concurrent — the index is new, on a table this same
-- migration creates empty; there is no existing table to lock.
CREATE INDEX IF NOT EXISTS centre_instructions_applied ON centre_instructions (applied_at);
