-- Badger SPILL — local training sessions (multi-campus Phase 2, W5).
--
-- A standalone instance's own training sessions: the list the homepage's Get involved
-- panel shows. The standalone training provider exports these rows in the same shape
-- Connect's export uses, and domain/training.mjs snapshots and shows them the same way.
-- Attendance at a session is recorded as readiness evidence (readiness_events, source
-- 'local') — SPILL's own records, as they are on every instance; the requirements and
-- the gate are readiness's, unchanged.
--
-- On UW–Madison's instance (training provider: Connect) nothing writes this table.
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS local_training_sessions (
  session_id  TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  date        DATE NOT NULL,
  end_date    DATE,
  start_time  TEXT NOT NULL DEFAULT '',
  end_time    TEXT NOT NULL DEFAULT '',
  start_utc   TIMESTAMPTZ,
  end_utc     TIMESTAMPTZ,
  location    TEXT NOT NULL DEFAULT '',
  who_for     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  signup_url  TEXT NOT NULL DEFAULT '',
  is_full     BOOLEAN NOT NULL DEFAULT FALSE,
  created_by  UUID REFERENCES people(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS local_training_sessions_date ON local_training_sessions (date);
