/* Leadership Applications — the reviewers' side (stream 3, 21 November 2026): the separate
 * review lists and their filters, the full application (multi-value answers whole, files
 * downloadable), the person's record, stage moves on the adopted line with the decline
 * reason recorded, internal notes that never reach the applicant, comparison with no
 * scoring, and Confirm Appointment & Promote — the appointment, the confirmer, the
 * optional authority record, and the Connect outbox row shaped exactly as Connect's
 * spillAppointmentUpdate takes it. The applicant's side is pinned by
 * leadership-applicant.test.mjs; the model by leadership-foundation.test.mjs. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const ALEX = "alex.moreno@example.org";       // Student Supporter — coordinator applicant
const SAM = "sam.okafor@example.org";         // Response Coordinator, confirmed — AD applicant
const JULES = "jules.bennett@example.org";    // coordinator applicant (one area)
const HARPER = "harper.quinn@example.org";    // coordinator applicant (later cycle)

let db, tx, adv;
let taylor, alex, sam, jules, harper;
let alexApp, samApp, julesApp, harperApp;
const NOTE = "INTERNAL-NOTE-XYZ reviewers only";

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

/* Apply through the real applicant actions, the way stream 2's suite does. */
async function applyAs(cookie, position, overrides = {}) {
  const on = await api("advancement.interest", { position, on: true }, { cookie });
  assert.equal(on.ok, true, `interest refused: ${on.code || ""}`);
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

const listIds = async (position, extra = {}) =>
  (await api("advancement.review.list", { position, ...extra }, { cookie: taylor })).applications.map((a) => a.id);
const getAs = (cookie, applicationId) => api("advancement.review.get", { applicationId }, { cookie });
const moveAs = (cookie, applicationId, to, note = "") =>
  api("advancement.review.move", { applicationId, to, note }, { cookie });

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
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
  // Alex is already an active supporter in the seed (ssid #9001); the two trainees are not.
  await makeActiveSupporter(JULES, "#9201");
  await makeActiveSupporter(HARPER, "#9202");
  taylor = await sessionFor(TAYLOR);
  alex = await sessionFor(ALEX);
  sam = await sessionFor(SAM);
  jules = await sessionFor(JULES);
  harper = await sessionFor(HARPER);
  // Alex asks for two Coordinator roles at once — the multi-value case stream 3 must show whole.
  alexApp = await applyAs(alex, "coordinator", { area: ["Membership Coordinator", "Operations Coordinator"] });
  julesApp = await applyAs(jules, "coordinator", { area: ["Response Coordinator"] });
  samApp = await applyAs(sam, "associate_director");
});
after(async () => { await db.close(); await closeAdmin(); });

