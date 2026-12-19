#!/usr/bin/env node
/* check-photos.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-photos.mjs <site-dir>
   Nicholas, 12 November 2026: a photograph is used ONCE on a site —
   once in total, not once per page: the same photograph used twice on
   a single page is a finding, as is one photograph used on two pages.
   The one exception is directions/wayfinding photography of the same
   destination, which may repeat where several pages give directions
   to it. A referencing page counts as a directions/wayfinding page
   only by the site's own structure: site.config.json names it so —
   a navigation label or a sectionPage title carrying a wayfinding
   term (direction / wayfinding / visit / find us / get here /
   location / map), or a page named with such a term — or its file
   name carries one of those terms as a whole word (visit.html,
   directions.html). A file name that merely CONTAINS "direction"
   as part of a longer word no longer earns the exception.
   LIMITATION: a directions page that the site's config does not
   name or title as one, and whose file name carries no whole-word
   wayfinding term, is not exempt — declare it in site.config.json.
   Nicholas, 23 November 2026: each site keeps a banned-asset list;
   a banned photograph is never used anywhere on any site. The list
   lives in <site-dir>/banned-assets.json:
     { "banned": [ { "file": "sea-of-support.jpg", "reason": "…",
                     "ruled": "2026-11-23" },
                   { "sha256": "…", "reason": "…" } ] }
   An entry names a photograph by file name, by the sha256 of its
   contents, or both. Every site keeps the file present even when
   the list is empty: the builder scaffold ships it empty, and a
   present file makes this gate report the banned-asset check as
   ACTIVE with its entry count; only a missing file reports the
   check as having no list. The scan hashes every image file in
   the site, so the same photograph under two names is one finding,
   and a banned hash is caught under any name. References are
   <img src> and CSS url() in the site's pages. */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";
import { createHash } from "node:crypto";

const dir = process.argv[2] || ".";
const IMG_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);
const findings = [];
const notes = [];

