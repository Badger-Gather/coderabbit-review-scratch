/* Suspending a Student Supporter (lib/domain/suspension.mjs; the owner, 11 October 2026: suspending someone's Student
 * Supporter account "will suspend their intranet account, or suspend their intranet account which suspends their spill
 * account"). Membership and Associate Directors suspend; access ends at once and the sync asks Connect
 * (the fake one, over real HTTP) to suspend the account too, and to lift only the suspension SPILL asked for. An account
 * switched off on Connect ends SPILL access the same way. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth";
const KEY_ID = "suspend-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const MC = "morgan.lee@example.org", AD = "priya.natarajan@example.org", RC = "jordan.rivera@example.org", SUPPORTER = "alex.moreno@example.org";
const KIT = { sub: "sub_fx_kit", email: "fictional.kit@wisc.edu", name: "Kit Fictional", preferredName: "Kit", spillRoles: ["SPILL Student Supporter"] };
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID"];

let db, fake, tx, TASKS, resetConfig, mc, kit;

before(async () => {
  const sso = crypto.randomBytes(32).toString("hex");
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } } });
  fake.state.addPerson({ ...KIT });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill" });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ TASKS } = await import("../netlify/lib/domain/worker.mjs"));
  ({ resetConfig } = await import("../netlify/lib/config.mjs"));
  resetConfig();
  // Kit comes in from Connect's feed: a real (intranet) account, the kind Connect is told about.
  await tx((t) => TASKS.accounts(t));
  kit = await personId(KIT.email);
  mc = await sessionFor(MC);
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  resetConfig();
});

const row = async (id) => (await sql(`SELECT * FROM people WHERE id = $1`, [id]))[0];
/* The accounts task skips a feed it pulled within the hour (the NC-3 freshness gate, a24fef39, 3 December 2026),
 * so a plain run here would pull nothing after the first: accounts runs manual, as a Sync Now press does. */
const run = (name) => tx((t) => (name === "accounts" ? TASKS[name](t, { manual: true }) : TASKS[name](t)));
const live = async (id) => Number((await sql(`SELECT COUNT(*)::int AS n FROM staff_sessions WHERE person_id = $1 AND revoked_at IS NULL`, [id]))[0].n);

async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { location: res.headers.get("location") || "", setCookies: res.headers.getSetCookie() };
}

/* Signing in to SPILL with Connect, as `subject`. */
async function signIn(subject) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const start = await go(`${SITE}/api/auth/login?next=/portal/`);
  const q = new URLSearchParams(new URL(start.location).hash.slice(1));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject,
    client: q.get("client"), redirect: q.get("redirect"), state: q.get("state"), challenge: q.get("challenge"), nonce: q.get("nonce") }) }).then((x) => x.json());
  if (!r.ok) return { connectRefused: true };
  return go(r.redirect, cookieValue(start.setCookies, AUTH));
}

test("only Membership and Associate Directors suspend, and only a Student Supporter", async () => {
  assert.equal((await row(kit)).account_kind, "intranet");
  for (const who of [SUPPORTER, RC]) {
    assert.equal((await api("member.suspend", { personId: kit }, { cookie: await sessionFor(who) })).code, "perm.denied", who);
  }
  assert.equal((await api("member.suspend", { personId: await personId(RC) }, { cookie: mc })).code, "member.suspend_not_supporter");
  assert.equal((await api("member.suspend", { personId: await personId("sam.okafor@example.org") }, { cookie: mc })).code,
    "member.suspend_not_supporter", "a coordinator who also supports is a director's decision on Connect");
  assert.equal((await api("member.suspend", { personId: await personId(MC) }, { cookie: mc })).code, "member.suspend_self");
  const page = await api("member.person", { personId: kit }, { cookie: mc });
  assert.deepEqual([page.suspension.suspended, page.suspension.suspendable], [false, true]);
  assert.equal((await api("member.person", { personId: await personId(RC) }, { cookie: mc })).suspension.suspendable, false);
});

