-- 057_policy_index — THE POLICY INDEX (POLICY-INDEX, 14 November 2026).
--
-- WHAT IT CHANGES. The register of every policy that governs Badger Supports — the
-- organisation's own (Constitution, Bylaws, Board Policies I–XXVII) and the external
-- rules that bind it (UW–Madison, UW System, ASM, SSFC, statutes) — designed in
-- POLICY-INDEX-DESIGN-2026-11-14.md and settled by Nicholas the same day, then
-- extended by his directions of 21:52–22:07 CST:
--
--   * The full-page view shows the policy ITSELF, verbatim, with no added summary
--     layered on it. Own policies therefore carry their text here (`body`),
--     reproduced exactly from the governing Google Doc at seed and edited directly
--     in Connect afterwards. External policies are link-out entries: `body` stays
--     empty and the page links to the source.
--   * `doc_tab` / `doc_anchor` map an own entry to its section of the one live
--     governing Doc ("LIVE: EXEC: Constitution & Bylaws of Badger Supports (2026)
--     v4"): the tab name and the section's HEADING_1 text ('' = the whole tab).
--     After a text edit, Connect posts the new text to the Apps Script web app
--     Nicholas deploys, which replaces that section. `sync_state` flags the entry
--     ('none' | 'synced' | 'pending'); the queue table below is the never-lost
--     record of what still owes the Doc a copy.
--   * `policy_revisions` keeps the full before/after text of every text edit. The
--     shared `edits` log also records every write with its before-image (the
--     design's rule), but the log shape-redacts long strings by its own standing
--     rule, so the complete text record lives here and the policy page reads both.
--
-- THE NUMBER. `index_no` is the display number designed for this index (his
-- decision 4): a category code and a per-category sequence (GOV-03, MON-12),
-- assigned by the server on create, stable for the life of the entry and never
-- reused after retirement. The citation a member meets in the wild ("Board Policy
-- XVII", "UW-2115") is its own column, display text only — internal numbering has
-- had gaps and duplicates, so it is never a key. The spreadsheet match key is
-- `id`, a plain serial the file carries and a person never types.
--
-- NO DELETE. There is no delete path anywhere in the feature: an entry leaves
-- circulation only by `status` becoming 'Retired', and a row missing from an
-- uploaded spreadsheet changes nothing.
--
-- REVIEW. Own policies are reviewed every spring semester (his decision 3):
-- `next_review` for an own entry lands on 1 April of the spring term the cycle
-- points at, computed in netlify/lib/policies.mjs, never by hand in SQL.
--
-- Re-runnable.

CREATE TABLE IF NOT EXISTS policy_index (
  id                 SERIAL PRIMARY KEY,
  index_no           TEXT NOT NULL UNIQUE,
  title              TEXT NOT NULL,
  citation           TEXT NOT NULL,
  scope              TEXT NOT NULL CHECK (scope IN ('own', 'external')),
  authority          TEXT NOT NULL,
  category           TEXT NOT NULL,
  owner              TEXT NOT NULL,
  approver           TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'Active'
                     CHECK (status IN ('Draft', 'Active', 'Under review', 'Retired')),
  summary            TEXT NOT NULL DEFAULT '',
  body               TEXT NOT NULL DEFAULT '',
  keywords           TEXT NOT NULL DEFAULT '',
  source_url         TEXT NOT NULL,
  source_location    TEXT NOT NULL DEFAULT '',
  doc_tab            TEXT NOT NULL DEFAULT '',
  doc_anchor         TEXT NOT NULL DEFAULT '',
  version            TEXT NOT NULL DEFAULT '',
  approved_date      DATE,
  effective_date     DATE,
  last_reviewed      DATE,
  next_review        DATE,
  review_cycle       TEXT NOT NULL DEFAULT '',
  supersedes         TEXT NOT NULL DEFAULT '',
  superseded_by      TEXT NOT NULL DEFAULT '',
  applies_to         TEXT NOT NULL DEFAULT '',
  notes              TEXT NOT NULL DEFAULT '',
  sync_state         TEXT NOT NULL DEFAULT 'none'
                     CHECK (sync_state IN ('none', 'synced', 'pending')),
  synced_at          TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT NOT NULL DEFAULT '',
  updated_by         TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS policy_index_status_idx   ON policy_index (status);
CREATE INDEX IF NOT EXISTS policy_index_category_idx ON policy_index (category);
CREATE INDEX IF NOT EXISTS policy_index_scope_idx    ON policy_index (scope);

-- The full before/after text of every edit to an own policy's text.
CREATE TABLE IF NOT EXISTS policy_revisions (
  id             SERIAL PRIMARY KEY,
  policy_id      INTEGER NOT NULL REFERENCES policy_index (id),
  body_before    TEXT NOT NULL DEFAULT '',
  body_after     TEXT NOT NULL DEFAULT '',
  edited_by      TEXT NOT NULL DEFAULT '',
  edited_by_name TEXT NOT NULL DEFAULT '',
  edited_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS policy_revisions_policy_idx ON policy_revisions (policy_id, edited_at DESC);

-- What still owes the governing Doc a copy of an edited text. A row is a flag, not
-- a snapshot: a sync always sends the entry's text as it stands when it runs.
CREATE TABLE IF NOT EXISTS policy_sync_queue (
  id         SERIAL PRIMARY KEY,
  policy_id  INTEGER NOT NULL REFERENCES policy_index (id),
  queued_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  queued_by  TEXT NOT NULL DEFAULT '',
  done_at    TIMESTAMPTZ,
  last_error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS policy_sync_queue_open_idx ON policy_sync_queue (policy_id) WHERE done_at IS NULL;

-- The one-row sync configuration: the Apps Script web app's address and the shared
-- key Nicholas sets in both places (POLICY-SYNC-SETUP-2026-11-14.md walks him
-- through it). Read and written only by super-admin actions; the key never leaves
-- the server in a response.
CREATE TABLE IF NOT EXISTS policy_sync_config (
  id  INTEGER PRIMARY KEY CHECK (id = 1),
  url TEXT NOT NULL DEFAULT '',
  key TEXT NOT NULL DEFAULT ''
);
