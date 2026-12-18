/* The Student Supporter Agreement is a form of its own (Nicholas's direction, 21 November 2026):
 * the supporter reads it in the portal and agrees there, instead of uploading a signed file for a
 * reviewer to check. Completing it writes the same Agreement readiness evidence the upload used
 * to; a supporter whose standing rests on an old uploaded file keeps it, and the old response
 * still shows the file it was sent with. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { formsChecklist, responseById } from "../netlify/lib/domain/forms.mjs";
import { readinessFor } from "../netlify/lib/domain/readiness.mjs";
import { DEFAULT_FORMS, FORM_SPECS, FORM_FOR_REQUIREMENT } from "../site/shared/forms.mjs";

const TRAINEE = "jules.bennett@example.org";   // in training: the onboarding forms are theirs
let db, pid;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); pid = await personId(TRAINEE); });
after(async () => { await db.close(); await closeAdmin(); });

const checklist = async (id) => tx(async (t) => formsChecklist(t, (await readinessFor(t, id)).requirements));

test("the agreement form carries the Volunteer Agreement word for word, and the onboarding form no longer asks for an upload", async () => {
  const def = DEFAULT_FORMS.agreement_form;
  assert.equal(def.title, "Badger Supports Volunteer Agreement");
  assert.equal(FORM_SPECS.agreement_form.label, "Badger Supports Volunteer Agreement");
  assert.match(def.intro, /2026-2027/, "the document's academic year rides along");
  assert.deepEqual(def.sections.map((s) => s.heading), [
    "Agreement between Badger Supports & Student Supporters",
    "Volunteer Information",
    "Nature of Role",
    "Eligibility",
    "Volunteer Responsibilities",
    "Training and Onboarding",
    "Attendance and Communication",
    "Good Standing",
    "Advancement and Future Opportunities",
    "Respect, Privacy, and Confidentiality",
    "Organizational Materials and Communication",
    "Leave, Changes in Availability, and End of Service",
    "Relationship to University and Organizational Requirements",
    "Acknowledgment",
  ], "every section of the document, in its order");
  const text = [def.intro, ...def.sections.map((s) => s.text || "")].join("\n");
  for (const span of [
    "Badger Supports fosters a stronger, more connected UW–Madison by centering peer-to-peer connection.",
    "Badger SPILL Student Supporter",
    "Josie Lee, Managing Director",
    "I understand that I am serving as a volunteer with Badger Supports and that my role is unpaid.",
    // The source document's own misprints ("Trainin"; "ogr"), corrected in the form on
    // Nicholas's ruling, 21 November 2026 — the signed document itself is unchanged:
    "complete Student Supporter Training",
    "sign this volunteer agreement or equivalent acknowledgment",
    "upholding strict confidentiality as specified during Student Supporter training",
    "avoid repeated no-call, no-show behavior",
    "If there is a conflict between Badger Supports policy and an applicable University requirement, the University requirement controls.",
    "By signing below, I acknowledge that:",
    "I understand that additional role-specific expectations may apply through my position description, onboarding materials, or training",
  ]) assert.ok(text.includes(span), span);
  assert.equal(text.includes("I will only access submissions assigned to me"), false, "the six-point draft is gone");
  assert.equal(text.includes("Volunteer Signature"), false, "the signature lines are not form fields: the agree step stands in for them");
  const questions = def.sections.flatMap((s) => s.questions);
  assert.deepEqual(questions.map((q) => [q.id, q.type, q.required]), [["agree", "confirm", true]], "one step: read it and agree");

  const onboarding = DEFAULT_FORMS.onboarding_form;
  const all = onboarding.sections.flatMap((s) => s.questions);
  assert.equal(all.some((q) => q.id === "agreement" || q.satisfies === "agreement"), false, "no agreement upload is asked for");
  assert.deepEqual(FORM_SPECS.onboarding_form.satisfies, ["rrr"], "the onboarding form carries the RRR alone now");
  assert.equal(FORM_FOR_REQUIREMENT.agreement, "agreement_form", "the Agreement requirement is met by its own form");
  assert.equal(FORM_SPECS.agreement_form.kind, "agreement");
});

test("completing the agreement form writes the Agreement evidence, and readiness counts it", async () => {
  const before = await checklist(pid);
  assert.deepEqual(before.map((f) => f.key), ["topic_form", "resource_form", "agreement_form", "onboarding_form"]);
  assert.equal(before.find((f) => f.key === "agreement_form").done, false);

  const ck = await sessionFor(TRAINEE);
  assert.equal((await api("myforms.submit", { form: "agreement_form", answers: {} }, { cookie: ck })).code, "form.invalid", "agreeing is required");
  const sent = await api("myforms.submit", { form: "agreement_form", answers: { agree: true } }, { cookie: ck });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.deepEqual(sent.kinds, ["agreement"]);

  const ev = await sql(`SELECT * FROM readiness_events WHERE person_id = $1 AND kind = 'agreement'`, [pid]);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].value, true);
  assert.match(ev[0].source_event_id, /^spill:form:F-/, "the same evidence shape a form submission writes");

  const afterList = await checklist(pid);
  assert.equal(afterList.find((f) => f.key === "agreement_form").done, true, "the checklist counts it");
  const mine = await api("myforms.list", {}, { cookie: ck });
  assert.equal(mine.forms.find((f) => f.key === "agreement_form").done, true, "My Forms counts it");
});

/* A supporter with no Agreement standing yet, found in the seed rather than named: the next two
 * checks build the old world on them — evidence from a checked upload, and the response it rode
 * on — and show nothing about it changed. */
