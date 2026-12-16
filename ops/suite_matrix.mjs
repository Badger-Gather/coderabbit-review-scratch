/* Every action, every tier of caller, once, against the real function.
 *
 * WHY THIS EXISTS, AND WHAT IT IS NOT A COPY OF.
 *
 * `gates/parity.mjs` compares the client's action list against the server's: same names, same
 * shapes, same declared tiers. It reads source. It cannot run a handler, so a handler that
 * THROWS is invisible to it — `spillDesk` called `personOf(session.u)`, a function that exists
 * nowhere, and shipped green on 28 August 2026 while the router turned the ReferenceError into
 * "Something went wrong. Try again." at HTTP 200 for every caller the desk exists for.
 *
 * `ops/p2_smoke.mjs` called every action, but as TWO callers: signed out, and one super admin.
 * So it proved an action answers, and it proved nothing about the four tiers between those two.
 * A route whose `tier` says `super` and whose gate never fires would have passed it. It was
 * RETIRED on 20 October 2026 (archive/tests-20261020/): this grid already drove both of its
 * callers, so the two things it held that this file did not — the `auth: true` flag on a
 * signed-out refusal, and fourteen round trips — moved to the bottom of this file, word for word.
 *
 * THIS IS THE GRID BETWEEN THEM. Five principals — signed out, a member, a director, a director
 * who owns a directorate, a super admin — by every action in `ROUTES`, and two assertions in
 * every cell:
 *
 *   1. THE VERDICT MATCHES THE DECLARED TIER. A caller below the action's tier is refused by the
 *      router's own gate; a caller at or above it is not. "Refused" means one of the five gate
 *      sentences below and nothing else — an action's own validation refusal ("That is not an
 *      area", "no such person") is the handler answering, which is what a caller at or above the
 *      tier is supposed to reach.
 *   2. NO REPLY IS THE GENERIC "Something went wrong. Try again." That sentence is what the
 *      router prints when a handler throws, and it is the one this suite was written for.
 *
 * THE ROUTE LIST IS DERIVED FROM `ROUTES` AND NEVER TYPED OUT. An action added next year is
 * driven by all five principals on the day it lands, with an empty body, without anybody editing
 * this file. `BODIES` below holds the two exceptions and says why each one is there; everything
 * absent from it is called with `{}`, which reaches the handler's own validation — "it validated
 * my input" is the answer that counts, not "it saved something".
 *
 * THE TIER LADDER IS ASSERTED COMPLETE, not assumed. A tier appearing in `ROUTES` that this file
 * has no rung for is a FAILURE that names the tier, never a silently skipped column.
 *
 * THE RATE CEILING, WHICH THIS SUITE IS BIG ENOUGH TO HIT. `ops/p2_smoke.mjs` (now retired) had been passing on
 * a margin of about ten calls against `personPerMinute`, and batch 2 tipped a whole run over by
 * adding two cases — it failed as a dozen unrelated assertions with nothing in the output saying
 * "rate limit". This suite makes five times as many requests, so it counts them, spreads them
 * across five accounts rather than one, and asserts at the bottom that the limiter refused none
 * of them. The local rig raises the per-minute burst twentyfold (netlify/lib/ratelimit.mjs), so
 * the margin is real rather than lucky — and it is printed either way, because the number is
 * what tells the next person how close the next action added takes it.
 *
 * THE SERVER DOORS, LAST. Twenty-three actions are called by a server rather than a person and
 * are opened by a proof, not a session. Each is called unproven thirteen ways — no proof, a wrong
 * key, a wrong secret, a stale signature, a crawler's headers — and must answer exactly as an
 * action that does not exist and be counted nowhere; then one network's signed-out flood, and an
 * unsigned flood bigger than a server's whole minute, must each leave the servers' signed calls
 * answered (XSEC-3, 25 October 2026). Those floods are refused on purpose, so they are counted
 * apart from the ceiling above.
 *
 * Run:  SITE=http://127.0.0.1:8888 node ops/suite_matrix.mjs
 * Through ops/check.mjs it is pointed at a throwaway database of its own.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";
import { signatureBase } from "../netlify/lib/spill-service.mjs";
import { SERVICE_BUCKETS, LIMITS } from "../netlify/lib/ratelimit.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people and save areas over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

/* The route table itself, not a copy of it. */
const { ROUTES } = await import("../netlify/functions/api.mjs");

let pass = 0, fail = 0;
/* A cell's two assertions are counted here and PRINTED under the two headings at the bottom,
   never one line per cell: 1,130 "ok" lines would bury the ten that matter. Every failure is
   named — the action, the caller, and which of the two things went wrong. */
