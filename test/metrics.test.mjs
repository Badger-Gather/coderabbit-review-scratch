/* Service metrics (netlify/lib/domain/metrics.mjs; SPILL-REV-053, the owner, 6 December
 * 2026): aggregate service totals for Admins only — counts, response times and the
 * helpfulness result, by program year and by month, computed from the live tables and
 * withheld below the floor. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, personId, cookieValue } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.metrics.master@example.org";
const START = "fictional-start-metrics";
const Y = "2098-99";

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  await fixtures();
});
after(async () => { await db.close(); await closeAdmin(); });

async function master() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

let n = 0;
const plusHours = (iso, h) => new Date(new Date(iso).getTime() + h * 3600e3).toISOString();

async function addCase({ year, at, status = "sent", sentH = null, closedAt = null, junkedAt = null, isTest = false }) {
  n += 1;
  const rows = await sql(
    `INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, final_sent_at, closed_at, junked_at, is_test)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [`M-${n}`, year, status, at, `ref-${n}`, sentH == null ? null : plusHours(at, sentH), closedAt, junkedAt, isTest]);
  return rows[0].id;
}

async function addAssignment(caseId, email, { status = "submitted", closedAt = null } = {}) {
  const pid = await personId(email);
  const sup = await sql(`SELECT ssid FROM supporters WHERE person_id = $1`, [pid]);
  assert.ok(sup[0], `supporter record for ${email}`);
  n += 1;
  const rows = await sql(
    `INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, closed_at, reply_token)
     VALUES ($1, $2, $3, $4, 1, 'Initial', $5, $6, $7) RETURNING id`,
    [`MA-${n}`, caseId, pid, sup[0].ssid, status, closedAt, `tok-${n}`]);
  return rows[0].id;
}

async function addResponse(assignmentId, caseId, at) {
  await sql(`INSERT INTO responses (assignment_id, case_id, version, body, source, submitted_at)
             VALUES ($1, $2, 1, 'fictional response', 'portal', $3)`, [assignmentId, caseId, at]);
}

async function fixtures() {
  await sql(`INSERT INTO program_years (label, starts_at, is_current)
             VALUES ('2097-98', '2097-09-01T05:00:00Z', false), ('2098-99', '2098-09-01T05:00:00Z', false)`);
  const OCT = "2098-10-15T17:00:00Z";
  const firstH = [2, 4, 6, 8, 10, 12], sendH = [10, 20, 30, 40, 50, 60];
  const supporters = ["alex.moreno@example.org", "blake.oneill@example.org", "charlie.nguyen@example.org",
    "dana.walsh@example.org", "emery.santos@example.org", "finley.adeyemi@example.org"];
  /* Six SPILLs received in October 2098: first responses at 2,4,6,8,10,12 hours after each
   * SPILL arrived, sends at 10..60 hours; the first two went on to close. */
  for (let i = 0; i < 6; i++) {
    const at = plusHours(OCT, i);
    const id = await addCase({ year: Y, at, status: i < 2 ? "closed" : "sent", sentH: sendH[i], closedAt: i < 2 ? "2098-10-20T17:00:00Z" : null });
    const a = await addAssignment(id, supporters[i]);
    await addResponse(a, id, plusHours(at, firstH[i]));
  }
  /* One expired and one cancelled offer, on two of the October SPILLs, from other supporters. */
  const oct = await sql(`SELECT id FROM cases WHERE program_year = $1 AND NOT is_test ORDER BY received_at LIMIT 2`, [Y]);
  await addAssignment(oct[0].id, "gray.lindqvist@example.org", { status: "expired", closedAt: "2098-10-16T17:00:00Z" });
  await addAssignment(oct[1].id, "hollis.park@example.org", { status: "cancelled", closedAt: "2098-10-16T17:00:00Z" });
  /* November 2098: one SPILL marked as junk, one closed flagged. */
  await addCase({ year: Y, at: "2098-11-10T17:00:00Z", status: "junk", junkedAt: "2098-11-11T17:00:00Z" });
  await addCase({ year: Y, at: "2098-11-12T17:00:00Z", status: "closed_flagged", closedAt: "2098-11-13T17:00:00Z" });
  /* December 2098: three SPILLs still open — one waiting, one with leadership, one in progress. */
  await addCase({ year: Y, at: "2098-12-05T17:00:00Z", status: "awaiting_screening" });
  await addCase({ year: Y, at: "2098-12-06T17:00:00Z", status: "flagged" });
  await addCase({ year: Y, at: "2098-12-07T17:00:00Z", status: "cleared" });
  /* A test SPILL in October: never counted. */
  const t = await addCase({ year: Y, at: "2098-10-16T17:00:00Z", status: "sent", sentH: 1, isTest: true });
  const ta = await addAssignment(t, "wren.nakamura@example.org");
  await addResponse(ta, t, "2098-10-16T18:00:00Z");
  /* 2097-98: two SPILLs, both answered and sent — too few for response-time figures. */
  for (let i = 0; i < 2; i++) {
    const id = await addCase({ year: "2097-98", at: "2097-10-10T17:00:00Z", status: "sent", sentH: 5 });
    const a = await addAssignment(id, supporters[i]);
    await addResponse(a, id, "2097-10-10T20:00:00Z");
  }
  /* Helpfulness: five ratings in October 2098 (5,4,5,3,4), one in November, one test rating. */
  for (const r of [5, 4, 5, 3, 4]) await sql(`INSERT INTO experience_ratings (rating, month) VALUES ($1, '2098-10-01')`, [r]);
  await sql(`INSERT INTO experience_ratings (rating, month) VALUES (5, '2098-11-01')`);
  await sql(`INSERT INTO experience_ratings (rating, month, is_test) VALUES (1, '2098-10-01', true)`);
  /* Three active supporters in 2098-99, one inactive. */
  for (const e of ["alex.moreno@example.org", "blake.oneill@example.org", "charlie.nguyen@example.org"])
    await sql(`INSERT INTO supporter_years (person_id, program_year, annual_status) VALUES ($1, '2098-99', 'Active')`, [await personId(e)]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, annual_status) VALUES ($1, '2098-99', 'Inactive')`, [await personId("dana.walsh@example.org")]);
}

async function figures() {
  const { serviceMetrics } = await import("../netlify/lib/domain/metrics.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  return tx((d) => serviceMetrics(d));
}

test("the figures match hand-computed counts for a program year and its months", async () => {
  const r = await figures();
  assert.equal(r.floor, 5);
  const year = r.years.find((x) => x.period === Y);
  assert.ok(year, "the 2098-99 row exists");
  assert.deepEqual(
    { received: year.received, sent: year.sent, completed: year.completed, closedFlagged: year.closedFlagged, junked: year.junked, expired: year.expired, cancelled: year.cancelled },
    { received: 11, sent: 6, completed: 2, closedFlagged: 1, junked: 1, expired: 1, cancelled: 1 });
  assert.deepEqual(year.firstResponse, { n: 6, withheld: false, medianHours: 7, p90Hours: 11 });
  assert.deepEqual(year.toSend, { n: 6, withheld: false, medianHours: 35, p90Hours: 55 });
  assert.deepEqual(year.ratings, { n: 6, average: 4.3, withheld: false });
  assert.equal(year.activeSupporters, 3);
  assert.equal(year.perSupporter, 3.7);

  const oct = r.months.find((x) => x.period === "2098-10");
  assert.deepEqual(
    { received: oct.received, sent: oct.sent, completed: oct.completed, closedFlagged: oct.closedFlagged, junked: oct.junked, expired: oct.expired, cancelled: oct.cancelled },
    { received: 6, sent: 6, completed: 2, closedFlagged: 0, junked: 0, expired: 1, cancelled: 1 });
  assert.deepEqual(oct.firstResponse, { n: 6, withheld: false, medianHours: 7, p90Hours: 11 });
  assert.deepEqual(oct.toSend, { n: 6, withheld: false, medianHours: 35, p90Hours: 55 });
  assert.deepEqual(oct.ratings, { n: 5, average: 4.2, withheld: false });
  assert.equal(oct.activeSupporters, null, "no monthly supporter figure exists");
  assert.equal(oct.perSupporter, null);

  const nov = r.months.find((x) => x.period === "2098-11");
  assert.deepEqual(
    { received: nov.received, sent: nov.sent, completed: nov.completed, closedFlagged: nov.closedFlagged, junked: nov.junked },
    { received: 2, sent: 0, completed: 0, closedFlagged: 1, junked: 1 });
  assert.deepEqual(nov.ratings, { n: 1, average: null, withheld: true }, "one rating is too few to average");
});

test("small periods show counts but withhold times and averages", async () => {
  const r = await figures();
  const year = r.years.find((x) => x.period === "2097-98");
  assert.equal(year.received, 2);
  assert.equal(year.sent, 2);
  assert.deepEqual(year.firstResponse, { n: 2, withheld: true, medianHours: null, p90Hours: null });
  assert.deepEqual(year.toSend, { n: 2, withheld: true, medianHours: null, p90Hours: null });
  const oct = r.months.find((x) => x.period === "2097-10");
  assert.equal(oct.firstResponse.withheld, true);
  assert.equal(oct.toSend.withheld, true);
});

test("the snapshot counts the SPILLs still open, by stage", async () => {
  const r = await figures();
  assert.equal(r.now.openTotal, 3);
  assert.equal(r.now.waiting, 1);
  assert.equal(r.now.leadership, 1);
  assert.equal(r.now.inProgress, 1);
});

test("the Operations Coordinator reaches the metrics since the owner's grant; the master account and SPILL Admin standing keep them", async () => {
  const { MASTER_ONLY_CAPS, ADMIN_LABEL_CAPS, CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { addRefusal } = await import("../netlify/lib/permissions.mjs");
  // The owner's ruling, 6 December 2026: ops.metrics is no longer master-only. It is an ordinary
  // operations permission in the Operations Coordinator's standard set; a master admin can now
  // grant or remove it like any other, and the master account and SPILL Admin standing hold it
  // through that set.
  assert.equal(MASTER_ONLY_CAPS.includes("ops.metrics"), false);
  assert.equal(ADMIN_LABEL_CAPS.includes("ops.metrics"), false);
  assert.ok(CAPABILITIES.operations_coordinator.includes("ops.metrics"));
  assert.equal(addRefusal("operations_coordinator", "ops.metrics"), "already");
  // The owner's ruling, 7 December 2026 (permissions review recommendation 8): the Response
  // Coordinator holds ops.metrics too, through the workload duty.
  assert.ok(CAPABILITIES.response_coordinator.includes("ops.metrics"));
  assert.equal(addRefusal("response_coordinator", "ops.metrics"), "already");
  assert.equal(addRefusal("supporter", "ops.metrics"), "own_work");

  for (const email of ["casey.kim@example.org", "alex.moreno@example.org"]) {
    const refused = await api("ops.metrics", {}, { cookie: await sessionFor(email) });
    assert.equal(refused.ok, false, email);
    assert.equal(refused.status, 403, `${email}: ${JSON.stringify(refused)}`);
  }
  // The Operations Coordinator reaches them on the role alone: the permission is not confidential,
  // so the fixture holder's unconfirmed standing in the role does not wait.
  const taylor = await api("ops.metrics", {}, { cookie: await sessionFor("taylor.brooks@example.org") });
  assert.equal(taylor.ok, true, JSON.stringify(taylor).slice(0, 300));

  // The Response Coordinator reaches them on the role alone since the grant of 7 December 2026.
  const jordan = await api("ops.metrics", {}, { cookie: await sessionFor("jordan.rivera@example.org") });
  assert.equal(jordan.ok, true, JSON.stringify(jordan).slice(0, 300));

  // The Associate Director reaches them through the same workload duty, as it holds every
  // coordinator area.
  const priya = await api("ops.metrics", {}, { cookie: await sessionFor("priya.natarajan@example.org") });
  assert.equal(priya.ok, true, JSON.stringify(priya).slice(0, 300));

  const m = await master();
  assert.ok((await api("me", {}, { cookie: m })).caps.includes("ops.metrics"));
  const r = await api("ops.metrics", {}, { cookie: m });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.equal(r.floor, 5);
  assert.ok(Array.isArray(r.years) && Array.isArray(r.months));
});

test("a confirmed SPILL Admin reaches the metrics; an unconfirmed one does not", async () => {
  const kai = await personId("kai.outsider@example.org");
  await sql(`UPDATE people SET intranet_roles = ARRAY['SPILL Admin'], intranet_active = true WHERE id = $1`, [kai]);
  const waiting = await api("ops.metrics", {}, { cookie: await sessionFor("kai.outsider@example.org") });
  assert.equal(waiting.ok, false, "the label alone, unconfirmed, gives nothing");
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note)
             VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fixture')`, [kai]);
  const allowed = await api("ops.metrics", {}, { cookie: await sessionFor("kai.outsider@example.org") });
  assert.equal(allowed.ok, true, JSON.stringify(allowed).slice(0, 300));
});
