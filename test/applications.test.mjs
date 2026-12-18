/* Student Supporter applications: applying on /apply/, the private link and /join/, training check-in,
 * the onboarding forms with uploads, Membership's dashboard and decisions, reminders that stand down
 * when their reason has gone, My forms, and testing mode. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, get, sql, setSettingRaw, sessionFor, personId, drain, outbox, mailTo, cookieValue } from "./helpers.mjs";
import { DEFAULT_FORMS, COMFORT_OPTIONS, EXPERIENCE_OPTIONS } from "../site/shared/forms.mjs";

let db;
const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const TRAINEE = "jules.bennett@example.org";
const A = "fictional.applicant.one@wisc.edu";
const B = "fictional.applicant.two@wisc.edu";
const C = "fictional.applicant.three@wisc.edu";
const JOIN = "__Host-spill_join";

// A 1×1 PNG and the smallest thing that is a PDF by its bytes.
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c60000000049454e44ae426082", "hex").toString("base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n").toString("base64");

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const answers = (email, extra = {}) => ({
  eligibility: true, name: "Robin Fictional", pronouns: "they/them", email, phone: "608-555-0100", graduation: "Spring 2028",
  why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource I would invite a friend to.",
  commitment: true, session: "fx-training-1", ai: true, ...extra,
});
async function apply(body) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%' OR bucket LIKE 'join%'`);
  return api("apply.submit", body);
}
const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]))[0];
const queued = async (id, kind) => sql(`SELECT * FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = $2 ORDER BY created_at`, [String(id), kind]);
const tokenIn = (m) => { const x = /\/join\/#t=([A-Za-z0-9_-]+)/.exec((m && m.text) || ""); return x ? x[1] : ""; };
const lastLink = (email) => tokenIn(mailTo(email).filter((m) => tokenIn(m)).pop());
async function joinCookie(token) {
  const r = await api("join.exchange", { token });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, JOIN);
}
const matrixOf = (key, option) => Object.fromEntries(DEFAULT_FORMS[key].sections[0].questions[0].rows.map((r) => [r.id, option]));

const S = {};

/* ---------------------------------------------------------------- applying */

test("the apply page is closed until Membership opens it, then offers only sessions that aren't full", async () => {
  let page = await (await get("/api/public/apply")).json();
  assert.deepEqual([page.ok, page.open, page.sessions.length], [true, false, 0]);
  assert.equal((await apply({ answers: answers(A), captchaToken: "ok" })).code, "applications.closed");

  await setSettingRaw("applications.open", true);
  page = await (await get("/api/public/apply")).json();
  assert.equal(page.open, true);
  assert.deepEqual(page.sessions.map((e) => e.id), ["fx-training-1", "fx-training-2"], "the full session is not offered");
  assert.equal(page.captchaSiteKey, "test-site-key");
  assert.equal(page.form.title, DEFAULT_FORMS.application.title);
  assert.deepEqual(page.emailDomains, ["wisc.edu"]);
});

test("answers are checked before the CAPTCHA; a lookalike address, a full session and a missing CAPTCHA record nothing", async () => {
  const missing = await apply({ answers: { email: A }, captchaToken: "ok" });
  assert.equal(missing.code, "form.invalid");
  assert.ok(missing.errors.some((e) => e.question === "name" && e.code === "form.required"));
  assert.ok(missing.errors.some((e) => e.question === "eligibility" && e.code === "form.required"));
  assert.equal((await apply({ answers: answers("x@wisc.edu.evil.com"), captchaToken: "ok" })).errors[0].code, "form.email_domain");
  assert.equal((await apply({ answers: answers(A, { session: "fx-training-3" }), captchaToken: "ok" })).errors[0].code, "form.session");
  assert.equal((await apply({ answers: answers(A) })).code, "captcha.required");
  assert.equal((await apply({ answers: answers(A), captchaToken: "fail" })).code, "captcha.failed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants`))[0].n, 0);
  /* Application responses only: the fixtures now seed a filed Resource Experience response for
   * each fictional supporter (the matching gate reads them, 17 November 2026), so the table is
   * not empty — what these rejected submissions must not add is an application response. */
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE form_key = 'application'`))[0].n, 0);
});

test("applying invites at once (auto review), emails the private link and queues the training reminder; applying again only re-sends the link", async () => {
  const r = await apply({ answers: answers(A), captchaToken: "ok" });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = await applicant(A);
  assert.deepEqual([a.status, a.training_event_id, a.attendance, a.is_test, a.name], ["invited", "fx-training-1", "rsvp", false, "Robin Fictional"]);
  assert.match(a.ref, /^AP-/);
  S.a = a.id;
  const resp = await sql(`SELECT * FROM form_responses WHERE applicant_id = $1`, [a.id]);
  assert.equal(resp.length, 1);
  assert.equal(resp[0].answers.why.startsWith("A fictional reason"), true);
  const reminder = (await queued(a.id, "training_reminder"))[0];
  assert.ok(reminder && new Date(reminder.not_before) > new Date(), "the training reminder waits until the day before");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM sync_outbox WHERE record_key = $1`, [String(a.id)]))[0].n >= 1, true, "the workbook copy is queued");

  await drain();
  assert.equal(mailTo(A).length, 1, "the invitation, not yet the reminder");
  const first = lastLink(A);
  assert.ok(first.length >= 40, "the invitation carries the private link");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE html IS NOT NULL OR text_body IS NOT NULL`))[0].n, 0, "no email body is kept");

  // The same address again: the same answer, nothing changes, a fresh link to the address on file.
  const again = await apply({ answers: answers(A, { name: "Someone Else", session: "fx-training-2" }), captchaToken: "ok" });
  assert.deepEqual(Object.keys(again).filter((k) => !["status", "setCookies"].includes(k)).sort(), Object.keys(r).filter((k) => !["status", "setCookies"].includes(k)).sort());
  assert.equal(again.received, true);
  const same = await applicant(A);
  assert.deepEqual([same.name, same.training_event_id], ["Robin Fictional", "fx-training-1"]);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants`))[0].n, 1);
  await drain();
  assert.equal(mailTo(A).length, 2);
  assert.notEqual(lastLink(A), first, "a new link");
  S.token = lastLink(A);
});

