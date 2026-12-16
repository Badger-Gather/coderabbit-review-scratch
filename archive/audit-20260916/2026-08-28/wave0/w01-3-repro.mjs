/* W01-3 · DATA-005, the eighth export and the Mock half — the reproduction, at any revision.
 *
 * `node …/w01-3-repro.mjs 2333fd1` lifts every CSV quoter out of app.js AS IT WAS AT THAT
 * COMMIT and holds each to netlify/lib/csv.mjs's answer, then drives the "Save one person"
 * download end to end over a member's own free text. With no argument it reads the working
 * tree. Same method the branch's reviewers used; scaffolding, untracked.
 */
import { useRev, readAll } from "./mocklift.mjs";
import { csvCell } from "../../../../netlify/lib/csv.mjs";

useRev(process.argv[2]);
console.log(`app.js as at: ${process.argv[2] || "the working tree"}\n`);

const MARK = `replace(/"/g, '""')`;
const HEADER = /function\s+[A-Za-z_$][\w$]*\s*\(|function\s*\(/g;
const SRC = readAll();

function quoters(src) {
  const headers = [];
  for (let m; (m = HEADER.exec(src)); ) headers.push(m.index);
  const found = new Map();
  for (let at = src.indexOf(MARK); at >= 0; at = src.indexOf(MARK, at + 1)) {
    let from = -1;
    for (const h of headers) { if (h < at) from = h; else break; }
    const open = src.indexOf("{", from);
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}" && --depth === 0) { end = i + 1; break; }
    }
    if (end > at) found.set(String(from), { line: src.slice(0, from).split("\n").length, src: src.slice(from, end) });
  }
  return [...found.values()];
}
function bodyOf(src, name) {
  const at = src.indexOf(`function ${name}(`);
  if (at < 0) return "";
  const open = src.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  return "";
}

const HOSTILE = ['=HYPERLINK("x")', "=1+2", "+1+2", "-1+1", "@SUM(A1)", "\t=1+2", "\r=1+2"];
const found = quoters(SRC);
console.log(`${found.length} CSV quoter bodies in app.js`);
let bad = 0;
for (const { line, src } of found) {
  const name = (src.match(/function\s+([A-Za-z_$][\w$]*)/) || [, "(anonymous)"])[1];
  let fn;
  try { fn = new Function(`return (${src});`)(); }
  catch (e) { console.log(` FAIL  app.js:${line} ${name} would not lift: ${e.message}`); bad++; continue; }
  let wrong;
  try { wrong = HOSTILE.filter((v) => fn(v) !== csvCell(v)); }
  catch (e) { console.log(`  --   app.js:${line} ${name} takes something other than one cell (${e.message.slice(0, 40)})`); continue; }
  if (wrong.length) {
    bad++;
    console.log(` FAIL  app.js:${line} ${name} writes a formula straight out — ${JSON.stringify(wrong[0])} -> ${JSON.stringify(fn(wrong[0]))}, the backend writes ${JSON.stringify(csvCell(wrong[0]))}`);
  } else {
    console.log(`  ok   app.js:${line} ${name} answers exactly as the backend`);
  }
}

/* The eighth export, driven end to end: the builder behind "Save one person" in the admin
   People pane, over a member's own free text. */
const FIELDS = [{ key: "name", label: "Name" }, { key: "funFact", label: "Fun fact" },
                { key: "startingPassword", label: "Starting password" }];
const quoter = bodyOf(SRC, "csvFileCell") || bodyOf(SRC, "csvCell");
const src = [quoter, bodyOf(SRC, "apSavedFields"), bodyOf(SRC, "apPersonCsv")].join("\n");
const build = new Function("regFields", `${src}\nreturn apPersonCsv;`)(() => FIELDS);
const row = build({ name: "Katherine (Katie) Bell", funFact: '=HYPERLINK("http://evil","click")' }).split("\n")[1];
const ok = row.includes("'=HYPERLINK");
if (!ok) bad++;
console.log(`${ok ? "  ok  " : " FAIL "} the Save-one-person download writes: ${row}`);

console.log(`\n${bad} quoter(s) writing formulas\n`);
