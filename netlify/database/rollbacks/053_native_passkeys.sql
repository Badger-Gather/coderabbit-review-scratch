-- Rollback for 053_native_passkeys. Dropping passkey_credentials ends native passkey sign-in
-- completely: every member's passkeys are gone, and the sign-in form falls back to Google and the
-- password, which were never touched. Sessions already opened with method 'passkey' are ordinary
-- sessions; delete the ones you mean to end: DELETE FROM sessions WHERE method = 'passkey'.
-- The mail kind is narrowed back; any passkey_note rows still queued must be removed first or the
-- constraint will refuse them — the DELETE below does that, and it is the only row deletion here.
DELETE FROM mail_outbox WHERE kind = 'passkey_note';
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision'));
DROP TABLE IF EXISTS passkey_challenges;
DROP TABLE IF EXISTS passkey_credentials;
