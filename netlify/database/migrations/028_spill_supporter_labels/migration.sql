-- Canonical supporter labels requested by the owner on 9 October 2026.
-- No member identities or confidential roster data are embedded here.
-- Existing SPILL assignments select the accounts; a generic title alone grants no role.
-- The block is atomic and repeatable, including its change-history records.
DO $migration$
DECLARE
  supporter_aliases text[] := ARRAY['student supporter', 'student supporters',
    'spill student supporter', 'spill student supporters', 'supporter', 'student',
    'trainee', 'spill trainee'];
  copy_patch jsonb := jsonb_build_object(
    'app:person:role-student-supporter', 'SPILL Student Supporter',
    'app:directory:volunteers', 'Volunteers & Badger SPILL',
    'app:directory:ax-spill-ss', 'SPILL Student Supporter',
    'app:directory:ax-spill-ss-2', 'SPILL Student Supporter');
  prior_copy jsonb;
  next_copy jsonb;
BEGIN
  -- Repair SPILL primary assignments that still carry the former Wellness area.
  -- A substantive title in another directorate never selects an account here.
  WITH before AS MATERIALIZED (
    SELECT p.username, p.profile FROM people p
    WHERE (
      p.profile->>'internalTitle' IN ('Associate Director of Badger SPILL',
        'SPILL Membership Coordinator', 'SPILL Operations Coordinator')
      AND p.profile->>'area' = 'wellness'
    ) OR (
      p.profile->>'directorate' = 'Badger SPILL'
      AND coalesce(p.profile->>'area', '') = ''
      AND lower(btrim(coalesce(p.profile->>'internalTitle', ''))) IN
        ('', 'general volunteer', 'volunteer', 'student supporter',
         'student supporters', 'spill student supporter')
      AND EXISTS (
        SELECT 1 FROM regexp_split_to_table(coalesce(p.profile->>'spillRole', ''),
          '\s*(?:,|;|/|\+|&|\mand\M)\s*', 'i') AS token
        WHERE lower(btrim(token)) = ANY(supporter_aliases)
      )
    )
    FOR UPDATE
  ), changed AS (
    UPDATE people p SET profile = p.profile ||
      jsonb_build_object('directorate', 'Badger SPILL', 'area', 'spill'), updated_at = now()
    FROM before b WHERE p.username = b.username
    RETURNING p.username, b.profile AS prior_profile
  )
  INSERT INTO edits(actor, actor_name, tier, action, label, target, summary, prev, next)
    SELECT 'netlify:migration:028', 'Netlify data migration', 'system',
      'spillDirectorateRepair', 'Badger SPILL directorate correction', username,
      'Corrected the SPILL primary assignment used by directory colors and directorate functions; titles and volunteer status retained.',
      jsonb_build_object('directorate', prior_profile->'directorate', 'area', prior_profile->'area'),
      jsonb_build_object('directorate', 'Badger SPILL', 'area', 'spill') FROM changed;

  WITH before AS MATERIALIZED (
    SELECT p.username, p.profile
    FROM people p
    WHERE EXISTS (
      SELECT 1 FROM regexp_split_to_table(coalesce(p.profile->>'spillRole', ''),
        '\s*(?:,|;|/|\+|&|\mand\M)\s*', 'i') AS token
      WHERE lower(btrim(token)) = ANY(supporter_aliases)
    )
    FOR UPDATE
  ), desired AS (
    SELECT b.username, b.profile,
      (SELECT string_agg(label, ', ' ORDER BY first_position)
       FROM (
         SELECT label, min(position) AS first_position
         FROM (
           SELECT CASE WHEN lower(btrim(token)) = ANY(supporter_aliases)
                       THEN 'SPILL Student Supporter' ELSE btrim(token) END AS label,
                  position
           FROM regexp_split_to_table(coalesce(b.profile->>'spillRole', ''),
             '\s*(?:,|;|/|\+|&|\mand\M)\s*', 'i') WITH ORDINALITY AS parts(token, position)
           WHERE btrim(token) <> ''
         ) labels GROUP BY label
       ) unique_labels) AS spill_role,
      CASE WHEN lower(btrim(coalesce(b.profile->>'internalTitle', ''))) IN
        ('', 'general volunteer', 'volunteer', 'student supporter', 'student supporters',
         'spill student supporters')
        AND b.profile->>'directorate' = 'Badger SPILL'
        AND b.profile->>'area' = 'spill'
        THEN 'SPILL Student Supporter'
        ELSE b.profile->>'internalTitle' END AS title
    FROM before b
  ), patches AS (
    SELECT d.*,
      (CASE WHEN d.profile->>'spillRole' IS DISTINCT FROM d.spill_role
        THEN jsonb_build_object('spillRole', d.spill_role) ELSE '{}'::jsonb END) ||
      (CASE WHEN d.profile->>'internalTitle' IS DISTINCT FROM d.title
        THEN jsonb_build_object('internalTitle', d.title) ELSE '{}'::jsonb END) AS patch
    FROM desired d
  ), changed AS (
    UPDATE people p SET profile = p.profile || c.patch, updated_at = now()
    FROM patches c WHERE p.username = c.username AND c.patch <> '{}'::jsonb
    RETURNING p.username, c.profile AS prior_profile, c.patch
  )
  INSERT INTO edits(actor, actor_name, tier, action, label, target, summary, prev, next)
    SELECT 'netlify:migration:028', 'Netlify data migration', 'system',
      'supporterLabelMigration', 'SPILL Student Supporter label', username,
      'Renamed supporter labels and generic supporter titles. Existing assignments and additional titles retained.',
      (SELECT jsonb_object_agg(key, prior_profile->key) FROM jsonb_object_keys(patch) AS key),
      patch FROM changed;

  SELECT value->'text' INTO prior_copy FROM kv WHERE key = 'overrides' FOR UPDATE;
  prior_copy := coalesce(prior_copy, '{}'::jsonb);
  next_copy := prior_copy || copy_patch;
  IF next_copy IS DISTINCT FROM prior_copy THEN
    INSERT INTO kv(key, value, updated_at)
      VALUES ('overrides', jsonb_build_object('text', copy_patch), now())
    ON CONFLICT(key) DO UPDATE SET
      value = kv.value || jsonb_build_object('text', coalesce(kv.value->'text', '{}'::jsonb) || copy_patch),
      updated_at = now();
    INSERT INTO edits(actor, actor_name, tier, action, label, target, summary, prev, next)
      VALUES ('netlify:migration:028', 'Netlify data migration', 'system',
        'supporterLabelMigration', 'SPILL Student Supporter wording', 'overrides',
        'Renamed the supporter Role suggestion and People filters; updated the directory heading.',
        (SELECT jsonb_object_agg(key, prior_copy->key) FROM jsonb_object_keys(copy_patch) AS key),
        copy_patch);
  END IF;
END;
$migration$;