const count = (ok) => { ok ? pass++ : fail++; };
const named = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `  — ${detail}`}`);
};

/* ---------------------------------------------------------------- the wording, by hand
   THE FIVE SENTENCES THE ROUTER REFUSES WITH, WRITTEN OUT RATHER THAN IMPORTED. `MSG` is not
   exported and importing it would make this a mirror assertion — an expectation computed by the
   code under test passes whatever that code does. These are the contract as a member reads it,
   and a change to any of them should break this suite and be looked at. */
const SESSION_END = "Your session ended. Sign in to continue.";
const DIRECTORS   = "This page is for directors.";
const SUPER_ONLY  = "This is a super admin job.";
const AREA_UNSET  = "Your directorate is not set, so there is no page to edit. A super admin can set it.";
const AREA_OTHER  = "You can edit your own directorate's page. Ask a super admin for the others.";
const GATE_REFUSALS = new Set([SESSION_END, DIRECTORS, SUPER_ONLY, AREA_UNSET, AREA_OTHER]);

/* The two the router prints when something is wrong with the REQUEST rather than the caller. */
const BROKEN  = "Something went wrong. Try again.";
const UNKNOWN = "Unknown action.";

/* ---------------------------------------------------------------- the ladder
   Five rungs, lowest first. The index IS the level, and a route's declared tier is turned into
   the lowest rung allowed to reach it. `area` sits above `admin` because a directorate page is
   reachable by a director who owns one and refused to a director who owns none — which is a
   real rung between "any director" and "a super admin", and the reason this grid has five
   columns rather than three. */
const LADDER = [
  { key: "anon",     what: "signed out" },
  { key: "member",   what: "a member" },
  { key: "director", what: "a director" },
  { key: "areadir",  what: "a director who owns a directorate" },
  { key: "super",    what: "a super admin" },
];
const MIN_LEVEL = { public: 0, user: 1, admin: 2, area: 3, super: 4 };

/* The directorate the area director owns. One of the six in netlify/lib/store.mjs; named here
   because the request has to say which area it is writing, and the grid needs the caller's own. */
const AREA = "programs";
const AREA_TITLE = "Programs";

/* ---------------------------------------------------------------- the bodies
   Two exceptions, and everything else is `{}`.

   `bootstrap` answers "Unknown action." to a wrong secret — that is its refusal, deliberately
   indistinguishable from an action that does not exist. Called with the rig's real secret and a
   password one character long, it refuses on the password instead, which is a real answer from
   the real handler and writes nothing: the length test sits ABOVE the five deletes (`api.mjs`,
   22 August 2026, "refuse before destroying"). Without this, the one action in the table whose
   refusal is "Unknown action" would have to be exempted by name from the assertion that catches
   an action the router never dispatched.

   `adminSaveArea` is the only `area` route. The area gate reads `body.area` and answers "That is
   not an area." before it ever looks at who is calling, so a call with no area would measure the
   validation and never the gate. */
const BODIES = {
  bootstrap: { secret: fx.BOOTSTRAP_SECRET, username: "matrix-never-created@wisc.edu", password: "x" },
  /* The mail feeder refuses a wrong key with "Unknown action.", the same deliberate shape as
     bootstrap. With the rig's key and `op: "has"` over an empty list it gives a real answer and
     writes nothing. */
  ingestNewsletter: { key: process.env.NEWSLETTER_INGEST_KEY || fx.NEWSLETTER_INGEST_KEY, op: "has", messageIds: [] },
  /* The email sender, the same shape (WELCOME-EMAIL, 8 October 2026): a wrong key is "Unknown action.", and with the rig's
     key `op: "check"` gives a real answer. Its heartbeat is written behind asMaintenance, so no caller's cell leaves a row
     in the change history. */
  mailTransport: { key: process.env.MAIL_TRANSPORT_KEY || fx.MAIL_TRANSPORT_KEY, op: "check" },
  /* The newsletter script's two (addendum 14, 16 October 2026), the same shape: a wrong key is "Unknown action.". With the
     rig's key, no label and a count that is not one are real refusals, each made before the handler writes anything. */
  registerEmailSend: { key: process.env.EMAIL_SENDS_KEY || fx.EMAIL_SENDS_KEY, label: "" },
  markEmailSent: { key: process.env.EMAIL_SENDS_KEY || fx.EMAIL_SENDS_KEY, id: "s-000000000000", count: -1 },
  /* The volunteer backup workbook's door (VOLUNTEER SIGN-UPS, 20 October 2026), the same shape: a wrong key is
     "Unknown action.". With the rig's key, `op: "status"` is a read that writes nothing. */
  volBackup: { key: process.env.VOL_BACKUP_KEY || fx.VOL_BACKUP_KEY, op: "status" },
  adminSaveArea: { area: AREA },
  /* BADGER SPILL (netlify/actions/spill.mjs). Ten of its actions are locked by a request SIGNATURE,
     not a body key, so post() below signs them with the rig's key (ops/fixtures/demo-account.json), and
     the first six bodies give real answers that write nothing: a code that does not exist, an empty
     subject list, a feed cursor past the end, no updates, and two exports (reads). The sign-in step and
     the two director actions answer their own refusals to an empty body — "isn't set up", and a stale
     version — which are real answers from the real handlers, not the router's. */
  spillSsoToken: { client: "badger-spill", code: "matrix-no-such-code", verifier: "m".repeat(43), redirect: "http://127.0.0.1/never" },
  spillAccountStatus: { subjects: [] },
  spillAccountFeed: { since: "9999-12-31T23:59:59.999999Z|p:~", limit: 1 },
  spillReadinessUpdate: { updates: [] },
  spillResourceExport: { since: "matrix" },
  spillTrainingEvents: { since: "matrix" },
  /* An address that is not one (refused before anything is read), a subject nobody has, and a set-up
     token that was never issued: three real refusals that write nothing. */
  spillApplicantAccount: { email: "not an address" },
  spillAccountSetupLink: { sub: "sub_matrix_nobody" },
  /* No agreements: a real answer, `results: []`, that writes nothing. */
  spillPolicyAcceptance: { acceptances: [] },
  /* The onboarding sync's two doors (23 November 2026): no updates and no agreements — real
     answers, `results: []`, that write nothing. */
  spillProfileUpdate: { updates: [] },
  spillAgreementAcceptance: { acceptances: [] },
  spillPolicyDocument: { revision: "0".repeat(64) },
  /* No changes: a real answer, `results: []`, that writes nothing. */
  spillSuspendAccount: { changes: [] },
  /* No updates: a real answer, `results: []`, that writes nothing. */
  spillAppointmentUpdate: { updates: [] },
  /* No subjects: a real answer, `photos: []`, that reads nothing. */
  spillProfilePhoto: { subs: [] },
  /* No photos: a real answer, `results: []`, that writes nothing. */
  spillSetProfilePhoto: { photos: [] },
  spillAccountSetup: { token: "m".repeat(43) },
  /* The public website's two (netlify/actions/public.mjs): a version that matches nothing, so each
     answers in full, and reads only. */
  publicEvents: { since: "matrix" },
  publicTeam: {},
  publicAlumniHistory: {},
  /* No forms: a real answer, `forms: []`, that writes nothing. */
  publicFormDefinitions: { forms: [] },
  publicFormWording: {},
  /* A form nobody has: the signed save door refuses it before anything is written (3 December 2026). */
  publicSaveFormWording: { form: "matrix-no-such-form", actor: "matrix-no-such-subject", changes: {} },
  /* A real form and no references: a real answer, `answers: []`, that writes nothing. */
  publicDeliveryDetail: { form: "workshop-request", refs: [] },
  publicLegalDocuments: {},
  publicWallNotes: {},
  publicResourceExport: { since: "matrix" },
  /* Its sign-in and its form hand-over (netlify/actions/publicsite.mjs, 20 October 2026): a code that was never
     issued, and an answer with no shape. Two real refusals from the handlers, and neither writes anything. */
  publicSsoToken: { client: "badgersupports-public", code: "matrix-no-such-code", verifier: "m".repeat(43), redirect: "http://127.0.0.1/never" },
  /* A subject nobody has: a real, signed `active: false`, and it writes nothing. */
  publicSsoStatus: { client: "badgersupports-public", sub: "matrix-no-such-subject", nonce: "m".repeat(22) },
  publicFormIngest: { ref: "x" },
  /* A piece with no file id is refused before the database is read. */
  publicFormFilePiece: { ref: "x" },
  /* A receipt with a malformed reference reaches its signed handler without writing. */
  publicReceipt: { ref: "x" },
};
const SPILL_SIGNED = new Set(["spillSsoToken", "spillAccountStatus", "spillAccountFeed", "spillReadinessUpdate", "spillResourceExport", "spillTrainingEvents",
  "spillApplicantAccount", "spillAccountSetupLink", "spillPolicyAcceptance", "spillPolicyDocument", "spillSuspendAccount", "spillProfilePhoto", "spillSetProfilePhoto",
  /* The onboarding sync's doors (23 November 2026): signed like every SPILL server door. */
  "spillProfileUpdate", "spillAgreementAcceptance", "spillAppointmentUpdate",
  /* GOOGLE-SIGNIN, 30 October 2026: the shared sign-in quotes, read by SPILL's server (netlify/actions/signin.mjs). */
  "spillSigninQuotes"]);
function spillSignature(raw) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", fx.SPILL_SERVICE_SECRET).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  return { "x-spill-key-id": fx.SPILL_SERVICE_KEY_ID, "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig };
}
/* The public website's door signs the same bytes with its own key and its own headers
   (netlify/lib/public-service.mjs), so a SPILL signature opens nothing there. */
const PUBLIC_SIGNED = new Set(["publicEvents", "publicResourceExport", "publicTeam", "publicWallNotes", "publicAlumniHistory", "publicFormDefinitions", "publicFormWording", "publicSaveFormWording", "publicLegalDocuments", "publicSsoToken", "publicSsoStatus", "publicFormIngest", "publicFormFilePiece", "publicReceipt", "publicNotify", "publicDeliveryDetail",
  /* GOOGLE-SIGNIN, 30 October 2026: the shared sign-in quotes, read by the website's server. */
  "publicSigninQuotes"]);
function publicSignature(raw) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", fx.PUBLIC_SITE_SERVICE_SECRET).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  return { "x-public-key-id": fx.PUBLIC_SITE_SERVICE_KEY_ID, "x-public-timestamp": ts, "x-public-nonce": nonce, "x-public-signature": sig };
}

/* `forget` ends the session it is called with. It is a public action and belongs in the grid;
   the cookie simply has to be re-established afterwards or every cell below it measures a
   signed-out caller wearing another caller's name. */
const RESETS_SESSION = new Set(["forget"]);

/* ---------------------------------------------------------------- the wire */
let REQUESTS = 0;
const LIMITED = [];

async function post(action, body, cookie) {
  REQUESTS++;
  const raw = JSON.stringify({ action, ...body });
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}),
               ...(SPILL_SIGNED.has(action) ? spillSignature(raw) : {}),
               ...(PUBLIC_SIGNED.has(action) ? publicSignature(raw) : {}) },
    body: raw,
  });
  const set = res.headers.get("set-cookie") || "";
  const out = await res.json();
  if (out && out.rateLimited) LIMITED.push(action);
  return { out, cookie: set ? set.split(";")[0] : "" };
}

/* One principal's whole session, including the two things every signed-in caller has to do
   before it can measure anything: sign in, and agree to the privacy notice. The router gates
   every action outside the notice's own allowlist on that agreement, ABOVE the tier check — so a
   principal that has not agreed measures the consent gate in all 113 cells. */
async function signIn(username, password) {
  let first = await post("login", { username, password }, "");
  /* CF-5, 21 November 2026 — every account here arrives with a starting password, so
     must_change stands, and the router gate now holds every action outside the remedy
     until the person chooses their own password. A principal measured before completing
     it would measure the must-change gate in all 113 cells, not the tier ladder. So this
     helper completes the remedy (the re-sign-in at the ladder's end uses the chosen
     password, which the fallback below reaches for). */
  if (!first.out || first.out.ok !== true) {
    first = await post("login", { username, password: password + "-chosen-1" }, "");
    if (!first.out || first.out.ok !== true) return { ok: false, cookie: "", why: JSON.stringify(first.out).slice(0, 200) };
  }
  let cookie = first.cookie;
  const state = await post("noticeState", {}, cookie);
  if (state.out && state.out.outstanding) {
    const acc = await post("acceptNotice", {}, cookie);
    if (acc.cookie) cookie = acc.cookie;
  }
  const ch = await post("changePassword", { current: password, next: password + "-chosen-1" }, cookie);
  if (ch.out && ch.out.ok && ch.cookie) cookie = ch.cookie;
  return { ok: true, cookie, why: "" };
}

console.log(`\nEvery action, every tier of caller — ${SITE}\n${"=".repeat(72)}`);

/* ---------------------------------------------------------------- the principals
   The super admin arrives by `bootstrap`, which is the only door the very first account has.
   Everybody else arrives BY ROSTER UPLOAD, which is how everybody arrives on the real site:
   `bootstrap` refuses once the roster holds more than two accounts, and a suite that reached for
   it would be creating accounts by a route no director has. */
const SUPER_USER = "matrix-super@wisc.edu";
const SUPER_PW = fx.DEMO_PASSWORD;

await post("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: SUPER_USER, password: SUPER_PW,
  name: "Matrix Super", tier: "super", replace: true,
}, "");
const root = await signIn(SUPER_USER, SUPER_PW);
if (!root.ok) {
  console.log(` FAIL  could not sign in as the seeded super admin  — ${root.why}`);
  console.log(`\n${pass} passed, ${fail + 1} failed\n`);
  process.exit(0);
}

const csvCell = (v) => { const t = String(v == null ? "" : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
async function makeAccount({ username, name, tier, password, area = "" }) {
  const csv = "Email,Name,Permission,Starting password,Directorate\n"
    + [username, name, tier, password, area].map(csvCell).join(",") + "\n";
  const r = await post("adminImportPeople", { csv, apply: true, only: [username] }, root.cookie);
  return r.out;
}

const PEOPLE = {
  member:   { username: "matrix-member@wisc.edu",   name: "Mo Member",    tier: "member",   password: "local-matrix-1", area: "" },
  director: { username: "matrix-director@wisc.edu", name: "Dee Director", tier: "director", password: "local-matrix-2", area: "" },
  areadir:  { username: "matrix-areadir@wisc.edu",  name: "Ada Areadir",  tier: "director", password: "local-matrix-3", area: AREA_TITLE },
};

for (const key of ["member", "director", "areadir"]) {
  const made = await makeAccount(PEOPLE[key]);
  named(`the roster upload creates ${LADDER.find((l) => l.key === key).what}`,
    !!made && made.ok === true && made.imported === 1,
    JSON.stringify(made).slice(0, 200));
}

/* THE AREA DIRECTOR REALLY OWNS ONE, ASKED OF THE SERVER RATHER THAN ASSUMED. `profile.area` is
   the field the router resolves the `area` tier from, and it is written by exactly two things: a
   super admin's roster upload with an exact Directorate match, and `adminSetPersonArea`. If the
   upload above quietly failed to set it, every `area` cell in this grid would measure a director
   with no directorate and the column would pass for the wrong reason. */
const seat = await post("adminPerson", { username: PEOPLE.areadir.username }, root.cookie);
named("the area director's directorate is set on the server, not only in this file",
  !!seat.out && seat.out.ok === true && (((seat.out.person || {}).profile || {}).area === AREA),
  JSON.stringify((seat.out || {}).person || seat.out).slice(0, 220));

const SESSIONS = { anon: "", super: root.cookie };
for (const key of ["member", "director", "areadir"]) {
  const s = await signIn(PEOPLE[key].username, PEOPLE[key].password);
  named(`${LADDER.find((l) => l.key === key).what} can sign in and agree to the notice`, s.ok, s.why);
  SESSIONS[key] = s.cookie;
}

/* ---------------------------------------------------------------- the ladder is complete
   A tier in the route table with no rung here would otherwise drop out of the grid in silence,
   which is the same shape as a check that did not run reading like a check that found nothing. */
const NAMES = Object.keys(ROUTES);
const tiersInUse = [...new Set(NAMES.map((n) => String(ROUTES[n].tier)))].sort();
const unknownTiers = tiersInUse.filter((t) => !(t in MIN_LEVEL));
named("every tier the route table declares has a rung on this ladder",
  unknownTiers.length === 0,
  unknownTiers.length
    ? `${unknownTiers.join(", ")} — add the rung to MIN_LEVEL in ops/suite_matrix.mjs, or these actions are being driven against the wrong expectation`
    : "");

console.log("");
console.log(`  actions in the route table      : ${NAMES.length}`);
console.log(`  callers                         : ${LADDER.length}  (${LADDER.map((l) => l.what).join(" · ")})`);
console.log(`  cells driven                    : ${NAMES.length * LADDER.length}`);
console.log(`  tiers declared                  : ${tiersInUse.join(" ")}`);
console.log("");

/* ---------------------------------------------------------------- the grid */
const threw = [];
const wrongVerdict = [];
const unknown = [];
/* The centre door's three actions (netlify/actions/centre.mjs, multi-organisation Phase 5,
   2 December 2026) are the one deliberate exception to the assertion below. This rig's
   instance is instance #1, whose config pins no centre public key, and the Phase 2 parity
   rule says a closed door answers EXACTLY like an unknown action — that answer is the
   proof the door is shut, not a dispatch failure. Their real answers on a pinned instance
   are driven by ops/phase5-probes.mjs and the parity itself by its UW probe, so the three
   names are collected apart here and reported, never silently dropped. */
const CENTRE_CLOSED_DOOR = new Set(["centreStatus", "centreDisable", "centreReinstate"]);
const centreClosed = [];
/* A signed-out refusal has to carry `auth: true`, because that flag is what the client turns into
   signOut() (repo/assets/js/app.js, api()). Without it a member whose session ended sees the sentence
   and stays on a screen that can no longer do anything. Moved from ops/p2_smoke.mjs, 20 Oct 2026. */
const noAuthFlag = [];

for (let level = 0; level < LADDER.length; level++) {
  const rung = LADDER[level];
  for (const name of NAMES) {
    const minimum = MIN_LEVEL[String(ROUTES[name].tier)];
    /* An unknown tier is reported once, above, and its actions are not silently graded against a
       guess. */
    if (minimum === undefined) continue;

    let { out } = await post(name, BODIES[name] || {}, SESSIONS[rung.key]);
    /* A save that mints a new privacy-notice version puts every other principal back behind the
       consent gate, which is not what this cell is measuring. Agree again and ask once more, so
       the grid measures the tier rather than the side effect of an earlier cell. */
    if (out && out.accept === true && rung.key !== "anon") {
      await post("acceptNotice", {}, SESSIONS[rung.key]);
      ({ out } = await post(name, BODIES[name] || {}, SESSIONS[rung.key]));
    }
    if (RESETS_SESSION.has(name) && rung.key !== "anon") {
      const again = await signIn(PEOPLE[rung.key] ? PEOPLE[rung.key].username : SUPER_USER,
                                PEOPLE[rung.key] ? PEOPLE[rung.key].password : SUPER_PW);
      if (again.ok) SESSIONS[rung.key] = again.cookie;
    }

    const body = out || {};
    const error = String(body.error || "");
    const refused = body.ok === false && GATE_REFUSALS.has(error);
    const shouldRefuse = level < minimum;

    /* ASSERTION 1 — the verdict matches the declared tier. */
    const verdictRight = refused === shouldRefuse;
    count(verdictRight);
    if (!verdictRight) {
      wrongVerdict.push(shouldRefuse
        ? `${name} (tier ${ROUTES[name].tier}) was NOT refused for ${rung.what} — ${JSON.stringify(body).slice(0, 120)}`
        : `${name} (tier ${ROUTES[name].tier}) WAS refused for ${rung.what} — "${error}"`);
    }

    /* ASSERTION 2 — nothing answered with the sentence a thrown handler produces. */
    const didThrow = error === BROKEN;
    count(!didThrow);
    if (didThrow) threw.push(`${name} (tier ${ROUTES[name].tier}) threw for ${rung.what} — the router answered "${BROKEN}"`);

    if (error === UNKNOWN) (CENTRE_CLOSED_DOOR.has(name) ? centreClosed : unknown).push(`${name} answered "${UNKNOWN}" to ${rung.what}`);

    /* ASSERTION 3, signed-out cells below the tier only — the refusal is the session one, flagged. */
    if (rung.key === "anon" && shouldRefuse) {
      const flagged = error === SESSION_END && body.auth === true;
      count(flagged);
      if (!flagged) noAuthFlag.push(`${name} (tier ${ROUTES[name].tier}) -> ${JSON.stringify(body).slice(0, 110)}`);
    }
  }
}

/* ---------------------------------------------------------------- the report */
console.log(`Handlers that threw\n${"-".repeat(72)}`);
if (threw.length) threw.forEach((l) => console.log(` FAIL  ${l}`));
else console.log("  ok   no action answered the generic \"Something went wrong\" to any caller");

console.log(`\nVerdicts against the declared tier\n${"-".repeat(72)}`);
if (wrongVerdict.length) wrongVerdict.forEach((l) => console.log(` FAIL  ${l}`));
else console.log("  ok   every action was refused below its tier and reached its handler at or above it");

console.log(`\nActions the router did not dispatch\n${"-".repeat(72)}`);
named("no action in the route table answered \"Unknown action\"",
  unknown.length === 0, unknown.slice(0, 6).join("; "));
named("the centre door answered \"Unknown action\" at every rung — this rig's instance pins no centre key, so the door is closed by design (Phase 5 parity, proved by ops/phase5-probes.mjs)",
  [...CENTRE_CLOSED_DOOR].every((n) => centreClosed.some((l) => l.startsWith(n + " "))),
  centreClosed.slice(0, 6).join("; "));

console.log(`\nSigned-out refusals carry the sign-out flag\n${"-".repeat(72)}`);
named("every action above the public tier told a signed-out caller \"Your session ended\", with auth: true",
  noAuthFlag.length === 0, `${noAuthFlag.length}: ${noAuthFlag.slice(0, 6).join("; ")}`);

/* ---------------------------------------------------------------- round trips
   "It did not throw" is not "it works". Fourteen real writes read back, as the super admin, moved
   from ops/p2_smoke.mjs on 20 October 2026 with their data unchanged — which is why the ids still
   say "smoke". SESSIONS.super, never root.cookie: the grid's `forget` cell ended that session and
   signed in again. */
const rt = async (action, body = {}) => {
  let { out } = await post(action, body, SESSIONS.super);
  if (out && out.accept === true) {
    await post("acceptNotice", {}, SESSIONS.super);
    ({ out } = await post(action, body, SESSIONS.super));
  }
  return out || {};
};
const trip = async (label, fn) => {
  let res;
  try { res = await fn(); } catch (e) { res = `threw ${e.message}`; }
  named(label, res === true, res === false ? "the reply did not match" : String(res));
};
console.log(`\nRound trips\n${"-".repeat(72)}`);
await trip("a preference saves and reads back", async () => {
  const w = await rt("savePref", { key: "view", value: "list" });
  const r = await rt("me");
  return w.prefs?.view === "list" && r.prefs?.view === "list";
});
await trip("progress saves and comes back in `me`", async () => {
  await rt("complete", { moduleId: "smoke", itemId: "one" });
  const r = await rt("me");
  return (r.items || []).includes("smoke:one");
});
await trip("un-ticking removes it", async () => {
  await rt("uncomplete", { moduleId: "smoke", itemId: "one" });
  const r = await rt("me");
  return !(r.items || []).includes("smoke:one");
});
await trip("the directory lists the signed-in person", async () => {
  const r = await rt("directory");
  return (r.people || []).some((p) => p.email === SUPER_USER);
});
await trip("an announcement posts, appears, and deletes", async () => {
  const a = await rt("adminPostAnnouncement", { type: "note", title: "Smoke test", html: "<p>hello</p>" });
  const id = (a.announcements || [])[0]?.id;
  const seen = (await rt("announcements")).announcements || [];
  const d = await rt("adminDeleteAnnouncement", { id });
  return !!id && seen.some((x) => x.id === id) && !(d.announcements || []).some((x) => x.id === id);
});
await trip("a script tag cannot survive an announcement", async () => {
  const a = await rt("adminPostAnnouncement", { title: "XSS", html: '<p onclick="x()">hi</p><script>alert(1)</script><img src=x>' });
  const html = (a.announcements || [])[0]?.html || "";
  await rt("adminDeleteAnnouncement", { id: (a.announcements || [])[0]?.id });
  return !/script|onclick|<img/i.test(html) && /hi/.test(html);
});
await trip("an event saves, is listed, and is withdrawn", async () => {
  const s = await rt("adminSaveEvent", { event: { name: "Smoke event", date: "2026-09-15", type: "workshop", start: "17:00", location: "Union" } });
  const ev = (s.events || []).find((e) => e.name === "Smoke event");
  const w = await rt("adminWithdrawEvent", { id: ev?.id });
  const after = (w.events || []).find((e) => e.id === ev?.id);
  return !!ev && !!ev.startUtc && after?.status === "withdrawn";
});
await trip("the roster reports the signed-in person with a tier", async () => {
  const r = await rt("adminRoster");
  const row = (r.roster || []).find((p) => p.username === SUPER_USER);
  return row?.tier === "super" && row.admin === true;
});
await trip("a roster import dry run writes nothing", async () => {
  const csv = "Email,Name,Permission\nsmoke-person@wisc.edu,Smoke Person,member\n";
  const p = await rt("adminImportPeople", { csv });
  const r = await rt("adminRoster");
  return p.preview === true && p.created === 1
    && p.rows?.[0]?.state === "create"
    && !(r.roster || []).some((x) => x.username === "smoke-person@wisc.edu");
});
await trip("the field registry answers, and the template is built from it", async () => {
  const r = await rt("fieldRegistry");
  const header = String(r.templateCsv || "").trim().split("\n")[0].split(",");
  return r.ok === true && r.fields.length > 0
    && r.fields.every((f) => header.includes(f.label));
});
await trip("the edit layer saves text and reads it back", async () => {
  const w = await rt("adminSaveOverrides", { overrides: { text: { "smoke.key": "<b>edited</b>" } } });
  const r = await rt("overrides");
  return w.ok && r.overrides?.text?.["smoke.key"] === "<b>edited</b>";
});
await trip("a taxonomy in use cannot be removed", async () => {
  const s = await rt("adminSaveEvent", { event: { name: "Taxonomy hold", date: "2026-10-01", type: "workshop", location: "Union" } });
  const ev = (s.events || []).find((e) => e.name === "Taxonomy hold");
  const r = await rt("adminSaveEventTaxonomies", { types: [{ id: "social", label: "Social" }], tags: [] });
  await rt("adminWithdrawEvent", { id: ev?.id });
  return r.ok === false && /workshop/.test(r.error || "");
});
await trip("quick checks refuse a question with no correct answer", async () => {
  const r = await rt("adminSaveQuiz", { key: "smoke:one", quiz: [{ q: "Q?", options: ["a", "b"] }] });
  return r.ok === false && /correct/.test(r.error || "");
});
/* ERR-002: the id is on the RESPONSE HEADER, and two calls carry two different ones. Sent as
   text/plain, the way the browser client sends it. */
await trip("every reply carries its own x-request-id", async () => {
  const call = async () => {
    const res = await fetch(`${SITE}/api`, { method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", cookie: SESSIONS.super },
      body: JSON.stringify({ action: "me" }) });
    await res.json();
    return res.headers.get("x-request-id") || "";
  };
  REQUESTS += 2;
  const a = await call(), b = await call();
  if (!/^[0-9a-f]{6}$/.test(a)) return `first reply carried ${JSON.stringify(a)}`;
  if (!/^[0-9a-f]{6}$/.test(b)) return `second reply carried ${JSON.stringify(b)}`;
  if (a === b) return `both replies carried the same id ${a}`;
  return true;
});

console.log(`\nThe rate ceiling\n${"-".repeat(72)}`);
named(`the limiter refused none of this suite's ${REQUESTS} requests`,
  LIMITED.length === 0,
  `${LIMITED.length} of ${REQUESTS} were refused, starting with ${LIMITED[0]}. Everything else this file `
  + "reports is measuring a refusal rather than an action. Raise the rig's ceiling "
  + "(netlify/lib/ratelimit.mjs, burstCeiling) or split this suite.");

