-- Badger SPILL — the portal's Today list and notification centre. 2026-10-08.
--
-- Today is computed from workflow state that already exists (lib/domain/work.mjs); nothing here is a
-- second copy of a case, an application or a person. Two small tables support it.
--
-- PORTAL NOTIFICATIONS. One row per person per issue (a SPILL, an application, a training session…),
-- recording what that person has already been told about it. Repeated changes to the same issue update
-- the one row (updates + 1), so they group. Reading (read_at) and dismissing (dismissed_at) are the
-- person's own and never change the work; resolved_at is set when the work itself is done or taken by
-- someone else. A row holds a reference (SPILL ID, AP- or practice ID) and a count, never SPILL text, a
-- reply, a name, an address or a phone number. Nothing here sends email: the existing reminders do.
CREATE TABLE IF NOT EXISTS portal_notifications (
  id            BIGSERIAL PRIMARY KEY,
  person_id     UUID NOT NULL REFERENCES people(id),
  task_key      TEXT NOT NULL,
  kind          TEXT NOT NULL,
  sig           TEXT NOT NULL,
  ref           TEXT NOT NULL DEFAULT '',
  count         INTEGER NOT NULL DEFAULT 0,
  href          TEXT NOT NULL DEFAULT '',
  reason        TEXT NOT NULL DEFAULT 'new',
  updates       INTEGER NOT NULL DEFAULT 1,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at       TIMESTAMPTZ,
  dismissed_at  TIMESTAMPTZ,
  resolved_at   TIMESTAMPTZ,
  UNIQUE (person_id, task_key)
);
CREATE INDEX IF NOT EXISTS portal_notifications_unread ON portal_notifications (person_id) WHERE read_at IS NULL AND dismissed_at IS NULL;

-- When each person's notifications started, so the first look after this deploy is not a flood of
-- "new" for work that was already waiting.
CREATE TABLE IF NOT EXISTS portal_notify_state (
  person_id     UUID PRIMARY KEY REFERENCES people(id),
  started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- WHO HAS TAKEN A TASK that has no owner column of its own (an application to review, attendance to
-- record, a supporter to activate…). SPILLs keep cases.current_coordinator and leadership reviews keep
-- assigned_reviewer. A claim counts only while the task is still the same kind of work.
CREATE TABLE IF NOT EXISTS work_claims (
  task_key      TEXT PRIMARY KEY,
  kind          TEXT NOT NULL,
  person_id     UUID NOT NULL REFERENCES people(id),
  claimed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
