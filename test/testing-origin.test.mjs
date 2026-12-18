/* Testing mode's address. While testing mode is on, SPILL works on SPILL_TESTING_ORIGIN (the site's own address unless
 * set), whatever SPILL_SITE_ORIGIN says: every link it makes points there, and the intranet sign-in moves there
 * first and comes back there. With testing mode off, everything uses SPILL_SITE_ORIGIN, except a sign-in begun on the
 * testing address, which stays there. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw, drain, cookieValue } from "./helpers.mjs";
import { caseReadyToSend, caseDetail, RC } from "./flow.mjs";

const SITE = "http://localhost:8888";                 // SPILL_SITE_ORIGIN in every test
const TESTING = "https://spill-testing.example.org"; // a separate testing address, set through SPILL_TESTING_ORIGIN
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID",
  "SPILL_TESTING_ORIGIN", "SPILL_TESTING_ALLOWED"];

let db, fake;
before(async () => {
  const secret = crypto.randomBytes(32).toString("hex"), sso = crypto.randomBytes(32).toString("hex");
  // The intranet lists both callbacks, as its SPILL_SSO_CLIENTS must once testing happens on the testing address.
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "origin-test": { secret } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: [`${SITE}/api/auth/callback`, `${TESTING}/api/auth/callback`] } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "origin-test", INTRANET_SERVICE_SECRET: secret,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill", SPILL_TESTING_ORIGIN: TESTING });
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
});

/* Testing mode as a master admin leaves it: allowed by the deployment, and switched on. */
async function testingMode(on) {
  if (on) process.env.SPILL_TESTING_ALLOWED = "1"; else delete process.env.SPILL_TESTING_ALLOWED;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", on);
}

async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { status: res.status, location: res.headers.get("location") || "", setCookies: res.headers.getSetCookie() };
}

/* What SPILL sends the browser to the intranet with (in the sign-in page's fragment). */
const sentToIntranet = (location) => new URLSearchParams(new URL(location).hash.slice(1));

/* The intranet's half, as its sign-in page does it for a member who is signed in there: a code for the callback. */
async function intranetSignsIn(location, subject = "sub_fx_priya") {
  const q = sentToIntranet(location);
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject,
    client: q.get("client"), redirect: q.get("redirect"), state: q.get("state"), challenge: q.get("challenge"), nonce: q.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.redirect;
}

const begun = async () => Number((await sql(`SELECT COUNT(*) AS n FROM auth_requests`))[0].n);

test("the testing address is the site's own address unless set; production has no default address", async () => {
  const cfg = await import("../netlify/lib/config.mjs");
  try {
    delete process.env.SPILL_TESTING_ORIGIN;
    const site = process.env.SPILL_SITE_ORIGIN;
    delete process.env.SPILL_SITE_ORIGIN;
    process.env.SPILL_ENV = "production"; cfg.resetConfig();
    // Multi-campus Phase 1, W5: production without SPILL_SITE_ORIGIN fails closed — an empty
    // origin, named as missing — instead of falling back to another campus's site.
    assert.equal(cfg.config().siteOrigin, "");
    assert.equal(cfg.config().testingOrigin, "");
    assert.deepEqual(cfg.missingFor("site"), ["SPILL_SITE_ORIGIN"]);
    process.env.SPILL_SITE_ORIGIN = "https://badgerspill.org"; cfg.resetConfig();
    assert.equal(cfg.config().testingOrigin, "https://badgerspill.org");
    assert.equal(/netlify\.app/.test(cfg.config().siteOrigin + cfg.config().testingOrigin), false, "badgerspill.netlify.app is retired");
    if (site !== undefined) process.env.SPILL_SITE_ORIGIN = site; else delete process.env.SPILL_SITE_ORIGIN;
    process.env.SPILL_ENV = "test"; cfg.resetConfig();
    assert.equal(cfg.config().testingOrigin, SITE);
  } finally {
    Object.assign(process.env, { SPILL_ENV: "test", SPILL_TESTING_ORIGIN: TESTING });
    cfg.resetConfig();
  }
});

