-- 066_policy_dedupe_numbering — THE REGISTER, SINGLED, AND NUMBERED OUR WAY
-- (POLICY-INDEX dedupe + BSS numbering, 15 November 2026).
--
-- TWO RULINGS LAND HERE. Nicholas ruled on 15 November 2026 (~20:26 CST) that the
-- Policy Index register — doubled when the 90-row seed workbook was applied twice —
-- is reduced to one copy of each policy, keeping the lower `id` of each citation
-- pair (POLICY-INDEX-DEDUPE-PLAN-2026-11-15.md). The same evening (~21:34–21:39
-- CST) he ruled the numbering: external policies are never given a Connect index
-- number and are always shown by their own number (SYS 820, UW-3039, RPD 14-6);
-- only Badger Supports' own policies get an assigned number, in the adopted BSS
-- scheme — BSS-101 upward in hundred-blocks by register category, the Constitution
-- at BSS-101 and the Bylaws at BSS-102, Board Policies placed in their category
-- blocks in Roman-numeral order, a number permanent once assigned and never reused
-- after retirement (POLICY-NUMBERING-PROPOSAL-2026-11-15.md, adopted).
--
-- WHAT IT DOES, IN ORDER.
--   1. Archives first, always: the FULL register is copied into
--      `policy_index_archive` before anything changes, and the child rows of any
--      row later removed are copied into `policy_revisions_archive` /
--      `policy_freshness_archive`. The archive is the rollback and the record:
--      a removed row is re-inserted from it with its original `id` and
--      `index_no`, and `policy_number_crosswalk` (step 6) keeps the old-to-new
--      mapping the way UW kept its former-number crosswalk in the 2016 SYS
--      consolidation.
--   2. Computes the removal candidates mechanically, in SQL: a row is a
--      candidate only if the lowest-`id` row of its citation agrees with it on
--      all 25 editor fields (the twin check). A pair that differs at deploy time
--      fails the check by construction and STAYS — it is never forced — and is
--      identifiable afterwards from the archive and crosswalk (its two rows
--      remain, numbered as they were).
--   3. Deletes the candidates' `policy_freshness` and `policy_revisions` rows,
--      then the candidate rows themselves. (The sync queue that once referenced
--      register rows is already gone — 063 dropped it.)
--   4. Renumbers the 29 own policies to their BSS numbers, by citation, exactly
--      as placed in the adopted proposal. The BSS number supplements the Doc's
--      own "Board Policy XVI" citation; the citation column is untouched. The
--      number lands on the kept (lowest-id) row of each citation: if a pair
--      survived the twin check, its second copy keeps its old number until the
--      pair is resolved by hand — two rows may never hold one BSS number.
--   5. Strips the externals: their stored `index_no` becomes ''. The column's
--      blanket UNIQUE gives way to a partial unique index over non-empty values,
--      so a number, where one exists, is still unique — and an external simply
--      has none. From this migration on, the create paths assign '' to a new
--      external and the next free BSS number in its category block to a new own
--      policy (netlify/lib/policies.mjs `nextIndexNo`), and the register's
--      screens show no number span for an entry that has none.
--   6. Writes the crosswalk: every archived row, its old number, its number
--      after this migration ('' for a removed duplicate or a stripped external),
--      and the outcome — 'renumbered', 'stripped', or 'removed-duplicate'.
--
-- Renumbered and stripped rows take `updated_at = NOW()`: the row did change at
-- this deploy, and the spreadsheet round-trip's conflict check reads that stamp.
--
-- Nothing here touches the governing Doc, any policy's text, or any row that
-- fails the twin check. Re-runnable: the archive snapshot is taken once, the
-- candidate record is kept, and a later run settles whatever a hand repair has
-- since made removable (the crosswalk refreshes to match).

CREATE TABLE IF NOT EXISTS policy_index_archive (
  id              INTEGER,
  index_no        TEXT,
  title           TEXT,
  citation        TEXT,
  scope           TEXT,
  authority       TEXT,
  category        TEXT,
  owner           TEXT,
  approver        TEXT,
  status          TEXT,
  summary         TEXT,
  body            TEXT,
  keywords        TEXT,
  source_url      TEXT,
  source_location TEXT,
  doc_tab         TEXT,
  doc_anchor      TEXT,
  version         TEXT,
  approved_date   DATE,
  effective_date  DATE,
  last_reviewed   DATE,
  next_review     DATE,
  review_cycle    TEXT,
  supersedes      TEXT,
  superseded_by   TEXT,
  applies_to      TEXT,
  notes           TEXT,
  sync_state      TEXT,
  synced_at       TIMESTAMPTZ,
  sync_body_hash  TEXT,
  created_at      TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ,
  created_by      TEXT,
  updated_by      TEXT,
  archived_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dedupe_outcome  TEXT NOT NULL DEFAULT 'kept'
);
CREATE UNIQUE INDEX IF NOT EXISTS policy_index_archive_id ON policy_index_archive (id);

