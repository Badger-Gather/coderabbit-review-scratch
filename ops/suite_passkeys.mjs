/* ops/suite_passkeys.mjs — NATIVE PASSKEYS (WebAuthn in Connect itself), 13 November 2026.
 *
 * This replaces the Auth0 suite of 12 November 2026 on the day Nicholas reversed the route:
 * passkeys are Connect's own now — WebAuthn ceremonies on Connect's pages and domain, verified
 * by netlify/lib/webauthn.mjs (Node's built-in crypto plus a small CBOR/COSE reader), credentials
 * in migration 053's tables. The Auth0 path is retired in the same branch; §1 holds that the
 * actions are gone and migration 052's tables stand dormant, untouched.
 *
 * Runs entirely in this process on an in-memory Postgres (BSI_LOCAL_DB), through the function's
 * own entry point. The authenticator here is software: a real EC P-256 key pair signing real
 * WebAuthn payloads, so the server's verification runs in full — attestation parsing, client-data
 * binding, RP-id hash, signature, counter. Every person is fictional. Numbered sections:
 *   1 · The store and the retirement: migration 053's tables and the widened mail-kind
 *       constraint; 052's tables still stand; the Auth0 actions answer as unknown.
 *   2 · Registration in My Account: options and finish inside a signed-in session only; the
 *       credential row, the member's list, the note that goes out on a bind — and only then.
 *   3 · The lookup behind the automatic flow: a constant shape for a passkey account, an
 *       account without one, an inactive one and an address nobody holds; by alias too.
 *   4 · Authentication: the prompt's options, the finish, the ordinary session whose method is
 *       "passkey", the remembered device, the counter and last-used stamps moving.
 *   5 · Every refusal: a replayed challenge, a stale counter, an unknown credential, another
 *       account's challenge, an expired challenge, a foreign origin, a deactivated account,
 *       enrolment while signed out — and the standing rule that none of it ever counts toward
 *       the password lockout. A cancelled ceremony (options, no finish) writes nothing.
 *   6 · Removal: the member's own remove, the note on a removal — and only then — the account
 *       back to its previous doors with no residue, remembered devices forgotten.
 *   7 · The admin clear: a director clears a member (credentials gone, session ended, note
 *       out, logged like the password reset); refused below the tier, refused at a peer or a
 *       super admin exactly as the reset refuses, refused when there is nothing to clear.
 *   8 · The Mock is the server: the twins sit on the right sides of the Mock's token gate, and
 *       one scripted ceremony sequence answers the same decisions on both halves.
 *   9 · The fix pass (13 November 2026, the best-practice check's two fix-before-publish items):
 *       the ceremony origin is pinned outside loopback and still derived on it (V-4), and
 *       adding or removing a passkey needs a fresh sign-in — stale sessions and a remembered-
 *       device resume are refused with the recoverable sentence at Add and at Remove, a fresh
 *       session passes both, and signing in again completes the very change refused (V-22).
 *  10 · The re-authentication pop-up (13 November 2026, Nicholas's ruling on the fix pass's
 *       screenshots): the card's banner and Sign In Again button are gone, and the server
 *       half of the pop-up that replaces them — the menu that names the session account's
 *       own proofs, the password proof under sign-in's own counter, lockout and CAPTCHA
 *       gate, and the passkey proof under a purpose of its own — stamps the SAME session
 *       fresh and carries the refused change through. Google is the menu's third proof:
 *       offered only while Google is configured and on, for an address it accepts.
 *  11 · The later pass (13 November 2026, the best-practice check's nine GAP rows): the
 *       record a registration keeps (UV, BE/BS, AAGUID — V-10/V-14/V-15) and its refresh
 *       at authentication, with UV never a rule; the opaque user handle, stored at
 *       registration and shared by the account's options (V-16); a returned userHandle
 *       verified, on new and legacy credentials alike (V-19); an un-offered algorithm
 *       refused at registration (V-8); the reset advisory — the reply's count and the
 *       passkey_note reset variant (V-25); and the enrolment ceiling counted from the
 *       sign-in log, with stale refusals logged apart and never counted (V-34). The
 *       Signal API (V-35) is client-only and asserted at the source here; the browser
 *       suite proves the removal it rides still completes.
 *
 *   node ops/suite_passkeys.mjs
 * Prints "N passed, M failed" — the stdout is the result. It opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
for (const k of ["AUTH0_DOMAIN", "AUTH0_CLIENT_ID", "AUTH0_CLIENT_SECRET", "AUTH0_REDIRECT_URI", "AUTH0_DEV_ISSUER",
                 "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]) delete process.env[k];
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_passkeys: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nNative passkeys — in-process, a software authenticator, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { createSession, readSession, lockoutCounts, sessionFresh, STEP_UP_FRESH_MIN, setOwnPassword } = await imp("netlify/lib/auth.mjs");
const { setCaptchaFetch } = await imp("netlify/lib/captcha.mjs");
const { kvSet, kvDel } = await imp("netlify/lib/store.mjs");
const { passkeyRoutes, PASSKEY_MSG } = await imp("netlify/actions/passkeys.mjs");
const { peopleRoutes } = await imp("netlify/actions/people.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const apiSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/api.mjs"), "utf8");

const ORIGIN = "https://home.badgersupports.org";
const RP_ID = "home.badgersupports.org";

/* The people, all fictional. Ana's account address is her own; she also holds a director-attached
   Badger Supports alias, and her account still carries must_change from a reset — a passkey
   sign-in must stand with Google's and not drag her to the password step. Ben is a director,
   Cal a member, Sam a super admin, Dee a director. */
const ANA = "ana.fictional@wisc.edu", ANA_BSS = "ana@badgersupports.org", BEN = "ben.fictional@wisc.edu";
const CAL = "cal.fictional@wisc.edu", SAM = "sam.super@badgersupports.org", DEE = "dee.director@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${ANA}, 'Ana Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO person_alias (alias, username, note) VALUES (${ANA_BSS}, ${ANA}, 'suite')`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${BEN}, 'Ben Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${CAL}, 'Cal Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SAM}, 'Sam Super', 'super', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${DEE}, 'Dee Director', 'director', TRUE, FALSE)`;
const subjOf = async (u) => ((await sql`SELECT subject FROM people WHERE username = ${u}`)[0] || {}).subject;
for (const u of [ANA, BEN, CAL, SAM, DEE]) {
  if (!(await subjOf(u))) await sql`UPDATE people SET subject = ${"subj-" + crypto.randomBytes(6).toString("hex")} WHERE username = ${u}`;
}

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
/* A signed-in session cookie for a fictional person, notice agreed — the door My Account
   ceremonies stand behind. */
async function sessionCookie(u, tier) {
  const token = await createSession(u, tier);
  const ck = `bsi_sess=${token}`;
  await api("acceptNotice", {}, ck);
  return ck;
}
const notesFor = async (u) => sql`SELECT * FROM mail_outbox WHERE kind = 'passkey_note' AND username = ${u} ORDER BY created_at`;
const credsOf = async (u) => sql`SELECT * FROM passkey_credentials WHERE username = ${u} ORDER BY created_at`;

/* ------------------------------------------------- the software authenticator */
/* A test-side CBOR ENCODER (the library carries only the reader) and an EC P-256 authenticator
   that builds genuine attestation and assertion payloads. */
