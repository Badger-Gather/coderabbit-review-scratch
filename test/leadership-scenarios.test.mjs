/* Leadership Applications — the eleven acceptance scenarios (stream 6, 22 November 2026).
 * Nicholas's original build prompt (21 November 2026, §11) named eleven scenarios as the
 * acceptance list for the whole system. Each test below carries one scenario in the prompt's
 * own words. Where a stream's suite already proves a scenario end to end, the handoff says
 * so; this suite walks the ones no single suite walks whole — above all scenario 7, the full
 * chain from a supporter's interest to an active, confirmed role — and pins the rest in one
 * place. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain, mailTo } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const PRIYA = "priya.natarajan@example.org";  // Associate Director, confirmed — decides role confirmations
const ALEX = "alex.moreno@example.org";       // Student Supporter — the scenario 7 appointee
const SAM = "sam.okafor@example.org";         // Response Coordinator, confirmed — the scenario 5 applicant
const JULES = "jules.bennett@example.org";    // a supporter with no advancement duty — scenario 6's caller
const HARPER = "harper.quinn@example.org";    // a supporter — scenario 4's starter, scenario 10's appointee
const CHARLIE = "charlie.nguyen@example.org"; // a supporter — scenario 4's second starter

let db, tx, adv, sync, onb, people;
let taylor, priya, alex, sam, jules, harper;
let alexId, samId, harperId;
let alexApp, samApp, harperApp, alexAppt, harperAppt;
let v1Version, sentUpdates = null, peopleBefore = 0;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");
const pass = () => tx((d) => onb.advanceAppointments(d, { now: new Date() }));
const apptRow = async (id) => (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [id]))[0];
const todayKinds = async (cookie) => (await api("work.today", {}, { cookie })).items.filter((i) => String(i.kind).startsWith("advancement."));
const appointedMail = (email) => mailTo(email).filter((m) => /Appointment confirmed:/.test(m.subject));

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

/* Start (or re-read) a person's application, upload whatever documents its pinned form asks
 * for, and send it whole. Returns the application id. */
async function applyWhole(cookie, position, overrides = {}) {
  const started = await api("advancement.start", { position }, { cookie });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  const appId = started.view.application.id;
  const page = await api("advancement.application", { position }, { cookie });
  const files = {};
  for (const s of page.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: appId, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: appId, answers: fullAnswers(page.form.def, files, overrides) }, { cookie });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  return appId;
}

async function moveToApproved(cookie, appId) {
  for (const to of ["under_review", "recommended", "approved"]) {
    const moved = await api("advancement.review.move", { applicationId: appId, to, note: "" }, { cookie });
    assert.equal(moved.ok, true, `move to ${to} refused: ${moved.code || ""}`);
  }
}

async function confirmApp(cookie, appId, roles) {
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

const stageOf = async (cookie, position) =>
  (await api("advancement.application", { position }, { cookie })).view.stage.key;
const principalOf = async (id) => tx((d) => people.loadPrincipal(d, id));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  sync = await import("../netlify/lib/domain/advancement-sync.mjs");
  onb = await import("../netlify/lib/domain/advancement-onboarding.mjs");
  people = await import("../netlify/lib/people.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
    // The version an application pins is the template scope's version in force when it
    // starts — read it back after both publishes, the way stream 2's suite reads its own.
    v1Version = (await adv.currentTemplate(d, "coordinator")).version;
  });
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  await makeActiveSupporter(JULES, "#9201");
  harperId = await makeActiveSupporter(HARPER, "#9202");
  await makeActiveSupporter(CHARLIE, "#9203");
  alexId = await personId(ALEX);
  samId = await personId(SAM);
  taylor = await sessionFor(TAYLOR);
  priya = await sessionFor(PRIYA);
  alex = await sessionFor(ALEX);
  sam = await sessionFor(SAM);
  jules = await sessionFor(JULES);
  harper = await sessionFor(HARPER);
  peopleBefore = (await sql(`SELECT COUNT(*)::int AS n FROM people`))[0].n;
});
after(async () => { await db.close(); await closeAdmin(); });

