/* ops/suite_google_retire.mjs — A GOOGLE SIGN-IN RETIRES THE STARTING PASSWORD. 15 November 2026
 * (Nicholas's ruling of 15 November 2026, GOOGLE-RETIRE).
 *
 * The rule under proof: when a member signs in with Google and their account still carries its
 * starting password — `must_change` standing — that sign-in retires it, server-side, in the one
 * completion every Google sign-in passes through (googleCallback). Both halves: the issued
 * credentials (starter, and a reset code standing with it) are deleted so the old password
 * provably fails afterwards, AND the flag is cleared. Sessions and remembered devices the
 * issued credential opened end with it. Nothing else moves: a Google sign-in with no flag
 * standing changes no credential; a password sign-in with a starting password still lands on
 * the must-change remedy exactly as before; and a retired member can still gain a password of
 * their own through the reset surface the sign-in page itself names (a director's code, then
 * the account page's own form).
 *
 * Runs entirely in this process on an in-memory Postgres (BSI_LOCAL_DB), with the same stand-in
 * Google as ops/suite_google_signin.mjs — a real RSA key pair and a token endpoint that checks
 * the client secret and the PKCE verifier. IT IS NOT GOOGLE. Every person is fictional.
 * Numbered sections:
 *   1 · The core case: flag standing, a starter on the account — the sign-in clears the flag,
 *       the starter is gone and fails, the old password session and remembered device end,
 *       the new Google session stands, the SPILL door stops refusing, and the sign-in log
 *       records the retirement (who, when, method — never a reason).
 *   2 · No flag, a password of their own: nothing about the credential changes, and an
 *       existing session is not swept.
 *   3 · A reset code standing with the flag: the code is retired with the starter's class —
 *       it fails afterwards too.
 *   4 · A starter on the account but the flag already clear: nothing is retired — the flag
 *       is the trigger.
 *   5 · The password door is unchanged: a starting password still signs in, still meets the
 *       must-change remedy at the SPILL door and in the payload, and still completes that
 *       remedy through the account page's form.
 *   6 · After retirement, a password of their own: a director's reset code, the account
 *       page's form, and the chosen password in use — the retired starter stays dead.
 *   7 · A second Google sign-in retires nothing: the log says plain Google, and the
 *       member's own password is untouched.
 *
 *   node ops/suite_google_retire.mjs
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
if (process.argv.length > 2) { console.log("suite_google_retire: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nGoogle sign-in retires the starting password — in-process, a stand-in Google, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet } = await imp("netlify/lib/store.mjs");
const GA = await imp("netlify/lib/google-auth.mjs");
const AUTH = await imp("netlify/lib/auth.mjs");
const { createSession, readSession, verifyPassword, makeCredential, retireStartingPassword, resetCodeExpiry } = AUTH;
const { signinRoutes, googleCallback } = await imp("netlify/actions/signin.mjs");
const { spillRoutes } = await imp("netlify/actions/spill.mjs");
const { peopleRoutes } = await imp("netlify/actions/people.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

const ORIGIN = "https://home.badgersupports.org";
const CLIENT_ID = "123456789012-abcdefghijklmnop.apps.googleusercontent.com";
const SECRET = "suite-google-secret-not-real-0001";
const REDIRECT = `${ORIGIN}/api/google/callback`;
const setConfig = () => {
  process.env.GOOGLE_SIGNIN_CLIENT_ID = CLIENT_ID;
  process.env.GOOGLE_SIGNIN_CLIENT_SECRET = SECRET;
  process.env.GOOGLE_SIGNIN_REDIRECT_URI = REDIRECT;
};
setConfig();
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: ["http://localhost:8888/api/auth/callback"] } });
process.env.SPILL_SSO_SECRET = "suite-spill-sso-not-a-secret-anywhere-00001";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ "suite-spill": { secret: "suite-spill-key-not-a-secret-anywhere-0000001" } });

/* The people, all fictional.
   Gail — member, the flag standing, a starting password a director issued. The core case.
   Hank — director, no flag, a password of his own.
   Iris — member, the flag standing on a director's reset code (no starter left).
   June — member, a starter on the account but the flag already clear (the trigger test).
   Kit  — member, the flag standing and a starter: the password door's unchanged behaviour.
   Sam  — a super admin, to switch Google on and to issue the reset in section 6. */
