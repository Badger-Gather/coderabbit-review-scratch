-- 008 · Who agreed to the privacy notice and terms, and to exactly which words.
--
-- NUMBERED 008, NOT 006. The criteria that commissioned this table were written when 005_alias
-- was the last migration and they say `006_*`. 006_signin_geo and 007_signin_retention took
-- those two numbers before this was built, and a migration number is a position in a sequence
-- the platform replays in order — not a name. Renumbering the two that shipped would replay a
-- different history against a live database; taking the next free number costs nothing.
--
-- WHAT A ROW MEANS, stated here because it is the whole value of the table: an account holding
-- a valid session ticked an unticked box and pressed a button, at this time, from this address,
-- against a document whose exact served bytes hash to `text_sha256`. It does NOT prove who was
-- at the keyboard. See the honest limit in netlify/lib/notice.mjs's header, which is the same
-- sentence in repo/docs/ADMIN-GUIDE.md and in the delivery message.
--
-- WHY THE HASH AND NOT JUST THE VERSION. A version string is a label somebody types; the bytes
-- are what the person read. If the notice's prose is edited without the version being bumped —
-- the ordinary human mistake — the version column would say every existing row still covers the
-- new text, and only the hash would disagree. The hash is what makes "they agreed to THIS" a
-- checkable claim rather than an assertion. It is computed at build time from the same
-- post-cleanJson bytes the CDN serves (ops/publish.mjs's noticeDigest), so the repo copy and
-- the served copy cannot hash differently.
--
-- APPEND-ONLY, ENFORCED BY THE DATABASE RATHER THAN BY EVERYONE REMEMBERING. One row per
-- acceptance, never updated, never deleted. The trigger below refuses UPDATE, DELETE and
-- TRUNCATE outright. This is the same reasoning as assertTiers() in netlify/functions/api.mjs:
-- a rule that reports a violation can be skipped, unread or dead, and a rule that refuses to
-- let the statement exist cannot. A consent record that a later migration, a stray admin
-- action or a well-meant clean-up script can quietly rewrite is not evidence of anything.
--
-- WHAT THAT COSTS, said plainly rather than discovered later: this table cannot be trimmed the
-- way 007 trims `signins`. That is deliberate and it is the correct trade — a retention rule
-- that deletes the proof somebody agreed leaves the organisation unable to answer the only
-- question the table exists to answer. If the record ever must go, it is a DROP TRIGGER in a
-- new migration, which is a deliberate, reviewable, dated act rather than an accident.
--
-- SUPERSEDED VERSIONS STAY. When the notice is revised, the new acceptance is a NEW ROW; the
-- old one is not touched. "What did this person agree to in 2026" stays answerable in 2028.
--
-- 004_ack IS NOT THIS, and the names are close enough to be worth separating: that is a
-- nullable `note` column on `progress` holding the name somebody typed against a TRAINING
-- acknowledgement. It records walking a module. This records agreeing to a document.
--
-- IF NOT EXISTS / DROP TRIGGER IF EXISTS: every file here runs on each cold start of the local
-- rig as well as on deploy (netlify/lib/db.mjs replays every migration in order), so it has to
-- be repeatable. CREATE OR REPLACE FUNCTION rather than CREATE, for the same reason.

CREATE TABLE IF NOT EXISTS acceptances (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT NOT NULL,
  doc_id        TEXT NOT NULL,
  version       TEXT NOT NULL,
  text_sha256   TEXT NOT NULL,
  accepted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip            TEXT,
  user_agent    TEXT,
  assent_method TEXT NOT NULL
);

-- The read on the hot path is "the newest row for this account and this document", and it runs
-- inside readSession() on every authenticated request. Without this it is a sequential scan of
-- every acceptance anybody has ever made, on every request, for ever.
CREATE INDEX IF NOT EXISTS acceptances_who_doc
  ON acceptances (username, doc_id, accepted_at DESC, id DESC);

-- The refusal. Statement-level, because TRUNCATE has no rows to fire per-row against and a
-- guard that covered UPDATE and DELETE while leaving TRUNCATE open would be a guard with a
-- door in it.
CREATE OR REPLACE FUNCTION acceptances_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'acceptances is append-only: a consent record may be inserted and read, never changed or removed (migration 008_acceptance)';
END;
$$;

DROP TRIGGER IF EXISTS acceptances_no_change ON acceptances;
CREATE TRIGGER acceptances_no_change
  BEFORE UPDATE OR DELETE OR TRUNCATE ON acceptances
  FOR EACH STATEMENT EXECUTE FUNCTION acceptances_append_only();
