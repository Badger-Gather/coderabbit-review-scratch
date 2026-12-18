/* Decline pauses (owner ruling, 18 November 2026; netlify/lib/domain/pauses.mjs, assignments.mjs › decline).
 * Consecutive ACTIVE declines pause a supporter's offers at the setting and email them; an expired offer is
 * never a decline; accepting restarts the streak; a second automatic pause with no completed SPILL since the
 * first is coordinator-clear only; the decline screen's optional pause writes an Away range; a decline
 * pre-fills the freed slot with the next ranked candidate as a proposal and sends nothing; the counts
 * read in Settings (ops.declines), never on Membership. Each assertion fails on the code before this
 * build. Fictional people only. */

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
const personOf = async (email) => {
  const v = await api("member.person", { personId: await personId(email) }, { cookie: member });
  assert.equal(v.ok, true, JSON.stringify(v));
  return v;
};

test("three declines in a row pause offers and email the supporter; the counts read in Settings", async () => {
  await declineOnce(ALEX);
  await declineOnce(ALEX);
  assert.deepEqual(await declinesOf(ALEX), { total: 2, streak: 2 });
  assert.equal(await availabilityOf(ALEX), "Available", "two in a row is not yet a pause");
  assert.equal(await queuedTo(ALEX, "supporter_paused"), 0);

  await declineOnce(ALEX);
  assert.equal(await availabilityOf(ALEX), "Unavailable", "the third decline in a row pauses offers");
  const pause = await openPauseOf(ALEX);
  assert.ok(pause, "a pause row records the pause");
  assert.equal(pause.set_by, "system");
  assert.equal(pause.coordinator_clear, false, "a first automatic pause the supporter can clear themselves");
  assert.equal(await queuedTo(ALEX, "supporter_paused"), 1, "exactly one pause email queued");

  assert.deepEqual(await declinesOf(ALEX), { total: 3, streak: 0 }, "the run that caused the pause is behind it: the streak restarts at the pause");
  const v = await personOf(ALEX);
  assert.equal(v.pause.paused, true, "the pause state itself stays on the record");
  assert.equal(v.pause.setBy, "system");
  assert.equal("declines" in v, false, "the record carries no decline count");
  const list = await api("member.pipeline", {}, { cookie: member });
  const row = list.people.find((p) => p.email === ALEX);
  assert.equal("declines" in row, false, "the list carries no decline counts");
  assert.equal(row.paused, true);
});


test("the supporter turns a first system pause back on themselves", async () => {
  const alex = await sessionFor(ALEX);
  const r = await api("supporter.availability", { available: true }, { cookie: alex });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.availability, "Available");
  assert.equal(await openPauseOf(ALEX), null, "the pause row is closed");
  const cleared = (await sql(`SELECT cleared_by FROM supporter_pauses sp JOIN people p ON p.id = sp.person_id WHERE p.email = $1`, [ALEX]))[0];
  assert.equal(cleared.cleared_by, await personId(ALEX), "the clear records who cleared it");
});


test("a second automatic pause with no completed SPILL since the first is coordinator-clear only", async () => {
  // The first pause restarted the run, so it takes three fresh declines to pause again.
  await declineOnce(ALEX);
  await declineOnce(ALEX);
  assert.equal(await availabilityOf(ALEX), "Available", "two fresh declines do not re-pause");
  await declineOnce(ALEX);
  assert.equal(await availabilityOf(ALEX), "Unavailable");
  const pause = await openPauseOf(ALEX);
  assert.equal(pause.coordinator_clear, true, "no completed SPILL since the first pause");

  const alex = await sessionFor(ALEX);
  const refused = await api("supporter.availability", { available: true }, { cookie: alex });
  assert.equal(refused.ok, false, JSON.stringify(refused));
  assert.equal(refused.code, "availability.coordinator_clear");
  assert.equal(await availabilityOf(ALEX), "Unavailable", "still paused after the refused switch");

  const cleared = await api("member.clearPause", { personId: await personId(ALEX) }, { cookie: member });
  assert.equal(cleared.ok, true, JSON.stringify(cleared));
  assert.equal(await availabilityOf(ALEX), "Available");
  const auditRows = await sql(`SELECT * FROM audit_log WHERE action = 'member.pause_clear' AND target_id = $1`, [await personId(ALEX)]).catch(() => []);
  assert.ok(auditRows.length >= 1, "the coordinator clear is audit-logged");
});