function cborHead(major, arg) {
  const m = major << 5;
  if (arg < 24) return Buffer.from([m | arg]);
  if (arg < 256) return Buffer.from([m | 24, arg]);
  if (arg < 65536) { const b = Buffer.alloc(3); b[0] = m | 25; b.writeUInt16BE(arg, 1); return b; }
  const b = Buffer.alloc(5); b[0] = m | 26; b.writeUInt32BE(arg, 1); return b;
}
function cborEnc(v) {
  if (Buffer.isBuffer(v)) return Buffer.concat([cborHead(2, v.length), v]);
  if (typeof v === "string") { const b = Buffer.from(v, "utf8"); return Buffer.concat([cborHead(3, b.length), b]); }
  if (typeof v === "number") {
    if (Number.isInteger(v) && v >= 0) return cborHead(0, v);
    if (Number.isInteger(v) && v < 0) return cborHead(1, -1 - v);
    throw new Error("cborEnc: float not needed here");
  }
  if (Array.isArray(v)) return Buffer.concat([cborHead(4, v.length), ...v.map(cborEnc)]);
  if (v instanceof Map) {
    const parts = [cborHead(5, v.size)];
    for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val));
    return Buffer.concat(parts);
  }
  throw new Error("cborEnc: unsupported " + typeof v);
}
const sha256 = (x) => crypto.createHash("sha256").update(x).digest();
const b64u = (b) => Buffer.from(b).toString("base64url");
class SoftAuth {
  constructor() {
    this.credId = crypto.randomBytes(32);
    const kp = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.priv = kp.privateKey;
    const jwk = kp.publicKey.export({ format: "jwk" });
    this.x = Buffer.from(jwk.x, "base64url"); this.y = Buffer.from(jwk.y, "base64url");
    this.counter = 0;
  }
  get id() { return b64u(this.credId); }
  cose() { return cborEnc(new Map([[1, 2], [3, -7], [-1, 1], [-2, this.x], [-3, this.y]])); }
  attestation({ challenge, origin = ORIGIN, rpId = RP_ID, flags = 0x45, aaguid = Buffer.alloc(16) }) {
    const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length);
    const authData = Buffer.concat([sha256(rpId), Buffer.from([flags]), (() => { const b = Buffer.alloc(4); b.writeUInt32BE(this.counter); return b; })(),
      aaguid, len, this.credId, this.cose()]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", authData], ["attStmt", new Map()]]));
    return { id: this.id, response: { attestationObject: b64u(attestationObject), clientDataJSON: b64u(clientDataJSON), transports: ["internal"] } };
  }
  assertion({ challenge, origin = ORIGIN, rpId = RP_ID, counter, der = false, flags = 0x05, userHandle }) {
    const use = counter == null ? ++this.counter : counter;
    const cd = Buffer.alloc(4); cd.writeUInt32BE(use);
    const authData = Buffer.concat([sha256(rpId), Buffer.from([flags]), cd]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
    const raw = crypto.sign("sha256", Buffer.concat([authData, sha256(clientDataJSON)]), { key: this.priv, dsaEncoding: "ieee-p1363" });
    /* Real authenticators send the signature DER-encoded (a SEQUENCE of two INTEGERs);
       `der` wraps the raw r‖s that way, as CTAP delivers it and browsers pass it on. */
    const int = (b) => { let v = b; while (v.length > 1 && v[0] === 0 && !(v[1] & 0x80)) v = v.subarray(1); if (v[0] & 0x80) v = Buffer.concat([Buffer.from([0]), v]); return Buffer.concat([Buffer.from([0x02, v.length]), v]); };
    const sig = der ? Buffer.concat([Buffer.from([0x30]), Buffer.from([Buffer.concat([int(raw.subarray(0, 32)), int(raw.subarray(32))]).length]), Buffer.concat([int(raw.subarray(0, 32)), int(raw.subarray(32))])]) : raw;
    const response = { authenticatorData: b64u(authData), clientDataJSON: b64u(clientDataJSON), signature: b64u(sig) };
    if (userHandle !== undefined) response.userHandle = userHandle;
    return { id: this.id, response };
  }
}
/* One full registration for a person through the router; returns the finish reply. */
async function registerVia(cookie, auth, label) {
  const o = await api("passkeyRegisterOptions", {}, cookie);
  if (!o.json || !o.json.ok) return { options: o.json, finish: null };
  const body = auth.attestation({ challenge: o.json.publicKey.challenge });
  if (label) body.label = label;
  const f = await api("passkeyRegisterFinish", body, cookie);
  return { options: o.json, finish: f.json };
}

/* ---------------------------------------------------------------- 1 · the store and the retirement */
head("1 · The store and the retirement");
check("migration 053 stands in the tree, and 052's tables are left in place, dormant",
  fs.existsSync(path.join(ROOT, "netlify/database/migrations/053_native_passkeys/migration.sql")) &&
  (await sql`SELECT table_name FROM information_schema.tables WHERE table_name IN ('auth0_identities','auth0_signin_attempts')`).length === 2);
check("the native tables exist",
  (await sql`SELECT table_name FROM information_schema.tables WHERE table_name IN ('passkey_credentials','passkey_challenges')`).length === 2);
const kindInsert = (id, kind) => sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after, created_at,
                                     meta, dedupe_key, reply_to, from_name, subject, html, body)
            VALUES (${id}, ${kind}, ${ANA}, ${ANA}, 'approved', ${ANA}, ${ANA}, NOW(), NULL, NOW(),
                    '{}'::jsonb, NULL, 'directors@badgersupports.org', 'Badger Supports', 's', '<p>s</p>', 's')`;
let kindOk = true;
try { await kindInsert("m-suitepk00001", "passkey_note"); } catch { kindOk = false; }
check("the outbox constraint knows the passkey_note kind", kindOk);
let bogusOk = false;
try { await kindInsert("m-suitepk00002", "bogus_kind"); bogusOk = true; }
catch { /* refused, as it must be */ }
check("…and still refuses a kind it does not know", !bogusOk);
await sql`DELETE FROM mail_outbox WHERE id = 'm-suitepk00001'`;
for (const gone of ["passkeyConfig", "passkeyStart", "passkeyEnrollStart", "passkeyUnlink", "adminPasskeySettings", "adminSetPasskeySignin"]) {
  const r = await api(gone, {});
  check(`the Auth0 action ${gone} answers as unknown`, !!r.json && r.json.ok === false, J(r.json));
}
check("the callback route and the Auth0 library are out of the tree",
  !apiSrc.includes("/api/auth0/callback") && !apiSrc.includes("auth0Callback") &&
  !fs.existsSync(path.join(ROOT, "netlify/lib/auth0-auth.mjs")));
check("no client code routes to Auth0",
  !appSrc.includes('action === "passkeyConfig"') && !appSrc.includes('api("passkeyStart"') && !appSrc.includes("/api/auth0/callback"));

/* ---------------------------------------------------------------- 2 · registration */
head("2 · Registration in My Account");
const anonReg = await api("passkeyRegisterOptions", {});
check("enrolment while signed out is refused at the door", !!anonReg.json && anonReg.json.auth === true, J(anonReg.json));
const anaCk = await sessionCookie(ANA, "member");
const authA = new SoftAuth();
const reg1 = await registerVia(anaCk, authA);
check("Ana registers a passkey in-page: options then finish, added", !!reg1.finish && reg1.finish.ok === true && reg1.finish.added === true, J(reg1.finish));
check("the default label is the first passkey's", !!reg1.finish && reg1.finish.passkeys && reg1.finish.passkeys[0].label === "Passkey 1", J(reg1.finish && reg1.finish.passkeys));
const anaCreds = await credsOf(ANA);
check("the credential row holds the key, the counter at 0, the transports and the stamps",
  anaCreds.length === 1 && anaCreds[0].credential_id === authA.id && Number(anaCreds[0].sign_count) === 0 &&
  anaCreds[0].transports === "internal" && !!anaCreds[0].created_at && anaCreds[0].last_used_at === null, J(anaCreds[0] && { id: anaCreds[0].credential_id, c: anaCreds[0].sign_count }));
const mine = await api("myPasskeys", {}, anaCk);
check("My Account lists it back with its label", !!mine.json && mine.json.ok && mine.json.passkeys.length === 1 && mine.json.passkeys[0].id === authA.id, J(mine.json && mine.json.passkeys));
let anaNotes = await notesFor(ANA);
check("the bind was emailed — one note, approved as queued, saying what changed",
  anaNotes.length === 1 && anaNotes[0].state === "approved" && anaNotes[0].to_addr === ANA &&
  anaNotes[0].subject === "A passkey was added to your Connect account" && anaNotes[0].body.includes("was added to your Badger Supports Connect account") &&
  anaNotes[0].body.includes("A new passkey (") && anaNotes[0].body.includes("This passkey can now be used to sign in to your account.") && anaNotes[0].body.includes("If you made this change, no action is needed.") && anaNotes[0].body.includes("remove the unrecognized passkey") && anaNotes[0].body.includes("Resetting your password will not disable an existing passkey") && anaNotes[0].body.includes("This is an automated security notification from Badger Supports Connect."), J(anaNotes[0] && anaNotes[0].subject));
const regDup = await registerVia(anaCk, authA);
check("the same authenticator cannot be bound twice", !!regDup.finish && regDup.finish.ok === false &&
  regDup.finish.error === "That passkey is already on your account.", J(regDup.finish));
anaNotes = await notesFor(ANA);
check("…and the refusal sent no second note", anaNotes.length === 1);
const authA2 = new SoftAuth();
const reg2 = await registerVia(anaCk, authA2, "Spare key");
check("a second authenticator binds under the member's own label", !!reg2.finish && reg2.finish.ok === true &&
  reg2.finish.passkeys && reg2.finish.passkeys.some((x) => x.label === "Spare key"), J(reg2.finish));
anaNotes = await notesFor(ANA);
check("the second bind was emailed too", anaNotes.length === 2 && anaNotes[1].body.includes("Spare key"));
const benCk = await sessionCookie(BEN, "director");
const authB = new SoftAuth();
const regB = await registerVia(benCk, authB);
check("Ben registers his own", !!regB.finish && regB.finish.ok === true, J(regB.finish));

/* ---------------------------------------------------------------- 3 · the lookup */
head("3 · The lookup behind the automatic flow");
const lookup = (email) => api("signinLookup", { email });
let lk = await lookup(ANA);
check("Ana (has a passkey) is answered the passkey way, the password way always, one constant shape",
  !!lk.json && lk.json.ok && lk.json.passkey === true && lk.json.password === true &&
  JSON.stringify(Object.keys(lk.json).sort()) === JSON.stringify(["google", "ok", "passkey", "password"]), J(lk.json));
lk = await lookup(ANA_BSS);
check("her alias answers the same", !!lk.json && lk.json.passkey === true, J(lk.json));
lk = await lookup(CAL);
check("Cal (no passkey) is offered the passkey attempt all the same (SEC-20)", !!lk.json && lk.json.ok && lk.json.passkey === true, J(lk.json));
lk = await lookup("nobody.fictional@wisc.edu");
check("an address nobody holds: the same shape, the same offer (SEC-20)", !!lk.json && lk.json.ok && lk.json.passkey === true &&
  JSON.stringify(Object.keys(lk.json).sort()) === JSON.stringify(["google", "ok", "passkey", "password"]), J(lk.json));
const signinsBefore = (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n;
await lookup(ANA); await lookup("nobody.fictional@wisc.edu");
check("the lookup writes nothing", (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n === signinsBefore);

/* ---------------------------------------------------------------- 4 · authentication */
head("4 · Authentication");
/* CF-5, 21 November 2026 — the reset lands NOW, not at the fixture: with the router's
   must-change gate live, a password session under must_change can no longer enrol a
   passkey in §2 (only the remedy, the notice pair and signinFinish answer), which is the
   gate working as ruled. What §4 proves is unchanged: the passkey sign-in below stands
   with Google's on must-change, because no Connect password was typed on that route. */
await sql`UPDATE people SET must_change = TRUE WHERE username = ${ANA}`;
const authOpts = (email, extra = {}) => api("passkeyAuthOptions", { email, ...extra });
let ao = await authOpts(ANA);
check("the options name her credentials and carry a fresh challenge",
  !!ao.json && ao.json.ok && ao.json.publicKey.allowCredentials.length === 2 &&
  ao.json.publicKey.allowCredentials.some((c) => c.id === authA.id) && !!ao.json.publicKey.challenge, J(ao.json && ao.json.publicKey && ao.json.publicKey.allowCredentials));
const asrt1 = authA.assertion({ challenge: ao.json.publicKey.challenge });
const af1 = await api("passkeyAuthFinish", asrt1);
check("the finish answers signed in — the payload itself follows through signinFinish",
  !!af1.json && af1.json.ok === true && !af1.json.user, J(af1.json));
const sessCk = cookieOf(af1.res, "__Host-bsi_sess");
check("…and sets the ordinary session cookie", !!sessCk, "");
const sess1 = sessCk ? await readSession(sessCk.value) : null;
check("the session's method is \"passkey\"", !!sess1 && sess1.m === "passkey" && sess1.u === ANA, J(sess1 && { m: sess1.m, u: sess1.u }));
const fin1 = await api("signinFinish", {}, `bsi_sess=${sessCk.value}`);
check("the payload follows the Google pattern — and a passkey stands with Google on must-change",
  !!fin1.json && fin1.json.ok && fin1.json.user && fin1.json.user.method === "passkey" && fin1.json.user.mustChange === false, J(fin1.json && fin1.json.user && { m: fin1.json.user.method, mc: fin1.json.user.mustChange }));
const credAfter = (await credsOf(ANA)).find((c) => c.credential_id === authA.id);
check("the counter and the last-used stamp moved", Number(credAfter.sign_count) === 1 && !!credAfter.last_used_at, J({ c: credAfter.sign_count }));
const okRow = (await sql`SELECT ok FROM signins WHERE username = ${ANA} ORDER BY ts DESC LIMIT 1`)[0];
check("the sign-in was logged as a success", !!okRow && okRow.ok === true);
anaNotes = await notesFor(ANA);
check("a sign-in sends no note — notes belong to binds and removals", anaNotes.length === 2);
ao = await authOpts(ANA);
const afDer = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge, der: true }));
check("a DER-encoded signature — the form real authenticators send — verifies too",
  !!afDer.json && afDer.json.ok === true, J(afDer.json));
/* The remembered device. */
ao = await authOpts(ANA, { remember: true });
const asrtR = authA.assertion({ challenge: ao.json.publicKey.challenge });
const afR = await api("passkeyAuthFinish", asrtR);
const remCk = cookieOf(afR.res, "__Host-bsi_sess");
const finR = await api("signinFinish", {}, `bsi_sess=${remCk.value}`);
check("with Remember Me, the finish hands back a remember token",
  !!finR.json && finR.json.ok && typeof finR.json.remember === "string" && finR.json.remember.length > 20, J(finR.json && { r: typeof finR.json.remember }));
const resumed = await api("resume", { remember: finR.json.remember });
check("the remembered device resumes, as a passkey sign-in",
  !!resumed.json && resumed.json.ok && resumed.json.user && resumed.json.user.method === "passkey", J(resumed.json && resumed.json.user && resumed.json.user.method));

/* ---------------------------------------------------------------- 5 · every refusal */
head("5 · Every refusal");
const countsBefore = await lockoutCounts(ANA, "203.0.113.9");
const failsBefore = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${ANA} AND ok = FALSE`)[0].n;
/* A replay: the same assertion a second time — its challenge is already spent. */
const replay = await api("passkeyAuthFinish", asrtR);
check("a replayed assertion is refused, with the plain sentence",
  !!replay.json && replay.json.ok === false && replay.json.error === "Passkey sign-in did not finish. Try again, or sign in another way.", J(replay.json));
