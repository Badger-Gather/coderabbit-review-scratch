/* One roster for both sites. The intranet says who someone is and which SPILL roles they hold; SPILL keeps
 * each Student Supporter's permanent ID (SSID) and sends it back with their status (contract §5), for the
 * intranet to show. A roster in the old onboarding tracker's shape (a Current Stage column) is read as it
 * is: Active rows keep the IDs they have, and every earlier stage is Onboarding without one. So are its
 * tabs as they download: titles above the header, dates as the sheet shows them, its own statuses.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";
import { parseTable, guessColumns, rosterRows } from "../site/shared/roster-file.mjs";

const KEY_ID = "same-roster-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const MEMBERSHIP = "morgan.lee@example.org";
const TECHNICAL = "casey.kim@example.org";

let db, fake, tx, TASKS;

before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } },
    ssoSecret: crypto.randomBytes(32).toString("hex"), clients: { "badger-spill": { redirect: "http://localhost:8888/api/auth/callback" } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ TASKS } = await import("../netlify/lib/domain/worker.mjs"));
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET"]) delete process.env[k];
});

// The tracker's columns, in its order. Only SSID, name, address and Current Stage are SPILL's to read.
const TRACKER = [
  "SSID,Preferred Name,Wisc Email,Normalized Training Session,Attended,RRR,Topic Form,Resource Form,Agreement,Onboarding Form,Practice Complete,Current Stage,Confirmation Email Sent?",
  "#4101,Fictional Ash,fictional.tracker.ash@wisc.edu,Fictional session,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,Active,TRUE",
  ",Fictional Bay,fictional.tracker.bay@wisc.edu,Fictional session,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,Ready to Activate,FALSE",
  ",Fictional Cy,fictional.tracker.cy@wisc.edu,Fictional session,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,FALSE,Practice Spill,FALSE",
  ",Fictional Di,fictional.tracker.di@wisc.edu,Fictional session,TRUE,FALSE,TRUE,FALSE,FALSE,FALSE,FALSE,Post-Training Requirements,FALSE",
  ",Fictional Ed,fictional.tracker.ed@wisc.edu,Fictional session,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,Training RSVP,FALSE",
  ",Fictional Fen,fictional.tracker.fen@wisc.edu,Fictional session,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,Somewhere else,FALSE",
].join("\n");
const short = (email) => email.split("@")[0].split(".").pop();

test("the old tracker's sheet: Current Stage is the status, Active rows keep their IDs, every earlier stage is Onboarding without one", async () => {
  const table = parseTable(TRACKER);
  const cols = guessColumns(table);
  assert.deepEqual([cols.ssid, cols.name, cols.email, cols.status, cols.stage], [0, 1, 2, null, 11], "Current Stage is read as the stage");
  const rows = rosterRows(table, cols);
  const cookie = await sessionFor(MEMBERSHIP);
  const p = await api("member.roster.preview", { rows }, { cookie });
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  const by = Object.fromEntries(p.rows.map((r) => [short(r.email), r]));
  assert.deepEqual([by.ash.status, by.ash.action], ["Active", "add"]);
  assert.ok(by.ash.notes.some((n) => n.code === "ssid_given" && n.ssid === "#4101"));
  for (const k of ["bay", "cy", "di", "ed"]) {
    assert.deepEqual([by[k].status, by[k].action, by[k].problems], ["Onboarding", "add", []], k);
    assert.ok(by[k].notes.some((n) => n.code === "from_stage" && n.stage === table.rows.find((r) => r.cells[2].includes(`.${k}@`)).cells[11]), k);
    assert.equal(by[k].notes.some((n) => n.code === "ssid_new"), false, `${k} gets no new ID`);
  }
  assert.deepEqual(by.fen.problems, ["status_invalid"], "a stage SPILL doesn't know is skipped, not guessed");
  assert.deepEqual([p.counts.newSsids, p.counts.active, p.counts.skip], [0, 1, 1]);

  const mail = Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
  const r = await api("member.roster.import", { rows, hash: p.hash, reason: "The fictional tracker's roster.", confirmed: true }, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.deepEqual([r.added, r.skipped, r.ssidsIssued], [5, 1, 0]);
  const ids = await sql(`SELECT p.email, s.ssid FROM supporters s JOIN people p ON p.id = s.person_id WHERE p.email LIKE 'fictional.tracker.%'`);
  assert.deepEqual(ids.map((x) => [short(x.email), x.ssid]), [["ash", "#4101"]], "only the Active row has an ID, the one it came with");
  const years = await sql(`SELECT p.email, y.annual_status FROM supporter_years y JOIN people p ON p.id = y.person_id WHERE p.email LIKE 'fictional.tracker.%' ORDER BY p.email`);
  assert.deepEqual(years.map((x) => [short(x.email), x.annual_status]),
    [["ash", "Active"], ["bay", "Onboarding"], ["cy", "Onboarding"], ["di", "Onboarding"], ["ed", "Onboarding"]]);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n), mail, "nobody is emailed");
});

// The tracker's Onboarding and Roster tabs as Google Sheets downloads them: five rows of titles and notes
// above the header, dates and times as the sheet shows them, and its own statuses.
const TITLES = [
  "STUDENT SUPPORTER TAB,,,,",
  '"Work left to right. Blue = input, gray = automatic.",,,,',
  "1. Find,2. Complete,3. Practice,4. Activate,",
  "Search name/email,Resolve missing steps,Send and confirm practice,Request one permanent SSID,",
  "BLUE = INPUT,GRAY = AUTOMATIC,YELLOW = ACTION,RED = FIX ERROR,GREEN = COMPLETE",
];
const ONBOARDING_TAB = [...TITLES,
  "Preferred Name,Wisc Email,Training Session,RSVP,Attended,Practice Sent At,Practice Complete?,Ready to Activate?,Activate Now,SSID,Start Date,Annual Status,Current Stage",
  'Fictional Gil,fictional.tab.gil@wisc.edu,Fictional session,TRUE,TRUE,"Sep 3, 2025 9:41 AM",TRUE,TRUE,TRUE,#4201,"Sep 5, 2025",Active,Active',
  'Fictional Hal,fictional.tab.hal@wisc.edu,Fictional session,TRUE,TRUE,"Sep 3, 2025 9:41 AM",FALSE,FALSE,FALSE,,,,Practice Spill',
  "Fictional Ivo,fictional.tab.ivo@wisc.edu,Fictional session,TRUE,FALSE,,FALSE,FALSE,FALSE,,,,Training RSVP",
  "Fictional Jun,fictional.tab.jun@wisc.edu,Fictional session,FALSE,FALSE,,FALSE,FALSE,FALSE,,,,",
].join("\n");
const ROSTER_TAB = [...TITLES,
  "SSID,Preferred Name,Wisc Email,Program Year,New/Returning,Annual Status,Availability,Start Date,Responses This Year,Last Response Date",
  '#4202,Fictional Kai,fictional.tab.kai@wisc.edu,2026-27,New,Active,Available,"Sep 2, 2025",3,"Oct 1, 2025"',
  '#4203,Fictional Lou,fictional.tab.lou@wisc.edu,2026-27,New,Paused,Available,"Sep 2, 2025",0,',
  '#4204,Fictional Max,fictional.tab.max@wisc.edu,2026-27,Returning,Renewal Pending,Temporarily Unavailable,"September 2, 2025",0,',
  "#4205,Fictional Ned,fictional.tab.ned@wisc.edu,2026-27,Returning,Former,Inactive,9/2/2025,0,",
  '#4206,Fictional Oz,fictional.tab.oz@wisc.edu,2026-27,New,Active,Available,"Sept 31, 2025",0,',
].join("\n");

test("the tracker's tabs as they download: titles above the header, its dates, Current Stage beside a blank status, its own statuses", async () => {
  const cookie = await sessionFor(MEMBERSHIP);
  // Onboarding: the header is found on row 6, and rows keep the sheet's numbers.
  const onb = parseTable(ONBOARDING_TAB);
  assert.equal(onb.headerLine, 6);
  assert.deepEqual(onb.rows.map((r) => r.line), [7, 8, 9, 10]);
  const oc = guessColumns(onb);
  assert.deepEqual([oc.name, oc.email, oc.ssid, oc.startDate, oc.status, oc.stage], [0, 1, 9, 10, 11, 12]);
  const op = await api("member.roster.preview", { rows: rosterRows(onb, oc) }, { cookie });
  assert.equal(op.ok, true, JSON.stringify(op).slice(0, 300));
  const ob = Object.fromEntries(op.rows.map((r) => [short(r.email), r]));
  assert.deepEqual([ob.gil.line, ob.gil.status, ob.gil.startDate, ob.gil.problems], [7, "Active", "2025-09-05", []]);
  assert.ok(ob.gil.notes.some((n) => n.code === "ssid_given" && n.ssid === "#4201"));
  // A blank Annual Status is not Active: the row's Current Stage says where they are.
  for (const [k, stage] of [["hal", "Practice Spill"], ["ivo", "Training RSVP"]]) {
    assert.deepEqual([ob[k].status, ob[k].problems], ["Onboarding", []], k);
    assert.ok(ob[k].notes.some((n) => n.code === "from_stage" && n.stage === stage), k);
  }
  assert.deepEqual([ob.jun.action, ob.jun.problems], ["skip", ["status_missing"]], "no status and no stage, in a roster that gives them, is not guessed");
  assert.deepEqual([op.counts.newSsids, op.counts.active], [0, 1]);

  // Roster: Paused and Former are Inactive, Renewal Pending is Renewal Required, and each keeps the ID it has.
  const ros = parseTable(ROSTER_TAB);
  assert.equal(ros.headerLine, 6);
  const rc = guessColumns(ros);
  assert.deepEqual([rc.ssid, rc.name, rc.email, rc.participation, rc.status, rc.availability, rc.startDate, rc.stage], [0, 1, 2, 4, 5, 6, 7, null]);
  const rows = rosterRows(ros, rc);
  const rp = await api("member.roster.preview", { rows }, { cookie });
  assert.equal(rp.ok, true, JSON.stringify(rp).slice(0, 300));
  const rb = Object.fromEntries(rp.rows.map((r) => [short(r.email), r]));
  assert.deepEqual([rb.kai.status, rb.kai.availability, rb.kai.startDate], ["Active", "Available", "2025-09-02"]);
  assert.deepEqual([rb.lou.status, rb.lou.availability, rb.lou.startDate], ["Inactive", "Unavailable", "2025-09-02"]);
  assert.ok(rb.lou.notes.some((n) => n.code === "old_status" && n.was === "Paused" && n.status === "Inactive"));
  assert.deepEqual([rb.max.status, rb.max.startDate], ["Renewal Required", "2025-09-02"]);
  assert.ok(rb.max.notes.some((n) => n.code === "old_status" && n.was === "Renewal Pending"));
  assert.deepEqual([rb.ned.status, rb.ned.availability], ["Inactive", "Unavailable"]);
  assert.deepEqual(rb.oz.problems, ["date_invalid"], "a day that doesn't exist is still refused");
  const r = await api("member.roster.import", { rows, hash: rp.hash, reason: "The fictional tracker's Roster tab.", confirmed: true }, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.deepEqual([r.added, r.skipped, r.ssidsIssued], [4, 1, 0]);
  const kept = await sql(`SELECT p.email, s.ssid, y.annual_status FROM people p JOIN supporters s ON s.person_id = p.id
    JOIN supporter_years y ON y.person_id = p.id WHERE p.email LIKE 'fictional.tab.%' ORDER BY s.ssid`);
  assert.deepEqual(kept.map((x) => [short(x.email), x.ssid, x.annual_status]),
    [["kai", "#4202", "Active"], ["lou", "#4203", "Inactive"], ["max", "#4204", "Renewal Required"], ["ned", "#4205", "Inactive"]], "each keeps the ID the tracker gave them");
});

test("the intranet links them by address, and the write-back sends each person's SSID with their status", async () => {
  // On the intranet they hold SPILL Student Supporter, so the account feed carries them to SPILL.
  for (const k of ["ash", "bay"]) {
    fake.state.addPerson({ sub: `sub_fx_tracker_${k}`, email: `fictional.tracker.${k}@wisc.edu`, name: `Fictional ${k}`, spillRoles: ["SPILL Student Supporter"] });
  }
  await tx((t) => TASKS.accounts(t));
  const linked = await sql(`SELECT email, intranet_subject, intranet_active FROM people WHERE email IN ('fictional.tracker.ash@wisc.edu', 'fictional.tracker.bay@wisc.edu') ORDER BY email`);
  assert.deepEqual(linked.map((x) => [x.intranet_subject, x.intranet_active]), [["sub_fx_tracker_ash", true], ["sub_fx_tracker_bay", true]]);
  await tx((t) => TASKS.readiness(t));
  const ash = fake.state.readiness.get("sub_fx_tracker_ash");
  assert.deepEqual([ash.status, ash.ssid], ["active", "#4101"]);
  const bay = fake.state.readiness.get("sub_fx_tracker_bay");
  assert.notEqual(bay.status, "active");
  assert.equal(bay.ssid, null, "no ID until SPILL activates them");
  // A coordinator who isn't also a supporter has no SPILL status for the intranet to show.
  assert.deepEqual([fake.state.readiness.get("sub_fx_jordan").status, fake.state.readiness.get("sub_fx_jordan").label], ["none", ""]);
});

test("Operations sends everyone's status and SSID again in one go; the operations roles may, a supporter may not", async () => {
  fake.state.readiness.clear();
  // The refusal example is a Student Supporter. (The Membership Coordinator stood here until
  // the sunset fold of 6 December 2026 gave that role the operations set, ops.sync included.)
  const refused = await api("ops.sync.run", { tasks: ["readiness:all"] }, { cookie: await sessionFor("alex.moreno@example.org") });
  assert.equal(refused.ok, false);
  assert.equal(fake.state.readiness.size, 0);
  const r = await api("ops.sync.run", { tasks: ["readiness:all"] }, { cookie: await sessionFor(TECHNICAL) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const linked = Number((await sql(`SELECT COUNT(*) AS n FROM people WHERE intranet_subject IS NOT NULL AND account_kind = 'intranet'`))[0].n);
  assert.deepEqual([r.results.readiness.queued, r.results.readiness.pushed], [linked, linked]);
  assert.equal(fake.state.readiness.get("sub_fx_tracker_ash").ssid, "#4101");
  assert.equal(fake.state.readiness.get("sub_fx_alex").ssid, "#9001", "a supporter activated long ago is sent too");
  const logged = await sql(`SELECT details FROM audit_log WHERE action = 'ops.sync_run' ORDER BY id DESC LIMIT 1`);
  assert.deepEqual(logged[0].details.tasks, ["readiness:all"]);
});
