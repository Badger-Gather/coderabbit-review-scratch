/* ops/suite_openredirect.mjs — OPEN-REDIRECT CHECK, Nicholas's direction of 13 November 2026: the Public
 * website's staff sign-in settled its `return` value to a same-site path before use (its reliability bundle,
 * P-3); he directed the same check across SPILL and Connect. This suite is the Connect half's proof.
 *
 * Runs entirely in this process on an in-memory Postgres (BSI_LOCAL_DB), through the routes themselves and,
 * where a request matters, the function's own entry point. Every person and every address is fictional —
 * the registered callbacks below are example.org and loopback names that exist only in this process's
 * environment. Numbered sections, one per surface of the handoff's inventory
 * (Admin/Handoffs/active/CONNECT-OPEN-REDIRECT-HANDOFF-2026-11-13.md):
 *   1 · The website's bridge (publicSsoAuthorize): a supplied address is followed only when it is
 *       byte-identical to a registered callback. The whole hostile battery is refused.
 *   2 · SPILL's bridge (spillSsoAuthorize): the same rule, the same battery.
 *   3 · The two exchanges: a code is worth nothing at any address but the one it was minted for.
 *   4 · Google sign-in's start: the doors' requests are revalidated (doorResume) — a hostile address is
 *       refused outright; Connect's own `next` is dropped unless it is a plain hash route.
 *   5 · The Google callback: even a stored request nobody validated (a row written by hand, which the
 *       real writer cannot produce) can only send the browser to a Connect page.
 *   6 · The Safety Exit address: the one stored destination, judged on save and on read.
 *   7 · The client guards, read as text: the doors follow only the registered address they asked for,
 *       and the Google address is followed only to Google.
 *
 *   node ops/suite_openredirect.mjs
 * Prints "N passed, M failed" — the stdout is the result. It opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
for (const k of ["GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI", "GOOGLE_SIGNIN_DEV_ISSUER",
                 "PUBLIC_SITE_SERVICE_KEYS", "SPILL_SERVICE_KEYS", "PUBLIC_SSO_SECRET", "PUBLIC_SSO_CLIENTS", "PUBLIC_SSO_ISSUER",
                 "SPILL_SSO_SECRET", "SPILL_SSO_CLIENTS", "SPILL_SSO_ISSUER"]) delete process.env[k];
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_openredirect: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nOpen redirects — every address a browser can be sent to, settled first\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet } = await imp("netlify/lib/store.mjs");
const GA = await imp("netlify/lib/google-auth.mjs");
const { signinRoutes, googleCallback } = await imp("netlify/actions/signin.mjs");
const { spillRoutes } = await imp("netlify/actions/spill.mjs");
const { publicSiteRoutes } = await imp("netlify/actions/publicsite.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { seValidDestination, seView, SE_DEFAULT } = await imp("netlify/actions/safetyexit.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

const ORIGIN = "https://home.badgersupports.org";
const REDIRECT = `${ORIGIN}/api/google/callback`;
const PUB_CB = "https://public.example.org/api/auth/callback";
const PUB_CB_LOCAL = "http://localhost:8899/api/auth/callback";
const SPL_CB = "https://spill.example.org/api/auth/callback";
process.env.PUBLIC_SSO_CLIENTS = JSON.stringify({ "badgersupports-public": { redirect: [PUB_CB, PUB_CB_LOCAL] } });
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: [SPL_CB] } });
process.env.PUBLIC_SSO_SECRET = "suite-public-sso-secret-not-real-00000001";
process.env.SPILL_SSO_SECRET = "suite-spill-sso-secret-not-real-000000001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ "suite-public": { secret: "suite-public-key-not-a-secret-anywhere-000001" } });
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ "suite-spill": { secret: "suite-spill-key-not-a-secret-anywhere-0000001" } });

/* The people, all fictional. Dee is a director with a SPILL label, so both doors will talk to her; Sam is a
   super admin, for the Google switch. The addresses typed into Google's start in section 4 use
   badgersupports.org on purpose: Google sign-in takes only wisc.edu and badgersupports.org addresses
   (GOOGLE_DOMAINS), and the pre-commit check will not take wisc.edu ones even when they are invented. */
const DEE = "dee.director@example.edu", SAM = "sam.super@example.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${DEE}, 'Dee Director', 'director', TRUE, FALSE, ${JSON.stringify({ spillRole: "SPILL Student Supporter" })}::jsonb)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SAM}, 'Sam Super', 'super', TRUE, FALSE)`;
const subjOf = async (u) => ((await sql`SELECT subject FROM people WHERE username = ${u}`)[0] || {}).subject;
for (const u of [DEE, SAM]) {
  if (!(await subjOf(u))) await sql`UPDATE people SET subject = ${"subj-" + crypto.randomBytes(6).toString("hex")} WHERE username = ${u}`;
}
const DEE_SESS = { u: DEE, t: "director", a: true, c: "", m: "password" };
const SUPER = { u: SAM, t: "super", a: true, c: "", m: "password" };

