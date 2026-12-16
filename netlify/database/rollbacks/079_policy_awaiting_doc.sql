-- Rollback for 079_policy_awaiting_doc: 'pending' rows first return to the
-- pre-079 reading ('none' — the text is whatever Connect last held), then
-- the tightened 063 check is restored.
UPDATE policy_index SET sync_state = 'none' WHERE sync_state = 'pending';
ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced'));