/* A stale counter: the stored count is ahead of the one presented. */
await sql`UPDATE passkey_credentials SET sign_count = 40 WHERE credential_id = ${authA.id}`;
ao = await authOpts(ANA);
const stale = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge, counter: 7 }));
check("a signature counter that went backwards is refused", !!stale.json && stale.json.ok === false, J(stale.json));
const staleNote = (await sql`SELECT note FROM signins WHERE username = ${ANA} AND ok = FALSE ORDER BY ts DESC LIMIT 1`)[0];
check("…and the refusal is recognisable in the log without holding any secret", !!staleNote && staleNote.note === "passkey: counter", J(staleNote));
await sql`UPDATE passkey_credentials SET sign_count = ${authA.counter} WHERE credential_id = ${authA.id}`;
/* An unknown credential. */
const ghost = new SoftAuth();
ao = await authOpts(ANA);
const unknown = await api("passkeyAuthFinish", ghost.assertion({ challenge: ao.json.publicKey.challenge }));
check("a credential Connect has never seen is refused", !!unknown.json && unknown.json.ok === false, J(unknown.json));
/* Another account's challenge: Ben's challenge, Ana's credential. */
ao = await authOpts(BEN);
const crossed = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge }));
check("a challenge issued to another account does not open this one", !!crossed.json && crossed.json.ok === false, J(crossed.json));
/* An expired challenge. */
ao = await authOpts(ANA);
await sql`UPDATE passkey_challenges SET expires_at = NOW() - INTERVAL '1 minute' WHERE username = ${ANA}`;
const expired = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge }));
check("an expired challenge is refused", !!expired.json && expired.json.ok === false, J(expired.json));
/* A foreign origin. */
ao = await authOpts(ANA);
const foreign = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge, origin: "https://evil.example" }));
check("an assertion minted for another origin is refused", !!foreign.json && foreign.json.ok === false, J(foreign.json));
/* The standing rule: none of it counts. */
const countsAfter = await lockoutCounts(ANA, "203.0.113.9");
check("the refused passkey attempts never moved the lockout counter",
  countsAfter.userFails === countsBefore.userFails && countsAfter.ipFails === countsBefore.ipFails,
  J({ before: countsBefore, after: countsAfter }));
const newFailNotes = (await sql`SELECT note FROM signins WHERE username = ${ANA} AND ok = FALSE ORDER BY ts DESC LIMIT 4`).map((r) => r.note);
check("…though the refusals against her account were logged, against the passkey method alone",
  newFailNotes.length >= 3 && newFailNotes.every((n) => String(n).startsWith("passkey:")) && newFailNotes.includes("passkey: counter"), J(newFailNotes));
