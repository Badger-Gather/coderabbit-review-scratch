-- 023_shape_checks — SWP-3 (SCHEMA-7 to SCHEMA-10; addendum 9, Batch 1, 5 October 2026).
--
-- WHAT IT ADDS. Six CHECK constraints, each one a fact the code already assumes and the schema did not hold:
--   people_profile_object   people.profile is a JSON object (SCHEMA-7)
--   prefs_value_object      prefs.value is a JSON object (SCHEMA-7)
--   events_data_object      events.data is a JSON object (SCHEMA-7) — a degenerate row was a nameless event, not an error
--   events_data_id_matches  events.data->>'id', when present, is the row's own id (SCHEMA-8)
--   sessions_tier_known     sessions.tier is one of the three tiers people.tier already allows (SCHEMA-9)
--   progress_year_sane      progress.year is an academic year this site could have, 2020 to 2100 (SCHEMA-10)
--
-- NOT kv.value. The audit proposed the same object check there and said it held for every row; it does not — a member's
-- photo is stored as a JSON STRING (`kvSet("photo:<u>", dataUrl)`), and so is an archived one. A check there would refuse
-- every photo save. Not person_alias.alias either: SCHEMA-10's second gap is a format question its own finding left open.
--
-- NOT VALID, AND THE VALIDATION IS A SEPARATE, DELIBERATE STEP. `NOT VALID` makes Postgres enforce each check on every row
-- written from now on, without reading the rows already there — so this migration cannot fail a deploy over an old row
-- nobody has looked at (a duplicated event that carried its source's id, say). Validating them reads every row and is run
-- by hand, after the counts say it will pass:
--     ALTER TABLE people   VALIDATE CONSTRAINT people_profile_object;
--     ALTER TABLE prefs    VALIDATE CONSTRAINT prefs_value_object;
--     ALTER TABLE events   VALIDATE CONSTRAINT events_data_object;
--     ALTER TABLE events   VALIDATE CONSTRAINT events_data_id_matches;
--     ALTER TABLE sessions VALIDATE CONSTRAINT sessions_tier_known;
--     ALTER TABLE progress VALIDATE CONSTRAINT progress_year_sane;
-- THE WAY BACK is netlify/database/rollbacks/023_shape_checks.sql, run by hand, as 011's and 016's are.
--
-- IDEMPOTENT, because the local rig (netlify/lib/db.mjs) replays every migration.sql on every cold start: each constraint
-- is added only when pg_constraint does not already hold one by that name.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'people_profile_object') THEN
    ALTER TABLE people ADD CONSTRAINT people_profile_object CHECK (jsonb_typeof(profile) = 'object') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prefs_value_object') THEN
    ALTER TABLE prefs ADD CONSTRAINT prefs_value_object CHECK (jsonb_typeof(value) = 'object') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_data_object') THEN
    ALTER TABLE events ADD CONSTRAINT events_data_object CHECK (jsonb_typeof(data) = 'object') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'events_data_id_matches') THEN
    ALTER TABLE events ADD CONSTRAINT events_data_id_matches CHECK (data->>'id' IS NULL OR data->>'id' = id) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sessions_tier_known') THEN
    ALTER TABLE sessions ADD CONSTRAINT sessions_tier_known CHECK (tier IN ('member', 'director', 'super')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'progress_year_sane') THEN
    ALTER TABLE progress ADD CONSTRAINT progress_year_sane CHECK (year BETWEEN 2020 AND 2100) NOT VALID;
  END IF;
END $$;
