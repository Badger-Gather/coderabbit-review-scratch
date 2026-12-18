-- 087 · Supporter check-ins after sensitive SPILLs.
--
-- The procedure asks the Coordinator to check in with each Supporter who handled a
-- SPILL on a sensitive topic once the SPILL closes. case_checkins is that prompt and
-- its record in one table: one row per SPILL and Supporter, raised when the SPILL
-- closes, marked done when the check-in is recorded. Who it is for, who holds it,
-- who recorded it and when — nothing else is stored: no note column and no reason
-- column, by rule.
--
-- Which topics are sensitive is a setting, not a fixed list in code:
-- cases.sensitive_topics holds topic keys. The seed is the procedure's list; a value
-- an owner has already stored is left alone (ON CONFLICT DO NOTHING).

CREATE TABLE IF NOT EXISTS case_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES cases(id),
  supporter_id UUID NOT NULL REFERENCES people(id),
  coordinator_id UUID REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  done_at TIMESTAMPTZ,
  done_by UUID REFERENCES people(id),
  UNIQUE (case_id, supporter_id)
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS case_checkins_open_idx ON case_checkins (coordinator_id, created_at) WHERE done_at IS NULL;

INSERT INTO settings (key, value) VALUES ('cases.sensitive_topics', '["suicide", "self-harm", "violence", "abuse", "sexual-assault"]')
ON CONFLICT (key) DO NOTHING;
