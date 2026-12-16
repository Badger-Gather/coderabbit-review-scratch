-- Rollback for 063_policy_sync_doc_master: restore the two-way sync's shape —
-- the conflicts table (as 061 made it), the queue table (as 057 made it) and the
-- four-value sync_state check. The retired rows themselves are not restored:
-- the queue's open sends and any held conflict texts were retired by the
-- ruling, not archived, and a rollback of the schema does not revive them.

CREATE TABLE IF NOT EXISTS policy_sync_conflicts (
  id          SERIAL PRIMARY KEY,
  policy_id   INTEGER NOT NULL REFERENCES policy_index (id),
  doc_text    TEXT NOT NULL DEFAULT '',
  doc_hash    TEXT NOT NULL DEFAULT '',
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT NOT NULL DEFAULT '',
  resolution  TEXT NOT NULL DEFAULT ''
              CHECK (resolution IN ('', 'doc', 'connect', 'moot'))
);
CREATE INDEX IF NOT EXISTS policy_sync_conflicts_open_idx
  ON policy_sync_conflicts (policy_id) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS policy_sync_queue (
  id         SERIAL PRIMARY KEY,
  policy_id  INTEGER NOT NULL REFERENCES policy_index (id),
  queued_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  queued_by  TEXT NOT NULL DEFAULT '',
  done_at    TIMESTAMPTZ,
  last_error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS policy_sync_queue_open_idx
  ON policy_sync_queue (policy_id) WHERE done_at IS NULL;

ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced', 'pending', 'conflict'));
