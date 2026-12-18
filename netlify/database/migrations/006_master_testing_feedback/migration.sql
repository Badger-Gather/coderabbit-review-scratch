-- Badger SPILL — master admin accounts, testing mode, feedback, review notes, training events. 2026-10-07.
--
-- MASTER ADMINS. Two accounts that sign in with a password and an authenticator code instead of the
-- intranet (SPILL_MASTER_ADMINS holds their hashes). Each gets a people row the first time it signs
-- in, so sessions and the audit log work exactly as for everyone else; account_kind says what the row
-- is. A master row has no intranet subject, no supporter record and no role labels, so it is never
-- matched, mailed or listed as a coordinator.
--
-- TESTING MODE. Fictional people loaded for testing are account_kind 'fixture'. They can be signed in
-- as (by a master admin) only while testing mode is on, are matched only to test SPILLs, and are
-- switched off when testing mode is turned off.
ALTER TABLE people ADD COLUMN IF NOT EXISTS account_kind TEXT NOT NULL DEFAULT 'intranet';
ALTER TABLE people ADD COLUMN IF NOT EXISTS master_user TEXT;
DO $$ BEGIN
  ALTER TABLE people ADD CONSTRAINT people_account_kind_ck CHECK (account_kind IN ('intranet','master','fixture'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS people_master_user_uq ON people (master_user) WHERE master_user IS NOT NULL;

-- The last authenticator step each master account used, so a code can't be replayed.
CREATE TABLE IF NOT EXISTS master_signin_state (
  master_user    TEXT PRIMARY KEY,
  last_step      BIGINT NOT NULL DEFAULT 0,
  last_signin_at TIMESTAMPTZ
);

-- A session opened by a master admin "seeing the portal as" a fictional person remembers who opened
-- it, so the banner can offer the way back.
ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS acting_for UUID REFERENCES people(id);

-- Every email testing mode caught instead of sending. Fictional data only; emptied when testing mode
-- is turned off.
CREATE TABLE IF NOT EXISTS test_mailbox (
  id             BIGSERIAL PRIMARY KEY,
  message_id     TEXT NOT NULL,
  kind           TEXT NOT NULL,
  to_address     TEXT NOT NULL,
  subject        TEXT NOT NULL,
  html           TEXT NOT NULL,
  text_body      TEXT NOT NULL,
  captured_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Notes people leave while reviewing the site in testing mode. They stay when testing mode ends.
CREATE TABLE IF NOT EXISTS review_notes (
  id             BIGSERIAL PRIMARY KEY,
  at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  author_id      UUID REFERENCES people(id),
  author_name    TEXT NOT NULL DEFAULT '',
  page           TEXT NOT NULL DEFAULT '',
  view           TEXT NOT NULL DEFAULT '',
  body           TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done'))
);

-- FEEDBACK FROM THE PRIVATE RESPONSE PAGE. Both are optional and stored apart: a rating and a
-- testimonial share nothing, and neither holds a case, a package, a person, an address, a network
-- address or a time finer than the month. Nothing about either is written to the audit log.
CREATE TABLE IF NOT EXISTS experience_ratings (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rating         SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  month          DATE NOT NULL
);
CREATE TABLE IF NOT EXISTS testimonial_submissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  body           TEXT NOT NULL,
  month          DATE NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  decided_by     UUID REFERENCES people(id),
  decided_at     TIMESTAMPTZ
);

-- Student Supporter Training sessions, as the intranet last exported them (spillTrainingEvents).
-- One row per export: the Get involved panel shows the latest.
CREATE TABLE IF NOT EXISTS training_event_snapshots (
  id             BIGSERIAL PRIMARY KEY,
  fetched_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_version TEXT NOT NULL DEFAULT '',
  events         JSONB NOT NULL DEFAULT '[]'::jsonb,
  fictional      BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO settings (key, value) VALUES
  ('testing.enabled',  'false'),
  ('feedback.enabled', 'true')
ON CONFLICT (key) DO NOTHING;

INSERT INTO spill_schema (id, version) VALUES (1, 6)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
