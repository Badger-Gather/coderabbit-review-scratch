-- Badger SPILL — Admin view-as sessions.
--
-- A view-as record binds one Admin's own staff session to the member account they are viewing.
-- Only the SHA-256 of the view token is stored, like every other session token here. The record
-- carries no content from the viewed account: who viewed, whom, and when is the whole record, and
-- the start and stop are also written to audit_log. Safe to run again.

CREATE TABLE IF NOT EXISTS view_as_sessions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash         TEXT NOT NULL UNIQUE,
  admin_session_hash TEXT NOT NULL,
  admin_id           UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  target_id          UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at         TIMESTAMPTZ NOT NULL,
  ended_at           TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS view_as_sessions_admin_session_idx
  ON view_as_sessions (admin_session_hash) WHERE ended_at IS NULL;