test("suspending ends access at once: signed out, sign-in refused, not offered SPILLs, and Connect still on until the sync", async () => {
  const theirs = await sessionFor(KIT.email);
  assert.equal((await api("me", {}, { cookie: theirs })).ok, true);
  const r = await api("member.suspend", { personId: kit }, { cookie: await sessionFor(AD) });
  assert.equal(r.ok, true, JSON.stringify(r));

  const p = await row(kit);
  assert.deepEqual([!!p.suspended_at, p.intranet_active, p.connect_active], [true, false, true]);
  assert.equal(await live(kit), 0, "every session ended");
  // The one flag every access check reads (offers, Today, mail to them): see assignments.mjs › ineligibility.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM people WHERE id = $1 AND intranet_active AND NOT removed_from_spill`, [kit]))[0].n, 0);
  assert.notEqual((await api("me", {}, { cookie: theirs })).ok, true, "their open tab is signed out");
  const audit = await sql(`SELECT action FROM audit_log WHERE target_id = $1 AND action IN ('member.suspended', 'people.access_revoked')`, [kit]);
  assert.deepEqual(audit.map((a) => a.action).sort(), ["member.suspended", "people.access_revoked"]);

  // Connect still has them switched on (it hasn't been told yet): SPILL refuses the sign-in, and says why.
  assert.equal(fake.state.person(KIT.sub).active, true);
  const back = await signIn(KIT.sub);
  assert.match(back.location, /error=auth\.suspended/);
  assert.equal(await live(kit), 0);

  // Connect's feed saying "active" doesn't lift it.
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  await tx((t) => applyIntranetPerson(t, { ...KIT, active: true, profileVersion: "again" }, { source: "feed" }));
  assert.deepEqual([(await row(kit)).intranet_active, (await row(kit)).connect_active], [false, true]);

  // Suspending again changes nothing; the page says so, and that Connect hasn't recorded it.
  assert.equal((await api("member.suspend", { personId: kit }, { cookie: mc })).already, true);
  const page = await api("member.person", { personId: kit }, { cookie: mc });
  assert.deepEqual([page.suspension.suspended, page.suspension.by, page.suspension.connectWaiting, page.person.suspended], [true, "Priya Natarajan", true, true]);
});

test("an intranet that can't take it yet: the suspension holds on SPILL and Health shows the failure", async () => {
  process.env.INTRANET_SERVICE_SECRET = crypto.randomBytes(32).toString("hex");
  resetConfig();
  const { hourlySync } = await import("../netlify/lib/domain/worker.mjs");
  let out;
  try { out = await hourlySync(); }
  finally { process.env.INTRANET_SERVICE_SECRET = SECRET; resetConfig(); }
  assert.ok(out.suspensions.error, JSON.stringify(out.suspensions));
  assert.equal((await row(kit)).suspension_sent_at, null);
  const st = (await sql(`SELECT * FROM integration_status WHERE component = 'intranet.suspend'`))[0];
  assert.ok(st && st.last_error_at, "Health shows intranet.suspend failing");
  assert.equal((await api("member.person", { personId: kit }, { cookie: mc })).suspension.connectWaiting, true);
});

test("the sync asks Connect to suspend the account, and the feed brings it back switched off", async () => {
  fake.state.calls.length = 0;
  const { hourlySync } = await import("../netlify/lib/domain/worker.mjs");
  const out = await hourlySync();
  assert.deepEqual([out.suspensions.pushed, out.suspensions.recorded], [1, 1], JSON.stringify(out.suspensions));
  // The hourly sync itself skips a feed pulled within the hour (NC-3, above); the feed that is due brings it back.
  await run("accounts");
  assert.ok(fake.state.calls.indexOf("spillSuspendAccount") < fake.state.calls.indexOf("spillAccountFeed"), "suspensions go before the feed");
  assert.equal(fake.state.person(KIT.sub).active, false, "Connect switched the account off");
  assert.ok(fake.state.spillSuspended.has(KIT.sub), "marked as SPILL's");
  const p = await row(kit);
  assert.deepEqual([p.connect_active, p.intranet_active], [false, false], "the same run's feed brought it back");
  const page = await api("member.person", { personId: kit }, { cookie: mc });
  assert.deepEqual([page.suspension.connectWaiting, page.suspension.suspended], [false, true]);
  const st = (await sql(`SELECT * FROM integration_status WHERE component = 'intranet.suspend'`))[0];
  assert.ok(st.last_success_at && new Date(st.last_success_at) > new Date(st.last_error_at), "Health shows it recovered");
  assert.equal((await signIn(KIT.sub)).connectRefused, true, "Connect itself now refuses them");
  // Nothing more to send.
  assert.deepEqual(await run("suspensions"), { pushed: 0 });
});

