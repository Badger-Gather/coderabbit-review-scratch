/* Leadership Applications — onboarding and activation (stream 5, 22 November 2026): what an
 * appointment owes after stream 3 confirms it and stream 4's sync has Connect holding it.
 * The pass (domain/advancement-onboarding.mjs › advanceAppointments) tells the appointee,
 * assigns the position's onboarding requirements once the sync reads confirmed, and
 * activates the appointment only when the role has landed through Connect's label feed
 * AND SPILL has confirmed the person in it — until then the tracking stage stays Pending
 * Activation and the new role's confidential capabilities stay closed. The Connect send
 * and read-back are stream 4's fakes; the label landing is the real feed
 * (people.mjs › applyIntranetPerson); the confirmation is the real ops.roles.decide. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain, mailTo } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const PRIYA = "priya.natarajan@example.org";  // Associate Director, confirmed — decides role confirmations
const ALEX = "alex.moreno@example.org";       // coordinator appointee, walked the whole way
const SAM = "sam.okafor@example.org";         // AD appointee, driven at the domain level

let db, tx, adv, sync, onb, people, work;
let taylor, alex, priya;
let alexApp, alexAppt, alexId, samId;
let samMade;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");
const pass = (now = new Date()) => tx((d) => onb.advanceAppointments(d, { now }));
const apptRow = async (id) => (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [id]))[0];
const reqRows = async (id) => sql(`SELECT * FROM leadership_onboarding_requirements WHERE appointment_id = $1 ORDER BY requirement`, [id]);
const auditCount = async (action, person) =>
  (await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = $1 AND target_id = $2`, [action, person]))[0].n;
const appointedMail = (email) => mailTo(email).filter((m) => /Appointment confirmed:/.test(m.subject));
const activatedMail = (email) => mailTo(email).filter((m) => /role is active/.test(m.subject));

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

async function confirmAs(cookie, appId, roles) {
  for (const to of ["under_review", "recommended", "approved"]) {
    const moved = await api("advancement.review.move", { applicationId: appId, to, note: "" }, { cookie });
    assert.equal(moved.ok, true, `move to ${to} refused: ${moved.code || ""}`);
  }
  const d = await api("advancement.review.get", { applicationId: appId }, { cookie });
  const done = await api("advancement.confirm", {
    applicationId: appId, roles, effectiveDate: "2027-01-05", expectedUpdatedAt: d.application.updatedAt,
  }, { cookie });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  return done.appointmentId;
}

/* Land a Connect label on a person through the real feed, keeping the labels they hold. */
async function landLabel(email, label) {
  const [{ intranet_subject: sub, intranet_roles: held, name }] =
    await sql(`SELECT intranet_subject, intranet_roles, name FROM people WHERE lower(email) = $1`, [email]);
  await tx((d) => people.applyIntranetPerson(d, {
    sub, email, name, spillRoles: [...new Set([...(held || []), label])], active: true,
  }));
}

const stageOfAlex = async () =>
  (await api("advancement.application", { position: "coordinator" }, { cookie: alex })).view.stage.key;
const principalOf = async (id) => tx((d) => people.loadPrincipal(d, id));
/* Today's items for the reviewer, computed the way the Today screen computes them. */
const todayFor = async () => {
  const principal = await principalOf(await personId(TAYLOR));
  return tx((d) => work.workFor(d, principal));
};
const activationItem = (items, position) =>
  items.find((i) => i.kind === "advancement.activation" && i.key === `advancement-activation:${position}`);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  sync = await import("../netlify/lib/domain/advancement-sync.mjs");
  onb = await import("../netlify/lib/domain/advancement-onboarding.mjs");
  people = await import("../netlify/lib/people.mjs");
  work = await import("../netlify/lib/domain/work.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  alexId = await personId(ALEX);
  samId = await personId(SAM);
  taylor = await sessionFor(TAYLOR);
  alex = await sessionFor(ALEX);
  priya = await sessionFor(PRIYA);
  alexApp = await applyAs(alex, "coordinator", { area: ["Response Coordinator"] });
});
after(async () => { await db.close(); await closeAdmin(); });

test("the appointee is told of the appointment once — and nothing is assigned before Connect confirms", async () => {
  alexAppt = await confirmAs(taylor, alexApp, ["SPILL Response Coordinator"]);
  await pass();
  await drain();
  assert.equal(appointedMail(ALEX).length, 1, "one appointment email");
  assert.match(appointedMail(ALEX)[0].subject, /SPILL Response Coordinator/);
  const a = await apptRow(alexAppt);
  assert.ok(a.appointed_notified_at, "the telling is marked on the appointment");
  assert.equal(a.onboarding_assigned_at, null);
  assert.equal((await reqRows(alexAppt)).length, 0, "no requirements while the sync is unconfirmed");
  assert.equal(await auditCount("advancement.notified_appointed", alexId), 1);
  // A second pass tells nothing again.
  await pass();
  await drain();
  assert.equal(appointedMail(ALEX).length, 1, "still one email after another pass");
  // Today carries the waiting appointment for the advancement admins.
  const items = await todayFor();
  const item = activationItem(items, "coordinator");
  assert.ok(item, "the activation item stands on Today");
  assert.equal(item.vars.count, 1);
  assert.equal(item.state, "action");
});

