#!/usr/bin/env node
/* check-anti-patterns.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-anti-patterns.mjs <site-dir>
   Mechanically detectable entries from docs/ANTI-PATTERNS.md:
     AP-01  eyebrow pill markup (class k-hero__eyebrow) in a page — the
            informational case uses k-hero__kicker (unboxed text) instead.
     AP-04  a contained section nested inside another contained section
            (card-in-card), detected by [data-k-section] nesting depth AND
            by nesting of the kit's own card/panel classes (.k-card /
            .k-panel, including their --modifier forms) on any element.
     AP-14  more than one page in the site opening with a collage hero
            (k-hero-media__collage) — identical hero compositions across a
            site's pages are a finding; across SITES is a design-review
            duty, not detectable here.
     AP-19  several entry links inside one shared pill outline: a non-link
            container whose markup carries a pill outline (a class token
            naming a pill, or an inline style pairing a pill radius with a
            border/outline/shadow) and which holds two or more entry
            links. Exempt by design: the segmented control — the kit's
            components/segmented-control/ markup (a .k-tabs wrapper /
            role="tablist" of role="tab" buttons) is ONE control, not an
            entry list (ANTI-PATTERNS AP-19, Treatment 1). Ordinary nav
            lists carry no shared pill outline on their container — each
            link carries its own, or none — and are not flagged.
     R10    a page linking a font from a CDN (CHARACTER.md R10 — type is
            self-hosted). This gate scans pages, so the HTML half of the
            CDN-font check lives here; the CSS half (@import / url() in a
            stylesheet) lives in tokens/check-token-discipline.mjs. The
            coloured accent-bar half of Finding 13's R5 check fits the CSS
            checker cleanly and lives there, not here.
   Everything else in ANTI-PATTERNS.md is judgment, checked in the design
   review (WORKFLOWS #8, checklist in docs/design-templates/CRITIQUE.md),
   not by this script. Findings are work items.
   Standing limitations of these scans are recorded in
   gates/KNOWN-FINDINGS.md. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const pages = readdirSync(dir).filter((x) => x.endsWith(".html"));
let collagePages = [];

/* --- tiny tag-stack parser for the structural scans (AP-04 / AP-19) ---
   Works on markup with scripts, styles and comments removed. It is a
   stack scan, not a full HTML parser: a ">" inside an attribute value
   or malformed/unbalanced markup can mis-nest an element (recorded in
   gates/KNOWN-FINDINGS.md). */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
function parseTree(text) {
  const clean = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  const root = { tag: "#root", attrs: {}, classes: [], children: [] };
  const stack = [root];
  for (const m of clean.matchAll(/<\/?[a-zA-Z][^>]*>/g)) {
    const raw = m[0];
    const tag = (raw.match(/^<\/?\s*([a-zA-Z0-9-]+)/) || [])[1]?.toLowerCase();
    if (!tag) continue;
    if (raw.startsWith("</")) {
      /* close the nearest matching open element, if any */
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    const attrs = {};
    for (const a of raw.matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"|([a-zA-Z-]+)\s*=\s*'([^']*)'/g)) {
      attrs[(a[1] || a[3]).toLowerCase()] = a[2] ?? a[4] ?? "";
    }
    const node = { tag, attrs, classes: (attrs.class || "").split(/\s+/).filter(Boolean), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID.has(tag) && !raw.endsWith("/>")) stack.push(node);
  }
  return root;
}
const isCardPanel = (node) =>
  node.classes.some((c) => c === "k-card" || c === "k-panel" || c.startsWith("k-card--") || c.startsWith("k-panel--"));
/* a shared pill outline, as markup can show it: a pill-named class token
   on the container, or an inline style that pairs the pill radius with a
   visible edge (border, outline, or shadow). */
const hasSharedPillOutline = (node) => {
  if (node.classes.some((c) => c.includes("pill"))) return true;
  const style = node.attrs.style || "";
  return /(999px|var\(\s*--radius-pill\s*\))/.test(style) && /(border|outline|box-shadow)/.test(style);
};
const isSegmentedControl = (node) =>
  node.attrs.role === "tablist" || node.classes.includes("k-tabs") ||
  node.classes.some((c) => c.includes("segmented"));
function* descendants(node) {
  for (const child of node.children) { yield child; yield* descendants(child); }
}
/* entry links owned by this container: descendant links, stopping at a
   nested shared-pill container (its links are that container's finding)
   and skipping anything inside a segmented control / tablist. */
function entryLinks(node) {
  const links = [];
  const walk = (n, insideSegmented) => {
    for (const child of n.children) {
      const seg = insideSegmented || isSegmentedControl(child);
      if (child !== node && hasSharedPillOutline(child) && !seg) continue;
      if (child.tag === "a" && child.attrs.href !== undefined && child.attrs.role !== "tab" && !seg) links.push(child);
      walk(child, seg);
    }
  };
  walk(node, isSegmentedControl(node));
  return links;
}
function checkAP19(node, file, insideSegmented, isOutermost) {
  const seg = insideSegmented || isSegmentedControl(node);
  if (!seg && node.tag !== "a" && node.tag !== "button" && hasSharedPillOutline(node)) {
    const links = entryLinks(node);
    if (links.length >= 2) {
      findings.push(`${file}: ${links.length} entry links inside one shared pill outline <${node.tag} class="${node.classes.join(" ")}"> (AP-19) — give every entry its own pill with its own outline; a shared outline is only for a segmented control (a single switch, Treatment 1).`);
      return; /* the outermost shared outline is the finding; do not re-report inside it */
    }
  }
  for (const child of node.children) checkAP19(child, file, seg, false);
}
function maxCardDepth(node, depth) {
  const d = depth + (isCardPanel(node) ? 1 : 0);
  let max = d;
  for (const child of node.children) max = Math.max(max, maxCardDepth(child, d));
  return max;
}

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
  const tree = parseTree(text);
  const cardDepth = maxCardDepth(tree, 0);
  if (maxDepth > 1) findings.push(`${f}: contained sections nested ${maxDepth} deep (AP-04) — group with spacing, headings, or tint instead of a card inside a card.`);
  else if (cardDepth > 1) findings.push(`${f}: kit card/panel markup (.k-card/.k-panel) nested ${cardDepth} deep (AP-04) — group with spacing, headings, or tint instead of a card inside a card.`);
  checkAP19(tree, f, false, true);
  if (/k-hero-media__collage/.test(text)) collagePages.push(f);
  const fontCdn = ["fonts.googleapis.com", "fonts.gstatic.com", "use.typekit.net", "fonts.adobe.com", "cdn.fonts.net"].find((h) => text.includes(h));
  if (fontCdn) findings.push(`${f}: font loaded from a CDN (${fontCdn}) (R10) — type is self-hosted: vendor the woff2 in the kit's tokens/fonts/ and declare it in tokens/fonts.css; no font is fetched from a CDN.`);
}
if (collagePages.length > 1) findings.push(`${collagePages.join(", ")}: ${collagePages.length} pages open with the collage hero (AP-14) — vary hero composition by page purpose.`);
console.log(`anti-patterns: checked ${pages.length} page(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
