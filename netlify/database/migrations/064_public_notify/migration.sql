-- 064_public_notify — THE WEBSITE FORM NOTICE KIND
-- (PUBLIC-SITE-WORKSHOP-NOTIFY, ruled 11 November 2026; built in the second
-- Connect pass, 15 November 2026).
--
-- Programs ruled on 11 November 2026 that each workshop request the website
-- takes emails Programs as it arrives. The website's half is built: its form
-- carries workflow.notify and its outbox holds one mail.notify row per
-- submission until a verified sender releases it to Connect's publicNotify
-- action. Connect's half is this kind: publicNotify queues one pub_notify
-- email per submission, addressed by Connect to the team that owns the
-- form's queue, and the mail registry's automatic path (and its bulk-send
-- hold) carries it like every other kind. The outbox constraint is restated
-- in full, as every kind migration does, with pub_notify added last.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify'));
