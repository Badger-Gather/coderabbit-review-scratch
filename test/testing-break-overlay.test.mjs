/* Testing mode lays the break notice over the public form (Nicholas, 24 November 2026): while
 * testing is on, the bundle says the form is on a break and the server refuses every submission
 * with the break's own answer — whatever the saved intake settings say, and without writing to
 * them. Turning testing off hands the saved settings back exactly as they were. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, get } from "./helpers.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live"); });
after(async () => { delete process.env.SPILL_TESTING_ALLOWED; (await import("../netlify/lib/config.mjs")).resetConfig(); await db.close(); await closeAdmin(); });

const MSG = "A fictional message written while testing mode is on, long enough to pass the minimum length.";
const bundle = async () => (await get("/api/public/bundle")).json();
const saved = async (key) => (await sql(`SELECT value FROM settings WHERE key = $1`, [key]))[0]?.value;
const caseCount = async () => (await sql(`SELECT COUNT(*)::int AS n FROM cases`))[0].n;

/* Testing mode as the deployment gate and the setting together leave it, without the load:
 * this test is about the public form, not the fictional data. */
async function testingMode(on) {
  if (on) process.env.SPILL_TESTING_ALLOWED = "1"; else delete process.env.SPILL_TESTING_ALLOWED;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", on);
}

test("testing on with intake open: the bundle puts the form on a break, a submission is refused as a break, and the saved settings are untouched", async () => {
  await setSettingRaw("intake.break", false);
  await setSettingRaw("intake.break_until", "");
  await testingMode(true);
  const b = await bundle();
  assert.deepEqual([b.testing.on, b.intake.onBreak, b.intake.open, b.intake.backOn], [true, true, false, ""]);
  const n = await caseCount();
  assert.equal((await api("intake.submit", { email: "fictional.overlay@wisc.edu", message: MSG, captchaToken: "ok", nonce: "overlay-1" })).code, "intake.break");
  assert.equal(await caseCount(), n, "nothing was recorded");
  assert.equal(await saved("intake.break"), false, "the overlay never writes the saved break setting");
  assert.equal(await saved("intake.enabled"), true, "or the saved intake setting");
});

test("testing off: the saved settings rule again, exactly as before", async () => {
  await testingMode(false);
  const b = await bundle();
  assert.deepEqual([b.testing.on, b.intake.onBreak, b.intake.open], [false, false, true]);
  assert.equal((await api("intake.submit", { email: "fictional.overlay@wisc.edu", message: MSG, captchaToken: "ok", nonce: "overlay-2" })).ok, true);
});

test("testing on with a saved break already in place: the break and its date are unchanged, before, during and after", async () => {
  await setSettingRaw("intake.break", true);
  await setSettingRaw("intake.break_until", "2027-01-19");
  let b = await bundle();
  assert.deepEqual([b.intake.onBreak, b.intake.open, b.intake.backOn], [true, false, "2027-01-19"]);
  await testingMode(true);
  b = await bundle();
  assert.deepEqual([b.intake.onBreak, b.intake.open, b.intake.backOn], [true, false, "2027-01-19"], "the saved break shows through the overlay, date and all");
  assert.equal((await api("intake.submit", { email: "fictional.overlay@wisc.edu", message: MSG, captchaToken: "ok", nonce: "overlay-3" })).code, "intake.break");
  await testingMode(false);
  b = await bundle();
  assert.deepEqual([b.intake.onBreak, b.intake.open, b.intake.backOn], [true, false, "2027-01-19"], "and it is still there, untouched, afterwards");
  assert.equal(await saved("intake.break"), true);
  assert.equal(await saved("intake.break_until"), "2027-01-19");
});
