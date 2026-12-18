-- 007: onboarding pack state (multi-campus Phase 5, W7). The pack itself —
-- its items and wording — is defined in console/lib/pack.mjs and versioned
-- there; this table holds one campus's checks against one pack version: the
-- item, whether it stands done, and the named admin who checked it. Checking
-- an item asks for no reason and records none.
CREATE TABLE IF NOT EXISTS console_onboarding (
  instance_id TEXT NOT NULL REFERENCES console_instances(id),
  pack_version TEXT NOT NULL,
  item_id     TEXT NOT NULL,
  done        BOOLEAN NOT NULL DEFAULT FALSE,
  by_name     TEXT,
  at          TIMESTAMPTZ,
  PRIMARY KEY (instance_id, pack_version, item_id)
);
