/* The SPILL hardening set (H-S1…H-S5, rulings of 21 November 2026): client-authenticated code
 * redemption, the POST return, the pinned assertion algorithm, the staff-session idle limit, and
 * callback-page hygiene. Fictional HTTP stand-in for Connect, as in google-signin.test.mjs. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, sql, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_SSO_SECRET_PREVIOUS", "INTRANET_CLIENT_ID"];
const PRIYA = "sub_fx_priya";
const SERVICE_SECRET = crypto.randomBytes(32).toString("hex");
const SSO_SECRET = crypto.randomBytes(32).toString("hex");
const PREV_SECRET = crypto.randomBytes(32).toString("hex");

let db, fake, tx, viaPool, readStaffSession;
before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "hardening-test": { secret: SERVICE_SECRET } }, ssoSecret: SSO_SECRET,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } }, signin: { quotes: [], google: false } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "hardening-test", INTRANET_SERVICE_SECRET: SERVICE_SECRET,
    INTRANET_SSO_SECRET: SSO_SECRET, INTRANET_CLIENT_ID: "badger-spill" });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx, viaPool } = await import("../netlify/lib/db.mjs"));
  ({ readStaffSession } = await import("../netlify/lib/sessions.mjs"));
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  (await import("../netlify/lib/config.mjs")).resetConfig();
});

const clearRates = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%' OR bucket LIKE 'api.%'`);
async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { status: res.status, location: res.headers.get("location") || "", headers: res.headers, setCookies: res.headers.getSetCookie() };
}
async function postCallback(fields, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(`${SITE}/api/auth/callback`, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  }));
  return { status: res.status, location: res.headers.get("location") || "", headers: res.headers, setCookies: res.headers.getSetCookie() };
}
const fragment = (u) => new URLSearchParams(new URL(u).hash.slice(1));

/* Begin a sign-in and have the fake Connect mint a code; returns the pieces a browser would hold. */
async function mintCode(method = "password") {
  const start = await go(`${SITE}/api/auth/login`);
  const h = fragment(start.location);
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: PRIYA, method,
    provider: h.get("provider"), client: h.get("client"), redirect: h.get("redirect"), state: h.get("state"), challenge: h.get("challenge"), nonce: h.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  const back = new URL(r.redirect);
  return { authCookie: cookieValue(start.setCookies, AUTH), state: back.searchParams.get("state"), code: back.searchParams.get("code") };
}

test("H-S1: the redemption call carries SPILL's own service credential, verifiably signed", async () => {
  const { exchangeCode, setIntranetFetch } = await import("../netlify/lib/intranet.mjs");
  const { hmacB64u, canonicalJson, sha256B64u } = await import("../netlify/lib/crypto.mjs");
  const { signatureBase } = await import("../netlify/lib/service-auth.mjs");
  const nonce = "hs1-nonce-123456";
  const assertion = { v: 1, iss: fake.url, aud: "badger-spill", iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 120,
    nonce, sub: PRIYA, email: "priya@example.org", active: true, method: "password" };
  let seen = null;
  setIntranetFetch(async (url, opts) => {
    seen = { url, headers: opts.headers, body: opts.body };
    return { ok: true, status: 200, json: async () => ({ ok: true, assertion, sig: hmacB64u(SSO_SECRET, canonicalJson(assertion)) }) };
  });
  try {
    const out = await exchangeCode({ code: "fictional-code", verifier: "v".repeat(48), nonce });
    assert.equal(out.sub, PRIYA);
  } finally {
    setIntranetFetch((...a) => fetch(...a));
  }
  assert.ok(seen, "the redemption call was made");
  const body = JSON.parse(seen.body);
  assert.equal(body.action, "spillSsoToken");
  assert.equal(body.client, "badger-spill");
  assert.equal(body.redirect, `${SITE}/api/auth/callback`);
  assert.equal(sha256B64u(body.verifier).length, 43);
  // The credential is on the call, and it is the signature service-auth.mjs defines — not a token
  // in the body, which anyone holding the code could replay.
  assert.equal(seen.headers["x-spill-key-id"], "hardening-test");
  const expected = hmacB64u(SERVICE_SECRET, signatureBase(seen.headers["x-spill-timestamp"], seen.headers["x-spill-nonce"], "POST", "/api", seen.body));
  assert.equal(seen.headers["x-spill-signature"], expected);
});