async function withoutAgreement() {
  const row = (await sql(
    `SELECT p.id, p.email FROM people p
      WHERE EXISTS (SELECT 1 FROM supporters s WHERE s.person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM readiness_events e WHERE e.person_id = p.id AND e.kind = 'agreement' AND e.value IS TRUE)
      ORDER BY p.email LIMIT 1`))[0];
  assert.ok(row, "the seed has a supporter with no Agreement evidence");
  return row;
}

test("a supporter whose Agreement rests on the old upload keeps their standing", async () => {
  const p = await withoutAgreement();
  assert.equal((await checklist(p.id)).find((f) => f.key === "agreement_form").done, false);
  // The evidence the onboarding submission wrote for the uploaded agreement, in its shape.
  await sql(`INSERT INTO readiness_events (person_id, email, kind, value, occurred_at, source, source_event_id)
             VALUES ($1, $2, 'agreement', TRUE, NOW(), 'spill', 'spill:form:F-OLD1:agreement')`, [p.id, p.email]);
  const list = await checklist(p.id);
  assert.equal(list.find((f) => f.key === "agreement_form").done, true, "the old evidence still counts, with no agreement form sent");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE person_id = $1 AND form_key = 'agreement_form'`, [p.id]))[0].n, 0);
});

test("an old onboarding response still shows the agreement file it was sent with", async () => {
  const p = await withoutAgreement();
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const resp = (await sql(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
     VALUES ('F-OLD2', 'onboarding_form', 1, $1, NULL, $2, $3, '{}'::jsonb, FALSE, NOW()) RETURNING id`, [year, p.id, p.email]))[0];
  const file = (await sql(
    `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, response_id)
     VALUES (NULL, $1, 'onboarding_form', 'agreement', 'agreement.pdf', 'application/pdf', 24, 'fx', '\\x00', $2) RETURNING id`, [p.id, resp.id]))[0];
  await sql(`UPDATE form_responses SET answers = $2 WHERE id = $1`, [resp.id, JSON.stringify({ agreement: file.id, wiscard: "123456" })]);

  const { response, files } = await tx((t) => responseById(t, resp.id));
  assert.equal(response.answers.agreement, file.id);
  assert.deepEqual(files.map((f) => f.name), ["agreement.pdf"], "the retired upload is still on the response, though the form no longer asks for it");
});
