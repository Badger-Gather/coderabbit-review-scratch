#!/usr/bin/env node
/* check-nav-coverage.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-nav-coverage.mjs <site-dir>
   Nicholas, 4 December 2026 ("Add it as a rule from now on"): a
   navigation menu carries links to the main sections — where a menu
   lists a section's siblings, a main section is not missing from it.
   SPILL's Tools menu gained its missing Directory link the day the rule
   was set. The rule is stated in components/header-nav/ and
   components/admin-shell/; this check compares every menu block in the
   site's pages (a <nav>, or an element whose class names it a menu,
   tools grid, or rail) against the main sections in site.config.json
   `navigation`: a menu carrying at least two main-section links but
   missing another is a finding. A menu carrying fewer than two is a
   local menu, not a section menu, and is not judged. */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const notes = [];

let sections = [];
const cfgPath = join(dir, "site.config.json");
if (existsSync(cfgPath)) {
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    sections = (cfg.navigation || []).map((n) => (typeof n === "string" ? n : n.href)).filter(Boolean);
  } catch { notes.push("site.config.json exists but does not parse — no section list to check against."); }
} else notes.push("no site.config.json in this target — no main-section list to check menus against.");
const norm = (h) => basename(h.split(/[?#]/)[0]);

if (sections.length >= 2) {
  const sectionSet = new Set(sections.map(norm));
  const pages = existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".html")) : [];
  for (const f of pages) {
    const text = readFileSync(join(dir, f), "utf8");
    const blocks = [];
    for (const m of text.matchAll(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi)) blocks.push({ kind: "<nav>", html: m[0] });
    for (const m of text.matchAll(/<[^>]+\bclass\s*=\s*"[^"]*(menu|tools|rail)[^"]*"[^>]*>/gi)) {
      /* capture the block loosely: from this tag to its matching close is
         beyond a regex; the link set is taken from the next 4000 chars,
         which covers the kit's menu markup. */
      blocks.push({ kind: "menu block", html: text.slice(m.index, m.index + 4000) });
    }
    blocks.forEach((b, i) => {
      const hrefs = new Set([...b.html.matchAll(/href\s*=\s*"([^"]+)"/gi)].map((m) => norm(m[1])));
      const carried = sections.filter((s) => hrefs.has(norm(s)));
      const missing = sections.filter((s) => !hrefs.has(norm(s)));
      if (carried.length >= 2 && missing.length)
        findings.push(`${f}: ${b.kind} ${i + 1} carries ${carried.length} main-section link(s) but is missing ${missing.join(", ")} — a menu that lists a section's siblings carries the main sections (header-nav / admin-shell).`);
    });
  }
  console.log(`nav-coverage: checked menus against ${sections.length} main section(s) from site.config.json in ${dir}.`);
} else {
  console.log(`nav-coverage: nothing checked in ${dir} (fewer than two main sections known).`);
}
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
