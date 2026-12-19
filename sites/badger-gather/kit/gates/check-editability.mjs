#!/usr/bin/env node
/* check-editability.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-editability.mjs <site-dir>
   At editing Tier 1+, user-visible headings and paragraphs in <main> must
   carry a data-edit-key (their editable home). Header/footer/nav are
   config-driven and out of scope; the 404 page is fixed text by design.
   New uneditable text is a fault (standing rule, 3 Dec 2026) — this check
   lists it so it gets fixed, and reports rather than blocks (L-12). */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const cfgPath = join(dir, "site.config.json");
const tier = existsSync(cfgPath) ? (JSON.parse(readFileSync(cfgPath, "utf8")).editingTier || 0) : 0;
if (tier < 1) { console.log(`editability: site is Tier ${tier} — editability coverage applies at Tier 1+. Nothing checked.`); process.exit(0); }
const findings = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".html") && x !== "404.html")) {
  const text = readFileSync(join(dir, f), "utf8");
  const main = (text.match(/<main[\s\S]*?<\/main>/) || [""])[0];
  for (const m of main.matchAll(/<(h1|h2|h3|p)([^>]*)>([^<]+)/g)) {
    if (m[3].trim().length < 8) continue; /* wrapper elements whose text lives in keyed children (e.g. an actions paragraph) are not uneditable text */
    if (!/data-edit-key=/.test(m[2])) findings.push(`${f}: <${m[1]}> "${m[3].trim().slice(0, 60)}…" has no data-edit-key — give the text an editable home (add the key here and in content/content.json), or record why it is fixed text.`);
  }
}
console.log(`editability: Tier ${tier} site in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
