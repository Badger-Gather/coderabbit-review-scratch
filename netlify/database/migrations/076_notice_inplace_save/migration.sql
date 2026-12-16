-- 076 · An ordinary save edits the current version in place.
--
-- THE RULING. Nicholas, 28 November 2026: "I only want members to have to
-- accept a new version when I explicitly say so." An ordinary save of a
-- notice therefore edits the current version's own row — same version
-- label, no new row — and only the editor's deliberate Publish as New
-- Version action mints the next label, which is the only act that asks
-- members to agree again. The duplicate-version safeguard from 075 (the
-- unique index on (doc_id, version)) stays: one label still names exactly
-- one row. What changes is what may happen inside that row.
--
-- WHAT THAT COSTS, SAID PLAINLY. 009 built this table append-only so the
-- words behind an acceptance row's hash could never move: an acceptance
-- records (version, text_sha256), and noticeVersionByHash() turns the
-- hash back into words. An in-place edit rewrites the current version's
-- body and hash together, so the words a member agreed to EARLIER IN THE
-- SAME VERSION are no longer held anywhere once an ordinary save corrects
-- them. Their acceptance still counts — accepts() compares versions, and
-- the version did not move — but the superseded words of the current
-- version cannot be produced again. Versions already superseded by a
-- published newer version are not touched by this: the opening below
-- reaches only the one row the sanction names, and the save path only
-- ever names the current one. This is the trade the ruling makes, written
-- here rather than left to be discovered later.
--
-- THE OPENING, AND HOW NARROW IT IS. The guard 009 wrote (restored by
-- 075) refused every UPDATE. It still refuses almost every one:
--   · DELETE and TRUNCATE are refused unconditionally, exactly as before,
--     by the same function under the same trigger name.
--   · UPDATE is refused unless the transaction carries the sanction
--     notice_versions_save_inplace() sets — a transaction-local value
--     naming the one (doc_id, version) row the edit may touch — AND the
--     row being updated is that row, AND the update leaves id, doc_id
--     and version exactly as they were. A version's identity can still
--     never be rewritten; only its words, its fingerprint, its note and
--     its last-editor stamp may move, and only through the one function.
-- The function is the only sanctioned caller: netlify/lib/notice.mjs's
-- saveNotice() calls it with the current version's label, and nothing
-- else in the tree sets the value it sets. set_config(..., true) is
-- transaction-local, so the sanction lives and dies inside the single
-- statement that earned it and cannot leak into a later one. A statement
-- that has not come through the function meets the same refusal 009
-- wrote, word for word.
--
-- REPEATABLE, like every file here: db.mjs replays each migration on a
-- fresh local store, so the functions are CREATE OR REPLACE and every
-- trigger is dropped and recreated.
--
-- Rollback: netlify/database/rollbacks/076_notice_inplace_save.sql. It
-- restores the 009/075 guard exactly and drops the function. It cannot
-- restore words an in-place save replaced — no rollback could; that is
-- the cost stated above, not an oversight in this file.

-- The UPDATE guard. Row-level, because it has to tell one row from
-- another: the sanction names a single (doc_id, version), and an update
-- of any other row — or of that row's identity — is refused with 009's
-- own sentence.
CREATE OR REPLACE FUNCTION notice_versions_inplace_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.id IS DISTINCT FROM NEW.id
     OR OLD.doc_id IS DISTINCT FROM NEW.doc_id
     OR OLD.version IS DISTINCT FROM NEW.version THEN
    RAISE EXCEPTION 'notice_versions is append-only: a revision of the notice may be inserted and read, never changed or removed (migration 009_notice_versions)';
  END IF;
  IF COALESCE(current_setting('app.notice_inplace', true), '')
       <> (OLD.doc_id || ':' || OLD.version) THEN
    RAISE EXCEPTION 'notice_versions is append-only: a revision of the notice may be inserted and read, never changed or removed (migration 009_notice_versions)';
  END IF;
  RETURN NEW;
END;
$$;

-- The one sanctioned in-place edit. Sets the sanction for exactly the
-- (doc_id, version) it was handed, updates that one row, and refuses —
-- changing nothing — if the row is not there to update. Called by
-- netlify/lib/notice.mjs's saveNotice() and by nothing else.
CREATE OR REPLACE FUNCTION notice_versions_save_inplace(
  p_doc_id text, p_version text, p_body text, p_sha256 text, p_note text, p_by text
) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  n integer;
BEGIN
  PERFORM set_config('app.notice_inplace', p_doc_id || ':' || p_version, true);
  UPDATE notice_versions
     SET body = p_body, text_sha256 = p_sha256,
         note = p_note, minted_by = p_by, minted_at = NOW()
   WHERE doc_id = p_doc_id AND version = p_version;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'notice_versions_save_inplace: expected exactly one row at (%, %), updated % — nothing changed', p_doc_id, p_version, n;
  END IF;
  RETURN n;
END;
$$;

-- DELETE and TRUNCATE keep the original refusal: same function, same
-- trigger name, narrowed to the two events that are still refused
-- unconditionally. UPDATE leaves this trigger and gets its own.
DROP TRIGGER IF EXISTS notice_versions_no_change ON notice_versions;
CREATE TRIGGER notice_versions_no_change
  BEFORE DELETE OR TRUNCATE ON notice_versions
  FOR EACH STATEMENT EXECUTE FUNCTION notice_versions_append_only();

DROP TRIGGER IF EXISTS notice_versions_inplace_guard ON notice_versions;
CREATE TRIGGER notice_versions_inplace_guard
  BEFORE UPDATE ON notice_versions
  FOR EACH ROW EXECUTE FUNCTION notice_versions_inplace_guard();
