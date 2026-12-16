-- 048_reminder_mail — MEMBER EMAIL REMINDERS (CONNECT-NOTIFICATION-SETTINGS parts 3 to 5).
--
-- WHAT IT CHANGES. Two more kinds in the outbox: rem_goal and rem_profile, the prompts a member can choose to
-- receive about their own goals and their own public profile (netlify/actions/reminders.mjs). No new table: the
-- settings are one kv row (reminders_settings), a member's choices are one kv row each (rem_prefs:<username>),
-- and the mail itself is mail_outbox, with the delivery state, retry and retention every other kind already has.
--
-- Member email reminders share the outbox: two more kinds, every earlier kind kept. Re-runnable.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile'));
