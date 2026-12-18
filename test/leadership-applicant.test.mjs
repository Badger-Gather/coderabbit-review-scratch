/* Leadership Applications — the applicant's side (stream 2, 21 November 2026): the Leadership
 * Opportunities view, the interest toggle and its Today task, starting a draft pinned to the
 * published template version, lenient autosave, uploads checked by their bytes, the full check
 * at send, withdrawal as a recorded event, and eligibility enforced by the server at interest
 * and at start. The model underneath is pinned by leadership-foundation.test.mjs; the reviewer
 * screens are a later stream. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — holds advancement.configure
const ALEX = "alex.moreno@example.org";       // Student Supporter — holds advancement.apply only
const SAM = "sam.okafor@example.org";         // Response Coordinator, confirmed in role
const JULES = "jules.bennett@example.org";    // trainee with incomplete onboarding evidence
const HARPER = "harper.quinn@example.org";    // trainee with complete onboarding evidence

let db, tx, adv;
let alex, jules, sam, harper;
let appId = null, resumeId = null, coverId = null, publishedVersion = null;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");
const NOT_PDF = Buffer.from("this is plainly not a pdf").toString("base64");

async function makeActiveSupporter(email, ssid) {
  const id = await personId(email);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,NOW()) ON CONFLICT DO NOTHING`, [id, ssid]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [id, label]);
  return id;
}

const viewOf = (r, position) => r.positions.find((p) => p.position === position);
const todayKinds = async (cookie) => (await api("work.today", {}, { cookie })).items.filter((i) => String(i.kind).startsWith("advancement."));

/* A complete, valid set of answers for whatever form the server hands over: the test never
 * hardcodes a question — it answers the published template it is given. */
function fullAnswers(def, files = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return out;
}

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  // Publish the Coordinator template (version 1) and open the position, with the readiness
  // condition off so this suite exercises the applicant flow, not the eligibility internals
  // (leadership-foundation.test.mjs pins those).
  const taylor = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    publishedVersion = (await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", cur.def)).version;
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await makeActiveSupporter(ALEX, "#9001");
  alex = await sessionFor(ALEX);
  jules = await sessionFor(JULES);
  sam = await sessionFor(SAM);
  harper = await sessionFor(HARPER);
});
after(async () => { await db.close(); await closeAdmin(); });

test("opportunities: both positions as the person sees them — open and eligible, or closed", async () => {
  const r = await api("advancement.opportunities", {}, { cookie: alex });
  assert.equal(r.ok, true);
  assert.equal(r.person.email, ALEX);
  const coord = viewOf(r, "coordinator");
  assert.equal(coord.open, true);
  assert.equal(coord.eligibility.eligible, true);
  assert.equal(coord.template.title, "SPILL Coordinator");
  assert.equal(coord.interest, null);
  assert.equal(coord.application, null);
  const ad = viewOf(r, "associate_director");
  assert.equal(ad.open, false, "the Associate Director position starts closed");
});

test("the gates: interest refused from someone not eligible — the missing conditions named", async () => {
  // The Associate Director position is closed AND Alex is not a Coordinator.
  // Interest itself no longer waits for the window (the owner, 22 November 2026 — it may
  // be recorded while applications are closed), so the refusal that answers is the
  // eligibility one, and it names what is missing. Starting still waits (below, and in
  // leadership-openings.test.mjs, which pins the closed start and the opening prompts).
  const closed = await api("advancement.interest", { position: "associate_director", on: true }, { cookie: alex });
  assert.equal(closed.code, "advancement.not_eligible");
  assert.ok(closed.missing.includes("a confirmed Coordinator"));
  const opp = await api("advancement.opportunities", {}, { cookie: jules });
  const coord = viewOf(opp, "coordinator");
  assert.equal(coord.eligibility.eligible, false);
  assert.ok(coord.eligibility.missing.includes("an Active Student Supporter"), "the reason is stated plainly");
  const no = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: jules });
  assert.equal(no.code, "advancement.not_eligible");
  assert.ok(no.missing.includes("an Active Student Supporter"));
  const early = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(early.code, "advancement.not_interested", "an application starts only after interest");
});

