/* Automatic error reports (netlify/lib/error-reports.mjs): a server error (the E9xx class)
 * leaves a report holding only generated facts; identical errors fold into one group with a
 * count; the count and the day's new kinds are capped, the overflow folding into one row; a
 * concern error is recorded under its number alone; and once a morning the waiting groups go
 * to Operations as one email each — none on a quiet day, and kinds that arrive after the day's
 * summary wait for the next day. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { RC, newCase } from "./flow.mjs";
import { newIncidentCode } from "../netlify/lib/refcode.mjs";
import {
  isServerErrorNumber, recordErrorReport, resolveTestOrigin, pendingErrorGroups, errorDigest, digestLine,
  OCCURRENCE_CAP, INCIDENTS_KEPT, DAY_GROUP_CAP,
} from "../netlify/lib/error-reports.mjs";

let db, rc;
before(async () => {
  /* The deployment gate for Development Mode, so its branch of the origin check can be
   * exercised; the mode itself stays off except where a test switches it on. */
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  await loadApp();
  await seed();
  rc = await sessionFor(RC);
  await setSettingRaw("mail.morning_hour", 0);
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);
const record = (spec) => inTx((t) => recordErrorReport(t, spec));
const groups = () => inTx((t) => pendingErrorGroups(t));
const wipe = () => sql(`DELETE FROM error_reports`);
const A = { number: 900, code: "server.error", action: "coord.case", roleClass: "staff" };

test("only the E9xx class is a server error worth reporting", async () => {
  assert.equal(isServerErrorNumber(900), true);
  assert.equal(isServerErrorNumber(999), true);
  assert.equal(isServerErrorNumber(899), false);
  assert.equal(isServerErrorNumber(514), false, "maintenance is a deliberate state, not a fault");
  assert.equal(isServerErrorNumber(709), false);
  assert.equal(await record({ number: 514, code: "maintenance", action: "coord.case", roleClass: "staff" }), null);
  assert.equal((await groups()).length, 0);
});

test("a report holds only generated facts, in their stored shapes", async () => {
  const incident = newIncidentCode();
  await record({ ...A, incident });
  const rows = await sql(`SELECT * FROM error_reports`);
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.deepEqual(Object.keys(r).sort(),
    ["action", "capped", "code", "first_seen", "id", "incidents", "is_test", "last_seen", "number", "occurrences", "reported_at", "role_class"],
    "no person, no address, no message, nothing anyone typed has a column");
  assert.equal(r.number, 900);
  assert.equal(r.code, "server.error");
  assert.equal(r.action, "coord.case");
  assert.equal(r.role_class, "staff");
  assert.equal(r.occurrences, 1);
  assert.deepEqual(r.incidents, [incident]);
  /* Shapes that are not the registry's or the action table's are dropped, never stored. */
  await record({ number: 900, code: "Bad Code!", action: "not an action", roleClass: "superuser", incident: "not-a-code" });
  const odd = (await sql(`SELECT * FROM error_reports WHERE code = '' AND action = ''`))[0];
  assert.ok(odd, "the misshapen report still lands, with its fields emptied");
  assert.equal(odd.role_class, "public");
  assert.deepEqual(odd.incidents, [], "a code that fails the incident check is not kept");
});

test("identical errors fold into one group: a count, and the newest references", async () => {
  await wipe();
  const codes = [];
  for (let i = 0; i < INCIDENTS_KEPT + 3; i++) {
    const c = newIncidentCode();
    codes.push(c);
    await record({ ...A, incident: c });
  }
  await record({ ...A, action: "ops.health", incident: newIncidentCode() });
  const gs = await groups();
  assert.equal(gs.length, 2, "one group per kind, not one row per error");
  const g = gs.find((x) => x.action === "coord.case");
  assert.equal(g.occurrences, INCIDENTS_KEPT + 3);
  assert.deepEqual(g.incidents, codes.slice(-INCIDENTS_KEPT), "only the most recent references are kept, in order");
  assert.ok(new Date(g.last_seen) >= new Date(g.first_seen));
});

test("the count stops at the cap and the group says so", async () => {
  await wipe();
  for (let i = 0; i < OCCURRENCE_CAP + 5; i++) await record({ ...A, incident: newIncidentCode() });
  const [g] = await groups();
  assert.equal(g.occurrences, OCCURRENCE_CAP);
  assert.equal(g.capped, true);
  assert.match(digestLine(g), /200\+ times/);
});

test("a day opens only so many kinds; further kinds fold into one overflow row", async () => {
  await wipe();
  const openedToday = (await sql(`SELECT COUNT(*)::int AS n FROM error_reports WHERE number <> 0`))[0].n;
  const room = DAY_GROUP_CAP - openedToday;
  assert.ok(room > 4, `room to test with (${room})`);
  for (let i = 0; i < room + 4; i++) {
    await record({ number: 900, code: "server.error", action: `fictional.kind${i}`, roleClass: "public", incident: newIncidentCode() });
  }
  const gs = await groups();
  const kinds = gs.filter((g) => g.number !== 0);
  const overflow = gs.filter((g) => g.number === 0);
  assert.equal(kinds.length, DAY_GROUP_CAP, "the day's kinds stop at the cap");
  assert.equal(overflow.length, 1, "one overflow row, however many kinds fold into it");
  assert.equal(overflow[0].occurrences, 4);
  assert.match(digestLine(overflow[0]), /Other server errors/);
});

