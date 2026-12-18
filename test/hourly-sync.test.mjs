/* The Connect sync (netlify/functions/sync.mjs; once an hour when it was written, half-hourly by day since 20 October
 * 2026, its gate in quiet-path.test.mjs): with the scheduler off, SPILL takes in the
 * intranet's accounts, resources and training sessions and sends each person's status and SSID back. It
 * queues no mail, stands aside while the scheduler runs, and does nothing until the intranet connection is
 * configured. The function itself is called here, as Netlify would call it. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";

const KEY_ID = "hourly-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const TECHNICAL = "casey.kim@example.org";
const SWITCHES = ["SPILL_SCHEDULER_ENABLED", "SPILL_MAINTENANCE", "SPILL_HOURLY_SYNC"];

let db, fake, run, resetConfig, SYNC_TASKS;

before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } },
    ssoSecret: crypto.randomBytes(32).toString("hex"), clients: { "badger-spill": { redirect: "http://localhost:8888/api/auth/callback" } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
  for (const k of SWITCHES) delete process.env[k];
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ resetConfig } = await import("../netlify/lib/config.mjs"));
  ({ SYNC_TASKS } = await import("../netlify/lib/domain/worker.mjs"));
  ({ default: run } = await import("../netlify/functions/sync.mjs"));
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", ...SWITCHES]) delete process.env[k];
});

/* The deployment's switches, as Netlify's environment would set them. */
function switches(values) {
  for (const k of SWITCHES) delete process.env[k];
  Object.assign(process.env, values);
  resetConfig();
}

const mailCount = async () => Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
const health = async (component) => (await sql(`SELECT * FROM integration_status WHERE component = $1`, [component]))[0] || null;

test("with the scheduler off, the hourly run takes in accounts, resources and training, sends statuses back, and queues no mail", async () => {
  switches({});
  fake.state.addPerson({ sub: "sub_fx_hourly_new", email: "fictional.hourly.new@wisc.edu", name: "Fictional Hourly", spillRoles: ["SPILL Student Supporter"] });
  fake.state.calls.length = 0;
  const mail = await mailCount();
  const workerBefore = await health("worker");

  const res = await run();
  const out = await res.json();
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual(Object.keys(out.results), SYNC_TASKS, "the sync tasks only: no reminders, notices or Connect accounts");
  for (const k of SYNC_TASKS) assert.equal(out.results[k].error, undefined, `${k}: ${JSON.stringify(out.results[k])}`);
  for (const a of ["spillAccountFeed", "spillResourceExport", "spillTrainingEvents", "spillReadinessUpdate"]) assert.ok(fake.state.calls.includes(a), a);
  assert.equal(fake.state.calls.includes("spillApplicantAccount"), false, "Connect accounts, which email applicants, wait for the scheduler");

  const linked = await sql(`SELECT intranet_subject, intranet_active FROM people WHERE email = 'fictional.hourly.new@wisc.edu'`);
  assert.deepEqual(linked.map((p) => [p.intranet_subject, p.intranet_active]), [["sub_fx_hourly_new", true]], "a new member of the intranet reaches SPILL");
  assert.ok(fake.state.readiness.get("sub_fx_hourly_new"), "and their status goes back");
  assert.equal(fake.state.formsSummaries.get("sub_fx_hourly_new").access, "available", "own forms travel separately");
  assert.equal("formsSummary" in fake.state.readiness.get("sub_fx_hourly_new"), false, "not a public status field");
  assert.equal(await mailCount(), mail, "nothing queued to send");

  const sync = await health("sync");
  assert.ok(sync && sync.last_success_at, "Health shows the hourly sync");
  assert.deepEqual(await health("worker"), workerBefore, "and not the scheduled worker, which didn't run");
});

