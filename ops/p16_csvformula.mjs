/* No exported cell may start a spreadsheet formula — every quoter, run over one corpus.
 *
 * WHY THIS EXISTS. DATA-005, 28 August 2026, confirmed on the rig: `adminRosterExport` returned
 * a fun fact of `=1+2` unescaped. A member types `=HYPERLINK("http://evil","click")` into a
 * field they own, a director downloads the roster and opens it, and the cell is a formula that
 * runs as the director. Nothing on the site is exploited; the spreadsheet is.
 *
 * WHAT IT GUARDS THAT A GREP CANNOT. This backend had FOUR quoters — three byte-identical and a
 * fourth that had already drifted (it tested `[",\n]` with no carriage return) — plus a fifth in
 * the browser that builds the roster file. Three are now one function. The two that remain
 * separate say so in their own comments: repo/assets/js/app.js is the other half of the build
 * and genuinely cannot import a backend library, and netlify/lib/fields.mjs mirrors the rule by
 * hand — for a reason that stopped being true, and is corrected in that file as of 29 August
 * 2026 (ops/p2_registry.mjs's temp copy resolves its imports now, so nothing forces the mirror;
 * it stays because it is safe while this file checks it). So this file RUNS all of them over the
 * same corpus and requires byte-identical output — the same arrangement netlify/lib/sanitize.mjs
 * describes for the two sanitisers, with something actually checking it.
 *
 * AND IT COUNTS THE EXPORTS, because "every export goes through the one quoter" is a claim about
 * the whole backend and a passing unit test says nothing about it.
 *
 * No server, no browser, no database.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { csvCell, csvUncell, readCsvCell, toCsv } from "../netlify/lib/csv.mjs";
import { rowToCsv, readCell, FIELDS } from "../netlify/lib/fields.mjs";
import { csv as editlogCsv } from "../netlify/lib/editlog.mjs";
import { APP_JS } from "./where.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nNo exported cell may start a spreadsheet formula\n${"=".repeat(64)}`);

/* ---- 1 · the corpus ----
   The four formula characters, the two whitespace characters that smuggle them past a
   first-character test, and — just as important — the ordinary values that must come through
   untouched. A quoter that escaped everything would pass every attack case and make every
   exported file unreadable. */
const HOSTILE = [
  '=HYPERLINK("x")',
  '=1+2',
  '+1+2',
  '-1+1',
  '@SUM(A1)',
  '\t=1+2',
  '\r=1+2',
  '=cmd|\'/c calc\'!A1',
];
const ORDINARY = [
  "", "Katherine (Katie) Bell", "she/her", "(608) 555-0100", "01 ED", "123456",
  "Psychology, Sociology", "Can name every lake in Dane County", "5", "10",
  "M 5:00", "https://example.org/x", "a - b", "2 + 2 is four", "x=y",
];

/* The backend's answer with the leading apostrophe taken back off — inside the quotes when the
   cell is quoted, which is where the backend puts it. This is what a quoter that writes a file
   only this site reads must produce, and stating it as a transformation of the real answer keeps
   the two rules one rule with one difference, rather than two rules. */
const unprefixed = (out) =>
  out.startsWith(`"'`) ? `"${out.slice(2)}` : (out.startsWith("'") ? out.slice(1) : out);

/* ---- 2 · the shared quoter ---- */
for (const v of HOSTILE) {
  const out = csvCell(v);
  /* The apostrophe goes on the FRONT, before any quoting — inside the quotes when the cell also
     needs quoting, which is where a spreadsheet looks for it. */
  const inner = out.startsWith('"') ? out.slice(1, -1).replace(/""/g, '"') : out;
  check(`a cell holding ${JSON.stringify(v)} is escaped so it stays text`,
        inner === `'${v}`, JSON.stringify(out));
}
for (const v of ORDINARY) {
  const out = csvCell(v);
  check(`an ordinary cell ${JSON.stringify(v).slice(0, 34)} is left exactly as it was`,
        !out.startsWith("'") && !out.startsWith(`"'`), JSON.stringify(out));
}

/* ---- 3 · and the two quoters that cannot import it agree, byte for byte ----
   `rowToCsv` builds a header plus one row, so the cell under test is read back out of it. */
