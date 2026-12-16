ALTER TABLE public_sso_codes DROP COLUMN IF EXISTS activity_method;
ALTER TABLE spill_sso_codes DROP COLUMN IF EXISTS activity_method;
-- Remove metadata readers/writers first. The original sign-in log remains intact.
ALTER TABLE public_sso_codes DROP COLUMN IF EXISTS activity_flow;
ALTER TABLE spill_sso_codes DROP COLUMN IF EXISTS activity_flow;
ALTER TABLE signins DROP CONSTRAINT IF EXISTS signins_activity_object;
ALTER TABLE signins DROP COLUMN IF EXISTS activity;