/* ---------------------------------------------------------------- the private link and /join/ */

test("the private link opens the applicant's page; an expired link can ask for a new one", async () => {
  assert.equal((await api("join.exchange", { token: "not-a-real-token" })).code, "link.invalid");
  assert.equal((await api("join.view", {})).code, "applicant.session_expired");
  const ck = await joinCookie(S.token);
  assert.ok(ck.startsWith(`${JOIN}=`));
  const v = (await api("join.view", {}, { cookie: ck })).view;
  assert.deepEqual([v.applicant.status, v.applicant.sessionId, v.canChangeSession, v.trainingDone], ["invited", "fx-training-1", true, false]);
  assert.deepEqual(v.forms.map((f) => f.key), ["topic_form", "resource_form", "agreement_form", "onboarding_form"]);
  assert.ok(v.forms.every((f) => f.locked && f.required && !f.done), "the forms open after training");
  assert.equal((await api("join.form", { form: "topic_form" }, { cookie: ck })).code, "forms.locked");
  assert.equal((await api("join.form", { form: "application" }, { cookie: ck })).code, "not_found");
  assert.equal((await api("applicants.overview", {}, { cookie: ck })).ok, false, "an applicant's cookie is not a staff session");
  S.ck = ck;

  // An expired link says so, and can send a fresh one to the address on file.
  const used = (await sql(`SELECT token_hash FROM applicant_tokens WHERE applicant_id = $1 AND kind = 'link' ORDER BY created_at DESC LIMIT 1`, [S.a]))[0].token_hash;
  await sql(`UPDATE applicant_tokens SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = $1`, [used]);
  assert.equal((await api("join.exchange", { token: S.token })).code, "link.expired");
  const links = (await queued(S.a, "applicant_link")).length;
  assert.equal((await api("join.renew", { token: S.token })).ok, true);
  assert.equal((await api("join.renew", { token: "not-a-real-token" })).ok, true, "the same answer for a link that never existed");
  assert.equal((await queued(S.a, "applicant_link")).length, links + 1);
});

