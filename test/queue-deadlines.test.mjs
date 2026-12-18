/* Queue deadlines for the waits on a person (QOL audit, Coordinators item 3; ruled BUILD
 * 16 November 2026): a SPILL awaiting screening — and one sitting flagged — has no assignment
 * clock, so its queue row used to show no Next Deadline and never counted as overdue. The queue
 * now fills both from the aging alerts' own thresholds (alerts.mjs): screening waits from
 * received_at against alerts.screening_days, a flag waits from flagged_at against
 * alerts.flagged_days — same settings, same defaults, same scope (a test SPILL never counts,
 * a setting of 0 turns the wait off, a closed flag is finished). Display only: the alerts
 * themselves are untouched. Fictional people, addresses and SPILLs only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { newCase, caseDetail, RC } from "./flow.mjs";
import { lateBy } from "../site/shared/time.mjs";

let db;
let rc;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  rc = await sessionFor(RC);
});
after(async () => { await db.close(); await closeAdmin(); });

const DAY = 86400000;
const queue = async (tab) => (await api("coord.queue", { tab }, { cookie: rc })).cases;
const rowFor = async (tab, caseId) => (await queue(tab)).find((r) => r.id === caseId);
const backdate = async (column, caseId, days) =>
  sql(`UPDATE cases SET ${column} = NOW() - make_interval(days => $2) WHERE id = $1`, [caseId, days]);
const near = (a, b, ms = 10000) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) < ms;

test("screening: a fresh SPILL shows its screening deadline and is not overdue", async () => {
  const c = await newCase({ email: "fictional.qd-fresh@wisc.edu" });
  const row = await rowFor("screening", c.caseId);
  assert.ok(row, "the fresh case is on the screening tab");
  assert.ok(row.next_due, "next_due is filled");
  assert.ok(near(row.next_due, new Date(new Date(row.received_at).getTime() + 1 * DAY)), "due is received + the 1-day default");
  assert.equal(row.overdue, 0);
});

test("screening: a SPILL past the window counts overdue, on the alert's own threshold", async () => {
  const c = await newCase({ email: "fictional.qd-aged@wisc.edu" });
  await backdate("received_at", c.caseId, 3);
  const row = await rowFor("screening", c.caseId);
  assert.ok(near(row.next_due, new Date(new Date(row.received_at).getTime() + 1 * DAY)), "due is still received + 1 day");
  assert.ok(new Date(row.next_due) < new Date(), "the deadline shown is the one already passed");
  assert.equal(row.overdue, 1, "and the row counts overdue");
  assert.ok(near(row.overdue_since, new Date(new Date(row.received_at).getTime() + 1 * DAY)),
    "how late is counted from when the wait crossed its threshold: received + 1 day, about 2 days ago");

  // The display follows the setting the alert reads: at the default 1 day a 36-hour wait is
  // already late; at 2 days it is not; at 0 the wait is off and the cells go blank again.
  const d = await newCase({ email: "fictional.qd-window@wisc.edu" });
  await sql(`UPDATE cases SET received_at = NOW() - interval '36 hours' WHERE id = $1`, [d.caseId]);
  const r1 = await rowFor("screening", d.caseId);
  assert.equal(r1.overdue, 1, "36 hours against the default 1-day window is overdue");
  assert.ok(near(r1.next_due, new Date(new Date(r1.received_at).getTime() + 1 * DAY)), "due is the default window");
  await setSettingRaw("alerts.screening_days", 2);
  try {
    assert.equal((await rowFor("screening", d.caseId)).overdue, 0, "the same wait is not late against 2 days");
  } finally { await setSettingRaw("alerts.screening_days", 1); }
  await setSettingRaw("alerts.screening_days", 0);
  try {
    const r0 = await rowFor("screening", c.caseId);
    assert.equal(r0.next_due, null, "0 turns the wait off: no deadline shown");
    assert.equal(r0.overdue, 0);
  } finally { await setSettingRaw("alerts.screening_days", 1); }
});

test("screening: a test SPILL never counts, however old", async () => {
  await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test)
    VALUES ('SPILL-QD-TEST', '2026-27', 'awaiting_screening', NOW() - interval '5 days', 'fixture', true)`);
  const row = (await queue("screening")).find((r) => r.spill_id === "SPILL-QD-TEST");
  assert.ok(row, "the test SPILL is listed");
  assert.equal(row.next_due, null);
  assert.equal(row.overdue, 0);
});

test("flagged: a flagged SPILL shows its review deadline from flagged_at, and counts overdue past it", async () => {
  const c = await newCase({ email: "fictional.qd-flag@wisc.edu" });
  const d = await caseDetail(c.caseId, rc);
  const f = await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional: a concern to check.", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  const row = await rowFor("flagged", c.caseId);
  assert.ok(row, "the flagged case is on the flagged tab");
  assert.equal(row.next_due && near(row.next_due, new Date(new Date(row.flagged_at).getTime() + 2 * DAY)), true, "due is flagged + the 2-day default");
  assert.equal(row.overdue, 0, "a fresh flag is not late");

  await backdate("flagged_at", c.caseId, 9);
  const aged = await rowFor("flagged", c.caseId);
  assert.equal(aged.overdue, 1, "nine days against a 2-day window counts overdue");
});

test("flagged: a closed flag is finished — no deadline, never overdue", async () => {
  await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, flagged_at, submitter_ref)
    VALUES ('SPILL-QD-CLOSED', '2026-27', 'closed_flagged', NOW() - interval '20 days', NOW() - interval '9 days', 'fixture')`);
  const row = (await queue("flagged")).find((r) => r.spill_id === "SPILL-QD-CLOSED");
  assert.ok(row, "the closed flag is listed on the flagged tab");
  assert.equal(row.next_due, null);
  assert.equal(row.overdue, 0);
});

/* The assignment half of the same value (ruled 28 November 2026): the queue badge is a
 * plain Late marker now, not the count, but the value behind it still drives the marker
 * and the Overdue tab. It counts lapsed supporter clocks only: an unanswered offer past
 * its decision deadline, an accepted assignment past its response deadline. A revision
 * request does not count -- the response deadline was set for the first submission and
 * does not bind the revision (assignments.mjs), so counting it marked the SPILL late for
 * ever. A test SPILL never counts in this half either, matching the waits above. */
