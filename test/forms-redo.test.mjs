/* Forms redo requests (the owner, 3 December 2026): a coordinator holding the Forms pop-up's
 * permission (case.match) can ask a supporter to fill in Coverage & Comfort and/or Student
 * Supporters' Resource Experience again — one supporter from the pop-up, or a picked list in
 * bulk. The supporter is emailed and sees the form as to-do again; until they refile, matching
 * treats the form as not filed; the old answers stay on file, shown in the pop-up as the
 * previous answers with the request's who and when. A repeat press while a request stands is
 * a no-op: no second row, no second email. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, loadApp, seed, api, sessionFor, sql, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";
import { COMFORT_OPTIONS, EXPERIENCE_OPTIONS } from "../site/shared/forms.mjs";

const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const MORGAN = "morgan.lee@example.org";   // the seeded membership reader (member.person's permission)

const COMFORT_ROWS = ["academic", "alcohol", "body_image", "disabilities", "drugs", "family", "financial",
  "friendship", "grief", "housing", "international", "loneliness", "military", "physical_health", "religion",
  "romantic", "roommate", "self_esteem", "sex", "sexuality", "social_justice", "future", "study_abroad"];
const EXPERIENCE_ROWS = ["academic", "alcohol_drugs", "basic_needs", "career", "disability", "financial",
  "grief", "housing", "identity", "military", "mental_health", "parenting", "physical_health", "safety",
  "lgbtqia", "social"];
const comfortAnswers = (over = {}) => Object.fromEntries(COMFORT_ROWS.map((r) => [r, over[r] || COMFORT_OPTIONS[1]]));
const experienceAnswers = (over = {}) => Object.fromEntries(EXPERIENCE_ROWS.map((r) => [r, over[r] || EXPERIENCE_OPTIONS[1]]));

let dbx;
before(async () => { dbx = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused"); });
after(async () => { await dbx.close(); });

const propose = async (caseId, personIds, manual = true) => {
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  return api("coord.propose", { caseId, version: d.case.version, personIds, manual }, { cookie: rc });
};
async function clearedCase() {
  const c = await newCase();
  await screenAndClear(c.caseId);
  return c.caseId;
}
const redoRows = (pid) => sql(`SELECT form_key, cleared_at FROM form_redo_requests WHERE person_id = $1 ORDER BY form_key, requested_at`, [pid]);
const redoMail = (pid) => sql(`SELECT is_test, render_spec->'vars'->>'forms_text' AS forms_text FROM outbound_messages
                               WHERE recipient_kind = 'person' AND recipient_ref = $1 AND kind = 'forms_redo' ORDER BY created_at`, [String(pid)]);
const comfortCount = async (pid) => (await sql(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE person_id = $1`, [pid]))[0].n;

test("a single request: one email, the state on the pop-up data and the record, the old answers kept", async () => {
  const rc = await sessionFor(RC);
  const alex = await personId(ALEX);
  const comfortBefore = await comfortCount(alex);

  const pv = await api("coord.formsRedo", { personId: alex, formKey: "topic_form", preview: true }, { cookie: rc });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(Number(pv.total), 1, "the preview shows the one email");
  assert.equal((await redoRows(alex)).length, 0, "the preview wrote nothing");
  assert.equal((await redoMail(alex)).length, 0, "the preview sent nothing");

  const r = await api("coord.formsRedo", { personId: alex, formKey: "topic_form", previewHash: pv.previewHash }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r), "the send bound to the preview goes through");
  assert.deepEqual(r.people[0].requested, ["topic_form"]);
  assert.equal(r.emailed, 1);
  assert.equal(r.people[0].redoState.length, 1, "the answer carries the new request's who and when, for the pop-up's in-place mark");
  assert.ok(r.people[0].redoState[0].by.length > 0 && r.people[0].redoState[0].at);

  const rows = await redoRows(alex);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].form_key, "topic_form");
  assert.equal(rows[0].cleared_at, null, "the request stands");

  const mail = await redoMail(alex);
  assert.equal(mail.length, 1, "exactly one email");
  assert.equal(mail[0].is_test, false, "an ordinary supporter's redo email queues like their other mail");
  assert.equal(mail[0].forms_text, "Coverage & Comfort: SPILL Topics", "the email names the form, by its current title");

  // The pop-up's data: the request's who and when ride with the form, and the answers are still there.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { personForms } = await import("../netlify/lib/domain/forms.mjs");
  const found = await tx((db) => personForms(db, alex));
  const cov = found.find((f) => f.key === "topic_form");
  assert.ok(cov.redo, "the redo state is on the form");
  assert.ok(cov.redo.by && cov.redo.by.length > 0, "who requested it");
  assert.ok(cov.redo.at, "when it was requested");
  // Alex's comfort sits in topic_comfort only (no filed response): the count below is the
  // not-deleted proof for it. A filed form's previous answers ride in personForms itself —
  // the Resource Experience test asserts that on Blake.
  assert.equal(found.find((f) => f.key === "resource_form").redo, null, "the other form is untouched");

  // The record's data carries the same state.
  const rec = await api("member.person", { personId: alex }, { cookie: await sessionFor(MORGAN) });
  assert.equal(rec.formsRedo.length, 1);
  assert.equal(rec.formsRedo[0].formKey, "topic_form");
  assert.ok(rec.formsRedo[0].by.length > 0);

  assert.equal(await comfortCount(alex), comfortBefore, "no answers were deleted");
});

test("a repeat press while a request stands is a no-op: no second row, no second email", async () => {
  const rc = await sessionFor(RC);
  const alex = await personId(ALEX);
  const r = await api("coord.formsRedo", { personId: alex, formKey: "topic_form" }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.people[0].requested, []);
  assert.deepEqual(r.people[0].outstanding, ["topic_form"]);
  assert.equal(r.people[0].standingState.length, 1, "the standing request's who and when ride along");
  assert.ok(r.people[0].standingState[0].by.length > 0 && r.people[0].standingState[0].at);
  assert.equal(r.emailed, 0);
  assert.equal((await redoRows(alex)).length, 1, "still one request");
  assert.equal((await redoMail(alex)).length, 1, "still one email");
});

test("the gate: a Coverage & Comfort redo refuses the offer as forms_coverage until the supporter refiles", async () => {
  const alex = await personId(ALEX);
  const p = await propose(await clearedCase(), [alex]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.equal(p.code, "assignment.supporter_ineligible");
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Alex", "forms_coverage"]]);

  const ck = await sessionFor(ALEX);
  const list = await api("myforms.list", {}, { cookie: ck });
  assert.deepEqual(list.matching.missing, ["topic_form"], "the supporter's own prompt names the form");
  assert.equal(list.forms.find((f) => f.key === "topic_form").done, false, "the form shows as to-do again");

  const sent = await api("myforms.submit", { form: "topic_form", answers: { comfort: comfortAnswers() } }, { cookie: ck });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  const rows = await redoRows(alex);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].cleared_at, "refiling cleared the request");

  const p2 = await propose(await clearedCase(), [alex]);
  assert.equal(p2.ok, true, JSON.stringify(p2), "matching counts the new answers");
  const list2 = await api("myforms.list", {}, { cookie: ck });
  assert.deepEqual(list2.matching.missing, []);
  assert.equal(list2.forms.find((f) => f.key === "topic_form").done, true);
});

test("the supporter's own list: a ticked form shows as to-do again while a redo stands", async () => {
  const rc = await sessionFor(RC);
  const alex = await personId(ALEX);
  const ck = await sessionFor(ALEX);
  // The gate test above ended with Alex's refiling on file and ticked.
  assert.equal((await api("myforms.list", {}, { cookie: ck })).forms.find((f) => f.key === "topic_form").done, true, "filed and ticked");
  const r = await api("coord.formsRedo", { personId: alex, formKey: "topic_form" }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const list = await api("myforms.list", {}, { cookie: ck });
  assert.equal(list.forms.find((f) => f.key === "topic_form").done, false, "to-do again while the redo stands");
  assert.deepEqual(list.matching.missing, ["topic_form"]);
  const sent = await api("myforms.submit", { form: "topic_form", answers: { comfort: comfortAnswers() } }, { cookie: ck });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.equal((await api("myforms.list", {}, { cookie: ck })).forms.find((f) => f.key === "topic_form").done, true, "ticked again after refiling");
});

test("a Resource Experience redo refuses as forms_resource; refiling clears it", async () => {
  const rc = await sessionFor(RC);
  const blake = await personId(BLAKE);
  const r = await api("coord.formsRedo", { personId: blake, formKey: "resource_form" }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.emailed, 1);
  assert.equal((await redoMail(blake))[0].forms_text, "Student Supporters’ Resource Experience");

  const p = await propose(await clearedCase(), [blake]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Blake", "forms_resource"]]);

  // The pop-up's data under the standing request: the redo state, and the previous answers
  // still there to be marked as previous.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { personForms } = await import("../netlify/lib/domain/forms.mjs");
  const res = (await tx((db) => personForms(db, blake))).find((f) => f.key === "resource_form");
  assert.ok(res.redo && res.redo.by, "the request's who rides with the form");
  assert.ok(res.response && res.response.answers && res.response.answers.experience, "the previous answers are still on file");

  const ck = await sessionFor(BLAKE);
  const list = await api("myforms.list", {}, { cookie: ck });
  assert.deepEqual(list.matching.missing, ["resource_form"]);
  const sent = await api("myforms.submit", { form: "resource_form", answers: { experience: experienceAnswers() } }, { cookie: ck });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.ok((await redoRows(blake))[0].cleared_at, "refiling cleared the request");
  const p2 = await propose(await clearedCase(), [blake]);
  assert.equal(p2.ok, true, JSON.stringify(p2));
});

test("bulk: one email per supporter naming both forms; a second bulk press sends nothing new", async () => {
  const rc = await sessionFor(RC);
  const charlie = await personId(CHARLIE);
  const dana = await personId(DANA);
  const r = await api("coord.formsRedoBulk", { personIds: [charlie, dana] }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.emailed, 2, "one email each");
  for (const pid of [charlie, dana]) {
    assert.equal((await redoRows(pid)).length, 2, "both forms asked for");
    const mail = await redoMail(pid);
    assert.equal(mail.length, 1, "one email, not one per form");
    assert.equal(mail[0].forms_text, "Coverage & Comfort: SPILL Topics and Student Supporters’ Resource Experience");
  }
  const p = await propose(await clearedCase(), [charlie]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Charlie", "forms_coverage"], ["Charlie", "forms_resource"]]);

  const r2 = await api("coord.formsRedoBulk", { personIds: [charlie, dana] }, { cookie: rc });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.emailed, 0, "nothing new to ask for, nothing sent");
  assert.equal((await redoMail(charlie)).length, 1);
  assert.equal((await redoMail(dana)).length, 1);
});

test("a supporter cannot request a redo; a form not on file asks nothing; a fictional account's email is test mail", async () => {
  const emery = await personId(EMERY);
  const asAlex = await api("coord.formsRedo", { personId: emery, formKey: "topic_form" }, { cookie: await sessionFor(ALEX) });
  assert.equal(asAlex.ok, false, "the pop-up's permission guards the request");

  const rc = await sessionFor(RC);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [emery]);
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [emery]);
  const r = await api("coord.formsRedoBulk", { personIds: [emery] }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.emailed, 0, "nothing on file, nothing to redo");
  assert.deepEqual([...r.people[0].notFiled].sort(), ["resource_form", "topic_form"]);
  assert.equal((await redoRows(emery)).length, 0);

  // Emery files both forms in the portal, then — as a fictional (Development Mode) account — is
  // asked for one again: the email is test mail, the site's rule for fictional people's mail.
  const ck = await sessionFor(EMERY);
  assert.equal((await api("myforms.submit", { form: "topic_form", answers: { comfort: comfortAnswers() } }, { cookie: ck })).ok, true);
  assert.equal((await api("myforms.submit", { form: "resource_form", answers: { experience: experienceAnswers() } }, { cookie: ck })).ok, true);
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [emery]);
  const r2 = await api("coord.formsRedo", { personId: emery, formKey: "topic_form" }, { cookie: rc });
  assert.equal(r2.ok, true, JSON.stringify(r2));
  assert.equal(r2.emailed, 1);
  assert.equal((await redoMail(emery))[0].is_test, true, "a fictional account's redo email is test mail, never real mail");

  // A removed account is not asked: nothing more is written or sent to it.
  await sql(`UPDATE people SET removed_from_spill = TRUE WHERE id = $1`, [emery]);
  const r3 = await api("coord.formsRedoBulk", { personIds: [emery] }, { cookie: rc });
  assert.equal(r3.ok, true, JSON.stringify(r3));
  assert.equal(r3.emailed, 0);
  assert.equal(r3.people[0].skipped, true);
  assert.equal((await redoRows(emery)).length, 1, "only the earlier request stands");
  assert.equal((await redoMail(emery)).length, 1, "no second email");
});
