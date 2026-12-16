/* Start of Year, end to end.
 *
 * REWRITTEN 26 August 2026 with SOY-6, and rewritten rather than re-run because three of its
 * assertions were about properties this design deletes. They are worth naming, because two of
 * them would have gone on passing while proving nothing and the third asserted the very thing
 * the redesign removed:
 *
 *   /var YEAR_SETUP = \{\s*groups: …\}/     the copy has no `groups` any more, so the regex
 *                                          fails outright — not the comparison, the MATCH
 *   STEPS.every((s) => /^#\//.test(s.route))  an area has nowhere to go; the work happens on
 *                                          the screen
 *   STEPS.every((s) => (s.what || "").length > 40)   `what` WAS the helper text the 19 August
 *                                          ruling removed. This asserted its presence.
 *
 * Five assertions replace them and each one carries a calibration — a mutation of the same
 * predicate that must go red, because a suite with no calibration proves only that it can
 * print "ok".
 *
 * Run:  node ops/p3_yearsetup.mjs        (SITE= for the deployed site)
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true` and run the start-of-year changeover, which rewrites every person's year and area");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { SHEETS, SHEET_IDS, sheetCount } = await import("../netlify/lib/yearsetup.mjs");
const { ROUTES } = await import("../netlify/functions/api.mjs");
const { APP_JS } = await import("./where.mjs");
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};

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

/* ============================ THE YEAR TURNS OVER IN MADISON, NOT IN UTC ====================
 * DATA-008, 3 September 2026. `acadYear()` read the HOST's clock — `getMonth()`,
 * `getFullYear()` — and Netlify runs UTC, so the academic year turned over at 00:00 UTC on
 * 1 July, which is 19:00 on 30 June in Madison. Five hours in which the site showed the new
 * year's empty progress to somebody sitting in the office on the last evening of the old one,
 * and a completion ticked in that window was filed under the wrong year for ever, because the
 * year is part of the key.
 *
 * BOTH HALVES, HERE, WITH AN INJECTED CLOCK. The server's function is imported; the client's is
 * LIFTED OUT OF app.js AND RUN, the way ops/p17_storedtext.mjs and ops/p18_templatetext.mjs lift
 * theirs — because the browser cannot import server code and a rule that agrees only when
 * somebody reads both copies is not a rule.
 *
 * THE INSTANTS ARE STATED IN UTC and named in Chicago terms, so the case is legible: 2027-07-01
 * 04:59Z is 23:59 on 30 June in Madison (CDT, UTC-5), and 05:00Z is midnight on 1 July. The pair
 * either side of 00:00 UTC is the one the old rule got wrong. A winter boundary is included too,
 * because the offset is UTC-6 then and a rule with a hardcoded five would pass the July cases
 * and fail in January.
 * ========================================================================================== */
{
  const { acadYear: serverAcadYear } = await import("../netlify/lib/store.mjs");
  /* The client's own copy, run rather than read. */
  /* Lifted THROUGH `function acadYear`, not merely through the first closing brace after
     SITE_TZ. 16 September 2026: the year boundary became a named constant with a predicate
     beside it, so a helper now sits between SITE_TZ and acadYear — and a non-greedy match to
     the first `\n  }` stopped at the helper, lifted a block with no acadYear in it, and this
     check died with `acadYear is not defined`. It reported that as a crash rather than as a
     pass, which is the behaviour worth having; a shape-based lift that silently grabbed the
     wrong block would have measured nothing and said so with a tick. */
  const lifted = /var SITE_TZ = [\s\S]*?function acadYear\([\s\S]*?\n  \}/.exec(app);
  check("the site's academic-year rule can be lifted out of app.js and run", !!lifted,
    "the SITE_TZ / acadYear block was not found — this check is measuring nothing");
  const clientAcadYear = lifted ? new Function(`${lifted[0]}\n return acadYear;`)() : () => NaN;

  const CASES = [
    ["23:59 on 30 June in Madison", "2027-07-01T04:59:00Z", 2026],
    ["midnight on 1 July in Madison", "2027-07-01T05:00:00Z", 2027],
    ["midnight UTC on 1 July, which is 19:00 on 30 June in Madison", "2027-07-01T00:00:00Z", 2026],
    ["23:59 on 30 June in Madison, a year later", "2028-07-01T04:59:00Z", 2027],
    ["23:59 on 31 December in Madison, when the offset is six hours", "2027-01-01T05:59:00Z", 2026],
    ["midday on 15 September in Madison", "2026-09-15T17:00:00Z", 2026],
  ];
  for (const [what, iso, want] of CASES) {
    const d = new Date(iso);
    check(`the server says ${want} at ${what}`, serverAcadYear(d) === want,
      `${iso} -> ${serverAcadYear(d)}`);
    check(`and the site says ${want} at ${what}`, clientAcadYear(d) === want,
      `${iso} -> ${clientAcadYear(d)}`);
  }
  /* AND NEITHER READS THE HOST'S CLOCK. The two functions must give the same answer whatever
     zone the machine running this is set to — which is the property the old ones did not have,
     and the reason this suite agreed with the server by accident on a UTC build machine. */
  const boundary = new Date("2027-07-01T00:00:00Z");
  const hostRule = boundary.getMonth() + 1 >= 7 ? boundary.getFullYear() : boundary.getFullYear() - 1;
  check("and at the instant the old rule flipped, both halves still say the old year",
    serverAcadYear(boundary) === 2026 && clientAcadYear(boundary) === 2026,
    `the host clock on this machine would say ${hostRule}`);
}