/* A cancelled ceremony: options asked, no finish — nothing written, nothing counted. */
const credsN = (await credsOf(ANA)).length;
const signinsN = (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n;
ao = await authOpts(ANA);
check("a cancelled ceremony (options, then nothing) writes no sign-in row and binds nothing",
  (await sql`SELECT COUNT(*)::int AS n FROM signins`)[0].n === signinsN && (await credsOf(ANA)).length === credsN, "");
/* Deactivation mid-flight: a challenge issued while Cal is active dies with the account. */
const calCk = await sessionCookie(CAL, "member");
const authC = new SoftAuth();
const regC = await registerVia(calCk, authC);
check("(setup) Cal registers while active", !!regC.finish && regC.finish.ok === true, J(regC.finish));
ao = await authOpts(CAL);
await sql`UPDATE people SET active = FALSE WHERE username = ${CAL}`;
const deadFinish = await api("passkeyAuthFinish", authC.assertion({ challenge: ao.json.publicKey.challenge }));
check("a deactivated account's finish is refused", !!deadFinish.json && deadFinish.json.ok === false, J(deadFinish.json));
const deadOpts = await authOpts(CAL);
check("…and its options refuse too — a deactivated account reads exactly like an unknown one",
  !!deadOpts.json && deadOpts.json.ok === false && deadOpts.json.error === "Passkey sign-in did not finish. Try again, or sign in another way.", J(deadOpts.json));
const deadLk = await lookup(CAL);
check("…and the lookup offers it the attempt all the same — the offer no longer reads the account (SEC-20)",
  !!deadLk.json && deadLk.json.passkey === true, J(deadLk.json));
await sql`UPDATE people SET active = TRUE WHERE username = ${CAL}`;

/* ---------------------------------------------------------------- 6 · removal */
head("6 · Removal");
/* CF-5 — Ana has now chosen her own password (the §4 reset is complete), so her password
   session is an ordinary one again: under the gate, the removals below could not run on a
   session still standing under must_change, and §4 already proved the passkey route's
   exemption while the flag stood. */
await sql`UPDATE people SET must_change = FALSE WHERE username = ${ANA}`;
const benRemoveTry = await api("passkeyRemove", { id: authA.id }, benCk);
check("a member cannot remove another member's passkey",
  !!benRemoveTry.json && benRemoveTry.json.ok === false && benRemoveTry.json.error === "That passkey is not on your account.", J(benRemoveTry.json));
/* A fresh remembered device first, so the removal below has one to retire. */
ao = await authOpts(ANA, { remember: true });
const afR2 = await api("passkeyAuthFinish", authA.assertion({ challenge: ao.json.publicKey.challenge }));
const finR2 = await api("signinFinish", {}, `bsi_sess=${cookieOf(afR2.res, "__Host-bsi_sess").value}`);
check("(setup) a second remembered device is live", !!finR2.json && typeof finR2.json.remember === "string", J(finR2.json && { r: typeof finR2.json.remember }));
const rm1 = await api("passkeyRemove", { id: authA2.id }, anaCk);
check("Ana removes her spare key", !!rm1.json && rm1.json.ok === true && rm1.json.removed === 1 && rm1.json.passkeys.length === 1, J(rm1.json));
anaNotes = await notesFor(ANA);
check("the removal was emailed — and only a removal adds a note",
  anaNotes.length === 3 && anaNotes[2].subject === "A passkey was removed from your Connect account" && anaNotes[2].body.includes("Spare key"), J(anaNotes[2] && anaNotes[2].subject));
const rmAgain = await api("passkeyRemove", { id: authA2.id }, anaCk);
check("removing it again is refused, plainly", !!rmAgain.json && rmAgain.json.ok === false, J(rmAgain.json));
anaNotes = await notesFor(ANA);
check("…and the refusal sent no note", anaNotes.length === 3);
const mineAfter = await api("myPasskeys", {}, anaCk);
check("the card now lists the one key left", !!mineAfter.json && mineAfter.json.passkeys.length === 1 && mineAfter.json.passkeys[0].id === authA.id, J(mineAfter.json && mineAfter.json.passkeys));
/* Removing the last key forgets remembered devices and returns the account to its old doors. */
const rmLast = await api("passkeyRemove", { id: authA.id }, anaCk);
check("Ana removes her last passkey", !!rmLast.json && rmLast.json.ok === true, J(rmLast.json));
check("no credential remains", (await credsOf(ANA)).length === 0);
lk = await lookup(ANA);
check("the lookup still offers the attempt with no passkey left — the offer is uniform now (SEC-20)", !!lk.json && lk.json.passkey === true && lk.json.password === true, J(lk.json));
const deadResume = await api("resume", { remember: finR2.json.remember });
check("the remembered device from the passkey days is forgotten", !!deadResume.json && deadResume.json.ok === false, J(deadResume.json && { ok: deadResume.json.ok }));

/* ---------------------------------------------------------------- 7 · the admin clear */
head("7 · The admin clear");
const deeSess = { u: DEE, t: "director", a: true, c: "", m: "password" };
const samSess = { u: SAM, t: "super", a: true, c: "", m: "password" };
const memberTry = await api("adminPasskeyClear", { username: BEN }, anaCk);
check("a member-tier caller is refused the clear, at the router's tier gate",
  !!memberTry.json && memberTry.json.ok === false && (await credsOf(BEN)).length === 1, J(memberTry.json));
/* Ben signs in with his passkey so the clear has a live session to end. */
ao = await authOpts(BEN);
const afB = await api("passkeyAuthFinish", authB.assertion({ challenge: ao.json.publicKey.challenge }));
const benSessCk = cookieOf(afB.res, "__Host-bsi_sess");
check("(setup) Ben's passkey session is live", !!benSessCk && !!(await readSession(benSessCk.value)), "");
const clear1 = await peopleRoutes.adminPasskeyClear.run({ body: { username: BEN }, session: deeSess });
check("a director clears a member's passkeys", !!clear1 && clear1.ok === true && clear1.cleared === 1, J(clear1));
check("…logged the way the password reset is logged",
  !!clear1._log && /Passkeys cleared/.test(clear1._log.summary) && clear1._log.target === "passkey_credentials", J(clear1._log));
check("Ben's credentials are gone", (await credsOf(BEN)).length === 0);
check("…his passkey session ended with them", !(await readSession(benSessCk.value)), "");
const benNotes = await notesFor(BEN);
check("Ben was emailed, in the by-a-director words",
  benNotes.length === 2 && benNotes[1].subject === "A director removed all of your Connect passkeys" &&
  benNotes[1].meta && benNotes[1].meta.byAdmin === true, J(benNotes[1] && benNotes[1].subject));
const clearNone = await peopleRoutes.adminPasskeyClear.run({ body: { username: BEN }, session: deeSess });
check("clearing an account with none is refused, plainly",
  !!clearNone && clearNone.ok === false && clearNone.error === "This member has no passkeys on Connect.", J(clearNone));
/* The peer rule, exactly the reset's: a director does not clear a director or a super admin. */
const samCk = await sessionCookie(SAM, "super");
const authS = new SoftAuth();
const regS = await registerVia(samCk, authS);
check("(setup) Sam registers", !!regS.finish && regS.finish.ok === true, J(regS.finish));
const clearPeer = await peopleRoutes.adminPasskeyClear.run({ body: { username: SAM }, session: deeSess });
check("a director clearing a super admin is refused with the reset's own sentence",
  !!clearPeer && clearPeer.ok === false && clearPeer.error === "Only a super admin can reset a super admin's password.", J(clearPeer));
check("Sam's passkey stands", (await credsOf(SAM)).length === 1);
const deeCk = await sessionCookie(DEE, "director");
const authD = new SoftAuth();
const regD = await registerVia(deeCk, authD);
check("(setup) Dee registers", !!regD.finish && regD.finish.ok === true, J(regD.finish));
const clearPeer2 = await peopleRoutes.adminPasskeyClear.run({ body: { username: DEE }, session: deeSess });
check("a director clearing another director is refused the same way",
  !!clearPeer2 && clearPeer2.ok === false && clearPeer2.error === "Only a super admin can reset another director's password.", J(clearPeer2));
const clearBySuper = await peopleRoutes.adminPasskeyClear.run({ body: { username: DEE }, session: samSess });
check("a super admin may clear a director", !!clearBySuper && clearBySuper.ok === true && clearBySuper.cleared === 1, J(clearBySuper));

/* ---------------------------------------------------------------- 8 · the Mock is the server */
head("8 · The Mock is the server");
const gateAt = appSrc.indexOf("u = uFrom(p.token");
const pubAt = appSrc.indexOf('if (action === "passkeyAuthOptions")');
const usrAt = appSrc.indexOf('if (action === "myPasskeys")');
check("the public twins sit above the Mock's token gate, the member twins below it",
  gateAt !== -1 && pubAt !== -1 && usrAt !== -1 && pubAt < gateAt && usrAt > gateAt);
check("the sign-in form runs the native ceremony and My Account draws the native card",
  appSrc.includes("function signinWithPasskey(") && appSrc.includes("pkAccountHTML()") && appSrc.includes("navigator.credentials"));
/* The helpers and the member twins, lifted out and run against a demo state. The Mock verifies
   no cryptography anywhere in the demo, so the script feeds it payloads whose client data and
   counter it can read — the decisions compared are the ones both halves own: refusals, lists,
   notes. fmt here answers the built-in words, as the client's own fmt does from its index. */
const hAt = appSrc.indexOf("  function mockPkChallenge() {");
const hEndMark = appSrc.indexOf("  function mockQuotesView(q) {");
const helpersSrc = hAt === -1 || hEndMark === -1 ? "" : appSrc.slice(hAt, hEndMark);
/* The note twin sits with the Mock's mail twins, inside the Mock, because it writes through
   the Mock's own outbox helpers (mockMailBox, mockMailId, put) — so it is lifted from there. */
const noteAt = appSrc.indexOf("    function mockQueuePasskeyNote(s, a) {");
const noteEnd = noteAt === -1 ? -1 : appSrc.indexOf("\n    }\n", noteAt);
const noteSrc = (noteAt === -1 || noteEnd === -1) ? "" : appSrc.slice(noteAt, noteEnd + 6);
/* The twins live on both sides of the Mock's token gate — the public three above it, the
   member four below — so they are lifted in two slices and the gate itself is left behind. */
const tAt = appSrc.indexOf('      if (action === "passkeyAuthOptions") {');
const tMid = appSrc.indexOf('      if (action === "publicStatus")', tAt);
const t2At = appSrc.indexOf('      if (action === "passkeyRegisterOptions") {');
const tEnd = appSrc.indexOf('      if (action === "fieldRegistry")', t2At);
const twinsSrc = (tAt === -1 || tMid === -1 || t2At === -1 || tEnd === -1) ? ""
  : appSrc.slice(tAt, tMid) + appSrc.slice(t2At, tEnd);
check("the Mock's passkey helpers and twins are found in app.js", !!helpersSrc && !!twinsSrc && !!noteSrc);
const mockState = { users: { [ANA]: { username: ANA, name: "Ana Fictional", tier: "member", active: true } }, aliases: {}, signins: [], mail: [], photos: {} };
const mockRun = new Function("action", "p", "s", "done", "fmt", "u", "location",
  "var mockMailBox = function (st) { return st.mail; }; var mockMailId = function () { return 'm-mock' + Math.random().toString(36).slice(2, 10); };\n" +
  "var VOL_SENDER = 'directors@badgersupports.org'; var VOL_FROM_NAME = 'Badger Supports';\n" +
  "var mockGeoGate = function () { return {}; };\n" +
  "var signinActivityM = function () { return ''; };\n" +
  "var demoIp = function () { return ''; }; var trimSignins = function (a) { return a; }; var put = function () {};\n" +
  "var shownName = function (n) { return n; }; var rosterNameOf = function (n) { return n; };\n" +
  "var acceptedVersionOf = function () { return 0; }; var noticeVersionCurrent = function () { return 1; };\n" +
  "var acadYear = function () { return '2026-27'; }; var items = function () { return []; }; var noteBag = function () { return {}; };\n" +
  helpersSrc + "\n" + noteSrc + "\n" + twinsSrc + "\nreturn null;");
const mFmt = (key, def, vars) => { let t = def == null ? key : String(def); for (const k in (vars || {})) t = t.split("{" + k + "}").join(String(vars[k])); return t; };
const mCall = (action, p) => mockRun(action, p, mockState, (o) => o, mFmt, ANA, { hostname: "demo" });
const mReg = mCall("passkeyRegisterOptions", {});
const mChal = mReg && mReg.publicKey && mReg.publicKey.challenge;
const mCd = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: mChal, origin: "http://demo", crossOrigin: false })).toString("base64url");
const mFin = mChal ? mCall("passkeyRegisterFinish", { id: "mockcred0001", response: { attestationObject: "AAAA", clientDataJSON: mCd, transports: ["internal"] } }) : null;
check("the Mock binds a passkey on the same decisions", !!mFin && mFin.ok === true && mFin.added === true &&
  mFin.passkeys && mFin.passkeys[0].label === "Passkey 1", J(mFin));
