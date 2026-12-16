-- 075_notice_versions_dedupe — ONE LABEL, ONE TEXT: THE FIVE UNRULED LEGAL
-- REVISIONS COME OUT, AND (doc_id, version) BECOMES UNIQUE. 28 November 2026.
--
-- THE RULINGS THIS CARRIES OUT. The database integrity pass (finding C2) found
-- that one version label in this table held several different texts:
-- (legal, 1.0) held two and (legal, 2.1) held five, so the label an acceptance
-- row names did not by itself say which words the member agreed to — only the
-- hash did. Nicholas ruled on 28 November 2026 (21:12 CST) which text is the
-- true one under each label — 1.0 is row id 1, 2.1 is row id 7 — and the same
-- evening (21:19 CST) that the other five rows come out under a migration
-- that lifts migration 009's append-only guard for this one act and restores
-- it, with the unique index the integrity pass proposed (M1) created as part
-- of the same act.
--
-- WHY A MIGRATION AND NOT THE DIRECT WRITE THE RULING FIRST TRIED. The tidy
-- was attempted by hand that evening and the guard refused it, exactly as 009
-- built it to: notice_versions_no_change stops DELETE, UPDATE and TRUNCATE
-- for every role. 009's own header names the only legitimate way past it —
-- "it is a DROP TRIGGER in a new migration — a deliberate, reviewable, dated
-- act rather than an accident." This is that act.
--
-- THE FIVE ROWS ARE ARCHIVED BEFORE THEY ARE ANYWHERE ELSE. All seven legal
-- 1.0 / 2.1 rows were exported in full before the first attempt (Database
-- Integrity repo, snapshots/notice-versions-legal-snapshot-2026-11-28.json,
-- commit dda99f7), this migration deletes nothing it has not first matched
-- against that snapshot — id by id, hash by hash — and the rollback file
-- carries the five rows whole and puts them back with their original ids.
--
-- WHAT IT DOES, IN ONE TRANSACTION. The operative steps run inside a single
-- DO block — one statement, so no runner can commit half of it:
--   1. Counts the rows the ruling names for removal: every (legal, 1.0) row
--      other than the keeper id 1, and every (legal, 2.1) row other than
--      the keeper id 7.
--   2. On a count of exactly 5, and only then: checks both keepers are the
--      rows the ruling named, checks all five hashes against the snapshot,
--      drops the guard trigger, deletes the five rows, and asserts the
--      delete took exactly 5.
--   3. On a count of 0 — this migration already applied, or a fresh database
--      (the local rig replays every file against an empty store) — there is
--      nothing to remove, and it settles at the index and the guard below.
--   4. On any other count it raises and changes nothing: that shape is not
--      the one ruled on, and a human looks before anything is forced — the
--      same discipline migration 066's twin check used.
--   5. Creates notice_versions_doc_version_key, UNIQUE over (doc_id,
--      version) — M1, in the IF NOT EXISTS shape 009 used for
--      notice_versions_doc_hash, and for the same reason.
--   6. Re-creates the guard exactly as 009 wrote it: the same function (also
--      re-stated above the block, word for word) and the same trigger — same
--      name, same events, same statement level.
--
-- WHAT IT COSTS, SAID PLAINLY — TWO THINGS, BOTH DELIBERATE.
--   · Four acceptance rows name a hash this table will no longer hold: two
--     for the unruled 1.0 text, one each for the first and last unruled 2.1
--     texts. No acceptance is changed or removed — a consent row carries its
--     own text_sha256 and still does — but the words behind those four
--     hashes stop being resolvable from this table. They survive in the
--     snapshot and in the rollback file. The other twenty legal 1.0 / 2.1
--     acceptances name the two kept texts and resolve exactly as before.
--   · THE INDEX ENDS REVISIONS INSIDE ONE VERSION. 009 designed the
--     opposite as a normal state: an immaterial fix writes a new row under
--     the SAME version string, and currentNotice() serves the newest row of
--     the version. After this migration the database refuses a second row
--     under any (doc_id, version) — saveNotice's immaterial path, whose
--     ON CONFLICT names only (doc_id, text_sha256), cannot store new words
--     under the current version any more; the save is refused by the
--     database rather than stored. The version must move for the words to
--     move. That is C2's cure taken whole: a label now names exactly one
--     text, in the table and at the save box alike. The suite that protects
--     the old behaviour is protected by ops/suite_notice.mjs: its section 3
--     opens with an immaterial save over the seeded version, and its
--     section 4 checks that an immaterial change keeps its version.
--     Measured on this branch against the pristine bake-in tip (29 passed,
--     0 failed), the suite reads 25 passed, 4 failed — the section 3 save
--     with its two dependent checks, and section 4's immaterial check,
--     each refused with the handler's "Something went wrong." Those red
--     checks are the index working as M1 specified, recorded here so they
--     are read as this migration's known cost, not as a defect in it.
--     Changing the save path to match is a separate, reviewable act,
--     recorded in this build's handoff rather than absorbed silently here.
--
-- NOTHING ELSE IS TOUCHED. No other label, no other document, no other
-- table; acceptances are not read for change and never written; the two
-- kept rows keep their ids, bodies, hashes and mint stamps.
--
-- Rollback: netlify/database/rollbacks/075_notice_versions_dedupe.sql. It
-- drops the index and re-inserts the five rows whole from the snapshot,
-- with their original ids. The guard is not touched by it: a rollback is an
-- INSERT, the one write the guard has always permitted.

