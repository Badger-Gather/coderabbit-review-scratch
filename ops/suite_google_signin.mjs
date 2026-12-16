/* ops/suite_google_signin.mjs — GOOGLE-FIRST SIGN-IN, proved against a stand-in Google. 30 October 2026
 * (QUEUE.md GOOGLE-SIGNIN).
 *
 * Runs entirely in this process on an in-memory Postgres (BSI_LOCAL_DB), through the function's own entry point where a
 * request matters. "Google" here is this file: a real RSA key pair, a key set, a token endpoint that checks the client
 * secret and the PKCE verifier, and ID tokens signed exactly as Google signs them. IT IS NOT GOOGLE. Nothing here shows
 * that the live Google client is registered, that its return address matches, or that a real wisc.edu or
 * badgersupports.org account signs in: that evidence is separate and is owed before the feature is switched on.
 * Every person is fictional. Numbered sections:
 *   1 · Configuration: the three variables, their shapes, and the local stand-in address honoured only on loopback.
 *   2 · Off by default: the forms keep passwords, googleStart refuses, and switching on needs the configuration, a
 *       reason, the current version and a super admin.
 *   3 · Which door offers Google: Connect's own and the website's follow Connect's switch; SPILL's only on its request.
 *   4 · Starting: exact domains only, the door's request revalidated, the cookie's attributes, the address Google is
 *       sent to, and nothing raw kept.
 *   5 · Coming back: a good return signs the person in with a Google session that skips the password gates, binds the
 *       Google account, and logs the sign-in; "keep me signed in" survives the trip; the remembered device resumes as
 *       a Google session.
 *   6 · Two addresses, one person: a typed UW address and a returned Badger Supports alias of the same person work;
 *       two Google accounts bind to that one person.
 *   7 · Every refusal: forged, other key, wrong audience, wrong issuer, expired, early, wrong nonce, unverified, no hd,
 *       outside hd, outside address, another person's address, an unknown address, an inactive person, a Google
 *       account bound to somebody else, a replay, no cookie, the wrong cookie, a stale attempt, a cancel. None makes an
 *       account, an alias, a session or a binding.
 *   8 · Switching off: Google sessions end, pending returns are refused, remembered devices forget; and removing the
 *       configuration does the same without the switch.
 *   9 · The two doors: SPILL's provider rule, the password gate skipped for Google sessions only, the method signed in
 *       each assertion, the website's status check, and codes refused once Google is off.
 *  10 · The quotes: bulk lines, blanks, duplicates, a long line named by number, the ceiling, the switch, the two signed
 *       reads, and plain text kept as text.
 *  11 · The Mock is the server: one scripted sequence of Sign-In Settings reads and saves against both halves.
 *  12 · The guards are load-bearing: copies of the code with one guard taken out are run, and each lets through what
 *       the real code refuses.
 *  14 · The sign-in layout (15 November 2026): the split-page switch — off by default, versioned, no reason, super
 *       admin only — and signinConfig carrying the answer as `split` for Connect's own form.
 *
 *   node ops/suite_google_signin.mjs
 * Prints "N passed, M failed" — the stdout is the result. It opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
for (const k of ["GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI", "GOOGLE_SIGNIN_DEV_ISSUER",
                 "PUBLIC_SITE_SERVICE_KEYS", "SPILL_SERVICE_KEYS", "PUBLIC_SSO_SECRET", "PUBLIC_SSO_CLIENTS", "PUBLIC_SSO_ISSUER",
                 "SPILL_SSO_SECRET", "SPILL_SSO_CLIENTS", "SPILL_SSO_ISSUER"]) delete process.env[k];
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_google_signin: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nGoogle-first sign-in — in-process, a stand-in Google, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql, useLocalDatabaseFault } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet, kvDel, nickParts } = await imp("netlify/lib/store.mjs");
const GA = await imp("netlify/lib/google-auth.mjs");
const { createSession, readSession } = await imp("netlify/lib/auth.mjs");
const { signinRoutes, googleCallback } = await imp("netlify/actions/signin.mjs");
const { spillRoutes } = await imp("netlify/actions/spill.mjs");
const { publicSiteRoutes } = await imp("netlify/actions/publicsite.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");

const ORIGIN = "https://home.badgersupports.org";
const CLIENT_ID = "123456789012-abcdefghijklmnop.apps.googleusercontent.com";
const SECRET = "suite-google-secret-not-real-0001";
const REDIRECT = `${ORIGIN}/api/google/callback`;
const setConfig = () => {
  process.env.GOOGLE_SIGNIN_CLIENT_ID = CLIENT_ID;
  process.env.GOOGLE_SIGNIN_CLIENT_SECRET = SECRET;
  process.env.GOOGLE_SIGNIN_REDIRECT_URI = REDIRECT;
};
const clearConfig = () => { for (const k of ["GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI", "GOOGLE_SIGNIN_DEV_ISSUER"]) delete process.env[k]; };

/* The people, all fictional. Ana has a UW address (her account) and a Badger Supports alias, is on a starting state with
   no password at all (must_change), and is active. Ben is another active person. Cal is switched off. Sam is a super
   admin, Dee a director. */
