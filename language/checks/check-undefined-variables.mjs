#!/usr/bin/env node
/* check-undefined-variables.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-undefined-variables.mjs <target-dir> [exceptions.json]
   Two passes:
   1. Pattern consistency — in every pattern file (the kit's language/patterns/,
      plus a target's own language/patterns/ if it has one), every {{variable}}
      used anywhere in the file must be declared in its Variables field, and
      every declared variable should be used. An undeclared variable is the
      classic template defect: a message shipping with a raw {{amount}} or a
      silently empty slot.
   2. Target scan — {{variables}} in the target's pages and content
      sources (.html, .json) must be declared by some pattern in pass 1.
   Markdown prose is not scanned in pass 2: documentation talks *about*
   variables, templates *use* them. Out of pass 2's scope, by design:
   builder/ templates (their substitution variables are the builder's own
   schema, validated by builder/schema.mjs — a different system from content
   patterns), gallery/ (generated from components), tests/ fixtures, and a
   site's vendored kit/ copy (checked at the kit, not per site). */
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();

const VAR_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const usedIn = (text) => [...text.matchAll(VAR_RE)].map((m) => m[1]);
function declaredIn(text) {
  const m = text.match(/\*\*Variables:\*\*([^\n]*(?:\n(?![-*] \*\*)[^\n]*)*)/);
  if (!m) return null; // no Variables field — the pattern contract is broken, reported by the caller
  return [...m[1].matchAll(/`([a-zA-Z0-9_]+)`/g)].map((x) => x[1]);
}

const patternDirs = [...new Set([resolve(here, "..", "patterns"), resolve(target, "language", "patterns")])];
const declaredGlobal = new Set();
const findings = [];
let patternCount = 0;
for (const dir of patternDirs) {
  for (const f of walk(dir, [".md"])) {
    if (f.endsWith("README.md")) continue;
    patternCount++;
    const text = readFileSync(f, "utf8");
    const declared = declaredIn(text);
    const used = [...new Set(usedIn(text))];
    if (declared === null) { findings.push(`${rel(target, f)}: pattern has no Variables field — the pattern contract requires one (language/patterns/README.md).`); continue; }
    declared.forEach((v) => declaredGlobal.add(v));
    for (const v of used) if (!declared.includes(v)) findings.push(`${rel(target, f)}: {{${v}}} is used but not declared in the Variables field — declare it with its source, or remove it.`);
    for (const v of declared) if (!used.includes(v)) findings.push(`${rel(target, f)}: {{${v}}} is declared but never used — remove the declaration or use the variable.`);
  }
}

const OUT_OF_SCOPE = ["language/", "builder/", "gallery/", "sites/", "tests/"];
let scanned = 0;
for (const f of walk(target, [".html", ".json"])) {
  const r = rel(target, f);
  if (OUT_OF_SCOPE.some((p) => r.startsWith(p)) || r.includes("/kit/")) continue;
  const text = readFileSync(f, "utf8");
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    for (const v of usedIn(line)) {
      scanned++;
      if (!declaredGlobal.has(v) && !isExcepted(exceptions, "undefined-variables", rel(target, f), t))
        findings.push(`${rel(target, f)}:${i + 1}: {{${v}}} is not declared by any pattern — declare it in the pattern that owns this message (language/patterns/), or remove it.`);
    }
  });
}
report("undefined-variables", target, patternCount, findings, [`pass 2 examined ${scanned} variable use(s) in templates/content sources`]);
process.exit(0);
