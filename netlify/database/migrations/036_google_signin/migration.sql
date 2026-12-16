-- 036_google_signin — GOOGLE-FIRST SIGN-IN. 30 October 2026 (QUEUE.md GOOGLE-SIGNIN).
--
-- WHY. His owner revision of 30 October 2026: when a super admin switches it on and the Google client is configured,
-- ordinary sign-in becomes one email field and Sign In, continued through Google; the existing logo reveals password
-- sign-in for that visit. Connect stays the identity authority, and Google only proves that a person controls an
-- address Connect already has for an active account. The rules are netlify/lib/google-auth.mjs; the actions are
-- netlify/actions/signin.mjs. THE FEATURE IS OFF until the setting `google_signin` says otherwise, and that setting is
-- not written here.
--
--   sessions.method           'password' (every existing row, and every sign-in the old way) or 'google'. A Google
--                             session skips only the password-only gates (choosing your own password), and stops
--                             working the moment Google sign-in is switched off or its configuration is removed
--                             (readSession, netlify/lib/auth.mjs).
--   spill_sso_codes.method    which of the two opened the Connect session a SPILL or website sign-in code was minted
--   public_sso_codes.method   from, so the signed assertion can say so and the other site can refuse a route it has off.
--   google_signin_attempts    one row per press of Sign In. The state, the browser's binding cookie and the nonce are
--                             kept only as SHA-256; the PKCE verifier is kept as it is, for ten minutes, because the
--                             code exchange needs it. Spent in the statement that reads it, so a callback replayed or
--                             raced is refused. `resume` holds where the person was going: a Connect page, or the
--                             signed request of one of the two sign-in doors, revalidated when it is written.
--   google_identities         which Google accounts (issuer and subject) belong to which Connect person. Written only
--                             after Google has proved, with a signed and verified email, an address Connect already
--                             holds for that same active person. More than one per person (a UW account and a Badger
--                             Supports account); never one subject for two people. Never an alias, an account, a merge
--                             or a role.
--
-- Additive. Rollback: netlify/database/rollbacks/036_google_signin.sql. IF NOT EXISTS throughout, so a second run
-- changes nothing.

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'password';
ALTER TABLE spill_sso_codes ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'password';
ALTER TABLE public_sso_codes ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'password';
CREATE INDEX IF NOT EXISTS sessions_method ON sessions (method) WHERE method <> 'password';

CREATE TABLE IF NOT EXISTS google_signin_attempts (
  state_hash    TEXT        PRIMARY KEY,
  binder_hash   TEXT        NOT NULL,
  nonce_hash    TEXT        NOT NULL,
  verifier      TEXT        NOT NULL,
  entered_email TEXT        NOT NULL,
  door          TEXT        NOT NULL,
  resume        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  remember      BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL,
  used_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS google_signin_attempts_expires ON google_signin_attempts (expires_at);

CREATE TABLE IF NOT EXISTS google_identities (
  issuer       TEXT        NOT NULL,
  subject      TEXT        NOT NULL,
  username     TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  email        TEXT        NOT NULL,
  hd           TEXT        NOT NULL,
  linked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS google_identities_user ON google_identities (username);
