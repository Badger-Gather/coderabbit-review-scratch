-- 067_event_roster_mail — THE EVENT SIGN-UP ROSTER KIND
-- (Directed by Nicholas, 16 November 2026: an event's contact person is
-- emailed who has signed up, 24 hours before the event starts and again
-- 1 hour before.)
--
-- The roster pair rides the mail registry like every other kind: one new
-- kind, ev_roster, in the events family beside ev_cancel (migration 055).
-- The rows are queued approved by the sweep in netlify/actions/events.mjs
-- while the site switch in Admin › Events › Sign-Ups is on and the
-- contact's own account choice allows them, and the sender takes them only
-- while it runs as directors@, like the cancellation. The outbox
-- constraint is restated in full, as every kind migration does, with
-- ev_roster added last.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster'));