test("scenario 1: a Student Supporter expresses interest and receives an application task", async () => {
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  assert.equal(on.ok, true);
  assert.ok(on.view.interest.expressedAt, "the interest is recorded, with its date");
  const items = await todayKinds(alex);
  assert.ok(items.some((i) => i.kind === "advancement.interest" && i.key === "advancement:coordinator"),
    "the application task stands on Today in the advancement category");
});

test("scenario 2: an applicant saves a draft, returns, and submits", async () => {
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(started.ok, true);
  alexApp = started.view.application.id;
  assert.equal(started.view.application.templateVersion, v1Version);
  const saved = await api("advancement.save",
    { applicationId: alexApp, answers: { why: "Because the work matters." } }, { cookie: alex });
  assert.equal(saved.ok, true, "a half-finished draft saves");
  // The return: the draft reads back as it was left.
  const page = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  assert.equal(page.view.application.status, "draft");
  assert.equal(page.form.answers.why, "Because the work matters.");
  // Finish and send, through the same whole-application path every applicant takes.
  const files = {};
  for (const s of page.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: alexApp, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie: alex });
    assert.equal(up.ok, true);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: alexApp, answers: fullAnswers(page.form.def, files, { area: ["Response Coordinator"] }) }, { cookie: alex });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  assert.equal(sent.view.application.status, "submitted");
  // And a save that arrives after the send is refused with its own code — the refusal the
  // apply page now turns into its mapped sentence instead of showing the raw code.
  const late = await api("advancement.save", { applicationId: alexApp, answers: {} }, { cookie: alex });
  assert.equal(late.code, "advancement.locked");
});

test("scenario 3: an administrator modifies questions without changing earlier submissions", async () => {
  const before = (await sql(`SELECT answers, template_version FROM leadership_applications WHERE id = $1`, [alexApp]))[0];
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    const def = JSON.parse(JSON.stringify(cur.def));
    const q = def.sections.flatMap((s) => s.questions).find((x) => x.id === "why");
    q.label = `${q.label} (revised)`;
    await adv.publishTemplate(d, taylorId, "Taylor Brooks", "coordinator", def);
  });
  const after = (await sql(`SELECT answers, template_version FROM leadership_applications WHERE id = $1`, [alexApp]))[0];
  assert.equal(after.template_version, v1Version, "the sent application keeps the version it answered");
  assert.deepEqual(after.answers, before.answers, "its answers are untouched by the edit");
  // A fresh start pins the new version.
  assert.equal((await api("advancement.interest", { position: "coordinator", on: true }, { cookie: jules })).ok, true);
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: jules });
  assert.equal(started.view.application.templateVersion, v1Version + 1);
});

test("scenario 4: resume and cover-letter requirements can each be toggled", async () => {
  const taylorId = await personId(TAYLOR);
  const publishWith = async (materials) => {
    await tx(async (d) => {
      const cur = await adv.currentTemplate(d, "coordinator");
      const def = JSON.parse(JSON.stringify(cur.def));
      def.materials = materials;
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", "coordinator", def);
    });
  };
  const fileQuestions = async (cookie) => {
    const started = await api("advancement.start", { position: "coordinator" }, { cookie });
    assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
    return started.form.def.sections.flatMap((s) => s.questions)
      .filter((q) => q.type === "file").map((q) => [q.id, q.required]);
  };
  await publishWith({ resume: "off", cover_letter: "optional" });
  assert.equal((await api("advancement.interest", { position: "coordinator", on: true }, { cookie: harper })).ok, true);
  assert.deepEqual(await fileQuestions(harper), [["cover_letter", false]],
    "the resume is not asked for at all; the cover letter is asked for but not required");
  await publishWith({ resume: "optional", cover_letter: "off" });
  const charlie = await sessionFor(CHARLIE);
  assert.equal((await api("advancement.interest", { position: "coordinator", on: true }, { cookie: charlie })).ok, true);
  assert.deepEqual(await fileQuestions(charlie), [["resume", false]],
    "each document toggles on its own");
});

