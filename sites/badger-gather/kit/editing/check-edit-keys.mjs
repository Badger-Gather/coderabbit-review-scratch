#!/usr/bin/env node
/* check-edit-keys.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-edit-keys.mjs <site-dir>
   Proves, per page: every data-edit-key is unique. And, when the site has
   content/content.json (Tier 1+): the content source and the pages name
   exactly the same keys, both ways. Every finding names its fix. */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const pageKeys = new Map();
for (const f of readdirSync(dir).filter((x) => x.endsWith(".html"))) {
  const text = readFileSync(join(dir, f), "utf8");
  const seen = new Map();
  for (const m of text.matchAll(/data-edit-key="([^"]+)"/g)) {
    if (seen.has(m[1])) findings.push(`${f}: key "${m[1]}" appears ${seen.get(m[1]) + 1} times — keys must be unique per page (Connect's hand-typed-key collision). Rename one occurrence and its content-source entry.`);
    seen.set(m[1], (seen.get(m[1]) || 0) + 1);
    if (!pageKeys.has(m[1])) pageKeys.set(m[1], f);
  }
}
const contentPath = join(dir, "content", "content.json");
if (existsSync(contentPath)) {
  const values = (JSON.parse(readFileSync(contentPath, "utf8")).values) || {};
  for (const k of Object.keys(values)) if (!pageKeys.has(k)) findings.push(`content/content.json: key "${k}" is not used by any page — remove it, or add the element that carries it.`);
  for (const [k, f] of pageKeys) if (!(k in values)) findings.push(`${f}: key "${k}" has no entry in content/content.json — add it, so the text has an editable home.`);
}
console.log(`edit-keys: checked ${pageKeys.size} key(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
