/* "Include test accounts" on Form Answers (the owner, 3 December 2026): the responses list
 * keeps test responses out until the reader turns the option on; then they are listed, marked
 * as test, and open to be read. The default view is unchanged, the option opens no write —
 * correcting a test response and marking its file checked still refuse without Testing Mode —
 * and the CSV export is unchanged. Testing Mode is off throughout. Fictional people and
 * addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

let db; const S = {};
const MORGAN = "morgan.lee@example.org";

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  S.year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  S.morgan = await sessionFor(MORGAN);
  const harper = await personId("harper.quinn@example.org");
  const real = await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
             VALUES ('F-TT-REAL', 'resource_form', 1, $1, 'real.sender@example.org', '{}', FALSE, NOW(), $2) RETURNING id`,
    [S.year, harper]);
  S.realId = real[0].id;
  const t = await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
             VALUES ('F-TT-TEST', 'resource_form', 1, $1, 'test.sender@example.org', '{}', TRUE, NOW(), $2) RETURNING id`,
    [S.year, harper]);
  S.testId = t[0].id;
  const file = async (resp, name) => (await sql(
    `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, response_id)
     VALUES (NULL, $1, 'resource_form', 'experience', $2, 'application/pdf', 4, 'fx', '\\x00', $3) RETURNING id`,
    [harper, name, resp]))[0].id;
  S.realFileId = await file(S.realId, "real.pdf");
  S.testFileId = await file(S.testId, "test.pdf");
});
after(async () => { await db.close(); await closeAdmin(); });

test("the list keeps test responses out until the option is turned on", async () => {
  const off = await api("applicants.forms", { form: "resource_form" }, { cookie: S.morgan });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.ok(off.rows.some((r) => r.email === "real.sender@example.org"), "the real response is listed by default");
  assert.ok(!off.rows.some((r) => r.email === "test.sender@example.org"), "no test response by default");
  assert.ok(!off.rows.some((r) => r.isTest), "nothing in the default list is a test response");

  const on = await api("applicants.forms", { form: "resource_form", includeTest: true }, { cookie: S.morgan });
  assert.equal(on.ok, true, JSON.stringify(on));
  const mine = on.rows.find((r) => r.email === "test.sender@example.org");
  assert.ok(mine, "the test response is listed with the option on");
  assert.equal(mine.isTest, true, "the row is marked as a test response, so the page can badge it");
  const testRows = on.rows.filter((r) => r.isTest).length;
  assert.equal(on.total, off.total + testRows, "the count grows by exactly the test responses shown");
  assert.equal(on.rows.length, off.rows.length + testRows, "the default rows are all still there, plus the test ones");
});

test("a test response opens only with the option; a real one opens either way", async () => {
  const shut = await api("applicants.response", { id: S.testId }, { cookie: S.morgan });
  assert.equal(shut.ok, false, "a test response stays shut without the option");
  const open = await api("applicants.response", { id: S.testId, includeTest: true }, { cookie: S.morgan });
  assert.equal(open.ok, true, JSON.stringify(open));
  assert.equal(open.response.isTest, true, "the opened response is marked as test");
  assert.equal(open.response.email, "test.sender@example.org");

  const real = await api("applicants.response", { id: S.realId }, { cookie: S.morgan });
  assert.equal(real.ok, true, JSON.stringify(real));
  assert.equal(real.response.isTest, false, "a real response opens as it always did, and is not marked test");
});

test("the option opens no write: correcting and file-checking a test record still refuse", async () => {
  // Morgan holds applicants.manage, so these refusals are the test gate, not a missing permission.
  const edit = await api("applicants.response.edit", { id: S.testId, includeTest: true, answers: {} }, { cookie: S.morgan });
  assert.equal(edit.ok, false, "correcting a test response refuses, option or not");
  const check = await api("applicants.fileCheck", { id: S.testFileId }, { cookie: S.morgan });
  assert.equal(check.ok, false, "marking a test response's file checked refuses");
  const f = (await sql(`SELECT checked_at FROM form_files WHERE id = $1`, [S.testFileId]))[0];
  assert.equal(f.checked_at, null, "the test file stays unchecked");

  const okCheck = await api("applicants.fileCheck", { id: S.realFileId }, { cookie: S.morgan });
  assert.equal(okCheck.ok, true, `the same action on a real response's file works: ${JSON.stringify(okCheck)}`);
});

test("the CSV export is unchanged: no test responses in it", async () => {
  const out = await api("applicants.csv", { what: "resource_form" }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  assert.ok(out.csv.includes("real.sender@example.org"), "the real response is exported");
  assert.ok(!out.csv.includes("test.sender@example.org"), "the test response is not exported");
});