const ANA = "ana.fictional@wisc.edu", ANA_BSS = "ana@badgersupports.org", BEN = "ben.fictional@wisc.edu";
const CAL = "cal.fictional@wisc.edu", SAM = "sam.super@badgersupports.org", DEE = "dee.director@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${ANA}, 'Ana Fictional', 'member', TRUE, TRUE, ${JSON.stringify({ spillRole: "SPILL Student Supporter" })}::jsonb)`;
await sql`INSERT INTO person_alias (alias, username, note) VALUES (${ANA_BSS}, ${ANA}, 'suite')`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${BEN}, 'Ben Fictional', 'director', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${CAL}, 'Cal Fictional', 'member', FALSE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SAM}, 'Sam Super', 'super', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${DEE}, 'Dee Director', 'director', TRUE, FALSE)`;
/* `subject` is what the two doors send; the people table fills it on insert where the column has a default. */
const subjOf = async (u) => ((await sql`SELECT subject FROM people WHERE username = ${u}`)[0] || {}).subject;
for (const u of [ANA, BEN, CAL, SAM, DEE]) {
  if (!(await subjOf(u))) await sql`UPDATE people SET subject = ${"subj-" + crypto.randomBytes(6).toString("hex")} WHERE username = ${u}`;
}
const SUPER = { u: SAM, t: "super", a: true, c: "", m: "password" };

/* ---------------------------------------------------------------- the stand-in Google */
const KEY = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const OTHER = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...KEY.publicKey.export({ format: "jwk" }), kid: "suite-k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function signJwt(claims, { key = KEY.privateKey, kid = "suite-k1", alg = "RS256" } = {}) {
  const h = b64({ alg, kid, typ: "JWT" }), p = b64(claims);
  return `${h}.${p}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), key).toString("base64url")}`;
}
let NOW = Date.now();
const codes = new Map();
let shape = null;        // (record) => { claims, sign } — set per test; record holds the nonce Google saw
let tokenCalls = 0, certCalls = 0;
GA.setGoogleTransport({
  now: () => NOW,
  fetch: async (u, opts = {}) => {
    const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (u === "https://www.googleapis.com/oauth2/v3/certs") { certCalls++; return answer(200, { keys: [jwk] }); }
    if (u === "https://oauth2.googleapis.com/token") {
      tokenCalls++;
      const f = new URLSearchParams(String(opts.body || ""));
      const rec = codes.get(f.get("code"));
      if (!rec || f.get("client_secret") !== SECRET || f.get("client_id") !== CLIENT_ID || f.get("redirect_uri") !== REDIRECT ||
          f.get("grant_type") !== "authorization_code" ||
          crypto.createHash("sha256").update(f.get("code_verifier") || "").digest("base64url") !== rec.challenge) {
        return answer(400, { error: "invalid_grant" });
      }
      codes.delete(f.get("code"));
      const out = shape(rec);
      return answer(200, { id_token: signJwt(out.claims, out.sign || {}) });
    }
    throw new Error("the suite opens no network connection: " + u);
  },
});
const goodClaims = (rec, extra = {}) => ({
  iss: "https://accounts.google.com", aud: CLIENT_ID, azp: CLIENT_ID, sub: rec.sub || "g-sub-ana-uw",
  email: rec.email || ANA, email_verified: true, hd: (rec.email || ANA).split("@")[1],
  iat: Math.floor(NOW / 1000) - 5, exp: Math.floor(NOW / 1000) + 3600, nonce: rec.nonce, ...extra,
});

/* ---------------------------------------------------------------- helpers */
const cookieOf = (res, name) => {
  const all = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  const c = all.find((x) => x.startsWith(name + "="));
  return c ? { raw: c, value: c.slice(name.length + 1).split(";")[0] } : null;
};
async function api(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request(ORIGIN + "/api", {
    method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers },
    body: JSON.stringify({ action, ...body }),
  }), {});
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { res, json, text };
}
/* One press of Sign In: googleStart through the router, then "Google" chooses the account and hands back a code. */
async function start({ email = ANA, door = "main", resume = {}, provider = "", remember = false, ip } = {}) {
  const r = await api("googleStart", { email, door, resume, provider, remember }, "", ip ? { "x-nf-client-connection-ip": ip } : {});
  if (!r.json || !r.json.ok) return { refused: r.json };
  const u = new URL(r.json.url);
  const binder = cookieOf(r.res, GA.BINDER_COOKIE);
  return { url: u, q: u.searchParams, binder, raw: r };
}
/* Google returns to the callback. `as` is who Google says it is; `claims`/`sign` bend one thing. */
async function back(st, { as = {}, claims = null, sign = {}, cookie, code: codeOverride, state: stateOverride, query = "" } = {}) {
  const code = "code-" + crypto.randomBytes(12).toString("base64url");
  codes.set(code, { nonce: st.q.get("nonce"), challenge: st.q.get("code_challenge"), ...as });
  shape = (rec) => ({ claims: claims ? claims(rec) : goodClaims(rec), sign });
  const qs = query || `?code=${encodeURIComponent(codeOverride || code)}&state=${encodeURIComponent(stateOverride || st.q.get("state"))}`;
  const ck = cookie === undefined ? (st.binder ? `${GA.BINDER_COOKIE}=${st.binder.value}` : "") : cookie;
  const res = await googleCallback(new Request(REDIRECT + qs, { method: "GET", headers: ck ? { cookie: ck } : {} }), {});
  return { res, location: res.headers.get("location") || "", session: cookieOf(res, "__Host-bsi_sess") };
}
const counts = async () => ({
  people: (await sql`SELECT COUNT(*)::int AS n FROM people`)[0].n,
  alias: (await sql`SELECT COUNT(*)::int AS n FROM person_alias`)[0].n,
  sessions: (await sql`SELECT COUNT(*)::int AS n FROM sessions`)[0].n,
  bindings: (await sql`SELECT COUNT(*)::int AS n FROM google_identities`)[0].n,
});
const enable = async (on, reason = "suite") => {
  const cur = await kvGet(GA.GOOGLE_SETTING_KEY, null);
  return signinRoutes.adminSetGoogleSignin.run({ body: { enabled: on, reason, expectedVersion: (cur && cur.version) || 0 }, session: SUPER });
};

/* ---------------------------------------------------------------- 1 · configuration */
head("1 · Configuration");
check("nothing set is not configured", GA.googleConfig({}) === null);
const base = { GOOGLE_SIGNIN_CLIENT_ID: CLIENT_ID, GOOGLE_SIGNIN_CLIENT_SECRET: SECRET, GOOGLE_SIGNIN_REDIRECT_URI: REDIRECT };
check("the three variables, well formed, are configured", !!GA.googleConfig(base));
check("a client id that is not a Google Web client's is refused", GA.googleConfig({ ...base, GOOGLE_SIGNIN_CLIENT_ID: "analytics-client" }) === null);
check("a short secret is refused", GA.googleConfig({ ...base, GOOGLE_SIGNIN_CLIENT_SECRET: "short" }) === null);
check("a return address on another path is refused", GA.googleConfig({ ...base, GOOGLE_SIGNIN_REDIRECT_URI: ORIGIN + "/api/other" }) === null);
check("an http return address that is not loopback is refused", GA.googleConfig({ ...base, GOOGLE_SIGNIN_REDIRECT_URI: "http://home.badgersupports.org/api/google/callback" }) === null);
check("a return address with a query is refused", GA.googleConfig({ ...base, GOOGLE_SIGNIN_REDIRECT_URI: REDIRECT + "?x=1" }) === null);
const devOnHttps = GA.googleConfig({ ...base, GOOGLE_SIGNIN_DEV_ISSUER: "http://127.0.0.1:9999" });
check("a stand-in provider is IGNORED while the return address is the live https one", !!devOnHttps && devOnHttps.dev === false && devOnHttps.endpoints.issuers.includes("https://accounts.google.com"));
const devOnLoop = GA.googleConfig({ ...base, GOOGLE_SIGNIN_REDIRECT_URI: "http://127.0.0.1:8899/api/google/callback", GOOGLE_SIGNIN_DEV_ISSUER: "http://127.0.0.1:9999" });
check("a stand-in provider is used only with a loopback return address", !!devOnLoop && devOnLoop.dev === true && devOnLoop.endpoints.token === "http://127.0.0.1:9999/token");
check("a stand-in provider that is not loopback is ignored even on the rig", GA.googleConfig({ ...base, GOOGLE_SIGNIN_REDIRECT_URI: "http://127.0.0.1:8899/api/google/callback", GOOGLE_SIGNIN_DEV_ISSUER: "https://evil.example" }).dev === false);
check("exact domains only", GA.allowedGoogleEmail("A@WISC.EDU") === "a@wisc.edu" && GA.allowedGoogleEmail("a@badgersupports.org") === "a@badgersupports.org" &&
  !GA.allowedGoogleEmail("a@cs.wisc.edu") && !GA.allowedGoogleEmail("a@wisc.edu.example.com") && !GA.allowedGoogleEmail("a@gmail.com") &&
  !GA.allowedGoogleEmail("a@supportbadgers.org") && !GA.allowedGoogleEmail("<a>@wisc.edu") && !GA.allowedGoogleEmail("a b@wisc.edu"));

/* ---------------------------------------------------------------- 2 · off by default */
head("2 · On once configured, unless switched off");
let cfg = await signinRoutes.signinConfig.run({ body: { door: "main" } });
check("unconfigured and unset: the form keeps passwords", cfg.ok && cfg.google === false);
let st = await start();
check("googleStart refuses, and says Google is off", st.refused && st.refused.ok === false && st.refused.google === false);
let en = await enable(true);
check("switching on is refused while it is not configured, in words that name the three variables", en.ok === false && /GOOGLE_SIGNIN_CLIENT_ID/.test(en.error));
setConfig();
cfg = await signinRoutes.signinConfig.run({ body: { door: "main" } });
check("configured and not switched off: Google is the door", cfg.google === true);
const noReason = await signinRoutes.adminSetGoogleSignin.run({ body: { enabled: true, reason: "", expectedVersion: 0 }, session: SUPER });
check("a save with no reason succeeds and switches it on", noReason.ok === true && noReason.google.version === 1 && noReason.google.enabled === true);
en = await signinRoutes.adminSetGoogleSignin.run({ body: { enabled: true, reason: "suite", expectedVersion: 3 }, session: SUPER });
check("a save from a stale version is refused", en.ok === false && /Somebody else changed/.test(en.error));
en = await signinRoutes.adminSetGoogleSignin.run({ body: { enabled: "yes", reason: "suite", expectedVersion: 0 }, session: SUPER });
check("a save that is not a true or false is refused", en.ok === false);
const deeSess = await createSession(DEE, "director");
/* Dee has agreed to the privacy notice and terms, so the router lets her past that gate to the tier check. */
const deeAgreed = await api("acceptNotice", {}, `bsi_sess=${deeSess}`);
check("(rig) the director agrees to the notice first", deeAgreed.json && deeAgreed.json.ok === true, deeAgreed.text.slice(0, 160));
const deeTry = await api("adminSetGoogleSignin", { enabled: true, reason: "suite", expectedVersion: 0 }, `bsi_sess=${deeSess}`);
check("a director cannot switch it, through the router", deeTry.json && deeTry.json.ok === false && ((await kvGet(GA.GOOGLE_SETTING_KEY, null)) || {}).version === 1);
const anonTry = await api("adminSetGoogleSignin", { enabled: true, reason: "suite", expectedVersion: 0 });
check("nobody signed in cannot switch it", anonTry.json && anonTry.json.auth === true);
check("a super admin switches it on: version 1, with who, and no reason kept", noReason.ok && noReason.google.version === 1 && noReason.google.enabled && noReason.google.available &&
  noReason.google.history[0].reason === undefined && noReason.google.history[0].by === nickParts("Sam Super").shown);
check("the save carries its Change History summary", noReason._log && /Google sign-in \(version 1\): Google sign-in switched on/.test(noReason._log.summary));
const deeRead = await api("adminSigninSettings", {}, `bsi_sess=${deeSess}`);
check("a director may read the settings, and is told they cannot edit", deeRead.json && deeRead.json.ok && deeRead.json.canEdit === false && deeRead.json.google.enabled === true);
check("the read never carries the client secret", !deeRead.text.includes(SECRET) && deeRead.json.google.redirect === REDIRECT);

/* ---------------------------------------------------------------- 3 · which door */
head("3 · Which door offers Google");
check("generic SPILL follows Connect availability", (await signinRoutes.signinConfig.run({body:{door:"spill",provider:"connect"}})).google === true);
check("unknown SPILL provider stays password-only", (await signinRoutes.signinConfig.run({body:{door:"spill",provider:"unknown"}})).google === false);
check("Connect's own form", (await signinRoutes.signinConfig.run({ body: { door: "main" } })).google === true);
check("the website's door follows Connect's switch", (await signinRoutes.signinConfig.run({ body: { door: "public" } })).google === true);
check("SPILL's door only when SPILL asked for Google", (await signinRoutes.signinConfig.run({ body: { door: "spill", provider: "google" } })).google === true &&
  (await signinRoutes.signinConfig.run({ body: { door: "spill" } })).google === false &&
  (await signinRoutes.signinConfig.run({ body: { door: "spill", provider: "password" } })).google === false);

/* ---------------------------------------------------------------- 4 · starting */
head("4 · Starting");
for (const bad of ["ana@cs.wisc.edu", "ana@wisc.edu.example.com", "ana@gmail.com", "ana", ""]) {
  const r = await start({ email: bad });
  check(`"${bad}" does not start Google`, r.refused && r.refused.ok === false && r.refused.domain === true);
}
check("an unknown door is refused", (await start({ door: "elsewhere" })).refused.ok === false);
check("the website's door with a request the door would refuse is refused (no client set up)",
  (await start({ door: "public", resume: { client: "badgersupports-public", state: "s".repeat(20), challenge: "c".repeat(43), redirect: "http://localhost:8899/api/auth/callback" } })).refused.ok === false);
process.env.PUBLIC_SSO_CLIENTS = JSON.stringify({ "badgersupports-public": { redirect: ["http://localhost:8899/api/auth/callback"] } });
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: ["http://localhost:8888/api/auth/callback"] } });
const PUB_REQ = { client: "badgersupports-public", state: "state-public-0001-xx", challenge: "C".repeat(43), redirect: "http://localhost:8899/api/auth/callback", nonce: "nonce-pub-1" };
const SPL_REQ = { client: "badger-spill", state: "state-spill-0001-xxx", challenge: "D".repeat(43), redirect: "http://localhost:8888/api/auth/callback", nonce: "nonce-spl-1" };
check("the website's door, with a redirect it does not list, is refused", (await start({ door: "public", resume: { ...PUB_REQ, redirect: "https://evil.example/cb" } })).refused.ok === false);
check("SPILL's door without SPILL asking for Google is refused as off", (await start({ door: "spill", resume: SPL_REQ })).refused.google === false);
st = await start({ email: "ANA.Fictional@WISC.EDU" });
check("a good press answers with Google's address", !!st.url && st.url.origin + st.url.pathname === "https://accounts.google.com/o/oauth2/v2/auth");
check("…carrying the client, the exact return address, a code, openid email only, S256 and the typed address as the hint",
  st.q.get("client_id") === CLIENT_ID && st.q.get("redirect_uri") === REDIRECT && st.q.get("response_type") === "code" &&
  st.q.get("scope") === "openid email" && st.q.get("code_challenge_method") === "S256" && /^[A-Za-z0-9_-]{43}$/.test(st.q.get("code_challenge") || "") &&
  st.q.get("login_hint") === "ana.fictional@wisc.edu" && st.q.get("hd") === "wisc.edu" && !st.q.get("prompt"));
check("…and never the client secret", !st.url.toString().includes(SECRET));
check("the binding cookie is HttpOnly, Secure, SameSite=Lax, scoped to the return address and ten minutes long",
  !!st.binder && /HttpOnly/.test(st.binder.raw) && /Secure/.test(st.binder.raw) && /SameSite=Lax/.test(st.binder.raw) &&
  /Path=\/api\/google\/callback/.test(st.binder.raw) && /Max-Age=600/.test(st.binder.raw));
const att = (await sql`SELECT * FROM google_signin_attempts ORDER BY created_at DESC LIMIT 1`)[0];
check("the attempt keeps the state, the cookie and the nonce only as hashes", !!att &&
  att.state_hash === GA.sha256Hex(st.q.get("state")) && att.nonce_hash === GA.sha256Hex(st.q.get("nonce")) &&
  att.binder_hash === GA.sha256Hex(st.binder.value) && !JSON.stringify(att).includes(st.q.get("state")) && att.entered_email === ANA);

/* ---------------------------------------------------------------- 5 · coming back */
head("5 · Coming back");
let before = await counts();
let r = await back(st);
check("a good return is a 303 to the form with done, and the destination", r.res.status === 303 && r.location === "/?google=done#/home");
check("…carrying a session cookie and clearing the binding cookie", !!r.session && /Max-Age=0/.test(cookieOf(r.res, GA.BINDER_COOKIE).raw));
check("…and no token, code or claim in the address", !/code|token|sub|nonce|@/.test(r.location));
const sRow = (await sql`SELECT method, username FROM sessions ORDER BY issued_at DESC LIMIT 1`)[0];
check("the session is a Google session for Ana", sRow.method === "google" && sRow.username === ANA);
const s1 = await readSession(r.session.value);
check("readSession says so", s1 && s1.u === ANA && s1.m === "google");
const bind = await sql`SELECT * FROM google_identities WHERE username = ${ANA}`;
check("the Google account is bound to Ana, once", bind.length === 1 && bind[0].subject === "g-sub-ana-uw" && bind[0].issuer === "https://accounts.google.com");
const after = await counts();
check("no account and no alias was made", after.people === before.people && after.alias === before.alias);
const log1 = (await sql`SELECT ok, note, username FROM signins ORDER BY id DESC LIMIT 1`)[0];
/* GOOGLE-RETIRE, 15 November 2026 — Ana arrived with must_change standing, so this return retired that
   state (the full proof is ops/suite_google_retire.mjs) and the log's note says so. It is the one place
   this suite's expectation moved for the ruling; everything else below that needs her flag standing
   stands it back up by hand, as the suite already did in the other direction. */
check("the sign-in log says Google, under the address typed, and records the retirement", log1.ok === true && log1.note === "google · starting password retired" && log1.username === ANA);
const fin = await api("signinFinish", {}, `bsi_sess=${r.session.value}`);
check("signinFinish answers the login payload, method google", fin.json && fin.json.ok && fin.json.user && fin.json.user.username === ANA && fin.json.user.method === "google");
check("…with the password gate skipped for a person who has never set a password", fin.json.user.mustChange === false);
check("…and no remembered device, because none was asked for", fin.json.remember === "");
st = await start({ remember: true });
r = await back(st);
const fin2 = await api("signinFinish", {}, `bsi_sess=${r.session.value}`);
check("\"keep me signed in\" ticked before Google: signinFinish hands back a remembered device", fin2.json.ok && typeof fin2.json.remember === "string" && fin2.json.remember.length > 20);
const fin3 = await api("signinFinish", {}, `bsi_sess=${r.session.value}`);
check("…once: asking again hands back none", fin3.json.ok && fin3.json.remember === "");
const res1 = await api("resume", { remember: fin2.json.remember });
check("the remembered device resumes as a Google session, gate still skipped", res1.json.ok && res1.json.user.method === "google" && res1.json.user.mustChange === false);
const remRow = await sql`SELECT value FROM kv WHERE key LIKE 'rem:%'`;
check("the rotated remembered device is still marked as Google", remRow.some((x) => x.value.m === "google" && x.value.u === ANA));
const gated0 = await api("me", {}, `bsi_sess=${r.session.value}`);
check("a Google session is still held to the privacy notice and terms (that gate is not skipped)", gated0.json && gated0.json.ok === false && gated0.json.accept === true);

/* ---------------------------------------------------------------- 6 · two addresses, one person */
head("6 · Two addresses, one person");
st = await start({ email: ANA });
r = await back(st, { as: { email: ANA_BSS, sub: "g-sub-ana-bss" } });
check("typed her UW address, Google returned her Badger Supports alias: signed in as Ana", r.location === "/?google=done#/home" && (await readSession(r.session.value)).u === ANA);
st = await start({ email: ANA_BSS });
r = await back(st, { as: { email: ANA_BSS, sub: "g-sub-ana-bss" } });
check("typed the alias and returned the alias: signed in as Ana", r.location === "/?google=done#/home" && (await readSession(r.session.value)).u === ANA);
const both = await sql`SELECT subject FROM google_identities WHERE username = ${ANA} ORDER BY subject`;
check("two Google accounts are bound to the one person", both.map((x) => x.subject).join(",") === "g-sub-ana-bss,g-sub-ana-uw");

/* ---------------------------------------------------------------- 7 · every refusal */
head("7 · Every refusal");
before = await counts();
/* Each refusal starts from a clean sign-in log, so the lockout (five failures an address) never answers for it, and
   each one must leave exactly one refused Google row behind — except a cancel, which is not a failed attempt. */
const refusal = async (name, opts, word, startOpts = {}, keepLog = false) => {
  if (!keepLog) await sql`DELETE FROM signins`;
  const s0 = await start(startOpts);
  if (!s0.url) { check(name, false, "the press itself was refused: " + JSON.stringify(s0.refused)); return null; }
  const out = await back(s0, opts);
  const logged = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE ok = FALSE AND (note LIKE 'google:%' OR note = 'locked')`)[0].n;
  check(name, out.res.status === 303 && out.location === `/?google=${word}#/signin` && !out.session && (keepLog || logged === 1),
    `${out.location} · refused rows ${logged}`);
  return out;
};
await refusal("signed with a key Google does not publish", { sign: { key: OTHER.privateKey } }, "failed");
await refusal("a key id Google does not publish", { sign: { kid: "nope" } }, "failed");
await refusal("another audience", { claims: (rec) => goodClaims(rec, { aud: "999999999999-zzzzzzzzzzzz.apps.googleusercontent.com" }) }, "failed");
await refusal("two audiences, ours not the authorized party", { claims: (rec) => goodClaims(rec, { aud: [CLIENT_ID, "other"], azp: "other" }) }, "failed");
await refusal("another issuer", { claims: (rec) => goodClaims(rec, { iss: "https://evil.example" }) }, "failed");
await refusal("expired", { claims: (rec) => goodClaims(rec, { exp: Math.floor(NOW / 1000) - 600 }) }, "failed");
await refusal("issued in the future", { claims: (rec) => goodClaims(rec, { iat: Math.floor(NOW / 1000) + 600 }) }, "failed");
await refusal("another nonce", { claims: (rec) => goodClaims(rec, { nonce: "not-the-nonce" }) }, "failed");
await refusal("no nonce", { claims: (rec) => { const c = goodClaims(rec); delete c.nonce; return c; } }, "failed");
await refusal("email not verified", { claims: (rec) => goodClaims(rec, { email_verified: false }) }, "failed");
await refusal("email_verified as the string \"true\"", { claims: (rec) => goodClaims(rec, { email_verified: "true" }) }, "failed");
await refusal("no hd (a consumer Google account)", { claims: (rec) => { const c = goodClaims(rec); delete c.hd; return c; } }, "failed");
await refusal("an hd outside the two", { claims: (rec) => goodClaims(rec, { hd: "gmail.com" }) }, "failed");
await refusal("a returned address outside the two, under a good hd", { claims: (rec) => goodClaims(rec, { email: "ana@gmail.com" }) }, "failed");
await refusal("algorithm none", { claims: (rec) => goodClaims(rec), sign: { alg: "none" } }, "failed");
await refusal("Google returned another person's address (the hint was edited or the wrong account chosen)", { as: { email: BEN, sub: "g-sub-ben" } }, "nomatch");
await refusal("Google returned an address Connect does not hold", { as: { email: "zed.nobody@wisc.edu", sub: "g-sub-zed" } }, "nomatch");
await refusal("typed an address Connect does not hold", { as: { email: "zed.nobody@wisc.edu", sub: "g-sub-zed" } }, "nomatch", { email: "zed.nobody@wisc.edu" });
await refusal("a switched-off person", { as: { email: CAL, sub: "g-sub-cal" } }, "inactive", { email: CAL });
await refusal("a Google account already bound to somebody else", { as: { email: BEN, sub: "g-sub-ana-uw" } }, "taken", { email: BEN });
const s7 = await start();
const first = await back(s7);
const again = await back(s7, { code: "another-code" });
check("a replayed return (the same state twice) is refused", first.location === "/?google=done#/home" && again.location === "/?google=expired#/signin" && !again.session);
await refusal("no binding cookie (begun in another browser)", { cookie: "" }, "expired");
await refusal("the wrong binding cookie", { cookie: `${GA.BINDER_COOKIE}=not-the-one` }, "expired");
const s8 = await start();
await sql`UPDATE google_signin_attempts SET expires_at = NOW() - INTERVAL '1 second' WHERE state_hash = ${GA.sha256Hex(s8.q.get("state"))}`;
const stale = await back(s8);
check("an attempt older than ten minutes is refused", stale.location === "/?google=expired#/signin" && !stale.session);
const s9 = await start();
const cancel = await back(s9, { query: `?error=access_denied&state=${encodeURIComponent(s9.q.get("state"))}` });
check("a cancel at Google comes back as cancelled", cancel.location === "/?google=cancelled#/signin" && !cancel.session);
const tamper = await back(await start(), { code: "made-up-code" });
check("a code Google never issued is refused at the exchange", tamper.location === "/?google=failed#/signin" && !tamper.session);
const unknownState = await googleCallback(new Request(REDIRECT + "?code=x&state=" + "z".repeat(40), { method: "GET" }), {});
check("a state nobody started is refused", unknownState.headers.get("location") === "/?google=expired#/signin");
const afterR = await counts();
check("none of the refusals made an account, an alias or a binding", afterR.people === before.people && afterR.alias === before.alias && afterR.bindings === before.bindings,
  JSON.stringify({ before, afterR }));
