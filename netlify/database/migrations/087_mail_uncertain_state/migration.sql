-- 087 — THE SETTLE'S OWN VERDICT GETS ITS STATE (Q-1309, 13 December 2026).
--
-- Migration 026 spelled the outbox's states in a CHECK, and the settle was not
-- one of the things it imagined: when the sender looks in its Sent folder for
-- an email a stopped run may have sent and does not find it, that miss is not
-- proof the email did not go (the search reads only the newest conversations).
-- Sender version 5 therefore reports the miss as "uncertain", and the site
-- files the email under a state of its own — not failed (a failed email is
-- offered Try Again, and a second send is the harm), not sent, and in no retry
-- path: a person checks it. This migration widens 026's CHECK by that one
-- word. The partial unique index in the same migration — one OPEN email of a
-- kind per person — is deliberately untouched: an unconfirmed email is not
-- one somebody still has to send, so 'uncertain' stays out of the open list
-- there exactly as it stays out of MAIL_OPEN in netlify/lib/mailtpl.mjs.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_state_check;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_state_check
  CHECK (state IN ('pending', 'approved', 'sending', 'sent', 'failed', 'uncertain', 'removed'));
