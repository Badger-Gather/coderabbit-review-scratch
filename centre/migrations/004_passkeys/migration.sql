-- 004: passkeys (Connect multi-organisation Phase 5), modelled on Connect's
-- own passkey tables. A credential row holds the raw COSE public key
-- (base64url), the signature counter, the transports, and the record the
-- ceremony reported; a challenge row is keyed by the hex SHA-256 of the
-- challenge — the challenge itself is never stored — and is bound to the
-- admin, a purpose, and, for the step-up purpose, the act and the hash of
-- the act's own parameters, so a verification answers exactly one act.
CREATE TABLE IF NOT EXISTS centre_passkey_credentials (
  credential_id            TEXT PRIMARY KEY,
  admin_id                 TEXT NOT NULL REFERENCES centre_admins(id),
  public_key               TEXT NOT NULL,
  sign_count               BIGINT NOT NULL DEFAULT 0,
  transports               TEXT NOT NULL DEFAULT '',
  label                    TEXT NOT NULL DEFAULT '',
  user_handle              TEXT,
  user_verified_registered BOOLEAN,
  user_verified_last       BOOLEAN,
  backup_eligible          BOOLEAN,
  backup_state             BOOLEAN,
  aaguid                   TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at             TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS centre_passkey_credentials_admin ON centre_passkey_credentials (admin_id);

CREATE TABLE IF NOT EXISTS centre_passkey_challenges (
  challenge_hash TEXT PRIMARY KEY,
  admin_id       TEXT NOT NULL REFERENCES centre_admins(id),
  purpose        TEXT NOT NULL,
  act            TEXT,
  params_hash    TEXT,
  user_handle    TEXT,
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS centre_passkey_challenges_admin ON centre_passkey_challenges (admin_id);
