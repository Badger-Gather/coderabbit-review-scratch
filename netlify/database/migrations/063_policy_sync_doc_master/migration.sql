-- 063_policy_sync_doc_master — THE GOVERNING DOC IS THE MASTER
-- (POLICY-SYNC-DOC-MASTER, 15 November 2026).
--
-- WHAT IT RETIRES. Nicholas ruled on 15 November 2026 (11:45 CST) that the
-- governing Google Doc is the master copy of Badger Supports' own policy text:
-- the sync runs Doc → Connect only, and nothing in Connect or its Apps Script
-- may write into the Doc ever again, so the Doc's own formatting is never
-- touched. Governing policy text is edited in the Doc itself. That ruling
-- retires the machinery the one-way sync (057) and the two-way build (061)
-- added for the Connect → Doc direction:
--
--   * `policy_sync_queue` (057) — the outbox of texts Connect owed the Doc.
--     Nothing sends any more, so the queue has no reader; the table goes.
--     (Any rows still open in production when this lands were Connect-side
--     copies of texts the Doc now governs; the handoff flags them for
--     Nicholas — the send path is disarmed in Index tools before this
--     migration ever runs there.)
--   * `policy_sync_conflicts` (061) — the held Doc texts of the two-way
--     build's both-sides-moved case. A mapped entry's body can no longer
--     change in Connect (policySave and the bulk apply refuse it), so the
--     case cannot arise: the Doc simply wins and Connect records the
--     revision. The table goes.
--   * The 'pending' and 'conflict' sync states — 'pending' meant "Connect
--     owes the Doc a send" and 'conflict' flagged an unsettled disagreement;
--     both meanings are retired with their machinery. Rows still carrying
--     either state are normalised to 'none' BEFORE the tightened check
--     lands: their text is whatever Connect last held, and the poller's next
--     differing arrival from the Doc replaces it with a revision, as any
--     Doc change does. 'synced' keeps its meaning — the entry's text last
--     came from, or was confirmed against, the Doc — and `sync_body_hash`
--     (061) stays as the baseline that confirmation is recorded against.
--
-- `policy_sync_config` stays: its key is still the credential the Apps
-- Script poller presents. Its url column is the retired writer's address;
-- nothing reads it, and it is left in place so the row's shape does not
-- change under the settings action that still returns it.
--
-- Nothing is asked of anyone: no reason field anywhere, by his standing
-- ruling. Re-runnable.

UPDATE policy_index SET sync_state = 'none'
 WHERE sync_state IN ('pending', 'conflict');

ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced'));

DROP TABLE IF EXISTS policy_sync_conflicts;
DROP TABLE IF EXISTS policy_sync_queue;