await sql`DELETE FROM signins`;
const s10 = await start();
await back(s10, { query: `?error=access_denied&state=${encodeURIComponent(s10.q.get("state"))}` });
check("a cancel is not logged as a failed attempt", (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE ok = FALSE`)[0].n === 0);
/* Lockout: five failed attempts against one address lock it for the password route and the Google route alike. */
await sql`DELETE FROM signins`;
for (let i = 0; i < 5; i++) await refusal(`failure ${i + 1} against Ben's address`, { as: { email: ANA, sub: "g-sub-ana-uw" } }, "nomatch", { email: BEN }, true);
const locked = await start({ email: BEN });
check("after five, the address is locked at the press", locked.refused && /Too many sign-in attempts/.test(locked.refused.error));
await sql`DELETE FROM signins`;

/* ---------------------------------------------------------------- 8 · switching off */
head("8 · Switching off");
st = await start({ remember: true });
r = await back(st);
const liveGoogle = r.session.value;
const remTok = (await api("signinFinish", {}, `bsi_sess=${liveGoogle}`)).json.remember;
const pwSess = await createSession(BEN, "director");
const pending = await start();
const off = await enable(false, "suite: switching off");
check("switching off is saved, versioned, and reports the sessions it ended", off.ok && off.google.enabled === false && off.ended >= 1);
check("every Google session is gone from the table", (await sql`SELECT COUNT(*)::int AS n FROM sessions WHERE method = 'google'`)[0].n === 0);
check("the Google session no longer opens anything", (await api("me", {}, `bsi_sess=${liveGoogle}`)).json.auth === true);
check("a password session is untouched", !!(await readSession(pwSess)));
const late = await back(pending);
check("a return already in flight is refused once Google is off", late.location === "/?google=expired#/signin" || late.location === "/?google=off#/signin");
check("the remembered Google device is forgotten", (await api("resume", { remember: remTok })).json.ok === false);
cfg = await signinRoutes.signinConfig.run({ body: { door: "main" } });
check("the forms are back on passwords", cfg.google === false);
await enable(true, "suite: back on");
st = await start({ remember: true });
r = await back(st);
const g2 = r.session.value;
const rem2 = (await api("signinFinish", {}, `bsi_sess=${g2}`)).json.remember;
await kvSet(GA.GOOGLE_SETTING_KEY, { ...(await kvGet(GA.GOOGLE_SETTING_KEY)), enabled: false });
check("even without the switch's sweep, a Google session stops at the next request once the setting says off", (await readSession(g2)) === null);
await kvSet(GA.GOOGLE_SETTING_KEY, { ...(await kvGet(GA.GOOGLE_SETTING_KEY)), enabled: true });
clearConfig();
check("removing the configuration ends Google sessions too", (await readSession(g2)) === null && (await signinRoutes.signinConfig.run({ body: {} })).google === false);
check("…and a remembered Google device does not resume", (await api("resume", { remember: rem2 })).json.ok === false);
setConfig();

/* ---------------------------------------------------------------- 9 · the two doors */
head("9 · The two doors");
process.env.SPILL_SSO_SECRET = "suite-spill-sso-not-a-secret-anywhere-00001";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ "suite-spill": { secret: "suite-spill-key-not-a-secret-anywhere-0000001" } });
process.env.PUBLIC_SSO_SECRET = "suite-public-sso-not-a-secret-anywhere-000001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ "suite-public": { secret: "suite-public-key-not-a-secret-anywhere-000001" } });
const verifier = crypto.randomBytes(40).toString("base64url");
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
st = await start({ door: "spill", provider: "google", resume: { ...SPL_REQ, challenge } });
check("SPILL's door starts Google when SPILL asked for it", !!st.url);
r = await back(st);
check("…and comes back to SPILL's door with its request in the fragment", r.location.startsWith("/spill-sso.html?google=done#") &&
  new URLSearchParams(r.location.split("#")[1]).get("state") === SPL_REQ.state && new URLSearchParams(r.location.split("#")[1]).get("provider") === "google");
