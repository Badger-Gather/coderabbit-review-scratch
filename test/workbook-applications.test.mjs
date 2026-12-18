/* Applications in the Administration workbook's Applications tab (the owner, 23 October 2026: "Why is it still saying no
 * application"). Workbook Sync 13.5.0 sends each row's answers with its `application` evidence, and SPILL makes the
 * application exactly as Import does when it has none for that address this program year; the evidence keeps none of the
 * answers; sending it again makes nothing new; a row Import would skip is skipped. Fictional applicants only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, service, SERVICE, wiscAlias, personId } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows } from "../site/shared/application-import.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const AT = "2026-10-01T14:00:00.000Z";
const NOV = "November 16, 2026 — 5:30–6:30 PM — Fictional Hall Room 1";
let db, ck;

// What Workbook Sync sends for an Applications row (Readiness.gs › formEvents_): before 13.5.0 without `row`.
function applicationRow(n, email, { name = "Fictional Rowan Example", at = AT, answers = true } = {}) {
  const ev = { sourceEventId: `admin:form:Applications:row:${n}:${at}`, kind: "application", email, occurredAt: at, value: true, detail: {} };
  if (answers) {
    ev.detail.row = {
      Timestamp: at, "Preferred First & Last Name": name, Pronouns: "they/them", "Wisc Email": email, "Phone Number": "",
      "Anticipated Graduation Semester": "Spring 2028", "Why do you want to be a Student Supporter?": "Fictional answer about listening well.",
      "RSVP to one Student Supporter Training": NOV, "Eligibility: I am a current student": "Yes",
      "Membership notes": "Fictional note that stays in the workbook",
    };
  }
  return ev;
}
const checkIn = (email, at) => ({ sourceEventId: `membership:checkin:${email}:${at}`, kind: "training_attendance", email, occurredAt: at, value: true, detail: { session: "Nov 16" } });
const send = async (...events) => {
  const r = await service("readiness.events", { events }, SERVICE.sync);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
};
const applicants = (email) => sql(`SELECT * FROM applicants WHERE lower(email) = $1 ORDER BY created_at`, [email]);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  ck = await sessionFor(MEMBERSHIP);
});
after(async () => { await db.close(); await closeAdmin(); });

test("an application only the workbook had becomes one here, as Import makes it; its evidence keeps no answers; sent again, nothing new", async () => {
  const email = "fictional.rowan@wisc.edu";
  // As 13.4.0 sent it, with their check-in: evidence and nothing else, and the check-in flagged.
  const old = applicationRow(5, email, { answers: false });
  await send(old, checkIn(email, "2026-10-20T22:40:00.000Z"));
  assert.equal((await applicants(email)).length, 0);
  let row = (await api("applicants.training", {}, { cookie: ck })).history.find((x) => x.email === email);
  assert.equal(row.unmatched, true);

  // 13.5.0's first sync reads every row again, now with the answers.
  const r = await send(applicationRow(5, email));
  assert.deepEqual([r.results[0].status, r.applications], ["duplicate", 1]);
  const [a] = await applicants(email);
  assert.deepEqual([a.name, a.pronouns, a.status, a.is_test, new Date(a.created_at).toISOString()], ["Fictional Rowan Example", "they/them", "applied", false, AT]);
  assert.equal(a.training_event.date, "2026-11-16", "the session their RSVP named");
  const ev = (await sql(`SELECT kind, details FROM applicant_events WHERE applicant_id = $1`, [a.id])).find((e) => e.kind === "imported");
  assert.equal(ev.details.via, "workbook");

  const d = await api("applicants.detail", { id: a.id }, { cookie: ck });
  assert.equal(d.ok, true, JSON.stringify(d));
  const app = d.responses.find((x) => x.form_key === "application");
  assert.ok(app, "their application answers show on their page");
  const answers = (await sql(`SELECT answers FROM form_responses WHERE applicant_id = $1 AND form_key = 'application'`, [a.id]))[0].answers;
  assert.equal(answers.why, "Fictional answer about listening well.");
  assert.equal(answers.eligibility, true);
  assert.ok(!JSON.stringify(answers).includes("Fictional note"), "a column the application doesn't have is not kept");
  const stored = await sql(`SELECT detail FROM readiness_events WHERE lower(email) = $1 AND kind = 'application' AND source = 'workbook'`, [email]);
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].detail, {}, "the evidence keeps none of the answers");

  // No one is emailed; the check-in now belongs to the application.
  assert.equal((await sql(`SELECT count(*)::int AS n FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1`, [String(a.id)]))[0].n, 0);
  row = (await api("applicants.training", {}, { cookie: ck })).history.find((x) => x.email === email);
  assert.deepEqual([row.unmatched, row.applicantId], [false, a.id]);

  // The daily rescan sends it again: nothing new.
  assert.equal((await send(applicationRow(5, email))).applications, 0);
  assert.equal((await applicants(email)).length, 1);
});

test("a new row is made with the rest of its batch; one from before this program year, an address or a name Import would skip, and an address that has applied are left alone", async () => {
  // Applied through Import already, with another name.
  const head = "Timestamp,Preferred First & Last Name,Pronouns,Wisc Email";
  const t = parseTable([head, "10/1/2026 9:00:00,Fictional Sky Example,she/her,fictional.sky@wisc.edu"].join("\r\n"));
  const rows = importRows(t, importColumns(t.headers));
  const p = await api("applicants.import.preview", { rows }, { cookie: ck });
  assert.equal((await api("applicants.import", { rows, hash: p.hash, reason: "Fictional import" }, { cookie: ck })).added, 1);

  // Applied under a Connect account's other address.
  const alias = await wiscAlias(SUPPORTER);
  const [held] = await applicants("fictional.sky@wisc.edu");
  const other = await sql(`INSERT INTO applicants (ref, program_year, email, name, status) VALUES ('AP-FXALIAS1', $1, 'fictional.alex.other@wisc.edu', 'Fictional Alex Moreno', 'applied') RETURNING id`, [held.program_year]);
  await sql(`UPDATE applicants SET person_id = $2 WHERE id = $1`, [other[0].id, await personId(SUPPORTER)]);

  const r = await send(
    applicationRow(7, "fictional.sky@wisc.edu", { name: "Someone Else Entirely" }),
    applicationRow(8, alias, { name: "Fictional Alex Moreno" }),
    applicationRow(9, "fictional.spring@wisc.edu", { at: "2026-04-01T14:00:00.000Z" }),
    applicationRow(10, "fictional.outside@example.com"),
    applicationRow(11, "fictional.noname@wisc.edu", { name: "" }),
    applicationRow(12, "fictional.jordan@wisc.edu", { name: "Fictional Jordan Example" }),
  );
  assert.equal(r.applications, 1, JSON.stringify(r));
  assert.equal((await applicants("fictional.jordan@wisc.edu")).length, 1);
  assert.equal((await applicants("fictional.sky@wisc.edu"))[0].name, "Fictional Sky Example", "what is here stays as it is");
  for (const e of [alias, "fictional.spring@wisc.edu", "fictional.outside@example.com", "fictional.noname@wisc.edu"]) {
    assert.equal((await applicants(e)).length, 0, e);
  }
});
