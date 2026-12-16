-- Badger Supports Intranet — initial schema.
--
-- Written 30 July 2026, replacing the Google Apps Script backend whose data model was
-- "whatever table the header scanner found first". Every table here is declared, named,
-- and keyed. Nothing is discovered at runtime.
--
-- Plain SQL on purpose: no vendor extensions, no ORM. A change of host is a swap.

CREATE TABLE IF NOT EXISTS people (
  username     TEXT PRIMARY KEY,                       -- always the lower-cased wisc.edu address
  name         TEXT        NOT NULL DEFAULT '',        -- as payroll spells it, "First (Nick) Last" allowed
  tier         TEXT        NOT NULL DEFAULT 'member',  -- member | director | super
  active       BOOLEAN     NOT NULL DEFAULT TRUE,
  must_change  BOOLEAN     NOT NULL DEFAULT TRUE,      -- force a password change at next sign-in
  profile      JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT people_tier_known CHECK (tier IN ('member', 'director', 'super'))
);

-- One row per secret a person can sign in with. `kind` is the priority order, and it is the
-- same order Code.gs used: an own password beats an admin reset code, which beats the
-- starting password from the CSV. Only the highest-priority secret present is ever checked —
-- a person who has set their own password can no longer be let in by their starter.
--
-- All three kinds are hashed. Decision 6, 30 July 2026: nobody can read a password back,
-- including the starting password Nicholas typed into the CSV.
CREATE TABLE IF NOT EXISTS credentials (
  username    TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  kind        TEXT        NOT NULL,                    -- own | reset | starter
  algo        TEXT        NOT NULL,                    -- pbkdf2-sha256
  hash        TEXT        NOT NULL,                    -- hex
  salt        TEXT        NOT NULL,                    -- hex
  iterations  INTEGER     NOT NULL,                    -- stored so the cost can be raised later
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (username, kind),
  CONSTRAINT credentials_kind_known CHECK (kind IN ('own', 'reset', 'starter')),
  CONSTRAINT credentials_cost_sane  CHECK (iterations >= 100000)
);

-- Sessions store a HASH of the cookie value, never the value. A copy of this database does
-- not hand anyone a live session. Same design as the Apps Script "Intranet Sessions" tab.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT        PRIMARY KEY,
  username    TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  tier        TEXT        NOT NULL,
  issued_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  last_seen   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions (expires_at);

-- Every sign-in attempt, successful or not, with the reason. This is both the audit trail
-- and the input to the lockout: a brute-force run is visible here as it happens.
--
-- `username` is whatever was typed, not a foreign key — an attempt against an address that
-- does not exist must be logged too, and must be indistinguishable from one that does.
CREATE TABLE IF NOT EXISTS signins (
  id        BIGSERIAL   PRIMARY KEY,
  ts        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  username  TEXT        NOT NULL DEFAULT '',
  ok        BOOLEAN     NOT NULL,
  note      TEXT        NOT NULL DEFAULT '',
  ip        TEXT        NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS signins_user_ts ON signins (username, ts DESC);
CREATE INDEX IF NOT EXISTS signins_ip_ts   ON signins (ip, ts DESC);

-- Per academic year (July-to-June), per person, per item. The year is a column rather than a
-- separate store, so 1 July is a change of key and not a migration: last year stays readable.
CREATE TABLE IF NOT EXISTS progress (
  year       INTEGER     NOT NULL,
  username   TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  module_id  TEXT        NOT NULL,
  item_id    TEXT        NOT NULL,
  done       BOOLEAN     NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (year, username, module_id, item_id)
);

-- Stated preferences only. Never observed behaviour — no click counts, no "popular", no
-- record of what anyone opened. Iron rule 13, and the privacy notice says so in these words.
CREATE TABLE IF NOT EXISTS prefs (
  username   TEXT        PRIMARY KEY REFERENCES people(username) ON DELETE CASCADE,
  value      JSONB       NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