test("changing session from /join/: the old reminder stands down when it falls due, the new one goes", async () => {
  assert.equal((await api("join.session", { eventId: "fx-training-3" }, { cookie: S.ck })).code, "form.session", "a full session can't be chosen");
  const r = await api("join.session", { eventId: "fx-training-2" }, { cookie: S.ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.session.id, "fx-training-2");
  assert.equal((await api("join.session", { eventId: "fx-training-2" }, { cookie: S.ck })).unchanged, true);
  assert.equal((await queued(S.a, "training_changed")).length, 1);
  const reminders = await queued(S.a, "training_reminder");
  assert.equal(reminders.length, 2);

  // Both reminders fall due now: the first one's session is no longer the applicant's.
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 minute' WHERE recipient_ref = $1 AND kind = 'training_reminder'`, [String(S.a)]);
  await drain();
  const after = await queued(S.a, "training_reminder");
  assert.deepEqual(after.map((m) => [m.status, m.suppressed_reason || null]), [["suppressed", "session changed"], ["sent", null]]);
  assert.equal((await sql(`SELECT kind FROM applicant_events WHERE applicant_id = $1 AND kind = 'session_changed'`, [S.a])).length, 1);
});

/* ---------------------------------------------------------------- Membership: the dashboard and check-in */

test("only Membership sees applications; checking someone in counts as training, opens the forms and emails once", async () => {
  const sup = await sessionFor(SUPPORTER);
  for (const [action, body] of [["applicants.overview", {}], ["applicants.list", {}], ["applicants.attendance", { ids: [S.a], value: "attended" }], ["applicants.csv", { what: "applicants" }]]) {
    assert.equal((await api(action, body, { cookie: sup })).code, "perm.denied", action);
  }
  const ck = await sessionFor(MEMBERSHIP);
  S.staff = ck;
  const me = await api("me", {}, { cookie: ck });
  assert.deepEqual(me.applicants, { review: 0, newWeek: 1 });
  const o = await api("applicants.overview", {}, { cookie: ck });
  assert.deepEqual([o.total, o.counts.invited, o.counts.review, o.open, o.review], [1, 1, 0, true, "auto"]);
  assert.deepEqual(o.sessions.map((s) => [s.id, s.rsvp, s.attended]), [["fx-training-2", 1, 0]]);
  const list = await api("applicants.list", { stage: "invited", q: "robin" }, { cookie: ck });
  assert.deepEqual(list.applicants.map((x) => x.id), [S.a]);
  assert.equal((await api("applicants.list", { stage: "forms" }, { cookie: ck })).applicants.length, 0);

  const r = await api("applicants.attendance", { ids: [S.a], value: "attended" }, { cookie: ck });
  assert.equal(r.changed, 1, JSON.stringify(r));
  assert.equal((await api("applicants.attendance", { ids: [S.a], value: "attended" }, { cookie: ck })).changed, 0, "marking twice changes nothing");
  const ev = await sql(`SELECT * FROM readiness_events WHERE lower(email) = $1 AND kind = 'training_attendance'`, [A]);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].value, true);
  assert.match(ev[0].source_event_id, /^spill:attendance:/);
  assert.equal((await queued(S.a, "forms_open")).length, 1);
  const nudges = await queued(S.a, "forms_reminder");
  assert.equal(nudges.length, 3, "up to three reminders (applications.nudge_max)");
  assert.deepEqual(nudges.map((m) => Math.round((new Date(m.not_before) - Date.now()) / 86400000)).sort((x, y) => x - y), [7, 14, 21], "a week apart");
  await drain();
  assert.equal((await queued(S.a, "forms_open"))[0].status, "sent");

  const v = (await api("join.view", {}, { cookie: S.ck })).view;
  assert.equal(v.trainingDone, true);
  assert.equal(v.canChangeSession, false);
  assert.ok(v.forms.every((f) => !f.locked), "the forms are open");
  assert.equal((await api("join.session", { eventId: "fx-training-1" }, { cookie: S.ck })).code, "applicant.session_locked");
  assert.equal((await api("applicants.list", { stage: "forms" }, { cookie: ck })).applicants.length, 1);
});

/* ---------------------------------------------------------------- onboarding forms */

