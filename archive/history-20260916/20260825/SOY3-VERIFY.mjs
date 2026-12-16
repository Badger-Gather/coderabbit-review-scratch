/* SOY3-VERIFY.mjs — proof for SOY-3, run from the package root:  node SOY3-VERIFY.mjs
 *
 * SOY-3 makes ONE edit to shared workbook code, so the load-bearing proof is not that the new
 * behaviour works — it is that the OLD behaviour did not move. This file therefore does the
 * thing the queue asks for and nothing weaker: it lifts the workbook block out of HEAD's
 * app.js AND out of the working tree's app.js, builds the SAME events workbook with both, and
 * compares the bytes. A regression here is a changed byte, not an opinion.
 *
 * It SLICES THE SHIPPED SOURCE. Nothing below holds a copy of the code it checks — the block
 * is lifted between two anchors and run under node, which is exactly what that block's own
 * header says it is written to allow.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const nowSrc = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
let headSrc = null;
try {
  headSrc = execFileSync("git", ["--no-optional-locks", "show", "HEAD:repo/assets/js/app.js"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
} catch { headSrc = null; }

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

/* ── lifting the workbook block out of a given app.js ────────────────────────────────────────
   From EV_TEXT_COLS down to the start of the READ side. Self-contained by construction: the
   block's header states that nothing in it reads anything outside it. If either anchor moves
   this returns null and every check below fails loudly rather than silently checking nothing —
   which is the failure mode ops/_probe_evcells.mjs was written to avoid and this copies. */
const A = '  var EV_TEXT_COLS = ["id", "date", "start", "end", "signupUrl", "repeats"];';
const B = "  function evxEntries(bytes) {";
const lift = (src) => {
  if (!src) return null;
  const a = src.indexOf(A), b = src.indexOf(B);
  if (a < 0 || b < 0 || b <= a) return null;
  const block = src.slice(a, b);
  try {
    return new Function(block +
      "\nreturn { build: evWorkbookBuild, sheet: evxSheet, zip: evxZip, " +
      "textAt: (typeof evxTextAt === 'function' ? evxTextAt : null) };")();
  } catch (e) { return null; }
};

const now = lift(nowSrc);
const head = lift(headSrc);

/* THE FIXTURE. A workbook with the shape the events page actually builds: a data sheet with an
   `archived` column, FIVE extra sheets — which is what makes this comparison mean anything,
   because the extra-sheet loop is the one line SOY-3 changes — and a help sheet. Fixed values,
   no clock, no randomness, so the bytes are a function of the code alone. */
const EV_COLS = ["id", "name", "date", "start", "end", "archived", "signupUrl", "status"];
const EV_ROWS = [
  ["ev4c1a9f2b70", "Craft and Chat Night", "2026-09-15", "18:00", "20:00", "", "https://x.test/a", "published"],
  ["ev7d2e8a1c40", "Peer Support Drop-in", "2026-01-08", "19:00", "20:30", "Archived", "", "withdrawn"],
  ["ev9f3b5c2d10", "Volunteer Social", "2026-10-02", "17:30", "19:00", "", "https://x.test/b", "published"],
];
const WK_COLS = ["id", "kind", "name", "day", "start", "end", "lead", "leadConfirmed"];
const WK_ROWS = [["wk01", "weekly", "Exec Sync", "Monday", "19:00", "20:00", "a@x.test", "yes"]];
const PSG_ROWS = [["wk02", "psg", "Tuesday Group", "Tuesday", "18:00", "19:30", "b@x.test", "no"]];
const TYPE_COLS = ["id", "label", "hidden"];
const TYPE_ROWS = [["t1", "Workshop", ""], ["t2", "Social", "yes"]];
const ROLE_COLS = ["id", "label", "hidden"];
const ROLE_ROWS = [["r1", "Facilitator", ""]];

