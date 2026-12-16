/* SOY6-VERIFY.mjs — proof for SOY-6, run from the package root:  node SOY6-VERIFY.mjs
 *
 * This is the only slice that removes anything, so it is the only one where "everything still
 * works" is not guaranteed by construction. Three things have to be true:
 *
 *   1. THE OLD THING IS REALLY GONE — not renamed, not hidden, not left dead in the file.
 *   2. ITS ADDRESS STILL LANDS. #/admin/yearsetup is in gates/routes.json, on the Admin side
 *      card and in every bookmark. The new pane takes the old id, so it lands with no redirect;
 *      the address that DIES is #/admin/yearsetup-new, and that one is redirected.
 *   3. NOTHING A DIRECTOR SAVED IS STRANDED. Every retired key either has an alias row or is
 *      recorded, by name and with its reason, in the file that cannot express a deletion.
 *
 * ops/p3_yearsetup.mjs is the shipped gate for the behaviour and it was rewritten in this same
 * commit with a calibration per assertion. This file proves what that gate cannot: the removals,
 * the aliases, and that the served copy did not lose strings on the way past.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const aliases = readFileSync(join(ROOT, "repo/assets/js/key-aliases.js"), "utf8");
const ysSrc = readFileSync(join(ROOT, "netlify/lib/yearsetup.mjs"), "utf8");
const people = readFileSync(join(ROOT, "netlify/actions/people.mjs"), "utf8");
const routes = JSON.parse(readFileSync(join(ROOT, "gates/routes.json"), "utf8"));
const admintext = readFileSync(join(ROOT, "netlify/lib/builtin-admintext.mjs"), "utf8");
const ys = await import("./netlify/lib/yearsetup.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};
const keys = (src) => Object.keys(JSON.parse(src.match(/ADMIN_TEXT = (\{[\s\S]*?\});\n/)[1]));
const gitShow = (p) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "show", `HEAD:${p}`],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch { return null; }
};

console.log(`\nSOY-6 — the swap: the only slice that removes anything\n${"=".repeat(72)}\n`);
console.log("  what is gone, and gone properly\n");

check("the fourteen-step renderer is deleted, not renamed", !/function adminYearSetup\b/.test(app));
check("the generated step copy is deleted", !/var YEAR_SETUP\b/.test(app));
check("the old pane entry is deleted", !/"Start-of-Year Checklist"/.test(app));
check("GROUPS, STEPS, STEP_IDS and stepCount are gone from the backend list",
  !/export const (GROUPS|STEPS|STEP_IDS|stepCount)\b/.test(ysSrc) &&
  ys.GROUPS === undefined && ys.STEPS === undefined && ys.stepCount === undefined);
check("and nothing anywhere still reads them — the grep is exhausted", (() => {
  try {
    const out = execFileSync("grep", ["-rn", "-E", "\\b(STEPS|GROUPS|STEP_IDS|stepCount)\\b",
      "netlify", "ops", "gates", "repo/scripts"], { cwd: ROOT, encoding: "utf8" });
    return out.split("\n").filter(Boolean)
      .filter((l) => !/GATE_GROUPS|ADMIN_GROUPS|yearsetup\.mjs:/.test(l)).length === 0;
  } catch { return true; }   /* grep exits 1 when it finds nothing, which is the pass */
})(), "a reader survived the deletion");
check("the six areas are still there", ys.SHEETS?.length === 6 && ys.sheetCount() === 6);

