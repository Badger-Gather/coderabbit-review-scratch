-- Badger SPILL — legacy import support. 2026-10-07.
--
-- The supporters active in the v12 workbooks arrive once, through the signed migration op
-- (netlify/actions/service.mjs `migration.*`, driven by apps-script/workbook-sync/Migration.gs).
-- Their response counts for the current program year came from the workbook, not from SPILL, so they
-- are kept here and added to SPILL's own counts when ranking — otherwise every supporter would look
-- equally "rested" on day one and the fairness rule would reset.

ALTER TABLE supporter_years ADD COLUMN IF NOT EXISTS legacy_responses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE supporter_years ADD COLUMN IF NOT EXISTS legacy_last_response_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS legacy_imports (
  id            BIGSERIAL PRIMARY KEY,
  kind          TEXT NOT NULL,
  dry_run       BOOLEAN NOT NULL,
  summary       JSONB NOT NULL,
  key_id        TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO spill_schema (id, version) VALUES (1, 3)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