console.log(`\nStart of Year — ${SITE}\n${"=".repeat(62)}`);
console.log(`  ${sheetCount()} areas\n`);

/* ================================================================= 1 · defined once ===== */

const idsOf = (list) => list.map((s) => s.id);
const uniq = (list) => new Set(idsOf(list)).size === list.length;
check("area ids are unique — a repeat would share a mark", uniq(SHEETS), idsOf(SHEETS).join(", "));

/* ================================================================= 2 · every area acts ==== */

const namesAnAction = (list) => list.every((s) => !!ROUTES[s.action]);
check("every area names an action the backend actually has",
  namesAnAction(SHEETS),
  SHEETS.filter((s) => !ROUTES[s.action]).map((s) => `${s.id} -> ${s.action}`).join(", "));

/* ================================================================= 3 · one list, two halves */

const copyOf = (src) => {
  const m = /var YEAR_SHEETS = (\[[\s\S]*?\n\s*\]);/.exec(src);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
};
const clientCopy = copyOf(app);
check("the site carries a copy it can answer from in demo mode", !!clientCopy,
  "YEAR_SHEETS was not found in the shipped file, or could not be read as data");
check("the copy is identical to the backend's, field for field",
  JSON.stringify(clientCopy) === JSON.stringify(SHEETS),
  clientCopy ? `${clientCopy.length} here, ${SHEETS.length} there` : "unreadable");

check("the screen renders from the reply, not from its own list",
  /function adminYearSheets/.test(app) && /api\("yearSetup", \{\}\)/.test(app));
check("the fourteen-step checklist and its renderer are gone",
  !/function adminYearSetup\b/.test(app) && !/var YEAR_SETUP\b/.test(app) &&
  !/"Start-of-Year Checklist"/.test(app));
check("its address survives the deletion — #/admin/yearsetup reaches the new screen",
  /\{ id: "yearsetup", group: "system", title: edt\("admin:soy:title"/.test(app) &&
  /if \(p\.id === "yearsetup"\) return adminYearSheets\(p\);/.test(app));
check("and the address that died redirects rather than falling through",
  /if \(pane === "yearsetup-new"\) \{ redirectRoute\("#\/admin\/yearsetup"\); return; \}/.test(app));

/* SOY-SPILL-ROLES — his pick of 10 Oct 2026, "Replace; None clears (Recommended)". The year's People sheet is the whole
   roster, so the wizard sends it as a replace: the roles a cell names are the person's whole set and None takes every
   one off. What the importer does with it is proved in ops/suite_areaimport.mjs; these prove the wizard asks for it,
   and that its review draws every role taken away, person by person, on the page and in the wizard alike. */
const peopleReplaces = (src) =>
  /function soyImportBody\(id, apply\) \{[\s\S]*?if \(id === "people"\) body\.spillMode = "replace";[\s\S]*?return body;/.test(src);
check("the year's People sheet is sent as a replace, so its SPILL role column is each person's whole set",
  peopleReplaces(app));
check("…and the review draws every SPILL role it would take away, person by person",
  /return \{ counts: out, spillRm: spillRm,/.test(app) && /'<ul class="soy-rev-rm">' \+ r\.spillRm\.map\(/.test(app));

/* ================================================================= behaviour ============== */

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const c = /bsi_sess=([^;]*)/.exec(sc);
  if (c) jar = `bsi_sess=${c[1]}`;
  const out = await res.json();
  /* The post-sign-in sequence, walked the way a member walks it — see the note this replaced:
     agree only if something is outstanding, so the edit log does not gain a row next to a
     `login`, which ops/p5_editlog.mjs correctly reads as "signing in wrote something". */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}

const USER = "director@wisc.edu";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });

const anon = await api("yearSetup");
check("signed out, it says nothing at all", anon.ok === false && anon.auth === true);

const signedIn = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first, exactly as a real first sign-in
   would; changePassword is on the gate's allowlist, so this is the one call that
   can run. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });

