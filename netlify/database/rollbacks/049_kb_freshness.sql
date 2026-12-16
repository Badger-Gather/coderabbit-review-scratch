-- Rollback for 049_kb_freshness: the review queue goes, and kb_alert leaves the outbox kinds.
-- Any queue rows and any unsent kb_alert rows go with it; the library itself is untouched either
-- way (approvals already applied were ordinary library versions, undone by the library's own
-- version history, not by this rollback).
DROP TABLE IF EXISTS kb_review_queue;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile'));