test("each hour it fetches accounts, resources and training again; one fetched minutes ago, from Operations, counts", async () => {
  switches({});
  let out = await (await run()).json();
  assert.deepEqual([out.results.resources.skipped, out.results.training.skipped], ["fresh enough", "fresh enough"]);
  assert.equal(out.results.accounts.skipped, "fresh enough", "the account feed sits under the same gate (NC-3): a drained feed is not fetched again inside the hour");

  await sql(`UPDATE integration_status SET last_attempt_at = NOW() - INTERVAL '61 minutes' WHERE component IN ('intranet.resources', 'intranet.training')`);
  await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '61 minutes' WHERE component = 'intranet.accounts'`);
  fake.state.calls.length = 0;
  out = await (await run()).json();
  assert.equal(out.results.resources.skipped, undefined, JSON.stringify(out.results.resources));
  assert.equal(out.results.training.skipped, undefined, JSON.stringify(out.results.training));
  assert.equal(out.results.accounts.skipped, undefined, JSON.stringify(out.results.accounts));
  assert.ok(fake.state.calls.includes("spillResourceExport") && fake.state.calls.includes("spillTrainingEvents"));
  assert.ok(fake.state.calls.includes("spillAccountFeed"), "an hour-old feed is fetched again");
});

test("a big change (a roster's worth of people) goes back in one run, not 200 an hour", async () => {
  switches({});
  // An hour has passed since the feed last drained, so the freshness gate (NC-3) lets it run:
  // the roster arrives in this run, and its readiness goes back in the same one.
  await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '61 minutes' WHERE component = 'intranet.accounts'`);
  for (let i = 0; i < 250; i++) {
    fake.state.addPerson({ sub: `sub_fx_hourly_${i}`, email: `fictional.hourly.${i}@wisc.edu`, name: `Fictional Hourly ${i}`, spillRoles: ["SPILL Student Supporter"] });
  }
  const out = await (await run()).json();
  assert.equal(out.results.readiness.error, undefined, JSON.stringify(out.results.readiness));
  assert.ok(out.results.readiness.pushed >= 250, JSON.stringify(out.results.readiness));
  assert.equal(out.results.readiness.more, false);
  for (const i of [0, 199, 200, 249]) assert.ok(fake.state.readiness.get(`sub_fx_hourly_${i}`), `person ${i}`);
});