test("onboarding forms: answers are checked, uploads are checked by their bytes, and each submission is readiness evidence", async () => {
  const f = await api("join.form", { form: "topic_form" }, { cookie: S.ck });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.equal(f.form.def.title, DEFAULT_FORMS.topic_form.title);
  assert.equal(f.form.lastSubmittedAt, null);

  const partial = await api("join.submit", { form: "topic_form", answers: { comfort: { academic: COMFORT_OPTIONS[0] } } }, { cookie: S.ck });
  assert.equal(partial.code, "form.invalid");
  assert.ok(partial.errors.some((e) => e.question === "comfort" && e.row === "alcohol" && e.code === "form.required"));
  assert.equal((await api("join.submit", { form: "topic_form", answers: { comfort: { ...matrixOf("topic_form", COMFORT_OPTIONS[0]), academic: "Very" } } }, { cookie: S.ck })).errors[0].code, "form.invalid_choice");
  const topic = await api("join.submit", { form: "topic_form", answers: { comfort: matrixOf("topic_form", COMFORT_OPTIONS[1]) } }, { cookie: S.ck });
  assert.equal(topic.ok, true, JSON.stringify(topic));
  assert.deepEqual(topic.kinds, ["topic_form"]);
  assert.equal((await api("join.submit", { form: "resource_form", answers: { experience: matrixOf("resource_form", EXPERIENCE_OPTIONS[2]) } }, { cookie: S.ck })).ok, true);

  // Uploads are judged by the file's bytes rather than its name. The Agreement is not an upload any
  // more — it is a form of its own, completed below — so its old question refuses a file outright.
  const up = (question, name, dataBase64) => api("join.upload", { form: "onboarding_form", question, name, dataBase64 }, { cookie: S.ck });
  assert.equal((await up("agreement", "agreement.pdf", PDF)).code, "form.file", "the agreement upload is gone");
  assert.equal((await up("rrr", "rrr.pdf", Buffer.from("not really a pdf at all").toString("base64"))).code, "form.file_type");
  assert.equal((await up("wiscard", "x.pdf", PDF)).code, "form.file", "a question that takes no file");
  const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(3 * 1024 * 1024)]).toString("base64");
  assert.ok(["form.file_too_large", "request.too_large"].includes((await up("rrr", "big.pdf", big)).code));
  const rrr = await up("rrr", "../../rrr <done>.png", PNG);
  assert.equal(rrr.ok, true, JSON.stringify(rrr));
  assert.deepEqual([rrr.file.mime, rrr.file.name], ["image/png", "rrr done.png"]);

  const base = { rrr: rrr.file.id, win: true, wiscard: "12 34-56", tshirt: "M", majors: "Fictional Studies" };
  assert.equal((await api("join.submit", { form: "onboarding_form", answers: { ...base, wiscard: "12345" } }, { cookie: S.ck })).errors[0].code, "form.digits");
  assert.equal((await api("join.submit", { form: "onboarding_form", answers: { ...base, rrr: "00000000-0000-4000-8000-000000000000" } }, { cookie: S.ck })).errors[0].code, "form.file");
  // An answer for the retired upload question is not kept, and does not stand in the way.
  const ob = await api("join.submit", { form: "onboarding_form", answers: { ...base, agreement: rrr.file.id } }, { cookie: S.ck });
  assert.equal(ob.ok, true, JSON.stringify(ob));
  assert.deepEqual(ob.kinds.sort(), ["onboarding_form", "rrr"]);
  const saved = (await sql(`SELECT answers FROM form_responses WHERE form_key = 'onboarding_form' AND applicant_id = $1`, [S.a]))[0].answers;
  assert.equal(saved.wiscard, "123456");
  assert.equal(saved.agreement, undefined, "no agreement answer is kept on the onboarding form");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_files WHERE applicant_id = $1 AND response_id IS NOT NULL`, [S.a]))[0].n, 1);

  // The Agreement as its own form: agreeing is required, and completing it writes the same
  // Agreement evidence the checked upload used to.
  assert.equal((await api("join.submit", { form: "agreement_form", answers: {} }, { cookie: S.ck })).code, "form.invalid", "agreeing is required");
  const ag = await api("join.submit", { form: "agreement_form", answers: { agree: true } }, { cookie: S.ck });
  assert.equal(ag.ok, true, JSON.stringify(ag));
  assert.deepEqual(ag.kinds, ["agreement"]);

  // WF-19: the one uploaded file (the RRR screenshot) is not readiness evidence yet — a
  // Membership or Operations reviewer marks it checked first, and only then does it count.
  // The Agreement form's evidence is not held back: the form earns it directly, so it
  // already stands from the submit above.
  const kinds = (await sql(`SELECT DISTINCT kind FROM readiness_events WHERE lower(email) = $1`, [A])).map((r) => r.kind).sort();
  assert.deepEqual(kinds, ["agreement", "application", "onboarding_form", "resource_form", "topic_form", "training_attendance"]);
  let v = (await api("join.view", {}, { cookie: S.ck })).view;
  assert.equal(v.formsDone, false);
  assert.equal(v.forms.find((f) => f.key === "onboarding_form").done, false);
  const respId0 = (await api("applicants.detail", { id: S.a }, { cookie: S.staff })).responses.find((r) => r.form_key === "onboarding_form").id;
  const resp0 = await api("applicants.response", { id: respId0 }, { cookie: S.staff });
  assert.equal(resp0.files.length, 1);
  assert.ok(resp0.files.every((f) => !f.checked_at), "the file awaits a check");
  for (const f of resp0.files) assert.equal((await api("applicants.fileCheck", { id: f.id }, { cookie: S.staff })).ok, true);
  const kindsAfter = (await sql(`SELECT DISTINCT kind FROM readiness_events WHERE lower(email) = $1`, [A])).map((r) => r.kind).sort();
  assert.deepEqual(kindsAfter, ["agreement", "application", "onboarding_form", "resource_form", "rrr", "topic_form", "training_attendance"]);
  v = (await api("join.view", {}, { cookie: S.ck })).view;
  assert.equal(v.formsDone, true);
  assert.ok(v.forms.every((f) => f.done));

  // Filling a form in again starts from the last answers and keeps the files already sent.
  const again = (await api("join.form", { form: "onboarding_form" }, { cookie: S.ck })).form;
  assert.deepEqual([again.answers.rrr, again.files.length], [rrr.file.id, 1]);
  assert.ok(again.lastSubmittedAt);

  // The forms reminder, due now, stands down: everything is in.
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 minute' WHERE recipient_ref = $1 AND kind = 'forms_reminder'`, [String(S.a)]);
  await drain();
  for (const nudge of await queued(S.a, "forms_reminder")) assert.deepEqual([nudge.status, nudge.suppressed_reason], ["suppressed", "forms complete"]);
});

