/* The safety refusals — driven against the real function, on a real database.
 *
 * WHY THIS EXISTS. The read-only audit of 28 August 2026 reproduced nine defects against the
 * deployed half that no check could see, and every one of them was invisible for the same
 * reason: the gates drive the Mock. The Mock is hand-written, so a branch the Mock gets right
 * and the server gets wrong reads as working everywhere a check looks — the folded preview
 * paints, `parity.mjs` compares tiers and shapes rather than runtime, and no suite called the
 * action at all. `spillDesk` had been throwing a `ReferenceError` on the live server for every
 * caller it exists for while the demo showed the desk opening.
 *
 * So the assertions here are deliberately of one kind: they call the SERVER, as a real
 * principal, and require a refusal or a value. Nothing in this file reads source, and nothing
 * in it touches the Mock — `gates/parity.mjs` owns that half.
 *
 * Run:  SITE=http://127.0.0.1:8888 node ops/suite_safety.mjs
 * Through ops/check.mjs it is pointed at a throwaway database of its own.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
/* The ONE exception to "nothing here reads source": the three names a key may not be are a
   fact with one home (netlify/lib/safekey.mjs), and a suite that spelled them out again would
   go on passing after somebody changed the rule. This imports the predicate itself and asks
   it — it is still the server's answer being tested, through the server's own rule. */
import { isSafeKey } from "../netlify/lib/safekey.mjs";
/* Same exception, same reason: the file the browser hands a director is built by the site's own
   quoter, and a suite that assembled its own would round-trip a file the site never produces —
   which is exactly how the apostrophe regression got past ops/p13_rosterexport.mjs. */
import { csvCell } from "../netlify/lib/csv.mjs";
/* Same exception, same reason: the sign-in ceiling's number and its sentence have one home,
   and a suite that retyped either would go on passing after somebody changed the rule. */
import { LIMITS, LOGIN_FLOOD_MSG } from "../netlify/lib/ratelimit.mjs";
import { LOCKOUT_FAILURES, LOCKOUT_WINDOW_MIN, CAPTCHA_FAILURES } from "../netlify/lib/auth.mjs";
/* And the picture cap, so "the biggest real save there is" stays the biggest real save. */
import { IMG_MAX_CHARS } from "../netlify/lib/store.mjs";
/* And the Concerns owner list (AM12-12), a fact with one home: a suite that spelled the address out again would go on
   passing after a second one was added back. */
import { CONCERN_OWNERS } from "../netlify/actions/usage.mjs";
/* And Badger SPILL's signature (SPILL-ADMIN): the feed and the status read are signed by its one scheme, and a suite that
   re-derived the signature would be testing its own copy of it. */
import crypto from "node:crypto";
import { signatureBase } from "../netlify/lib/spill-service.mjs";
/* And the sentence a save refused for an overlap says, a fact with one home: a suite that retyped it would go on
   passing after the server's wording changed. A namespace, so a tree without it fails the assertion, not the import. */
import * as PEOPLE from "../netlify/actions/people.mjs";
/* And the fingerprint a page-copy save names the words it saw by, and the volunteer sign-ups' own sentence: each a fact
   with one home, so a page-copy save here carries the base the editor would send, and the sign-ups' warning is compared
   with the server's words rather than a retyped copy. */
import { digest } from "../netlify/lib/merge.mjs";
import * as VOL from "../netlify/actions/volunteer.mjs";
/* And the shipped Handshake record Badger Compass asks about: a Compass question pays only while its resource stands in
   the library exactly as shipped, and a suite that retyped the record would stop matching the question's stamp. */
import { CP_SHIPPED } from "../netlify/lib/builtin-compass.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
/* A goal's refusal sentence, read from the server's own text, so a retyped copy cannot go on passing after a rewording. */
const fmtOfGoals = (key) => { const m = new RegExp(`fmt\\("${key}",\\s*"([^"]+)"`).exec(fs.readFileSync(path.join(HERE, "../netlify/actions/goals.mjs"), "utf8")); return m ? m[1] : `(no such key: ${key})`; };
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import rosters, events, resources and training plans, merge person rows and delete a requirement");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe safety refusals — ${SITE}\n${"=".repeat(64)}`);

let COOKIE = "";
const forget = () => { COOKIE = ""; };

/* The body is built as a STRING rather than an object on purpose, and every caller goes through
   here. `JSON.stringify` silently drops a `__proto__` key, which is how the audit's first
   prototype-pollution probe came back clean against a server that was in fact wide open; a
   suite that cannot express the payload cannot reproduce the defect. `apiRaw` sends bytes. */
/* `extra` is for the two headers a request's ORIGIN and NETWORK are read out of — SEC-002's
   per-network sign-in ceiling and SEC-CSRF's cross-site refusal are both decided from headers
   a caller sends, so a suite that could not send them could not reach either rule. Every other
   call passes none and is byte-for-byte the request this file always made. */
async function apiRaw(rawBody, extra = {}) {
  const r = await fetch(`${SITE}/api`, { method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}), ...extra },
    body: rawBody });
  const set = r.headers.get("set-cookie");
  if (set) COOKIE = set.split(";")[0];
  return r.json();
}
const api = (action, body = {}, extra = {}) => apiRaw(JSON.stringify({ action, ...body }), extra);

/* Every action outside the notice's own allowlist is refused until this account has agreed to
   the current privacy notice, so a sign-in that skips it measures the gate rather than the
   thing under test. Only if something is outstanding: `acceptNotice` is a write, and a write on
   every sign-in would put a row in the edit log beside a `login`. */
/* CF-5, 30 November 2026 — the router gate holds every non-remedy action on a
   password session while must_change stands, and every account this suite makes
   starts there. Each account completes the remedy at its first sign-in through
   this helper, the way p1's fixture does: changePassword (on the gate's
   allowlist) chooses a new word and then chooses the starting word again as
   its own, so the flag clears and every password this suite knows keeps
   working exactly as written — sections below drive their own password
   changes, present starting words to raw sign-ins, and hand codes to reset
   targets, and all of that is untouched. */
async function signIn(username, password) {
  forget();
  const out = await api("login", { username, password });
  if (out && out.ok && out.user && out.user.mustChange) {
    await api("changePassword", { current: password, next: password + "-chosen-1" });
    await api("changePassword", { current: password + "-chosen-1", next: password });
  }
  if (out && out.ok && (await api("noticeState")).outstanding) await api("acceptNotice");
  return out;
}

const SUPER = "safety-super@wisc.edu";
const SUPER_PW = fx.DEMO_PASSWORD;

/* The pinned Web Administrator account (WEB-ADMIN-TIER, 14 November 2026) is bootstrapped
   FIRST, replacing the seeded demo account, which nothing in this suite ever signs in as:
   the bootstrap's ceiling (two accounts, and the second check is >=) leaves room for
   exactly one more account afterwards, and that is SUPER below. Designation is pinned to
   this account, so AUDIT-5's Web Administrator can only be made by its grant, and the
   grant can only be made by an account that already holds the tier. On the real site the
   first holder arrives by migration 057; here the bootstrap stands in for it, in the one
   window where the bootstrap can still act. */
const SINN = "sinn@badgersupports.org";
const SINN_PW = fx.DEMO_PASSWORD;
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SINN, password: SINN_PW,
                         name: "Web Administrator", tier: "webadmin", replace: "director@wisc.edu" });
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SUPER_PW,
                         name: "Safety Super", tier: "super", replace: true });
const rootIn = await signIn(SUPER, SUPER_PW);
if (!rootIn || rootIn.ok !== true) {
  console.log("could not sign in as the seeded super admin: " + JSON.stringify(rootIn));
  console.log(`\n${pass} passed, ${fail + 1} failed\n`);
  process.exit(0);
}

/* Everybody below arrives BY ROSTER UPLOAD, which is how everybody arrives on the real site.
   `bootstrap` is not an option and that is deliberate: it refuses once the roster holds more
   than two accounts (`api.mjs` CEILING = 2, "the second lock, and it is the one that still
   works after the key leaks"), and the rig has already seeded one. A suite that reached for it
   would be creating accounts by a route no director has. */
const cell = (v) => { const t = String(v == null ? "" : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
async function makeAccount({ username, name, tier = "member", password, spillRole = "", area = "" }) {
  await signIn(SUPER, SUPER_PW);
  const csv = "Email,Name,Permission,Starting password,SPILL role,Directorate\n"
    + [username, name, tier, password, spillRole, area].map(cell).join(",") + "\n";
  const out = await api("adminImportPeople", { csv, apply: true, only: [username] });
  return out;
}

/* ==================================================================================
   W0-1 · SPILL-1 — the SPILL Response Coordinator's desk loads

   `spillDesk` called `personOf(session.u)`, a function this file defines nowhere and imports
   nowhere; the router caught the `ReferenceError` and returned the generic "Something went
   wrong. Try again." at HTTP 200 to every caller — including the Response Coordinator the desk
   exists for. The Mock half uses `rec` and works, so the folded preview showed the desk opening.

   The Response Coordinator, not the super admin, is the case that matters: the super passes the
   tier test on the line below and would still have proved nothing about the lookup, because the
   lookup runs FIRST. Both are asserted, so a fix that repairs one and not the other is visible.
   ================================================================================== */

const SRC = "safety-src@wisc.edu";
const SRC_PW = "local-safety-1";
await makeAccount({ username: SRC, name: "Sam Coordinator", password: SRC_PW,
                    spillRole: "Response Coordinator" });
const seat = await api("adminPerson", { username: SRC });
check("a super admin can put somebody in the SPILL Response Coordinator seat",
      seat && seat.ok === true && ((seat.person || {}).profile || {}).spillRole === "SPILL Response Coordinator",
      JSON.stringify(seat).slice(0, 240));

const superDesk = await api("spillDesk", {});
check("the coordinator desk answers a super admin",
      superDesk && superDesk.ok === true && Array.isArray(superDesk.links),
      JSON.stringify(superDesk).slice(0, 200));

await signIn(SRC, SRC_PW);
const srcDesk = await api("spillDesk", {});
check("the coordinator desk answers the SPILL Response Coordinator it exists for",
      srcDesk && srcDesk.ok === true && Array.isArray(srcDesk.links),
      JSON.stringify(srcDesk).slice(0, 200));

/* The negative case, which is what keeps the two above honest: a fix that answered everybody
   would score full marks on them. A plain member who is not the Response Coordinator is refused
   in the desk's own words, not in the router's generic ones. */
const PLAIN = "safety-plain@wisc.edu";
const PLAIN_PW = "local-safety-2";
await makeAccount({ username: PLAIN, name: "Pat Member", password: PLAIN_PW });
await signIn(PLAIN, PLAIN_PW);
const plainDesk = await api("spillDesk", {});
check("a member who is not the Response Coordinator is refused, in the desk's own words",
      plainDesk && plainDesk.ok === false && /Response Coordinator/i.test(plainDesk.error || ""),
      JSON.stringify(plainDesk).slice(0, 200));

/* ==================================================================================
   W0-2 · SEC-007 — a card address must be a web address

   `adminSaveArea` stored a card's `url` as `String(c.url || "")` with no scheme test, and
   `areaCardHTML()` writes it into `href`. The audit stored `javascript:alert(document.cookie)`
   and read it back. Every member who clicks runs script in their own session; a super admin who
   clicks hands over a super session.

   The rule already existed in three places and was missing from the only one that ships: the
   client editor refused it, the Mock refused it, and the comment above the client's own check
   said "the server checks all of this again — this half is the deterrent, that half is the
   gate." The gate was not there.
   ================================================================================== */

const AREADIR = "safety-areadir@wisc.edu";
const AREADIR_PW = "local-safety-3";
await makeAccount({ username: AREADIR, name: "Dana Director", tier: "director",
                    password: AREADIR_PW, area: "Programs" });
await signIn(AREADIR, AREADIR_PW);

const BAD_CARD = { id: "xss", title: "Payroll", desc: "Open payroll", url: "javascript:alert(document.cookie)" };
const savedBad = await api("adminSaveArea", { area: "programs", cards: [BAD_CARD], tabs: [] });
check("a card whose address is a script is refused, and the refusal says which card",
      savedBad && savedBad.ok === false && /Payroll/.test(savedBad.error || "")
        && /https:\/\//.test(savedBad.error || ""),
      JSON.stringify(savedBad).slice(0, 240));

/* AND NOTHING WAS STORED. A refusal that has already written the row is not a refusal — this is
   the assertion that would catch a guard placed below the write rather than above it, which is
   a mistake this codebase has made before (`bootstrap`, 22 August 2026). */
const afterBad = await api("areaContent", {});
check("nothing script-shaped reached the store",
      afterBad && afterBad.ok === true && !/javascript:/i.test(JSON.stringify(afterBad.areas || {})),
      JSON.stringify(afterBad).slice(0, 300));

/* Every other scheme the browser will run, refused by the same line — a fix that special-cased
   the one string the audit happened to type would pass the case above and nothing else. */
for (const scheme of ["data:text/html;base64,PHNjcmlwdD4=", "vbscript:msgbox(1)", "JaVaScRiPt:alert(1)", "file:///etc/passwd"]) {
  const out = await api("adminSaveArea", { area: "programs", cards: [{ ...BAD_CARD, url: scheme }], tabs: [] });
  check(`a card address beginning ${scheme.split(":")[0]} is refused too`,
        out && out.ok === false, JSON.stringify(out).slice(0, 200));
}

/* THE NEGATIVE CASE, which keeps every refusal above honest: a fix that refused every card
   would score full marks on all of them and break the feature instead. */
const goodSave = await api("adminSaveArea", { area: "programs", tabs: [],
  cards: [{ id: "ok", title: "Handbook", desc: "The handbook", url: "https://example.org/handbook" }] });
check("an https:// card still saves", goodSave && goodSave.ok === true,
      JSON.stringify(goodSave).slice(0, 200));

/* An in-site address is an address already, and a bare host is one somebody forgot the scheme
   on — netlify/lib/weburl.mjs exists to add those four characters rather than throw the rest of
   the work away. Both halves read the same rule, so both accept these. */
const inSite = await api("adminSaveArea", { area: "programs", tabs: [],
  cards: [{ id: "in", title: "Training", desc: "", url: "#/training" }] });
check("an in-site address still saves", inSite && inSite.ok === true, JSON.stringify(inSite).slice(0, 200));

const bare = await api("adminSaveArea", { area: "programs", tabs: [],
  cards: [{ id: "bare", title: "Forms", desc: "", url: "forms.gle/abc" }] });
const bareStored = (((bare || {}).areas || {}).programs || {}).cards || [];
check("a bare host is stored with the https:// the site adds for them",
      bare && bare.ok === true && (bareStored.find((c) => c.id === "bare") || {}).url === "https://forms.gle/abc",
      JSON.stringify(bare).slice(0, 260));

/* ==================================================================================
   W0-3 · SEC-001 — a key shaped like `__proto__` is refused before every body-keyed write

   `plan[id] = cur` with `id` taken straight off the request body. `plan["__proto__"]` does not
   read a missing entry — it reads `Object.prototype` — so `cur.off = true` writes
   `Object.prototype.off = true`, and from that moment `resolveFor`'s `if (entry.off) continue`
   skips EVERY requirement for EVERY member, for the life of the warm function instance. The
   audit watched a never-targeted member's training go from 2 to 0.

   THE PAYLOAD HAS TO BE SENT AS BYTES. `JSON.stringify({ plan: { __proto__: {…} } })` drops the
   key — the audit's first probe did exactly that, came back clean, and the finding was recorded
   "not reproduced" until the adversarial pass re-sent it raw. A suite that builds its body with
   an object literal is testing its own serialiser, not the server.
   ================================================================================== */

const BYSTANDER = "safety-bystander@wisc.edu";
const BYSTANDER_PW = "local-safety-4";
/* In the area director's directorate (Programs): since SWP-58 (5 Oct 2026) a director's training reach is their own
   directorate, and the cases below that assign this bystander a training are about the requirement's id, not its scope. */
await makeAccount({ username: BYSTANDER, name: "Robin Bystander", password: BYSTANDER_PW, area: "Programs" });

await signIn(SUPER, SUPER_PW);
const before = await api("trainingPlan", { username: BYSTANDER });
const assignedBefore = ((before || {}).assigned || []).length;
check("a bystander has training assigned to them before any of this",
      before && before.ok === true && assignedBefore > 0,
      JSON.stringify(before).slice(0, 200));

/* Sent raw, and as a plain DIRECTOR — the tier this action already grants. */
await signIn(AREADIR, AREADIR_PW);
const polluted = await apiRaw('{"action":"adminSaveTrainingPlan","plan":{"__proto__":{"off":true}}}');
check("a training-plan save keyed __proto__ is refused",
      polluted && polluted.ok === false, JSON.stringify(polluted).slice(0, 240));

/* THE ASSERTION THAT MATTERS is not the refusal, it is the bystander. A refusal that arrived
   after `cur.off = true` had already run would still leave every member's training blank. */
await signIn(SUPER, SUPER_PW);
const after = await api("trainingPlan", { username: BYSTANDER });
check("and a member nobody named still has exactly the training they had",
      after && after.ok === true && ((after.assigned || []).length === assignedBefore),
      `before ${assignedBefore}, after ${((after || {}).assigned || []).length}`);

/* `constructor` is the second door into the same room: `plan["constructor"]` reads the Object
   constructor itself, so `cur.off = true` hangs a property on a global. */
await signIn(AREADIR, AREADIR_PW);
for (const key of ["constructor", "prototype"]) {
  const out = await apiRaw(`{"action":"adminSaveTrainingPlan","plan":{"${key}":{"off":true}}}`);
  check(`a training-plan save keyed ${key} is refused too`,
        out && out.ok === false, JSON.stringify(out).slice(0, 200));
}

/* EVERY OTHER PLACE A BODY STRING BECOMES AN OBJECT KEY. Found by grepping for the pattern
   rather than by fixing the one the audit happened to reach; each is asserted separately so a
   guard added to one and forgotten on another is visible. */
const alsoKeyed = [
  ["a training assignment", '{"action":"adminAssignTraining","requirementId":"__proto__","username":"' + BYSTANDER + '","mode":"add"}'],
  ["a requirement removal", '{"action":"adminDeleteRequirement","id":"__proto__"}'],
  ["a stated preference", '{"action":"savePref","key":"__proto__","value":"x"}'],
  ["page wording", '{"action":"adminSaveOverrides","overrides":{"text":{"__proto__":"x"}}}'],
  ["a page link", '{"action":"adminSaveOverrides","overrides":{"links":{"__proto__":"https://x.example"}}}'],
  ["a saved style", '{"action":"adminSaveOverrides","overrides":{"styles":{"__proto__":"x"}}}'],
  ["a theme token", '{"action":"adminSaveOverrides","overrides":{"theme":{"__proto__":"#000000"}}}'],
];
await signIn(SUPER, SUPER_PW);
for (const [what, raw] of alsoKeyed) {
  const out = await apiRaw(raw);
  check(`${what} keyed __proto__ is refused`, out && out.ok === false, JSON.stringify(out).slice(0, 200));
}

/* AND NOTHING LEAKED INTO THE PROTOTYPE OF THIS PROCESS EITHER. The server is a separate
   process, so this is the client end of the same question: the replies must not have carried a
   polluted object back. Cheap, and it is the assertion that fails loudest if a guard is added
   at the reply and not at the write. */
check("nothing hung a stray property on a bare object in the process",
      ({}).off === undefined && ({}).constructor === Object,
      "the suite's own Object.prototype was mutated");

/* THE NEGATIVE CASES. A guard that refused every key would pass all of the above and stop the
   site working — these are the real key shapes this site stores, and they are NOT identifiers:
   a theme token is a CSS custom property and a wording key minted by autoStamp() is a DOM path
   with `>` in it. */
await signIn(SUPER, SUPER_PW);
const realKeys = await api("adminSaveOverrides", { overrides: {
  text: { "home:heroTitle": "Welcome", "auto:home:section2>div1>h21": "A stamped spot" },
  links: { "home:payroll": "https://example.org/pay" },
  styles: { "home:hero": "color:#B60000" },
  theme: { "--done-green-dark": "#225536" },
} });
check("the key shapes this site really uses still save",
      realKeys && realKeys.ok === true, JSON.stringify(realKeys).slice(0, 300));

const realPlan = await apiRaw('{"action":"adminSaveTrainingPlan","plan":{"spill-training":{"due":"2026-10-01"}}}');
check("an ordinary requirement id still saves", realPlan && realPlan.ok === true,
      JSON.stringify(realPlan).slice(0, 200));

const realPref = await api("savePref", { key: "homeGreeting", value: "hello" });
check("an ordinary preference still saves", realPref && realPref.ok === true,
      JSON.stringify(realPref).slice(0, 200));

/* ==================================================================================
   W0-4 · AUTH-001 — who may reset whose password, and how long the code lives

   Confirmed on the rig, 28 August: a plain director reset a MEMBER's password, got the
   six-digit code back in clear, and the member signed in with it — that is the job the action
   exists for. The same director then reset ANOTHER DIRECTOR and got a code for that account
   too; only a super target was refused. A director could therefore take over any colleague's
   account, and with it that colleague's directorate page and every grant they hold.

   And the code never expired: no expiry column, and neither `pickCredential` nor
   `verifyPassword` looked at a clock. A code read over somebody's shoulder in August still
   opened the account in March.
   ================================================================================== */

const RESET_TARGET_DIR = "safety-target-dir@wisc.edu";
const RESET_TARGET_MEM = "safety-target-mem@wisc.edu";
await makeAccount({ username: RESET_TARGET_DIR, name: "Alex Other", tier: "director", password: "local-safety-5" });
await makeAccount({ username: RESET_TARGET_MEM, name: "Jamie Member", password: "local-safety-6" });

/* The job the action exists for, and it must keep working. */
await signIn(AREADIR, AREADIR_PW);
const resetMember = await api("adminResetPassword", { username: RESET_TARGET_MEM });
check("a director can still reset a member's password",
      resetMember && resetMember.ok === true && /^\d{6}$/.test(String(resetMember.starter || "")),
      JSON.stringify(resetMember).slice(0, 200));

/* THE REFUSAL. A director aimed at another director. */
const resetDirector = await api("adminResetPassword", { username: RESET_TARGET_DIR });
check("a director cannot reset another director's password",
      resetDirector && resetDirector.ok === false && !resetDirector.starter,
      JSON.stringify(resetDirector).slice(0, 240));

const resetSuper = await api("adminResetPassword", { username: SUPER });
check("a director still cannot reset a super admin's password",
      resetSuper && resetSuper.ok === false && !resetSuper.starter,
      JSON.stringify(resetSuper).slice(0, 240));

/* A super admin may do both — the refusal is about the caller's tier, not about the action. */
await signIn(SUPER, SUPER_PW);
const superResetsDirector = await api("adminResetPassword", { username: RESET_TARGET_DIR });
check("a super admin can reset a director's password",
      superResetsDirector && superResetsDirector.ok === true
        && /^\d{6}$/.test(String(superResetsDirector.starter || "")),
      JSON.stringify(superResetsDirector).slice(0, 200));

/* THE CODE STILL WORKS while it is in date — the half of this that a member notices. */
const inWindow = await signIn(RESET_TARGET_DIR, String(superResetsDirector.starter || ""));
check("the person can sign in with the code they were handed",
      inWindow && inWindow.ok === true, JSON.stringify(inWindow).slice(0, 200));

/* ==================================================================================
   W0-5 · AUTH-002 — coming back to a remembered device obeys the same rule as signing in

   `login` refuses a country that is not the United States and writes `geo-blocked:<country>` in
   the sign-in log. `resume` — the remembered-device path, which issues a full twelve-hour
   session and a fresh thirty-day token — never looked. Confirmed on the rig: a member signed in
   with remember-me and then resumed with no country check at all. The privacy notice tells
   members that signing in from outside the United States is refused, so the two halves of the
   site disagreed with the page.
   ================================================================================== */

const TRAVELLER = "safety-traveller@wisc.edu";
const TRAVELLER_PW = "local-safety-7";
await makeAccount({ username: TRAVELLER, name: "Sam Traveller", password: TRAVELLER_PW });

/* A signed-in member with a remembered device. `signIn` cannot ask for one, so this is the
   long way round — and the country goes on the sign-in too, because `login` has always read it
   and a suite that only exercised `resume` would not notice if that stopped. */
forget();
const remembered = await api("login", { username: TRAVELLER, password: TRAVELLER_PW, remember: true });
check("a member can sign in and ask to be remembered",
      remembered && remembered.ok === true && String(remembered.remember || "").length > 20,
      JSON.stringify(remembered).slice(0, 200));
if ((await api("noticeState")).outstanding) await api("acceptNotice");

/* `login` refuses the same country — the rule that already worked, asserted here so that a fix
   which moved the rule into one place cannot quietly break the half that had it. */
forget();
const loginAbroad = await api("login", { username: TRAVELLER, password: TRAVELLER_PW, geo: { country: "FR" } });
check("signing in from outside the United States is still refused",
      loginAbroad && loginAbroad.ok === false && /United States/i.test(loginAbroad.error || ""),
      JSON.stringify(loginAbroad).slice(0, 200));

/* THE DEFECT. The same account, the same country, the other door. */
forget();
const resumeAbroad = await api("resume", { remember: String(remembered.remember || ""), geo: { country: "FR" } });
check("coming back to a remembered device from outside the United States is refused too",
      resumeAbroad && resumeAbroad.ok === false && /United States/i.test(resumeAbroad.error || ""),
      JSON.stringify(resumeAbroad).slice(0, 240));

/* AND IT IS IN THE SIGN-IN LOG, under the same note `login` writes, so one search finds every
   refusal whichever door it came through — and against the account it was aimed at, which the
   site can only know because the refusal happens before the token is spent. */
await signIn(SUPER, SUPER_PW);
const log = await api("adminSignins", {});
const blocked = ((log || {}).signins || []).filter((r) => String(r.note || "") === "geo-blocked:FR");
check("both refusals are in the sign-in log under the same note",
      blocked.length >= 2 && blocked.every((r) => r.username === TRAVELLER),
      JSON.stringify(((log || {}).signins || []).slice(0, 6)).slice(0, 400));

/* AND THE REFUSAL DID NOT COST THEM THE DEVICE. A refused attempt that consumed the token would
   mean anybody abroad could switch off a member's remembered device by failing. */
forget();
const resumeHome = await api("resume", { remember: String(remembered.remember || ""), geo: { country: "US" } });
check("the same device still works from inside the United States",
      resumeHome && resumeHome.ok === true, JSON.stringify(resumeHome).slice(0, 240));

/* THE RULE ALLOWS WHEN NOBODY CAN SAY. Neither the edge nor the browser reports a country on
   this rig, and locking people out because a lookup was unavailable is the worse failure — the
   sentence `login`'s own comment has carried since 3 August 2026. */
forget();
const resumeUnknown = await api("resume", { remember: String(resumeHome.remember || "") });
check("a remembered device still works when nobody can determine the country",
      resumeUnknown && resumeUnknown.ok === true, JSON.stringify(resumeUnknown).slice(0, 240));

/* ==================================================================================
   W0-6 · DATA-001 / DBGIT-2 — a saved style is stored as a style

   `adminSaveOverrides` ran `String(raw)` over every value in the links/icons/styles loop. A link
   and an icon ARE strings; a style is a map of CSS property to value, and `String({})` is the
   eight-character string "[object Object]". So every picture size and every colour a director
   set since 7 August 2026 was stored as that string, and the edit layer — which reads a style as
   a map and calls `el.style.setProperty(prop, v)` for each entry — had nothing to apply. Three
   rows in the live database are that string; what they replaced is only in the edit log.

   THE DEMO HALF WAS ALWAYS RIGHT, which is why nothing caught it: the Mock passes the value
   through untouched, so the preview stored the object and applied the style. Every gate drives
   the Mock. This is the SPILL-1 shape again — the working half is the one nobody ships.
   ================================================================================== */

await signIn(SUPER, SUPER_PW);
const STYLE_KEY = "home:hero";
const STYLE = { color: "#B60000", "font-weight": "700" };
const savedStyle = await api("adminSaveOverrides", { overrides: { styles: { [STYLE_KEY]: STYLE } } });
check("a style saves", savedStyle && savedStyle.ok === true, JSON.stringify(savedStyle).slice(0, 200));

const readBack = await api("overrides", {});
const storedStyle = (((readBack || {}).overrides || {}).styles || {})[STYLE_KEY];
check("a saved style comes back as a style, not as the words “object Object”",
      storedStyle && typeof storedStyle === "object" && !Array.isArray(storedStyle)
        && storedStyle.color === "#B60000" && storedStyle["font-weight"] === "700",
      JSON.stringify(storedStyle));

/* A LINK AND AN ICON ARE STILL STRINGS. The loop handles three buckets and only one of them
   changed; a fix that kept every value as it arrived would pass the case above and start storing
   numbers and booleans in the two buckets that have always been text.

   W01-10, 29 August 2026 — SENT AS A NUMBER, ON PURPOSE. These cases used to send strings, so
   the wrong fix they exist to guard against — dropping `String()` from all three buckets rather
   than from `styles` alone — passed them: a string that is left alone is still a string. A
   number is the cheapest value whose type survives JSON and changes visibly, so it is what the
   assertion needs to be worth making. `typeof` is asserted, not just the value. */
const savedLink = await api("adminSaveOverrides", { overrides: {
  links: { "home:payroll": 42 },
  icons: { "home:payroll": 7 },
} });
const afterLink = await api("overrides", {});
const ov = (afterLink || {}).overrides || {};
/* RE-POINTED 16 September 2026, AND IT IS THE SAME INVARIANT, ASKED THROUGH THE NEW RULE.
   SEC-2 gave the `links` bucket the site's address rule, so 42 is no longer STORED as "42" —
   it is refused by name, as `linkaddr:<key>`, and nothing is stored. That refusal is the
   evidence W01-10 wanted: the address rule tests `typeof v === "string"` AFTER `String(raw)`
   has run, so a value that arrived as a number and was NOT stringified would slip past the
   test and be stored as a number. `home:payroll` already holds an address by this point (line
   301), and a refusal is REFUSED, NOT BLANKED, so the assertion is that the key is NAMED in
   `dropped` and that what is stored is still a string and is not the number it refused. Drop
   `String()` from the buckets that are not styles and the stored value becomes the number 42,
   so `typeof` fails; drop the address rule and the stored value becomes the string "42", so the
   second test fails. Both of W01-10's guards are still asked, through the rule that is there now.
   The ICON case is unchanged, because the icons bucket has no address rule and is still the
   plain "String() still runs" reading. */
check("a link sent as a number is refused by name, and the address already there is left alone",
      Array.isArray(savedLink && savedLink.dropped)
        && savedLink.dropped.includes("linkaddr:home:payroll")
        && (ov.links || {})["home:payroll"] !== "42"
        && (ov.links || {})["home:payroll"] !== 42
        && typeof (ov.links || {})["home:payroll"] === "string",
      JSON.stringify({ dropped: savedLink && savedLink.dropped, stored: (ov.links || {})["home:payroll"] }));
check("an icon sent as a number is still stored as text",
      (ov.icons || {})["home:payroll"] === "7" && typeof (ov.icons || {})["home:payroll"] === "string",
      JSON.stringify((ov.icons || {})["home:payroll"]));
/* AND AN OBJECT UNDER `links` IS REFUSED THE SAME WAY, which is the case that isolates the
   `group === "styles"` clause: only an OBJECT proves `String()` still runs on the buckets that
   are not styles, because an object left alone is stored as an object and never reaches the
   address rule at all. */
const objLink = await api("adminSaveOverrides", { overrides: { links: { "home:objlink": { a: 1 } } } });
const afterObj = await api("overrides", {});
check("an object sent as a link is refused by name, not stored",
      objLink && objLink.ok === true && Array.isArray(objLink.dropped)
        && objLink.dropped.includes("linkaddr:home:objlink")
        && (((afterObj || {}).overrides || {}).links || {})["home:objlink"] === undefined,
      JSON.stringify({ dropped: objLink && objLink.dropped,
                       stored: (((afterObj || {}).overrides || {}).links || {})["home:objlink"] }));

/* …and an ordinary string one still round-trips, so the case above cannot be satisfied by a
   bucket that mangles everything. */
await api("adminSaveOverrides", { overrides: {
  links: { "home:handbook": "https://example.org/pay" }, icons: { "home:handbook": "i-ext" } } });
const afterLink2 = await api("overrides", {});
const ov2 = (afterLink2 || {}).overrides || {};
check("an ordinary link and icon are unchanged",
      (ov2.links || {})["home:handbook"] === "https://example.org/pay"
        && (ov2.icons || {})["home:handbook"] === "i-ext",
      JSON.stringify({ l: (ov2.links || {})["home:handbook"], i: (ov2.icons || {})["home:handbook"] }));
void savedLink;

/* AND THE LENGTH CEILING STILL BITES, measured on what would be stored rather than on the eight
   characters `String()` used to collapse an object to — which is why a 2,000-character ceiling
   never once refused a style. */
const huge = {};
for (let i = 0; i < 200; i++) huge[`--pad-${i}`] = "x".repeat(20);
const tooBig = await api("adminSaveOverrides", { overrides: { styles: { "home:huge": huge } } });
check("a style too big to store is reported as dropped, not stored",
      tooBig && tooBig.ok === true && (tooBig.dropped || []).some((d) => String(d).includes("home:huge")),
      JSON.stringify((tooBig || {}).dropped || []).slice(0, 200));
const afterHuge = await api("overrides", {});
check("…and it really is not stored",
      !(((afterHuge || {}).overrides || {}).styles || {})["home:huge"],
      JSON.stringify((((afterHuge || {}).overrides || {}).styles || {})["home:huge"] || "").slice(0, 120));

/* ==================================================================================
   W0-7 · DATA-005 — no export cell may start a spreadsheet formula

   Confirmed on the rig: `adminRosterExport` returned a fun fact of `=1+2` unescaped. A member
   types `=HYPERLINK("http://evil","click")` into a field they own, a director downloads the
   roster, the edit log, the training list or the events file and opens it, and the cell is a
   FORMULA. It runs in the spreadsheet, as the director.

   ops/p16_csvformula.mjs holds every quoter in the tree to one answer over one corpus. This is
   the other half of that: one whole export, driven end to end through the real server, so the
   rule is proved where a file is actually built rather than only where a cell is.
   ================================================================================== */

await signIn(SUPER, SUPER_PW);
const FORMULA = '=HYPERLINK("http://evil","click")';
const planned = await api("adminAddRequirement", { title: FORMULA, announce: false });
check("a requirement can be given a title that looks like a formula",
      planned && planned.ok === true, JSON.stringify(planned).slice(0, 200));

const trainingCsv = await api("adminTrainingCsv", {});
check("the training export answers", trainingCsv && trainingCsv.ok === true,
      JSON.stringify(trainingCsv).slice(0, 200));
check("and the cell that would have been a formula is text",
      String((trainingCsv || {}).csv || "").includes(`'=HYPERLINK`),
      String((trainingCsv || {}).csv || "").split("\n").slice(0, 2).join(" ⏎ ").slice(0, 300));
/* WHAT A SPREADSHEET ACTUALLY LOOKS AT is the first character of a CELL. A formula character in
   the MIDDLE of a cell is ordinary text and always was, so a test that searched the whole file
   for `=` would go red on the edit log — whose payload column legitimately holds a JSON blob
   with `"title":"=HYPERLINK…` inside it, already safely wrapped in quotes. This walks cell
   starts: the beginning of a line, or a comma, optionally followed by the opening quote of a
   quoted cell. */
const startsAFormula = (csv) => /(^|,)"?[=+\-@\t\r]/m.test(String(csv || ""));
check("…and no cell in the file begins a formula",
      !startsAFormula((trainingCsv || {}).csv),
      String((trainingCsv || {}).csv || "").slice(0, 300));

/* The edit log is the export that carries five thousand rows of before-and-after values, so it
   is the worst one to have got wrong — and its quoter was the one that had already drifted (it
   tested for a newline but not a carriage return). Its payload column holds the formula title
   saved above, which is the case that proves the test is looking at cell starts and not at the
   file: that `=` is inside a quoted JSON blob and is text. */
const editsCsv = await api("adminEditsCsv", {});
check("the edit log export answers", editsCsv && editsCsv.ok === true,
      JSON.stringify(editsCsv).slice(0, 160));
check("no cell in the edit log begins a formula either",
      !startsAFormula((editsCsv || {}).csv),
      String((editsCsv || {}).csv || "").slice(0, 240));
check("…and the payload column still carries the value that looks like one, as text",
      String((editsCsv || {}).csv || "").includes("=HYPERLINK"),
      "the row that would prove this test discriminates is not in the log");

/* ==================================================================================
   W0-9 · AUTH-003 — page wording is saved by supers only, as the screen already said

   Confirmed on the rig: a plain director posted `adminSaveOverrides` and it applied. The pencil
   and the whole edit layer are shown to super admins alone — `mayEditPage()` is `isSuper()`, and
   the code beside it says in as many words that editing page copy is a super-admin job — but the
   action was tier `admin`, so any director could rewrite every page's wording, links, icons,
   styles, block order and theme across the whole site by sending the request directly. Hiding a
   control is presentation; the tier is the permission.

   RULED BY NICHOLAS, 28 August 2026 (afternoon): supers only.
   ================================================================================== */

await signIn(AREADIR, AREADIR_PW);
const dirWording = await api("adminSaveOverrides", {
  overrides: { text: { "home:heroTitle": "A director rewrote this" } } });
check("a director cannot save page wording",
      dirWording && dirWording.ok === false, JSON.stringify(dirWording).slice(0, 240));

/* AND NOTHING LANDED. A refusal reported after the write would leave the wording changed on
   every page for every member, which is the thing being prevented. */
const wordingAfter = await api("overrides", {});
check("and the wording they sent is nowhere in the site's copy",
      !JSON.stringify(((wordingAfter || {}).overrides || {}).text || {}).includes("A director rewrote this"),
      JSON.stringify(((wordingAfter || {}).overrides || {}).text || {}).slice(0, 240));

/* THE NEGATIVE CASE. A super admin still edits page copy — this is a tier change, not a
   feature removal, and a fix that refused everybody would pass the two cases above. */
await signIn(SUPER, SUPER_PW);
const superWording = await api("adminSaveOverrides", {
  overrides: { text: { "home:heroTitle": "A super admin wrote this" } } });
check("a super admin still can", superWording && superWording.ok === true,
      JSON.stringify(superWording).slice(0, 200));
const superAfter = await api("overrides", {});
check("…and it is what the site now says",
      (((superAfter || {}).overrides || {}).text || {})["home:heroTitle"] === "A super admin wrote this",
      JSON.stringify(((superAfter || {}).overrides || {}).text || {}).slice(0, 240));

/* ==================================================================================
   W01-1 · SEC-001, the regression the guard introduced — a requirement can be given any
   name and still be removed

   W0-3 taught four training handlers to refuse three names, and left the one handler that
   MINTS a name alone. `adminAddRequirement` builds the id with `slugId(title, taken)`, so a
   director who types "Prototype" gets the id `prototype` — and from that moment
   `adminSaveTrainingPlan`, `adminAssignTraining`, `adminImportTrainingPlan` and
   `adminDeleteRequirement` all refuse it with "is not a name this site can store". The row is
   pushed with `assign {everyone:true}`, so it sits on every member's training list and no
   director can move it, hide it, reassign it or delete it. On `983b927` `prototype` was an
   ordinary key and this worked; the guard is what broke it.

   The fix is not to refuse the title — a director may call a training whatever they like. It
   is to tell `slugId` those three slugs are already taken, which is the mechanism it already
   has for a collision, so "Prototype" becomes `prototype-2` and everything downstream works.

   Each id is put through the REAL `isSafeKey` rather than compared against a list written out
   again here: the three names are one fact, and it lives in netlify/lib/safekey.mjs.
   ================================================================================== */

await signIn(AREADIR, AREADIR_PW);
for (const title of ["Prototype", "Constructor"]) {
  const added = await api("adminAddRequirement", { title, announce: false });
  const rid = String((added || {}).id || "");
  check(`a director can add a training called "${title}"`,
        added && added.ok === true, JSON.stringify(added).slice(0, 200));
  check(`…and the name it is filed under is one this site can store (${title})`,
        isSafeKey(rid), `minted id: ${JSON.stringify(rid)}`);

  /* The three things a director does to a requirement afterwards. Each is a separate refusal
     on the unmodified tree, and each is a different handler, so a fix that seeded only one
     caller's idea of "taken" is visible here. */
  const assigned = await api("adminAssignTraining",
    { requirementId: rid, username: BYSTANDER, mode: "add" });
  check(`…it can be assigned to somebody (${title})`,
        assigned && assigned.ok === true, JSON.stringify(assigned).slice(0, 200));

  const hidden = await api("adminSaveTrainingPlan", { plan: { [rid]: { off: true } } });
  check(`…it can be hidden (${title})`,
        hidden && hidden.ok === true, JSON.stringify(hidden).slice(0, 200));

  const removed = await api("adminDeleteRequirement", { id: rid });
  check(`…and it can be removed again (${title})`,
        removed && removed.ok === true && removed.removed === true,
        JSON.stringify(removed).slice(0, 200));
}

/* THE NEGATIVE CASE, which keeps the six above honest: seeding those three names must not
   change the slug of a title that never collided with them. A fix that seeded `taken` with
   something wider — every key `isSafeKey` refuses, say — would push ordinary titles onto `-2`
   and quietly renumber the catalogue. */
const ordinary = await api("adminAddRequirement", { title: "Bystander Skills", announce: false });
check("an ordinary title is still filed under its own plain name",
      ordinary && ordinary.ok === true && ordinary.id === "bystander-skills",
      JSON.stringify(ordinary).slice(0, 200));
await api("adminDeleteRequirement", { id: "bystander-skills" });

/* ==================================================================================
   W01-2 · AUTH-001, the second door — the roster upload obeys the same target rule as
   the reset button

   W0-4 taught `adminResetPassword` who may set whose password and left the OTHER credential
   writer on this backend alone. The upload's only target guard was `was.tier === "super"`, so
   a plain director uploaded two columns — Email and Starting password — for a FELLOW DIRECTOR
   and took their account: their directorate page, their grants, everything the reset button
   was closed to stop.

   AND IT DESTROYED THE SUPER ADMIN'S CODE ON THE WAY PAST, which is the part that is worse
   than the first door. The write does `DELETE FROM credentials … kind IN ('starter','reset')`
   before inserting: a super who had just reset that director and read them a six-digit code
   over the phone found the code dead and a password they had never issued live in its place.
   Both halves of that are asserted below, because a fix that refused the row and still ran the
   DELETE would pass the sign-in case and leave the person at the desk holding a dead code.

   The rule is now one function, `credentialTargetRefusal`, and both doors call it.
   ================================================================================== */

const IMP_MEM = "safety-imp-member@wisc.edu";
const IMP_DIR = "safety-imp-dir@wisc.edu";
const IMP_DIR2 = "safety-imp-dir2@wisc.edu";
await makeAccount({ username: IMP_MEM, name: "Mel Member", password: "local-safety-imp-1" });
await makeAccount({ username: IMP_DIR, name: "Drew Director", tier: "director", password: "local-safety-imp-2" });
await makeAccount({ username: IMP_DIR2, name: "Devi Director", tier: "director", password: "local-safety-imp-3" });

/* Two columns, which is the whole attack: nothing else in the file, so nothing else in the
   reply can be mistaken for the reason a row did or did not land. */
const pwFile = (who, pw) => `Email,Starting password\n${cell(who)},${cell(pw)}\n`;

/* A member is what this column is for, and a director still sets one. This case is the negative
   that keeps every refusal below honest — a fix that stopped the upload writing passwords at
   all would pass them and break the way every roster arrives. */
await signIn(AREADIR, AREADIR_PW);
const impMem = await api("adminImportPeople", { csv: pwFile(IMP_MEM, "planted-member-11"), apply: true, only: [IMP_MEM] });
check("a director's upload still sets a member's starting password",
      impMem && impMem.ok === true && impMem.imported === 1, JSON.stringify(impMem).slice(0, 300));
const memIn = await signIn(IMP_MEM, "planted-member-11");
check("…and the member signs in with it", memIn && memIn.ok === true, JSON.stringify(memIn).slice(0, 200));

/* THE DIRECTOR TARGET. A super admin resets them first, so there is a live code to destroy —
   that is the reproduction the review drove three times, and the state a real desk is in. */
await signIn(SUPER, SUPER_PW);
const issued = await api("adminResetPassword", { username: IMP_DIR });
const superCode = String((issued || {}).starter || "");
check("a super admin can reset a director and read them a code",
      issued && issued.ok === true && /^\d{6}$/.test(superCode), JSON.stringify(issued).slice(0, 200));

await signIn(AREADIR, AREADIR_PW);
const impDir = await api("adminImportPeople", { csv: pwFile(IMP_DIR, "planted-director-11"), apply: true, only: [IMP_DIR] });
const impDirProblems = ((impDir || {}).problems || []).join("   ");
check("a director's upload names the row whose Starting password it would not set",
      /Starting password column was left as it is on row 2/.test(impDirProblems)
        && /another director's password/.test(impDirProblems),
      JSON.stringify(impDir).slice(0, 400));

const planted = await signIn(IMP_DIR, "planted-director-11");
check("the password a director tried to plant on another director does not sign them in",
      planted && planted.ok === false, JSON.stringify(planted).slice(0, 200));

/* AND THE CODE THE SUPER ADMIN ISSUED IS STILL THE ONE THAT WORKS. The refusal has to happen
   before the DELETE, not beside it. */
const codeIn = await signIn(IMP_DIR, superCode);
check("and the super admin's reset code still signs that director in",
      codeIn && codeIn.ok === true, JSON.stringify(codeIn).slice(0, 200));

/* A super admin's upload still sets a director's password — the tier that may, may. */
await signIn(SUPER, SUPER_PW);
const impBySuper = await api("adminImportPeople", { csv: pwFile(IMP_DIR2, "super-set-director-11"), apply: true, only: [IMP_DIR2] });
check("a super admin's upload still sets a director's starting password",
      impBySuper && impBySuper.ok === true && impBySuper.imported === 1
        && !/Starting password column/.test(((impBySuper || {}).problems || []).join(" ")),
      JSON.stringify(impBySuper).slice(0, 300));
const dir2In = await signIn(IMP_DIR2, "super-set-director-11");
check("…and that director signs in with it", dir2In && dir2In.ok === true, JSON.stringify(dir2In).slice(0, 200));

/* THE TIER ABOVE, UNCHANGED. H15 already refused this one; the case is here so a rewrite of the
   guard that fixed the director tier and dropped the super tier is visible. */
await signIn(AREADIR, AREADIR_PW);
const impSuper = await api("adminImportPeople", { csv: pwFile(SUPER, "planted-super-11"), apply: true, only: [SUPER] });
const impSuperProblems = ((impSuper || {}).problems || []).join("   ");
check("a director's upload still will not set a super admin's password, in the super admin's own words",
      /Starting password column was left as it is on row 2/.test(impSuperProblems)
        && /a super admin's password/.test(impSuperProblems),
      JSON.stringify(impSuper).slice(0, 400));
const superStill = await signIn(SUPER, SUPER_PW);
check("…and the super admin's own password is untouched",
      superStill && superStill.ok === true, JSON.stringify(superStill).slice(0, 200));

/* ==================================================================================
   W01-4 · DATA-005, the way back in — what was exported comes back as it was

   W0-7 taught every export to put a leading apostrophe on a cell that would otherwise open a
   spreadsheet formula. Nothing was taught to take it off again, and every one of these files is
   one the site hands out and takes back: the roster is exported, edited and uploaded (that
   round trip has its own suite and its own button), the events and resources workbooks
   round-trip, and the start-of-year workbook is handed out and handed back.

   So an Instagram handle typed `@katiebell` was exported as `'@katiebell` and stored, on the
   member's own profile, as `'@katiebell`. A majors cell reading `- none -` and a fun fact of
   `=1+2` did the same. It does not pile up — an apostrophe is not itself a formula character,
   so the next export leaves it alone — and that is the worse outcome, not the better one: one
   apostrophe that stays is indistinguishable from something the member typed, and nothing on
   any screen explains it or offers a way back.

   THE FILE IS BUILT THROUGH THE REAL QUOTER HERE, which is the reason no check caught it:
   ops/p13_rosterexport.mjs assembled its own file with a pristine `cell` that never wrote an
   apostrophe, so the suite named "the roster export, and uploading it again" round-tripped a
   file the site would never actually produce.

   THE RESIDUAL, and it is declared rather than hidden: a value somebody genuinely typed as an
   apostrophe followed by a formula character loses that apostrophe on a round trip. The one
   importer that can tell the difference — the notice wording importer, which holds the stored
   text beside the uploaded one — still does.
   ================================================================================== */

const RT = "safety-roundtrip@wisc.edu";
const RT_PW = "local-safety-rt-1";
await signIn(SUPER, SUPER_PW);

/* The four values, as a member or a director would type them into their own profile. `phone`
   is here for a reason worth writing down: `+1 608 555 0100` DOES begin a formula character,
   but the registry normalises a phone on the way in, so what is stored is `(608) 555-0100` and
   the guard never fires on it. Asserted anyway — a normaliser that stopped running would make
   this the fifth case that matters. */
const TYPED = {
  funFact: "=1+2",
  instagram: "@katiebell",
  majors: "- none -",
  phone: "+1 608 555 0100",
};
const STORED = { ...TYPED, phone: "(608) 555-0100" };

const seedCols = ["Email", "Name", "Permission", "Starting password", "Fun fact", "Instagram", "Majors", "Phone"];
const seedCsv = seedCols.join(",") + "\n"
  + [RT, "Robin Roundtrip", "member", RT_PW, TYPED.funFact, TYPED.instagram, TYPED.majors, TYPED.phone]
      .map(cell).join(",") + "\n";
const rtSeed = await api("adminImportPeople", { csv: seedCsv, apply: true, only: [RT] });
check("a member can be created with a fun fact, a handle and a majors cell that look like formulas",
      rtSeed && rtSeed.ok === true && rtSeed.imported === 1, JSON.stringify(rtSeed).slice(0, 300));

const rtBefore = await api("adminPerson", { username: RT });
const profBefore = ((rtBefore || {}).person || {}).profile || {};
for (const [k, v] of Object.entries(STORED)) {
  check(`…and ${k} is stored as it was typed`, profBefore[k] === v,
        `stored ${JSON.stringify(profBefore[k])}, typed ${JSON.stringify(v)}`);
}

/* THE ROUND TRIP, THROUGH THE REAL EXPORT AND THE REAL QUOTER. `csvCell` is imported rather
   than re-written here for exactly the reason this defect existed. */
const rtExport = await api("adminRosterExport", {});
const rtRow = ((rtExport || {}).rows || []).find((r) => r.username === RT) || {};
check("the export carries the member", rtExport && rtExport.ok === true && rtRow.username === RT,
      JSON.stringify(rtExport).slice(0, 200));

const expCols = ["Email", "Name", "Permission", "Fun fact", "Instagram", "Majors", "Phone"];
const expKeys = ["username", "name", "tier", "funFact", "instagram", "majors", "phone"];
const rtFile = expCols.join(",") + "\n" + expKeys.map((k) => csvCell(rtRow[k])).join(",") + "\n";
check("the file the site would really hand over guards the formula cells",
      rtFile.includes("'=1+2") && rtFile.includes("'@katiebell") && rtFile.includes("'- none -"),
      JSON.stringify(rtFile).slice(0, 300));

const rtBack = await api("adminImportPeople", { csv: rtFile, apply: true, only: [RT] });
check("that file uploads again", rtBack && rtBack.ok === true, JSON.stringify(rtBack).slice(0, 300));
check("…and the upload reports nothing changed",
      ((rtBack.rows || []).find((r) => r.username === RT) || {}).state === "nochange"
        || (((rtBack.rows || []).find((r) => r.username === RT) || {}).changes || []).length === 0,
      JSON.stringify((rtBack.rows || []).find((r) => r.username === RT)).slice(0, 300));

const rtAfter = await api("adminPerson", { username: RT });
const profAfter = ((rtAfter || {}).person || {}).profile || {};
for (const [k, v] of Object.entries(STORED)) {
  check(`${k} survives the round trip exactly`, profAfter[k] === v,
        `after ${JSON.stringify(profAfter[k])}, before ${JSON.stringify(v)}`);
}

/* AND A SECOND TRIP. Not because the damage compounds — it does not — but because one trip
   proves the strip fires and two prove the strip is not itself doing damage: a reader that took
   an apostrophe off every value would pass the first round and eat a real one on the second. */
const rtExport2 = await api("adminRosterExport", {});
const rtRow2 = ((rtExport2 || {}).rows || []).find((r) => r.username === RT) || {};
const rtFile2 = expCols.join(",") + "\n" + expKeys.map((k) => csvCell(rtRow2[k])).join(",") + "\n";
await api("adminImportPeople", { csv: rtFile2, apply: true, only: [RT] });
const rtAfter2 = await api("adminPerson", { username: RT });
const profAfter2 = ((rtAfter2 || {}).person || {}).profile || {};
check("and after a second round trip the member still has what they typed",
      expKeys.every((k) => !(k in STORED) || profAfter2[k] === STORED[k]),
      JSON.stringify(profAfter2).slice(0, 300));

/* THE EVENTS FILE, the same question one importer over. Tier super, which is what this import
   already is. */
const evCsv = ["name,date,startTime,endTime,location,scope",
               [csvCell("=Kickoff Social"), "2026-10-01", "17:00", "18:00",
                csvCell("=Union South"), "whole"].join(",")].join("\n") + "\n";
const evBack = await api("adminImportEvents", { csv: evCsv, apply: true });
check("an events file whose name begins `=` uploads", evBack && evBack.ok === true,
      JSON.stringify(evBack).slice(0, 300));
const evList = await api("events", {});
const evHit = ((evList || {}).events || []).find((e) => /Kickoff Social/.test(String(e.name || "")));
check("…and the event is stored with the name that was typed, apostrophe and all removed",
      !!evHit && evHit.name === "=Kickoff Social",
      JSON.stringify((evHit || {}).name));

/* THE RESOURCES FILE. Same shape, tier admin. */
const resCsv = ["id,name,what",
                [csvCell("w01-4-probe"), csvCell("=Crisis Line"), csvCell("- available now -")].join(",")].join("\n") + "\n";
const resBack = await api("adminImportResources", { csv: resCsv, apply: true });
check("a resources file whose name begins `=` uploads", resBack && resBack.ok === true,
      JSON.stringify(resBack).slice(0, 260));
const resList = await api("resources", {});
const resHit = (((resList || {}).resources || {}).items || []).find((i) => i.id === "w01-4-probe");
check("…and the resource keeps the name and the description that were typed",
      !!resHit && resHit.name === "=Crisis Line" && resHit.what === "- available now -",
      JSON.stringify(resHit).slice(0, 200));

/* THE NEGATIVE CASE, and it is the one that keeps the rule honest: exactly ONE apostrophe comes
   off, and only in front of a formula character. A value that is merely quoted, or that has an
   apostrophe in front of an ordinary letter, is untouched. */
const KEEPER = "safety-keeper@wisc.edu";
/* AM7-16, 5 Oct 2026: the double-apostrophe case rode in the Instagram column, which now takes only an Instagram profile,
   so it moved to Favourite programme — free text a member owns, the same rule under test */
const KEEP = { funFact: "'tis the season", majors: "Rock 'n' Roll Studies", favProgram: "''double" };
const keepCsv = ["Email,Name,Fun fact,Majors,Favourite programme",
                 [KEEPER, "Casey Keeper", KEEP.funFact, KEEP.majors, KEEP.favProgram].map(cell).join(",")].join("\n") + "\n";
const keepIn = await api("adminImportPeople", { csv: keepCsv, apply: true, only: [KEEPER] });
check("a member with apostrophes that are part of the words can be created",
      keepIn && keepIn.ok === true, JSON.stringify(keepIn).slice(0, 240));
const keepBack = await api("adminPerson", { username: KEEPER });
const keepProf = ((keepBack || {}).person || {}).profile || {};
check("an apostrophe in front of an ordinary letter is left alone",
      keepProf.funFact === KEEP.funFact && keepProf.majors === KEEP.majors,
      JSON.stringify(keepProf).slice(0, 240));
check("…and two apostrophes in front of ordinary letters are both left alone",
      keepProf.favProgram === KEEP.favProgram, JSON.stringify(keepProf.favProgram));

/* ==================================================================================
   W01-5 · DATA-001, the rows that were already wrong — a style saved before 28 August can be
   changed again

   W0-6 stopped NEW styles being flattened to the eight characters `[object Object]`. It did
   nothing for the three rows in the live database that already are that string, and those are
   the rows the commit is named after. They are served raw (`readOverrides`), and the edit layer
   is `"use strict"`:

       var m = state.data.styles[key] || {}; m[prop] = v;

   `m` is a string, so the assignment throws `TypeError: Cannot create property 'color' on
   string '[object Object]'`. Nothing catches it. `markDirty()` never runs, so nothing saves —
   the colour shows on screen until the next render and then reverts, and the super admin who
   clicked is told nothing at all. Reproduced by lifting setStyle out of editor.js and running
   it (`logs/w01-5-repro-1425.txt`).

   THE FIX IS ON READ, NOT A MIGRATION. A style value that is not a plain object is replaced
   with an empty map before it leaves the server or the Mock, so the browser can never be handed
   one; and setStyle tolerates a non-object anyway, so a browser still holding an old page
   cannot throw either. The stored rows are left exactly as they are — the first save over one
   replaces it, which is what a director doing the obvious thing will now cause.

   THE SEED IS THE REAL SHAPE, THROUGH THE REAL DOOR. A string in the styles bucket still stores
   as a string (only the object case changed in W0-6), so sending one produces byte-for-byte
   what the three legacy rows hold — no reaching into the database behind the server's back.
   ================================================================================== */

await signIn(SUPER, SUPER_PW);
const LEGACY_KEY = "home:legacyHero";
const seedLegacy = await api("adminSaveOverrides", {
  overrides: { styles: { [LEGACY_KEY]: "[object Object]" } } });
check("a row of the shape the three legacy rows have can be seeded",
      seedLegacy && seedLegacy.ok === true, JSON.stringify(seedLegacy).slice(0, 200));

const legacyRead = await api("overrides", {});
const legacyStyle = (((legacyRead || {}).overrides || {}).styles || {})[LEGACY_KEY];
check("the site hands the browser a style map for it, never the eight characters",
      legacyStyle !== undefined && typeof legacyStyle === "object"
        && legacyStyle !== null && !Array.isArray(legacyStyle),
      JSON.stringify(legacyStyle));

/* AND A SUPER ADMIN'S NEXT CLICK LANDS. This is the whole point: before the fix the click threw
   in the browser and nothing reached the server at all, so the assertion that matters is that a
   style saved over one of these rows is stored and read back as a map. */
const overLegacy = await api("adminSaveOverrides", {
  overrides: { styles: { [LEGACY_KEY]: { color: "#B60000", "font-size": "22px" } } } });
check("a super admin can set a colour on one of those rows", overLegacy && overLegacy.ok === true,
      JSON.stringify(overLegacy).slice(0, 200));
const afterLegacy = await api("overrides", {});
const legacyNow = (((afterLegacy || {}).overrides || {}).styles || {})[LEGACY_KEY];
check("…and it reads back as the colour and the size they set",
      legacyNow && legacyNow.color === "#B60000" && legacyNow["font-size"] === "22px",
      JSON.stringify(legacyNow));

/* EVERY OTHER SHAPE THAT IS NOT A PLAIN OBJECT, because the fix must not be a special case for
   one string. An array is the one that slips past a bare `typeof === "object"` test, and `null`
   is the one that must NOT be turned into a map — a null style is how the edit layer says
   "reset this element", and merge.mjs deletes the row on it. */
const SHAPES = [["a number", 7], ["an array", ["color"]], ["a word", "color:#B60000"]];
for (const [what, bad] of SHAPES) {
  const k = `home:legacy-${String(what).replace(/\s+/g, "-")}`;
  await api("adminSaveOverrides", { overrides: { styles: { [k]: bad } } });
  const back = await api("overrides", {});
  const got = (((back || {}).overrides || {}).styles || {})[k];
  check(`a row stored as ${what} is handed over as a style map too`,
        got !== undefined && typeof got === "object" && got !== null && !Array.isArray(got),
        `${what} -> ${JSON.stringify(got)}`);
}

/* THE NEGATIVE CASE, and it is the one that keeps all of the above honest: a style that IS a
   proper map must come back exactly as it was stored. A read that replaced every style with an
   empty map would score full marks on every case above and silently unstyle the whole site. */
const REAL_KEY = "home:realHero";
await api("adminSaveOverrides", {
  overrides: { styles: { [REAL_KEY]: { color: "#225536", "text-align": "center" } } } });
const realBack = await api("overrides", {});
const realNow = (((realBack || {}).overrides || {}).styles || {})[REAL_KEY];
check("a style that was stored properly comes back exactly as it was",
      realNow && realNow.color === "#225536" && realNow["text-align"] === "center"
        && Object.keys(realNow).length === 2,
      JSON.stringify(realNow));

/* …and the styles bucket as a whole still carries every key it did, so the replacement is
   per-value and not a filter that quietly drops rows. */
const stylesNow = ((realBack || {}).overrides || {}).styles || {};
check("and every key that was saved is still a key on the styles map",
      [LEGACY_KEY, REAL_KEY].every((k) => k in stylesNow),
      Object.keys(stylesNow).join(", "));

/* ==================================================================================
   W01-9 · SPILL-1's other half — only a super admin decides who the Response Coordinator is

   W0-1 made the coordinator desk work. It did not ask who may put somebody on it, and the
   answer turned out to be: any director, including themselves, in one request.

   `spillDesk`'s only gate is `spillRoleOf(me.profile) === "Response Coordinator"`. That field
   is an ordinary roster column — `adminSavePerson` (tier admin) and the roster import both
   write it for whatever username the caller names. The registry marks it `tone: "core"` and
   its own comment says "like `area`, only a super admin may set it", but `area` HAS a
   super-only setter (`adminSetPersonArea`) and this had none: the loops skip `f.core`, and
   `spillRole` carries `tone: "core"` without `core: true`. So a director saved their own
   record with `spillRole: "Response Coordinator"` and was on the desk — against the 24 August
   ruling that the desk is for the Response Coordinator and nobody else.

   Pre-existing, and unreachable for as long as the desk threw a ReferenceError. W0-1 made the
   desk work, which is what made this reachable.

   IGNORE AND REPORT, NOT REFUSE. A director's save that carries the field UNCHANGED — which is
   what the People pane sends every time, because it posts the whole record back — still
   succeeds; a changed value is dropped and named in the reply. Refusing the whole save would
   break the pane for every director on every save, to stop something the reply can simply
   decline to do.
   ================================================================================== */

const SPILLDIR = "safety-spilldir@wisc.edu";
const SPILLDIR_PW = "local-safety-sd-1";
await makeAccount({ username: SPILLDIR, name: "Sasha Director", tier: "director", password: SPILLDIR_PW });

/* A DIRECTOR AIMING AT THEMSELVES, which is the shape that matters: nobody else has to be
   involved and nothing on any screen shows it happened. */
await signIn(SPILLDIR, SPILLDIR_PW);
const selfPromote = await api("adminSavePerson", {
  username: SPILLDIR, fields: { spillRole: "Response Coordinator" } });
check("a director's save that tries to make them the Response Coordinator still answers ok",
      selfPromote && selfPromote.ok === true, JSON.stringify(selfPromote).slice(0, 240));
check("…and the reply names the field it would not set",
      /SPILL role/i.test(JSON.stringify((selfPromote || {}).ignored || (selfPromote || {}).problems || [])),
      JSON.stringify(selfPromote).slice(0, 300));

const selfAfter = await api("adminPerson", { username: SPILLDIR });
check("…and nothing was stored against them",
      !((((selfAfter || {}).person || {}).profile || {}).spillRole),
      JSON.stringify(((selfAfter || {}).person || {}).profile || {}).slice(0, 200));

/* THE ASSERTION THAT MATTERS is not the stored value, it is the desk. */
const deskRefused = await api("spillDesk", {});
check("…and the coordinator desk still refuses them",
      deskRefused && deskRefused.ok === false && /Response Coordinator/i.test(deskRefused.error || ""),
      JSON.stringify(deskRefused).slice(0, 200));

/* A SUPER ADMIN STILL SETS IT — this is a tier change, not a feature removal. */
await signIn(SUPER, SUPER_PW);
const sdSuperSets = await api("adminSavePerson", {
  username: SPILLDIR, fields: { spillRole: "Response Coordinator" } });
check("a super admin can put somebody in the seat through the same screen",
      sdSuperSets && sdSuperSets.ok === true && (sdSuperSets.changed || []).some((c) => /SPILL role/i.test(c)),
      JSON.stringify(sdSuperSets).slice(0, 240));
const sdSuperAfter = await api("adminPerson", { username: SPILLDIR });
check("…and it is stored",
      ((((sdSuperAfter || {}).person || {}).profile || {}).spillRole) === "SPILL Response Coordinator",
      JSON.stringify(((sdSuperAfter || {}).person || {}).profile || {}).slice(0, 200));

/* AND THE PEOPLE PANE KEEPS WORKING FOR A DIRECTOR. The pane posts the whole record back, so
   every ordinary save a director makes carries `spillRole` at its stored value. If an unchanged
   value were refused — or reported as ignored — every director would see a warning on every
   save about a field they did not touch. This is the case that decides ignore-and-report over
   refuse, and it is asserted rather than assumed. */
await signIn(SPILLDIR, SPILLDIR_PW);
const unchangedSave = await api("adminSavePerson", {
  username: SPILLDIR, fields: { spillRole: "Response Coordinator", pronouns: "they/them" } });
check("a director's ordinary save still lands when it carries the field unchanged",
      unchangedSave && unchangedSave.ok === true
        && (unchangedSave.changed || []).some((c) => /Pronouns/i.test(c)),
      JSON.stringify(unchangedSave).slice(0, 300));
check("…and says nothing about the field they did not change",
      !/SPILL role/i.test(JSON.stringify((unchangedSave || {}).ignored || [])),
      JSON.stringify((unchangedSave || {}).ignored || []));

/* A DIRECTOR CANNOT TAKE IT AWAY EITHER — a rule that only stopped promotion would let one
   director quietly remove the coordinator the desk exists for. */
const clearAttempt = await api("adminSavePerson", { username: SPILLDIR, fields: { spillRole: "" } });
check("a director cannot clear somebody's SPILL role either",
      clearAttempt && clearAttempt.ok === true
        && /SPILL role/i.test(JSON.stringify((clearAttempt || {}).ignored || [])),
      JSON.stringify(clearAttempt).slice(0, 240));
await signIn(SUPER, SUPER_PW);
const stillSet = await api("adminPerson", { username: SPILLDIR });
check("…and the seat is still theirs",
      ((((stillSet || {}).person || {}).profile || {}).spillRole) === "SPILL Response Coordinator",
      JSON.stringify(((stillSet || {}).person || {}).profile || {}).slice(0, 200));

/* THE ROSTER IMPORT OBEYS THE SAME RULE, because it is the other writer of this column and a
   rule with one home is a rule that gets around it. */
const SPILLTGT = "safety-spilltgt@wisc.edu";
await makeAccount({ username: SPILLTGT, name: "Sam Target", password: "local-safety-sd-2" });
await signIn(SPILLDIR, SPILLDIR_PW);
const impSpill = await api("adminImportPeople", {
  csv: `Email,SPILL role\n${cell(SPILLTGT)},${cell("Response Coordinator")}\n`,
  apply: true, only: [SPILLTGT] });
check("a director's upload names the SPILL role column it would not set",
      impSpill && impSpill.ok === true
        && /SPILL role/i.test(((impSpill || {}).problems || []).join("  ")),
      JSON.stringify(impSpill).slice(0, 400));
await signIn(SUPER, SUPER_PW);
const impAfter = await api("adminPerson", { username: SPILLTGT });
check("…and nothing was stored against that person",
      !((((impAfter || {}).person || {}).profile || {}).spillRole),
      JSON.stringify(((impAfter || {}).person || {}).profile || {}).slice(0, 200));

/* A SUPER'S UPLOAD STILL SETS IT — the same negative case, one door over. */
const sdImpBySuper = await api("adminImportPeople", {
  csv: `Email,SPILL role\n${cell(SPILLTGT)},${cell("Student Supporter")}\n`,
  apply: true, only: [SPILLTGT] });
const impSuperAfter = await api("adminPerson", { username: SPILLTGT });
check("a super admin's upload still sets a SPILL role",
      sdImpBySuper && sdImpBySuper.ok === true
        && ((((impSuperAfter || {}).person || {}).profile || {}).spillRole) === "SPILL Student Supporter",
      JSON.stringify(((impSuperAfter || {}).person || {}).profile || {}).slice(0, 200));

/* AND AN ORDINARY FIELD IS UNTOUCHED BY ALL OF THIS. A guard that skipped every field on a
   director's save would pass every case above and break the pane completely. */
await signIn(SPILLDIR, SPILLDIR_PW);
const ordinaryEdit = await api("adminSavePerson", {
  username: SPILLTGT, fields: { pronouns: "she/her", funFact: "Keeps bees" } });
check("a director still edits the ordinary fields the pane is for",
      ordinaryEdit && ordinaryEdit.ok === true && (ordinaryEdit.changed || []).length === 2,
      JSON.stringify(ordinaryEdit).slice(0, 240));

/* ==========================================================================================
   WHAT MAY BE STORED — the length of a shoutout. UX-CAP-1, 3 September 2026.
   The box has read maxlength="400" since it was written and the Mock behind the preview stored
   400; the server took the first 200 and answered ok. Nothing green could show it, because
   every gate drives the Mock — which is the reason this file exists.

   350 IS CHOSEN, not rounded: it is over the old cap and under the new one, so it fails on a
   200 server and passes on a 400 one. It is compared character for character rather than by
   length, so a server that stored something else of the right size is still caught.
   ========================================================================================== */
const SHOUT_350 = "Thank you for covering the drop-in hour on Thursday. ".repeat(20).slice(0, 350);
const shoutPost = await api("postShoutout", { who: "The Wellness team", text: SHOUT_350 });
const shoutMine = ((shoutPost || {}).shoutouts || []).find((s) => s.who === "The Wellness team");
check("a 350-character shoutout is stored whole",
      !!shoutMine && shoutMine.text === SHOUT_350,
      shoutMine ? `stored ${shoutMine.text.length} of 350` : JSON.stringify(shoutPost).slice(0, 200));

/* AND OVER THE CAP IT REFUSES RATHER THAN SHORTENING. A save that stores a cut-down copy and
   answers ok is the failure this item is about, so "it fits now" is only half of it. */
const shoutBefore = ((await api("shoutouts")) || {}).shoutouts || [];
const shoutLong = await api("postShoutout", { who: "Too long", text: "x".repeat(401) });
const shoutAfter = ((await api("shoutouts")) || {}).shoutouts || [];
check("a shoutout over the cap is refused, and nothing is stored",
      shoutLong && shoutLong.ok === false && /400 characters/.test(shoutLong.error || "")
        && shoutAfter.length === shoutBefore.length,
      JSON.stringify(shoutLong).slice(0, 200));

/* ==========================================================================================
   ONE PRESS, ONE ROW — the four creates and a repeated request key. DATA-006, 3 Sep 2026.

   The 28 August audit reproduced it on the deployed function: saving a NEW event twice (no
   `id`, so no `baseRev` to refuse on) created two events, and `postShoutout`,
   `adminPostAnnouncement` and `adminAddRequirement` all have the same create shape — mint an
   id here, write, answer ok. A double press, a retried submit, a flaky connection: two rows.

   THE ASSERTIONS ARE PAIRS. "One row" alone would pass on a server that had simply stopped
   accepting the second call, and "identical replies" alone would pass on one that answered
   from a cache and wrote twice. Every case below asserts the count AND the reply, and every
   case is followed by its opposite — two DIFFERENT keys must still make two rows, or the fix
   is a duplicate-suppressor rather than an idempotency key.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const idemKey = (n) => `probe-idem-${n}-${Math.random().toString(36).slice(2, 10)}`;

/* --- a shoutout --- */
const shKey = idemKey("shout");
const shBefore = (((await api("shoutouts")) || {}).shoutouts || []).length;
const shOne = await api("postShoutout", { who: "Thursday drop-in", text: "Twice-pressed thanks.", requestKey: shKey });
const shTwo = await api("postShoutout", { who: "Thursday drop-in", text: "Twice-pressed thanks.", requestKey: shKey });
const shAfter = (((await api("shoutouts")) || {}).shoutouts || []).length;
check("pressing Post twice with one request key posts ONE shoutout",
      shOne && shOne.ok === true && shAfter === shBefore + 1,
      `${shBefore} -> ${shAfter}`);
check("and the second press is answered with the first reply, unchanged",
      JSON.stringify(shTwo) === JSON.stringify(shOne),
      JSON.stringify(shTwo).slice(0, 200));
const shKey2 = idemKey("shout2");
await api("postShoutout", { who: "Thursday drop-in", text: "A second, separate thank you.", requestKey: shKey2 });
check("a different request key posts a second shoutout",
      (((await api("shoutouts")) || {}).shoutouts || []).length === shBefore + 2,
      `${shBefore + 1} -> ${(((await api("shoutouts")) || {}).shoutouts || []).length}`);

/* --- an announcement --- */
const anKey = idemKey("ann");
const anBefore = (((await api("announcements")) || {}).announcements || []).length;
const anOne = await api("adminPostAnnouncement", { title: "Doors open at six", html: "<p>Union South.</p>", requestKey: anKey });
const anTwo = await api("adminPostAnnouncement", { title: "Doors open at six", html: "<p>Union South.</p>", requestKey: anKey });
const anAfter = (((await api("announcements")) || {}).announcements || []).length;
check("posting an announcement twice with one request key posts ONE",
      anOne && anOne.ok === true && anAfter === anBefore + 1, `${anBefore} -> ${anAfter}`);
check("and the second post is answered with the first reply, unchanged",
      JSON.stringify(anTwo) === JSON.stringify(anOne), JSON.stringify(anTwo).slice(0, 200));

/* --- a training requirement --- */
const rqKey = idemKey("req");
const rqOne = await api("adminAddRequirement", { title: "Double Press Refresher", announce: false, requestKey: rqKey });
const rqTwo = await api("adminAddRequirement", { title: "Double Press Refresher", announce: false, requestKey: rqKey });
const rqList = ((await api("trainingPlan")) || {}).requirements || [];
const rqMine = rqList.filter((r) => String(r.title || "") === "Double Press Refresher");
check("adding a training twice with one request key adds ONE requirement",
      rqOne && rqOne.ok === true && rqMine.length === 1,
      `${rqMine.length} requirements called "Double Press Refresher": ${rqMine.map((r) => r.id).join(", ")}`);
check("and the second add is answered with the first reply, unchanged",
      JSON.stringify(rqTwo) === JSON.stringify(rqOne), JSON.stringify(rqTwo).slice(0, 200));

/* --- a new event: the case the audit actually reproduced --- */
const evKey = idemKey("ev");
const NEW_EVENT = { name: "Double Press Craft Night", date: "2026-11-04", type: "Social",
                    location: "Union South", whoFor: "Everyone", start: "18:00" };
const idemEvBefore = (((await api("events")) || {}).events || []).length;
const evOne = await api("adminSaveEvent", { event: { ...NEW_EVENT }, requestKey: evKey });
const evTwo = await api("adminSaveEvent", { event: { ...NEW_EVENT }, requestKey: evKey });
const idemEvList = ((await api("events")) || {}).events || [];
check("saving a NEW event twice with one request key creates ONE event",
      evOne && evOne.ok === true
        && idemEvList.filter((e) => e.name === "Double Press Craft Night").length === 1,
      `${idemEvBefore} -> ${idemEvList.length}, ${idemEvList.filter((e) => e.name === "Double Press Craft Night").length} of them called that`);
check("and the second save is answered with the first reply, unchanged",
      JSON.stringify(evTwo) === JSON.stringify(evOne), JSON.stringify(evTwo).slice(0, 200));

/* --- AND AN EDIT IS UNTOUCHED. `baseRev` already guards a save against a record that moved,
       and an edit that is replayed instead of applied would silently discard a director's
       second correction. The mechanism is for creates only, so the same key sent twice on a
       save that CARRIES AN ID must apply both times. --- */
const idemEvMine = idemEvList.find((e) => e.name === "Double Press Craft Night");
const edKey = idemKey("edit");
await api("adminSaveEvent", { event: { ...NEW_EVENT, id: idemEvMine && idemEvMine.id, location: "Memorial Union" }, requestKey: edKey });
await api("adminSaveEvent", { event: { ...NEW_EVENT, id: idemEvMine && idemEvMine.id, location: "Gordon Commons" }, requestKey: edKey });
const idemEvEdited = (((await api("events")) || {}).events || []).find((e) => e.id === (idemEvMine && idemEvMine.id));
check("an EDIT with a repeated request key still applies the second change",
      !!idemEvEdited && idemEvEdited.location === "Gordon Commons",
      idemEvEdited ? `location is "${idemEvEdited.location}"` : "the event is gone");

/* --- AND A CREATE WITH NO KEY AT ALL STILL WRITES, TWICE. Every existing client, script and
       suite sends no `requestKey`; a mechanism that quietly deduplicated them would change
       what the site does for callers that never asked for it. --- */
const noKeyBefore = (((await api("shoutouts")) || {}).shoutouts || []).length;
await api("postShoutout", { who: "No key", text: "One." });
await api("postShoutout", { who: "No key", text: "Two." });
check("two creates with no request key are still two rows",
      (((await api("shoutouts")) || {}).shoutouts || []).length === noKeyBefore + 2,
      `${noKeyBefore} -> ${(((await api("shoutouts")) || {}).shoutouts || []).length}`);

/* ==========================================================================================
   A SIGN-IN FLOOD IS REFUSED BY THE NETWORK'S CEILING, AND THE ADDRESS LOCK IS UNCHANGED.
   SEC-002, 3 September 2026.

   `login` is exempt from the spending limiter — a billing guard that can lock somebody out of
   signing in is an outage — so nothing counted sign-in attempts at all, and each one costs a
   lockout read, an alias lookup, a person read, a credential read and a log write. The ceiling
   is per NETWORK and per MINUTE, it sits ahead of the lockout, and it refuses a correct
   password as readily as a wrong one. Every number and sentence below is imported from the
   file that declares it, never retyped.

   THE PASSWORD USED HERE IS THE RIGHT ONE, on purpose. A flood of wrong ones would also trip
   the fifty-per-network LOCKOUT part way through and the two refusals would be tangled; and
   "does it refuse somebody who typed their password correctly" is the question this ceiling's
   design turns on, so it is asked directly rather than inferred.
   ========================================================================================== */
/* The lockout's own sentence, assembled from the two constants that make it rather than
   retyped, so a change to either is caught here rather than passing. */
const MSG_LOCKED = `Too many sign-in attempts. Wait ${LOCKOUT_WINDOW_MIN} minutes and try again.`;
const FLOOD_NET = "203.0.113.77";
let floodAccepted = 0, floodRefusal = null;
for (let i = 0; i < 2 * LIMITS.anonPerMinute + 6 && !floodRefusal; i++) {
  const r = await api("login", { username: SUPER, password: SUPER_PW }, { "x-forwarded-for": FLOOD_NET });
  if (r && r.ok) floodAccepted++; else floodRefusal = r;
}
check("a network signing in at an ordinary rate is never refused",
      floodAccepted >= LIMITS.anonPerMinute,
      `${floodAccepted} correct sign-ins accepted before the ceiling of ${LIMITS.anonPerMinute} a minute`);
check("past the ceiling the network is refused, in the ceiling's own words",
      !!floodRefusal && floodRefusal.ok === false && floodRefusal.error === LOGIN_FLOOD_MSG,
      JSON.stringify(floodRefusal).slice(0, 200));
/* AND IT REFUSES A CORRECT PASSWORD. Stated as its own assertion rather than left implicit in
   the loop above, because it is the design decision somebody will want to reverse. */
check("and it refuses a correct password too — it is checked before the password is",
      !!floodRefusal && floodRefusal.error !== MSG_LOCKED && floodRefusal.error === LOGIN_FLOOD_MSG,
      JSON.stringify((floodRefusal || {}).error));
/* NOTHING IS WRITTEN. A refusal that logged would restore the cost the ceiling removes, and
   would let an attacker fill the sign-in log on demand. */
const newestId = async () => String(((((await api("adminSignins")) || {}).signins || [])[0] || {}).id || "");
const beforeFlood = await newestId();
await api("login", { username: SUPER, password: SUPER_PW }, { "x-forwarded-for": FLOOD_NET });
const afterFlood = await newestId();
check("a refused flood attempt writes no sign-in row",
      !!beforeFlood && afterFlood === beforeFlood,
      `newest sign-in row ${beforeFlood} -> ${afterFlood}`);
/* PER NETWORK, NOT GLOBAL. A flood behind one address must not shut the door on everybody. */
const otherNet = await api("login", { username: SUPER, password: SUPER_PW }, { "x-forwarded-for": "203.0.113.90" });
check("another network signs in normally in the same minute",
      otherNet && otherNet.ok === true, JSON.stringify(otherNet).slice(0, 160));

/* ==========================================================================================
   SIGN-OUT ENDS THE SESSION EVEN WHEN THE NETWORK'S BUDGET IS ALREADY SPENT.
   Nicholas's ruling, 30 November 2026.

   `forget` shares this ceiling with `login`, and the ceiling used to be checked before the
   session was ended: on a flooded network the refusal came first, the client discarded it,
   and the session row survived a sign-out that looked complete. The session now ends ahead
   of the ceiling in the handler. What is proved here, against a bucket filled on purpose:
   sign-in from that network is still refused in the ceiling's words; the sign-out reply is
   still that same refusal (the remember-token revocation behind it stays gated, SWP-1); and
   yet the session the caller presented is gone — while a SECOND session of the same account,
   whose cookie was never presented to `forget`, is untouched. The two sessions are told apart
   by re-presenting each cookie to `me` directly, so the proof is about the server-side row,
   not about which cookie this suite happens to be holding.
   ========================================================================================== */
{
  const OUT_NET = "203.0.113.99";
  const rawWith = async (action, cookie, net, body = {}) => {
    const r = await fetch(`${SITE}/api`, { method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(net ? { "x-forwarded-for": net } : {}) },
      body: JSON.stringify({ action, ...body }) });
    return { res: await r.json(), setCookie: r.headers.get("set-cookie") || "" };
  };
  /* Two live sessions for the one account: the sign-out victim and the bystander. */
  await signIn(SUPER, SUPER_PW);
  const cookieOut = COOKIE;
  const secondIn = await api("login", { username: SUPER, password: SUPER_PW });
  const cookieBy = COOKIE;
  check("sign-out under a full bucket: two sessions of one account are live to start",
        !!cookieOut && !!cookieBy && cookieOut !== cookieBy && secondIn && secondIn.ok === true,
        JSON.stringify(secondIn).slice(0, 160));
  /* Fill this network's minute: correct-password sign-ins until the ceiling answers. */
  let outAccepted = 0, outRefusal = null;
  for (let i = 0; i < 2 * LIMITS.anonPerMinute + 6 && !outRefusal; i++) {
    const r = await api("login", { username: SUPER, password: SUPER_PW }, { "x-forwarded-for": OUT_NET });
    if (r && r.ok) outAccepted++; else outRefusal = r;
  }
  check("sign-out under a full bucket: sign-in from that network is refused, in the ceiling's words",
        outAccepted >= LIMITS.anonPerMinute && !!outRefusal && outRefusal.ok === false && outRefusal.error === LOGIN_FLOOD_MSG,
        `${outAccepted} accepted · ${JSON.stringify(outRefusal).slice(0, 140)}`);
  /* The sign-out itself, from the flooded network, presenting the first session's cookie. */
  const bye = await rawWith("forget", cookieOut, OUT_NET);
  check("sign-out under a full bucket: the reply is still the ceiling's refusal — the revocation behind it stays gated",
        !!bye.res && bye.res.ok === false && bye.res.error === LOGIN_FLOOD_MSG,
        JSON.stringify(bye.res).slice(0, 160));
  check("sign-out under a full bucket: …and the reply still clears the session cookie",
        /^(?:__Host-)?bsi_sess=;/.test(bye.setCookie), bye.setCookie.slice(0, 120));
  const outMe = await rawWith("me", cookieOut, "");
  check("sign-out under a full bucket: the presented session is ended anyway — its cookie no longer answers",
        !!outMe.res && outMe.res.ok === false && outMe.res.auth === true,
        JSON.stringify(outMe.res).slice(0, 160));
  const byMe = await rawWith("me", cookieBy, "");
  check("sign-out under a full bucket: the account's other session, never presented, is untouched",
        !!byMe.res && byMe.res.ok === true, JSON.stringify(byMe.res).slice(0, 160));
  COOKIE = cookieBy;
}

/* AND THE PER-ADDRESS LOCK IS EXACTLY AS IT WAS. Five wrong tries in fifteen minutes still
   lock the address — from a network nowhere near the ceiling, so it is the lock answering.
   Since CAPTCHA-GATE (13 November 2026) the third and later tries are challenged first and a
   try counts only with the challenge solved, so the loop solves it from the third try on with
   the rig's test token (ops/dev.mjs stands in for Siteverify); the lock still lands on the
   same counted try, and it still answers before the challenge, as the flood ceiling does. */
const LOCK_NET = "203.0.113.120";
const LOCK_TARGET = "safety-lockme@wisc.edu";
await makeAccount({ username: LOCK_TARGET, name: "Lock Me", password: "local-lockme-1" });
let lockedAt = 0;
for (let i = 1; i <= LOCKOUT_FAILURES + 1; i++) {
  const body = { username: LOCK_TARGET, password: "wrong-on-purpose" };
  if (i > CAPTCHA_FAILURES) body.captchaToken = "suite-safety-token";
  const r = await api("login", body, { "x-forwarded-for": LOCK_NET });
  if (!lockedAt && r && r.error === MSG_LOCKED) lockedAt = i;
}
check(`a real person's ${LOCKOUT_FAILURES} wrong tries still lock the address`,
      lockedAt === LOCKOUT_FAILURES + 1, `refused as locked on attempt ${lockedAt || "never"}`);
const lockedRight = await api("login", { username: LOCK_TARGET, password: "local-lockme-1" },
                              { "x-forwarded-for": LOCK_NET });
check("and the lock holds against the right password, as it always did",
      lockedRight && lockedRight.ok === false && lockedRight.error === MSG_LOCKED,
      JSON.stringify(lockedRight).slice(0, 160));

/* ==========================================================================================
   HOW MUCH THIS ENDPOINT WILL READ. SEC-003, 3 September 2026.

   `dispatch` read the whole body and handed it to JSON.parse before it knew whether the caller
   was signed in. The ceiling is one megabyte, checked against `content-length` before a byte is
   read and against the text before it is parsed.

   THE 2 MB BODY IS DELIBERATELY NOT VALID JSON, and that is the assertion. An oversized body
   that reached the parser would come back with "Unknown action." — the parse-failure branch —
   so getting the ceiling's own sentence instead is what proves the parse never happened.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const TOO_BIG = "{" + "x".repeat(2 * 1024 * 1024);
const oversize = await apiRaw(TOO_BIG);
check("a two-megabyte body is refused",
      oversize && oversize.ok === false && /too large to send/.test(oversize.error || ""),
      JSON.stringify(oversize).slice(0, 200));
check("and it is refused WITHOUT being parsed",
      oversize && oversize.error !== "Unknown action.",
      JSON.stringify((oversize || {}).error));

/* AND THE CEILING DOES NOT BITE ANYTHING REAL. Just under a megabyte still reaches the router,
   which answers about the action rather than about the size. */
const underCeiling = await apiRaw(JSON.stringify({ action: "notAnAction", pad: "p".repeat(900 * 1024) }));
check("a body just under the ceiling still reaches the router",
      underCeiling && underCeiling.error === "Unknown action.",
      JSON.stringify(underCeiling).slice(0, 160));

/* A PICTURE AT THE SIZE THIS SITE ACTUALLY STORES. IMG_MAX_CHARS is the largest image any
   action will accept — imported rather than retyped — so this is the biggest real save there
   is, and it must be nowhere near the ceiling. */
const bigImage = "data:image/jpeg;base64," + "A".repeat(IMG_MAX_CHARS - "data:image/jpeg;base64,".length);
const withPhoto = await api("adminSaveEvent", {
  event: { name: "Body Ceiling Craft Night", date: "2026-11-11", type: "Social",
           location: "Union South", whoFor: "Everyone", start: "18:00",
           image: bigImage, imageAlt: "A picture of the craft table" } });
check(`an event carrying a picture at this site's own ${Math.round(IMG_MAX_CHARS / 1024)} KB cap still saves`,
      withPhoto && withPhoto.ok === true,
      `body was ${Math.round(bigImage.length / 1024)} KB of image — ${JSON.stringify(withPhoto).slice(0, 160)}`);

/* ==========================================================================================
   A REQUEST FROM ANOTHER SITE. SEC-CSRF, 3 September 2026.

   `/api` accepts text/plain — one of the three content types a form can post cross-site with
   no preflight — and asked nothing about where the request came from. The session cookie is
   SameSite=Lax, so this was the second lock rather than the first; a lock that rests on one
   browser behaviour is worth doubling.

   ABSENCE IS ALLOWED, and every other case in this file is the proof: none of them sends
   either header, and all of them still work.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const csrfRead = await api("shoutouts", {}, { "sec-fetch-site": "cross-site" });
check("a cross-site request is refused",
      csrfRead && csrfRead.ok === false && /did not come from this site/.test(csrfRead.error || ""),
      JSON.stringify(csrfRead).slice(0, 200));

const csrfBefore = (((await api("shoutouts")) || {}).shoutouts || []).length;
const csrfWrite = await api("postShoutout", { who: "Somewhere else", text: "Posted from another site." },
                            { "sec-fetch-site": "cross-site" });
const csrfAfter = (((await api("shoutouts")) || {}).shoutouts || []).length;
check("and a cross-site WRITE changes nothing",
      csrfWrite && csrfWrite.ok === false && csrfAfter === csrfBefore,
      `${csrfBefore} -> ${csrfAfter}`);

const csrfOrigin = await api("shoutouts", {}, { origin: "https://not-this-site.example" });
check("an Origin that is not this site is refused",
      csrfOrigin && csrfOrigin.ok === false && /did not come from this site/.test(csrfOrigin.error || ""),
      JSON.stringify(csrfOrigin).slice(0, 200));

const csrfSame = await api("shoutouts", {}, { "sec-fetch-site": "same-origin", origin: SITE });
check("the site's own page, with both headers, is allowed",
      csrfSame && csrfSame.ok === true, JSON.stringify(csrfSame).slice(0, 160));

const csrfNoHeaders = await api("shoutouts");
check("a caller that sends neither header is allowed — the rig, a script, ops/dev.mjs",
      csrfNoHeaders && csrfNoHeaders.ok === true, JSON.stringify(csrfNoHeaders).slice(0, 160));

/* ==========================================================================================
   WHAT ONE MEMBER LEARNS ABOUT ANOTHER. PRIV-001, 3 September 2026.

   `directory` is composed into `boot`, so every signed-in page load handed every member the
   whole roster's weekly hours and peer support group memberships. Three principals below —
   the person themselves, another member, and a director — because the rule is different for
   each and a fix that got two of the three right would look right from either end.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const PRIV_ME = "priv-me@wisc.edu", PRIV_ME_PW = "local-priv-1";
const PRIV_OTHER = "priv-other@wisc.edu";
const PRIV_FAC = "priv-fac@wisc.edu";
const PRIV_DIR = "priv-dir@wisc.edu", PRIV_DIR_PW = "local-priv-2";
await makeAccount({ username: PRIV_ME, name: "Mem Ber", password: PRIV_ME_PW });
await makeAccount({ username: PRIV_OTHER, name: "Ann Other" });
await makeAccount({ username: PRIV_FAC, name: "Fay Silitator" });
await makeAccount({ username: PRIV_DIR, name: "Dee Rector", tier: "director", password: PRIV_DIR_PW });
await signIn(SUPER, SUPER_PW);
await api("adminSavePerson", { username: PRIV_ME, fields: { minHrs: "3", maxHrs: "6", psgSlot: "M 5:00" } });
await api("adminSavePerson", { username: PRIV_OTHER, fields: { minHrs: "4", maxHrs: "9", psgSlot: "W 5:00" } });
await api("adminSavePerson", { username: PRIV_FAC, fields: { minHrs: "5", maxHrs: "10", psgSlot: "W 5:00", peerFacilitator: "Yes" } });

const rowFor = (list, who) => (list || []).find((p) => String(p.email).toLowerCase() === who) || {};

await signIn(PRIV_ME, PRIV_ME_PW);
const asMember = ((await api("directory")) || {}).people || [];
check("a member's own row still carries their own hours and their own group",
      rowFor(asMember, PRIV_ME).minHours === "3" && rowFor(asMember, PRIV_ME).maxHours === "6"
        && rowFor(asMember, PRIV_ME).psg === "M 5:00",
      JSON.stringify(rowFor(asMember, PRIV_ME)).slice(0, 200));
check("a member is not told another member's hours",
      rowFor(asMember, PRIV_OTHER).minHours === "" && rowFor(asMember, PRIV_OTHER).maxHours === "",
      JSON.stringify(rowFor(asMember, PRIV_OTHER)).slice(0, 200));
check("a member is not told which peer support group another member attends",
      rowFor(asMember, PRIV_OTHER).psg === "",
      JSON.stringify(rowFor(asMember, PRIV_OTHER)).slice(0, 200));
/* AND THE ONE THAT IS NOT PRIVATE. Who RUNS a group is a role this site prints on a page every
   member can open, and the card is built from it — see privateFor() in
   netlify/actions/content.mjs for the measurement that decided this. */
check("a member is still told which group a facilitator runs",
      rowFor(asMember, PRIV_FAC).psg === "W 5:00" && rowFor(asMember, PRIV_FAC).peerFacilitator === "Yes",
      JSON.stringify(rowFor(asMember, PRIV_FAC)).slice(0, 200));
check("…but still not the facilitator's hours",
      rowFor(asMember, PRIV_FAC).minHours === "" && rowFor(asMember, PRIV_FAC).maxHours === "",
      JSON.stringify(rowFor(asMember, PRIV_FAC)).slice(0, 200));
/* THE SHAPE IS ONE SHAPE. A row that lost keys would make the two tiers two different replies. */
check("every row a member gets still carries every field the reply has always had",
      asMember.length > 0 && asMember.every((p) => ["minHours", "maxHours", "psg", "peerFacilitator"]
        .every((k) => Object.prototype.hasOwnProperty.call(p, k))),
      `${asMember.length} rows`);
/* AND boot ANSWERS THE SAME THING. It composes `directory`, so a fix in one and not the other
   would leak on every page load while the action itself looked closed. */
const bootPeople = ((await api("boot", { stamps: {} })) || {}).people || [];
check("boot hands a member the same rows the directory action does",
      JSON.stringify(bootPeople) === JSON.stringify(asMember),
      `${bootPeople.length} rows from boot, ${asMember.length} from directory`);

await signIn(PRIV_DIR, PRIV_DIR_PW);
const asDirector = ((await api("directory")) || {}).people || [];
check("a director still gets everybody's hours",
      rowFor(asDirector, PRIV_OTHER).minHours === "4" && rowFor(asDirector, PRIV_OTHER).maxHours === "9",
      JSON.stringify(rowFor(asDirector, PRIV_OTHER)).slice(0, 200));
check("a director still gets everybody's peer support group",
      rowFor(asDirector, PRIV_OTHER).psg === "W 5:00",
      JSON.stringify(rowFor(asDirector, PRIV_OTHER)).slice(0, 200));

await signIn(SUPER, SUPER_PW);
const asSuper = ((await api("directory")) || {}).people || [];
check("a super admin still gets everybody's hours and groups",
      rowFor(asSuper, PRIV_OTHER).minHours === "4" && rowFor(asSuper, PRIV_OTHER).psg === "W 5:00",
      JSON.stringify(rowFor(asSuper, PRIV_OTHER)).slice(0, 200));

/* ==========================================================================================
   WHAT A MERGE LEAVES IN `kv`. DATA-004, 3 September 2026.

   `kv` has no foreign key to `people` and cannot have one, so the merge's `DELETE FROM people`
   cascade never reached two kinds of row: `photo:<absorbed>`, up to 24,000 characters of
   somebody's face under a name the site no longer knows, and `rem:<hash>`, a remembered device
   for an account that no longer exists.

   READ BACK THROUGH THE SITE, because there is no action that lists `kv` and inventing one to
   satisfy a suite would be adding a way to read the store in order to test it. The photo is
   asked for through `directory`, which is where a face is served from, and that assertion is
   the one that discriminates: before the fix the kept account came back with no photo at all.
   THE REMEMBER TOKEN IS DIFFERENT AND THIS SAYS SO. Nothing on the site can see a `rem:` row,
   and `resume` refuses a merged account's token whether or not the row was swept — the account
   is gone. So the count on the merge's own reply is what says the sweep ran, and the `resume`
   case below is a guard on the behaviour rather than a proof about the row. What the sweep is
   actually for is a copy of the database: a dead credential that survives is still a credential.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const MRG_KEEP = "merge-keep@wisc.edu", MRG_KEEP_PW = "local-merge-1";
const MRG_GONE = "merge-gone@wisc.edu", MRG_GONE_PW = "local-merge-2";
await makeAccount({ username: MRG_KEEP, name: "Keep Me", password: MRG_KEEP_PW });
await makeAccount({ username: MRG_GONE, name: "Gone Soon", password: MRG_GONE_PW });

/* The absorbed account sets a photo and asks to be remembered; the kept account has neither. */
const PHOTO = "data:image/jpeg;base64," + "Q".repeat(400);
const MERGE_PORTRAIT = "data:image/jpeg;base64," + "TU1N".repeat(10000);
await signIn(MRG_GONE, MRG_GONE_PW);
const photoSet = await api("setPhoto", { dataUrl: PHOTO, portrait: MERGE_PORTRAIT });
check("the account about to be absorbed has a photo", photoSet && photoSet.ok === true,
      JSON.stringify(photoSet).slice(0, 160));
forget();
const mrgRemembered = await api("login", { username: MRG_GONE, password: MRG_GONE_PW, remember: true });
const REM_TOKEN = String((mrgRemembered || {}).remember || "");
check("…and a remembered device", !!REM_TOKEN, JSON.stringify(mrgRemembered).slice(0, 120));

await signIn(SUPER, SUPER_PW);
const mrg = await api("adminMergePeople", { keep: MRG_KEEP, absorb: MRG_GONE });
check("the merge goes through", mrg && mrg.ok === true, JSON.stringify(mrg).slice(0, 200));
check("and it says what it did with the photo and the remembered devices",
      !!mrg && (mrg.moved || {}).photo === "moved" && (mrg.moved || {}).remembered === 1,
      JSON.stringify((mrg || {}).moved || {}));

const dirAfter = ((await api("directory")) || {}).people || [];
const keptRow = dirAfter.find((p) => p.email === MRG_KEEP) || {};
const goneRow = dirAfter.find((p) => p.email === MRG_GONE);
check("the photo is now the kept account's, not an orphan",
      keptRow.photo === PHOTO && !goneRow,
      `kept has ${String(keptRow.photo || "").length} characters, the absorbed row is ${goneRow ? "still there" : "gone"}`);
check("the larger portrait follows its matching moved thumbnail", (await api("profilePortrait", { username: MRG_KEEP })).photo === MERGE_PORTRAIT);

/* THE REMEMBERED DEVICE IS DEAD, AND IT IS ASKED THE ONLY QUESTION THAT MATTERS: does it still
   open a session? It never did after a merge — `resume` looks the account up and it is gone —
   so this is about the ROW, and the row is what an attacker with a copy of the database gets. */
forget();
const resumed = await api("resume", { remember: REM_TOKEN });
check("the absorbed account's remembered device opens nothing",
      resumed && resumed.ok === false, JSON.stringify(resumed).slice(0, 160));

/* MERGE-KEEP-PASSWORD, 10 October 2026 — his ruling: "when merge accounts happen, the password should not reset. It
   should just use the password of the current account". Asked of the real sign-in door, both ways round: the kept
   account's own password still opens it, the absorbed address opens it with that same password, and the absorbed
   account's old password opens nothing. The merge above sent no `reset`; the second merge below sends `reset: true`,
   as the person page did until that day, and it must be ignored. */
check("MERGE-KEEP-PASSWORD: the merge hands back no temporary password",
      !!mrg && mrg.ok === true && !Object.prototype.hasOwnProperty.call(mrg, "starter"), JSON.stringify(mrg).slice(0, 200));
forget();
const mkpKept = await api("login", { username: MRG_KEEP, password: MRG_KEEP_PW });
check("MERGE-KEEP-PASSWORD: the kept account's own password still signs it in",
      !!mkpKept && mkpKept.ok === true && (mkpKept.user || {}).username === MRG_KEEP, JSON.stringify(mkpKept).slice(0, 160));
forget();
const mkpAlias = await api("login", { username: MRG_GONE, password: MRG_KEEP_PW });
check("MERGE-KEEP-PASSWORD: the absorbed address signs in with the kept account's password, as the kept account",
      !!mkpAlias && mkpAlias.ok === true && (mkpAlias.user || {}).username === MRG_KEEP, JSON.stringify(mkpAlias).slice(0, 160));
forget();
const mkpOld = await api("login", { username: MRG_GONE, password: MRG_GONE_PW });
check("MERGE-KEEP-PASSWORD: the absorbed account's old password opens nothing",
      !!mkpOld && mkpOld.ok === false, JSON.stringify(mkpOld).slice(0, 160));

/* AND THE OTHER BRANCH: when the kept account ALREADY has a photo, the absorbed one is ARCHIVED
   rather than moved — `photo:<absorb>:merged:<ts>`, never deleted (16 September 2026, EDIT-5:
   archive, never delete; the directory skips the archive shape `:merged:<digits>` so an archived
   face is never mapped onto a member). A second face for one person is not a fallback. This assertion
   read "deleted" until that evening and was the one red line of the whole integration, because
   the commit that changed the word ran seven suites and not this one. */
await signIn(SUPER, SUPER_PW);
const MRG_K2 = "merge-keep2@wisc.edu", MRG_K2_PW = "local-merge-3";
const MRG_G2 = "merge-gone2@wisc.edu", MRG_G2_PW = "local-merge-4";
await makeAccount({ username: MRG_K2, name: "Keep Two", password: MRG_K2_PW });
await makeAccount({ username: MRG_G2, name: "Gone Two", password: MRG_G2_PW });
const PHOTO_K = "data:image/jpeg;base64," + "K".repeat(400);
const PHOTO_G = "data:image/jpeg;base64," + "G".repeat(400);
await signIn(MRG_K2, MRG_K2_PW); await api("setPhoto", { dataUrl: PHOTO_K, portrait: MERGE_PORTRAIT });
await signIn(MRG_G2, MRG_G2_PW); await api("setPhoto", { dataUrl: PHOTO_G, portrait: MERGE_PORTRAIT.replace("TU1N", "QUFB") });
await signIn(SUPER, SUPER_PW);
const mrg2 = await api("adminMergePeople", { keep: MRG_K2, absorb: MRG_G2, reset: true });
const dir2 = ((await api("directory")) || {}).people || [];
const kept2 = dir2.find((p) => p.email === MRG_K2) || {};
check("a kept account that already has a photo keeps its own, and the absorbed face is archived, not deleted",
      !!mrg2 && mrg2.ok === true && (mrg2.moved || {}).photo === "archived" && kept2.photo === PHOTO_K,
      `${JSON.stringify((mrg2 || {}).moved || {})} · kept photo starts ${String(kept2.photo || "").slice(23, 28)}`);
/* SWP-6 (R3 residual 2, 5 Oct 2026) — the archived face is kept under its own prefix, out of the `photo:` scan every page load
   makes: the backup (which takes every kv row) shows it under `photoarch:`, and nothing archived is left under `photo:`. */
{
  const first = await api("adminSiteBackup", {});
  let text = String(first.text || "");
  for (let n = 1; n < Number(first.parts || 1); n++) text += String((await api("adminSiteBackup", { id: first.id, part: n })).text || "");
  const kv = (JSON.parse(text || "{}").kv || []);
  const arch = kv.filter((r) => r.key.startsWith(`photoarch:${MRG_G2}:`));
  const stale = kv.filter((r) => /^photo:.*:merged:\d+$/.test(r.key));
  const largeArch = kv.filter((r) => r.key.startsWith(`portraitarch:${MRG_G2}:`));
  check("the existing kept portrait stands and the absorbed larger portrait is archived outside the active family", (await api("profilePortrait", { username: MRG_K2 })).photo === MERGE_PORTRAIT && largeArch.length === 1 && largeArch[0].value === MERGE_PORTRAIT.replace("TU1N", "QUFB") && !kv.some((r) => r.key === `portrait:${MRG_G2}`));
  check("SWP-6: the absorbed face is archived under photoarch:, never deleted, and no archive is left in the photo: scan",
        arch.length === 1 && arch[0].value === PHOTO_G && !stale.length, JSON.stringify({ arch: arch.map((r) => r.key), stale: stale.map((r) => r.key) }));
}

/* MERGE-KEEP-PASSWORD's other half: the merge above asked for `reset: true`, as the person page did until 10 October
   2026, and it is ignored. Against the code before that day both lines go red: the reply carried a six-digit
   `starter`, and the kept account's own password had been replaced by it. */
check("MERGE-KEEP-PASSWORD: a merge that still asks for reset: true gets no temporary password",
      !!mrg2 && mrg2.ok === true && !mrg2.starter, JSON.stringify(mrg2).slice(0, 200));
forget();
const mkp2 = await api("login", { username: MRG_K2, password: MRG_K2_PW });
check("MERGE-KEEP-PASSWORD: …and the kept account's own password still signs it in",
      !!mkp2 && mkp2.ok === true && (mkp2.user || {}).username === MRG_K2, JSON.stringify(mkp2).slice(0, 160));

/* AND THE SKIP IS THE ARCHIVE SHAPE, NOT ANY COLON. R3, 16 September 2026.

   EDIT-5's skip was `!r.key.slice(6).includes(":")`, justified by "an address has no colon in
   it". This site's own address rule is `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` (netlify/actions/people.mjs),
   which permits exactly one — so `we:ird@wisc.edu` imports as `create`, and from that evening
   that member's face was filtered out of the directory it had been in the day before. Nobody
   real has such an address, which is why it was a low residual and not a P0; it is also why the
   account below is fictional and made here rather than looked for.

   THE POSITIVE IS THE DISCRIMINATING HALF: with the wide skip this check goes red, because the
   photo never reaches the map. The negative beneath it is a do-no-harm guard rather than a
   second discriminating case, and that is stated rather than implied — the archive key carries a
   server-minted `Date.now()`, so a suite cannot create the one account whose username would
   equal it and ask whether the archived face is served under that name. */
await signIn(SUPER, SUPER_PW);
const COLON_USER = "we:ird@wisc.edu", COLON_PW = "local-merge-5";
const COLON_PHOTO = "data:image/jpeg;base64," + "C".repeat(400);
const colonMade = await makeAccount({ username: COLON_USER, name: "Wei Rd", password: COLON_PW });
check("an address with one colon in it is a roster address the site will create",
      !!colonMade && colonMade.ok === true &&
      JSON.stringify(colonMade).includes(COLON_USER),
      JSON.stringify(colonMade).slice(0, 220));
await signIn(COLON_USER, COLON_PW);
const colonPhotoSet = await api("setPhoto", { dataUrl: COLON_PHOTO });
check("…and that member can set a photo", colonPhotoSet && colonPhotoSet.ok === true,
      JSON.stringify(colonPhotoSet).slice(0, 160));
await signIn(SUPER, SUPER_PW);
const dir3 = ((await api("directory")) || {}).people || [];
const colonRow = dir3.find((p) => p.email === COLON_USER) || {};
check("…and their face is in the directory, because the skip is the archive shape and not any colon",
      colonRow.photo === COLON_PHOTO,
      `${dir3.length} rows; that row carries ${String(colonRow.photo || "").length} characters of photo`);
check("…while the face archived by the merge above is on no row at all",
      !dir3.some((p) => p.photo === PHOTO_G),
      `${dir3.filter((p) => p.photo === PHOTO_G).map((p) => p.email).join(" ") || "none"}`);

/* ==========================================================================================
   QUIZ TEXT IS PLAIN. R-12, 3 September 2026.

   All five text fields on a question went through the HTML sanitiser, which KEEPS an allowed
   tag, and all five are printed through esc() in repo/assets/js/app.js's quizHTML(). So a
   `<strong>` a director typed was stored as a tag and painted as the LETTERS "<strong>" in the
   middle of the question — never dangerous, and never what anybody meant.

   THE AMPERSAND IS THE OTHER HALF. sanitizeHTML also turned "Food & Shelter" into
   "Food &amp; Shelter" in the store, so the page showed the entity. plainOnly removes brackets
   and touches nothing else, which is why the negative below matters as much as the positive.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const QKEY = "compliance:overview";
const qSave = await api("adminSaveQuiz", { key: QKEY, quiz: [{
  id: "safety-q1",
  q: "Which <strong>form</strong> records a shift you covered?",
  options: ["The <em>hours</em> form", "A text message"],
  answer: 0,
  why: "Because the <b>hours</b> form is the record.",
  whyWrong: ["Not <i>that</i> one.", "Food & Shelter"],
  src: "Section <i>two</i>",
}] });
check("a quiz with markup in it still saves", qSave && qSave.ok === true,
      JSON.stringify(qSave).slice(0, 200));
const qBack = (((await api("quiz")) || {}).quiz || {})[QKEY] || [];
const qRow = qBack[0] || {};
check("nothing stored on a question carries a bracket",
      qBack.length === 1 && !/[<>]/.test(JSON.stringify(qRow)),
      JSON.stringify(qRow).slice(0, 260));
check("the question still reads as the words that were typed",
      qRow.q === "Which form records a shift you covered?", JSON.stringify(qRow.q));
check("an ampersand is stored as an ampersand, not as an entity",
      (qRow.whyWrong || [])[1] === "Food & Shelter", JSON.stringify((qRow.whyWrong || [])[1]));

/* ==========================================================================================
   A CONTENT-POLICY REPORT. R-11, 3 September 2026.

   netlify.toml carries a report-only content policy that named no endpoint, so every violation
   went to the reporting member's own console and the instruction beside the header — "leave it
   a week and read the reports" — was one nobody could carry out. `report-uri /api` now points
   at this function, and the router answers a report with 204 and one line in the function log.

   OVER THE WIRE HERE, AND ONLY OVER THE WIRE. What the LINE says, that it is capped at two
   kilobytes, and that nothing else off the report is kept, are proved in
   out/batch3/probes/item14_cspreport.mjs, which imports the handler and captures console.error
   — a suite on the other side of an HTTP connection cannot see a log line, and asserting that
   it can is how a check comes to prove nothing. What this asserts is the half that IS on the
   wire: the status, the empty body, and that ordinary actions are untouched.
   ========================================================================================== */
const cspPost = async (type) => {
  const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "content-type": type },
    body: JSON.stringify({ "csp-report": { "document-uri": "https://home.badgersupports.org/",
      "violated-directive": "img-src", "blocked-uri": "https://tracker.example/pixel.gif" } }) });
  return { status: r.status, body: await r.text() };
};
const cspOld = await cspPost("application/csp-report");
check("a content-policy report is answered 204 with no body",
      cspOld.status === 204 && cspOld.body === "", `${cspOld.status} ${JSON.stringify(cspOld.body).slice(0, 80)}`);
const cspNew = await cspPost("application/reports+json");
check("and so is the newer reporting content type",
      cspNew.status === 204 && cspNew.body === "", `${cspNew.status} ${JSON.stringify(cspNew.body).slice(0, 80)}`);
/* THE HEADER AND THE ENDPOINT SHIP TOGETHER. A policy naming an endpoint that answers nothing,
   or an endpoint nothing reports to, is half a feature either way. */
check("the policy in netlify.toml names this endpoint",
      /Content-Security-Policy[^\n]*report-uri \/api/.test(
        fs.readFileSync(path.join(HERE, "..", "netlify.toml"), "utf8")),
      "netlify.toml does not carry report-uri /api");
/* AND ORDINARY ACTIONS ARE UNTOUCHED — the content type is the whole of the branch, so an
   action sent the way every client sends one must still be dispatched as an action. */
const afterCsp = await api("shoutouts");
check("an ordinary action still answers as an action after a report",
      afterCsp && afterCsp.ok === true, JSON.stringify(afterCsp).slice(0, 120));

/* AND THE REPORTS ARE COUNTED SOMEWHERE A DIRECTOR CAN SEE THEM. R5, 16 September 2026.

   SEC-6 gave reports their own `__csp` bucket, and `rateToday()` filters every `__`-prefixed
   field out of the people list — correctly, because a field called "csp" on that list reads as
   somebody's name. The consequence was that report volume appeared NOWHERE while `__site` went
   on counting it: seven on the meter, two in the list, five unattributable. netlify.toml asks
   for a week of reports to be READ before the policy is made enforcing, so a director watching
   the ceiling climb needs to be able to tell members from one page reporting in a loop.
   The two reports above are what makes this discriminating: the figure is asked for right after
   them, so it cannot pass on a zero. */
await signIn(SUPER, SUPER_PW);
const rateAfterCsp = await api("rateStatus");
check("the spending meter reports the policy-report count beside the site total",
      !!rateAfterCsp && rateAfterCsp.ok === true && typeof rateAfterCsp.csp === "number" &&
      rateAfterCsp.csp >= 2,
      JSON.stringify({ site: (rateAfterCsp || {}).site, csp: (rateAfterCsp || {}).csp }));
check("…and the bucket is still not among the people",
      !((rateAfterCsp || {}).people || []).some((x) => String(x.who || "").startsWith("__")),
      JSON.stringify(((rateAfterCsp || {}).people || []).map((x) => x.who)));

/* ==========================================================================================
   THE NAME ON A SHOUTOUT HAD THREE CAPS. UX-CAP-2, 3 September 2026.
   `plain(body.who, 120)` on the server, `.slice(0, 80)` in the Mock, and maxlength="80" on the
   box. The server was the most permissive, so a form could not reach it — but a direct call
   storing 120 characters produced a shoutout the demo could not have made and the box would not
   accept. One cap, eighty, refused rather than shortened, in the same sentence shape UX-CAP-1
   used for the text one field over.
   ========================================================================================== */
await signIn(SUPER, SUPER_PW);
const WHO_80 = "The Wellness and Support drop-in facilitators, Thursday evening rota, all".padEnd(80, ".");
const whoOk = await api("postShoutout", { who: WHO_80, text: "Thank you all." });
const whoStored = ((whoOk || {}).shoutouts || []).find((x) => x.who === WHO_80);
check("an 80-character name is stored whole",
      !!whoStored && whoStored.who === WHO_80,
      whoStored ? `stored ${whoStored.who.length} of 80` : JSON.stringify(whoOk).slice(0, 200));
const whoBefore = (((await api("shoutouts")) || {}).shoutouts || []).length;
const whoLong = await api("postShoutout", { who: "x".repeat(81), text: "Thank you." });
const whoAfter = (((await api("shoutouts")) || {}).shoutouts || []).length;
check("a name over the cap is refused, and nothing is stored",
      whoLong && whoLong.ok === false && /80 characters/.test(whoLong.error || "")
        && whoAfter === whoBefore,
      JSON.stringify(whoLong).slice(0, 200));
check("…and it is refused rather than shortened — the old server took 120 and answered ok",
      !(((await api("shoutouts")) || {}).shoutouts || []).some((x) => String(x.who || "").length > 80),
      "a shoutout is stored with a name longer than the cap");

/* ==========================================================================================
   ADDENDUM 9, BATCH 1 (5 October 2026) — PT-1, SWP-1 and PT-2.
   ========================================================================================== */
/* PT-1 — A SIGNED-OUT CALLER IS COUNTED BY ITS NETWORK. One network past the minute's ceiling is refused; another network
   is still answered. The rig multiplies the ceiling (ratelimit.mjs, RIG_BURST_MULTIPLIER), so this sends that many, in
   parallel batches so the run fits inside one minute — and tries once more if it straddled a minute's turn. */
{
  const anon = (net, action = "noticeDoc", body = {}) => fetch(`${SITE}/api`, { method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": net }, body: JSON.stringify({ action, ...body }) }).then((r) => r.json());
  const CAP = LIMITS.anonPerMinute * 20;
  let refused = null;
  for (let attempt = 0; attempt < 2 && !refused; attempt++) {
    for (let sent = 0; sent < CAP + 40 && !refused; sent += 60) {
      const got = await Promise.all(Array.from({ length: 60 }, () => anon("198.51.100.21")));
      refused = got.find((g) => g && g.ok === false && /faster than a person/.test(g.error || "")) || null;
    }
  }
  check("PT-1: one network past the signed-out ceiling is refused", !!refused, JSON.stringify(refused).slice(0, 160));
  const other = await anon("198.51.100.22");
  check("PT-1: …while another network is still answered — no longer one bucket for everybody signed out",
        !(other && other.ok === false && /faster than a person/.test(other.error || "")), JSON.stringify(other).slice(0, 160));
  /* SWP-1 — sign-out and the first-account door carry sign-in's per-network ceiling (sixty a minute, no rig multiplier) */
  let fRef = null, fOk = 0;
  for (let i = 0; i < LIMITS.anonPerMinute + 5 && !fRef; i++) { const r = await anon("198.51.100.31", "forget"); if (r && r.ok) fOk++; else fRef = r; }
  check("SWP-1: sign-out is answered at an ordinary rate, then refused past the network's ceiling, in that ceiling's words",
        fOk >= LIMITS.anonPerMinute && !!fRef && fRef.error === LOGIN_FLOOD_MSG, `${fOk} accepted · ${JSON.stringify(fRef).slice(0, 140)}`);
  let bRef = null;
  for (let i = 0; i < LIMITS.anonPerMinute + 5 && !bRef; i++) { const r = await anon("198.51.100.41", "bootstrap", { secret: "not-the-secret" }); if (r && r.error === LOGIN_FLOOD_MSG) bRef = r; }
  check("SWP-1: guessing at the first-account door is cut off at the network's ceiling too", !!bRef, "no flood refusal in sixty-five guesses");
}
/* PT-2 — A NAME AND A ROSTER CELL ARE STORED AS PLAIN TEXT, through the one-person save and the roster upload alike */
await signIn(SUPER, SUPER_PW);
{
  const PT2 = "safety-pt2@wisc.edu";
  const csv = "Email,Name,Permission,Fun fact\n" + [PT2, "Katie<img src=x onerror=alert(1)>", "member", "<b>Bold</b> fact <script>x</script>"].map(cell).join(",") + "\n";
  const imp = await api("adminImportPeople", { csv, apply: true, only: [PT2] });
  const row = (((await api("adminPerson", { username: PT2 })) || {}).person) || {};
  check("PT-2: the roster upload stores the name and a cell with no angle bracket",
        imp && imp.ok === true && !/[<>]/.test(row.name || "") && !/[<>]/.test(((row.profile || {}).funFact) || "") && /Katie/.test(row.name || ""),
        JSON.stringify({ name: row.name, fun: (row.profile || {}).funFact }));
  const sv = await api("adminSavePerson", { username: PT2, fields: { name: "Katie<img src=x onerror=alert(1)>Bell" } });
  const row2 = (((await api("adminPerson", { username: PT2 })) || {}).person) || {};
  check("PT-2: and the one-person save does the same", sv && sv.ok === true && !/[<>]/.test(row2.name || "") && /Bell/.test(row2.name || ""),
        JSON.stringify({ sv: sv && (sv.error || sv.ok), name: row2.name }));
}

/* SWP-58 (AUTHZ-2; his ruling of 5 Oct 2026) — A DIRECTOR READS AND CHANGES TRAINING PLANS FOR THEIR OWN DIRECTORATE ONLY;
   a super admin reads and changes both. Two fictional directorates, a director and a member in each. */
await signIn(SUPER, SUPER_PW);
{
  const PW58 = "local-safety-58-1";
  const ppl = [["s58-dir-a@wisc.edu", "Dir A", "director", "Engagement"], ["s58-mem-a@wisc.edu", "Mem A", "member", "Engagement"],
               ["s58-dir-b@wisc.edu", "Dir B", "director", "Programs"], ["s58-mem-b@wisc.edu", "Mem B", "member", "Programs"]];
  const imp = await api("adminImportPeople", { apply: true, csv: "Email,Name,Permission,Starting password,Directorate\n" + ppl.map(([e, n, t, d]) => [e, n, t, PW58, d].join(",")).join("\n") + "\n" });
  check("SWP-58: two directorates, a director and a member in each, by roster upload", imp && imp.ok === true, JSON.stringify(imp).slice(0, 160));
  const RID = "compliance";
  await signIn("s58-dir-a@wisc.edu", PW58);
  const otherRead = await api("trainingPlan", { username: "s58-mem-b@wisc.edu" });
  check("SWP-58: a director cannot open a plan for somebody in another directorate — failed action, then who can",
        otherRead.ok === false && otherRead.error === "Unable to Open. That person is in another directorate, so their own directors manage their training.", JSON.stringify(otherRead).slice(0, 160));
  const otherAssign = await api("adminAssignTraining", { requirementId: RID, username: "s58-mem-b@wisc.edu", mode: "drop" });
  const otherMark = await api("adminMarkTraining", { requirementId: RID, username: "s58-mem-b@wisc.edu", done: true });
  check("SWP-58: …nor change it — assigning and marking are both refused",
        otherAssign.ok === false && /another directorate/.test(otherAssign.error || "") && otherMark.ok === false && /another directorate/.test(otherMark.error || ""),
        JSON.stringify([otherAssign.error, otherMark.error]));
  const ownRead = await api("trainingPlan", { username: "s58-mem-a@wisc.edu" });
  const ownAssign = await api("adminAssignTraining", { requirementId: RID, username: "s58-mem-a@wisc.edu", mode: "drop" });
  await api("adminAssignTraining", { requirementId: RID, username: "s58-mem-a@wisc.edu", mode: "clear" });
  check("SWP-58: the same director still opens and changes their own directorate's plans", ownRead.ok === true && ownAssign.ok === true, JSON.stringify([ownRead.error, ownAssign.error]));
  const mx = await api("adminTrainingMatrix");
  const mxNames = (mx.rows || []).map((r) => r.username);
  check("SWP-58: their training matrix carries their own directorate's people and not the other's",
        mx.ok === true && mxNames.includes("s58-mem-a@wisc.edu") && !mxNames.includes("s58-mem-b@wisc.edu"), JSON.stringify(mxNames.filter((u) => /s58-/.test(u))));
  await signIn(SUPER, SUPER_PW);
  const supRead = await api("trainingPlan", { username: "s58-mem-b@wisc.edu" });
  const supRead2 = await api("trainingPlan", { username: "s58-mem-a@wisc.edu" });
  const supAssign = await api("adminAssignTraining", { requirementId: RID, username: "s58-mem-b@wisc.edu", mode: "drop" });
  await api("adminAssignTraining", { requirementId: RID, username: "s58-mem-b@wisc.edu", mode: "clear" });
  check("SWP-58: a super admin reads and changes both", supRead.ok === true && supRead2.ok === true && supAssign.ok === true, JSON.stringify([supRead.error, supAssign.error]));

  /* SWP-59 (AUTHZ-5) — A HIDDEN TRAINING PAGE CANNOT BE OPENED BY ITS ADDRESS below director; un-hiding restores it */
  await api("adminSetModuleVisibility", { id: "phishing", state: "hidden" });
  await signIn("s58-mem-a@wisc.edu", PW58);
  const memHidden = await api("moduleContent", { id: "phishing" });
  const memShown = await api("moduleContent", { id: "compliance" });
  check("SWP-59: a member asking for a hidden training page gets the not-found reply; a shown one still opens",
        memHidden.ok === true && memHidden.content === null && memShown.ok === true && !!memShown.content, JSON.stringify({ hidden: memHidden.content === null, shown: !!memShown.content }));
  await signIn("s58-dir-a@wisc.edu", PW58);
  const dirHidden = await api("moduleContent", { id: "phishing" });
  check("SWP-59: a director opens the same hidden page normally", dirHidden.ok === true && !!dirHidden.content);
  await signIn(SUPER, SUPER_PW);
  await api("adminSetModuleVisibility", { id: "phishing", state: "shown" });
  await signIn("s58-mem-a@wisc.edu", PW58);
  const memAgain = await api("moduleContent", { id: "phishing" });
  check("SWP-59: showing it again restores the member's access", memAgain.ok === true && !!memAgain.content);
  await signIn(SUPER, SUPER_PW);
  await api("adminSetModuleVisibility", { id: "phishing", state: "hidden" });
}

/* SWP-4 (addendum 9 Batch 1, 5 Oct 2026) — THE ROUTER REFUSES A PROTOTYPE NAME AS A KEY ANYWHERE IN A REQUEST, at any depth,
   for every action, before the action's own code or its tier check runs. Sent raw, for the reason written above the
   bystander cases. The census behind it found 148 computed-key writes, 96 with no guard of their own nearby; these cases
   reach places no per-site guard covers, so a router that stopped looking would fail here and nowhere else. */
{
  const NOT_A_NAME = /is not a name this site can store/;
  const anon = await fetch(SITE + "/api", { method: "POST", headers: { "content-type": "application/json" },
    body: '{"action":"forget","username":"nobody@wisc.edu","x":{"y":[{"__proto__":{"polluted":1}}]}}' }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  check("SWP-4: a signed-out request with __proto__ three levels down is refused before any action runs",
        anon.ok === false && NOT_A_NAME.test(anon.error || "") && /__proto__/.test(anon.error || ""), JSON.stringify(anon).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const deepRow = await apiRaw('{"action":"adminSaveBadges","apply":false,"rows":[{"name":"Deep Row","extra":{"constructor":{"x":1}}}]}');
  check("SWP-4: a badge preview carrying constructor inside a row is refused, naming it",
        deepRow.ok === false && NOT_A_NAME.test(deepRow.error || "") && /constructor/.test(deepRow.error || ""), JSON.stringify(deepRow).slice(0, 200));
  const inArray = await apiRaw('{"action":"adminSaveOverrides","overrides":{"text":{"ok-key":"fine"},"lists":[{"a":{"prototype":1}}]}}');
  check("SWP-4: a name inside an array inside a map is found too", inArray.ok === false && /prototype/.test(inArray.error || ""), JSON.stringify(inArray).slice(0, 200));
  /* AND NOTHING THIS SITE MINTS CAN TRIP IT: a badge titled after one of the three names gets the -2 id training ids get. */
  const named = await api("adminSaveBadges", { apply: true, rows: [{ name: "Prototype", awardable: true }, { name: "Constructor", awardable: true }] });
  const ids = ((named.badges || []).filter((b) => /^(prototype|constructor)$/i.test(b.name)).map((b) => b.id)).sort();
  check("SWP-4: badges called Prototype and Constructor are minted prototype-2 and constructor-2",
        named.ok === true && JSON.stringify(ids) === JSON.stringify(["constructor-2", "prototype-2"]), JSON.stringify({ ok: named.ok, error: named.error, ids }));
  const award = await api("adminAwardBadge", { badge: "prototype-2", usernames: [BYSTANDER], reason: "SWP-4" });
  check("SWP-4: and the minted id is usable afterwards", award.ok === true, JSON.stringify(award).slice(0, 200));
}

/* ==================================================================================
   AM12-12 — ONE ACCOUNT OPENS THE CONCERNS TRACKER (his ruling of 6 October 2026; REQ-6 and FIX-H)

   The privacy notice promises "a single designated account"; the owner list held two addresses until today, so the
   promise broke the day the second became an account. The list is held to one here, and a super admin who is not that
   account is refused by name BEFORE any password is compared, so the tier that reaches the door never becomes a way to
   make guesses against the owner's credential.
   ================================================================================== */
{
  check("AM12-12: the Concerns tracker is kept for one account", CONCERN_OWNERS.length === 1, JSON.stringify(CONCERN_OWNERS));
  await signIn(SUPER, SUPER_PW);
  const notOwner = await api("adminConcernUsage", { password: SUPER_PW, days: 30 });
  check("AM12-12: a super admin who is not that account is refused, the account named, before any password is compared",
        notOwner.ok === false && String(notOwner.error || "").includes(CONCERN_OWNERS[0]) && !Array.isArray(notOwner.rows),
        JSON.stringify(notOwner).slice(0, 200));
  /* S4-BUNDLE / SECURITY F7 — THE OWNER IS A SETTING NOW. The ruling above is untouched:
     still exactly one account, still its own password at the door. What moved is where
     the one name is written, so the next keeper is named in Admin rather than by deploy.
     The block puts the default back before it leaves. */
  const two = await api("adminSetConcernOwner", { owner: "one@wisc.edu, two@wisc.edu" });
  check("F7: a list of two addresses is refused — one account only",
        two.ok === false, JSON.stringify(two).slice(0, 160));
  const moved = await api("adminSetConcernOwner", { owner: SUPER });
  check("F7: a super admin can name the next keeper",
        moved.ok === true && moved.owner === SUPER, JSON.stringify(moved).slice(0, 160));
  const readBack = await api("adminConcernOwner", {});
  check("F7: the setting reads back as saved",
        readBack.ok === true && readBack.owner === SUPER, JSON.stringify(readBack).slice(0, 160));
  const opens = await api("adminConcernUsage", { password: SUPER_PW, days: 30 });
  check("F7: the new keeper opens the tracker with their own password — the gate itself unchanged",
        opens.ok === true && Array.isArray(opens.rows), JSON.stringify(opens).slice(0, 160));
  const restored = await api("adminSetConcernOwner", { owner: CONCERN_OWNERS[0] });
  const refusedAgain = await api("adminConcernUsage", { password: SUPER_PW, days: 30 });
  check("F7: restored to the built-in keeper, the refusal names them again",
        restored.ok === true && refusedAgain.ok === false && String(refusedAgain.error || "").includes(CONCERN_OWNERS[0]),
        JSON.stringify(refusedAgain).slice(0, 200));
}

/* Badger SPILL's server, signed exactly as it signs (netlify/lib/spill-service.mjs, the suite's one import of the scheme).
   `secret` is for the one check that signs with the wrong key on purpose (SPILL-AI-POLICY-ACCEPTANCE). */
const spillCall = async (action, body, secret = fx.SPILL_SERVICE_SECRET) => {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  const r = await fetch(`${SITE}/api`, { method: "POST", body: raw, headers: { "content-type": "application/json",
    "x-spill-key-id": fx.SPILL_SERVICE_KEY_ID, "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig } });
  return r.json();
};

/* ==================================================================================
   SPILL-ADMIN — TWO ACCOUNTS AT MOST HOLD SPILL ADMIN, WHICH OPENS BADGER SPILL'S SIGN-IN WITHOUT MAKING THEM SPILL MEMBERS
   (his message of 10 October 2026, and SPILL-ADMIN-TWO of 11 October 2026)

   "a unique role of SPILL Admin, but don't give it the SPILL tag, in order to have it be connectable to the SPILL
   website", and on 11 October, to the Badger SPILL session: "I also need to be able to have 2 SPILL Admins". Only a super
   admin gives or removes it; two accounts at most hold it, both named when a third is refused; it crosses to Badger
   SPILL after the six roles, passes the sign-in's role check and is in the signed assertion SPILL trades the sign-in code
   for; a merge carries it to the kept account and never adds a holder; taking it away reaches SPILL as
   `removedFromSpill`; nothing here that asks whether somebody is in Badger SPILL counts it; and a roster upload naming it
   stores nothing. The label and the limit are written out, never imported: they are his words, and a check that read
   them from the code would go on passing after somebody changed them. Every account here is fictional.
   ================================================================================== */
{
  const SA_PW = "local-spilladmin-1", SA_OWN = "local-spilladmin-own-1";
  const HOLD = "sa-hold@wisc.edu", NEXT = "sa-next@wisc.edu", THIRD = "sa-third@wisc.edu", SUPP = "sa-supp@wisc.edu",
        SADIR = "sa-dir@wisc.edu", KEEP = "sa-keep@wisc.edu", UPL = "sa-upload@wisc.edu";
  await makeAccount({ username: HOLD, name: "Hold Fictional", password: SA_PW });
  await makeAccount({ username: NEXT, name: "Next Fictional", password: SA_PW });
  await makeAccount({ username: THIRD, name: "Third Fictional", password: SA_PW });
  await makeAccount({ username: SUPP, name: "Supp Fictional", password: SA_PW, spillRole: "Student Supporter" });
  await makeAccount({ username: SADIR, name: "Sadir Fictional", tier: "director", password: SA_PW });
  await makeAccount({ username: KEEP, name: "Keep Fictional", password: SA_PW });
  const prof = async (u) => { await signIn(SUPER, SUPER_PW); return (((await api("adminPerson", { username: u })).person) || {}).profile || {}; };

  /* every page of the feed from a cursor; the last cursor comes back so a later read sees only what changed after it */
  const feedFrom = async (since) => {
    const people = []; let cursor = since;
    for (let i = 0; i < 40; i++) {
      const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
      if (!page || page.ok !== true) return { error: JSON.stringify(page).slice(0, 200), people, cursor };
      people.push(...(page.people || [])); cursor = page.cursor;
      if (!page.more) break;
    }
    return { people, cursor };
  };
  /* Badger SPILL's sign-in, step 2, as spill-sso.html sends it: the member's own session asks for a one-time code */
  const ssoAsk = () => api("spillSsoAuthorize", { client: "badger-spill", redirect: "http://localhost:8888/api/auth/callback",
    state: "spilladmin-state-0001", challenge: "C".repeat(43) });
  /* …and steps 2 and 3 together, as SPILL runs them: a real PKCE pair, the code read out of the form answer, and the code traded
     by Badger SPILL's signed server call (spillSsoToken) for the assertion it signs the member in with */
  const ssoTrade = async () => {
    const redirect = "http://localhost:8888/api/auth/callback", verifier = crypto.randomBytes(32).toString("base64url");
    const asked = await api("spillSsoAuthorize", { client: "badger-spill", redirect, state: "spilladmin-state-0002",
      challenge: crypto.createHash("sha256").update(verifier).digest("base64url") });
    const code = asked.formPost ? asked.formPost.fields.code : undefined;
    const traded = code ? await spillCall("spillSsoToken", { code: decodeURIComponent(code), verifier, client: "badger-spill", redirect }) : null;
    return { asked, traded, assertion: (traded && traded.assertion) || {} };
  };

  /* 1 · who may give it */
  await signIn(HOLD, SA_PW);
  const selfGive = await api("adminSetSpillAdmin", { username: HOLD, spillAdmin: true });
  check("SPILL-ADMIN: a member cannot give it, not even to themselves", selfGive.ok !== true, JSON.stringify(selfGive).slice(0, 200));
  await signIn(SADIR, SA_PW);
  const dirGive = await api("adminSetSpillAdmin", { username: HOLD, spillAdmin: true });
  check("SPILL-ADMIN: a director cannot give it either", dirGive.ok !== true, JSON.stringify(dirGive).slice(0, 200));
  check("SPILL-ADMIN: …and neither attempt stored anything", (await prof(HOLD)).spillAdmin === undefined);
  await signIn(SUPER, SUPER_PW);
  const give = await api("adminSetSpillAdmin", { username: HOLD, spillAdmin: true });
  const held = await prof(HOLD);
  check("SPILL-ADMIN: a super admin gives it, and it is stored on its own, outside the SPILL role cell",
        give.ok === true && give.spillAdmin === true && held.spillAdmin === true && !held.spillRole, JSON.stringify({ give, held }).slice(0, 300));
  const log = ((await api("adminEdits", { limit: 5 })).edits || []).find((e) => e.action === "adminSetSpillAdmin");
  check("SPILL-ADMIN: Change History records it", !!log, JSON.stringify(log || null).slice(0, 200));

  /* 2 · two accounts at most (SPILL-ADMIN-TWO) */
  const giveNext = await api("adminSetSpillAdmin", { username: NEXT, spillAdmin: true });
  check("SPILL-ADMIN: a second account can be given it, and the first keeps it",
        giveNext.ok === true && giveNext.spillAdmin === true && (await prof(NEXT)).spillAdmin === true && (await prof(HOLD)).spillAdmin === true,
        JSON.stringify(giveNext).slice(0, 200));
  /* the whole sentence, holders by address (the Mock's sort() gives the same order, so the two halves say the same words) */
  const third = await api("adminSetSpillAdmin", { username: THIRD, spillAdmin: true });
  check("SPILL-ADMIN: a third account is refused, naming both holders by address",
        third.ok === false && third.error === "Unable to Save. Hold Fictional and Next Fictional hold SPILL Admin, the limit of 2 accounts. Remove it from one of them first.",
        JSON.stringify(third).slice(0, 200));
  check("SPILL-ADMIN: …the two keep it and the third has nothing",
        (await prof(HOLD)).spillAdmin === true && (await prof(NEXT)).spillAdmin === true && (await prof(THIRD)).spillAdmin === undefined);
  const again = await api("adminSetSpillAdmin", { username: NEXT, spillAdmin: true });
  check("SPILL-ADMIN: giving it again to an account that holds it is not refused at the limit",
        again.ok === true && again.spillAdmin === true && (await prof(NEXT)).spillAdmin === true, JSON.stringify(again).slice(0, 200));

  /* 3 · Badger SPILL's sign-in opens for both holders, and for nobody without a label; the assertion carries the label */
  for (const [u, who] of [[HOLD, "the first holder"], [NEXT, "the second holder"]]) {
    await signIn(u, SA_PW);
    await api("changePassword", { current: SA_PW, next: SA_OWN });
    await signIn(u, SA_OWN);
    const sso = await ssoTrade();
    check(`SPILL-ADMIN: ${who}, with no SPILL role, gets a sign-in code for Badger SPILL`,
          sso.asked.ok === true && !!(sso.asked.formPost && sso.asked.formPost.fields.code), JSON.stringify(sso.asked).slice(0, 200));
    check(`SPILL-ADMIN: …and the signed assertion Badger SPILL trades the code for carries "SPILL Admin" and nothing else`,
          !!sso.traded && sso.traded.ok === true && typeof sso.traded.sig === "string" && sso.assertion.email === u &&
          JSON.stringify(sso.assertion.spillRoles) === JSON.stringify(["SPILL Admin"]), JSON.stringify(sso.traded).slice(0, 300));
  }
  await signIn(THIRD, SA_PW);
  await api("changePassword", { current: SA_PW, next: SA_OWN });
  await signIn(THIRD, SA_OWN);
  const thirdSso = await ssoAsk();
  check("SPILL-ADMIN: an account holding no label is still refused", thirdSso.ok === false && thirdSso.noSpillRole === true, JSON.stringify(thirdSso).slice(0, 200));

  /* 4 · what Badger SPILL is told */
  const f1 = await feedFrom("");
  const fHold = f1.people.find((p) => p.email === HOLD), fNext = f1.people.find((p) => p.email === NEXT);
  check("SPILL-ADMIN: the account feed carries both holders, each with \"SPILL Admin\" and nothing else",
        !f1.error && [fHold, fNext].every((f) => !!f && JSON.stringify(f.spillRoles) === JSON.stringify(["SPILL Admin"]) && f.removedFromSpill === false),
        f1.error || JSON.stringify([fHold || null, fNext || null]).slice(0, 300));
  check("SPILL-ADMIN: …and leaves out the account that holds no label", !f1.people.some((p) => p.email === THIRD));
  const st = fHold && fNext ? await spillCall("spillAccountStatus", { subjects: [fHold.sub, fNext.sub] }) : {};
  const stBoth = (st && st.people) || [];
  check("SPILL-ADMIN: spillAccountStatus says the same of both",
        stBoth.length === 2 && stBoth.every((p) => JSON.stringify(p.spillRoles) === JSON.stringify(["SPILL Admin"]) && p.active === true),
        JSON.stringify(st).slice(0, 300));

  /* 5 · it is not membership: the directory, training and the desk read the role cell, and the holder has none */
  await signIn(SUPP, SA_PW);
  const dir = (await api("directory", {})).people || [];
  const dHold = dir.find((p) => p.email === HOLD), dSupp = dir.find((p) => p.email === SUPP);
  check("SPILL-ADMIN: a member's directory carries no SPILL role for the holder (no SPILL pill, no place in the SPILL filter, no SPILL blue)",
        !!dHold && dHold.spillRole === "" && !!dSupp && dSupp.spillRole === "SPILL Student Supporter", JSON.stringify({ dHold, dSupp }).slice(0, 300));
  await signIn(SUPER, SUPER_PW);
  const tHold = JSON.stringify((await api("trainingPlan", { username: HOLD })).assigned || null);
  const tSupp = JSON.stringify((await api("trainingPlan", { username: SUPP })).assigned || null);
  check("SPILL-ADMIN: the holder owes no SPILL training; a Student Supporter owes the Badger SPILL AI Policy",
        !/spill-ai-use/.test(tHold) && /spill-ai-use/.test(tSupp), JSON.stringify({ tHold: tHold.slice(0, 160), tSupp: tSupp.slice(0, 160) }));
  await signIn(HOLD, SA_OWN);
  const desk = await api("spillDesk", {});
  check("SPILL-ADMIN: the holder does not reach the Response Coordinator's desk", desk.ok !== true, JSON.stringify(desk).slice(0, 200));

  /* 6 · a roster upload naming it stores nothing, and the dry run says so */
  await signIn(SUPER, SUPER_PW);
  const upCsv = "Email,Name,Permission,Starting password,SPILL role,SPILL Admin\n" +
    [UPL, "Upload Fictional", "member", SA_PW, "SPILL Admin", "yes"].map(cell).join(",") + "\n" +
    [THIRD, "Third Fictional", "member", "", "", "yes"].map(cell).join(",") + "\n";
  const dry = await api("adminImportPeople", { csv: upCsv, apply: false });
  check("SPILL-ADMIN: an upload's dry run says \"SPILL Admin\" is not a SPILL role, and names the column it does not know",
        dry.ok === true && (dry.rows || []).some((r) => (r.tidied || []).some((t) => /"SPILL Admin" is not a SPILL role/.test(t))) &&
        (dry.problems || []).some((t) => /The column "SPILL Admin" is not a field this site knows/.test(t)),
        JSON.stringify(dry).slice(0, 400));
  await api("adminImportPeople", { csv: upCsv, apply: true });
  const pUpl = await prof(UPL), pThird = await prof(THIRD);
  check("SPILL-ADMIN: …and applying it stores neither a SPILL role nor SPILL Admin",
        !pUpl.spillRole && pUpl.spillAdmin === undefined && pThird.spillAdmin === undefined &&
        (await prof(HOLD)).spillAdmin === true && (await prof(NEXT)).spillAdmin === true,
        JSON.stringify({ pUpl, pThird }).slice(0, 300));

  /* 7 · a merge carries it to the kept account, under the same subject, and never adds a holder */
  await signIn(SUPER, SUPER_PW);
  const mg = await api("adminMergePeople", { keep: KEEP, absorb: HOLD });
  check("SPILL-ADMIN: merging a holder into another account carries SPILL Admin across",
        mg.ok === true && (await prof(KEEP)).spillAdmin === true, JSON.stringify(mg).slice(0, 300));
  const f2 = await feedFrom(f1.cursor);
  const fKeep = f2.people.find((p) => p.email === KEEP);
  check("SPILL-ADMIN: …and Badger SPILL is told it is the same person, still SPILL Admin",
        !!fKeep && !!fHold && fKeep.sub === fHold.sub && JSON.stringify(fKeep.spillRoles) === JSON.stringify(["SPILL Admin"]),
        f2.error || JSON.stringify(fKeep || null).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const third2 = await api("adminSetSpillAdmin", { username: THIRD, spillAdmin: true });
  /* Next was given it before Keep was, so address order, not the order it was given, puts Keep first */
  check("SPILL-ADMIN: …and a third account is still refused, naming the kept account and the other holder, by address",
        third2.ok === false && third2.error === "Unable to Save. Keep Fictional and Next Fictional hold SPILL Admin, the limit of 2 accounts. Remove it from one of them first.",
        JSON.stringify(third2).slice(0, 200));

  /* 8 · taking it away is never refused, reaches Badger SPILL, and leaves room for another account */
  const off = await api("adminSetSpillAdmin", { username: KEEP, spillAdmin: false });
  check("SPILL-ADMIN: a super admin takes it away", off.ok === true && off.spillAdmin === false && (await prof(KEEP)).spillAdmin === undefined,
        JSON.stringify(off).slice(0, 200));
  const f3 = await feedFrom(f2.cursor);
  const fOff = f3.people.find((p) => p.email === KEEP);
  check("SPILL-ADMIN: …and the feed tells Badger SPILL the account no longer holds anything",
        !!fOff && fOff.removedFromSpill === true && Array.isArray(fOff.spillRoles) && fOff.spillRoles.length === 0, f3.error || JSON.stringify(fOff || null).slice(0, 200));
  await signIn(KEEP, SA_PW);
  await api("changePassword", { current: SA_PW, next: SA_OWN });
  await signIn(KEEP, SA_OWN);
  const keepSso = await ssoAsk();
  check("SPILL-ADMIN: …and Badger SPILL's sign-in no longer opens for it", keepSso.ok === false && keepSso.noSpillRole === true, JSON.stringify(keepSso).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const giveThird = await api("adminSetSpillAdmin", { username: THIRD, spillAdmin: true });
  check("SPILL-ADMIN: with one holder left, another account can be given it, and the holder keeps it",
        giveThird.ok === true && (await prof(THIRD)).spillAdmin === true && (await prof(NEXT)).spillAdmin === true,
        JSON.stringify(giveThird).slice(0, 200));
  await api("adminSetSpillAdmin", { username: THIRD, spillAdmin: false });
  await api("adminSetSpillAdmin", { username: NEXT, spillAdmin: false });
  check("SPILL-ADMIN: …and once both give it up, nobody holds it",
        (await prof(THIRD)).spillAdmin === undefined && (await prof(NEXT)).spillAdmin === undefined && (await prof(KEEP)).spillAdmin === undefined);
}

/* ==================================================================================
   SPILL-AI-POLICY-ACCEPTANCE — AN AGREEMENT MADE ON BADGER SPILL CLEARS THE SAME REQUIREMENT HERE
   (his message of 10 October 2026)

   "set it up where if you agree on SPILL it also clears it on the intranet". Badger SPILL's server sends the agreement,
   signed with its service key. At the current version and hash of `spill-ai-use` it is recorded once, dated when it was
   made, and the member's Badger SPILL AI Policy requirement reads done. Another document, a wrong hash or a wrong
   version records nothing; a subject nobody holds is `unknown`; an unsigned or wrongly signed call is answered like an
   action that does not exist. The checks run in an order that proves it: everything refused comes first, and the first
   good call must still answer `recorded`. Every account here is fictional.
   ================================================================================== */
{
  const PA_PW = "local-policy-1";
  const PSUP = "pa-supp@wisc.edu";
  await makeAccount({ username: PSUP, name: "Policy Fictional", password: PA_PW, spillRole: "Student Supporter" });
  await signIn(SUPER, SUPER_PW);
  const versions = await api("adminNoticeVersions", { docId: "spill-ai-use" });
  const cur = ((versions && versions.rows) || []).find((r) => r.version === versions.current) || {};
  let sub = "";
  for (let i = 0, cursor = ""; i < 40 && !sub; i++) {
    const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
    if (!page || page.ok !== true) break;
    const me = (page.people || []).find((p) => p.email === PSUP);
    if (me) sub = me.sub;
    cursor = page.cursor;
    if (!page.more) break;
  }
  check("SPILL-AI-POLICY: the Student Supporter reaches Badger SPILL with a subject, and the policy's current version and hash are read",
        !!sub && !!cur.version && /^[0-9a-f]{64}$/.test(cur.sha256 || ""), JSON.stringify({ sub, cur }).slice(0, 200));
  const requirement = async () => {
    await signIn(SUPER, SUPER_PW);
    return ((await api("trainingPlan", { username: PSUP })).assigned || []).find((a) => a.id === "spill-ai-use") || null;
  };
  const before = await requirement();
  check("SPILL-AI-POLICY: before, the member owes the Badger SPILL AI Policy", !!before && before.done === false,
        JSON.stringify(before).slice(0, 200));

  /* An hour ago, to the second, so the date read back is the date sent */
  const AT = new Date(Math.floor(Date.now() / 1000) * 1000 - 3600 * 1000).toISOString();
  const one = (over = {}) => ({ ref: "ok", sub, docId: "spill-ai-use", version: cur.version, sha256: cur.sha256, acceptedAt: AT, ...over });
  const outcomes = (r) => JSON.stringify(((r && r.results) || []).map((x) => `${x.ref}:${x.outcome}`));

  /* 1 · the lock: no signature, or the wrong key, and the door does not exist */
  forget();
  const noSuch = await api("spillNoSuchActionAtAll", {});
  const unsigned = await api("spillPolicyAcceptance", { acceptances: [one()] });
  check("SPILL-AI-POLICY: an unsigned call is answered exactly like an action that does not exist",
        unsigned.ok === false && JSON.stringify(unsigned) === JSON.stringify(noSuch), JSON.stringify({ unsigned, noSuch }).slice(0, 200));
  const wrongKey = await spillCall("spillPolicyAcceptance", { acceptances: [one()] }, "w".repeat(48));
  check("SPILL-AI-POLICY: …and so is one signed with the wrong key", JSON.stringify(wrongKey) === JSON.stringify(noSuch),
        JSON.stringify(wrongKey).slice(0, 200));

  /* 2 · what is refused, stale or unknown records nothing */
  const refused = await spillCall("spillPolicyAcceptance", { acceptances: [
    one({ ref: "legal", docId: "legal" }), one({ ref: "ai", docId: "ai-use" }), one({ ref: "none", docId: "" })] });
  check("SPILL-AI-POLICY: the privacy notice, the AI Use Policy and no document at all are refused",
        refused.ok === true && outcomes(refused) === JSON.stringify(["legal:refused", "ai:refused", "none:refused"]), JSON.stringify(refused).slice(0, 200));
  const stale = await spillCall("spillPolicyAcceptance", { acceptances: [
    one({ ref: "hash", sha256: "0".repeat(64) }), one({ ref: "version", version: "0.9" })] });
  check("SPILL-AI-POLICY: a wrong hash or a wrong version is stale",
        outcomes(stale) === JSON.stringify(["hash:stale", "version:stale"]), JSON.stringify(stale).slice(0, 200));
  const nobody = await spillCall("spillPolicyAcceptance", { acceptances: [one({ ref: "who", sub: "sub_policy_nobody" })] });
  check("SPILL-AI-POLICY: a subject nobody holds is unknown", outcomes(nobody) === JSON.stringify(["who:unknown"]), JSON.stringify(nobody).slice(0, 200));
  const many = await spillCall("spillPolicyAcceptance", { acceptances: Array.from({ length: 201 }, (_, i) => one({ ref: `n${i}`, docId: "nothing" })) });
  check("SPILL-AI-POLICY: at most 200 are read from one call", (many.results || []).length === 200, JSON.stringify(many).slice(0, 120));
  const still = await requirement();
  check("SPILL-AI-POLICY: …and after all of that the member still owes it", !!still && still.done === false, JSON.stringify(still).slice(0, 200));

  /* 3 · the agreement itself: recorded once, and the requirement clears */
  const rec = await spillCall("spillPolicyAcceptance", { acceptances: [one()] });
  check("SPILL-AI-POLICY: at the current version and hash it is recorded", outcomes(rec) === JSON.stringify(["ok:recorded"]), JSON.stringify(rec).slice(0, 200));
  const after = await requirement();
  check("SPILL-AI-POLICY: …and the member's Badger SPILL AI Policy requirement reads done", !!after && after.done === true,
        JSON.stringify(after).slice(0, 200));
  /* his answer of 16 Oct 2026, "Pay as soon as it arrives": the requirement's points, now, dated the day they agreed */
  await signIn(SUPER, SUPER_PW);
  const paidRows = (((await api("adminRewardsFor", { username: PSUP })).history) || [])
    .filter((r) => r.source === "training" && /Badger SPILL AI Policy/.test(String(r.reason || "")));
  const agreedDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(AT));
  check("SPILL-AI-POLICY: …and its training points are paid as it arrives, once, dated the day they agreed on Badger SPILL",
        paidRows.length === 1 && paidRows[0].points > 0 && paidRows[0].day === agreedDay, JSON.stringify(paidRows).slice(0, 300));
  const again = await spillCall("spillPolicyAcceptance", { acceptances: [one({ ref: "again" }), one({ ref: "twice" })] });
  check("SPILL-AI-POLICY: sent again, it is existing, and no second row is written",
        outcomes(again) === JSON.stringify(["again:existing", "twice:existing"]), JSON.stringify(again).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const paidAgain = (((await api("adminRewardsFor", { username: PSUP })).history) || [])
    .filter((r) => r.source === "training" && /Badger SPILL AI Policy/.test(String(r.reason || "")));
  check("SPILL-AI-POLICY: …and nothing is paid twice", paidAgain.length === 1, JSON.stringify(paidAgain).slice(0, 200));

  /* 4 · what the member's own screens say */
  await signIn(PSUP, PA_PW);
  const mine = await api("noticeState", { docId: "spill-ai-use" });
  check("SPILL-AI-POLICY: the member's own notice state says agreed, dated when they agreed on Badger SPILL",
        mine.ok === true && mine.outstanding === false && mine.accepted === cur.version && mine.acceptedAt === AT, JSON.stringify(mine).slice(0, 200));
  const aiUse = await api("noticeState", { docId: "ai-use" });
  check("SPILL-AI-POLICY: …and the AI Use Policy, which Badger SPILL may not sign, is still unsigned",
        aiUse.ok === true && aiUse.accepted === "", JSON.stringify(aiUse).slice(0, 200));
}

/* ==================================================================================
   CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND — A NEW STUDENT SUPPORTER'S ACCOUNT: WHAT IT STARTS WITH, WHERE IT IS SEEN,
   AND BADGER SPILL'S SUSPENSION OF IT (the owner, 11 October 2026, through the Badger SPILL session's exchange item)

   "when creating a Connect account for a new Student Supporter it also needs to automatically by default fill in the
   following information: Level: Volunteer, Role: SPILL Student Supporter, Directorate: Badger SPILL. Their connect
   account should only actually deploy on the People feed after they have been activated, it should still allow them to
   sign in and what not." And: "I also should be able to suspend someone's student supporter account, which will suspend
   their intranet account". Part one makes the account the way Badger SPILL does, sets its password through the one-time
   link, and reads who sees it before and after SPILL's first "active". Part two is contract §13 as SPILL's own fake
   intranet answers it, run against this server: suspend → recorded and switched off, again → existing, a lift →
   recorded and switched on only while SPILL's suspension is the one held, a director's suspension stays, an older change
   is existing, an unknown subject is unknown, and a malformed change or an account that does more here than SPILL
   manages is refused. The three values, the outcomes and the label are written out, never imported: they are his words
   and the contract's. Every account here is fictional.
   ================================================================================== */
{
  const NS_PW = "local-newsupp-1";
  const NEW = "ns-new@wisc.edu", OLD = "ns-old@wisc.edu", PEER = "ns-peer@wisc.edu", NSDIR = "ns-dir@wisc.edu";
  await makeAccount({ username: OLD, name: "Old Fictional", password: NS_PW, spillRole: "Student Supporter", area: "Programs" });
  await makeAccount({ username: PEER, name: "Peer Fictional", password: NS_PW });
  await makeAccount({ username: NSDIR, name: "Nsdir Fictional", tier: "director", password: NS_PW });
  const person = async (u) => { await signIn(SUPER, SUPER_PW); return (await api("adminPerson", { username: u })).person || {}; };
  const listedFor = async (who, pw, u) => {
    await signIn(who, pw);
    const d = await api("directory");
    return d.ok === true && (d.people || []).some((p) => p.email === u);
  };
  const charted = async (who, pw, u) => { await signIn(who, pw); return JSON.stringify(await api("orgChart")).includes(u); };

  /* 1 · made by Badger SPILL: the three values, on `created` only */
  const made = await spillCall("spillApplicantAccount", { email: NEW, name: "New Fictional", pronouns: "they/them", applicant: "AP-NSNEW01" });
  const SUB = (made.person && made.person.sub) || "";
  check("NEW-SUPPORTER: Badger SPILL's request makes the account", made.ok === true && made.outcome === "created" && !!SUB,
        JSON.stringify(made).slice(0, 200));
  const p1 = (await person(NEW)).profile || {};
  check("NEW-SUPPORTER: it starts as Level Volunteer, Role SPILL Student Supporter, Directorate Badger SPILL, assigned to that directorate",
        p1.roleLevel === "Volunteer" && p1.internalTitle === "SPILL Student Supporter" && p1.directorate === "Badger SPILL" &&
        p1.area === "spill" && p1.spillRole === "SPILL Student Supporter", JSON.stringify(p1).slice(0, 300));
  const linked = await spillCall("spillApplicantAccount", { email: OLD, name: "Old Fictional", applicant: "AP-NSOLD01" });
  const p0 = (await person(OLD)).profile || {};
  check("NEW-SUPPORTER: an account that already existed keeps its own level, role and directorate, and is not held off People",
        linked.outcome === "existing" && !p0.roleLevel && !p0.internalTitle && p0.directorate === "Programs" && p0.spillUnlisted === undefined,
        JSON.stringify({ linked, p0 }).slice(0, 300));

  /* 2 · signs in from the start, and is on nobody's People but their own */
  const link = await spillCall("spillAccountSetupLink", { sub: SUB, returnTo: "https://example.invalid/portal/" });
  const token = String((link && link.url) || "").split("#t=")[1] || "";
  forget();
  const setPw = token ? await api("spillAccountSetup", { token, password: NS_PW }) : null;
  const inNew = await signIn(NEW, NS_PW);
  check("NEW-SUPPORTER: they choose a password through the set-up link and sign in before Badger SPILL activates them",
        !!setPw && setPw.ok === true && !!inNew && inNew.ok === true, JSON.stringify({ link, setPw, inNew }).slice(0, 300));
  check("NEW-SUPPORTER: …and their own directory has them in it", await listedFor(NEW, NS_PW, NEW));
  check("NEW-SUPPORTER: a member's People leaves them out", !(await listedFor(PEER, NS_PW, NEW)));
  check("NEW-SUPPORTER: …and so does a director's, and a super admin's",
        !(await listedFor(NSDIR, NS_PW, NEW)) && !(await listedFor(SUPER, SUPER_PW, NEW)));
  check("NEW-SUPPORTER: …while a member's People still has the supporter who was already there", await listedFor(PEER, NS_PW, OLD));
  check("NEW-SUPPORTER: the org chart leaves them out too", !(await charted(PEER, NS_PW, NEW)));
  await signIn(NEW, NS_PW);
  const face = await api("setPhoto", { dataUrl: `https://lh3.googleusercontent.com/d/${Buffer.from(NEW).toString("hex").slice(0, 28)}=w400` });
  const inQuiz = async () => { await signIn(PEER, NS_PW); return ((await api("peopleQuizBoard")).pool || []).includes(NEW); };
  check("NEW-SUPPORTER: …and so does the photo quiz, once they have added a photo", face.ok === true && !(await inQuiz()),
        JSON.stringify(face).slice(0, 200));
  const adminRow = await person(NEW);
  check("NEW-SUPPORTER: Admin keeps them, marked as not on People yet, and active",
        adminRow.active === true && (adminRow.profile || {}).spillUnlisted === true, JSON.stringify(adminRow).slice(0, 200));

  /* 3 · Badger SPILL's first "active" puts them on People, and nothing later takes them off */
  const status = (s) => spillCall("spillReadinessUpdate", { updates: [{ sub: SUB, status: s, label: s, programYear: "2026-27" }] });
  const pending = await status("trainee");
  check("NEW-SUPPORTER: a status that is not active leaves them off People",
        pending.ok === true && pending.applied === 1 && !(await listedFor(PEER, NS_PW, NEW)), JSON.stringify(pending).slice(0, 200));
  const act = await status("active");
  check("NEW-SUPPORTER: once Badger SPILL reports them active they are on a member's People, and a director's",
        act.ok === true && act.applied === 1 && (await listedFor(PEER, NS_PW, NEW)) && (await listedFor(NSDIR, NS_PW, NEW)),
        JSON.stringify(act).slice(0, 200));
  check("NEW-SUPPORTER: …and on the org chart, and their face is in the photo quiz", (await charted(PEER, NS_PW, NEW)) && (await inQuiz()));
  const drop = await status("inactive");
  check("NEW-SUPPORTER: a later drop back from active leaves them on People — only the first appearance waited",
        drop.ok === true && (await listedFor(PEER, NS_PW, NEW)) && (await person(NEW)).profile.spillUnlisted === undefined,
        JSON.stringify(drop).slice(0, 200));

  /* 4 · contract §13 — Badger SPILL suspends, and lifts only what it asked for */
  const SUS = "ns-sus@wisc.edu", DIRS = "ns-dirsus@wisc.edu", TAKE = "ns-take@wisc.edu", EDIT = "ns-edit@wisc.edu",
        MORE = "ns-more@wisc.edu", BOTH = "ns-both@wisc.edu", SDIR = "ns-sdir@wisc.edu", NOROLE = "ns-norole@wisc.edu";
  for (const [u, n, extra] of [[SUS, "Sus Fictional", { area: "Badger SPILL" }], [DIRS, "Dirs Fictional", {}],
                               [TAKE, "Take Fictional", {}], [EDIT, "Edit Fictional", {}],
                               [MORE, "More Fictional", { area: "Programs" }],
                               [BOTH, "Both Fictional", { spillRole: "Student Supporter, Response Coordinator" }],
                               [SDIR, "Sdir Fictional", { tier: "director" }], [NOROLE, "Norole Fictional", {}]]) {
    await makeAccount({ username: u, name: n, password: NS_PW, spillRole: "Student Supporter", ...extra });
  }
  const subs = {};
  let cursorBefore = "";
  for (let i = 0, cursor = ""; i < 40; i++) {
    const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
    if (!page || page.ok !== true) break;
    for (const p of page.people || []) subs[p.email] = p.sub;
    cursor = page.cursor; cursorBefore = cursor;
    if (!page.more) break;
  }
  check("SPILL-SUSPEND: every supporter below reaches Badger SPILL with a subject",
        [SUS, DIRS, TAKE, EDIT, MORE, BOTH, SDIR, NOROLE].every((u) => !!subs[u]), JSON.stringify(subs).slice(0, 300));
  /* One of them leaves Badger SPILL here, as the year's file takes somebody off it: their subject stays, their role goes */
  await signIn(SUPER, SUPER_PW);
  const left = await api("adminImportPeople", { csv: `Email,Name,Permission,SPILL role\n${NOROLE},Norole Fictional,member,None\n`,
                                                apply: true, spillMode: "replace" });
  check("SPILL-SUSPEND: one of them is taken off Badger SPILL by the year's file", left.ok === true && !(await person(NOROLE)).profile.spillRole,
        JSON.stringify(left).slice(0, 200));
  const ago = (min) => new Date(Math.floor(Date.now() / 1000) * 1000 - min * 60000).toISOString();
  const one = (ref, u, suspended, at) => ({ ref, sub: subs[u] || u, suspended, at });
  const send = (...changes) => spillCall("spillSuspendAccount", { changes });
  const outs = (r) => JSON.stringify(((r && r.results) || []).map((x) => `${x.ref}:${x.outcome}`));
  const isOn = async (u) => (await person(u)).active === true;

  /* the lock: no signature, or the wrong key, and the door does not exist */
  forget();
  const noSuch = await api("spillNoSuchActionAtAll", {});
  const unsigned = await api("spillSuspendAccount", { changes: [one("x", SUS, true, ago(60))] });
  const wrongKey = await spillCall("spillSuspendAccount", { changes: [one("x", SUS, true, ago(60))] }, "w".repeat(48));
  check("SPILL-SUSPEND: an unsigned suspension, or one signed with the wrong key, is answered like an action that does not exist",
        unsigned.ok === false && JSON.stringify(unsigned) === JSON.stringify(noSuch) && JSON.stringify(wrongKey) === JSON.stringify(noSuch),
        JSON.stringify({ unsigned, wrongKey, noSuch }).slice(0, 300));

  /* malformed, unknown, and the cap — and none of them switches anybody off */
  const odd = await send({ ref: "word", sub: subs[SUS], suspended: "yes", at: ago(60) }, { ref: "noat", sub: subs[SUS], suspended: true, at: "soon" },
                         one("who", "sub_newsupp_nobody", true, ago(60)));
  check("SPILL-SUSPEND: a suspended that is not true or false, or an at that is not a time, is refused; a subject nobody holds is unknown",
        odd.ok === true && outs(odd) === JSON.stringify(["word:refused", "noat:refused", "who:unknown"]), JSON.stringify(odd).slice(0, 300));
  const many = await send(...Array.from({ length: 101 }, (_, i) => one(`n${i}`, "sub_newsupp_nobody", true, ago(60))));
  check("SPILL-SUSPEND: at most 100 changes are read from one call", (many.results || []).length === 100, JSON.stringify(many).slice(0, 120));
  check("SPILL-SUSPEND: …and after all of that the supporter is still active", await isOn(SUS));

  /* suspend, again, older, lift, again */
  await signIn(SUS, NS_PW);
  const susCookie = COOKIE;
  const s1At = ago(50);
  const s1 = await send(one("s1", SUS, true, s1At));
  const sp = await person(SUS);
  check("SPILL-SUSPEND: suspended:true on an active supporter is recorded, and the account is switched off, marked as Badger SPILL's",
        outs(s1) === JSON.stringify(["s1:recorded"]) && sp.active === false && (sp.profile.spillSuspension || {}).held === true &&
        (sp.profile.spillSuspension || {}).suspended === true, JSON.stringify({ s1, sp }).slice(0, 300));
  COOKIE = susCookie;
  const after = await api("me");
  forget();
  const susIn = await api("login", { username: SUS, password: NS_PW });
  check("SPILL-SUSPEND: …their open session is ended, and they cannot sign in", after.ok !== true && susIn.ok !== true,
        JSON.stringify({ after, susIn }).slice(0, 200));
  const feed = await spillCall("spillAccountFeed", { since: cursorBefore, limit: 500 });
  const inFeed = ((feed && feed.people) || []).find((p) => p.email === SUS);
  check("SPILL-SUSPEND: …and the account feed carries active:false back to Badger SPILL",
        !!inFeed && inFeed.active === false && JSON.stringify(inFeed.spillRoles) === JSON.stringify(["SPILL Student Supporter"]),
        JSON.stringify(inFeed || feed).slice(0, 200));
  const s2 = await send(one("same", SUS, true, s1At), one("later", SUS, true, ago(45)), one("older", SUS, false, ago(55)));
  check("SPILL-SUSPEND: the same change again, a later suspension, and an older lift are all existing, and change nothing",
        outs(s2) === JSON.stringify(["same:existing", "later:existing", "older:existing"]) && !(await isOn(SUS)), JSON.stringify(s2).slice(0, 300));
  const s3 = await send(one("lift", SUS, false, ago(40)));
  const sp3 = await person(SUS);
  COOKIE = susCookie;
  const stale = await api("me");
  forget();
  const susBack = await api("login", { username: SUS, password: NS_PW });
  check("SPILL-SUSPEND: suspended:false lifts Badger SPILL's own suspension: recorded, switched on, and they sign in again",
        outs(s3) === JSON.stringify(["lift:recorded"]) && sp3.active === true && (sp3.profile.spillSuspension || {}).held === false &&
        susBack.ok === true, JSON.stringify({ s3, susBack }).slice(0, 300));
  check("SPILL-SUSPEND: …while the session they had open before the suspension stays ended", stale.ok !== true,
        JSON.stringify(stale).slice(0, 200));
  const s4 = await send(one("again", SUS, false, ago(35)));
  check("SPILL-SUSPEND: …and a lift with nothing to lift is existing", outs(s4) === JSON.stringify(["again:existing"]) && (await isOn(SUS)),
        JSON.stringify(s4).slice(0, 200));
  check("SPILL-SUSPEND: …and their role and directorate are as they were",
        (sp3.profile.spillRole === "SPILL Student Supporter") && sp3.profile.directorate === "Badger SPILL" && sp3.tier === "member",
        JSON.stringify(sp3.profile).slice(0, 200));

  /* a director's suspension is never SPILL's to lift */
  await signIn(SUPER, SUPER_PW);
  const dOff = await api("adminSetActive", { username: DIRS, active: false });
  const d1 = await send(one("d-on", DIRS, true, ago(30)));
  const d2 = await send(one("d-lift", DIRS, false, ago(20)));
  check("SPILL-SUSPEND: on an account a director suspended, Badger SPILL's suspension and its lift are both existing, and it stays off",
        dOff.ok === true && outs(d1) === JSON.stringify(["d-on:existing"]) && outs(d2) === JSON.stringify(["d-lift:existing"]) && !(await isOn(DIRS)),
        JSON.stringify({ dOff, d1, d2 }).slice(0, 300));

  /* a director's hand on the switch makes the suspension theirs: reactivating it, or pressing Suspend again */
  const tAt = ago(30);
  const t1 = await send(one("t-on", TAKE, true, tAt));
  await signIn(SUPER, SUPER_PW);
  const tBack = await api("adminSetActive", { username: TAKE, active: true });
  const tStale = await send(one("t-resend", TAKE, true, tAt));
  check("SPILL-SUSPEND: a director who reactivates an account Badger SPILL suspended has made it theirs: the same suspension, sent again, is existing and leaves it on",
        outs(t1) === JSON.stringify(["t-on:recorded"]) && tBack.ok === true && outs(tStale) === JSON.stringify(["t-resend:existing"]) && (await isOn(TAKE)),
        JSON.stringify({ t1, tBack, tStale }).slice(0, 300));
  const t2 = await send(one("t-lift", TAKE, false, ago(25)));
  check("SPILL-SUSPEND: …and SPILL's lift after that is existing too", outs(t2) === JSON.stringify(["t-lift:existing"]) && (await isOn(TAKE)),
        JSON.stringify(t2).slice(0, 200));
  const t3 = await send(one("t-again", TAKE, true, ago(20)));
  await signIn(SUPER, SUPER_PW);
  const tPress = await api("adminSetActive", { username: TAKE, active: false });
  const t4 = await send(one("t-lift2", TAKE, false, ago(15)));
  check("SPILL-SUSPEND: …Badger SPILL can suspend it again, and a director who then presses Suspend on it keeps it off past SPILL's lift",
        outs(t3) === JSON.stringify(["t-again:recorded"]) && tPress.ok === true && outs(t4) === JSON.stringify(["t-lift2:existing"]) && !(await isOn(TAKE)),
        JSON.stringify({ t3, tPress, t4 }).slice(0, 300));

  /* the edit form writes `active` on every save: an unrelated edit leaves the suspension SPILL's, a reactivation takes it */
  const e1 = await send(one("e-on", EDIT, true, ago(30)));
  await signIn(SUPER, SUPER_PW);
  const ePhone = await api("adminSavePerson", { username: EDIT, fields: { name: "Edit Fictional", active: false, phone: "608-555-0142" } });
  const eHeld = ((await person(EDIT)).profile.spillSuspension || {}).held;
  const e2 = await send(one("e-lift", EDIT, false, ago(25)));
  check("SPILL-SUSPEND: a director's unrelated edit to a suspended supporter leaves the suspension Badger SPILL's, and SPILL's lift is recorded",
        outs(e1) === JSON.stringify(["e-on:recorded"]) && ePhone.ok === true && eHeld === true && outs(e2) === JSON.stringify(["e-lift:recorded"]) &&
        (await isOn(EDIT)), JSON.stringify({ e1, ePhone, eHeld, e2 }).slice(0, 300));
  const e3 = await send(one("e-on2", EDIT, true, ago(20)));
  await signIn(SUPER, SUPER_PW);
  const eBack = await api("adminSavePerson", { username: EDIT, fields: { active: true } });
  const eOff = await api("adminSavePerson", { username: EDIT, fields: { active: false } });
  const e4 = await send(one("e-lift2", EDIT, false, ago(15)));
  check("SPILL-SUSPEND: …and reactivating it through the edit form makes it the director's: suspended there again, it stays off past SPILL's lift",
        outs(e3) === JSON.stringify(["e-on2:recorded"]) && eBack.ok === true && eOff.ok === true &&
        outs(e4) === JSON.stringify(["e-lift2:existing"]) && !(await isOn(EDIT)), JSON.stringify({ e3, eBack, eOff, e4 }).slice(0, 300));

  /* an account that does more here than Badger SPILL manages is refused, and a lift is never refused */
  const r1 = await send(one("other-dir", MORE, true, ago(10)), one("two-roles", BOTH, true, ago(10)), one("director", SDIR, true, ago(10)),
                        one("no-role", NOROLE, true, ago(10)));
  check("SPILL-SUSPEND: another directorate, another SPILL role, a director, and no SPILL role at all are each refused, and stay active",
        outs(r1) === JSON.stringify(["other-dir:refused", "two-roles:refused", "director:refused", "no-role:refused"]) &&
        (await isOn(MORE)) && (await isOn(BOTH)) && (await isOn(SDIR)) && (await isOn(NOROLE)), JSON.stringify(r1).slice(0, 300));
  const r2 = await send(one("lift-more", MORE, false, ago(5)));
  check("SPILL-SUSPEND: …while a lift for one of them is existing, not refused", outs(r2) === JSON.stringify(["lift-more:existing"]),
        JSON.stringify(r2).slice(0, 200));

  /* Change History: Badger SPILL as the actor, one row per recorded change, nothing about why */
  await signIn(SUPER, SUPER_PW);
  const hist = await api("adminEdits", { what: "spillSuspendAccount", limit: 50 });
  const susRows = ((hist && hist.edits) || []).filter((e) => e.target === SUS);
  check("SPILL-SUSPEND: Change History has the suspension and the lift, by Badger SPILL, labelled as asked for by it",
        susRows.length === 2 && susRows.every((e) => e.actor_name === "Badger SPILL" && e.tier === "system" &&
          e.label === "Paused or restored at Badger SPILL's request") &&
        susRows.some((e) => e.next && e.next.active === false) && susRows.some((e) => e.next && e.next.active === true),
        JSON.stringify(susRows).slice(0, 400));
}

/* ==================================================================================
   SOY-SPILL-ROLES — A MEMBER THE YEAR'S FILE TAKES OFF BADGER SPILL REACHES IT AS REMOVED
   (his pick of 10 October 2026, "Replace; None clears (Recommended)")

   The year's People sheet goes to the importer as a replace (ops/p3_yearsetup.mjs proves the wizard asks), and None
   in its SPILL role column takes every role off (ops/suite_areaimport.mjs proves the write and the sign-in refusal).
   This is the half Badger SPILL hears: a member its feed has already carried comes back in it with no roles and
   `removedFromSpill`, which SPILL's contract reads as ending every SPILL session for them at once, and the
   revalidation it runs on an open session says the same. Every account here is fictional.
   ================================================================================== */
{
  const YR_PW = "local-yearfile-1", GONE = "yr-gone@wisc.edu", STAYS = "yr-stays@wisc.edu";
  await makeAccount({ username: GONE, name: "Gone Fictional", password: YR_PW, spillRole: "Response Coordinator" });
  await makeAccount({ username: STAYS, name: "Stays Fictional", password: YR_PW, spillRole: "Student Supporter" });
  const feedAll = async (since) => {
    const people = []; let cursor = since;
    for (let i = 0; i < 40; i++) {
      const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
      if (!page || page.ok !== true) return { error: JSON.stringify(page).slice(0, 200), people, cursor };
      people.push(...(page.people || [])); cursor = page.cursor;
      if (!page.more) break;
    }
    return { people, cursor };
  };
  const inFeed = (f, who) => f.people.find((p) => p.email === who) || null;
  const f1 = await feedAll(null);
  check("SOY-SPILL-ROLES: Badger SPILL's feed carries both members first",
        !f1.error && !!inFeed(f1, GONE) && !!inFeed(f1, STAYS), f1.error || "");
  await signIn(SUPER, SUPER_PW);
  const yearSheet = "Email,Name,Permission,SPILL role\n" +
    `${GONE},Gone Fictional,member,None\n${STAYS},Stays Fictional,member,SPILL Student Supporter\n`;
  const yr = await api("adminImportPeople", { csv: yearSheet, apply: true, spillMode: "replace" });
  check("SOY-SPILL-ROLES: the year's People sheet, None for one of them, applies", yr.ok === true,
        JSON.stringify(yr).slice(0, 200));
  const f2 = await feedAll(f1.cursor), gone = inFeed(f2, GONE);
  check("SOY-SPILL-ROLES: the member marked None comes back in the feed with no roles, removed from SPILL",
        !f2.error && !!gone && gone.removedFromSpill === true && Array.isArray(gone.spillRoles) && gone.spillRoles.length === 0,
        f2.error || JSON.stringify(gone).slice(0, 200));
  check("SOY-SPILL-ROLES: …and the member whose row changed nothing does not come back at all", !inFeed(f2, STAYS),
        JSON.stringify(inFeed(f2, STAYS)).slice(0, 200));
  const st = await spillCall("spillAccountStatus", { subjects: [gone ? gone.sub : "none"] });
  const s0 = ((st && st.people) || [])[0] || {};
  check("SOY-SPILL-ROLES: Badger SPILL's revalidation of an open session says the same, for an account still active",
        st.ok === true && s0.removedFromSpill === true && s0.active === true, JSON.stringify(st).slice(0, 200));
}

/* ==================================================================================
   PHOTO-SPILL — A SPILL MEMBER'S PHOTO REACHES BADGER SPILL, AND NOBODY ELSE'S DOES
   (his requests of 16 October 2026, "sync Badger Connect profile photos to Badger SPILL", and 17 October 2026, "I need
   Badger SPILL to be able to read links from Connect for photos"; contract §14)

   Every Person Badger SPILL is sent carries `photoVersion`: a hash of the photo, an upload or a link, null for none.
   Uploading, replacing or removing a photo, or adding, changing or removing a link, brings the member back through the
   feed with the new version. spillProfilePhoto hands over the stored picture (`dataUrl`) or the link exactly as saved
   (`url`) for an active account holding a SPILL label, one answer per subject asked, at most fifty, and null for
   everyone else; it is signed like every SPILL action and writes nothing. Every account, picture and link here is
   fictional — the pictures are not even pictures. (Until 17 October 2026 a link answered null: SPILL then loaded only
   pictures it was handed. His request of that day retired that sentence, and the two checks below that asserted it.)
   ================================================================================== */
{
  const PH_PW = "local-photospill-1", PH_OWN = "local-photospill-own-1";
  const ON = "ph-on@wisc.edu", LINK = "ph-link@wisc.edu", NONE = "ph-none@wisc.edu", OFF = "ph-off@wisc.edu",
        OUT = "ph-out@wisc.edu";
  for (const [u, n] of [[ON, "On Fictional"], [LINK, "Link Fictional"], [NONE, "None Fictional"], [OFF, "Off Fictional"],
                        [OUT, "Out Fictional"]]) {
    await makeAccount({ username: u, name: n, password: PH_PW, spillRole: "Student Supporter" });
  }
  const PIC_A = "data:image/jpeg;base64," + "QUFB".repeat(150), PIC_B = "data:image/jpeg;base64," + "QkJC".repeat(150),
        PIC_C = "data:image/jpeg;base64," + "Q0ND".repeat(150), PIC_D = "data:image/jpeg;base64," + "RERE".repeat(150);
  const feedAll = async (since) => {
    const people = []; let cursor = since;
    for (let i = 0; i < 40; i++) {
      const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
      if (!page || page.ok !== true) return { error: JSON.stringify(page).slice(0, 200), people, cursor };
      people.push(...(page.people || [])); cursor = page.cursor;
      if (!page.more) break;
    }
    return { people, cursor };
  };
  const inFeed = (f, who) => f.people.filter((p) => p.email === who).pop() || null;
  const photoOf = async (subs) => spillCall("spillProfilePhoto", { subs });
  const VERSION = /^p1-[0-9a-f]{32}$/;
  const LINK_A = `https://lh3.googleusercontent.com/d/${Buffer.from(LINK).toString("hex").slice(0, 28)}=w400`;
  const LINK_B = `https://lh3.googleusercontent.com/d/${Buffer.from(LINK).toString("hex").slice(2, 30)}=w400`;

  /* 1 · before anybody has a photo, the field is there and empty */
  const f1 = await feedAll(null);
  const sub = {};
  for (const u of [ON, LINK, NONE, OFF, OUT]) sub[u] = (inFeed(f1, u) || {}).sub;
  check("PHOTO-SPILL: all five members reach Badger SPILL's feed, each with photoVersion null",
        !f1.error && [ON, LINK, NONE, OFF, OUT].every((u) => sub[u] && "photoVersion" in inFeed(f1, u) && inFeed(f1, u).photoVersion === null),
        f1.error || JSON.stringify([ON, LINK].map((u) => inFeed(f1, u))).slice(0, 300));

  /* 2 · an upload and a link, and the feed carries both changes back */
  await signIn(ON, PH_PW); const upA = await api("setPhoto", { dataUrl: PIC_A });
  await signIn(LINK, PH_PW);
  const upL = await api("setPhoto", { dataUrl: LINK_A });
  await signIn(OFF, PH_PW); await api("setPhoto", { dataUrl: PIC_C });
  await signIn(OUT, PH_PW); await api("setPhoto", { dataUrl: PIC_D });
  check("PHOTO-SPILL: the members set their photos (an upload and a link)", upA.ok === true && upL.ok === true,
        JSON.stringify({ upA, upL }).slice(0, 200));
  const f2 = await feedAll(f1.cursor), on2 = inFeed(f2, ON), link2 = inFeed(f2, LINK);
  check("PHOTO-SPILL: an uploaded photo brings the member back through the feed with a version",
        !f2.error && !!on2 && VERSION.test(String(on2.photoVersion)), f2.error || JSON.stringify(on2).slice(0, 200));
  check("PHOTO-SPILL: a photo that is a link brings them back too, with a version of its own",
        !!link2 && VERSION.test(String(link2.photoVersion)) && link2.photoVersion !== (on2 || {}).photoVersion,
        JSON.stringify(link2).slice(0, 200));
  check("PHOTO-SPILL: …and the member who changed nothing does not come back", !inFeed(f2, NONE));

  /* 3 · the lock */
  forget();
  const noSuch = await api("spillNoSuchActionAtAll", {});
  const unsigned = await api("spillProfilePhoto", { subs: [sub[ON]] });
  const wrongKey = await spillCall("spillProfilePhoto", { subs: [sub[ON]] }, "w".repeat(48));
  check("PHOTO-SPILL: an unsigned photo request, or one signed with the wrong key, is answered like an action that does not exist",
        unsigned.ok === false && JSON.stringify(unsigned) === JSON.stringify(noSuch) && JSON.stringify(wrongKey) === JSON.stringify(noSuch),
        JSON.stringify({ unsigned, wrongKey }).slice(0, 200));

  /* 4 · one answer per subject asked, in order; the picture only where there is an upload */
  const p1 = await photoOf([sub[ON], sub[LINK], sub[NONE], "sub_photo_nobody"]);
  const got = (p1 && p1.photos) || [];
  check("PHOTO-SPILL: one answer for each subject asked, in the order asked",
        p1.ok === true && JSON.stringify(got.map((x) => x.sub)) === JSON.stringify([sub[ON], sub[LINK], sub[NONE], "sub_photo_nobody"]),
        JSON.stringify(p1).slice(0, 200));
  check("PHOTO-SPILL: the uploaded photo comes back exactly as stored, under the version the feed carries, with no link",
        !!got[0] && got[0].dataUrl === PIC_A && got[0].version === on2.photoVersion && got[0].url === null,
        JSON.stringify(got[0] || {}).slice(0, 120));
  check("PHOTO-SPILL: a link comes back as the link exactly as saved, with no picture, under the version the feed carries",
        !!got[1] && got[1].url === LINK_A && got[1].dataUrl === null && got[1].version === link2.photoVersion,
        JSON.stringify(got[1] || {}).slice(0, 200));
  check("PHOTO-SPILL: no photo and a subject nobody holds each answer null, null, null",
        got.slice(2).length === 2 && got.slice(2).every((x) => x.version === null && x.dataUrl === null && x.url === null),
        JSON.stringify(got.slice(2)).slice(0, 300));
  const st = await spillCall("spillAccountStatus", { subjects: [sub[ON]] });
  check("PHOTO-SPILL: the revalidation of an open session carries the same version",
        st.ok === true && ((st.people || [])[0] || {}).photoVersion === on2.photoVersion, JSON.stringify(st).slice(0, 200));

  /* 5 · the sign-in assertion carries it too */
  await signIn(ON, PH_PW);
  await api("changePassword", { current: PH_PW, next: PH_OWN });
  await signIn(ON, PH_OWN);
  const redirect = "http://localhost:8888/api/auth/callback", verifier = crypto.randomBytes(32).toString("base64url");
  const asked = await api("spillSsoAuthorize", { client: "badger-spill", redirect, state: "photospill-state-0001",
    challenge: crypto.createHash("sha256").update(verifier).digest("base64url") });
  const code = asked.formPost ? asked.formPost.fields.code : undefined;
  const traded = code ? await spillCall("spillSsoToken", { code: decodeURIComponent(code), verifier, client: "badger-spill", redirect }) : null;
  check("PHOTO-SPILL: the signed sign-in assertion carries the member's photo version",
        !!traded && traded.ok === true && traded.assertion.photoVersion === on2.photoVersion, JSON.stringify(traded || asked).slice(0, 200));

  /* 6 · a replaced photo moves the version; a removed one empties it */
  const f3a = await feedAll(null);
  await signIn(ON, PH_OWN); await api("setPhoto", { dataUrl: PIC_B });
  const f3 = await feedAll(f3a.cursor), on3 = inFeed(f3, ON);
  check("PHOTO-SPILL: a replaced photo brings the member back with a different version",
        !!on3 && VERSION.test(String(on3.photoVersion)) && on3.photoVersion !== on2.photoVersion, JSON.stringify(on3).slice(0, 200));
  const p3 = await photoOf([sub[ON]]);
  check("PHOTO-SPILL: …and the photo request hands over the new picture", ((p3.photos || [])[0] || {}).dataUrl === PIC_B);
  await signIn(ON, PH_OWN); await api("removePhoto");
  const f4 = await feedAll(f3.cursor), on4 = inFeed(f4, ON);
  check("PHOTO-SPILL: a removed photo brings the member back with photoVersion null", !!on4 && on4.photoVersion === null,
        JSON.stringify(on4).slice(0, 200));
  const p4 = (((await photoOf([sub[ON]])).photos) || [])[0] || {};
  check("PHOTO-SPILL: …and the photo request answers null, null", p4.version === null && p4.dataUrl === null, JSON.stringify(p4));

  /* 6b · a changed link moves the version; a removed one empties it */
  await signIn(LINK, PH_PW); await api("setPhoto", { dataUrl: LINK_B });
  const f4b = await feedAll(f4.cursor), link4 = inFeed(f4b, LINK);
  check("PHOTO-SPILL: a changed link brings the member back with a different version",
        !!link4 && VERSION.test(String(link4.photoVersion)) && link4.photoVersion !== link2.photoVersion, JSON.stringify(link4).slice(0, 200));
  const p4b = (((await photoOf([sub[LINK]])).photos) || [])[0] || {};
  check("PHOTO-SPILL: …and the photo request hands over the new link under it",
        p4b.url === LINK_B && p4b.version === link4.photoVersion && p4b.dataUrl === null, JSON.stringify(p4b).slice(0, 200));
  await signIn(LINK, PH_PW); await api("removePhoto");
  const f4c = await feedAll(f4b.cursor), link5 = inFeed(f4c, LINK);
  const p4c = (((await photoOf([sub[LINK]])).photos) || [])[0] || {};
  check("PHOTO-SPILL: a removed link brings the member back with photoVersion null, and the photo request answers null, null, null",
        !!link5 && link5.photoVersion === null && p4c.version === null && p4c.url === null && p4c.dataUrl === null,
        JSON.stringify({ link5, p4c }).slice(0, 300));

  /* 7 · a switched-off account, and one taken off Badger SPILL, are nobody's business */
  await signIn(SUPER, SUPER_PW);
  const off = await api("adminSetActive", { username: OFF, active: false });
  const left = await api("adminImportPeople", { csv: `Email,Name,Permission,SPILL role\n${OUT},Out Fictional,member,None\n`,
                                                apply: true, spillMode: "replace" });
  check("PHOTO-SPILL: one member is switched off and one is taken off Badger SPILL", off.ok === true && left.ok === true,
        JSON.stringify({ off, left }).slice(0, 200));
  const p5 = (await photoOf([sub[OFF], sub[OUT]])).photos || [];
  check("PHOTO-SPILL: neither one's uploaded photo is handed over",
        p5.length === 2 && p5.every((x) => x.version === null && x.dataUrl === null && x.url === null),
        JSON.stringify(p5).slice(0, 200));
  const f5 = await feedAll(f4c.cursor), off5 = inFeed(f5, OFF), out5 = inFeed(f5, OUT);
  check("PHOTO-SPILL: …and the feed tells Badger SPILL their version is gone, so it deletes its copy",
        !!off5 && off5.active === false && off5.photoVersion === null && !!out5 && out5.removedFromSpill === true && out5.photoVersion === null,
        JSON.stringify({ off5, out5 }).slice(0, 300));

  /* 8 · the cap, and a read that writes nothing */
  const many = await photoOf(Array.from({ length: 51 }, (_, i) => `sub_photo_n${i}`));
  check("PHOTO-SPILL: at most 50 subjects are answered from one call", many.ok === true && (many.photos || []).length === 50,
        JSON.stringify(many).slice(0, 120));
  const f6a = await feedAll(null);
  await photoOf([sub[ON], sub[LINK], sub[OFF]]);
  const f6 = await feedAll(f6a.cursor);
  check("PHOTO-SPILL: asking for photos changes nobody: the feed carries nothing new after it", !f6.error && f6.people.length === 0,
        f6.error || JSON.stringify(f6.people.map((p) => p.email)).slice(0, 200));
}

/* ==================================================================================
   SPILL-PHOTO-UPLOAD — A PHOTO A SPILL MEMBER UPLOADED ON BADGER SPILL BECOMES THEIR PHOTO HERE
   (the exchange item SPILL-PHOTO-UPLOAD-TO-CONNECT of 17 October 2026; contract §14, "The other way")

   spillSetProfilePhoto takes at most ten { ref, sub, dataUrl } and answers one { ref, outcome, photoVersion } each, in
   order. `saved` replaces whatever photo the member had, an upload or a link, and its version is the one the feed,
   the revalidation and spillProfilePhoto then carry. `refused` is a picture this site would not keep (a link, an SVG,
   anything past PHOTO_MAX_CHARS); `notOurs` is a subject that is not an active account holding a SPILL label. Neither
   writes anything. A save is one Change History row by Badger SPILL, with no picture in it. Signed like every SPILL
   action. Every account and picture here is fictional — the pictures are not even pictures.
   ================================================================================== */
{
  const UP_PW = "local-spillphotoup-1";
  const UP = "pu-up@wisc.edu", UPLINK = "pu-link@wisc.edu", UPOFF = "pu-off@wisc.edu", UPOUT = "pu-out@wisc.edu";
  for (const [u, n] of [[UP, "Up Fictional"], [UPLINK, "Uplink Fictional"], [UPOFF, "Upoff Fictional"], [UPOUT, "Upout Fictional"]]) {
    await makeAccount({ username: u, name: n, password: UP_PW, spillRole: "Student Supporter" });
  }
  const feedAll = async (since) => {
    const people = []; let cursor = since;
    for (let i = 0; i < 40; i++) {
      const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
      if (!page || page.ok !== true) return { error: JSON.stringify(page).slice(0, 200), people, cursor };
      people.push(...(page.people || [])); cursor = page.cursor;
      if (!page.more) break;
    }
    return { people, cursor };
  };
  const inFeed = (f, who) => f.people.filter((p) => p.email === who).pop() || null;
  const setOn = async (photos) => spillCall("spillSetProfilePhoto", { photos });
  const photoOf = async (subs) => (((await spillCall("spillProfilePhoto", { subs })).photos) || []);
  const outs = (r) => JSON.stringify(((r && r.results) || []).map((x) => `${x.ref}:${x.outcome}`));
  const VERSION = /^p1-[0-9a-f]{32}$/;
  const PNG = "data:image/png;base64," + "iVBO".repeat(120), WEBP = "data:image/webp;base64," + "UklG".repeat(120),
        JPEG = "data:image/jpeg;base64," + "/9j/".repeat(120);
  const SVG = "data:image/svg+xml;base64," + "PHN2".repeat(120), HUGE = "data:image/jpeg;base64," + "A".repeat(24001);
  const LINK_UP = `https://lh3.googleusercontent.com/d/${Buffer.from(UPLINK).toString("hex").slice(0, 28)}=w400`;

  /* 0 · one member already has a link; one is switched off; one is taken off Badger SPILL */
  await signIn(UPLINK, UP_PW);
  const linked = await api("setPhoto", { dataUrl: LINK_UP });
  const f0 = await feedAll(null);
  const sub = {};
  for (const u of [UP, UPLINK, UPOFF, UPOUT]) sub[u] = (inFeed(f0, u) || {}).sub;
  await signIn(SUPER, SUPER_PW);
  const off = await api("adminSetActive", { username: UPOFF, active: false });
  const left = await api("adminImportPeople", { csv: `Email,Name,Permission,SPILL role\n${UPOUT},Upout Fictional,member,None\n`,
                                                apply: true, spillMode: "replace" });
  check("SPILL-PHOTO-UPLOAD: four members reach Badger SPILL's feed; one sets a link, one is switched off, one is taken off SPILL",
        !f0.error && linked.ok === true && off.ok === true && left.ok === true && [UP, UPLINK, UPOFF, UPOUT].every((u) => !!sub[u]),
        f0.error || JSON.stringify({ linked, off, left }).slice(0, 300));
  const f1 = await feedAll(null);

  /* 1 · the lock, and an empty call */
  forget();
  const noSuch = await api("spillNoSuchActionAtAll", {});
  const unsigned = await api("spillSetProfilePhoto", { photos: [{ ref: "x", sub: sub[UP], dataUrl: PNG }] });
  const wrongKey = await spillCall("spillSetProfilePhoto", { photos: [{ ref: "x", sub: sub[UP], dataUrl: PNG }] }, "w".repeat(48));
  check("SPILL-PHOTO-UPLOAD: an unsigned upload, or one signed with the wrong key, is answered like an action that does not exist",
        unsigned.ok === false && JSON.stringify(unsigned) === JSON.stringify(noSuch) && JSON.stringify(wrongKey) === JSON.stringify(noSuch),
        JSON.stringify({ unsigned, wrongKey }).slice(0, 200));
  const none = await setOn([]), notList = await spillCall("spillSetProfilePhoto", { photos: "not a list" });
  check("SPILL-PHOTO-UPLOAD: no photos, or photos that are not a list, answer results: []",
        none.ok === true && JSON.stringify(none.results) === "[]" && notList.ok === true && JSON.stringify(notList.results) === "[]",
        JSON.stringify({ none, notList }).slice(0, 200));
  const fU = await feedAll(f1.cursor);
  check("SPILL-PHOTO-UPLOAD: …and the locked and empty calls changed nobody", !fU.error && fU.people.length === 0,
        fU.error || JSON.stringify(fU.people.map((p) => p.email)).slice(0, 200));

  /* 2 · what is refused, and whose photo is not ours to set, writes nothing */
  const r1 = await setOn([
    { ref: "link", sub: sub[UP], dataUrl: "https://lh3.googleusercontent.com/d/abcdefabcdef=w400" },
    { ref: "svg", sub: sub[UP], dataUrl: SVG },
    { ref: "huge", sub: sub[UP], dataUrl: HUGE },
    { ref: "nothing", sub: sub[UP] },
    { ref: "nobody", sub: "sub_photoup_nobody", dataUrl: PNG },
    { ref: "off", sub: sub[UPOFF], dataUrl: PNG },
    { ref: "out", sub: sub[UPOUT], dataUrl: PNG },
    { ref: "blank", sub: "", dataUrl: PNG },
  ]);
  check("SPILL-PHOTO-UPLOAD: a link, an SVG, an oversize picture and a missing one are refused; a subject nobody holds, a switched-off account and one taken off SPILL are notOurs",
        r1.ok === true && outs(r1) === JSON.stringify(["link:refused", "svg:refused", "huge:refused", "nothing:refused", "nobody:notOurs",
          "off:notOurs", "out:notOurs", "blank:notOurs"]) && r1.results.every((x) => x.photoVersion === null),
        JSON.stringify(r1).slice(0, 400));
  const f2 = await feedAll(f1.cursor);
  const [pUp2, pLink2] = await photoOf([sub[UP], sub[UPLINK]]);
  check("SPILL-PHOTO-UPLOAD: …and nothing was written: the feed carries nobody new, the member still has no photo, the link still stands",
        !f2.error && f2.people.length === 0 && !!pUp2 && pUp2.version === null && !!pLink2 && pLink2.url === LINK_UP,
        f2.error || JSON.stringify({ people: f2.people.map((p) => p.email), pUp2, pLink2 }).slice(0, 300));

  /* 3 · a PNG is saved, under the version every other answer then carries */
  const r2 = await setOn([{ ref: "up-png", sub: sub[UP], dataUrl: PNG }]);
  const v2 = ((r2.results || [])[0] || {}).photoVersion;
  check("SPILL-PHOTO-UPLOAD: an uploaded PNG is saved, with a photo version", outs(r2) === JSON.stringify(["up-png:saved"]) && VERSION.test(String(v2)),
        JSON.stringify(r2).slice(0, 200));
  const [pUp3] = await photoOf([sub[UP]]);
  check("SPILL-PHOTO-UPLOAD: …the photo request hands back exactly that picture under that version",
        !!pUp3 && pUp3.dataUrl === PNG && pUp3.version === v2 && pUp3.url === null, JSON.stringify(pUp3 || {}).slice(0, 120));
  const f3 = await feedAll(f2.cursor), up3 = inFeed(f3, UP);
  const st = await spillCall("spillAccountStatus", { subjects: [sub[UP]] });
  check("SPILL-PHOTO-UPLOAD: …the feed brings the member back under it, and the revalidation carries it",
        !f3.error && !!up3 && up3.photoVersion === v2 && st.ok === true && ((st.people || [])[0] || {}).photoVersion === v2,
        f3.error || JSON.stringify({ up3, st }).slice(0, 300));

  /* 4 · a WebP replaces it, and a JPEG replaces a link; the same picture twice is the same version */
  const r3 = await setOn([{ ref: "up-webp", sub: sub[UP], dataUrl: WEBP }, { ref: "link-jpeg", sub: sub[UPLINK], dataUrl: JPEG },
                          { ref: "link-jpeg-again", sub: sub[UPLINK], dataUrl: JPEG }]);
  const [vW, vJ, vJ2] = (r3.results || []).map((x) => x.photoVersion);
  check("SPILL-PHOTO-UPLOAD: a WebP replaces an upload and a JPEG replaces a link, each saved under a new version",
        outs(r3) === JSON.stringify(["up-webp:saved", "link-jpeg:saved", "link-jpeg-again:saved"]) && VERSION.test(String(vW)) &&
          vW !== v2 && VERSION.test(String(vJ)) && vJ === vJ2, JSON.stringify(r3).slice(0, 300));
  const [pUp4, pLink4] = await photoOf([sub[UP], sub[UPLINK]]);
  check("SPILL-PHOTO-UPLOAD: …the link is gone: the photo request now hands over the picture, with no link",
        !!pUp4 && pUp4.dataUrl === WEBP && pUp4.version === vW && !!pLink4 && pLink4.dataUrl === JPEG && pLink4.url === null && pLink4.version === vJ,
        JSON.stringify({ pUp4, pLink4 }).slice(0, 300));

  /* 5 · the cap */
  const many = await setOn(Array.from({ length: 11 }, (_, i) => ({ ref: `n${i}`, sub: `sub_photoup_n${i}`, dataUrl: PNG })));
  check("SPILL-PHOTO-UPLOAD: at most ten photos are answered from one call", many.ok === true && (many.results || []).length === 10 &&
        many.results.every((x) => x.outcome === "notOurs"), JSON.stringify(many).slice(0, 160));

  /* 6 · Change History: one row per save, by Badger SPILL, and no picture in any of them */
  await signIn(SUPER, SUPER_PW);
  const hist = await api("adminEdits", { what: "spillSetProfilePhoto", limit: 50 });
  const rows = ((hist && hist.edits) || []).filter((e) => [UP, UPLINK].includes(e.target));
  check("SPILL-PHOTO-UPLOAD: Change History has the four saves, by Badger SPILL, labelled as a photo from it, with no picture in them",
        rows.length === 4 && rows.filter((e) => e.target === UP).length === 2 &&
          rows.every((e) => e.actor_name === "Badger SPILL" && e.tier === "system" && e.label === "A profile photo from Badger SPILL") &&
          !/base64|data:image/.test(JSON.stringify(rows)), JSON.stringify(rows).slice(0, 400));
}

/* ==================================================================================
   SPILL-RESOURCE-AVAILABILITY — EVERY RESOURCE BADGER SPILL IS SENT SAYS WHEN IT IS AVAILABLE
   (the exchange item SPILL-RESOURCE-AVAILABILITY of 19 October 2026, for the Availability filter on SPILL's public
   Resources page)

   spillResourceExport carries `availability` on every resource: the library's own codes as they stand (24_7, weekdays,
   evenings, weekends, …), [] when a resource has none. Two fictional resources go into the library by the resources
   file, one with codes and one without, are approved for one call, and the approval list is put back after.
   ================================================================================== */
{
  await signIn(SUPER, SUPER_PW);
  const added = await api("adminImportResources", { apply: true,
    csv: "id,name,avail\nsra-probe-codes,Availability Probe With Codes,24_7;weekends\nsra-probe-none,Availability Probe Without,\n" });
  const before = await api("adminSpillPublication", {});
  const prevIds = ((before && before.publication) || {}).approvedIds || [];
  const saved = await api("adminSaveSpillPublication", { expectedVersion: ((before && before.publication) || {}).version,
                                                          approvedIds: [...prevIds, "sra-probe-codes", "sra-probe-none"] });
  const ex = await spillCall("spillResourceExport", {});
  const res = (ex && ex.resources) || [];
  const byId = (id) => res.find((r) => r.id === id) || null;
  check("SPILL-RESOURCE-AVAILABILITY: two resources go into the library and are approved for Badger SPILL",
        added.ok === true && saved.ok === true && ex.ok === true && !!byId("sra-probe-codes") && !!byId("sra-probe-none"),
        JSON.stringify({ added, saved: saved.ok, ex: ex.ok, ids: res.map((r) => r.id) }).slice(0, 300));
  check("SPILL-RESOURCE-AVAILABILITY: a resource's availability codes reach Badger SPILL as they stand, and one with none says []",
        JSON.stringify((byId("sra-probe-codes") || {}).availability) === JSON.stringify(["24_7", "weekends"]) &&
          JSON.stringify((byId("sra-probe-none") || {}).availability) === "[]" &&
          res.every((r) => Array.isArray(r.availability) && r.availability.every((c) => typeof c === "string")),
        JSON.stringify(res.map((r) => [r.id, r.availability])).slice(0, 300));
  const back = await api("adminSaveSpillPublication", { expectedVersion: ((saved && saved.publication) || {}).version, approvedIds: prevIds });
  check("SPILL-RESOURCE-AVAILABILITY: …and the approval list it had is put back", back.ok === true &&
        JSON.stringify(((back.publication) || {}).approvedIds) === JSON.stringify(prevIds), JSON.stringify(back).slice(0, 200));
}

/* ==================================================================================
   SPILL-AI-POLICY-SHAPE — AN AGREEMENT TO THE BADGER SPILL AI POLICY, MADE ON EITHER SITE, REACHES BADGER SPILL
   (his answer of 16 October 2026, "Either site clears both"; contract §12, "The other way: an agreement made on Connect")

   Every Person Badger SPILL is sent carries `spillAiPolicy`: the member's newest agreement to the version of
   `spill-ai-use` current here, made here or on Badger SPILL, as exactly { version, sha256, acceptedAt }, or null.
   Agreeing on this site brings the member back through the feed; agreeing to another document does not. The field
   agrees with this site's own requirement: a correction a director marks as not material keeps the agreement, sent
   with the corrected hash, and a new version makes it null for everyone until they agree again. Runs last, because it
   mints new versions of the policy. Every account here is fictional.
   ================================================================================== */
{
  const AP_PW = "local-aipolicy-1", AP_OWN = "local-aipolicy-own-1";
  const HERE_U = "ap-here@wisc.edu", THERE_U = "ap-there@wisc.edu", NOT_U = "ap-not@wisc.edu";
  for (const [u, n] of [[HERE_U, "Here Fictional"], [THERE_U, "There Fictional"], [NOT_U, "Not Fictional"]]) {
    await makeAccount({ username: u, name: n, password: AP_PW, spillRole: "Student Supporter" });
  }
  /* Each signs in once BEFORE the first read of the feed, so the privacy notice they agree to on the way in is behind
     the cursor and only what each step does comes after it. */
  for (const u of [HERE_U, THERE_U, NOT_U]) await signIn(u, AP_PW);
  const feedAll = async (since) => {
    const people = []; let cursor = since;
    for (let i = 0; i < 40; i++) {
      const page = await spillCall("spillAccountFeed", { since: cursor, limit: 500 });
      if (!page || page.ok !== true) return { error: JSON.stringify(page).slice(0, 200), people, cursor };
      people.push(...(page.people || [])); cursor = page.cursor;
      if (!page.more) break;
    }
    return { people, cursor };
  };
  const inFeed = (f, who) => f.people.filter((p) => p.email === who).pop() || null;
  /* The shape SPILL's own test holds Connect to (test/intranet/patched-intranet.test.mjs, aiPolicyShape), written out
     here from the contract rather than imported from either side: exactly three keys, a 64-hex hash, an ISO time. */
  const shaped = (v) => !!v && JSON.stringify(Object.keys(v).sort()) === JSON.stringify(["acceptedAt", "sha256", "version"]) &&
    typeof v.version === "string" && /^[0-9a-f]{64}$/.test(v.sha256) && new Date(v.acceptedAt).toISOString() === v.acceptedAt;
  const statusOf = async (subs) => ((await spillCall("spillAccountStatus", { subjects: subs })).people) || [];
  const stateOf = async (u, pw) => { await signIn(u, pw); return api("noticeState", { docId: "spill-ai-use" }); };
  await signIn(SUPER, SUPER_PW);
  const versions = await api("adminNoticeVersions", { docId: "spill-ai-use" });
  const cur = ((versions && versions.rows) || []).find((r) => r.version === versions.current) || {};

  /* 1 · before anybody agrees, the field is there and empty */
  const f1 = await feedAll(null);
  const sub = {};
  for (const u of [HERE_U, THERE_U, NOT_U]) sub[u] = (inFeed(f1, u) || {}).sub;
  check("SPILL-AI-POLICY-SHAPE: all three members reach Badger SPILL's feed, each with spillAiPolicy null",
        !f1.error && !!cur.version && [HERE_U, THERE_U, NOT_U].every((u) => sub[u] && "spillAiPolicy" in inFeed(f1, u) && inFeed(f1, u).spillAiPolicy === null),
        f1.error || JSON.stringify({ cur, here: inFeed(f1, HERE_U) }).slice(0, 300));

  /* 2 · an agreement made here brings the member back with it; one to another document does not */
  await signIn(HERE_U, AP_PW);
  const agreed = await api("acceptNotice", { docId: "spill-ai-use" });
  await signIn(NOT_U, AP_PW);
  const other = await api("acceptNotice", { docId: "ai-use" });
  check("SPILL-AI-POLICY-SHAPE: one member agrees to the Badger SPILL AI Policy here, another to the AI Use Policy",
        agreed.ok === true && other.ok === true, JSON.stringify({ agreed, other }).slice(0, 200));
  const f2 = await feedAll(f1.cursor), here2 = inFeed(f2, HERE_U);
  const v2 = (here2 || {}).spillAiPolicy;
  check("SPILL-AI-POLICY-SHAPE: agreeing here brings the member back through the feed, carrying exactly version, hash and time",
        !f2.error && shaped(v2), f2.error || JSON.stringify(here2).slice(0, 300));
  check("SPILL-AI-POLICY-SHAPE: …the current version and hash, at the moment they agreed",
        !!v2 && v2.version === cur.version && v2.sha256 === cur.sha256 && v2.acceptedAt === agreed.acceptedAt,
        JSON.stringify({ v2, cur, at: agreed.acceptedAt }).slice(0, 300));
  check("SPILL-AI-POLICY-SHAPE: agreeing to another document does not bring a member back", !inFeed(f2, NOT_U) && !inFeed(f2, THERE_U),
        JSON.stringify(f2.people.map((p) => p.email)));

  /* 3 · an agreement made on Badger SPILL is sent too, at the time it was made there */
  const AT = new Date(Math.floor(Date.now() / 1000) * 1000 - 7200 * 1000).toISOString();
  const there = await spillCall("spillPolicyAcceptance", { acceptances: [
    { ref: "there", sub: sub[THERE_U], docId: "spill-ai-use", version: cur.version, sha256: cur.sha256, acceptedAt: AT }] });
  const st = await statusOf([sub[HERE_U], sub[THERE_U], sub[NOT_U], "sub_aipolicy_nobody"]);
  check("SPILL-AI-POLICY-SHAPE: an agreement Badger SPILL sent is in the member's status, at the time they agreed there",
        ((there.results || [])[0] || {}).outcome === "recorded" && shaped((st[1] || {}).spillAiPolicy) &&
        st[1].spillAiPolicy.acceptedAt === AT && st[1].spillAiPolicy.sha256 === cur.sha256,
        JSON.stringify({ there, st1: st[1] }).slice(0, 300));
  check("SPILL-AI-POLICY-SHAPE: the status carries the same agreement the feed did, and null for no agreement and for nobody",
        st.length === 4 && JSON.stringify((st[0] || {}).spillAiPolicy) === JSON.stringify(v2) &&
        (st[2] || {}).spillAiPolicy === null && (st[3] || {}).gone === true && "spillAiPolicy" in (st[3] || {}) && st[3].spillAiPolicy === null,
        JSON.stringify(st).slice(0, 400));

  /* 4 · the signed sign-in assertion carries it */
  await signIn(HERE_U, AP_PW);
  await api("changePassword", { current: AP_PW, next: AP_OWN });
  await signIn(HERE_U, AP_OWN);
  const redirect = "http://localhost:8888/api/auth/callback", verifier = crypto.randomBytes(32).toString("base64url");
  const asked = await api("spillSsoAuthorize", { client: "badger-spill", redirect, state: "aipolicy-state-00001",
    challenge: crypto.createHash("sha256").update(verifier).digest("base64url") });
  const code = asked.formPost ? asked.formPost.fields.code : undefined;
  const traded = code ? await spillCall("spillSsoToken", { code: decodeURIComponent(code), verifier, client: "badger-spill", redirect }) : null;
  check("SPILL-AI-POLICY-SHAPE: the signed sign-in assertion carries the member's agreement",
        !!traded && traded.ok === true && shaped(traded.assertion.spillAiPolicy) &&
        JSON.stringify(traded.assertion.spillAiPolicy) === JSON.stringify(v2),
        JSON.stringify(traded || asked).slice(0, 300));

  /* 5 · a correction marked as not material: still agreed here, so still agreed there, under the corrected hash */
  await signIn(SUPER, SUPER_PW);
  const words = await api("adminNoticeVersion", { docId: "spill-ai-use", sha256: cur.sha256 });
  const fixDoc = JSON.parse(String(words.body || "{}"));
  if (Array.isArray(fixDoc.sections) && fixDoc.sections[0]) fixDoc.sections[0].h = String(fixDoc.sections[0].h || "") + " (corrected)";
  const fixed = await api("adminSaveNotice", { docId: "spill-ai-use", body: JSON.stringify(fixDoc),
                                               baseSha256: cur.sha256, note: "suite_safety: ordinary correction" });
  const hereFix = await stateOf(HERE_U, AP_OWN);
  const st5 = await statusOf([sub[HERE_U]]);
  const v5 = (st5[0] || {}).spillAiPolicy;
  check("SPILL-AI-POLICY-SHAPE: after a correction that is not material, this site still counts the member as agreed",
        fixed.ok === true && fixed.version === cur.version && /^[0-9a-f]{64}$/.test(fixed.sha256 || "") && fixed.sha256 !== cur.sha256 &&
        hereFix.outstanding === false, JSON.stringify({ fixed: { ok: fixed.ok, error: fixed.error, version: fixed.version, sha256: fixed.sha256 }, hereFix }).slice(0, 300));
  check("SPILL-AI-POLICY-SHAPE: …and so does what Badger SPILL is sent: the same version, the corrected hash, the time they agreed",
        shaped(v5) && v5.version === cur.version && v5.sha256 === fixed.sha256 && v5.acceptedAt === (v2 || {}).acceptedAt,
        JSON.stringify({ v5, fixed: fixed.sha256 }).slice(0, 300));

  /* 6 · a new version: nobody holds an agreement to it until they agree again */
  await signIn(SUPER, SUPER_PW);
  const newDoc = JSON.parse(String(fixed.body || "{}"));
  if (Array.isArray(newDoc.sections) && newDoc.sections[0]) newDoc.sections[0].html = "<p>materially different</p>";
  const minted = await api("adminPublishNoticeVersion", { docId: "spill-ai-use", body: JSON.stringify(newDoc),
                                                baseSha256: fixed.sha256, note: "suite_safety: new version" });
  const st6 = await statusOf([sub[HERE_U], sub[THERE_U]]);
  check("SPILL-AI-POLICY-SHAPE: once a new version is published, both members' field is null",
        minted.ok === true && minted.version !== cur.version && st6.length === 2 && st6.every((p) => p.spillAiPolicy === null),
        JSON.stringify({ minted: { ok: minted.ok, error: minted.error, version: minted.version }, st6 }).slice(0, 300));
  const hereNew = await stateOf(HERE_U, AP_OWN);
  check("SPILL-AI-POLICY-SHAPE: …which is what this site's own requirement says too", hereNew.outstanding === true,
        JSON.stringify(hereNew).slice(0, 200));
  const f7a = await feedAll(null);
  await signIn(HERE_U, AP_OWN);
  const again = await api("acceptNotice", { docId: "spill-ai-use" });
  const f7 = await feedAll(f7a.cursor), here7 = inFeed(f7, HERE_U);
  check("SPILL-AI-POLICY-SHAPE: agreeing to the new version brings the member back with it",
        again.ok === true && !!here7 && shaped(here7.spillAiPolicy) && here7.spillAiPolicy.version === minted.version &&
        here7.spillAiPolicy.sha256 === minted.sha256 && here7.spillAiPolicy.acceptedAt === again.acceptedAt,
        JSON.stringify({ again, here7 }).slice(0, 300));
}

/* ==================================================================================
   AUDIT-2 · two saves to one person both keep, and an unrelated save never writes Active

   Every pair below is a real overlap. Both requests carry one `_rigOverlap` key: the server holds each after its read
   until both have read, then lets the turn-1 request write before the turn-2 request (rigOverlap in
   netlify/actions/people.mjs, which acts only on the local database). Each pair runs in both orders, and every result
   is read back from the stored row (adminPerson) and from People (directory) where People shows it. The sequential
   assertions at the end hold the replies and rows a save gives when nothing overlaps it.
   ================================================================================== */
{
  const A2 = "alpha-audit2@example.org";
  await makeAccount({ username: A2, name: "Alpha Example", password: "local-audit2-1" });
  await signIn(SUPER, SUPER_PW);
  let pairs = 0;
  const overlap = (first, second) => {
    const key = `audit2-${++pairs}`;
    return Promise.all([
      api(first[0], { ...first[1], _rigOverlap: { key, turn: 1 } }),
      api(second[0], { ...second[1], _rigOverlap: { key, turn: 2 } }),
    ]);
  };
  const save = (fields) => ["adminSavePerson", { username: A2, fields }];
  const setActive = (active) => ["adminSetActive", { username: A2, active }];
  const setGrants = (grants) => ["adminSetGrants", { username: A2, grants }];
  const read = async () => {
    const r = await api("adminPerson", { username: A2 });
    const person = (r && r.person) || {};
    return { person, prof: person.profile || {}, grants: (r && r.grants) || [] };
  };
  const listed = async () => (((await api("directory")).people) || []).find((x) => x.email === A2) || null;
  const show = (o) => JSON.stringify(o).slice(0, 400);
  const conflict = typeof PEOPLE.msgSaveConflict === "function" ? PEOPLE.msgSaveConflict() : null;

  /* Accept 1 · different fields of one person, both orders */
  const [t1, t2] = await overlap(save({ memberType: "Staff" }), save({ internalTitle: "Overlap Title One" }));
  let st = await read(), pp = await listed();
  check("AUDIT-2: two overlapping saves to different fields both keep — the Member type save writes first",
        t1.ok === true && t2.ok === true && st.prof.memberType === "Staff" && st.prof.internalTitle === "Overlap Title One" &&
          !!pp && pp.memberType === "Staff" && pp.title === "Overlap Title One",
        show({ t1, t2, prof: st.prof, pp }));
  const [t3, t4] = await overlap(save({ internalTitle: "Overlap Title Two" }), save({ memberType: "Volunteer" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: …and the other way round — the title save writes first, and both keep",
        t3.ok === true && t4.ok === true && st.prof.memberType === "Volunteer" && st.prof.internalTitle === "Overlap Title Two" &&
          !!pp && pp.memberType === "Volunteer" && pp.title === "Overlap Title Two",
        show({ t3, t4, prof: st.prof, pp }));

  /* Accept 2 · Suspend Account overlapping a title save, both orders; reactivated between, one request at a time */
  const [s1, s2] = await overlap(setActive(false), save({ internalTitle: "Suspended Title One" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: Suspend Account writes first and a title save overlaps it — still suspended, off People, and the title keeps",
        s1.ok === true && s2.ok === true && st.person.active === false && st.prof.internalTitle === "Suspended Title One" && pp === null,
        show({ s1, s2, active: st.person.active, title: st.prof.internalTitle, listed: !!pp }));
  await api(...setActive(true));
  const [s3, s4] = await overlap(save({ internalTitle: "Suspended Title Two" }), setActive(false));
  st = await read(); pp = await listed();
  check("AUDIT-2: …and the other way round — the title save writes first, the account ends suspended and the title keeps",
        s3.ok === true && s4.ok === true && st.person.active === false && st.prof.internalTitle === "Suspended Title Two" && pp === null,
        show({ s3, s4, active: st.person.active, title: st.prof.internalTitle, listed: !!pp }));
  await api(...setActive(true));

  /* Accept 3 · the same field, both orders: the turn-1 value is stored and the turn-2 editor is told, in the server's
     own sentence. The second order's refused save also carried another field, which must not be half-applied. */
  const [c1, c2] = await overlap(save({ internalTitle: "Editor Alpha Title" }), save({ internalTitle: "Editor Bravo Title" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: two overlapping saves to one field — the first keeps, the second is refused with the conflict sentence",
        !!conflict && c1.ok === true && c2.ok === false && c2.error === conflict &&
          st.prof.internalTitle === "Editor Alpha Title" && !!pp && pp.title === "Editor Alpha Title",
        show({ c1, c2, conflict, title: st.prof.internalTitle, pp: pp && pp.title }));
  const [c3, c4] = await overlap(save({ internalTitle: "Editor Bravo Title Again" }),
                                 save({ internalTitle: "Editor Alpha Title Again", status: "Hold" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: …and the other way round — Bravo keeps, Alpha is refused, and nothing of Alpha's save is written",
        !!conflict && c3.ok === true && c4.ok === false && c4.error === conflict &&
          st.prof.internalTitle === "Editor Bravo Title Again" && !("status" in st.prof) && !!pp && pp.title === "Editor Bravo Title Again",
        show({ c3, c4, title: st.prof.internalTitle, status: st.prof.status, pp: pp && pp.title }));
  const c5 = await api(...save({ internalTitle: "Editor Alpha Title Again", status: "Hold" }));
  st = await read();
  check("AUDIT-2: …and the refused editor's Save, pressed again with what they typed, keeps",
        c5.ok === true && st.prof.internalTitle === "Editor Alpha Title Again" && st.prof.status === "Hold",
        show({ c5, prof: st.prof }));

  /* Accept 4 · a grant edit overlapping a profile save, both orders */
  const [g1, g2] = await overlap(setGrants(["events"]), save({ internalTitle: "Grant Title One" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: a grant edit writes first and a title save overlaps it — both keep",
        g1.ok === true && g2.ok === true && JSON.stringify(st.grants) === '["events"]' &&
          JSON.stringify(st.prof.grants) === '["events"]' && st.prof.internalTitle === "Grant Title One" &&
          !!pp && pp.title === "Grant Title One",
        show({ g1, g2, grants: st.grants, prof: st.prof, pp: pp && pp.title }));
  const [g3, g4] = await overlap(save({ internalTitle: "Grant Title Two" }), setGrants(["events", "links"]));
  st = await read(); pp = await listed();
  check("AUDIT-2: …and the other way round — the title save writes first, and both keep",
        g3.ok === true && g4.ok === true && JSON.stringify(st.grants) === '["events","links"]' &&
          JSON.stringify(st.prof.grants) === '["events","links"]' && st.prof.internalTitle === "Grant Title Two" &&
          !!pp && pp.title === "Grant Title Two",
        show({ g3, g4, grants: st.grants, prof: st.prof, pp: pp && pp.title }));

  /* Accept 5 · a sequential save behaves as it did: the same replies and the same stored rows, one request at a time */
  const shape = (r) => JSON.stringify({ ok: r.ok, changed: r.changed, tidied: r.tidied, ignored: r.ignored, note: r.note, error: r.error });
  const q1 = await api(...save({ internalTitle: "Sequential Title" }));
  st = await read(); pp = await listed();
  check("AUDIT-2: a sequential save behaves as it did — one field saved, named, stored and on People, its neighbours untouched",
        shape(q1) === shape({ ok: true, changed: ["Internal title"], tidied: [], ignored: [] }) &&
          st.prof.internalTitle === "Sequential Title" && st.prof.memberType === "Volunteer" && st.prof.status === "Hold" &&
          JSON.stringify(st.prof.grants) === '["events","links"]' && st.person.active === true && !!pp && pp.title === "Sequential Title",
        show({ q1, prof: st.prof, active: st.person.active }));
  const q2 = await api(...save({ internalTitle: "Sequential Title" }));
  check("AUDIT-2: a sequential save behaves as it did — the same value again is Nothing to change",
        shape(q2) === shape({ ok: true, changed: [], tidied: [], ignored: [], note: "Nothing to change." }), show(q2));
  const q3 = await api(...save({ phone: "6085550134", name: "Alpha Renamed" }));
  st = await read();
  check("AUDIT-2: a sequential save behaves as it did — a phone is tidied and a name is saved, both named",
        q3.ok === true && JSON.stringify(q3.changed) === '["Phone","Name"]' && q3.tidied.length === 1 &&
          st.prof.phone === "(608) 555-0134" && st.person.name === "Alpha Renamed",
        show({ q3, phone: st.prof.phone, name: st.person.name }));
  const q4 = await api(...save({ phone: "" }));
  st = await read();
  check("AUDIT-2: a sequential save behaves as it did — a field cleared on purpose leaves the stored row",
        shape(q4) === shape({ ok: true, changed: ["Phone"], tidied: [], ignored: [] }) && !("phone" in st.prof),
        show({ q4, prof: st.prof }));
  const q5 = await api(...save({ internalTitle: "Later Title A" }));
  const q6 = await api(...save({ internalTitle: "Later Title B" }));
  st = await read();
  check("AUDIT-2: a sequential save behaves as it did — two saves to one field one after the other both succeed, the later keeps",
        q5.ok === true && q6.ok === true && st.prof.internalTitle === "Later Title B", show({ q5, q6, title: st.prof.internalTitle }));
  const q7 = await api(...save({ active: false }));
  st = await read(); pp = await listed();
  const q8 = await api(...save({ active: true }));
  const st2 = await read(), pp2 = await listed();
  check("AUDIT-2: a sequential save behaves as it did — a save that asks about Active suspends and reactivates",
        shape(q7) === shape({ ok: true, changed: ["Active"], tidied: [], ignored: [] }) && st.person.active === false && pp === null &&
          shape(q8) === shape({ ok: true, changed: ["Active"], tidied: [], ignored: [] }) && st2.person.active === true && !!pp2,
        show({ q7, q8, was: st.person.active, now: st2.person.active }));
  const q9 = await api(...setGrants([]));
  const q10 = await api(...setActive(false));
  st = await read();
  const q11 = await api(...setActive(true));
  const st3 = await read();
  check("AUDIT-2: a sequential save behaves as it did — grants cleared, and Suspend and Reactivate, one at a time",
        q9.ok === true && q9.note === "Saved. They now have only what their role gives them." && !("grants" in st.prof) &&
          q10.ok === true && st.person.active === false && q11.ok === true && st3.person.active === true &&
          st3.prof.internalTitle === "Later Title B",
        show({ q9, q10, q11, grants: st.prof.grants, was: st.person.active, now: st3.person.active }));

  /* My Account's own saves overlapping an Admin title save to the same person, both orders. Two principals at once,
     so each request carries its own session cookie; the suite's cookie is put back to the super admin's after each. */
  await signIn(A2, "local-audit2-1");
  const alphaCookie = COOKIE;
  await signIn(SUPER, SUPER_PW);
  const superCookie = COOKIE;
  const overlapAs = async ([c1, [a1, b1]], [c2, [a2, b2]]) => {
    const key = `audit2-${++pairs}`;
    const out = await Promise.all([
      apiRaw(JSON.stringify({ action: a1, ...b1, _rigOverlap: { key, turn: 1 } }), { cookie: c1 }),
      apiRaw(JSON.stringify({ action: a2, ...b2, _rigOverlap: { key, turn: 2 } }), { cookie: c2 }),
    ]);
    COOKIE = superCookie;
    return out;
  };
  const b1 = await overlapAs([alphaCookie, ["saveMyBio", { bio: "Alpha bio one" }]], [superCookie, save({ internalTitle: "Bio Title One" })]);
  const sb1 = await read(), pb1 = await listed();
  const b2 = await overlapAs([superCookie, save({ internalTitle: "Bio Title Two" })], [alphaCookie, ["saveMyBio", { bio: "Alpha bio two" }]]);
  const sb2 = await read(), pb2 = await listed();
  check("AUDIT-2: a My Account bio save overlapping an Admin title save keeps both, in both orders",
        b1.every((r) => r.ok === true) && sb1.prof.bio === "Alpha bio one" && sb1.prof.internalTitle === "Bio Title One" &&
          !!pb1 && pb1.bio === "Alpha bio one" && pb1.title === "Bio Title One" &&
          b2.every((r) => r.ok === true) && sb2.prof.bio === "Alpha bio two" && sb2.prof.internalTitle === "Bio Title Two" &&
          !!pb2 && pb2.bio === "Alpha bio two" && pb2.title === "Bio Title Two",
        show({ b1, b2, one: [sb1.prof.bio, sb1.prof.internalTitle], two: [sb2.prof.bio, sb2.prof.internalTitle] }));
  const l1 = await overlapAs([alphaCookie, ["saveMyLinks", { instagram: "alpha_one" }]], [superCookie, save({ internalTitle: "Links Title One" })]);
  const sl1 = await read(), pl1 = await listed();
  const l2 = await overlapAs([superCookie, save({ internalTitle: "Links Title Two" })], [alphaCookie, ["saveMyLinks", { instagram: "alpha_two" }]]);
  const sl2 = await read(), pl2 = await listed();
  check("AUDIT-2: a My Account links save overlapping an Admin title save keeps both, in both orders",
        l1.every((r) => r.ok === true) && /alpha_one/.test(sl1.prof.instagram || "") && sl1.prof.internalTitle === "Links Title One" &&
          !!pl1 && /alpha_one/.test(pl1.instagram || "") && pl1.title === "Links Title One" &&
          l2.every((r) => r.ok === true) && /alpha_two/.test(sl2.prof.instagram || "") && sl2.prof.internalTitle === "Links Title Two" &&
          !!pl2 && /alpha_two/.test(pl2.instagram || "") && pl2.title === "Links Title Two",
        show({ l1, l2, one: [sl1.prof.instagram, sl1.prof.internalTitle], two: [sl2.prof.instagram, sl2.prof.internalTitle] }));
}

/* ==================================================================================
   AUDIT-3 · a merge keeps every record of the absorbed account, and never touches a third person's

   Bravo is merged into Alpha. Before the merge each holds a goal with an update, points and coins, a badge, an answer
   in each quiz and two quiz shop purchases; Bravo has given one of its purchases to Charlie, a third member, and holds
   an alias and a live session. Every record is made through the site and read back through it after the merge: as
   the kept account, as Charlie and as a super admin. A repeated answer is how the quiz says it already holds an
   answer, so it is asked again, as Alpha, with the id Bravo answered under. Echo and Foxtrot both entered one
   challenge, which a merge cannot settle: that merge is refused, and both accounts are read back unchanged.
   ================================================================================== */
{
  const ALPHA = "alpha-audit3@example.org", BRAVO = "bravo-audit3@example.org", CHARLIE = "charlie-audit3@example.org";
  const DELTA = "delta-audit3@example.org", ECHO = "echo-audit3@example.org", FOXTROT = "foxtrot-audit3@example.org";
  const BRAVO_ALIAS = "bravo-old-audit3@example.org";
  const PW3 = { [ALPHA]: "local-audit3-a", [BRAVO]: "local-audit3-b", [CHARLIE]: "local-audit3-c",
                [DELTA]: "local-audit3-d", [ECHO]: "local-audit3-e", [FOXTROT]: "local-audit3-f" };
  const NAMES = { [ALPHA]: "Alpha Example", [BRAVO]: "Bravo Example", [CHARLIE]: "Charlie Example",
                  [DELTA]: "Delta Example", [ECHO]: "Echo Example", [FOXTROT]: "Foxtrot Example" };
  const show = (o) => JSON.stringify(o).slice(0, 400);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const holdsRow = (list, row) => (list || []).some((x) => same(x, row));
  const flatGoals = (g) => [].concat((g && g.cur) || [], (g && g.past) || []);
  const aliasNames = (r) => ((r && r.aliases) || []).map((x) => (typeof x === "string" ? x : (x && x.alias) || ""));
  for (const u of Object.keys(PW3)) await makeAccount({ username: u, name: NAMES[u], password: PW3[u] });
  /* a member who owes training is held at it, so each member below finishes theirs first */
  const chi = (ms) => { const d = new Date(Date.now() + ms); const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`; };
  const finishTraining = async (u) => {
    await signIn(SUPER, SUPER_PW);
    const t = await api("trainingPlan", { username: u });
    const derived = new Map(((t && t.requirements) || []).filter((x) => x.completeFrom).map((x) => [x.id, x.completeFrom.notice]));
    const owed = ((t && t.assigned) || []).filter((a) => !a.done && !a.optional);
    for (const a of owed) if (!derived.has(a.id)) await api("adminMarkTraining", { username: u, requirementId: a.id, done: true });
    await signIn(u, PW3[u]);
    for (const a of owed) if (derived.has(a.id)) await api("acceptNotice", { docId: derived.get(a.id) });
  };
  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  await api("adminSetRewardFeatures", { on: { resourceQuiz: true, resourceBoard: true } });
  await api("adminSetGoalsSettings", { visible: true });
  for (const u of [ALPHA, BRAVO]) await api("adminSetGoalsSettings", { person: u, on: true });

  /* the faces the quiz asks about */
  for (const u of [CHARLIE, DELTA, ECHO]) {
    await signIn(u, PW3[u]);
    await api("setPhoto", { dataUrl: "data:image/jpeg;base64," + "Q".repeat(300) });
  }

  /* records a super admin makes: a goal, points and coins, a badge, and Bravo's alias */
  await signIn(SUPER, SUPER_PW);
  const due = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
  const goalsSet = await api("adminAddGoals", { rows: [{ username: ALPHA, title: "Alpha's own goal", due }, { username: BRAVO, title: "Bravo's goal", due }] });
  const adjA = await api("adminRewardAdjust", { username: ALPHA, points: 40, coins: 300, reason: "Alpha's fictional points" });
  const adjB = await api("adminRewardAdjust", { username: BRAVO, points: 70, coins: 900, reason: "Bravo's fictional points" });
  await api("adminSaveBadges", { rows: [{ name: "Audit Three Alpha", description: "Fictional.", icon: "i-heart", awardable: true },
                                        { name: "Audit Three Bravo", description: "Fictional.", icon: "i-heart", awardable: true }], apply: true });
  const badgeId = async (name) => ((((await api("adminBadges")) || {}).badges || []).find((b) => b.name === name) || {}).id;
  const BADGE_A = await badgeId("Audit Three Alpha"), BADGE_B = await badgeId("Audit Three Bravo");
  const awardA = await api("adminAwardBadge", { badge: BADGE_A, usernames: [ALPHA], reason: "Fictional award" });
  const awardB = await api("adminAwardBadge", { badge: BADGE_B, usernames: [BRAVO], reason: "Fictional award" });
  const aliasSet = await api("adminAddAlias", { username: BRAVO, alias: BRAVO_ALIAS });
  const holds = async (badge, u) => {
    await signIn(SUPER, SUPER_PW);
    const r = await api("adminAwardBadge", { badge, usernames: [u], reason: "Fictional award", preview: true });
    return ((r && r.already) || []).includes(u);
  };

  /* records each member makes: a goal update, a Who's That Badger? answer, two purchases */
  const acts = {};
  for (const [u, tag] of [[ALPHA, "alpha"], [BRAVO, "bravo"]]) {
    await finishTraining(u);
    const g = ((((await api("myGoals")) || {}).goals || {}).cur || [])[0] || {};
    const up = await api("saveGoalUpdate", { goalId: g.id, pct: 40, body: `${NAMES[u]} wrote this update.` });
    const answer = { qid: `audit3-${tag}-q001`, fmt: "f2t", asks: ["name"], subject: CHARLIE,
                     options: { name: [CHARLIE, DELTA, ECHO] }, picks: { name: CHARLIE } };
    const pq = await api("peopleQuizSubmit", { answers: [answer] });
    const buy = await api("peopleQuizBuy", { item: "paw", qty: 2 });
    acts[u] = { goal: g.id, up, answer, pq, buy };
  }
  /* Bravo gives one of its purchases to Charlie, and keeps a session open */
  await signIn(BRAVO, PW3[BRAVO]);
  const gift = await api("peopleQuizUse", { item: "paw", target: CHARLIE });
  const bravoCookie = COOKIE;

  /* what each account holds, read through the site */
  const snap = async (u) => {
    await signIn(SUPER, SUPER_PW);
    const goals = flatGoals(((await api("adminGoalsFor", { username: u })) || {}).goals);
    const rw = (await api("adminRewardsFor", { username: u })) || {};
    const person = (await api("adminPerson", { username: u })) || {};
    await signIn(u, PW3[u]);
    const board = (await api("peopleQuizBoard", {})) || {};
    return { goals, history: rw.history || [], wallet: board.wallet || {}, inventory: board.inventory || {}, effects: board.effects || [],
             name: (person.person || {}).name, aliases: aliasNames(person) };
  };
  const pre = { a: await snap(ALPHA), b: await snap(BRAVO), c: await snap(CHARLIE) };
  const fixture = [goalsSet, adjA, adjB, awardA, awardB, aliasSet, gift,
                   ...[ALPHA, BRAVO].flatMap((u) => [acts[u].up, acts[u].pq, acts[u].buy])];
  check("AUDIT-3: the fictional records are in place before the merge",
        fixture.every((r) => r && r.ok === true) && !!BADGE_A && !!BADGE_B && pre.b.goals.length === 1 &&
          pre.b.goals[0].updates.length === 1 && pre.c.effects.some((e) => e.item === "paw") && (pre.b.inventory.paw || 0) === 1 &&
          (((acts[BRAVO].pq || {}).results || [])[0] || {}).qid === acts[BRAVO].answer.qid,
        show(fixture.map((r) => (r && r.ok === true) || (r && r.error) || r)));

  await signIn(SUPER, SUPER_PW);
  const merged = await api("adminMergePeople", { keep: ALPHA, absorb: BRAVO });
  const post = { a: await snap(ALPHA), c: await snap(CHARLIE) };
  /* the quiz asked again, as Alpha, under the ids Bravo and Alpha answered with */
  await signIn(ALPHA, PW3[ALPHA]);
  const again = {};
  for (const u of [ALPHA, BRAVO]) again[u] = ((((await api("peopleQuizSubmit", { answers: [acts[u].answer] })) || {}).results) || [])[0] || {};
  const bGoal = pre.b.goals[0] || {}, aGoal = post.a.goals.find((g) => g.id === bGoal.id);
  check("AUDIT-3: the merge goes through",
        !!merged && merged.ok === true, show(merged));
  check("AUDIT-3: Bravo's goal and its update are Alpha's after the merge, the update under Alpha's name",
        !!aGoal && aGoal.title === bGoal.title && aGoal.pct === bGoal.pct && aGoal.state === bGoal.state &&
          same(aGoal.updates.map((x) => [x.body, x.from, x.to]), bGoal.updates.map((x) => [x.body, x.from, x.to])) &&
          aGoal.updates.every((x) => x.author === ALPHA),
        show({ bGoal, aGoal }));
  check("AUDIT-3: Bravo's points history is Alpha's after the merge, row for row",
        pre.b.history.length > 0 && pre.b.history.every((row) => holdsRow(post.a.history, row)),
        show({ bravo: pre.b.history, alpha: post.a.history }));
  check("AUDIT-3: Alpha's points and coins after the merge are Alpha's and Bravo's added together",
        post.a.wallet.points === pre.a.wallet.points + pre.b.wallet.points && post.a.wallet.coins === pre.a.wallet.coins + pre.b.wallet.coins,
        show({ alpha: pre.a.wallet, bravo: pre.b.wallet, after: post.a.wallet }));
  check("AUDIT-3: Bravo's badge is Alpha's after the merge",
        await holds(BADGE_B, ALPHA), BADGE_B);
  const bAnswer = ((acts[BRAVO].pq || {}).results || [])[0] || {};
  check("AUDIT-3: Bravo's quiz answer is Alpha's after the merge: the quiz answers the repeat as the one it holds",
        again[BRAVO].dup === true && again[BRAVO].points === bAnswer.points && again[BRAVO].coins === bAnswer.coins,
        show({ before: bAnswer, again: again[BRAVO] }));
  check("AUDIT-3: the purchase Bravo kept is in Alpha's inventory after the merge",
        (post.a.inventory.paw || 0) === (pre.a.inventory.paw || 0) + (pre.b.inventory.paw || 0),
        show({ alpha: pre.a.inventory, bravo: pre.b.inventory, after: post.a.inventory }));
  const mv = (merged && merged.moved) || {};
  check("AUDIT-3: the merge's reply names every category it moved",
        mv.goals === 1 && mv.goalUpdates === 1 && mv.points === pre.b.history.length && mv.badges === 1 && mv.quiz === 1 &&
          mv.purchases === 2 && mv.items === 1,
        show(mv));

  /* the giver is the buyer, which the merge moves to Alpha; the item, its owner and its state stay Charlie's */
  const cGift = pre.c.effects.find((e) => e.item === "paw") || {};
  const cAfter = post.c.effects.find((e) => e.id === cGift.id);
  check("AUDIT-3: the purchase Bravo gave Charlie is still Charlie's after the merge, given by Alpha, and Charlie's wallet is unchanged",
        !!cGift.id && !!cAfter && same({ ...cAfter, from: cGift.from }, cGift) && cAfter.from === NAMES[ALPHA] &&
          same(post.c.wallet, pre.c.wallet),
        show({ before: pre.c.effects, after: post.c.effects, wallet: [pre.c.wallet, post.c.wallet] }));

  forget();
  const viaAlias = await api("login", { username: BRAVO_ALIAS, password: PW3[ALPHA] });
  forget();
  const viaOld = await api("login", { username: BRAVO, password: PW3[ALPHA] });
  forget();
  const stale = await apiRaw(JSON.stringify({ action: "peopleQuizBoard" }), { cookie: bravoCookie });
  forget();
  check("AUDIT-3: Bravo's address and its alias are Alpha's after the merge, and sign in as Alpha",
        pre.b.aliases.includes(BRAVO_ALIAS) && post.a.aliases.includes(BRAVO) && post.a.aliases.includes(BRAVO_ALIAS) &&
          !!viaAlias && viaAlias.ok === true && (viaAlias.user || {}).username === ALPHA &&
          !!viaOld && viaOld.ok === true && (viaOld.user || {}).username === ALPHA,
        show({ aliases: post.a.aliases, viaAlias, viaOld }));
  check("AUDIT-3: Bravo's open session ends with the merge",
        !!stale && stale.ok !== true, show(stale));

  const aOwn = pre.a.goals.find((g) => g.id === acts[ALPHA].goal);
  forget();
  const alphaIn = await api("login", { username: ALPHA, password: PW3[ALPHA] });
  forget();
  check("AUDIT-3: Alpha's own password, goal, points history and name are unchanged by the merge",
        !!alphaIn && alphaIn.ok === true && (alphaIn.user || {}).username === ALPHA &&
          !!aOwn && holdsRow(post.a.goals, aOwn) && pre.a.history.every((row) => holdsRow(post.a.history, row)) &&
          post.a.name === pre.a.name,
        show({ alphaIn, aOwn, after: post.a.goals }));
  const aAnswer = ((acts[ALPHA].pq || {}).results || [])[0] || {};
  check("AUDIT-3: Alpha's own badge and quiz answer are unchanged by the merge",
        (await holds(BADGE_A, ALPHA)) && again[ALPHA].dup === true && again[ALPHA].points === aAnswer.points && again[ALPHA].coins === aAnswer.coins,
        show({ before: aAnswer, again: again[ALPHA] }));

  /* a category the merge cannot settle: Echo and Foxtrot both entered one challenge */
  await signIn(SUPER, SUPER_PW);
  const CH_TITLE = "Audit Three Week";
  const ch = await api("adminSaveChallenge", { title: CH_TITLE, audience: { kind: "all" }, entryMode: "join", prizes: { points: 5 },
                                               autoRule: null, startsAt: chi(-3 * 3600e3), endsAt: chi(3600e3), publish: true });
  await api("adminRewardAdjust", { username: ECHO, points: 11, coins: 12, reason: "Echo's fictional points" });
  await api("adminRewardAdjust", { username: FOXTROT, points: 21, coins: 22, reason: "Foxtrot's fictional points" });
  const joined = [];
  for (const u of [ECHO, FOXTROT]) { await finishTraining(u); joined.push(await api("joinChallenge", { id: (ch || {}).id })); }
  const held = async (u) => {
    await signIn(SUPER, SUPER_PW);
    const person = (await api("adminPerson", { username: u })) || {};
    const rw = (await api("adminRewardsFor", { username: u })) || {};
    const entries = ((((await api("adminChallenges")) || {}).challenges || []).find((c) => c.id === (ch || {}).id) || {}).entries || [];
    return { person: person.person || null, aliases: aliasNames(person), history: rw.history || [], wallet: rw.wallet || null,
             entered: entries.map((e) => e.email).filter((x) => x === u) };
  };
  const preEF = { e: await held(ECHO), f: await held(FOXTROT) };
  await signIn(SUPER, SUPER_PW);
  const refused = await api("adminMergePeople", { keep: ECHO, absorb: FOXTROT });
  const postEF = { e: await held(ECHO), f: await held(FOXTROT) };
  forget();
  const echoIn = await api("login", { username: ECHO, password: PW3[ECHO] });
  forget();
  const foxIn = await api("login", { username: FOXTROT, password: PW3[FOXTROT] });
  forget();
  const sentence = typeof PEOPLE.msgMergeSameChallenge === "function" ? PEOPLE.msgMergeSameChallenge(CH_TITLE) : null;
  check("AUDIT-3: both accounts entered one challenge before the merge",
        !!ch && ch.ok === true && joined.every((r) => r && r.ok === true) && preEF.e.entered.length === 1 && preEF.f.entered.length === 1,
        show({ ch, joined, e: preEF.e.entered, f: preEF.f.entered }));
  check("AUDIT-3: a merge of two accounts that entered one challenge is refused, with the sentence naming the challenge",
        !!sentence && !!refused && refused.ok === false && refused.error === sentence,
        show({ refused, sentence }));
  check("AUDIT-3: …and both accounts are unchanged: their rows, aliases, points, entries and passwords",
        !!preEF.e.person && !!preEF.f.person && same(postEF, preEF) &&
          !!echoIn && echoIn.ok === true && (echoIn.user || {}).username === ECHO &&
          !!foxIn && foxIn.ok === true && (foxIn.user || {}).username === FOXTROT,
        show({ preEF, postEF, echoIn: (echoIn || {}).ok, foxIn: (foxIn || {}).ok }));
}

/* ==================================================================================
   AUDIT-5 · a super admin always remains, and a person's tier and their sessions' tier change together or not at all

   Alpha and Bravo are made the site's last two active super admins: every other one is made a director first, and a
   super admin again at the end. Every pair below is a real overlap through `_rigOverlap` (both requests read, then the
   turn-1 request writes before the turn-2 request), run in both orders, and read back from the stored row
   (adminPerson), a fresh Admin read (adminRoster), People, and the old session of anybody demoted. A fault between a
   person's write and their sessions' write is forced with `_rigFault`, which, like `_rigOverlap`, acts only on the
   local database (rigSessionTier in netlify/actions/people.mjs). Each pair starts from the last two intact (`ready`), so
   a pair that fails after an earlier one emptied the tier says so in its detail.

   WEB-ADMIN-TIER, 14 November 2026: a super admin no longer moves another super admin, so the pairs that move
   one of the last two are run by a Web Administrator — WA, an ordinary account the pinned account grants the
   tier to at the top of this block, designation being pinned to that one account. The guard itself is unchanged
   and still counts the super tier only: a super admin always remains, even with a Web Administrator above.
   The demote-each-other pair is the one pair that did not move: each of the last two demoting THEMSELF was
   never the thing the new rule refuses.
   ================================================================================== */
{
  const AL = "alpha-audit5@example.org", BR = "bravo-audit5@example.org", CH = "charlie-audit5@example.org";
  const DE = "delta-audit5@example.org", EC = "echo-audit5@example.org";
  const PW5 = { [AL]: "local-audit5-a", [BR]: "local-audit5-b", [CH]: "local-audit5-c", [DE]: "local-audit5-d", [EC]: "local-audit5-e" };
  await makeAccount({ username: AL, name: "Alpha Example", tier: "super", password: PW5[AL] });
  await makeAccount({ username: BR, name: "Bravo Example", tier: "super", password: PW5[BR] });
  await makeAccount({ username: CH, name: "Charlie Example", password: PW5[CH] });
  await makeAccount({ username: DE, name: "Delta Example", tier: "director", password: PW5[DE] });
  await makeAccount({ username: EC, name: "Echo Example", tier: "director", password: PW5[EC] });
  const WA = "wa-audit5@example.org";
  await makeAccount({ username: WA, name: "Web Admin Example", password: PW5[AL] });
  const cookieOf = async (u) => { await signIn(u, PW5[u]); return COOKIE; };
  await signIn(SUPER, SUPER_PW);
  /* The safety super admin's session reads every result: a super admin until the last two are set up and a director
     after, and every read below is a director's. */
  const reader = COOKIE;
  const as = async (cookie, action, body = {}) => {
    const r = await apiRaw(JSON.stringify({ action, ...body }), { cookie });
    COOKIE = reader;
    return r || {};
  };
  let pairs = 0;
  const overlapAs = async ([c1, a1, b1], [c2, a2, b2]) => {
    const key = `audit5-${++pairs}`;
    const out = await Promise.all([
      apiRaw(JSON.stringify({ action: a1, ...b1, _rigOverlap: { key, turn: 1 } }), { cookie: c1 }),
      apiRaw(JSON.stringify({ action: a2, ...b2, _rigOverlap: { key, turn: 2 } }), { cookie: c2 }),
    ]);
    COOKIE = reader;
    return out.map((r) => r || {});
  };
  const setTier = (u, tier) => ["adminSetTier", { username: u, tier }];
  const setActive = (u, active) => ["adminSetActive", { username: u, active }];
  const savePause = (u) => ["adminSavePerson", { username: u, fields: { active: false } }];
  const fileDemotes = (u) => ["adminImportPeople", { csv: `Email,Permission\n${u},member\n`, apply: true, only: [u] }];
  const person = async (u) => (await as(reader, "adminPerson", { username: u })).person || {};
  const supers = async () => ((await as(reader, "adminRoster")).roster || [])
    .filter((r) => r.tier === "super" && r.active).map((r) => r.username).sort();
  const onPeople = async (u) => !!((await as(reader, "directory")).people || []).find((x) => x.email === u);
  const readsRoster = async (cookie) => (await as(cookie, "adminRoster")).ok === true;
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const show = (o) => JSON.stringify(o).slice(0, 700);
  const won = (r) => !!r && r.ok === true;
  const brief = (r) => ({ ok: r.ok, error: r.error, imported: r.imported, problems: r.problems });

  /* Accept 3 · a fault forced between the person's write and their sessions' write, by Set Role and by roster upload.
     Delta and Echo are directors whose live sessions read the Admin roster before it. */
  const deltaOld = await cookieOf(DE), echoOld = await cookieOf(EC);
  COOKIE = reader;
  const faultBefore = [await readsRoster(deltaOld), await readsRoster(echoOld)];
  const fSet = await as(reader, "adminSetTier", { username: DE, tier: "member", _rigFault: "sessions" });
  const fImp = await as(reader, "adminImportPeople", { csv: `Email,Permission\n${EC},member\n`, apply: true, only: [EC], _rigFault: "sessions" });
  const fRows = (await as(reader, "adminRoster")).roster || [];
  const fRow = (u) => (fRows.find((r) => r.username === u) || {}).tier;
  const fStored = [(await person(DE)).tier, (await person(EC)).tier];
  const faultAfter = [await readsRoster(deltaOld), await readsRoster(echoOld)];
  check("AUDIT-5: a fault between a person's write and their sessions' write leaves both as they were — Set Role and roster upload",
        same(faultBefore, [true, true]) && fSet.ok === false && fImp.ok === false && same(fStored, ["director", "director"]) &&
          fRow(DE) === "director" && fRow(EC) === "director" && same(faultAfter, [true, true]),
        show({ faultBefore, fSet, fImp: brief(fImp), fStored, roster: [fRow(DE), fRow(EC)], faultAfter }));

  /* Accept 4 · after a demotion made one at a time, by either door, the old session is refused the Admin roster */
  const dDem = await as(reader, ...setTier(DE, "member"));
  const eDem = await as(reader, ...fileDemotes(EC));
  const demStored = [(await person(DE)).tier, (await person(EC)).tier];
  const demOld = [await readsRoster(deltaOld), await readsRoster(echoOld)];
  check("AUDIT-5: after a demotion by Set Role or by roster upload, the old session is refused the Admin roster",
        won(dDem) && won(eDem) && same(demStored, ["member", "member"]) && same(demOld, [false, false]),
        show({ dDem, eDem: brief(eDem), demStored, demOld }));

  /* The last two: Alpha makes every other active super admin a director. */
  let alphaC = await cookieOf(AL), bravoC = await cookieOf(BR);
  const charlieC = await cookieOf(CH);
  await signIn(SINN, SINN_PW);
  const sinnC = COOKIE;
  const waGrant = await as(sinnC, ...setTier(WA, "webadmin"));
  await signIn(WA, PW5[AL]);
  const waC = COOKIE;
  check("AUDIT-5: the pairs act as a Web Administrator made by the pinned account's grant",
        won(waGrant) && (await person(WA)).tier === "webadmin",
        show({ waGrant, waTier: (await person(WA)).tier }));
  COOKIE = reader;
  const others = (await supers()).filter((u) => u !== AL && u !== BR);
  for (const u of others) await as(waC, ...setTier(u, "director"));
  const intact = async () => same(await supers(), [AL, BR]);
  const lastTwo = await supers();
  check("AUDIT-5: Alpha and Bravo are the site's last two active super admins", same(lastTwo, [AL, BR]), show({ lastTwo, others }));

  /* WEB-ADMIN-TIER: neither of the last two can move the other, at any door. */
  const r1 = await as(alphaC, ...setTier(BR, "member"));
  const r2 = await as(alphaC, ...setActive(BR, false));
  const r3 = await as(bravoC, ...savePause(AL));
  const r4 = await as(alphaC, ...fileDemotes(BR));
  const webAdminSentence = typeof r1.error === "string" && /Only a Web Administrator can change a super admin/.test(r1.error) ? r1.error : null;
  check("AUDIT-5: a super admin cannot demote, suspend, save-pause or upload-demote the other of the last two — every door answers in the Web Administrator sentence, and an upload holds the row",
        !!webAdminSentence && r2.ok === false && r2.error === webAdminSentence && r3.ok === false && r3.error === webAdminSentence &&
          r4.ok === true && (r4.imported || 0) === 0 && (await intact()),
        show({ r1, r2, r3, r4: brief(r4) }));

  /* One at a time, as before: one of the last two may be demoted; the last is refused by Set Role, Suspend and an Admin
     save in one sentence; and a file that demotes both and promotes a third is applied whole. */
  const q1 = await as(waC, ...setTier(BR, "member"));
  const q2 = await as(waC, ...setTier(AL, "director"));
  const q3 = await as(waC, ...setActive(AL, false));
  const q4 = await as(waC, ...savePause(AL));
  const q5 = await as(waC, ...setTier(BR, "super"));
  const lastSuper = typeof q2.error === "string" && /last super admin/i.test(q2.error) ? q2.error : null;
  const seqBack = (await intact()) && (await readsRoster(bravoC));
  check("AUDIT-5: one at a time, as before — one of the last two may be demoted, and the last is refused by Set Role, Suspend and an Admin save in one sentence",
        won(q1) && !!lastSuper && q3.ok === false && q3.error === lastSuper && q4.ok === false && q4.error === lastSuper &&
          won(q5) && seqBack,
        show({ q1, q2, q3, q4, q5, seqBack }));
  const qf = await as(waC, "adminImportPeople", { csv: `Email,Permission\n${BR},member\n${AL},member\n${CH},super\n`,
                                                    apply: true, only: [BR, AL, CH] });
  const qfSupers = await supers();
  const qfStored = [(await person(AL)).tier, (await person(BR)).tier, (await person(CH)).tier];
  /* Charlie, now the only one, puts the last two back and steps down. */
  const qfBack = [await as(charlieC, ...setTier(AL, "super")), await as(charlieC, ...setTier(BR, "super")),
                  await as(charlieC, ...setTier(CH, "member"))];
  check("AUDIT-5: one at a time, as before — a roster file that demotes the last two and promotes a third is applied whole",
        won(qf) && qf.imported === 3 && same(qfSupers, [CH]) && same(qfStored, ["member", "member", "super"]) &&
          qfBack.every(won) && (await intact()),
        show({ qf: brief(qf), qfSupers, qfStored, qfBack }));

  /* Accept 1 · two overlapping demotions of the last two, both orders */
  const eReady = await intact();
  const e1 = await overlapAs([alphaC, ...setTier(AL, "member")], [bravoC, ...setTier(BR, "member")]);
  const e1s = await supers(), e1t = [(await person(AL)).tier, (await person(BR)).tier], e1old = await readsRoster(alphaC);
  await as(bravoC, ...setTier(AL, "super"));
  const e2 = await overlapAs([bravoC, ...setTier(BR, "member")], [alphaC, ...setTier(AL, "member")]);
  const e2s = await supers(), e2t = [(await person(AL)).tier, (await person(BR)).tier], e2old = await readsRoster(bravoC);
  await as(alphaC, ...setTier(BR, "super"));
  check("AUDIT-5: two overlapping demotions of the last two super admins leave one, and the other is refused in the last-super sentence — both orders",
        eReady && !!lastSuper && won(e1[0]) && e1[1].ok === false && e1[1].error === lastSuper && same(e1s, [BR]) &&
          same(e1t, ["member", "super"]) &&
          won(e2[0]) && e2[1].ok === false && e2[1].error === lastSuper && same(e2s, [AL]) && same(e2t, ["super", "member"]),
        show({ eReady, e1, e1s, e1t, e2, e2s, e2t }));

  /* Accept 2 · two overlapping suspensions, both orders. A suspension ends the person's sessions, so whoever is put back
     signs in again. */
  const fReady = await intact();
  const f1 = await overlapAs([waC, ...setActive(BR, false)], [waC, ...setActive(AL, false)]);
  const f1s = await supers(), f1a = [(await person(AL)).active, (await person(BR)).active], f1p = [await onPeople(AL), await onPeople(BR)];
  await as(waC, ...setActive(BR, true));
  bravoC = await cookieOf(BR); COOKIE = reader;
  const f2 = await overlapAs([waC, ...setActive(AL, false)], [waC, ...setActive(BR, false)]);
  const f2s = await supers(), f2a = [(await person(AL)).active, (await person(BR)).active], f2p = [await onPeople(AL), await onPeople(BR)];
  await as(waC, ...setActive(AL, true));
  alphaC = await cookieOf(AL); COOKIE = reader;
  check("AUDIT-5: two overlapping suspensions of the last two super admins leave one active, and the other is refused in the last-super sentence — both orders",
        fReady && !!lastSuper && won(f1[0]) && f1[1].ok === false && f1[1].error === lastSuper && same(f1s, [AL]) &&
          same(f1a, [true, false]) && same(f1p, [true, false]) &&
          won(f2[0]) && f2[1].ok === false && f2[1].error === lastSuper && same(f2s, [BR]) &&
          same(f2a, [false, true]) && same(f2p, [false, true]),
        show({ fReady, f1, f1s, f1a, f1p, f2, f2s, f2a, f2p }));

  /* Accept 2 · a suspension overlapping a demotion, both orders */
  const gReady = await intact();
  const g1 = await overlapAs([waC, ...setTier(BR, "member")], [waC, ...setActive(AL, false)]);
  const g1s = await supers(), g1st = [(await person(AL)).active, (await person(BR)).tier], g1old = await readsRoster(bravoC);
  await as(alphaC, ...setTier(BR, "super"));
  const g2 = await overlapAs([waC, ...setActive(AL, false)], [waC, ...setTier(BR, "member")]);
  const g2s = await supers(), g2st = [(await person(AL)).active, (await person(BR)).tier];
  await as(waC, ...setActive(AL, true));
  alphaC = await cookieOf(AL); COOKIE = reader;
  check("AUDIT-5: a suspension overlapping a demotion leaves one super admin, and the other is refused in the last-super sentence — both orders",
        gReady && !!lastSuper && won(g1[0]) && g1[1].ok === false && g1[1].error === lastSuper && same(g1s, [AL]) &&
          same(g1st, [true, "member"]) &&
          won(g2[0]) && g2[1].ok === false && g2[1].error === lastSuper && same(g2s, [BR]) && same(g2st, [false, "super"]),
        show({ gReady, g1, g1s, g1st, g2, g2s, g2st }));

  /* Accept 4 · and after each demotion that won an overlap */
  check("AUDIT-5: after each demotion that won an overlap, the demoted person's old session is refused the Admin roster",
        e1old === false && e2old === false && g1old === false,
        show({ e1old, e2old, g1old }));

  /* Build 1 · the Admin save's Active, the roster upload and the merge ask the same rule inside their write, both orders */
  const hReady = await intact();
  const h1 = await overlapAs([waC, ...setTier(BR, "member")], [waC, ...savePause(AL)]);
  const h1s = await supers();
  await as(alphaC, ...setTier(BR, "super"));
  const h2 = await overlapAs([waC, ...savePause(AL)], [waC, ...setTier(BR, "member")]);
  const h2s = await supers();
  await as(waC, ...setActive(AL, true));
  alphaC = await cookieOf(AL); COOKIE = reader;
  check("AUDIT-5: an Admin save that suspends, overlapping a demotion, leaves one super admin and the other is refused — both orders",
        hReady && !!lastSuper && won(h1[0]) && h1[1].ok === false && h1[1].error === lastSuper && same(h1s, [AL]) &&
          won(h2[0]) && h2[1].ok === false && h2[1].error === lastSuper && same(h2s, [BR]),
        show({ hReady, h1, h1s, h2, h2s }));

  const iReady = await intact();
  const i1 = await overlapAs([waC, ...setTier(BR, "member")], [waC, ...fileDemotes(AL)]);
  const i1s = await supers(), i1t = [(await person(AL)).tier, (await person(BR)).tier];
  await as(alphaC, ...setTier(BR, "super"));
  const i2 = await overlapAs([waC, ...fileDemotes(AL)], [waC, ...setTier(BR, "member")]);
  const i2s = await supers(), i2t = [(await person(AL)).tier, (await person(BR)).tier];
  await as(bravoC, ...setTier(AL, "super"));
  check("AUDIT-5: a roster upload that demotes, overlapping a demotion, leaves one super admin and the other is refused — both orders",
        iReady && !!lastSuper && won(i1[0]) && i1[1].ok === false && i1[1].error === lastSuper && same(i1s, [AL]) &&
          same(i1t, ["super", "member"]) &&
          won(i2[0]) && i2[0].imported === 1 && i2[1].ok === false && i2[1].error === lastSuper && same(i2s, [BR]) &&
          same(i2t, ["member", "super"]),
        show({ iReady, i1: i1.map(brief), i1s, i1t, i2: i2.map(brief), i2s, i2t }));

  /* The merge last: its second order takes Bravo away for good. */
  const mReady = await intact();
  const m1 = await overlapAs([waC, ...setTier(AL, "member")], [waC, "adminMergePeople", { keep: CH, absorb: BR }]);
  const m1s = await supers(), m1b = (await person(BR)).username || "";
  await as(bravoC, ...setTier(AL, "super"));
  const m2 = await overlapAs([waC, "adminMergePeople", { keep: CH, absorb: BR }], [waC, ...setTier(AL, "member")]);
  const m2s = await supers(), m2b = (await person(BR)).username || "";
  check("AUDIT-5: a merge that takes a super admin away, overlapping a demotion, leaves one and the other is refused — both orders",
        mReady && !!lastSuper && won(m1[0]) && m1[1].ok === false && m1[1].error === lastSuper && same(m1s, [BR]) && m1b === BR &&
          won(m2[0]) && m2[1].ok === false && m2[1].error === lastSuper && same(m2s, [AL]) && m2b === "",
        show({ mReady, m1: m1.map(brief), m1s, m1b, m2: m2.map(brief), m2s, m2b }));

  /* Every super admin made a director above is one again. */
  for (const u of others) await as(alphaC, ...setTier(u, "super"));
  await signIn(SUPER, SUPER_PW);
}

/* ==================================================================================
   AUDIT-5 · a request's tier and Active are the person's as they are now, whichever path changed them

   The two writes below change a person's row and nothing else, so no session row hears of them. No action on the site
   writes that way, so they are made straight into a database that exists only for this block: a child process with
   BSI_LOCAL_DB=1 and no BSI_LOCAL_DB_PATH, which netlify/lib/db.mjs answers with an empty in-memory Postgres. Every
   request then goes through the function's own entry point (netlify/functions/api.mjs) with the session cookie the
   person was given at sign-in. Nothing in netlify/ gains a way to make these writes.
   ================================================================================== */
async function audit5DirectRig(root) {
  const imp = (rel) => import(new URL(rel, root).href);
  const db = await imp("netlify/lib/db.mjs");
  const { sql } = db;
  const { makeCredential } = await imp("netlify/lib/auth.mjs");
  const { default: handler } = await imp("netlify/functions/api.mjs");
  const call = async (cookie, action, body = {}) => {
    const res = await handler(new Request("http://127.0.0.1:8888/api", { method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ action, ...body }) }), {});
    const set = (typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""])
      /* CF-1, 30 November 2026 — the session cookie is __Host-bsi_sess now; the
         legacy name is still read as a fallback, so both are taken here. */
      .find((c) => c.startsWith("__Host-bsi_sess=") || c.startsWith("bsi_sess=")) || "";
    let json = {};
    try { json = JSON.parse(await res.text()); } catch { json = {}; }
    return { json, cookie: set ? set.split(";")[0] : cookie };
  };
  const PW = "local-audit5-direct";
  const DE = "delta-direct@example.org", EC = "echo-direct@example.org", FO = "foxtrot-direct@example.org", GO = "golf-direct@example.org";
  const c = await makeCredential(PW);
  for (const [u, tier] of [[DE, "director"], [EC, "director"], [FO, "director"], [GO, "member"]]) {
    await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, 'Direct Example', ${tier}, TRUE, FALSE)`;
    await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
              VALUES (${u}, 'own', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
  }
  const signIn = async (u) => {
    const r = await call("", "login", { username: u, password: PW });
    if (r.json.ok && (await call(r.cookie, "noticeState")).json.outstanding) await call(r.cookie, "acceptNotice");
    return { ok: r.json.ok === true, cookie: r.cookie };
  };
  const roster = async (ck) => { const j = (await call(ck, "adminRoster")).json; return { ok: j.ok === true, error: j.error || "" }; };
  const me = async (ck) => { const j = (await call(ck, "me")).json; return { ok: j.ok === true, auth: j.auth === true }; };
  const sessionTiers = async (u) => (await sql`SELECT tier FROM sessions WHERE username = ${u}`).map((r) => r.tier);
  const out = { local: db.isLocal() === true, inMemory: !process.env.BSI_LOCAL_DB_PATH };
  const de = await signIn(DE), ec = await signIn(EC), fo = await signIn(FO), go = await signIn(GO);
  out.signedIn = [de.ok, ec.ok, fo.ok, go.ok];
  out.memberRefusal = (await roster(go.cookie)).error;
  out.before = { de: await roster(de.cookie), ec: await me(ec.cookie), fo: await roster(fo.cookie) };
  await sql`UPDATE people SET tier = 'member' WHERE username = ${DE}`;
  await sql`UPDATE people SET active = FALSE WHERE username = ${EC}`;
  out.sessions = { de: await sessionTiers(DE), ec: await sessionTiers(EC) };
  out.after = { de: await roster(de.cookie), deMe: await me(de.cookie), ec: await me(ec.cookie), fo: await roster(fo.cookie) };
  console.log("AUDIT5-DIRECT " + JSON.stringify(out));
}
{
  const { spawnSync } = await import("node:child_process");
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([k]) => !/DATABASE|^NETLIFY_|^BSI_LOCAL_DB_PATH$|^BSI_COUNT_SQL$/.test(k)));
  env.BSI_LOCAL_DB = "1";
  const root = url.pathToFileURL(path.resolve(HERE, "..") + path.sep).href;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", `await (${audit5DirectRig})(${JSON.stringify(root)});`],
    { env, encoding: "utf8", timeout: 180000 });
  const line = String(run.stdout || "").split("\n").find((l) => l.startsWith("AUDIT5-DIRECT ")) || "";
  let d = {};
  try { d = line ? JSON.parse(line.slice("AUDIT5-DIRECT ".length)) : {}; } catch { d = {}; }
  const ran = !!line && d.local === true && d.inMemory === true && JSON.stringify(d.signedIn) === "[true,true,true,true]";
  const show = (o) => JSON.stringify(o).slice(0, 700);
  const why = ran ? show(d) : `${show(d)} · ${String(run.stderr || run.stdout || run.error || "").slice(-500)}`;
  const b = d.before || {}, a = d.after || {}, s = d.sessions || {};
  check("AUDIT-5: after a person's tier is lowered by a path that does not touch sessions, their old session is refused the Admin roster",
        ran && (b.de || {}).ok === true && JSON.stringify(s.de) === '["director"]' && !!d.memberRefusal &&
          (a.de || {}).ok === false && a.de.error === d.memberRefusal && (a.deMe || {}).ok === true,
        why);
  check("AUDIT-5: after a person is suspended by a path that does not touch sessions, their old session is refused",
        ran && (b.ec || {}).ok === true && JSON.stringify(s.ec) === '["director"]' && (a.ec || {}).ok === false && a.ec.auth === true,
        why);
  check("AUDIT-5: one at a time, as before — a director whose row nothing changed keeps the Admin roster on the same session",
        ran && (b.fo || {}).ok === true && (a.fo || {}).ok === true,
        why);
}

/* ==================================================================================
   AUDIT-6 · page copy, training decisions and event edits keep both overlapping saves

   Every overlap below is real: both requests carry one `_rigOverlap` key, so the server holds each after its read until
   both have read, then lets the turn-1 request write before the turn-2 request (rigOverlap in netlify/actions/people.mjs,
   which acts only on the local database). Each overlap runs in both orders, and every result is read back fresh: page
   wording from `overrides`, a training decision from `trainingPlan` for each person, an event from `events`. The
   sequential assertions before each feature's overlaps hold what a save gives when nothing overlaps it.
   ================================================================================== */
{
  const A6 = "alpha-audit6@example.org", B6 = "bravo-audit6@example.org";
  await makeAccount({ username: A6, name: "Alpha Example", password: "local-audit6-1" });
  await makeAccount({ username: B6, name: "Bravo Example", password: "local-audit6-2" });
  await signIn(SUPER, SUPER_PW);
  let pairs = 0;
  const overlap = (first, second) => {
    const key = `audit6-${++pairs}`;
    return Promise.all([
      api(first[0], { ...first[1], _rigOverlap: { key, turn: 1 } }),
      api(second[0], { ...second[1], _rigOverlap: { key, turn: 2 } }),
    ]);
  };
  const show = (o) => JSON.stringify(o).slice(0, 400);
  const has = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const same = (x, y) => JSON.stringify([...(x || [])].sort()) === JSON.stringify([...(y || [])].sort());

  /* --- page copy. A change entry's `base` is the digest of the words the editor saw, null for a field they saw empty;
         the conflict warning is the key under `conflicts` in an ok reply, which repo/assets/js/editor.js shows. --- */
  const words = (entries) => ["adminSaveOverrides", { overrides: entries }];
  const typed = (k, value, saw = null) => ({ text: { [k]: { value, base: saw == null ? null : digest(saw) } } });
  const linked = (k, value) => ({ links: { [k]: { value, base: null } } });
  const page = async () => (((await api("overrides")) || {}).overrides) || {};
  const took = (r, bucket, k) => !!r && r.ok === true && ((r.applied || {})[bucket] || []).includes(k) && !has((r.conflicts || {})[bucket], k);
  const warned = (r, bucket, k) => !!r && r.ok === true && has((r.conflicts || {})[bucket], k) && !((r.applied || {})[bucket] || []).includes(k);

  const w1 = await api(...words(typed("audit6:seq:a", "Sequential A")));
  const w2 = await api(...words(typed("audit6:seq:b", "Sequential B")));
  let pg = await page();
  check("AUDIT-6: page copy, sequential — two saves to different fields both keep, each named as applied",
        took(w1, "text", "audit6:seq:a") && took(w2, "text", "audit6:seq:b") &&
          (pg.text || {})["audit6:seq:a"] === "Sequential A" && (pg.text || {})["audit6:seq:b"] === "Sequential B",
        show({ w1: w1 && w1.applied, w2: w2 && w2.applied, text: pg.text }));
  const w3 = await api(...words(typed("audit6:seq:a", "Sequential A from an empty field")));
  const w4 = await api(...words(typed("audit6:seq:a", "Sequential A again", "Sequential A")));
  pg = await page();
  check("AUDIT-6: page copy, sequential — a save from an old base gets the conflict warning and stores nothing; one from the current base applies",
        warned(w3, "text", "audit6:seq:a") && w3.conflicts.text["audit6:seq:a"] === "Sequential A" &&
          took(w4, "text", "audit6:seq:a") && (pg.text || {})["audit6:seq:a"] === "Sequential A again",
        show({ w3: w3 && w3.conflicts, w4: w4 && w4.applied, now: (pg.text || {})["audit6:seq:a"] }));

  const [d1, d2] = await overlap(words(typed("audit6:alpha", "Alpha words one")), words(typed("audit6:bravo", "Bravo words one")));
  pg = await page();
  check("AUDIT-6: two overlapping page-copy saves to different fields both keep — Alpha's writes first",
        took(d1, "text", "audit6:alpha") && took(d2, "text", "audit6:bravo") &&
          (pg.text || {})["audit6:alpha"] === "Alpha words one" && (pg.text || {})["audit6:bravo"] === "Bravo words one",
        show({ d1: d1 && d1.applied, d2: d2 && d2.applied, alpha: (pg.text || {})["audit6:alpha"], bravo: (pg.text || {})["audit6:bravo"] }));
  const [d3, d4] = await overlap(words(typed("audit6:bravo", "Bravo words two", "Bravo words one")),
                                 words(typed("audit6:alpha", "Alpha words two", "Alpha words one")));
  pg = await page();
  check("AUDIT-6: two overlapping page-copy saves to different fields, the other way round — Bravo's writes first, and both keep",
        took(d3, "text", "audit6:bravo") && took(d4, "text", "audit6:alpha") &&
          (pg.text || {})["audit6:alpha"] === "Alpha words two" && (pg.text || {})["audit6:bravo"] === "Bravo words two",
        show({ d3: d3 && d3.applied, d4: d4 && d4.applied, alpha: (pg.text || {})["audit6:alpha"], bravo: (pg.text || {})["audit6:bravo"] }));

  const [f1, f2] = await overlap(words(typed("audit6:same", "Alpha same")), words(typed("audit6:same", "Bravo same")));
  pg = await page();
  check("AUDIT-6: two overlapping page-copy saves to one field — the first keeps and the second editor gets the conflict warning",
        took(f1, "text", "audit6:same") && warned(f2, "text", "audit6:same") && f2.conflicts.text["audit6:same"] === "Alpha same" &&
          (pg.text || {})["audit6:same"] === "Alpha same",
        show({ f1: f1 && [f1.applied, f1.conflicts], f2: f2 && [f2.applied, f2.conflicts], now: (pg.text || {})["audit6:same"] }));
  const [f3, f4] = await overlap(words(typed("audit6:same", "Bravo same again", "Alpha same")),
                                 words(typed("audit6:same", "Alpha same again", "Alpha same")));
  pg = await page();
  check("AUDIT-6: two overlapping page-copy saves to one field, the other way round — Bravo keeps and Alpha gets the conflict warning",
        took(f3, "text", "audit6:same") && warned(f4, "text", "audit6:same") && f4.conflicts.text["audit6:same"] === "Bravo same again" &&
          (pg.text || {})["audit6:same"] === "Bravo same again",
        show({ f3: f3 && [f3.applied, f3.conflicts], f4: f4 && [f4.applied, f4.conflicts], now: (pg.text || {})["audit6:same"] }));

  const [m1, m2] = await overlap(words(linked("audit6:link:1", "https://example.org/audit6-one")), words(typed("audit6:mixed:1", "Mixed words one")));
  const [m3, m4] = await overlap(words(typed("audit6:mixed:2", "Mixed words two")), words(linked("audit6:link:2", "https://example.org/audit6-two")));
  pg = await page();
  check("AUDIT-6: a page link save and a page-copy save that overlap both keep, in both orders",
        took(m1, "links", "audit6:link:1") && took(m2, "text", "audit6:mixed:1") && took(m3, "text", "audit6:mixed:2") && took(m4, "links", "audit6:link:2") &&
          /audit6-one/.test((pg.links || {})["audit6:link:1"] || "") && (pg.text || {})["audit6:mixed:1"] === "Mixed words one" &&
          /audit6-two/.test((pg.links || {})["audit6:link:2"] || "") && (pg.text || {})["audit6:mixed:2"] === "Mixed words two",
        show({ links: pg.links, one: (pg.text || {})["audit6:mixed:1"], two: (pg.text || {})["audit6:mixed:2"] }));

  /* --- training decisions. Two requirements of this block's own: one assigned to nobody, so an assignment is what puts
         it on a person's list, and one assigned to everybody, so an exemption is what takes it off. --- */
  const reqAdd = await api("adminAddRequirement", { title: "Audit Six Assigned", assign: {}, announce: false });
  const reqDrop = await api("adminAddRequirement", { title: "Audit Six Exempted", assign: { everyone: true }, announce: false });
  const RA = String((reqAdd || {}).id || ""), RD = String((reqDrop || {}).id || "");
  const decide = (u, rid, mode) => ["adminAssignTraining", { requirementId: rid, username: u, mode }];
  const owes = async (u, rid) => ((((await api("trainingPlan", { username: u })) || {}).assigned) || []).some((a) => a.id === rid);
  const decided = async (rid) => {
    const e = (((((await api("trainingPlan", { username: A6 })) || {}).plan) || {})[rid]) || {};
    return { add: e.add || [], drop: e.drop || [], a: await owes(A6, rid), b: await owes(B6, rid) };
  };
  const reset = async (rid) => { await api(...decide(A6, rid, "clear")); await api(...decide(B6, rid, "clear")); };
  const replied = (r, rid, u, list) => !!r && r.ok === true && ((((r.plan || {})[rid]) || {})[list] || []).includes(u);

  const s1 = await api(...decide(A6, RA, "add"));
  const s2 = await api(...decide(B6, RA, "add"));
  let dc = await decided(RA);
  check("AUDIT-6: training, sequential — two assignments one after the other both keep, each in its own reply",
        reqAdd.ok === true && replied(s1, RA, A6, "add") && replied(s2, RA, B6, "add") && (s2.plan[RA].add || []).includes(A6) &&
          same(dc.add, [A6, B6]) && same(dc.drop, []) && dc.a && dc.b,
        show({ reqAdd, s1: s1 && s1.ok, s2: s2 && s2.ok, dc }));
  const s3 = await api(...decide(A6, RA, "drop"));
  dc = await decided(RA);
  const s3dc = dc;
  await reset(RA);
  dc = await decided(RA);
  check("AUDIT-6: training, sequential — an exemption after an assignment moves the person across, and Role default clears both lists",
        replied(s3, RA, A6, "drop") && same(s3dc.add, [B6]) && same(s3dc.drop, [A6]) && !s3dc.a && s3dc.b &&
          same(dc.add, []) && same(dc.drop, []) && !dc.a && !dc.b,
        show({ s3dc, dc }));
  const s4 = await api(...decide(A6, RD, "drop"));
  const s5 = await api(...decide(B6, RD, "drop"));
  dc = await decided(RD);
  check("AUDIT-6: training, sequential — two exemptions one after the other both keep",
        reqDrop.ok === true && replied(s4, RD, A6, "drop") && replied(s5, RD, B6, "drop") &&
          same(dc.drop, [A6, B6]) && same(dc.add, []) && !dc.a && !dc.b,
        show({ reqDrop, dc }));
  await reset(RD);

  const [t1, t2] = await overlap(decide(A6, RA, "add"), decide(B6, RA, "add"));
  dc = await decided(RA);
  check("AUDIT-6: two overlapping training assignments for two people both keep — Alpha's writes first",
        t1.ok === true && t2.ok === true && same(dc.add, [A6, B6]) && dc.a && dc.b, show({ t1: t1.ok, t2: t2.ok, dc }));
  await reset(RA);
  const [t3, t4] = await overlap(decide(B6, RA, "add"), decide(A6, RA, "add"));
  dc = await decided(RA);
  check("AUDIT-6: two overlapping training assignments, the other way round — Bravo's writes first, and both keep",
        t3.ok === true && t4.ok === true && same(dc.add, [A6, B6]) && dc.a && dc.b, show({ t3: t3.ok, t4: t4.ok, dc }));
  await reset(RA);
  const [x1, x2] = await overlap(decide(A6, RD, "drop"), decide(B6, RD, "drop"));
  dc = await decided(RD);
  check("AUDIT-6: two overlapping training exemptions for two people both keep — Alpha's writes first",
        x1.ok === true && x2.ok === true && same(dc.drop, [A6, B6]) && !dc.a && !dc.b, show({ x1: x1.ok, x2: x2.ok, dc }));
  await reset(RD);
  const [x3, x4] = await overlap(decide(B6, RD, "drop"), decide(A6, RD, "drop"));
  dc = await decided(RD);
  check("AUDIT-6: two overlapping training exemptions, the other way round — Bravo's writes first, and both keep",
        x3.ok === true && x4.ok === true && same(dc.drop, [A6, B6]) && !dc.a && !dc.b, show({ x3: x3.ok, x4: x4.ok, dc }));
  await reset(RD);
  await api("adminDeleteRequirement", { id: RA });
  await api("adminDeleteRequirement", { id: RD });

  /* --- event edits. The editor sends the whole record and the `rev` it loaded. A sequential save from an old `rev` is
         refused with the current record, and that refusal's sentence is the one an overlapping save must give. --- */
  const CHI6 = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
  const evDay = (n) => CHI6.format(new Date(Date.now() + n * 86400000));
  const EV6 = { name: "Audit Six Craft Night", date: evDay(40), type: "Social", location: "Union South", whoFor: "Everyone",
                start: "18:00", end: "20:00" };
  const made = await api("adminSaveEvent", { event: { ...EV6 } });
  const E6 = String((made || {}).savedId || "");
  const evOf = async (id) => ((((await api("events")) || {}).events) || []).find((e) => e.id === id) || null;
  const edit = (rec, change, rev) => ["adminSaveEvent", { event: { ...rec, ...change }, ...(rev ? { baseRev: rev } : {}) }];

  let ev = await evOf(E6);
  const rev0 = ev && ev.rev;
  const q1 = await api(...edit({ ...EV6, id: E6 }, { location: "Memorial Union" }, rev0));
  const evQ1 = await evOf(E6);
  const q2 = await api(...edit({ ...EV6, id: E6 }, { name: "Audit Six Stale Name" }, rev0));
  const evQ2 = await evOf(E6);
  const STALE = (q2 && q2.ok === false && q2.error) || "";
  check("AUDIT-6: an event, sequential — a save from the current rev keeps; one from an old rev is refused with the current record and stores nothing",
        !!made && made.ok === true && !!rev0 && !!q1 && q1.ok === true && !!evQ1 && evQ1.location === "Memorial Union" &&
          !!STALE && !!q2.current && q2.current.location === "Memorial Union" && q2.rev === evQ1.rev &&
          !!evQ2 && evQ2.name === EV6.name && evQ2.rev === evQ1.rev,
        show({ made: made && made.ok, q1: q1 && q1.ok, q2: q2 && { ok: q2.ok, error: q2.error, rev: q2.rev }, evQ2: evQ2 && [evQ2.name, evQ2.location] }));
  const q3 = await api(...edit({ ...EV6, id: E6 }, { location: "Gordon Commons" }));
  ev = await evOf(E6);
  check("AUDIT-6: an event, sequential — a save that sends no rev still writes",
        !!q3 && q3.ok === true && !!ev && ev.location === "Gordon Commons", show({ q3: q3 && q3.ok, ev: ev && ev.location }));

  const one = { ...EV6, id: E6, name: ev.name, location: ev.location };
  const [e1, e2] = await overlap(edit(one, { location: "Union South Overlap" }, ev.rev), edit(one, { name: "Audit Six Renamed" }, ev.rev));
  const evE = await evOf(E6);
  check("AUDIT-6: two overlapping edits to one event from one rev — the location edit keeps and the name edit is refused with the conflict sentence",
        !!STALE && e1.ok === true && e2.ok === false && e2.error === STALE && !!e2.current && e2.current.location === "Union South Overlap" &&
          !!evE && evE.location === "Union South Overlap" && evE.name === one.name,
        show({ e1: e1.ok, e2: { ok: e2.ok, error: e2.error }, ev: evE && [evE.name, evE.location] }));
  const two = { ...EV6, id: E6, name: evE.name, location: evE.location };
  const [e3, e4] = await overlap(edit(two, { name: "Audit Six Renamed" }, evE.rev), edit(two, { location: "Memorial Union Overlap" }, evE.rev));
  const evF = await evOf(E6);
  check("AUDIT-6: two overlapping edits to one event, the other way round — the name edit keeps and the location edit is refused with the conflict sentence",
        !!STALE && e3.ok === true && e4.ok === false && e4.error === STALE && !!e4.current && e4.current.name === "Audit Six Renamed" &&
          !!evF && evF.name === "Audit Six Renamed" && evF.location === two.location,
        show({ e3: e3.ok, e4: { ok: e4.ok, error: e4.error }, ev: evF && [evF.name, evF.location] }));

  /* The event's separate volunteer sign-up warning: a time change that would move somebody who signed up is asked about
     first, and a confirmation made from an out-of-date copy of the sign-ups is refused in the sign-ups' own sentence. */
  const SETUP6 = { roles: [{ id: "raudit6v1", name: "Helper", shifts: [{ id: "saudit6v1", kind: "fixed",
    from: { at: "start", min: 0, day: 0 }, to: { at: "end", min: 0, day: 0 }, capacity: 4 }] }] };
  const EVV = { ...EV6, name: "Audit Six Volunteer Night", date: evDay(41) };
  const vMade = await api("adminSaveEvent", { event: { ...EVV }, vol: { mode: "volunteer", setup: SETUP6 } });
  const EVID = String((vMade || {}).savedId || "");
  await signIn(A6, "local-audit6-1");
  const vEv = (await api("volEvent", { id: EVID })) || {};
  const vRole = ((vEv.roles || [])[0]) || { shifts: [] };
  const joined = await api("volSignUp", { id: EVID, roleId: vRole.id, shiftId: (vRole.shifts[0] || {}).id, key: "kaudit6000001" });
  await signIn(SUPER, SUPER_PW);
  const vSetup = ((await api("adminVolEvent", { id: EVID })) || {}).setup || {};
  const moveVol = (extra) => ["adminSaveEvent", { event: { ...EVV, id: EVID, date: evDay(42) },
                                                  vol: { mode: "volunteer", setup: { roles: vSetup.roles }, ...extra } }];
  const v1 = await api(...moveVol({}));
  const srev = Number(((v1 || {}).volConfirm || {}).baseSrev);
  const v2 = await api(...moveVol({ confirm: true, baseSrev: srev + 1 }));
  const evV = await evOf(EVID);
  check("AUDIT-6: an event's volunteer sign-up warning stays — a move is asked about, a confirmation from an old copy is refused in the sign-ups' own sentence, and the date stays",
        !!vMade && vMade.ok === true && !!joined && joined.ok === true && !!v1 && v1.ok === false && !!v1.volConfirm &&
          !!v2 && v2.ok === false && v2.error === VOL.VOL_MSG.stale() && !!v2.volConfirm && !!evV && evV.date === EVV.date,
        show({ vMade: vMade && vMade.ok, joined, v1: v1 && { ok: v1.ok, error: v1.error }, v2: v2 && { ok: v2.ok, error: v2.error }, date: evV && evV.date }));
  const v3 = await api(...moveVol({ confirm: true, baseSrev: srev }));
  const evV3 = await evOf(EVID);
  check("AUDIT-6: …and the confirmation from the current copy saves the move",
        !!v3 && v3.ok === true && !v3.volWarning && !!evV3 && evV3.date === evDay(42),
        show({ v3: v3 && { ok: v3.ok, error: v3.error, volWarning: v3.volWarning }, date: evV3 && evV3.date }));
}

/* ==================================================================================
   AUDIT-3 and AUDIT-5 review · a merge pressed again after it stopped ends as one uninterrupted merge, and a member
   never keeps a directors-only permission

   Grants first. Delta is a director; a directors-only grant (Read and approve applications) and a demotion to member
   overlap through `_rigOverlap`, by Set Role and by roster upload, each in both orders, and the stored row, a fresh
   Admin read and the Admin roster are read back. The one-at-a-time behaviour that stays is asserted before them.

   Then merges. Three pairs are built from one fixture: a member who is kept and a super admin who is absorbed, each
   holding points and coins, a goal with an update, a quiz answer, a quiz shop purchase, today's daily challenge, a
   Treasure Trail chest, the same bought collectible badge and a Badger Compass answer; the absorbed one also holds an
   awarded badge. Pair U is merged with nothing in the way and is the reference. Pair R's merge is refused at its last
   step, because a demotion overlaps it and leaves the absorbed account the last super admin, and is pressed again once
   another super admin exists. Pair T's merge is refused that way twice, so every move step runs twice, and then
   completes. Kept accounts are compared through the site: wallet, inventory, Compass allowance, badges held, goals and
   points history. A Compass question pays only while its resource is in the library as shipped, so the shipped
   Handshake record is added for this block; the library, the quiz's featured mode, Compass's draft setting and every
   super admin made a director here are put back at the end.
   ================================================================================== */
{
  const PWR = "local-review-1";
  const X = "xray-review@example.org", D = "delta-review@example.org", M = "mike-review@example.org";
  const FACES = ["faye-review@example.org", "gale-review@example.org", "hope-review@example.org"];
  const PAIRS = { U: ["kilo-u-review@example.org", "lima-u-review@example.org"],
                  R: ["kilo-r-review@example.org", "lima-r-review@example.org"],
                  T: ["kilo-t-review@example.org", "lima-t-review@example.org"] };
  const show = (o) => JSON.stringify(o).slice(0, 900);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const won = (r) => !!r && r.ok === true;
  const flatGoals = (g) => [].concat((g && g.cur) || [], (g && g.past) || []);
  /* the fields of two views that differ, each with both values, so a failure names what moved */
  const differs = (a, b) => Object.fromEntries(Object.keys({ ...(a || {}), ...(b || {}) })
    .filter((k) => !same((a || {})[k], (b || {})[k])).map((k) => [k, [(a || {})[k], (b || {})[k]]]));

  /* --- grants: a directors-only grant overlapping a demotion to member --- */
  await makeAccount({ username: D, name: "Delta Example", tier: "director", password: PWR });
  await makeAccount({ username: M, name: "Mike Example", password: PWR });
  await signIn(SUPER, SUPER_PW);
  let gPairs = 0;
  const overlap = (first, second) => {
    const key = `review-g-${++gPairs}`;
    return Promise.all([
      api(first[0], { ...first[1], _rigOverlap: { key, turn: 1 } }),
      api(second[0], { ...second[1], _rigOverlap: { key, turn: 2 } }),
    ]).then((out) => out.map((r) => r || {}));
  };
  const setGrants = (u, grants) => ["adminSetGrants", { username: u, grants }];
  const setTier = (u, tier) => ["adminSetTier", { username: u, tier }];
  const fileDemotes = (u) => ["adminImportPeople", { csv: `Email,Permission\n${u},member\n`, apply: true, only: [u] }];
  const held = async (u) => {
    const r = (await api("adminPerson", { username: u })) || {};
    const row = (((await api("adminRoster")) || {}).roster || []).find((x) => x.username === u) || {};
    const p = r.person || {};
    return { tier: p.tier, stored: (p.profile || {}).grants || [], read: r.grants || [], roster: row.grants || [] };
  };
  const holds = (h, g) => h.stored.includes(g) || h.read.includes(g) || h.roster.includes(g);
  const reset = async () => [await api(...setTier(D, "director")), await api(...setGrants(D, []))];

  /* one at a time, as before */
  const sq1 = await api(...setGrants(M, ["applications"]));
  const sq1h = await held(M);
  const sentence = typeof sq1.error === "string" && /director/i.test(sq1.error) ? sq1.error : null;
  const sq2 = await api(...setGrants(D, ["applications", "events"]));
  const sq2h = await held(D);
  const sq3 = [await api(...setGrants(D, ["events"])), await api(...setTier(D, "member"))];
  const sq3h = await held(D);
  check("AUDIT-5 review: one at a time, as before — a directors-only grant is refused for a member in its sentence and nothing is written, a director holds it, and a demotion keeps every other grant",
        !!sentence && sq1.ok === false && sq1h.tier === "member" && sq1h.stored.length === 0 && won(sq2) &&
          same(sq2h.stored, ["applications", "events"]) && same(sq2h.read, ["applications", "events"]) &&
          sq3.every(won) && sq3h.tier === "member" && same(sq3h.stored, ["events"]) && same(sq3h.roster, ["events"]),
        show({ sq1, sq1h, sq2, sq2h, sq3, sq3h }));

  /* Set Role, both orders */
  const gReady1 = (await reset()).every(won);
  const o1 = await overlap(setTier(D, "member"), setGrants(D, ["applications", "events"]));
  const o1h = await held(D);
  const gReady2 = (await reset()).every(won);
  const o2 = await overlap(setGrants(D, ["applications", "events"]), setTier(D, "member"));
  const o2h = await held(D);
  check("AUDIT-5 review: a directors-only grant overlapping a demotion to member by Set Role never leaves the member holding it — both orders",
        gReady1 && gReady2 && !!sentence &&
          won(o1[0]) && o1[1].ok === false && o1[1].error === sentence && o1h.tier === "member" && !holds(o1h, "applications") &&
          won(o2[0]) && won(o2[1]) && o2h.tier === "member" && !holds(o2h, "applications") && same(o2h.stored, ["events"]),
        show({ o1, o1h, o2, o2h }));

  /* roster upload, both orders */
  const gReady3 = (await reset()).every(won);
  const o3 = await overlap(fileDemotes(D), setGrants(D, ["applications", "events"]));
  const o3h = await held(D);
  const gReady4 = (await reset()).every(won);
  const o4 = await overlap(setGrants(D, ["applications", "events"]), fileDemotes(D));
  const o4h = await held(D);
  const brief = (r) => ({ ok: r.ok, error: r.error, imported: r.imported, problems: r.problems });
  check("AUDIT-5 review: a directors-only grant overlapping a demotion to member by roster upload never leaves the member holding it — both orders",
        gReady3 && gReady4 && !!sentence &&
          won(o3[0]) && o3[1].ok === false && o3[1].error === sentence && o3h.tier === "member" && !holds(o3h, "applications") &&
          won(o4[0]) && won(o4[1]) && o4h.tier === "member" && !holds(o4h, "applications") && same(o4h.stored, ["events"]),
        show({ o3: [brief(o3[0]), o3[1]], o3h, o4: [o4[0], brief(o4[1])], o4h }));

  /* --- merges: the fixture, three identical pairs --- */
  await signIn(SUPER, SUPER_PW);
  const faceCsv = "Email,Name,Permission,Starting password,SPILL role,Role level,Expected graduation\n" +
    [[FACES[0], "Faye Review", "member", PWR, "Student Supporter", "Peer Facilitator", "Fall 2028"],
     [FACES[1], "Gale Review", "member", PWR, "", "Director", "Spring 2027"],
     [FACES[2], "Hope Review", "member", PWR, "", "Volunteer", "Spring 2029"]].map((r) => r.map(cell).join(",")).join("\n") + "\n";
  const facesIn = await api("adminImportPeople", { csv: faceCsv, apply: true });
  await api("adminSetPersonArea", { username: FACES[0], area: "programs" });
  await api("adminSetPersonArea", { username: FACES[1], area: "wellness" });
  await makeAccount({ username: X, name: "Xray Example", tier: "super", password: PWR });
  const NAMES = { U: "Uniform", R: "Romeo", T: "Tango" };
  for (const [tag, [k, b]] of Object.entries(PAIRS)) {
    await makeAccount({ username: k, name: `Kilo ${NAMES[tag]}`, password: PWR });
    await makeAccount({ username: b, name: `Lima ${NAMES[tag]}`, tier: "super", password: PWR });
  }
  for (const f of FACES) { await signIn(f, PWR); await api("setPhoto", { dataUrl: "data:image/jpeg;base64," + "R".repeat(300) }); }

  await signIn(SUPER, SUPER_PW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  await api("adminSetRewardFeatures", { on: { resourceQuiz: true, resourceBoard: true } });
  await api("adminSetGoalsSettings", { visible: true });
  const quizWas = ((((await api("adminRewardSettings")) || {}).settings || {}).quiz || {}).featured || "rotate";
  await api("adminSetRewardSettings", { settings: { quiz: { featured: "trail" } } });
  const draftsWas = ((((await api("adminCompass")) || {}).settings) || {}).drafts || "off";
  await api("adminCompassSave", { settings: { drafts: "scored" } });
  const libWas = ((await api("resources", {})) || {}).resources || { items: [] };
  const libVerWas = ((((await api("resourceVersions")) || {}).versions || [])[0] || {}).v;
  const libAdd = await api("adminSaveResources", { resources: { ...libWas,
    items: [...(libWas.items || []).filter((x) => x.id !== "handshake"), CP_SHIPPED.handshake] } });
  await api("adminSaveBadges", { rows: [{ name: "Review Collectible", description: "Fictional.", icon: "i-heart", price: 25 },
                                        { name: "Review Award", description: "Fictional.", icon: "i-heart", awardable: true }], apply: true });
  const defs = (((await api("adminBadges")) || {}).badges || []);
  const COLLECT = (defs.find((x) => x.name === "Review Collectible") || {}).id;
  const AWARD = (defs.find((x) => x.name === "Review Award") || {}).id;

  const DAILY = {
    name: { options: { name: FACES.slice() }, pick: FACES[0] },
    dir: { options: { dir: ["programs", "wellness"] }, pick: "programs" },
    role: { options: { role: ["Peer Facilitator", "Director"] }, pick: "Peer Facilitator" },
    spill: { options: { spill: ["none", "SPILL Student Supporter", "SPILL Operations Coordinator", "SPILL Response Coordinator"] }, pick: "SPILL Student Supporter" },
    year: { options: { year: ["2027", "2028"] }, pick: "2028" },
  };
  const dailyAnswer = (kind) => ({ fmt: "f2t", asks: [kind], subject: FACES[0], options: (DAILY[kind] || {}).options, picks: { [kind]: (DAILY[kind] || {}).pick } });
  const trailAnswer = { fmt: "t2f", asks: ["name"], prompt: { name: FACES[0] }, options: FACES.slice(), picks: [FACES[0]] };
  const due = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
  const finishTraining = async (u) => {
    await signIn(SUPER, SUPER_PW);
    const t = await api("trainingPlan", { username: u });
    const derived = new Map(((t && t.requirements) || []).filter((x) => x.completeFrom).map((x) => [x.id, x.completeFrom.notice]));
    const owed = ((t && t.assigned) || []).filter((a) => !a.done && !a.optional);
    for (const a of owed) if (!derived.has(a.id)) await api("adminMarkTraining", { username: u, requirementId: a.id, done: true });
    await signIn(u, PWR);
    for (const a of owed) if (derived.has(a.id)) await api("acceptNotice", { docId: derived.get(a.id) });
  };
  const seed = async (k, b) => {
    await signIn(SUPER, SUPER_PW);
    const out = [];
    for (const u of [k, b]) out.push(await api("adminSetGoalsSettings", { person: u, on: true }));
    out.push(await api("adminAddGoals", { rows: [{ username: k, title: "The kept account's goal", due }, { username: b, title: "The absorbed account's goal", due }] }));
    out.push(await api("adminRewardAdjust", { username: k, points: 40, coins: 300, reason: "The kept account's fictional points" }));
    out.push(await api("adminRewardAdjust", { username: b, points: 70, coins: 900, reason: "The absorbed account's fictional points" }));
    out.push(await api("adminAwardBadge", { badge: AWARD, usernames: [b], reason: "Fictional award" }));
    for (const [u, tag] of [[k, "kept"], [b, "gone"]]) {
      await finishTraining(u);
      const g = ((((await api("myGoals")) || {}).goals || {}).cur || [])[0] || {};
      out.push(await api("saveGoalUpdate", { goalId: g.id, pct: 40, body: "A fictional update." }));
      out.push(await api("peopleQuizBuy", { item: "paw", qty: 1 }));
      out.push(await api("buyBadge", { badge: COLLECT }));
      const day = ((await api("peopleQuizBoard")) || {}).daily || {};
      const daily = await api("peopleQuizSubmit", { answers: Array.from({ length: 5 }, () => dailyAnswer(day.kind)), challenge: day.day });
      out.push(daily && daily.daily > 0 ? daily : { ok: false, daily });
      out.push(await api("peopleQuizSubmit", { answers: [trailAnswer, trailAnswer], mode: "trail" }));
      out.push(await api("peopleQuizTrail", { stop: 2, choice: "sure" }));
      const cp = await api("compassSubmit", { aid: `a-review-${tag}-01`, qid: "np-handshake", picks: ["a"] });
      out.push(cp && cp.ok === true && cp.result && !cp.result.withdrawn ? cp : { ok: false, cp });
    }
    return out;
  };
  const seeded = {};
  for (const [tag, [k, b]] of Object.entries(PAIRS)) seeded[tag] = await seed(k, b);

  /* every read below is X's, a super admin whenever it reads; the kept account's own screens are read as itself */
  let xC = "";
  const cookieOf = async (u) => { await signIn(u, PWR); return COOKIE; };
  const as = async (cookie, action, body = {}) => {
    const r = await apiRaw(JSON.stringify({ action, ...body }), { cookie });
    COOKIE = xC;
    return r || {};
  };
  xC = await cookieOf(X);
  /* WEB-ADMIN-TIER (14 November 2026): the steps below that move a super admin — the demotions
     that leave X and the absorbed account as the last two, the demotion racing each merge, and
     the merges that take a super admin away — run as the Web Administrator (the pinned
     account's session), because a super admin no longer moves another super admin. */
  await signIn(SINN, SINN_PW);
  const wC = COOKIE;
  const keptView = async (k) => {
    const kc = await cookieOf(k);
    const board = await as(kc, "peopleQuizBoard"), compass = await as(kc, "compassBoard"), cat = await as(kc, "badgeCatalog");
    const goals = flatGoals((await as(xC, "adminGoalsFor", { username: k })).goals);
    const hist = (await as(xC, "adminRewardsFor", { username: k })).history || [];
    return { wallet: board.wallet || null, inventory: board.inventory || null, daily: !!(board.daily && board.daily.done),
             compassUsed: compass.allowance ? compass.allowance.used : null, held: [...(cat.held || [])].sort(),
             goals: goals.map((g) => [g.title, g.pct, g.state, (g.updates || []).map((x) => [x.body, x.from, x.to])]).sort(),
             history: hist.map((h) => [h.source, h.points, h.coins, h.reason]).sort() };
  };
  const goneView = async (b) => {
    const rw = await as(xC, "adminRewardsFor", { username: b });
    const p = await as(xC, "adminPerson", { username: b });
    return { here: ((p.person || {}).username || "") === b, wallet: rw.wallet || null,
             history: (rw.history || []).map((h) => [h.source, h.points, h.coins, h.reason]).sort(),
             goals: flatGoals((await as(xC, "adminGoalsFor", { username: b })).goals).map((g) => [g.title, g.pct]).sort(),
             profile: (p.person || {}).profile || null };
  };
  const pre = {};
  for (const [tag, [k, b]] of Object.entries(PAIRS)) pre[tag] = { kept: await keptView(k), gone: await goneView(b) };
  const strip = (v) => ({ ...v, gone: { ...v.gone, profile: null } });
  check("AUDIT-3 review: the three fictional pairs hold the same records before their merges, Compass and the daily challenge included",
        won(facesIn) && won(libAdd) && !!COLLECT && !!AWARD && Object.values(seeded).every((list) => list.every(won)) &&
          same(strip(pre.U), strip(pre.R)) && same(strip(pre.U), strip(pre.T)) && pre.U.kept.compassUsed === 1 && pre.U.kept.daily === true &&
          pre.U.kept.held.includes(COLLECT) && pre.U.gone.here,
        show({ seeded: Object.fromEntries(Object.entries(seeded).map(([t, l]) => [t, l.map((r) => (r && r.ok === true) || r)])),
               libAdd: libAdd && (libAdd.ok || libAdd.error), pre }));

  /* Pair U: one uninterrupted merge, the reference. Every pair's absorbed account is a
     super admin, so even the reference merge is the Web Administrator's (wC, above). */
  const mergeOf = (tag) => ["adminMergePeople", { keep: PAIRS[tag][0], absorb: PAIRS[tag][1] }];
  const mU = await as(wC, ...mergeOf("U"));
  const viewU = await keptView(PAIRS.U[0]);

  /* The last two super admins become X and pair R's absorbed account: every other one is made a director. */
  const supers = async () => ((await as(xC, "adminRoster")).roster || []).filter((r) => r.tier === "super" && r.active).map((r) => r.username).sort();
  const others = (await supers()).filter((u) => u !== X && u !== PAIRS.R[1]);
  for (const u of others) await as(wC, "adminSetTier", { username: u, tier: "director" });
  const lastR = await supers();
  let mPairs = 0;
  const overlapAs = async ([c1, a1, b1], [c2, a2, b2]) => {
    const key = `review-m-${++mPairs}`;
    const out = await Promise.all([
      apiRaw(JSON.stringify({ action: a1, ...b1, _rigOverlap: { key, turn: 1 } }), { cookie: c1 }),
      apiRaw(JSON.stringify({ action: a2, ...b2, _rigOverlap: { key, turn: 2 } }), { cookie: c2 }),
    ]);
    COOKIE = xC;
    return out.map((r) => r || {});
  };
  const lastSuper = (r) => !!r && r.ok === false && /last super admin/i.test(String(r.error || ""));
  const demoteX = (c) => [c, "adminSetTier", { username: X, tier: "director" }];

  /* Pair R: refused at its last step by the overlap, then pressed again once X is a super admin again */
  const bR = await cookieOf(PAIRS.R[1]);
  const r1 = await overlapAs(demoteX(wC), [wC, ...mergeOf("R")]);
  const r1here = (await goneView(PAIRS.R[1])).here;
  const r1back = await as(bR, "adminSetTier", { username: X, tier: "super" });
  const r2 = await as(wC, ...mergeOf("R"));
  const viewR = await keptView(PAIRS.R[0]);
  check("AUDIT-3 review: a merge refused at its last step by a last-super overlap, then pressed again once another super admin exists, leaves the kept account exactly as one uninterrupted merge of an identical pair — coins, badge cost, Compass slots, goals, points history, badges and purchases",
        won(mU) && same(lastR, [PAIRS.R[1], X].sort()) && won(r1[0]) && lastSuper(r1[1]) && r1here && won(r1back) && won(r2) &&
          same(viewR, viewU),
        show({ mU: won(mU), lastR, r1, r1here, r2: won(r2) || r2, differs: differs(viewU, viewR) }));

  /* Pair T: refused at its last step twice, so every move step runs twice; then pressed once more */
  const tUp = await as(xC, "adminSetTier", { username: PAIRS.T[1], tier: "super" });
  const lastT = await supers();
  const bT = await cookieOf(PAIRS.T[1]);
  const t1 = await overlapAs(demoteX(wC), [wC, ...mergeOf("T")]);
  const t1back = await as(bT, "adminSetTier", { username: X, tier: "super" });
  const t1v = { kept: await keptView(PAIRS.T[0]), gone: await goneView(PAIRS.T[1]) };
  const t2 = await overlapAs(demoteX(wC), [wC, ...mergeOf("T")]);
  const t2back = await as(bT, "adminSetTier", { username: X, tier: "super" });
  const t2v = { kept: await keptView(PAIRS.T[0]), gone: await goneView(PAIRS.T[1]) };
  check("AUDIT-3 review: every move step of a merge run twice changes nothing the second time — a merge refused at its last step twice leaves both accounts as the first refusal left them",
        won(tUp) && same(lastT, [PAIRS.T[1], X].sort()) && won(t1[0]) && lastSuper(t1[1]) && won(t1back) &&
          won(t2[0]) && lastSuper(t2[1]) && won(t2back) && t1v.gone.here && same(t2v, t1v),
        show({ lastT, t1, t2, kept: differs(t1v.kept, t2v.kept), gone: differs(t1v.gone, t2v.gone) }));
  const t3 = await as(wC, ...mergeOf("T"));
  const viewT = await keptView(PAIRS.T[0]);
  check("AUDIT-3 review: …and that merge pressed a third time completes exactly as one uninterrupted merge of an identical pair",
        won(t3) && same(viewT, viewU), show({ t3: won(t3) || t3, differs: differs(viewU, viewT) }));

  /* Every super admin made a director above is one again; the library, the featured mode and Compass's drafts go back. */
  for (const u of others.filter((x) => x !== PAIRS.T[1])) await as(xC, "adminSetTier", { username: u, tier: "super" });
  if (libVerWas) await as(xC, "adminRollbackResources", { v: libVerWas, apply: true });
  else await as(xC, "adminSaveResources", { resources: libWas });
  await as(xC, "adminSetRewardSettings", { settings: { quiz: { featured: quizWas } } });
  await as(xC, "adminCompassSave", { settings: { drafts: draftsWas } });
  await signIn(SUPER, SUPER_PW);
}

/* ==================================================================================
   CONNECT-STATUS — the public Status page and the private Health view (netlify/actions/health.mjs)

   Health names every connection, its evidence and its setting names, so it is a super admin's read, as the Email and
   Volunteer Email panes that show the same detail are: refused signed out, to a member and to a director, each in the
   router's own words and with nothing of the answer. The Status page's read is the other side of the line: it works
   signed out and says only the overall state, the Website and Email states and the time; internal parts stay private.
   ================================================================================== */
{
  forget();
  const out = await api("adminHealth", {});
  check("CONNECT-STATUS: signed out, Health is refused as a session that ended, and carries nothing of the answer",
        out && out.ok === false && out.auth === true && !("rows" in out), JSON.stringify(out).slice(0, 200));
  const plainIn = await signIn(PLAIN, PLAIN_PW);
  const asMember = await api("adminHealth", {});
  check("CONNECT-STATUS: a member is refused Health, and nothing of the answer comes back",
        plainIn && plainIn.ok === true && asMember && asMember.ok === false && /directors/i.test(asMember.error || "") && !("rows" in asMember),
        JSON.stringify(asMember).slice(0, 200));
  const dirIn = await signIn(AREADIR, AREADIR_PW);
  const asDirector = await api("adminHealth", {});
  check("CONNECT-STATUS: a director is refused Health as a super admin's job, and nothing of the answer comes back",
        dirIn && dirIn.ok === true && asDirector && asDirector.ok === false && /super admin/i.test(asDirector.error || "") && !("rows" in asDirector),
        JSON.stringify(asDirector).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const asSuper = await api("adminHealth", {});
  check("CONNECT-STATUS: a super admin reads Health: every connection, each with its setting names and nothing else about them",
        asSuper && asSuper.ok === true && Array.isArray(asSuper.rows) && asSuper.rows.length > 0 &&
          asSuper.rows.every((r) => Array.isArray(r.keys) && r.keys.every((k) => Object.keys(k).sort().join() === "name,present")),
        JSON.stringify(asSuper).slice(0, 300));
  forget();
  const pub = await api("publicStatus", {});
  check("CONNECT-STATUS: signed out, the Status read answers with the overall state, Website, Email and the time, and no internal parts or details",
        pub && pub.ok === true && Object.keys(pub).sort().join() === "checkedAt,ok,overall,parts" && Array.isArray(pub.parts) &&
          pub.parts.length === 2 && pub.parts.map((x) => x.id).sort().join() === "email,website" &&
          !pub.parts.some((x) => x.id === "backup" || x.id === "newsletter") &&
          pub.parts.every((x) => Object.keys(x).sort().join() === "id,state"),
        JSON.stringify(pub).slice(0, 300));
  await signIn(SUPER, SUPER_PW);
}

/* TRAINING-CSV-NO-SUSPENDED · the download holds the people the matrix above it shows. RATESTATUS-PER-PERSON · who made
   how many requests is for a super admin. SPILL-DESK-ID-SHAPE · a desk link's id is kept only in a safe shape. */
{
  const ON = "safety-csv-active@wisc.edu", OFF = "safety-csv-suspended@wisc.edu", ELSE = "safety-csv-elsewhere@wisc.edu";
  await signIn(SUPER, SUPER_PW);
  await makeAccount({ username: ON, name: "Ona Fictional", tier: "member", password: "local-safety-csv-1", area: "Programs" });
  await makeAccount({ username: OFF, name: "Ofa Fictional", tier: "member", password: "local-safety-csv-2", area: "Programs" });
  await makeAccount({ username: ELSE, name: "Elsa Fictional", tier: "member", password: "local-safety-csv-3", area: "Engagement" });
  const offNow = await api("adminSetActive", { username: OFF, active: false });
  const emails = (r) => new Set(String((r && r.csv) || "").split("\n").slice(1).map((l) => l.split(",").find((c) => /@/.test(c))).filter(Boolean));
  const inMatrix = (r) => new Set(((r && r.rows) || []).map((x) => x.email || x.username));
  const su = [await api("adminTrainingCsv", {}), await api("adminTrainingMatrix", {})];
  check("TRAINING-CSV-NO-SUSPENDED: a suspended member is in neither the download nor the matrix; an active one is in both",
        offNow && offNow.ok === true && su[0].ok === true && su[1].ok === true && !emails(su[0]).has(OFF) && !inMatrix(su[1]).has(OFF) && emails(su[0]).has(ON) && inMatrix(su[1]).has(ON),
        JSON.stringify([offNow, emails(su[0]).has(OFF), inMatrix(su[1]).has(OFF), emails(su[0]).has(ON), inMatrix(su[1]).has(ON)]));
  const superRate = await api("rateStatus", {});
  check("RATESTATUS-PER-PERSON: a super admin reads who made how many requests today",
        superRate.ok === true && Array.isArray(superRate.people) && superRate.people.length > 0 && superRate.people.every((x) => typeof x.who === "string" && typeof x.n === "number"),
        JSON.stringify(superRate).slice(0, 200));
  await signIn(AREADIR, AREADIR_PW);
  const dirCsv = await api("adminTrainingCsv", {});
  check("TRAINING-CSV-NO-SUSPENDED: a director's download still holds only their own directorate's active people",
        dirCsv.ok === true && emails(dirCsv).has(ON) && !emails(dirCsv).has(OFF) && !emails(dirCsv).has(ELSE), JSON.stringify([...emails(dirCsv)]).slice(0, 200));
  const dirRate = await api("rateStatus", {});
  check("RATESTATUS-PER-PERSON: a director gets the day's figures with no person on them",
        dirRate.ok === true && typeof dirRate.site === "number" && Array.isArray(dirRate.people) && dirRate.people.length === 0 &&
          !JSON.stringify(dirRate).includes("@"), JSON.stringify(dirRate).slice(0, 200));
  await signIn(SUPER, SUPER_PW);
  const deskBefore = await api("spillDesk", {});
  const deskSaved = await api("adminSaveSpillDesk", { links: [
    { id: { not: "text" }, label: "Fictional One", url: "https://one.example.org/" },
    { id: "<img src=x onerror=alert(1)>", label: "Fictional Two", url: "https://two.example.org/" },
    { id: "a".repeat(41), label: "Fictional Three", url: "https://three.example.org/" },
    { id: "desk-4_ok", label: "Fictional Four", url: "https://four.example.org/" },
    { label: "Fictional Five", url: "https://five.example.org/" },
  ] });
  check("SPILL-DESK-ID-SHAPE: an object, markup or an overlong id is stored as the row's own; a safe id is kept as sent",
        deskSaved.ok === true && (deskSaved.links || []).map((x) => x.id).join() === "d1,d2,d3,desk-4_ok,d5", JSON.stringify(deskSaved).slice(0, 300));
  await api("adminSaveSpillDesk", { links: (deskBefore && deskBefore.links) || [] });
}

/* ==================================================================================
   AUDIT-15 · a promotion or demotion previews everything it changes and everything it keeps

   The plan is cut from app.js and run on expectations written here by hand from his decision; the writes are the same
   actions the preview makes, in its order, against the server, and the stored row is read back. The dialog itself is
   driven in a browser by _work/bss-intranet/session3-proofs/role-preview.mjs on the laptop.
   ================================================================================== */
{
  const src = fs.readFileSync(path.join(HERE, "../repo/assets/js/app.js"), "utf8");
  const between = (from, to) => { const i = src.indexOf(from), j = i < 0 ? -1 : src.indexOf(to, i); return i < 0 || j < 0 ? "" : src.slice(i, j); };
  const code = between("  function rolePlan(now, nextTier, catalogue) {", "  /* The parts of a stored record a role change touches,");
  check("AUDIT-15: the plan's functions were found in app.js", !!code);
  const { rolePlan, roleExpected, roleDiff } = code ? new Function(`${code}\nreturn { rolePlan, roleExpected, roleDiff };`)() : {};
  const D = "audit15-director@example.org";
  await makeAccount({ username: D, name: "Dana Fifteen", tier: "director", password: "local-audit15-1", spillRole: "SPILL Response Coordinator", area: "Programs" });
  await signIn(SUPER, SUPER_PW);
  await api("adminSetGrants", { username: D, grants: ["events", "applications"] });
  await api("adminSetPersonArea", { username: D, area: "programs" });
  await api("adminSetSpillAdmin", { username: D, spillAdmin: true });
  const read = async () => { const r = await api("adminPerson", { username: D }); const prof = (r.person || {}).profile || {};
    return { r, now: { tier: r.person.tier, grants: r.grants, area: prof.area || "", spillRoles: String(prof.spillRole || "").split(", ").filter(Boolean), spillAdmin: prof.spillAdmin === true } }; };
  const first = await read();
  check("AUDIT-15: the fictional Director holds an extra grant, an area, a SPILL role and SPILL Admin",
        first.now.tier === "director" && first.now.grants.includes("events") && first.now.area === "programs" && first.now.spillRoles.length === 1 && first.now.spillAdmin === true, JSON.stringify(first.now));
  check("AUDIT-15: the catalogue says which permission only a director may hold", (first.r.grantCatalogue.find((g) => g.id === "applications") || {}).directors === true && (first.r.grantCatalogue.find((g) => g.id === "events") || {}).directors === false, JSON.stringify(first.r.grantCatalogue.slice(0, 2)));
  const kinds = (p) => p.stays.map((x) => `${x.kind}:${x.id}`).sort().join();
  const plan = rolePlan(first.now, "member", first.r.grantCatalogue);
  check("AUDIT-15: demotion lists the grant, the area, the SPILL role and SPILL Admin as staying unless removed",
        kinds(plan) === ["area:programs", "grant:events", `spill:${first.now.spillRoles[0]}`, "spillAdmin:spillAdmin"].sort().join(), kinds(plan));
  check("AUDIT-15: …and lists the directors-only grant as going, because a Member cannot hold it", plan.goes.join() === "applications" && plan.from === "director" && plan.to === "member", JSON.stringify(plan.goes));
  const up = rolePlan(first.now, "super", first.r.grantCatalogue);
  check("AUDIT-15: a promotion takes nothing off", up.goes.length === 0 && up.stays.some((x) => x.id === "applications"), JSON.stringify(up));
  check("AUDIT-15: someone with nothing extra is listed as having nothing that stays", rolePlan({ tier: "member", grants: [], area: "", spillRoles: [], spillAdmin: false }, "director", []).stays.length === 0);

  /* Keep the area and the SPILL role, remove the grant and SPILL Admin: each stays or goes as chosen, in the one request the
     preview sends, and its reply is the stored row */
  const storedOf = (r) => { const prof = (r.person || {}).profile || {}; return { tier: (r.person || {}).tier, grants: r.grants, area: prof.area || "", spillRoles: String(prof.spillRole || "").split(", ").filter(Boolean), spillAdmin: prof.spillAdmin === true }; };
  const removed = plan.stays.filter((x) => x.kind === "grant" || x.kind === "spillAdmin");
  const expected = roleExpected(first.now, plan, removed);
  await api("adminSavePerson", { username: D, fields: { payrollSlot: "99 PF" } });
  const down = await api("adminSetTier", { username: D, tier: "member", remove: { grants: ["events"], spillAdmin: true } });
  const back = await read();
  check("AUDIT-15: each stays or goes as chosen, and the stored row matches what the preview listed",
        down.ok === true && roleDiff(expected, back.now).length === 0 && back.now.tier === "member" && back.now.grants.length === 0 && back.now.area === "programs" && back.now.spillRoles.length === 1 && back.now.spillAdmin === false,
        JSON.stringify([down.ok, roleDiff(expected, back.now), back.now]));
  check("AUDIT-15: the reply carries the stored row, so someone who has just given up Super Admin can still compare it", JSON.stringify(storedOf(down)) === JSON.stringify(back.now), JSON.stringify([storedOf(down), back.now]));
  const held = back.now.spillRoles[0];
  const up2 = await api("adminSetTier", { username: D, tier: "director", remove: { area: true, spillRoles: [held] } });
  const gone = await read();
  check("AUDIT-15: the area and the SPILL role go the same way, and nothing else on the record moves",
        up2.ok === true && gone.now.tier === "director" && gone.now.area === "" && gone.now.spillRoles.length === 0 && gone.r.person.profile.payrollSlot === "99 PF" && gone.r.person.profile.memberType === first.r.person.profile.memberType, JSON.stringify(gone.now));
  const unknown = await api("adminSetTier", { username: D, tier: "member", remove: { spillRoles: ["Not A Real Role"] } });
  check("AUDIT-15: a removal naming nothing real refuses the whole change, the role included", unknown.ok === false && /SPILL role/.test(String(unknown.error)) && (await read()).now.tier === "director", JSON.stringify(unknown));
  check("AUDIT-15: a stored row that differs is named", roleDiff({ ...expected, spillAdmin: true }, back.now).join() === "spillAdmin" && roleDiff({ ...expected, tier: "director" }, back.now).join() === "tier" && roleDiff({ ...expected, grants: ["events"] }, back.now).join() === "grants" && roleDiff({ ...expected, area: "" }, back.now).join() === "area" && roleDiff({ ...expected, spillRoles: [] }, back.now).join() === "spillRoles" &&
        roleDiff({ ...expected, same: { memberType: "Staff" } }, { ...back.now, same: { memberType: "Volunteer" } }).join() === "memberType");

  /* someone changing their own role: the whole change lands, though their session moves with it */
  const SELF = "audit15-super@example.org";
  await makeAccount({ username: SELF, name: "Sam Fifteen", tier: "super", password: "local-audit15-2", area: "Programs" });
  await signIn(SUPER, SUPER_PW);
  await api("adminSetSpillAdmin", { username: D, spillAdmin: false });
  await api("adminSetGrants", { username: SELF, grants: ["events"] });
  await api("adminSetPersonArea", { username: SELF, area: "programs" });
  await api("adminSetSpillAdmin", { username: SELF, spillAdmin: true });
  await signIn(SELF, "local-audit15-2");
  const selfDown = await api("adminSetTier", { username: SELF, tier: "member", remove: { grants: ["events"], area: true, spillAdmin: true } });
  const refusedNow = await api("adminSetGrants", { username: SELF, grants: [] });
  await signIn(SUPER, SUPER_PW);
  const selfRow = await api("adminPerson", { username: SELF });
  check("AUDIT-15: a super admin demoting themselves: the role and every removal land together, and the session has moved",
        selfDown.ok === true && refusedNow.ok !== true && selfRow.person.tier === "member" && selfRow.grants.length === 0 && !selfRow.person.profile.area && !selfRow.person.profile.spillAdmin && storedOf(selfDown).tier === "member", JSON.stringify([selfDown.ok, refusedNow.ok, selfRow.person.tier, selfRow.grants]));

  /* the last Super Admin: refused, and the removals asked for with it do not happen.
     WEB-ADMIN-TIER (14 November 2026): the others are made directors and put back by the
     Web Administrator — a super admin no longer moves another super admin — while the
     refusal itself is still SUPER's own attempt on their own row. */
  const supers = ((await api("adminRoster", {})).roster || []).filter((x) => x.tier === "super" && x.active !== false).map((x) => x.email || x.username).filter((e) => e !== SUPER);
  await signIn(SINN, SINN_PW);
  for (const other of supers) await api("adminSetTier", { username: other, tier: "director" });
  await signIn(SUPER, SUPER_PW);
  await api("adminSetSpillAdmin", { username: SUPER, spillAdmin: true });
  const lastRefused = await api("adminSetTier", { username: SUPER, tier: "director", remove: { spillAdmin: true } });
  const lastRow = await api("adminPerson", { username: SUPER });
  check("AUDIT-15: refusing the last Super Admin writes nothing: the role and the removal both stay", lastRefused.ok === false && lastRow.person.tier === "super" && lastRow.person.profile.spillAdmin === true, JSON.stringify([lastRefused, lastRow.person.tier, lastRow.person.profile.spillAdmin]));
  await api("adminSetSpillAdmin", { username: SUPER, spillAdmin: false });
  await signIn(SINN, SINN_PW);
  for (const other of supers) await api("adminSetTier", { username: other, tier: "super" });
  await signIn(SUPER, SUPER_PW);

  /* the malformed full replacement */
  const roleA = "SPILL Response Coordinator", roleB = "SPILL Technical Coordinator";
  await api("adminSavePerson", { username: D, fields: { spillRole: roleA } });
  const bad = await api("adminSavePerson", { username: D, fields: { spillRole: "Not A Real Role" } });
  const afterBad = await read();
  check("AUDIT-15: a SPILL role replacement naming nothing real is refused, and the role that was there stays", bad.ok === false && /SPILL role/.test(String(bad.error)) && afterBad.now.spillRoles[0] === roleA, JSON.stringify([bad, afterBad.now.spillRoles]));
  const part = await api("adminSavePerson", { username: D, fields: { spillRole: `${roleA}, Not A Real Role` } });
  check("AUDIT-15: one wrong part refuses the whole replacement", part.ok === false && (await read()).now.spillRoles[0] === roleA, JSON.stringify(part));
  const add = await api("adminSavePerson", { username: D, fields: {}, roles: { spillRole: { add: ["Not A Real Role"] } } });
  check("AUDIT-15: the additive form still refuses it, in the same sentence", add.ok === false && add.error === bad.error, JSON.stringify(add));
  const other = await api("adminSavePerson", { username: D, fields: { spillRole: roleB } });
  check("AUDIT-15: a real role still replaces the one held", other.ok === true && (await read()).now.spillRoles.join() === roleB, JSON.stringify(other));
  const none = await api("adminSavePerson", { username: D, fields: { spillRole: "None" } });
  check("AUDIT-15: None clears it", none.ok === true && (await read()).now.spillRoles.length === 0, JSON.stringify(none));
  const restored = await api("adminSavePerson", { username: D, fields: { spillRole: roleA } });
  const blank = await api("adminSavePerson", { username: D, fields: { spillRole: "" } });
  check("AUDIT-15: blank clears it too", restored.ok === true && blank.ok === true && (await read()).now.spillRoles.length === 0, JSON.stringify([restored.ok, blank.ok]));
  /* someone holding two SPILL roles who gives up one keeps the other */
  await api("adminSavePerson", { username: D, fields: { spillRole: `${roleA}, ${roleB}` } });
  const oneOfTwo = await api("adminSetTier", { username: D, tier: "director", remove: { spillRoles: [roleA] } });
  check("AUDIT-15: removing one of two SPILL roles keeps the other", oneOfTwo.ok === true && (await read()).now.spillRoles.join() === roleB, JSON.stringify((await read()).now.spillRoles));

  /* A save from a list that no longer holds changes nothing, whether the list went out of date before the read or during it. */
  await api("adminSetPersonArea", { username: D, area: "programs" });
  const atStart = await read();
  const STALE = "Unable to Save. This person's record changed after this list opened. No changes were made. Close this list and open it again.";
  const wrongTier = await api("adminSetTier", { username: D, tier: "member", listed: { tier: "super", area: atStart.now.area }, remove: { area: true } });
  const wrongArea = await api("adminSetTier", { username: D, tier: "member", listed: { tier: atStart.now.tier, area: "engagement" }, remove: { area: true } });
  const heldA = await read();
  check("AUDIT-15: a list that showed another role, or another directorate, is refused, and nothing moves",
        wrongTier.error === STALE && wrongArea.error === STALE && heldA.now.tier === atStart.now.tier && heldA.now.area === "programs", JSON.stringify([wrongTier, wrongArea, heldA.now]));
  const listedNow = { tier: atStart.now.tier, area: atStart.now.area }, overlapKey = "audit15-listed";
  const [firstSave, secondSave] = await Promise.all([
    api("adminSetTier", { username: D, tier: "super", listed: listedNow, _rigOverlap: { key: overlapKey, turn: 1 } }),
    api("adminSetTier", { username: D, tier: "member", listed: listedNow, remove: { area: true }, _rigOverlap: { key: overlapKey, turn: 2 } }),
  ]);
  const heldB = await read();
  check("AUDIT-15: two saves that overlap cannot both land: the later one is refused and the earlier one's role and the directorate stand",
        firstSave.ok === true && secondSave.error === STALE && heldB.now.tier === "super" && heldB.now.area === "programs", JSON.stringify([firstSave.ok, secondSave, heldB.now]));
  /* Change History says what changed, from what was stored, never what the request carried. */
  await signIn(SINN, SINN_PW);
  const keptAll = await api("adminSetTier", { username: D, tier: "director", listed: { tier: "super", area: "programs" }, remove: { grants: [], area: false, spillRoles: [], spillAdmin: false } });
  await signIn(SUPER, SUPER_PW);
  const roleRow = ((await api("adminEdits", { what: "adminSetTier", limit: 1 })).edits || [])[0] || {};
  check("AUDIT-15: a role change that keeps every line is logged as the role alone, with the stored values before and after",
        keptAll.ok === true && roleRow.prev && roleRow.prev.tier === "super" && roleRow.next && roleRow.next.tier === "director" && roleRow.next.area === "programs" && !("remove" in roleRow.next) && !("listed" in roleRow.next) && !/\bgrants\b|\bmore\b|\barea\b/i.test(String(roleRow.summary)),
        JSON.stringify(roleRow).slice(0, 500));

  /* SESSION3-AFTER line 18 — one refusal order in both halves, and a person gone by the time the write lands is
     named as gone, not as a stale list. */
  const tierBlock = between('if (action === "adminSetTier")', 'if (action === "adminResetPassword")');
  check("SESSION3-AFTER 18: the Mock answers the stale list before the last Super Admin, as the server does",
    !!tierBlock && tierBlock.indexOf("srv:people:role-stale") !== -1 && tierBlock.indexOf("srv:people:role-stale") < tierBlock.indexOf("mockWouldEmptySuper(s,"),
    tierBlock ? String([tierBlock.indexOf("srv:people:role-stale"), tierBlock.indexOf("mockWouldEmptySuper(s,")]) : "block not found");
  const supers18 = ((await api("adminRoster", {})).roster || []).filter((x) => x.tier === "super" && x.active !== false).map((x) => x.email || x.username).filter((e) => e !== SUPER);
  await signIn(SINN, SINN_PW);
  for (const other of supers18) await api("adminSetTier", { username: other, tier: "director" });
  await signIn(SUPER, SUPER_PW);
  const bothRefusals = await api("adminSetTier", { username: SUPER, tier: "director", listed: { tier: "member", area: "" } });
  check("SESSION3-AFTER 18: a save that is both from a stale list and against the last Super Admin is answered as the stale list",
    bothRefusals.ok === false && bothRefusals.error === STALE, JSON.stringify(bothRefusals));
  await signIn(SINN, SINN_PW);
  for (const other of supers18) await api("adminSetTier", { username: other, tier: "super" });
  await signIn(SUPER, SUPER_PW);
  const VIC = "s3-18-victim@example.org", KEEP2 = "s3-18-keep@example.org";
  await makeAccount({ username: VIC, name: "Vic Eighteen", tier: "director", password: "local-s3-18-1" });
  await makeAccount({ username: KEEP2, name: "Kee Eighteen", tier: "director", password: "local-s3-18-2" });
  const goneKey = "s3-18-gone";
  const [mergeR, tierR] = await Promise.all([
    api("adminMergePeople", { keep: KEEP2, absorb: VIC, _rigOverlap: { key: goneKey, turn: 1 } }),
    api("adminSetTier", { username: VIC, tier: "member", listed: { tier: "director", area: "" }, _rigOverlap: { key: goneKey, turn: 2 } }),
  ]);
  check("SESSION3-AFTER 18: a listed save whose person was merged away before its write lands is answered No matching account",
    mergeR.ok === true && tierR.ok === false && tierR.error === "No matching account.", JSON.stringify([mergeR.ok, tierR]));
}

/* AUDIT-AFTER line 10 · People sorts by name, then address, in both halves: two people with one name come out
   in address order on the roster and in the export, whichever order they were added in. */
{
  await signIn(SUPER, SUPER_PW);
  const T1 = "tie-b@example.org", T2 = "tie-a@example.org";
  await makeAccount({ username: T1, name: "Sam Tie", tier: "member", password: "local-tie-1" });
  await makeAccount({ username: T2, name: "Sam Tie", tier: "member", password: "local-tie-2" });
  const tiedOf = (rows) => rows.filter((x) => x.username === T1 || x.username === T2).map((x) => x.username).join(",");
  const roster = (await api("adminRoster", {})).roster || [];
  check("AUDIT-AFTER 10: the roster orders two people with one name by address", tiedOf(roster) === `${T2},${T1}`, tiedOf(roster));
  const expRows = (await api("adminRosterExport", {})).rows || [];
  check("AUDIT-AFTER 10: the export orders them the same way", tiedOf(expRows) === `${T2},${T1}`, tiedOf(expRows));
  const src10 = fs.readFileSync(path.join(HERE, "../repo/assets/js/app.js"), "utf8");
  check("AUDIT-AFTER 10: the Mock sorts its roster and its export by name, then address",
    src10.includes("rows.sort(function (a, b) { return nameKey(a.rosterName || a.name).localeCompare(nameKey(b.rosterName || b.name)) || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0); });") &&
    src10.includes("return nameKey(rosterNameOf(a.name || a.username)).localeCompare(nameKey(rosterNameOf(b.name || b.username))) || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0);"));
}

/* AUDIT-AFTER line 2 · the People directory's two view listeners are bound once. The view outlives the
   page, so a pair added per visit stacked; panelSet/panelOpen read the panel by id, so the first pair
   serves every visit. Proved by the shape of renderDirectory in app.js. */
{
  const src = fs.readFileSync(path.join(HERE, "../repo/assets/js/app.js"), "utf8");
  const dir = src.slice(src.indexOf("function renderDirectory"), src.indexOf("function trainingModules"));
  check("AUDIT-AFTER 2: the directory binds its view listeners once, behind a flag",
    src.includes("var DIR_VIEW_WIRED = false;") &&
    dir.split('$view.addEventListener("click"').length - 1 === 1 &&
    dir.split('$view.addEventListener("keydown"').length - 1 === 1 &&
    dir.indexOf("if (!DIR_VIEW_WIRED)") > -1 &&
    dir.indexOf("if (!DIR_VIEW_WIRED)") < dir.indexOf('$view.addEventListener("click"') &&
    dir.indexOf("if (!DIR_VIEW_WIRED)") < dir.indexOf('$view.addEventListener("keydown"'),
    `clicks ${dir.split('$view.addEventListener("click"').length - 1}, keydowns ${dir.split('$view.addEventListener("keydown"').length - 1}`);
}

/* ADMIN-CLARITY-AFTER line 6 · the Event Types, Event Roles and Event Rooms panes sit in the "events"
   group, so the head above them tells a director across directorates that access includes all
   directorates — never "this page shows <directorate> only", which is untrue of these shared lists.
   Proved by the pane definitions and the head's own branch, and seen live in the browser on
   11 November 2026 (all three panes, and Events, showed the all-directorates sentence; People, where
   it is true, showed the directorate-only sentence). */
{
  const src = fs.readFileSync(path.join(HERE, "../repo/assets/js/app.js"), "utf8");
  check("ADMIN-CLARITY 6: Event Types, Roles and Rooms are panes of the events group",
    ["eventtypes", "eventroles", "eventrooms"].every((id) => src.includes(`{ id: "${id}", group: "events"`)));
  const head = src.slice(src.indexOf("function adminHead"), src.indexOf("function adminHead") + 9000);
  const evBranch = head.indexOf('pane.group === "events"');
  check("ADMIN-CLARITY 6: the head gives the events group the all-directorates sentence, before the directorate-only one",
    evBranch > -1 &&
    head.indexOf("Director. Access includes all directorates.", evBranch) > evBranch &&
    head.indexOf("Director. Access includes all directorates.", evBranch) < head.indexOf("Director. This page shows", evBranch));
}

/* AUDIT-13 · the CSV, the Edit One Resource form, the card's pop-up and the Mock describe one set of columns. The server's
   list is read from its own answer; the two client lists are cut from app.js. */
{
  await signIn(SUPER, SUPER_PW);
  const csvCols = ((await api("adminResourcesCsv", {})) || {}).columns || [];
  const src = fs.readFileSync(path.join(HERE, "../repo/assets/js/app.js"), "utf8");
  const between = (from, to) => { const i = src.indexOf(from), j = i < 0 ? -1 : src.indexOf(to, i); return i < 0 || j < 0 ? "" : src.slice(i, j + to.length); };
  const listSrc = between("var RES_FIELDS = [", "];");
  const fields = listSrc ? new Function(`${listSrc}\nreturn RES_FIELDS;`)() : [];
  const mockSrc = between("var RES_COLS_M = [", "];");
  const mockCols = mockSrc ? new Function(`${mockSrc}\nreturn RES_COLS_M;`)() : [];
  const norm = (a) => [...a].sort().join();
  check("AUDIT-13: the CSV's columns, the form's list and the Mock's columns are one set, and no column is missing a line",
        csvCols.length > 0 && norm(csvCols) === norm(fields.map((x) => x.f)) && norm(csvCols) === norm(mockCols),
        JSON.stringify({ csv: csvCols.length, form: fields.length, mock: mockCols.length, onlyCsv: csvCols.filter((c) => !fields.some((x) => x.f === c)), onlyForm: fields.filter((x) => !csvCols.includes(x.f)).map((x) => x.f) }));
  check("AUDIT-13: every column offered on the card's pop-up is an editable column of the same list",
        fields.filter((x) => x.card).length >= 10 && fields.filter((x) => x.card).every((x) => x.k !== "ro"), JSON.stringify(fields.filter((x) => x.card).map((x) => x.f)));
  const inventory = ["best", "limits", "step", "long", "eligibility", "afterHours", "email", "text", "actLabel", "actUrl", "cost", "campus", "audience", "avail", "modality", "languages", "accessibility"];
  check("AUDIT-13: the fields the item names as missing are all offered as editable", inventory.every((f) => { const x = fields.find((y) => y.f === f); return x && x.k !== "ro"; }),
        JSON.stringify(inventory.filter((f) => { const x = fields.find((y) => y.f === f); return !x || x.k === "ro"; })));
  const word = between("var RES_WORD = {", "\n    };"), why = between("var RES_WHY = {", "\n    };");
  check("AUDIT-13: every column has its word, and every read-only column its reason",
        fields.every((x) => word.includes(`  ${/^[a-z]+$/i.test(x.f) ? x.f : `"${x.f}"`}: function`) || x.k === "topics") && fields.filter((x) => x.k === "ro").every((x) => why.includes(`  ${x.f}: function`)),
        JSON.stringify(fields.filter((x) => !word.includes(`  ${x.f}: function`) && x.k !== "topics").map((x) => x.f)));
}

/* ==================================================================================
   AUDIT-7 · a goal ends in one state, and saving applies the same deadline as reading

   Each pair is a real overlap (the rig's seam: both requests read, then turn 1 writes, then turn 2). The deadline cases
   need a goal already past its day and still active, which no action can make, so they run in a database of their own,
   as AUDIT-5's do.
   ================================================================================== */
async function audit7DirectRig(root) {
  const imp = (rel) => import(new URL(rel, root).href);
  const db = await imp("netlify/lib/db.mjs");
  const { sql } = db;
  const { makeCredential } = await imp("netlify/lib/auth.mjs");
  const { chiDay, addDays } = await imp("netlify/lib/rewards.mjs");
  const { default: handler } = await imp("netlify/functions/api.mjs");
  const call = async (cookie, action, body = {}) => {
    const res = await handler(new Request("http://127.0.0.1:8888/api", { method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ action, ...body }) }), {});
    const set = (typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""])
      /* CF-1, 30 November 2026 — the session cookie is __Host-bsi_sess now; the
         legacy name is still read as a fallback, so both are taken here. */
      .find((c) => c.startsWith("__Host-bsi_sess=") || c.startsWith("bsi_sess=")) || "";
    let json = {};
    try { json = JSON.parse(await res.text()); } catch { json = {}; }
    return { json, cookie: set ? set.split(";")[0] : cookie };
  };
  const PW = "local-audit7-direct", D = "delta-goals@example.org";
  const c = await makeCredential(PW);
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${D}, 'Goal Example', 'director', TRUE, FALSE)`;
  await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations) VALUES (${D}, 'own', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
  const r0 = await call("", "login", { username: D, password: PW });
  const ck = r0.cookie;
  if ((await call(ck, "noticeState")).json.outstanding) await call(ck, "acceptNotice");
  const today = chiDay(), yesterday = addDays(today, -1), later = addDays(today, 7);
  /* GOAL-GRACE, 11 November 2026: a goal one day past its deadline is INSIDE the default
     3-day grace and a save there is accepted by design (suite_goals proves that side).
     These cases are about a deadline that has fully passed, so their goals are due five
     days back — past the deadline and past the grace a fresh database defaults to. */
  const past = addDays(today, -5);
  const goal = (id, due) => sql`INSERT INTO goals (id, username, title, due, started, set_by) VALUES (${id}, ${D}, ${id}, ${due}::date, ${yesterday}::date, ${D})`;
  const row = async (id) => (await sql`SELECT state, pct FROM goals WHERE id = ${id}`)[0] || {};
  const count = async (id) => (await sql`SELECT COUNT(*)::int AS n FROM goal_updates WHERE goal_id = ${id}`)[0].n;
  const out = { local: db.isLocal() === true, signedIn: r0.json.ok === true };
  await goal("g-unread", past);
  out.unread = (await call(ck, "saveGoalUpdate", { goalId: "g-unread", complete: true })).json;
  out.unreadRow = await row("g-unread"); out.unreadUpdates = await count("g-unread");
  await goal("g-read", past);
  await call(ck, "myGoals");
  out.read = (await call(ck, "saveGoalUpdate", { goalId: "g-read", complete: true })).json;
  out.readRow = await row("g-read");
  await goal("g-progress", past);
  out.progress = (await call(ck, "saveGoalUpdate", { goalId: "g-progress", pct: 50 })).json;
  await goal("g-revive", past);
  out.revive = (await call(ck, "adminEditGoal", { goalId: "g-revive", due: later })).json;
  out.reviveRow = await row("g-revive");
  await goal("g-today", today);
  out.dueToday = (await call(ck, "saveGoalUpdate", { goalId: "g-today", complete: true })).json;
  out.dueTodayRow = await row("g-today");
  /* AUDIT-14 · a clear leaves the hours cleared when a profile holds both spellings */
  const S7 = "sierra-hours@example.org", H7 = "hotel-hours@example.org", O7 = "oscar-hours@example.org";
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${S7}, 'Super Example', 'super', TRUE, FALSE)`;
  await sql`INSERT INTO credentials (username, kind, algo, hash, salt, iterations) VALUES (${S7}, 'own', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
  const both = JSON.stringify({ minHrs: "5", minHours: "2", maxHrs: "9", maxHours: "3" }), onlyOld = JSON.stringify({ minHours: "2", maxHours: "3" });
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${H7}, 'Both Spellings', 'member', TRUE, FALSE, ${both}::jsonb)`;
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${O7}, 'Old Spelling', 'member', TRUE, FALSE, ${onlyOld}::jsonb)`;
  const r7 = await call("", "login", { username: S7, password: PW });
  const ck7 = r7.cookie;
  if ((await call(ck7, "noticeState")).json.outstanding) await call(ck7, "acceptNotice");
  const hoursOf = async (u) => { const p = ((await call(ck7, "directory")).json.people || []).find((x) => x.email === u) || {}; return [p.minHours, p.maxHours]; };
  out.hoursBefore = await hoursOf(H7);
  out.hoursClearMin = (await call(ck7, "adminSavePerson", { username: H7, fields: { minHrs: "" } })).json.ok;
  out.hoursAfterMin = await hoursOf(H7);
  out.hoursClearMax = (await call(ck7, "adminSavePerson", { username: H7, fields: { maxHrs: "" } })).json.ok;
  out.hoursAfterMax = await hoursOf(H7);
  out.storedAfter = (await sql`SELECT profile FROM people WHERE username = ${H7}`)[0].profile;
  out.oldShown = await hoursOf(O7);
  await call(ck7, "adminSavePerson", { username: O7, fields: { pronouns: "they/them" } });
  out.oldStillShown = await hoursOf(O7);
  await call(ck7, "adminSavePerson", { username: O7, fields: { minHrs: "4" } });
  out.oldEdited = await hoursOf(O7);
  out.oldStored = (await sql`SELECT profile FROM people WHERE username = ${O7}`)[0].profile;
  console.log("AUDIT7-DIRECT " + JSON.stringify(out));
}
{
  const OWNER = "audit7-owner@example.org";
  await makeAccount({ username: OWNER, name: "Goal Example", password: "local-audit7-1" });
  await signIn(SUPER, SUPER_PW);
  const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const listed = async () => { const g = ((await api("adminGoalsFor", { username: OWNER })) || {}).goals || {}; return [...(g.cur || []), ...(g.past || [])]; };
  let made = 0;
  const addGoal = async () => {
    const title = `Audit Seven Goal ${++made}`;
    await api("adminAddGoals", { rows: [{ username: OWNER, title, due }] });
    return ((await listed()).find((g) => g.title === title) || {}).id || "";
  };
  const at = async (id) => (await listed()).find((g) => g.id === id) || null;
  let pairs = 0;
  const overlap = (first, second) => {
    const key = `audit7-${++pairs}`;
    return Promise.all([api(first[0], { ...first[1], _rigOverlap: { key, turn: 1 } }), api(second[0], { ...second[1], _rigOverlap: { key, turn: 2 } })]);
  };
  const ended = fmtOfGoals("srv:goals:goal-has-ended"), gone = fmtOfGoals("srv:goals:no-such-goal");
  const show = (o) => JSON.stringify(o).slice(0, 400);

  const a1 = await addGoal();
  const [c1, p1] = await overlap(["saveGoalUpdate", { goalId: a1, complete: true }], ["saveGoalUpdate", { goalId: a1, pct: 40 }]);
  const g1 = await at(a1);
  check("AUDIT-7: completion writes first and progress overlaps it — Complete at 100%, and the progress is refused with the sentence the sequential case uses",
        c1.ok === true && p1.ok === false && p1.error === ended && !!g1 && g1.state === "complete" && g1.pct === 100, show([c1.ok, p1, g1]));
  const a2 = await addGoal();
  const [p2, c2] = await overlap(["saveGoalUpdate", { goalId: a2, pct: 40 }], ["saveGoalUpdate", { goalId: a2, complete: true }]);
  const g2 = await at(a2);
  check("AUDIT-7: progress writes first and completion overlaps it — Complete at 100%, and both report what happened",
        p2.ok === true && c2.ok === true && !!g2 && g2.state === "complete" && g2.pct === 100, show([p2.ok, c2.ok, g2]));

  const a3 = await addGoal();
  const [r3, c3] = await overlap(["adminRemoveGoal", { goalId: a3 }], ["saveGoalUpdate", { goalId: a3, complete: true }]);
  check("AUDIT-7: removal writes first and completion overlaps it — the goal stays removed and the completion is refused",
        r3.ok === true && c3.ok === false && c3.error === gone && (await at(a3)) === null, show([r3.ok, c3, await at(a3)]));
  const a4 = await addGoal();
  const [c4, r4] = await overlap(["saveGoalUpdate", { goalId: a4, complete: true }], ["adminRemoveGoal", { goalId: a4 }]);
  check("AUDIT-7: completion writes first and removal overlaps it — the goal is removed, not back in Past Goals as Complete",
        c4.ok === true && r4.ok === true && (await at(a4)) === null, show([c4.ok, r4.ok, await at(a4)]));
  const a5 = await addGoal();
  const [r5, p5] = await overlap(["adminRemoveGoal", { goalId: a5 }], ["saveGoalUpdate", { goalId: a5, pct: 60, body: "Fictional late update" }]);
  check("AUDIT-7: progress overlapping removal is refused too, and does not bring the goal back",
        r5.ok === true && p5.ok === false && p5.error === gone && (await at(a5)) === null, show([r5.ok, p5, await at(a5)]));

  const a6 = await addGoal();
  const [e1, e2] = await overlap(["adminEditGoal", { goalId: a6, title: "Audit Seven Title" }], ["adminEditGoal", { goalId: a6, info: "Audit seven information" }]);
  const g6 = await at(a6);
  check("AUDIT-7: independent edits to a goal's title and its information both persist",
        e1.ok === true && e2.ok === true && !!g6 && g6.title === "Audit Seven Title" && g6.info === "Audit seven information", show([e1, e2, g6]));
  const a7 = await addGoal();
  const [r7, e7] = await overlap(["adminRemoveGoal", { goalId: a7 }], ["adminEditGoal", { goalId: a7, title: "Audit Seven After Removal" }]);
  check("AUDIT-7: an edit overlapping removal is refused, and the goal stays removed",
        r7.ok === true && e7.ok === false && (await at(a7)) === null, show([r7.ok, e7]));

  const a8 = await addGoal();
  const s1 = await api("saveGoalUpdate", { goalId: a8, pct: 25, body: "Fictional progress" });
  const s2 = await api("saveGoalUpdate", { goalId: a8, complete: true });
  const s3 = await api("saveGoalUpdate", { goalId: a8, pct: 10 });
  const g8 = await at(a8);
  check("AUDIT-7: one at a time, as before — progress saves, completion stores 100%, and a later change is refused",
        s1.ok === true && s2.ok === true && s3.ok === false && s3.error === ended && !!g8 && g8.state === "complete" && g8.pct === 100 && (g8.updates || []).length === 2, show([s1.ok, s2.ok, s3, g8]));

  const { spawnSync } = await import("node:child_process");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/DATABASE|^NETLIFY_|^BSI_LOCAL_DB_PATH$|^BSI_COUNT_SQL$/.test(k)));
  env.BSI_LOCAL_DB = "1";
  const root = url.pathToFileURL(path.resolve(HERE, "..") + path.sep).href;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", `await (${audit7DirectRig})(${JSON.stringify(root)});`], { env, encoding: "utf8", timeout: 180000 });
  const line = String(run.stdout || "").split("\n").find((l) => l.startsWith("AUDIT7-DIRECT ")) || "";
  let d = {};
  try { d = line ? JSON.parse(line.slice("AUDIT7-DIRECT ".length)) : {}; } catch { d = {}; }
  const ran = !!line && d.local === true && d.signedIn === true;
  const why = ran ? show(d) : `${show(d)} · ${String(run.stderr || run.stdout || run.error || "").slice(-500)}`;
  check("AUDIT-7: past its deadline and unread: completion is refused with the sentence a read-first attempt gets, and the goal is Not Complete",
        ran && (d.unread || {}).ok === false && d.unread.error === ended && (d.read || {}).error === ended &&
          (d.unreadRow || {}).state === "notcomplete" && (d.readRow || {}).state === "notcomplete" && d.unreadUpdates === 0, why);
  check("AUDIT-7: a progress save on a goal past its deadline gets the same answer", ran && (d.progress || {}).ok === false && d.progress.error === ended, why);
  check("AUDIT-7: moving the deadline of a goal past its day does not revive it", ran && (d.reviveRow || {}).state === "notcomplete", why);
  check("AUDIT-7: a goal due today still completes: its day has not turned", ran && (d.dueToday || {}).ok === true && (d.dueTodayRow || {}).state === "complete" && d.dueTodayRow.pct === 100, why);
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check("AUDIT-14: a profile holding both spellings shows the saved one", ran && eq(d.hoursBefore, ["5", "9"]), why);
  check("AUDIT-14: clearing minimum hours leaves the directory's minimum empty, and the maximum as it was", ran && d.hoursClearMin === true && eq(d.hoursAfterMin, ["", "9"]), why);
  check("AUDIT-14: clearing maximum hours does the same, and neither spelling is left in the stored row", ran && d.hoursClearMax === true && eq(d.hoursAfterMax, ["", ""]) &&
        !["minHrs", "minHours", "maxHrs", "maxHours"].some((k) => k in (d.storedAfter || {})), why);
  check("AUDIT-14: a profile with only the old spelling still shows its hours, through a save to another field", ran && eq(d.oldShown, ["2", "3"]) && eq(d.oldStillShown, ["2", "3"]), why);
  check("AUDIT-14: …until someone edits them: the new value is stored under one name", ran && eq(d.oldEdited, ["4", "3"]) && (d.oldStored || {}).minHrs === "4" && !("minHours" in (d.oldStored || {})) && (d.oldStored || {}).maxHours === "3", why);
}

/* ==================================================================================
   SEC-AUDIT F1 · F2 · F3 — a credential's end forgets the remembered devices, and
   sign-in proves the password before it speaks of the account's state

   The security audit of 12 November 2026 (SECURITY-CONNECT.md in the audit folder)
   confirmed three defects in the credential lifecycle ON THE RIG, and no suite could
   see any of them: the sections above drove resets, remembered devices and
   deactivations, but never the three together.

   F1 — setOwnPassword and adminResetPassword deleted every SESSION and never the
   `rem:` rows, so a remembered device minted a fresh session after the very change
   that was supposed to end it — and, after an admin reset, without ever entering the
   reset code or setting a new password.
   F2 — adminSetActive's deactivation swept sessions in the same statement and never
   the `rem:` rows either. Read-side checks on `active` made the token useless while
   the account was off — and a deactivate, reactivate cycle brought it back to life.
   F3 — login tested `active` BEFORE the password and answered the inactive sentence
   where an unknown address hears the generic one, so anybody could probe which
   addresses hold deactivated accounts. The Mock's login has always asked the
   password first; the server had drifted from its own twin.

   THE TRAP THIS SECTION IS WRITTEN AROUND: `resume` SPENDS the token it is handed —
   useRememberRow deletes the row on read, before the active check. A test that
   resumed a token while its account was off and then expected it dead after
   reactivation would pass with no fix at all. So the F2 account carries TWO
   remembered devices: one to spend on the while-off control, one kept untouched for
   the assertion the fix has to earn.
   The two sentences are read out of netlify/functions/api.mjs, their one home, the
   way this suite already reads the goal sentences out of goals.mjs — retyped here,
   they would keep passing after the real ones changed.
   ================================================================================== */
const msgSentence = (key) => {
  const src = fs.readFileSync(path.join(HERE, "../netlify/functions/api.mjs"), "utf8");
  /* The MSG entries are getters since 10 December 2026 (Connect audit set F3, gap
     G-B2): each reads its srv: key through fmt at refusal time, because the table is
     evaluated at module load, before primeSrvText has read the saved wordings. The
     built-in default is the fmt call's second argument, so the reader looks there
     first and falls back to the plain table shape it was written for. */
  const g = new RegExp("get " + key + "\\(\\)\\s*\\{\\s*return fmt\\(\"[^\"]+\",\\s*\"([^\"]+)\"").exec(src);
  if (g) return g[1];
  const m = new RegExp(key + ":\\s*\"([^\"]+)\"").exec(src);
  return m ? m[1] : `(no such sentence: ${key})`;
};
const SENT_GENERIC = msgSentence("badLogin");
const SENT_INACTIVE = msgSentence("inactive");
const SENT_EXPIRED = (fs.readFileSync(path.join(HERE, "../netlify/functions/api.mjs"), "utf8").match(/"(That sign-in has expired\.)"/) || [])[1] || "(no such sentence: the expired answer)";

/* ---- F1, the owner's own change ---- */
const REM_OWN = "safety-rem-own@wisc.edu", REM_OWN_PW = "local-safety-11", REM_OWN_PW2 = "local-safety-12";
await signIn(SUPER, SUPER_PW);
await makeAccount({ username: REM_OWN, name: "Rem Own", tier: "member", password: REM_OWN_PW });
forget();
const ownLogin = await api("login", { username: REM_OWN, password: REM_OWN_PW, remember: true });
check("SEC-F1: the remembered sign-in issues a device token", ownLogin.ok === true && String(ownLogin.remember || "").length > 20, JSON.stringify(ownLogin).slice(0, 220));
if ((await api("noticeState")).outstanding) await api("acceptNotice");
const ownRotated = ownLogin.ok ? await api("resume", { remember: ownLogin.remember }) : { ok: false };
check("SEC-F1: the token resumes before anything changes (the control)", ownRotated.ok === true && String(ownRotated.remember || "").length > 20, JSON.stringify(ownRotated).slice(0, 220));
await signIn(REM_OWN, REM_OWN_PW);
const ownChanged = await api("changePassword", { current: REM_OWN_PW, next: REM_OWN_PW2 });
check("SEC-F1: the member changes their own password", ownChanged.ok === true, JSON.stringify(ownChanged).slice(0, 220));
forget();
const ownAfter = ownRotated.ok ? await api("resume", { remember: ownRotated.remember }) : { ok: true };
check("SEC-F1: the remembered device is dead after the owner's own password change", ownAfter.ok === false, JSON.stringify(ownAfter).slice(0, 220));
check("SEC-F1: the account itself still signs in, with the new password", (await signIn(REM_OWN, REM_OWN_PW2)).ok === true);

/* ---- F1, an admin's reset ---- */
const REM_RST = "safety-rem-reset@wisc.edu", REM_RST_PW = "local-safety-13";
await signIn(SUPER, SUPER_PW);
await makeAccount({ username: REM_RST, name: "Rem Reset", tier: "member", password: REM_RST_PW });
forget();
const rstLogin = await api("login", { username: REM_RST, password: REM_RST_PW, remember: true });
if ((await api("noticeState")).outstanding) await api("acceptNotice");
const rstRotated = rstLogin.ok ? await api("resume", { remember: rstLogin.remember }) : { ok: false };
check("SEC-F1: the reset target's token resumes before the reset (the control)", rstRotated.ok === true && String(rstRotated.remember || "").length > 20, JSON.stringify(rstRotated).slice(0, 220));
await signIn(SUPER, SUPER_PW);
const rstDone = await api("adminResetPassword", { username: REM_RST });
check("SEC-F1: a super admin resets the member's password and is handed the code", rstDone.ok === true && /^\d{6}$/.test(String(rstDone.starter || "")), JSON.stringify(rstDone).slice(0, 220));
forget();
const rstAfter = rstRotated.ok ? await api("resume", { remember: rstRotated.remember }) : { ok: true };
check("SEC-F1: the remembered device is dead after the admin reset — it cannot walk past the code", rstAfter.ok === false, JSON.stringify(rstAfter).slice(0, 220));
check("SEC-F1: the reset code itself still signs the member in", rstDone.ok === true && (await signIn(REM_RST, String(rstDone.starter))).ok === true);

/* ---- F2, deactivation and reactivation ---- */
const REM_OFF = "safety-rem-off@wisc.edu", REM_OFF_PW = "local-safety-14";
await signIn(SUPER, SUPER_PW);
await makeAccount({ username: REM_OFF, name: "Rem Off", tier: "member", password: REM_OFF_PW });
forget();
const offLoginKept = await api("login", { username: REM_OFF, password: REM_OFF_PW, remember: true });
if ((await api("noticeState")).outstanding) await api("acceptNotice");
forget();
const offLoginSpent = await api("login", { username: REM_OFF, password: REM_OFF_PW, remember: true });
check("SEC-F2: two devices are remembered for the one account", offLoginKept.ok === true && offLoginSpent.ok === true &&
      !!offLoginKept.remember && !!offLoginSpent.remember && offLoginKept.remember !== offLoginSpent.remember,
      JSON.stringify({ kept: offLoginKept.ok, spent: offLoginSpent.ok }).slice(0, 220));
await signIn(SUPER, SUPER_PW);
const offPaused = await api("adminSetActive", { username: REM_OFF, active: false });
check("SEC-F2: the account is deactivated", offPaused.ok === true, JSON.stringify(offPaused).slice(0, 220));
forget();
const offWhile = offLoginSpent.ok ? await api("resume", { remember: offLoginSpent.remember }) : { ok: true };
/* The while-off answer is the EXPIRED sentence, not the inactive one — and that is the
   fix showing itself one step early. Unfixed, the row survived deactivation and resume
   reached the active check, which refused it as "not active" (the audit's probe saw
   exactly that). Fixed, the row is deleted by the deactivation itself, so there is
   nothing left to refuse: the token reads as spent. Refused either way — but only the
   fixed code has nothing to revive at reactivation, which the next checks prove. */
check("SEC-F2: while the account is off, the spent device's token already reads as expired — deactivation deleted it", offWhile.ok === false && offWhile.error === SENT_EXPIRED, JSON.stringify(offWhile).slice(0, 220));
await signIn(SUPER, SUPER_PW);
const offBack = await api("adminSetActive", { username: REM_OFF, active: true });
check("SEC-F2: the account is reactivated", offBack.ok === true, JSON.stringify(offBack).slice(0, 220));
forget();
const offAfter = offLoginKept.ok ? await api("resume", { remember: offLoginKept.remember }) : { ok: true };
check("SEC-F2: the untouched device does NOT come back with the account — deactivation forgot it", offAfter.ok === false, JSON.stringify(offAfter).slice(0, 220));
check("SEC-F2: the member signs in with their password again after reactivation", (await signIn(REM_OFF, REM_OFF_PW)).ok === true);

/* ---- F3, the sign-in oracle ---- */
const ORACLE = "safety-oracle@wisc.edu", ORACLE_PW = "local-safety-15";
await signIn(SUPER, SUPER_PW);
await makeAccount({ username: ORACLE, name: "Signin Oracle", tier: "member", password: ORACLE_PW });
const oracleOff = await api("adminSetActive", { username: ORACLE, active: false });
check("SEC-F3: the oracle account is deactivated for the test", oracleOff.ok === true, JSON.stringify(oracleOff).slice(0, 220));
forget();
const ghostWrong = await api("login", { username: "safety-ghost@wisc.edu", password: "not-the-password-1" });
const offWrong = await api("login", { username: ORACLE, password: "not-the-password-1" });
check("SEC-F3: a wrong password against a deactivated account hears the generic sentence — the unknown address's, word for word",
      offWrong.ok === false && offWrong.error === ghostWrong.error && offWrong.error === SENT_GENERIC,
      JSON.stringify({ ghost: ghostWrong.error, off: offWrong.error }).slice(0, 220));
const offRight = await api("login", { username: ORACLE, password: ORACLE_PW });
check("SEC-F3: the correct password is told the account is inactive", offRight.ok === false && offRight.error === SENT_INACTIVE, JSON.stringify(offRight).slice(0, 220));

console.log(`\n${pass} passed, ${fail} failed\n`);