test("accounts are kept a page at a time: a page that fails keeps the pages before it, and the next run goes on from there (security audit run 1)", async () => {
  switches({});
  // An hour has passed since the feed last drained, so the freshness gate (NC-3) lets it run.
  await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '61 minutes' WHERE component = 'intranet.accounts'`);
  const before = (await health("intranet.accounts")).cursor;
  for (let i = 0; i < 150; i++) {
    fake.state.addPerson({ sub: `sub_fx_backlog_${i}`, email: `fictional.backlog.${i}@wisc.edu`, name: `Fictional Backlog ${i}`, spillRoles: ["SPILL Student Supporter"] });
  }
  // A record with no subject, last in the feed: the second page fails on it.
  fake.state.addPerson({ sub: "", email: "fictional.backlog.nosubject@wisc.edu", name: "Fictional No Subject", spillRoles: ["SPILL Student Supporter"] });
  const known = async (sub) => (await sql(`SELECT 1 FROM people WHERE intranet_subject = $1`, [sub])).length === 1;

  const first = await (await run()).json();
  assert.match(String(first.results.accounts.error), /without subject/);
  assert.ok(await known("sub_fx_backlog_0") && await known("sub_fx_backlog_99"), "the first page is kept");
  assert.equal(await known("sub_fx_backlog_100"), false, "the page that failed is not");
  const kept = (await health("intranet.accounts")).cursor;
  assert.notEqual(kept, before);
  assert.ok(kept.endsWith("|p:sub_fx_backlog_99"), kept);

  fake.state.people.delete("");
  const second = await (await run()).json();
  assert.equal(second.results.accounts.skipped, undefined, "a run that ended with pages waiting is never fresh: the gate lets the next run go on at once");
  assert.equal(second.results.accounts.error, undefined, JSON.stringify(second.results.accounts));
  assert.equal(second.results.accounts.applied, 50, "from where the last run stopped");
  assert.ok(await known("sub_fx_backlog_149"));
});

test("it stands aside while the scheduler runs, in maintenance, and when switched off; Health shows the switch", async () => {
  const cookie = await sessionFor(TECHNICAL);
  for (const [values, said] of [[{ SPILL_SCHEDULER_ENABLED: "1" }, "the scheduler syncs"], [{ SPILL_MAINTENANCE: "1" }, "hourly sync off"],
    [{ SPILL_HOURLY_SYNC: "off" }, "hourly sync off"]]) {
    switches(values);
    fake.state.calls.length = 0;
    const before = await health("sync");
    assert.equal(await (await run()).text(), said, JSON.stringify(values));
    assert.deepEqual(fake.state.calls, [], "the intranet isn't asked anything");
    assert.deepEqual(await health("sync"), before);
  }
  let h = await api("ops.health", {}, { cookie });
  assert.equal(h.env.hourlySync, false);
  switches({});
  h = await api("ops.health", {}, { cookie });
  assert.equal(h.env.hourlySync, true, "on unless switched off");
});

/* Sync Now (Operations › Health; worker.mjs › syncNow), audited 20 October 2026 (the owner: "Audit the Sync all button in
 * health to be sure it is actually doing what it is suppose to be doing"). */
test("Sync Now with the scheduler off is the sync with Connect, now: resources and training whatever their age, and no mail", async () => {
  switches({});
  await run();   // resources and training fetched minutes ago
  fake.state.calls.length = 0;
  const mail = await mailCount();
  const [workerBefore, syncBefore] = [await health("worker"), await health("sync")];
  const r = await api("ops.sync.run", {}, { cookie: await sessionFor(TECHNICAL) });
  assert.ok(r.results, JSON.stringify(r));
  for (const k of SYNC_TASKS) assert.equal(r.results[k].error, undefined, `${k}: ${JSON.stringify(r.results[k])}`);
  assert.notEqual(r.results.resources.skipped, "fresh enough", "a press fetches resources again");
  assert.notEqual(r.results.training.skipped, "fresh enough", "and training sessions");
  assert.ok(fake.state.calls.includes("spillResourceExport") && fake.state.calls.includes("spillTrainingEvents"));
  for (const k of ["reminders", "notices", "claims", "held", "alerts", "connect", "applications", "housekeeping"]) {
    assert.deepEqual(r.results[k], { skipped: "scheduler off" }, `${k} waits for the scheduler`);
  }
  assert.equal(fake.state.calls.includes("spillApplicantAccount"), false, "no Connect accounts for applicants, which email them");
  assert.equal(await mailCount(), mail, "nothing queued to send");
  assert.deepEqual(await health("worker"), workerBefore, "Health's scheduled worker isn't marked as having run");
  assert.deepEqual(await health("sync"), syncBefore, "nor the half-hourly sync");
});

test("Sync Now with the scheduler on runs everything, and still doesn't stand in for the scheduler on Health", async () => {
  switches({ SPILL_SCHEDULER_ENABLED: "1" });
  try {
    const workerBefore = await health("worker");
    const r = await api("ops.sync.run", {}, { cookie: await sessionFor(TECHNICAL) });
    assert.ok(r.results, JSON.stringify(r));
    for (const k of ["reminders", "notices", "housekeeping", ...SYNC_TASKS]) assert.notEqual((r.results[k] || {}).skipped, "scheduler off", k);
    assert.equal(typeof r.results.housekeeping, "number", "housekeeping says how much it cleared");
    assert.deepEqual(await health("worker"), workerBefore, "a silent scheduler still raises its alert");
  } finally { switches({}); }
});

test("without the intranet's configuration it does nothing at all", async () => {
  const secret = process.env.INTRANET_SERVICE_SECRET;
  try {
    delete process.env.INTRANET_SERVICE_SECRET;
    switches({});
    fake.state.calls.length = 0;
    const before = await health("sync");
    const out = await (await run()).json();
    assert.deepEqual(out.results, { skipped: "intranet not configured" });
    assert.deepEqual(fake.state.calls, []);
    assert.deepEqual(await health("sync"), before, "not even a health entry");
  } finally {
    process.env.INTRANET_SERVICE_SECRET = secret;
    resetConfig();
  }
});
