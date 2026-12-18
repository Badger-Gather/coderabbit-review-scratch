/* Live-data cleanup (Q-1208) — the sweeps and migration 101 against production-shaped
 * rows shaped from the live-data audit of 6 December 2026 (§§5, 6, 9, 10): expired
 * session rows in all three stores, outbox rows at and above the acknowledgement,
 * topic-comfort rows whose source event exists and whose source event is gone, and
 * failed leadership sync rows belonging to a fixture person and to a real one.
 * The counts asserted are the audit's classes, rebuilt at test scale: every dead
 * row goes, every live row stays. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { freshDatabase, closeAdmin, loadApp, seed, sql, personId } from "./helpers.mjs";

let tx, housekeeping, pushAppointments;
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const MIGRATION_101 = fs.readFileSync(path.join(ROOT, "netlify/database/migrations/101_live_data_cleanup/migration.sql"), "utf8");

const count = async (q, params = []) => Number((await sql(q, params))[0].n);
let alex, topicA, topicB, topicC;
let beforeCounts = {};

before(async () => {
  await freshDatabase(); await loadApp(); await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ housekeeping } = await import("../netlify/lib/domain/worker.mjs"));
  ({ pushAppointments } = await import("../netlify/lib/domain/advancement-sync.mjs"));
  alex = await personId("alex.moreno@example.org");
  [{ key: topicA }, { key: topicB }, { key: topicC }] = await sql(`SELECT key FROM topics ORDER BY key LIMIT 3`);

  /* §6 — sessions: an expired staff session revoked and one never revoked, one valid;
   * a view-as session open past expiry, one ended past expiry, one still valid;
   * sign-in requests expired and unused, expired and used an hour ago, expired and
   * used three days ago, and one still live. */
  await sql(`INSERT INTO staff_sessions (token_hash, person_id, expires_at, revoked_at, revoked_reason) VALUES
    ('q1208-staff-exp-revoked', $1, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', 'signed out'),
    ('q1208-staff-exp-open',    $1, NOW() - INTERVAL '2 days', NULL, ''),
    ('q1208-staff-valid',       $1, NOW() + INTERVAL '2 days', NULL, '')`, [alex]);
  await sql(`INSERT INTO view_as_sessions (token_hash, admin_session_hash, admin_id, target_id, expires_at, ended_at) VALUES
    ('q1208-va-exp-open',  'q1208-staff-valid', $1, $1, NOW() - INTERVAL '1 day', NULL),
    ('q1208-va-exp-ended', 'q1208-staff-valid', $1, $1, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'),
    ('q1208-va-valid',     'q1208-staff-valid', $1, $1, NOW() + INTERVAL '1 day', NULL)`, [alex]);
  await sql(`INSERT INTO auth_requests (state_hash, code_verifier, nonce, expires_at, used_at) VALUES
    ('q1208-auth-exp-unused',  'v', 'n', NOW() - INTERVAL '2 days', NULL),
    ('q1208-auth-exp-used-1h', 'v', 'n', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '2 hours'),
    ('q1208-auth-exp-used-3d', 'v', 'n', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
    ('q1208-auth-valid',       'v', 'n', NOW() + INTERVAL '10 minutes', NULL)`);

  /* §9 — outbox: two case_report rows acked at the first one's sequence, one
   * identity row acked in full, and one membership_report row no cursor covers. */
  const seqs = (await sql(`INSERT INTO sync_outbox (topic, record_key) VALUES
    ('case_report', 'q1208-case-a'), ('case_report', 'q1208-case-b'),
    ('identity', 'q1208-identity-a'), ('membership_report', 'q1208-member-a') RETURNING seq`)).map((r) => Number(r.seq));
  await sql(`INSERT INTO sync_cursors (consumer, topic, acked_seq, acked_at) VALUES
    ('workbook-sync', 'case_report', $1, NOW()), ('identity-sync', 'identity', $2, NOW())`, [seqs[0], seqs[2]]);

  /* §10 — comfort: one row on a live event, one on an event that is gone, and the
   * two synthetic sources that are not event references at all. */
  const [comfortPerson] = await sql(`INSERT INTO people (email, name, account_kind) VALUES ('q1208.comfort@example.org', 'Comfort Q1208', 'intranet') RETURNING id`);
  await sql(`INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source, applied_at)
    VALUES ('q1208-evt-live', $1, 'q1208.comfort@example.org', 'topic_form', TRUE, NOW(), '{}'::jsonb, 'workbook', NOW())`, [comfortPerson.id]);
  await sql(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES
    ($1, $2, 2, 'Very Comfortable', NOW(), 'q1208-evt-live'),
    ($1, $3, 1, 'Somewhat Comfortable', NOW(), 'q1208-evt-gone'),
    ($1, $4, 2, 'Very Comfortable', NOW(), 'test-account:' || $4)`, [comfortPerson.id, topicA, topicB, topicC]);
  await sql(`INSERT INTO people (email, name, account_kind) VALUES ('q1208.synthetic@example.org', 'Synthetic Q1208', 'test') RETURNING id`)
    .then(async ([p]) => {
      await sql(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES
        ($1, $2, 2, 'Very Comfortable', NOW(), 'fixture')`, [p.id, topicA]);
    });

  beforeCounts = {
    staffExpired: await count(`SELECT COUNT(*)::int AS n FROM staff_sessions WHERE token_hash LIKE 'q1208-%' AND expires_at < NOW()`),
    viewAsOpenExpired: await count(`SELECT COUNT(*)::int AS n FROM view_as_sessions WHERE token_hash LIKE 'q1208-%' AND ended_at IS NULL AND expires_at < NOW()`),
    authExpiredUnused: await count(`SELECT COUNT(*)::int AS n FROM auth_requests WHERE state_hash LIKE 'q1208-%' AND used_at IS NULL AND expires_at < NOW()`),
    outboxAcked: await count(`SELECT COUNT(*)::int AS n FROM sync_outbox o WHERE o.record_key LIKE 'q1208-%' AND EXISTS (SELECT 1 FROM sync_cursors c WHERE c.topic = o.topic) AND o.seq <= (SELECT MIN(c.acked_seq) FROM sync_cursors c WHERE c.topic = o.topic)`),
    comfortDangling: await count(`SELECT COUNT(*)::int AS n FROM topic_comfort tc WHERE tc.source_event_id = 'q1208-evt-gone'`),
    comfortTotal: await count(`SELECT COUNT(*)::int AS n FROM topic_comfort`),
  };
});
after(async () => { await closeAdmin(); });