test("Membership reads answers and uploads, and takes CSV copies; opening a file is recorded", async () => {
  const ck = S.staff;
  const list = await api("applicants.list", {}, { cookie: ck });
  assert.deepEqual(list.applicants.map((x) => [x.stage, x.formsDone, x.formsNeeded]), [["connect", 5, 5]]);
  const d = await api("applicants.detail", { id: S.a }, { cookie: ck });
  assert.equal(d.ok, true, JSON.stringify(d));
  assert.deepEqual(d.responses.map((r) => r.form_key).sort(), ["agreement_form", "application", "onboarding_form", "resource_form", "topic_form"]);
  for (const kind of ["applied", "session_changed", "attendance_attended", "form_submitted"]) assert.ok(d.events.some((e) => e.kind === kind), kind);

  const respId = d.responses.find((r) => r.form_key === "onboarding_form").id;
  const resp = await api("applicants.response", { id: respId }, { cookie: ck });
  assert.equal(resp.response.form, "onboarding_form");
  assert.equal(resp.files.length, 1);
  const png = resp.files.find((x) => x.mime === "image/png");
  const file = await api("applicants.file", { id: png.id }, { cookie: ck });
  assert.equal(file.file.dataBase64, PNG);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'applicant.file_viewed'`))[0].n, 1);
  assert.equal((await api("applicants.file", { id: png.id }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");

  const topics = await api("applicants.forms", { form: "topic_form" }, { cookie: ck });
  assert.equal(topics.rows.length, 1);
  assert.equal(topics.rows[0].answers.comfort.academic, COMFORT_OPTIONS[1]);

  const csv = await api("applicants.csv", { what: "applicants" }, { cookie: ck });
  const lines = csv.csv.split("\r\n");
  assert.match(lines[0], /^Applicant ID,Name,Pronouns,Email,Phone,Program Year,Status,Stage,Training Session,Attendance,Forms/);
  assert.ok(lines[1].includes(A) && lines[1].includes("Needs a Connect account") && lines[1].includes("5 of 5"));
  const tcsv = await api("applicants.csv", { what: "topic_form" }, { cookie: ck });
  assert.match(tcsv.csv.split("\r\n")[0], /^Response ID,Submitted At,Name,Email,Academic Concerns,Alcohol,/);
  const ocsv = await api("applicants.csv", { what: "onboarding_form" }, { cookie: ck });
  assert.ok(ocsv.csv.includes("rrr done.png"), "a file is named, never embedded");
  assert.equal((await api("applicants.csv", { what: "people" }, { cookie: ck })).code, "request.invalid");

  const { csvOf } = await import("../netlify/lib/domain/forms.mjs");
  assert.equal(csvOf(["a", "b"], [["=SUM(A1)", "x, \"y\""]]), "a,b\r\n'=SUM(A1),\"x, \"\"y\"\"\"", "never a formula when opened in a spreadsheet");
});

/* ---------------------------------------------------------------- manual review */

test("manual review holds an application for Membership; declining stops the reminders and says so once", async () => {
  await setSettingRaw("applications.review", "manual");
  assert.equal((await apply({ answers: answers(B, { name: "Sky Fictional" }), captchaToken: "ok" })).ok, true);
  const b = await applicant(B);
  assert.equal(b.status, "applied");
  assert.equal((await queued(b.id, "application_received")).length, 1);
  assert.equal((await queued(b.id, "training_reminder")).length, 0, "no reminder before an invitation");
  await drain();
  const bck = await joinCookie(lastLink(B));
  const v = (await api("join.view", {}, { cookie: bck })).view;
  assert.deepEqual([v.applicant.status, v.canChangeSession], ["applied", true]);
  assert.ok(v.forms.every((f) => f.locked));

  const ck = S.staff;
  assert.equal((await api("me", {}, { cookie: ck })).applicants.review, 1);
  assert.equal((await api("applicants.overview", {}, { cookie: ck })).counts.review, 1);
  assert.equal((await api("applicants.decide", { id: b.id, decision: "invite" }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
  assert.equal((await api("applicants.decide", { id: b.id, decision: "maybe" }, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("applicants.decide", { id: b.id, decision: "invite" }, { cookie: ck })).status, "invited");
  assert.equal((await queued(b.id, "application_invited")).length, 1);
  assert.equal((await queued(b.id, "training_reminder"))[0].status, "queued");

  const dec = await api("applicants.decide", { id: b.id, decision: "decline" }, { cookie: ck });
  assert.equal(dec.status, "declined");
  assert.deepEqual((await queued(b.id, "training_reminder")).map((m) => [m.status, m.suppressed_reason]), [["suppressed", "application declined"]]);
  await drain();
  assert.deepEqual((await queued(b.id, "application_invited")).map((m) => [m.status, m.suppressed_reason]), [["suppressed", "no longer invited"]],
    "an invitation still waiting is never sent after a decline");
  assert.equal((await queued(b.id, "application_declined"))[0].status, "sent");
  assert.equal((await applicant(B)).decision_note, "", "no note is recorded with a decision");
  assert.equal((await api("join.view", {}, { cookie: bck })).view.canChangeSession, false);

  // Applying again while declined changes nothing.
  assert.equal((await apply({ answers: answers(B), captchaToken: "ok" })).received, true);
  assert.equal((await applicant(B)).status, "declined");
  await setSettingRaw("applications.review", "auto");
});

/* ---------------------------------------------------------------- withdrawing, lost links, closing */

test("withdrawing stops every email; applying again reopens the application; a lost link can be asked for", async () => {
  assert.equal((await apply({ answers: answers(C, { name: "Ash Fictional", session: "fx-training-2" }), captchaToken: "ok" })).ok, true);
  const c = await applicant(C);
  await drain();
  const ck = await joinCookie(lastLink(C));
  assert.equal((await api("join.withdraw", {}, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("join.withdraw", { confirm: true }, { cookie: ck })).ok, true);
  assert.equal((await applicant(C)).status, "withdrawn");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_ref = $1 AND status = 'queued'`, [String(c.id)]))[0].n, 0);
  assert.equal((await queued(c.id, "training_reminder"))[0].suppressed_reason, "application withdrawn");

  // A lost-link request for a withdrawn application, or an address that never applied, sends nothing, and says the same.
  const links = async () => (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'applicant_link'`))[0].n;
  const before = await links();
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'join%'`);
  assert.equal((await api("join.lost", { email: C, captchaToken: "ok" })).ok, true);
  assert.equal((await api("join.lost", { email: "never.applied@wisc.edu", captchaToken: "ok" })).ok, true);
  assert.equal((await api("join.lost", { email: C })).code, "captcha.required");
  assert.equal(await links(), before);

  const re = await apply({ answers: answers(C, { name: "Ash Fictional", session: "fx-training-1" }), captchaToken: "ok" });
  assert.equal(re.ok, true);
  const again = await applicant(C);
  assert.deepEqual([again.id, again.status, again.training_event_id], [c.id, "invited", "fx-training-1"]);
  assert.ok((await sql(`SELECT 1 FROM applicant_events WHERE applicant_id = $1 AND kind = 'reapplied'`, [c.id])).length);
  assert.equal((await api("join.lost", { email: C.toUpperCase(), captchaToken: "ok" })).ok, true);
  assert.equal(await links(), before + 1);

  // Closing the page ends the session.
  const closed = await api("join.close", {}, { cookie: ck });
  assert.ok(closed.setCookies.some((x) => x.startsWith(`${JOIN}=;`)));
  assert.equal((await api("join.view", {}, { cookie: ck })).code, "applicant.session_expired");

  // Membership can withdraw someone too.
  assert.equal((await api("applicants.withdraw", { id: c.id }, { cookie: S.staff })).code, "request.invalid");
  assert.equal((await api("applicants.withdraw", { id: c.id, confirm: true }, { cookie: S.staff })).ok, true);
  assert.equal((await applicant(C)).status, "withdrawn");
  assert.equal((await api("applicants.resend", { id: c.id }, { cookie: S.staff })).code, "applicant.withdrawn");
});