test("H-S2: the callback takes the code by POST; a state mismatch discards it, never redeems it", async () => {
  await clearRates();
  const { authCookie, state, code } = await mintCode();
  // Wrong state: refused, no session — and the code is not spent, so the same code with the
  // right state still completes. That pair is the discard-never-redeem proof.
  const bad = await postCallback({ code, state: "not-the-state" }, authCookie);
  assert.equal(cookieValue(bad.setCookies, STAFF), "");
  assert.match(bad.location, /error=auth\.state_mismatch/);
  const done = await postCallback({ code, state }, authCookie);
  assert.ok(cookieValue(done.setCookies, STAFF), done.location);
  assert.equal(done.location, "/portal/");
  assert.ok(!done.location.includes("code"), "the browser is redirected at once to a clean address");
  // H-S5 on the same answer: the callback response leaks nothing onward.
  assert.equal(done.headers.get("cache-control"), "no-store");
  assert.equal(done.headers.get("referrer-policy"), "no-referrer");
  // The login path itself stays GET-only: a POST there is not an auth route.
  const { handle } = await import("../netlify/lib/router.mjs");
  const loginPost = await handle(new Request(`${SITE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "" }));
  assert.equal(loginPost.status, 404);
});

test("H-S3: the verifier pins HS256 — other algorithms refused, the rotated-out secret accepted during overlap", async () => {
  const { verifyAssertion, SSO_ASSERTION_ALG } = await import("../netlify/lib/intranet.mjs");
  const { hmacB64u, canonicalJson } = await import("../netlify/lib/crypto.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  assert.equal(SSO_ASSERTION_ALG, "HS256");
  const base = { v: 1, iss: fake.url, aud: "badger-spill", exp: Math.floor(Date.now() / 1000) + 120, nonce: "hs3-nonce",
    sub: PRIYA, email: "priya@example.org", active: true, method: "password" };
  const sign = (a, secret) => ({ assertion: a, sig: hmacB64u(secret, canonicalJson(a)) });
  // Sound answer, current secret: verifies.
  assert.equal(verifyAssertion(sign(base, SSO_SECRET), { nonce: "hs3-nonce" }).sub, PRIYA);
  // An answer claiming another algorithm is refused, envelope or assertion, however it is signed.
  assert.throws(() => verifyAssertion({ ...sign(base, SSO_SECRET), alg: "RS256" }, { nonce: "hs3-nonce" }), (e) => e.code === "auth.state_mismatch");
  assert.throws(() => verifyAssertion(sign({ ...base, alg: "none" }, SSO_SECRET), { nonce: "hs3-nonce" }), (e) => e.code === "auth.state_mismatch");
  // An unsigned answer can never match.
  assert.throws(() => verifyAssertion({ assertion: base, sig: "" }, { nonce: "hs3-nonce" }), (e) => e.code === "auth.state_mismatch");
  // Rotation overlap: signed by the previous secret, accepted only while it is configured.
  process.env.INTRANET_SSO_SECRET_PREVIOUS = PREV_SECRET;
  resetConfig();
  try {
    assert.equal(verifyAssertion(sign(base, PREV_SECRET), { nonce: "hs3-nonce" }).sub, PRIYA);
  } finally {
    delete process.env.INTRANET_SSO_SECRET_PREVIOUS;
    resetConfig();
  }
  assert.throws(() => verifyAssertion(sign(base, PREV_SECRET), { nonce: "hs3-nonce" }), (e) => e.code === "auth.state_mismatch");
});

test("H-S4: a staff session idle past the limit ends; one in use does not", async () => {
  await clearRates();
  const { authCookie, state, code } = await mintCode();
  const done = await postCallback({ code, state }, authCookie);
  const staff = cookieValue(done.setCookies, STAFF);
  assert.ok(staff, done.location);
  const token = decodeURIComponent(staff.split("=").slice(1).join("="));
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const seenAt = async () => (await sql(`SELECT last_seen_at, revoked_reason FROM staff_sessions WHERE token_hash = $1`, [hash]))[0];
  assert.ok((await seenAt()).last_seen_at, "the session carries its last use");
  // Used ten minutes ago: still good, and the use is recorded (the five-minute write throttle).
  await sql(`UPDATE staff_sessions SET last_seen_at = NOW() - INTERVAL '10 minutes' WHERE token_hash = $1`, [hash]);
  await tx((t) => readStaffSession(t, token, { revalidate: false }));
  assert.ok(Date.now() - new Date((await seenAt()).last_seen_at) < 60 * 1000, "last use advanced");
  // Used two minutes ago: still good, and the timestamp is left alone (inside the throttle).
  await sql(`UPDATE staff_sessions SET last_seen_at = NOW() - INTERVAL '2 minutes' WHERE token_hash = $1`, [hash]);
  const before = (await seenAt()).last_seen_at;
  await tx((t) => readStaffSession(t, token, { revalidate: false }));
  assert.equal(new Date((await seenAt()).last_seen_at).getTime(), new Date(before).getTime(), "no write inside five minutes");
  // Used thirty-one minutes ago: the session is over, and stays over (revoked, reason recorded).
  // Read on the pool, as the router reads it — inside a caller's transaction the revocation
  // would roll back with the refusal, the standing pattern for this table's revocations.
  await sql(`UPDATE staff_sessions SET last_seen_at = NOW() - INTERVAL '31 minutes' WHERE token_hash = $1`, [hash]);
  await assert.rejects(() => readStaffSession(viaPool(), token, { revalidate: false }), (e) => e.code === "auth.expired");
  assert.equal((await seenAt()).revoked_reason, "idle");
});

test("H-S5: the sign-in page's standing headers and shell carry the hygiene the item names", () => {
  const toml = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  const portalBlock = toml.split('for = "/portal/*"')[1].split("[[headers]]")[0];
  assert.match(portalBlock, /Referrer-Policy = "no-referrer"/);
  assert.match(portalBlock, /Cache-Control = "no-store"/);
  // The portal shell — the sign-in page — loads nothing from a third-party origin itself.
  const shell = fs.readFileSync(new URL("../site/portal/index.html", import.meta.url), "utf8");
  assert.ok(!/<script[^>]+src="https?:/i.test(shell) && !/<link[^>]+href="https?:/i.test(shell), "no third-party resources in the portal shell");
});