test("scenario 5: an existing Coordinator applies for Associate Director", async () => {
  // Sam stands confirmed as a Response Coordinator in the seed — the standing the AD
  // eligibility asks for.
  const conf = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [samId]))[0];
  assert.equal(conf.status, "confirmed");
  assert.equal((await api("advancement.interest", { position: "associate_director", on: true }, { cookie: sam })).ok, true);
  samApp = await applyWhole(sam, "associate_director");
  const view = await api("advancement.application", { position: "associate_director" }, { cookie: sam });
  assert.equal(view.view.application.status, "submitted");
  const list = await api("advancement.review.list", { position: "associate_director" }, { cookie: taylor });
  assert.ok(list.applications.some((a) => a.id === samApp), "the application stands in the AD review list");
});

test("scenario 6: an unauthorized administrator cannot formally approve an appointment", async () => {
  await moveToApproved(taylor, alexApp);
  for (const cookie of [jules, alex]) {
    const refused = await api("advancement.confirm", {
      applicationId: alexApp, roles: ["SPILL Response Coordinator"], effectiveDate: "2027-01-05",
    }, { cookie });
    assert.equal(refused.ok, false, "confirming is refused without the advancement_admin duty");
    assert.equal(refused.status, 403);
  }
  const rows = await sql(`SELECT * FROM leadership_appointments WHERE application_id = $1`, [alexApp]);
  assert.equal(rows.length, 0, "no appointment was written by the refused calls");
});

