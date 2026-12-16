/* Calibration. Builds a DOM containing ONE deliberate instance of each way a string can end up
 * unclickable, and requires the classifier to name each cause correctly.
 *
 * Rule this enforces: a check that has never been seen to fail proves nothing. Run this before
 * trusting any finding, and re-run it whenever AUTO_SEL or the skip conditions change.
 *
 *   node scripts/calibrate.mjs
 */
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLASSIFIER = readFileSync(join(HERE, "classify.js"), "utf8");

// Causes that must be REPORTED.
const CASES = [
  ["outside-view",            `<h1>A heading in the page chrome, outside the router</h1>`, true],
  ["nostamp",                 `<div data-nostamp="counts"><p>A whole paragraph inside a blanket nostamp</p></div>`],
  ["data-noedit",             `<p data-noedit>Explicitly opted out of editing</p>`],
  ["stamped-ancestor",        `<div data-edit="k:one"><p>Text under a stamped ancestor</p></div>`],
  ["stamped-descendant",      `<p>Loose parent text <b data-edit="k:two">stamped child</b></p>`],
  ["editor-chrome",           `<div class="el-ui"><button>Save changes</button></div>`],
  /* The release card is inside a data-nostamp, so this case ALSO proves the order: reordering-record
     is tested above nostamp, and if it ever slips below, this line reads "nostamp" and fails. */
  ["reordering-record",       `<section class="card cl-rel cl-minor" id="rel-v1.0.0" data-nostamp><h4>For members</h4></section>`],
  /* Also inside a data-nostamp, and for the same purpose: notice-document is tested above nostamp,
     and if it ever slips below, this line reads "nostamp" and fails. */
  ["notice-document",         `<div class="card legal-doc" data-nostamp><h3>About This Website</h3><p>This website is operated by Friends of Badger Supports.</p></div>`],
  ["not-in-AUTO_SEL",         `<span>A sentence in a span, which AUTO_SEL never visits</span>`],
  ["should-have-been-stamped",`<p>A plain paragraph the auto-stamp pass simply did not reach</p>`],
];

const inView = CASES.filter(c => !c[2]).map(c => c[1]).join("\n");
const outside = CASES.filter(c => c[2]).map(c => c[1]).join("\n");
const dom = new JSDOM(`<!doctype html><html><body>
  <header>${outside}</header>
  <div id="view">${inView}</div>
</body></html>`, { runScripts: "outside-only" });

dom.window.eval(CLASSIFIER);
const { scan } = dom.window.EDITABILITY;
const res = scan(dom.window.document, dom.window, { includeHidden: true });

const found = new Map();
for (const r of res.unreachable) if (!found.has(r.why)) found.set(r.why, r);

let fail = 0;
console.log(`\nCALIBRATION — ${CASES.length} deliberate breaks, each must be caught and named\n`);
for (const [why] of CASES) {
  const hit = found.get(why);
  const ok = !!hit;
  if (!ok) fail++;
  console.log(`  ${ok ? "caught " : "MISSED "} ${why.padEnd(26)} ${ok ? `<${hit.tag}> "${hit.text.slice(0, 42)}"` : "-- the classifier did not report this cause"}`);
}

