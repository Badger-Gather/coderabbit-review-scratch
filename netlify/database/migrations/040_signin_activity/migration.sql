-- Structured authentication and one-time handoff evidence; historical metadata remains unknown.
-- Activity remains excluded from backups/restores. Flow IDs are independent of credential material.
ALTER TABLE signins ADD COLUMN IF NOT EXISTS activity JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE signins DROP CONSTRAINT IF EXISTS signins_activity_object;
ALTER TABLE signins ADD CONSTRAINT signins_activity_object CHECK (jsonb_typeof(activity) = 'object');
ALTER TABLE spill_sso_codes ADD COLUMN IF NOT EXISTS activity_flow TEXT NOT NULL DEFAULT '';
ALTER TABLE public_sso_codes ADD COLUMN IF NOT EXISTS activity_flow TEXT NOT NULL DEFAULT '';
ALTER TABLE spill_sso_codes ADD COLUMN IF NOT EXISTS activity_method TEXT NOT NULL DEFAULT '';
ALTER TABLE public_sso_codes ADD COLUMN IF NOT EXISTS activity_method TEXT NOT NULL DEFAULT '';