/* ---------------------------------------------------------------- Connect, My forms, the morning digest */

test("a Connect account with the applicant's address takes over the application and its answers", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { person } = await tx((t) => applyIntranetPerson(t, { sub: "sub_fx_robin", email: A, name: "Robin Fictional", preferredName: "Robin", spillRoles: ["SPILL Student Supporter"], active: true, profileVersion: "fixture" }, { source: "fixture" }));
  const a = await applicant(A);
  assert.equal(a.person_id, person.id);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE applicant_id = $1 AND person_id = $2`, [a.id, person.id]))[0].n, 5);
  assert.ok((await sql(`SELECT 1 FROM applicant_events WHERE applicant_id = $1 AND kind = 'connect_linked'`, [a.id])).length);
  const row = (await api("applicants.list", {}, { cookie: S.staff })).applicants.find((x) => x.id === a.id);
  assert.deepEqual([row.connected, row.stage], [true, "practice"]);

  // Their forms are the same ones in Portal › My forms.
  const mine = await sessionFor(A);
  const list = await api("myforms.list", {}, { cookie: mine });
  assert.ok(list.forms.every((f) => f.done), JSON.stringify(list.forms));
  assert.equal((await api("myforms.form", { form: "topic_form" }, { cookie: mine })).form.answers.comfort.academic, COMFORT_OPTIONS[1]);
});

test("My forms: a trainee fills in a form in the portal; so does a coordinator who hasn't finished onboarding", async () => {
  const ck = await sessionFor(TRAINEE);
  const before = (await api("myforms.list", {}, { cookie: ck })).forms.find((f) => f.key === "topic_form");
  assert.equal(before.required, true);
  const r = await api("myforms.submit", { form: "topic_form", answers: { comfort: matrixOf("topic_form", COMFORT_OPTIONS[0]) } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await api("myforms.list", {}, { cookie: ck })).forms.find((f) => f.key === "topic_form").done, true);
  const pid = await personId(TRAINEE);
  assert.ok((await sql(`SELECT 1 FROM readiness_events WHERE person_id = $1 AND kind = 'topic_form' AND source_event_id LIKE 'spill:form:%'`, [pid])).length, "counted for that person");
  assert.equal((await api("myforms.form", { form: "application" }, { cookie: ck })).code, "not_found");
  // The owner, 10 October 2026: "Everyone should need to go through the process" — a coordinator who isn't an
  // activated Student Supporter has their own forms too (roles.mjs › onboarding).
  assert.ok(Array.isArray((await api("myforms.list", {}, { cookie: S.staff })).forms));
});

test("a Send repeated after its answer was lost keeps one response; its id is the sender's and that form's alone", async () => {
  const ck = await sessionFor(TRAINEE);
  const pid = await personId(TRAINEE);
  const count = async () => (await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE person_id = $1 AND form_key = 'topic_form'`, [pid]))[0].n;
  const answers = { comfort: matrixOf("topic_form", COMFORT_OPTIONS[2]) };
  const before = await count();
  // Refused answers leave the id free: the same id, with the answers put right, is a first Send.
  assert.equal((await api("myforms.submit", { form: "topic_form", answers: { comfort: {} }, commandId: "fictional-send-0001" }, { cookie: ck })).code, "form.invalid");
  const first = await api("myforms.submit", { form: "topic_form", answers, commandId: "fictional-send-0001" }, { cookie: ck });
  assert.equal(first.ok, true, JSON.stringify(first));
  const again = await api("myforms.submit", { form: "topic_form", answers, commandId: "fictional-send-0001" }, { cookie: ck });
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(again.status, "duplicate");
  assert.equal(again.ref, first.ref, "the first Send's answer");
  assert.equal(await count(), before + 1, "one response");
  assert.equal((await api("myforms.submit", { form: "topic_form", answers, commandId: "fictional-send-0002" }, { cookie: ck })).ok, true);
  assert.equal(await count(), before + 2, "a new id is a new Send");
  // Another person, another form, or an id that isn't one, is refused and saves nothing.
  // (An Active supporter stands in as the other person: a coordinator still in onboarding
  // is held at the WF-16 training lock before the id is even looked at.)
  assert.equal((await api("myforms.submit", { form: "topic_form", answers, commandId: "fictional-send-0001" }, { cookie: await sessionFor(SUPPORTER) })).code, "request.invalid");
  assert.equal((await api("myforms.submit", { form: "resource_form", answers: { experience: matrixOf("resource_form", EXPERIENCE_OPTIONS[0]) }, commandId: "fictional-send-0001" }, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("myforms.submit", { form: "topic_form", answers, commandId: "short" }, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("myforms.submit", { form: "topic_form", answers, commandId: { not: "an id" } }, { cookie: ck })).code, "request.invalid");
  assert.equal(await count(), before + 2);
  const kept = await sql(`SELECT kind, actor_id, result FROM command_results WHERE command_id = 'fictional-send-0001'`);
  assert.deepEqual([kept[0].kind, kept[0].actor_id, kept[0].result.owner, kept[0].result.form], ["form.submit", pid, `p:${pid}`, "topic_form"]);
  assert.ok(!JSON.stringify(kept[0].result).includes("@"), "no address kept with it");
});

