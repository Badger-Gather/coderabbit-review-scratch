#!/usr/bin/env node
/* Publish triage against the known-failure register (Nicholas approved the register
 * on 6 December 2026, on the publish-speed research's first recommendation).
 *
 *   node ops/known-failure-triage.mjs <gate-log> [--register=<path>] [--today=<YYYY-MM-DD>]
 *
 * It reads a full-gate log (`npm test`, both lanes) and the register at
 * test/known-failures.json, and reports each failure the gate named as KNOWN
 * (the register names it — it was proved identical on a pristine tree by a
 * recorded set, so it needs no pristine re-run) or NEW (the register does not
 * name it — it alone gets the pristine check, and a set-introduced fault still
 * stops the set, because by construction it cannot be in the register).
 *
 * Like ops/known-failures.mjs, this report REPORTS and never blocks (Nicholas's
 * ruling, 28 November 2026): it always exits 0, and its output is the report.
 * The one exception is a usage error — no log named, or a log that cannot be
 * read — which exits 2, the sibling tool's convention. An unreadable register
 * is NOT an error: the tool says so loudly and reads every failure as new,
 * which is the safe direction (more pristine checks, never fewer).
 *
 * What it reads in the log:
 *   - the lane and full-gate verdict lines ("core lane: … — FAILED: <files>",
 *     "browser lane: … — FAILED: <files>", "full gate: … FAILED: <files>"),
 *     which name the files that failed the gate. The quarantined files the
 *     full-gate line names apart ("FAILED (quarantined): …") are not the
 *     gate's failures and are never classified here — test/quarantine.json
 *     is their register;
 *   - each failed file's own "✖ failing tests:" block, whose "test at
 *     test/<file>:…" lines attribute every failing test name to its file.
 *     A block entry whose name is the file itself is the file dying whole
 *     (a hang), read as the register's "the whole file".
 *   Only failures in files the verdict lines name are classified: a browser
 *   file that failed once and passed its classification re-run prints a
 *   failing block too, and it is not a gate failure.
 *
 * MUST HAVE MEASURED. A log whose verdict lines name failures but from which
 * no failing test can be read is reported TRIAGE INCOMPLETE, in so many words,
 * and every failure in it is treated as new. A failed file whose failing tests
 * could not be read is reported NEW at file level. Silence is the failure
 * this tool exists to prevent: a triage that read nothing must say so.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const args = process.argv.slice(2);
const logPath = args.find((a) => !a.startsWith("--"));
const opt = (name, dflt) => {
  const a = args.find((s) => s.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
};
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const registerPath = opt("register", path.join(ROOT, "test", "known-failures.json"));
const today = opt("today", new Date().toISOString().slice(0, 10));

if (!logPath) {
  console.error("usage: node ops/known-failure-triage.mjs <gate-log> [--register=<path>] [--today=<YYYY-MM-DD>]");
  process.exit(2);
}

let raw;
try {
  raw = fs.readFileSync(logPath, "utf8");
} catch (e) {
  console.error(`cannot read the gate log ${logPath} (${e.message})`);
  process.exit(2);
}

let register = { entries: [] };
try {
  register = JSON.parse(fs.readFileSync(registerPath, "utf8"));
} catch (e) {
  console.log(`REGISTER UNREADABLE (${e.message}) — every failure below reads as NEW, so nothing is waved through on a register that could not be read.`);
}
const entries = (register.entries || []).filter((e) => e && e.status === "standing");
const byKey = new Map(entries.map((e) => [`${e.file}\n${e.test}`, e]));

const lines = raw.replace(/\x1b\[[0-9;]*m/g, "").split("\n");

/* ---- the files the gate failed, from its own verdict lines ---- */
const failedFiles = new Set();
const quarantinedFiles = new Set();
let verdictLines = 0;
for (const line of lines) {
  const t = line.trim();
  if (!/^(core lane|browser lane|full gate):/.test(t) || !t.includes("FAILED")) continue;
  verdictLines++;
  let rest = t;
  const q = /FAILED \(quarantined\):\s*([^;]+)/.exec(rest);
  if (q) {
    for (const f of q[1].split(/,\s*/)) if (f.trim()) quarantinedFiles.add(f.trim());
    rest = rest.replace(/FAILED \(quarantined\):\s*[^;]+;?\s*/, "");
  }
  const m = /FAILED:\s*(.+)$/.exec(rest);
  if (m) for (const f of m[1].split(/,\s*/)) if (f.trim()) failedFiles.add(f.trim());
}
for (const f of quarantinedFiles) failedFiles.delete(f);

