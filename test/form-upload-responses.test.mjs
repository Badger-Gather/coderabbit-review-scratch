/* Form answers upload, the filed responses (WF-3): an upload used to record only the readiness
 * evidence — a filled cell satisfied RRR, Agreement, Resource Experience and Onboarding with no
 * response behind it for Membership to open. Now each uploaded response is also filed as a form
 * response, as a portal submission is: answers mapped onto the form's questions by heading, dated
 * by its Timestamp, the uploads' Drive links kept under their own headings. Re-uploading files
 * nothing twice, and a response whose evidence predates the filing files when the file is uploaded
 * again. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql, setSettingRaw } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { formColumns, guessForm, formRequest } from "../site/shared/form-file.mjs";
import { parseStamp } from "../netlify/lib/domain/form-upload.mjs";
import { ingestEvents } from "../netlify/lib/domain/readiness.mjs";
import { responsesFor, responseById } from "../netlify/lib/domain/forms.mjs";

let db;
let coord;
before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  coord = await sessionFor("morgan.lee@example.org");
  const rows = [
    { line: 2, name: "Fictional Comfort One", email: "fictional.comfort.one@wisc.edu", ssid: "#4401", status: "Active" },
    { line: 3, name: "Fictional Comfort Two", email: "fictional.comfort.two@wisc.edu", stage: "Practice Spill" },
  ];
  const p = await api("member.roster.preview", { rows }, { cookie: coord });
  const r = await api("member.roster.import", { rows, hash: p.hash, reason: "Fictional roster.", confirmed: true }, { cookie: coord });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
});
after(async () => { await db.close(); await closeAdmin(); });

const request = (csv, kind, fileName = "") => {
  const table = parseTable(csv);
  const cols = formColumns(table);
  return formRequest(table, cols, kind || guessForm(cols, fileName));
};
const preview = (body) => api("member.forms.preview", body, { cookie: coord });
const upload = async (body) => {
  const p = await preview(body);
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  return { p, r: await api("member.forms.import", { ...body, hash: p.hash, confirmed: true }, { cookie: coord }) };
};
const personId = async (email) => (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email]))[0].id;
const member = async (email) => api("member.person", { personId: await personId(email) }, { cookie: coord });
const filed = (email, key) => sql(`SELECT * FROM form_responses WHERE lower(email) = $1 AND form_key = $2 ORDER BY submitted_at`, [email, key]);

const ACCESSED = "Accessed — I have personally used or interacted with one or more of these resources.";
const FAMILIAR = "Familiar — I know what one or more of these resources offer and how a student could access it.";
const RESOURCE_CSV = [
  "Timestamp,Wisc Email,Academic Resources,Housing Resources",
  `9/12/2026 12:00:00,fictional.comfort.one@wisc.edu,"${ACCESSED}","${FAMILIAR}"`,
].join("\n");

const Q = (topic) => `"How comfortable are you responding to a Spill about ${topic}?"`;
const TOPIC_CSV = [
  ["Timestamp", "Wisc Email", Q("Academic Concerns"), Q("Grief & Loss")].join(","),
  "9/5/2026 14:33:12,fictional.comfort.one@wisc.edu,Very Comfortable,Not Comfortable",
].join("\n");

const ONBOARDING_CSV = [
  'Timestamp,Email Address,Wisc Email,"Completion of the Recognize, Respond, Refer canvas course.\n\nProvide a screenshot here.","Signed Student Supporter Agreement.\n\nUpload your signed agreement as a PDF.",List the first 6 digits on the BACK of your Wiscard.,T-shirt size,I joined the Badger Supports WIN page.,Majors and certificates',
  "10/4/2026 14:05:55,fictional.comfort.two@wisc.edu,fictional.comfort.two@wisc.edu,https://drive.google.com/open?id=fictional-rrr,https://drive.google.com/open?id=fictional-agr,123456,M,Yes,Psychology",
].join("\n");

test("a Resource Experience upload files a response Membership can open", async () => {
  const body = request(RESOURCE_CSV, "", "Administration - Resource Experience.csv");
  assert.equal(body.kind, "resource_form");
  assert.equal(body.rows[0].cells["Academic Resources"], ACCESSED, "the client sends the row's cells by heading");
  const { p, r } = await upload(body);
  assert.equal(p.rows.every((x) => !("cells" in x)), true, "the preview sends no cells back");
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.equal(r.filed, 1);
  const rows = await filed("fictional.comfort.one@wisc.edu", "resource_form");
  assert.equal(rows.length, 1);
  const resp = rows[0];
  assert.equal(resp.person_id, await personId("fictional.comfort.one@wisc.edu"));
  assert.equal(resp.program_year, "2026-27");
  assert.equal(new Date(resp.submitted_at).toISOString(), "2026-09-12T17:00:00.000Z", "dated by the row's Timestamp, Madison time");
  assert.deepEqual(resp.answers.experience, { academic: ACCESSED, housing: FAMILIAR });
  // The Membership forms screen lists it, and opening it shows the same answers.
  const { tx } = await import("../netlify/lib/db.mjs");
  const listed = await tx((t) => responsesFor(t, "resource_form", { year: "2026-27" }));
  assert.ok(listed.rows.some((x) => x.id === resp.id), "listed among the form's responses");
  const opened = await tx((t) => responseById(t, resp.id));
  assert.deepEqual(opened.response.answers.experience, { academic: ACCESSED, housing: FAMILIAR });
});

test("a Coverage & Comfort upload files its comfort answers as a response", async () => {
  const { r } = await upload(request(TOPIC_CSV));
  assert.equal(r.filed, 1);
  const rows = await filed("fictional.comfort.one@wisc.edu", "topic_form");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].answers.comfort, { academic: "Very Comfortable", grief: "Not Comfortable" });
});

test("the same file again files nothing twice", async () => {
  const { p, r } = await upload(request(RESOURCE_CSV, "", "Administration - Resource Experience.csv"));
  assert.deepEqual(p.counts, { record: 0, same: 1, skip: 0, people: 0 });
  assert.equal(r.filed, 0);
  assert.equal((await filed("fictional.comfort.one@wisc.edu", "resource_form")).length, 1);
});

test("a Data Onboarding upload files its response, the uploads' links kept under their headings", async () => {
  const body = request(ONBOARDING_CSV, "", "SPILL (Administration) - Data Onboarding.csv");
  assert.equal(body.kind, "onboarding_form");
  assert.deepEqual(body.rows[0].uploads, { rrr: true, agreement: true });
  const { r } = await upload(body);
  assert.equal(r.filed, 1);
  const rows = await filed("fictional.comfort.two@wisc.edu", "onboarding_form");
  assert.equal(rows.length, 1);
  const a = rows[0].answers;
  assert.equal(a.wiscard, "123456");
  assert.equal(a.tshirt, "M");
  assert.equal(a.win, true);
  assert.equal(a.majors, "Psychology");
  assert.equal(a.rrr, undefined, "an upload question gets no answer: the cell holds a link, not the file");
  assert.equal(a.agreement, undefined);
  assert.ok(Object.entries(a).some(([k, v]) => k.startsWith("upload:") && v.includes("fictional-rrr")), "the RRR link is kept under its own heading");
  assert.ok(Object.entries(a).some(([k, v]) => k.startsWith("upload:") && v.includes("fictional-agr")), "the agreement link is kept under its own heading");
  // The requirements the response backs now read done, with the response behind them.
  const reqs = (await member("fictional.comfort.two@wisc.edu")).readiness.requirements;
  assert.deepEqual([reqs.rrr.done, reqs.agreement.done, reqs.onboarding_form.done], [true, true, true]);
});

test("a response recorded before uploads filed responses is filed when the file is uploaded again", async () => {
  const email = "fictional.comfort.two@wisc.edu";
  const at = parseStamp("9/13/2026 12:00:00").toISOString();
  // The old upload's whole record: one readiness event, no response behind it.
  const { tx } = await import("../netlify/lib/db.mjs");
  const res = await tx((t) => ingestEvents(t, [{ sourceEventId: `upload:form:resource_form:${email}:${at}`,
    kind: "resource_form", email, occurredAt: at, value: true, detail: {} }], { source: "upload" }));
  assert.equal(res[0].status, "applied", JSON.stringify(res));
  assert.equal((await filed(email, "resource_form")).length, 0);
  const csv = ["Timestamp,Wisc Email,Academic Resources",
    `9/13/2026 12:00:00,${email},"${ACCESSED}"`].join("\n");
  const { p, r } = await upload(request(csv, "", "Administration - Resource Experience.csv"));
  assert.deepEqual(p.counts, { record: 0, same: 1, skip: 0, people: 0 }, "the evidence was already there");
  assert.equal(r.filed, 1, "and the response is filed now");
  const rows = await filed(email, "resource_form");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].answers.experience, { academic: ACCESSED });
});

test("an applicant's uploaded onboarding is filed on their application", async () => {
  const A = "fictional.applicant.forms@wisc.edu";
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("applications.open", true);
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const applied = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Rory Formsfield", pronouns: "they/them", email: A, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(applied.ok, true, JSON.stringify(applied).slice(0, 300));
  const a = (await sql(`SELECT id FROM applicants WHERE email = $1`, [A]))[0];

  const csv = ["Timestamp,Email Address,Wisc Email,List the first 6 digits on the BACK of your Wiscard.,T-shirt size",
    `10/4/2026 14:05:55,${A},${A},000000,M`].join("\n");
  const { r } = await upload(request(csv, "", "SPILL (Administration) - Data Onboarding.csv"));
  assert.equal(r.filed, 1);
  const rows = await filed(A, "onboarding_form");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].applicant_id, a.id, "filed on the application");
  assert.equal(rows[0].person_id, null, "no account yet");
  assert.equal(rows[0].program_year, "2026-27");
  assert.equal(rows[0].answers.wiscard, "000000");
  assert.equal(rows[0].answers.tshirt, "M");
  const d = await api("applicants.detail", { id: a.id }, { cookie: coord });
  assert.equal(d.applicant.done.onboarding_form, true);
  assert.ok(d.responses.some((x) => x.form_key === "onboarding_form"), "the response shows on the applicant's page");
});
