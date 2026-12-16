-- Rollback for 061_policy_sync_two_way: drop the conflict record, the baseline hash,
-- and the 'conflict' sync state (any conflicted entry falls back to 'pending', the
-- state that says the Doc is still owed a look).
DROP TABLE IF EXISTS policy_sync_conflicts;
UPDATE policy_index SET sync_state = 'pending' WHERE sync_state = 'conflict';
ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced', 'pending'));
ALTER TABLE policy_index DROP COLUMN IF EXISTS sync_body_hash;
