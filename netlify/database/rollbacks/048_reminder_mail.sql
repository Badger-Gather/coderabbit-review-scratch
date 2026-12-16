-- Rollback for 048_reminder_mail. Run by hand, only after removing the reminder wiring
-- from netlify/actions/mail.mjs, netlify/actions/volunteer.mjs and
-- netlify/functions/api.mjs and the module netlify/actions/reminders.mjs: without them
-- nothing queues these kinds, and with them a queue fails against the restored check.
-- Queued and sent reminder rows go with the kinds; they are prompts, not records, and the
-- settings and member choices stay in kv, unread, if the feature is ever restored.
DELETE FROM mail_outbox WHERE kind IN ('rem_goal','rem_profile');
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert'));