/* ---- the failing tests, attributed by their own blocks ---- */
const pairs = new Map(); // "file\ntest" -> { file, test }
let pendingFile = null;
let inBlock = false;
for (const line of lines) {
  const t = line.trim();
  if (t === "✖ failing tests:") { inBlock = true; pendingFile = null; continue; }
  if (!inBlock) continue;
  let m;
  if ((m = /^test at (test\/\S+?):\d+:\d+$/.exec(t))) { pendingFile = m[1]; continue; }
  if ((m = /^✖ (.+?) \(\d+(?:\.\d+)?\s*(?:ms|s)\)$/.exec(t)) && pendingFile) {
    const test = m[1] === pendingFile ? "the whole file" : m[1];
    pairs.set(`${pendingFile}\n${test}`, { file: pendingFile, test });
    pendingFile = null;
    continue;
  }
  if (/^(ℹ tests|core lane:|browser lane:|quarantine lane:|full gate:)/.test(t)) { inBlock = false; pendingFile = null; }
}
const failures = [...pairs.values()].filter((p) => failedFiles.has(p.file));
const filesWithPairs = new Set(failures.map((p) => p.file));

/* ---- must have measured ---- */
const incomplete = [];
if (!verdictLines) {
  incomplete.push("no lane or full-gate verdict lines were found — this does not look like a full-gate log, and nothing in it was classified");
} else if (failedFiles.size && !failures.length) {
  incomplete.push(`the verdict lines name ${failedFiles.size} failed file(s) but no failing test could be read from the log — every failure is treated as new`);
}
for (const line of incomplete) console.log(`TRIAGE INCOMPLETE: ${line}.`);

/* ---- classify ---- */
const known = failures.filter((p) => byKey.has(`${p.file}\n${p.test}`));
const fresh = failures.filter((p) => !byKey.has(`${p.file}\n${p.test}`));
for (const p of known) console.log(`KNOWN ${p.file} — ${p.test}`);
for (const p of fresh) console.log(`NEW FAILURE: ${p.file} — ${p.test}`);
const unreadFiles = [...failedFiles].filter((f) => !filesWithPairs.has(f));
for (const f of unreadFiles) {
  console.log(`NEW FAILURE: ${f} — no failing test names could be read for this file in the log; treat the file as new and give it the pristine check.`);
}

/* ---- the register's own housekeeping, printed not silent ---- */
const seenKeys = new Set(failures.map((p) => `${p.file}\n${p.test}`));
const notSeen = entries.filter((e) => !seenKeys.has(`${e.file}\n${e.test}`));
const notSeenQuiet = notSeen.filter((e) => !failedFiles.has(e.file));
const notSeenInFailedFile = notSeen.filter((e) => failedFiles.has(e.file));
for (const e of notSeenInFailedFile) {
  console.log(`NOT SEEN: ${e.file} — ${e.test} (the file failed, this registered test did not — read the file's failures above on their own lines)`);
}
if (notSeenQuiet.length) {
  const files = [...new Set(notSeenQuiet.map((e) => e.file))];
  console.log(`NOT SEEN: ${notSeenQuiet.length} register entr${notSeenQuiet.length === 1 ? "y" : "ies"} in ${files.length} file(s) did not fail this run (${files.join(", ")}) — an entry that stays unseen is removed at its review, in its own commit.`);
}
const reviewDue = entries.filter((e) => e.reviewBy && e.reviewBy < today);
for (const e of reviewDue) {
  console.log(`REVIEW DUE [${e.reviewBy}]: ${e.file} — ${e.test}`);
}

console.log(`known-failure triage: ${failures.length} failing test(s) read in ${filesWithPairs.size} file(s), ${known.length} known, ${fresh.length + unreadFiles.length} new${incomplete.length ? ", TRIAGE INCOMPLETE (see above)" : ""} — reported only; this report never fails the publish`);
process.exit(0);
