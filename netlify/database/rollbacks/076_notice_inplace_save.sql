-- Rollback for 076_notice_inplace_save.
--
-- Restores the guard exactly as 009 wrote it and 075 restored it — one
-- statement-level trigger refusing UPDATE, DELETE and TRUNCATE through
-- notice_versions_append_only(), which 076 never dropped — and removes
-- the sanctioned in-place path 076 added.
--
-- Words an in-place save replaced while 076 stood are NOT restored:
-- they exist nowhere once replaced. That is the cost the migration's
-- own header states, not an omission here.

DROP TRIGGER IF EXISTS notice_versions_inplace_guard ON notice_versions;
DROP FUNCTION IF EXISTS notice_versions_inplace_guard();
DROP FUNCTION IF EXISTS notice_versions_save_inplace(text, text, text, text, text, text);

DROP TRIGGER IF EXISTS notice_versions_no_change ON notice_versions;
CREATE TRIGGER notice_versions_no_change
  BEFORE UPDATE OR DELETE OR TRUNCATE ON notice_versions
  FOR EACH STATEMENT EXECUTE FUNCTION notice_versions_append_only();
