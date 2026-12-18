/* The owner's requests of 11 October 2026 about applicants: the training session an imported application chose on
 * the old form (and those imported before it was read), every training on record in Training Check-In, everyone
 * with every form done invited by itself and quietly, no training email to someone whose training is already on
 * record, and correcting anything by hand. Fictional applicants only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, outbox } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows, parseRsvp } from "../site/shared/application-import.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const NOV = "November 16, 2027 — 5:30–6:30 PM — Fictional Hall Room 1";
let db, ck;

const HEAD = "Timestamp,Preferred First & Last Name,Pronouns,Wisc Email,Phone Number,RSVP to one Student Supporter Training";
const csv = (...lines) => [HEAD, ...lines].join("\r\n");
const rowsOf = (text) => { const t = parseTable(text); return importRows(t, importColumns(t.headers)); };
async function importCsv(text) {
  const rows = rowsOf(text);
  const p = await api("applicants.import.preview", { rows }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  const r = await api("applicants.import", { rows, hash: p.hash, reason: "Fictional import" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  return { preview: p, result: r };
}
const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE email = $1`, [email]))[0];
const kinds = async (id) => (await sql(`SELECT kind FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 ORDER BY created_at`, [String(id)])).map((r) => r.kind);
const events = async (id) => (await sql(`SELECT kind FROM applicant_events WHERE applicant_id = $1 ORDER BY at`, [id])).map((r) => r.kind);

async function evidence(email, list, { source = "workbook", detail = {} } = {}) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  const at = new Date(Date.now() - 3600000).toISOString();
  await tx((d) => ingestEvents(d, list.map((kind) => ({ sourceEventId: `fx:${email}:${kind}:${Date.now()}`, kind, email, occurredAt: at, value: true, detail })), { source }));
}

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("membership.new_requirements", { training: true, topic_form: true, resource_form: true, onboarding_form: true, rrr: true, agreement: true, practice: true });
  ck = await sessionFor(MEMBERSHIP);
});
after(async () => { await db.close(); await closeAdmin(); });

test("the old form's RSVP reads as a session: date, 24-hour times and the place", () => {
  assert.deepEqual(parseRsvp(NOV), { date: "2027-11-16", start: "17:30", end: "18:30", location: "Fictional Hall Room 1" });
  assert.deepEqual(parseRsvp("Thursday, December 3, 2026 - 11:00 AM - 1:00 PM"), { date: "2026-12-03", start: "11:00", end: "13:00", location: "" });
  assert.equal(parseRsvp("Tuesday session"), null);
  assert.equal(parseRsvp(""), null);
});

test("an imported application takes the session its RSVP named; one imported before that gets it when Applicants opens", async () => {
  const { preview, result } = await importCsv(csv(`10/1/2026 9:00:00,Fictional Cece Example,she/her,fictional.cece@wisc.edu,,"${NOV}"`));
  assert.match(preview.rows[0].session, /Nov|2027-11-16|16/);
  assert.equal(result.sessions, 1);
  let a = await applicant("fictional.cece@wisc.edu");
  assert.equal(a.training_event_id, "rsvp-2027-11-16-1730");
  assert.deepEqual([a.training_event.date, a.training_event.start, a.training_event.location], ["2027-11-16", "17:30", "Fictional Hall Room 1"]);

  // As it was before 11 October: the RSVP only in the import's history.
  await sql(`UPDATE applicants SET training_event_id = NULL, training_event = NULL WHERE id = $1`, [a.id]);
  assert.equal((await api("applicants.overview", {}, { cookie: ck })).ok, true);
  a = await applicant("fictional.cece@wisc.edu");
  assert.equal(a.training_event_id, "rsvp-2027-11-16-1730");
  assert.ok((await events(a.id)).includes("session_from_rsvp"));
  assert.deepEqual(await kinds(a.id), [], "nobody is emailed");
});

test("Training Check-In lists every session, past ones too, and every training on record", async () => {
  const r = await api("applicants.training", { session: "rsvp-2027-11-16-1730" }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.chosen, "rsvp-2027-11-16-1730");
  assert.ok(r.people.some((p) => p.email === "fictional.cece@wisc.edu"));
  const nov = r.sessions.find((s) => s.id === "rsvp-2027-11-16-1730");
  assert.equal(nov.past, new Date() > new Date("2027-11-17T00:00:00Z"));
  const upcoming = r.sessions.filter((s) => !s.past);
  assert.deepEqual(r.sessions.slice(0, upcoming.length).map((s) => s.past), upcoming.map(() => false), "upcoming first");
  // The seeded attendance (a workbook check-in) is in the record.
  assert.ok(Array.isArray(r.history));
  for (const h of r.history) assert.ok(["portal", "workbook", "roster", "override"].includes(h.via), h.via);
  assert.equal((await api("applicants.training", {}, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
});

test("everyone with every form done is invited by itself, quietly; training on record counts as attended", async () => {
  await importCsv(csv("10/2/2026 9:00:00,Fictional Done Already,they/them,fictional.done@wisc.edu,,"));
  let a = await applicant("fictional.done@wisc.edu");
  assert.equal(a.status, "applied");
  await evidence(a.email, ["topic_form", "resource_form", "onboarding_form", "rrr", "agreement", "training_attendance"]);
  const o = await api("applicants.overview", {}, { cookie: ck });
  assert.equal(o.ok, true);
  a = await applicant("fictional.done@wisc.edu");
  assert.deepEqual([a.status, a.attendance], ["invited", "attended"]);
  assert.ok((await events(a.id)).includes("auto_invited"));
  await drain();
  assert.deepEqual(await kinds(a.id), [], "no email: the owner chose quietly");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'applicants.auto_invite'`))[0].n >= 1, true);
});

test("no training email to someone whose training is already on record (a roster upload); their forms email still goes", async () => {
  await importCsv(csv("10/3/2026 9:00:00,Fictional Roster Return,he/him,fictional.returner@wisc.edu,,"));
  let a = await applicant("fictional.returner@wisc.edu");
  await evidence(a.email, ["training_attendance"], { source: "roster", detail: { grandfathered: true } });
  const r = await api("applicants.decide", { id: a.id, decision: "invite", notify: true }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.trainingOnRecord, true);
  a = await applicant("fictional.returner@wisc.edu");
  assert.deepEqual([a.status, a.attendance], ["invited", "attended"]);
  await drain();
  const sent = await kinds(a.id);
  for (const k of ["application_invited", "training_reminder", "training_missed"]) assert.equal(sent.includes(k), false, `${k} not sent`);
  assert.ok(sent.includes("forms_open"), JSON.stringify(sent));
  assert.ok((await events(a.id)).includes("training_on_record"));
});

test("training emails already queued stand down when a roster upload records the training before they go", async () => {
  await importCsv(csv(`10/5/2026 9:00:00,Fictional Later Roster,she/her,fictional.later@wisc.edu,,"${NOV}"`));
  const a = await applicant("fictional.later@wisc.edu");
  const r = await api("applicants.decide", { id: a.id, decision: "invite", notify: true }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.trainingOnRecord, false);
  const queued = await kinds(a.id);
  assert.ok(queued.includes("application_invited") && queued.includes("training_reminder"), JSON.stringify(queued));
  // Membership brings them back up to speed from the roster: their training is on record before anything is sent.
  await evidence(a.email, ["training_attendance"], { source: "roster", detail: { grandfathered: true } });
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 minute' WHERE recipient_ref = $1 AND status = 'queued'`, [String(a.id)]);
  const before1 = outbox.filter((m) => m.to === a.email).length;
  await drain();
  assert.equal(outbox.filter((m) => m.to === a.email).length, before1, "nothing about training reaches them");
  const rows = await sql(`SELECT kind, status, suppressed_reason FROM outbound_messages WHERE recipient_ref = $1 AND kind IN ('application_invited','training_reminder')`, [String(a.id)]);
  for (const m of rows) assert.deepEqual([m.kind, m.status, m.suppressed_reason], [m.kind, "suppressed", "training already recorded"]);
});

test("Membership corrects a misspelt name: the application's answer follows, what was sent is kept, nobody is emailed", async () => {
  await importCsv(csv("10/4/2026 9:00:00,Fictional Aplicant Typo,they/them,fictional.typo@wisc.edu,608-555-0199,"));
  const a = await applicant("fictional.typo@wisc.edu");
  assert.equal((await api("applicants.edit", { id: a.id, changes: { name: "X" } }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
  const r = await api("applicants.edit", { id: a.id, changes: { name: "Fictional Applicant Typo", pronouns: "they/them", sessionId: "rsvp-2027-11-16-1730",
    requirements: { rrr: true } } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.changed.sort(), ["name", "requirement.rrr", "training_event_id"].sort());
  const now = await applicant("fictional.typo@wisc.edu");
  assert.equal(now.name, "Fictional Applicant Typo");
  assert.equal(now.training_event_id, "rsvp-2027-11-16-1730");
  const resp = (await sql(`SELECT answers, original_answers, edited_by FROM form_responses WHERE applicant_id = $1 AND form_key = 'application'`, [a.id]))[0];
  assert.equal(resp.answers.name, "Fictional Applicant Typo");
  assert.equal(resp.original_answers.name, "Fictional Aplicant Typo", "what they first sent is kept");
  assert.ok(resp.edited_by);
  const detail = await api("applicants.detail", { id: a.id }, { cookie: ck });
  assert.equal(detail.applicant.done.rrr, true, "an onboarding requirement set by hand");
  assert.ok(detail.events.some((e) => e.kind === "edited" && e.details.fields.includes("name")));
  assert.ok(detail.allSessions.some((s) => s.id === "rsvp-2027-11-16-1730"));
  assert.equal((await api("applicants.edit", { id: a.id, changes: { sessionId: "no-such-session" } }, { cookie: ck })).code, "form.session");
  assert.equal((await api("applicants.edit", { id: a.id, changes: { email: "fictional.done@wisc.edu" } }, { cookie: ck })).code, "applicant.email_taken");
  await drain();
  assert.deepEqual(await kinds(a.id), []);
});

test("a written answer is corrected on the response; only written answers; the first answer is shown", async () => {
  const a = await applicant("fictional.typo@wisc.edu");
  const resp = (await sql(`SELECT id FROM form_responses WHERE applicant_id = $1 AND form_key = 'application'`, [a.id]))[0];
  assert.equal((await api("applicants.response.edit", { id: resp.id, answers: { eligibility: false } }, { cookie: ck })).code, "request.invalid");
  const r = await api("applicants.response.edit", { id: resp.id, answers: { pronouns: "she/they" } }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const seen = await api("applicants.response", { id: resp.id }, { cookie: ck });
  assert.equal(seen.response.answers.pronouns, "she/they");
  assert.equal(seen.response.original.name, "Fictional Aplicant Typo");
  assert.ok(seen.response.editedAt && seen.response.editedBy);
  assert.ok((await events(a.id)).includes("answers_corrected"));
  assert.equal((await applicant("fictional.typo@wisc.edu")).pronouns, "she/they", "the applicant's own record follows the corrected answer");
});

test("stagesFor answers exactly what stageFor does, for everyone", async () => {
  const { stageFor, stagesFor } = await import("../netlify/lib/domain/readiness.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const ids = (await sql(`SELECT id FROM people ORDER BY created_at`)).map((r) => r.id);
  await tx(async (d) => {
    const many = await stagesFor(d, ids);
    for (const id of ids) {
      const one = await stageFor(d, id);
      assert.deepEqual(many.get(id), one, id);
    }
  });
});
