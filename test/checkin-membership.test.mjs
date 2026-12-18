/* WF-2's second half (18 November 2026): Training Check-In was applicants only, so a trainee with no
 * application this year — roster-added, returning, or sent by Connect — could not be marked Came, though
 * activation blocks on that attendance. Membership's own people now stand in Training Check-In under the
 * chosen session, and marking them writes the same training_attendance evidence an applicant's check-in
 * writes, which activation reads the same way. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const ROBIN = "robin.newcomer@example.org";
const ALEX = "alex.moreno@example.org";
const KAI = "kai.outsider@example.org";
let db, ck, robinId, alexId, kaiId, morganId, sessionId;

const person = async (email) => (await sql(`SELECT * FROM people WHERE email = $1`, [email]))[0];
async function readiness(personId) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
  return tx((d) => readinessFor(d, personId));
}
const training = async () => api("applicants.training", {}, { cookie: ck });
const memberRow = async (id) => (await training()).members.find((m) => m.personId === id);
const mark = (ids, value, cookie = ck) => api("applicants.memberAttendance", { ids, value, session: sessionId }, { cookie });

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("membership.new_requirements", { training: true, topic_form: true, resource_form: true, onboarding_form: true, rrr: true, agreement: true, practice: true });
  ck = await sessionFor(MEMBERSHIP);
  robinId = (await person(ROBIN)).id;
  alexId = (await person(ALEX)).id;
  kaiId = (await person(KAI)).id;
  morganId = (await person(MEMBERSHIP)).id;
  /* The seeded rig knows no training session until an application import creates one from an RSVP, so these
   * marks are made with no session chosen — the supported path when Membership checks someone in away from
   * a session list. The evidence then names no session; with a session chosen it names it through the same
   * sessionText the applicant override uses. */
  sessionId = "";
});
after(async () => { await db.close(); await closeAdmin(); });

test("Training Check-In lists Membership's own people with no application this year", async () => {
  const r = await training();
  assert.equal(r.ok, true, JSON.stringify(r));
  const robin = r.members.find((m) => m.personId === robinId);
  assert.ok(robin, "Robin Newcomer, a trainee with no application, is on the check-in list");
  assert.deepEqual([robin.member, robin.attendance, robin.email], [true, "rsvp", ROBIN]);
  assert.equal(r.members.some((m) => m.personId === alexId), false, "an active supporter is not a trainee to check in");
  assert.equal(r.members.some((m) => m.personId === kaiId), false, "someone with no SPILL role or record is not listed");
  assert.ok(r.people.every((p) => !p.member), "the session's own list is still the applicants, unchanged");
});

test("only Membership can mark a member's attendance", async () => {
  const r = await mark([robinId], "attended", await sessionFor(SUPPORTER));
  assert.equal(r.code, "perm.denied", JSON.stringify(r));
});

test("a no-show is recorded, and training stays not done", async () => {
  const r = await mark([robinId], "no_show");
  assert.deepEqual([r.ok, r.changed], [true, 1], JSON.stringify(r));
  assert.equal((await memberRow(robinId)).attendance, "no_show");
  assert.equal((await readiness(robinId)).requirements.training.done, false);
  assert.equal((await mark([robinId], "no_show")).changed, 0, "marking the same state again changes nothing");
});

test("reset returns them to waiting", async () => {
  assert.equal((await mark([robinId], "rsvp")).changed, 1);
  assert.equal((await memberRow(robinId)).attendance, "rsvp");
});

test("marking Came writes the same evidence an applicant's check-in writes", async () => {
  const r = await mark([robinId], "attended");
  assert.deepEqual([r.ok, r.changed], [true, 1], JSON.stringify(r));
  const ev = (await sql(`SELECT kind, value, source, detail FROM readiness_events WHERE person_id = $1 AND kind = 'training_attendance' ORDER BY occurred_at DESC, id DESC LIMIT 1`, [robinId]))[0];
  assert.deepEqual([ev.kind, ev.value, ev.source], ["training_attendance", true, "spill"]);
  assert.equal(ev.detail.memberCheckin, "came");
  assert.equal(typeof ev.detail.session, "string", "the evidence carries the session field, as an applicant's does");
  assert.equal((await memberRow(robinId)).attendance, "attended");
  assert.equal((await readiness(robinId)).requirements.training.done, true, "activation's own reading counts it");
  assert.equal((await mark([robinId], "attended")).changed, 0, "already attended: nothing to write");
  const auditRows = await sql(`SELECT details FROM audit_log WHERE action = 'member.attendance' ORDER BY at DESC LIMIT 1`);
  assert.equal(auditRows[0].details.value, "attended", "who marked it is kept, as with an applicant");
});

test("people the list does not hold cannot be marked", async () => {
  assert.equal((await mark([kaiId], "attended")).changed, 0, "no SPILL record: not Membership's trainee");
  assert.equal((await mark([alexId], "attended")).changed, 0, "already active this year");
});

test("the attendance satisfies activation exactly as an applicant's does", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  const at = new Date(Date.now() - 3600000).toISOString();
  await tx((d) => ingestEvents(d, ["topic_form", "resource_form", "onboarding_form", "rrr", "agreement"]
    .map((kind) => ({ sourceEventId: `fx:${ROBIN}:${kind}`, kind, email: ROBIN, occurredAt: at, value: true, detail: {} })), { source: "workbook" }));
  await sql(`INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source)
             VALUES ('fx:robin:practice', $1, $2, 'practice_approved', true, NOW(), '{}'::jsonb, 'spill')`, [robinId, ROBIN]);
  await sql(`UPDATE people SET intranet_active = true WHERE id = $1`, [robinId]);
  const rd = await readiness(robinId);
  assert.equal(rd.readyForActivation, true, JSON.stringify(rd.missing));
  const { activate } = await import("../netlify/lib/domain/membership.mjs");
  const out = await tx((d) => activate(d, { personId: morganId }, { personId: robinId }));
  assert.equal(out.status, "executed", JSON.stringify(out));
  assert.ok(out.ssid, "an SSID is issued");
  assert.equal((await memberRow(robinId))?.attendance ?? "gone", "gone", "once active, Robin leaves the check-in list");
});