/* ---------------------------------------------------------------- the server doors (XSEC-3)
   TWENTY-THREE ACTIONS ARE CALLED BY A SERVER, NOT A PERSON, and each is opened by a proof: a
   signature (BADGER SPILL, the public website) or a key in the body (the mail feeder, the sender,
   the newsletter script, the volunteer workbook). Until 25 October 2026 the limiter put such a call
   in its server's bucket by the action's NAME, so anybody could send the name unsigned, fill the
   bucket and shut the real server out for the minute, and every one of those calls woke the
   database. The router now proves the call first, without the database; a failure gets what an
   action that does not exist gets and is counted nowhere, and only a proven call is counted in its
   server's bucket (netlify/functions/api.mjs, PROOFS). gates/security.mjs §13 holds the shape of
   that code; this holds what the running router does.

   The action list is SERVICE_BUCKETS itself, never typed out here. Sign-in has its own ceiling
   per network and its own suite (ops/suite_safety.mjs). On Netlify `x-nf-client-connection-ip` is
   written by the edge and no caller can choose it; this rig passes headers through, which is what
   lets one machine stand in for two networks below. These calls go through `door()`, never
   `post()`: every refusal here is deliberate and must not reach LIMITED, which is already read. */
console.log(`\nThe server doors\n${"-".repeat(72)}`);

