#!/usr/bin/env node
/* check-locked-files.mjs — the language system's ONE HARD GATE.
   Usage: node check-locked-files.mjs <target-dir>
   Exit 1 on failure; every other language check reports and exits 0.
   Class L files (SENSITIVE.md) may change only with a version bump and an
   approval record. This check enforces the mechanics:
   - every file in the target's manifest exists. The manifest belongs to
     the target: a site's own language/locked-files.json, or — when the
     target is the kit repository itself — the kit's
     language/checks/locked-files.json. A target with no manifest declares
     no Class L files and passes with a note; the kit's manifest is never
     applied to another site (its paths are the kit's, not the site's);
   - the file carries the marker  <!-- locked: version N approved REF -->
     matching the manifest's version and approval reference;
   - where the target is a git working tree and the file is committed, a
     working-tree change to the file whose marker version is the same as
     HEAD's is a silent modification — a hard failure (H5).
   It checks the record, never the substance: whether a change *should* be
   approved is the Class L route's business, not a script's. */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(process.argv[2] || ".");
const kitRoot = resolve(here, "..", "..");
const manifestCandidates = [join(target, "language", "locked-files.json")];
if (target === kitRoot) manifestCandidates.push(join(here, "locked-files.json"));
const manifestFile = manifestCandidates.find(existsSync);
if (!manifestFile) {
  console.log(`locked-files: no locked-files manifest found for ${target} — no Class L files declared. Nothing to enforce.`);
  process.exit(0);
}
const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
const MARKER = /<!--\s*locked:\s*version\s+(\d+)\s+approved\s+(\S+)\s*-->/;
const failures = [];

for (const entry of manifest.files || []) {
  const file = join(target, entry.path);
  if (!existsSync(file)) { failures.push(`${entry.path}: listed in the locked-files manifest but does not exist — restore the file or correct the manifest in the same approved change.`); continue; }
  const m = readFileSync(file, "utf8").match(MARKER);
  if (!m) { failures.push(`${entry.path}: carries no locked marker — add "<!-- locked: version ${entry.lockedVersion} approved ${entry.approvalRef} -->" through the Class L approval route.`); continue; }
  if (Number(m[1]) !== entry.lockedVersion || m[2] !== entry.approvalRef)
    failures.push(`${entry.path}: marker says version ${m[1]} approved ${m[2]}, manifest says version ${entry.lockedVersion} approved ${entry.approvalRef} — the version and approval record must move together.`);
  // Silent-modification test against HEAD, where git can answer.
  try {
    const head = execFileSync("git", ["-C", target, "show", `HEAD:${entry.path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const headMarker = head.match(MARKER);
    const current = readFileSync(file, "utf8");
    if (headMarker && current !== head && Number(m[1]) === Number(headMarker[1]))
      failures.push(`${entry.path}: changed since HEAD with no version bump — a Class L change requires a new version and an approval record (SENSITIVE.md H5). This is the hard gate: the change does not proceed as-is.`);
  } catch { /* not committed yet, or not a git tree — the marker/manifest agreement above is the enforceable part */ }
}

console.log(`locked-files: checked ${(manifest.files || []).length} locked file(s) against ${manifestFile}.`);
if (failures.length) {
  console.log(`HARD GATE FAILURE (${failures.length}):`);
  failures.forEach((f) => console.log("  - " + f));
  process.exit(1);
}
console.log("No findings. All locked files agree with their approval records.");
process.exit(0);
