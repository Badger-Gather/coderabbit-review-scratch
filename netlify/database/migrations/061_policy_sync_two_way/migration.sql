-- 061_policy_sync_two_way — THE GOOGLE DOC SYNC LEARNS THE OTHER DIRECTION
-- (POLICY-SYNC-TWO-WAY, 15 November 2026).
--
-- WHAT IT ADDS. Until now the sync ran one way: an own policy edited in Connect was
-- posted to the Apps Script web app, which rewrote that section of the governing Doc
-- (057). Nicholas directed on 15 November 2026 that edits made in the Doc come back:
-- a time-driven Apps Script poller reads each mapped section, and posts the ones that
-- changed to a new key-authenticated Connect action (policySyncFromDoc), which applies
-- the text here and records it in policy_revisions like any other text change.
--
--   * `sync_body_hash` on policy_index — the canonical hash (netlify/lib/policies.mjs,
--     policyTextHash) of the entry's text as it stood at the last completed sync in
--     EITHER direction. It is the baseline both sides compare against: an incoming Doc
--     text whose hash equals the body's is the echo of our own write and changes
--     nothing; a body whose hash still equals the baseline has not moved, so a
--     differing Doc text is the Doc's own change and applies; both differing means
--     both sides moved, which is a conflict, never an overwrite. '' = no sync has
--     completed yet, so there is no baseline.
--   * 'conflict' joins the sync_state values — the flag the Policy Index sync status
--     shows until a super admin settles it (policySyncResolve).
--   * `policy_sync_conflicts` — the Doc text a conflict refused, held verbatim so the
--     person settling it can take the Doc's side without retyping it. One open row
--     per entry; resolution stamps who settled it and which side won ('doc',
--     'connect', or 'moot' — the Doc came to match Connect on its own).
--
-- Nothing is asked of anyone: no reason field anywhere, by his standing ruling.
-- Re-runnable.

ALTER TABLE policy_index ADD COLUMN IF NOT EXISTS sync_body_hash TEXT NOT NULL DEFAULT '';

ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced', 'pending', 'conflict'));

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
