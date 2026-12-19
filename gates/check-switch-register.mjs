#!/usr/bin/env node
/* check-switch-register.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-switch-register.mjs <site-dir>
   Every behaviour switch is entered in docs/FEATURE-SWITCHES.md with a
   kind, an owner, and a removal or review date (owner ruling,
   28 November 2026, modelled on SPILL's register and its
   ops/switch-register.mjs): a release switch hides unfinished work and
   is deleted by its removal date; ops / permissioning switches are
   standing and are looked at again by their review date. This gate
   reads the register's own table — the same table people read, so the
   two cannot drift — and reports any entry missing a kind, an owner,
   or a date, and any date that has passed. The template a site copies
   is docs/FEATURE-SWITCHES.template.md. A target with no register has
   nothing for this gate to check and is reported not applicable. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const file = join(dir, "docs", "FEATURE-SWITCHES.md");
if (!existsSync(file)) {
  console.log(`switch-register: not applicable — no docs/FEATURE-SWITCHES.md in ${dir}. A site with behaviour switches copies docs/FEATURE-SWITCHES.template.md to that path and registers each switch.`);
  process.exit(0);
}
const findings = [];
const today = new Date().toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const empty = (s) => !s || s === "—" || s === "-";
const KINDS = ["release", "ops", "permissioning"];

const lines = readFileSync(file, "utf8").split("\n");
let header = null;
const rows = [];
lines.forEach((line, i) => {
  const t = line.trim();
  if (!t.startsWith("|")) return;
  const cells = t.split("|").slice(1, -1).map((c) => c.trim());
  if (cells.every((c) => /^-+$/.test(c.replace(/[: ]/g, "")))) return;
  if (!header) {
    const lower = cells.map((c) => c.toLowerCase());
    if (lower.some((c) => c.includes("switch")) && lower.some((c) => c.includes("kind"))) { header = lower; return; }
    return;
  }
  if (cells.length !== header.length) { findings.push(`line ${i + 1}: ${cells.length} column(s), the register's table has ${header.length} — the row does not parse against its own header.`); return; }
  const get = (name) => { const idx = header.findIndex((c) => c.includes(name)); return idx >= 0 ? cells[idx] : ""; };
  rows.push({ name: cells[0], kind: get("kind").toLowerCase(), owner: get("owner"), removeBy: get("remove"), reviewBy: get("review"), line: i + 1 });
});
if (!header) findings.push("docs/FEATURE-SWITCHES.md holds no register table (a header row naming Switch and Kind) — the register must stay readable by its own gate.");
if (header && !rows.length) findings.push("the register's table holds no switches.");

for (const r of rows) {
  if (empty(r.kind)) findings.push(`${r.name} (line ${r.line}): no kind — every entry carries a kind (release, ops, or permissioning).`);
  else if (!KINDS.includes(r.kind)) findings.push(`${r.name} (line ${r.line}): kind "${r.kind}" is not release, ops or permissioning.`);
  if (empty(r.owner)) findings.push(`${r.name} (line ${r.line}): no owner named.`);
  if (r.kind === "release") {
    if (!isDate(r.removeBy)) findings.push(`${r.name} (line ${r.line}): a release switch needs a removal date, the register says "${r.removeBy || "nothing"}".`);
    else if (r.removeBy < today) findings.push(`${r.name} (line ${r.line}): past its removal date ${r.removeBy} — remove the switch, or record a new date by decision.`);
  } else if (KINDS.includes(r.kind)) {
    if (empty(r.reviewBy) && empty(r.removeBy)) findings.push(`${r.name} (line ${r.line}): no removal or review date — a standing switch carries "standing" and a review date.`);
    else {
      if (!empty(r.reviewBy) && !isDate(r.reviewBy)) findings.push(`${r.name} (line ${r.line}): review date "${r.reviewBy}" is not a YYYY-MM-DD date.`);
      else if (isDate(r.reviewBy) && r.reviewBy < today) findings.push(`${r.name} (line ${r.line}): past its review date ${r.reviewBy} — review the switch or set a new date.`);
      if (isDate(r.removeBy) && r.removeBy < today) findings.push(`${r.name} (line ${r.line}): past its removal date ${r.removeBy}.`);
    }
  }
}
console.log(`switch-register: checked ${rows.length} entr${rows.length === 1 ? "y" : "ies"} in ${file} against today (${today}).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
