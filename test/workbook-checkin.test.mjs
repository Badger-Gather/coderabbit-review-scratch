/* The workbook's Training Check-In (the owner, 23 October 2026: a check-in was recognised but no account was made). A
 * tick moves the invited application on exactly as Came does here; taking it back undoes only what the workbook did; the
 * same tick sent twice counts once; a check-in from an address with no application is flagged in Training on Record and
 * can be linked to the application it belongs to; check-ins sent before this are caught up. Fictional applicants only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, service, SERVICE } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows } from "../site/shared/application-import.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
/* The session stands 14 days ahead of the run, never behind it. SPILL marks an invited applicant
 * who has not checked in as missed once the session ended five days ago (the owner's ruling,
 * 11 October 2026; markMissedTraining in netlify/lib/domain/applicants.mjs), and that sweep runs
 * whenever Applicants opens. This fixture's first writing fixed the session at 16 November 2026;
 * from 21 November the sweep turned the still-RSVP'd applicant in the link test to no_show before
 * its last assertion. The product behaviour is the ruling; the fixture's fixed past date was the
 * fault, so the date is now derived from the run date in the workbook's own two formats. */
const sessionDay = new Date(Date.now() + 14 * 86400000);
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NOV = `${MONTHS_LONG[sessionDay.getMonth()]} ${sessionDay.getDate()}, ${sessionDay.getFullYear()} — 5:30–6:30 PM — Fictional Hall Room 1`;
const SESSION = `${MONTHS_SHORT[sessionDay.getMonth()]} ${sessionDay.getDate()}, ${sessionDay.getFullYear()} | 5:30–6:30 PM | Fictional Hall Room 1`;
let db, ck;

