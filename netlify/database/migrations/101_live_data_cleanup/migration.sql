-- 101 · Live-data cleanup (Q-1208): the one-time pass over the dead and broken rows
-- the live-data audit of 6 December 2026 counted (SPILL-AUDIT-LIVE-DATA-2026-12-06
-- §§5, 6, 9, 10), run once when the set carrying this build publishes — never by
-- hand against production. Records retention is INDEFINITE for SPILL: nothing here
-- removes a record for being old. Each class below removes only what the audit
-- named, on the same terms the standing sweeps in
-- netlify/lib/housekeeping-sweeps.mjs keep applying afterwards, so a database that
-- has already been swept by housekeeping finds nothing for this migration to do.
-- Safe to run again: every statement is bounded to rows still in the dead state
-- it names, and the §5 requeue touches only rows still reading failed.

-- §6 — expired sessions: staff sessions, view-as sessions and sign-in requests
-- past their expiry (68, 7 and 34 rows at audit time). A used sign-in request is
-- kept for a day past expiry, as the earlier housekeeping sweep kept it.
DELETE FROM staff_sessions WHERE expires_at < NOW();
DELETE FROM view_as_sessions WHERE expires_at < NOW();
DELETE FROM auth_requests
 WHERE (used_at IS NULL AND expires_at < NOW())
    OR expires_at < NOW() - INTERVAL '1 day';

-- §9 — sync_outbox rows at or below the workbook acknowledgement (4,415 of 5,662
-- at audit time): a row goes only when its sequence is at or below the lowest
-- acked_seq held for its topic, so an unacknowledged row is never removed.
DELETE FROM sync_outbox o
 WHERE EXISTS (SELECT 1 FROM sync_cursors c WHERE c.topic = o.topic)
   AND o.seq <= (SELECT MIN(c.acked_seq) FROM sync_cursors c WHERE c.topic = o.topic);

-- §10 — the 52 fixture topic_comfort rows whose source_event_id points at a
-- readiness event that no longer exists. Proven fixture the same way the audit
-- proved them: the event reference dangles. Source ids that are not event
-- references (the test accounts' 'test-account:' rows and the fixtures' literal
-- 'fixture') are not this class and are kept.
DELETE FROM topic_comfort tc
 WHERE tc.source_event_id <> 'fixture'
   AND tc.source_event_id NOT LIKE 'test-account:%'
   AND NOT EXISTS (SELECT 1 FROM readiness_events e WHERE e.source_event_id = tc.source_event_id);

-- §5 — the one leadership_sync_queue row left failed with 1 attempt since the
-- 4 December fixture burst. The row is classified by the person it belongs to:
--
--   · Fixture residue — the person's account is a test or fixture account: the
--     queue row is removed, and the removal is recorded in audit_log with its
--     reason, under the system actor, before the row goes. The appointment row
--     is a fixture's own record and is left exactly as it stands.
--   · A real sync — any other failed row is put back on the queue the way the
--     admin's Send Again puts it back (advancement-sync.mjs ›
--     retryAppointmentSync): pending, attempts reset, due now, and the
--     appointment reads pending with it, so the worker's next pass retries it
--     to confirmed. A row whose retry then fails is the worker's ordinary
--     failed state, visible to an admin — not this migration's to force.
INSERT INTO audit_log (actor_id, actor_kind, action, target_type, target_id, outcome, details, is_test)
SELECT NULL, 'system', 'housekeeping.leadership_fixture_removed', 'person', q.person_id::text, 'ok',
       jsonb_build_object('appointment', q.appointment_id::text, 'queueRow', q.id::text,
                          'reason', 'fixture residue: failed leadership sync row of a test/fixture account, removed by the live-data cleanup (Q-1208, migration 101)'),
       TRUE
  FROM leadership_sync_queue q
  JOIN people p ON p.id = q.person_id
 WHERE q.status = 'failed' AND p.account_kind IN ('test', 'fixture');

DELETE FROM leadership_sync_queue q
 USING people p
 WHERE p.id = q.person_id
   AND q.status = 'failed' AND p.account_kind IN ('test', 'fixture');

UPDATE leadership_sync_queue q
   SET status = 'pending', attempts = 0, last_error = '', next_attempt_at = NOW(), updated_at = NOW()
  FROM people p
 WHERE p.id = q.person_id
   AND q.status = 'failed' AND p.account_kind NOT IN ('test', 'fixture');

UPDATE leadership_appointments a
   SET sync_status = 'pending', sync_attempts = 0, sync_last_error = '', updated_at = NOW()
 WHERE a.sync_status = 'failed'
   AND EXISTS (SELECT 1 FROM leadership_sync_queue q
                WHERE q.appointment_id = a.id AND q.status = 'pending')
   AND EXISTS (SELECT 1 FROM people p
                WHERE p.id = a.person_id AND p.account_kind NOT IN ('test', 'fixture'));