const verifier = crypto.randomBytes(40).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
const PUB_REQ = { client: "badgersupports-public", state: "state-openredir-pub1", challenge, redirect: PUB_CB, nonce: "nonce-or-pub" };
const SPL_REQ = { client: "badger-spill", state: "state-openredir-spl1", challenge, redirect: SPL_CB, nonce: "nonce-or-spl" };

/* The hostile battery: every shape the Public fix named, aimed at a bridge that takes an address. */
const hostileFor = (good) => [
  "https://evil.example/cb",                       // another site outright
  "//evil.example/cb",                             // protocol-relative: the browser supplies the scheme
  "/\\evil.example/cb",                            // one slash, one backslash — browsers fold it to two slashes
  "\\\\evil.example\\cb",                          // backslashes only
  "https://public.example.org@evil.example/cb",    // the registered host as credentials, evil as the host
  good + "/extra",                                 // the registered address, walked further
  good + ".evil.example",                          // the registered address as a prefix
  good.replace(/^(https:\/\/)([^/]+)/, (m, s, h) => s + h.toUpperCase()), // the host in another case — not the registered string
  "javascript:alert(1)",                           // a script, not an address
  good + "\r\nSet-Cookie: planted=1",              // header injection through the address
  " " + good + " ",                                // padded with spaces
  "%2f%2fevil.example",                            // encoded protocol-relative
  "",                                              // nothing at all
];

/* ---------------------------------------------------------------- 1 · the website's bridge */
head("1 · publicSsoAuthorize — the supplied address must be a registered callback, exactly");
const pAuth = (redirect, extra = {}) => publicSiteRoutes.publicSsoAuthorize.run({ body: { ...PUB_REQ, redirect, ...extra }, session: DEE_SESS });
const pGood = await pAuth(PUB_CB);
check("the registered callback is answered with itself as the POST address, the code and the state, and no redirect",
  pGood.ok === true && !("redirect" in pGood) && !!pGood.formPost && pGood.formPost.action === PUB_CB && !!pGood.formPost.fields.code && pGood.formPost.fields.state === PUB_REQ.state, JSON.stringify(pGood).slice(0, 200));
check("a second registered callback (the loopback copy) is answered the same way",
  (await pAuth(PUB_CB_LOCAL)).ok === true);
for (const h of hostileFor(PUB_CB)) {
  const r = await pAuth(h);
  check(`refused: ${JSON.stringify(h.length > 64 ? h.slice(0, 64) + "…" : h)}`, r.ok === false && !r.redirect && !r.formPost);
}
check("SPILL's registered callback is refused here — it is not this client's address",
  (await pAuth(SPL_CB)).ok === false);
check("an unknown client is refused even with this bridge's own callback",
  (await publicSiteRoutes.publicSsoAuthorize.run({ body: { ...PUB_REQ, client: "badger-spill", redirect: SPL_CB }, session: DEE_SESS })).ok === false);

/* ---------------------------------------------------------------- 2 · SPILL's bridge */
head("2 · spillSsoAuthorize — the same rule on the other bridge");
const sAuth = (redirect, extra = {}) => spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, redirect, provider: "connect", ...extra }, session: DEE_SESS });
const sGood = await sAuth(SPL_CB);
check("the registered callback is answered with itself as the POST address, the code and the state, and no redirect",
  sGood.ok === true && !("redirect" in sGood) && !!sGood.formPost && sGood.formPost.action === SPL_CB && !!sGood.formPost.fields.code && sGood.formPost.fields.state === SPL_REQ.state, JSON.stringify(sGood).slice(0, 200));
for (const h of hostileFor(SPL_CB)) {
  const r = await sAuth(h);
  check(`refused: ${JSON.stringify(h.length > 64 ? h.slice(0, 64) + "…" : h)}`, r.ok === false && !r.redirect && !r.formPost);
}
check("the website's registered callback is refused here — it is not this client's address",
  (await sAuth(PUB_CB)).ok === false);

