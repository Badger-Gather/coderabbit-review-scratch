-- 023 · UNDO. Drops the six shape checks migration 023 added. Nothing else changes: the checks never rewrote a row.
--
-- NOT RUN BY ANYTHING, and it lives outside `migrations/` for the reason 011_events.sql and 016_goals.sql give. Run by hand,
-- against the database you mean:
--
--     psql "$DATABASE_URL" -f netlify/database/rollbacks/023_shape_checks.sql

ALTER TABLE people   DROP CONSTRAINT IF EXISTS people_profile_object;
ALTER TABLE prefs    DROP CONSTRAINT IF EXISTS prefs_value_object;
ALTER TABLE events   DROP CONSTRAINT IF EXISTS events_data_object;
ALTER TABLE events   DROP CONSTRAINT IF EXISTS events_data_id_matches;
ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_tier_known;
ALTER TABLE progress DROP CONSTRAINT IF EXISTS progress_year_sane;
