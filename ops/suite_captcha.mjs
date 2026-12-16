/* ops/suite_captcha.mjs — THE CAPTCHA GATE on password sign-in, proved against a stand-in
 * Cloudflare. 13 November 2026 (QUEUE.md CAPTCHA-GATE).
 *
 * Runs entirely in this process on an in-memory Postgres (BSI_LOCAL_DB), through the
 * function's own entry point. "Cloudflare" here is this file, behind netlify/lib/captcha.mjs's
 * own test seam (setCaptchaFetch — the seam SPILL's verifier has carried since its first
 * version): it implements the answers Cloudflare's server-side validation documents — a token
 * verifies once and is then spent (`timeout-or-duplicate`), a token it never issued is refused
 * (`invalid-input-response`), and it can be unreachable. IT IS NOT CLOUDFLARE. The real service,
 * with Cloudflare's published test keys, is exercised separately against the dev rig and that
 * evidence is recorded in the build's handoff; nothing here shows the live widget exists.
 * Every person is fictional. Numbered sections:
 *   1 · The configuration surface: signinConfig hands the page the site key, and none when unset.
 *   2 · The threshold boundary: attempt 1 unflagged, attempt 2 flagged, attempt 3 refused
 *       without a token — and the failure count does not move on a challenge refusal.
 *       (30 November 2026, audit CON-04: a refusal AT THE GATE — no token, a refused token,
 *       the service down, no secret — carries the gate's own sentence and a `captchaFailed`
 *       marker, not the password sentence: the gate refuses before the password is looked
 *       at, so the sentence reports only the check's failure and is the same for an address
 *       that does not exist. A failure that PASSES the gate keeps the generic sentence.)
 *   3 · A valid token and a wrong password count exactly once; a spent token, a token for
 *       another hostname and a token for another action are all refused; a fresh token and
 *       the right password sign in.
 *   4 · An address that does not exist is answered exactly as one that does (F3), and the
 *       lockout still lands at five counted failures, gate or no gate.
 *   5 · Siteverify down: a challenged attempt fails closed, the count unmoved, while an
 *       unchallenged attempt never consults Cloudflare at all.
 *   6 · No secret configured: a challenged attempt fails closed, the count unmoved.
 *   7 · The reset code rides the same gate: refused tokenless, admitted with a fresh token.
 *   8 · The Google door is untouched: its refusal is the baseline's, word for word.
 *   9 · Static guards: the clients carry the token wiring and the widget's home, and the
 *       enforced CSP names Cloudflare in script-src and frame-src. Source shape only — the
 *       behaviour is §§1–8; the rendered walk is the browser check's, at the merge.
 *
 *   node ops/suite_captcha.mjs
 * Prints "N passed, M failed" — the stdout is the result. It opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
for (const k of ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "TURNSTILE_VERIFY_URL",
                 "GOOGLE_SIGNIN_CLIENT_ID", "GOOGLE_SIGNIN_CLIENT_SECRET", "GOOGLE_SIGNIN_REDIRECT_URI"]) delete process.env[k];
process.env.TURNSTILE_SITE_KEY = "suite-site-key-not-real";
process.env.TURNSTILE_SECRET_KEY = "suite-secret-not-real";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_captcha: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe CAPTCHA gate — in-process, a stand-in Cloudflare, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { makeCredential, lockoutCounts, resetCodeExpiry } = await imp("netlify/lib/auth.mjs");
const { setCaptchaFetch } = await imp("netlify/lib/captcha.mjs");
const { signinRoutes } = await imp("netlify/actions/signin.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

const ORIGIN = "https://home.badgersupports.org";
const GENERIC = "Incorrect email or password.";
const CAPTCHA_FAILED = "The verification check didn't go through, so your password wasn't checked. Try the check again, or ask a Student Director to reset your password — email directors@badgersupports.org.";
const LOCKED = "Too many sign-in attempts. Wait 15 minutes and try again.";

/* The people, all fictional, one per section so no section's failures are another's. */
const ANA = "ana.fictional@wisc.edu";    // §§2–3 — own password
const GHOST = "ghost.fictional@wisc.edu"; // §4 — no account at all
const CAL = "cal.fictional@wisc.edu";    // §5 — Siteverify down
const DEE = "dee.fictional@wisc.edu";    // §6 — no secret
const BEN = "ben.fictional@wisc.edu";    // §7 — a reset code is his only credential
const EVE = "eve.fictional@wisc.edu";    // §5 — never challenged
const PW = "correct horse battery staple";
const CODE = "483920";
for (const [u, name] of [[ANA, "Ana Fictional"], [CAL, "Cal Fictional"], [DEE, "Dee Fictional"], [BEN, "Ben Fictional"], [EVE, "Eve Fictional"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${name}, 'member', TRUE, FALSE)`;
}
async function credential(u, password, kind, expiresAt = null) {
  const c = await makeCredential(password);
  await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations, expires_at)
            VALUES (${u}, ${kind}, ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${expiresAt})`;
}
await credential(ANA, PW, "own");
await credential(CAL, PW, "own");
await credential(DEE, PW, "own");
await credential(EVE, PW, "own");
await credential(BEN, CODE, "reset", resetCodeExpiry());

/* ---------------------------------------------------------------- the stand-in Cloudflare */
/* Tokens it has "issued" and not yet spent. A token verifies once; the second presentation is
   `timeout-or-duplicate`, exactly as the real service answers a replay. */
const issued = new Set();
let verifyCalls = 0, verifyDown = false;
const mint = (name) => { issued.add(name); return name; };
setCaptchaFetch(async (u, opts = {}) => {
  verifyCalls++;
  if (verifyDown) throw new Error("suite: the stand-in service is unreachable");
  const f = new URLSearchParams(String(opts.body || ""));
  const token = f.get("response") || "";
  const answer = (body) => ({ ok: true, status: 200, json: async () => body });
  if (token === "tok-secret-refused") return answer({ success: false, "error-codes": ["invalid-input-secret"] });
  if (token === "tok-wronghost") return answer({ success: true, hostname: "evil.example", action: "login" });
  if (token === "tok-wrongaction") return answer({ success: true, hostname: "home.badgersupports.org", action: "newsletter" });
  if (!issued.has(token)) return answer({ success: false, "error-codes": ["invalid-input-response"] });
  issued.delete(token);
  return answer({ success: true, hostname: "home.badgersupports.org", action: "login", challenge_ts: new Date().toISOString() });
});

/* ---------------------------------------------------------------- helpers */
async function api(action, body = {}, ip = "") {
  const res = await handler(new Request(ORIGIN + "/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...(ip ? { "x-nf-client-connection-ip": ip } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), {});
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { res, json, text };
}
const IP = { [ANA]: "192.0.2.11", [GHOST]: "192.0.2.12", [CAL]: "192.0.2.13", [DEE]: "192.0.2.14", [BEN]: "192.0.2.15", [EVE]: "192.0.2.16" };
const login = (u, password, token) => api("login", { username: u, password, ...(token ? { captchaToken: token } : {}) }, IP[u]);
const fails = async (u) => (await lockoutCounts(u, IP[u])).userFails;
const shape = (r) => ({ ok: r.json && r.json.ok, error: r.json && r.json.error, captchaRequired: !!(r.json && r.json.captchaRequired), captchaFailed: !!(r.json && r.json.captchaFailed) });

/* ---------------------------------------------------------------- 1 · the configuration surface */
head("1 · signinConfig hands the page the site key, and none when unset");
{
  const cfg = await signinRoutes.signinConfig.run({ body: { door: "main" } });
  check("the site key set in the environment is the one the config answer carries", cfg.ok && cfg.captchaSiteKey === "suite-site-key-not-real", JSON.stringify(cfg));
  const saved = process.env.TURNSTILE_SITE_KEY;
  delete process.env.TURNSTILE_SITE_KEY;
  const bare = await signinRoutes.signinConfig.run({ body: { door: "main" } });
  check("unset, the field is empty — no widget is drawn, and nothing else about the answer changes",
    bare.ok && bare.captchaSiteKey === "" && bare.google === false, JSON.stringify(bare));
  process.env.TURNSTILE_SITE_KEY = saved;
}

/* ---------------------------------------------------------------- 2 · the threshold boundary */
head("2 · attempts 1–2 are ordinary failures; attempt 3 without a token is refused, uncounted");
{
  const a1 = await login(ANA, "wrong-1");
  check("attempt 1: the generic sentence, no flag", shape(a1).error === GENERIC && !shape(a1).captchaRequired, a1.text);
  check("attempt 1 counted once", (await fails(ANA)) === 1);
  const a2 = await login(ANA, "wrong-2");
  check("attempt 2: the same sentence, and now the flag — the NEXT attempt is challenged",
    shape(a2).error === GENERIC && shape(a2).captchaRequired, a2.text);
  check("attempt 2 counted", (await fails(ANA)) === 2);
  const rowsBefore = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${ANA}`)[0].n;
  const a3 = await login(ANA, "wrong-3");
  check("attempt 3 with no token: refused at the gate with the check's own sentence, the flag and the marker (CON-04)",
    shape(a3).error === CAPTCHA_FAILED && shape(a3).captchaRequired && shape(a3).captchaFailed, a3.text);
  check("the refusal did not move the failure count", (await fails(ANA)) === 2);
  const rowsAfter = (await sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${ANA}`)[0].n;
  check("the refusal wrote no row to the sign-in log", rowsAfter === rowsBefore, `${rowsBefore} -> ${rowsAfter}`);
  const a3b = await login(ANA, PW, "tok-never-issued");
  check("attempt 3 with a token Cloudflare never issued: refused the same way, with the CORRECT password — and the answer says the check failed, not the password",
    shape(a3b).error === CAPTCHA_FAILED && shape(a3b).captchaRequired && shape(a3b).captchaFailed, a3b.text);
  check("the count still has not moved — the gate cannot be used to push a member toward lockout",
    (await fails(ANA)) === 2);
}

/* ---------------------------------------------------------------- 3 · the token's terms */
head("3 · a valid token + a wrong password counts once; spent, foreign and misaddressed tokens are refused");
{
  const b1 = await login(ANA, "wrong-4", mint("tok-a1"));
  check("valid token, wrong password: the generic sentence and the flag", shape(b1).error === GENERIC && shape(b1).captchaRequired, b1.text);
  check("…and the failure counted exactly once", (await fails(ANA)) === 3);
  const b2 = await login(ANA, PW, "tok-a1");
  check("the same token a second time: refused at the gate — tokens are single-use", shape(b2).error === CAPTCHA_FAILED && shape(b2).captchaRequired && shape(b2).captchaFailed, b2.text);
  check("the replay did not count", (await fails(ANA)) === 3);
  const b3 = await login(ANA, PW, "tok-wronghost");
  check("a token verified for another hostname: refused at the gate", shape(b3).error === CAPTCHA_FAILED && (await fails(ANA)) === 3, b3.text);
  const b4 = await login(ANA, PW, "tok-wrongaction");
  check("a token minted for another action: refused at the gate", shape(b4).error === CAPTCHA_FAILED && (await fails(ANA)) === 3, b4.text);
  const b5 = await login(ANA, PW, "tok-secret-refused");
  check("Cloudflare refusing our secret: refused too — fail closed, and it is our fault, not the signer's",
    shape(b5).error === CAPTCHA_FAILED && (await fails(ANA)) === 3, b5.text);
  const b6 = await login(ANA, PW, mint("tok-a2"));
  check("a fresh token and the right password sign in", b6.json && b6.json.ok === true && !!b6.json.user, b6.text);
  check("the sign-in set the session cookie", (b6.res.headers.get("set-cookie") || "").includes("bsi_sess="));
}

/* ---------------------------------------------------------------- 4 · no account, same answers; the lockout still lands */
head("4 · an unknown address is answered exactly as a known one, and five counted failures still lock");
{
  const g1 = await login(GHOST, "wrong-1");
  const g2 = await login(GHOST, "wrong-2");
  check("unknown address, attempts 1–2: the same shapes a known address got in §2",
    shape(g1).error === GENERIC && !shape(g1).captchaRequired && shape(g2).error === GENERIC && shape(g2).captchaRequired,
    `${g1.text} / ${g2.text}`);
  const g3 = await login(GHOST, "wrong-3");
  check("unknown address, attempt 3 tokenless: refused at the gate with the same sentence a known address gets, uncounted",
    shape(g3).error === CAPTCHA_FAILED && shape(g3).captchaRequired && (await fails(GHOST)) === 2, g3.text);
  for (const t of ["tok-g1", "tok-g2", "tok-g3"]) await login(GHOST, "wrong-x", mint(t));
  check("three token-carrying failures bring the count to five", (await fails(GHOST)) === 5);
  const g6 = await login(GHOST, "wrong-6", mint("tok-g4"));
  check("the next attempt is the lockout's answer, not the gate's", shape(g6).error === LOCKED, g6.text);
}

/* ---------------------------------------------------------------- 5 · Siteverify down */
head("5 · Siteverify unreachable: challenged attempts fail closed; unchallenged ones never call it");
{
  await login(CAL, "wrong-1");
  const c2 = await login(CAL, "wrong-2");
  check("setup: two counted failures, the flag standing", shape(c2).captchaRequired && (await fails(CAL)) === 2, c2.text);
  verifyDown = true;
  const callsBefore = verifyCalls;
  const c3 = await login(CAL, PW, mint("tok-c1"));
  check("challenged, service down, CORRECT password: refused at the gate with the check's own sentence — the password is not blamed for Cloudflare being down",
    shape(c3).error === CAPTCHA_FAILED && shape(c3).captchaRequired && shape(c3).captchaFailed, c3.text);
  check("the count did not move", (await fails(CAL)) === 2);
  const e1 = await login(EVE, "wrong-1");
  check("an unchallenged failure while the service is down is an ordinary counted failure",
    shape(e1).error === GENERIC && !shape(e1).captchaRequired && (await fails(EVE)) === 1, e1.text);
  check("Cloudflare was consulted for the challenged attempt only", verifyCalls === callsBefore + 1,
    `${callsBefore} -> ${verifyCalls}`);
  verifyDown = false;
  const c4 = await login(CAL, PW, mint("tok-c2"));
  check("service back, a fresh token and the right password sign in", c4.json && c4.json.ok === true, c4.text);
}

/* ---------------------------------------------------------------- 6 · no secret configured */
head("6 · no secret configured: challenged attempts fail closed until the key lands");
{
  await login(DEE, "wrong-1");
  await login(DEE, "wrong-2");
  check("setup: two counted failures", (await fails(DEE)) === 2);
  const saved = process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  const d3 = await login(DEE, PW, mint("tok-d1"));
  check("challenged, no secret, CORRECT password: refused at the gate with the check's own sentence",
    shape(d3).error === CAPTCHA_FAILED && shape(d3).captchaRequired && shape(d3).captchaFailed, d3.text);
  check("the count did not move", (await fails(DEE)) === 2);
  process.env.TURNSTILE_SECRET_KEY = saved;
  const d4 = await login(DEE, PW, mint("tok-d2"));
  check("the secret restored, a fresh token and the right password sign in", d4.json && d4.json.ok === true, d4.text);
}

/* ---------------------------------------------------------------- 7 · the reset code rides the same gate */
head("7 · a reset code is a password through the same door: refused tokenless, admitted with a token");
{
  await login(BEN, "000000");
  const r2 = await login(BEN, "111111");
  check("setup: two wrong codes counted, the flag standing", shape(r2).captchaRequired && (await fails(BEN)) === 2, r2.text);
  const r3 = await login(BEN, CODE);
  check("the REAL code without a token: refused at the gate, before the code is ever checked — and the answer blames the check, not the code",
    shape(r3).error === CAPTCHA_FAILED && shape(r3).captchaRequired && shape(r3).captchaFailed, r3.text);
  check("the refusal did not spend or count anything", (await fails(BEN)) === 2);
  const r4 = await login(BEN, CODE, mint("tok-b1"));
  check("a fresh token and the real code sign in", r4.json && r4.json.ok === true, r4.text);
}

/* ---------------------------------------------------------------- 8 · the Google door is untouched */
head("8 · the Google door's answers are the baseline's, word for word");
{
  const cfg = await api("signinConfig", { door: "main" }, IP[ANA]);
  check("signinConfig still answers, Google off as configured", cfg.json && cfg.json.ok === true && cfg.json.google === false, cfg.text);
  const gs = await api("googleStart", { door: "main", email: ANA, remember: false, resume: {} }, IP[ANA]);
  check("googleStart refuses exactly as it did before the gate",
    gs.json && gs.json.ok === false && gs.json.google === false &&
    gs.json.error === "Google sign-in is not available right now. Sign in with your Badger Supports password.",
    gs.text);
}

/* ---------------------------------------------------------------- 9 · static guards */
head("9 · the clients and the policy carry their halves (source shape; behaviour is §§1–8)");
{
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
  const app = read("repo/assets/js/app.js");
  check("app.js sends the taken token with the password attempt", app.includes("captchaToken: captchaTake()"));
  check("app.js draws the widget's home in the sign-in form", app.includes('id="signin-captcha-row"') && app.includes('id="signin-captcha"'));
  check("app.js loads the widget from Cloudflare, explicitly rendered", app.includes("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"));
  check("app.js answers a gate refusal with the check's own sentence, not the password sentence (CON-04)",
    app.includes("res.captchaFailed") && app.includes("app:signin:captcha-failed") && app.includes('id="signin-captcha-note"'));
  check("the server names the gate's sentence and marker in its login refusal (CON-04)",
    read("netlify/functions/api.mjs").includes("captchaFailed: true") && read("netlify/functions/api.mjs").includes("srv:auth:captcha-failed"));
  check("the Mock's signinConfig answers the site key empty", app.includes('captchaSiteKey: ""'));
  const door = read("repo/assets/js/sso-door.js");
  check("sso-door.js holds the shared token machinery", door.includes("captchaRequired") && door.includes("SsoDoor") && door.includes("captcha: captcha"));
  check("the website door sends and notes the token", read("repo/assets/js/public-sso.js").includes('SsoDoor.captcha.take("public-sso")') && read("repo/assets/js/public-sso.js").includes('SsoDoor.captcha.note("public-sso", r)'));
  check("the SPILL door sends and notes the token", read("repo/assets/js/spill-sso.js").includes('SsoDoor.captcha.take("spill-sso")') && read("repo/assets/js/spill-sso.js").includes('SsoDoor.captcha.note("spill-sso", r)'));
  check("both door pages draw the widget's home", read("repo/public-sso.html").includes('id="public-sso-captcha"') && read("repo/spill-sso.html").includes('id="spill-sso-captcha"'));
  const toml = read("netlify.toml");
  const cspLine = (toml.split("\n").find((l) => l.includes("Content-Security-Policy =")) || "");
  check("the enforced CSP names Cloudflare in script-src", cspLine.includes("script-src 'self' https://challenges.cloudflare.com"));
  check("the enforced CSP names Cloudflare in frame-src", cspLine.includes("frame-src https://www.instagram.com https://challenges.cloudflare.com"));
  check("connect-src gained nothing — Siteverify is the server's call, not the browser's", !/connect-src[^;]*challenges/.test(cspLine));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
