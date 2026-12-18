/* Matching needs both forms' information on file (the owner, 17 November 2026): a supporter can
 * be offered a SPILL only when Coverage & Comfort answers (topic_comfort rows) and a filed
 * Resource Experience response are on file. A checklist tick alone — a roster grandfather row, a
 * workbook row held as evidence only — carries no answers and does not count. A response filed by
 * the workbook import counts in full, and a supporter can open a filed form, change the answers
 * and send it again: the newest answers are what matching reads. */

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

const COMFORT_ROWS = ["academic", "alcohol", "body_image", "disabilities", "drugs", "family", "financial",
  "friendship", "grief", "housing", "international", "loneliness", "military", "physical_health", "religion",
  "romantic", "roommate", "self_esteem", "sex", "sexuality", "social_justice", "future", "study_abroad"];
const EXPERIENCE_ROWS = ["academic", "alcohol_drugs", "basic_needs", "career", "disability", "financial",
  "grief", "housing", "identity", "military", "mental_health", "parenting", "physical_health", "safety",
  "lgbtqia", "social"];
const comfortAnswers = (over = {}) => Object.fromEntries(COMFORT_ROWS.map((r) => [r, over[r] || COMFORT_OPTIONS[1]]));
const experienceAnswers = (over = {}) => Object.fromEntries(EXPERIENCE_ROWS.map((r) => [r, over[r] || EXPERIENCE_OPTIONS[1]]));

let dbx;
before(async () => { dbx = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await dbx.close(); });

