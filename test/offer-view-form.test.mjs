/* The View Form link on the Offer to Supporters list (Nicholas, 3 December 2026): a Response
 * Coordinator opens a candidate's filed forms — the newest Coverage & Comfort and Resource
 * Experience responses — under the same permission as the list itself (case.match), and only
 * for a person on that case's list. A form with nothing visible filed comes back with no
 * answers, a test response stays hidden while testing is off and shows while it is on, and a
 * supporter without case.match is refused. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, loadApp, seed, api, sessionFor, sql, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, RC } from "./flow.mjs";
import { COMFORT_OPTIONS, EXPERIENCE_OPTIONS, DEFAULT_FORMS } from "../site/shared/forms.mjs";

const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const FINLEY = "finley.adeyemi@example.org";
const GRAY = "gray.lindqvist@example.org";

const COMFORT_ROWS = ["academic", "alcohol", "body_image", "disabilities", "drugs", "family", "financial",
  "friendship", "grief", "housing", "international", "loneliness", "military", "physical_health", "religion",
  "romantic", "roommate", "self_esteem", "sex", "sexuality", "social_justice", "future", "study_abroad"];
const EXPERIENCE_ROWS = ["academic", "alcohol_drugs", "basic_needs", "career", "disability", "financial",
  "grief", "housing", "identity", "military", "mental_health", "parenting", "physical_health", "safety",
  "lgbtqia", "social"];
const comfortAnswers = (over = {}) => Object.fromEntries(COMFORT_ROWS.map((r) => [r, over[r] || COMFORT_OPTIONS[1]]));
const experienceAnswers = (over = {}) => Object.fromEntries(EXPERIENCE_ROWS.map((r) => [r, over[r] || EXPERIENCE_OPTIONS[1]]));

let dbx, caseId;
before(async () => {
  dbx = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true);
  const c = await newCase();
  await screenAndClear(c.caseId);
  caseId = c.caseId;
});
after(async () => { await dbx.close(); });

const year = async () => (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;

/* A form_responses row in the shape the workbook import files: the person's own filed form. */
async function filedResponse(email, key, answers, ref, { isTest = false, daysAgo = 1, applicantId = null } = {}) {
  const pid = await personId(email);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
             VALUES ($1,$2,1,$3,$4,$5,$6,$7,$8, NOW() - ($9 || ' days')::interval)`,
    [ref, key, await year(), applicantId, applicantId ? null : pid, email, JSON.stringify(answers), isTest, String(daysAgo)]);
}
const personForms = async (email, cookie) => api("coord.personForms", { caseId, personId: await personId(email) }, { cookie });

test("both forms on file: the coordinator is handed each form's answers", async () => {
  const alex = await personId(ALEX);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [alex]);
  await filedResponse(ALEX, "topic_form", { comfort: comfortAnswers({ grief: COMFORT_OPTIONS[0] }) }, "F-VIEWFORM01");
  await filedResponse(ALEX, "resource_form", { experience: experienceAnswers() }, "F-VIEWFORM02");
  const r = await personForms(ALEX, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.forms.map((f) => f.key), ["topic_form", "resource_form"]);
  assert.equal(r.forms[0].title, DEFAULT_FORMS.topic_form.title);
  assert.equal(r.forms[0].answers.comfort.grief, COMFORT_OPTIONS[0]);
  assert.equal(r.forms[1].answers.experience.academic, EXPERIENCE_OPTIONS[1]);
});

test("the newest response is the one handed over", async () => {
  await filedResponse(ALEX, "topic_form", { comfort: comfortAnswers({ grief: COMFORT_OPTIONS[2] }) }, "F-VIEWFORM05", { daysAgo: 0 });
  const r = await personForms(ALEX, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers.comfort.grief, COMFORT_OPTIONS[2], "today's refiling, not yesterday's");
});

test("one form missing: that form comes back with no answers, the other in full", async () => {
  const blake = await personId(BLAKE);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [blake]);
  await filedResponse(BLAKE, "resource_form", { experience: experienceAnswers() }, "F-VIEWFORM03");
  const r = await personForms(BLAKE, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers, null, "no filed Coverage & Comfort response, and the seeded comfort is in the case topics' words, which are not the form's rows");
  assert.equal(r.forms[1].answers.experience.housing, EXPERIENCE_OPTIONS[1]);
});

test("a response filed under the person's applicant record is found too", async () => {
  const emery = await personId(EMERY);
  await sql(`DELETE FROM form_responses WHERE form_key = 'topic_form' AND person_id = $1`, [emery]);
  const applicant = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, person_id) VALUES ('FX-VIEWFORM', $1, $2, 'Emery Santos', 'invited', $3) RETURNING id`,
    [await year(), EMERY, emery]))[0];
  await filedResponse(EMERY, "topic_form", { comfort: comfortAnswers({ housing: COMFORT_OPTIONS[0] }) }, "F-VIEWFORM06", { applicantId: applicant.id });
  const r = await personForms(EMERY, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers.comfort.housing, COMFORT_OPTIONS[0]);
});