test("the two review lists are separate, and the status filter reads the stored stage", async () => {
  const coord = await listIds("coordinator");
  assert.deepEqual(new Set(coord), new Set([alexApp, julesApp]));
  assert.deepEqual(await listIds("associate_director"), [samApp]);
  assert.deepEqual(await listIds("coordinator", { status: "submitted" }), coord);
  assert.deepEqual(await listIds("coordinator", { status: "approved" }), []);
  const row = (await api("advancement.review.list", { position: "coordinator" }, { cookie: taylor }))
    .applications.find((a) => a.id === alexApp);
  assert.deepEqual(row.area, ["Membership Coordinator", "Operations Coordinator"],
    "the list shows every role the applicant asked for, not just the first");
  assert.equal(row.stage, "submitted");
  // The mark follows the person's own fixture flag (the fictional load sets it on the
  // scenario world's people): a fixture applicant's application is marked, a real one not.
  assert.equal(row.person.isTest, false, "an unmarked applicant's row is unmarked");
  const kindBefore = (await sql(`SELECT account_kind FROM people WHERE lower(email) = $1`, [ALEX]))[0].account_kind;
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE lower(email) = $1`, [ALEX]);
  const markedRow = (await api("advancement.review.list", { position: "coordinator" }, { cookie: taylor }))
    .applications.find((a) => a.id === alexApp);
  assert.equal(markedRow.person.isTest, true, "a fixture applicant's row carries the test mark for the review list's badge");
  const detail = await getAs(taylor, alexApp);
  assert.equal(detail.ok, true, JSON.stringify(detail));
  assert.equal(detail.person.isTest, true, "the person's record carries the mark for the review screen's badge");
  await sql(`UPDATE people SET account_kind = $2 WHERE lower(email) = $1`, [ALEX, kindBefore]);
});

test("reviewer work appears on Today, one item per position with its count", async () => {
  const items = (await api("work.today", {}, { cookie: taylor })).items
    .filter((i) => i.kind === "advancement.review");
  assert.equal(items.length, 2);
  const coord = items.find((i) => i.href === "#/advancement/review/coordinator");
  assert.equal(coord.vars.count, 2);
  assert.equal(items.find((i) => i.href === "#/advancement/review/associate_director").vars.count, 1);
});

test("the review actions refuse anyone without the advancement_admin duty", async () => {
  // The examples are a Student Supporter and the Technical Coordinator. (Sam, a Response
  // Coordinator, stood here until the sunset fold of 6 December 2026 gave that role the
  // Leadership Applications area.)
  const casey = await sessionFor("casey.kim@example.org");
  for (const cookie of [alex, casey]) {
    const list = await api("advancement.review.list", { position: "coordinator" }, { cookie });
    assert.equal(list.ok, false);
    assert.equal(list.status, 403);
    assert.equal((await getAs(cookie, alexApp)).ok, false);
    assert.equal((await moveAs(cookie, alexApp, "under_review")).ok, false);
    assert.equal((await api("advancement.confirm",
      { applicationId: alexApp, roles: ["SPILL Membership Coordinator"], effectiveDate: "2027-01-05" }, { cookie })).ok, false);
  }
});

test("the full view: answers whole, files downloadable, the person's record beside them", async () => {
  const d = await getAs(taylor, alexApp);
  assert.equal(d.ok, true);
  assert.deepEqual(d.application.answers.area, ["Membership Coordinator", "Operations Coordinator"]);
  assert.equal(d.application.stage, "submitted");
  assert.deepEqual(new Set(d.moves), new Set(["under_review", "declined"]));
  const names = d.files.map((f) => f.name).sort();
  assert.deepEqual(names, ["cover_letter.pdf", "resume.pdf"]);
  const resume = d.files.find((f) => f.name === "resume.pdf");
  const got = await api("advancement.review.file", { applicationId: alexApp, fileId: resume.id }, { cookie: taylor });
  assert.equal(Buffer.from(got.file.dataBase64, "base64").subarray(0, 5).toString(), "%PDF-");
  assert.equal(d.person.name, "Alex", "names show the way SPILL shows them — the preferred name");
  assert.equal(d.person.supporter.ssid, "#9001");
  assert.ok(Array.isArray(d.person.readiness.requirements), "the training record travels with the application");
  assert.ok(d.person.history.applications.some((a) => a.id === alexApp));
  assert.equal(d.appointment, null);
  assert.deepEqual(new Set(d.confirmRoles), new Set(["SPILL Membership Coordinator", "SPILL Operations Coordinator"]));
});

test("a draft is invisible to reviewers until it is sent", async () => {
  // A new cycle opens; Harper starts a draft in it and does not send.
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => { await adv.duplicateTemplate(d, taylorId, "Taylor Brooks", "coordinator", "Spring 2027"); });
  await api("advancement.interest", { position: "coordinator", on: true }, { cookie: harper });
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: harper });
  harperApp = started.view.application.id;
  assert.equal((await getAs(taylor, harperApp)).code, "not_found");
  assert.ok(!(await listIds("coordinator")).includes(harperApp));
});

test("stage moves follow the line; a decline needs its reason; a return can be resent", async () => {
  assert.equal((await moveAs(taylor, alexApp, "recommended")).code, "advancement.bad_transition",
    "recommendation waits for the review to start");
  assert.equal((await moveAs(taylor, alexApp, "under_review")).ok, true);
  const noted = await api("advancement.review.note", { applicationId: alexApp, note: NOTE }, { cookie: taylor });
  assert.equal(noted.ok, true);
  assert.equal((await moveAs(taylor, alexApp, "declined")).code, "advancement.note_needed",
    "a denial records its reason (Board Policy XXII)");
  assert.equal((await moveAs(taylor, alexApp, "returned", "Tell us more about your team.")).ok, true);
  // The applicant edits and resends the same application (stream 2's path).
  const view = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  const resent = await api("advancement.submit",
    { applicationId: alexApp, answers: view.form.answers },
    { cookie: alex });
  assert.equal(resent.ok, true, `resubmit refused: ${resent.code || ""}`);
  assert.equal((await moveAs(taylor, alexApp, "under_review")).ok, true);
  assert.equal((await moveAs(taylor, alexApp, "recommended")).ok, true);
  assert.equal((await moveAs(taylor, alexApp, "approved")).ok, true);
  const d = await getAs(taylor, alexApp);
  assert.equal(d.application.status, "approved");
  assert.equal(d.application.decidedBy, "Taylor");
  const kinds = d.events.map((e) => e.kind);
  assert.ok(kinds.includes("note") && kinds.includes("stage"), "moves and notes are on the timeline");
  assert.ok(d.events.some((e) => e.kind === "note" && e.details.note === NOTE));
});

test("comparison aligns answers on the questions asked — and scores nothing", async () => {
  const cmp = await api("advancement.review.compare", { applicationIds: [alexApp, julesApp] }, { cookie: taylor });
  assert.equal(cmp.ok, true);
  assert.equal(cmp.position, "coordinator");
  assert.ok(cmp.questions.some((q) => q.id === "area"));
  const byId = Object.fromEntries(cmp.applications.map((a) => [a.id, a]));
  assert.deepEqual(byId[alexApp].answers.area, ["Membership Coordinator", "Operations Coordinator"]);
  assert.deepEqual(byId[julesApp].answers.area, ["Response Coordinator"]);
  assert.ok(!/"score"|"rank"/.test(JSON.stringify(cmp)), "no scoring or ranking anywhere in the payload");
  const mixed = await api("advancement.review.compare", { applicationIds: [alexApp, samApp] }, { cookie: taylor });
  assert.equal(mixed.code, "request.invalid", "one position at a time");
});

test("confirm appointment: the record, the confirmer, and the Connect outbox row", async () => {
  const before = await getAs(taylor, alexApp);
  const base = { applicationId: alexApp, effectiveDate: "2027-01-05", expectedUpdatedAt: before.application.updatedAt };
  assert.equal((await api("advancement.confirm", { ...base, roles: [] }, { cookie: taylor })).code,
    "advancement.no_role");
  assert.equal((await api("advancement.confirm",
    { ...base, roles: ["SPILL Technical Coordinator"] }, { cookie: taylor })).code,
    "advancement.no_role", "an appointment carries only the roles the application asked for");
  assert.equal((await api("advancement.confirm",
    { ...base, roles: ["SPILL Membership Coordinator"], effectiveDate: "2027-02-30" }, { cookie: taylor })).code,
    "advancement.bad_date");
  assert.equal((await api("advancement.confirm",
    { ...base, roles: ["SPILL Membership Coordinator"], expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }, { cookie: taylor })).code,
    "advancement.stale", "a record that moved since it was read refuses");
  const done = await api("advancement.confirm", {
    ...base,
    roles: ["SPILL Membership Coordinator", "SPILL Operations Coordinator"],
    authorityBody: "Executive Board", authorityDate: "2026-12-01", authorityRef: "Minutes 2026-12-01",
  }, { cookie: taylor });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  assert.equal(done.sync.sync_status, "pending", "nothing reads as synchronized before Connect confirms");

  const [appt] = await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [done.appointmentId]);
  const taylorId = await personId(TAYLOR);
  assert.equal(appt.confirmed_by, taylorId);
  assert.equal(appt.authority_body, "Executive Board");
  assert.equal(new Date(appt.authority_date).toISOString().slice(0, 10), "2026-12-01");
  assert.equal(appt.authority_ref, "Minutes 2026-12-01");
  assert.equal(new Date(appt.effective_date).toISOString().slice(0, 10), "2027-01-05");

  const [appRow] = await sql(`SELECT status, appointment_id FROM leadership_applications WHERE id = $1`, [alexApp]);
  assert.equal(appRow.status, "appointed");
  assert.equal(appRow.appointment_id, done.appointmentId);

  const [person] = await sql(`SELECT intranet_subject FROM people WHERE id = $1`, [await personId(ALEX)]);
  const [queued] = await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1`, [done.appointmentId]);
  assert.equal(queued.subject, person.intranet_subject, "the sync is keyed by the Connect subject alone");
  assert.equal(queued.status, "pending");
  const update = queued.payload.updates[0];
  assert.equal(update.ref, done.appointmentId);
  assert.equal(update.sub, person.intranet_subject);
  assert.equal(update.area, "spill");
  assert.deepEqual(update.roles, { add: ["SPILL Membership Coordinator", "SPILL Operations Coordinator"], remove: [] });
  assert.equal(update.title, "SPILL Membership Coordinator, SPILL Operations Coordinator");
  assert.deepEqual(update.appointment, {
    status: "appointed", effectiveDate: "2027-01-05",
    position: "SPILL Membership Coordinator, SPILL Operations Coordinator",
    authority: "Executive Board — 2026-12-01 — Minutes 2026-12-01",
  });
  assert.ok(update.at, "the payload carries the recording time Connect's stale rule reads");

  const d = await getAs(taylor, alexApp);
  assert.equal(d.application.stage, "pending_activation", "appointed is not yet active — onboarding is still owed");
  assert.equal(d.sync.sync_status, "pending");
  assert.equal((await api("advancement.confirm", { ...base, roles: ["SPILL Membership Coordinator"] },
    { cookie: taylor })).code, "advancement.bad_transition", "an appointment is confirmed once");
});