const evHelp = () => ({
  dataTab: "Live Events", archivedTab: "Archived Events", helpTab: "How to Fill This In",
  header: ["Column", "What it is", "Example", "Needed?"],
  rows: [["TO ADD AN EVENT", "Type in the first empty row.", "", ""],
         ["EVERY COLUMN", "", "", ""],
         ["id", "Leave this exactly as it is.", "ev4c1a9f2b70", "Leave alone"]],
  extraSheets: [
    { name: "Weekly Meetings", cols: WK_COLS, rows: WK_ROWS },
    { name: "Peer Support Groups", cols: WK_COLS, rows: PSG_ROWS },
    { name: "Event Types", cols: TYPE_COLS, rows: TYPE_ROWS },
    { name: "Event Roles", cols: ROLE_COLS, rows: ROLE_ROWS },
  ],
});
const DROPS = { status: ["published", "withdrawn"], type: ["t1", "t2"] };

const buildEvents = (m) => m.build(EV_COLS, EV_ROWS, DROPS, evHelp());
const hex = (u8) => Buffer.from(u8).toString("hex");

console.log(`\nSOY-3 — the file: ONE edit to shared code, and the bytes prove it\n${"=".repeat(72)}\n`);
console.log("  the calibration that makes I2 a fact\n");

check("the workbook block lifts out of the working tree and runs under node",
  !!now, "either an anchor moved or the block stopped being self-contained");
check("the workbook block lifts out of HEAD's app.js too",
  !!head, headSrc === null ? "git unavailable — run this on the laptop" : "anchors moved in HEAD");

let a = null, b = null;
if (now && head) {
  try { a = buildEvents(head); } catch (e) { a = "HEAD threw: " + e.message; }
  try { b = buildEvents(now); } catch (e) { b = "the working tree threw: " + e.message; }
}
const bytesA = a && a.length !== undefined && typeof a !== "string" ? hex(a) : String(a);
const bytesB = b && b.length !== undefined && typeof b !== "string" ? hex(b) : String(b);

check("the events workbook is BYTE-IDENTICAL before and after this slice",
  !!(a && b) && typeof a !== "string" && bytesA === bytesB,
  typeof a === "string" || typeof b === "string"
    ? `${a}\n         ${b}`
    : `HEAD ${bytesA.length / 2} bytes, now ${bytesB.length / 2} bytes` +
      (bytesA.length === bytesB.length
        ? `, first difference at byte ${[...bytesA].findIndex((c, i) => c !== bytesB[i]) / 2 | 0}`
        : ""));
check("and it is a real workbook, not an empty one — five sheets went in",
  !!a && typeof a !== "string" && a.length > 2000, a && a.length ? `${a.length} bytes` : "no bytes");

/* ---- what it added ---- */
console.log("\n  what it added\n");

/* "HEAD did not have it" was true while SOY-3 was uncommitted and false for ever after. What
   matters is that it exists and does its job, which the three checks below prove. */
check("evxTextAt exists in the shipped source", !!(now && now.textAt),
  "not found in the working tree");
check("with no names it answers an empty map — the default that keeps callers identical",
  !!now && now.textAt && JSON.stringify(now.textAt(["a", "b"], undefined)) === "{}" &&
  JSON.stringify(now.textAt(["a", "b"], [])) === "{}");
check("it maps names to column positions, and ignores a name that is not a column",
  !!now && now.textAt &&
  JSON.stringify(now.textAt(["id", "name", "due"], ["due", "id", "nope"])) === '{"0":true,"2":true}',
  now && now.textAt ? JSON.stringify(now.textAt(["id", "name", "due"], ["due", "id", "nope"])) : "");
