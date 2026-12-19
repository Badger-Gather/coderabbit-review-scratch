#!/usr/bin/env node
/* check-error-reference.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-error-reference.mjs <site-dir>
   Every error message carries the two-part reference (Nicholas,
   4 December 2026: "Apply this to all sites, including future ones"):
   an E-number naming the error type, plus — only where the occurrence
   was logged — an incident code. The component's markup contract
   (components/error-reference/README.md): an error surface is an
   element with class k-error-box or role="alert", and the reference
   lives in a [data-error-reference] element carrying
   data-error-number (or data-error-code); a static site's 404 page is
   an error surface in its own right (the registry's E301 entry is
   "the reference a static site's 404 page carries"). This gate:
     1. reports an error surface with no [data-error-reference] in it;
     2. validates every E-number used on a page against
        language/error-reference-registry.json — an unregistered
        number is a finding (a site's own registry in the target wins;
        otherwise the kit's registry beside this gate is used);
     3. checks the registry itself for append-only discipline:
        duplicate numbers, and a number whose stated class disagrees
        with its range — including the E6xx overflow, where can't-do
        numbers continue past E499 in the same class (ruled by
        Nicholas, 4 December 2026; recorded in the registry).
   Warnings, confirmations and status lines are not errors and are
   not judged. */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, basename, relative } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2] || ".";
const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const findings = [];
const notes = [];

/* --- the registry: the target's own first, else the kit's --- */
const registryPath = [join(dir, "language", "error-reference-registry.json"), join(kitRoot, "language", "error-reference-registry.json")].find(existsSync);
let registry = null;
if (registryPath) {
  try { registry = JSON.parse(readFileSync(registryPath, "utf8")); }
  catch { findings.push(`${relative(dir, registryPath) || registryPath}: the error-reference registry does not parse as JSON — no E-number can be validated against it.`); }
} else notes.push("no error-reference registry found in the target or the kit — E-numbers on pages cannot be validated.");

/* Class a number belongs to, by its range. E6xx is the overflow of the
   can't-do class (E4xx): a number E6xx agrees with a stated class of
   E4xx or E6xx, and with no other. */
const RANGE_CLASS = { 1: ["E1xx"], 2: ["E2xx"], 3: ["E3xx"], 4: ["E4xx"], 5: ["E5xx"], 6: ["E4xx", "E6xx"], 9: ["E9xx"] };
const registered = new Set();
if (registry) {
  const seen = new Map();
  for (const e of registry.entries || []) {
    if (seen.has(e.number)) findings.push(`registry (${registryPath}): ${e.number} appears more than once ("${seen.get(e.number)}" and "${e.name}") — the registry is append-only; numbers are never reused or renumbered, and a duplicate breaks that discipline.`);
    seen.set(e.number, e.name);
    registered.add(e.number);
    const m = /^E(\d)(\d{2})$/.exec(e.number || "");
    if (!m) { findings.push(`registry (${registryPath}): "${e.number}" is not an E-number in the scheme's form (E followed by three digits).`); continue; }
    const allowed = RANGE_CLASS[m[1]];
    if (!allowed) findings.push(`registry (${registryPath}): ${e.number} falls in range E${m[1]}xx, which no class covers — the scheme's classes are E1xx–E5xx, E9xx, and the E6xx can't-do overflow.`);
    else if (e.class && !allowed.includes(e.class)) findings.push(`registry (${registryPath}): ${e.number} states class "${e.class}" but its range is ${m[1] === "6" ? "E6xx, the can't-do overflow of E4xx" : `E${m[1]}xx`} — a number's class must agree with its range.`);
  }
  console.log(`error-reference: registry ${registryPath} holds ${registered.size} registered number(s)${registry ? "" : ""}; append-only discipline checked (duplicates, class vs range, E6xx overflow).`);
}

/* --- the pages --- */
const SKIP = new Set(["node_modules", ".git", "kit"]);
function walk(p, out = []) {
  if (!existsSync(p)) return out;
  const st = statSync(p);
  if (st.isDirectory()) { for (const e of readdirSync(p)) { if (!SKIP.has(e)) walk(join(p, e), out); } }
  else if (p.endsWith(".html")) out.push(p);
  return out;
}
const pages = walk(dir);
let surfaces = 0;
let references = 0;
for (const f of pages) {
  const rel = relative(dir, f);
  const text = readFileSync(f, "utf8");
  const refsHere = [...text.matchAll(/data-error-reference\b/g)].length;
  references += refsHere;
  /* Error surfaces: k-error-box / role="alert" blocks. The block is
     taken loosely to its closing tag, as in check-nav-coverage. */
  const blocks = [];
  for (const m of text.matchAll(/<[^>]+\b(?:class\s*=\s*"[^"]*k-error-box[^"]*"|role\s*=\s*"alert")[^>]*>/gi))
    blocks.push(text.slice(m.index, m.index + 3000));
  blocks.forEach((b, i) => {
    surfaces++;
    if (!/data-error-reference\b/.test(b)) findings.push(`${rel}: error surface ${i + 1} (k-error-box / role="alert") carries no [data-error-reference] — every error message ends with its reference (error-reference component).`);
  });
  if (basename(f) === "404.html") {
    surfaces++;
    if (!refsHere) findings.push(`${rel}: this 404 page carries no [data-error-reference] — the registry's E301 entry is the reference a static site's 404 page carries.`);
  }
  /* Every E-number used here must be registered. */
  const used = new Set();
  for (const m of text.matchAll(/data-error-(?:number|code)\s*=\s*"(E\d{3})"/gi)) used.add(m[1].toUpperCase());
  for (const m of text.matchAll(/Reference:\s*(E\d{3})\b/g)) used.add(m[1].toUpperCase());
  if (registry) for (const n of used) if (!registered.has(n)) findings.push(`${rel}: uses ${n}, which is not in the error-reference registry — an unregistered number is not a reference; register it (append-only) or use the registered number for this error type.`);
}
if (!pages.length || !surfaces) {
  console.log(`error-reference: not applicable to pages in ${dir} — no error surfaces found (no k-error-box / role="alert" blocks and no 404 page) in ${pages.length} page(s). Registry discipline above was still checked.`);
} else {
  console.log(`error-reference: checked ${surfaces} error surface(s) and ${references} reference(s) across ${pages.length} page(s) in ${dir}.`);
}
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
