/* The filed-but-empty loophole (the Mira case, 3 December 2026): the workbook import files a
 * Resource Experience response for every workbook row it is sent, whether or not any cell
 * matched a question — the unmatched cells sit under `workbook:<heading>` spillover keys and
 * no answer the form asks for is in the response. Matching's forms gate used to count the
 * row's mere existence as the form filed, so a supporter was matchable on an effectively
 * empty Resource Experience form. Now a response counts only when it carries at least one
 * answer under a key that is a question on the form (readiness.mjs › resourceFiled). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, loadApp, seed, api, sessionFor, sql, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";
import { EXPERIENCE_OPTIONS } from "../site/shared/forms.mjs";
import { resourceResponseHasAnswers, resourceFiled } from "../netlify/lib/domain/readiness.mjs";
import { tx } from "../netlify/lib/db.mjs";

const ALEX = "alex.moreno@example.org";
const DANA = "dana.walsh@example.org";

const SPILLOVER_ONLY = {
  "workbook:Used the Writing Center for a class": "Twice last semester",
  "workbook:Visited University Health Services": "Once, for a flu shot",
};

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
const filedSet = async (ids) => tx((db) => resourceFiled(db, ids));

/* Every Resource Experience response a person has, by either linkage matching uses. */
async function clearResourceResponses(pid) {
  await sql(`DELETE FROM form_responses WHERE form_key = 'resource_form'
              AND (person_id = $1 OR applicant_id IN (SELECT id FROM applicants WHERE person_id = $1))`, [pid]);
}

/* A form_responses row in exactly the shape the workbook import files (workbookFormResponses):
 * the row's own ref, the answers as they landed, on the person or on their applicant record. */
async function importedResponse({ pid = null, applicantId = null, email, answers, ref }) {
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
             VALUES ($1,'resource_form',1,$2,$3,$4,$5,$6,FALSE,$7)`,
    [ref, await year(), applicantId, pid, email, JSON.stringify(answers), new Date(Date.now() - 86400000).toISOString()]);
}

test("the predicate: spillover keys alone are not answers; any real answer key is", () => {
  assert.equal(resourceResponseHasAnswers(null), false);
  assert.equal(resourceResponseHasAnswers({}), false);
  assert.equal(resourceResponseHasAnswers(SPILLOVER_ONLY), false, "spillover keys alone are not answers");
  assert.equal(resourceResponseHasAnswers({ experience: { academic: EXPERIENCE_OPTIONS[0] } }), true);
  assert.equal(resourceResponseHasAnswers({ ...SPILLOVER_ONLY, experience: { grief: EXPERIENCE_OPTIONS[1] } }), true,
    "one recognized answer among spillover keys is enough");
  assert.equal(resourceResponseHasAnswers({ prior_experience: "I staffed the welcome desk last year." }), true,
    "an answer filed under an older definition's question still counts — it was an answer when filed");
});

test("Mira's shape: a spillover-only Resource Experience response does not pass the forms gate", async () => {
  const alex = await personId(ALEX);
  await clearResourceResponses(alex);
  await importedResponse({ pid: alex, email: ALEX, answers: SPILLOVER_ONLY, ref: "F-SPILLOVER1" });

  assert.equal((await filedSet([alex])).has(alex), false, "matching's own read says the form is not filed");

  const caseId = await clearedCase();
  const rc = await sessionFor(RC);
  const auto = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(auto.candidates.some((c) => c.personId === alex), false, "not a candidate on the automatic list");

  const p = await propose(caseId, [alex]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.equal(p.code, "assignment.supporter_ineligible");
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Alex", "forms_resource"]],
    "the refusal is the same one a never-filed supporter gets");

  const list = await api("myforms.list", {}, { cookie: await sessionFor(ALEX) });
  assert.deepEqual(list.matching.missing, ["resource_form"], "the supporter's own prompt names the form");
});

test("one recognized answer in that same response makes it count", async () => {
  const alex = await personId(ALEX);
  await sql(`UPDATE form_responses SET answers = $1 WHERE response_ref = 'F-SPILLOVER1'`,
    [JSON.stringify({ ...SPILLOVER_ONLY, experience: { academic: EXPERIENCE_OPTIONS[0] } })]);

  assert.equal((await filedSet([alex])).has(alex), true);

  const caseId = await clearedCase();
  const p = await propose(caseId, [alex], false);
  assert.equal(p.ok, true, JSON.stringify(p));

  const list = await api("myforms.list", {}, { cookie: await sessionFor(ALEX) });
  assert.deepEqual(list.matching.missing, [], "no prompt: nothing is missing");
});

test("the applicant-record linkage follows the same rule", async () => {
  const dana = await personId(DANA);
  await clearResourceResponses(dana);
  let applicant = (await sql(`SELECT id FROM applicants WHERE person_id = $1 ORDER BY created_at DESC LIMIT 1`, [dana]))[0];
  if (!applicant) {
    applicant = (await sql(`INSERT INTO applicants (ref, program_year, email, name, person_id)
                            VALUES ('AP-FILEDGATE1', $1, $2, 'Dana Walsh', $3) RETURNING id`,
      [await year(), DANA, dana]))[0];
  }
  await importedResponse({ applicantId: applicant.id, email: DANA, answers: SPILLOVER_ONLY, ref: "F-SPILLOVER2" });

  assert.equal((await filedSet([dana])).has(dana), false, "an applicant-linked spillover-only response does not count");
  const before1 = await api("myforms.list", {}, { cookie: await sessionFor(DANA) });
  assert.deepEqual(before1.matching.missing, ["resource_form"]);

  await sql(`UPDATE form_responses SET answers = $1 WHERE response_ref = 'F-SPILLOVER2'`,
    [JSON.stringify({ ...SPILLOVER_ONLY, experience: { grief: EXPERIENCE_OPTIONS[1] } })]);
  assert.equal((await filedSet([dana])).has(dana), true, "one recognized answer under the applicant linkage counts");
  const after1 = await api("myforms.list", {}, { cookie: await sessionFor(DANA) });
  assert.deepEqual(after1.matching.missing, []);
});
