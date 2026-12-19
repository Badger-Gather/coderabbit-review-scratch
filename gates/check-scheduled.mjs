#!/usr/bin/env node
/* check-scheduled.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-scheduled.mjs <site-dir>
   The idle rule (Nicholas, 8 December 2026): "If nobody is using the
   site, then nothing should be firing" — no timer may touch a site's
   database on a schedule while the site is idle. The production sites'
   quiet pattern (SPILL netlify/lib/quiet.mjs + worker.mjs, Public
   netlify/functions/outbox.mjs, Connect's quiet handlers): a scheduled
   function first reads a small held note (a due note / activity token /
   presence mark in a cheap store); only when work is due does it touch
   the database, and a tick with nothing due returns before the database
   is woken.
   LIMIT, stated plainly: a static scan cannot prove runtime behaviour.
   This gate reports each scheduled item it finds and whether a
   quiet/due mechanism is present in the same file or folder — nothing
   more. A scheduled item with the mechanism in its folder can still
   wake the database at runtime; a scheduled item without one visible
   may be gated from a shared library this scan did not read. Findings
   are work items for a human to check, not verdicts. */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, basename, relative } from "node:path";

const dir = process.argv[2] || ".";
const findings = [];
const items = [];

const SKIP = new Set(["node_modules", ".git", "kit"]);
function walk(p, out = []) {
  if (!existsSync(p)) return out;
  const st = statSync(p);
  if (st.isDirectory()) { for (const e of readdirSync(p)) { if (!SKIP.has(e)) walk(join(p, e), out); } }
  else out.push(p);
  return out;
}
const read = (p) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };

/* Quiet/due markers: the vocabulary the production sites use for the
   held note that answers a tick before the database is touched. */
const QUIET = /(quiet|due[\s_-]?note|noteOf|nextDue|next-due|nothing due|syncGate|presence|activity[\s_-]?token|held note|due (?:at|moment)|getStore\(|@netlify\/blobs)/i;

const files = walk(dir).filter((f) => /\.(mjs|js|ts|gs)$/.test(f) || basename(f) === "netlify.toml");
const textOf = new Map(files.map((f) => [f, read(f)]));

/* Folder evidence: the scheduled file itself plus every code file in
   the same folder (a shared quiet helper usually sits beside it). */
function quietNear(file, extraDirs = []) {
  const folders = new Set([dirname(file), ...extraDirs]);
  const hits = [];
  for (const [f, t] of textOf) {
    if (folders.has(dirname(f)) && QUIET.test(t)) hits.push(relative(dir, f));
  }
  return hits;
}

for (const f of files) {
  const t = textOf.get(f);
  const rel = relative(dir, f);
  if (basename(f) === "netlify.toml") {
    for (const m of t.matchAll(/schedule\s*=\s*"([^"]+)"/g))
      items.push({ where: `${rel}: netlify.toml schedule "${m[1]}"`, file: f, extra: [join(dir, "netlify", "functions"), join(dir, "functions")] });
    continue;
  }
  if (/\bexport\s+const\s+config\s*=\s*\{[^}]*\bschedule\s*:/s.test(t) || /\bschedule\s*:\s*["'`][^"'`]*\*[^"'`]*["'`]/.test(t))
    items.push({ where: `${rel}: scheduled function (schedule export / cron config)`, file: f, extra: [] });
  if (/ScriptApp\.newTrigger|timeBased\(\)|installTriggers|createTrigger/.test(t))
    items.push({ where: `${rel}: Apps Script trigger installer`, file: f, extra: [] });
}

if (!items.length) {
  console.log(`scheduled: not applicable — no scheduled functions, cron config in netlify.toml/function files, or Apps Script trigger installers found in ${dir}. Nothing is scheduled, so nothing can fire while idle.`);
  process.exit(0);
}
console.log(`scheduled: found ${items.length} scheduled item(s) in ${dir}. Static scan only — it reports whether a quiet/due mechanism is present in the same file/folder; it cannot prove runtime behaviour.`);
for (const it of items) {
  const near = quietNear(it.file, it.extra);
  if (near.length) console.log(`  ok: ${it.where} — quiet/due mechanism visible in ${[...new Set(near)].join(", ")}.`);
  else findings.push(`${it.where} — no quiet/due mechanism (due note, activity token, presence mark, held note) visible in the same file or folder. A scheduled item that touches the database before checking a held note wakes it while the site is idle; add the quiet pattern or record why this item cannot fire idle.`);
}
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
