/* Form Answers is for everyone (the owner, 3 December 2026): the responses list sat under
 * Applicants, and the owner ruled it is for everyone's answers, actives included. The Who
 * choice narrows the one list — Everyone (the default), this year's Applicants, or Active
 * Supporters — and each row carries its group, so an active supporter's answers are marked
 * as theirs. The "Include test accounts" option applies to whichever Who is picked: a test
 * response from an Active Supporter stays out until the option is on, and then shows under
 * Active Supporters too. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

let db; const S = {};
const MORGAN = "morgan.lee@example.org";

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  S.year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  S.morgan = await sessionFor(MORGAN);
  // Alex Moreno is the seed's Active Supporter, with a Resource Experience response already
  // filed as a person (no application hangs off it).
  S.alex = await personId("alex.moreno@example.org");
  S.alexResponse = (await sql(`SELECT id FROM form_responses WHERE response_ref = 'F-FX-ALEX'`))[0].id;
  // Quinn Avalos is this year's applicant (the fixtures' own fictional applicants are a
  // Testing Mode set, not part of this seed); file a response on their application.
  const quinnPerson = (await sql(`INSERT INTO people (email, name, preferred_name) VALUES ('quinn.avalos@example.org', 'Quinn Avalos', 'Quinn') RETURNING id`))[0];
  const quinn = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, is_test, person_id)
             VALUES ('AP-EVQUINN1', $1, 'quinn.avalos@example.org', 'Quinn Avalos', 'applied', FALSE, $2) RETURNING id, program_year`, [S.year, quinnPerson.id]))[0];
  assert.equal(quinn.program_year, S.year, "the applicant belongs to this program year");
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, applicant_id, person_id)
             VALUES ('F-EV-APPLICANT', 'resource_form', 1, $1, 'quinn.avalos@example.org', '{}', FALSE, NOW(), $2, $3)`,
    [S.year, quinn.id, quinnPerson.id]);
  // Robin Reyes is nobody in the pipeline: a person with no application this year and no
  // supporter year — their answers show under Everyone alone.
  const robin = (await sql(`INSERT INTO people (email, name, preferred_name) VALUES ('robin.reyes@example.org', 'Robin Reyes', 'Robin') RETURNING id`))[0];
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
             VALUES ('F-EV-OTHER', 'resource_form', 1, $1, 'robin.reyes@example.org', '{}', FALSE, NOW(), $2)`,
    [S.year, robin.id]);
  // Harper Quinn is a test person. Stand them up as an Active Supporter and file a test
  // response: the test option and the Who choice have to compose.
  const harper = await personId("harper.quinn@example.org");
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1, $2, 'New', 'Active', 'Available', NOW())`, [harper, S.year]);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
             VALUES ('F-EV-TESTACTIVE', 'resource_form', 1, $1, 'harper.quinn@example.org', '{}', TRUE, NOW(), $2)`,
    [S.year, harper]);
  // The group follows the response's own program year, and Active wins over applicant.
  // Three more senders pin those rules: Pat was Active in a past year only, Sam applied in
  // a past year only, and Jo is both this year's applicant and this year's Active Supporter.
  await sql(`INSERT INTO program_years (label, starts_at, is_current) VALUES ('1999-00', '1999-09-01T00:00:00Z', FALSE) ON CONFLICT (label) DO NOTHING`);
  const pat = (await sql(`INSERT INTO people (email, name, preferred_name) VALUES ('pat.ellison@example.org', 'Pat Ellison', 'Pat') RETURNING id`))[0];
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1, '1999-00', 'Returning', 'Active', 'Available', NOW())`, [pat.id]);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
             VALUES ('F-EV-PASTACTIVE', 'resource_form', 1, $1, 'pat.ellison@example.org', '{}', FALSE, NOW(), $2)`, [S.year, pat.id]);
  const sam = (await sql(`INSERT INTO people (email, name, preferred_name) VALUES ('sam.whitaker@example.org', 'Sam Whitaker', 'Sam') RETURNING id`))[0];
  const samApp = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, is_test, person_id)
             VALUES ('AP-EVSAM1999', '1999-00', 'sam.whitaker@example.org', 'Sam Whitaker', 'applied', FALSE, $1) RETURNING id`, [sam.id]))[0];
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, applicant_id, person_id)
             VALUES ('F-EV-PASTAPPLICANT', 'resource_form', 1, $1, 'sam.whitaker@example.org', '{}', FALSE, NOW(), $2, $3)`, [S.year, samApp.id, sam.id]);
  const jo = (await sql(`INSERT INTO people (email, name, preferred_name) VALUES ('jo.ferreira@example.org', 'Jo Ferreira', 'Jo') RETURNING id`))[0];
  const joApp = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, is_test, person_id)
             VALUES ('AP-EVJO0001', $1, 'jo.ferreira@example.org', 'Jo Ferreira', 'applied', FALSE, $2) RETURNING id`, [S.year, jo.id]))[0];
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1, $2, 'New', 'Active', 'Available', NOW())`, [jo.id, S.year]);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, applicant_id, person_id)
             VALUES ('F-EV-BOTH', 'resource_form', 1, $1, 'jo.ferreira@example.org', '{}', FALSE, NOW(), $2, $3)`, [S.year, joApp.id, jo.id]);
});
after(async () => { await db.close(); await closeAdmin(); });

const byRef = (rows, ref) => rows.find((r) => r.ref === ref);

test("the default list is everyone's, each row marked with its group", async () => {
  const out = await api("applicants.forms", { form: "resource_form" }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.who, "everyone");
  assert.equal(byRef(out.rows, "F-FX-ALEX").group, "actives", "the Active Supporter's own response is marked as an active's");
  assert.equal(byRef(out.rows, "F-EV-APPLICANT").group, "applicants", "the applicant's response is marked as an applicant's");
  assert.equal(byRef(out.rows, "F-EV-OTHER").group, "other", "a response from outside the pipeline is marked as neither");
  assert.ok(!byRef(out.rows, "F-EV-TESTACTIVE"), "the test response stays out by default, whoever sent it");
  assert.equal(out.total, out.rows.length, "the count is the whole list");
});

test("Who: Applicants shows this year's applicants alone", async () => {
  const out = await api("applicants.forms", { form: "resource_form", who: "applicants" }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.ok(byRef(out.rows, "F-EV-APPLICANT"), "the applicant's response is listed");
  assert.ok(!byRef(out.rows, "F-FX-ALEX"), "the Active Supporter's response is not an applicant's");
  assert.ok(!byRef(out.rows, "F-EV-OTHER"), "the response from outside the pipeline is not an applicant's");
  assert.ok(out.rows.every((r) => r.group === "applicants"), "every row shown is an applicant's");
  assert.equal(out.total, out.rows.length, "the count is the narrowed list's");
});

test("Who: Active Supporters shows the actives alone", async () => {
  const out = await api("applicants.forms", { form: "resource_form", who: "actives" }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.ok(byRef(out.rows, "F-FX-ALEX"), "the Active Supporter's response is listed");
  assert.ok(!byRef(out.rows, "F-EV-APPLICANT"), "the applicant's response is not an active's");
  assert.ok(!byRef(out.rows, "F-EV-OTHER"), "the response from outside the pipeline is not an active's");
  assert.ok(out.rows.every((r) => r.group === "actives"), "every row shown is an active's");
  assert.equal(out.total, out.rows.length, "the count is the narrowed list's");
});

test("the test option applies to actives too", async () => {
  const on = await api("applicants.forms", { form: "resource_form", who: "actives", includeTest: true }, { cookie: S.morgan });
  assert.equal(on.ok, true, JSON.stringify(on));
  const t = byRef(on.rows, "F-EV-TESTACTIVE");
  assert.ok(t, "the test response from an Active Supporter shows under Active Supporters with the option on");
  assert.equal(t.isTest, true, "it is marked as a test response");
  assert.equal(t.group, "actives", "and as an active's");
  assert.equal(on.total, on.rows.length, "the count follows with the option on too");
  const applicants = await api("applicants.forms", { form: "resource_form", who: "applicants", includeTest: true }, { cookie: S.morgan });
  assert.ok(!byRef(applicants.rows, "F-EV-TESTACTIVE"), "it does not leak into the applicants' list");
});

test("the group follows the response's own year, and Active wins over applicant", async () => {
  const all = await api("applicants.forms", { form: "resource_form" }, { cookie: S.morgan });
  assert.equal(all.ok, true, JSON.stringify(all));
  assert.equal(byRef(all.rows, "F-EV-PASTACTIVE").group, "other", "Active in a past year alone does not make this year's answer an active's");
  assert.equal(byRef(all.rows, "F-EV-PASTAPPLICANT").group, "other", "an application from a past year alone does not make it an applicant's");
  assert.equal(byRef(all.rows, "F-EV-BOTH").group, "actives", "both ways this year, the answer counts as an active's");
  const actives = await api("applicants.forms", { form: "resource_form", who: "actives" }, { cookie: S.morgan });
  assert.ok(byRef(actives.rows, "F-EV-BOTH"), "the both-ways answer lists under Active Supporters");
  assert.ok(!byRef(actives.rows, "F-EV-PASTACTIVE"), "the past-year active's answer does not");
  const applicants = await api("applicants.forms", { form: "resource_form", who: "applicants" }, { cookie: S.morgan });
  assert.ok(!byRef(applicants.rows, "F-EV-BOTH"), "and not under Applicants — Active wins");
  assert.ok(!byRef(applicants.rows, "F-EV-PASTAPPLICANT"), "the past-year application does not list under Applicants");
});

test("an active supporter's response opens marked as an active's", async () => {
  const out = await api("applicants.response", { id: S.alexResponse }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.response.group, "actives", "the single view knows whose answer this is");
});

test("an unknown Who falls back to everyone", async () => {
  const out = await api("applicants.forms", { form: "resource_form", who: "bogus" }, { cookie: S.morgan });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.who, "everyone");
  assert.ok(byRef(out.rows, "F-FX-ALEX") && byRef(out.rows, "F-EV-APPLICANT") && byRef(out.rows, "F-EV-OTHER"), "everyone's answers are listed");
});
