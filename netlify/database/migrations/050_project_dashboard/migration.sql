-- 050_project_dashboard — ENGAGEMENT PROJECT DASHBOARD (PROJECT-DASHBOARD).
--
-- WHAT IT CHANGES. New tables for the native Project Dashboard: one row per board (its settings and
-- version), one row per deliverable, its assignees, an explicit event log, content requests with their
-- proposals, request-scoped attachment references (the files themselves live in Google Drive; only the
-- Drive file id and metadata are stored here) and import batches. Six project kinds join mail_outbox so
-- assignment, due, overdue, review, request and decision mail ride the existing outbox, sender, retry
-- and retention. No existing table is altered except that one kind constraint, widened the way 048
-- widened it. Re-runnable.
--
-- OFF BY DEFAULT. Nothing in this migration switches anything on: the feature switch and every board
-- start off (the switch itself is a kv row the code reads as off until a super admin saves it on), real
-- project mail starts off, and lead coordination starts off inside each board's settings.

CREATE TABLE IF NOT EXISTS proj_boards (
  id          TEXT PRIMARY KEY,
  key         TEXT NOT NULL UNIQUE,
  settings    JSONB NOT NULL DEFAULT '{}'::jsonb,
  version     INTEGER NOT NULL DEFAULT 1,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS proj_items (
  id            TEXT PRIMARY KEY,
  board_id      TEXT NOT NULL REFERENCES proj_boards(id),
  name          TEXT NOT NULL,
  format_id     TEXT NOT NULL DEFAULT '',
  category_id   TEXT NOT NULL DEFAULT '',
  legacy_type   TEXT NOT NULL DEFAULT '',
  legacy_content_type TEXT NOT NULL DEFAULT '',
  post_date     DATE,
  status        TEXT NOT NULL DEFAULT 'draft',
  description   TEXT NOT NULL DEFAULT '',
  comments      TEXT NOT NULL DEFAULT '',
  example_url   TEXT NOT NULL DEFAULT '',
  example_label TEXT NOT NULL DEFAULT '',
  output_url    TEXT NOT NULL DEFAULT '',
  output_label  TEXT NOT NULL DEFAULT '',
  output_rev    INTEGER NOT NULL DEFAULT 0,
  source        TEXT NOT NULL DEFAULT 'manual',
  source_meta   JSONB NOT NULL DEFAULT '{}'::jsonb,
  muted         BOOLEAN NOT NULL DEFAULT FALSE,
  request_id    TEXT,
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by    TEXT NOT NULL DEFAULT '',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by    TEXT NOT NULL DEFAULT '',
  assigned_at   TIMESTAMPTZ,
  posted_at     TIMESTAMPTZ,
  posted_by     TEXT NOT NULL DEFAULT '',
  completed_assignees JSONB NOT NULL DEFAULT '[]'::jsonb,
  create_key    TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS proj_items_board ON proj_items (board_id, status, post_date);

CREATE TABLE IF NOT EXISTS proj_item_assignees (
  item_id     TEXT NOT NULL REFERENCES proj_items(id) ON DELETE CASCADE,
  username    TEXT NOT NULL,
  is_lead     BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (item_id, username)
);

CREATE TABLE IF NOT EXISTS proj_events (
  id       TEXT PRIMARY KEY,
  item_id  TEXT NOT NULL REFERENCES proj_items(id) ON DELETE CASCADE,
  kind     TEXT NOT NULL,
  actor    TEXT NOT NULL DEFAULT '',
  at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  meta     JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS proj_events_item ON proj_events (item_id, at);

CREATE TABLE IF NOT EXISTS proj_requests (
  id            TEXT PRIMARY KEY,
  board_id      TEXT NOT NULL REFERENCES proj_boards(id),
  requester     TEXT NOT NULL,
  directorate   TEXT NOT NULL DEFAULT '',
  answers       JSONB NOT NULL DEFAULT '{}'::jsonb,
  status        TEXT NOT NULL DEFAULT 'pending',
  proposal      JSONB NOT NULL DEFAULT '[]'::jsonb,
  proposal_version INTEGER NOT NULL DEFAULT 1,
  creation_key  TEXT UNIQUE,
  created_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_ref_warning BOOLEAN NOT NULL DEFAULT FALSE,
  return_reason TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_by    TEXT NOT NULL DEFAULT '',
  decided_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS proj_requests_board ON proj_requests (board_id, status, created_at);

-- Request references are links only (owner's decision, 12 November 2026): Connect stores the
-- link and its metadata, never a file. state: linked | unreachable (kept, flagged) | removed.
CREATE TABLE IF NOT EXISTS proj_assets (
  id            TEXT PRIMARY KEY,
  request_id    TEXT NOT NULL REFERENCES proj_requests(id) ON DELETE CASCADE,
  owner         TEXT NOT NULL,
  url           TEXT NOT NULL DEFAULT '',
  label         TEXT NOT NULL DEFAULT '',
  state         TEXT NOT NULL DEFAULT 'linked',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS proj_assets_request ON proj_assets (request_id);

CREATE TABLE IF NOT EXISTS proj_import_batches (
  id            TEXT PRIMARY KEY,
  board_id      TEXT NOT NULL REFERENCES proj_boards(id),
  fingerprint   TEXT NOT NULL,
  mapping       JSONB NOT NULL DEFAULT '{}'::jsonb,
  year          INTEGER,
  state         TEXT NOT NULL DEFAULT 'staged',
  confirm_key   TEXT UNIQUE,
  report        JSONB NOT NULL DEFAULT '{}'::jsonb,
  rows          JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by    TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at  TIMESTAMPTZ
);

-- Project mail rides the one outbox: six more kinds, every earlier kind kept.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision'));
