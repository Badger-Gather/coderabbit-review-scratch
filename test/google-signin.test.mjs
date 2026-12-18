/* N6: one generic Connect entry. Fictional HTTP stand-in; not evidence of real Google authentication. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, get, setSettingRaw, sessionFor, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID"];
const PRIYA = "sub_fx_priya";

let db, fake, tx, readStaffSession, setSetting, resetSigninQuoteCache;
before(async () => {
  const secret = crypto.randomBytes(32).toString("hex"), sso = crypto.randomBytes(32).toString("hex");
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "google-test": { secret } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } }, signin: { quotes: ["A fictional quote.", "Another one."], google: false } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "google-test", INTRANET_SERVICE_SECRET: secret,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill" });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ readStaffSession } = await import("../netlify/lib/sessions.mjs"));
  ({ setSetting } = await import("../netlify/lib/settings.mjs"));
  ({ resetSigninQuoteCache } = await import("../netlify/lib/intranet.mjs"));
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
const fragment = (u) => new URLSearchParams(new URL(u).hash.slice(1));
const signinState = async () => { resetSigninQuoteCache(); return (await get("/api/public/signin")).json(); };
/* The member on Connect: Connect mints a code from a session opened by `method`, then SPILL's callback trades it. */
async function connectLeg(start, method, subject = PRIYA) {
  const h = fragment(start.url || start.location);
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject, method,
    provider: h.get("provider"), client: h.get("client"), redirect: h.get("redirect"), state: h.get("state"), challenge: h.get("challenge"), nonce: h.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  return go(r.redirect, cookieValue(start.setCookies, AUTH));
}
const sessionRowOf = async (staffCookie) => {
  const token = decodeURIComponent(staffCookie.split("=")[1]);
  // token_hash is TEXT holding the hex digest (netlify/lib/sessions.mjs stores sha256Hex), so the
  // digest is made here, the way the product makes it. Hashing in SQL needed a $1::bytea cast, and
  // the local pglite driver refuses to serialise a text parameter into a bytea ("Invalid input for
  // bytea type") where the real driver accepts it — the helper was the fault, not the product.
  const row = (await sql(`SELECT revoked_at FROM staff_sessions WHERE token_hash = $1`, [crypto.createHash("sha256").update(token).digest("hex")]))[0];
  return row;
};
const stillSignedIn = async (staffCookie) => {
  try { await tx((t) => readStaffSession(t, decodeURIComponent(staffCookie.split("=")[1]), { revalidate: false })); return true; }
  catch { return false; }
};
const clearRates = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%' OR bucket LIKE 'public.%'`);

test("one Connect request without an address/provider prompt; shared quotes are optional", async () => {
  await clearRates();
  const state = await signinState();
  assert.equal(state.google, undefined);
  assert.deepEqual(state.quotes, ["A fictional quote.", "Another one."]);
  const start = await go(`${SITE}/api/auth/login?next=${encodeURIComponent("/portal/#/membership?tab=alumni")}`);
  const h = fragment(start.location);
  assert.equal(h.get("provider"), "connect");
  assert.equal(h.get("hint"), null);
  assert.equal((await sql(`SELECT provider FROM auth_requests ORDER BY created_at DESC LIMIT 1`))[0].provider, "connect");
  assert.equal((await api("auth.google", {email:"fictional@wisc.edu"})).ok, false, "old credential action retired");
  const { SETTING_RULES } = await import("../netlify/lib/settings.mjs");
  assert.equal(SETTING_RULES["signin.google"], undefined, "no duplicate SPILL provider switch");
});

test("Connect can authenticate by password or Google; the requested page survives", async () => {
  fake.state.signin.google = true;
  for(const method of ["password","google"]) {
    const start = await go(`${SITE}/api/auth/login?next=${encodeURIComponent("/portal/#/membership?tab=alumni")}`);
    const done = await connectLeg(start, method);
    const staff = cookieValue(done.setCookies, STAFF);
    assert.ok(staff, done.location);
    assert.equal(done.location, "/portal/#/membership?tab=alumni");
    assert.equal((await sessionRowOf(staff)).revoked_at, null);
    await setSettingRaw("signin.google", false); // retired saved values cannot revoke eligible Connect sessions
    assert.equal(await stillSignedIn(staff), true);
  }
});

