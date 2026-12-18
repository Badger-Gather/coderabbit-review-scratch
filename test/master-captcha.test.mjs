/* Master admin sign-in, the CAPTCHA gate: after two failures against an account, an attempt must
 * pass the verification check (Cloudflare Turnstile) before the password is looked at. Fictional
 * accounts and data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, cookieValue } from "./helpers.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

// Fictional values only. The account names are addresses, as the owner's are.
const ACCOUNT = "fictional.master@example.org";
const SECOND = "fictional.second@example.org";
const START = "fictional-start-1";

/* Cloudflare's published test keys (developers.cloudflare.com/turnstile/troubleshooting/testing):
 * the always-pass pair. They are what this file configures, and the site key is what the gate's
 * replies hand the page. Siteverify itself is stubbed, as everywhere in this suite (test/helpers.mjs);
 * the stub below keeps the service's documented behaviours the gate relies on: a token works once,
 * and a spent token is refused with timeout-or-duplicate. */
const SITE_KEY = "1x00000000000000000000AA";
const SECRET_KEY = "1x00000000000000000000AA";

let db;
let siteverifyDown = false;
const spent = new Set();
let tokenSeq = 0;
const freshToken = () => `tok-${++tokenSeq}`;

const resetLimits = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
const tally = async () => Number((await sql(`SELECT COALESCE(SUM(count), 0) AS n FROM rate_buckets WHERE bucket LIKE 'auth.master.failed%'`))[0].n);

before(async () => {
  process.env.SPILL_MASTER_ADMINS = `${ACCOUNT},${SECOND}`;
  db = await freshDatabase();
  // The published test keys, in place of the harness's placeholder pair.
  process.env.TURNSTILE_SITE_KEY = SITE_KEY;
  process.env.TURNSTILE_SECRET_KEY = SECRET_KEY;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  const captcha = await import("../netlify/lib/captcha.mjs");
  captcha.setCaptchaFetch(async (u, opts) => {
    if (siteverifyDown) throw new Error("connection refused");
    assert.equal(String(opts.body.get("secret")), SECRET_KEY, "the server offers SPILL's own secret");
    const token = String(opts.body.get("response"));
    if (token === "fail") return { json: async () => ({ success: false, "error-codes": ["invalid-input-response"] }) };
    if (spent.has(token)) return { json: async () => ({ success: false, "error-codes": ["timeout-or-duplicate"] }) };
    spent.add(token);
    return { json: async () => ({ success: true, hostname: "badgerspill.org" }) };
  });
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  await seedMasterAccount(SECOND, START);
});
after(async () => { await db.close(); await closeAdmin(); });

test("the gate: two plain failures, then the check is required before the password is looked at", async () => {
  await resetLimits();
  // Attempts one and two are ordinary refusals; nothing names a challenge yet on the first.
  const a1 = await api("auth.master", { user: ACCOUNT, password: "wrong-password-1" });
  assert.deepEqual([a1.status, a1.code], [401, "auth.master_failed"]);
  assert.equal(a1.captchaRequired, undefined);
  // The second failure's reply names the challenge, so the page can show the check for what comes next.
  const a2 = await api("auth.master", { user: ACCOUNT, password: "wrong-password-2" });
  assert.deepEqual([a2.status, a2.code], [401, "auth.master_failed"]);
  assert.equal(a2.captchaRequired, true);
  assert.equal(a2.captchaSiteKey, SITE_KEY);
  assert.equal(await tally(), 2);

  // From here the password is not looked at until the check passes: even the right one, with no
  // token, is the same refusal — and a refused check is not a password failure, so the tally stays.
  const a3 = await api("auth.master", { user: ACCOUNT, password: START });
  assert.deepEqual([a3.status, a3.code], [401, "auth.master_failed"]);
  assert.equal(a3.captchaRequired, true);
  assert.ok(!cookieValue(a3.setCookies, "__Host-spill_staff"), "no session was opened");
  const a4 = await api("auth.master", { user: ACCOUNT, password: START, captchaToken: "fail" });
  assert.deepEqual([a4.status, a4.code], [401, "auth.master_failed"], "a rejected check is the same one refusal");
  assert.equal(await tally(), 2, "refused checks never moved the tally");

  // A passed check and a wrong password: an ordinary failure, counted, the challenge still named.
  const a5 = await api("auth.master", { user: ACCOUNT, password: "wrong-password-3", captchaToken: freshToken() });
  assert.deepEqual([a5.status, a5.code], [401, "auth.master_failed"]);
  assert.equal(a5.captchaRequired, true);
  assert.equal(await tally(), 3);

  // A passed check and the right password sign in — and clear the tally.
  const a6 = await api("auth.master", { user: ACCOUNT, password: START, captchaToken: freshToken() });
  assert.equal(a6.ok, true, JSON.stringify(a6));
  assert.ok(cookieValue(a6.setCookies, "__Host-spill_staff"), "a session was opened");
  assert.equal(await tally(), 0, "a success clears the tally");
  const a7 = await api("auth.master", { user: ACCOUNT, password: "wrong-password-4" });
  assert.deepEqual([a7.status, a7.code], [401, "auth.master_failed"]);
  assert.equal(a7.captchaRequired, undefined, "the count started again after the success");
});

