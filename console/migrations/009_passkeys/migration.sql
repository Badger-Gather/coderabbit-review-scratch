-- 009: passkeys replace the per-admin signing keys (Nicholas's ruling,
-- 21 November 2026, modelled on Badger Supports Connect's native passkeys,
-- its migrations 053/054/056). The per-admin Ed25519 signing keys and the
-- credential files that carried them are retired: console_admins loses the
-- recorded public half, and what an admin holds instead is a passkey,
-- enrolled from inside the signed-in console. The centre's own signing key
-- is not a database fact at all — it lives in the console's environment
-- (CONSOLE_CENTRE_KEY) and never in a table.
--
-- The two passkey tables follow Connect's shapes: a credential row holds
-- the raw COSE public key (base64url), the signature counter, the
-- transports, and the record the ceremony reported (the UV bits, the
-- backup flags, the AAGUID, the opaque user handle); a challenge row is
-- keyed by the hex SHA-256 of the challenge — the challenge itself is
-- never stored — and is bound to the admin, a purpose, and, for the
-- step-up purpose, the act and the hash of the act's own parameters, so a
-- verification answers exactly one act and nothing else.
--
-- console_sessions gains auth_at: when this session last proved who holds
-- it (a sign-in, or an in-place re-proof), the freshness the passkey-set
-- changes are gated on. console_signin_attempts gains the method, so
-- passkey attempts are recorded without ever counting toward the password
-- lockout — Connect's standing rule, kept by name in auth.mjs's locked().
CREATE TABLE IF NOT EXISTS console_passkey_credentials (
  credential_id            TEXT PRIMARY KEY,
  admin_id                 TEXT NOT NULL REFERENCES console_admins(id),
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
CREATE INDEX IF NOT EXISTS console_passkey_credentials_admin ON console_passkey_credentials (admin_id);

CREATE TABLE IF NOT EXISTS console_passkey_challenges (
  challenge_hash TEXT PRIMARY KEY,
  admin_id       TEXT NOT NULL REFERENCES console_admins(id),
  purpose        TEXT NOT NULL,
  act            TEXT,
  params_hash    TEXT,
  user_handle    TEXT,
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS console_passkey_challenges_admin ON console_passkey_challenges (admin_id);

ALTER TABLE console_sessions ADD COLUMN IF NOT EXISTS auth_at TIMESTAMPTZ;
ALTER TABLE console_signin_attempts ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'password';
ALTER TABLE console_admins DROP COLUMN IF EXISTS signing_public_key;
