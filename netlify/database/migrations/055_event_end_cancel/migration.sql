-- 055_event_end_cancel — END / CANCEL AN EVENT (13 November 2026).
--
-- WHAT IT CHANGES. One more kind joins mail_outbox: 'ev_cancel', the email a CANCELLED event
-- sends to everyone signed up for it (his ruling of 13 November 2026, 17:02 CST: cancelling
-- emails everyone signed up; ending sends nothing). The kind is widened onto the constraint
-- the way 048 and 050 widened it — every earlier kind kept, the new one last. Nothing else
-- is altered: an event's ended/cancelled state lives on the event's own record (its status
-- and its closedBy/closedAt stamps), not in a table here.
--
-- THE NUMBER. 053 and 054 are taken by the native-passkey branch in merge pass 4, which
-- lands first; this branch was built off the published main (052) and takes 055 so the two
-- passes cannot collide on a number — the pass-3 lesson (two 051s stopped a deploy).
-- Re-runnable.

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel'));
