/* Strikes (G10; owner ruling, 2 December 2026; netlify/lib/domain/strikes.mjs). The ruling, and what
 * each test proves:
 *   - The system ships OFF: a supporter who accepts, misses the response deadline and never notifies
 *     still earns nothing while the switch is off — but the freed slot is pre-filled with the next
 *     candidate and Today names the re-offer task (that part is not behind the switch).
 *   - With the switch on, the same silence earns exactly one strike, recorded who/when only, visible
 *     on the supporter's record; a second expiry pass never double-counts.
 *   - Contact defeats the strike: a question asked from the assignment, or a coordinator's deadline
 *     extension (which only follows contact), means no strike.
 *   - An offer that expires unanswered is never a strike — it was never accepted.
 *   - Reaching the setting's count emails the coordinators the supporter's name and the count, once;
 *     nothing is suspended, paused or restricted by it, and the supporter can be offered work again.
 *   - A strike belongs to its program year: an earlier year's strike does not count (year-end expiry).
 *   - Test SPILLs count only for fictional supporters (ruling D9, kept from pauses.mjs).
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db, rc, member;
const MEMBER = "morgan.lee@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const FINLEY = "finley.adeyemi@example.org";
const GRAY = "gray.lindqvist@example.org";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
  // The monthly matching caps are not this file's subject; lifted so offers can be made.
  await setSettingRaw("matching.max_assignments_per_month", 0);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
  rc = await sessionFor(RC);
  member = await sessionFor(MEMBER);
});
after(async () => { await db.close(); await closeAdmin(); });

async function runExpiry(now) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { expireDeadlines } = await import("../netlify/lib/domain/worker.mjs");
  return tx((t) => expireDeadlines(t, now));
}

let caseSeq = 0;
/* Offer one fresh SPILL to exactly this supporter and return their offered assignment row. */
async function offerTo(email) {
  const { caseId } = await newCase({ email: `fictional.strike${++caseSeq}@wisc.edu` });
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
  const row = (await sql(`SELECT * FROM assignments WHERE id = $1`, [proposed[0]]))[0];
  assert.equal(row.status, "offered", JSON.stringify(row));
  return { caseId, assignment: row };
}

/* Accept an offer, then run the expiry worker just past the response deadline. */
async function acceptAndExpire(email) {
  const { caseId, assignment } = await offerTo(email);
  const ck = await sessionFor(email);
  const acc = await api("supporter.accept", { id: assignment.id }, { cookie: ck });
  assert.equal(acc.ok, true, JSON.stringify(acc));
  await drain();
  const accepted = (await sql(`SELECT * FROM assignments WHERE id = $1`, [assignment.id]))[0];
  assert.equal(accepted.status, "accepted");
  await runExpiry(new Date(new Date(accepted.response_due_at).getTime() + 60e3));
  await drain();
  const expired = (await sql(`SELECT * FROM assignments WHERE id = $1`, [assignment.id]))[0];
  assert.equal(expired.status, "expired", "the accepted assignment expired at its response deadline");
  return { caseId, assignment: expired };
}

const strikesOf = async (email) => sql(
  `SELECT s.* FROM supporter_strikes s JOIN people p ON p.id = s.person_id WHERE p.email = $1 ORDER BY s.earned_at`, [email]);
const alertsQueued = async () => (await sql(
  `SELECT * FROM outbound_messages WHERE kind = 'strike_threshold_alert'`));
const recordOf = async (email) => {
  const v = await api("member.person", { personId: await personId(email) }, { cookie: member });
  assert.equal(v.ok, true, JSON.stringify(v));
  return v;
};
const setStrikes = async (on, alertAt) => {
  await setSettingRaw("matching.strikes_enabled", on);
  if (alertAt !== undefined) await setSettingRaw("matching.strikes_alert_at", alertAt);
};

test("switch off (the shipped default): a silent expiry records no strike and sends no alert — but the slot is pre-filled and Today names the re-offer", async () => {
  const seeded = (await sql(`SELECT value FROM settings WHERE key = 'matching.strikes_enabled'`))[0];
  assert.ok(seeded.value === false || seeded.value === "false", "migration 090 seeds the switch off");
  await setStrikes(false, 3);

  const { caseId, assignment } = await acceptAndExpire(BLAKE);
  assert.equal((await strikesOf(BLAKE)).length, 0, "no strike is recorded while the switch is off");
  assert.equal((await alertsQueued()).length, 0, "no alert is queued while the switch is off");
  assert.equal((await recordOf(BLAKE)).strikes.count, 0, "the record shows no strikes");

  const successor = (await sql(`SELECT * FROM assignments WHERE replaces_id = $1`, [assignment.id]))[0];
  assert.ok(successor, "the freed slot was pre-filled at the expiry, as a decline pre-fills it");
  assert.equal(successor.status, "proposed", "a proposal only — nothing is sent until a coordinator approves");

  const today = await api("work.today", {}, { cookie: rc });
  assert.equal(today.ok, true, JSON.stringify(today));
  const item = today.items.find((x) => x.key === `case:${caseId}`);
  assert.ok(item, "the SPILL is on the coordinator's Today list");
  assert.equal(item.kind, "case.reoffer", "the task is named for the silent expiry, not the generic step");
  const blake = (await sql(`SELECT name, preferred_name FROM people WHERE email = $1`, [BLAKE]))[0];
  assert.equal(item.vars.name, blake.preferred_name || blake.name, "the task names the supporter who went silent");
  assert.equal(item.state, "action");
  assert.equal(item.overdue, true);
});