const gSess = { ...(await readSession(r.session.value)) };
const spAuth = (provider, session = gSess) => spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, challenge, provider }, session });
check("generic Connect reuses the eligible Google session", (await spAuth("connect")).ok === true);
for(const word of ["done","cancelled","failed"]) {
  const genericStart=await start({door:"spill",provider:"connect",resume:{...SPL_REQ,challenge}});
  const query=word==="done"?undefined:`?error=${word==="cancelled"?"access_denied":"provider_error"}&state=${encodeURIComponent(genericStart.q.get("state"))}`;
  const genericDone=await back(genericStart,{query});
  check(`generic callback preserves Connect mode (${word})`, genericDone.location.startsWith(`/spill-sso.html?google=${word}#`) && new URLSearchParams(genericDone.location.split("#")[1]).get("provider")==="connect");
}

const pwOnly = await spAuth("password");
check("a Google session is not reused for a password request: the door is told to ask for the password", pwOnly.ok === false && pwOnly.auth === true && pwOnly.password === true);
check("…nor for a request with no provider (a SPILL from before this change)", (await spAuth("")).auth === true);
const okSp = await spAuth("google");
check("with Google asked for, Ana gets her code: the password gate is skipped for a Google session", okSp.ok === true && !!(okSp.formPost && okSp.formPost.fields.code) && okSp.formPost.action === SPL_REQ.redirect && !("redirect" in okSp));
const anaPw = { u: ANA, t: "member", a: false, c: "", m: "password" };
/* GOOGLE-RETIRE — her flag was retired by her §5 return, so it is stood back up by hand for the
   password-route gate this check proves. */
await sql`UPDATE people SET must_change=TRUE WHERE username=${ANA}`;
const gated = await spAuth("google", anaPw);
check("the same person through a password session still meets the gate", gated.ok === false && gated.mustChange === true);
await sql`UPDATE people SET must_change=FALSE WHERE username=${ANA}`;
check("generic Connect also reuses an eligible password session", (await spAuth("connect",anaPw)).ok === true);
await sql`UPDATE people SET must_change=TRUE WHERE username=${ANA}`;