test("the audit's classes are present before the sweep, at test scale", async () => {
  assert.deepEqual(beforeCounts, { staffExpired: 2, viewAsOpenExpired: 1, authExpiredUnused: 1, outboxAcked: 2, comfortDangling: 1, comfortTotal: beforeCounts.comfortTotal });
  assert.ok(beforeCounts.comfortTotal >= 3, "the shaped comfort rows exist");
});

test("housekeeping sweeps the expired sessions and keeps every live one", async () => {
  await tx((d) => housekeeping(d));
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM staff_sessions WHERE token_hash LIKE 'q1208-%' AND expires_at < NOW()`), 0, "no expired staff session remains");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM staff_sessions WHERE token_hash = 'q1208-staff-valid' AND revoked_at IS NULL`), 1, "the valid session is untouched");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM view_as_sessions WHERE token_hash LIKE 'q1208-%' AND ended_at IS NULL AND expires_at < NOW()`), 0, "no view-as session stands open past expiry");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM view_as_sessions WHERE token_hash = 'q1208-va-valid' AND ended_at IS NULL`), 1, "the valid view-as session is untouched");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM auth_requests WHERE state_hash LIKE 'q1208-%' AND used_at IS NULL AND expires_at < NOW()`), 0, "no expired unused sign-in request remains");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM auth_requests WHERE state_hash = 'q1208-auth-exp-used-1h'`), 1, "a used request is kept for its day past expiry");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM auth_requests WHERE state_hash = 'q1208-auth-exp-used-3d'`), 0, "a used request past its day goes");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM auth_requests WHERE state_hash = 'q1208-auth-valid'`), 1, "the live request is untouched");
});

test("housekeeping removes acknowledged outbox rows and never an unacknowledged one", async () => {
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM sync_outbox WHERE record_key = 'q1208-case-a'`), 0, "the row at the acknowledgement is removed");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM sync_outbox WHERE record_key = 'q1208-identity-a'`), 0, "the identity row at its acknowledgement is removed");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM sync_outbox WHERE record_key = 'q1208-case-b'`), 1, "the row above the acknowledgement is kept");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM sync_outbox WHERE record_key = 'q1208-member-a'`), 1, "a topic with no acknowledgement keeps every row");
});

