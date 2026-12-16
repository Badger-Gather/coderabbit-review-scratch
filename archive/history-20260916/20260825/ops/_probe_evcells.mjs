/* ops/_probe_evcells.mjs — THE TWO HALVES OF THE CELL READER, OVER ONE TABLE OF CASES.
 *
 * Part 20's normalisation is written twice: netlify/lib/evfile.mjs for the server, and a twin
 * inside the Mock in repo/assets/js/app.js, which is not a module and cannot import. A rule
 * written twice is a rule that has already diverged; you just have not found out which way yet.
 *
 * So this runs BOTH over the same table and fails if they ever disagree, and it fails just as
 * loudly if it cannot find the Mock's block — a probe that quietly stops checking is worse than
 * no probe, and this build has already met two comments naming checkers that do not exist.
 *
 * Run:  node ops/_probe_evcells.mjs
 */
import { readFileSync } from "node:fs";
import { cellFor, dateCell, timeCell, tidy, linkText } from "../netlify/lib/evfile.mjs";

const SRC = readFileSync(new URL("../repo/assets/js/app.js", import.meta.url), "utf8");
const A = SRC.indexOf("        var pad2M = function (n)");
const B = SRC.indexOf("        };", SRC.indexOf("var evCellFor = function (col, raw)"));
if (A < 0 || B < 0) {
  console.log("FAIL — the Mock's cell block was not found. Renamed, or deleted.");
  process.exit(1);
}
const mockSrc = SRC.slice(A, B + "        };".length);
const mock = new Function(mockSrc + "\nreturn { evCellFor: evCellFor, evDateCell: evDateCell, evTimeCell: evTimeCell, tidyM: tidyM, linkTextM: linkTextM };")();

/* [column, what the file holds, what it must become] */
const CASES = [
  /* dates — the serial his workbook wrote, and the four the reader now understands */
  ["date", "46268", "2026-09-03"],
  ["date", "46286", "2026-09-21"],
  ["date", "46295", "2026-09-30"],
  ["date", "46316", "2026-10-21"],
  ["date", "46342", "2026-11-16"],
  ["date", "46268.75", "2026-09-03"],
  ["date", "2026-09-03", "2026-09-03"],
  ["date", "2026-9-3", "2026-09-03"],
  ["date", "9/3/2026", "2026-09-03"],
  ["date", "09/03/2026", "2026-09-03"],
  ["date", "15/9/2026", "2026-09-15"],
  ["date", "3 September 2026", "2026-09-03"],
  ["date", "September 3, 2026", "2026-09-03"],
  ["date", "Sep 3 2026", "2026-09-03"],
  ["endDate", "46268", "2026-09-03"],
  /* dates that must STILL be refused, so they come back untouched */
  ["date", "2026", "2026"],
  ["date", "12", "12"],
  ["date", "19999", "19999"],
  ["date", "80001", "80001"],
  ["date", "9/3/26", "9/3/26"],
  ["date", "2026-02-30", "2026-02-30"],
  ["date", "13/13/2026", "13/13/2026"],
  ["date", "Smarch 3 2026", "Smarch 3 2026"],
  ["date", "", ""],
  /* times — the refusal he hit, and every shape a sheet or a person writes */
  ["start", "0.75", "18:00"],
  ["end", "0.7916666666666666", "19:00"],
  ["start", "0.7291666666666666", "17:30"],
  ["start", "0.7083333333333334", "17:00"],
  ["start", "0", "00:00"],
  ["start", "0.5", "12:00"],
  ["start", "46268.75", "18:00"],
  ["start", "9:00", "9:00"],
  ["start", "09:00", "09:00"],
  ["start", "18:00:00", "18:00:00"],
  ["start", "6:00 PM", "18:00"],
  ["start", "6 PM", "18:00"],
  ["start", "6:00p.m.", "18:00"],
  ["start", "12:00 AM", "00:00"],
  ["start", "12:30 PM", "12:30"],
  ["start", "11:59 pm", "23:59"],
  /* times that must STILL be refused */
  ["start", "18", "18"],
  ["start", "46268", "46268"],
  ["start", "0.99999", "0.99999"],
  ["start", "13:00 PM", "13:00 PM"],
  ["start", "half four", "half four"],
  ["start", "", ""],
  /* a no-break space in front of a time, which is invisible in a spreadsheet */
  ["start", " 9:00", "9:00"],
  ["date", " 46268​", "2026-09-03"],
  /* the hyperlink the reader wraps every linked cell in */
  ["contact", '=HYPERLINK("mailto:josie@wisc.edu","Josie Lee")', "Josie Lee"],
  ["contact", '=HYPERLINK("mailto:josie@wisc.edu")', "josie@wisc.edu"],
  ["name", '=HYPERLINK("https://x.test","Student Supporter Training")', "Student Supporter Training"],
  ["contact", "josie@wisc.edu", "josie@wisc.edu"],
  /* the sign-up column keeps its formula, because parseSignupCell is what reads it */
  ["signupUrl", '=HYPERLINK("https://forms.gle/jZ2Y4Stcq725ABMy7","Sign up")',
                '=HYPERLINK("https://forms.gle/jZ2Y4Stcq725ABMy7","Sign up")'],
  ["signupUrl", "https://forms.gle/jZ2Y4Stcq725ABMy7", "https://forms.gle/jZ2Y4Stcq725ABMy7"],
  /* the closed sets, whatever the casing */
  ["status", "Published", "published"],
  ["status", "WITHDRAWN", "withdrawn"],
  ["scope", "Whole", "whole"],
  ["scope", "Team", "team"],
  /* a column that is only ever words is left alone */
  ["location", "SAC Room 4210", "SAC Room 4210"],
  ["whoFor", "Staff & Volunteers not already a Student Supporter",
             "Staff & Volunteers not already a Student Supporter"],
  ["spill", "TRUE", "TRUE"],
  ["spill", "1", "1"],
];

let bad = 0, split = 0;
for (const [col, raw, want] of CASES) {
  const got = cellFor(col, raw);
  const alt = mock.evCellFor(col, raw);
  const show = JSON.stringify(raw);
  if (got !== want) { console.log(`  server  ${col} ${show} -> ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); bad++; }
  if (alt !== got) { console.log(`  SPLIT   ${col} ${show} -> server ${JSON.stringify(got)}, Mock ${JSON.stringify(alt)}`); split++; }
}

/* Every date in the guarded range round-trips: the epoch is right at both ends, not just on
   the five dates the rule was written for. */
let roundtrip = 0;
for (let n = 20000; n <= 80000; n += 7) {
  const iso = dateCell(String(n));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) { roundtrip++; continue; }
  const back = Math.round((Date.UTC(...iso.split("-").map((x, i) => (i === 1 ? Number(x) - 1 : Number(x))))
                           - Date.UTC(1899, 11, 30)) / 86400000);
  if (back !== n) roundtrip++;
}

/* Every minute of the day survives the fraction, which is the arithmetic that turns 0.75 into
   18:00 — off by one minute anywhere would be invisible on five rows and wrong on a hundred. */
let minute = 0;
for (let m = 0; m < 1440; m++) {
  const want = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  if (timeCell(String(m / 1440)) !== want) minute++;
}

console.log(`\ncases ${CASES.length} · wrong ${bad} · halves disagreeing ${split}`);
console.log(`date serials round-tripped 20000..80000 step 7 · wrong ${roundtrip}`);
console.log(`every minute of the day through timeCell · wrong ${minute}`);
if (bad || split || roundtrip || minute) { console.log("\nPROBE FAILED"); process.exit(1); }
console.log("\nPROBE OK — both halves agree on every case");