// Deliberate exclusions: these must NOT appear. scan() drops them before classifying.
const EXCLUDED = [
  ["too-short", `<p>x</p>`],
];
{
  const d = new JSDOM(`<!doctype html><html><body><div id="view">${EXCLUDED.map(e => e[1]).join("\n")}</div></body></html>`, { runScripts: "outside-only" });
  d.window.eval(CLASSIFIER);
  const r = d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true });
  const ok = r.unreachable.length === 0;
  if (!ok) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} deliberate exclusions${" ".repeat(9)} ${r.unreachable.length} sub-two-character strings reported (must be 0)`);
}

/* THE SAVE BAR, WHERE IT ACTUALLY LIVES. Added 26 August 2026, because the editor-chrome case
   above sits INSIDE #view and the real thing does not: editor.js builds the bar with
   mk("div", "el-ui el-bar") and appends it to document.body. The classifier tested outside-view
   before it tested .el-ui, so every label on the bar was booked as unreachable member-facing
   text — the same ten findings on every route walked with --edit, and the reason an edit-mode
   run could not be read.

   This case is calibrated the only way a case can be: the SAME markup is put to a deliberately
   reverted classifier, with the .el-ui test moved back below outside-view, and that copy is
   REQUIRED to fail it. A case that both classifiers pass is a case that proves nothing, and it
   is reported as a failure here rather than as a green line. */
const BAR = `<div class="el-ui el-bar">
  <span class="el-barlabel">Editing</span>
  <span class="el-savestate">No changes yet</span>
  <button>Theme</button><button>Hidden&hellip;</button><button>Advanced: off</button>
  <button>Export &#9662;</button><button class="el-primary">Save for everyone</button>
  <button>Done</button>
</div>`;
const barVerdicts = (src) => {
  const d = new JSDOM(`<!doctype html><html><body>${BAR}<div id="view"><p data-edit="k:x">Real page text</p></div></body></html>`,
    { runScripts: "outside-only" });
  d.window.eval(src);
  return d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true }).unreachable;
};
{
  const mine = barVerdicts(CLASSIFIER);
  const strays = mine.filter((r) => r.why !== "editor-chrome");
  const ok = mine.length > 0 && strays.length === 0;
  if (!ok) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} the save bar outside #view${" ".repeat(4)} ${mine.length} chrome node(s) seen, ${strays.length} booked as a defect (must be 0${strays.length ? `; first is ${strays[0].why} "${strays[0].text.slice(0, 30)}"` : ""})`);

  /* Break it on purpose: put the .el-ui test back below outside-view and require the case to fail.
     Built by string surgery on the marker lines rather than by a regex, so that a failure here
     always means the CASE is unproven and never that the pattern drifted. */
  const HEAD = '    if (el.closest(".el-ui")) {';
  const TAIL = '    if (!el.matches(AUTO_SEL)) {';
  const h = CLASSIFIER.indexOf(HEAD);
  const close = CLASSIFIER.indexOf("\n    }\n", h);
  let REVERTED = null;
  if (h !== -1 && close !== -1 && CLASSIFIER.indexOf(TAIL) > close) {
    const block = CLASSIFIER.slice(h, close + "\n    }\n".length);
    const without = CLASSIFIER.slice(0, h) + CLASSIFIER.slice(close + "\n    }\n".length);
    REVERTED = without.replace(TAIL, block + TAIL);
  }
  const broke = REVERTED ? barVerdicts(REVERTED).some((r) => r.why === "outside-view") : false;
  if (!broke) fail++;
  console.log(`  ${broke ? "caught " : "MISSED "} and it fails when reverted${" ".repeat(3)} ${REVERTED ? (broke ? "the reverted classifier books the bar as outside-view, as it did before the fix" : "the reverted classifier PASSED — this case defends nothing") : "could not build the reverted copy — the case is unproven"}`);
}

/* THE NOTICE DOCUMENT, AND PROOF THE CASE CAN FAIL. Added 27 August 2026.
   The case above is inside a data-nostamp, so it already proves notice-document is tested ABOVE
   nostamp. This proves the branch is load-bearing at all: the branch is cut out of the classifier
   and the same markup is put to that copy, which is REQUIRED to book it as `nostamp` — the answer
   the pass gave about 1,400 times before the branch existed. A case both copies pass proves
   nothing, and is reported here as a failure rather than as a green line. */