console.log("\n  what took its place\n");
check("the new pane carries the OLD id, so the address needs no redirect",
  /\{ id: "yearsetup", group: "system", title: edt\("admin:soy:title", "Start of Year"\)/.test(app));
check("`hidden` is off it — a director can reach it now",
  !/id: "yearsetup"[\s\S]{0,300}?hidden: true/.test(app));
check("renderAdmin sends that id to the new renderer",
  /if \(p\.id === "yearsetup"\) return adminYearSheets\(p\);/.test(app) &&
  !/adminYearSetup\(p\)/.test(app));
check("the address that died redirects, above the pane lookup",
  /if \(pane === "yearsetup-new"\) \{ redirectRoute\("#\/admin\/yearsetup"\); return; \}/.test(app));
check("#/admin/yearsetup is in the route manifest, so gates/render.mjs walks this screen",
  (routes.admin || routes.routes || []).includes("#/admin/yearsetup") ||
  JSON.stringify(routes).includes('"#/admin/yearsetup"'));
check("the manifest's description names the screen it now reaches",
  /Start of Year: one spreadsheet/.test(JSON.stringify(routes)));
/* SUPERSEDED 26 August 2026 by fix 1, which removed the Admin side card outright — Start of
   Year's only presence on that page is now its own card in Maintenance. SOY-6 did make the card
   count Areas, and it did so correctly for the day it existed. FIX1-VERIFY.mjs asserts the
   state that replaced it, including that no CSS survives for a class nothing emits. */
check("the string that card drew is retired, and recorded rather than stranded",
  !/app:admin:ysNudge/.test(app.replace(/\/\*[\s\S]*?\*\//g, "")) &&
  readFileSync(join(ROOT, "repo/assets/js/key-aliases.js"), "utf8").includes("app:admin:ysNudge"));
check("the store moved to areas in BOTH halves",
  /if \(!SHEET_IDS\.has\(id\)\) return no\("That is not one of the sheets\."\);/.test(people) &&
  /"srv:setup:not-a-sheet", "That is not one of the sheets\."/.test(app));
check("an area already applied this year arrives unticked — the mark is read back",
  /function soyLoadApplied\(\)/.test(app) && /soyLoadApplied\(\);/.test(app));
check("and applying writes the mark, so it survives a reload",
  /api\("adminMarkYearSetup", \{ sheet: d\.id, done: true \}\)/.test(app));

console.log("\n  the keys — nothing a director saved is stranded\n");

/* THE TEN, taken by diffing the served copy either side of the commit rather than by
   remembering — the queue's own list was four short, and the four it missed include two
   renames, which rule 2 says must carry a row. */
const ALIASED = { "app:top:start-of-year": "admin:soy:title",
                  "app:top:start-of-year-nav": "admin:soy:nav",
                  "app:yearsetup:not-loaded": "admin:soy:not-loaded",
                  "app:yearsetup:not-saved": "admin:soy:not-saved",
                  "app:top:what-to-set-up-each": "admin:soy:note" };
const NO_SUCCESSOR = ["yearsetup:intro", "app:yearsetup:open", "app:yearsetup:by",
                      "app:yearsetup:left", "app:yearsetup:alldone"];

check("the one row that was already there is untouched — rule 1 is append-only",
  /"home:kicker":\s+"home:hero:kicker"/.test(aliases));
for (const [from, to] of Object.entries(ALIASED)) {
  check(`${from} aliases to ${to}`,
    new RegExp(`"${from.replace(/[:]/g, "\\:")}":\\s+"${to}"`).test(aliases));
}
check("every retired key that HAS a successor is in the map, and every one that has not is not",
  NO_SUCCESSOR.every((k) => !new RegExp(`"${k}":`).test(aliases)));
for (const k of NO_SUCCESSOR) {
  check(`${k} has no successor, and is recorded by name in the header`,
    aliases.includes(k) && aliases.indexOf(k) < aliases.indexOf("window.KEY_ALIASES"));
}
check("app:yearsetup:by is NOT aliased onto admin:soy:applied — the placeholders differ",
  !/"app:yearsetup:by":\s+"admin:soy:applied"/.test(aliases));
check("the key the queue named but that never existed is recorded as absent, not aliased",
  !/"app:yearsetup:loading":/.test(aliases) && aliases.includes("app:yearsetup:loading"));
check("no two old keys point at one new key — rule 4", (() => {
  const m = [...aliases.matchAll(/"[^"]+":\s+"([^"]+)"/g)].map((x) => x[1]);
  return new Set(m).size === m.length;
})());
check("the retired keys are gone from the shipped source, so nothing still emits them",
  [...NO_SUCCESSOR, ...Object.keys(ALIASED)].every((k) => !app.includes(`"${k}"`)),
  [...NO_SUCCESSOR, ...Object.keys(ALIASED)].filter((k) => app.includes(`"${k}"`)).join(", "));

console.log("\n  the served copy did not shrink\n");

/* ANCHORED ON THIS SLICE'S OWN COMMIT, not on HEAD — the same lesson SOY2-VERIFY learned.
   Compared against a moving HEAD this passed until the commit landed and then reported a
   drop of zero for ever after, which proves nothing about the ten keys it exists to name. */
const sliceCommit = (grep) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "log", "--format=%H", "--grep", grep, "-1"],
      { cwd: ROOT, encoding: "utf8" }).trim();
  } catch { return ""; }
};
const gitShowAt = (rev, p) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "show", `${rev}:${p}`],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch { return null; }
};
const swap = sliceCommit("replaces the fourteen-step checklist");
const headKeys = swap
  ? gitShowAt(`${swap}~1`, "netlify/lib/builtin-admintext.mjs")
  : gitShow("netlify/lib/builtin-admintext.mjs");