const GAIL = "gail.fictional@wisc.edu", HANK = "hank.fictional@wisc.edu", IRIS = "iris.fictional@wisc.edu";
const JUNE = "june.fictional@wisc.edu", KIT = "kit.fictional@wisc.edu", SAM = "sam.super@badgersupports.org";
const SPILL_PROFILE = JSON.stringify({ spillRole: "SPILL Student Supporter" });
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${GAIL}, 'Gail Fictional', 'member', TRUE, TRUE, ${SPILL_PROFILE}::jsonb)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${HANK}, 'Hank Fictional', 'director', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${IRIS}, 'Iris Fictional', 'member', TRUE, TRUE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${JUNE}, 'June Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${KIT}, 'Kit Fictional', 'member', TRUE, TRUE, ${SPILL_PROFILE}::jsonb)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SAM}, 'Sam Super', 'super', TRUE, FALSE)`;
const subjOf = async (u) => ((await sql`SELECT subject FROM people WHERE username = ${u}`)[0] || {}).subject;
for (const u of [GAIL, HANK, IRIS, JUNE, KIT, SAM]) {
  if (!(await subjOf(u))) await sql`UPDATE people SET subject = ${"subj-" + crypto.randomBytes(6).toString("hex")} WHERE username = ${u}`;
}
const SUPER = { u: SAM, t: "super", a: true, c: "", m: "password" };