test("a member whose Connect session was opened with a passkey signs in (Connect carries the method through)", async () => {
  await clearRates();
  const start = await go(`${SITE}/api/auth/login`);
  const done = await connectLeg(start, "passkey");
  const staff = cookieValue(done.setCookies, STAFF);
  assert.ok(staff, done.location);
  assert.equal((await sessionRowOf(staff)).revoked_at, null);
});

test("Connect refuses a Google code if its provider is switched off before exchange", async () => {
  await clearRates();
  fake.state.signin.google = true;
  const start = await go(`${SITE}/api/auth/login`), h = fragment(start.location);
  const auth = await fetch(`${fake.url}/api`, {method:"POST",body:JSON.stringify({action:"spillSsoAuthorize",subject:PRIYA,method:"google",
    provider:"connect",client:h.get("client"),redirect:h.get("redirect"),state:h.get("state"),challenge:h.get("challenge"),nonce:h.get("nonce")})}).then(r=>r.json());
  assert.equal(auth.ok,true);
  fake.state.signin.google = false;
  const result = await go(auth.redirect,cookieValue(start.setCookies,AUTH));
  assert.equal(cookieValue(result.setCookies,STAFF), "");
  assert.match(result.location,/error=/);
  assert.ok(cookieValue((await connectLeg(await go(`${SITE}/api/auth/login`),"password")).setCookies,STAFF));
});

test("callback refuses missing state, replay and a signed unknown assertion method", async()=>{
  await clearRates(); fake.state.signin.google=true;
  const start=await go(`${SITE}/api/auth/login`), h=fragment(start.location);
  assert.match((await go(`${SITE}/api/auth/callback?state=${h.get("state")}&code=fictional`)).location, /^\/portal\/#\/signin\?error=auth\.state_mismatch&ref=E117%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
  const done=await connectLeg(start,"password");assert.ok(cookieValue(done.setCookies,STAFF));
  assert.equal(cookieValue((await connectLeg(start,"password")).setCookies,STAFF),"");
  const {verifyAssertion}=await import("../netlify/lib/intranet.mjs"),{hmacB64u,canonicalJson}=await import("../netlify/lib/crypto.mjs");
  const a={v:1,iss:fake.url,aud:"badger-spill",exp:Math.floor(Date.now()/1000)+120,nonce:"fictional",sub:PRIYA,email:"priya@example.org",active:true,method:"connect"};
  assert.throws(()=>verifyAssertion({assertion:a,sig:hmacB64u(process.env.INTRANET_SSO_SECRET,canonicalJson(a))},{nonce:"fictional"}),e=>e.code==="auth.state_mismatch");
  const pk={...a,method:"passkey"};
  assert.equal(verifyAssertion({assertion:pk,sig:hmacB64u(process.env.INTRANET_SSO_SECRET,canonicalJson(pk))},{nonce:"fictional"}).method,"passkey");
});

test("the hidden Admin password recovery stays; the visible entry has no email form or provider override",()=>{
  const app=fs.readFileSync(new URL("../site/assets/js/portal/app.js",import.meta.url),"utf8");
  assert.ok(app.includes('"portal.signin.master.security"'));
  // The visible entry is the sign-in pop-up on the home page (preview v6, 14 November 2026): its door
  // carries the settled button copy in the page's markup, and neither the pop-up nor the portal route
  // that sends visitors to it has an email form or a provider override.
  const home=fs.readFileSync(new URL("../site/index.html",import.meta.url),"utf8")
    +fs.readFileSync(new URL("../site/assets/js/home.js",import.meta.url),"utf8");
  assert.ok(home.includes('"portal.signin.button"'));
  assert.ok(!home.includes('"auth.google"')&&!home.includes('id: "signin-email"')&&!home.includes('id: "signin-logo-btn"'));
  assert.ok(!app.includes('"auth.google"')&&!app.includes('id: "signin-email"')&&!app.includes('id: "signin-logo-btn"'));
});
