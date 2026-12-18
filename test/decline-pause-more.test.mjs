/* Decline pauses, second suite (owner ruling, 18 November 2026): the streak rules, the decline screen's Away
 * pause, the pre-filled replacement and the empty-pool end. Split from decline-pause.test.mjs so each suite
 * stays inside the staff rate limits; the automatic-pause arc itself lives there. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, offer, acceptAndRespond, approveAllPending, composeApprove, RC } from "./flow.mjs";
import { localDay } from "../site/shared/time.mjs";

let db, rc, member;
const MEMBER = "morgan.lee@example.org";
const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const FINLEY = "finley.adeyemi@example.org";
const GRAY = "gray.lindqvist@example.org";
const day = (n) => localDay(new Date(Date.now() + n * 86400000));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

  rc = await sessionFor(RC);
  member = await sessionFor(MEMBER);
});
after(async () => { await db.close(); await closeAdmin(); });

let caseSeq = 0;
/* Offer one fresh SPILL to exactly this supporter and return their offered assignment row. */
async function offerTo(email) {
  const { caseId } = await newCase({ email: `fictional.decline${++caseSeq}@wisc.edu` });
  await screenAndClear(caseId);
  const pid = await personId(email);
  const d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [pid] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  const d2 = await caseDetail(caseId, rc);
  const proposed = d2.assignments.filter((a) => a.status === "proposed").map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId, version: d2.case.version, assignmentIds: proposed }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const row = (await sql(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2`, [caseId, pid]))[0];
  assert.equal(row.status, "offered", JSON.stringify(row));
  return { caseId, assignment: row };
}

async function declineOnce(email) {
  const { assignment } = await offerTo(email);
  const ck = await sessionFor(email);
  const r = await api("supporter.decline", { id: assignment.id }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  return assignment;
}

const queuedTo = async (email, kind) => (await sql(
  `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = $2 AND recipient_ref = $1`, [await personId(email), kind]))[0].n;
const availabilityOf = async (email) => (await sql(
  `SELECT sy.availability FROM supporter_years sy JOIN people p ON p.id = sy.person_id
    WHERE p.email = $1 ORDER BY sy.program_year DESC LIMIT 1`, [email]))[0].availability;
const openPauseOf = async (email) => (await sql(
  `SELECT sp.* FROM supporter_pauses sp JOIN people p ON p.id = sp.person_id WHERE p.email = $1 AND sp.cleared_at IS NULL`, [email]))[0] || null;
/* The counts read from the Settings surface (ops.declines) — never from Membership, which carries none
 * (the owner, 18 November 2026). A supporter with no counted declines this year is absent from the list. */
const declinesOf = async (email) => {
  const r = await api("ops.declines", {}, { cookie: member });
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = (r.supporters || []).find((p) => p.email === email);
  return row ? row.declines : { total: 0, streak: 0 };
};

test("accepting an offer restarts the streak", async () => {
  await declineOnce(BLAKE);
  await declineOnce(BLAKE);
  const { assignment } = await offerTo(BLAKE);
  const blake = await sessionFor(BLAKE);
  const acc = await api("supporter.accept", { id: assignment.id }, { cookie: blake });
  assert.equal(acc.ok, true, JSON.stringify(acc));
  await declineOnce(BLAKE);
  await declineOnce(BLAKE);
  const v = await declinesOf(BLAKE);
  assert.deepEqual(v, { total: 4, streak: 2 }, "four declines, but only two since the acceptance");
  assert.equal(await availabilityOf(BLAKE), "Available", "no pause: the streak restarted at the acceptance");
});


test("an offer that runs out of time is not a decline and never counts", async () => {
  const { assignment } = await offerTo(FINLEY);
  await sql(`UPDATE assignments SET decision_due_at = NOW() - INTERVAL '1 hour' WHERE id = $1`, [assignment.id]);
  const v = await declinesOf(FINLEY);
  assert.deepEqual(v, { total: 0, streak: 0 });
  const row = (await sql(`SELECT status FROM assignments WHERE id = $1`, [assignment.id]))[0];
  assert.equal(row.status, "offered", "nothing converts an expired offer into a decline");
  assert.equal(await availabilityOf(FINLEY), "Available");
});


test("declines on a test SPILL never pause anyone", async () => {
  for (let i = 0; i < 3; i++) {
    const { caseId, assignment } = await offerTo(EMERY);
    await sql(`UPDATE cases SET is_test = true WHERE id = $1`, [caseId]);
    const emery = await sessionFor(EMERY);
    const r = await api("supporter.decline", { id: assignment.id }, { cookie: emery });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  assert.equal(await availabilityOf(EMERY), "Available");
  assert.equal(await openPauseOf(EMERY), null);
  assert.equal(await queuedTo(EMERY, "supporter_paused"), 0);
  // Ruling D9 (24 November 2026) scopes the test-SPILL exclusion to non-fixture supporters: an
  // intranet supporter's declines on test SPILLs still count for nothing in the Declines list,
  // while a fictional supporter's now count in Testing Mode (test/testing-scenarios.test.mjs).
  assert.deepEqual(await declinesOf(EMERY), { total: 0, streak: 0 }, "no counted declines from test SPILLs");
});


test("the decline screen's pause choice writes an Away range, and a bad date refuses the whole decline", async () => {
  const { assignment } = await offerTo(DANA);
  const dana = await sessionFor(DANA);
  const bad = await api("supporter.decline", { id: assignment.id, pauseUntil: day(-2) }, { cookie: dana });
  assert.equal(bad.ok, false, JSON.stringify(bad));
  assert.equal(bad.code, "away.past");
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [assignment.id]))[0].status, "offered", "a refused pause leaves the offer untouched");

  const r = await api("supporter.decline", { id: assignment.id, pauseUntil: day(10) }, { cookie: dana });
  assert.equal(r.ok, true, JSON.stringify(r));
  const me = await api("me", {}, { cookie: dana });
  assert.ok((me.away || []).some((x) => x.startsOn === day(0) && x.endsOn === day(10)), "the pause is an Away range like any other");
  const v = await declinesOf(DANA);
  assert.equal(v.total, 1, "the decline itself still counts once");
});


test("a decline pre-fills the freed slot as a proposal; nothing is sent until a coordinator approves", async () => {
  const { caseId } = await newCase({ email: `fictional.decline${++caseSeq}@wisc.edu` });
  await screenAndClear(caseId);
  const asg = await offer(caseId, 5);
  const first = asg[0];
  const firstCk = await sessionFor(first.email);
  const r = await api("supporter.decline", { id: first.id }, { cookie: firstCk });
  assert.equal(r.ok, true, JSON.stringify(r));

  const d = await caseDetail(caseId, rc);
  const prefilled = d.assignments.filter((a) => a.status === "proposed");
  assert.equal(prefilled.length, 1, "exactly one pre-filled proposal");
  const prop = prefilled[0];
  assert.equal(prop.reasons.prefilled, true, "the proposal is marked as filled in automatically");
  assert.notEqual(prop.personId, first.person_id, "never the supporter who just declined (history exclusion)");
  const priorPeople = new Set(asg.map((a) => a.person_id));
  assert.equal(priorPeople.has(prop.personId), false, "the pre-fill is someone new to this SPILL");
  const offersQueued = async () => (await sql(
    `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'assignment_offer' AND assignment_id = $1`, [prop.id]))[0].n;
  assert.equal(await offersQueued(), 0, "no offer email before approval");

  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: [prop.id] }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  assert.equal(await offersQueued(), 1, "approval is what queues the offer email");
});


test("when the pool runs out the slot stays empty and the shortage signal stands", async () => {
  const { caseId } = await newCase({ email: `fictional.decline${++caseSeq}@wisc.edu` });
  await screenAndClear(caseId);
  // Seven supporters are available in the fixtures; five take the first offers, two remain.
  let asg = await offer(caseId, 5);
  const declineAs = async (row) => {
    const ck = await sessionFor(row.email);
    const r = await api("supporter.decline", { id: row.id }, { cookie: ck });
    assert.equal(r.ok, true, JSON.stringify(r));
  };
  for (const row of asg) await declineAs(row);
  // Each decline pre-filled from the shrinking pool; approve whatever was pre-filled and decline those too.
  for (let round = 0; round < 3; round++) {
    const d = await caseDetail(caseId, rc);
    const props = d.assignments.filter((a) => a.status === "proposed");
    if (!props.length) break;
    const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: props.map((a) => a.id) }, { cookie: rc });
    assert.equal(ap.ok, true, JSON.stringify(ap));
    await drain();
    const offered = (await sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1 AND a.status = 'offered'`, [caseId]));
    for (const row of offered) await declineAs(row);
  }
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  assert.ok(rec.shortage, "the recommend view still reports the shortage");
  assert.equal(rec.candidates.length, 0, "everyone available has history on this SPILL");
  const d = await caseDetail(caseId, rc);
  assert.equal(d.assignments.filter((a) => a.status === "proposed").length, 0, "no proposal invented from an empty pool");
});