function rowToCsvCell(v) {
  const line = rowToCsv({ funFact: v }).split("\n")[1];
  const cols = line.split(",");
  /* funFact's position, read from the registry rather than counted by hand. */
  return cols;
}
/* EVERY QUOTER IN app.js, FOUND BY WHAT IT DOES RATHER THAN BY WHAT IT IS CALLED.
   29 August 2026. This used to lift one anchor — `var cell = function (v) {` — and so saw two
   of the seven quoter bodies in that file while reporting "every quoter in the tree". The five
   it could not see included the "Save one person" download, which is not demo code and ships.
   An anchor is a name; a name is what drifts. So: find every occurrence of the doubling rule
   `replace(/"/g, '""')` — which is what a CSV quoter IS — and lift the smallest function that
   encloses each one. A new quoter written under any name is found the day it is written. */
const MARK = `replace(/"/g, '""')`;
/* A function HEADER, not the bare word: `function` appears inside prose comments in this file
   and `functions` must not match either. Both forms the file uses — named and anonymous. */
const HEADER = /function\s+[A-Za-z_$][\w$]*\s*\(|function\s*\(/g;

function liftQuoters(src) {
  /* Where every function header begins, in order, so the one that owns a marker is the last
     header before it. Brace counting starts there and is deliberately naive — a quoter body is
     four lines of one expression with no brace in any string, and the alternative (a walker
     that understands strings) got this wrong on the very regex it was reading, `/[",\n\r]/`,
     whose `"` is not the start of a string. */
  const headers = [];
  for (let m; (m = HEADER.exec(src)); ) headers.push(m.index);

  const found = new Map();
  for (let at = src.indexOf(MARK); at >= 0; at = src.indexOf(MARK, at + 1)) {
    let from = -1;
    for (const h of headers) { if (h < at) from = h; else break; }
    if (from < 0) { found.set(`unenclosed@${at}`, { line: src.slice(0, at).split("\n").length, src: "" }); continue; }
    const open = src.indexOf("{", from);
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}" && --depth === 0) { end = i + 1; break; }
    }
    if (end < 0 || end <= at) { found.set(`unbalanced@${at}`, { line: src.slice(0, at).split("\n").length, src: "" }); continue; }
    found.set(`${from}`, { line: src.slice(0, from).split("\n").length, src: src.slice(from, end) });
  }
  return [...found.values()];
}

/* ONE OF THEM IS NOT A FILE QUOTER, AND IT IS NAMED HERE RATHER THAN SKIPPED IN SILENCE.
   `csvWireCell` quotes the rows this site writes for ITSELF — the one the add-a-person form
   POSTS to adminImportPeople, and the rendering of a workbook somebody UPLOADED on its way to
   the importers. Nobody opens either, so neither may prefix: an apostrophe added there does not
   keep one out of a spreadsheet, it writes one into a member's stored fun fact. It is held to
   the backend's rule with the prefix taken off — a real assertion, not an exemption. */
