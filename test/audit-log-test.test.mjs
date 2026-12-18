/* The Activity Log marks test activity (the owner, 6 December 2026): an entry written while
 * Development Mode is on, by a test account or a fictional person, about a test record, or
 * by a testing / test-account / practice action is recorded with is_test set (migration 097,
 * netlify/lib/audit.mjs), and the ops.audit read derives the same answer for entries written
 * before the flag existed — from the actor, the record named, and the Development Mode
 * history in settings_history. Real entries carry no marker. Fictional data only. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, setSettingRaw, personId, cookieValue } from "./helpers.mjs";

let db, master, casey, fixtureActor, testActor, testApplicant, realApplicant, testCase, realCase;

before(async () => {
  db = await freshDatabase();
  Object.assign(process.env, { SPILL_MASTER_ADMINS: "fictional.auditlog@example.org" });
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  const { seedFictionalApplicants } = await import("../ops/fixtures.mjs");
  await (await import("../netlify/lib/db.mjs")).tx((d) => seedFictionalApplicants(d));
  await seedMasterAccount("fictional.auditlog@example.org", "fictional-auditlog-start");
  const r = await api("auth.master", { user: "fictional.auditlog@example.org", password: "fictional-auditlog-start" });
  assert.equal(r.ok, true);
  master = cookieValue(r.setCookies, "__Host-spill_staff");
  casey = await personId("casey.kim@example.org");
  fixtureActor = (await sql(`INSERT INTO people (email, name, account_kind) VALUES ('fictional.fixture@example.org', 'Fictional Fixture', 'fixture') RETURNING id`))[0].id;
  testActor = (await sql(`INSERT INTO people (email, name, account_kind) VALUES ('fictional.testacct@example.org', 'Fictional Test Account', 'test') RETURNING id`))[0].id;
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  testCase = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test) VALUES ('SP-TEST-0202', $1, 'awaiting_screening', NOW(), 'test-fixture', TRUE) RETURNING id`, [year]))[0].id;
  realCase = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test) VALUES ('SP-REAL-0202', $1, 'awaiting_screening', NOW(), 'test-fixture', FALSE) RETURNING id`, [year]))[0].id;
  testApplicant = (await sql(`SELECT id FROM applicants WHERE is_test LIMIT 1`))[0].id;
  const shape = (await sql(`SELECT program_year, training_event_id, training_event FROM applicants LIMIT 1`))[0];
  realApplicant = (await sql(
    `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, is_test, created_at, updated_at)
     VALUES ('FX-REAL-1', $1, 'fictional.real-applicant@example.org', 'Fictional Real Applicant', '', 'applied', $2, $3, 'rsvp', FALSE, NOW(), NOW()) RETURNING id`,
    [shape.program_year, shape.training_event_id, JSON.stringify(shape.training_event)]))[0].id;
});
after(async () => { await db?.close(); await closeAdmin(); });

async function write(action, extra = {}) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { audit } = await import("../netlify/lib/audit.mjs");
  await tx((d) => audit(d, { action, ...extra }));
  return (await sql(`SELECT is_test FROM audit_log WHERE action = $1 ORDER BY id DESC LIMIT 1`, [action]))[0].is_test;
}

async function logRow(action) {
  const r = await api("ops.audit", { page: 1 }, { cookie: master });
  assert.equal(r.ok, true);
  const row = (r.rows || []).find((x) => x.action === action);
  assert.ok(row, `the log read returns ${action}`);
  return row;
}

test("a plain entry with Development Mode off is recorded and read unmarked", async () => {
  assert.equal(await write("mark.real", { actorId: casey, targetType: "person", targetId: casey }), false);
  assert.equal((await logRow("mark.real")).is_test, false);
});

test("an entry written while Development Mode is on is recorded as test", async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    assert.equal(await write("mark.devmode", { actorId: casey }), true);
    assert.equal((await logRow("mark.devmode")).is_test, true);
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("practice and testing actions are recorded as test with Development Mode off", async () => {
  assert.equal(await write("practice.send", { actorId: casey, targetType: "case", targetId: "" }), true);
  assert.equal(await write("testing.on", { actorId: casey, targetType: "setting", targetId: "testing.enabled" }), true);
});

test("an entry by a fictional person is recorded as test", async () => {
  assert.equal(await write("mark.fixtureactor", { actorId: fixtureActor }), true);
  assert.equal((await logRow("mark.fixtureactor")).is_test, true);
});

test("an entry about a test record is recorded as test; about a real record, not", async () => {
  assert.equal(await write("mark.testtarget", { actorId: casey, targetType: "applicant", targetId: testApplicant }), true);
  assert.equal(await write("mark.realtarget", { actorId: casey, targetType: "applicant", targetId: realApplicant }), false);
  assert.equal((await logRow("mark.testtarget")).is_test, true);
  assert.equal((await logRow("mark.realtarget")).is_test, false);
});

test("a test account, a test-account action, a fictional person target and test SPILL targets are recorded as test", async () => {
  assert.equal(await write("mark.testactor", { actorId: testActor }), true);
  assert.equal(await write("test_account.activated", { actorId: casey, targetType: "test_account", targetId: "1" }), true);
  assert.equal(await write("mark.fixturetarget", { actorId: casey, targetType: "person", targetId: fixtureActor }), true);
  assert.equal(await write("mark.testcase.id", { actorId: casey, targetType: "case", targetId: testCase }), true);
  assert.equal(await write("mark.testcase.spill", { actorId: casey, targetType: "case", targetId: "SP-TEST-0202" }), true);
  assert.equal(await write("mark.realcase", { actorId: casey, targetType: "case", targetId: realCase }), false);
  assert.equal((await logRow("mark.testcase.spill")).is_test, true);
  assert.equal((await logRow("mark.realcase")).is_test, false);
});

test("entries written before the flag existed are marked by the read, from the same evidence", async () => {
  // Rows as the log held them before migration 097: no recorded flag (is_test stays FALSE).
  await sql(`INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES ($1, 'mark.legacy.actor', '', '')`, [fixtureActor]);
  await sql(`INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES ($1, 'mark.legacy.target', 'applicant', $2)`, [casey, String(testApplicant)]);
  await sql(`INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES ($1, 'mark.legacy.real', 'person', $2)`, [casey, String(casey)]);
  // A Development Mode period three hours ago, ended an hour ago (settings_history is where
  // every toggle is kept); one entry inside it, one after it ended.
  await sql(`INSERT INTO settings_history (key, value, version, updated_at) VALUES ('testing.enabled', 'true', 9001, NOW() - INTERVAL '3 hours')`);
  await sql(`INSERT INTO audit_log (actor_id, action, at) VALUES ($1, 'mark.legacy.devmode', NOW() - INTERVAL '2 hours')`, [casey]);
  await sql(`INSERT INTO settings_history (key, value, version, updated_at) VALUES ('testing.enabled', 'false', 9002, NOW() - INTERVAL '1 hour')`);
  await sql(`INSERT INTO audit_log (actor_id, action, at) VALUES ($1, 'mark.legacy.after', NOW() - INTERVAL '30 minutes')`, [casey]);
  for (const [action, expected] of [["mark.legacy.actor", true], ["mark.legacy.target", true], ["mark.legacy.devmode", true], ["mark.legacy.after", false], ["mark.legacy.real", false]]) {
    const recorded = (await sql(`SELECT is_test FROM audit_log WHERE action = $1`, [action]))[0].is_test;
    assert.equal(recorded, false, `${action} carries no recorded flag`);
    assert.equal((await logRow(action)).is_test, expected, `${action} reads as ${expected ? "test" : "real"}`);
  }
});