const SERVICE = Object.keys(SERVICE_BUCKETS);
async function door(action, body, headers = {}) {
  const raw = JSON.stringify({ action, ...body });
  const res = await fetch(`${SITE}/api`, { method: "POST",
    headers: { "content-type": "application/json", ...(typeof headers === "function" ? headers(raw) : headers) },
    body: raw });
  const text = await res.text();
  let out = {};
  try { out = JSON.parse(text); } catch { /* compared as text below */ }
  return { status: res.status, text, out };
}

/* Each door's signature with every part of it a parameter, so that each can be wrong on its own. */
const DOOR_KEYS = {
  spill:  { h: "x-spill",  id: fx.SPILL_SERVICE_KEY_ID,       secret: fx.SPILL_SERVICE_SECRET },
  public: { h: "x-public", id: fx.PUBLIC_SITE_SERVICE_KEY_ID, secret: fx.PUBLIC_SITE_SERVICE_SECRET },
};
function signedBy(d, raw, { secret = d.secret, ts = Math.floor(Date.now() / 1000), over = raw } = {}) {
  const nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(String(ts), nonce, "POST", "/api", over)).digest("base64url");
  return { [`${d.h}-key-id`]: d.id, [`${d.h}-timestamp`]: String(ts), [`${d.h}-nonce`]: nonce, [`${d.h}-signature`]: sig };
}
const bothDoors = (raw, opts) => ({ ...signedBy(DOOR_KEYS.spill, raw, opts), ...signedBy(DOOR_KEYS.public, raw, opts) });

