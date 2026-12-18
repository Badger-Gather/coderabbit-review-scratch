-- Badger SPILL — "Master Admin" is called "Admin". 2026-10-10.
--
-- The owner (10 October 2026): "Master admin needs to be Admin, change in database". The built-in text
-- already says Admin (portal.role.master); a published text edit on the live site still said Master Admin,
-- and a published edit wins over the built-in text. This publishes one new version of the site's text in
-- which every "Master Admin" reads "Admin" ("a Master Admin" reads "an Admin"), and makes the same change
-- in the unpublished draft. Nothing else changes. When nothing says Master Admin, it does nothing, so it
-- is safe to run again.

DO $$
DECLARE
  h  INTEGER;
  d  JSONB;
  nd JSONB;
BEGIN
  SELECT version INTO h FROM content_heads WHERE scope = 'site';
  IF h IS NOT NULL THEN
    SELECT data INTO d FROM content_versions WHERE scope = 'site' AND version = h;
    IF d IS NOT NULL AND jsonb_typeof(d) = 'object' THEN
      SELECT COALESCE(jsonb_object_agg(key, CASE WHEN jsonb_typeof(value) = 'string'
               THEN to_jsonb(regexp_replace(regexp_replace(value #>> '{}', '\m([Aa]) Master [Aa]dmin', '\1n Admin', 'g'), 'Master [Aa]dmin', 'Admin', 'g'))
               ELSE value END), '{}'::jsonb)
        INTO nd FROM jsonb_each(d);
      IF nd IS DISTINCT FROM d THEN
        INSERT INTO content_versions (scope, version, data, source, based_on, note)
          VALUES ('site', h + 1, nd, 'publish', h, 'Master Admin is called Admin (migration 016)');
        UPDATE content_heads SET version = h + 1, updated_at = NOW() WHERE scope = 'site';
      END IF;
    END IF;
  END IF;

  UPDATE content_drafts SET
    data = (SELECT COALESCE(jsonb_object_agg(key, CASE WHEN jsonb_typeof(value) = 'string'
              THEN to_jsonb(regexp_replace(regexp_replace(value #>> '{}', '\m([Aa]) Master [Aa]dmin', '\1n Admin', 'g'), 'Master [Aa]dmin', 'Admin', 'g'))
              ELSE value END), '{}'::jsonb) FROM jsonb_each(content_drafts.data)),
    revision = revision + 1, updated_at = NOW()
   WHERE scope = 'site' AND jsonb_typeof(data) = 'object' AND data::text ~ 'Master [Aa]dmin';
END $$;