test("a concern error is recorded under its number alone", async () => {
  await wipe();
  await record({ number: 900, code: "concern.fictional", action: "concern.read", roleClass: "staff", incident: newIncidentCode() });
  const [g] = await groups();
  assert.equal(g.number, 900);
  assert.equal(g.code, "", "no pathway code");
  assert.equal(g.action, "", "no pathway action");
  assert.equal(g.role_class, "", "no role class");
  assert.ok(!digestLine(g).includes("concern"), "the summary line names nothing about the pathway");
});

test("the summary line names the kind, the count, the times and the references", async () => {
  const g = { number: 900, code: "server.error", action: "coord.case", role_class: "staff", occurrences: 3, capped: false,
    first_seen: new Date("2026-12-06T08:41:00Z"), last_seen: new Date("2026-12-06T09:14:00Z"), incidents: ["DFKJ-5VWP"] };
  const line = digestLine(g);
  assert.match(line, /E900 · server\.error/);
  assert.match(line, /action coord\.case, signed in as staff/);
  assert.match(line, /3 times/);
  assert.match(line, /References: DFKJ-5VWP\./);
});

test("the morning summary: one email per Operations person, groups stamped, quiet days silent", async () => {
  await wipe();
  const codes = [newIncidentCode(), newIncidentCode(), newIncidentCode()];
  for (const c of codes) await record({ ...A, incident: c });
  await record({ number: 900, code: "server.error", action: "intake.submit", roleClass: "public", incident: newIncidentCode() });
  const r = await inTx((t) => errorDigest(t, new Date()));
  assert.ok(r.sent >= 1, JSON.stringify(r));
  assert.equal(r.kinds, 2);
  const mail = await sql(`SELECT * FROM outbound_messages WHERE kind = 'error_digest'`);
  assert.ok(mail.length >= 1, "Operations is emailed");
  assert.equal(new Set(mail.map((m) => m.recipient_ref)).size, mail.length, "one email per person");
  for (const m of mail) {
    const vars = m.render_spec.vars;
    assert.equal(vars.error_count, "4", "every occurrence since the last summary");
    assert.match(vars.error_lines, /E900 · server\.error/);
    assert.match(vars.error_lines, /action coord\.case, signed in as staff: 3 times/);
    assert.match(vars.error_lines, /action intake\.submit, not signed in: 1 time,/);
    assert.ok(vars.error_lines.includes(codes[2]), "the most recent reference is on the line");
    assert.ok(!vars.error_lines.includes("caseId"), "nothing anyone typed stands in the summary");
  }
  assert.equal((await groups()).length, 0, "the groups are stamped reported");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM error_reports WHERE reported_at IS NOT NULL`))[0].n, 2);
  /* A quiet run sends nothing. */
  const again = await inTx((t) => errorDigest(t, new Date()));
  assert.deepEqual(again, { sent: 0 });
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'error_digest'`))[0].n, mail.length);
});

test("kinds that arrive after the day's summary wait for the next day", async () => {
  await record({ number: 900, code: "server.error", action: "mail.claim", roleClass: "public", incident: newIncidentCode() });
  const held = await inTx((t) => errorDigest(t, new Date()));
  assert.equal(held.sent, 0, "the day's one email has already gone (the dedupe key holds the day)");
  assert.equal(held.waiting, 1);
  assert.equal((await groups()).length, 1, "the kind is not stamped reported");
  const before = (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'error_digest'`))[0].n;
  const next = await inTx((t) => errorDigest(t, new Date(Date.now() + 24 * 3600 * 1000)));
  assert.ok(next.sent >= 1, JSON.stringify(next));
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'error_digest'`))[0].n > before);
  assert.equal((await groups()).length, 0);
});

test("before the morning hour, no summary is sent", async () => {
  await wipe();
  await record({ ...A, incident: newIncidentCode() });
  await setSettingRaw("mail.morning_hour", 9);
  try {
    /* 09:00 UTC is 03:00 in Madison in December — before the 9 o'clock morning hour. */
    const r = await inTx((t) => errorDigest(t, new Date("2026-12-06T09:00:00Z")));
    assert.ok(r.skipped, JSON.stringify(r));
    assert.equal((await groups()).length, 1, "the kind waits for the morning");
  } finally {
    await setSettingRaw("mail.morning_hour", 0);
  }
});