/* THIS SUITE SIGNS EXACTLY WHAT THE ROUTER PROVES BY A SIGNATURE. SPILL_SIGNED and PUBLIC_SIGNED
   above are this file's own lists; an action added to a door's bucket and not to its list would be
   called unsigned by the grid and read as a refusal nobody asked for. */
{
  const bucketOf = (set) => [...new Set([...set].map((a) => SERVICE_BUCKETS[a]))];
  const sb = bucketOf(SPILL_SIGNED), pb = bucketOf(PUBLIC_SIGNED);
  const members = (b) => SERVICE.filter((a) => SERVICE_BUCKETS[a] === b);
  const same = (set, b) => b && members(b).length === set.size && members(b).every((a) => set.has(a));
  named("the actions this suite signs are exactly the actions the router proves by a signature",
    sb.length === 1 && pb.length === 1 && sb[0] !== pb[0] && same(SPILL_SIGNED, sb[0]) && same(PUBLIC_SIGNED, pb[0]),
    `BADGER SPILL's list is in ${JSON.stringify(sb)} and the public website's in ${JSON.stringify(pb)}; `
    + `the router's are ${JSON.stringify(sb.map(members))} and ${JSON.stringify(pb.map(members))}`);
}

const keyed = (a) => Object.prototype.hasOwnProperty.call(BODIES[a] || {}, "key");
const withKey = (a, key) => {
  const b = { ...(BODIES[a] || {}) };
  if (key === undefined) delete b.key;
  else if (keyed(a)) b.key = key;
  return b;
};
const WRONG_KEY = "matrix-not-the-key";
const OTHER_KEYS = [...new Set(SERVICE.filter(keyed).map((a) => BODIES[a].key))];
const otherKey = (a) => OTHER_KEYS.find((k) => k !== (BODIES[a] || {}).key) || WRONG_KEY;
const UNPROVEN = [
  ["no signature and no key",              (a) => [withKey(a), {}]],
  ["a wrong key",                          (a) => [withKey(a, WRONG_KEY), {}]],
  ["another server's key",                 (a) => [withKey(a, otherKey(a)), {}]],
  ["a signature made with a wrong secret", (a) => [withKey(a, WRONG_KEY), (raw) => bothDoors(raw, { secret: "matrix-not-the-secret" })]],
  ["a signature over other bytes",         (a) => [withKey(a, WRONG_KEY), (raw) => bothDoors(raw, { over: raw + " " })]],
  ["a signature ten minutes old",          (a) => [withKey(a, WRONG_KEY), (raw) => bothDoors(raw, { ts: Math.floor(Date.now() / 1000) - 600 })]],
  ["the other door's signature",           (a) => [withKey(a, WRONG_KEY), (raw) => signedBy(SPILL_SIGNED.has(a) ? DOOR_KEYS.public : DOOR_KEYS.spill, raw)]],
  ["a door's key id and no signature",     (a) => [withKey(a, WRONG_KEY), { "x-spill-key-id": DOOR_KEYS.spill.id, "x-public-key-id": DOOR_KEYS.public.id }]],
  /* Headers a caller chooses. None of them is read for this, and these say so on the wire. */
  ["a search crawler's User-Agent",        (a) => [withKey(a, WRONG_KEY), { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }]],
  ["a crawler's From header",              (a) => [withKey(a, WRONG_KEY), { from: "googlebot(at)googlebot.com" }]],
  ["a hostile From header",                (a) => [withKey(a, WRONG_KEY), { from: "\"><script>alert(1)</script>@example.org" }]],
  ["forwarding headers naming this machine", (a) => [withKey(a, WRONG_KEY), { "x-forwarded-for": "127.0.0.1", "x-nf-client-connection-ip": "127.0.0.1", "x-real-ip": "127.0.0.1", forwarded: "for=127.0.0.1" }]],
  ["a bearer token",                       (a) => [withKey(a, WRONG_KEY), { authorization: "Bearer " + crypto.randomBytes(24).toString("base64url") }]],
];