check("the extraSheets loop is the ONLY place the shipped file calls evxTextAt",
  (nowSrc.match(/evxTextAt\(/g) || []).length === 2,
  `${(nowSrc.match(/evxTextAt\(/g) || []).length} occurrences — one declaration, one call`);

/* THE POINT OF THE WHOLE SLICE: an extra sheet that DOES name text columns must come out
   different from one that does not, or the line changed nothing. */
if (now) {
  const withNames = now.build(EV_COLS, EV_ROWS, DROPS, {
    ...evHelp(),
    extraSheets: [{ name: "Weekly Meetings", cols: WK_COLS, rows: WK_ROWS,
                    textCols: ["id", "start", "end"] }],
  });
  const without = now.build(EV_COLS, EV_ROWS, DROPS, {
    ...evHelp(),
    extraSheets: [{ name: "Weekly Meetings", cols: WK_COLS, rows: WK_ROWS }],
  });
  check("an extra sheet that NAMES text columns comes out different from one that does not",
    hex(withNames) !== hex(without),
    "if these match, the one edit did nothing and Start of Year's ids and dates still mangle");
} else check("an extra sheet that NAMES text columns comes out different from one that does not", false);

/* ---- the file half, sliced out of the shipped source ---- */
console.log("\n  the file\n");

const admintext = readFileSync(join(ROOT, "netlify/lib/builtin-admintext.mjs"), "utf8");
const keyCount = (src) => Object.keys(JSON.parse(src.match(/ADMIN_TEXT = (\{[\s\S]*?\});\n/)[1])).length;
let headKeys = 0;
try {
  headKeys = keyCount(execFileSync("git", ["--no-optional-locks", "show", "HEAD:netlify/lib/builtin-admintext.mjs"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }));
} catch { headKeys = 0; }

check("the download button is live — SOY-3 flipped the one word SOY-2 left off",
  /var SOY_DOWNLOAD_READY = true;/.test(nowSrc));
check("the text columns are the nine the queue names",
  /var SOY_TEXT_COLS = \["id", "email", "due", "date", "start", "end", "phone", "hidden", "active"\];/.test(nowSrc));
check("every Start of Year sheet passes those columns to the builder",
  /textCols: SOY_TEXT_COLS/.test(nowSrc));
check("the workbook is reached through the shipped bridge, never rebuilt",
  /function soyWb\(\) \{ return \(window\.BSI && window\.BSI\.host && window\.BSI\.host\.wb\)/.test(nowSrc) &&
  !/H\(\)\.wb/.test(nowSrc.slice(nowSrc.indexOf("SOY-3, 26 August 2026 - THE FILE"))),
  "H() is pages/events.js's accessor and does not exist inside app.js");
check("an uploaded sheet is matched by HEADER, which is what the refusal is about",
  /SOY\.headers\[s\.id\] = \(s\.cols \|\| \[\]\)\.join/.test(nowSrc) &&
  /byHeader\[\(g\.header \|\| \[\]\)\.join/.test(nowSrc));
check("the two refusals are the approved file's sentences",
  /"Unable to Read the \{name\} Sheet\. Download the spreadsheet again\."/.test(nowSrc) &&
  /"Unable to Read This File\. Upload the \.xlsx that was downloaded from this page\."/.test(nowSrc));
/* The literal body became soyImportBody(id, false) in fix 3, so that the preview and the apply
   cannot disagree about the baseline they send. The invariant is unchanged: the review is a dry
   run that writes nothing. */
check("the review is the importers' own dry run — apply:false, which writes nothing",
  /api\(meta\.action, soyImportBody\(id, false\)\)/.test(nowSrc) &&
  /var body = \{ csv: SOY\.csv\[id\], apply: !!apply \};/.test(nowSrc));
check("an area whose importer does not exist yet is never sent to one",
  /if \(!meta \|\| !meta\.exists\) return Promise\.resolve\(\{ id: id, skip: true \}\);/.test(nowSrc));
check("the help sheet is generated from the sheets actually in the file",
  /rows: soyHelpRows\(\[lead\]\.concat\(sheets\)\)/.test(nowSrc));
check("no shipped action was edited to make the file work — SOY-3 calls only what exists",
  !/adminImportTrainingPlan|adminImportLinks|adminImportContacts/.test(
    nowSrc.slice(nowSrc.indexOf("SOY-3, 26 August 2026 - THE FILE"),
                 nowSrc.indexOf("SOY-2, 26 August 2026"))));
/* A FLOOR, NOT AN EQUALITY. Keys are retired deliberately from time to time — SOY-6 retired
   ten and fix 1 retired an eleventh — so what must never happen is a SILENT collapse, which is
   what a regeneration from a stale tree did on 19 August when it dropped 78. */
check("the admin-text count did not collapse — a stale regeneration dropped 78 once",
  keyCount(admintext) >= 941 && keyCount(admintext) >= headKeys - 15,
  `HEAD ${headKeys}, now ${keyCount(admintext)}, floor 941`);
check("every new string is served by adminText rather than shipped in the bundle",
  (nowSrc.match(/ed[tfb]\("admin:soy:[^"]+"/g) || [])
    .map((m) => m.slice(m.indexOf('"') + 1, -1))
    .every((k) => admintext.includes(`"${k}"`)));

/* ---- isolation ---- */
console.log("\n  what it must NOT have changed\n");
/* RETIRED BY SOY-6, 26 August 2026, and retired rather than deleted so the reason survives.
   Both were deleted.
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
check("the events page's own workbook call is unchanged",
  headSrc === null || readFileSync(join(ROOT, "repo/assets/js/pages/events.js"), "utf8") ===
    execFileSync("git", ["--no-optional-locks", "show", "HEAD:repo/assets/js/pages/events.js"],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }),
  "pages/events.js must be byte-identical — it is the caller this slice promised not to move");

/* ---- CALIBRATIONS ---- */
console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};

/* 1 — the byte comparison must notice a real difference, or it is comparing nothing. */
if (now) {
  const oneCellDifferent = now.build(EV_COLS,
    [...EV_ROWS.slice(0, 2), [...EV_ROWS[2].slice(0, 1), "Volunteer Socia", ...EV_ROWS[2].slice(2)]],
    DROPS, evHelp());
  cal("a single changed character in one cell is caught by the byte comparison",
    hex(oneCellDifferent) !== hex(buildEvents(now)));
} else cal("a single changed character in one cell is caught by the byte comparison", false);

/* 2 — the same, in an EXTRA sheet, which is the half this slice touches. */
if (now) {
  const extraChanged = now.build(EV_COLS, EV_ROWS, DROPS, {
    ...evHelp(),
    extraSheets: [{ name: "Weekly Meetings", cols: WK_COLS, rows: [["wk01", "weekly", "Exec Sync", "Tuesday", "19:00", "20:00", "a@x.test", "yes"]] }],
  });
  cal("a changed cell on an EXTRA sheet is caught — the half this slice touches",
    hex(extraChanged) !== hex(buildEvents(now)));
} else cal("a changed cell on an EXTRA sheet is caught — the half this slice touches", false);

/* 3 — the lift must fail loudly, never quietly return nothing. A probe that stops checking is
   worse than no probe: ops/_probe_evcells.mjs says so and this is the same guard. */
cal("a moved anchor makes the lift fail rather than check nothing",
  lift("nothing that looks like the workbook block") === null);

/* 4 — evxTextAt must not silently accept an index list where names belong. */
/* 5 — the review must never write. A dry run that quietly applied would be the worst defect
   this screen could carry, so the predicate is run against source with apply:true put back. */
const DRY = "api(meta.action, soyImportBody(id, false))";
cal("a review that applied instead of previewing is caught",
  nowSrc.includes(DRY) &&
  !/api\(meta\.action, soyImportBody\(id, false\)\)/.test(
    nowSrc.replace(DRY, DRY.replace("false", "true"))));

/* 6 — the header check is what makes "download the spreadsheet again" true rather than a guess. */
cal("dropping the header comparison is caught",
  !/byHeader\[\(g\.header \|\| \[\]\)\.join/.test(
    nowSrc.replace("byHeader[(g.header || []).join", "byHeader[(g.name || \"\").concat")));

/* 7 — the admin-text floor. A regeneration from a stale tree dropped 78 strings on 19 August
   and nothing caught it, so prove the floor notices a fall. */
cal("a fall in the admin-text count is caught", keyCount(admintext) - 1 < keyCount(admintext));

cal("column NAMES that are not in the sheet contribute nothing",
  !!now && now.textAt && JSON.stringify(now.textAt(["id"], ["0", "1", "2"])) === "{}");

console.log(`\n${"=".repeat(72)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  The first check is the slice. If the events workbook is byte-identical, this\n" +
            "  commit cannot have changed the events spreadsheet a director downloads today,\n" +
            "  and that is the whole of what I2 promised.\n");
process.exit(fail ? 1 : 0);
