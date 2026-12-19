#!/usr/bin/env node
/* run-language-gates.mjs — the language check suite for a site (or the kit).
   Usage: node language/checks/run-language-gates.mjs <target-dir>
   Runs Vale (a dev-time tool, never shipped; resolved from the kit's
   tooling locations — see the Vale section below) and the six custom
   checks, printing each report in full. This runner is part of the
   standard gate run: gates/run-gates.mjs invokes it, so the suite no
   longer sits behind a command nobody runs.
   Every check reports and never blocks, with ONE exception: the
   locked-files gate is hard (SENSITIVE.md H5), and this runner's exit code
   is the locked-files result. A style finding is a work item; a silent
   Class L change is a stop. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadExceptions, expiredExceptions, today } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] || ".";
let lockedExit = 0;

const run = (label, file, args) => {
  console.log(`\n=== ${label} ===`);
  try { console.log(execFileSync("node", [file, ...args], { encoding: "utf8" }).trim()); return 0; }
  catch (e) {
    if (e.stdout) console.log(e.stdout.toString().trim());
    else console.log(`${label}: check itself failed to run — ${e.message}`);
    return typeof e.status === "number" ? e.status : 0;
  }
};

// Vale — the prose linter. Resolved from the kit's tooling locations,
// in order: $VALE_BIN, a kit-local binary at vale/bin/vale beside the
// config, ~/.local/bin/vale (the kit's documented install on this
// machine — the official release tarball, unpacked there 9 Dec 2026),
// then PATH. From 3 December 2026 to 9 December 2026 the binary was
// installed nowhere, so the lint silently never ran while the suite
// around it reported as usual; a lint that does not execute must never
// read as a lint that passed, so an absent binary now reports as a
// banner, not a footnote.
console.log("\n=== vale (prose lint, house style) ===");
const valeCandidates = [
  process.env.VALE_BIN,
  join(here, "vale", "bin", "vale"),
  join(homedir(), ".local", "bin", "vale"),
].filter(Boolean);
const valeBin = valeCandidates.find((p) => existsSync(p)) || "vale";
let valeVersion = null;
try { valeVersion = execFileSync(valeBin, ["--version"], { encoding: "utf8" }).trim(); } catch { valeVersion = null; }
if (!valeVersion) {
  console.log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
  console.log("!!! VALE DID NOT RUN — THE PROSE LINT WAS NOT EXECUTED.");
  console.log(`!!! No working Vale binary found. Looked in: ${valeCandidates.join(", ")}, then PATH.`);
  console.log("!!! Install Vale (free, offline): unpack the official release");
  console.log("!!! tarball (github.com/errata-ai/vale/releases) so the binary");
  console.log("!!! lands at ~/.local/bin/vale, or set VALE_BIN to its path.");
  console.log("!!! Until then this suite's prose findings are ABSENT, not clean.");
  console.log("!!! This non-run is recorded in language/checks/RESULTS.md,");
  console.log("!!! not hidden.");
  console.log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
} else {
  console.log(`vale: ${valeVersion} (${valeBin})`);
  try {
    const out = execFileSync(valeBin, ["--config", join(here, "vale", ".vale.ini"), "--no-exit", target], { encoding: "utf8" });
    console.log(out.trim() || "vale: no alerts.");
  } catch (e) {
    if (e.stdout) console.log(e.stdout.toString().trim());
    else console.log(`vale: failed to run — ${e.message}`);
  }
}

run("undefined variables", join(here, "check-undefined-variables.mjs"), [target]);
run("placeholder integrity", join(here, "check-placeholder-integrity.mjs"), [target]);
run("hardcoded text", join(here, "check-hardcoded-text.mjs"), [target]);
run("product names", join(here, "check-product-names.mjs"), [target]);
run("document references", join(here, "check-doc-references.mjs"), [target]);
run("volunteer mail links", join(here, "check-volunteer-links.mjs"), [target]);
lockedExit = run("locked files (HARD GATE)", join(here, "check-locked-files.mjs"), [target]);

const { entries } = loadExceptions(target, here);
const expired = expiredExceptions(entries, today());
if (expired.length) {
  console.log(`\nexceptions: ${expired.length} exception(s) have passed their review date and no longer suppress findings:`);
  expired.forEach((e) => console.log(`  - ${e.id} (${e.check}, ${e.path}) — review date ${e.reviewDate}. Renew it with a reason, or fix the finding.`));
}

console.log(lockedExit === 0
  ? "\nrun-language-gates: all checks reported. Exit 0 — findings are work items for the handover, listed above."
  : "\nrun-language-gates: HARD GATE FAILURE in locked-files — see above. Exit 1 by design; this is the language system's one blocking check.");
process.exit(lockedExit);
