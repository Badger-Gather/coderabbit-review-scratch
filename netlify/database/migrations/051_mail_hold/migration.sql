-- 051_mail_hold — HOLDING ONE EMAIL, AND HOLDING ALL SENDING (MAIL-FLATTEN, 12 November 2026).
--
-- WHAT IT CHANGES. Two columns on mail_outbox: held_at and held_by. A super admin can hold one
-- queued email on the Email Activity screen; while held_at is set, no sender is handed the row,
-- whatever its state, and releasing it clears the pair and leaves the row exactly as it was —
-- the arrangement Badger SPILL's outbound queue runs (its held rows are never claimed, and a
-- release re-checks the email as it stands). Every claim path in netlify/actions reads the pair:
-- the core claim in mail.mjs and each family's claimable (volunteer, invites, hiring,
-- reportalerts, reminders, content's review-queue alerts, projects). No state is added: a held
-- email keeps the state it had, so counts, retention and the one-open-email index are untouched.
--
-- THE HOLD ON ALL SENDING is not a column: it is one kv row, `mail_hold`, read by mailTransport
-- the way the Project Dashboard's feature switch is a kv row (050). While it is on, the sender's
-- checks are told nothing is due and its claims are handed nothing, of any kind; email still
-- queues. No row here switches it on.
--
-- ADDITIVE AND SAFE TO RE-RUN. Both columns land only where missing, and every existing row
-- starts unheld.

ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS held_at TIMESTAMPTZ;
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS held_by TEXT NOT NULL DEFAULT '';
