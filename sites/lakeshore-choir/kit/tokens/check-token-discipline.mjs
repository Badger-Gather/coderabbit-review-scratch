#!/usr/bin/env node
/* check-token-discipline.mjs — kit gate (REPORTS, NEVER BLOCKS; exit 0 always).
   Scans CSS files for values that bypass the token system:
     - raw hex / rgb() / hsl() colours outside tokens.css itself
     - px lengths that are not on the 8px scale (0, 1, 2 border hairlines exempt)
     - references to primitive tokens (--palette-*) outside tokens.css / themes
   Usage: node check-token-discipline.mjs <file-or-dir> [...more]
   Every finding names the fix, per the house rule that errors carry their fix. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";

const targets = process.argv.slice(2);
if (!targets.length) { console.log("token-discipline: no targets given — nothing checked."); process.exit(0); }

function cssFiles(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) for (const e of readdirSync(p)) cssFiles(join(p, e), out);
  else if (p.endsWith(".css")) out.push(p);
  return out;
}
const files = targets.flatMap((t) => cssFiles(t));
const findings = [];
const ALLOWED_PX = new Set([0, 1, 2, 24, 44]); // hairlines, WCAG min target, house target

for (const file of files) {
  const isTokens = basename(file) === "tokens.css" || file.includes("/themes/");
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (!isTokens) {
      if (/#[0-9a-fA-F]{3,8}\b/.test(line) || /\b(rgb|rgba|hsl|hsla)\(/.test(line))
        findings.push(`${at} raw colour value — use a semantic token (var(--color-…)) from tokens.css; if no token fits, that is a design discussion, not a new literal.`);
      if (/--palette-/.test(line) && /var\(/.test(line))
        findings.push(`${at} component references a primitive (--palette-*); components consume the semantic layer only — swap to the matching --color-*/--accent-* token.`);
    }
    for (const m of line.matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
      const v = parseFloat(m[1]);
      if (!ALLOWED_PX.has(Math.abs(v)) && Math.abs(v) % 8 !== 0 && !/--palette|--text-|--leading/.test(line))
        findings.push(`${at} ${v}px is off the 8px spacing scale — use the nearest --space-* token (tokens.css, Layer 1).`);
    }
  });
}
console.log(`token-discipline: checked ${files.length} CSS file(s).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
