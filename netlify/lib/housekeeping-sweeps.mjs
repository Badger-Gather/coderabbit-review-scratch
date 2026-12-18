/* LIVE-DATA CLEANUP SWEEPS (Q-1208) — the standing half of the live-data audit's
 * housekeeping findings (SPILL-AUDIT-LIVE-DATA-2026-12-06 §§6, 9, 10).
 *
 * Records retention is INDEFINITE for SPILL: these sweeps remove only rows that are
 * dead or broken by their own terms — a session past its expiry, an outbox row the
 * workbook has already acknowledged, a topic-comfort row whose source event no
 * longer exists. No record is removed for being old, and nothing outside the three
 * classes named here is touched. The one-time pass over the rows the audit counted
 * is migration 101; these are the standing sweeps that stop the same rows building
 * up again, run from the worker's housekeeping pass (domain/worker.mjs) alongside
 * the stores that already self-clean there (sign-ins, mail opens, bug reports).
 *
 * Every sweep returns how many rows it removed, so housekeeping's own count — the
 * number Sync Now reports — stays honest. */

/* §6 — expired sessions. A staff session past expires_at can never be presented
 * again (sessions.mjs enforces expiry when a session is read), a view-as session
 * past its expiry is the same, and a sign-in request past its expiry can never be
 * spent. All three are deleted outright; the rows that used to be only revoked
 * (staff) or left open (view-as) no longer accumulate.
 *
 * Sign-in requests keep one grace: a request that WAS used is kept for a day past
 * its expiry, as the earlier sweep kept every request for a day — the spent round
 * trip is the record a sign-in problem is diagnosed from. An unused expired
 * request has no such use and goes at expiry. */
export async function sweepExpiredSessions(db, now = new Date()) {
  const out = { staffSessions: 0, viewAsSessions: 0, authRequests: 0 };
  out.staffSessions = (await db.query(
    `DELETE FROM staff_sessions WHERE expires_at < $1`, [now])).rowCount || 0;
  out.viewAsSessions = (await db.query(
    `DELETE FROM view_as_sessions WHERE expires_at < $1`, [now])).rowCount || 0;
  out.authRequests = (await db.query(
    `DELETE FROM auth_requests
      WHERE (used_at IS NULL AND expires_at < $1)
         OR expires_at < $1 - INTERVAL '1 day'`, [now])).rowCount || 0;
  return out;
}

/* §9 — the sync outbox keeps a row only until every consumer of its topic has
 * acknowledged it. Acknowledgement is per consumer and per topic (sync_cursors,
 * reports.mjs › ack; service.mjs › identity.ack): a row is removed only when its
 * sequence is at or below the LOWEST acked_seq held for its topic, so a topic a
 * consumer has never acked keeps every row, and an unacknowledged row is never
 * removed. Rows for a topic with no cursor at all are likewise kept whole. */
export async function sweepAcknowledgedOutbox(db) {
  return (await db.query(
    `DELETE FROM sync_outbox o
      WHERE EXISTS (SELECT 1 FROM sync_cursors c WHERE c.topic = o.topic)
        AND o.seq <= (SELECT MIN(c.acked_seq) FROM sync_cursors c WHERE c.topic = o.topic)`)).rowCount || 0;
}

/* §10 — topic comfort whose source event is gone. A comfort row is written only by
 * applying a readiness event (readiness.mjs › applyTopicForm), so its
 * source_event_id names that event; when the event no longer exists the row is
 * residue — the fixture cleanup that removed the events left the rows the audit
 * counted. Two source ids are not event references at all and are never swept:
 * the test accounts' own rows ('test-account:<topic>', test-accounts.mjs) and the
 * fictional fixtures' literal 'fixture' (ops/fixtures.mjs) — neither points at an
 * event, and both belong to accounts whose comfort must survive housekeeping. */
export async function sweepDanglingTopicComfort(db) {
  return (await db.query(
    `DELETE FROM topic_comfort tc
      WHERE tc.source_event_id <> 'fixture'
        AND tc.source_event_id NOT LIKE 'test-account:%'
        AND NOT EXISTS (SELECT 1 FROM readiness_events e WHERE e.source_event_id = tc.source_event_id)`)).rowCount || 0;
}
