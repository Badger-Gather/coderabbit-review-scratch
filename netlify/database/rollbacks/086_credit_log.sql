-- Rollback for 086_credit_log: drop the credit log table. The note half of the log
-- lives in the quiet handlers' Blobs store under creditlog/<day> keys and is left
-- to age out on its own 30-day prune; nothing else reads those keys.
DROP TABLE IF EXISTS credit_log;
