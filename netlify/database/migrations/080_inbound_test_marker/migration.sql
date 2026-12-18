-- 080 · A test marker on inbound_messages (test-marking gaps, 30 November 2026).
--
-- Every other record that can stand in a queue carries its own Development Mode marker or
-- inherits one from a record it links to: a case (cases.is_test), a person (account_kind
-- 'fixture'), an outbound message (outbound_messages.is_test), a feedback row (migration
-- 076). An inbound message had neither: its test-ness was read off the case, assignment,
-- practice attempt, outbound message or sender it linked to — and an unmatched message
-- links to nothing at all, by definition. The scenario world's unmatched mail (SC-49,
-- SC-69) therefore stood in Today and in Replies & Exceptions with no Test pill, and the
-- workbook's inbound report could not leave it out either.
--
-- The marker is set when the message is filed (inbound.mjs): mail from the test transport,
-- mail about test mail, and anything filed while Development Mode is on — the mode's
-- mailbox files nothing else. It names nobody and links to nothing. Safe to run again:
-- ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE inbound_messages ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
