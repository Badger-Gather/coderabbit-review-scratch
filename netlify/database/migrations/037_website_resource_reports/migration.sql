-- 037_website_resource_reports — the public website's three resource reports file beside members' suggestions.
--
-- A report from the website has no account, so `username` may be empty; nothing about who sent it is stored. `source` says
-- where a row came from, `kind` what it is (a change to a resource, a problem with one, a new resource), and `ref` is the
-- website's own reference for one delivery: delivered twice, it is one row.
--
-- ADDITIVE AND SAFE TO RE-RUN. A member's row is unchanged: its username stays, and the two defaults describe it.

ALTER TABLE resource_suggestions ALTER COLUMN username DROP NOT NULL;
ALTER TABLE resource_suggestions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'connect';
ALTER TABLE resource_suggestions ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'update';
ALTER TABLE resource_suggestions ADD COLUMN IF NOT EXISTS ref TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS resource_suggestions_ref_idx ON resource_suggestions (ref) WHERE ref IS NOT NULL;