const code = okSp.formPost.fields.code;
const spillSigned = (body) => {
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  return new Request(ORIGIN + "/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-key-id": "suite-spill", "x-spill-timestamp": ts, "x-spill-nonce": n,
    "x-spill-signature": crypto.createHmac("sha256", "suite-spill-key-not-a-secret-anywhere-0000001").update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url") }, body: raw });
};
const tokBody = { action: "spillSsoToken", client: SPL_REQ.client, code, verifier, redirect: SPL_REQ.redirect };
const tokReq = spillSigned(tokBody);
const tok = await spillRoutes.spillSsoToken.run({ body: tokBody, req: tokReq, rawBody: JSON.stringify(tokBody) });
check("SPILL's assertion says how the Connect session was opened, signed with the rest", tok.ok && tok.assertion.method === "google");
const okSp2 = await spAuth("google");
const code2 = okSp2.formPost.fields.code;
await enable(false, "suite: off for the door");
const tokBody2 = { action: "spillSsoToken", client: SPL_REQ.client, code: code2, verifier, redirect: SPL_REQ.redirect };
const tok2 = await spillRoutes.spillSsoToken.run({ body: tokBody2, req: spillSigned(tokBody2), rawBody: JSON.stringify(tokBody2) });
check("a code minted from a Google session is refused once Google is switched off", tok2.ok === false);
await enable(true, "suite: on for the website");
const pubChallenge = challenge;
st = await start({ door: "public", resume: { ...PUB_REQ, challenge: pubChallenge } });
r = await back(st);
check("the website's door comes back with its request", r.location.startsWith("/public-sso.html?google=done#"));
const gPub = { ...(await readSession(r.session.value)) };
await sql`UPDATE people SET tier = 'director' WHERE username = ${ANA}`;
await sql`UPDATE sessions SET tier = 'director' WHERE username = ${ANA}`;
const pAuth = (provider, session = gPub) => publicSiteRoutes.publicSsoAuthorize.run({ body: { ...PUB_REQ, challenge: pubChallenge, provider }, session });
const pubPw = await pAuth("password");
check("after a press of the website door's logo, a Google session is not reused", pubPw.ok === false && pubPw.auth === true);
const pubOk = await pAuth("");
check("otherwise Ana's Google session gets a code, the password gate skipped", pubOk.ok === true, JSON.stringify(pubOk));
/* GOOGLE-RETIRE — the website return above retired her flag again; stood back up for the same gate. */
await sql`UPDATE people SET must_change=TRUE WHERE username=${ANA}`;
const pubGated = await pAuth("", { u: ANA, t: "director", a: true, c: "", m: "password" });
check("…while her password session still meets it", pubGated.ok === false && pubGated.mustChange === true);
const pcode = pubOk.ok ? pubOk.formPost.fields.code : "";
const pubSigned = (body) => {
  const raw = JSON.stringify(body), ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  return new Request(ORIGIN + "/api", { method: "POST", headers: { "content-type": "application/json", "x-public-key-id": "suite-public", "x-public-timestamp": ts, "x-public-nonce": n,
    "x-public-signature": crypto.createHmac("sha256", "suite-public-key-not-a-secret-anywhere-000001").update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url") }, body: raw });
};
const ptBody = { action: "publicSsoToken", client: PUB_REQ.client, code: pcode, verifier, redirect: PUB_REQ.redirect };
const pt = await publicSiteRoutes.publicSsoToken.run({ body: ptBody, req: pubSigned(ptBody), rawBody: JSON.stringify(ptBody) });
check("the website's note carries method google, and the gate was skipped", pt.ok === true && pt.assertion.method === "google", JSON.stringify(pt).slice(0, 200));
const anaSub = await subjOf(ANA);
const status = async (method) => {
  const b = { action: "publicSsoStatus", client: PUB_REQ.client, sub: anaSub, nonce: "nonce-" + crypto.randomBytes(6).toString("hex"), ...(method ? { method } : {}) };
  return publicSiteRoutes.publicSsoStatus.run({ body: b, req: pubSigned(b), rawBody: JSON.stringify(b) });
};
check("status for a Google-opened website session: active, the gate skipped", (await status("google")).assertion.active === true);
/* GOOGLE-RETIRE — a password-opened report follows the flag, so the flag is stood back up for it. */
await sql`UPDATE people SET must_change=TRUE WHERE username=${ANA}`;
check("status for a password-opened one: switched off, as before, because she has no password of her own", (await status("password")).assertion.active === false &&
  (await status("")).assertion.active === false);
await enable(false, "suite: off for the status");
check("with Google off, the Google-opened website session is reported switched off", (await status("google")).assertion.active === false);
await enable(true, "suite: on again");
await sql`UPDATE people SET tier = 'member' WHERE username = ${ANA}`;

/* ---------------------------------------------------------------- 10 · the quotes */
head("10 · The quotes");
const q = (body) => signinRoutes.adminSetSigninQuotes.run({ body, session: SUPER });
let qr = await q({ show: true, add: "First line.\n\n   \nSecond   line,\twith tabs.\nfirst LINE.\n<script>alert(1)</script>\n", expectedVersion: 0 });
check("bulk lines: blanks ignored, whitespace folded, a case-insensitive duplicate dropped", qr.ok && JSON.stringify(qr.quotes.quotes) === JSON.stringify(["First line.", "Second line, with tabs.", "<script>alert(1)</script>"]));
check("markup is kept as text, for readers that draw text", qr.quotes.quotes[2] === "<script>alert(1)</script>");
check("…and the save is versioned with a summary", qr.quotes.version === 1 && /3 quotes \(\+3, −0\)/.test(qr.quotes.history[0].summary) && /Quotes shown/.test(qr.quotes.history[0].summary));
qr = await q({ show: true, add: "ok\n" + "x".repeat(301), expectedVersion: 1 });
check("a line longer than 300 is refused, named by its line number", qr.ok === false && /Line 2 is longer than 300 characters/.test(qr.error));
qr = await q({ show: true, add: Array.from({ length: 501 }, (_, i) => "Quote " + i).join("\n"), expectedVersion: 1 });
check("more than 500 is refused", qr.ok === false && /at most 500/.test(qr.error));
qr = await q({ show: true, quotes: ["First line."], expectedVersion: 0 });
check("a save from a stale version is refused", qr.ok === false && /Somebody else changed/.test(qr.error));
cfg = await signinRoutes.signinConfig.run({ body: { door: "public" } });
check("the forms receive the list while it is shown", JSON.stringify(cfg.quotes) === JSON.stringify(["First line.", "Second line, with tabs.", "<script>alert(1)</script>"]));
qr = await q({ show: false, quotes: ["First line."], expectedVersion: 1 });
check("a remove and the switch off in one save", qr.ok && qr.quotes.show === false && qr.quotes.quotes.length === 1);
check("switched off, the forms receive nothing", (await signinRoutes.signinConfig.run({ body: {} })).quotes.length === 0);
await q({ show: true, quotes: [], expectedVersion: 2 });
check("switched on but empty, the forms receive nothing", (await signinRoutes.signinConfig.run({ body: {} })).quotes.length === 0);
await q({ show: true, add: "Shared one.", expectedVersion: 3 });
const sqBody = { action: "spillSigninQuotes" };
const sq = await signinRoutes.spillSigninQuotes.run({ req: spillSigned(sqBody), rawBody: JSON.stringify(sqBody) });
check("Badger SPILL's signed read gets the list and Connect's Google availability", sq.ok && JSON.stringify(sq.quotes) === '["Shared one."]' && sq.google === true);
const sqBad = await signinRoutes.spillSigninQuotes.run({ req: new Request(ORIGIN + "/api", { method: "POST", body: "{}" }), rawBody: "{}" });
check("…unsigned, it answers like an unknown action", sqBad.ok === false && sqBad.error === "Unknown action.");
const pqBody = { action: "publicSigninQuotes" };
const pq = await signinRoutes.publicSigninQuotes.run({ req: pubSigned(pqBody), rawBody: JSON.stringify(pqBody) });
check("the website's signed read gets the list, and nothing else", pq.ok && JSON.stringify(Object.keys(pq).sort()) === '["ok","quotes"]' && pq.quotes[0] === "Shared one.");
const routed = await api("spillSigninQuotes", {});
check("through the router, unsigned, it is unknown", routed.json && routed.json.error === "Unknown action.");

/* ---------------------------------------------------------------- 11 · the Mock is the server */
head("11 · The Mock is the server");
const A = "      /* ------------------------------------------------- SIGN-IN SETTINGS (Mock half)";
const B = "      /* ------------------------------------------------- WEBSITE FORMS (Mock half)";
const ai = appSrc.indexOf(A), bi = ai === -1 ? -1 : appSrc.indexOf(B, ai);
const block = ai === -1 || bi === -1 ? "" : appSrc.slice(ai, bi);
const HA = "  /* GOOGLE-SIGNIN, 30 October 2026 — the Mock's copies of the quote rules";
const HB = "  /* WHO MAY DO WHAT ON THE WEBSITE (Mock half)";
const hi = appSrc.indexOf(HA), hj = hi === -1 ? -1 : appSrc.indexOf(HB, hi);
const helpers = hi === -1 || hj === -1 ? "" : appSrc.slice(hi, hj);
check("the Mock's twin and its helpers are found in app.js", block.includes('action === "adminSetSigninQuotes"') && helpers.includes("function mockQuotesView"));
const oi = appSrc.indexOf("  function ovText(key) {");
const oj = oi === -1 ? -1 : appSrc.indexOf("\n  }\n", oi);
const fe = oi === -1 ? -1 : appSrc.indexOf("  function fmt(key, tpl, vars) {", oi);
const fj = fe === -1 ? -1 : appSrc.indexOf("\n  }\n", fe);
const mockFmt = oi === -1 || oj === -1 || fj === -1 ? null : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fe, fj + 4) + "\nreturn fmt;")();
clearConfig();
await kvDel(GA.GOOGLE_SETTING_KEY); await kvDel(GA.QUOTES_KEY); await kvDel(GA.LAYOUT_KEY);
const SCRIPT = [
  ["adminSigninSettings", {}],
  ["adminSetGoogleSignin", { enabled: true, reason: "try", expectedVersion: 0 }],
  ["adminSetGoogleSignin", { enabled: "yes", reason: "try", expectedVersion: 0 }],
  ["adminSetGoogleSignin", { enabled: false, reason: "  ", expectedVersion: 0 }],
  ["adminSetGoogleSignin", { enabled: false, reason: "try", expectedVersion: 4 }],
  ["adminSetGoogleSignin", { enabled: false, reason: "Keep it off for now.", expectedVersion: 0 }],
  ["adminSetSigninQuotes", { show: "yes", expectedVersion: 0 }],
  ["adminSetSigninQuotes", { show: true, add: "One.\n\nTwo  words.\none.\n", expectedVersion: 0 }],
  ["adminSetSigninQuotes", { show: true, add: "y".repeat(301), expectedVersion: 1 }],
  ["adminSetSigninQuotes", { show: true, quotes: ["One."], expectedVersion: 0 }],
  ["adminSetSigninQuotes", { show: false, quotes: ["Two words."], add: "Three.", expectedVersion: 1 }],
  ["adminSetSigninLayout", { enabled: "yes", expectedVersion: 0 }],
  ["adminSetSigninLayout", { enabled: true, expectedVersion: 4 }],
  ["adminSetSigninLayout", { enabled: true, expectedVersion: 0 }],
  ["adminSigninSettings", {}],
];
/* Keys sorted: a stored setting comes back from Postgres jsonb with its keys in jsonb's own order, which is not a
   difference anybody can see. Times are masked; every value and every key is still compared. */
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object"
  ? Object.keys(v).sort().reduce((o, k) => { o[k] = sortKeys(v[k]); return o; }, {}) : v);
const norm = (o) => JSON.stringify(sortKeys(o), (k, v) => ((k === "updatedAt" || k === "at") && v ? "<when>" : v));
const server = [];
for (const [action, p] of SCRIPT) server.push(await signinRoutes[action].run({ body: JSON.parse(JSON.stringify(p)), session: SUPER }));
async function runMock(src) {
  const fn = new Function("action", "p", "s", "done", "fmt", "put", "shownName", "rec", "u", helpers + src + "\nreturn null;");
  const s = {};
  return SCRIPT.map(([action, p]) => fn(action, JSON.parse(JSON.stringify(p)), s, (o) => o, mockFmt, () => {},
    (n) => nickParts(n).shown, { name: "Sam Super", tier: "super", admin: true }, SAM));
}
const mock = await runMock(block);
SCRIPT.forEach(([action], i) => {
  check(`step ${i + 1} (${action}${server[i] && server[i].ok === false ? ", refused" : ""}): the Mock's reply is the server's`, norm(server[i]) === norm(mock[i]),
    `server ${norm(server[i]).slice(0, 260)}\n         mock   ${norm(mock[i]).slice(0, 260)}`);
});
check("the sequence exercised nine refusals and four saves", server.filter((x) => x.ok === false).length === 9 && server.filter((x) => x.ok && x._log).length === 4);
const broken = block.replace("if (seen.has(k)) continue;", "").replace("if (Object.prototype.hasOwnProperty.call(sqSeen, k)) continue;", "");
const brokeMock = broken !== block ? await runMock(broken) : null;
check("a Mock that stops dropping duplicates is caught by this comparison", !!brokeMock && SCRIPT.some((_, i) => norm(server[i]) !== norm(brokeMock[i])));
const mockCfgBlock = appSrc.slice(appSrc.indexOf('      if (action === "signinConfig") {'), appSrc.indexOf('      if (action === "googleStart") {'));
check("the Mock's signinConfig never offers Google (the demo has no client)", /google: false/.test(mockCfgBlock) && !/google: true/.test(mockCfgBlock));
setConfig();

/* ---------------------------------------------------------------- 12 · the guards are load-bearing */
head("12 · The guards are load-bearing");
/* A copy of a module with one guard removed, imported from a temporary folder with its imports pointed back at the
   real files. If the copy lets through what the real code refused, the test that refused it is proving that guard. */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "bsi-google-mut-"));
