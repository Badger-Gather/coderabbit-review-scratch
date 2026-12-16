/* THE READ-STATE GATE — a failed read never renders as empty (3 December 2026).
 *
 * The shared read-state piece (approved by Nicholas the same day; the same
 * contract is built in Badger SPILL) renders three states distinctly —
 * loading, failed, empty — through BSI.components.readState in
 * repo/assets/js/ui/components.js and readStateHTML/readStateBox in
 * repo/assets/js/app.js. The failed state is the line "This could not be
 * loaded." with a "Try again" button inside the error itself (his rule:
 * errors carry their fix).
 *
 * This gate lifts the READSTATE section out of app.js and RUNS it, then
 * simulates a failed read for every adopted surface — the People directory,
 * Announcements, and Events — and fails if a failed read renders as that
 * surface's empty state, or if the error line or the Try again button is
 * missing. It also pins the wiring: each adopted surface's failed branch
 * must call the piece, and Events must call the component half. A new list
 * surface adopts the piece by adding its empty wording to SURFACES here;
 * this gate is the gate it must pass.
 *
 * No server, no browser, no database — a source check, run by ops/check.mjs.
 */

import fs from "node:fs";
import path from "node:path";
import { APP_JS, REPO } from "./where.mjs";

const app = fs.readFileSync(APP_JS, "utf8");
const components = fs.readFileSync(path.join(REPO, "assets", "js", "ui", "components.js"), "utf8");
const events = fs.readFileSync(path.join(REPO, "assets", "js", "pages", "events.js"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe read-state gate: a failed read never renders as empty\n${"=".repeat(64)}`);

/* ------------------------------------------------------------ lift and run */
const start = app.indexOf("/* READSTATE-START");
const end = app.indexOf("/* READSTATE-END */");
check("the READSTATE section exists in app.js", start >= 0 && end > start);
const section = app.slice(start, end);
const stubs = {
  esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
  edb: (key, text) => text,
  icon: (name) => `<svg data-icon="${name}"></svg>`,
  skelBody: (kind, n) => `<div class="sk-body" data-kind="${kind}">${"<i></i>".repeat(n || 3)}</div>`,
};
const factory = new Function("esc", "edb", "icon", "skelBody",
  `${section}\nreturn { readStateHTML, readStateBox };`);
const { readStateHTML } = factory(stubs.esc, stubs.edb, stubs.icon, stubs.skelBody);
check("readStateHTML runs", typeof readStateHTML === "function");

/* ------------------------------------------------- the three states differ */
const loading = readStateHTML("loading", {});
const failedHTML = readStateHTML("failed", {});
check('loading renders the skeleton, marked data-read-state="loading"',
  loading.includes('data-read-state="loading"') && loading.includes("sk-body"));
check("loading carries neither the failed line nor an empty wording",
  !loading.includes("This could not be loaded.") && !loading.includes('data-read-state="empty"'));
check('failed renders the exact line "This could not be loaded."',
  failedHTML.includes("This could not be loaded."));
check('failed renders a "Try again" button inside the error',
  /<button[^>]*data-read-retry[^>]*>Try again<\/button>/.test(failedHTML));
check('failed is marked data-read-state="failed" with role="alert"',
  failedHTML.includes('data-read-state="failed"') && failedHTML.includes('role="alert"'));

/* -------------------------------------- a failed read, per adopted surface */
const SURFACES = [
  { name: "People directory", empty: "No Matches. Try different search terms." },
  { name: "Announcements", empty: "No Announcements Yet." },
  { name: "Announcements (find)", empty: "No Matching Announcements." },
  { name: "Events", empty: "No Events Here Yet" },
];
for (const s of SURFACES) {
  const f = readStateHTML("failed", { text: s.empty });
  const e = readStateHTML("empty", { text: s.empty });
  check(`${s.name}: a failed read shows the error line and Try again`,
    f.includes("This could not be loaded.") && f.includes("Try again"));
  check(`${s.name}: a failed read does NOT render as the empty state`,
    !f.includes(s.empty) && !f.includes('data-read-state="empty"'), f);
  check(`${s.name}: the empty state keeps its own plain wording, with no error line or retry`,
    e.includes(s.empty) && e.includes('data-read-state="empty"') &&
    !e.includes("This could not be loaded.") && !e.includes("data-read-retry"));
  check(`${s.name}: failed and empty render differently`, f !== e);
}

/* ------------------------------------------------------------- the wiring */
check("People directory: its failed branch calls readStateBox",
  app.includes('readStateBox(wrap, "failed"'));
check("Announcements: its failed branch calls readStateBox",
  app.includes('readStateBox(box, "failed"'));
check("Announcements: its empty states go through readStateHTML",
  app.includes('readStateHTML("empty", { icon: "i-bell"') && app.includes('readStateHTML("empty", { icon: "i-search"'));
check("Events: its failed branch calls the component half, C().readState",
  events.includes("C().readState({") && events.includes('state: "failed"'));

/* ------------------------------------------- the component half, same words */
const rsStart = components.indexOf("function readState(opts)");
check("BSI.components.readState exists in ui/components.js", rsStart >= 0);
const rs = components.slice(rsStart, rsStart + 3000);
check('the component failed state carries the exact line "This could not be loaded."',
  rs.includes('"This could not be loaded."'));
check('the component failed state carries the exact button label "Try again"',
  rs.includes('"Try again"'));
check("the component renders all three states distinctly",
  rs.includes('"loading"') && rs.includes('"failed"') && rs.includes('"empty"') &&
  rs.includes('data: { readState: "loading" }') && rs.includes('data: { readState: "failed" }'));
check("the component is exported", components.includes("readState: readState"));

console.log(`\n${pass} passed, ${fail} failed — the read-state gate`);
if (fail) process.exit(1);