test("a test response stays hidden while testing is off", async () => {
  const charlie = await personId(CHARLIE);
  await sql(`DELETE FROM form_responses WHERE form_key = 'topic_form' AND person_id = $1`, [charlie]);
  await filedResponse(CHARLIE, "topic_form", { comfort: comfortAnswers() }, "F-VIEWFORM04", { isTest: true });
  const r = await personForms(CHARLIE, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers, null, "the test response is hidden, and the seeded comfort is in the case topics' words, not the form's rows");
});

test("workbook-synced comfort counts: no filed response, the pop-up still shows the answers", async () => {
  const charlie = await personId(CHARLIE);
  await sql(`DELETE FROM form_responses WHERE form_key = 'topic_form' AND person_id = $1`, [charlie]);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [charlie]);
  await sql(`INSERT INTO topics (key, label) VALUES ('grief-loss', 'Grief & Loss'), ('academic-concerns', 'Academic Concerns') ON CONFLICT (key) DO NOTHING`);
  await sql(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES
             ($1, 'grief-loss', 2, 'Very Comfortable', NOW() - INTERVAL '2 days', 'test:view-form:1'),
             ($1, 'academic-concerns', 1, 'Somewhat Comfortable', NOW() - INTERVAL '2 days', 'test:view-form:1')`, [charlie]);
  const r = await personForms(CHARLIE, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers.comfort.grief, "Very Comfortable");
  assert.equal(r.forms[0].answers.comfort.academic, "Somewhat Comfortable");
});

/* The Mira case (3 December 2026): her comfort arrived from the workbook, keyed by the
 * workbook's own labels — "Grief and Loss", where the form's row says "Grief & Loss" — and
 * the match card read it as Very Comfortable while the pop-up called the form not filled
 * in. The pop-up now folds the two vocabularies together, "&" and "and" aside. */
test("workbook comfort in the workbook's own words still shows: the Mira case", async () => {
  const finley = await personId(FINLEY);
  await sql(`DELETE FROM form_responses WHERE form_key = 'topic_form' AND person_id = $1`, [finley]);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [finley]);
  // As applyTopicForm leaves them: the topics themselves carry the workbook's labels too.
  await sql(`INSERT INTO topics (key, label) VALUES ('sex-and-sexual-experiences', 'Sex and Sexual Experiences') ON CONFLICT (key) DO NOTHING`);
  await sql(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES
             ($1, 'grief-and-loss', 2, 'Very Comfortable', NOW() - INTERVAL '2 days', 'test:mira:1'),
             ($1, 'sex-and-sexual-experiences', 1, 'Somewhat Comfortable', NOW() - INTERVAL '2 days', 'test:mira:1')`, [finley]);
  const r = await personForms(FINLEY, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers.comfort.grief, "Very Comfortable", "the workbook's 'Grief and Loss' is the form's 'Grief & Loss' row");
  assert.equal(r.forms[0].answers.comfort.sex, "Somewhat Comfortable", "the workbook's 'Sex and Sexual Experiences' is the form's 'Sex & Sexual Experiences' row");
  const rec = await api("coord.recommend", { caseId, manual: true }, { cookie: await sessionFor(RC) });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  const fin = rec.candidates.find((c) => c.personId === finley);
  assert.equal(fin && fin.formsOnFile, true, "the list's link follows the same folded reading, so the pop-up can be opened");
});

/* The other half of the Mira case: her Resource Experience was filed by the workbook with
 * its answers kept under `workbook:<heading>` keys — the form read as sent, with nothing
 * under it. Those answers now show against the form's rows. */