const HEAD = "Timestamp,Preferred First & Last Name,Pronouns,Wisc Email,Phone Number,RSVP to one Student Supporter Training";
async function invited(name, email) {
  const t = parseTable([HEAD, `10/1/2026 9:00:00,${name},they/them,${email},,"${NOV}"`].join("\r\n"));
  const rows = importRows(t, importColumns(t.headers));
  const p = await api("applicants.import.preview", { rows }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.equal((await api("applicants.import", { rows, hash: p.hash, reason: "Fictional import" }, { cookie: ck })).ok, true);
  const a = await applicant(email);
  assert.equal((await api("applicants.decide", { id: a.id, decision: "invite", notify: false }, { cookie: ck })).ok, true);
  return applicant(email);
}
const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE email = $1`, [email]))[0];
const kinds = async (id) => (await sql(`SELECT kind, status FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 ORDER BY created_at`, [String(id)]));
const events = async (id) => (await sql(`SELECT kind FROM applicant_events WHERE applicant_id = $1 ORDER BY at`, [id])).map((r) => r.kind);
const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
// What the workbook sends for a tick (Menu.gs › handleTrainingCheckInEdit_) or taking one back.
const checkIn = (email, at, value = true) => ({ sourceEventId: `membership:checkin:${email}:${at}`, kind: "training_attendance", email, occurredAt: at, value, detail: { session: SESSION } });
const send = async (...events) => {
  const r = await service("readiness.events", { events }, SERVICE.sync);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.results.map((x) => x.status);
};
const history = async () => (await api("applicants.training", {}, { cookie: ck })).history;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  ck = await sessionFor(MEMBERSHIP);
});
after(async () => { await db.close(); await closeAdmin(); });

test("a workbook tick marks an invited applicant as came and emails their forms; sent twice, it counts once", async () => {
  const a = await invited("Fictional Quinn Example", "fictional.quinn@wisc.edu");
  assert.equal(a.attendance, "rsvp");
  const at = minutesAgo(60);
  assert.deepEqual(await send(checkIn(a.email, at)), ["held_unlinked"]);
  let now = await applicant(a.email);
  assert.equal(now.attendance, "attended");
  assert.equal(new Date(now.attended_at).toISOString(), at, "timed as it was ticked");
  assert.ok((await events(a.id)).includes("attendance_attended_workbook"));
  assert.equal((await kinds(a.id)).filter((m) => m.kind === "forms_open").length, 1);
  const evs = await sql(`SELECT source_event_id FROM readiness_events WHERE lower(email) = $1 AND kind = 'training_attendance'`, [a.email]);
  assert.equal(evs.length, 1, JSON.stringify(evs));

  // The same tick again, stamped a few seconds later by the sheet scan: one tick.
  assert.deepEqual(await send(checkIn(a.email, new Date(Date.parse(at) + 40000).toISOString())), ["duplicate"]);
  assert.equal((await kinds(a.id)).filter((m) => m.kind === "forms_open").length, 1);
  const rows = (await history()).filter((x) => x.email === a.email);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].applicantId, rows[0].unmatched, rows[0].via], [a.id, false, "workbook"]);

  // Taken back, then ticked again, all within ten minutes: each counts.
  assert.deepEqual(await send(checkIn(a.email, minutesAgo(57), false)), ["held_unlinked"]);
  now = await applicant(a.email);
  assert.equal(now.attendance, "rsvp");
  assert.ok((await events(a.id)).includes("attendance_rsvp_workbook"));
  assert.ok((await kinds(a.id)).filter((m) => m.kind === "forms_open").every((m) => m.status === "suppressed"), "the forms email is called back");
  assert.deepEqual(await send(checkIn(a.email, minutesAgo(55))), ["held_unlinked"]);
  assert.equal((await applicant(a.email)).attendance, "attended");
});

test("taking a workbook tick back leaves what Membership marked here alone", async () => {
  const a = await invited("Fictional Reese Example", "fictional.reese@wisc.edu");
  assert.equal((await api("applicants.attendance", { ids: [a.id], value: "attended" }, { cookie: ck })).changed, 1);
  assert.deepEqual(await send(checkIn(a.email, minutesAgo(1), false)), ["held_unlinked"]);
  assert.equal((await applicant(a.email)).attendance, "attended");
  assert.equal((await events(a.id)).includes("attendance_rsvp_workbook"), false);
});

test("a check-in from an address with no application is flagged, and Membership can link it to the right one", async () => {
  const a = await invited("Fictional Casey Example", "fictional.casey.example@wisc.edu");
  const netid = "fxcexample2@wisc.edu";
  const at = minutesAgo(30);
  assert.deepEqual(await send(checkIn(netid, at)), ["held_unlinked"]);
  assert.equal((await applicant(a.email)).attendance, "rsvp", "nothing to go on yet");
  let row = (await history()).find((x) => x.email === netid);
  assert.deepEqual([row.unmatched, row.applicantId, row.attended], [true, null, true]);

  const sup = await sessionFor(SUPPORTER);
  assert.equal((await api("applicants.checkin.link", { eventId: row.id, applicantId: a.id }, { cookie: sup })).code, "perm.denied");
  const c = await api("applicants.checkin.candidates", { eventId: row.id }, { cookie: ck });
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.equal(c.checkIn.email, netid);
  assert.equal(c.checkIn.session, SESSION);
  assert.ok(c.applicants.some((x) => x.id === a.id));

  const r = await api("applicants.checkin.link", { eventId: row.id, applicantId: a.id }, { cookie: ck });
  assert.deepEqual([r.ok, r.linked, r.attended], [true, true, true], JSON.stringify(r));
  const now = await applicant(a.email);
  assert.equal(now.attendance, "attended");
  assert.equal(new Date(now.attended_at).toISOString(), at);
  const ev = await events(a.id);
  assert.ok(ev.includes("checkin_linked") && ev.includes("attendance_attended_workbook"), JSON.stringify(ev));
  assert.equal((await kinds(a.id)).filter((m) => m.kind === "forms_open").length, 1);
  assert.equal((await sql(`SELECT value FROM readiness_events WHERE lower(email) = $1 AND source_event_id LIKE 'spill:checkin:%'`, [a.email]))[0].value, true, "their training evidence");

  // One row, now under the application.
  const rows = (await history()).filter((x) => x.email === netid || x.email === a.email);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].email, rows[0].applicantId, rows[0].unmatched, rows[0].linked], [netid, a.id, false, true]);
  assert.equal((await api("applicants.checkin.link", { eventId: row.id, applicantId: a.id }, { cookie: ck })).code, "applicant.checkin_linked");
  assert.equal((await api("applicants.checkin.candidates", { eventId: row.id }, { cookie: ck })).code, "applicant.checkin_linked");

  // Not to an application for another program year, nor to a test one.
  const b = await invited("Fictional Devon Example", "fictional.devon.example@wisc.edu");
  assert.deepEqual(await send(checkIn("fxdexample3@wisc.edu", minutesAgo(20))), ["held_unlinked"]);
  row = (await history()).find((x) => x.email === "fxdexample3@wisc.edu");
  await sql(`INSERT INTO program_years (label, starts_at) VALUES ('2025-26', '2025-08-01T05:00:00Z') ON CONFLICT DO NOTHING`);
  await sql(`UPDATE applicants SET program_year = '2025-26' WHERE id = $1`, [b.id]);
  assert.equal((await api("applicants.checkin.link", { eventId: row.id, applicantId: b.id }, { cookie: ck })).code, "applicant.checkin_year");
  await sql(`UPDATE applicants SET program_year = $2, is_test = TRUE WHERE id = $1`, [b.id, a.program_year]);
  assert.equal((await api("applicants.checkin.link", { eventId: row.id, applicantId: b.id }, { cookie: ck })).code, "not_found");
  assert.equal((await applicant(b.email)).attendance, "rsvp");
});

test("Training on Record shows a check-in the workbook sent twice once", async () => {
  // As the workbook sent them before ingestEvents took in only one: two rows forty seconds apart.
  const email = "fictional.twice@wisc.edu";
  for (const [id, m] of [["a", 15], ["b", 14.4]]) {
    await sql(`INSERT INTO readiness_events (source_event_id, email, kind, value, occurred_at, detail, source) VALUES ($1, $2, 'training_attendance', TRUE, $3, '{}', 'workbook')`,
      [`membership:checkin:fx-twice-${id}`, email, minutesAgo(m)]);
  }
  const rows = (await history()).filter((x) => x.email === email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].unmatched, true);
});

test("check-ins the workbook sent before this are caught up when Applicants opens, unless Membership has marked them since", async () => {
  const a = await invited("Fictional Ellis Example", "fictional.ellis@wisc.edu");
  const b = await invited("Fictional Frankie Example", "fictional.frankie@wisc.edu");
  for (const x of [a, b]) {
    await sql(`INSERT INTO readiness_events (source_event_id, email, kind, value, occurred_at, detail, source) VALUES ($1, $2, 'training_attendance', TRUE, $3, '{}', 'workbook')`,
      [`membership:checkin:${x.email}:before`, x.email, minutesAgo(120)]);
  }
  // Membership marked Frankie as missed after the tick: that stands.
  assert.equal((await api("applicants.attendance", { ids: [b.id], value: "no_show" }, { cookie: ck })).changed, 1);
  assert.equal((await api("applicants.overview", {}, { cookie: ck })).ok, true);
  const now = await applicant(a.email);
  assert.equal(now.attendance, "attended");
  assert.ok((await events(a.id)).includes("attendance_attended_workbook"));
  assert.equal((await kinds(a.id)).filter((m) => m.kind === "forms_open").length, 1);
  assert.equal((await applicant(b.email)).attendance, "no_show");
  // Once only.
  assert.equal((await api("applicants.training", {}, { cookie: ck })).ok, true);
  assert.equal((await events(a.id)).filter((k) => k === "attendance_attended_workbook").length, 1);
});