test("housekeeping removes the dangling comfort row and keeps the real and synthetic rows", async () => {
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE source_event_id = 'q1208-evt-gone'`), 0, "the fixture residue row is removed");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE source_event_id = 'q1208-evt-live'`), 1, "the row on a live event is kept");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE source_event_id LIKE 'test-account:%'`), 1, "the test accounts' own rows are kept");
  assert.ok(await count(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE source_event_id = 'fixture'`) >= 1, "the fixtures' literal-source rows are kept");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM topic_comfort tc JOIN people p ON p.id = tc.person_id WHERE tc.source_event_id = 'fixture' AND p.email = 'q1208.synthetic@example.org'`), 1, "the shaped literal-source row is kept");
});

test("migration 101 resolves the failed leadership rows: fixture removed with its reason recorded, real requeued and retried to confirmed", async () => {
  const mk = async (email, name, kind, subject) => {
    const [p] = await sql(`INSERT INTO people (email, name, account_kind, intranet_subject) VALUES ($1, $2, $3, $4) RETURNING id`, [email, name, kind, subject]);
    const [app] = await sql(`INSERT INTO leadership_applications (person_id, position, status, submitted_at) VALUES ($1, 'coordinator', 'appointed', NOW()) RETURNING id`, [p.id]);
    const [appt] = await sql(`INSERT INTO leadership_appointments (application_id, person_id, position, effective_date, sync_status, sync_attempts, sync_last_error)
      VALUES ($1, $2, 'coordinator', '2027-01-05', 'failed', 1, 'Connect could not be reached') RETURNING id`, [app.id, p.id]);
    const payload = { updates: [{ ref: appt.id, sub: subject, title: "coordinator", area: "spill", roles: { add: ["coordinator"], remove: [] },
      appointment: { status: "appointed", effectiveDate: "2027-01-05", position: "coordinator", authority: "" }, at: new Date().toISOString() }] };
    const [q] = await sql(`INSERT INTO leadership_sync_queue (appointment_id, person_id, subject, payload, status, attempts, last_error, created_at)
      VALUES ($1, $2, $3, $4::jsonb, 'failed', 1, 'Connect could not be reached', '2026-12-04T12:00:00Z') RETURNING id`, [appt.id, p.id, subject, JSON.stringify(payload)]);
    return { person: p.id, appointment: appt.id, queue: q.id, subject };
  };
  const fixture = await mk("q1208.fixture@example.org", "Fixture Q1208", "fixture", "q1208-fixture-sub");
  const real = await mk("q1208.real@example.org", "Real Q1208", "intranet", "q1208-real-sub");

  await tx(async (d) => { await d.query(MIGRATION_101); });

  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM leadership_sync_queue WHERE id = $1`, [fixture.queue]), 0, "the fixture row is removed");
  const audits = await sql(`SELECT * FROM audit_log WHERE action = 'housekeeping.leadership_fixture_removed' AND target_id = $1`, [fixture.person]);
  assert.equal(audits.length, 1, "the removal and its reason are recorded");
  assert.ok(String(audits[0].details.reason || audits[0].details).includes("fixture residue"), "the recorded reason names it fixture residue");

  const [row] = await sql(`SELECT * FROM leadership_sync_queue WHERE id = $1`, [real.queue]);
  assert.equal(row.status, "pending", "the real row is back on the queue");
  assert.equal(row.attempts, 0, "with a fresh set of attempts");
  const [appt] = await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [real.appointment]);
  assert.equal(appt.sync_status, "pending", "and its appointment reads pending with it");

  /* The worker's ordinary pass now retries it: the send lands and Connect's echo
   * carries the appointment back, so the row is confirmed — the brief's outcome
   * for a real row. */
  const out = await tx((d) => pushAppointments(d, {
    send: async (updates) => ({ results: updates.map((u) => ({ ref: u.ref, outcome: "applied" })) }),
    status: async (subs) => subs.map((sub) => ({ sub, appointment: { status: "appointed", effectiveDate: "2027-01-05", position: "coordinator", authority: "", at: new Date().toISOString() } })),
  }));
  assert.equal(out.confirmed, 1, JSON.stringify(out));
  const [done] = await sql(`SELECT * FROM leadership_sync_queue WHERE id = $1`, [real.queue]);
  assert.equal(done.status, "confirmed", "the retried row is confirmed");
});