const GAIL_STARTER = "gail-start-123", HANK_OWN = "hank-own-4567", IRIS_CODE = "481516", JUNE_STARTER = "june-start-123", KIT_STARTER = "kit-start-1234";
async function give(username, kind, password, expiresAt = null) {
  const c = await makeCredential(password);
  await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations, expires_at)
            VALUES (${username}, ${kind}, ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${expiresAt})`;
}
await give(GAIL, "starter", GAIL_STARTER);
await give(HANK, "own", HANK_OWN);
await give(IRIS, "reset", IRIS_CODE, resetCodeExpiry());
await give(JUNE, "starter", JUNE_STARTER);
await give(KIT, "starter", KIT_STARTER);
const credsOf = (u) => sql`SELECT kind, hash, salt FROM credentials WHERE username = ${u} ORDER BY kind`;
const flagOf = async (u) => !!(await sql`SELECT must_change FROM people WHERE username = ${u}`)[0].must_change;
const lastSignin = async (u) => (await sql`SELECT ok, note, activity FROM signins WHERE username = ${u} ORDER BY id DESC LIMIT 1`)[0];

/* ---------------------------------------------------------------- the stand-in Google */
const KEY = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...KEY.publicKey.export({ format: "jwk" }), kid: "suite-k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function signJwt(claims, { key = KEY.privateKey, kid = "suite-k1", alg = "RS256" } = {}) {
  const h = b64({ alg, kid, typ: "JWT" }), p = b64(claims);
  return `${h}.${p}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), key).toString("base64url")}`;
}
let NOW = Date.now();
const codes = new Map();
let shape = null;
GA.setGoogleTransport({
  now: () => NOW,
  fetch: async (u, opts = {}) => {
    const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (u === "https://www.googleapis.com/oauth2/v3/certs") return answer(200, { keys: [jwk] });
    if (u === "https://oauth2.googleapis.com/token") {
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
  iss: "https://accounts.google.com", aud: CLIENT_ID, azp: CLIENT_ID, sub: rec.sub || "g-sub-gail",
  email: rec.email || GAIL, email_verified: true, hd: (rec.email || GAIL).split("@")[1],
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
async function start({ email, door = "main", resume = {}, provider = "" } = {}) {
  const r = await api("googleStart", { email, door, resume, provider });
  if (!r.json || !r.json.ok) return { refused: r.json };
  const u = new URL(r.json.url);
  return { url: u, q: u.searchParams, binder: cookieOf(r.res, GA.BINDER_COOKIE), raw: r };
}
async function back(st, { as = {} } = {}) {
  const code = "code-" + crypto.randomBytes(12).toString("base64url");
  codes.set(code, { nonce: st.q.get("nonce"), challenge: st.q.get("code_challenge"), ...as });
  shape = (rec) => ({ claims: goodClaims(rec), sign: {} });
  const qs = `?code=${encodeURIComponent(code)}&state=${encodeURIComponent(st.q.get("state"))}`;
  const ck = st.binder ? `${GA.BINDER_COOKIE}=${st.binder.value}` : "";
  const res = await googleCallback(new Request(REDIRECT + qs, { method: "GET", headers: ck ? { cookie: ck } : {} }), {});
  return { res, location: res.headers.get("location") || "", session: cookieOf(res, "bsi_sess") };
}
const googleSignIn = async (email, sub) => back(await start({ email }), { as: { email, sub } });
const enable = async (on) => {
  const cur = await kvGet(GA.GOOGLE_SETTING_KEY, null);
  return signinRoutes.adminSetGoogleSignin.run({ body: { enabled: on, expectedVersion: (cur && cur.version) || 0 }, session: SUPER });
};
const SPL_REQ = { client: "badger-spill", state: "state-spill-0001-xxx", challenge: "D".repeat(43), redirect: "http://localhost:8888/api/auth/callback", nonce: "nonce-spl-1" };
const spillAuth = (username, method) => spillRoutes.spillSsoAuthorize.run({
  body: { ...SPL_REQ, provider: "google" },
  session: { u: username, t: "member", a: false, c: "", m: method },
});

check("Google switches on for the suite", (await enable(true)).ok === true);
check("the function itself answers false for a person it cannot find", (await retireStartingPassword("nobody.fictional@wisc.edu")) === false);
check("…and false for a person whose flag does not stand", (await retireStartingPassword(HANK)) === false);

/* ---------------------------------------------------------------- 1 · the core case */
head("1 · The core case — Gail, flag standing, a starter on the account");
check("before: her starter signs in at the password check", (await verifyPassword(GAIL, GAIL_STARTER)).how === "starter");
const gailOldSession = await createSession(GAIL, "member", "password");
check("before: a password session of hers is live", !!(await readSession(gailOldSession)));
const gailRemTok = "gail-remember-" + crypto.randomBytes(12).toString("hex");
await sql`INSERT INTO kv (key, value, updated_at) VALUES (${"rem:" + crypto.createHash("sha256").update(gailRemTok).digest("hex")},
          ${JSON.stringify({ u: GAIL, exp: Date.now() + 30 * 864e5 })}::jsonb, NOW())`;
const g1 = await googleSignIn(GAIL, "g-sub-gail");
check("her Google return signs her in", g1.res.status === 303 && g1.location === "/?google=done#/home" && !!g1.session);
check("the flag is cleared", (await flagOf(GAIL)) === false);
check("no credential of any kind is left on the account", (await credsOf(GAIL)).length === 0);
const gailAfter = await verifyPassword(GAIL, GAIL_STARTER);
check("the starting password now fails", gailAfter.ok === false && gailAfter.how === "no credential", JSON.stringify(gailAfter));
check("the password session the starter had opened is ended", (await readSession(gailOldSession)) === null);
const gailRem = await sql`SELECT key FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${GAIL}`;
check("the remembered device the starter had opened is forgotten", gailRem.length === 0);
const gailNew = await readSession(g1.session.value);
check("the session this sign-in made stands, and it is a Google session", !!gailNew && gailNew.u === GAIL && gailNew.m === "google");
const gailLog = await lastSignin(GAIL);
check("the sign-in log records the retirement — who, when, and Google as the method, no reason",
  gailLog.ok === true && gailLog.note === "google · starting password retired" && gailLog.activity && gailLog.activity.method === "google",
  JSON.stringify(gailLog));
const fin1 = await api("signinFinish", {}, `bsi_sess=${g1.session.value}`);
check("her payload carries no must-change state", fin1.json && fin1.json.ok && fin1.json.user.mustChange === false);
const door1 = await spillAuth(GAIL, "password");
check("the SPILL door no longer refuses her on must-change grounds, even on a password session",
  door1.ok === true && !!(door1.formPost && door1.formPost.fields.code), JSON.stringify(door1).slice(0, 200));

/* ---------------------------------------------------------------- 2 · no flag, their own password */
head("2 · No flag, a password of their own — Hank");
const hankCredBefore = (await credsOf(HANK))[0];
const hankSession = await createSession(HANK, "director", "password");
const h1 = await googleSignIn(HANK, "g-sub-hank");
check("his Google return signs him in", h1.res.status === 303 && !!h1.session);
const hankCredAfter = (await credsOf(HANK))[0];
check("his own password is the same row, untouched", !!hankCredAfter && hankCredAfter.kind === "own" &&
  hankCredAfter.hash === hankCredBefore.hash && hankCredAfter.salt === hankCredBefore.salt);
check("his own password still works", (await verifyPassword(HANK, HANK_OWN)).how === "own");
check("his existing session was not swept — nothing was retired", !!(await readSession(hankSession)));
const hankLog = await lastSignin(HANK);
check("his sign-in log says plain Google, no retirement", hankLog.ok === true && hankLog.note === "google", JSON.stringify(hankLog));

/* ---------------------------------------------------------------- 3 · a reset code standing */
head("3 · A reset code standing with the flag — Iris");
check("before: the director's code is the live credential", (await verifyPassword(IRIS, IRIS_CODE)).how === "reset");
const i1 = await googleSignIn(IRIS, "g-sub-iris");
check("her Google return signs her in", i1.res.status === 303 && !!i1.session);
check("the flag is cleared", (await flagOf(IRIS)) === false);
check("the reset code is retired with the starter's class — no credential is left", (await credsOf(IRIS)).length === 0);
check("the code now fails", (await verifyPassword(IRIS, IRIS_CODE)).ok === false);
check("her sign-in log records the retirement", (await lastSignin(IRIS)).note === "google · starting password retired");

/* ---------------------------------------------------------------- 4 · the flag is the trigger */
head("4 · A starter on the account, the flag already clear — June");
const j1 = await googleSignIn(JUNE, "g-sub-june");
check("her Google return signs her in", j1.res.status === 303 && !!j1.session);
check("her starter is untouched, because the flag did not stand", (await verifyPassword(JUNE, JUNE_STARTER)).how === "starter");
check("her sign-in log says plain Google, no retirement", (await lastSignin(JUNE)).note === "google");

/* ---------------------------------------------------------------- 5 · the password door is unchanged */
head("5 · The password door is unchanged — Kit");
const kLogin = await api("login", { username: KIT, password: KIT_STARTER });
check("his starting password still signs him in", kLogin.json && kLogin.json.ok === true, JSON.stringify(kLogin.json).slice(0, 160));
check("…and the payload still puts the must-change remedy in front of him", kLogin.json.user.mustChange === true);
check("the password sign-in retired nothing: the flag stands and the starter is still the live credential",
  (await flagOf(KIT)) === true && (await verifyPassword(KIT, KIT_STARTER)).how === "starter");
const doorK = await spillAuth(KIT, "password");
check("the SPILL door still refuses his password session on must-change grounds", doorK.ok === false && doorK.mustChange === true, JSON.stringify(doorK).slice(0, 160));
const kCookie = cookieOf(kLogin.res, "bsi_sess");
const kChange = await api("changePassword", { current: KIT_STARTER, next: "kit-chosen-99" }, `bsi_sess=${kCookie.value}`);
check("the remedy still completes through the account page's form", kChange.json && kChange.json.ok === true, JSON.stringify(kChange.json).slice(0, 160));
check("…leaving his chosen password live and the flag cleared", (await flagOf(KIT)) === false && (await verifyPassword(KIT, "kit-chosen-99")).how === "own");

/* ---------------------------------------------------------------- 6 · a password of their own, after retirement */
head("6 · After retirement, a password of their own — Gail again");
const reset = await peopleRoutes.adminResetPassword.run({ body: { username: GAIL }, session: SUPER });
check("a director's reset still answers with a code for her", reset.ok === true && /^\d{6}$/.test(String(reset.starter || "")), JSON.stringify(reset).slice(0, 160));
check("the reset re-arms the flag, as it always has", (await flagOf(GAIL)) === true);
const gLogin = await api("login", { username: GAIL, password: String(reset.starter) });
check("the code signs her in, onto the must-change remedy", gLogin.json && gLogin.json.ok === true && gLogin.json.user.mustChange === true, JSON.stringify(gLogin.json).slice(0, 160));
const gCookie = cookieOf(gLogin.res, "bsi_sess");
const gChange = await api("changePassword", { current: String(reset.starter), next: "gail-chosen-77" }, `bsi_sess=${gCookie.value}`);
check("the account page's form sets her chosen password", gChange.json && gChange.json.ok === true, JSON.stringify(gChange.json).slice(0, 160));
const gLogin2 = await api("login", { username: GAIL, password: "gail-chosen-77" });
check("her chosen password signs her in, as her own", gLogin2.json && gLogin2.json.ok === true && (await lastSignin(GAIL)).note === "own");
check("the flag is clear and stays clear", (await flagOf(GAIL)) === false);
check("the retired starting password is still dead", (await verifyPassword(GAIL, GAIL_STARTER)).ok === false);
check("…and so is the spent reset code", (await verifyPassword(GAIL, String(reset.starter))).ok === false);

/* ---------------------------------------------------------------- 7 · a second Google sign-in */
head("7 · A second Google sign-in retires nothing — Gail once more");
const gailOwnBefore = (await credsOf(GAIL))[0];
const g2 = await googleSignIn(GAIL, "g-sub-gail");
check("her Google return signs her in", g2.res.status === 303 && !!g2.session);
check("the log says plain Google this time — there was nothing left to retire", (await lastSignin(GAIL)).note === "google");
const gailOwnAfter = (await credsOf(GAIL))[0];
check("her own password is the same row, untouched", !!gailOwnAfter && gailOwnAfter.hash === gailOwnBefore.hash && gailOwnAfter.salt === gailOwnBefore.salt);

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