check("…queues the same note, and only then", mockState.mail.length === 1 && mockState.mail[0].kind === "passkey_note", J(mockState.mail.map((m) => m.kind)));
const mMine = mCall("myPasskeys", {});
check("…lists it back in the server's shape", !!mMine && mMine.ok && mMine.passkeys.length === 1 && mMine.passkeys[0].id === "mockcred0001", J(mMine));
const mAo = mCall("passkeyAuthOptions", { email: ANA });
const authData = Buffer.alloc(37); authData[32] = 5; authData.writeUInt32BE(3, 33);
const mAf = mAo && mAo.ok ? mCall("passkeyAuthFinish", { id: "mockcred0001", response: {
  authenticatorData: authData.toString("base64url"),
  clientDataJSON: Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: mAo.publicKey.challenge, origin: "http://demo", crossOrigin: false })).toString("base64url"),
  signature: "AAAA" } }) : null;
check("…and answers the sign-in with the passkey payload, as its login twin does",
  !!mAf && mAf.ok === true && mAf.user && mAf.user.method === "passkey", J(mAf && mAf.user && mAf.user.method));
/* The re-authentication twins (§10's actions): the pop-up's decisions, the same on both
   halves. The demo account is given a password so its menu can offer one. */
mockState.users[ANA].password = "mock-pw-1";
const mMethods = mCall("reauthMethods", {});
check("the Mock's pop-up menu answers from its own store — a passkey held, a password carried, no Google, no CAPTCHA key",
  !!mMethods && mMethods.ok === true && mMethods.passkey === true && mMethods.password === true &&
  mMethods.google === false && mMethods.captchaSiteKey === "", J(mMethods));
const mRo = mCall("passkeyReauthOptions", {});
const mRoChal = mRo && mRo.publicKey && mRo.publicKey.challenge;
check("the Mock's re-auth challenge names the account's own credential",
  !!mRoChal && mRo.publicKey.allowCredentials.some((c) => c.id === "mockcred0001"), J(mRo && mRo.publicKey));
const mAuthData2 = Buffer.alloc(37); mAuthData2[32] = 5; mAuthData2.writeUInt32BE(4, 33);
const mRf = mRoChal ? mCall("passkeyReauthFinish", { id: "mockcred0001", response: {
  authenticatorData: mAuthData2.toString("base64url"),
  clientDataJSON: Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: mRoChal, origin: "http://demo", crossOrigin: false })).toString("base64url"),
  signature: "AAAA" } }) : null;
check("…and its answer verifies on the same decisions", !!mRf && mRf.ok === true, J(mRf));
const mPwBad = mCall("reauthPassword", { password: "not-the-password" });
check("the Mock's password proof refuses a wrong password with the server's sentence",
  !!mPwBad && mPwBad.ok === false && mPwBad.error === "Current password is incorrect.", J(mPwBad));
const mPwOk = mCall("reauthPassword", { password: "mock-pw-1" });
check("…and accepts the account's own", !!mPwOk && mPwOk.ok === true, J(mPwOk));
const mRm = mCall("passkeyRemove", { id: "mockcred0001" });
check("the Mock's removal queues the second note and empties the list",
  !!mRm && mRm.ok === true && mockState.mail.length === 2 && mCall("myPasskeys", {}).passkeys.length === 0, J(mRm));
const mAo2 = mCall("passkeyAuthOptions", { email: ANA });
check("with nothing bound, the Mock's prompt refuses with the server's sentence",
  !!mAo2 && mAo2.ok === false && mAo2.error === "Passkey sign-in did not finish. Try again, or sign in another way.", J(mAo2));

/* ---------------------------------------------------------------- 9 · the fix pass */
head("9 · The fix pass — the origin pinned, a fresh sign-in at bind and remove");
/* A request pair at an address other than the suite's own: the handler called the way a
   browser on that host would call it, Origin header matching the address (the router's
   cross-site check requires the pair to agree). */
