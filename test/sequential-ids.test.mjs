/* Sequential display numbers (Nicholas's notes 2 and 3, 17 November 2026; the scheme approved by
 * his vote the same day): every applicant and every email carries a number in the SPILL-ID style —
 * AP-0001…, OM-0001… — assigned in creation order. The number is the ID people see (behind a
 * checkbox in the portal) and cite; the random IDs stay underneath, still working wherever they
 * are load-bearing. Records that predate the numbering are numbered by the migration, oldest
 * first. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor } from "./helpers.mjs";

let db;
const TECH = "taylor.brooks@example.org";
const MEMBERSHIP = "morgan.lee@example.org";
const A1 = "fictional.seq.one@wisc.edu";
const A2 = "fictional.seq.two@wisc.edu";
const A3 = "fictional.seq.three@wisc.edu";
const S = {};
const num = (display) => Number(display.slice(3));

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);
});
after(async () => { await db.close(); await closeAdmin(); });

const apply = (email, name) => api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name, pronouns: "they/them", email, phone: "608-555-0100",
  graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });

test("new applicants and their emails are numbered in creation order, beside the random IDs", async () => {
  assert.equal((await apply(A1, "Seq One Fictional")).ok, true);
  assert.equal((await apply(A2, "Seq Two Fictional")).ok, true);
  const [a1] = await sql(`SELECT * FROM applicants WHERE email = $1`, [A1]);
  const [a2] = await sql(`SELECT * FROM applicants WHERE email = $1`, [A2]);
  S.a1 = a1; S.a2 = a2;
  for (const a of [a1, a2]) {
    assert.match(a.ref, /^AP-[0-9A-HJKMNP-TV-Z]{8}$/, "the random ref is unchanged");
    assert.match(a.display_id, /^AP-\d{4}$/, "the number is AP- plus a zero-padded sequence");
    assert.notEqual(a.display_id, a.ref);
  }
  assert.equal(num(a2.display_id), num(a1.display_id) + 1, "the second applicant takes the next number");

  const invite = async (a) => (await sql(
    `SELECT id, display_id FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = 'application_invited'`, [a.id]))[0];
  const e1 = await invite(a1), e2 = await invite(a2);
  S.e1 = e1;
  for (const e of [e1, e2]) {
    assert.match(e.id, /^OM-[0-9A-HJKMNP-TV-Z]{10}$/, "the email's own ID is unchanged");
    assert.match(e.display_id, /^OM-\d{4}$/);
  }
  assert.ok(num(e2.display_id) > num(e1.display_id), "the later email takes the higher number");
  const all = await sql(`SELECT display_id FROM outbound_messages`);
  assert.ok(all.every((r) => r.display_id), "every email in the database carries a number");
  assert.equal(new Set(all.map((r) => r.display_id)).size, all.length, "no number is given twice");
});

test("the queue carries the numbers, and Operations finds an email by its number", async () => {
  const ck = await sessionFor(TECH);
  for (const typed of [S.e1.display_id, S.e1.display_id.toLowerCase(), S.e1.display_id.slice(3)]) {
    const r = await api("ops.queue", { id: typed }, { cookie: ck });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.messages.map((m) => m.id), [S.e1.id], typed);
    assert.equal(r.messages[0].display_id, S.e1.display_id, "the row carries the email's number");
    assert.equal(r.messages[0].applicant_display_id, S.a1.display_id, "the row carries the applicant's number");
    assert.equal(r.messages[0].applicant_name, "Seq One Fictional", "the row names the applicant, so the link can");
  }
  assert.deepEqual((await api("ops.queue", { id: "OM-9999" }, { cookie: ck })).messages, [], "an unused number finds nothing");
  // The random ID keeps finding the email too.
  const byRandom = await api("ops.queue", { id: S.e1.id }, { cookie: ck });
  assert.deepEqual(byRandom.messages.map((m) => m.id), [S.e1.id]);
});

test("an applicant is found by their number in the list search and the portal search", async () => {
  const ck = await sessionFor(MEMBERSHIP);
  const list = await api("applicants.list", { q: S.a2.display_id }, { cookie: ck });
  assert.equal(list.ok, true, JSON.stringify(list));
  assert.ok(JSON.stringify(list).includes(A2), "the list search matches the number");
  const found = await api("portal.search", { q: S.a2.display_id }, { cookie: ck });
  assert.equal(found.ok, true, JSON.stringify(found));
  const person = (found.people || []).find((p) => p.kind === "applicant" && p.id === S.a2.id);
  assert.ok(person, "the portal search finds the applicant by their number");
  assert.equal(person.ref, S.a2.display_id, "the search result shows the number, not the random ref");
});

test("records that predate the numbering are numbered oldest first when the migration runs", async () => {
  // Simulate the world before migration 047: no numbers anywhere, sequences at the start.
  await sql(`UPDATE applicants SET display_id = NULL`);
  await sql(`UPDATE outbound_messages SET display_id = NULL`);
  await sql(`UPDATE id_sequences SET next_value = 1 WHERE name IN ('applicant', 'outbound')`);
  // Run this build's migration file itself, the way ops/migrate.mjs applies it. (The whole
  // migrate() run is not repeatable end to end — an older migration adds a column without
  // IF NOT EXISTS — so the file is applied directly, twice: the second run must change nothing.)
  const { readFileSync } = await import("node:fs");
  const migrationSql = readFileSync(new URL("../netlify/database/migrations/047_sequential_display_ids/migration.sql", import.meta.url), "utf8");
  const runMigration = async () => { if (db.adapter.exec) return db.adapter.exec(migrationSql); return db.adapter.query(migrationSql); };
  await runMigration();

  const apps = await sql(`SELECT display_id FROM applicants ORDER BY created_at, id`);
  assert.ok(apps.length >= 2 && apps.every((r) => /^AP-\d{4}$/.test(r.display_id)), "every applicant is numbered");
  assert.deepEqual(apps.map((r) => num(r.display_id)), apps.map((_, i) => i + 1), "applicants are numbered 1..N in creation order");
  const mail = await sql(`SELECT display_id FROM outbound_messages ORDER BY created_at, id`);
  assert.ok(mail.length >= 2 && mail.every((r) => /^OM-\d{4}$/.test(r.display_id)), "every email is numbered");
  assert.deepEqual(mail.map((r) => num(r.display_id)), mail.map((_, i) => i + 1), "emails are numbered 1..N in creation order");
  const before = await sql(`SELECT id, display_id FROM applicants ORDER BY id`);
  await runMigration();
  assert.deepEqual(await sql(`SELECT id, display_id FROM applicants ORDER BY id`), before, "running the migration again renumbers nobody");
  const seq = await sql(`SELECT name, next_value FROM id_sequences WHERE name IN ('applicant', 'outbound') ORDER BY name`);
  assert.deepEqual(seq.map((r) => [r.name, Number(r.next_value)]), [["applicant", apps.length + 1], ["outbound", mail.length + 1]],
    "each sequence is left pointing past the highest number given out");

  // And the next new applicant continues from there, not over the top of anyone.
  assert.equal((await apply(A3, "Seq Three Fictional")).ok, true);
  const [a3] = await sql(`SELECT display_id FROM applicants WHERE email = $1`, [A3]);
  assert.equal(num(a3.display_id), apps.length + 1);
});

/* Test SPILLs and their own sequence (owner ruling, 8 December 2026; migration 099): a test case
 * is numbered SPILL-TEST-0001… from a sequence of its own, so it can never read as a real
 * submission, and recording one does not move the real SPILL counter. Existing cases keep the
 * numbers they already hold — nothing here renumbers anyone. */