test("switch on: a silent expiry earns exactly one strike, who/when only, visible on the record", async () => {
  await setStrikes(true, 3);
  const { caseId, assignment } = await acceptAndExpire(CHARLIE);

  const rows = await strikesOf(CHARLIE);
  assert.equal(rows.length, 1, "one strike");
  const s = rows[0];
  assert.equal(s.person_id, await personId(CHARLIE));
  assert.equal(s.case_id, caseId);
  assert.equal(s.assignment_id, assignment.id);
  const kase = (await sql(`SELECT program_year, spill_id FROM cases WHERE id = $1`, [caseId]))[0];
  assert.equal(s.program_year, kase.program_year, "the strike belongs to the SPILL's program year");
  assert.ok(s.earned_at, "when it was earned is recorded");
  assert.deepEqual(Object.keys(s).sort(), ["assignment_id", "case_id", "earned_at", "id", "person_id", "program_year"],
    "who, which SPILL, and when — there is no column that could hold a reason");

  await runExpiry(new Date(Date.now() + 3600e3));
  assert.equal((await strikesOf(CHARLIE)).length, 1, "a second expiry pass never double-counts");

  const v = await recordOf(CHARLIE);
  assert.equal(v.strikes.count, 1, "the strike is on the supporter's record");
  assert.equal(v.strikes.strikes[0].spillId, kase.spill_id, "the record names the SPILL");
  const auditRows = await sql(`SELECT * FROM audit_log WHERE action = 'member.strike_recorded' AND target_id = $1`, [await personId(CHARLIE)]);
  assert.ok(auditRows.length >= 1, "the strike is audit-logged");
});

test("contact defeats the strike: a question asked after accepting", async () => {
  await setStrikes(true, 3);
  const { assignment } = await offerTo(DANA);
  const ck = await sessionFor(DANA);
  assert.equal((await api("supporter.accept", { id: assignment.id }, { cookie: ck })).ok, true);
  await drain();
  const q = await api("supporter.question.ask", { id: assignment.id, question: "Should the response mention the campus food pantry?" }, { cookie: ck });
  assert.equal(q.ok, true, JSON.stringify(q));
  await drain();
  const accepted = (await sql(`SELECT * FROM assignments WHERE id = $1`, [assignment.id]))[0];
  await runExpiry(new Date(new Date(accepted.response_due_at).getTime() + 60e3));
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [assignment.id]))[0].status, "expired");
  assert.equal((await strikesOf(DANA)).length, 0, "they notified — no strike");
});