test("once the sync confirms, the requirements are assigned — once, however often the pass runs", async () => {
  // Stream 4's worker, with a Connect that accepts and echoes the appointment back.
  const q = (await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`, [alexAppt]))[0];
  const u = q.payload.updates[0];
  const echo = { sub: q.subject, appointment: { ...u.appointment, at: u.at } };
  const fake = {
    send: async (updates) => ({ results: updates.map((x) => ({ ref: x.ref, outcome: "applied" })) }),
    status: async () => [echo],
  };
  const r = await tx((d) => sync.pushAppointments(d, fake));
  assert.equal(r.confirmed, 1);
  assert.equal((await apptRow(alexAppt)).sync_status, "confirmed");

  await pass();
  const rows = await reqRows(alexAppt);
  assert.equal(rows.length, 2, "the position's two requirements stand assigned");
  assert.deepEqual(rows.map((x) => x.requirement).sort(), ["role_training", "supervised_practice"]);
  assert.ok(rows.every((x) => !x.completed_at));
  assert.ok((await apptRow(alexAppt)).onboarding_assigned_at);
  assert.equal(await auditCount("advancement.onboarding_assigned", alexId), 1);
  // The review detail carries them, with activation still waiting on the role.
  const detail = await api("advancement.review.get", { applicationId: alexApp }, { cookie: taylor });
  assert.equal(detail.onboarding.requirements.length, 2);
  assert.deepEqual(detail.onboarding.activation.notLanded, ["SPILL Response Coordinator"]);
  // Again: nothing is duplicated, and the assignment audit is not written twice.
  await pass();
  assert.equal((await reqRows(alexAppt)).length, 2);
  assert.equal(await auditCount("advancement.onboarding_assigned", alexId), 1);
});

test("activation waits: the stage stays Pending Activation and the role's confidential access stays closed", async () => {
  assert.equal(await stageOfAlex(), "pending_activation");
  let principal = await principalOf(alexId);
  assert.equal(principal.has("case.read"), false, "no label has landed: none of the new role at all");

  // The label lands through the Connect feed; SPILL has not confirmed Alex in it.
  await landLabel(ALEX, "SPILL Response Coordinator");
  const conf = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [alexId]))[0];
  assert.equal(conf.status, "pending", "the landed role stands awaiting confirmation");
  await pass();
  assert.equal((await apptRow(alexAppt)).activated_at, null, "a landed, unconfirmed role does not activate");
  assert.equal(await stageOfAlex(), "pending_activation");
  principal = await principalOf(alexId);
  assert.equal(principal.has("resources.browse"), true, "the role's ordinary capabilities apply at once");
  assert.equal(principal.has("practice.review"), false, "Practice SPILL is Admin-only (24 November 2026)");
  assert.equal(principal.has("case.read"), false, "its confidential capabilities stay withheld");
  assert.equal(principal.has("case.send"), false);
  const detail = await api("advancement.review.get", { applicationId: alexApp }, { cookie: taylor });
  assert.deepEqual(detail.onboarding.activation.notConfirmed, ["SPILL Response Coordinator"]);
  assert.deepEqual(detail.onboarding.activation.notLanded, []);
});

test("a reviewer records the onboarding; a stranger cannot, and an unassigned step refuses", async () => {
  const noPerm = await api("advancement.onboarding.complete",
    { applicationId: alexApp, requirement: "role_training" }, { cookie: alex });
  assert.equal(noPerm.ok, false);
  assert.equal(noPerm.status, 403, "the appointee cannot mark their own onboarding done");
  const bogus = await api("advancement.onboarding.complete",
    { applicationId: alexApp, requirement: "not_a_step" }, { cookie: taylor });
  assert.equal(bogus.ok, false);
  assert.equal(bogus.code, "not_found");
  const done = await api("advancement.onboarding.complete",
    { applicationId: alexApp, requirement: "role_training" }, { cookie: taylor });
  assert.equal(done.ok, true, `completion refused: ${done.code || ""}`);
  assert.equal(done.onboarding.missing.length, 1);
  const row = (await reqRows(alexAppt)).find((x) => x.requirement === "role_training");
  assert.ok(row.completed_at && row.completed_by === await personId(TAYLOR), "who and when are recorded");
  assert.equal(await auditCount("advancement.onboarding_completed", alexId), 1);
  // Pressing again changes nothing.
  const again = await api("advancement.onboarding.complete",
    { applicationId: alexApp, requirement: "role_training" }, { cookie: taylor });
  assert.equal(again.ok, true);
  const row2 = (await reqRows(alexAppt)).find((x) => x.requirement === "role_training");
  assert.equal(String(row2.completed_at), String(row.completed_at), "the first completion stands");
  assert.equal(await auditCount("advancement.onboarding_completed", alexId), 1, "no second audit for a no-op");
  const done2 = await api("advancement.onboarding.complete",
    { applicationId: alexApp, requirement: "supervised_practice" }, { cookie: taylor });
  assert.equal(done2.onboarding.complete, true);
  // The appointee's own view carries the finished checklist.
  const view = (await api("advancement.application", { position: "coordinator" }, { cookie: alex })).view;
  assert.equal(view.onboarding.requirements.length, 2);
  assert.ok(view.onboarding.requirements.every((x) => x.completedAt));
});

test("confirmation completes it: activation, the stage flip, the second email, Today clears", async () => {
  const decided = await api("ops.roles.decide",
    { personId: alexId, role: "response_coordinator", decision: "confirm" }, { cookie: priya });
  assert.equal(decided.ok, true, `role confirmation refused: ${decided.code || ""}`);
  await pass();
  const a = await apptRow(alexAppt);
  assert.ok(a.activated_at, "the appointment is activated");
  assert.ok(a.activated_notified_at);
  assert.equal(await stageOfAlex(), "active", "the tracking stage reads Active");
  await drain();
  assert.equal(activatedMail(ALEX).length, 1, "the appointee is told the role is active");
  assert.equal(appointedMail(ALEX).length, 1, "and not told of the appointment a second time");
  assert.equal(await auditCount("advancement.activated", alexId), 1);
  assert.equal(await auditCount("advancement.notified_activated", alexId), 1);
  const principal = await principalOf(alexId);
  assert.equal(principal.has("case.read"), true, "the confirmed role's confidential access is open");
  const items = await todayFor();
  assert.equal(activationItem(items, "coordinator"), undefined, "nothing waits on Today now");
  // A further pass changes nothing.
  await pass();
  await drain();
  assert.equal(activatedMail(ALEX).length, 1);
  assert.equal(await auditCount("advancement.activated", alexId), 1);
});

test("the same pass serves an Associate Director appointment (position-general)", async () => {
  // An appointment and its outbox row, written the way confirmAppointment writes them.
  samMade = await tx(async (d) => {
    const { rows: [app] } = await d.query(
      `INSERT INTO leadership_applications (person_id, position, status, submitted_at)
       VALUES ($1, 'associate_director', 'appointed', NOW()) RETURNING *`, [samId]);
    const { rows: [appt] } = await d.query(
      `INSERT INTO leadership_appointments (application_id, person_id, position, effective_date, connect_ref, sync_status)
       VALUES ($1, $2, 'associate_director', '2027-01-05', '', 'confirmed') RETURNING *`, [app.id, samId]);
    await d.query(`UPDATE leadership_appointments SET connect_ref = $2 WHERE id = $1`, [appt.id, appt.id]);
    await d.query(`UPDATE leadership_applications SET appointment_id = $2 WHERE id = $1`, [app.id, appt.id]);
    const [{ intranet_subject: sub }] = (await d.query(
      `SELECT intranet_subject FROM people WHERE id = $1`, [samId])).rows;
    const payload = { updates: [{
      ref: appt.id, sub, title: "Associate Director of Badger SPILL", area: "spill",
      roles: { add: ["Associate Director of Badger SPILL"], remove: [] },
      appointment: { status: "appointed", effectiveDate: "2027-01-05", position: "Associate Director of Badger SPILL", authority: "" },
      at: new Date().toISOString(),
    }] };
    await adv.queueAppointmentSync(d, appt, payload);
    return { applicationId: app.id, appointmentId: appt.id };
  });
  await pass();
  await drain();
  assert.equal(appointedMail(SAM).length, 1);
  const rows = await reqRows(samMade.appointmentId);
  assert.equal(rows.length, 2);
  assert.ok(rows.some((x) => /Associate Director/.test(x.label)), "the AD position's own requirement words");
  assert.equal((await apptRow(samMade.appointmentId)).activated_at, null, "Sam's existing Coordinator standing does not activate the AD appointment");
  await landLabel(SAM, "Associate Director of Badger SPILL");
  await pass();
  assert.equal((await apptRow(samMade.appointmentId)).activated_at, null, "landed but unconfirmed: still waiting");
  const decided = await api("ops.roles.decide",
    { personId: samId, role: "associate_director", decision: "confirm" }, { cookie: priya });
  assert.equal(decided.ok, true, `AD confirmation refused: ${decided.code || ""}`);
  await pass();
  assert.ok((await apptRow(samMade.appointmentId)).activated_at, "the AD appointment activates on its own confirmation");
  const view = await tx((d) => adv.positionView(d, samId, "associate_director"));
  assert.equal(view.stage.key, "active");
  await drain();
  assert.equal(activatedMail(SAM).length, 1);
});