test("a withdrawal under the reviewer ends the review where it stands", async () => {
  // Harper sends the draft she started, a reviewer opens it, and she withdraws.
  const view = await api("advancement.application", { position: "coordinator" }, { cookie: harper });
  const files = {};
  for (const s of view.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: harperApp, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie: harper });
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: harperApp, answers: fullAnswers(view.form.def, files) }, { cookie: harper });
  assert.equal(sent.ok, true);
  assert.deepEqual(await listIds("coordinator", { cycle: "Spring 2027" }), [harperApp],
    "the cycle filter finds the new cycle's applications");
  assert.equal((await api("advancement.withdraw", { applicationId: harperApp, confirm: true }, { cookie: harper })).ok, true);
  assert.equal((await moveAs(taylor, harperApp, "under_review")).code, "advancement.stale",
    "the guarded move refuses rather than moving a withdrawn application");
});

test("the Associate Director appointment carries the one label", async () => {
  assert.equal((await moveAs(taylor, samApp, "under_review")).ok, true);
  assert.equal((await moveAs(taylor, samApp, "recommended")).ok, true);
  assert.equal((await moveAs(taylor, samApp, "approved")).ok, true);
  const d = await getAs(taylor, samApp);
  assert.deepEqual(d.confirmRoles, ["Associate Director of Badger SPILL"]);
  const done = await api("advancement.confirm", {
    applicationId: samApp, roles: ["Associate Director of Badger SPILL"],
    effectiveDate: "2027-01-05", expectedUpdatedAt: d.application.updatedAt,
  }, { cookie: taylor });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  const [queued] = await sql(`SELECT * FROM leadership_sync_queue WHERE appointment_id = $1`, [done.appointmentId]);
  assert.equal(queued.subject, "sub_fx_sam");
  assert.equal(queued.payload.updates[0].title, "Associate Director of Badger SPILL");
  assert.deepEqual(queued.payload.updates[0].roles.add, ["Associate Director of Badger SPILL"]);
  assert.equal(queued.payload.updates[0].appointment.authority, "",
    "no authority record was given, and none is invented (decision 2)");
});

