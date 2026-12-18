/* Leadership Applications — the Connect sync worker (stream 4, 22 November 2026): the
 * outbox stream 3 queues drains to Connect's spillAppointmentUpdate, and an appointment
 * reads as synchronized only once Connect's own status echo carries it back. The send
 * and the read-back are injected, the way every push in SPILL takes its send, so this
 * suite drives the worker with fakes: a send that lands, one that never lands and then
 * does, Connect's final answers (refused, unknown, stale), an idempotent resend, an
 * echo that is not there yet, an echo holding a different appointment, and the admin's
 * Send Again for a failed update. The confirm path itself is pinned by
 * leadership-review.test.mjs; the model by leadership-foundation.test.mjs. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const ALEX = "alex.moreno@example.org";       // coordinator appointee (the real flow)
const JULES = "jules.bennett@example.org";    // coordinator appointee (echo arrives late)
const SAM = "sam.okafor@example.org";         // AD appointee (first send never lands)
const PRIYA = "priya.natarajan@example.org";  // refused by Connect, then sent again by hand
const AVERY = "avery.chen@example.org";       // Connect knows no such subject
const MORGAN = "morgan.lee@example.org";      // Connect already holds a newer appointment
const CASEY = "casey.kim@example.org";        // Connect holds a different appointment
const ROWAN = "rowan.pending@example.org";    // batched with Jordan
const JORDAN = "jordan.rivera@example.org";   // batched with Rowan

let db, tx, adv, sync;
let taylor, alex;
let alexApp, julesApp, samApp;
let alexAppt, julesAppt, samAppt;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

async function makeActiveSupporter(email, ssid) {
  const id = await personId(email);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at, record_status) VALUES ($1,$2,NOW(),'Active')
             ON CONFLICT (person_id) DO UPDATE SET record_status = 'Active'`, [id, ssid]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW())
             ON CONFLICT (person_id, program_year)
             DO UPDATE SET annual_status = 'Active', availability = 'Available', activated_at = NOW()`, [id, label]);
  return id;
}

function fullAnswers(def, files = {}, overrides = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return { ...out, ...overrides };
}

async function applyAs(cookie, position, overrides = {}) {
  assert.equal((await api("advancement.interest", { position, on: true }, { cookie })).ok, true);
  const started = await api("advancement.start", { position }, { cookie });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  const appId = started.view.application.id;
  const files = {};
  for (const s of started.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: appId, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: appId, answers: fullAnswers(started.form.def, files, overrides) }, { cookie });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  return appId;
}

/* Move an application to approved and confirm it, the stream-3 way; returns the appointment id. */
async function confirmAs(appId, roles) {
  for (const to of ["under_review", "recommended", "approved"]) {
    const moved = await api("advancement.review.move", { applicationId: appId, to, note: "" }, { cookie: taylor });
    assert.equal(moved.ok, true, `move to ${to} refused: ${moved.code || ""}`);
  }
  const d = await api("advancement.review.get", { applicationId: appId }, { cookie: taylor });
  const done = await api("advancement.confirm", {
    applicationId: appId, roles, effectiveDate: "2027-01-05", expectedUpdatedAt: d.application.updatedAt,
  }, { cookie: taylor });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  return done.appointmentId;
}

/* An appointment and its outbox row, written the way confirmAppointment writes them,
 * for a person the suites do not walk through the whole flow. */
async function makeAppointment(email, label) {
  const pid = await personId(email);
  const [{ intranet_subject: sub }] = await sql(`SELECT intranet_subject FROM people WHERE id = $1`, [pid]);
  return tx(async (d) => {
    const { rows: [app] } = await d.query(
      `INSERT INTO leadership_applications (person_id, position, status, submitted_at)
       VALUES ($1, 'coordinator', 'appointed', NOW()) RETURNING *`, [pid]);
    const { rows: [appt] } = await d.query(
      `INSERT INTO leadership_appointments (application_id, person_id, position, effective_date, connect_ref)
       VALUES ($1, $2, 'coordinator', '2027-01-05', '') RETURNING *`, [app.id, pid]);
    await d.query(`UPDATE leadership_appointments SET connect_ref = $2 WHERE id = $1`, [appt.id, appt.id]);
    await d.query(`UPDATE leadership_applications SET appointment_id = $2 WHERE id = $1`, [app.id, appt.id]);
    const payload = { updates: [{
      ref: appt.id, sub, title: label, area: "spill",
      roles: { add: [label], remove: [] },
      appointment: { status: "appointed", effectiveDate: "2027-01-05", position: label, authority: "" },
      at: new Date().toISOString(),
    }] };
    await adv.queueAppointmentSync(d, appt, payload);
    return { applicationId: app.id, appointmentId: appt.id, personId: pid, sub };
  });
}

