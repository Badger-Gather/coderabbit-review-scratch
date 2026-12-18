-- Badger SPILL — local resources (multi-campus Phase 2, W4).
--
-- A standalone instance's own resource store. The catalogue SPILL serves (resource_items,
-- resource_revisions, resource_snapshots) is unchanged: the standalone resources provider
-- builds its export from these rows and domain/resources.mjs applies it the same way it
-- applies Connect's, so a local resource is offered, versioned and withdrawn by the same
-- machinery, and a package keeps the revision it was approved with.
--
--   origin 'local'   this campus's own resource. Its share lifecycle is the state column:
--                    local → share_requested → shared → retired (Phase 2 spec, W4; the
--                    centre's approval and retirement are recorded here when they land —
--                    the console that sends them is Phase 5).
--   origin 'shared'  a resource another campus shared and the centre distributed. Its
--                    lifecycle is the centre's: it arrives shared, and a distribution that
--                    no longer lists it retires it here.
--   hidden           this campus does not offer the resource, whatever its state — the
--                    campus's own say, independent of the lifecycle (it is how a campus
--                    hides a shared resource locally). Hidden rows leave the export, so
--                    the catalogue withdraws them; packages already sent keep their copy.
--
-- On UW–Madison's instance (resources provider: Connect) nothing writes this table.
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS local_resources (
  resource_id TEXT PRIMARY KEY,
  origin      TEXT NOT NULL DEFAULT 'local' CHECK (origin IN ('local', 'shared')),
  state       TEXT NOT NULL DEFAULT 'local' CHECK (state IN ('local', 'share_requested', 'shared', 'retired')),
  hidden      BOOLEAN NOT NULL DEFAULT FALSE,
  data        JSONB NOT NULL,
  created_by  UUID REFERENCES people(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS local_resources_origin ON local_resources (origin, state);