test("an appointment for a person with no Connect record linked refuses, and sends nothing", async () => {
  assert.equal((await moveAs(taylor, julesApp, "under_review")).ok, true);
  assert.equal((await moveAs(taylor, julesApp, "recommended")).ok, true);
  assert.equal((await moveAs(taylor, julesApp, "approved")).ok, true);
  const julesId = await personId(JULES);
  const [{ intranet_subject: subject }] = await sql(`SELECT intranet_subject FROM people WHERE id = $1`, [julesId]);
  await sql(`UPDATE people SET intranet_subject = '' WHERE id = $1`, [julesId]);
  const refused = await api("advancement.confirm", {
    applicationId: julesApp, roles: ["SPILL Response Coordinator"], effectiveDate: "2027-01-05",
  }, { cookie: taylor });
  assert.equal(refused.code, "advancement.no_subject");
  const [appRow] = await sql(`SELECT status, appointment_id FROM leadership_applications WHERE id = $1`, [julesApp]);
  assert.equal(appRow.status, "approved", "the application stays approved — nothing half-happened");
  assert.equal(appRow.appointment_id, null);
  await sql(`UPDATE people SET intranet_subject = $1 WHERE id = $2`, [subject, julesId]);
  const d = await getAs(taylor, julesApp);
  const done = await api("advancement.confirm", {
    applicationId: julesApp, roles: ["SPILL Response Coordinator"], effectiveDate: "2027-01-05",
    expectedUpdatedAt: d.application.updatedAt,
  }, { cookie: taylor });
  assert.equal(done.ok, true, `confirm refused after relinking: ${done.code || ""}`);
});

test("internal notes never reach the applicant, and every review act is audited", async () => {
  const view = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  assert.ok(!JSON.stringify(view).includes(NOTE), "the note is not in the applicant's payload");
  const mine = await api("advancement.opportunities", {}, { cookie: alex });
  assert.ok(!JSON.stringify(mine).includes(NOTE));
  const actions = (await sql(
    `SELECT DISTINCT action FROM audit_log WHERE action = ANY($1)`,
    [["advancement.review_moved", "advancement.review_note", "advancement.appointment_confirmed"]]))
    .map((r) => r.action).sort();
  assert.deepEqual(actions,
    ["advancement.appointment_confirmed", "advancement.review_moved", "advancement.review_note"]);
});