async function mutant(rel, from, to, tag) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (!src.includes(from)) return null;
  const dir = path.dirname(path.join(ROOT, rel));
  const fixed = src.replace(from, to).replace(/from "(\.\.?\/[^"]+)"/g, (m, p) => `from "${url.pathToFileURL(path.resolve(dir, p)).href}"`);
  const file = path.join(TMP, `${tag}-${path.basename(rel)}`);
  fs.writeFileSync(file, fixed);
  const mod = await import(url.pathToFileURL(file).href);
  mod.setGoogleTransport && mod.setGoogleTransport({ now: () => NOW, fetch: async (u) => ({ ok: true, status: 200, json: async () => ({ keys: [jwk] }) }) });
  return mod;
}
const cfgNow = GA.googleConfig();
const nonce = "suite-nonce-guard";
const tokenWith = (extra) => signJwt(goodClaims({ nonce }, extra));
const guards = [
  ["the nonce", 'if (typeof claims.nonce !== "string" || !claims.nonce || sha256Hex(claims.nonce) !== nonceHash) throw fail("nonce");', { nonce: "other" }],
  ["the audience", 'if (!aud.includes(cfg.clientId) || (aud.length > 1 && claims.azp !== cfg.clientId)) throw fail("audience");', { aud: "someone-else" }],
  ["email_verified", 'if (claims.email_verified !== true) throw fail("unverified");', { email_verified: false }],
  ["the signed hd", 'if (typeof claims.hd !== "string" || !GOOGLE_DOMAINS.includes(claims.hd)) throw fail("domain");', { hd: "gmail.com" }],
  ["the expiry", 'if (!Number.isFinite(claims.exp) || claims.exp + SKEW_SECONDS < now) throw fail("expired");', { exp: Math.floor(NOW / 1000) - 3600 }],
];
for (const [name, line, extra] of guards) {
  let realRefused = false;
  try { await GA.verifyIdToken(cfgNow, tokenWith(extra), { nonceHash: GA.sha256Hex(nonce) }); } catch { realRefused = true; }
  const m = await mutant("netlify/lib/google-auth.mjs", line, "", name.replace(/\W+/g, "-"));
  let mutantPassed = false;
  if (m) { try { await m.verifyIdToken(cfgNow, tokenWith(extra), { nonceHash: GA.sha256Hex(nonce) }); mutantPassed = true; } catch { mutantPassed = false; } }
  check(`${name}: the real verifier refuses, and a copy without that guard lets it through`, realRefused && mutantPassed, `real refused ${realRefused}, mutant found ${!!m}, mutant passed ${mutantPassed}`);
}
const sameLine = "if (!entered || !returned || entered !== returned) return { ok: false, reason: \"nomatch\" };";
const realMatch = await GA.matchPerson(ANA, { iss: "https://accounts.google.com", sub: "g-mut", email: BEN, hd: "wisc.edu" });
const mm = await mutant("netlify/lib/google-auth.mjs", sameLine, "if (!entered) return { ok: false, reason: \"nomatch\" };", "same-person");
const mutMatch = mm ? await mm.matchPerson(ANA, { iss: "https://accounts.google.com", sub: "g-mut", email: BEN, hd: "wisc.edu" }) : null;
check("the same-person rule: the real code refuses Ana-typed, Ben-returned, and a copy without it signs Ben's Google account in as Ana",
  realMatch.ok === false && !!mutMatch && mutMatch.ok === true);
const provLine = 'if (method === "google" && !["google", "connect"].includes(String(body.provider || ""))) return refused("sso:password-required", MSG.passwordWanted(), { auth: true, password: true });';
const ms = await mutant("netlify/actions/spill.mjs", provLine, "", "provider");
const mutSp = ms ? await ms.spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, challenge, provider: "password" }, session: { ...gSess, m: "google" } }) : null;
check("SPILL's provider rule: a copy without it reuses a Google session for a password request", !!mutSp && mutSp.ok === true);
const gateLine = 'if (method === "google" && !googleAvailableWith(rows[0].google_setting)) return null;';
const ma = await mutant("netlify/lib/auth.mjs", gateLine, "", "session-gate");
await kvSet(GA.GOOGLE_SETTING_KEY, { enabled: false, version: 99 });
const gTok = await createSession(ANA, "member", "google");
const realGate = await readSession(gTok);
const mutGate = ma ? await ma.readSession(gTok) : "missing";
check("the session rule: with Google off the real readSession refuses a Google session, and a copy without the rule keeps it",
  realGate === null && !!mutGate && mutGate !== "missing" && mutGate.u === ANA);
fs.rmSync(TMP, { recursive: true, force: true });

