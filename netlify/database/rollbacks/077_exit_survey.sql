-- Rollback for 077_exit_survey. Run only together with reverting the code that reads what this
-- migration adds: adminSetExitStatus and the status wording read people.exit_kind, the exit survey
-- actions read exit_surveys, and the mail claim joins kind 'exit_survey' — with the code reverted
-- first, dropping the table loses the survey record (any answers already given go with it; export
-- exit_surveys before running this if the answers matter), the column loses which accounts were
-- graduated or fired (their `active` stays false, so access is unchanged: they read as suspended),
-- and the outbox constraint returns to the 071 list, so any exit_survey row still queued must be
-- removed first or the constraint will refuse.
DELETE FROM mail_outbox WHERE kind = 'exit_survey';
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing','hir_transition','hir_volunteer'));
DROP TABLE IF EXISTS exit_surveys;
ALTER TABLE people DROP CONSTRAINT IF EXISTS people_exit_kind_known;
ALTER TABLE people DROP COLUMN IF EXISTS exit_kind;