CREATE TABLE IF NOT EXISTS policy_revisions_archive (
  id             INTEGER,
  policy_id      INTEGER,
  body_before    TEXT,
  body_after     TEXT,
  edited_by      TEXT,
  edited_by_name TEXT,
  edited_at      TIMESTAMPTZ,
  archived_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS policy_revisions_archive_id ON policy_revisions_archive (id);

CREATE TABLE IF NOT EXISTS policy_freshness_archive (
  policy_id       INTEGER,
  mechanism       TEXT,
  source_version  TEXT,
  source_key      TEXT,
  confirmed_key   TEXT,
  page_hash       TEXT,
  baseline_hash   TEXT,
  check_state     TEXT,
  check_note      TEXT,
  last_checked_at TIMESTAMPTZ,
  flagged_at      TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ,
  archived_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS policy_freshness_archive_id ON policy_freshness_archive (policy_id);

CREATE TABLE IF NOT EXISTS policy_number_crosswalk (
  policy_id    INTEGER PRIMARY KEY,
  citation     TEXT NOT NULL,
  old_index_no TEXT NOT NULL,
  new_index_no TEXT NOT NULL DEFAULT '',
  outcome      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS policy_dedupe_candidates (
  policy_id   INTEGER PRIMARY KEY,
  keep_id     INTEGER NOT NULL,
  citation    TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1 · The full-register snapshot (taken once, before anything changes).
INSERT INTO policy_index_archive
  (id, index_no, title, citation, scope, authority, category, owner, approver,
   status, summary, body, keywords, source_url, source_location, doc_tab,
   doc_anchor, version, approved_date, effective_date, last_reviewed,
   next_review, review_cycle, supersedes, superseded_by, applies_to, notes,
   sync_state, synced_at, sync_body_hash, created_at, updated_at, created_by,
   updated_by)
SELECT id, index_no, title, citation, scope, authority, category, owner,
   approver, status, summary, body, keywords, source_url, source_location,
   doc_tab, doc_anchor, version, approved_date, effective_date, last_reviewed,
   next_review, review_cycle, supersedes, superseded_by, applies_to, notes,
   sync_state, synced_at, sync_body_hash, created_at, updated_at, created_by,
   updated_by
  FROM policy_index
 WHERE NOT EXISTS (SELECT 1 FROM policy_index_archive)
ON CONFLICT DO NOTHING;

-- 2 · The twin check: a candidate only where the kept (lowest-id) row of the
-- citation agrees on every editor field. Citation is the pairing key itself.
INSERT INTO policy_dedupe_candidates (policy_id, keep_id, citation)
SELECT r.id, k.id, r.citation
  FROM policy_index r
  JOIN policy_index k
    ON k.citation = r.citation
   AND k.id = (SELECT MIN(id) FROM policy_index p WHERE p.citation = r.citation)
 WHERE r.id > k.id
   AND r.title           IS NOT DISTINCT FROM k.title
   AND r.scope           IS NOT DISTINCT FROM k.scope
   AND r.authority       IS NOT DISTINCT FROM k.authority
   AND r.category        IS NOT DISTINCT FROM k.category
   AND r.owner           IS NOT DISTINCT FROM k.owner
   AND r.approver        IS NOT DISTINCT FROM k.approver
   AND r.status          IS NOT DISTINCT FROM k.status
   AND r.summary         IS NOT DISTINCT FROM k.summary
   AND r.body            IS NOT DISTINCT FROM k.body
   AND r.keywords        IS NOT DISTINCT FROM k.keywords
   AND r.source_url      IS NOT DISTINCT FROM k.source_url
   AND r.source_location IS NOT DISTINCT FROM k.source_location
   AND r.doc_tab         IS NOT DISTINCT FROM k.doc_tab
   AND r.doc_anchor      IS NOT DISTINCT FROM k.doc_anchor
   AND r.version         IS NOT DISTINCT FROM k.version
   AND r.approved_date   IS NOT DISTINCT FROM k.approved_date
   AND r.effective_date  IS NOT DISTINCT FROM k.effective_date
   AND r.last_reviewed   IS NOT DISTINCT FROM k.last_reviewed
   AND r.next_review     IS NOT DISTINCT FROM k.next_review
   AND r.review_cycle    IS NOT DISTINCT FROM k.review_cycle
   AND r.supersedes      IS NOT DISTINCT FROM k.supersedes
   AND r.superseded_by   IS NOT DISTINCT FROM k.superseded_by
   AND r.applies_to      IS NOT DISTINCT FROM k.applies_to
   AND r.notes           IS NOT DISTINCT FROM k.notes
ON CONFLICT DO NOTHING;

-- 3 · The candidates' child rows join the archive before they go anywhere.
INSERT INTO policy_revisions_archive
  (id, policy_id, body_before, body_after, edited_by, edited_by_name, edited_at)
SELECT id, policy_id, body_before, body_after, edited_by, edited_by_name, edited_at
  FROM policy_revisions
 WHERE policy_id IN (SELECT policy_id FROM policy_dedupe_candidates)
ON CONFLICT DO NOTHING;

INSERT INTO policy_freshness_archive
  (policy_id, mechanism, source_version, source_key, confirmed_key, page_hash,
   baseline_hash, check_state, check_note, last_checked_at, flagged_at, updated_at)
SELECT policy_id, mechanism, source_version, source_key, confirmed_key, page_hash,
   baseline_hash, check_state, check_note, last_checked_at, flagged_at, updated_at
  FROM policy_freshness
 WHERE policy_id IN (SELECT policy_id FROM policy_dedupe_candidates)
ON CONFLICT DO NOTHING;

UPDATE policy_index_archive
   SET dedupe_outcome = 'removed-duplicate'
 WHERE id IN (SELECT policy_id FROM policy_dedupe_candidates);

-- 4 · The removal: child rows first (their foreign keys have no cascade), then
-- the candidate rows themselves.
DELETE FROM policy_freshness
 WHERE policy_id IN (SELECT policy_id FROM policy_dedupe_candidates);
DELETE FROM policy_revisions
 WHERE policy_id IN (SELECT policy_id FROM policy_dedupe_candidates);
DELETE FROM policy_index
 WHERE id IN (SELECT policy_id FROM policy_dedupe_candidates);

-- 5 · Our own policies take their BSS numbers — the adopted placement, by
-- citation (POLICY-NUMBERING-PROPOSAL-2026-11-15.md §(c)).
UPDATE policy_index p
   SET index_no = m.new_no, updated_at = NOW()
  FROM (VALUES
    ('Const. (2026)',       'BSS-101'),
    ('Bylaws (2026)',       'BSS-102'),
    ('Board Policy I',      'BSS-103'),
    ('Board Policy III',    'BSS-104'),
    ('Board Policy IV',     'BSS-105'),
    ('Board Policy VII',    'BSS-106'),
    ('Board Policy IX',     'BSS-107'),
    ('Board Policy XI',     'BSS-108'),
    ('Board Policy XVII',   'BSS-109'),
    ('Board Policy V',      'BSS-301'),
    ('Board Policy XXI',    'BSS-302'),
    ('Board Policy XXII',   'BSS-303'),
    ('Board Policy XXV',    'BSS-304'),
    ('Board Policy XII',    'BSS-401'),
    ('Board Policy XIII',   'BSS-402'),
    ('Board Policy XIV',    'BSS-403'),
    ('Board Policy XVI',    'BSS-404'),
    ('Board Policy XXIII',  'BSS-405'),
    ('Board Policy XVIII',  'BSS-501'),
    ('Board Policy XXIV',   'BSS-502'),
    ('Board Policy XXVI',   'BSS-503'),
    ('Board Policy X',      'BSS-601'),
    ('Board Policy XIX',    'BSS-602'),
    ('Board Policy XX',     'BSS-603'),
    ('Board Policy XXVII',  'BSS-604'),
    ('Board Policy VIII',   'BSS-701'),
    ('Board Policy XV',     'BSS-702'),
    ('Board Policy II',     'BSS-901'),
    ('Board Policy VI',     'BSS-902')
  ) AS m(citation, new_no)
 WHERE p.citation = m.citation
   AND p.scope = 'own'
   AND p.id = (SELECT MIN(q.id) FROM policy_index q WHERE q.citation = p.citation);

-- 6 · The externals are stripped: no Connect number, shown by their own
-- citation only. Uniqueness now guards the numbers that exist.
ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_index_no_key;
CREATE UNIQUE INDEX IF NOT EXISTS policy_index_index_no_unique
  ON policy_index (index_no) WHERE index_no <> '';
UPDATE policy_index
   SET index_no = '', updated_at = NOW()
 WHERE scope = 'external';

-- 7 · The crosswalk: every archived row, old number to new, with its outcome.
INSERT INTO policy_number_crosswalk (policy_id, citation, old_index_no, new_index_no, outcome)
SELECT a.id, a.citation, a.index_no,
       CASE WHEN a.dedupe_outcome = 'removed-duplicate' THEN ''
            ELSE COALESCE(p.index_no, '') END,
       CASE WHEN a.dedupe_outcome = 'removed-duplicate' THEN 'removed-duplicate'
            WHEN a.scope = 'own' AND COALESCE(p.index_no, '') LIKE 'BSS-%' THEN 'renumbered'
            WHEN a.scope = 'own' THEN 'kept-duplicate'
            ELSE 'stripped' END
  FROM policy_index_archive a
  LEFT JOIN policy_index p ON p.id = a.id
ON CONFLICT (policy_id) DO UPDATE
   SET new_index_no = EXCLUDED.new_index_no, outcome = EXCLUDED.outcome;