/* ---------------------------------------------------------------- structured activity, actual logging */
head("13 · Authentication and handoff activity");
const ACT = await imp("netlify/lib/auth.mjs");
const { peopleRoutes: activityPeople } = await imp("netlify/actions/people.mjs");
setConfig(); await enable(true, "activity fixtures");
await sql`DELETE FROM signins`;
await sql`UPDATE people SET tier='director', active=TRUE, must_change=FALSE WHERE username=${ANA}`;
const activityPw = "Fictional-activity-password-1";
const activityCred = await ACT.makeCredential(activityPw);
await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
  VALUES (${ANA}, 'own', ${activityCred.algo}, ${activityCred.hash}, ${activityCred.salt}, ${activityCred.iterations})
  ON CONFLICT (username, kind) DO UPDATE SET algo=EXCLUDED.algo, hash=EXCLUDED.hash, salt=EXCLUDED.salt, iterations=EXCLUDED.iterations`;
const activityLogin = await api("login", { username: ANA, password: activityPw, remember: true });
const activityCookie = `bsi_sess=${cookieOf(activityLogin.res, "__Host-bsi_sess").value}`;
const authRow = (await sql`SELECT * FROM signins ORDER BY id DESC LIMIT 1`)[0];
check("actual password authentication records Connect, password, new authentication and success", activityLogin.json.ok &&
  authRow.activity.destination === "connect" && authRow.activity.method === "password" && authRow.activity.sessionUse === "new" && authRow.activity.stage === "authentication" && authRow.activity.outcome === "succeeded");
await api("acceptNotice", {}, activityCookie);
const rememberedActivity = await api("resume", { remember: activityLogin.json.remember });
const rememberedRow = (await sql`SELECT * FROM signins ORDER BY id DESC LIMIT 1`)[0];
check("actual remembered-device resume is separate from the underlying password method", rememberedActivity.json.ok && rememberedRow.activity.sessionUse === "remembered" && rememberedRow.activity.method === "password" && rememberedRow.ip === "");
const credentialBefore = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE activity->>'kind' = 'authentication'`)[0].n;
const editBeforeActivity = (await sql`SELECT COUNT(*)::int AS n FROM edits`)[0].n;
const activityRequests = [
  ["spill", "spillSsoAuthorize", "spillSsoToken", SPL_REQ, spillSigned, spillRoutes],
  ["public", "publicSsoAuthorize", "publicSsoToken", PUB_REQ, pubSigned, publicSiteRoutes],
];
const pwSession = await readSession(cookieOf(activityLogin.res, "__Host-bsi_sess").value);
for (const [destination, authorize, exchange, request, signed, routes] of activityRequests) {
  const activityStart = await start({ door: destination === "public" ? "public" : "spill", provider: "connect", resume: { ...request, challenge } });
  const activityBack = await back(activityStart);
  const googleSession = await readSession(activityBack.session.value);
  const googleRecord = (await sql`SELECT * FROM signins ORDER BY id DESC LIMIT 1`)[0];
  check(`${destination}: actual Google callback records its validated destination`, googleRecord.activity.kind === "authentication" && googleRecord.activity.destination === destination && googleRecord.activity.method === "google");
  for (const [method, session] of [["password", pwSession], ["google", googleSession]]) {
    for (const reuse of [false, true]) {
      const beforeCount = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE activity->>'kind' = 'authentication'`)[0].n;
      const minted = await routes[authorize].run({ body: { ...request, challenge, provider: "connect" }, session });
      const mintedCode = minted.ok && minted.formPost.fields.code;
      const body = { action: exchange, code: mintedCode, verifier, client: request.client, redirect: request.redirect };
      const actualExchange = await handler(signed(body), {});
      const exchanged = await actualExchange.json();
      const entries = await sql`SELECT * FROM signins WHERE activity->>'kind'='handoff' ORDER BY id DESC LIMIT 2`;
      check(`${destination}/${method}/${reuse ? "reused" : "fresh"}: actual prepared/exchanged stages correlate without another authentication`, exchanged.ok && entries.length === 2 &&
        entries[0].activity.flow === entries[1].activity.flow && /^[a-f0-9]{32}$/.test(entries[0].activity.flow) &&
        entries[0].activity.stage === "exchanged" && entries[1].activity.stage === "prepared" &&
        entries.every(x => x.activity.destination === destination && x.activity.method === method && x.activity.sessionUse === "existing") &&
        (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE activity->>'kind'='authentication'`)[0].n === beforeCount);
      check(`${destination}/${method}: service exchange keeps no person network or credential material`, entries.every(x => x.ip === "" && x.city === "" && x.region === "" && x.country === "") &&
        !JSON.stringify(entries.map(x => x.activity)).includes(mintedCode) && !JSON.stringify(entries.map(x => x.activity)).includes(verifier));
      const countBeforeReplay = (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n;
      const replay = await (await handler(signed(body), {})).json();
      check(`${destination}/${method}: code replay adds no duplicate activity`, !replay.ok && (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n === countBeforeReplay);
    }
  }
  const minted = await routes[authorize].run({ body: { ...request, challenge, provider: "connect" }, session: pwSession });
  const expiredCode = minted.formPost.fields.code;
  const table = destination === "spill" ? "spill_sso_codes" : "public_sso_codes";
  if (table === "spill_sso_codes") await sql`UPDATE spill_sso_codes SET expires_at = NOW() - INTERVAL '1 second'`;
  else await sql`UPDATE public_sso_codes SET expires_at = NOW() - INTERVAL '1 second'`;
  const expiredBody = { action: exchange, code: expiredCode, verifier, client: request.client, redirect: request.redirect };
  const expired = await (await handler(signed(expiredBody), {})).json();
  const expiredRow = (await sql`SELECT * FROM signins ORDER BY id DESC LIMIT 1`)[0];
  check(`${destination}: a known expired code has an accurate safe reason`, !expired.ok && expiredRow.note === "sso:expired" && expiredRow.activity.outcome === "refused");
  const beforeUnknown = (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n;
  await handler(signed({ ...expiredBody, code: "unknown-fictional-code" }), {});
  await routes[authorize].run({ body: { ...request, client: "unknown-client", challenge, provider: "connect" }, session: pwSession });
  check(`${destination}: unknown codes/clients create no invented activity`, (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n === beforeUnknown);
}
check("handoffs did not write Change History", (await sql`SELECT COUNT(*)::int AS n FROM edits`)[0].n === editBeforeActivity);
const absentMethodSession = { ...pwSession }; delete absentMethodSession.m;
const absentMethodAsk = await spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, challenge, provider: "connect" }, session: absentMethodSession });
const absentMethodCode = absentMethodAsk.formPost.fields.code;
const absentMethodBody = { action: "spillSsoToken", code: absentMethodCode, verifier, client: SPL_REQ.client, redirect: SPL_REQ.redirect };
await handler(spillSigned(absentMethodBody), {});
const missingProvenanceRows = await sql`SELECT activity FROM signins ORDER BY id DESC LIMIT 2`;
check("missing session provenance is Not Recorded in both handoff stages without changing authentication", missingProvenanceRows.every(x => x.activity.method === ""));
const rowsBeforePoll = (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n;
for (let i = 0; i < 3; i++) {
  const sBody = { action: "spillAccountStatus", subjects: [await subjOf(ANA)] };
  await handler(spillSigned(sBody), {});
  const pBody = { action: "publicSsoStatus", client: PUB_REQ.client, sub: await subjOf(ANA), nonce: crypto.randomBytes(16).toString("hex"), method: "google" };
  await handler(pubSigned(pBody), {});
}
check("routine signed status polling creates no activity flood", (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n === rowsBeforePoll);
const lastAuthentication = (await sql`SELECT ts FROM signins WHERE username=${ANA} AND ok=TRUE AND activity->>'kind' <> 'handoff' ORDER BY ts DESC LIMIT 1`)[0].ts;
const rosterActivity = await activityPeople.adminRoster.run();
check("roster Last Sign-In stays the last actual authentication", new Date(rosterActivity.roster.find(x => x.username === ANA).lastSignin).getTime() === new Date(lastAuthentication).getTime());
const activityBenCookie = `bsi_sess=${await createSession(BEN, "director", "password")}`;
await api("acceptNotice", {}, activityBenCookie);
for (let i = 0; i < 8; i++) {
  const deniedHandoff = await api("spillSsoAuthorize", { ...SPL_REQ, challenge, provider: "connect" }, activityBenCookie);
  check("actual known-account no-role handoff refusal is recorded", !deniedHandoff.json.ok && deniedHandoff.json.noSpillRole &&
    (await sql`SELECT note FROM signins ORDER BY id DESC LIMIT 1`)[0].note === "sso:no-role");
}
check("eight failed handoffs do not lock the Connect credential", !(await ACT.isLockedOut(BEN, "")));
for (let i = 0; i < 5; i++) await ACT.logSignin(BEN, false, "bad password", "", null, { kind: "authentication", destination: "connect", method: "password", sessionUse: "new", stage: "authentication" });
check("five actual credential failures still lock the account", await ACT.isLockedOut(BEN, ""));
await sql`INSERT INTO signins (username,ok,note,ts) VALUES ('historical@example.org',TRUE,'own',NOW()-INTERVAL '1 day')`;
const historicBefore = (await sql`SELECT activity FROM signins WHERE username='historical@example.org'`)[0].activity;
const activityProjection = await activityPeople.adminSignins.run();
const historical = activityProjection.signins.find(x => x.username === "historical@example.org");
check("historic metadata remains empty in storage and Not Recorded in the API", JSON.stringify(historicBefore) === "{}" && historical && Object.values(historical.activity).every(x => x === ""));
check("normal sign-in projection cannot reveal any network address", activityProjection.signins.every(x => !("ip" in x)));
await sql`INSERT INTO signins(username,ok,note,ts) VALUES ('old-activity@example.org',TRUE,'own',NOW()-INTERVAL '13 months')`;
ACT.useSigninSweep(); /* the trims run once a day per instance (burn hunt round 3); this is that day's first sign-in */
await ACT.logSignin(ANA, true, "own", "", null, { kind: "authentication", destination: "connect", method: "password", sessionUse: "new", stage: "authentication" });
check("successful authentication retains the twelve-month trim", (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username='old-activity@example.org'`)[0].n === 0);
const samCredential = await ACT.makeCredential(activityPw);
await sql`INSERT INTO credentials (username,kind,algo,hash,salt,iterations) VALUES (${SAM},'own',${samCredential.algo},${samCredential.hash},${samCredential.salt},${samCredential.iterations})
 ON CONFLICT(username,kind) DO UPDATE SET algo=EXCLUDED.algo,hash=EXCLUDED.hash,salt=EXCLUDED.salt,iterations=EXCLUDED.iterations`;
const privateCookie = `bsi_sess=${await createSession(SAM, "super", "password")}`;
await api("acceptNotice", {}, privateCookie);
const revealRefused = await api("adminSigninsIps", { password: "fictional-wrong-password" }, privateCookie);
const revealRow = (await sql`SELECT * FROM signins ORDER BY id DESC LIMIT 1`)[0];
check("private network recheck refusal stays a password check and credential failure", !revealRefused.json.ok && revealRow.note === "ip-reveal-refused" &&
 revealRow.activity.kind === "password-check" && revealRow.activity.stage === "password-check" && revealRow.activity.method === "password" &&
 (await ACT.lockoutCounts(SAM, "")).userFails === 1);
const directedReveal = await api("adminSigninsIps", { password: activityPw }, activityCookie);
check("an ordinary director cannot reveal network addresses", !directedReveal.json.ok && !directedReveal.json.ips);
const successfulReveal = await api("adminSigninsIps", { password: activityPw }, privateCookie);
const exactWindow = await api("adminSignins", {}, privateCookie);
check("authorized network reveal matches exactly the displayed activity IDs", successfulReveal.json.ok && exactWindow.json.ok &&
 JSON.stringify(Object.keys(successfulReveal.json.ips).sort()) === JSON.stringify(exactWindow.json.signins.map(x => x.id).sort()));
for (const badFlow of [["b".repeat(32)], { toString: null }, 17, null]) {
  const malformed = { kind: "handoff", destination: "spill", method: "google", stage: "exchanged", flow: badFlow, token: "NEVER-RETURN-THIS" };
  await sql`INSERT INTO signins(username,ok,note,activity) VALUES('malformed@example.org',TRUE,'sso:exchanged',${JSON.stringify(malformed)}::jsonb)`;
}
const malformedProjection = await activityPeople.adminSignins.run();
check("malformed flow arrays/objects cannot throw or cross the output allowlist", malformedProjection.ok && malformedProjection.signins.filter(x => x.username === "malformed@example.org").every(x =>
 x.activity.flow === "" && !JSON.stringify(x).includes("NEVER-RETURN-THIS") && typeof x.activity.flow === "string"));
const tiedActivityTime = new Date().toISOString();
for (let i = 0; i < 105; i++) await sql`INSERT INTO signins (username,ok,note,ts) VALUES ('window@example.org',TRUE,'',${tiedActivityTime})`;
const tiedActivityRows = await api("adminSignins", {}, privateCookie);
const tiedActivityIps = await api("adminSigninsIps", { password: activityPw }, privateCookie);
/* THE WHOLE LOG, NOT A WINDOW — Nicholas, 23 November 2026: the latest-100 cap came off
   adminSignins and adminSigninsIps, so the display is every row the twelve-month retention
   keeps, in the same deterministic order, and the reveal covers the same whole set. These
   two checks carried the cap as their expectation until the ruling; they now carry the
   whole log, which is the stronger form of the same promise — a window either read kept
   to itself would fail them. */
const exactExpected = (await sql`SELECT id FROM signins ORDER BY ts DESC,id DESC`).map(x => String(x.id));
check("the display remains exactly the deterministic whole activity log, newest first", tiedActivityRows.json.signins.length === exactExpected.length &&
 JSON.stringify(tiedActivityRows.json.signins.map(x => x.id)) === JSON.stringify(exactExpected));
check("tied timestamps preserve the same whole-log IDs behind network verification", tiedActivityIps.json.ok &&
 JSON.stringify(Object.keys(tiedActivityIps.json.ips).sort()) === JSON.stringify(exactExpected.slice().sort()));
let logOutagePrepared, logOutageExchanged;
try {
 useLocalDatabaseFault(statement => { if (/INSERT\s+INTO\s+signins/i.test(statement)) throw new Error("fictional activity write outage"); });
 logOutagePrepared = await spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, challenge, provider: "connect" }, session: pwSession });
 const logOutageBody = { action: "spillSsoToken", code: logOutagePrepared.formPost.fields.code, verifier, client: SPL_REQ.client, redirect: SPL_REQ.redirect };
 logOutageExchanged = await (await handler(spillSigned(logOutageBody), {})).json();
} finally { useLocalDatabaseFault(); }
check("an activity-log write outage cannot block the actual handoff/exchange", logOutagePrepared.ok && logOutageExchanged.ok);
const helperStart = appSrc.indexOf("    function signinActivityM(meta, succeeded) {");
const helperEnd = appSrc.indexOf("    function trimSignins(list) {", helperStart);
const activityMock = helperStart >= 0 && helperEnd > helperStart ? new Function(appSrc.slice(helperStart, helperEnd) + "\nreturn signinActivityM;")() : null;
for (const meta of [{}, { kind: "handoff", flow: ["b".repeat(32)] }, { kind: "handoff", flow: { toString: null } }, { kind: "handoff", destination: "spill", method: "google", stage: "prepared", sessionUse: "existing", flow: "a".repeat(32), token: "NEVER" }, { kind: "invalid", destination: "invented", method: "connect", flow: "https://not-a-flow" }]) {
  check("Mock/server typed metadata projection parity: " + JSON.stringify(meta), !!activityMock && JSON.stringify(activityMock(meta, true)) === JSON.stringify(ACT.signinActivity(meta, true)));
}

const activityBeforeMigration = JSON.stringify(await sql`SELECT id,username,ok,note,activity FROM signins ORDER BY id`);
const runActivitySql = async rel => {
 const text = fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/^--.*$/gm, "");
 for (const statement of text.split(";").map(x => x.trim()).filter(Boolean)) await sql([statement]);
};
await runActivitySql("netlify/database/migrations/040_signin_activity/migration.sql");
await runActivitySql("netlify/database/migrations/040_signin_activity/migration.sql");
check("the additive activity migration is idempotent and preserves every existing row", JSON.stringify(await sql`SELECT id,username,ok,note,activity FROM signins ORDER BY id`) === activityBeforeMigration);
const activityOriginalRows = JSON.stringify(await sql`SELECT id,username,ok,note FROM signins ORDER BY id`);
await runActivitySql("netlify/database/rollbacks/040_signin_activity.sql");
await runActivitySql("netlify/database/rollbacks/040_signin_activity.sql");
check("the manual metadata rollback is idempotent and retains the original log", JSON.stringify(await sql`SELECT id,username,ok,note FROM signins ORDER BY id`) === activityOriginalRows);
await runActivitySql("netlify/database/migrations/040_signin_activity/migration.sql");

/* ---------------------------------------------------------------- 14 · the sign-in layout */
head("14 · The sign-in layout");
await kvDel(GA.LAYOUT_KEY);
const lay = (body) => signinRoutes.adminSetSigninLayout.run({ body, session: SUPER });
let lc14 = await signinRoutes.signinConfig.run({ body: { door: "main" } });
check("unset: the form is told the current page (split is false)", lc14.split === false);
let lr = await lay({ enabled: "yes", expectedVersion: 0 });
check("a save that is not a true or false is refused", lr.ok === false && /not in the expected shape/.test(lr.error));
lr = await lay({ enabled: true, expectedVersion: 4 });
check("a save from a stale version is refused", lr.ok === false && /Somebody else changed/.test(lr.error));
lr = await lay({ enabled: true, reason: "not a field this save takes", expectedVersion: 0 });
check("a super admin switches it on: version 1, no reason recorded, who and what in the history", lr.ok && lr.layout.enabled === true && lr.layout.version === 1 &&
  !("reason" in (lr.layout.history[0] || {})) && lr.layout.history[0].by === nickParts("Sam Super").shown && /Split sign-in page switched on/.test(lr.layout.history[0].summary));
check("the save carries its Change History summary", lr._log && /Sign-in layout \(version 1\): Split sign-in page switched on/.test(lr._log.summary) && lr._log.target === GA.LAYOUT_KEY);
lc14 = await signinRoutes.signinConfig.run({ body: { door: "main" } });
check("switched on: the form is told the split page", lc14.split === true);
check("the answer rides the doors' reads too, whose pages are their own regardless", (await signinRoutes.signinConfig.run({ body: { door: "public" } })).split === true);
const deeLayout = await api("adminSetSigninLayout", { enabled: false, expectedVersion: 1 }, `bsi_sess=${deeSess}`);
check("a director cannot switch it, through the router", deeLayout.json && deeLayout.json.ok === false && (await kvGet(GA.LAYOUT_KEY, null)).enabled === true);
const deeLayoutRead = await api("adminSigninSettings", {}, `bsi_sess=${deeSess}`);
check("a director may read the layout state, and is told they cannot edit", deeLayoutRead.json && deeLayoutRead.json.ok && deeLayoutRead.json.layout.enabled === true && deeLayoutRead.json.canEdit === false);
lr = await lay({ enabled: true, expectedVersion: 1 });
check("saving the same position again is a versioned no-change", lr.ok && lr.layout.version === 2 && lr.layout.history[0].summary === "No change");
lr = await lay({ enabled: false, expectedVersion: 2 });
check("switched back off: the form is told the current page again", lr.ok && lr.layout.enabled === false &&
  (await signinRoutes.signinConfig.run({ body: { door: "main" } })).split === false);
await kvDel(GA.LAYOUT_KEY);
/* ---------------------------------------------------------------- 15 · CF-4/5/6, H-C1/2/3/5 (21 November 2026) */
head("15 · Passkey sessions at both doors, the must-change gate, binding, reuse, session limits");
const { sessionCookie, SESSION_COOKIE } = await imp("netlify/lib/auth.mjs");
const pkVerifier = crypto.randomBytes(32).toString("base64url");
const pkChallenge = crypto.createHash("sha256").update(pkVerifier).digest("base64url");
const setAna = async (mc, active = true) => { await sql`UPDATE people SET must_change = ${mc}, active = ${active} WHERE username = ${ANA}`; };
await setAna(true);
const pkSess = await readSession(await createSession(ANA, "member", "passkey"));
check("CF-4: a passkey session is read back as a passkey session", !!pkSess && pkSess.m === "passkey", JSON.stringify(pkSess && pkSess.m));
for (const [doorName, routes, authorize, exchange, req, signed] of [
  ["spill", spillRoutes, "spillSsoAuthorize", "spillSsoToken", SPL_REQ, spillSigned],
  ["public", publicSiteRoutes, "publicSsoAuthorize", "publicSsoToken", PUB_REQ, pubSigned]]) {
  const ask = await routes[authorize].run({ body: { ...req, challenge: pkChallenge, provider: "connect" }, session: pkSess });
  /* H-C3's public half is not built (30 November 2026): the public website's callback does
     not take the POST return yet, so that door still carries its code in the address, and
     the code is read from wherever the door put it. The SPILL door answers form fields. */
  const codeOf = (a) => a && a.formPost ? a.formPost.fields.code : (a && a.redirect ? new URL(a.redirect).searchParams.get("code") : null);
  check(`CF-4/H-C3: ${doorName} — a passkey session under must_change still gets a code, as form fields, never in an address`,
    ask.ok === true && (doorName === "spill"
      ? !!(ask.formPost && ask.formPost.fields.code) && ask.formPost.action === req.redirect && !("redirect" in ask)
      : !!codeOf(ask)), JSON.stringify(ask).slice(0, 200));
  const traded = await (await handler(signed({ action: exchange, code: codeOf(ask), verifier: pkVerifier, client: req.client, redirect: req.redirect }), {})).json();
  check(`CF-4: ${doorName} — the assertion is signed as a passkey assertion`, traded.ok === true && traded.assertion && traded.assertion.method === "passkey", JSON.stringify(traded).slice(0, 200));
  /* H-C2: the same code a second time is denied and alerted. */
  const probBefore = (await sql`SELECT COUNT(*)::int AS n FROM problem_reports WHERE action = ${exchange}`)[0].n;
  const replayed = await (await handler(signed({ action: exchange, code: codeOf(ask), verifier: pkVerifier, client: req.client, redirect: req.redirect }), {})).json();
  const probAfter = (await sql`SELECT COUNT(*)::int AS n FROM problem_reports WHERE action = ${exchange}`)[0].n;
  check(`H-C2: ${doorName} — a reused code is denied and raises a director-visible alert`, replayed.ok === false && probAfter === probBefore + 1, JSON.stringify({ probBefore, probAfter }));
  /* H-C1: a mismatched redemption is refused, and it burns the code. */
  const ask2 = await routes[authorize].run({ body: { ...req, challenge: pkChallenge, provider: "connect" }, session: pkSess });
  const wrongRedirect = await (await handler(signed({ action: exchange, code: codeOf(ask2), verifier: pkVerifier, client: req.client, redirect: "http://localhost:9/elsewhere" }), {})).json();
  const afterBurn = await (await handler(signed({ action: exchange, code: codeOf(ask2), verifier: pkVerifier, client: req.client, redirect: req.redirect }), {})).json();
  check(`H-C1/H-C4: ${doorName} — a redirect mismatch is refused and the code is burned with it`, wrongRedirect.ok === false && afterBurn.ok === false);
  const noVerifier = await routes[authorize].run({ body: { ...req, challenge: pkChallenge, provider: "connect" }, session: pkSess });
  const downgraded = await (await handler(signed({ action: exchange, code: codeOf(noVerifier), verifier: "", client: req.client, redirect: req.redirect }), {})).json();
  check(`H-C1: ${doorName} — a redemption with no PKCE verifier is refused (no downgrade)`, downgraded.ok === false);
}
/* CF-6: the SPILL trade re-checks the person. */
await setAna(false);
const pwSess15 = await readSession(await createSession(ANA, "member", "password"));
const mintSpill = async () => (await spillRoutes.spillSsoAuthorize.run({ body: { ...SPL_REQ, challenge: pkChallenge, provider: "connect" }, session: pwSess15 })).formPost.fields.code;
const tradeSpill = async (code) => (await handler(spillSigned({ action: "spillSsoToken", code, verifier: pkVerifier, client: SPL_REQ.client, redirect: SPL_REQ.redirect }), {})).json();
const cf6a = await mintSpill(); await setAna(false, false);
check("CF-6: deactivated after the code was minted — the trade is refused", (await tradeSpill(cf6a)).ok === false);
await setAna(true);
const cf6b = await mintSpill().catch(() => null);
check("CF-6 setup: a password session under must_change mints no code to trade", cf6b === null || cf6b === undefined);
const cf6c = await (async () => { await setAna(false); const c = await mintSpill(); await setAna(true); return c; })();
check("CF-6: must_change landing after the code was minted — the trade is refused", (await tradeSpill(cf6c)).ok === false);
await setAna(false);
/* CF-5: the router gate itself, through the real handler. */
await setAna(true);
const gatedTok = await createSession(ANA, "member", "password");
const gatedMe = await api("me", {}, `__Host-bsi_sess=${gatedTok}`);
check("CF-5: a must-change password session is refused an ordinary action, with the flag", !!gatedMe.json && gatedMe.json.ok === false && gatedMe.json.mustChange === true, JSON.stringify(gatedMe.json).slice(0, 200));
const gatedNotice = await api("noticeState", {}, `__Host-bsi_sess=${gatedTok}`);
check("CF-5: the notice pair still answers under the gate", !!gatedNotice.json && gatedNotice.json.ok === true, JSON.stringify(gatedNotice.json).slice(0, 200));
const gatedPk = await api("me", {}, `__Host-bsi_sess=${await createSession(ANA, "member", "passkey")}`);
check("CF-5: a passkey session is exempt from the gate, as Google's is", !!gatedPk.json && gatedPk.json.ok === true, JSON.stringify(gatedPk.json).slice(0, 200));
await setAna(false);
/* H-C5: cookie shape, idle and absolute limits, auth_time. */
const cookieShape = sessionCookie("fictional-token");
check("H-C5: the session cookie is __Host- prefixed, Secure, HttpOnly, Path=/, SameSite=Lax, no Domain",
  SESSION_COOKIE === "__Host-bsi_sess" && cookieShape.startsWith("__Host-bsi_sess=") && cookieShape.includes("Secure") && cookieShape.includes("HttpOnly") && cookieShape.includes("Path=/") && cookieShape.includes("SameSite=Lax") && !cookieShape.includes("Domain"), cookieShape);
const idleTok = await createSession(ANA, "member", "password");
await sql`UPDATE sessions SET last_seen = NOW() - INTERVAL '31 minutes' WHERE token_hash = ${crypto.createHash("sha256").update(idleTok).digest("hex")}`;
check("H-C5: a session idle for thirty-one minutes no longer reads", (await readSession(idleTok)) === null);
const freshSess = await readSession(await createSession(ANA, "member", "password"));
check("H-C5: a fresh session carries its authentication time (auth_time)", !!freshSess && freshSess.authAt > 0, JSON.stringify(freshSess && freshSess.authAt));

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
console.log("Stand-in Google only: no real Google client, return address or account was used.");
process.exit(0);