const NOTHING = await door("matrixNoSuchAction", {});
named(`an action that does not exist answers ${JSON.stringify(UNKNOWN)}`,
  NOTHING.out.ok === false && NOTHING.out.error === UNKNOWN, NOTHING.text.slice(0, 200));

const rateNow = async () => (await door("rateStatus", {}, { cookie: SESSIONS.super })).out;
const anonOf = (r) => ((r.people || []).find((p) => p.who === "anon") || { n: 0 }).n;
const before = await rateNow();
for (const [what, make] of UNPROVEN) {
  const replies = await Promise.all(SERVICE.map(async (a) => {
    const [body, headers] = make(a);
    return [a, await door(a, body, headers)];
  }));
  const wrong = replies.filter(([, r]) => r.status !== NOTHING.status || r.text !== NOTHING.text);
  named(`${what}: all ${SERVICE.length} server actions answer as an action that does not exist`, wrong.length === 0,
    `${wrong.length} did not, starting with ${wrong[0] && wrong[0][0]}: ${wrong[0] && wrong[0][1].status} ${wrong[0] && wrong[0][1].text.slice(0, 160)}`);
}
const after = await rateNow();
named(`those ${UNPROVEN.length * SERVICE.length} calls were counted nowhere: the day's total moved by one, the second reading itself`,
  before.ok === true && after.ok === true && before.day === after.day
    && after.site - before.site === 1 && anonOf(after) === anonOf(before),
  before.ok !== true || after.ok !== true ? `the meter did not answer: ${JSON.stringify(before).slice(0, 120)} · ${JSON.stringify(after).slice(0, 120)}`
    : before.day !== after.day ? "the day turned over between the two readings; run again"
    : `the day's total moved by ${after.site - before.site} and signed-out traffic by ${anonOf(after) - anonOf(before)}`);

