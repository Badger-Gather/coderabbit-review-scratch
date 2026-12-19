#!/usr/bin/env node
/* check-doc-references.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-doc-references.mjs <target-dir> [exceptions.json]
   Help and documentation must name controls and screens by their exact
   on-screen names (STYLE-GUIDE N1; decisions R-10/R-11). This check builds
   the name inventory — kit component names, registry terms, pattern names,
   and the target's own navigation labels from site.config.json — then scans
   the target's docs for quoted candidate names ("Title Case" phrases and
   `backticked` labels) that match nothing in the inventory. A hit is a
   CANDIDATE, not a verdict: a person verifies whether the name is a renamed
   or removed control (a defect) or a legitimate name the inventory lacks
   (extend the inventory or record an exception). */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const kitRoot = join(here, "..", "..");
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();

const inventory = new Set();
const addName = (s) => { if (s) inventory.add(s.toLowerCase()); };
// Kit components: folder names and README titles.
for (const d of readdirSync(join(kitRoot, "components"))) {
  addName(d.replace(/-/g, " "));
  const readme = join(kitRoot, "components", d, "README.md");
  if (existsSync(readme)) { const m = readFileSync(readme, "utf8").match(/^#\s+(.+)$/m); if (m) addName(m[1].trim()); }
}
// Registry terms.
try { for (const r of JSON.parse(readFileSync(join(here, "..", "terminology.json"), "utf8")).records) addName(r.term); } catch { /* registry unreadable — candidates will over-report; noted below */ }
// Pattern names.
for (const f of walk(join(here, "..", "patterns"), [".md"])) { const m = readFileSync(f, "utf8").match(/^# Pattern `[^`]+` — (.+)$/m); if (m) addName(m[1].trim()); }
// The target's own navigation labels.
const cfgFile = join(target, "site.config.json");
if (existsSync(cfgFile)) {
  try {
    const cfg = JSON.parse(readFileSync(cfgFile, "utf8"));
    const scan = (o) => { if (Array.isArray(o)) o.forEach(scan); else if (o && typeof o === "object") { if (typeof o.label === "string") addName(o.label); Object.values(o).forEach(scan); } };
    scan(cfg);
  } catch { /* invalid config is the config gate's finding, not this one's */ }
}

const CANDIDATE_RE = /"([A-Z][A-Za-z]+(?: [A-Za-z][A-Za-z]+){1,4})"|`([A-Z][A-Za-z]+(?: [A-Za-z][A-Za-z]+){1,4})`/g;
const findings = [];
const docs = walk(join(target, "docs"), [".md"]);
for (const f of docs) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(CANDIDATE_RE)) {
      const name = m[1] || m[2];
      if (inventory.has(name.toLowerCase())) continue;
      if (isExcepted(exceptions, "doc-references", rel(target, f), t)) continue;
      findings.push(`${rel(target, f)}:${i + 1}: "${name}" matches no component, registry term, pattern, or navigation label — verify it is not a renamed or removed control; if the name is legitimate, record an exception with the reason.`);
    }
  });
}
report("doc-references", target, docs.length, findings, [`name inventory: ${inventory.size} names`, "hits are candidates for human verification, not verdicts"]);
process.exit(0);