test("uploads have a yearly ceiling per owner, counting files already attached to a response, on either path (security audit run 1)", async () => {
  const { OWNER_FILE_BYTES } = await import("../netlify/lib/domain/forms.mjs");
  const resp = (await sql(`SELECT id FROM form_responses WHERE applicant_id = $1 AND form_key = 'onboarding_form'`, [S.a]))[0].id;
  const pid = await personId(TRAINEE);
  // A year's worth already kept: attached, so the unsubmitted count doesn't see it.
  const filler = async (owner) => (await sql(
    `INSERT INTO form_files (applicant_id, person_id, form_key, question_id, name, mime, size, sha256, bytes, response_id)
     VALUES ($1, $2, 'onboarding_form', 'agreement', 'kept.pdf', 'application/pdf', $3, 'fx', '\\x00', $4) RETURNING id`,
    [owner.a || null, owner.p || null, OWNER_FILE_BYTES, owner.resp || null]))[0].id;
  const kept = [await filler({ a: S.a, resp }), await filler({ p: pid })];
  try {
    const full = await api("join.upload", { form: "onboarding_form", question: "rrr", name: "again.png", dataBase64: PNG }, { cookie: S.ck });
    assert.equal(full.code, "form.files_full", JSON.stringify(full));
    const mine = await api("myforms.upload", { form: "onboarding_form", question: "rrr", name: "again.png", dataBase64: PNG }, { cookie: await sessionFor(TRAINEE) });
    assert.equal(mine.code, "form.files_full", JSON.stringify(mine));
    // A file sent more than a year ago no longer counts.
    await sql(`UPDATE form_files SET created_at = NOW() - INTERVAL '366 days' WHERE id = ANY($1::uuid[])`, [kept]);
    const ok = await api("join.upload", { form: "onboarding_form", question: "rrr", name: "again.png", dataBase64: PNG }, { cookie: S.ck });
    assert.equal(ok.ok, true, JSON.stringify(ok));
    await sql(`DELETE FROM form_files WHERE id = $1`, [ok.file.id]);
  } finally {
    await sql(`DELETE FROM form_files WHERE id = ANY($1::uuid[])`, [kept]);
  }
});

