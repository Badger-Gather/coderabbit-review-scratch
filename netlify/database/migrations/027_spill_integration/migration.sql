-- 027_spill_integration — BADGER SPILL SIGNS IN THROUGH THE INTRANET. 7 October 2026.
-- Numbered 027 on landing, 9 October 2026 (SPILL-INTRANET): the intranet's own 025_reports and
-- 026_outbox took the two numbers the patch was cut with.
--
-- Delivered from the badger-spill repository (integrations/intranet/). Read
-- integrations/intranet/README.md there before applying; nothing here runs until the owner deploys.
--
-- WHAT IT ADDS, AND WHY EACH ONE.
--
-- 1. people.subject — an opaque, permanent identifier for each person. This site keys people by
--    their lower-cased address, and an address is exactly what changes (a merge, a new account).
--    Badger SPILL links its own records — the permanent supporter ID, onboarding evidence, every
--    response a supporter ever wrote — to THIS value, so an address change can never orphan that
--    history or create a second supporter. It is minted for every existing row here and for every
--    new row by the column default, it is never derived from the address, and a trigger refuses any
--    change to it except the one audited move a merge makes (spill_subject_moves, below).
--
-- 2. people.spill_exported_at — when Badger SPILL was first told about this person. It is how
--    this site knows to tell SPILL when somebody LOSES their SPILL role or their row is deleted,
--    so SPILL can switch their access off. It is not a record of what anybody did.
--
-- 3. spill_sso_codes — the one-time sign-in codes. Stored as SHA-256, sixty seconds to live,
--    spent in the statement that reads them. Swept by the action that writes them.
--
-- 4. spill_service_nonces — the random strings of SPILL's signed requests, kept an hour so a
--    captured request cannot be replayed. Names nobody.
--
-- 5. spill_subject_tombstones — a deleted person SPILL knew about, so the account feed can say
--    "gone". Written by trigger, so no delete path can forget it.
--
-- 6. spill_subject_moves — the audited record of a merge carrying a subject to the kept row.
--
-- 7. spill_accounts_made — the accounts Badger SPILL made for applicants who finished onboarding
--    (owner, 8 October 2026), and for which application. Only these can be given a set-up link.
--
-- 8. spill_setup_links — one-time links for those people to choose their first password. Stored as
--    SHA-256, two hours to live, spent in the statement that sets the password.
--
-- THE PUBLICATION LIST (which resources SPILL may recommend) is a kv row,
-- `spill_resource_publication`, written only by adminSaveSpillPublication. No table for it.
--
-- ROLLBACK: netlify/database/rollbacks/027_spill_integration.sql — outside this tree on purpose.

ALTER TABLE people ADD COLUMN IF NOT EXISTS subject TEXT;
UPDATE people SET subject = 'sub_' || replace(gen_random_uuid()::text, '-', '') WHERE subject IS NULL;
ALTER TABLE people ALTER COLUMN subject SET DEFAULT ('sub_' || replace(gen_random_uuid()::text, '-', ''));
ALTER TABLE people ALTER COLUMN subject SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS people_subject_uq ON people (subject);

ALTER TABLE people ADD COLUMN IF NOT EXISTS spill_exported_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS people_spill_feed ON people (updated_at, username);

CREATE TABLE IF NOT EXISTS spill_subject_moves (
  id               BIGSERIAL   PRIMARY KEY,
  subject          TEXT        NOT NULL,            -- the subject that moved
  from_username    TEXT        NOT NULL,            -- the absorbed account it came from
  to_username      TEXT        NOT NULL,            -- the kept account it now belongs to
  retired_subject  TEXT        NOT NULL,            -- the kept account's own subject, never exported, now unused
  moved_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION people_subject_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.subject IS DISTINCT FROM OLD.subject THEN
    IF NOT EXISTS (
      SELECT 1 FROM spill_subject_moves m
       WHERE m.to_username = NEW.username AND m.subject = NEW.subject AND m.retired_subject = OLD.subject
         AND m.moved_at > NOW() - INTERVAL '1 minute'
    ) THEN
      RAISE EXCEPTION 'people.subject is permanent; only an audited merge may move it (spill_subject_moves)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS people_subject_immutable ON people;
CREATE TRIGGER people_subject_immutable BEFORE UPDATE OF subject ON people
  FOR EACH ROW EXECUTE FUNCTION people_subject_immutable();

CREATE TABLE IF NOT EXISTS spill_subject_tombstones (
  subject     TEXT        PRIMARY KEY,
  username    TEXT        NOT NULL,
  deleted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS spill_subject_tombstones_feed ON spill_subject_tombstones (deleted_at, subject);

CREATE OR REPLACE FUNCTION people_spill_tombstone() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.spill_exported_at IS NOT NULL THEN
    INSERT INTO spill_subject_tombstones (subject, username) VALUES (OLD.subject, OLD.username)
      ON CONFLICT (subject) DO UPDATE SET deleted_at = NOW(), username = EXCLUDED.username;
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS people_spill_tombstone ON people;
CREATE TRIGGER people_spill_tombstone AFTER DELETE ON people
  FOR EACH ROW EXECUTE FUNCTION people_spill_tombstone();

CREATE TABLE IF NOT EXISTS spill_sso_codes (
  code_hash   TEXT        PRIMARY KEY,
  username    TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  subject     TEXT        NOT NULL,
  client      TEXT        NOT NULL,
  redirect    TEXT        NOT NULL,
  challenge   TEXT        NOT NULL,
  nonce       TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS spill_sso_codes_expires ON spill_sso_codes (expires_at);

CREATE TABLE IF NOT EXISTS spill_service_nonces (
  key_id   TEXT        NOT NULL,
  nonce    TEXT        NOT NULL,
  seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (key_id, nonce)
);
CREATE INDEX IF NOT EXISTS spill_service_nonces_seen ON spill_service_nonces (seen_at);

CREATE TABLE IF NOT EXISTS spill_accounts_made (
  username    TEXT        PRIMARY KEY REFERENCES people(username) ON DELETE CASCADE,
  applicant   TEXT        NOT NULL DEFAULT '',          -- SPILL's application reference (AP-…), nothing else
  made_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spill_setup_links (
  token_hash  TEXT        PRIMARY KEY,
  username    TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  return_to   TEXT        NOT NULL DEFAULT '',          -- a Badger SPILL portal address from SPILL_SSO_CLIENTS, or ''
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS spill_setup_links_expires ON spill_setup_links (expires_at);
