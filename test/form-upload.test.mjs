/* Form answers upload (the owner's ruling, 9 October 2026): an old Google Form's tab, downloaded as CSV,
 * recorded as Workbook Sync would have recorded it. Each response is one readiness event dated by its
 * Timestamp (Madison time); a Coverage & Comfort response's answers become topic comfort, the newest
 * counting. Only people SPILL holds (a supporter or an applicant); each response once; nobody is emailed.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql, setSettingRaw } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { formColumns, guessForm, formRequest, MAX_FORM_ROWS } from "../site/shared/form-file.mjs";
import { parseStamp } from "../netlify/lib/domain/form-upload.mjs";

let db;
let coord;
before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  coord = await sessionFor("morgan.lee@example.org");
  // Two supporters SPILL holds: one with an ID (grandfathered), one still onboarding.
  const rows = [
    { line: 2, name: "Fictional Comfort One", email: "fictional.comfort.one@wisc.edu", ssid: "#4401", status: "Active" },
    { line: 3, name: "Fictional Comfort Two", email: "fictional.comfort.two@wisc.edu", stage: "Practice Spill" },
  ];
  const p = await api("member.roster.preview", { rows }, { cookie: coord });
  const r = await api("member.roster.import", { rows, hash: p.hash, reason: "Fictional roster.", confirmed: true }, { cookie: coord });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
});
after(async () => { await db.close(); await closeAdmin(); });

const Q = (topic) => `"How comfortable are you responding to a Spill about ${topic}?"`;
const COMFORT_CSV = [
  ["Timestamp", "Wisc Email", Q("Academic Concerns"), Q("Alcohol"), Q("Grief & Loss")].join(","),
  "9/5/2026 14:33:12,fictional.comfort.one@wisc.edu,Very Comfortable,Somewhat Comfortable,Not Comfortable",
  "9/20/2026 10:00:00,Fictional.Comfort.One@wisc.edu,Somewhat Comfortable,Very Comfortable,",
  "9/6/2026 9:15:00,fictional.comfort.two@wisc.edu,Very Comfortable,Very Comfortable,Very Comfortable",
  "9/7/2026 9:15:00,fictional.stranger@wisc.edu,Very Comfortable,Very Comfortable,Very Comfortable",
  "9/8/2026 25:00:00,fictional.comfort.two@wisc.edu,Very Comfortable,,",
  "9/9/2026 11:00:00,fictional.comfort.two@wisc.edu,Maybe,,",
  "9/6/2026 9:15:00,fictional.comfort.two@wisc.edu,Very Comfortable,Very Comfortable,Very Comfortable",
  "9/10/2026 11:00:00,fictional.someone@example.org,Very Comfortable,,",
].join("\n");

const request = (csv, kind, fileName = "") => {
  const table = parseTable(csv);
  const cols = formColumns(table);
  return formRequest(table, cols, kind || guessForm(cols, fileName));
};
const preview = (body, cookie = coord) => api("member.forms.preview", body, { cookie });
const upload = async (body, reason = "Record the fall comfort answers.") => {
  const p = await preview(body);
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  return { p, r: await api("member.forms.import", { ...body, hash: p.hash, reason, confirmed: true }, { cookie: coord }) };
};
const personId = async (email) => (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [email]))[0].id;
const member = async (email) => api("member.person", { personId: await personId(email) }, { cookie: coord });
const comfort = async (email) => Object.fromEntries((await sql(
  `SELECT topic_key, response, score FROM topic_comfort WHERE person_id = $1`, [await personId(email)])).map((x) => [x.topic_key, [x.response, x.score]]));
const queued = async () => Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);

test("the browser reads a downloaded tab as Workbook Sync reads the sheet", () => {
  const table = parseTable(COMFORT_CSV);
  const cols = formColumns(table);
  assert.deepEqual([cols.at, cols.email, cols.topics.map((x) => x.topic)], [0, 1, ["Academic Concerns", "Alcohol", "Grief & Loss"]]);
  assert.equal(guessForm(cols, "Administration - Coverage & Comfort.csv"), "topic_form");
  const plain = formColumns(parseTable("Timestamp,Wisc Email,Academic Resources\n9/5/2026 14:33:12,a@wisc.edu,Used them"));
  assert.equal(guessForm(plain, "Administration - Resource Experience.csv"), "resource_form");
  assert.equal(guessForm(plain, "Administration - Data Onboarding.csv"), "onboarding_form");
  assert.equal(guessForm(plain, "export.csv"), "", "no guess: the uploader chooses");
  assert.equal(formColumns(parseTable("Name,Wisc Email\nA,a@wisc.edu")), null, "no Timestamp: not a form's tab");
  const req = request(COMFORT_CSV);
  assert.equal(req.kind, "topic_form");
  assert.deepEqual(req.rows[1], { line: 3, email: "Fictional.Comfort.One@wisc.edu", at: "9/20/2026 10:00:00", answers: ["Somewhat Comfortable", "Very Comfortable", ""] });
  assert.equal(request(COMFORT_CSV, "resource_form").rows[0].answers, undefined, "only Coverage & Comfort carries answers");
  assert.equal(MAX_FORM_ROWS, 400);
});

test("a Timestamp is Madison time, daylight saving included", () => {
  assert.equal(parseStamp("9/5/2026 14:33:12").toISOString(), "2026-09-05T19:33:12.000Z");
  assert.equal(parseStamp("9/5/2026 2:33:12 PM").toISOString(), "2026-09-05T19:33:12.000Z");
  assert.equal(parseStamp("2026-09-05 14:33:12").toISOString(), "2026-09-05T19:33:12.000Z");
  assert.equal(parseStamp("11/2/2026 9:00:00").toISOString(), "2026-11-02T15:00:00.000Z", "after daylight saving ends");
  assert.equal(parseStamp("2026-09-05T19:33:12Z").toISOString(), "2026-09-05T19:33:12.000Z");
  for (const bad of ["9/5/2026", "2/30/2026 10:00:00", "9/5/2026 25:00:00", "13/5/2026 10:00:00", "soon"]) assert.equal(parseStamp(bad), null, bad);
});

test("only the Membership Coordinator's role (and a master admin) can upload form answers", async () => {
  const body = request(COMFORT_CSV);
  for (const email of ["jordan.rivera@example.org", "casey.kim@example.org", "taylor.brooks@example.org", "alex.moreno@example.org"]) {
    const ck = await sessionFor(email);
    assert.equal((await preview(body, ck)).code, "perm.denied", email);
    assert.equal((await api("member.forms.import", { ...body, hash: "x", reason: "x", confirmed: true }, { cookie: ck })).code, "perm.denied", email);
  }
});

test("each response is recorded once, dated when it was submitted, and the newest answers are each person's comfort", async () => {
  const mail = await queued();
  const body = request(COMFORT_CSV);
  const { p, r } = await upload(body);
  assert.deepEqual(p.counts, { record: 3, same: 0, skip: 5, people: 2 });
  const row = (line) => p.rows.find((x) => x.line === line);
  assert.deepEqual(row(2).notes.map((n) => n.code), ["answers", "superseded"], "a later response from the same person is in the file");
  assert.equal(row(2).notes[0].n, 3);
  assert.equal(row(3).name, "Fictional Comfort One", "the name SPILL holds; the old form has none");
  assert.deepEqual(row(5).problems, ["not_in_spill"]);
  assert.deepEqual(row(6).problems, ["date_invalid"]);
  assert.deepEqual(row(7).problems, ["answer_invalid"]);
  assert.deepEqual(row(8).problems, ["duplicate_row"]);
  assert.deepEqual(row(9).problems, ["fictional_off"]);
  assert.equal(p.rows.every((x) => !("answers" in x)), true, "the preview sends no answers back");
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.deepEqual([r.recorded, r.same, r.skipped, r.people], [3, 0, 5, 2]);

  // The later response's answers, and the earlier one's for the topic it left blank.
  assert.deepEqual(await comfort("fictional.comfort.one@wisc.edu"), {
    "academic-concerns": ["Somewhat Comfortable", 1], alcohol: ["Very Comfortable", 2], "grief-loss": ["Not Comfortable", 0] });
  assert.deepEqual(Object.values(await comfort("fictional.comfort.two@wisc.edu")).map((x) => x[1]), [2, 2, 2]);
  const events = await sql(`SELECT kind, source, occurred_at, detail FROM readiness_events e JOIN people p ON p.id = e.person_id
                             WHERE lower(p.email) = 'fictional.comfort.one@wisc.edu' AND e.source = 'upload' ORDER BY occurred_at`);
  assert.deepEqual(events.map((e) => [e.kind, new Date(e.occurred_at).toISOString()]),
    [["topic_form", "2026-09-05T19:33:12.000Z"], ["topic_form", "2026-09-20T15:00:00.000Z"]]);
  assert.deepEqual(events[0].detail, { topics: { "Academic Concerns": "Very Comfortable", Alcohol: "Somewhat Comfortable", "Grief & Loss": "Not Comfortable" } });
  const two = await member("fictional.comfort.two@wisc.edu");
  assert.equal(two.readiness.requirements.topic_form.done, true, "still onboarding: the form counts toward this year");
  assert.equal(two.readiness.requirements.resource_form.done, false);
  assert.equal(await queued(), mail, "nobody is emailed");
  const a = (await sql(`SELECT details FROM audit_log WHERE action = 'membership.forms_import' ORDER BY at DESC LIMIT 1`))[0];
  assert.deepEqual([a.details.form, a.details.recorded, a.details.people, a.details.reason], ["topic_form", 3, 2, undefined]);
});

test("the same file again records nothing; a changed file needs a new preview", async () => {
  const body = request(COMFORT_CSV);
  const { p, r } = await upload(body);
  assert.deepEqual(p.counts, { record: 0, same: 3, skip: 5, people: 0 });
  assert.deepEqual([r.recorded, r.same], [0, 3]);
  const changed = { ...body, rows: body.rows.slice(0, 2) };
  const stale = await api("member.forms.import", { ...changed, hash: p.hash, confirmed: true }, { cookie: coord });
  assert.deepEqual([stale.status, stale.code], [409, "forms.preview_stale"]);
  assert.equal((await api("member.forms.import", { ...body, hash: p.hash }, { cookie: coord })).code, "forms.confirm");
});

test("SPILL's own newer answers stay, and a response from before this program year doesn't count toward it", async () => {
  const comfortCsv = [["Timestamp", "Wisc Email", Q("Academic Concerns")].join(","),
    "9/1/2026 8:00:00,fictional.comfort.two@wisc.edu,Not Comfortable"].join("\n");
  const c = await preview(request(comfortCsv));
  assert.deepEqual(c.rows[0].notes.map((n) => n.code), ["answers", "newer_in_spill"]);

  const resources = ["Timestamp,Wisc Email,Academic Resources",
    "6/1/2026 12:00:00,fictional.comfort.two@wisc.edu,Used them",
    "9/12/2026 12:00:00,fictional.comfort.one@wisc.edu,Used them"].join("\n");
  const body = request(resources, "", "Administration - Resource Experience.csv");
  assert.equal(body.kind, "resource_form");
  const { p, r } = await upload(body);
  assert.deepEqual(p.rows[0].notes, [{ code: "earlier_year", year: "2026-27" }]);
  assert.deepEqual([r.recorded, r.people], [2, 2]);
  const ev = await sql(`SELECT detail FROM readiness_events WHERE kind = 'resource_form' AND source = 'upload'`);
  assert.deepEqual(ev.map((x) => x.detail), [{}, {}], "like Workbook Sync: when, not what");
  assert.equal((await member("fictional.comfort.two@wisc.edu")).readiness.requirements.resource_form.done, false, "June is last program year");
});

test("an applicant not on the roster is recorded under their address, counting toward their application", async () => {
  // The owner, 17 October 2026: an applicant's Data Onboarding response was refused with "add them with the roster".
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
  assert.equal((await sql(`SELECT id FROM people WHERE lower(email) = $1`, [A])).length, 0, "no account yet");

  const csv = ["Timestamp,Email Address,Wisc Email,List the first 6 digits on the BACK of your Wiscard.",
    `10/4/2026 14:05:55,${A},${A},000000`,
    `10/7/2026 11:17:18,${A},${A.toUpperCase()},000000`,
    "10/7/2026 12:00:00,fictional.nobody@wisc.edu,fictional.nobody@wisc.edu,000000"].join("\n");
  const body = request(csv, "", "SPILL (Administration) - Data Onboarding.csv");
  assert.equal(body.kind, "onboarding_form");
  const { p, r } = await upload(body, "Record the old Data Onboarding answers.");
  assert.deepEqual(p.counts, { record: 2, same: 0, skip: 1, people: 1 }, "one applicant, two responses");
  assert.deepEqual(p.rows.map((x) => [x.action, x.name, x.notes.map((n) => n.code), x.problems]), [
    ["record", "Rory Formsfield", ["applicant"], []],
    ["record", "Rory Formsfield", ["applicant"], []],
    ["skip", "", [], ["not_in_spill"]]]);
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.deepEqual([r.recorded, r.same, r.skipped, r.people], [2, 0, 1, 1]);
  const held = await sql(`SELECT person_id, kind, source FROM readiness_events WHERE lower(email) = $1 AND source = 'upload'`, [A]);
  assert.deepEqual(held.map((x) => [x.person_id, x.kind]), [[null, "onboarding_form"], [null, "onboarding_form"]], "held under the address, as Workbook Sync holds one");
  const d = await api("applicants.detail", { id: a.id }, { cookie: coord });
  assert.equal(d.applicant.done.onboarding_form, true, "it counts toward the application");
  assert.deepEqual((await upload(body)).p.counts, { record: 0, same: 2, skip: 1, people: 0 }, "and only once");
});

test("Data Onboarding's RRR screenshot and signed agreement count as those requirements, even for a file uploaded before", async () => {
  // The owner, 17 October 2026: importing the onboarding forms didn't record anyone's RRR or agreement.
  const A = "fictional.applicant.forms@wisc.edu";
  const csv = ['Timestamp,Email Address,Wisc Email,"Completion of the Recognize, Respond, Refer canvas course.\n\nProvide a screenshot here.","Signed Student Supporter Agreement.\n\nUpload your signed agreement as a PDF.",List the first 6 digits on the BACK of your Wiscard.',
    `10/4/2026 14:05:55,${A},${A},https://drive.google.com/open?id=fictional1,https://drive.google.com/open?id=fictional2,000000`,
    "10/8/2026 9:00:00,fictional.comfort.two@wisc.edu,fictional.comfort.two@wisc.edu,https://drive.google.com/open?id=fictional3,,000000"].join("\n");
  const body = request(csv, "", "SPILL (Administration) - Data Onboarding.csv");
  assert.deepEqual(body.rows.map((r) => r.uploads), [{ rrr: true, agreement: true }, { rrr: true, agreement: false }]);
  assert.equal(request(csv, "resource_form").rows[0].uploads, undefined, "only Data Onboarding carries uploads");
  const before = await member("fictional.comfort.two@wisc.edu");
  assert.deepEqual([before.readiness.requirements.rrr.done, before.readiness.requirements.agreement.done], [false, false]);

  const { p, r } = await upload(body, "Record the RRR and agreements.");
  assert.deepEqual(p.rows.map((x) => [x.action, x.notes.map((n) => n.code)]), [
    ["record", ["applicant", "rrr", "agreement"]],
    ["record", ["rrr"]]], "the applicant's onboarding was recorded before; their uploads weren't");
  assert.deepEqual([r.recorded, r.same], [2, 0]);
  const two = (await member("fictional.comfort.two@wisc.edu")).readiness.requirements;
  assert.deepEqual([two.rrr.done, two.agreement.done, two.onboarding_form.done], [true, false, true]);
  const a = (await sql(`SELECT id FROM applicants WHERE email = $1`, [A]))[0];
  const d = await api("applicants.detail", { id: a.id }, { cookie: coord });
  assert.deepEqual([d.applicant.done.rrr, d.applicant.done.agreement, d.applicant.done.onboarding_form], [true, true, true]);
  const kinds = await sql(`SELECT kind FROM readiness_events WHERE lower(email) = $1 AND source = 'upload' ORDER BY kind`, [A]);
  assert.deepEqual(kinds.map((x) => x.kind), ["agreement", "onboarding_form", "onboarding_form", "rrr"], "the first response's onboarding once");
  assert.deepEqual((await upload(body)).p.counts, { record: 0, same: 2, skip: 0, people: 0 }, "and only once");
});

test("a file that isn't the form it says it is is refused", async () => {
  assert.equal((await preview({ kind: "topic_form", topics: [], rows: [{ line: 2, email: "a@wisc.edu", at: "9/5/2026 10:00:00" }] })).code, "forms.no_topics");
  assert.equal((await preview({ kind: "application", rows: [{ line: 2, email: "a@wisc.edu", at: "9/5/2026 10:00:00" }] })).code, "forms.kind");
  assert.equal((await preview({ kind: "resource_form", rows: [] })).code, "forms.empty");
  const many = Array.from({ length: MAX_FORM_ROWS + 1 }, (_, i) => ({ line: i + 2, email: "a@wisc.edu", at: "9/5/2026 10:00:00" }));
  assert.equal((await preview({ kind: "resource_form", rows: many })).code, "forms.too_many");
});
