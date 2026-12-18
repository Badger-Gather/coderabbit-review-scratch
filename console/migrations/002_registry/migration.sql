-- 002: the instance registry (multi-campus Phase 5, W2). One record per
-- instance, the latest health read for each, and the console's own record of
-- every instruction it has sent. Registry and operations data only — a
-- delivery row holds the instruction's kind, its payload hash and the
-- instance's answer, never the payload itself and never case content.
CREATE TABLE IF NOT EXISTS console_instances (
  id           TEXT PRIMARY KEY,            -- the campus id, from its Phase 1 config
  name         TEXT NOT NULL,               -- the university's name
  program_name TEXT NOT NULL,               -- e.g. "Example SPILL"
  domain       TEXT NOT NULL,               -- the instance's public domain
  timezone     TEXT NOT NULL,
  base_url     TEXT NOT NULL DEFAULT '',    -- where the console reaches its /api
  kind         TEXT NOT NULL DEFAULT 'netlify' CHECK (kind IN ('local', 'netlify')),
  local_dir    TEXT NOT NULL DEFAULT '',    -- local instances: the provisioned tree
  env_file     TEXT NOT NULL DEFAULT '',    -- local instances: its instance.env
  release_tag  TEXT NOT NULL DEFAULT '',    -- the release the record says it runs
  pack_version TEXT NOT NULL DEFAULT '',    -- the onboarding pack version (W7)
  source       TEXT NOT NULL DEFAULT 'config' CHECK (source IN ('config', 'provisioning')),
  read_only    BOOLEAN NOT NULL DEFAULT FALSE,  -- UW–Madison: the centre records, never acts
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS console_health (
  instance_id TEXT PRIMARY KEY REFERENCES console_instances(id),
  at          TIMESTAMPTZ NOT NULL,
  ok          BOOLEAN NOT NULL,
  checks      JSONB NOT NULL DEFAULT '[]'::jsonb,
  counts      JSONB NOT NULL DEFAULT '{}'::jsonb,
  detail      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS console_deliveries (
  id          TEXT PRIMARY KEY,             -- the instruction id the instance spent
  instance_id TEXT NOT NULL REFERENCES console_instances(id),
  kind        TEXT NOT NULL,
  admin_name  TEXT NOT NULL,
  payload_sha TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result      JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS console_deliveries_instance_at ON console_deliveries (instance_id, at);
