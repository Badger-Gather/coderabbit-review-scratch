/* Applying when no Student Supporter Training session is open: the application can be sent
 * without choosing one (auto and manual review), the RSVP is required again the moment sessions
 * are open, and when a session opens the applicants still waiting are invited by email — once
 * per session that leads the open list, standing down if they choose one first. Training itself
 * stays required: nobody's forms open and nobody is trained until they attend. Fictional people
 * and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, get, sql, setSettingRaw, sessionFor, drain, mailTo, cookieValue } from "./helpers.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const A = "fictional.waiting.one@wisc.edu";
const B = "fictional.waiting.two@wisc.edu";
const C = "fictional.waiting.three@wisc.edu";
const D = "fictional.waiting.four@wisc.edu";
const E = "fictional.waiting.five@wisc.edu";
const JOIN = "__Host-spill_join";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  // No training snapshot is seeded: no sessions are open anywhere in this file until the test
  // that opens them.
  await setSettingRaw("applications.open", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const answers = (email, extra = {}) => ({
  eligibility: true, name: "Robin Fictional", pronouns: "they/them", email, phone: "608-555-0100", graduation: "Spring 2028",
  why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource I would invite a friend to.",
  commitment: true, ai: true, ...extra,
});
async function apply(body) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%' OR bucket LIKE 'join%'`);
  return api("apply.submit", body);
}
const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]))[0];
const queued = async (id, kind) => sql(`SELECT * FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = $2 ORDER BY created_at`, [String(id), kind]);
const tokenIn = (m) => { const x = /\/join\/#t=([A-Za-z0-9_-]+)/.exec((m && m.text) || ""); return x ? x[1] : ""; };
const sweep = async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { inviteUnregisteredApplicants } = await import("../netlify/lib/domain/applicants.mjs");
  return tx((t) => inviteUnregisteredApplicants(t));
};

test("with no sessions open, the application is sent without one (auto review), and the email says so", async () => {
  const page = await (await get("/api/public/apply")).json();
  assert.deepEqual([page.ok, page.open, page.sessions], [true, true, []]);

  const r = await apply({ answers: answers(A), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = await applicant(A);
  assert.deepEqual([a.status, a.training_event_id, a.training_event], ["invited", null, null], "the record shows the RSVP still outstanding");
  assert.equal((await queued(a.id, "application_no_session")).length, 1);
  assert.equal((await queued(a.id, "application_invited")).length, 0, "no invitation to a session that doesn't exist");

  // A session id sent anyway (a stale page) is not recorded and doesn't block the application.
  const stale = await apply({ answers: answers(E, { session: "fx-training-9" }), captchaToken: "ok" });
  assert.equal(stale.ok, true, JSON.stringify(stale));
  assert.equal((await applicant(E)).training_event_id, null);
});

test("manual review: applying and being invited with no sessions open sends the same no-session email", async () => {
  await setSettingRaw("applications.review", "manual");
  const r = await apply({ answers: answers(B), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r));
  await setSettingRaw("applications.review", "auto");
  const b = await applicant(B);
  assert.equal(b.status, "applied");
  assert.equal((await queued(b.id, "application_no_session")).length, 1);
  assert.equal((await queued(b.id, "application_received")).length, 0, "the received email names a chosen session; there is none");

  const ck = await sessionFor(MEMBERSHIP);
  const dec = await api("applicants.decide", { id: b.id, decision: "invite" }, { cookie: ck });
  assert.equal(dec.status, "invited", JSON.stringify(dec));
  assert.equal((await queued(b.id, "application_no_session")).length, 2, "the invite moment emails it again, keyed by the decision");
  assert.equal((await queued(b.id, "application_invited")).length, 0);
});

test("the sweep sends nothing while no sessions are open", async () => {
  assert.deepEqual(await sweep(), { invited: 0 });
});

test("when sessions open, the sweep invites each waiting applicant once; applying then needs a session again", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  const page = await (await get("/api/public/apply")).json();
  assert.deepEqual(page.sessions.map((e) => e.id), ["fx-training-1", "fx-training-2"]);

  assert.deepEqual(await sweep(), { invited: 3 }, "A, B and E are waiting");
  assert.deepEqual(await sweep(), { invited: 0 }, "the dedupe key sends it once");
  for (const email of [A, B, E]) {
    const a = await applicant(email);
    assert.equal((await queued(a.id, "training_available")).length, 1, email);
  }

  // The RSVP is required again now that sessions are open, and a full session is refused.
  const noPick = await apply({ answers: answers(D), captchaToken: "ok" });
  assert.equal(noPick.code, "form.invalid");
  assert.ok(noPick.errors.some((e) => e.question === "session" && e.code === "form.required"));
  const full = await apply({ answers: answers(D, { session: "fx-training-3" }), captchaToken: "ok" });
  assert.ok(full.errors.some((e) => e.question === "session" && e.code === "form.session"));
  assert.equal(await applicant(D), undefined);

  // Applying with a session is the ordinary path, and the sweep leaves that applicant alone.
  const r = await apply({ answers: answers(C, { session: "fx-training-1" }), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = await applicant(C);
  assert.equal(c.training_event_id, "fx-training-1");
  assert.equal((await queued(c.id, "application_invited")).length, 1);
  assert.deepEqual(await sweep(), { invited: 0 });
  assert.equal((await queued(c.id, "training_available")).length, 0);
});

test("choosing a session before the invitation goes out stands it down; the others receive it", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  const a = await applicant(A);
  const moved = await api("applicants.session", { id: a.id, eventId: "fx-training-2" }, { cookie: ck });
  assert.equal(moved.session.id, "fx-training-2", JSON.stringify(moved));

  await drain();
  const inviteSubject = "Student Supporter Training sessions are open";
  assert.ok(mailTo(B).some((m) => m.subject === inviteSubject), "B is invited");
  assert.ok(mailTo(E).some((m) => m.subject === inviteSubject), "E is invited");
  assert.ok(!mailTo(A).some((m) => m.subject === inviteSubject), "A already chose: no invitation");
  const aInvite = (await queued(a.id, "training_available"))[0];
  assert.equal(aInvite.status, "suppressed");
  assert.ok(mailTo(A).some((m) => /training session has changed/.test(m.subject)), "A hears about the session Membership chose instead");

  const aMail = mailTo(A).find((m) => /We received your Badger SPILL application/.test(m.subject));
  assert.match(aMail.text, /No Student Supporter Training sessions are open right now/);
  assert.match(aMail.text, /Attending training is still required/);
});

test("the invited applicant chooses on their onboarding page, and training still gates the forms", async () => {
  const invite = mailTo(B).find((m) => m.subject === "Student Supporter Training sessions are open");
  const token = tokenIn(invite);
  assert.ok(token.length >= 40, "the invitation carries the private link");
  const ex = await api("join.exchange", { token });
  assert.equal(ex.ok, true, JSON.stringify(ex));
  const ck = cookieValue(ex.setCookies, JOIN);
  const v = (await api("join.view", {}, { cookie: ck })).view;
  assert.deepEqual([v.applicant.status, v.applicant.sessionId, v.canChangeSession, v.trainingDone], ["invited", null, true, false]);
  assert.deepEqual(v.sessions.map((e) => e.id), ["fx-training-1", "fx-training-2"]);
  assert.ok(v.forms.every((f) => f.locked), "the forms stay locked until training is attended");

  const pick = await api("join.session", { eventId: "fx-training-1" }, { cookie: ck });
  assert.equal(pick.session.id, "fx-training-1", JSON.stringify(pick));
  const b = await applicant(B);
  assert.equal(b.training_event_id, "fx-training-1");
  const v2 = (await api("join.view", {}, { cookie: ck })).view;
  assert.equal(v2.trainingDone, false, "choosing a session is not attending it");
  assert.ok(v2.forms.every((f) => f.locked), "the forms still wait for attendance");
});
