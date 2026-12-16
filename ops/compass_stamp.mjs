/* ops/compass_stamp.mjs — STAMP Badger Compass questions with the evidence they were written against.
 * Staged 4 October 2026.
 *
 * A question's `src` is the hash of the catalog fields named in its `ev`, taken from
 * repo/modules/resources.json at the moment the question is written or re-reviewed. At runtime a
 * question whose evidence no longer hashes to its stamp is withdrawn (netlify/lib/compass.mjs,
 * cpQuestionState), so a changed phone number or a hidden resource can never score anybody.
 *
 *   node ops/compass_stamp.mjs              stamps questions that have NO stamp; never re-stamps
 *   node ops/compass_stamp.mjs --check      stamps nothing; prints every stale or unstamped question
 *   node ops/compass_stamp.mjs --restamp ID re-stamps one question, after a person re-reviewed it
 * Prints a verdict line; its stdout is the result.
 *
 * THE WORDING, AND ITS VERSION (BC-14, his answer of 5 October 2026, §2). Beside `src`, each question carries `wh`, the
 * hash of its wording (cpWordingOf in netlify/lib/compass.mjs), and `v`, its version. An approval is given to a version
 * (cpReviewOf), so a question whose wording changes must get a new one:
 *   the plain run  records `wh` where it is missing (the version stays: the wording is the one already approved), and
 *                  where `wh` no longer matches, RAISES `v` and records the new `wh` — the question reads draft until a
 *                  super admin approves the new version. tools/import_copy_review.py runs it after writing bank rows.
 *   --check        changes nothing and names every question whose wording changed without a new version.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { cpSrcOf, cpWordingOf } from "../netlify/lib/compass.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BANK = path.join(ROOT, "repo", "modules", "compass-bank.json");
const bank = JSON.parse(fs.readFileSync(BANK, "utf8"));
const res = JSON.parse(fs.readFileSync(path.join(ROOT, "repo", "modules", "resources.json"), "utf8"));
const byId = new Map((res.items || []).map((x) => [x.id, x]));
const locPath = path.join(ROOT, "repo", "modules", "compass-locations.json");
const locs = fs.existsSync(locPath) ? JSON.parse(fs.readFileSync(locPath, "utf8")).records || {} : {};
/* FTB-1 — the building records are location records too (derive-builtin-compass.mjs says why) */
const bldPath = path.join(ROOT, "repo", "modules", "compass-buildings.json");
if (fs.existsSync(bldPath)) Object.assign(locs, JSON.parse(fs.readFileSync(bldPath, "utf8")).records || {});
/* OCM-1 — the off-campus place records too (COMPASS-OFF-CAMPUS-MAP) */
const ocmPath = path.join(ROOT, "repo", "modules", "compass-offcampus.json");
if (fs.existsSync(ocmPath)) Object.assign(locs, JSON.parse(fs.readFileSync(ocmPath, "utf8")).records || {});
const args = process.argv.slice(2);
const check = args.includes("--check");
const ri = args.indexOf("--restamp");
const restamp = ri >= 0 ? args[ri + 1] : "";
if (args.some((a, i) => !["--check", "--restamp"].includes(a) && !(ri >= 0 && i === ri + 1))) {
  console.log("compass_stamp: REFUSED — unknown argument. Use --check or --restamp <question id>."); process.exit(0);
}
let stamped = 0, stale = [], unstamped = [], worded = 0, raised = [], unversioned = [];
for (const q of bank.questions) {
  const wh = cpWordingOf(q);
  if (!q.wh) { if (!check) { q.wh = wh; worded++; } }
  else if (q.wh !== wh) { if (check) unversioned.push(q.id); else { q.v = (Number(q.v) || 1) + 1; q.wh = wh; raised.push(q.id); } }
  const now = cpSrcOf(q, byId, locs);
  if (q.id === restamp) { q.src = now; stamped++; continue; }
  if (!q.src) { if (check) unstamped.push(q.id); else { q.src = now; stamped++; } continue; }
  if (q.src !== now) stale.push(q.id);
}
if (restamp && !stamped) { console.log(`compass_stamp: REFUSED — no question has the id ${restamp}`); process.exit(0); }
if (!check && (stamped || worded || raised.length)) fs.writeFileSync(BANK, JSON.stringify(bank, null, 1) + "\n");
console.log(`compass_stamp: ${bank.questions.length} questions · ${stamped} stamped · ${stale.length} stale · ${unstamped.length} unstamped` +
  ` · ${worded} wording recorded · ${raised.length} new versions` + (check ? ` · ${unversioned.length} wording changed without a new version` : "") +
  (stale.length ? `\n  stale (evidence changed since review): ${stale.join(", ")}` : "") +
  (unstamped.length ? `\n  unstamped: ${unstamped.join(", ")}` : "") +
  (raised.length ? `\n  new version (wording changed — reads draft until approved again): ${raised.map((id) => id + " v" + bank.questions.find((q) => q.id === id).v).join(", ")}` : "") +
  (unversioned.length ? `\n  wording changed without a new version — run node ops/compass_stamp.mjs: ${unversioned.join(", ")}` : ""));