async function apiAt(base, action, body = {}, cookie = "", origin = "") {
  const res = await handler(new Request(base, {
    method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), {});
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { res, json, text };
}
check("the freshness window the step-up enforces is fifteen minutes", STEP_UP_FRESH_MIN === 15, J(STEP_UP_FRESH_MIN));

/* V-4 — the pin. Ana's fresh session asks for registration options FROM A FOREIGN HOST: the
   options that come back name the production RP id, not the host that served them. */
const EVIL = "https://evil.example";
const evilOpts = await apiAt(EVIL + "/api", "passkeyRegisterOptions", {}, anaCk, EVIL);
check("options served under a foreign host still name the production rp.id — the pin, not the request",
  !!evilOpts.json && evilOpts.json.ok === true && evilOpts.json.publicKey.rp.id === RP_ID, J(evilOpts.json && evilOpts.json.publicKey && evilOpts.json.publicKey.rp));
/* …and a finish minted the way a browser on that host would mint it — client data and the RP
   hash for the foreign origin — is refused with the generic sentence, storing nothing. */
const authEvil = new SoftAuth();
const evilFin = await apiAt(EVIL + "/api", "passkeyRegisterFinish",
  authEvil.attestation({ challenge: evilOpts.json.publicKey.challenge, origin: EVIL, rpId: "evil.example" }), anaCk, EVIL);
check("a ceremony minted for the foreign origin is refused, with the plain sentence",
  !!evilFin.json && evilFin.json.ok === false && evilFin.json.error === PASSKEY_MSG.failed(), J(evilFin.json));
check("…and nothing was stored", (await credsOf(ANA)).length === 0);
const prodOpts = await api("passkeyRegisterOptions", {}, anaCk);
check("the production options name the same rp.id — because it is the pinned one",
  !!prodOpts.json && prodOpts.json.ok === true && prodOpts.json.publicKey.rp.id === RP_ID, J(prodOpts.json && prodOpts.json.publicKey && prodOpts.json.publicKey.rp));

/* V-4 — the rig's half: on a loopback host the origin is still derived from the request, so
   the local rig's real ceremonies keep working. Ben holds no passkey (the §7 clear); he
   binds one through a loopback pair, start to finish. */
const LB = "http://localhost:8897";
const lbOpts = await apiAt(LB + "/api", "passkeyRegisterOptions", {}, benCk, LB);
check("options on a loopback host derive the rig's own rp.id, as the rig's ceremonies need",
  !!lbOpts.json && lbOpts.json.ok === true && lbOpts.json.publicKey.rp.id === "localhost", J(lbOpts.json && lbOpts.json.publicKey && lbOpts.json.publicKey.rp));
const authLB = new SoftAuth();
const lbFin = await apiAt(LB + "/api", "passkeyRegisterFinish",
  authLB.attestation({ challenge: lbOpts.json.publicKey.challenge, origin: LB, rpId: "localhost" }), benCk, LB);
check("a full registration completes on the loopback pair",
  !!lbFin.json && lbFin.json.ok === true && lbFin.json.added === true, J(lbFin.json));
check("…and the credential is Ben's", (await credsOf(BEN)).length === 1 && (await credsOf(BEN))[0].credential_id === authLB.id);

/* V-22 — the freshness read itself: a session opened by a sign-in carries its authentication
   time (migration 054's auth_at, stamped by createSession); aging the row is what an old
   session looks like. */
const tokenOf = (ck) => ck.slice(ck.indexOf("=") + 1);
const ageSession = async (token, mins) => sql`UPDATE sessions SET auth_at = NOW() - (${mins} * INTERVAL '1 minute') WHERE token_hash = ${sha256(token).toString("hex")}`;
const calStaleCk = await sessionCookie(CAL, "member");
const calStaleSess = await readSession(tokenOf(calStaleCk));
check("a session opened by a sign-in carries its authentication time, and reads fresh",
  !!calStaleSess && calStaleSess.authAt > 0 && sessionFresh(calStaleSess) === true, J(calStaleSess && { authAt: calStaleSess.authAt }));
await ageSession(tokenOf(calStaleCk), STEP_UP_FRESH_MIN + 5);
const calAgedSess = await readSession(tokenOf(calStaleCk));
check("the same session, its authentication twenty minutes old, reads stale — the session itself still valid",
  !!calAgedSess && calAgedSess.u === CAL && sessionFresh(calAgedSess) === false, J(calAgedSess && { authAt: calAgedSess.authAt }));

/* Stale at Add: options refused, with the recoverable sentence and the flag the card keys
   its Sign In Again button on. */
const staleOpts = await api("passkeyRegisterOptions", {}, calStaleCk);
check("a stale session is refused at Add — the sign-in-again sentence, and the flag beside it",
  !!staleOpts.json && staleOpts.json.ok === false && staleOpts.json.error === PASSKEY_MSG.signInAgain() && staleOpts.json.reauthRequired === true, J(staleOpts.json));
/* Stale at the finish: options minted while a session was fresh do not bind once it has aged
   past the window. */
const calFinCk = await sessionCookie(CAL, "member");
const finOpts = await api("passkeyRegisterOptions", {}, calFinCk);
check("(setup) the fresh session's options were issued", !!finOpts.json && finOpts.json.ok === true, J(finOpts.json && { ok: finOpts.json.ok }));
await ageSession(tokenOf(calFinCk), STEP_UP_FRESH_MIN + 5);
const authStaleFin = new SoftAuth();
const staleFin = await api("passkeyRegisterFinish", authStaleFin.attestation({ challenge: finOpts.json.publicKey.challenge }), calFinCk);
check("…and a finish presented after the window is refused the same way",
  !!staleFin.json && staleFin.json.ok === false && staleFin.json.error === PASSKEY_MSG.signInAgain() && staleFin.json.reauthRequired === true, J(staleFin.json));
check("…binding nothing", (await credsOf(CAL)).length === 1);

/* Stale at Remove: the passkey stands, and no note goes out — the refusal changed nothing. */
const calNotesBefore = (await notesFor(CAL)).length;
const staleRm = await api("passkeyRemove", { id: authC.id }, calStaleCk);
check("a stale session is refused at Remove, the same way",
  !!staleRm.json && staleRm.json.ok === false && staleRm.json.error === PASSKEY_MSG.signInAgain() && staleRm.json.reauthRequired === true, J(staleRm.json));
check("…the passkey stands and no note was sent",
  (await credsOf(CAL)).length === 1 && (await notesFor(CAL)).length === calNotesBefore);

/* A remembered-device resume is not an authentication: the session it opens carries no
   auth_at, and the step-up treats it as stale — while the session itself works for
   everything else, the card's read included. */
ao = await authOpts(CAL, { remember: true });
const afCal = await api("passkeyAuthFinish", authC.assertion({ challenge: ao.json.publicKey.challenge }));
const finCal = await api("signinFinish", {}, `bsi_sess=${cookieOf(afCal.res, "__Host-bsi_sess").value}`);
const calResumed = await api("resume", { remember: finCal.json.remember });
const calResumedCk = cookieOf(calResumed.res, "__Host-bsi_sess");
check("(setup) Cal's remembered device resumes", !!calResumed.json && calResumed.json.ok === true && !!calResumedCk, J(calResumed.json && { ok: calResumed.json.ok }));
const resumedSess = calResumedCk ? await readSession(calResumedCk.value) : null;
check("the resumed session carries no authentication time", !!resumedSess && resumedSess.authAt === 0, J(resumedSess && { authAt: resumedSess.authAt }));
const resumedMine = calResumedCk ? await api("myPasskeys", {}, `bsi_sess=${calResumedCk.value}`) : { json: null };
check("…yet the session itself is good — the card reads fine on it",
  !!resumedMine.json && resumedMine.json.ok === true && resumedMine.json.passkeys.length === 1, J(resumedMine.json && { n: resumedMine.json.passkeys && resumedMine.json.passkeys.length }));
const resumedOpts = calResumedCk ? await api("passkeyRegisterOptions", {}, `bsi_sess=${calResumedCk.value}`) : { json: null };
check("…but Add on it is refused as stale",
  !!resumedOpts.json && resumedOpts.json.ok === false && resumedOpts.json.reauthRequired === true, J(resumedOpts.json));
const resumedRm = calResumedCk ? await api("passkeyRemove", { id: authC.id }, `bsi_sess=${calResumedCk.value}`) : { json: null };
check("…and Remove on it is refused as stale, the passkey untouched",
  !!resumedRm.json && resumedRm.json.ok === false && resumedRm.json.reauthRequired === true && (await credsOf(CAL)).length === 1, J(resumedRm.json));

/* Signing in again completes the very change that was refused: a fresh session removes the
   passkey the stale and resumed sessions could not. */
const calFreshCk = await sessionCookie(CAL, "member");
const freshRm = await api("passkeyRemove", { id: authC.id }, calFreshCk);
check("a fresh session removes it — the refusal was a detour, not a dead end",
  !!freshRm.json && freshRm.json.ok === true && (await credsOf(CAL)).length === 0, J(freshRm.json));
check("the card carries the recovery the flag asks for — the re-authentication pop-up, and no sign-in-again button left on the card",
  appSrc.includes("reauthRequired") && appSrc.includes("function pkReauthOpen(") && !appSrc.includes("pkSignInAgain"));

/* ---------------------------------------------------------------- 10 · the re-authentication pop-up */
head("10 · The re-authentication pop-up's server half");
/* Eve, a member with both proofs: a password she set herself and a passkey. Her counts
   start clean, so every movement below is this section's own. */
const EVE = "eve.fictional@wisc.edu", EVE_PW = "eve-suite-password-1";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${EVE}, 'Eve Fictional', 'member', TRUE, FALSE)`;
await setOwnPassword(EVE, EVE_PW);
for (const a of ["reauthMethods", "reauthPassword", "passkeyReauthOptions", "passkeyReauthFinish"]) {
  const r = await api(a, {});
  check(`signed out, ${a} is refused at the door`, !!r.json && r.json.auth === true, J(r.json));
}
const eveCk = await sessionCookie(EVE, "member");
const authE = new SoftAuth();
const regE = await registerVia(eveCk, authE);
check("(setup) Eve registers a passkey, and holds a password of her own", !!regE.finish && regE.finish.ok === true, J(regE.finish));
const methods1 = await api("reauthMethods", {}, eveCk);
check("the pop-up's menu names the session account's own proofs — a passkey and a password; no Google while it is unconfigured, no CAPTCHA key while it is unset",
  !!methods1.json && methods1.json.ok === true && methods1.json.passkey === true && methods1.json.password === true &&
  methods1.json.google === false && methods1.json.captchaSiteKey === "", J(methods1.json));

/* Bound to the session's account: Eve's password presented at Ben's session is judged
   against BEN's credential, and the failure lands on Ben's counter — the action takes no
   address from the request, so there is nothing to aim. */
const benFailsBefore = (await lockoutCounts(BEN, "")).userFails;
const crossPw = await api("reauthPassword", { password: EVE_PW }, benCk);
check("Eve's password at Ben's session is refused — the session's account is the only one it can test",
  !!crossPw.json && crossPw.json.ok === false && crossPw.json.error === PASSKEY_MSG.wrongPassword(), J(crossPw.json));
check("…the failure counted against Ben's account, and Eve's counter is untouched",
  (await lockoutCounts(BEN, "")).userFails === benFailsBefore + 1 && (await lockoutCounts(EVE, "")).userFails === 0,
  J({ ben: await lockoutCounts(BEN, ""), eve: await lockoutCounts(EVE, "") }));
const benRo = await api("passkeyReauthOptions", {}, benCk);
check("a re-auth challenge names the session account's own passkeys — Ben's, not Eve's",
  !!benRo.json && benRo.json.ok === true &&
  benRo.json.publicKey.allowCredentials.some((c) => c.id === authLB.id) &&
  !benRo.json.publicKey.allowCredentials.some((c) => c.id === authE.id), J(benRo.json && benRo.json.publicKey && benRo.json.publicKey.allowCredentials));

/* Wrong passwords count, on the counter the sign-in lockout reads. */
const wrong1 = await api("reauthPassword", { password: "wrong-1" }, eveCk);
check("a wrong password in the pop-up is refused with the password-check sentence",
  !!wrong1.json && wrong1.json.ok === false && wrong1.json.error === PASSKEY_MSG.wrongPassword(), J(wrong1.json));
const wrong2 = await api("reauthPassword", { password: "wrong-2" }, eveCk);
check("…the second refusal already carries the CAPTCHA flag, so the pop-up draws the widget for the next attempt",
  !!wrong2.json && wrong2.json.captchaRequired === true, J(wrong2.json));
const eveFails2 = (await lockoutCounts(EVE, "")).userFails;
check("two wrong passwords moved the account's counter by two — the pop-up is no softer a door than the sign-in form",
  eveFails2 === 2, J({ userFails: eveFails2 }));

/* The gate, sign-in's own: from the third failure a challenge is verified BEFORE the
   password, and a refusal there writes nothing and moves nothing. Turnstile is stood in
   for at its own seam, as the CAPTCHA suite stands it in. */
const eveSigninsAtGate = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${EVE}`)[0].n;
const gatedNoToken = await api("reauthPassword", { password: EVE_PW }, eveCk);
check("past the threshold, even the RIGHT password is refused without a challenge token — the gate stands before the password",
  !!gatedNoToken.json && gatedNoToken.json.ok === false && gatedNoToken.json.captchaRequired === true, J(gatedNoToken.json));
