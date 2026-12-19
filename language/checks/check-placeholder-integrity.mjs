#!/usr/bin/env node
/* check-placeholder-integrity.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-placeholder-integrity.mjs <target-dir> [exceptions.json]

   Ported in shape from Connect's gates/placeholders.mjs (kit-gap audit
   2026-12-08, Connect Gap 9), scoped to the template systems the kit
   itself actually contains — not Connect's edf() call sites:

   1. Template↔values matching, builder. The builder's page templates
      (builder/templates/, builder/sections/, and each component's
      component.html)
      are filled by one shared substitution chain in builder/*.mjs
      (replaceAll("{{name}}", …)). Every {{variable}} a template uses must
      have a supplier in that chain — otherwise it renders literally on a
      built page. Every variable the chain supplies must be used by some
      template — otherwise a rename has orphaned the value and whatever
      it printed has silently vanished from the sentence. (The chain is
      shared by every page, so matching is global across templates, not
      per page.)
   2. Template↔values matching, invoice document. documents/invoice/
      invoice-template.html is filled from the `tokens` object in
      documents/invoice/render.mjs; the same two directions are compared.
      (render.mjs already hard-fails on leftover tokens at render time;
      this pass catches an orphaned token, which that failure cannot.)
   3. Rendered-literal scan. Built pages in the target (.html, script and
      style bodies excluded) must show no literal {{variable}} and no
      literal {variable} in visible text — the runtime confirmation that
      passes 1–2 are load-bearing, and the only pass that can catch a
      placeholder an editor's saved words carried into a page. Templates
      themselves are not rendered output and are out of this pass's
      scope: builder/, language/, tests/, gallery/ (generated), a site's
      vendored kit/ copy, and the invoice template (pass 2's subject).

   Passes 1–2 examine kit machinery, so they run only when the target
   carries it (the kit itself); pass 3 runs against any target. Pattern
   files' internal wording↔Variables matching is NOT repeated here —
   check-undefined-variables.mjs pass 1 already owns it. */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();
const excepted = (p) => isExcepted(exceptions, "placeholder-integrity", p, t);

const VAR_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const usedIn = (text) => [...text.matchAll(VAR_RE)].map((m) => m[1]);
const findings = [];
const notes = [];
let checked = 0;

/* --- Passes 1–2: kit machinery (only where the target carries it) --- */
const builderDir = resolve(target, "builder");
if (existsSync(join(builderDir, "templates"))) {
  checked++;
  const usedBy = new Map(); // var -> [template files]
  const templateDirs = [join(builderDir, "templates"), join(builderDir, "sections"), resolve(target, "components")];
  for (const dir of templateDirs) {
    for (const f of walk(dir, [".html"])) {
      for (const v of usedIn(readFileSync(f, "utf8"))) {
        if (!usedBy.has(v)) usedBy.set(v, []);
        usedBy.get(v).push(rel(target, f));
      }
    }
  }
  const supplied = new Set();
  for (const f of walk(builderDir, [".mjs"])) {
    for (const m of readFileSync(f, "utf8").matchAll(/replaceAll\(\s*["'`]\{\{\s*([a-zA-Z0-9_]+)\s*\}\}["'`]/g)) supplied.add(m[1]);
  }
  for (const [v, files] of usedBy) {
    if (!supplied.has(v) && !excepted(files[0]))
      findings.push(`${files[0]}: {{${v}}} is used by ${files.length} template file(s) but no builder code supplies a value for it — it would render literally on the built page. Add the supplier in builder/, or remove the variable from the template.`);
  }
  for (const v of supplied) {
    if (!usedBy.has(v) && !excepted("builder/"))
      findings.push(`builder/: {{${v}}} is supplied a value but no template in builder/templates/, builder/sections/, or components/ uses it — a rename has orphaned the value, and what it printed has vanished from the page. Remove the dead supplier, or restore the variable to its template.`);
  }
  notes.push(`builder pass compared ${usedBy.size} template variable(s) against ${supplied.size} supplied value(s)`);
}

const invoiceTpl = resolve(target, "documents", "invoice", "invoice-template.html");
const invoiceRender = resolve(target, "documents", "invoice", "render.mjs");
if (existsSync(invoiceTpl) && existsSync(invoiceRender)) {
  checked++;
  const used = [...new Set(usedIn(readFileSync(invoiceTpl, "utf8")))];
  const src = readFileSync(invoiceRender, "utf8");
  const block = src.match(/const tokens = \{([\s\S]*?)\n\};/);
  const supplied = new Set();
  if (block) for (const m of block[1].matchAll(/^\s+([a-zA-Z0-9_]+)\s*[:,]/gm)) supplied.add(m[1]);
  for (const v of used)
    if (!supplied.has(v) && !excepted("documents/invoice/invoice-template.html"))
      findings.push(`documents/invoice/invoice-template.html: {{${v}}} has no entry in the tokens object in render.mjs — the render would fail on the leftover token. Supply the value, or remove the variable.`);
  for (const v of supplied)
    if (!used.includes(v) && !excepted("documents/invoice/render.mjs"))
      findings.push(`documents/invoice/render.mjs: token {{${v}}} is supplied but invoice-template.html never uses it — a rename has orphaned the value. Remove the dead token, or restore the variable to the template.`);
  notes.push(`invoice pass compared ${used.length} template variable(s) against ${supplied.size} supplied token(s)`);
}

/* --- Pass 3: rendered-literal scan over built pages --- */
const OUT_OF_SCOPE = ["language/", "builder/", "gallery/", "tests/"];
const LITERAL_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;
let pages = 0;
for (const f of walk(target, [".html"])) {
  const r = rel(target, f);
  if (OUT_OF_SCOPE.some((p) => r.startsWith(p)) || r.includes("/kit/")) continue;
  if (r === "documents/invoice/invoice-template.html") continue; // a template, not rendered output — pass 2 owns it
  pages++;
  /* Blank script/style bodies (keeping newlines, so line numbers stay
     true): code and CSS legitimately contain braces; visible text does
     not legitimately contain a literal {placeholder}. */
  const text = readFileSync(f, "utf8").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, " "));
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(LITERAL_RE)) {
      const literal = m[0];
      if (!excepted(r)) findings.push(`${r}:${i + 1}: rendered page shows the literal text "${literal}" — a placeholder reached the page unrendered. Supply its value at build/render time, or remove it from the wording.`);
    }
  });
}
notes.push(`rendered-literal scan examined ${pages} built page(s)`);
report("placeholder-integrity", target, checked + pages, findings, notes);
process.exit(0);