/* THE RESIDUAL, SAID ON THE WIRE. The router's proof does not spend the nonce (the handler does,
   and refuses a second use), so a captured call replayed inside five minutes passes the proof and
   is counted in its server's bucket before its handler refuses it. That costs the attacker the
   capture, and the bucket is the one the real server is counted in — not anybody else's. */
{
  const body = { subjects: [] };
  const h = spillSignature(JSON.stringify({ action: "spillAccountStatus", ...body }));
  const first = await door("spillAccountStatus", body, h);
  const again = await door("spillAccountStatus", body, h);
  named("a signed call sent twice is answered once, and the second gets what an action that does not exist gets",
    first.out.ok === true && again.text === NOTHING.text, `first ${first.text.slice(0, 120)} · second ${again.text.slice(0, 120)}`);
}

/* ONE NETWORK'S SIGNED-OUT FLOOD DOES NOT SPEND A SERVER'S CALLS FROM THAT NETWORK. Both servers
   leave from shared cloud addresses, so a flood from the same address is the realistic case, not a
   contrived one. The flood runs until the limiter refuses, and every check after it is in the SAME
   clock minute or it proves nothing — so a minute that turns over runs it again once, on a fresh
   address, and a second turn is reported rather than passed. The count it was refused at is this
   rig's ceiling, measured rather than assumed, and the next test is sized from it.
   TEST-NET-2 (RFC 5737): addresses that are never anybody's. */