test("interest on makes the Today task; starting pins the version; toggling off keeps the draft", async () => {
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  assert.equal(on.ok, true);
  assert.ok(on.view.interest.expressedAt, "interest is recorded with its date");
  let items = await todayKinds(alex);
  assert.ok(items.some((i) => i.kind === "advancement.interest" && i.key === "advancement:coordinator"),
    "the Today task appears in its own advancement category");

  const started = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(started.ok, true);
  assert.equal(started.view.application.status, "draft");
  assert.equal(started.view.application.templateVersion, publishedVersion, "the draft pins the published version in force");
  appId = started.view.application.id;

  const saved = await api("advancement.save", { applicationId: appId, answers: { area: ["Operations Coordinator"] } }, { cookie: alex });
  assert.equal(saved.ok, true);
  assert.ok(saved.savedAt, "the autosave answers with when it saved");

  const off = await api("advancement.interest", { position: "coordinator", on: false }, { cookie: alex });
  assert.equal(off.ok, true);
  assert.equal(off.view.interest, null);
  assert.equal(off.view.application.status, "draft", "turning interest off does not delete the draft");
  items = await todayKinds(alex);
  assert.deepEqual(items, [], "turning interest off removes the Today task — the draft stays in Your Account, not on Today");

  const back = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  assert.equal(back.ok, true);
});

test("draft saves are lenient but real, and another person's draft is not found", async () => {
  const tooLong = await api("advancement.save", { applicationId: appId, answers: { why: "x".repeat(3001) } }, { cookie: alex });
  assert.equal(tooLong.code, "form.invalid", "an answer that could never be sent is refused at save, not at the end");
  assert.ok(Array.isArray(tooLong.errors) && tooLong.errors.length >= 1);
  const partial = await api("advancement.save", { applicationId: appId, answers: { area: ["Operations Coordinator"], why: "Because the work matters." } }, { cookie: alex });
  assert.equal(partial.ok, true, "a half-finished draft saves — unanswered questions are not yet a problem");
  const strangerSave = await api("advancement.save", { applicationId: appId, answers: {} }, { cookie: sam });
  assert.equal(strangerSave.code, "not_found", "someone else's application reads as not found");
  const strangerUpload = await api("advancement.upload", { applicationId: appId, question: "resume", name: "r.pdf", dataBase64: PDF }, { cookie: sam });
  assert.equal(strangerUpload.code, "not_found");
  const badId = await api("advancement.save", { applicationId: "not-an-application", answers: {} }, { cookie: alex });
  assert.equal(badId.code, "not_found");
});

test("uploads: a real PDF is kept on the draft; a file that is not what it claims is refused", async () => {
  const up1 = await api("advancement.upload", { applicationId: appId, question: "resume", name: "resume.pdf", dataBase64: PDF }, { cookie: alex });
  assert.equal(up1.ok, true);
  resumeId = up1.file.id;
  const up2 = await api("advancement.upload", { applicationId: appId, question: "cover_letter", name: "cover.pdf", dataBase64: PDF }, { cookie: alex });
  assert.equal(up2.ok, true);
  coverId = up2.file.id;
  const fake = await api("advancement.upload", { applicationId: appId, question: "resume", name: "fake.pdf", dataBase64: NOT_PDF }, { cookie: alex });
  assert.equal(fake.code, "form.file_type", "the file is checked by its own bytes, not its name");
  const page = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  assert.equal(page.view.files.length, 2);
  assert.deepEqual(page.form.answers, { area: ["Operations Coordinator"], why: "Because the work matters." },
    "the saved draft reads back as it was left — the role answer an array, one entry per role chosen");
});

test("send: the full check refuses an incomplete application; a complete one is sent and locks", async () => {
  const incomplete = await api("advancement.submit", { applicationId: appId, answers: {} }, { cookie: alex });
  assert.equal(incomplete.code, "form.invalid");
  assert.ok(incomplete.errors.length >= 3, "every missing answer is named");

  const page = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  const answers = fullAnswers(page.form.def, { resume: resumeId, cover_letter: coverId });
  // The role question is select-all-that-apply (the owner's correction, 21 November 2026):
  // no selection at all is refused, and more than one role can be sent and stored.
  answers.area = ["Membership Coordinator", "Operations Coordinator"];
  const none = await api("advancement.submit", { applicationId: appId, answers: { ...answers, area: [] } }, { cookie: alex });
  assert.equal(none.code, "form.invalid", "applying for no role at all is refused");
  assert.ok(none.errors.some((e) => e.question === "area"));
  const sent = await api("advancement.submit", { applicationId: appId, answers }, { cookie: alex });
  assert.equal(sent.ok, true);
  assert.deepEqual(sent.form.answers.area, ["Membership Coordinator", "Operations Coordinator"],
    "both roles are stored, as an array — the shape the review side reads");
  assert.equal(sent.view.application.status, "submitted");
  assert.equal(sent.view.stage.label, "Submitted");
  assert.ok(sent.view.application.submittedAt);
  const [ev] = await sql(`SELECT COUNT(*)::int AS n FROM leadership_application_events WHERE application_id = $1 AND kind = 'submitted'`, [appId]);
  assert.equal(ev.n, 1, "the send is recorded as an event");
  assert.deepEqual(await todayKinds(alex), [], "after sending, the task is replaced — no advancement task remains");

  const lockedSave = await api("advancement.save", { applicationId: appId, answers }, { cookie: alex });
  assert.equal(lockedSave.code, "advancement.locked", "a sent application can't be edited");
  const again = await api("advancement.submit", { applicationId: appId, answers }, { cookie: alex });
  assert.equal(again.code, "advancement.locked", "a second send is refused, never a second send");
  const off = await api("advancement.interest", { position: "coordinator", on: false }, { cookie: alex });
  assert.equal(off.code, "advancement.interest_sent", "once sent, interest is no longer the switch — withdrawing is");
});