test("restoring lifts SPILL's suspension; Connect lifts the one it holds for SPILL, and access returns", async () => {
  const r = await api("member.restore", { personId: kit }, { cookie: mc });
  assert.deepEqual([r.ok, r.restored, r.connectActive, r.connectLifting], [true, true, false, true]);
  let p = await row(kit);
  assert.deepEqual([p.suspended_at, p.intranet_active], [null, false], "off until Connect switches the account on again");
  assert.equal((await api("member.person", { personId: kit }, { cookie: mc })).suspension.lifting, true);

  const { hourlySync } = await import("../netlify/lib/domain/worker.mjs");
  const out = await hourlySync();
  assert.equal(out.suspensions.recorded, 1);
  await run("accounts");   // the due feed, as above: it is what brings the account back on SPILL
  assert.equal(fake.state.person(KIT.sub).active, true);
  p = await row(kit);
  assert.deepEqual([p.connect_active, p.intranet_active], [true, true]);
  const page = await api("member.person", { personId: kit }, { cookie: mc });
  assert.deepEqual([page.suspension.suspended, page.suspension.lifting, page.suspension.connectOff], [false, false, false]);
  assert.match((await signIn(KIT.sub)).location, /^\/portal\//, "they can sign in again");
});

test("Connect never lifts a suspension it holds for its own reasons; switched off there, SPILL access ends too", async () => {
  // Switched off on Connect by a director: the next feed ends SPILL access.
  const theirs = await sessionFor(KIT.email);
  fake.state.deactivate(KIT.sub);
  await run("accounts");
  let p = await row(kit);
  assert.deepEqual([p.connect_active, p.intranet_active, p.suspended_at], [false, false, null]);
  assert.equal(await live(kit), 0);
  assert.notEqual((await api("me", {}, { cookie: theirs })).ok, true);
  assert.equal((await api("member.person", { personId: kit }, { cookie: mc })).suspension.connectOff, true);

  // SPILL suspends and restores meanwhile: Connect's own switch-off stays.
  assert.equal((await api("member.suspend", { personId: kit }, { cookie: mc })).ok, true);
  await run("suspensions");
  assert.equal(fake.state.spillSuspended.has(KIT.sub), false, "already off: nothing of SPILL's to hold");
  // Connect answered "existing" (already off), which SPILL can't tell from holding it: the page says access returns once
  // Connect switches the account on, which is true either way.
  const r = await api("member.restore", { personId: kit }, { cookie: mc });
  assert.deepEqual([r.connectActive, r.connectLifting], [false, true]);
  await run("suspensions");
  await run("accounts");
  p = await row(kit);
  assert.deepEqual([p.connect_active, p.intranet_active], [false, false], "still off: the director's switch-off holds");
  fake.state.activate(KIT.sub);
  await run("accounts");
  assert.equal((await row(kit)).intranet_active, true, "and on when Connect switches it on");
});

test("a fictional (testing-mode) supporter is suspended on SPILL alone: nothing is sent to Connect for them", async () => {
  const fx = await personId(SUPPORTER);
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [fx]);
  assert.equal((await api("member.suspend", { personId: fx }, { cookie: mc })).ok, true);
  assert.equal((await row(fx)).intranet_active, false);
  const listed = (await api("member.pipeline", {}, { cookie: mc })).people.find((x) => x.personId === fx);
  assert.equal(listed.suspended, true, "Membership's list says so");
  fake.state.calls.length = 0;
  await run("suspensions");
  assert.equal(fake.state.calls.includes("spillSuspendAccount"), false);
  const r = await api("member.restore", { personId: fx }, { cookie: mc });
  assert.equal(r.ok, true);
  assert.equal((await row(fx)).intranet_active, true, "a fictional account has no Connect switch to wait for");
});