const NOTICE = `<div class="card legal-doc" data-nostamp><h3>About This Website</h3><p>This website is operated by Friends of Badger Supports.</p></div>`;
const noticeVerdicts = (src) => {
  const d = new JSDOM(`<!doctype html><html><body><div id="view">${NOTICE}</div></body></html>`, { runScripts: "outside-only" });
  d.window.eval(src);
  return d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true }).unreachable;
};
{
  const mine = noticeVerdicts(CLASSIFIER);
  const strays = mine.filter((r) => r.why !== "notice-document");
  const ok = mine.length > 0 && strays.length === 0;
  if (!ok) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} the notice document${" ".repeat(8)} ${mine.length} node(s) seen, ${strays.length} booked as a defect (must be 0${strays.length ? `; first is ${strays[0].why} "${strays[0].text.slice(0, 30)}"` : ""})`);

  /* Cut the branch out by its marker lines rather than by a regex, so a failure here always means
     the CASE is unproven and never that a pattern drifted. */
  const HEAD = '    if (el.closest(NOTICE_DOCUMENT)) {';
  const TAIL = '    if (el.closest("[data-nostamp]")) {';
  const h = CLASSIFIER.indexOf(HEAD);
  const close = CLASSIFIER.indexOf("\n    }\n", h);
  let CUT = null;
  if (h !== -1 && close !== -1 && CLASSIFIER.indexOf(TAIL) > close) {
    CUT = CLASSIFIER.slice(0, h) + CLASSIFIER.slice(close + "\n    }\n".length);
  }
  const broke = CUT ? noticeVerdicts(CUT).some((r) => r.why === "nostamp") : false;
  if (!broke) fail++;
  console.log(`  ${broke ? "caught " : "MISSED "} and it fails when cut${" ".repeat(6)} ${CUT ? (broke ? "the cut classifier books the notice as nostamp, as it did before the branch" : "the cut classifier PASSED — this case defends nothing") : "could not build the cut copy — the case is unproven"}`);
}

/* THE DOCUMENT WHERE THE FIRST VERSION OF THE RULE COULD NOT SEE IT. 27 August 2026.
   The first notice-document selector named three PAGE containers, and a random sample of 40 open
   findings caught it missing five — notice text on #/admin/notice, where the same document is
   drawn by the admin editor instead. The widened selector names the DOCUMENT (`.legal-s` per
   section, `.anot-sec` per admin fold) rather than the page.

   Each is put to the classifier ALONE — not alongside the case above, which would let it match
   that element and prove nothing — and then to a copy narrowed back to the three original
   selectors, which is REQUIRED to misread it. A case both copies pass defends nothing. */
const NARROW = CLASSIFIER.replace(
  /var NOTICE_DOCUMENT = [\s\S]*?;\n/,
  'var NOTICE_DOCUMENT = \'.legal-doc, .notice-doc, nav.jump-list[aria-label="Jump to a section"]\';\n');
const DOC_CASES = [
  ["the admin editor's fold", `<li><details class="fold anot-sec"><summary><span class="anot-sech">C. To Service Providers</span></summary><input class="anot-h" value="C. To service providers"><div class="rt-editor" contenteditable="true"><p>Information may be disclosed to service providers.</p></div></details></li>`],
  ["a bare document section", `<section class="legal-s lg-info" id="ng-scope"><h3>1. Scope And Application</h3><p>This notice applies to the whole of the website.</p></section>`],
];
for (const [label, markup] of DOC_CASES) {
  const verdicts = (src) => {
    const d = new JSDOM(`<!doctype html><html><body><div id="view">${markup}</div></body></html>`, { runScripts: "outside-only" });
    d.window.eval(src);
    return d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true }).unreachable;
  };
  const mine = verdicts(CLASSIFIER);
  const strays = mine.filter((r) => r.why !== "notice-document");
  const ok = mine.length > 0 && strays.length === 0;
  if (!ok) fail++;
  const broke = NARROW !== CLASSIFIER && verdicts(NARROW).some((r) => r.why !== "notice-document");
  if (!broke) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} ${label.padEnd(26)} ${mine.length} node(s), ${strays.length} booked as a defect (must be 0${strays.length ? `; first is ${strays[0].why}` : ""})`);
  console.log(`  ${broke ? "caught " : "MISSED "} and it fails when narrowed  ${NARROW === CLASSIFIER ? "could not build the narrowed copy — unproven" : broke ? "the narrowed classifier misreads it, as it did before" : "the narrowed classifier PASSED — this case defends nothing"}`);
}