const year = async () => (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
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

/* A form_responses row in exactly the shape the workbook import files (workbookFormResponses):
 * the row's own ref, the person it belongs to, the answers mapped onto the form's question ids. */
async function importedResponse(email, key, answers, ref) {
  const pid = await personId(email);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
             VALUES ($1,$2,1,$3,NULL,$4,$5,$6,FALSE,$7)`,
    [ref, key, await year(), pid, email, JSON.stringify(answers), new Date(Date.now() - 86400000).toISOString()]);
}

test("with both forms on file, a supporter is proposed and dispatched as before", async () => {
  const caseId = await clearedCase();
  const alex = await personId(ALEX);
  const p = await propose(caseId, [alex], false);
  assert.equal(p.ok, true, JSON.stringify(p));
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  const mine = d.assignments.filter((a) => a.status === "proposed");
  assert.equal(mine.length, 1);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: mine.map((a) => a.id) }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  assert.equal(ap.approved.length, 1);
});

test("no Resource Experience response: the offer is refused, naming the form, and the supporter is prompted", async () => {
  const caseId = await clearedCase();
  const blake = await personId(BLAKE);
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [blake]);

  const rc = await sessionFor(RC);
  const auto = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(auto.candidates.some((c) => c.personId === blake), false, "not a candidate on the automatic list");
  const manual = await api("coord.recommend", { caseId, manual: true }, { cookie: rc });
  assert.equal(manual.candidates.some((c) => c.personId === blake), false,
    "not on the manual list either — the wider list is wider by score only, never by missing forms (filter fix, 21 November 2026)");

  const p = await propose(caseId, [blake]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.equal(p.code, "assignment.supporter_ineligible");
  assert.equal(p.step, "propose");
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Blake", "forms_resource"]]);

  const list = await api("myforms.list", {}, { cookie: await sessionFor(BLAKE) });
  assert.deepEqual(list.matching.missing, ["resource_form"], "the supporter's own prompt names the form");
});

test("no Coverage & Comfort information: the offer is refused, naming the form", async () => {
  const caseId = await clearedCase();
  const charlie = await personId(CHARLIE);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [charlie]);
  const p = await propose(caseId, [charlie]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.equal(p.code, "assignment.supporter_ineligible");
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Charlie", "forms_coverage"]]);
  const list = await api("myforms.list", {}, { cookie: await sessionFor(CHARLIE) });
  assert.deepEqual(list.matching.missing, ["topic_form"]);
});

test("both forms missing: the refusal names each form", async () => {
  const caseId = await clearedCase();
  const dana = await personId(DANA);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [dana]);
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [dana]);
  const p = await propose(caseId, [dana]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]),
    [["Dana", "forms_coverage"], ["Dana", "forms_resource"]]);
  const list = await api("myforms.list", {}, { cookie: await sessionFor(DANA) });
  assert.deepEqual(list.matching.missing, ["topic_form", "resource_form"]);
});

test("legacy information counts: workbook-ingested comfort and an imported Resource Experience response pass the gate", async () => {
  const caseId = await clearedCase();
  const emery = await personId(EMERY);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [emery]);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [emery]);

  // Coverage as the workbook sync delivers it: a topic_form event whose answers are ingested.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  await tx((db) => ingestEvents(db, [{
    sourceEventId: "workbook:emery:topic_form", kind: "topic_form", email: EMERY,
    occurredAt: new Date(Date.now() - 86400000).toISOString(), value: true,
    detail: { topics: { "Loneliness and isolation": "Very Comfortable", "Adjusting to college": "Somewhat Comfortable" } },
  }], { source: "workbook" }));
  // Resource Experience as the workbook import files it: a real response on the person.
  await importedResponse(EMERY, "resource_form", { experience: experienceAnswers({ academic: EXPERIENCE_OPTIONS[0] }) }, "F-IMP0RTED01");

  const p = await propose(caseId, [emery]);
  assert.equal(p.ok, true, JSON.stringify(p));
  const list = await api("myforms.list", {}, { cookie: await sessionFor(EMERY) });
  assert.deepEqual(list.matching.missing, [], "no prompt: nothing is missing");
});

test("a supporter can open an imported form, change the answers, and matching reads the update", async () => {
  const emery = await personId(EMERY);
  const ck = await sessionFor(EMERY);
  // The imported Coverage & Comfort response as well (the import files both forms' responses).
  await importedResponse(EMERY, "topic_form",
    { comfort: comfortAnswers({ loneliness: COMFORT_OPTIONS[0], academic: COMFORT_OPTIONS[1] }) }, "F-IMP0RTED02");

  const cov = await api("myforms.form", { form: "topic_form" }, { cookie: ck });
  assert.equal(cov.form.answers.comfort.loneliness, COMFORT_OPTIONS[0], "the imported answers are the starting answers");
  const res = await api("myforms.form", { form: "resource_form" }, { cookie: ck });
  assert.equal(res.form.answers.experience.academic, EXPERIENCE_OPTIONS[0], "the imported answers are the starting answers");

  const sentCov = await api("myforms.submit", { form: "topic_form", answers: { comfort: comfortAnswers({ loneliness: COMFORT_OPTIONS[2] }) } }, { cookie: ck });
  assert.equal(sentCov.ok, true, JSON.stringify(sentCov));
  const tc = await sql(`SELECT score FROM topic_comfort WHERE person_id = $1 AND topic_key = 'loneliness'`, [emery]);
  assert.equal(tc[0].score, 0, "matching reads the updated comfort (Not Comfortable scores 0)");

  const sentRes = await api("myforms.submit", { form: "resource_form", answers: { experience: experienceAnswers({ academic: EXPERIENCE_OPTIONS[2] }) } }, { cookie: ck });
  assert.equal(sentRes.ok, true, JSON.stringify(sentRes));
  const again = await api("myforms.form", { form: "resource_form" }, { cookie: ck });
  assert.equal(again.form.answers.experience.academic, EXPERIENCE_OPTIONS[2], "the newest answers are the ones shown and read");
  const count = await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [emery]);
  assert.equal(count[0].n, 2, "the import and the edit: the edit is the newest response, not a second live answer set");

  const caseId = await clearedCase();
  const p = await propose(caseId, [emery]);
  assert.equal(p.ok, true, JSON.stringify(p), "still matched after editing");
});

test("approval re-checks: a form's information gone since the proposal refuses the dispatch", async () => {
  const caseId = await clearedCase();
  const alex = await personId(ALEX);
  const p = await propose(caseId, [alex], false);
  assert.equal(p.ok, true, JSON.stringify(p));
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form' AND person_id = $1`, [alex]);
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  const mine = d.assignments.filter((a) => a.status === "proposed");
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: mine.map((a) => a.id) }, { cookie: rc });
  assert.equal(ap.ok, false, JSON.stringify(ap));
  assert.equal(ap.code, "assignment.supporter_ineligible");
  assert.equal(ap.step, "approve");
  assert.deepEqual(ap.ineligible.map((b) => b.reason), ["forms_resource"]);
});
