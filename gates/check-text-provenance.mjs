#!/usr/bin/env node
/* check-text-provenance.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-text-provenance.mjs <site-dir>
   Nicholas, 9 December 2026, adopting the kit pattern investigation's
   first fix (~/workspace/KIT-PATTERN-INVESTIGATION-2026-12-09.md §5.1):
   every shipped string carries a source. The investigation measured
   171 of Badger Gather's 381 content strings appearing verbatim in
   kit builder fragments — builder-authored prose (including a
   tax-exempt FAQ for a company that charges no tax) shipped
   indistinguishable from the owner's own approved wording, because
   the content source recorded no provenance at all.
   The content source (content/content.json, Tier 1+) now carries a
   `sources` map beside `values`: one entry per key —
     owner     — Nicholas's own words (the entry's `record` names
                 where he said or supplied them);
     approved  — taken from a named record (the entry's `record`
                 field is required: an approval nobody can point to
                 is not an approval);
     kit-draft — authored by a builder or carried in from a builder
                 fragment. Unfinished by definition.
   A key with no entry, or an entry whose source is none of the
   three, is treated as kit-draft: an unsourced string is visibly a
   draft, never silently finished.
   This gate is the handover list: every kit-draft string the site
   still ships is a finding below (count + the strings). Quality
   gate #11 measures clearance by this report — the kit-draft count
   is zero, or each survivor is named in the handover with the
   owner's approval. PLACEHOLDERS.md is generated from the same
   list: a checked, shrinking list, not an inventory that is merely
   kept current. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const contentPath = join(dir, "content", "content.json");

if (!existsSync(contentPath)) {
  console.log(`text provenance: no content/content.json in ${dir} — no content source to check (a Tier 0 site records no strings).`);
  process.exit(0);
}

let parsed;
try { parsed = JSON.parse(readFileSync(contentPath, "utf8")); }
catch {
  console.log(`text provenance: content/content.json in ${dir} does not parse — no string can be classified until it does.`);
  console.log("FINDINGS (1) — reported, not blocking:");
  console.log("  - content/content.json does not parse; provenance is unrecorded for every string it holds.");
  process.exit(0);
}

const values = parsed.values || {};
const sources = parsed.sources || {};
const keys = Object.keys(values);
const counts = { owner: 0, approved: 0, kitDraft: 0 };
const findings = [];

const clip = (s) => { const t = s.replace(/\s+/g, " "); return t.length > 160 ? t.slice(0, 160) + "…" : t; };

for (const key of keys) {
  const entry = sources[key];
  const text = String(values[key]);
  if (!entry || typeof entry.source !== "string") {
    counts.kitDraft++;
    findings.push(`kit-draft (no source recorded — treated as kit-draft): ${key}: "${clip(text)}"`);
    continue;
  }
  if (entry.source === "owner") { counts.owner++; continue; }
  if (entry.source === "approved") {
    if (typeof entry.record === "string" && entry.record.trim()) { counts.approved++; continue; }
    counts.kitDraft++;
    findings.push(`kit-draft (marked approved but names no record — an approval nobody can point to is not an approval): ${key}: "${clip(text)}"`);
    continue;
  }
  if (entry.source === "kit-draft") {
    counts.kitDraft++;
    findings.push(`kit-draft: ${key}: "${clip(text)}"`);
    continue;
  }
  counts.kitDraft++;
  findings.push(`kit-draft (unknown source "${entry.source}" — the sources are owner, approved, kit-draft): ${key}: "${clip(text)}"`);
}
for (const key of Object.keys(sources))
  if (!(key in values)) findings.push(`content/content.json: a source is recorded for key "${key}", which has no string in values — remove the stale entry, or restore the string.`);

console.log(`text provenance: ${keys.length} string(s) in ${contentPath} — owner ${counts.owner}, approved ${counts.approved}, kit-draft ${counts.kitDraft}.`);
if (counts.kitDraft) console.log(`kit-draft clearance (quality gate #11): ${counts.kitDraft} unfinished string(s) still ship — replace each with verified wording and record its source, or name the survivor in the handover with the owner's approval.`);
else console.log("kit-draft clearance (quality gate #11): no unfinished strings ship.");
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