test("contact defeats the strike: a coordinator's recorded deadline extension counts as contact", async () => {
  await setStrikes(true, 3);
  const { assignment } = await offerTo(EMERY);
  const ck = await sessionFor(EMERY);
  assert.equal((await api("supporter.accept", { id: assignment.id }, { cookie: ck })).ok, true);
  await drain();
  const accepted = (await sql(`SELECT * FROM assignments WHERE id = $1`, [assignment.id]))[0];
  const later = new Date(new Date(accepted.response_due_at).getTime() + 24 * 3600e3).toISOString();
  const ext = await api("coord.changeDeadline", { assignmentId: assignment.id, which: "response", newDue: later }, { cookie: rc });
  assert.equal(ext.ok, true, JSON.stringify(ext));
  await drain();
  await sql(`UPDATE assignments SET response_due_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [assignment.id]);
  await runExpiry(new Date());
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [assignment.id]))[0].status, "expired");
  assert.equal((await strikesOf(EMERY)).length, 0, "an extension was granted — contact was made, no strike");
});

test("an offer that expires unanswered is never a strike — it was never accepted", async () => {
  await setStrikes(true, 3);
  const { assignment } = await offerTo(FINLEY);
  await runExpiry(new Date(new Date(assignment.decision_due_at).getTime() + 60e3));
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [assignment.id]))[0].status, "expired");
  assert.equal((await strikesOf(FINLEY)).length, 0, "no acceptance, no silence, no strike");
  const successor = (await sql(`SELECT * FROM assignments WHERE replaces_id = $1`, [assignment.id]))[0];
  assert.equal(successor, undefined, "an unanswered offer's slot is not pre-filled — that is the accepted case's path only");
});

test("reaching the alert count emails the coordinators the name and count once — and suspends, pauses and restricts nothing", async () => {
  await setStrikes(true, 2);
  await acceptAndExpire(GRAY);
  assert.equal((await strikesOf(GRAY)).length, 1);
  assert.equal((await alertsQueued()).length, 0, "one strike is below the alert count of two");

  const second = await acceptAndExpire(GRAY);
  assert.equal((await strikesOf(GRAY)).length, 2);
  const alerts = await alertsQueued();
  assert.ok(alerts.length >= 1, "the alert was queued at the second strike");
  const grayId = await personId(GRAY);
  const year = (await sql(`SELECT program_year FROM cases WHERE id = $1`, [second.caseId]))[0].program_year;
  assert.ok(alerts.every((m) => m.dedupe_key.startsWith(`strike_threshold_alert:${grayId}:${year}:2:`)),
    "every alert is the second-strike alert for this supporter and year");
  const rcId = await personId(RC);
  assert.ok(alerts.some((m) => m.recipient_ref === String(rcId)),
    "a coordinator who can manage offers is among the recipients");
  const payload = alerts.map((m) => JSON.stringify(m.render_spec || {})).join(" ");
  const gray = (await sql(`SELECT name, preferred_name FROM people WHERE id = $1`, [grayId]))[0];
  assert.ok(payload.includes(gray.preferred_name || gray.name), "the alert names the supporter");
  assert.ok(payload.includes('"count":"2"'), "the alert carries the strike count");

  const person = (await sql(`SELECT suspended_at, intranet_active FROM people WHERE id = $1`, [grayId]))[0];
  assert.equal(person.suspended_at, null, "not suspended");
  assert.equal(person.intranet_active, true, "the account is untouched");
  const v = await recordOf(GRAY);
  assert.equal(v.suspension && v.suspension.suspended, false, "the record shows no suspension");
  assert.equal(v.pause.paused, false, "no pause was applied");
  const availability = (await sql(
    `SELECT sy.availability FROM supporter_years sy WHERE sy.person_id = $1 ORDER BY sy.program_year DESC LIMIT 1`, [grayId]))[0].availability;
  assert.equal(availability, "Available", "offers are not restricted");

  await acceptAndExpire(GRAY);
  assert.equal((await strikesOf(GRAY)).length, 3, "a third strike is recorded — and being offered again proves nothing was restricted");
  assert.equal((await alertsQueued()).length, alerts.length, "the alert fires once, at the count — not again above it");
});

test("a strike from an earlier program year does not count: strikes expire at year end", async () => {
  const finleyId = await personId(FINLEY);
  const anyCase = (await sql(`SELECT id FROM cases LIMIT 1`))[0];
  const anyAssignment = (await sql(`SELECT id FROM assignments WHERE person_id <> $1 LIMIT 1`, [finleyId]))[0];
  await sql(`INSERT INTO supporter_strikes (person_id, case_id, assignment_id, program_year) VALUES ($1, $2, $3, '1999-00')`,
    [finleyId, anyCase.id, anyAssignment.id]);
  const v = await recordOf(FINLEY);
  assert.notEqual(v.strikes.year, "1999-00");
  assert.equal(v.strikes.count, 0, "last year's strike has expired off the count");
  assert.equal(v.strikes.strikes.length, 0, "and off the record's current-year list");
});

test("test SPILLs count only for fictional supporters (ruling D9, as in pauses.mjs)", async () => {
  await setStrikes(true, 3);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { maybeRecordStrike } = await import("../netlify/lib/domain/strikes.mjs");
  const finleyId = await personId(FINLEY);
  const finleyAssignment = (await sql(`SELECT id FROM assignments WHERE person_id = $1 LIMIT 1`, [finleyId]))[0];
  const anyCase = (await sql(`SELECT id, program_year FROM cases LIMIT 1`))[0];
  const a = { id: finleyAssignment.id, case_id: anyCase.id, person_id: finleyId, accepted_at: new Date(Date.now() - 3600e3), deadline_changes: [] };
  const testCase = { id: anyCase.id, is_test: true, program_year: anyCase.program_year, spill_id: "TEST-0000" };

  // Every seeded person is an intranet account; the fixture kind is what scenario-made test
  // accounts carry. As an intranet (real) person, a test SPILL earns Finley nothing.
  const kindBefore = (await sql(`SELECT account_kind FROM people WHERE id = $1`, [finleyId]))[0].account_kind;
  assert.notEqual(kindBefore, "fixture");
  const skipped = await tx((t) => maybeRecordStrike(t, a, testCase));
  assert.equal(skipped, null, "a test SPILL earns a real person no strike");
  // Read as a fixture account, the same facts record the strike, so the system can be practised.
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [finleyId]);
  try {
    const recorded = await tx((t) => maybeRecordStrike(t, a, testCase));
    assert.ok(recorded, "a fictional supporter's test-SPILL strike is recorded");
    await sql(`DELETE FROM supporter_strikes WHERE id = $1`, [recorded.id]);
  } finally {
    await sql(`UPDATE people SET account_kind = $1 WHERE id = $2`, [kindBefore, finleyId]);
  }
});
