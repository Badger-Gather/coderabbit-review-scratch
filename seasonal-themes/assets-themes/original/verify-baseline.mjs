#!/usr/bin/env node
/* Has the baseline moved?
 *
 *   node repo/assets/themes/original/verify-baseline.mjs repo
 *   node repo/assets/themes/original/verify-baseline.mjs repo --write   (re-stamp)
 *
 * Reads BASELINE.json — a SHA-256 of every file that decides how this site looks,
 * taken at the commit seasonal theming started from — and compares it with what is
 * on disk now.
 *
 * WHY THIS EXISTS. The seasonal layer's entire claim is that it is additive: three
 * hosts, one root attribute, one class namespace, and not one line changed in any
 * of the files below. That claim decays silently. One "just this once" edit to
 * components.css in October disappears into a diff full of seasonal files, and by
 * the following October nobody can say which of the two versions is the baseline.
 * This turns the question into one command.
 *
 * IT PRINTS ITS FINDINGS AND EXITS 0, like every other check in this repo, because
 * a check's result is its stdout. Empty stdout means it did not run.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const repo = process.argv[2];
const write = process.argv.includes("--write");
if (!repo) {
  console.log("usage: verify-baseline.mjs <repo-dir> [--write]");
  process.exit(0);
}

/* fileURLToPath, not new URL(...).pathname — a pathname is percent-encoded, and
   this repo lives in a folder whose name contains spaces. Caught on the first
   real run: "no manifest at .../BSS%20Intranet%20Transfer%20v23/...". */
const here = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(here, "BASELINE.json");

if (!fs.existsSync(manifestPath)) {
  console.log("BASELINE: no manifest at " + manifestPath + " — nothing to compare against.");
  process.exit(0);
}

const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const rows = [];
let same = 0, moved = 0, gone = 0;

for (const [rel, rec] of Object.entries(m.files)) {
  const p = path.join(repo, rel);
  if (!fs.existsSync(p)) { rows.push(["GONE   ", rel, "the file is not there any more"]); gone++; continue; }
  const b = fs.readFileSync(p);
  const sha = crypto.createHash("sha256").update(b).digest("hex");
  if (sha === rec.sha256) { same++; continue; }
  rows.push(["CHANGED", rel, `${rec.bytes} bytes at the baseline, ${b.length} now`]);
  moved++;
}

console.log(`BASELINE ${m.commit.slice(0, 12)} stamped ${m.stamped}`);
console.log(`  ${same} unchanged · ${moved} changed · ${gone} missing`);

if (rows.length) {
  console.log("");
  for (const [state, rel, detail] of rows) console.log(`  ${state}  ${rel}   (${detail})`);
  console.log("");
  console.log("  A changed file is one of two things:");
  console.log("    a deliberate design change  — re-stamp with --write IN THE SAME COMMIT");
  console.log("    a season editing the site   — which is the failure this check exists for.");
  console.log("  The seasonal layer changes none of these files. If one moved during");
  console.log("  seasonal work, read the diff before re-stamping.");
} else {
  console.log("");
  console.log("  The design system is byte-identical to the baseline seasonal work started from.");
}

if (write) {
  const out = { ...m, stamped: new Date().toISOString().slice(0, 10), files: {} };
  for (const rel of Object.keys(m.files)) {
    const p = path.join(repo, rel);
    if (!fs.existsSync(p)) continue;
    const b = fs.readFileSync(p);
    out.files[rel] = { sha256: crypto.createHash("sha256").update(b).digest("hex"), bytes: b.length };
  }
  fs.writeFileSync(manifestPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`\n  RE-STAMPED ${Object.keys(out.files).length} files at ${out.stamped}.`);
}
