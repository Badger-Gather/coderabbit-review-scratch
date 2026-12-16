-- Rollback for 037_website_resource_reports. Run by hand, only after removing the three report forms from publicFormIngest and
-- `source` and `kind` from netlify/actions/suggestions.mjs. EVERY REPORT FROM THE WEBSITE IS DELETED FIRST: a row with no username
-- cannot stay once the column is required again. Members' suggestions are untouched.
DELETE FROM resource_suggestions WHERE username IS NULL;
DROP INDEX IF EXISTS resource_suggestions_ref_idx;
ALTER TABLE resource_suggestions DROP COLUMN IF EXISTS ref;
ALTER TABLE resource_suggestions DROP COLUMN IF EXISTS kind;
ALTER TABLE resource_suggestions DROP COLUMN IF EXISTS source;
ALTER TABLE resource_suggestions ALTER COLUMN username SET NOT NULL;