test("the morning digest goes to Membership Coordinators once a day, from 9 a.m., only when something arrived", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { dailyDigest } = await import("../netlify/lib/domain/applicants.mjs");
  const at = (h) => { const d = new Date(); d.setUTCHours(h, 0, 0, 0); return d; };
  assert.deepEqual(await tx((t) => dailyDigest(t, at(12))), { skipped: "before 9" });
  const first = await tx((t) => dailyDigest(t, at(16)));
  assert.ok(first.sent >= 1, JSON.stringify(first));
  assert.equal((await tx((t) => dailyDigest(t, at(17)))).sent, 0, "once a day");
  const morgan = await personId(MEMBERSHIP);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'applications_digest' AND recipient_ref = $1`, [String(morgan)]))[0].n, 1);
});

/* ---------------------------------------------------------------- testing mode */

test("missing training: an email at once and a few reminders; choosing another session stands them down", async () => {
  const D = "fictional.applicant.four@wisc.edu";
  await setSettingRaw("applications.open", true);
  const ap = await apply({ answers: answers(D, { name: "Dakota Fictional" }), captchaToken: "ok" });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const ck = await joinCookie(lastLink(D));
  const a = await applicant(D);
  const staff = await sessionFor(MEMBERSHIP);
  const mk = await api("applicants.attendance", { ids: [a.id], value: "no_show" }, { cookie: staff });
  assert.equal(mk.changed, 1, JSON.stringify(mk));
  const missed = await queued(a.id, "training_missed");
  assert.equal(missed.length, 4, "one now, then up to three reminders");
  await drain();
  assert.equal(mailTo(D).filter((m) => m.subject === "We missed you at training").length, 1);
  assert.match(mailTo(D).pop().text, /\/join\/#t=/);

  const v = (await api("join.view", {}, { cookie: ck })).view;
  assert.deepEqual([v.applicant.attendance, v.canChangeSession], ["no_show", true]);
  assert.ok(v.sessions.some((e) => e.id === "fx-training-2"));
  const r = await api("join.session", { eventId: "fx-training-2" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const after = await applicant(D);
  assert.deepEqual([after.attendance, after.training_event_id], ["rsvp", "fx-training-2"]);
  const left = (await queued(a.id, "training_missed")).filter((m) => m.status !== "sent");
  assert.equal(left.length, 3);
  assert.ok(left.every((m) => m.status === "suppressed" && m.suppressed_reason === "chose another session"), JSON.stringify(left.map((m) => [m.status, m.suppressed_reason])));
  assert.ok((await sql(`SELECT 1 FROM applicant_events WHERE applicant_id = $1 AND kind = 'session_rebooked'`, [a.id])).length);
});

test("testing mode: applications open with the configured CAPTCHA key, fictional applicants load, and ending testing removes every test application", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  const testing = await import("../netlify/lib/testing.mjs");
  const apps = await import("../netlify/lib/domain/applicants.mjs");
  process.env.SPILL_TESTING_ALLOWED = "1";
  resetConfig();
  try {
    await setSettingRaw("applications.open", false);
    const actor = { personId: await personId(MEMBERSHIP) };
    await tx((t) => testing.setTesting(t, actor, true));
    const page = await (await get("/api/public/apply")).json();
    assert.deepEqual([page.open, page.testing, page.captchaSiteKey], [true, true, "test-site-key"]);
    const loaded = await tx((t) => testing.loadFictional(t, actor));
    assert.equal(loaded.applicants, 3);

    assert.equal((await apply({ answers: answers("fictional.tester@wisc.edu"), captchaToken: "fail" })).code, "captcha.failed");
    assert.equal((await apply({ answers: answers("fictional.tester@wisc.edu"), captchaToken: "XXXX.DUMMY.TOKEN.XXXX" })).ok, true);
    const t1 = await applicant("fictional.tester@wisc.edu");
    assert.equal(t1.is_test, true);
    // Applying with a real applicant's address while testing never touches the real application.
    assert.equal((await apply({ answers: answers(A), captchaToken: "XXXX.DUMMY.TOKEN.XXXX" })).ok, true);
    assert.equal((await queued(S.a, "applicant_link")).filter((m) => m.is_test).length, 0);

    const sent = outbox.length;
    await drain();
    assert.equal(outbox.length, sent, "nothing reaches a real mailbox while testing");
    const o = await api("applicants.overview", {}, { cookie: await sessionFor(MEMBERSHIP) });
    assert.equal(o.total, 4 + 3 + 3 + 3 + 1, "the real four, the fictional three, SC-29's three more exits, the three scenario applicants (SC-42's Lena, SC-43's Nadia, SC-51's Amara) and the test application");

    // A test applicant's page works only while testing mode is on.
    const link = await tx((t) => apps.createLink(t, t1.id));
    const ck = await joinCookie(link.token);
    assert.equal((await api("join.view", {}, { cookie: ck })).ok, true);
    await setSettingRaw("testing.enabled", false);
    assert.equal((await api("join.view", {}, { cookie: ck })).code, "applicant.session_expired");
    assert.equal((await api("join.exchange", { token: link.token })).code, "link.invalid");
    await setSettingRaw("testing.enabled", true);

    const off = await tx((t) => testing.setTesting(t, actor, false));
    assert.equal(off.cleared.applicants, 8, "the fictional three, SC-29's three more, SC-42's Lena and the test application — SC-43's Nadia and SC-51's Amara are removed by their own scenarios' switch-off clears, before this count is taken");
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE is_test`))[0].n, 0);
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE is_test`))[0].n, 0);
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM readiness_events WHERE source_event_id LIKE 'spill:test:%'`))[0].n, 0);
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_kind = 'applicant' AND is_test`))[0].n, 0);
    assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants`))[0].n, 4, "real applications stay");
    assert.equal((await (await get("/api/public/apply")).json()).open, false);
  } finally {
    delete process.env.SPILL_TESTING_ALLOWED;
    resetConfig();
  }
});