test("links use the testing address only while testing mode is on, and only where the deployment allows testing", async () => {
  const { siteOrigin } = await import("../netlify/lib/testing-flag.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  assert.equal(await siteOrigin(viaPool()), SITE);
  await setSettingRaw("testing.enabled", true);
  assert.equal(await siteOrigin(viaPool()), SITE, "the setting alone isn't enough: the deployment must allow testing");
  await testingMode(true);
  assert.equal(await siteOrigin(viaPool()), TESTING);
  await testingMode(false);
  assert.equal(await siteOrigin(viaPool()), SITE);
});

test("testing mode on: a sign-in begun on the site's own address moves to the testing address once, then runs there end to end", async () => {
  await testingMode(true);
  const n = await begun();
  const next = "/portal/#/cases";
  const hop = await go(`${SITE}/api/auth/login?next=${encodeURIComponent(next)}`);
  assert.equal(hop.status, 303);
  assert.equal(hop.location, `${TESTING}/api/auth/login?hop=1&next=${encodeURIComponent(next)}`);
  assert.deepEqual(hop.setCookies, [], "no state cookie on the address being left");
  assert.equal(await begun(), n, "nothing is begun there");

  const start = await go(hop.location);
  assert.ok(start.location.startsWith(fake.url), start.location);
  assert.equal(sentToIntranet(start.location).get("redirect"), `${TESTING}/api/auth/callback`);
  const state = cookieValue(start.setCookies, AUTH);
  assert.ok(state, "the state cookie is set on the testing address");

  const back = await intranetSignsIn(start.location);
  assert.ok(back.startsWith(`${TESTING}/api/auth/callback?`), back);
  const done = await go(back, state);
  assert.equal(done.location, next);
  assert.ok(cookieValue(done.setCookies, STAFF), "signed in on the testing address");
});

test("a sign-in that has moved once never moves again, wherever it lands", async () => {
  await testingMode(true);
  const r = await go(`${SITE}/api/auth/login?hop=1&next=/portal/`);
  assert.ok(r.location.startsWith(fake.url), "straight to the intranet, not round again");
  assert.equal(sentToIntranet(r.location).get("redirect"), `${TESTING}/api/auth/callback`);
});

test("testing mode switched off during a sign-in: it finishes on the address it began on", async () => {
  await testingMode(true);
  const start = await go(`${TESTING}/api/auth/login?next=/portal/`);
  assert.equal(sentToIntranet(start.location).get("redirect"), `${TESTING}/api/auth/callback`, "already on the testing address: no move");
  const back = await intranetSignsIn(start.location);
  await testingMode(false);
  const done = await go(back, cookieValue(start.setCookies, AUTH));
  assert.equal(done.location, "/portal/");
  assert.ok(cookieValue(done.setCookies, STAFF));
});

test("testing mode off: sign-in runs on the site's own address, and one begun on the testing address stays there", async () => {
  await testingMode(false);
  const start = await go(`${SITE}/api/auth/login?next=/portal/`);
  assert.equal(sentToIntranet(start.location).get("redirect"), `${SITE}/api/auth/callback`);
  const stay = await go(`${TESTING}/api/auth/login?next=/portal/`);
  assert.ok(stay.location.startsWith(fake.url), "straight to the intranet, no move to the site's own address");
  assert.equal(sentToIntranet(stay.location).get("redirect"), `${TESTING}/api/auth/callback`);
  const back = await intranetSignsIn(stay.location);
  assert.ok(back.startsWith(`${TESTING}/api/auth/callback?`), back);
  const done = await go(back, cookieValue(stay.setCookies, AUTH));
  assert.equal(done.location, "/portal/");
  assert.ok(cookieValue(done.setCookies, STAFF), "signed in on the testing address");
});

test("testing mode on: the private link in a SPILLer's final email points at the testing address", async () => {
  await testingMode(false);
  const c = await caseReadyToSend({ email: "fictional.origin@wisc.edu" });
  await testingMode(true);
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const m = (await sql(`SELECT text_body, html FROM test_mailbox WHERE to_address = $1 AND kind = 'final_response'`, ["fictional.origin@wisc.edu"]))[0];
  assert.ok(m, "caught by testing mode");
  assert.ok(m.text_body.includes(`${TESTING}/response/#t=`), m.text_body);
  assert.equal((m.text_body + m.html).includes(SITE), false, "nothing points at the site's own address");
});

test("testing mode on: a template test send's buttons open the testing address too, not the sample's badgerspill.org", async () => {
  await testingMode(true);
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
  const m = (await sql(`SELECT text_body, html FROM test_mailbox WHERE kind = 'test_send' ORDER BY id DESC LIMIT 1`))[0];
  assert.ok(m, "caught by testing mode");
  assert.ok(m.text_body.includes(`${TESTING}/response/#t=`), m.text_body);
  assert.ok(m.html.includes(`href="${TESTING}/"`), "the new-SPILL link");
  // The sample resources' own links stand in for outside services, so only SPILL's pages are checked.
  assert.equal(/badgerspill\.org\/(response|portal|join)/.test(m.text_body + m.html), false);
});

test("the retired badgerspill.netlify.app sends every page to badgerspill.org, before any other rule answers it", () => {
  const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8").replace(/#.*$/gm, "");
  const first = toml.split("[[redirects]]")[1] || "";
  assert.match(first, /from = "https:\/\/badgerspill\.netlify\.app\/\*"/);
  assert.match(first, /to = "https:\/\/badgerspill\.org\/:splat"/);
  assert.match(first, /status = 301/);
  assert.match(first, /force = true/);
});
