-- 002: the instance registry (Connect multi-organisation Phase 5). One
-- record per instance, the latest health read for each, and the console's
-- own record of every instruction it has sent. Registry and operations
-- data only — a delivery row holds the instruction's kind, its payload
-- hash and the instance's answer, never the payload itself and never
-- member content. pin_state is read from the instance's own config at
-- registration: 'pinned' when the config pins the centre's public key,
-- 'closed' when it does not.
CREATE TABLE IF NOT EXISTS centre_instances (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  program_name TEXT NOT NULL,
  domain       TEXT NOT NULL,
  timezone     TEXT NOT NULL,
  base_url     TEXT NOT NULL DEFAULT '',
  kind         TEXT NOT NULL DEFAULT 'netlify' CHECK (kind IN ('local', 'netlify')),
  pin_state    TEXT NOT NULL DEFAULT 'closed' CHECK (pin_state IN ('pinned', 'closed')),
  source       TEXT NOT NULL DEFAULT 'config',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS centre_health (
  instance_id TEXT PRIMARY KEY REFERENCES centre_instances(id),
  at          TIMESTAMPTZ NOT NULL,
  ok          BOOLEAN NOT NULL,
  checks      JSONB NOT NULL DEFAULT '[]'::jsonb,
  counts      JSONB NOT NULL DEFAULT '{}'::jsonb,
  detail      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS centre_deliveries (
  id          TEXT PRIMARY KEY,
  instance_id TEXT NOT NULL REFERENCES centre_instances(id),
  kind        TEXT NOT NULL,
  admin_name  TEXT NOT NULL,
  payload_sha TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result      JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS centre_deliveries_instance_at ON centre_deliveries (instance_id, at);
