-- 052_passkeys — PASSKEY SIGN-IN THROUGH AUTH0. 12 November 2026 (QUEUE.md PASSKEYS).
-- Renumbered 051 -> 052 on 13 November 2026: 051_mail_hold already held number 51, and Netlify Database
-- validates migration numbers as unique BEFORE applying any of them. The duplicate failed the merge-pass-3
-- deploy at that validation, before either 051 file ran, so nothing was recorded against 051 or 052 in
-- production and this rename strands no applied migration.
--
-- WHY. Nicholas's direction of 12 November 2026, revised the same evening: passkeys come through the
-- Netlify Auth0 extension (docs.netlify.com/extend/install-and-use/setup-guides/auth0), not a
-- hand-rolled WebAuthn build. The extension is Netlify-UI configuration — it links an Auth0 tenant
-- to this site, assigns an application, and writes AUTH0_DOMAIN and AUTH0_CLIENT_ID into the site's
-- environment. Auth0's Universal Login hosts the WebAuthn ceremonies, so NO passkey material of any
-- kind is stored here: no credential ids, no public keys, no counters. What this migration adds is
-- only what Connect needs to run its half of the same pattern Google sign-in (036) already runs:
--
--   auth0_signin_attempts   one row per press of "Sign in with a passkey" or "Add a Passkey". The
--                           state, the browser's binding cookie and the nonce are kept only as
--                           SHA-256; the PKCE verifier is kept as it is, for ten minutes, because
--                           the code exchange needs it. Spent in the statement that reads it, so a
--                           callback replayed or raced is refused. `purpose` is 'signin' (from the
--                           sign-in form) or 'enroll' (from My Account); an enrolment keeps the
--                           username of the signed-in member who started it, and the callback
--                           refuses a return that proves anybody else.
--   auth0_identities        which Auth0 accounts (issuer and subject) belong to which Connect
--                           person. Written only after Auth0 has proved, with a signed and verified
--                           email, an address Connect already holds for that same active person.
--                           More than one per person in principle (never expected: one tenant);
--                           never one subject for two people. Never an alias, an account, a merge
--                           or a role.
--
-- sessions.method needs no change: migration 036 added the column, and 'auth0' simply joins
-- 'password' and 'google' as a value. An Auth0 session skips only the password-only gates (choosing
-- your own password), and stops working the moment passkey sign-in is switched off or its
-- configuration is removed (readSession, netlify/lib/auth.mjs) — the Google treatment, unchanged.
--
-- THE FEATURE IS OFF until the setting `auth0_signin` says otherwise, and that setting is not
-- written here. Additive. Rollback: netlify/database/rollbacks/052_passkeys.sql. IF NOT EXISTS
-- throughout, so a second run changes nothing.

CREATE TABLE IF NOT EXISTS auth0_signin_attempts (
  state_hash    TEXT        PRIMARY KEY,
  binder_hash   TEXT        NOT NULL,
  nonce_hash    TEXT        NOT NULL,
  verifier      TEXT        NOT NULL,
  purpose       TEXT        NOT NULL DEFAULT 'signin',
  username      TEXT        NOT NULL DEFAULT '',
  remember      BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL,
  used_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS auth0_signin_attempts_expires ON auth0_signin_attempts (expires_at);

CREATE TABLE IF NOT EXISTS auth0_identities (
  issuer       TEXT        NOT NULL,
  subject      TEXT        NOT NULL,
  username     TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  email        TEXT        NOT NULL,
  linked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS auth0_identities_user ON auth0_identities (username);