const minuteNow = () => new Date().toISOString().slice(0, 16);
const fromNet = (net) => ({ "x-nf-client-connection-ip": net });
async function networkFlood(net, otherNet) {
  const start = minuteNow();
  let allowed = 0, refused = 0;
  while (!refused && minuteNow() === start) {
    const batch = await Promise.all(Array.from({ length: 25 }, () => door("noticeDoc", {}, fromNet(net))));
    for (const r of batch) r.out.rateLimited ? refused++ : allowed++;
  }
  if (!refused) return { rolled: true, allowed };
  const still    = await door("noticeDoc", {}, fromNet(net));
  const spill    = await door("spillAccountStatus", { subjects: [] }, (raw) => ({ ...spillSignature(raw), ...fromNet(net) }));
  const pub      = await door("publicEvents", { since: "matrix" }, (raw) => ({ ...publicSignature(raw), ...fromNet(net) }));
  const unsigned = await door("spillAccountStatus", { subjects: [] }, fromNet(net));
  const other    = await door("noticeDoc", {}, fromNet(otherNet));
  return { rolled: minuteNow() !== start, allowed, still, spill, pub, unsigned, other };
}
let flood = await networkFlood("198.51.100.7", "198.51.100.8");
if (flood.rolled) flood = await networkFlood("198.51.100.9", "198.51.100.10");
const answered = (r) => !r.out.rateLimited && r.text !== NOTHING.text;
if (flood.rolled) {
  named("one network's signed-out flood is refused, and checked, inside one clock minute", false,
    `the minute turned over on both attempts (${flood.allowed} calls answered on the second); run again`);
} else {
  named(`one network is refused after ${flood.allowed} signed-out calls in a minute, and is still refused`,
    flood.still.out.rateLimited === true, flood.still.text.slice(0, 160));
  named("BADGER SPILL's signed call from that network is answered", answered(flood.spill), flood.spill.text.slice(0, 160));
  named("the public website's signed call from that network is answered", answered(flood.pub), flood.pub.text.slice(0, 160));
  named("an unsigned server call from that network gets what an action that does not exist gets, not the limiter's refusal",
    flood.unsigned.text === NOTHING.text, flood.unsigned.text.slice(0, 160));
  named("another network is answered", !flood.other.out.rateLimited, flood.other.text.slice(0, 160));
}

/* THE FINDING ITSELF, AS A REGRESSION. More unsigned BADGER SPILL calls in one minute than the
   bucket its signed calls are counted in will take, then a signed call. Sized from the ceiling
   measured above — a proven server's minute is LIMITS.personPerMinute where signed-out traffic's is
   LIMITS.anonPerMinute, and this rig multiplies both alike — so it outgrows whatever multiplier the
   rig is given. Before XSEC-3 the signed call was refused. */
async function unsignedFlood(n) {
  const start = minuteNow();
  let wrong = 0, firstWrong = "";
  for (let sent = 0; sent < n; sent += 50) {
    const batch = await Promise.all(Array.from({ length: Math.min(50, n - sent) }, () => door("spillAccountStatus", { subjects: [] })));
    for (const r of batch) if (r.text !== NOTHING.text) { wrong++; firstWrong = firstWrong || r.text.slice(0, 160); }
  }
  const signed = await door("spillAccountStatus", { subjects: [] }, spillSignature);
  return { rolled: minuteNow() !== start, wrong, firstWrong, signed };
}
if (flood.rolled) {
  named("an unsigned flood cannot shut BADGER SPILL out", false, "not run: the ceiling it is sized from was not measured above");
} else {
  const n = Math.ceil(flood.allowed * LIMITS.personPerMinute / LIMITS.anonPerMinute) + 40;
  let u = await unsignedFlood(n);
  if (u.rolled) u = await unsignedFlood(n);
  if (u.rolled) {
    named("an unsigned flood cannot shut BADGER SPILL out", false, `the minute turned over on both attempts at ${n} calls; run again`);
  } else {
    named(`${n} unsigned BADGER SPILL calls in one minute each get what an action that does not exist gets`,
      u.wrong === 0, `${u.wrong} did not, starting with ${u.firstWrong}`);
    named("and BADGER SPILL's next signed call is answered", answered(u.signed) && u.signed.out.ok === true, u.signed.text.slice(0, 160));
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
