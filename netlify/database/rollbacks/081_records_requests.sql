-- Rollback for 081_records_requests: drop the requests table and take the two records
-- kinds back out of the outbox CHECK (the list returns to exactly migration 077's).
DROP TABLE IF EXISTS records_requests;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing','hir_transition','hir_volunteer',
 'exit_survey'));