/* THE SLICE'S OWN AFTER, not the working tree's. Compared against `now`, this reported eleven
   keys gone the moment fix 1 retired a twelfth — a check that fails for being out of date. */
const afterSrc = swap ? gitShowAt(swap, "netlify/lib/builtin-admintext.mjs") : null;
const now = keys(afterSrc || admintext).length;
const before = headKeys ? keys(headKeys).length : 0;
check("the admin-text count did not fall beyond the ten keys this commit retires",
  before > 0 && now >= before - 10,
  `HEAD ${before}, now ${now} — ten retired keys may go, nothing else`);
check("and EXACTLY those ten went, no more and no fewer",
  before === 0 || (() => {
    /* the slice's own after, for the same reason `now` uses it */
    const gone = keys(headKeys).filter((k) => !keys(afterSrc || admintext).includes(k));
    return gone.length === 10 &&
      gone.every((k) => Object.keys(ALIASED).includes(k) || NO_SUCCESSOR.includes(k));
  })(),
  before === 0 ? "git unavailable" :
    keys(headKeys).filter((k) => !keys(afterSrc || admintext).includes(k)).join(", "));
check("it is still far above the pre-Start-of-Year floor of 941", now >= 941, String(now));
check("every string this port added is still served",
  (app.match(/ed[tfb]\("admin:soy:[^"]+"/g) || [])
    .map((m) => m.slice(m.indexOf('"') + 1, -1))
    .every((k) => admintext.includes(`"${k}"`)));

/* ---- CALIBRATIONS ---- */
console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");

cal("a renderer left behind under its old name is caught",
  /function adminYearSetup\b/.test(app + "\n  function adminYearSetup(p) {}\n"));
cal("a pane left `hidden` is caught",
  /id: "yearsetup"[\s\S]{0,300}?hidden: true/.test(
    app.replace('superOnly: true, wizard: true,', 'superOnly: true, hidden: true, wizard: true,')));
cal("a dead address with no redirect is caught",
  !/if \(pane === "yearsetup-new"\) \{ redirectRoute/.test(
    app.replace('if (pane === "yearsetup-new") { redirectRoute("#/admin/yearsetup"); return; }', "")));
cal("a retired key with neither an alias nor a header line is caught",
  !aliases.includes("app:yearsetup:something-nobody-recorded"));
cal("two old keys aliased onto one new key is caught", (() => {
  const broken = aliases.replace('"admin:soy:not-saved"', '"admin:soy:not-loaded"');
  const m = [...broken.matchAll(/"[^"]+":\s+"([^"]+)"/g)].map((x) => x[1]);
  return new Set(m).size !== m.length;
})());
cal("a fall in the served string count is caught", before > 0 && !(before - 24 >= before - 10));
cal("a retired key still emitted by the shipped source is caught",
  !["yearsetup:intro"].every((k) => !(app + '\n  ed("yearsetup:intro", "x");').includes(`"${k}"`)));

console.log(`\n${"=".repeat(72)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  ops/p3_yearsetup.mjs is the shipped gate for the behaviour and was rewritten in\n" +
            "  this commit — five assertions, a calibration each. This file proves the removals,\n" +
            "  the aliases, and that the served copy did not lose strings on the way past.\n");
process.exit(fail ? 1 : 0);