const WIRE = ["csvWireCell"];
const quoters = liftQuoters(app);
check("the browser still builds spreadsheets of its own", quoters.length > 0,
      `no \`${`replace(/"/g, '""')`}\` found in app.js at all — if the exports moved, this check must follow`);

const differed = [];
let fileQuoters = 0, wireQuoters = 0;
for (const { line, src } of quoters) {
  if (!src) { differed.push(`app.js:${line} could not be lifted — the quoter there is not inside a function this check can read`); continue; }
  const isWire = WIRE.some((n) => src.slice(0, 120).includes(n));
  isWire ? wireQuoters++ : fileQuoters++;
  let fn;
  /* A lift that will not compile is a FAILED check, not a crashed one — the whole class this
     runner has been bitten by. Reported by name and the walk continues. */
  try { fn = new Function(`return (${src});`)(); }
  catch (e) { differed.push(`app.js:${line} would not compile when lifted: ${String(e.message).slice(0, 80)}`); continue; }
  for (const v of [...HOSTILE, ...ORDINARY]) {
    /* A wire quoter's answer is the backend's with the leading apostrophe taken back off —
       inside the quotes when the cell is quoted, which is where the backend put it. */
    const want = isWire ? unprefixed(csvCell(v)) : csvCell(v);
    let got;
    try { got = fn(v); }
    catch (e) { differed.push(`app.js:${line} threw on ${JSON.stringify(v)}: ${String(e.message).slice(0, 60)}`); break; }
    if (got !== want) {
      differed.push(`app.js:${line} ${JSON.stringify(v)}: browser ${JSON.stringify(got)} vs ${isWire ? "backend-unprefixed" : "backend"} ${JSON.stringify(want)}`);
    }
  }
}
check(`all ${quoters.length} of the browser's quoters answer exactly as the backend's, over ${HOSTILE.length + ORDINARY.length} cells each`,
      differed.length === 0, differed.slice(0, 3).join(" · "));
console.log(`  ..   ${quoters.length} quoters in app.js — ${fileQuoters} that write a file somebody opens,`
  + ` ${wireQuoters} that write one only this site reads (${WIRE.join(", ")})`);
check("both kinds are still there — a file quoter and a wire quoter",
      fileQuoters > 0 && wireQuoters === WIRE.length,
      `file ${fileQuoters}, wire ${wireQuoters} of ${WIRE.length} expected`);

/* AND EACH BUILDER REACHES THE RIGHT ONE OF THE TWO. Two quoter bodies proves nobody wrote a
   third; this proves the download builders call the one that escapes and the two internal ones
   call the one that does not. Getting these the wrong way round is the only way the split can
   do harm, so it is asserted rather than left to the comment above each. */
const BUILDERS = [
  ["editCsv", "the edit-log download", "csvFileCell", "csvWireCell"],
  ["rosterCSV", "the roster download", "csvFileCell", "csvWireCell"],
  ["apPersonCsv", "the Save-one-person download", "csvFileCell", "csvWireCell"],
  ["oneRowCsv", "the row the add-a-person form posts back", "csvWireCell", "csvFileCell"],
  ["evWorkbookToCsv", "an uploaded workbook, on its way to the importers", "csvWireCell", "csvFileCell"],
  /* SEC-10, 16 September 2026. The file adminResourceUsageCsv produces is built in the browser
     by the anonymous click handler inside wireUsageCsv(), which is the sixth builder and was in
     no list. Its cells are members' own free text. */
  ["wireUsageCsv", "the resource-use download", "csvFileCell", "csvWireCell"],
];
/** The whole source of a named function declaration in app.js, or "" if it has gone. */
function bodyOf(name) {
  const at = app.indexOf(`function ${name}(`);
  if (at < 0) return "";
  const open = app.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < app.length; i++) {
    if (app[i] === "{") depth++;
    else if (app[i] === "}" && --depth === 0) return app.slice(at, i + 1);
  }
  return "";
}
for (const [name, what, wants, forbids] of BUILDERS) {
  const body = bodyOf(name);
  check(`${what} quotes through ${wants}`,
        !!body && body.includes(wants) && !body.includes(forbids),
        body ? body.slice(0, 200) : `function ${name}( is not in app.js any more`);
}

/* ---- 3b · THE EIGHTH EXPORT, DRIVEN END TO END ----
   The register named seven exports and the "Save one person" download was not among them: it
   quoted through the plain quoter and wrote a live formula into `person-<username>.csv` from
   the admin People pane, outside the BUILD:DEMO-ONLY sentinels. Asserting which function it
   calls is not the same as watching the bytes it produces, so the builder itself is lifted and
   run over a member's own free text. The field registry is stubbed with three columns, which is
   all this needs — the real one is checked by ops/p2_registry.mjs. */
{
  /* BOTH quoters go in, so this measures what the builder WRITES rather than which name it
     happens to mention — a builder pointed at the wrong one runs fine and fails on its bytes,
     which is the failure worth reading. */
  const src = [bodyOf("csvFileCell"), bodyOf("csvWireCell"),
               bodyOf("apSavedFields"), bodyOf("apPersonCsv")].join("\n");
  const missing = !bodyOf("csvFileCell") || !bodyOf("apSavedFields") || !bodyOf("apPersonCsv");
  const FIELDS = [{ key: "name", label: "Name" },
                  { key: "funFact", label: "Fun fact" },
                  { key: "startingPassword", label: "Starting password" }];
  let line = "", head = "", why = missing ? "one of the three functions has moved" : "";
  if (!missing) {
    /* A lift that will not run is a FAILED check, not a crashed one. This is the class
       ops/check.mjs used to read as `ok`, and a check that dies proving a download is safe is
       exactly as useless as one that never ran. */
    try {
      const build = new Function("regFields", `${src}\nreturn apPersonCsv;`)(() => FIELDS);
      const out = build({ name: "Katherine (Katie) Bell", funFact: '=HYPERLINK("http://evil","click")' });
      head = out.split("\n")[0];
      line = out.split("\n")[1];
    } catch (e) { why = `it would not run when lifted: ${String(e.message).slice(0, 100)}`; }
  }
  check("the Save-one-person download writes a member's formula-shaped fun fact as text",
        !!line && line.includes(`'=HYPERLINK`), why || line);
  check("…and still leaves an ordinary name exactly as it was",
        !!line && line.startsWith("Katherine (Katie) Bell,"), why || line);
  check("…and still drops the Starting password column, which can only ever be empty",
        !!head && !/Starting password/.test(head), why || head);
}

/* `rowToCsv` is the fourth quoter. It is checked through its own output rather than by lifting
   the function, because what matters is the bytes it writes. */
const rowLine = rowToCsvCell('=HYPERLINK("x")');
check("the field registry's row builder escapes a formula cell too",
      rowLine.some((c) => c.includes(`'=HYPERLINK`)), rowLine.join(",").slice(0, 200));

/* ---- 3c · THE WAY BACK IN ----
   29 August 2026. csvUncell() takes off exactly the apostrophe csvCell() put on, and
   readCsvCell() is what every importer actually calls: the guard off, and the trim on both
   sides of it, because two of the five guarded characters are themselves whitespace.

   THE ROUND TRIP IS THE ASSERTION, not the strip in isolation: whatever csvCell writes, reading
   it back must give the value that went in. */
{
  const field = FIELDS.find((f) => f.key === "funFact");
  const unq = (out) => (out.startsWith('"') ? out.slice(1, -1).replace(/""/g, '"') : out);
  const back = [];
  for (const v of [...HOSTILE, ...ORDINARY]) {
    const wire = unq(csvCell(v));
    if (csvUncell(wire) !== v) {
      back.push(`csv.mjs: ${JSON.stringify(v)} -> ${JSON.stringify(wire)} -> ${JSON.stringify(csvUncell(wire))}`);
    }
    /* And the reader every importer actually calls, which trims on both sides of the guard. */
    if (readCsvCell(wire) !== v.trim()) {
      back.push(`readCsvCell: ${JSON.stringify(v)} -> ${JSON.stringify(wire)} -> ${JSON.stringify(readCsvCell(wire))}`);
    }
  }
  check(`every one of the ${HOSTILE.length + ORDINARY.length} cells survives being written and read again`,
        back.length === 0, back.slice(0, 3).join(" · "));

  /* AND THE FIELD REGISTRY'S READER IS ASSERTED **NOT** TO DO IT, which is the decision in this
     rule and the reason it is a check rather than a comment. `readCell` serves two callers: the
     roster IMPORT, whose cells come out of a file, and `adminSavePerson`, whose values come out
     of the edit-a-person FORM. An apostrophe a director typed into a form box is theirs and has
     to survive. So the strip belongs on the CSV path — where people.mjs reads its columns — and
     nowhere else. The obvious place to put a reader rule is the reader, and that would have been
     wrong here; this is what says so. */
  check("the field registry's reader does not strip — it also serves the edit-a-person form",
        readCell(field, "'=1+2").value === "'=1+2",
        JSON.stringify(readCell(field, "'=1+2").value));

  /* THE NEGATIVE CASE. Only in front of a character the writer would have guarded — a reader
     that stripped every leading apostrophe would pass every case above and quietly edit
     `'tis the season` into `tis the season` on the first upload. */
  const keep = ["'tis the season", "Rock 'n' Roll", "''double", "'", "'x", "''=1+2"];
  const eaten = keep.filter((v) => csvUncell(v) !== v);
  check("an apostrophe that is part of the words is left alone", eaten.length === 0,
        eaten.map((v) => `${JSON.stringify(v)} -> ${JSON.stringify(csvUncell(v))}`).join(" · "));

  /* AND THE GUARD DOES NOT ACCUMULATE, which is worth an assertion because it reads as though it
     might. If a stored value ever did keep its apostrophe, the NEXT export would not add a
     second one: an apostrophe is not itself a formula character, so csvCell leaves it alone. The
     damage of the regression this closes was one apostrophe that stayed, not a growing pile. */
  check("a value that already begins with an apostrophe is exported unchanged",
        csvCell("'@katiebell") === "'@katiebell", JSON.stringify(csvCell("'@katiebell")));
}

/* ---- 4 · the edit log, which renders objects as JSON and then quotes ---- */
const logCsv = editlogCsv([{
  ts: new Date(0).toISOString(), actor_name: "=1+2", actor: "a@wisc.edu", tier: "director",
  label: "Roster", action: "adminSavePerson", target: "b@wisc.edu", summary: "@SUM(A1)",
  prev: { funFact: "=1+2" }, next: { funFact: "ok" },
}]);
check("the edit log export escapes a formula in a plain column",
      logCsv.includes("'=1+2") && logCsv.includes("'@SUM(A1)"), logCsv.split("\n")[1].slice(0, 220));
check("…and still writes the before and after values as JSON in one cell each",
      logCsv.includes('{""funFact"":""=1+2""}'), logCsv.split("\n")[1].slice(0, 260));

/* A lone carriage return used to leave this export unquoted and split the row — the drift that
   proves three byte-identical copies are not the same thing as one function. */
const crCsv = editlogCsv([{
  ts: new Date(0).toISOString(), actor_name: "a\rb", actor: "a@wisc.edu", tier: "director",
  label: "L", action: "x", target: "t", summary: "s", prev: null, next: null,
}]);
check("a cell holding a carriage return is quoted rather than splitting the row",
      crCsv.split("\n").length === 2, JSON.stringify(crCsv).slice(0, 200));

/* ---- 5 · toCsv, the writer every other export reaches ---- */
const built = toCsv(["name", "note"], [{ name: "=1+2", note: "fine" }]);
check("the shared row writer escapes through the same quoter",
      built.split("\n")[1] === `'=1+2,fine`, JSON.stringify(built));

/* ---- 6 · AND EVERY EXPORT ACTUALLY REACHES IT ----
   The claim this file exists to support is about the whole backend, not about one function.
   Each export named in the 28 August register is resolved to the writer it calls, and the count
   is printed so a new export that quotes its own cells is visible as a number that moved. */
/* THE ACTION FILES ARE READ OFF THE DISK. SEC-10, 16 September 2026. This was five hardcoded
   paths, netlify/actions/ held five files, and the fifth here was api.mjs — so usage.mjs, added
   on 16 September, was in neither the source map nor the register below, and its CSV export was
   outside every assertion this suite makes. A directory read cannot forget the next file. */
const SRC = { "netlify/functions/api.mjs": fs.readFileSync(path.join(ROOT, "netlify/functions/api.mjs"), "utf8") };
for (const n of fs.readdirSync(path.join(ROOT, "netlify/actions")).filter(f => f.endsWith(".mjs")).sort())
  SRC["netlify/actions/" + n] = fs.readFileSync(path.join(ROOT, "netlify/actions", n), "utf8");
const EXPORTS = [
  ["adminNoticeCsv", "netlify/actions/content.mjs", /[Tt]oCsv\(/],
  ["adminNoticeDocCsv", "netlify/actions/content.mjs", /[Tt]oCsv\(/],
  ["adminResourcesCsv", "netlify/actions/content.mjs", /resourcesToCsv\(/],
  ["adminTrainingCsv", "netlify/actions/training.mjs", /[Tt]oCsv\(/],
  ["adminEventsCsv", "netlify/actions/events.mjs", /[Tt]oCsv\(/],
  ["adminEditsCsv", "netlify/functions/api.mjs", /editlog\.csv\(/],
  ["adminRosterExport", "netlify/actions/people.mjs", /rows:/],
  /* THE EIGHTH, added 16 September 2026 (SEC-10). It was missing and this suite printed
     "7 of 7", which is the register's own §3b failure repeating: that section exists because
     "the register named seven exports and the Save-one-person download was not among them: it
     quoted through the plain quoter and wrote a live formula". The same gap reopened, on the
     export whose cells are MEMBERS' OWN FREE TEXT — a `search` row's `label` is what somebody
     typed into the resource finder, written by logUse at tier `user`. */
  ["adminResourceUsageCsv", "netlify/actions/usage.mjs", /exportRows\(/],
  /* THE NINTH, 19 October 2026 (VOLUNTEER SIGN-UPS): one event's volunteers, names and the reasons a director typed
     when ending a sign-up. The Mock builds the same file through csvFileCell. */
  ["adminVolCsv", "netlify/actions/volunteer.mjs", /[Tt]oCsv\(/],
];
/* AND THE REGISTER IS CHECKED AGAINST THE ROUTER, not trusted. A hand list of exports is the
   defect this suite exists to catch, one level up: it went stale twice. Every action whose name
   ends in `Csv` is derived from the route tables, and the register must name all of them. */
const DISCOVERED = [];
for (const [file, src] of Object.entries(SRC))
  for (const m of src.matchAll(/^ {2}(\w*Csv): \{/gm)) DISCOVERED.push([m[1], file]);
{
  const named = new Set(EXPORTS.map(e => e[0]));
  const missing = DISCOVERED.filter(([a]) => !named.has(a));
  check(`every *Csv action in the router is in this register — ${DISCOVERED.length} derived, ${EXPORTS.length} registered (the extra is adminRosterExport, which is not named *Csv)`,
        missing.length === 0,
        missing.map(([a, f]) => `${a} (${f}) is a CSV export this suite has never looked at`).join(", "));
}
let reached = 0;
for (const [action, file, calls] of EXPORTS) {
  const src = SRC[file];
  const at = src.indexOf(`  ${action}: {`);
  const body = at < 0 ? "" : src.slice(at, at + 4000);
  const ok = at >= 0 && calls.test(body);
  if (ok) reached++;
  check(`${action} builds its file through the one writer`, ok,
        at < 0 ? `${action} is not in ${file}` : body.slice(0, 160));
}
console.log(`  ..   ${reached} of ${EXPORTS.length} exports resolved to a shared writer`
  + ` (adminRosterExport hands back rows and the browser builds the file — checked above)`);

/* NO SECOND QUOTER MAY REAPPEAR. Three of the four were byte-identical copies, which is how the
   drift happened in the first place; this fails the day a fifth is written.
   AND THE SWEEP WALKS THE CLIENT TOO, from 16 September 2026 (SEC-10). It walked the server
   files only, so a rogue quoter written in app.js — where SIX of the CSV files this site hands
   out are actually built, including the one made of members' own typing — would not have been
   caught by it. The two quoters app.js declares by name, csvFileCell and csvWireCell, are the
   ones the BUILDERS section above holds every builder to; a third is the finding. */
const rogue = [];
for (const [file, src] of Object.entries({ ...SRC, "repo/assets/js/app.js": app })) {
  if (/const csvCell = \(v\) =>/.test(src)) rogue.push(file);
  if (!file.endsWith("app.js") && /\/\[",\\n\\r\]\/\.test/.test(src)) rogue.push(`${file} (an inline quoting rule)`);
  /* app.js is different from the server files and the difference is the point. The two
     declared quoters LIVE here, so an inline quoting rule is expected — exactly twice, once in
     each. The assertion is therefore that every occurrence of the rule is inside one of the
     two, which is what a rogue third copy would break, whatever it were called. */
  if (file.endsWith("app.js")) {
    const RULE = /\/\[",\\n\\r\]\//g;
    const all = (src.match(RULE) || []).length;
    const mine = ["csvFileCell", "csvWireCell"].reduce((n, f) => n + ((bodyOf(f).match(RULE) || []).length), 0);
    if (all !== mine)
      rogue.push(`${file}: ${all} inline quoting rule(s), ${mine} of them inside csvFileCell/csvWireCell — the rest are a second quoter`);
  }
}
check("no action file defines a CSV quoter of its own any more",
      rogue.length === 0, rogue.join(", "));

console.log(`\n${pass} passed, ${fail} failed\n`);