test("a completed SPILL between two automatic pauses keeps the second one self-clearable", async () => {
  // Alex carries two automatic pauses from the tests above and no completed SPILL since the last one, so a
  // third pause is coordinator-clear only; a completion after it makes the next pause self-clearable.
  // (Decline until the pause lands: earlier tests leave Alex part-way through a run.)
  for (let i = 0; i < 4 && !(await openPauseOf(ALEX)); i++) await declineOnce(ALEX);
  const third = await openPauseOf(ALEX);
  assert.ok(third, "paused a third time");
  assert.equal(third.coordinator_clear, true, "no completed SPILL since the last pause");
  const cleared = await api("member.clearPause", { personId: await personId(ALEX) }, { cookie: member });
  assert.equal(cleared.ok, true, JSON.stringify(cleared));

  // Alex completes a SPILL: accepts, responds, and the response is part of the sent package.
  const first = await offerTo(ALEX);
  const { caseId } = first;
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  let d = await caseDetail(caseId, rc);
  const more = rec.candidates.slice(0, 4).map((x) => x.personId);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: more }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed").map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: proposed }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const rows = (await sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1 AND a.status = 'offered' ORDER BY a.slot`, [caseId]));
  const mine = rows.find((a) => a.email === ALEX);
  assert.ok(mine, "Alex holds an offer on the completion SPILL");
  await acceptAndRespond(mine, "A fictional completed response from Alex.");
  for (const other of rows.filter((a) => a.email !== ALEX).slice(0, 2)) await acceptAndRespond(other);
  await approveAllPending(caseId);
  const packageId = await composeApprove(caseId);
  d = await caseDetail(caseId, rc);
  const sent = await api("coord.package.send", { packageId, version: d.case.version }, { cookie: rc });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  await drain();
  const mineRow = (await sql(`SELECT status FROM assignments WHERE id = $1`, [mine.id]))[0];
  assert.equal(mineRow.status, "included", "the completion evidence: the response formed part of the sent package");

  for (let i = 0; i < 4 && !(await openPauseOf(ALEX)); i++) await declineOnce(ALEX);
  const fourth = await openPauseOf(ALEX);
  assert.ok(fourth, "paused again after three more declines");
  assert.equal(fourth.coordinator_clear, false, "a completed SPILL since the last pause: Alex can clear this one");
  const alex = await sessionFor(ALEX);
  const back = await api("supporter.availability", { available: true }, { cookie: alex });
  assert.equal(back.ok, true, JSON.stringify(back));
});


test("a supporter who pauses their own offers can turn them back on; a coordinator-set record is kept straight", async () => {
  const gray = await sessionFor(GRAY);
  const off = await api("supporter.availability", { available: false }, { cookie: gray });
  assert.equal(off.ok, true, JSON.stringify(off));
  const pause = await openPauseOf(GRAY);
  assert.equal(pause.set_by, "supporter");
  assert.equal(pause.coordinator_clear, false);
  const on = await api("supporter.availability", { available: true }, { cookie: gray });
  assert.equal(on.ok, true, JSON.stringify(on));
  assert.equal(await openPauseOf(GRAY), null);
});


test("the Settings declines list is the only place the counts live, and it needs applicants.manage", async () => {
  const r = await api("ops.declines", {}, { cookie: member });
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = (r.supporters || []).find((p) => p.email === ALEX);
  assert.ok(row, "Alex's declines read in Settings after the arcs above");
  assert.ok(row.declines.total >= 3, "the year's total is there");
  assert.equal(typeof row.declines.streak, "number");
  assert.equal(typeof row.paused, "boolean");

  const alex = await sessionFor(ALEX);
  const refused = await api("ops.declines", {}, { cookie: alex });
  assert.equal(refused.ok, false, "a supporter cannot read the Settings declines list");

  const v = await personOf(ALEX);
  assert.equal("declines" in v, false, "the Membership record carries no count");
  const list = await api("member.pipeline", {}, { cookie: member });
  assert.ok((list.people || []).every((p) => !("declines" in p)), "the Membership list carries no counts");
});
