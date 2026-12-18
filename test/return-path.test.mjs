/* Signing in comes back to the page that asked for it, with its tab or filter (the owner's brief, 24 October 2026: a
 * link to a page's tab came back on its first tab). The portal keeps only the listed view choices, never typed text or a
 * one-time notice (site/shared/return-path.mjs); the server keeps the address with the sign-in and sends the person
 * there afterwards, and sends anything that isn't a portal address on this site to the portal's front page. Fictional
 * accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { returnTo, safeNext, RETURN_PARAMS } from "../site/shared/return-path.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, sql, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID"];
const q = (s) => new URLSearchParams(s);

test("the portal keeps a page's tab and filters, and drops typed text, notices and anything else", () => {
  assert.equal(returnTo("/membership", q("tab=alumni")), "/portal/#/membership?tab=alumni");
  assert.equal(returnTo("/", q("show=done")), "/portal/#/?show=done");
  assert.equal(returnTo("/applicants", q("tab=list&stage=review&q=Fictional Name")), "/portal/#/applicants?tab=list&stage=review", "a search can be a name");
  assert.equal(returnTo("/content", q("tab=email&saved=1&r=17")), "/portal/#/content?tab=email", "a one-time notice and a reload mark");
  assert.equal(returnTo("/signins", q("ip=192.0.2.1&days=7")), "/portal/#/signins?days=7", "an address");
  assert.equal(returnTo("/membership", q("tab=al umni")), "/portal/#/membership", "a value that isn't a short word or ID");
  assert.equal(returnTo("/signin", q("tab=alumni")), "/portal/#/", "the sign-in page itself returns to Today");
  assert.equal(returnTo(""), "/portal/#/");
  assert.equal(returnTo("/case/../admin"), "/portal/#/", "a path the server would refuse");
  for (const k of RETURN_PARAMS) {
    const next = returnTo("/x", q(`${k}=a-1`));
    assert.equal(safeNext(next), next, `${k}: what the portal sends, the server keeps`);
  }
});

test("the server keeps a portal address on this site, and nothing else", () => {
  for (const ok of ["/portal/", "/portal/#/", "/portal/#/membership?tab=alumni", "/portal/#/applicants?tab=list&stage=review"]) assert.equal(safeNext(ok), ok);
  for (const bad of ["https://evil.example/", "//evil.example/", "/portal/#//evil.example", "/portal/../admin", "/portal/#/../../admin",
    "/portalx/#/", "javascript:alert(1)", "/portal/#/x y", "/portal/#/<b>", "", null, undefined]) assert.equal(safeNext(bad), "/portal/", String(bad));
});

let db, fake;
before(async () => {
  const secret = crypto.randomBytes(32).toString("hex"), sso = crypto.randomBytes(32).toString("hex");
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "return-test": { secret } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "return-test", INTRANET_SERVICE_SECRET: secret,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill" });
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  (await import("../netlify/lib/config.mjs")).resetConfig();
});

async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { status: res.status, location: res.headers.get("location") || "", setCookies: res.headers.getSetCookie() };
}

/* A whole Connect sign-in begun with `next`, for a fictional member signed in on Connect: where it ends. */
async function signInFrom(next) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const start = await go(`${SITE}/api/auth/login?next=${encodeURIComponent(next)}`);
  assert.ok(start.location.startsWith(fake.url), start.location);
  const h = new URLSearchParams(new URL(start.location).hash.slice(1));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: "sub_fx_priya",
    client: h.get("client"), redirect: h.get("redirect"), state: h.get("state"), challenge: h.get("challenge"), nonce: h.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  const done = await go(r.redirect, cookieValue(start.setCookies, AUTH));
  assert.ok(cookieValue(done.setCookies, STAFF), "signed in");
  return done.location;
}

test("a Connect sign-in ends on the page and tab it began on; any other address ends on the portal's front page", async () => {
  for (const next of ["/portal/#/membership?tab=alumni", "/portal/#/?show=done", "/portal/#/applicants?tab=list&stage=review"]) {
    assert.equal(await signInFrom(next), next);
  }
  for (const bad of ["https://evil.example/", "//evil.example/", "/portal/../admin"]) assert.equal(await signInFrom(bad), "/portal/", bad);
});
