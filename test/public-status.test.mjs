/* The public status page's answer (GET /api/status, lib/domain/public-status.mjs): five broad parts, each working,
 * paused, partly working or down, worked out from what SPILL already watches, and nothing else: no counts, no error
 * text, no alert names. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, get, setSettingRaw, drain } from "./helpers.mjs";

let db;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

async function setEnv(vars) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) delete process.env[k]; else process.env[k] = v; }
  (await import("../netlify/lib/config.mjs")).resetConfig();
}
async function status() {
  const res = await get("/api/status");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("netlify-cdn-cache-control") || "", /s-maxage=60/, "the CDN answers repeats for a minute");
  const body = await res.json();
  return { body, states: Object.fromEntries(body.parts.map((p) => [p.id, p.state])) };
}

test("everything working: five parts, an overall line and when it was checked, and nothing more", async () => {
  await drain();
  const { body, states } = await status();
  assert.deepEqual(Object.keys(body).sort(), ["checkedAt", "ok", "overall", "parts"]);
  assert.deepEqual(body.parts.map((p) => p.id), ["website", "spill", "responses", "email", "portal"]);
  for (const p of body.parts) assert.deepEqual(Object.keys(p).sort(), ["id", "state"]);
  assert.deepEqual(states, { website: "operational", spill: "operational", responses: "operational", email: "operational", portal: "operational" });
  assert.equal(body.overall, "operational");
  assert.ok(Math.abs(Date.parse(body.checkedAt) - Date.now()) < 60000);
});

test("a form the program has closed or paused, and email that isn't live, show as paused, and don't count against the whole", async () => {
  await setSettingRaw("intake.break", true);
  await setSettingRaw("mail.mode", "paused");
  try {
    const { body, states } = await status();
    assert.equal(states.spill, "paused");
    assert.equal(states.email, "paused");
    assert.equal(body.overall, "operational");
  } finally {
    await setSettingRaw("intake.break", false);
    await setSettingRaw("mail.mode", "live");
  }
});

test("a problem shows on its part only, in broad words: email delayed, the form refusing, the intranet's sync failing", async () => {
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const morgan = (await sql(`SELECT id FROM people WHERE email = 'morgan.lee@example.org'`))[0].id;
  const q = await tx((t) => enqueue(t, { kind: "applications_digest", dedupeKey: "fictional:status:late", recipient: { kind: "person", ref: morgan }, vars: {} }));
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '2 hours' WHERE id = $1`, [q.id]);
  let { body, states } = await status();
  assert.equal(states.email, "degraded");
  assert.equal(states.spill, "operational");
  assert.equal(body.overall, "degraded");
  assert.ok(!JSON.stringify(body).includes("mail."), "no alert names");
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE id = $1`, [q.id]);

  for (let i = 0; i < 3; i++) await sql(`INSERT INTO intake_failures (reason) VALUES ('server')`);
  ({ states } = await status());
  assert.equal(states.spill, "degraded");
  await sql(`DELETE FROM intake_failures`);

  await sql(`INSERT INTO integration_status (component, last_success_at, last_attempt_at, last_error_at, last_error)
             VALUES ('intranet.accounts', NOW() - INTERVAL '2 hours', NOW(), NOW(), 'fictional: connection refused')
             ON CONFLICT (component) DO UPDATE SET last_success_at = EXCLUDED.last_success_at, last_error_at = EXCLUDED.last_error_at, last_error = EXCLUDED.last_error`);
  ({ body, states } = await status());
  assert.equal(states.portal, "degraded");
  assert.ok(!JSON.stringify(body).includes("connection refused"), "no error text");
  await sql(`UPDATE integration_status SET last_success_at = NOW() WHERE component = 'intranet.accounts'`);
  ({ states } = await status());
  assert.equal(states.portal, "operational", "a sync that has recovered");
});

test("sign-ins refused at the Connect door: the portal line says so, and a success clears it", async () => {
  await sql(`DELETE FROM signin_log`);
  await sql(`INSERT INTO integration_status (component, last_success_at, last_attempt_at, last_error_at, last_error)
             VALUES ('intranet.sso', NOW() - INTERVAL '3 hours', NOW(), NOW(), 'fictional: assertion refused')
             ON CONFLICT (component) DO UPDATE SET last_success_at = EXCLUDED.last_success_at, last_error_at = EXCLUDED.last_error_at, last_error = EXCLUDED.last_error`);
  await sql(`INSERT INTO signin_log (method, outcome, reason) VALUES ('connect', 'refused', 'fictional'), ('connect', 'refused', 'fictional')`);
  let { states } = await status();
  assert.equal(states.portal, "degraded", "refused sign-ins with none succeeding show on the portal line");
  await sql(`INSERT INTO signin_log (method, outcome, reason) VALUES ('connect', 'ok', '')`);
  ({ states } = await status());
  assert.equal(states.portal, "operational", "a sign-in succeeding again clears it");
  await sql(`DELETE FROM signin_log`);
  await sql(`DELETE FROM integration_status WHERE component = 'intranet.sso'`);
});

test("maintenance: every part says so, without touching the database", async () => {
  await setEnv({ SPILL_MAINTENANCE: "1" });
  try {
    const { body } = await status();
    assert.equal(body.overall, "maintenance");
    assert.ok(body.parts.every((p) => p.state === "maintenance"));
  } finally {
    await setEnv({ SPILL_MAINTENANCE: null });
  }
});

test("a database that can't be reached: everything but the website is down", async () => {
  const { publicStatus } = await import("../netlify/lib/domain/public-status.mjs");
  const broken = { query: async () => { throw new Error("fictional: no database"); } };
  const out = await publicStatus(broken);
  assert.equal(out.overall, "outage");
  assert.deepEqual(out.parts.map((p) => p.state), ["operational", "outage", "outage", "outage", "outage"]);
});
