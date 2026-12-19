#!/usr/bin/env node
/* check-hardcoded-text.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-hardcoded-text.mjs <site-dir> [exceptions.json]
   The language twin of the editability gate: for a Tier 1+ site (one with a
   central content source), report user-visible strings in the pages that do
   not resolve to the content source — new text that bypassed both the
   language system and the editing system. A string counts as resolved if it
   appears in the content source's values, or sits on a line carrying a
   data-edit-key (the scaffold's line-level approximation of the element).
   Vendored kit files (kit/) are the kit's own text, not the site's — skipped.
   HTML comments are not visible text, and the <head> (title, meta) is
   generated from site.config.json — Tier 0 config is its single source —
   so both are blanked before scanning (line numbers preserved).
   With no content source the check is not applicable and says so. */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();

const sourceFile = [join(target, "content", "content.json"), join(target, "content.json")].find(existsSync);
if (!sourceFile) {
  console.log(`hardcoded-text: no Tier 1 content source found in ${target} — check not applicable (a Tier 0 site's text is its templates, reviewed at build).`);
  process.exit(0);
}
const values = new Set(Object.values(JSON.parse(readFileSync(sourceFile, "utf8")).values || {}).map((v) => String(v).trim()));

const findings = [];
const pages = walk(target, [".html"]).filter((f) => !rel(target, f).startsWith("kit/"));
const blank = (text, re) => text.replace(re, (m) => m.replace(/[^\n]/g, " "));
for (const f of pages) {
  const lines = blank(blank(readFileSync(f, "utf8"), /<!--[\s\S]*?-->/g), /<head[\s\S]*?<\/head>/g).split("\n");
  lines.forEach((line, i) => {
    if (line.includes("data-edit-key")) return;
    for (const chunk of line.split(/<[^>]+>/)) {
      const s = chunk.replace(/\s+/g, " ").trim();
      if (s.length < 12 || !/[A-Za-z]{3}/.test(s)) continue;
      if (values.has(s)) continue;
      if (/^(https?:|mailto:|#|\{|\[)/.test(s)) continue;
      if (!isExcepted(exceptions, "hardcoded-text", rel(target, f), t))
        findings.push(`${rel(target, f)}:${i + 1}: "${s.slice(0, 80)}" is visible text with no home in the content source — give it a data-edit-key and a content entry, or record an exception.`);
    }
  });
}
report("hardcoded-text", target, pages.length, findings, [`content source: ${rel(target, sourceFile)} (${values.size} values)`]);
process.exit(0);