test("withdrawal: confirmed, recorded as an event, and the application stays on record", async () => {
  const unconfirmed = await api("advancement.withdraw", { applicationId: appId }, { cookie: alex });
  assert.equal(unconfirmed.code, "request.invalid", "withdrawal asks for confirmation first");
  const out = await api("advancement.withdraw", { applicationId: appId, confirm: true }, { cookie: alex });
  assert.equal(out.ok, true);
  assert.equal(out.view.application.status, "withdrawn");
  assert.equal(out.view.interest, null, "withdrawing ends the interest behind it");
  const [kept] = await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications WHERE id = $1`, [appId]);
  assert.equal(kept.n, 1, "withdrawn is a state, never a deletion");
  const kinds = (await sql(`SELECT kind FROM leadership_application_events WHERE application_id = $1 ORDER BY at`, [appId])).map((r) => r.kind);
  assert.ok(kinds.includes("withdrawn"));
  const twice = await api("advancement.withdraw", { applicationId: appId, confirm: true }, { cookie: alex });
  assert.equal(twice.code, "advancement.cant_withdraw");
});

test("a new cycle starts fresh; a returned application can be edited and sent again", async () => {
  await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  const second = started.view.application.id;
  assert.notEqual(second, appId, "expressing interest again starts a fresh application");
  const draftWithdraw = await api("advancement.withdraw", { applicationId: second, confirm: true }, { cookie: alex });
  assert.equal(draftWithdraw.code, "advancement.cant_withdraw", "a draft is deleted by nobody — withdrawal is for sent applications");

  const up = await api("advancement.upload", { applicationId: second, question: "resume", name: "resume.pdf", dataBase64: PDF }, { cookie: alex });
  const up2 = await api("advancement.upload", { applicationId: second, question: "cover_letter", name: "cover.pdf", dataBase64: PDF }, { cookie: alex });
  const page = await api("advancement.application", { position: "coordinator" }, { cookie: alex });
  const answers = fullAnswers(page.form.def, { resume: up.file.id, cover_letter: up2.file.id });
  assert.equal((await api("advancement.submit", { applicationId: second, answers }, { cookie: alex })).ok, true);

  // A reviewer returns it for more information (the return itself is stream 3's act; the
  // applicant's side of it — edit and send again — is this stream's).
  await sql(`UPDATE leadership_applications SET status = 'returned' WHERE id = $1`, [second]);
  const edit = await api("advancement.save", { applicationId: second, answers: { ...answers, anything_else: "One more thing." } }, { cookie: alex });
  assert.equal(edit.ok, true, "a returned application is editable again");
  const resent = await api("advancement.submit", { applicationId: second, answers: { ...answers, anything_else: "One more thing." } }, { cookie: alex });
  assert.equal(resent.ok, true);
  assert.equal(resent.view.application.status, "submitted");
  const kinds = (await sql(`SELECT kind FROM leadership_application_events WHERE application_id = $1 ORDER BY at`, [second])).map((r) => r.kind);
  assert.ok(kinds.includes("resubmitted"), "sending again is recorded as its own event");
});

test("eligibility is checked again at start: standing lost after interest is recorded stops the start", async () => {
  await makeActiveSupporter(HARPER, "#9901");
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: harper });
  assert.equal(on.ok, true);
  const hid = await personId(HARPER);
  await sql(`UPDATE people SET suspended_at = NOW() WHERE id = $1`, [hid]);
  const start = await api("advancement.start", { position: "coordinator" }, { cookie: harper });
  assert.equal(start.code, "advancement.not_eligible", "good standing is re-read when the application starts");
  await sql(`UPDATE people SET suspended_at = NULL WHERE id = $1`, [hid]);
  const ok = await api("advancement.start", { position: "coordinator" }, { cookie: harper });
  assert.equal(ok.ok, true);
});
