/* Importing applications from the old Google Form: the headings are matched as the form wrote them, the
 * preview says what each row does, importing emails no one and needs the previewed hash; the
 * transition email goes once each, a reminder at most once a day, both through the queue. Fictional only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows } from "../site/shared/application-import.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
let db, ck;
const CSV = [
  "Timestamp,Eligibility To be a Student Supporter…,Use of Generative AI,Ready?! Please click…,Preferred First & Last Name,Pronouns,Wisc Email,Phone Number,Anticipated Graduation (term & year),\"In four to six sentences, why…\",What is your favorite underused campus resource?,A commitment to a SPILL position includes…,RSVP to one Student Supporter Training,Use of Generative AI (confirm),Comments & Questions",
  "10/1/2026 9:00:00,I confirm,I confirm,Yes,Fictional Applicant One,they/them,fictional.import.one@wisc.edu,608-555-0101,Spring 2028,\"I want to help, because\nit matters.\",The Arboretum,I understand,Tuesday session,I confirm,",
  "10/2/2026 9:00:00,I confirm,I confirm,Yes,Fictional Applicant Two,she/her,fictional.import.two@wisc.edu,,Fall 2027,Because.,Library,I understand,,I confirm,A question",
  "10/2/2026 10:00:00,I confirm,I confirm,Yes,Fictional Applicant Two Again,she/her,FICTIONAL.IMPORT.TWO@wisc.edu,,,,,,,,",
  "10/3/2026 9:00:00,I confirm,I confirm,Yes,Fictional Outsider,he/him,fictional.outsider@example.com,,,,,,,,",
  "10/3/2026 9:30:00,I confirm,I confirm,Yes,,,fictional.noname@wisc.edu,,,,,,,,",
].join("\r\n");

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  ck = await sessionFor(MEMBERSHIP);
});
after(async () => { await db.close(); await closeAdmin(); });

const rows = () => { const t = parseTable(CSV); return importRows(t, importColumns(t.headers)); };

test("the old form's headings are found, and the preview says what each row does", async () => {
  const t = parseTable(CSV);
  const cols = importColumns(t.headers);
  assert.equal(cols.name, 4);
  assert.equal(cols.email, 6);
  assert.equal(cols.why, 9);
  const p = await api("applicants.import.preview", { rows: rows() }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.counts, { add: 2, same: 0, skip: 3 });
  assert.deepEqual(p.rows.map((r) => r.problems[0] || r.action), ["add", "add", "duplicate_row", "email_domain", "name_missing"]);
});

test("only Membership can import, the previewed hash is needed, and nobody is emailed", async () => {
  const p = await api("applicants.import.preview", { rows: rows() }, { cookie: ck });
  const denied = await api("applicants.import", { rows: rows(), hash: p.hash }, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(denied.code, "perm.denied");
  assert.equal((await api("applicants.import", { rows: rows(), hash: "x" }, { cookie: ck })).code, "import.preview_stale");
  const mailBefore = (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages`))[0].n;
  const r = await api("applicants.import", { rows: rows(), hash: p.hash }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.added, 2);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages`))[0].n, mailBefore, "importing emails no one");
  const a = (await sql(`SELECT a.status, a.training_event_id, f.answers, f.submitted_at FROM applicants a JOIN form_responses f ON f.applicant_id = a.id WHERE a.email = 'fictional.import.one@wisc.edu'`))[0];
  assert.equal(a.status, "applied");
  assert.equal(a.training_event_id, null);
  assert.equal(a.answers.why, "I want to help, because\nit matters.");
  assert.equal(a.answers.eligibility, true);
  assert.equal(new Date(a.submitted_at).getUTCDate(), 1, "the form's own timestamp is kept");
  const again = await api("applicants.import.preview", { rows: rows() }, { cookie: ck });
  assert.equal(again.counts.same, 2, "importing the same file again adds nobody");
});

test("the transition email goes once each; a reminder once a day; both shown first and queued", async () => {
  const pv = await api("applicants.emailImported", { kind: "transition", preview: true }, { cookie: ck });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(Number(pv.total), 2);
  const s0 = await api("applicants.imported", {}, { cookie: ck });
  assert.deepEqual([s0.open, s0.told], [2, 0], "the preview sent nothing");
  const r = await api("applicants.emailImported", { kind: "transition" }, { cookie: ck });
  assert.equal(r.queued, 2);
  assert.equal((await api("applicants.emailImported", { kind: "transition" }, { cookie: ck })).queued, 0, "once each");
  assert.equal((await api("applicants.emailImported", { kind: "reminder" }, { cookie: ck })).queued, 2);
  assert.equal((await api("applicants.emailImported", { kind: "reminder" }, { cookie: ck })).queued, 0, "once a day");
  const s1 = await api("applicants.imported", {}, { cookie: ck });
  assert.equal(s1.told, 2);
  assert.equal((await api("applicants.emailImported", { kind: "everyone" }, { cookie: ck })).code, "request.invalid");
});

test("a row whose address belongs to someone with SPILL access is skipped, never linked to them", async () => {
  await setSettingRaw("applications.email_domains", ["wisc.edu", "example.org"]);
  const row = (line, name, email) => ({ line, name, email, timestamp: "10/4/2026 9:00:00", why: "A fictional answer typed into the old form." });
  const file = [row(2, "Someone Else Entirely", SUPPORTER.toUpperCase()), row(3, "Fictional Applicant Three", "fictional.import.three@wisc.edu")];
  const p = await api("applicants.import.preview", { rows: file }, { cookie: ck });
  assert.deepEqual(p.rows.map((r) => r.problems[0] || r.action), ["account_exists", "add"]);
  const r = await api("applicants.import", { rows: file, hash: p.hash }, { cookie: ck });
  assert.equal(r.added, 1, JSON.stringify(r));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE lower(email) = $1`, [SUPPORTER]))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses f JOIN people p ON p.id = f.person_id WHERE p.email = $1 AND f.form_key = 'application'`, [SUPPORTER]))[0].n, 0);
  await setSettingRaw("applications.email_domains", ["wisc.edu"]);
});
