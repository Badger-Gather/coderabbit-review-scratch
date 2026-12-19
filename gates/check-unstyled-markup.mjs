#!/usr/bin/env node
/* check-unstyled-markup.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-unstyled-markup.mjs <site-dir>
   Nicholas's pattern ruling, 9 December 2026 (fix step 3 of the kit
   pattern investigation): a page's markup is styled only if the
   classes it uses resolve to rules in stylesheets the page actually
   loads, and the page carries its chrome. Two shipped faults are
   this check's reason to exist: Gather's first build omitted the
   header/footer components from its spec, so the header rendered as
   a bulleted list on all 14 pages (the site's own CRITIQUE, fault
   1); and the first document centre shipped as three bare <ul>
   lists inside one section — a wall of text with no style — because
   no component existed for the surface and nothing checked the
   markup it shipped as. For every top-level page in the site this
   gate reports:
     - classes used inside <main> that no stylesheet the page loads
       defines (a builder's hand-rolled class names resolve to
       nothing, and the surface renders unstyled);
     - <ul>/<ol> lists inside <main> carrying no class at all (no
       stylesheet can reach them — the bare-list fault itself);
     - a missing header chrome (header-nav's .k-header or
       admin-shell's .k-admin in the markup) or footer chrome
       (footer's .k-footer).
   A page that is deliberately standalone (a print view, a bare
   error page) reports here and is named as standalone in the
   handover; the report is the evidence, not a stop. Classes a
   page's own scripts define at runtime are not visible to a static
   read — a finding of that kind is answered in the handover, not
   by weakening the check. */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const notes = [];

/* class selectors a stylesheet defines: read the selector prelude
   before each "{" (the text since the previous brace), skipping
   at-rule preludes (@media, @font-face carry no class selectors).
   Declaration values are never scanned, so a url or a decimal in a
   rule body cannot invent a class. */
const definedClasses = (css) => {
  const out = new Set();
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let pos = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "{") continue;
    const prelude = text.slice(pos, i).trim();
    if (prelude && !prelude.startsWith("@"))
      for (const m of prelude.matchAll(/\.(-?[_a-zA-Z]+[_a-zA-Z0-9-]*)/g)) out.add(m[1]);
    pos = i + 1;
  }
  return out;
};

const classAttrs = (html) => {
  const out = [];
  for (const m of html.matchAll(/\bclass\s*=\s*"([^"]*)"|\bclass\s*=\s*'([^']*)'/gi))
    out.push(...(m[1] ?? m[2]).split(/\s+/).filter(Boolean));
  return out;
};

const pages = existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".html")) : [];
if (!pages.length) notes.push(`no top-level .html pages in ${dir} — nothing checked.`);

for (const f of pages) {
  const pagePath = join(dir, f);
  const html = readFileSync(pagePath, "utf8");

  /* the stylesheets this page actually loads */
  const defined = new Set();
  let sheets = 0;
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*"[^"]*stylesheet/i.test(tag) && !/\brel\s*=\s*'[^']*stylesheet/i.test(tag)) continue;
    const href = (tag.match(/\bhref\s*=\s*"([^"]+)"/i) || tag.match(/\bhref\s*=\s*'([^']+)'/i) || [])[1];
    if (!href || /^(https?:)?\/\//i.test(href)) continue; /* external: cannot be read statically */
    const cssPath = resolve(dirname(pagePath), href.split(/[?#]/)[0]);
    if (!existsSync(cssPath)) { findings.push(`${f}: loads stylesheet "${href}", which is not on disk — its classes cannot resolve.`); continue; }
    sheets++;
    for (const c of definedClasses(readFileSync(cssPath, "utf8"))) defined.add(c);
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi))
    for (const c of definedClasses(m[1])) defined.add(c);

  /* the main content: inside <main> when the page has one */
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const main = mainMatch ? mainMatch[1] : html;
  if (!mainMatch) notes.push(`${f}: no <main> element — the whole page was checked as content.`);

  const used = new Set(classAttrs(main));
  const unresolved = [...used].filter((c) => !defined.has(c)).sort();
  if (unresolved.length)
    findings.push(`${f}: ${unresolved.length} class(es) used in <main> resolve to no rule in the ${sheets} stylesheet(s) this page loads: ${unresolved.join(", ")} — the markup renders unstyled (check-unstyled-markup).`);

  const bareLists = [...main.matchAll(/<(ul|ol)\b([^>]*)>/gi)].filter((m) => !/\bclass\s*=/i.test(m[2])).length;
  if (bareLists)
    findings.push(`${f}: ${bareLists} list(s) in <main> carry no class at all — no stylesheet can reach them; a customer's documents shipped exactly this way (bare <ul> lists, a wall of text) before the document-centre component existed.`);

  /* chrome: the header and footer components are in the markup */
  const allClasses = new Set(classAttrs(html));
  if (!allClasses.has("k-header") && !allClasses.has("k-admin"))
    findings.push(`${f}: no header chrome in the markup (header-nav's .k-header or admin-shell's .k-admin) — a page whose spec omits the header component renders its navigation as a bulleted list (Gather CRITIQUE fault 1).`);
  if (!allClasses.has("k-footer"))
    findings.push(`${f}: no footer chrome in the markup (footer's .k-footer).`);
}

console.log(`unstyled-markup: checked ${pages.length} page(s) in ${dir} — classes in <main> against the stylesheets each page loads, bare lists, and header/footer chrome.`);
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