-- migration-safety: waive index-not-concurrent — the unique index is part of the ruled
--   act itself (M1: one label, one text), created inside this migration's single
--   transaction on notice_versions, a small table holding a handful of rows per
--   document; nothing is dropped.
-- The guard's function, re-stated word for word from 009 so this file
-- carries the pair it restores. CREATE OR REPLACE with the identical body
-- changes nothing where 009 has already run.
CREATE OR REPLACE FUNCTION notice_versions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'notice_versions is append-only: a revision of the notice may be inserted and read, never changed or removed (migration 009_notice_versions)';
END;
$$;

DO $dedupe$
DECLARE
  n_targets integer;
  n_matched integer;
  n_deleted integer;
BEGIN
  -- 1 · The rows the ruling names for removal, counted before anything moves.
  SELECT count(*) INTO n_targets
    FROM notice_versions
   WHERE (doc_id = 'legal' AND version = '1.0' AND id <> 1)
      OR (doc_id = 'legal' AND version = '2.1' AND id <> 7);

  IF n_targets = 5 THEN
    -- 2 · The keepers must be the rows the ruling named...
    IF NOT EXISTS (SELECT 1 FROM notice_versions
                    WHERE id = 1 AND doc_id = 'legal' AND version = '1.0')
       OR NOT EXISTS (SELECT 1 FROM notice_versions
                        WHERE id = 7 AND doc_id = 'legal' AND version = '2.1') THEN
      RAISE EXCEPTION '075_notice_versions_dedupe: a keeper row (id 1 for legal 1.0, id 7 for legal 2.1) is missing or is not the ruled row — nothing changed';
    END IF;

    -- ...and the five rows to go must be the five rows the snapshot recorded
    -- (Database Integrity repo, commit dda99f7), hash for hash.
    SELECT count(*) INTO n_matched
      FROM notice_versions n
      JOIN (VALUES
        (2,  '22c9929f4eefa7ab3b8b16f87b4e390ae2a5e49090310e234bfea93e076e498a'),
        (6,  '53ae8944d34c0968ae23405d9876d6b717b3bfa0b2ded764652d62181cf54363'),
        (8,  '137c8389377a2e7954702d663e7a0be6c834893ecb53eb81564f291dd93e0467'),
        (9,  'edc0cdc3e9f1a1f554272f721f9de49274c3c76e2dc4d9ec9ca6f134cd420c9f'),
        (10, 'ab528b09168ea38691cb062a7f4442e8d4dc5bcceff5e3f88e1cfb14aac84630')
      ) AS s(id, text_sha256)
        ON s.id = n.id AND s.text_sha256 = n.text_sha256
     WHERE (n.doc_id = 'legal' AND n.version = '1.0' AND n.id <> 1)
        OR (n.doc_id = 'legal' AND n.version = '2.1' AND n.id <> 7);
    IF n_matched <> 5 THEN
      RAISE EXCEPTION '075_notice_versions_dedupe: the five unruled rows do not match the snapshot of 28 November 2026 — nothing changed';
    END IF;

    -- The one lift of the guard, inside this transaction only.
    DROP TRIGGER notice_versions_no_change ON notice_versions;

    DELETE FROM notice_versions
     WHERE (doc_id = 'legal' AND version = '1.0' AND id <> 1)
        OR (doc_id = 'legal' AND version = '2.1' AND id <> 7);
    GET DIAGNOSTICS n_deleted = ROW_COUNT;
    IF n_deleted <> 5 THEN
      RAISE EXCEPTION '075_notice_versions_dedupe: expected to remove exactly 5 rows, removed % — nothing changed', n_deleted;
    END IF;

  ELSIF n_targets = 0 THEN
    -- Already deduped, or a fresh database: nothing to remove. The index and
    -- the guard below are (re)asserted either way, so the file settles.
    NULL;

  ELSE
    RAISE EXCEPTION '075_notice_versions_dedupe: expected the 5 unruled legal texts of the 28 November 2026 ruling (or none, if already applied), found % — nothing changed', n_targets;
  END IF;

  -- 5 · M1: one label, one text, enforced by the database.
  CREATE UNIQUE INDEX IF NOT EXISTS notice_versions_doc_version_key
    ON notice_versions (doc_id, version);

  -- 6 · The guard restored exactly as 009 defined it — same name, same
  -- events, same statement level, the function re-stated above.
  DROP TRIGGER IF EXISTS notice_versions_no_change ON notice_versions;
  CREATE TRIGGER notice_versions_no_change
    BEFORE UPDATE OR DELETE OR TRUNCATE ON notice_versions
    FOR EACH STATEMENT EXECUTE FUNCTION notice_versions_append_only();
END;
$dedupe$;