const PAST = "NOW() - interval '3 days'";

/* The badge's words (Nicholas, 28 November 2026: "It should tell you how late") are built
 * from lateBy's split of the elapsed time: whole days once a full day has passed, whole
 * hours before that, under an hour inside the first hour — floored, never rounded up. */
test("lateBy: whole days, whole hours, under an hour — floored, never rounded up", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const ago = (ms) => new Date(now.getTime() - ms);
  const HOUR = 3600000;
  assert.deepEqual(lateBy(ago(3 * DAY), now), { amount: 3, unit: "day" }, "3 days late");
  assert.deepEqual(lateBy(ago(2 * DAY), now), { amount: 2, unit: "day" }, "2 days late");
  assert.deepEqual(lateBy(ago(1 * DAY), now), { amount: 1, unit: "day" }, "1 day late");
  assert.deepEqual(lateBy(ago(6 * HOUR), now), { amount: 6, unit: "hour" }, "6 hours late");
  assert.deepEqual(lateBy(ago(1 * HOUR), now), { amount: 1, unit: "hour" }, "1 hour late");
  assert.deepEqual(lateBy(ago(30 * 60000), now), { amount: 0, unit: "under" }, "under an hour late");
  assert.deepEqual(lateBy(ago(3 * DAY + 23 * HOUR), now), { amount: 3, unit: "day" }, "3 days 23 hours floors to 3 days");
  assert.deepEqual(lateBy(ago(23 * HOUR + 59 * 60000), now), { amount: 23, unit: "hour" }, "23 hours 59 minutes floors to 23 hours");
  assert.equal(lateBy(new Date(now.getTime() + 60000), now), null, "a moment still ahead is not late at all");
});
async function caseWithClock(spillId, status, { decision = "NULL", response = "NULL", isTest = false } = {}) {
  const pid = await personId("alex.moreno@example.org");
  const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test)
    VALUES ($1, '2026-27', 'cleared', NOW(), 'fixture', $2) RETURNING id`, [spillId, isTest]))[0];
  await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, decision_due_at, response_due_at, reply_token)
    VALUES ($1, $2, $3, '#9001', 1, 'Initial', $4, NOW() - interval '4 days', ${decision}, ${response}, $5)`,
    [`${spillId}-1`, c.id, pid, status, `tok-${spillId}`]);
  return c.id;
}

