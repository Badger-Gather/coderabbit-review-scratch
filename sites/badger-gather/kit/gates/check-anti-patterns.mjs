#!/usr/bin/env node
/* check-anti-patterns.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-anti-patterns.mjs <site-dir>
   Mechanically detectable entries from docs/ANTI-PATTERNS.md:
     AP-01  eyebrow pill markup (class k-hero__eyebrow) in a page — the
            informational case uses k-hero__kicker (unboxed text) instead.
     AP-04  a contained section nested inside another contained section
            (card-in-card), detected by [data-k-section] nesting depth.
     AP-14  more than one page in the site opening with a collage hero
            (k-hero-media__collage) — identical hero compositions across a
            site's pages are a finding; across SITES is a design-review
            duty, not detectable here.
   Everything else in ANTI-PATTERNS.md is judgment, checked in the design
   review (WORKFLOWS #8), not by this script. Findings are work items. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const pages = readdirSync(dir).filter((x) => x.endsWith(".html"));
let collagePages = [];
for (const f of pages) {
  const text = readFileSync(join(dir, f), "utf8");
  const eyebrows = (text.match(/k-hero__eyebrow/g) || []).length;
  if (eyebrows) findings.push(`${f}: ${eyebrows} eyebrow pill(s) (AP-01) — remove, or convert to an unboxed k-hero__kicker carrying real information (a date, a status, a jurisdiction).`);
  /* crude nesting scan: track [data-k-section] open/close by token order */
  let depth = 0, maxDepth = 0;
  for (const m of text.matchAll(/<section[^>]*data-k-section|<\/section>/g)) {
    if (m[0].startsWith("</")) depth = Math.max(0, depth - 1);
    else { depth++; maxDepth = Math.max(maxDepth, depth); }
  }
  if (maxDepth > 1) findings.push(`${f}: contained sections nested ${maxDepth} deep (AP-04) — group with spacing, headings, or tint instead of a card inside a card.`);
  if (/k-hero-media__collage/.test(text)) collagePages.push(f);
}
if (collagePages.length > 1) findings.push(`${collagePages.join(", ")}: ${collagePages.length} pages open with the collage hero (AP-14) — vary hero composition by page purpose.`);
console.log(`anti-patterns: checked ${pages.length} page(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
