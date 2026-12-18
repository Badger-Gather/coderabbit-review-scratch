-- 079 · Master admin one-time codes replace the starting password and the bootstrap secret
-- (owner's ruling, 28 November 2026).
--
-- The starting password (SPILL_MASTER_PASSWORD, migration 008) was the only route that ever
-- created a master_accounts row and the only recovery an Admin had; the bootstrap secret
-- (SPILL_BOOTSTRAP_SECRET) confirmed the first Associate Director, whose confirmer reached a
-- fresh instance through that same password. Both are replaced by one-time codes held in this
-- table, in the shape of the platform sign-in links and the standalone set-password tokens
-- (only a hash is kept, one use, an expiry where the code travels):
--
--   activation — minted by the operator (ops/master-code.mjs) for an account with no row yet;
--     the holder chooses their own password as they spend it, which creates the row. 7 days.
--   recovery   — minted by the operator for an account that has a row; spending it sets a new
--     password. 24 hours. The recovery authority is unchanged: whoever operates the instance
--     (holds its database) — the same hands that used to set a new starting password.
--   saved      — a set the Admin makes for themselves while signed in (NIST SP 800-63B-4
--     §4.2.1.1 saved recovery codes: at least 64 bits, hashed, single use, no expiry; a new
--     set replaces the old). Spending one sets a new password.
--
-- start_mac goes with the starting password: nothing reads it once the compare is retired.

CREATE TABLE IF NOT EXISTS master_codes (
  id         BIGSERIAL PRIMARY KEY,
  account    TEXT NOT NULL,
  purpose    TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  issued_by  TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  used_at    TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS master_codes_hash ON master_codes (code_hash);
CREATE INDEX IF NOT EXISTS master_codes_account ON master_codes (account, purpose, used_at);

ALTER TABLE master_accounts DROP COLUMN IF EXISTS start_mac;