test("test and real occurrences of the same kind never share a row, and the test line is marked", async () => {
  await wipe();
  await record({ ...A, incident: newIncidentCode() });
  await record({ ...A, incident: newIncidentCode() });
  for (let i = 0; i < 3; i++) await record({ ...A, test: true, incident: newIncidentCode() });
  const gs = await groups();
  assert.equal(gs.length, 2, "one row for real use, one for test activity");
  const real = gs.find((g) => !g.is_test), testG = gs.find((g) => g.is_test);
  assert.equal(real.occurrences, 2);
  assert.equal(testG.occurrences, 3);
  assert.ok(gs.indexOf(real) < gs.indexOf(testG), "real kinds are listed before test kinds");
  assert.ok(!digestLine(real).startsWith("- Test — "), "the real line carries no test mark");
  assert.ok(digestLine(testG).startsWith("- Test — E900 · server.error"), "the test line is marked Test");
});

test("the test origin is read from the record's own marks", async () => {
  const resolve = (hint) => inTx((t) => resolveTestOrigin(t, hint));
  assert.equal(await resolve({ action: "practice.send" }), true, "a practice action works on fictional material");
  assert.equal(await resolve({ action: "testing.load" }), true, "a testing action is Development Mode's own tooling");
  assert.equal(await resolve({ direct: true }), true, "a test applicant's session row says so itself");
  const rcRow = (await sql(`SELECT id, account_kind FROM people WHERE email = $1`, [RC]))[0];
  assert.equal(await resolve({ action: "coord.case", personId: rcRow.id }), false, "an ordinary staff member on an ordinary action is real");
  try {
    await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [rcRow.id]);
    assert.equal(await resolve({ personId: rcRow.id }), true, "a fictional (fixture) account is test activity");
    await sql(`UPDATE people SET account_kind = 'test' WHERE id = $1`, [rcRow.id]);
    assert.equal(await resolve({ personId: rcRow.id }), true, "a test account is test activity");
  } finally {
    await sql(`UPDATE people SET account_kind = $1 WHERE id = $2`, [rcRow.account_kind, rcRow.id]);
  }
  const { caseId } = await newCase();
  assert.equal(await resolve({ caseId }), false, "an ordinary SPILL is real");
  await sql(`UPDATE cases SET is_test = TRUE WHERE id = $1`, [caseId]);
  try {
    assert.equal(await resolve({ caseId }), true, "a test SPILL's recipient session is test activity");
  } finally {
    await sql(`UPDATE cases SET is_test = FALSE WHERE id = $1`, [caseId]);
  }
  await setSettingRaw("testing.enabled", true);
  try {
    assert.equal(await resolve({ action: "coord.case" }), true, "while Development Mode is on, everything is test activity");
  } finally {
    await setSettingRaw("testing.enabled", false);
  }
});

test("the summary carries test kinds marked, after the real kinds", async () => {
  await wipe();
  await record({ number: 900, code: "server.error", action: "coord.case", roleClass: "staff", incident: newIncidentCode() });
  await record({ number: 900, code: "server.error", action: "practice.send", roleClass: "staff", test: true, incident: newIncidentCode() });
  /* A later day's run, so the day's dedupe key (held by the earlier tests) does not stand in. */
  const r = await inTx((t) => errorDigest(t, new Date(Date.now() + 48 * 3600 * 1000)));
  assert.ok(r.sent >= 1, JSON.stringify(r));
  const mail = await sql(`SELECT * FROM outbound_messages WHERE kind = 'error_digest' AND render_spec->'vars'->>'error_lines' LIKE '%practice.send%'`);
  assert.equal(mail.length >= 1, true, "the summary carrying the test kind was queued");
  const lines = mail[0].render_spec.vars.error_lines;
  const realAt = lines.indexOf("action coord.case");
  const testAt = lines.indexOf("- Test — E900");
  assert.ok(realAt >= 0 && testAt > realAt, `real first, test marked after:\n${lines}`);
  assert.match(lines, /- Test — E900 · server\.error — action practice\.send/);
});

test("the worker carries the summary as a task", async () => {
  const { TASKS } = await import("../netlify/lib/domain/worker.mjs");
  assert.equal(typeof TASKS.errorReports, "function");
});

test("a real server error on the API leaves a report with its reference", async () => {
  const res = await api("coord.case", { caseId: "fictional-bad-id" }, { cookie: rc });
  assert.equal(res.code, "server.error", JSON.stringify(res));
  const incident = res.reference.split("·")[1].trim();
  let rows = [];
  for (let i = 0; i < 40 && !rows.length; i++) {
    rows = await sql(`SELECT * FROM error_reports WHERE number = 900 AND action = 'coord.case' AND reported_at IS NULL`);
    if (!rows.length) await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(rows.length, 1, "the error was recorded after the answer");
  assert.equal(rows[0].role_class, "staff", "the class of person who met it");
  assert.equal(rows[0].is_test, false, "an ordinary coordinator on an ordinary case is real use");
  assert.ok(rows[0].incidents.includes(incident), `the group's references hold this request's code (${incident})`);
});
