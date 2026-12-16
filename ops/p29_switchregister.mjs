/* The feature-switch register — every switch owned, and none past its date.
 *
 * The rule (owner ruling, 28 November 2026, item 7 of the GitHub practices
 * review; the full text is in docs/DECISIONS.md at the same date): every switch
 * that can turn behaviour on or off is entered in docs/FEATURE-SWITCHES.md with
 * an owner. A RELEASE switch — one that hides unfinished work — also carries a
 * removal date, and is deleted by it. The standing kinds (ops and permissioning
 * switches, long-lived by design) carry a review date instead, six months out,
 * and are looked at again by it. A switch past its date is a defect, so this
 * check reports it by name. REPORT-ONLY (owner ruling, 28 November 2026,
 * 23:50): checks report, they never block — the findings are named in the
 * output, the exit code stays 0, and the run continues.
 *
 * The register is a Markdown table on purpose: it is read by people in the
 * docs, and this check reads the same table, so the two cannot drift. A row
 * that does not parse fails the check — the register must stay readable by its
 * own gate.
 *
 * CALIBRATED 28 November 2026: green on the register as adopted; a throwaway
 * release row dated 2026-01-01 was reported, naming the switch.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REGISTER = path.join(ROOT, "docs", "FEATURE-SWITCHES.md");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const today = new Date().toISOString().slice(0, 10);

console.log(`\nFeature switches — the register\n${"=".repeat(62)}\n`);

let rows = [];
let parseProblems = [];
if (!fs.existsSync(REGISTER)) {
  parseProblems.push("docs/FEATURE-SWITCHES.md does not exist");
} else {
  const lines = fs.readFileSync(REGISTER, "utf8").split("\n");
  for (const [i, line] of lines.entries()) {
    const t = line.trim();
    if (!t.startsWith("|")) continue;
    const cells = t.split("|").slice(1, -1).map((c) => c.trim());
    if (cells[0] === "Switch" || cells.every((c) => /^-+$/.test(c.replace(/[: ]/g, "")))) continue;
    if (cells.length !== 6) { parseProblems.push(`line ${i + 1}: ${cells.length} columns, the register's table has 6`); continue; }
    rows.push({ line: i + 1, name: cells[0], kind: cells[1].toLowerCase(), owner: cells[2], removeBy: cells[3], reviewBy: cells[4], where: cells[5] });
  }
  if (!rows.length && !parseProblems.length) parseProblems.push("the register's table holds no switches");
}

check("the register exists and every row parses", parseProblems.length === 0, parseProblems.join("; "));

const KINDS = ["release", "ops", "permissioning"];
check("every switch is one of the three kinds (release, ops, permissioning)",
  rows.every((r) => KINDS.includes(r.kind)),
  rows.filter((r) => !KINDS.includes(r.kind)).map((r) => `${r.name}: "${r.kind}"`).join("; "));

check("every switch has an owner",
  rows.every((r) => r.owner && r.owner !== "—" && r.owner !== "-"),
  rows.filter((r) => !r.owner || r.owner === "—" || r.owner === "-").map((r) => r.name).join("; "));

const release = rows.filter((r) => r.kind === "release");
check("every release switch carries a removal date",
  release.every((r) => isDate(r.removeBy)),
  release.filter((r) => !isDate(r.removeBy)).map((r) => `${r.name}: "${r.removeBy}"`).join("; "));
check("no release switch is past its removal date",
  release.every((r) => !isDate(r.removeBy) || r.removeBy >= today),
  release.filter((r) => isDate(r.removeBy) && r.removeBy < today).map((r) => `${r.name}: removal date ${r.removeBy}`).join("; "));

const standing = rows.filter((r) => r.kind !== "release");
check("every standing switch is marked standing and carries a review date",
  standing.every((r) => r.removeBy.toLowerCase() === "standing" && isDate(r.reviewBy)),
  standing.filter((r) => !(r.removeBy.toLowerCase() === "standing" && isDate(r.reviewBy))).map((r) => `${r.name}: remove by "${r.removeBy}", review by "${r.reviewBy}"`).join("; "));
check("no standing switch is past its review date",
  standing.every((r) => !isDate(r.reviewBy) || r.reviewBy >= today),
  standing.filter((r) => isDate(r.reviewBy) && r.reviewBy < today).map((r) => `${r.name}: review date ${r.reviewBy}`).join("; "));

console.log(`\n${pass} passed, ${fail} failed\n`);
/* Report-only: the exit code stays 0 whatever was found (ruling, 28 November
 * 2026, 23:50). The FAIL lines above are the report; the run continues. */