test("migration 099 adds the test sequence, and running it again changes nothing", async () => {
  // Simulate the world before migration 099: no test sequence row at all.
  await sql(`DELETE FROM id_sequences WHERE name = 'spill_test'`);
  const { readFileSync } = await import("node:fs");
  const migrationSql = readFileSync(new URL("../netlify/database/migrations/099_test_spill_id_sequence/migration.sql", import.meta.url), "utf8");
  const runMigration = async () => { if (db.adapter.exec) return db.adapter.exec(migrationSql); return db.adapter.query(migrationSql); };
  await runMigration();
  const read = async () => (await sql(`SELECT format, next_value FROM id_sequences WHERE name = 'spill_test'`)).map((r) => [r.format, Number(r.next_value)]);
  assert.deepEqual(await read(), [["SPILL-TEST-{0000}", 1]], "the migration creates the test sequence at its start");
  await runMigration();
  assert.deepEqual(await read(), [["SPILL-TEST-{0000}", 1]], "a second run neither duplicates nor rewinds it");
});

test("a test SPILL takes a SPILL-TEST number, and the real SPILL counter does not move", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const { newAssignmentId } = await import("../netlify/lib/ids.mjs");
  const seq = async (name) => Number((await sql(`SELECT next_value FROM id_sequences WHERE name = $1`, [name]))[0].next_value);
  const testNum = (id) => Number(id.slice("SPILL-TEST-".length));

  const realBefore = await seq("spill");
  const t1 = await tx((t) => recordIntake(t, { address: "fictional.test.seq@wisc.edu", message: "A fictional test SPILL for the sequence checks, written out at a plain length.", nonce: null, isTest: true }));
  assert.match(t1.spillId, /^SPILL-TEST-\d{4}$/, "a test intake is numbered from the test sequence");
  assert.equal(await seq("spill"), realBefore, "a test intake does not advance the real SPILL counter");
  const t2 = await tx((t) => recordIntake(t, { address: "fictional.test.seq@wisc.edu", message: "A second fictional test SPILL for the sequence checks.", nonce: null, isTest: true }));
  assert.match(t2.spillId, /^SPILL-TEST-\d{4}$/);
  assert.equal(testNum(t2.spillId), testNum(t1.spillId) + 1, "the next test intake takes the next test number");
  const [t1row] = await sql(`SELECT is_test FROM cases WHERE spill_id = $1`, [t1.spillId]);
  assert.equal(t1row.is_test, true, "the SPILL-TEST number stands on a case marked as a test case");

  // A real intake still takes the real sequence, at the number the counter was already pointing to.
  const r1 = await tx((t) => recordIntake(t, { address: "fictional.real.seq@wisc.edu", message: "A fictional real SPILL for the sequence checks, written out at a plain length.", nonce: null, isTest: false }));
  assert.match(r1.spillId, /^SPILL-\d{4}$/, "a real intake keeps the real format");
  assert.equal(Number(r1.spillId.slice("SPILL-".length)), realBefore, "the real number is the one the real counter held before the test intakes");

  // Assignment IDs derive from the SPILL ID by suffix, so a test case's offers carry the test mark too.
  assert.equal(await tx((t) => newAssignmentId(t, t1.spillId, "Initial", 1)), `${t1.spillId}-1`);
});
