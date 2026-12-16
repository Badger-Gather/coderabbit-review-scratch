-- Rollback for 050_project_dashboard. Removes the Project Dashboard tables and takes the six project
-- kinds back out of the outbox constraint. The feature is off by default and ships no rows of its own;
-- rolling back a database that already holds project records discards them, which is a decision for
-- the person running it, not something this file decides quietly.
DROP TABLE IF EXISTS proj_import_batches;
DROP TABLE IF EXISTS proj_assets;
DROP TABLE IF EXISTS proj_requests;
DROP TABLE IF EXISTS proj_events;
DROP TABLE IF EXISTS proj_item_assignees;
DROP TABLE IF EXISTS proj_items;
DROP TABLE IF EXISTS proj_boards;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert'));
