-- 075 · Indexes for the mail queue's practice and assignment lookups, the email-opens
-- aggregates, and audit-log paging (full-site speed audit, 26 November 2026, findings 9 + 15).
--
-- outbound_messages is the fastest-growing table in the portal — one row for every email
-- SPILL sends — and three hot paths filtered it with no index to serve them:
-- practice.attempt reads a practice SPILL's messages by practice_attempt_id, and the
-- case/package screens read an assignment's messages by assignment_id; both were
-- sequential scans of the whole queue. The email-opens dashboard (mail/opens.mjs ›
-- openFigures) aggregates the sent mail by status and sent_at, which the existing
-- (status, not_before) index cannot serve. And ops.audit pages the audit log
-- ORDER BY id DESC … OFFSET, while audit_log's only index is (at DESC), so the sort
-- key never matched an index as the log grows.
--
-- Indexes only: no table, column or row changes, and no query's results change.
-- Safe to run again: CREATE INDEX IF NOT EXISTS changes nothing the second time.

CREATE INDEX IF NOT EXISTS outbound_practice_attempt ON outbound_messages (practice_attempt_id);
CREATE INDEX IF NOT EXISTS outbound_assignment ON outbound_messages (assignment_id);
CREATE INDEX IF NOT EXISTS outbound_status_sent ON outbound_messages (status, sent_at);
CREATE INDEX IF NOT EXISTS audit_log_id ON audit_log (id DESC);
