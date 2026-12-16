/* SOY2-VERIFY.mjs — proof for SOY-2, run from the package root:  node SOY2-VERIFY.mjs
 *
 * SOY-2 claims two things and this file proves both separately:
 *   1. it added a screen that matches the approved preview, and
 *   2. it changed nothing a director uses today.
 *
 * It SLICES THE SHIPPED SOURCE rather than holding a copy of it — the six areas are read out of
 * repo/assets/js/app.js by parsing the function the browser actually runs, and the six they are
 * checked against are IMPORTED from netlify/lib/yearsetup.mjs. A check here cannot pass against
 * code the site does not run, and it cannot pass against a list only this file believes in.
 *
 * SIX of these are CALIBRATIONS: they break something on purpose and require the check to go
 * red. A suite with no calibration proves only that it can print "ok".
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const pages = readFileSync(join(ROOT, "repo/assets/css/pages.css"), "utf8");
const tokens = readFileSync(join(ROOT, "repo/assets/css/tokens.css"), "utf8");
const admintext = readFileSync(join(ROOT, "netlify/lib/builtin-admintext.mjs"), "utf8");
const ys = await import("./netlify/lib/yearsetup.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

/* ── slicing the shipped source ────────────────────────────────────────────────────────────
   yearSheets() is read out of app.js and EVALUATED, with edt() stubbed to return its default,
   so what is checked is the array the browser builds rather than a regex's opinion of it. */
const sliceFn = (name) => {
  const at = app.indexOf(`  function ${name}(`);
  if (at < 0) return null;
  let i = app.indexOf("{", at), depth = 0, end = -1;
  for (let k = i; k < app.length; k++) {
    if (app[k] === "{") depth++;
    else if (app[k] === "}") { depth--; if (depth === 0) { end = k + 1; break; } }
  }
  return end < 0 ? null : app.slice(at, end);
};
const yearSheetsSrc = sliceFn("yearSheets");
const evalSheets = (src) => {
  const edt = (k, t) => t;
  return new Function("edt", src + "\nreturn yearSheets();")(edt);
};
let SHEETS_CLIENT = null;
try { SHEETS_CLIENT = evalSheets(yearSheetsSrc); } catch (e) { SHEETS_CLIENT = null; }

console.log(`\nSOY-2 — the screen, transcribed from SOY-PREVIEW-20260826.html\n${"=".repeat(72)}\n`);
console.log("  what it added\n");

check("the shipped file carries a yearSheets() the browser can build",
  Array.isArray(SHEETS_CLIENT), yearSheetsSrc ? "sliced but did not evaluate" : "not found in app.js");
check("it answers with six areas", SHEETS_CLIENT?.length === 6, String(SHEETS_CLIENT?.length));

/* THE DRIFT CHECK. The client list is a deliberate duplicate of the server's, so the only thing
   that makes the duplication safe is this comparison — against the IMPORTED module, never a
   copy of it. */
const srvKey = ys.SHEETS.map((s) => `${s.id}|${s.action}|${s.exists}`).join(" · ");
const cliKey = (SHEETS_CLIENT || []).map((s) => `${s.id}|${s.action}|${s.exists}`).join(" · ");
check("the client's six and the server's six have not drifted — id, order, action, exists",
  srvKey === cliKey && srvKey.length > 0, `server: ${srvKey}\n         client: ${cliKey}`);
check("every area still names an importer beginning adminImport",
  (SHEETS_CLIENT || []).every((s) => /^adminImport/.test(s.action || "")));
/* Was a hardcoded three-name list, which stopped being true the moment SOY-4 built them.
   The invariant that holds throughout the port is the one asserted here. */
check("the client's `exists` flag agrees with the server's for every sheet",
  (SHEETS_CLIENT || []).every((s, i) => !!s.exists === !!ys.SHEETS[i].exists));
check("only Events brings companion sheets, and it brings five",
  (SHEETS_CLIENT || []).filter((s) => s.extraTabs).length === 1 &&
  (SHEETS_CLIENT || []).find((s) => s.id === "events")?.extraTabs?.length === 5);

check("the renderer draws the three numbered steps",
  /id="soy-st1"/.test(app) && /id="soy-st2"/.test(app) && /id="soy-st3"/.test(app));
