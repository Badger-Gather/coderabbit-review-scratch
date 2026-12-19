#!/usr/bin/env node
/* check-editability.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-editability.mjs <site-dir>
   At editing Tier 1+, every user-visible text must carry a data-edit-key
   (its editable home) — editing/README.md names the class: headings and
   page content, button and form labels, announcements, error messages,
   metadata. This scan is recursive (sub-directory pages count) and covers
   every visible text-bearing element — headings h1–h6, paragraphs,
   buttons, labels, list items, links, spans with standalone text, table
   cells, legends, summaries, captions, definition terms, blockquotes,
   options, and bare text in container elements — including text wrapped
   in child elements. It also covers attribute-carried reader text —
   aria-label, alt, title, placeholder — the attributes a person hears
   (Public's calibration, docs/VERIFICATION-RHYTHM.md: words a person
   hears count; non-heard attributes do not).
   Out of scope, by the standing conventions: header/footer/nav subtrees
   (config-driven), the 404 page (fixed text by design), script/style/
   template/svg subtrees, hidden or aria-hidden content, symbol- or
   number-only strings (not words a person reads as text), and the
   vendored kit/ copy inside a site (a fixture/library copy, like the
   gallery — its demo keys are not the site's content).
   Tier self-certification: the tier is read from the site's own
   site.config.json. A declared Tier 0 is a legitimate skip. But a target
   that contains pages and has NO readable editingTier (missing config,
   unparseable config, or the field missing) is reported as a named
   finding — the gate must not switch itself off quietly.
   New uneditable text is a fault (standing rule, 3 Dec 2026) — this
   check lists it so it gets fixed, and reports rather than blocks (L-12). */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const dir = process.argv[2] || ".";

/* ---- recursive page walk ------------------------------------------- */
const SKIP_DIRS = new Set(["node_modules", ".git", "kit"]);
function walk(d, out = []) {
  if (!existsSync(d)) return out;
  for (const name of readdirSync(d)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".html") && name !== "404.html") out.push(p);
  }
  return out;
}
const pages = walk(dir);
const rel = (p) => relative(dir, p).split("\\").join("/");

/* ---- the declared tier ---------------------------------------------- */
let tier = null; /* null = no readable editingTier */
const cfgPath = join(dir, "site.config.json");
if (existsSync(cfgPath)) {
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    if (typeof cfg.editingTier === "number") tier = cfg.editingTier;
  } catch { /* unparseable config: tier stays unreadable */ }
}
if (tier === null && pages.length) {
  console.log(`editability: ${dir} contains ${pages.length} page(s) but no readable editingTier.`);
  console.log("FINDINGS (1) — reported, not blocking:");
  console.log(`  - site.config.json: no readable editingTier (config missing, unparseable, or the field is absent) in a directory that contains pages — the editability gate cannot tell whether this site is Tier 1+, so it reports instead of skipping. Declare "editingTier" in site.config.json (0 if the site is configuration-only).`);
  process.exit(0);
}
if (tier === null) { console.log(`editability: no pages and no readable editingTier in ${dir}. Nothing checked.`); process.exit(0); }
if (tier < 1) { console.log(`editability: site is Tier ${tier} — editability coverage applies at Tier 1+. Nothing checked.`); process.exit(0); }

/* ---- a small HTML tree parser (no dependencies; sites are plain HTML) */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
function parse(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let cur = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+/gi;
  let m;
  while ((m = re.exec(html))) {
    const tok = m[0];
    if (tok.startsWith("<!--") || /^<!doctype/i.test(tok)) continue;
    if (tok.startsWith("</")) {
      const tag = tok.slice(2, -1).trim().toLowerCase();
      let n = cur;
      while (n !== root && n.tag !== tag) n = n.parent;
      if (n !== root) cur = n.parent;
      continue;
    }
    if (tok.startsWith("<")) {
      const inner = tok.slice(1, -1);
      const selfClose = /\/\s*$/.test(inner);
      const tag = (inner.match(/^[a-zA-Z0-9-]+/) || [""])[0].toLowerCase();
      const attrs = {};
      for (const a of inner.slice(tag.length).matchAll(/([a-zA-Z-]+)(?:\s*=\s*"([^"]*)"|\s*=\s*'([^']*)')?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? "";
      const node = { tag, attrs, children: [], parent: cur };
      cur.children.push(node);
      if (!selfClose && !VOID.has(tag)) cur = node;
      continue;
    }
    cur.children.push({ tag: "#text", text: tok, parent: cur });
  }
  return root;
}

/* Text-bearing elements. A checked element's own text is its descendant
   text minus the subtrees of nested checked elements (those are checked
   themselves), so text wrapped in a child element is seen exactly once. */
const CHECKED = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "button", "label", "li", "a", "span", "td", "th", "legend", "summary", "caption", "dt", "dd", "figcaption", "blockquote", "option", "div", "section", "article", "main", "aside"]);
const EXCLUDED = new Set(["script", "style", "template", "header", "footer", "nav", "head", "svg"]);
const HEARD_ATTRS = ["aria-label", "alt", "title", "placeholder"];
const isWordText = (s) => /[A-Za-z]/.test(s); /* words a person hears/reads; symbols and bare numbers are not text */
function ownText(node) {
  let out = "";
  for (const c of node.children) {
    if (c.tag === "#text") out += c.text;
    else if (CHECKED.has(c.tag) || EXCLUDED.has(c.tag)) continue;
    else out += ownText(c);
  }
  return out.replace(/\s+/g, " ").trim();
}
function keyed(node) {
  let n = node;
  while (n) { if (n.attrs && "data-edit-key" in n.attrs) return true; n = n.parent; }
  return false;
}
function excluded(node) {
  let n = node;
  while (n) {
    if (EXCLUDED.has(n.tag)) return true;
    if (n.attrs && (n.attrs["aria-hidden"] === "true" || "hidden" in n.attrs)) return true;
    n = n.parent;
  }
  return false;
}

const findings = [];
let textsChecked = 0;
function visit(node, file) {
  for (const c of node.children) {
    if (c.tag === "#text") continue;
    if (!excluded(c)) {
      if (CHECKED.has(c.tag)) {
        const t = ownText(c);
        if (isWordText(t)) {
          textsChecked++;
          if (!keyed(c)) findings.push(`${file}: <${c.tag}> "${t.slice(0, 60)}${t.length > 60 ? "…" : ""}" has no data-edit-key — give the text an editable home (add the key here and in content/content.json), or record why it is fixed text.`);
        }
      }
      for (const a of HEARD_ATTRS) {
        const v = (c.attrs[a] || "").replace(/\s+/g, " ").trim();
        if (isWordText(v)) {
          textsChecked++;
          if (!keyed(c)) findings.push(`${file}: <${c.tag}> ${a}="${v.slice(0, 60)}${v.length > 60 ? "…" : ""}" has no data-edit-key — attribute-carried reader text is editable text at Tier 1+; give it an editable home, or record why it is fixed text.`);
        }
      }
    }
    visit(c, file);
  }
}
for (const f of pages) {
  const html = readFileSync(f, "utf8").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  visit(parse(html), rel(f));
}
console.log(`editability: Tier ${tier} site in ${dir} — scanned ${pages.length} page(s), ${textsChecked} visible text(s) (elements + heard attributes).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
