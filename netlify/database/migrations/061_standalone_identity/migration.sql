-- Badger SPILL — standalone identity (multi-campus Phase 2, W2).
--
-- A campus whose identity provider is standalone keeps its own people: their rows are
-- people.account_kind 'local', created and managed by the campus's own admins in SPILL
-- (Phase 2, W3), never by the intranet sync (which only writes 'intranet' rows). Three
-- tables hold what sign-in needs:
--
-- local_accounts        one row per person who signs in with a password of their own. The
--                       password is only ever stored as an scrypt hash (lib/master.mjs ›
--                       hashPassword): no password is written to this repository, and a
--                       row with no hash yet simply cannot sign in with a password.
-- local_password_tokens set-password links, issued by a campus admin: one-time, a day to
--                       live, and only the token's SHA-256 hash is stored, so a database
--                       read never yields a working link. Issuing a new link retires the
--                       person's earlier unused ones.
-- standalone_identities the link between a person and the subject their campus identity
--                       provider knows them by (OIDC): written at the first sign-in that
--                       matches the roster by address, read on every later one, so the
--                       provider's subject — not the address — is the identity.
--
-- On UW–Madison's instance (identity provider: Connect) nothing writes these tables and
-- no row changes kind; the widened check only admits a value UW never uses.
--
-- Safe to run again.

ALTER TABLE people DROP CONSTRAINT IF EXISTS people_account_kind_ck;
ALTER TABLE people ADD CONSTRAINT people_account_kind_ck CHECK (account_kind IN ('intranet', 'master', 'fixture', 'test', 'local'));

CREATE TABLE IF NOT EXISTS local_accounts (
  person_id           UUID PRIMARY KEY REFERENCES people(id),
  password_hash       TEXT,
  password_changed_at TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS local_password_tokens (
  token_hash TEXT PRIMARY KEY,
  person_id  UUID NOT NULL REFERENCES people(id),
  issued_by  UUID REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS local_password_tokens_person ON local_password_tokens (person_id);

CREATE TABLE IF NOT EXISTS standalone_identities (
  provider   TEXT NOT NULL,
  subject    TEXT NOT NULL,
  person_id  UUID NOT NULL REFERENCES people(id),
  email      TEXT NOT NULL DEFAULT '',
  linked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, subject)
);
CREATE INDEX IF NOT EXISTS standalone_identities_person ON standalone_identities (person_id);

-- The sign-in log's method vocabulary (018) names how a sign-in happened; the standalone
-- doors add theirs. No existing value changes, and UW writes none of the new ones.
ALTER TABLE signin_log DROP CONSTRAINT IF EXISTS signin_log_method_check;
ALTER TABLE signin_log ADD CONSTRAINT signin_log_method_check
  CHECK (method IN ('connect', 'admin', 'admin-connect', 'test', 'dev', 'oidc', 'local'));