/* ---------------------------------------------------------------- 3 · the exchanges */
head("3 · the exchanges — a code is spent at the address it was minted for, and no other");
const pubSigned = (body) => {
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  return new Request(ORIGIN + "/api", { method: "POST", headers: { "content-type": "application/json", "x-public-key-id": "suite-public", "x-public-timestamp": ts, "x-public-nonce": n,
    "x-public-signature": crypto.createHmac("sha256", "suite-public-key-not-a-secret-anywhere-000001").update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url") }, body: raw });
};
const spillSigned = (body) => {
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  return new Request(ORIGIN + "/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-key-id": "suite-spill", "x-spill-timestamp": ts, "x-spill-nonce": n,
    "x-spill-signature": crypto.createHmac("sha256", "suite-spill-key-not-a-secret-anywhere-0000001").update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url") }, body: raw });
};
const mintPub = async () => (await pAuth(PUB_CB)).formPost.fields.code;
const mintSpl = async () => (await sAuth(SPL_CB)).formPost.fields.code;
const xPub = async (code, redirect) => {
  const body = { action: "publicSsoToken", client: PUB_REQ.client, code, verifier, redirect };
  return publicSiteRoutes.publicSsoToken.run({ body, req: pubSigned(body), rawBody: JSON.stringify(body) });
};
const xSpl = async (code, redirect) => {
  const body = { action: "spillSsoToken", client: SPL_REQ.client, code, verifier, redirect };
  return spillRoutes.spillSsoToken.run({ body, req: spillSigned(body), rawBody: JSON.stringify(body) });
};
check("website: an exchange naming an outside address is refused", (await xPub(await mintPub(), "https://evil.example/cb")).ok === false);
check("website: an exchange naming the OTHER registered callback is refused — the stored one is the only one",
  (await xPub(await mintPub(), PUB_CB_LOCAL)).ok === false);
check("website: an exchange naming the minted address succeeds", (await xPub(await mintPub(), PUB_CB)).ok === true);
check("SPILL: an exchange naming an outside address is refused", (await xSpl(await mintSpl(), "https://evil.example/cb")).ok === false);
check("SPILL: an exchange naming the website's callback is refused", (await xSpl(await mintSpl(), PUB_CB)).ok === false);
check("SPILL: an exchange naming the minted address succeeds", (await xSpl(await mintSpl(), SPL_CB)).ok === true);

/* ---------------------------------------------------------------- 4 · Google's start */
head("4 · googleStart — the doors' requests revalidated, Connect's `next` settled");
process.env.GOOGLE_SIGNIN_CLIENT_ID = "123456789012-abcdefghijklmnop.apps.googleusercontent.com";
process.env.GOOGLE_SIGNIN_CLIENT_SECRET = "suite-google-secret-not-real-0001";
process.env.GOOGLE_SIGNIN_REDIRECT_URI = REDIRECT;
const cur = await kvGet(GA.GOOGLE_SETTING_KEY, null);
check("(rig) a super admin switches Google sign-in on",
  (await signinRoutes.adminSetGoogleSignin.run({ body: { enabled: true, reason: "suite", expectedVersion: (cur && cur.version) || 0 }, session: SUPER })).ok === true);
async function api(action, body = {}, ip) {
  const res = await handler(new Request(ORIGIN + "/api", {
    method: "POST", headers: { "content-type": "application/json", ...(ip ? { "x-nf-client-connection-ip": ip } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), {});
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { res, json };
}
let ipN = 0;
const start = (email, door, resume, provider = "") => api("googleStart", { email, door, resume, provider }, `10.7.0.${++ipN}`);
for (const h of ["https://evil.example/cb", "//evil.example/cb", "javascript:alert(1)"]) {
  const r = await start("or-pub@badgersupports.org", "public", { ...PUB_REQ, redirect: h });
  check(`the website's door refuses a start carrying ${JSON.stringify(h)}`, r.json && r.json.ok === false);
}
for (const h of ["https://evil.example/cb", "//evil.example/cb"]) {
  const r = await start("or-spl@badgersupports.org", "spill", { ...SPL_REQ, redirect: h }, "google");
  check(`SPILL's door refuses a start carrying ${JSON.stringify(h)}`, r.json && r.json.ok === false);
}
check("the website's door starts with its registered request", (await start("or-pub@badgersupports.org", "public", PUB_REQ)).json.ok === true);
const NEXT_CASES = [
  ["https://evil.example", ""], ["//evil.example", ""], ["javascript:alert(1)", ""], ["/\\evil.example", ""],
  ["#/signin", ""], ["#/home\r\nX-Plant: 1", ""], ["  #/home  ", ""], ["#/home next", ""],
  ["#/home", "#/home"], ["#/events/abc-123", "#/events/abc-123"],
];
for (const [given, want] of NEXT_CASES) {
  const email = `or-next-${ipN + 1}@badgersupports.org`;
  const r = await start(email, "main", { next: given });
  const row = (await sql`SELECT resume FROM google_signin_attempts WHERE entered_email = ${email}`)[0];
  check(`next ${JSON.stringify(given)} is stored as ${JSON.stringify(want)}`,
    r.json.ok === true && row && row.resume && row.resume.next === want, JSON.stringify(row && row.resume));
}

/* ---------------------------------------------------------------- 5 · the callback */
head("5 · googleCallback — even an unvalidated stored request lands on a Connect page");
const sha256Hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
async function fakeCallback(door, resume) {
  const state = crypto.randomBytes(24).toString("base64url"), binder = crypto.randomBytes(24).toString("base64url");
  await sql`INSERT INTO google_signin_attempts (state_hash, binder_hash, nonce_hash, verifier, entered_email, door, resume, remember, expires_at)
            VALUES (${sha256Hex(state)}, ${sha256Hex(binder)}, ${sha256Hex("n-" + state)}, ${"v-" + state}, ${"or-cb@example.edu"}, ${door},
                    ${JSON.stringify(resume)}::jsonb, FALSE, NOW() + (600 * INTERVAL '1 second'))`;
  const res = await googleCallback(new Request(REDIRECT + "?error=access_denied&state=" + encodeURIComponent(state),
    { method: "GET", headers: { cookie: `${GA.BINDER_COOKIE}=${binder}` } }), {});
  return res.headers.get("location") || "";
}
const locPub = await fakeCallback("public", { ...PUB_REQ, redirect: "https://evil.example/steal" });
check("a stored outside address for the website's door still lands on Connect's own door page",
  locPub.startsWith("/public-sso.html?google=cancelled#") && !locPub.split("#")[0].includes("evil"), locPub);
check("…and the door's own next step refuses that address outright",
  (await pAuth("https://evil.example/steal")).ok === false);
const locSpl = await fakeCallback("spill", { ...SPL_REQ, redirect: "https://evil.example/steal" });
check("a stored outside address for SPILL's door still lands on Connect's own door page",
  locSpl.startsWith("/spill-sso.html?google=cancelled#") && !locSpl.split("#")[0].includes("evil"), locSpl);
const locMain = await fakeCallback("main", { next: "#//evil.example" });
check("Connect's own door, refused at Google, lands on its own sign-in route whatever `next` says",
  locMain === "/?google=cancelled#/signin", locMain);

/* ---------------------------------------------------------------- 6 · the Safety Exit */
head("6 · the Safety Exit destination — judged on save and on read");
for (const h of ["javascript:alert(1)", "data:text/html;base64,PGI+", "http://example.org/", "//evil.example",
                 "/\\evil.example", "https://user:pass@evil.example/", "https://", "", "x".repeat(2050)]) {
  check(`not a destination: ${JSON.stringify(h.length > 48 ? h.slice(0, 48) + "…" : h)}`, seValidDestination(h) === null);
}
check("a plain https address stands, written as the parser writes it", seValidDestination("https://www.google.com") === "https://www.google.com/");
check("a stored value that is not a destination is served as the default, and shown as stored",
  seView({ destination: "javascript:alert(1)" }).destination === SE_DEFAULT && seView({ destination: "javascript:alert(1)" }).stored === "javascript:alert(1)");
check("a stored https address is served as itself", seView({ destination: "https://example.org/leave" }).destination === "https://example.org/leave");

/* ---------------------------------------------------------------- 7 · the client guards */
head("7 · the client guards, read as text");
check("the website's door follows only the address it asked for, as a form answer", (() => {
  /* H-C3, 30 November 2026: the website's door no longer follows a redirect answer at
     all — it submits the form answer, and only when the form's address is exactly the
     one it asked for (sso-door.js › formPost refuses any other before building the form). */
  const pub = fs.readFileSync(path.join(ROOT, "repo/assets/js", "public-sso.js"), "utf8");
  const door = fs.readFileSync(path.join(ROOT, "repo/assets/js", "sso-door.js"), "utf8");
  return pub.includes("SsoDoor.formPost(r.formPost, req.redirect)") && door.includes("fp.action !== expectedAction");
})());
check("SPILL's door follows only an answer that begins with the address it asked for", (() => {
  /* H-C3, 28 November 2026: SPILL's door no longer follows a redirect answer at all — it
     submits the form answer, and only when the form's address is exactly the one it asked
     for (sso-door.js › formPost refuses any other before building the form). */
  const spill = fs.readFileSync(path.join(ROOT, "repo/assets/js", "spill-sso.js"), "utf8");
  const door = fs.readFileSync(path.join(ROOT, "repo/assets/js", "sso-door.js"), "utf8");
  return spill.includes("SsoDoor.formPost(r.formPost, req.redirect)") && door.includes("fp.action !== expectedAction");
})());
const ssoDoorSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/sso-door.js"), "utf8");
check("the shared door follows the Google address only to accounts.google.com",
  /accounts[\\]*\.google[\\]*\.com/.test(ssoDoorSrc) && ssoDoorSrc.includes("GOOGLE_AT.test(url)") && ssoDoorSrc.includes("location.assign(url)"));
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
check("Connect's own form follows the Google address only to accounts.google.com",
  /accounts[\\]*\.google[\\]*\.com/.test(appSrc) && appSrc.includes("location.assign(url)"));

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