const queueRow = async (appointmentId) =>
  (await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`, [appointmentId]))[0];
const apptRow = async (appointmentId) =>
  (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [appointmentId]))[0];

/* The echo Connect's status answer would carry for a queue row: the appointment that
 * was sent, read back. `mutate` bends it for the cases that need a wrong echo. */
async function echoOf(appointmentId, mutate = null) {
  const row = await queueRow(appointmentId);
  const u = row.payload.updates[0];
  const appointment = { ...u.appointment, at: u.at };
  return { sub: row.subject, appointment: mutate ? mutate(appointment) : appointment };
}

/* A fake Connect: `behave(update)` answers one update's outcome (or throws for the
 * whole call); `echoes` maps subject → the person record the status answer carries. */
function fakeConnect(behave, echoes = {}) {
  const calls = { send: [], status: [] };
  const send = async (updates) => {
    calls.send.push(updates);
    return { results: updates.map((u) => ({ ref: u.ref, ...behave(u) })) };
  };
  const status = async (subjects) => {
    calls.status.push(subjects);
    return subjects.map((s) => echoes[s]).filter(Boolean);
  };
  return { calls, send, status };
}

const pass = (fake, now = new Date()) => tx((d) => sync.pushAppointments(d, { send: fake.send, status: fake.status, now }));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  sync = await import("../netlify/lib/domain/advancement-sync.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  await makeActiveSupporter(JULES, "#9201");
  taylor = await sessionFor(TAYLOR);
  alex = await sessionFor(ALEX);
  const jules = await sessionFor(JULES);
  const sam = await sessionFor(SAM);
  alexApp = await applyAs(alex, "coordinator", { area: ["Membership Coordinator", "Operations Coordinator"] });
  julesApp = await applyAs(jules, "coordinator", { area: ["Response Coordinator"] });
  samApp = await applyAs(sam, "associate_director");
});
after(async () => { await db.close(); await closeAdmin(); });

test("a confirmed appointment is sent, and Connect's echo is what confirms it", async () => {
  alexAppt = await confirmAs(alexApp, ["SPILL Membership Coordinator", "SPILL Operations Coordinator"]);
  const echo = await echoOf(alexAppt);
  const fake = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  const r = await pass(fake);
  assert.equal(fake.calls.send.length, 1, "one batched call");
  const sentUpdate = fake.calls.send[0].find((u) => u.ref === alexAppt);
  assert.ok(sentUpdate, "the appointment's own update went");
  assert.equal(sentUpdate.sub, echo.sub);
  assert.deepEqual(sentUpdate.roles.add, ["SPILL Membership Coordinator", "SPILL Operations Coordinator"]);
  assert.equal(r.sent, 1);
  assert.equal(r.confirmed, 1);
  const q = await queueRow(alexAppt);
  assert.equal(q.status, "confirmed");
  assert.ok(q.confirmed_at, "the queue row carries its confirmation time");
  const a = await apptRow(alexAppt);
  assert.equal(a.sync_status, "confirmed");
  assert.ok(a.sync_confirmed_at);
  assert.equal(a.sync_attempts, 1);
  const state = await tx((d) => adv.syncStateFor(d, alexAppt));
  assert.equal(state.sync_status, "confirmed");
  const audits = (await sql(`SELECT action FROM audit_log WHERE target_id = $1 AND action = ANY($2)`,
    [await personId(ALEX), ["advancement.sync_sent", "advancement.sync_confirmed"]])).map((x) => x.action).sort();
  assert.deepEqual(audits, ["advancement.sync_confirmed", "advancement.sync_sent"], "the send and the confirmation are audited");
});

test("sent is not synchronized: no echo yet, the appointment waits at sent", async () => {
  julesAppt = await confirmAs(julesApp, ["SPILL Response Coordinator"]);
  const echo = await echoOf(julesAppt);
  const fake = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: { sub: echo.sub } });   // status answers, but carries no appointment
  const t0 = new Date();
  const r = await pass(fake, t0);
  assert.equal(r.sent, 1);
  assert.equal(r.confirmed, 0);
  let a = await apptRow(julesAppt);
  assert.equal(a.sync_status, "sent", "Connect accepted it — and that is all that can be said");
  assert.equal(a.sync_confirmed_at, null);
  assert.match(a.sync_last_error, /not confirmed/i);
  // The echo arrives; the next look confirms it.
  const fake2 = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  const r2 = await pass(fake2, new Date(t0.getTime() + 20 * 60 * 1000));
  assert.equal(fake2.calls.send.length, 0, "a sent row is not sent again while it waits");
  assert.equal(r2.confirmed, 1);
  a = await apptRow(julesAppt);
  assert.equal(a.sync_status, "confirmed");
  assert.ok(a.sync_confirmed_at);
});

test("a send that never lands backs off, and a later pass sends it", async () => {
  samAppt = await confirmAs(samApp, ["Associate Director of Badger SPILL"]);
  const echo = await echoOf(samAppt);
  const down = fakeConnect(() => { throw Object.assign(new Error("unreachable"), { code: "auth.intranet_unavailable" }); });
  const t0 = new Date();
  const r = await pass(down, t0);
  assert.equal(r.sent, 0);
  let q = await queueRow(samAppt);
  assert.equal(q.status, "pending", "an unlanded send stays pending");
  assert.equal(q.attempts, 1);
  assert.ok(new Date(q.next_attempt_at) > t0, "the next attempt is booked ahead");
  assert.match(q.last_error, /could not be reached/i);
  let a = await apptRow(samAppt);
  assert.equal(a.sync_status, "pending");
  assert.equal(a.sync_attempts, 1);
  // Not yet due: a pass right away does not spend another attempt.
  const early = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  await pass(early, t0);
  assert.equal(early.calls.send.length, 0);
  // Due again, and Connect answers: sent, then confirmed by its echo.
  const up = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  const r2 = await pass(up, new Date(t0.getTime() + 6 * 60 * 1000));
  assert.equal(r2.confirmed, 1);
  q = await queueRow(samAppt);
  assert.equal(q.attempts, 2);
  a = await apptRow(samAppt);
  assert.equal(a.sync_status, "confirmed");
});

test("two waiting updates go in one call, and an existing answer is a safe resend", async () => {
  const rowan = await makeAppointment(ROWAN, "SPILL Response Coordinator");
  const jordan = await makeAppointment(JORDAN, "SPILL Response Coordinator");
  const e1 = await echoOf(rowan.appointmentId);
  const e2 = await echoOf(jordan.appointmentId);
  // Rowan's update was in fact sent on an earlier pass whose answer never arrived:
  // Connect already holds it, and says so. Re-sending the same payload is the retry.
  const fake = fakeConnect((u) => ({ outcome: u.ref === rowan.appointmentId ? "existing" : "applied" }),
    { [e1.sub]: e1, [e2.sub]: e2 });
  const r = await pass(fake);
  assert.equal(fake.calls.send.length, 1, "the batch goes in one call");
  assert.equal(fake.calls.send[0].length, 2);
  assert.equal(r.confirmed, 2);
  assert.equal((await apptRow(rowan.appointmentId)).sync_status, "confirmed");
  assert.equal((await apptRow(jordan.appointmentId)).sync_status, "confirmed");
  // Nothing is sent twice: a further pass finds no work.
  const again = fakeConnect(() => ({ outcome: "applied" }));
  const r2 = await pass(again);
  assert.equal(again.calls.send.length, 0);
  assert.equal(r2.sent + r2.confirmed + r2.failed, 0);
});

test("refused, unknown and stale are final: failed at once, never retried", async () => {
  const priya = await makeAppointment(PRIYA, "Associate Director of Badger SPILL");
  const avery = await makeAppointment(AVERY, "Associate Director of Badger SPILL");
  const morgan = await makeAppointment(MORGAN, "SPILL Membership Coordinator");
  const byRef = {
    [priya.appointmentId]: { outcome: "refused", reason: "out-of-remit" },
    [avery.appointmentId]: { outcome: "unknown" },
    [morgan.appointmentId]: { outcome: "stale" },
  };
  const fake = fakeConnect((u) => byRef[u.ref]);
  const r = await pass(fake);
  assert.equal(r.failed, 3);
  for (const [made, words] of [[priya, /refused: out-of-remit/], [avery, /unknown/], [morgan, /stale/]]) {
    const q = await queueRow(made.appointmentId);
    assert.equal(q.status, "failed");
    assert.match(q.last_error, words);
    const a = await apptRow(made.appointmentId);
    assert.equal(a.sync_status, "failed");
    assert.equal(a.sync_confirmed_at, null);
  }
  const audits = await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'advancement.sync_failed'`);
  assert.equal(audits[0].n, 3, "each final failure is audited");
  // A later pass leaves failed rows alone — they wait for a person, not another try.
  const again = fakeConnect(() => ({ outcome: "applied" }));
  await pass(again, new Date(Date.now() + 60 * 60 * 1000));
  assert.equal(again.calls.send.length, 0);
  // Priya's failed update is the one the manual-retry test sends again.
  priyaFixture = priya;
});