test("assignments: a lapsed offer counts, and the SPILL is on the Overdue tab", async () => {
  const id = await caseWithClock("SPILL-QD-OFFER", "offered", { decision: PAST });
  const row = await rowFor("active", id);
  assert.ok(row, "the case is on the In Progress tab");
  assert.equal(row.overdue, 1, "one lapsed decision clock counts one");
  assert.ok(await rowFor("overdue", id), "and the case is listed on the Overdue tab");
  assert.ok(near(row.overdue_since, new Date(Date.now() - 3 * DAY)), "how late starts at the missed decision deadline, about 3 days ago");
});

test("assignments: an accepted assignment past its response deadline counts", async () => {
  const id = await caseWithClock("SPILL-QD-ACCEPT", "accepted", { response: PAST });
  const row = await rowFor("active", id);
  assert.equal(row.overdue, 1, "one lapsed response clock counts one");
  assert.ok(near(row.overdue_since, new Date(Date.now() - 3 * DAY)), "how late starts at the missed response deadline, about 3 days ago");
});

test("assignments: how late is the earliest missed deadline, not the latest", async () => {
  const id = await caseWithClock("SPILL-QD-EARLIEST", "offered", { decision: PAST });
  const pid2 = await personId("morgan.lee@example.org");
  await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, decision_due_at, response_due_at, reply_token)
    VALUES ('SPILL-QD-EARLIEST-2', $1, $2, '#9002', 2, 'Initial', 'offered', NOW() - interval '6 days', NOW() - interval '5 days', NULL, 'tok-SPILL-QD-EARLIEST-2')`,
    [id, pid2]);
  const row = await rowFor("active", id);
  assert.equal(row.overdue, 2, "both lapsed decision clocks count");
  assert.ok(near(row.overdue_since, new Date(Date.now() - 5 * DAY)), "and how late starts at the earlier of the two, about 5 days ago");
});

test("assignments: a revision request past the original response deadline does not count", async () => {
  const id = await caseWithClock("SPILL-QD-REVISION", "revision_requested", { response: PAST });
  const row = await rowFor("active", id);
  assert.ok(row, "the case is on the In Progress tab");
  assert.equal(row.overdue, 0, "the deadline does not bind a revision, so nothing is late");
  assert.equal(row.overdue_since, null, "and there is no lateness moment to show");
  assert.equal(await rowFor("overdue", id), undefined, "and the case is not on the Overdue tab");
});

test("assignments: a test SPILL never counts, however lapsed its clocks", async () => {
  const id = await caseWithClock("SPILL-QD-TESTCLOCK", "offered", { decision: PAST, isTest: true });
  const row = await rowFor("active", id);
  assert.ok(row, "the test SPILL is listed");
  assert.equal(row.overdue, 0, "a test SPILL never counts");
  assert.equal(row.overdue_since, null, "and there is no lateness moment to show");
  assert.equal(await rowFor("overdue", id), undefined, "and it is not on the Overdue tab");
});
