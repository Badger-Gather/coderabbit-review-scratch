-- 065_form_sync (renumbered in Connect pass 3; built as 064 on its branch) — FORM SYNC (15 November 2026).
--
-- WHAT IT ADDS. Three tables for the onboarding and application form sync
-- (netlify/lib/formsync.mjs, netlify/actions/formsync.mjs), modelled on Badger SPILL's
-- workbook sync (badger-spill/apps-script/workbook-sync, docs/contracts/SERVICE-API.md):
--
--   form_sync_events — one row per form response the sync has seen, from the EXEC
--     workbook script or materialised from a public-website submission. The source id is
--     stable (the workbook tab, row and form timestamp; or the submission's ref), so a
--     re-delivery is answered "already" and changes nothing. `occurred_at` is when the
--     form was answered, never when the sync ran. `status` is the event's own state:
--     staged, planned, applied, queued, held, dismissed. Nothing is ever deleted.
--
--   form_sync_fields — one row per person per field the sync manages: the value's hash,
--     where the value came from (connect, application, onboarding) and when that value was
--     set. This is what makes the recency rule mechanical — Connect's values are baselined
--     from the record's own updated_at the first time the sync meets the person, so a form
--     older than the Connect value can never overwrite it.
--
--   form_sync_queue — the resolution queue. One row per issue a person must settle: who it
--     concerns, the kind, the values and dates it shows (payload), its state, and — when it
--     is settled — who settled it, when, and which choice was taken (a code, never a
--     reason: there is no reason field, by his standing ruling against why-recording).
-- Re-runnable.

CREATE TABLE IF NOT EXISTS form_sync_events (
  source_event_id TEXT PRIMARY KEY,
  kind            TEXT NOT NULL DEFAULT '',          -- onboarding | application
  form            TEXT NOT NULL DEFAULT '',          -- onboarding | staff-application | volunteer-application
  email           TEXT NOT NULL DEFAULT '',          -- normalised, the match key
  occurred_at     TIMESTAMPTZ,
  answers         JSONB NOT NULL DEFAULT '{}'::jsonb,
  status          TEXT NOT NULL DEFAULT 'staged',    -- staged | planned | applied | queued | held | dismissed
  detail          JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS form_sync_events_email ON form_sync_events (email, occurred_at);
CREATE INDEX IF NOT EXISTS form_sync_events_status ON form_sync_events (status, received_at);

CREATE TABLE IF NOT EXISTS form_sync_fields (
  username   TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  field      TEXT NOT NULL,
  value_hash TEXT NOT NULL DEFAULT '',
  source     TEXT NOT NULL DEFAULT 'connect',        -- connect | application | onboarding
  source_at  TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (username, field)
);

CREATE TABLE IF NOT EXISTS form_sync_queue (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL DEFAULT '',             -- duplicate_person | value_conflict | newer_value | invalid_value | title_change | unknown_title | duplicate_application | withdrawn | no_account | unmatchable
  email        TEXT NOT NULL DEFAULT '',
  username     TEXT,
  payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  status       TEXT NOT NULL DEFAULT 'open',         -- open | resolved | dismissed
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_by  TEXT NOT NULL DEFAULT '',
  resolved_at  TIMESTAMPTZ,
  resolution   TEXT NOT NULL DEFAULT ''              -- the choice taken, a code — never a reason
);
CREATE INDEX IF NOT EXISTS form_sync_queue_open ON form_sync_queue (status, created_at);
CREATE INDEX IF NOT EXISTS form_sync_queue_email ON form_sync_queue (email);
