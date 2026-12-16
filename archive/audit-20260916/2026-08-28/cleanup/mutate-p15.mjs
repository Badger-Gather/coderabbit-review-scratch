/* mutate-p15.mjs — RIG-DEAD-3, closed and then proved closed.
 * ==========================================================================================
 * Wave 0.1 measured the exact mutation this guards against: RESET_CODE_TTL_HOURS widened from
 * twelve hours to TEN YEARS, and ops/p15_resetexpiry.mjs stayed 10 passed, 0 failed
 * (wave0/REPORT-W01.md §3(c)). That is the row this file has to turn red, and the first one
 * below is that exact edit.
 *
 * The rest close the doors a single assertion would leave open: widening BOTH copies of the
 * number, moving the boundary without moving the constant, and cutting the action loose from
 * the function that reads it.
 *
 *   node docs/audit/2026-08-28/cleanup/mutate-p15.mjs
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const AUTH = "netlify/lib/auth.mjs";
const MIG = "netlify/database/migrations/012_reset_expiry/migration.sql";
const PEOPLE = "netlify/actions/people.mjs";
const CHECK = "ops/p15_resetexpiry.mjs";
const FILES = [AUTH, MIG, PEOPLE];
const originals = Object.fromEntries(FILES.map((f) => [f, fs.readFileSync(f, "utf8")]));

/* [name, [[file, find, replace], …]] — a row may edit more than one file, because "widen both
   copies" is a real thing somebody would do and a one-file harness could not express it. */
const MUTATIONS = [
  ["the window is widened to ten years — Wave 0.1's exact mutation, which used to pass",
   [[AUTH, "export const RESET_CODE_TTL_HOURS = 12;", "export const RESET_CODE_TTL_HOURS = 87600;"]]],

  ["the window is widened to a week",
   [[AUTH, "export const RESET_CODE_TTL_HOURS = 12;", "export const RESET_CODE_TTL_HOURS = 168;"]]],

  ["the migration is widened and the constant is not",
   [[MIG, "INTERVAL '12 hours'", "INTERVAL '240 hours'"]]],

  ["BOTH copies are widened together, so they still agree with each other",
   [[AUTH, "export const RESET_CODE_TTL_HOURS = 12;", "export const RESET_CODE_TTL_HOURS = 87600;"],
    [MIG, "INTERVAL '12 hours'", "INTERVAL '87600 hours'"]]],

  ["resetCodeExpiry stops reading the constant and hard-codes a day",
   [[AUTH, "return new Date(now + RESET_CODE_TTL_HOURS * 3600 * 1000).toISOString();",
     "return new Date(now + 24 * 3600 * 1000).toISOString();"]]],

  /* There are TWO writers — adminResetPassword and adminMergePeople — so this breaks one and
     leaves the other, which is the shape a real regression takes and the reason the check
     counts them rather than looking for one. */
  ["adminResetPassword dates its own code instead of calling resetCodeExpiry()",
   [[PEOPLE, "VALUES (${u}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${resetCodeExpiry()})",
     "VALUES (${u}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${new Date(Date.now() + 86400000).toISOString()})"]]],

  ["adminMergePeople dates its own code instead of calling resetCodeExpiry()",
   [[PEOPLE, "VALUES (${keep}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${resetCodeExpiry()})",
     "VALUES (${keep}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${new Date(Date.now() + 86400000).toISOString()})"]]],

  /* The control. Every row above widens the WINDOW; this one removes the enforcement, which is
     what the file already tested before today. It has to stay red, or the new assertions have
     been bought by weakening the old ones. */
  ["the reader stops looking at the clock altogether",
   [[AUTH, "  return Number.isFinite(at) && at > now;", "  return true;"]]],
];

const rows = [];
try {
  for (const [name, edits] of MUTATIONS) {
    let ok = true;
    for (const [file, find, repl] of edits) {
      const src = fs.readFileSync(file, "utf8");
      if (src.split(find).length - 1 !== 1) { ok = false; break; }
      fs.writeFileSync(file, src.replace(find, repl));
    }
    if (!ok) { for (const f of FILES) fs.writeFileSync(f, originals[f]); rows.push([name, "NOT APPLIED", null]); continue; }
    let out = "";
    try { out = execFileSync("node", [CHECK], { encoding: "utf8" }); }
    catch (e) { out = String((e.stdout || "") + (e.stderr || "")); }
    for (const f of FILES) fs.writeFileSync(f, originals[f]);
    const m = /(\d+) passed, (\d+) failed/.exec(out);
    rows.push([name, m ? Number(m[2]) : -1, [...out.matchAll(/^ FAIL {2}(.+)$/gm)].map((x) => x[1].trim())]);
  }
} finally {
  for (const f of FILES) fs.writeFileSync(f, originals[f]);
}
const back = FILES.every((f) => fs.readFileSync(f, "utf8") === originals[f]);

console.log(`# mutation test — ops/p15_resetexpiry.mjs against ${MUTATIONS.length} widened windows\n`);
for (const [name, failed, names] of rows) {
  if (names === null) { console.log(`  ??  ${name} — ${failed}`); continue; }
  console.log(`  ${failed > 0 ? "RED " : "GREEN"}  ${String(failed).padStart(3)} assertions fail — ${name}`);
  for (const n of names) console.log(`          ${n}`);
}
console.log(`\nall three files restored byte-for-byte: ${back ? "yes" : "NO — RESTORE THEM BY HAND"}`);
const green = rows.filter(([, f]) => f === 0);
console.log(green.length ? `\n${green.length} mutation(s) went UNCAUGHT:\n  ` + green.map(([n]) => n).join("\n  ")
                         : "\nevery mutation reddens the check, each under its own name.");