test("a workbook-filed Resource Experience shows the answers it kept under workbook headings", async () => {
  const gray = await personId(GRAY);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [gray]);
  await filedResponse(GRAY, "resource_form", {
    experience: { academic: EXPERIENCE_OPTIONS[0] },
    "workbook:Grief and Loss Resources": "Sat with friends after a loss, many times",
    "workbook:Mental Health and Wellbeing": EXPERIENCE_OPTIONS[1],
  }, "F-VIEWFORM08");
  const r = await personForms(GRAY, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[1].answers.experience.academic, EXPERIENCE_OPTIONS[0], "the answer filed against the question stands as filed");
  assert.equal(r.forms[1].answers.experience.grief, "Sat with friends after a loss, many times",
    "the workbook's 'Grief and Loss Resources' heading is the form's 'Grief & Loss Resources' row, in the cell's own words");
  assert.equal(r.forms[1].answers.experience.mental_health, EXPERIENCE_OPTIONS[1],
    "the workbook's 'Mental Health and Wellbeing' heading is the form's 'Mental Health & Wellbeing Resources' row");
});

test("both forms invisible: both come back with no answers", async () => {
  const dana = await personId(DANA);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [dana]);
  await filedResponse(DANA, "resource_form", { experience: experienceAnswers() }, "F-VIEWFORM07", { isTest: true });
  const r = await personForms(DANA, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers, null);
  assert.equal(r.forms[1].answers, null, "the only Resource Experience response is a test one, and testing is off");
});

test("the list's link mark matches what the pop-up can open", async () => {
  const rec = await api("coord.recommend", { caseId, manual: true }, { cookie: await sessionFor(RC) });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  const byId = new Map(rec.candidates.map((c) => [c.personId, c]));
  assert.equal(byId.get(await personId(ALEX)).formsOnFile, true, "both forms filed");
  assert.equal(byId.get(await personId(EMERY)).formsOnFile, true, "one filed under the applicant record");
  assert.equal(byId.get(await personId(DANA)).formsOnFile, false,
    "Dana's only response is a hidden test one and her comfort is in the case topics' words, not the form's rows: the pop-up would be empty, so no link");
});

test("with testing on, the test responses show", async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    const r = await personForms(DANA, await sessionFor(RC));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.forms[1].answers.experience.academic, EXPERIENCE_OPTIONS[1]);
  } finally {
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
    await setSettingRaw("testing.enabled", false);
  }
});

test("a person who is not a candidate on the case is refused, even to case.match", async () => {
  const r = await personForms(RC, await sessionFor(RC));
  assert.equal(r.status, 404, JSON.stringify(r));
});

test("a supporter without case.match is refused", async () => {
  const r = await personForms(ALEX, await sessionFor(ALEX));
  assert.equal(r.status, 403, JSON.stringify(r));
});

/* The pop-up shows what is missing as well as what was answered (Nicholas, 3 December 2026):
 * a partly answered form comes back with its answers as filed and, beside them, the form's
 * current definition carrying every row, so the pop-up can list the unanswered topics as
 * "Not answered" instead of leaving them out. A form with nothing filed carries it too. */
const matrixRows = (def, id) => (def.sections || []).flatMap((s) => s.questions || []).find((q) => q.id === id).rows;

test("a partly answered form: the answers as filed, and the full question set beside them", async () => {
  await filedResponse(ALEX, "topic_form", { comfort: { grief: COMFORT_OPTIONS[0], academic: COMFORT_OPTIONS[2] } }, "F-VIEWFORM09", { daysAgo: 0 });
  const r = await personForms(ALEX, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(Object.keys(r.forms[0].answers.comfort).sort(), ["academic", "grief"], "only the two answered topics come back as answers");
  assert.deepEqual(matrixRows(r.forms[0].currentDef, "comfort").map((row) => row.id), COMFORT_ROWS,
    "the current definition carries every topic, answered or not");
  assert.deepEqual(matrixRows(r.forms[0].def, "comfort").map((row) => row.id), COMFORT_ROWS,
    "the definition answered on carries every topic too");
});

test("a form with nothing filed still carries the full question set", async () => {
  const r = await personForms(BLAKE, await sessionFor(RC));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.forms[0].answers, null);
  assert.deepEqual(matrixRows(r.forms[0].currentDef, "comfort").map((row) => row.id), COMFORT_ROWS);
  assert.deepEqual(matrixRows(r.forms[1].currentDef, "experience").map((row) => row.id), EXPERIENCE_ROWS);
});
