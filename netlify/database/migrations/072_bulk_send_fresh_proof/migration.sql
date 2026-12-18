-- 072 · Fresh proof for bulk email sends (the owner's split ruling, 23 November 2026:
-- bulk sends get the passkey step-up; Publish does not).
--
-- A bulk send in the portal — an email that goes to many people at once — may run only
-- on a session whose holder proved it is them within the last 15 minutes (the window
-- Connect uses for the same proof). The proof is a passkey held by this portal:
-- passkey_credentials stores one row per enrolled authenticator, passkey_challenges
-- holds the single-use challenge each ceremony starts from, and staff_sessions.auth_at
-- records when the session's holder last genuinely authenticated — at sign-in
-- (createStaffSession stamps it: every session creation is an authentication) and
-- again at each step-up proof. A session opened before this migration carries no
-- stamp and is never fresh: its holder signs in again, once, and enrols a passkey
-- from Your Account.
--
-- The passkey never signs anyone in; it proves freshness for the gated send only.
--
-- Safe to run again: CREATE TABLE / ADD COLUMN IF NOT EXISTS changes nothing the
-- second time.

ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS auth_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS passkey_credentials (
  credential_id TEXT PRIMARY KEY,
  person_id     UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  public_key    TEXT NOT NULL,
  sign_count    BIGINT NOT NULL DEFAULT 0,
  user_handle   TEXT NOT NULL,
  label         TEXT NOT NULL DEFAULT 'Passkey',
  transports    TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS passkey_credentials_person ON passkey_credentials (person_id);

CREATE TABLE IF NOT EXISTS passkey_challenges (
  challenge_hash TEXT PRIMARY KEY,
  person_id      UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  session_hash   TEXT NOT NULL,
  purpose        TEXT NOT NULL CHECK (purpose IN ('register', 'stepup')),
  user_handle    TEXT NOT NULL DEFAULT '',
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