check("…and the refusal wrote no sign-in row and moved no counter",
  (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${EVE}`)[0].n === eveSigninsAtGate &&
  (await lockoutCounts(EVE, "")).userFails === eveFails2);
process.env.TURNSTILE_SITE_KEY = "suite-site-key-not-real";
process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
setCaptchaFetch(async (u, opts = {}) => {
  const f = new URLSearchParams(String(opts.body || ""));
  const token = f.get("response") || "";
  const answer = (body) => ({ ok: true, status: 200, json: async () => body });
  if (token !== "suite-good-token") return answer({ success: false, "error-codes": ["invalid-input-response"] });
  return answer({ success: true, hostname: "home.badgersupports.org", action: "login", challenge_ts: new Date().toISOString() });
});
const gatedWrong = await api("reauthPassword", { password: "wrong-3", captchaToken: "suite-good-token" }, eveCk);
check("a verified challenge lets the attempt through to the password — which is then judged, and counted",
  !!gatedWrong.json && gatedWrong.json.ok === false && gatedWrong.json.error === PASSKEY_MSG.wrongPassword() &&
  (await lockoutCounts(EVE, "")).userFails === eveFails2 + 1, J(gatedWrong.json));

/* The password proof carries a refused change through: the session is aged, Add refuses,
   the proof verifies, and the SAME session — stamped, not replaced — issues the ceremony. */
await ageSession(tokenOf(eveCk), STEP_UP_FRESH_MIN + 5);
const eveStaleOpts = await api("passkeyRegisterOptions", {}, eveCk);
check("(setup) Eve's aged session is refused at Add", !!eveStaleOpts.json && eveStaleOpts.json.reauthRequired === true, J(eveStaleOpts.json));
const pwOk = await api("reauthPassword", { password: EVE_PW, captchaToken: "suite-good-token" }, eveCk);
check("the right password, challenged, verifies", !!pwOk.json && pwOk.json.ok === true, J(pwOk.json));
const eveSessAfter = await readSession(tokenOf(eveCk));
check("…and the same session reads fresh — the stamp moved; nobody signed in again",
  !!eveSessAfter && sessionFresh(eveSessAfter) === true, J(eveSessAfter && { authAt: eveSessAfter.authAt }));
const eveOptsAfter = await api("passkeyRegisterOptions", {}, eveCk);
check("…so the Add that was refused now issues its ceremony", !!eveOptsAfter.json && eveOptsAfter.json.ok === true, J(eveOptsAfter.json && { ok: eveOptsAfter.json.ok }));
delete process.env.TURNSTILE_SITE_KEY;
delete process.env.TURNSTILE_SECRET_KEY;
setCaptchaFetch((...a) => fetch(...a));

/* The passkey proof carries a refused change through the same way, under a purpose of its
   own: a challenge minted for signing in cannot be spent here. */
await ageSession(tokenOf(eveCk), STEP_UP_FRESH_MIN + 5);
const eveStaleRm = await api("passkeyRemove", { id: authE.id }, eveCk);
check("Eve's aged session is refused at Remove", !!eveStaleRm.json && eveStaleRm.json.reauthRequired === true, J(eveStaleRm.json));
const roE = await api("passkeyReauthOptions", {}, eveCk);
check("the re-auth challenge names Eve's own passkey",
  !!roE.json && roE.json.ok === true && roE.json.publicKey.allowCredentials.some((c) => c.id === authE.id),
  J(roE.json && roE.json.publicKey && roE.json.publicKey.allowCredentials));
const aoE = await api("passkeyAuthOptions", { email: EVE });
const crossPurpose = await api("passkeyReauthFinish", authE.assertion({ challenge: aoE.json.publicKey.challenge }), eveCk);
check("a sign-in challenge spent at the re-auth finish is refused — the purposes do not cross",
  !!crossPurpose.json && crossPurpose.json.ok === false, J(crossPurpose.json));
const rfE = await api("passkeyReauthFinish", authE.assertion({ challenge: roE.json.publicKey.challenge }), eveCk);
check("Eve's own passkey verifies as the proof", !!rfE.json && rfE.json.ok === true, J(rfE.json));
const eveSessFresh2 = await readSession(tokenOf(eveCk));
check("…the session is stamped fresh by the passkey proof too",
  !!eveSessFresh2 && sessionFresh(eveSessFresh2) === true, J(eveSessFresh2 && { authAt: eveSessFresh2.authAt }));
const eveRmAfter = await api("passkeyRemove", { id: authE.id }, eveCk);
check("…and the removal that was refused now completes",
  !!eveRmAfter.json && eveRmAfter.json.ok === true && (await credsOf(EVE)).length === 0, J(eveRmAfter.json));
const methodsAfter = await api("reauthMethods", {}, eveCk);
check("with the passkey gone, the menu stops offering it — the password remains",
  !!methodsAfter.json && methodsAfter.json.passkey === false && methodsAfter.json.password === true, J(methodsAfter.json));

/* The menu's Google half: offered only while Google is configured and switched on, and
   the account's address is one the Google door accepts. */
process.env.GOOGLE_SIGNIN_CLIENT_ID = "123456789-abcdefgh12345678.apps.googleusercontent.com";
process.env.GOOGLE_SIGNIN_CLIENT_SECRET = "suite-secret-not-real-0123456789";
process.env.GOOGLE_SIGNIN_REDIRECT_URI = "https://home.badgersupports.org/api/google/callback";
await kvSet("google_signin", { enabled: true });
const methodsG = await api("reauthMethods", {}, eveCk);
check("with Google configured and on, the menu offers the Google door to a wisc.edu account",
  !!methodsG.json && methodsG.json.google === true, J(methodsG.json));
await kvDel("google_signin");
for (const k of ["GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI"]) delete process.env[k];
const methodsG2 = await api("reauthMethods", {}, eveCk);
check("…and stops offering it when the configuration goes", !!methodsG2.json && methodsG2.json.google === false, J(methodsG2.json));

/* ---------------------------------------------------------------- 11 · the later pass */
head("11 · The later pass — the record, the handle, the offer, the reset, the ceiling");
const { userHandleFor: legacyHandle } = await imp("netlify/lib/webauthn.mjs");
const RAE = "rae.fictional@wisc.edu", NUL = "nul.fictional@wisc.edu", FLO = "flo.fictional@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${RAE}, 'Rae Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${NUL}, 'Nul Fictional', 'member', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${FLO}, 'Flo Fictional', 'member', TRUE, FALSE)`;
for (const u of [RAE, NUL, FLO]) {
  if (!(await subjOf(u))) await sql`UPDATE people SET subject = ${"subj-" + crypto.randomBytes(6).toString("hex")} WHERE username = ${u}`;
}
/* V-10/V-14/V-15 — the record a registration keeps. Rae's authenticator reports every
   bit: user verified, backup-eligible, currently backed up, and a real AAGUID. */
const raeCk = await sessionCookie(RAE, "member");
const authR = new SoftAuth();
const raeAaguid = Buffer.from("00112233445566778899aabbccddeeff", "hex");
const roR = await api("passkeyRegisterOptions", {}, raeCk);
check("the options hand out an opaque handle — not the derivation of her address",
  !!roR.json && !!roR.json.publicKey && typeof roR.json.publicKey.user.id === "string" &&
  roR.json.publicKey.user.id.length >= 40 && roR.json.publicKey.user.id !== legacyHandle(RAE),
  J(roR.json && roR.json.publicKey && roR.json.publicKey.user));
const regRFin = await api("passkeyRegisterFinish",
  authR.attestation({ challenge: roR.json.publicKey.challenge, flags: 0x5d, aaguid: raeAaguid }), raeCk);
check("(setup) Rae registers", !!regRFin.json && regRFin.json.ok === true, J(regRFin.json));
const raeRow = (await credsOf(RAE))[0];
check("the row keeps what the ceremony reported: UV at registration, both backup bits, the AAGUID",
  !!raeRow && raeRow.user_verified_registered === true && raeRow.backup_eligible === true &&
  raeRow.backup_state === true && raeRow.aaguid === b64u(raeAaguid),
  J(raeRow && { uv: raeRow.user_verified_registered, be: raeRow.backup_eligible, bs: raeRow.backup_state, aaguid: raeRow.aaguid }));
check("…and the handle it enrolled under is the one the options issued, stored on the row",
  !!raeRow && !!raeRow.user_handle && raeRow.user_handle === roR.json.publicKey.user.id, J(raeRow && { h: raeRow.user_handle }));
const mineR = await api("myPasskeys", {}, raeCk);
check("the member's list carries the backup bits for the card to draw",
  !!mineR.json && mineR.json.passkeys.length === 1 && mineR.json.passkeys[0].backupEligible === true &&
  mineR.json.passkeys[0].backupState === true, J(mineR.json && mineR.json.passkeys));
const roR2 = await api("passkeyRegisterOptions", {}, raeCk);
check("later options hand back the stored handle — one handle per account",
  !!roR2.json && roR2.json.publicKey.user.id === raeRow.user_handle, J(roR2.json && roR2.json.publicKey && roR2.json.publicKey.user));
/* The refresh at authentication — and UV as a record, never a rule. */
ao = await authOpts(RAE);
const afNoUv = await api("passkeyAuthFinish", authR.assertion({ challenge: ao.json.publicKey.challenge, flags: 0x01 }));
check("an assertion without the UV bit still signs in — the bit is recorded, never required",
  !!afNoUv.json && afNoUv.json.ok === true, J(afNoUv.json));
const raeRow2 = (await credsOf(RAE))[0];
check("…and the record moved with it: last UV false, backup state false, the counter advanced",
  raeRow2.user_verified_last === false && raeRow2.backup_state === false && Number(raeRow2.sign_count) === 1,
  J({ uv: raeRow2.user_verified_last, bs: raeRow2.backup_state, c: raeRow2.sign_count }));
/* V-19 — a returned handle is checked. */
ao = await authOpts(RAE);
const afGoodHandle = await api("passkeyAuthFinish", authR.assertion({ challenge: ao.json.publicKey.challenge, userHandle: raeRow.user_handle }));
check("an assertion returning the account's own handle signs in", !!afGoodHandle.json && afGoodHandle.json.ok === true, J(afGoodHandle.json));
ao = await authOpts(RAE);
const afBadHandle = await api("passkeyAuthFinish", authR.assertion({ challenge: ao.json.publicKey.challenge, userHandle: b64u(crypto.randomBytes(32)) }));
check("…one returning a foreign handle is refused, with the plain sentence",
  !!afBadHandle.json && afBadHandle.json.ok === false && afBadHandle.json.error === PASSKEY_MSG.failed(), J(afBadHandle.json));
const handleNote = (await sql`SELECT note FROM signins WHERE username = ${RAE} AND ok = FALSE ORDER BY ts DESC LIMIT 1`)[0];
check("…and the refusal is recognisable in the log without holding any secret",
  !!handleNote && handleNote.note === "passkey: handle", J(handleNote));
/* A legacy credential: inserted as a pre-056 row stands — no handle, no record columns. */
const authLegacy = new SoftAuth();
await sql`INSERT INTO passkey_credentials (credential_id, username, public_key, sign_count, transports, label)
          VALUES (${authLegacy.id}, ${CAL}, ${b64u(authLegacy.cose())}, 0, 'internal', 'Legacy key')`;
const calLegacyRow = (await credsOf(CAL)).find((c) => c.credential_id === authLegacy.id);
check("(setup) Cal holds a pre-056 credential — no handle stored, no record columns",
  !!calLegacyRow && calLegacyRow.user_handle === null && calLegacyRow.backup_state === null, J(calLegacyRow && { h: calLegacyRow.user_handle }));
ao = await authOpts(CAL);
const afLegacy = await api("passkeyAuthFinish", authLegacy.assertion({ challenge: ao.json.publicKey.challenge }));
check("an old-style credential still signs in — nothing presented, nothing required",
  !!afLegacy.json && afLegacy.json.ok === true, J(afLegacy.json));
ao = await authOpts(CAL);
const afLegacyHandle = await api("passkeyAuthFinish", authLegacy.assertion({ challenge: ao.json.publicKey.challenge, userHandle: legacyHandle(CAL) }));
check("…and presenting the handle its own options issued — the retired derivation — signs in too",
  !!afLegacyHandle.json && afLegacyHandle.json.ok === true, J(afLegacyHandle.json));
ao = await authOpts(CAL);
const afLegacyBad = await api("passkeyAuthFinish", authLegacy.assertion({ challenge: ao.json.publicKey.challenge, userHandle: b64u(crypto.randomBytes(32)) }));
check("…but a foreign handle is refused even on a legacy credential",
  !!afLegacyBad.json && afLegacyBad.json.ok === false, J(afLegacyBad.json));
/* V-8 — a P-384 key (alg -35): genuine in every way the library checks, never offered. */
const auth384 = (() => {
  const kp = crypto.generateKeyPairSync("ec", { namedCurve: "P-384" });
  const jwk384 = kp.publicKey.export({ format: "jwk" });
  const credId = crypto.randomBytes(32);
  const cose = cborEnc(new Map([[1, 2], [3, -35], [-1, 2],
    [-2, Buffer.from(jwk384.x, "base64url")], [-3, Buffer.from(jwk384.y, "base64url")]]));
  return { attestation({ challenge }) {
    const len = Buffer.alloc(2); len.writeUInt16BE(credId.length);
    const authData = Buffer.concat([sha256(RP_ID), Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), len, credId, cose]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin: ORIGIN, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", authData], ["attStmt", new Map()]]));
    return { id: b64u(credId), response: { attestationObject: b64u(attestationObject), clientDataJSON: b64u(clientDataJSON), transports: ["internal"] } };
  } };
})();
const ro384 = await api("passkeyRegisterOptions", {}, raeCk);
const fin384 = await api("passkeyRegisterFinish", auth384.attestation({ challenge: ro384.json.publicKey.challenge }), raeCk);
check("a key declaring an algorithm the options never offered (-35) is refused",
  !!fin384.json && fin384.json.ok === false && fin384.json.error === PASSKEY_MSG.failed(), J(fin384.json));
check("…and nothing was stored for it", (await credsOf(RAE)).length === 1);
/* V-25 — the reset advisory, at both ends of the reset. */
const raeNotesBefore = (await notesFor(RAE)).length;
const reset1 = await peopleRoutes.adminResetPassword.run({ body: { username: RAE }, session: deeSess });
check("a director's reset of Rae names her passkey count beside the code",
  !!reset1 && reset1.ok === true && reset1.passkeys === 1 && typeof reset1.starter === "string",
  J(reset1 && { passkeys: reset1.passkeys }));
const raeCk2 = await sessionCookie(RAE, "member");
const chpw = await api("changePassword", { current: reset1.starter, next: "rae-chosen-password-1" }, raeCk2);
check("completing the reset names the count in its reply too",
  !!chpw.json && chpw.json.ok === true && chpw.json.passkeys === 1, J(chpw.json));
let raeNotes = await notesFor(RAE);
const resetNote = raeNotes[raeNotes.length - 1];
check("…and queues the reset note — the same kind, the reset words, pointing at My Account",
  raeNotes.length === raeNotesBefore + 1 && !!resetNote && resetNote.subject === "Your Connect password was reset" &&
  resetNote.body.includes("Your passkeys were not changed") && resetNote.body.includes("My Account") &&
  !!resetNote.meta && resetNote.meta.change === "reset", J(resetNote && resetNote.subject));
const raeCk3 = cookieOf(chpw.res, "__Host-bsi_sess");
const chpw2 = await api("changePassword", { current: "rae-chosen-password-1", next: "rae-chosen-password-2" },
  raeCk3 ? `bsi_sess=${raeCk3.value}` : raeCk2);
check("an ordinary change afterwards answers as it always has — no count named",
  !!chpw2.json && chpw2.json.ok === true && chpw2.json.passkeys === undefined, J(chpw2.json));
raeNotes = await notesFor(RAE);
check("…and sends no second note", raeNotes.length === raeNotesBefore + 1);
const resetNul = await peopleRoutes.adminResetPassword.run({ body: { username: NUL }, session: deeSess });
check("a reset for an account with no passkeys names zero",
  !!resetNul && resetNul.ok === true && resetNul.passkeys === 0, J(resetNul && { passkeys: resetNul.passkeys }));
const nulCk = await sessionCookie(NUL, "member");
const chpwNul = await api("changePassword", { current: resetNul.starter, next: "nul-chosen-password-1" }, nulCk);
check("…its completion answers plainly, and queues nothing",
  !!chpwNul.json && chpwNul.json.ok === true && chpwNul.json.passkeys === undefined && (await notesFor(NUL)).length === 0, J(chpwNul.json));
/* V-34 — the enrolment ceiling, counted from the log; stale presses logged apart. */
const floCk = await sessionCookie(FLO, "member");
const authF = new SoftAuth();
let lastFail = null;
for (let i = 0; i < 10; i++) {
  const o = await api("passkeyRegisterOptions", {}, floCk);
  const body = authF.attestation({ challenge: o.json.publicKey.challenge });
  body.response.attestationObject = "AAAA"; /* unparseable: the finish refuses, and counts it */
  lastFail = await api("passkeyRegisterFinish", body, floCk);
}
check("ten refused finishes are each refused with the plain sentence",
  !!lastFail.json && lastFail.json.ok === false && lastFail.json.error === PASSKEY_MSG.failed(), J(lastFail.json));
const enrolRows = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${FLO} AND ok = FALSE AND note = 'passkey: enrol'`)[0].n;
check("…and each wrote one content-free row to the sign-in log", enrolRows === 10, J({ enrolRows }));
check("…none of which moved the password lockout — passkey rows never count there",
  (await lockoutCounts(FLO, "")).userFails === 0, J(await lockoutCounts(FLO, "")));
const pausedOpts = await api("passkeyRegisterOptions", {}, floCk);
check("past the ceiling, the options refuse with the pause sentence",
  !!pausedOpts.json && pausedOpts.json.ok === false && pausedOpts.json.error === PASSKEY_MSG.enrolPaused(), J(pausedOpts.json));
const pausedRm = await api("passkeyRemove", { id: authF.id }, floCk);
check("…and a removal refuses the same way, before any question of whose key it is",
  !!pausedRm.json && pausedRm.json.ok === false && pausedRm.json.error === PASSKEY_MSG.enrolPaused(), J(pausedRm.json));
check("…the ceiling's own refusals wrote no further rows",
  (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${FLO} AND ok = FALSE AND note = 'passkey: enrol'`)[0].n === 10);
