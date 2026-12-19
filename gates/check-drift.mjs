#!/usr/bin/env node
/* check-drift.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-drift.mjs <repo-dir>
   Vendor pointer files (CLAUDE.md, GEMINI.md, .github/copilot-instructions.md)
   must stay pointers to AGENTS.md: at most 15 lines, and they must name
   AGENTS.md. A pointer that has grown substantive content is two sources
   of truth — the drift this check exists to catch. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const POINTERS = ["CLAUDE.md", "GEMINI.md", join(".github", "copilot-instructions.md")];
const findings = [];
for (const rel of POINTERS) {
  const p = join(dir, rel);
  if (!existsSync(p)) continue;
  const text = readFileSync(p, "utf8");
  const lines = text.split("\n").filter((l) => l.trim()).length;
  if (!/AGENTS\.md/.test(text)) findings.push(`${rel}: does not point at AGENTS.md — a pointer file names the one instruction file; add the pointer line.`);
  if (lines > 15) findings.push(`${rel}: ${lines} non-empty lines — pointer files stay pointers (<=15). Move the substance into AGENTS.md or docs/ and leave the pointer.`);
}
console.log(`pointer-drift: checked ${POINTERS.length} possible pointer file(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