const walk = (d, out = []) => {
  if (!existsSync(d)) return out;
  for (const name of readdirSync(d)) {
    if (name === ".git" || name === "node_modules") continue;
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const rel = (p) => relative(dir, p).split("\\").join("/");
const hashOf = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

/* every image file in the site, by hash and by name */
const all = walk(dir);
const images = all.filter((p) => IMG_EXT.has(extname(p).toLowerCase()));
const byHash = new Map();
for (const p of images) {
  const h = hashOf(p);
  if (!byHash.has(h)) byHash.set(h, []);
  byHash.get(h).push(p);
}

/* the banned list */
let banned = [];
const bannedPath = join(dir, "banned-assets.json");
if (existsSync(bannedPath)) {
  try {
    banned = JSON.parse(readFileSync(bannedPath, "utf8")).banned || [];
    notes.push(`banned-assets.json present — banned-asset check ACTIVE, ${banned.length} ${banned.length === 1 ? "entry" : "entries"}.`);
  }
  catch { notes.push("banned-assets.json exists but does not parse — the banned-asset check ran with no list."); }
} else notes.push("no banned-assets.json in this site — the banned-asset half of the rule has no list to check against. Every site keeps one (DESIGN-PROCESS §2.1).");
const bannedHashes = new Set(banned.filter((b) => b.sha256).map((b) => b.sha256.toLowerCase()));
const bannedNames = new Map(banned.filter((b) => b.file).map((b) => [basename(b.file).toLowerCase(), b]));

/* directions/wayfinding pages, by the site's own structure (see the
   header for the test and its limitation) */
const WAY_TERMS = /direction|wayfinding|visit|find us|get here|getting here|location|\bmap\b/i;
const WAY_TOKENS = new Set(["direction", "directions", "wayfinding", "visit", "visiting", "location", "locations", "map", "maps"]);
const wayfinding = new Set(); /* site-relative paths of exempt pages */
let isWayfindingPage = () => false;
{
  const stemTokens = (name) => basename(name).replace(/\.[^.]*$/, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const addWay = (siteRel) => { if (siteRel && !siteRel.startsWith("..")) wayfinding.add(siteRel.split("\\").join("/")); };
  const cfgPath = join(dir, "site.config.json");
  if (existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
      for (const n of cfg.navigation || []) if (n.label && WAY_TERMS.test(n.label)) addWay(String(n.href || "").split(/[?#]/)[0]);
      for (const sp of cfg.sectionPages || []) if (sp.title && WAY_TERMS.test(sp.title)) addWay(sp.file);
      for (const p of cfg.pages || []) if (WAY_TERMS.test(p)) addWay(p === "home" ? "index.html" : p + ".html");
    } catch { /* an unparseable config earns no structural exemptions */ }
  }
  isWayfindingPage = (p) => wayfinding.has(rel(p)) || stemTokens(p).some((t) => WAY_TOKENS.has(t));
}

/* references from pages and stylesheets */
const uses = new Map(); /* resolved path -> Map of referencing file -> use count */
const addUse = (fromFile, ref) => {
  if (!ref || /^(https?:)?\/\//i.test(ref) || ref.startsWith("data:")) return;
  const clean = ref.split(/[?#]/)[0];
  if (!IMG_EXT.has(extname(clean).toLowerCase())) return;
  const resolved = clean.startsWith("/")
    ? join(dir, clean)
    : join(dir, relative(dir, fromFile).includes("/") ? join(relative(dir, fromFile).split("/").slice(0, -1).join("/"), clean) : clean);
  if (!uses.has(resolved)) uses.set(resolved, new Map());
  uses.get(resolved).set(fromFile, (uses.get(resolved).get(fromFile) || 0) + 1);
};
for (const p of all.filter((x) => [".html", ".css"].includes(extname(x).toLowerCase()))) {
  const text = readFileSync(p, "utf8");
  for (const m of text.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/gi)) addUse(p, m[1]);
  for (const m of text.matchAll(/url\(\s*"?([^")]+)"?\s*\)/gi)) addUse(p, m[1]);
}

/* duplicates: one photograph, more than one use — across pages, or
   repeated on a single page (wayfinding pages aside, per the header) */
const seenHashUses = new Map(); /* hash -> Map of referencing file -> use count */
for (const [resolved, froms] of uses) {
  if (!existsSync(resolved)) continue;
  const h = hashOf(resolved);
  if (!seenHashUses.has(h)) seenHashUses.set(h, new Map());
  for (const [f, count] of froms) if (!isWayfindingPage(f)) seenHashUses.get(h).set(f, (seenHashUses.get(h).get(f) || 0) + count);
}
for (const [h, fileCounts] of seenHashUses) {
  const names = (byHash.get(h) || []).map(rel).join(", ");
  if (fileCounts.size > 1) {
    findings.push(`photograph used on ${fileCounts.size} pages (${[...fileCounts.keys()].map(rel).join(", ")}) — file(s): ${names}. A photograph is used once on a site; replace the repeats from the organisation's library. Directions/wayfinding pages are the one exception.`);
  }
  for (const [f, count] of fileCounts) {
    if (count > 1) findings.push(`photograph used ${count} times on one page (${rel(f)}) — file(s): ${names}. A photograph is used once on a site, including on a single page; replace the repeats from the organisation's library. Directions/wayfinding pages are the one exception.`);
  }
}

/* banned assets present anywhere in the site */
for (const p of images) {
  const h = hashOf(p);
  const nameHit = bannedNames.get(basename(p).toLowerCase());
  if (bannedHashes.has(h)) findings.push(`${rel(p)}: this file's hash is on the site's banned-asset list — a banned photograph is never used anywhere. Remove the file and every reference to it.`);
  else if (nameHit) findings.push(`${rel(p)}: file name matches banned asset "${nameHit.file}" (${nameHit.reason || "no reason recorded"}) — a banned photograph is never used anywhere. Remove the file and every reference to it.`);
}

console.log(`photos: scanned ${images.length} image file(s), ${uses.size} referenced asset(s), in ${dir}.`);
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
