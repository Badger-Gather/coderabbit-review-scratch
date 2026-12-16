-- 009 · Every revision of the privacy notice and terms, kept in full.
--
-- WHY A TABLE AND NOT netlify/lib/versions.mjs. That module already stores numbered snapshots
-- for any dataset, and it was read before this was written. It does not fit for one reason and
-- it is fatal here: `VER_KEEP = 12` prunes the oldest version on every write, and the 13th edit
-- would silently delete the text of version 1.0. An acceptance row whose text can no longer be
-- produced is not a record of anything, so a store that drops the oldest is the one shape this
-- table may not have. It also keys on a sequence number, and what an acceptance row records is
-- a HASH — so the lookup that matters, "give me the words behind this digest", would have been
-- a scan. This is a second store rather than a third pattern: versions.mjs keeps ROLLBACK
-- history for editable datasets, this keeps CONSENT history, and the two have opposite
-- retention rules on purpose.
--
-- WHAT A ROW MEANS. At `minted_at`, `minted_by` saved this exact `body` for document `doc_id`.
-- `text_sha256` is the SHA-256 of those bytes. `material` is the PERSON'S judgement, recorded
-- because it cannot be inferred: only a human can say whether a wording change alters what
-- somebody agreed to. `version` is the machine's bookkeeping — unchanged when the edit was
-- immaterial, minor part bumped when it was material.
--
-- THE BODY IS STORED WHOLE, NOT AS A DIGEST AND NOT AS A PATCH. A hash lets you VERIFY a
-- candidate text; it does not let you PRODUCE one. The only way to answer "show me what this
-- person agreed to in 2026" in 2028 is to have kept the words. A patch chain would have to be
-- replayed through whatever the renderer does TODAY, so the day a shape changes every old
-- version quietly becomes a different document — the same reasoning versions.mjs states for
-- snapshots, and it applies twice as hard to a consent record.
--
-- TWO REVISIONS INSIDE ONE VERSION IS A NORMAL STATE. An immaterial fix writes a new row with a
-- new hash and the SAME version string. Both bodies are kept. That is the entire point of the
-- switch: the text moved, nobody is re-prompted, and both texts remain reproducible.
--
-- UNIQUE (doc_id, text_sha256) IS WHAT MAKES SEEDING IDEMPOTENT. The build script has no
-- database, so the built-in body is inserted the first time anything reads the notice, with
-- ON CONFLICT DO NOTHING. A repeat is a no-op rather than a duplicate, on every cold start, for
-- ever. Without it the acceptance rows L2 has ALREADY written against version 1.0 would name a
-- document this database has never held.
--
-- APPEND-ONLY, ENFORCED BY THE DATABASE. Same shape and same reasoning as migration
-- 008_acceptance, which this is modelled on rather than reinvented: a rule that reports a
-- violation can be skipped, unread or dead, and a rule that refuses to let the statement exist
-- cannot. If the text behind a hash could be edited, the hash in an acceptance row would stop
-- meaning anything — the record would say "they agreed to these words" while the words had
-- moved underneath it. Editing the notice is an INSERT here, never an UPDATE.
--
-- WHAT THAT COSTS, said plainly: this table cannot be trimmed. That is deliberate and it is the
-- correct trade for the same reason 008 makes it. If a revision ever must go, it is a DROP
-- TRIGGER in a new migration — a deliberate, reviewable, dated act rather than an accident.
--
-- IF NOT EXISTS / DROP TRIGGER IF EXISTS / CREATE OR REPLACE: netlify/lib/db.mjs replays every
-- migration in order on each cold start of the local rig as well as on deploy, so this file has
-- to be repeatable.

CREATE TABLE IF NOT EXISTS notice_versions (
  id          BIGSERIAL PRIMARY KEY,
  doc_id      TEXT NOT NULL,
  version     TEXT NOT NULL,
  text_sha256 TEXT NOT NULL,
  body        TEXT NOT NULL,
  material    BOOLEAN NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  minted_by   TEXT NOT NULL DEFAULT '',
  minted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The idempotent-seed key, and the reason a repeat insert is a no-op rather than a duplicate.
-- A UNIQUE INDEX rather than a table constraint only because it is repeatable with IF NOT
-- EXISTS; ON CONFLICT (doc_id, text_sha256) infers it either way.
CREATE UNIQUE INDEX IF NOT EXISTS notice_versions_doc_hash
  ON notice_versions (doc_id, text_sha256);

-- "Which revision is current" runs on the gated path of every authenticated request, and
-- "give me the words behind this digest" runs whenever an acceptance row is reproduced. Both
-- are single-row lookups and neither may become a scan of every revision ever written.
CREATE INDEX IF NOT EXISTS notice_versions_doc_newest
  ON notice_versions (doc_id, minted_at DESC, id DESC);

-- The refusal. Statement-level, because TRUNCATE has no rows to fire per-row against and a
-- guard that covered UPDATE and DELETE while leaving TRUNCATE open would be a guard with a
-- door in it.
CREATE OR REPLACE FUNCTION notice_versions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'notice_versions is append-only: a revision of the notice may be inserted and read, never changed or removed (migration 009_notice_versions)';
END;
$$;

DROP TRIGGER IF EXISTS notice_versions_no_change ON notice_versions;
CREATE TRIGGER notice_versions_no_change
  BEFORE UPDATE OR DELETE OR TRUNCATE ON notice_versions
  FOR EACH STATEMENT EXECUTE FUNCTION notice_versions_append_only();