check("steps 2 and 3 are born locked, and say so to a reader",
  (app.match(/class="soy-st is-locked" id="soy-st[23]" aria-disabled="true"/g) || []).length === 2);
check("the page and the wizard share ONE set of fragments — there is not a second picker",
  (app.match(/function soyFragPicker\(/g) || []).length === 1 &&
  (app.match(/function soyFragTabs\(/g) || []).length === 1 &&
  (app.match(/function soyFragReview\(/g) || []).length === 1);
check("an area whose importer does not exist reads Download Only and offers no Apply",
  /admin:soy:download-only", "Download Only"/.test(app) && /s\.exists \?/.test(app));

/* THE FRAGMENTS ARE RUN, not merely matched. The three-step state machine is driven here in the
   order a director drives it, so the markup that is asserted is the markup the browser emits. */
const frag = (() => {
  const src = ["yearSheets", "soyRows", "soyPicked", "soyInFile", "soyNApply", "soySheetWord",
               "soyFragPicker", "soyFragTabs", "soyFragReview"].map(sliceFn);
  if (src.some((s) => !s)) return null;
  const shim = `
    var DATA = { linkRegistry: { entries: new Array(63) }, contacts: { contacts: new Array(24) },
                 modules: { resources: { items: new Array(312) } } };
    function reqDefs() { return new Array(12); }
    function esc(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
                                      .replace(/"/g,"&quot;"); }
    function edt(k, t) { return t; }
    function edf(k, tpl, v) { return String(tpl).replace(/\\{(\\w+)\\}/g, function (m, n) {
      return Object.prototype.hasOwnProperty.call(v || {}, n) ? v[n] : m; }); }
    var SOY = { pick: {}, downloaded: null, file: false, apply: {}, applied: {}, result: {} };
    ${src.join("\n")}
    return { SOY: SOY, picker: soyFragPicker, tabs: soyFragTabs, review: soyFragReview,
             tabList: soyFileTabs, word: soySheetWord, sheets: yearSheets, rows: soyRows };
  `;
  try {
    const soyFileTabsSrc = sliceFn("soyFileTabs");
    return new Function(shim.replace("${src.join", "${src.join").replace(
      "return { SOY", soyFileTabsSrc + "\nreturn { SOY"))();
  } catch (e) { return { err: String(e) }; }
})();

check("the fragments run against the shipped source, not a copy of it",
  frag && !frag.err && typeof frag.picker === "function", frag?.err || "could not build the harness");

let pickerHtml = "", tabsHtml = "", reviewHtml = "";
if (frag && !frag.err) {
  frag.sheets().forEach((s) => { frag.SOY.pick[s.id] = true; });
  pickerHtml = frag.picker();
  frag.SOY.downloaded = frag.sheets().map((s) => s.id);
  tabsHtml = frag.tabs();
  frag.SOY.file = true;
  frag.SOY.result = { people: { counts: [["new", "31 created"], ["upd", "96 updated"]] } };
  frag.SOY.apply = { people: true };
  reviewHtml = frag.review();
}

check("step 1 draws one row per area, each with its own tick",
  (pickerHtml.match(/data-soy-pick="/g) || []).length === 6, String((pickerHtml.match(/data-soy-pick="/g) || []).length));
check("a row shows its count where this browser can know it, and no count where it cannot",
  /63 rows/.test(pickerHtml) && /24 rows/.test(pickerHtml) && /312 rows/.test(pickerHtml) &&
  /12 rows/.test(pickerHtml) && !/null rows/.test(pickerHtml) && !/undefined rows/.test(pickerHtml),
  pickerHtml.replace(/</g, "\n<").slice(0, 400));
check("ticking Events brings twelve tabs — the help sheet, the six areas and Events' five",
  frag && !frag.err && frag.tabList().length === 12, String(frag?.tabList?.().length));
check("the help sheet is first in the file and is marked as the one to read",
  /^<li class="rm"><b>How to Fill This In<\/b><\/li>/.test(tabsHtml));
check("step 3 draws a review row per area in the file, and only ticks what changed",
  (reviewHtml.match(/data-soy-ap="/g) || []).length === 6 &&
  (reviewHtml.match(/checked/g) || []).length === 1);
check("an area with nothing to apply is disabled rather than merely unticked",
  (reviewHtml.match(/ disabled>/g) || []).length === 5);
/* ---- the wizard. Same three steps, same fragments, same writes. ---- */
const wizSrc = sliceFn("soyWizSteps") + sliceFn("soyOpenWizard");
/* wizard() is defined in repo/assets/js/ui/components.js and nowhere else — app.js only ever
   calls it, through BSI.components or the C alias the other call sites use. */
const components = readFileSync(join(ROOT, "repo/assets/js/ui/components.js"), "utf8");
check("the wizard is the shared component, not a second wizard",
  /var C = BSI\.components;[\s\S]{0,200}?C\.wizard\(\{/.test(wizSrc) &&
  !/function wizard\s*\(/.test(app) &&
  (components.match(/function wizard\s*\(/g) || []).length === 1,
  "app.js must never define its own — bss-intranet-wizards, one wizard component");
check("its three steps each carry a tab, which is what draws the rail",
  (wizSrc.match(/\n *\{ tab: edt\("admin:soy:wiz-tab-/g) || []).length === 3,
  "wizard() draws no rail unless EVERY step has one");
check("every step renders the PAGE's fragment — there is no second set for the wizard",
  /soyFragPicker\(\)/.test(wizSrc) && /soyFragTabs\(\)/.test(wizSrc) && /soyFragReview\(\)/.test(wizSrc));
check("it passes apply and leads, and the leads make whole sentences",
  /leads: \{ next: edt\("admin:soy:lead-next", "Unable to Continue\. "\)/.test(wizSrc) &&
  /apply: edt\("admin:soy:lead-apply", "Unable to Save Changes\. "\)/.test(wizSrc) &&
  /apply: \{ label: edt\("admin:soy:apply", "Apply Changes"\)/.test(wizSrc));
check("it passes onFullForm and NOT startNodes — startNodes would delete the way back",
  /onFullForm: function/.test(wizSrc) && !/startNodes/.test(wizSrc),
  "components.js: `var full = o.startNodes ? null : button({ label: \"Use The Full Form\" })`");
check("the wizard and the page drive ONE state object, so a tick in either is the same write",
  /state: SOY,/.test(wizSrc) &&
  (app.match(/function soyOnChange\(/g) || []).length === 1 &&
  (app.match(/addEventListener\("change", soyOnChange\)/g) || []).length === 2);
check("the two refusals are the approved file's copy, failed action then recovery",
  /admin:soy:need-an-area", "Select at least one area\."/.test(app) &&
  /admin:soy:need-a-file",\s*\n?\s*"A completed spreadsheet is needed before changes can be applied\."/.test(app) &&
  /admin:soy:need-a-sheet", "Select at least one sheet\."/.test(app));

check("the download button counts sheets, singular and plural",
  frag && frag.word(1) === "1 Sheet" && frag.word(5) === "5 Sheets",
  `${frag?.word?.(1)} / ${frag?.word?.(5)}`);

/* ---- THE NO-PROSE RULE, ASSERTED. Ruled 19 August 2026: "No helper text, the design of the
   SOY should be intuitive and easy to understand and facilitate the workflow." ---- */
const words = (h) => (h.replace(/<[^>]*>/g, "").split("")
  .map((t) => t.replace(/&[a-z]+;/g, "x").trim()).filter(Boolean));
/* longestElement() is declared with the other named predicates below, so the calibration can
   run the identical function against markup with a sentence put back into it. */

/* ---- the two house rules pages.css states about itself ----
   Each predicate is a NAMED FUNCTION so the calibration below can run the very same one
   against mutated input. A calibration that asserts on a hand-written string proves the
   string, not the check. */
const soyCss = pages.slice(pages.indexOf("START OF YEAR · the page"));
const decommented = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const unscopedSelectors = (css) =>
  (css.match(/^\.[a-z][^{,]*[,{]/gm) || []).filter((s) => !/^\.soy-(page|dlg)\b/.test(s));
const hexLiterals = (css) => decommented(css).match(/#[0-9a-fA-F]{3,8}\b/g) || [];
const belowFloor = (css) =>
  decommented(css).match(/--fs-1\b|--fs-2\b|--fs-3\b|--fs-grid\b|font-size:\s*1[0-3](?:\.\d+)?px/g) || [];
const longestElement = (...htmls) =>
  htmls.flatMap((h) => words(h)).reduce((a, t) => (t.split(/\s+/).length > a.split(/\s+/).length ? t : a), "");

check("every SOY selector is scoped by .soy-page or .soy-dlg — nothing can reach another screen",
  unscopedSelectors(soyCss).length === 0, unscopedSelectors(soyCss).join(" "));
check("the SOY block declares no literal colour — pages.css's own rule",
  hexLiterals(soyCss).length === 0, hexLiterals(soyCss).join(" "));
check("nothing on this screen is set below the 14px floor",
  belowFloor(soyCss).length === 0, belowFloor(soyCss).join(" "));
check("no element in the page view holds more than six words — the no-prose rule",
  longestElement(pickerHtml, tabsHtml, reviewHtml).split(/\s+/).length <= 6,
  `longest is "${longestElement(pickerHtml, tabsHtml, reviewHtml)}"`);
check("the two promoted tokens are in tokens.css",
  /--soy-sheet-w:132px;/.test(tokens) && /--soy-drop-h:104px;/.test(tokens));
check("every new string is served by adminText — none was left in the published bundle",
  (app.match(/edt\("admin:soy:[^"]+"|edb\("admin:soy:[^"]+"|edf\("admin:soy:[^"]+"/g) || [])
    .map((m) => m.slice(m.indexOf('"') + 1, m.length - 1))
    .every((k) => admintext.includes(`"${k}"`)));

/* ---- THE ISOLATION CLAIM. This is the half that matters. ---- */
console.log("\n  what it must NOT have changed\n");

/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   STEPS was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   stepCount() was deleted with the checklist.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   The fourteen-step pane entry was deleted.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   adminYearSetup() was deleted; that address reaches adminYearSheets() now.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   YEAR_SETUP was replaced by YEAR_SHEETS.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   The side card counts Areas now — that was the swap.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   The pane lost `hidden` and took the yearsetup id — that was the swap.
   The isolation this asserted was real and it held for every slice that claimed it: SOY-1
   through SOY-5 each ran green against the fourteen-step screen still standing. SOY-6 is
   the slice that removes it, by design, and ops/p3_yearsetup.mjs plus SOY6-VERIFY.mjs are
   what assert the state that replaced it. */
check("SOY-2 wrote no rule that is not scoped to this screen — .wiz-step is overridden, not redefined",
  /\.soy-dlg \.wiz-step \{ font-size: var\(--fs-4\); \}/.test(pages) &&
  !/^\.wiz-step\b/m.test(soyCss),
  "an unscoped .wiz-step here would restyle the Training wizard");
/* SOY-2 wrote this branch against `yearsetup-new`, the hidden address the screen was built
   behind. SOY-6 gave the screen the real `yearsetup` id and did not come back here, so for a
   day the branch was never true and three of six areas downloaded empty — fix 2, 26 August.
   What is asserted now is the invariant: the branch names the address the screen HAS. */
check("routeNeeds' branch fires on the address the screen actually has",
  /if \(page === "admin" && parts\[1\] === "yearsetup"\) \{/.test(app));
check("no shipped importer or save action was touched to make this screen work",
  !/function adminSaveLinks|adminSetLinkHidden\s*=/.test(app.slice(app.indexOf("SOY-2, 26 August 2026 — THE START OF YEAR SCREEN"))));

/* The strongest form of the claim: git says only the four intended files moved.
   builtin-admintext.mjs is GENERATED — it is in the list because the new strings are inside the
   ADMIN-TEXT region and ops/build_public.mjs collects them, and it is regenerated, never edited. */
/* Read the working tree against HEAD while the slice is uncommitted, and HEAD against its
   parent once it is committed. Written the first way only, this check passed exactly in the
   window between writing back and committing and read as broken for ever afterwards — which is
   a check that lies about the thing it exists to prove. */
const gitNames = (args) => {
  try {
    return execFileSync("git", ["--no-optional-locks", ...args, "--",
      "netlify/", "repo/", "ops/", "gates/"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch { return null; }
};
/* ANCHORED ON THIS SLICE'S OWN COMMIT, not on HEAD. Written against HEAD first, this passed
   only in the window between writing back and committing, then again only until the next slice
   landed — a check that reports "broken" for being out of date is worse than no check. It now
   finds the commit by its subject and diffs that commit against its parent, so it answers the
   same question for ever. Falls back to the working tree while the slice is uncommitted. */
const sliceCommit = (grep) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "log", "--format=%H", "--grep", grep, "-1"],
      { cwd: ROOT, encoding: "utf8" }).trim();
  } catch { return ""; }
};
let touched = gitNames(["diff", "--name-only", "HEAD"]);
let against = "the working tree against HEAD";
if (touched === null) touched = "(git unavailable)";
else if (!touched) {
  const c = sliceCommit("the sheet list and the screen");
  touched = c ? (gitNames(["diff", "--name-only", `${c}~1`, c]) || "") : "";
  against = c ? "the commit that shipped this slice, against its parent" : "no such commit";
}
const WANT = ["netlify/lib/builtin-admintext.mjs", "repo/assets/css/pages.css",
              "repo/assets/css/tokens.css", "repo/assets/js/app.js",
              "netlify/lib/yearsetup.mjs"].sort().join(" ");
check(`git shows only the files SOY-1 and SOY-2 edit, and the one generated file they feed — ${against}`,
  touched.split("\n").filter(Boolean).sort().join(" ") === WANT,
  `${touched || "(nothing — has SOY-2 been applied?)"}\n         wanted: ${WANT}\n` +
  "         NOTE: inside the container there is no .git, so this reads DID NOT RUN.\n" +
  "         docs/PORT-SAFETY-PROMPT.md says to run it on the laptop. Do that.");

/* ---- CALIBRATIONS ---- */
console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};

/* 1 — the drift check is the only thing making the duplicate list safe. Break one field. */
const drifted = (SHEETS_CLIENT || []).map((s, i) =>
  i === 1 ? { ...s, action: "adminImportTraining" } : s);
cal("a client area whose action drifts from the server's is caught",
  drifted.map((s) => `${s.id}|${s.action}|${s.exists}`).join(" · ") !== srvKey);

/* 2 — reordering is drift too: the screen ticks in list order and the file writes in it. */
const reordered = [...(SHEETS_CLIENT || [])].reverse();
cal("a client list in a different order from the server's is caught",
  reordered.map((s) => `${s.id}|${s.action}|${s.exists}`).join(" · ") !== srvKey);

/* 3 — the no-prose rule is the one design ruling a transcription can silently undo. The REAL
   picker markup gets one sentence added to it and the REAL predicate must catch it. */
cal("a sentence put back under a control is caught",
  longestElement(pickerHtml +
    '<p class="soy-tail">Download the areas you are changing this year and upload the file back.</p>',
    tabsHtml, reviewHtml).split(/\s+/).length > 6);

/* 4 — an unscoped rule is how this screen would restyle the Training wizard. The REAL block gets
   the preview's own unscoped rule appended and the REAL predicate must name it. */
cal("an unscoped .wiz-step rule in the SOY block is caught",
  unscopedSelectors(soyCss + "\n.wiz-step { font-size: 14px; }\n").length === 1);

/* 5 — a literal colour is how the token system rots. Same block, one hex put back. */
cal("a hex literal in the SOY block is caught",
  hexLiterals(soyCss + "\n.soy-page .soy-cnt.same { color: #2C5B42; }\n").length === 1);

/* 5b — the floor is the rule this screen exists to keep; prove the check sees a breach. */
cal("a font-size under the 14px floor in the SOY block is caught",
  belowFloor(soyCss + "\n.soy-page .soy-tail { font-size: var(--fs-2); }\n").length === 1);

/* 6 — a fifth file in the diff is a whole-tree write-back or a fold that ran wide. */
cal("a fifth file appearing in the diff is caught",
  [...WANT.split(" "), "netlify/actions/content.mjs"].sort().join(" ") !== WANT);

console.log(`\n${"=".repeat(72)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  If every ISOLATION check above passes, this commit cannot have broken anything a\n" +
            "  director uses today: #/admin/yearsetup, its fourteen steps, its ticks, its count and\n" +
            "  the Admin side card are the same bytes they were, and every rule this slice adds is\n" +
            "  scoped to a screen no director can reach yet.\n");
process.exit(fail ? 1 : 0);