const list = await api("yearSetup");
check("a super admin gets the six areas",
  list.ok === true && (list.sheets || []).length === SHEETS.length,
  JSON.stringify(list).slice(0, 160));
check("it is scoped to the academic year, which follows the July rule",
  list.year === chicagoAcadYear(),
  `year = ${list.year}`);
check("it no longer carries steps or groups — nothing reads them",
  list.steps === undefined && list.groups === undefined);

const marked = await api("adminMarkYearSetup", { sheet: "people", done: true });
check("an area can be marked applied, and the count follows",
  marked.ok === true && marked.remaining === SHEETS.length - 1 && !!marked.done.people,
  JSON.stringify(marked).slice(0, 160));
check("it records who applied it", marked.done.people.by === USER && !!marked.done.people.at);

const reread = await api("yearSetup");
check("the mark is still there on the next visit — which is what makes an area arrive unticked",
  reread.done && !!reread.done.people);

const cleared = await api("adminMarkYearSetup", { sheet: "people", done: false });
check("a mark can be cleared — somebody will apply an area twice in a year",
  cleared.ok === true && cleared.remaining === SHEETS.length && !cleared.done.people);

/* ===== 4 · marking a non-sheet is refused ===== */
const nonsense = await api("adminMarkYearSetup", { sheet: "not-a-real-area", done: true });
check("something that is not an area is refused by name, not stored and forgotten",
  nonsense.ok === false && /not one of the sheets/i.test(nonsense.error || ""), nonsense.error);
const oldStepId = await api("adminMarkYearSetup", { sheet: "roster", done: true });
check("a step id from the old checklist is refused too — the store did not silently inherit them",
  oldStepId.ok === false && /not one of the sheets/i.test(oldStepId.error || ""), oldStepId.error);

/* ===== 5 · a director cannot reach it ===== */
const DIRECTOR = "second-build-account@wisc.edu";
const DIR_PW = "director-build-1";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: DIRECTOR, password: DIR_PW,
                         name: "Build Director", tier: "director", replace: DIRECTOR });
jar = "";
const dirIn = await api("login", { username: DIRECTOR, password: DIR_PW });
/* CF-5: the director completes the remedy too, so the refusals below measure the
   tier and not the gate. */
await api("changePassword", { current: DIR_PW, next: DIR_PW + "-chosen-1" });
check("the second build account signs in as a director",
  dirIn.ok === true && dirIn.user?.tier === "director", JSON.stringify(dirIn).slice(0, 140));
const asDirector = await api("yearSetup");
check("a director is told this is a super admin job",
  asDirector.ok === false && /super admin/i.test(asDirector.error || ""), JSON.stringify(asDirector));
const dirWrite = await api("adminMarkYearSetup", { sheet: "people", done: true });
check("and a director cannot mark an area either",
  dirWrite.ok === false && /super admin/i.test(dirWrite.error || ""), JSON.stringify(dirWrite));

/* ================================================================= calibrations =========== */
console.log("\n  calibrations — each must be caught, or the five above mean nothing\n");

cal("a repeated area id is caught", !uniq([...SHEETS, SHEETS[0]]));
cal("an area naming an action the backend does not have is caught",
  !namesAnAction([...SHEETS, { id: "x", action: "adminImportNothingAtAll" }]));
cal("a client copy that has drifted from the backend is caught",
  JSON.stringify(copyOf(app.replace('"id": "people"', '"id": "peopl"'))) !== JSON.stringify(SHEETS));
cal("a client copy that cannot be found at all is caught",
  copyOf(app.replace("var YEAR_SHEETS = ", "var SOMETHING_ELSE = ")) === null);
cal("marking a non-sheet is REALLY refused, not merely answered",
  nonsense.ok === false && !("done" in nonsense));
cal("the old checklist really is gone from the shipped file, not just renamed",
  /function adminYearSetup\b/.test(app + "\n  function adminYearSetup(p) {}\n"));
cal("a People sheet sent without replace is caught",
  !peopleReplaces(app.replace('if (id === "people") body.spillMode = "replace";', 'if (id === "people") body.spillMode = "add";')));

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
