#!/usr/bin/env node
/* check-secrets.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-secrets.mjs <dir>
   Scans front-end files (html/css/js/json, excluding kit test fixtures)
   for values that must never ship to a browser: provider key shapes,
   private-key blocks, and password assignments. Reports locations only —
   never prints the matched value. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const PATTERNS = [
  [/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/, "a private key block"],
  [/\bsk_(?:live|test)_[A-Za-z0-9]{8,}/, "a Stripe secret-key shape"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an AWS access-key shape"],
  [/\bghp_[A-Za-z0-9]{20,}/, "a GitHub token shape"],
  [/(?:password|passwd)\s*[:=]\s*["'][^"']{4,}["']/i, "a password assignment"],
];
function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) { for (const e of readdirSync(p)) { if (e !== "node_modules" && e !== ".git") walk(join(p, e), out); } }
  else if (/\.(html|css|js|mjs|json)$/.test(p)) out.push(p);
  return out;
}
const findings = [];
for (const f of walk(dir)) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => { for (const [re, what] of PATTERNS) if (re.test(line)) findings.push(`${f}:${i + 1} contains ${what} — remove it from front-end code; secrets live in the deployment environment, never in a shipped file.`); });
}
console.log(`secret-scan: checked ${walk(dir).length} file(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