test("scenario 7: an authorized approval triggers the correct technical role transition", async () => {
  alexAppt = await confirmApp(taylor, alexApp, ["SPILL Response Coordinator"]);
  const a0 = await apptRow(alexAppt);
  assert.ok(a0 && a0.sync_status, "the appointment stands recorded with its sync state");
  // The onboarding pass tells the appointee — and assigns nothing before Connect confirms.
  await pass();
  await drain();
  assert.equal(appointedMail(ALEX).length, 1, "the appointee is told of the appointment");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [alexAppt]))[0].n, 0);
  // The sync sends the appointment to Connect; Connect's own echo is what confirms it.
  const q = (await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`, [alexAppt]))[0];
  const u = q.payload.updates[0];
  const fake = {
    send: async (updates) => { sentUpdates = updates; return { results: updates.map((x) => ({ ref: x.ref, outcome: "applied" })) }; },
    status: async () => [{ sub: q.subject, appointment: { ...u.appointment, at: u.at } }],
  };
  const r = await tx((d) => sync.pushAppointments(d, fake));
  assert.equal(r.confirmed, 1);
  assert.equal((await apptRow(alexAppt)).sync_status, "confirmed");
  // With the sync confirmed, the pass assigns the position's onboarding requirements.
  await pass();
  const reqs = await sql(`SELECT requirement FROM leadership_onboarding_requirements WHERE appointment_id = $1 ORDER BY requirement`, [alexAppt]);
  assert.deepEqual(reqs.map((x) => x.requirement), ["role_training", "supervised_practice"]);
  // The role itself lands through Connect's label feed, awaiting SPILL's confirmation.
  await landLabel(ALEX, "SPILL Response Coordinator");
  await pass();
  assert.equal((await apptRow(alexAppt)).activated_at, null, "landed but unconfirmed: not yet active");
  assert.equal(await stageOf(alex, "coordinator"), "pending_activation");
});

test("scenario 8: an approved Coordinator does not receive sensitive operational access before authorization", async () => {
  const principal = await principalOf(alexId);
  assert.equal(principal.has("resources.browse"), true, "the landed role's ordinary capabilities apply");
  assert.equal(principal.has("practice.review"), false, "Practice SPILL is Admin-only (24 November 2026)");
  assert.equal(principal.has("case.read"), false, "its confidential capabilities stay withheld");
  assert.equal(principal.has("case.send"), false);
  // Authorization is a person's recorded decision, and only then does the role open.
  const decided = await api("ops.roles.decide",
    { personId: alexId, role: "response_coordinator", decision: "confirm" }, { cookie: priya });
  assert.equal(decided.ok, true, `role confirmation refused: ${decided.code || ""}`);
  await pass();
  assert.ok((await apptRow(alexAppt)).activated_at, "the appointment activates on confirmation");
  assert.equal(await stageOf(alex, "coordinator"), "active", "the tracking stage reads Active");
  const after = await principalOf(alexId);
  assert.equal(after.has("case.read"), true, "the confirmed role's access is open");
});

test("scenario 9: Connect receives the correct role update without duplicating the person", async () => {
  assert.ok(Array.isArray(sentUpdates) && sentUpdates.length === 1, "one update was sent for the one appointment");
  const [u] = sentUpdates;
  const [{ intranet_subject: sub }] = await sql(`SELECT intranet_subject FROM people WHERE id = $1`, [alexId]);
  assert.equal(u.sub, sub, "the update is keyed by the person's stable Connect identifier, never a name");
  assert.deepEqual(u.roles.add, ["SPILL Response Coordinator"]);
  assert.equal(u.appointment.status, "appointed");
  assert.equal(u.appointment.effectiveDate, "2027-01-05");
  const peopleAfter = (await sql(`SELECT COUNT(*)::int AS n FROM people`))[0].n;
  assert.equal(peopleAfter, peopleBefore, "no person was created by the update");
  const alexRows = (await sql(`SELECT COUNT(*)::int AS n FROM people WHERE lower(email) = $1`, [ALEX]))[0].n;
  assert.equal(alexRows, 1, "Alex stands in SPILL exactly once");
});

test("scenario 10: failed synchronization can be retried safely", async () => {
  // Harper's application (the draft from scenario 4, on its pinned version) goes the whole way.
  harperApp = await applyWhole(harper, "coordinator", { area: ["Membership Coordinator"] });
  await moveToApproved(taylor, harperApp);
  harperAppt = await confirmApp(taylor, harperApp, ["SPILL Membership Coordinator"]);
  const q = (await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`, [harperAppt]))[0];
  const u = q.payload.updates[0];
  // The first send never lands: the row waits, its attempt spent — nothing is marked sent.
  const down = { send: async () => { throw new Error("connect unreachable"); }, status: async () => [] };
  await tx((d) => sync.pushAppointments(d, down));
  const q1 = (await sql(`SELECT * FROM leadership_sync_queue WHERE id = $1`, [q.id]))[0];
  assert.equal(q1.status, "pending");
  assert.ok(q1.attempts >= 1, "the failed attempt is recorded");
  assert.notEqual((await apptRow(harperAppt)).sync_status, "confirmed");
  // The retry lands; a further re-send is answered as already existing, and still nothing doubles.
  const echo = { sub: q.subject, appointment: { ...u.appointment, at: u.at } };
  const up = {
    send: async (updates) => ({ results: updates.map((x) => ({ ref: x.ref, outcome: "existing" })) }),
    status: async () => [echo],
    now: new Date(Date.now() + 6 * 60 * 1000),
  };
  const r = await tx((d) => sync.pushAppointments(d, up));
  assert.equal(r.confirmed, 1);
  assert.equal((await apptRow(harperAppt)).sync_status, "confirmed");
  const queueRows = (await sql(`SELECT COUNT(*)::int AS n FROM leadership_sync_queue WHERE appointment_id = $1`, [harperAppt]))[0].n;
  assert.equal(queueRows, 1, "one queue row carried the appointment through failure and retry");
  const apptRows = (await sql(`SELECT COUNT(*)::int AS n FROM leadership_appointments WHERE application_id = $1`, [harperApp]))[0].n;
  assert.equal(apptRows, 1, "and there is still exactly one appointment");
});

test("scenario 11: existing SPILL assignments, forms, and permissions continue functioning normally", async () => {
  // The machinery the feature stands on is untouched by it: Alex's supporter standing,
  // Sam's pre-existing role confirmation, and Today's computation all read as they did.
  const year = (await sql(`SELECT annual_status FROM supporter_years WHERE person_id = $1 ORDER BY program_year DESC LIMIT 1`, [alexId]))[0];
  assert.equal(year.annual_status, "Active", "the appointee's supporter record is unchanged");
  const conf = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [samId]))[0];
  assert.equal(conf.status, "confirmed", "a standing confirmation the feature did not make is untouched");
  const today = await api("work.today", {}, { cookie: taylor });
  assert.equal(today.ok, true, "Today still computes for a reviewer");
  const mine = await api("supporter.assignments", {}, { cookie: alex });
  assert.equal(mine.ok, true, "the assignments surface still answers");
  // The systematic proof is the full gate: every pre-existing suite passes on this tree
  // alongside the Leadership suites (recorded in the stream-6 handoff).
});