let priyaFixture;

test("an echo holding a different appointment fails the row as superseded", async () => {
  const casey = await makeAppointment(CASEY, "SPILL Technical Coordinator");
  const echo = await echoOf(casey.appointmentId, (a) => ({ ...a, position: "SPILL Membership Coordinator" }));
  const fake = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  const r = await pass(fake);
  assert.equal(r.failed, 1);
  const q = await queueRow(casey.appointmentId);
  assert.equal(q.status, "failed");
  assert.match(q.last_error, /different appointment/i);
  assert.equal((await apptRow(casey.appointmentId)).sync_status, "failed");
});

test("a failed update can be sent again by an admin — and only a failed one", async () => {
  const { applicationId, appointmentId } = priyaFixture;
  // Someone without the confirm permission cannot send it again.
  const refused = await api("advancement.sync.retry", { applicationId }, { cookie: alex });
  assert.equal(refused.ok, false);
  assert.equal(refused.status, 403);
  // Nor can a confirmed appointment be "retried".
  const alexRow = (await sql(`SELECT application_id FROM leadership_appointments WHERE id = $1`, [alexAppt]))[0];
  const done = await api("advancement.sync.retry", { applicationId: alexRow.application_id }, { cookie: taylor });
  assert.equal(done.code, "advancement.sync_state");
  // The admin's press: back to pending, attempts fresh, the failure words cleared.
  const out = await api("advancement.sync.retry", { applicationId }, { cookie: taylor });
  assert.equal(out.ok, true, `retry refused: ${out.code || ""}`);
  assert.equal(out.sync.sync_status, "pending");
  const q = await queueRow(appointmentId);
  assert.equal(q.status, "pending");
  assert.equal(q.attempts, 0);
  assert.equal(q.last_error, "");
  const retryAudits = await sql(`SELECT actor_id FROM audit_log WHERE action = 'advancement.sync_retry' AND target_id = $1`,
    [priyaFixture.personId]);
  assert.equal(retryAudits.length, 1);
  assert.equal(retryAudits[0].actor_id, await personId(TAYLOR), "the retry is audited under the admin who pressed it");
  // And the worker takes it from there.
  const echo = await echoOf(appointmentId);
  const fake = fakeConnect(() => ({ outcome: "applied" }), { [echo.sub]: echo });
  const r = await pass(fake, new Date(Date.now() + 60 * 1000));
  assert.equal(r.confirmed, 1);
  assert.equal((await apptRow(appointmentId)).sync_status, "confirmed");
});