/* THE COPY SHEET, AS A FLAG AND NOT A CAUSE. 27 August 2026.
   A string that is an exact entry in window.__COPY_INDEX__ is changeable through the copy-review
   CSV even though nothing on the page can be clicked. The flag must be set for an exact entry and
   NOT for a substring — the first version of this test called "DD" reachable because those two
   letters occur inside other entries, which is how a 22.5% error rate briefly read as 32.5%. */
{
  const IX = 'window.__COPY_INDEX__ = { v: 1, blob: "ab00wordmark|Badger Supports\\ncd00due|No due date" };';
  const d = new JSDOM(`<!doctype html><html><body><div id="view">
    <span>Badger Supports</span>
    <span>No due date</span>
    <span>DD</span>
    <span>Badger Supports ran an event</span>
  </div></body></html>`, { runScripts: "outside-only" });
  d.window.eval(IX);
  d.window.eval(CLASSIFIER);
  const r = d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true });
  const flagged = r.unreachable.filter((x) => x.viaCopyIndex).map((x) => x.text);
  const ok = flagged.length === 2 && flagged.includes("Badger Supports") && flagged.includes("No due date");
  if (!ok) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} the copy sheet, exactly${" ".repeat(5)} ${flagged.length} flagged (must be exactly 2 — never "DD", never the longer sentence containing an entry)`);
}

/* A KEY THAT PAINTS NOTHING. The case this script could not see until 26 August: scan() dropped
   anything under two characters of loose text before it asked whether a key was there, so a
   stamped element showing nothing was neither a string nor a finding. The second half of the
   case is the exclusion that keeps it usable — an icon-only control is a stamped span with an
   <svg> inside and no words, and it must stay silent. */
{
  const d = new JSDOM(`<!doctype html><html><body><div id="view">
    <span data-edit="app:row:remove"></span>
    <button data-edit="app:x:icononly"><svg width="10" height="10"></svg></button>
    <p data-edit="app:x:fine">A key that resolves to real words</p>
  </div></body></html>`, { runScripts: "outside-only" });
  d.window.eval(CLASSIFIER);
  const r = d.window.EDITABILITY.scan(d.window.document, d.window, { includeHidden: true });
  const empties = r.unreachable.filter((x) => x.why === "stamped-empty");
  const ok = empties.length === 1 && empties[0].region === "app:row:remove";
  if (!ok) fail++;
  console.log(`\n  ${ok ? "caught " : "MISSED "} a key that paints nothing${" ".repeat(6)} ${empties.length} reported (must be exactly 1 — the empty span, never the icon-only button or the one with words)`);
}

// A stamped element must NOT be reported. If it is, every count this produces is inflated.
const dom2 = new JSDOM(`<!doctype html><html><body><div id="view">
  <p data-edit="k:three">A properly stamped paragraph</p>
  <p data-cms="legacy:key">A legacy stamped paragraph</p>
</div></body></html>`, { runScripts: "outside-only" });
dom2.window.eval(CLASSIFIER);
const clean = dom2.window.EDITABILITY.scan(dom2.window.document, dom2.window, { includeHidden: true });
const falsePos = clean.unreachable.length;
console.log(`\n  ${falsePos === 0 ? "caught " : "MISSED "} false positives${" ".repeat(13)} ${falsePos} stamped elements wrongly reported (must be 0)`);
if (falsePos !== 0) fail++;

console.log(`\n${fail === 0 ? "PASS — every cause is detected and stamped text is left alone." : `FAIL — ${fail} case(s) the classifier cannot see. Do not trust its output.`}\n`);
process.exit(fail === 0 ? 0 : 1);
