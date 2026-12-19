#!/usr/bin/env node
/* check-product-names.mjs — language gate (REPORTS, NEVER BLOCKS).
   Usage: node check-product-names.mjs <target-dir> [exceptions.json]
   Known wrong names and casings from the registry's avoid fields
   (TERMINOLOGY.md clusters 4–5). Runs over every text-bearing file, including
   config and templates Vale does not read. Files that exist to *record* the
   wrong terms (the registry, these checks, the decision register's historical
   quotes) are excluded by path — everywhere else, the wrong name is a finding. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { walk, rel, loadExceptions, isExcepted, report, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
const { entries: exceptions } = loadExceptions(target, here);
const t = today();

const RULES = [
  [/\bBadger Gathers\b/, "\"Badger Gathers\" is not the company's name — use \"Badger Gather\" (brand) or \"Badger Gather LLC\" (footer, contracts, invoices)."],
  [/\bBadger Spill\b/, "\"Badger Spill\" is the wrong casing — the programme is \"SPILL\"; UW–Madison's instance is \"Badger SPILL\"."],
  [/\bSupport Badgers\b(?! Supports)/, "\"Support Badgers\" is not the nonprofit's name — use \"Support Badger Supports, Inc.\""],
  [/\bBSS Intranet\b/, "\"BSS Intranet\" is Connect Intranet's former name — use \"Connect Intranet\"."],
  [/\bmanaged (websites?|services?)\b/i, "\"managed website/service\" is retired for the Badger Gather service — use \"website platform service\": the client's officers run the site; Badger Gather builds, maintains, and supports it (registry service.website-platform-service)."],
  [/\bservices? engagement\b/i, "\"service engagement\" is not how the offering is framed — everything is presented as a subscription to use the products (registry service.subscription-framing)."],
];
const EXCLUDED = [/^language\/TERMINOLOGY\.md$/, /^language\/terminology\.json$/, /^language\/checks\//, /^language\/decisions\//];

const findings = [];
const files = walk(target, [".md", ".html", ".json", ".mjs", ".txt"]).filter((f) => !EXCLUDED.some((re) => re.test(rel(target, f))));
for (const f of files) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const [re, msg] of RULES) {
      if (re.test(line) && !isExcepted(exceptions, "product-names", rel(target, f), t))
        findings.push(`${rel(target, f)}:${i + 1}: ${msg}`);
    }
  });
}
report("product-names", target, files.length, findings);
process.exit(0);
