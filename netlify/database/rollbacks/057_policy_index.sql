-- Rollback for 057_policy_index: drop the Policy Index tables.
DROP TABLE IF EXISTS policy_sync_config;
DROP TABLE IF EXISTS policy_sync_queue;
DROP TABLE IF EXISTS policy_revisions;
DROP TABLE IF EXISTS policy_index;