check("Flo holds no credential — the refused finishes stored nothing", (await credsOf(FLO)).length === 0);
const calStaleCk2 = await sessionCookie(CAL, "member");
await ageSession(tokenOf(calStaleCk2), STEP_UP_FRESH_MIN + 5);
const staleOpts2 = await api("passkeyRegisterOptions", {}, calStaleCk2);
check("a stale press is still the re-authentication detour, never the pause",
  !!staleOpts2.json && staleOpts2.json.reauthRequired === true, J(staleOpts2.json));
const staleRows = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${CAL} AND ok = FALSE AND note = 'passkey: stale'`)[0].n;
check("…logged under its own note", staleRows >= 1, J({ staleRows }));
const calFreshCk2 = await sessionCookie(CAL, "member");
const regCal2 = await registerVia(calFreshCk2, new SoftAuth());
check("…and a fresh session enrols at once — the stale presses never counted toward the ceiling",
  !!regCal2.finish && regCal2.finish.ok === true, J(regCal2.finish));
/* V-35 — the Signal API is client-only; its guard is asserted at the source, and the
   browser suite proves the removal it rides still completes end to end. */
check("the client's removal path carries the guarded Signal API call",
  appSrc.includes("function pkSignalRemoved(") && appSrc.includes("signalUnknownCredential") &&
  appSrc.includes('typeof PublicKeyCredential.signalUnknownCredential === "function"'), "");

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
