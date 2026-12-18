-- Multi-campus Phase 3 (W2): the first-run setup record. One row per completed
-- wizard step (netlify/lib/setup.mjs); the 'open' row is the instance's go-live.
-- The uw-madison instance predates the wizard and holds no rows: it is open by
-- fact, and setup.mjs says so without reading this table.
CREATE TABLE IF NOT EXISTS setup_progress (
  step TEXT PRIMARY KEY,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_by TEXT NOT NULL
);
