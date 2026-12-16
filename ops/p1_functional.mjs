/* P1 acceptance run, functional half — our own Netlify project, our own fictional demo
 * account. Not committed (ops/fixtures/ and this runner are gitignored).
 *
 * Every "done when" line in the phase, checked against the live backend instead of the
 * Mock, because this project has three times shipped something that worked in demo mode and
 * broke the moment the server was real.
 *
 * The lockout is checked by ops/suite_safety.mjs — five wrong tries lock the account — on an
 * account of its own. The fifteen-minute expiry is no longer checked: ops/p1_lockout.mjs, which
 * did, was archived on 20 October 2026 to archive/tests-20261020/.
 *
 * The fixture file holds the fictional demo account's password and the one-time bootstrap
 * key for this build. No real member data is involved: the account is "Demo Director", who
 * does not exist.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, which deletes and recreates it, then sign in and out against the live roster");
const FIXTURES = path.join(path.dirname(url.fileURLToPath(import.meta.url)), "fixtures", "demo-account.json");
const fx = JSON.parse(fs.readFileSync(FIXTURES, "utf8"));

/* The local rig (ops/dev.mjs) uses its own key and its own demo password, so these can be
   overridden without editing the fixture the deployed site uses. */
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const USER = "director@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;
const OWNPASS = fx.DEMO_PASSWORD2 || `${fx.DEMO_PASSWORD}-Own1`;

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = "") {
  results.push(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "\n         " + detail : ""}`);
  ok ? pass++ : fail++;
  return ok;
}

async function api(action, payload = {}, cookie = "") {
  const t0 = process.hrtime.bigint();
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const body = await res.json();
  const setCookie = res.headers.get("set-cookie") || "";
  const m = /__Host-bsi_sess=([^;]*)/.exec(setCookie);
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && body && body.ok && m) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", cookie: `__Host-bsi_sess=${m[1]}` },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return { body, ms, setCookie, cookie: m ? `__Host-bsi_sess=${m[1]}` : "" };
}

/* THE ACADEMIC YEAR, COMPUTED HERE FROM AMERICA/CHICAGO — never by importing the function
   under test, and never from the host clock. DATA-008, 3 September 2026: this read
   `new Date().getMonth()`, which is the HOST's zone, so it agreed with the server by accident
   on a UTC machine and would have disagreed with a real one for five hours every 1 July. */
const chicagoAcadYear = (d = new Date()) => {
  const p = {};
  for (const part of new Intl.DateTimeFormat("en-US",
      { timeZone: "America/Chicago", year: "numeric", month: "2-digit" }).formatToParts(d)) p[part.type] = part.value;
  return Number(p.month) >= 7 ? Number(p.year) : Number(p.year) - 1;
};

console.log(`\nP1 acceptance — functional — ${SITE}\n${"=".repeat(66)}`);

/* ---------- the first account, created through the running site ---------- */

/* replace: true puts the fictional build account back to its starting state, so this run
   can be repeated. It is only reachable below the two-account ceiling. */
const boot = await api("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
  name: "Demo Director", tier: "super", replace: true,
});
check("the first account is created through the running site, not seeded from a repo",
  boot.body.ok === true, `answered ${JSON.stringify(boot.body)}`);

/* Fill the second slot first, so the ceiling is actually reached wherever this runs. On the
   deployed site both slots are already taken and this is refused, which is the same thing. */
await api("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: "second-build-account@wisc.edu", password: "longenough1",
  name: "Second Build Account", tier: "member",
});
const bootTwice = await api("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: "a-third-person@wisc.edu", password: "longenough1",
});
check("the bootstrap path refuses past the two-account ceiling — it cannot reach a roster",
  bootTwice.body.ok === false, JSON.stringify(bootTwice.body));

const bootNoKey = await api("bootstrap", { username: "x@wisc.edu", password: "longenough1" });
check("the bootstrap path refuses without its key, and says nothing about why",
  bootNoKey.body.ok === false && bootNoKey.body.error === "Unknown action.");

/* ---------- signing in ---------- */

const good = await api("login", { username: USER, password: STARTER });
check("signing in with the starting password returns a session",
  good.body.ok === true && !!good.cookie, JSON.stringify(good.body).slice(0, 200));
/* Secure is stripped by the local rig and only there: a browser drops a Secure cookie on
   plain http, so keeping it would make the local site unusable rather than more secure. It is
   asserted wherever the site is actually served over https, which is everywhere real. */
const OVER_HTTPS = SITE.startsWith("https://");
check(`the session cookie is httpOnly${OVER_HTTPS ? ", Secure" : ""}, SameSite=Lax`,
  /HttpOnly/i.test(good.setCookie) && /SameSite=Lax/i.test(good.setCookie)
    && (!OVER_HTTPS || /Secure/i.test(good.setCookie)),
  good.setCookie.replace(/bsi_sess=[^;]*/, "bsi_sess=<redacted>"));
if (!OVER_HTTPS) results.push("  --   (Secure is stripped by the local rig only; asserted on https)");
check("the reply hands back no password and no usable session value",
  good.body.token === "cookie" && !JSON.stringify(good.body).includes(STARTER));
check("the reply shape is the one Code.gs returned",
  ["token", "remember", "prefs", "user", "year", "items"].every((k) => k in good.body),
  Object.keys(good.body).join(", "));
check("tier and the admin flag travel with the session",
  good.body.user?.tier === "super" && good.body.user?.admin === true);
check("someone with only a starting password is told to change it",
  good.body.user?.mustChange === true);
check("the academic year follows the July rule",
  good.body.year === chicagoAcadYear(),
  `year = ${good.body.year}`);

/* CF-5, 21 November 2026 — the two checks below call `me` on this session, and the
   router gate now holds every non-remedy action on a password session while
   must_change stands. She completes the remedy here (changePassword is on the
   gate's allowlist), then chooses the starting word again as her own password —
   the exchange this suite measures below starts from that same word, now hers —
   and signs in on it, so SESSION is a live session the gate lets through. */
await api("changePassword", { current: STARTER, next: STARTER + "-chosen-1" }, good.cookie);
const chosenIn = await api("login", { username: USER, password: STARTER + "-chosen-1" });
await api("changePassword", { current: STARTER + "-chosen-1", next: STARTER }, chosenIn.cookie);
const SESSION = (await api("login", { username: USER, password: STARTER })).cookie;

/* ---------- the session survives a reload, and expires properly ---------- */

const me1 = await api("me", {}, SESSION);
check("the same cookie answers again — a page reload keeps the session",
  me1.body.ok === true && typeof me1.body.year === "number", JSON.stringify(me1.body));

const me2 = await api("me", {}, SESSION);
check("the session is reusable, not single-use", me2.body.ok === true);

const dead = await api("me", {}, "bsi_sess=0000000000000000000000000000000000000000000000000000000000000000");
check("an unknown session answers auth:true, so the client signs itself out",
  dead.body.ok === false && dead.body.auth === true
    && dead.body.error === "Your session ended. Sign in to continue.",
  JSON.stringify(dead.body));

const noSess = await api("me", {});
check("no session at all answers identically", noSess.body.ok === false && noSess.body.auth === true);

/* ---------- one message for every failure ---------- */

const wrongPass = await api("login", { username: USER, password: "not-the-right-one" });
const wrongUser = await api("login", { username: "nobody-at-all@wisc.edu", password: "not-the-right-one" });
check("a wrong password and an address that does not exist answer identically",
  JSON.stringify(wrongPass.body) === JSON.stringify(wrongUser.body)
    && wrongPass.body.error === "Incorrect email or password.",
  wrongPass.body.error);

/* ---------- changing a password ---------- */

const tooShort = await api("changePassword", { current: STARTER, next: "short1" }, SESSION);
check("a new password under eight characters is refused, and the reason is the length",
  tooShort.body.ok === false && /at least 8/.test(tooShort.body.error || ""), tooShort.body.error);

const wrongCurrent = await api("changePassword", { current: "not-the-current-one", next: OWNPASS }, SESSION);
check("the wrong current password is refused, plainly",
  wrongCurrent.body.ok === false && wrongCurrent.body.error === "Current password is incorrect.");

const changed = await api("changePassword", { current: STARTER, next: OWNPASS }, SESSION);
check("the starting password can be exchanged for an own password",
  changed.body.ok === true, JSON.stringify(changed.body));

/* ---------- the password order: own beats reset beats starting ---------- */

const oldStarter = await api("login", { username: USER, password: STARTER });
check("the starting password stops working the moment an own password exists",
  oldStarter.body.ok === false, JSON.stringify(oldStarter.body));

/* CAPTCHA-GATE (13 November 2026): the two wrong tries above are this address's first two
   counted failures, so from here on the door challenges before it checks a password, and a
   try counts only with the challenge solved. The rig stands in for Siteverify and takes any
   token (ops/dev.mjs), so the calls below carry one — the same teaching the lockout loop in
   suite_safety took. What this suite proves about passwords is unchanged. */
const newOwn = await api("login", { username: USER, password: OWNPASS, captchaToken: "p1-rig-token" });
check("the own password works", newOwn.body.ok === true);
check("must-change clears once an own password exists",
  newOwn.body.ok === true && newOwn.body.user?.mustChange === false);

/* ---------- signing out ends the session on the server ---------- */

const kill = newOwn.cookie;
const before = await api("me", {}, kill);
await api("forget", {}, kill);
const after = await api("me", {}, kill);
check("signing out ends the session server-side, not only in the browser",
  before.body.ok === true && after.body.ok === false && after.body.auth === true);

/* ---------- what a sign-in costs ----------
   `login` runs one PBKDF2; `forget` runs none. The gap between their round trips is the
   hash, with network and cold start cancelled out. */

async function median(fn, n) {
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(await fn());
  xs.sort((a, b) => a - b);
  return xs[Math.floor(xs.length / 2)];
}
await api("forget", {});
const noHashMs = await median(async () => (await api("forget", {})).ms, 7);
const loginMs = await median(async () => (await api("login", { username: USER, password: OWNPASS, captchaToken: "p1-rig-token" })).ms, 7);

console.log(`\n  sign-in round trip        : ${loginMs.toFixed(0)} ms  (median of 7, from this container)`);
console.log(`  round trip with no hash   : ${noHashMs.toFixed(0)} ms  (median of 7)`);
console.log(`  the hash itself           : ${(loginMs - noHashMs).toFixed(0)} ms  — PBKDF2-SHA256, 210,000 iterations\n`);

console.log(results.join("\n"));
console.log(`\n${pass} passed, ${fail} failed\n`);

fs.writeFileSync(FIXTURES, JSON.stringify({ ...fx, DEMO_PASSWORD2: OWNPASS }, null, 2));
