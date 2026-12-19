#!/usr/bin/env node
/* check-volunteer-links.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-volunteer-links.mjs <target-dir> [exceptions.json]
   EMAIL.md §9 (Nicholas, 3 December 2026): in volunteer mail, only email
   addresses and the product's own links are clickable — outside web links
   stay plain text. Scope: template files whose path names them volunteer
   mail (the path contains "volunteer"), .html and .md. Allowed targets:
   mailto:, fragment (#…) and relative links, and absolute links whose host
   is one of the product's own domains. A site declares its own domains in
   <target>/volunteer-mail.json: { "ownDomains": ["example.org"] }. With no
   declaration, only mailto/relative/fragment links pass — the strict
   reading of the rule. Findings name the link to unwrap. */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();

let ownDomains = [];
const declPath = join(target, "volunteer-mail.json");
if (existsSync(declPath)) {
  try { ownDomains = (JSON.parse(readFileSync(declPath, "utf8")).ownDomains || []).map((d) => String(d).toLowerCase()); }
  catch { ownDomains = []; }
}
const notes = ownDomains.length
  ? [`own domains declared in volunteer-mail.json: ${ownDomains.join(", ")}.`]
  : ["no volunteer-mail.json in the target — no own domains declared, so only mailto:, relative, and fragment links pass. Declare the product's own domains in volunteer-mail.json to allow them."];

const isAllowed = (href) => {
  const h = href.trim();
  if (!h || h.startsWith("#") || h.startsWith("mailto:") || h.startsWith("tel:")) return true;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(h) && !h.startsWith("//")) return true; /* relative */
  try {
    const host = new URL(h.startsWith("//") ? "https:" + h : h).hostname.toLowerCase();
    return ownDomains.some((d) => host === d || host.endsWith("." + d));
  } catch { return false; }
};

const findings = [];
const files = walk(target, [".html", ".md"]).filter((f) => /volunteer/i.test(rel(target, f)));
for (const f of files) {
  const text = readFileSync(f, "utf8");
  const anchors = [
    ...[...text.matchAll(/<a\s[^>]*href\s*=\s*"([^"]+)"/gi)].map((m) => m[1]),
    ...[...text.matchAll(/<a\s[^>]*href\s*=\s*'([^']+)'/gi)].map((m) => m[1]),
    ...[...text.matchAll(/\]\((https?:[^)\s]+)\)/gi)].map((m) => m[1]),
  ];
  for (const href of anchors) {
    if (!isAllowed(href) && !isExcepted(exceptions, "volunteer-links", rel(target, f), t))
      findings.push(`${rel(target, f)}: clickable outside link "${href}" in volunteer mail — leave the address as plain text; only email addresses and the product's own links are clickable (EMAIL.md §9).`);
  }
}
report("volunteer-links", target, files.length, findings, notes);