test("the gate: a spent token is refused — every challenged attempt needs a fresh check", async () => {
  await resetLimits();
  // The second account signs in once with the starting password, so its later failures are password failures.
  assert.equal((await api("auth.master", { user: SECOND, password: START })).ok, true);
  await api("auth.master", { user: SECOND, password: "wrong-password-1" });
  const b2 = await api("auth.master", { user: SECOND, password: "wrong-password-2" });
  assert.equal(b2.captchaRequired, true);

  const token = freshToken();
  const spent1 = await api("auth.master", { user: SECOND, password: "wrong-password-3", captchaToken: token });
  assert.deepEqual([spent1.status, spent1.code], [401, "auth.master_failed"], "the token passed; the password failed");
  // The same token again, now with the right password: the check refuses it as spent — fail closed.
  const spent2 = await api("auth.master", { user: SECOND, password: START, captchaToken: token });
  assert.deepEqual([spent2.status, spent2.code], [401, "auth.master_failed"]);
  assert.equal(spent2.captchaRequired, true);
  assert.ok(!cookieValue(spent2.setCookies, "__Host-spill_staff"), "no session was opened");
  // A fresh token and the right password sign in.
  const fresh = await api("auth.master", { user: SECOND, password: START, captchaToken: freshToken() });
  assert.equal(fresh.ok, true, JSON.stringify(fresh));
});

test("the gate: when the checker cannot be reached, challenged attempts fail closed and the rest of the door is untouched", async () => {
  await resetLimits();
  await api("auth.master", { user: ACCOUNT, password: "wrong-password-1" });
  const a2 = await api("auth.master", { user: ACCOUNT, password: "wrong-password-2" });
  assert.equal(a2.captchaRequired, true);

  siteverifyDown = true;
  try {
    // A challenged attempt while Siteverify is unreachable: refused, with the checker's own 503 —
    // and the right password does not get through on it.
    const down = await api("auth.master", { user: ACCOUNT, password: START, captchaToken: freshToken() });
    assert.deepEqual([down.status, down.code], [503, "captcha.failed"]);
    assert.equal(down.captchaRequired, true);
    assert.ok(!cookieValue(down.setCookies, "__Host-spill_staff"), "no session was opened");
    // An account under the threshold never involves the checker at all: it signs in during the outage.
    const other = await api("auth.master", { user: SECOND, password: START });
    assert.equal(other.ok, true, JSON.stringify(other));
  } finally {
    siteverifyDown = false;
  }
  // The service back, a fresh token signs the challenged account in.
  const back = await api("auth.master", { user: ACCOUNT, password: START, captchaToken: freshToken() });
  assert.equal(back.ok, true, JSON.stringify(back));
});

test("the gate: the portal's published policy lets the check load, and only there", () => {
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  const portal = toml.split('for = "/portal/*"')[1].split("[[headers]]")[0];
  assert.ok(portal.includes("script-src 'self' https://challenges.cloudflare.com"), "the portal may load the check's script");
  assert.ok(portal.includes("frame-src https://challenges.cloudflare.com"), "the portal may frame the check");
  assert.ok(!portal.includes("upgrade-insecure-requests"), "nothing else in the portal policy was widened");
});
