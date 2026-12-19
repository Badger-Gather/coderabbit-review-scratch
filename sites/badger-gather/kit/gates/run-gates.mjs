#!/usr/bin/env node
/* run-gates.mjs — the kit's check suite for a site (or for the kit itself).
   Usage: node gates/run-gates.mjs <site-dir>
   Runs every structural check in order, prints each report in full, and
   ALWAYS exits 0: gates report, they never block (house rule L-12).
   The hard gates are human ones — editability of shipped content,
   security evaluation, visual approval (docs/QUALITY-GATES.md #4/#8/#14) —
   and they are enforced by the handover process, not by this script
   failing. A finding is a work item, not a stop sign; hiding one is the fault. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const kitRoot = join(here, "..");
const target = process.argv[2] || ".";
const run = (label, file, args) => {
  console.log(`\n=== ${label} ===`);
  try { console.log(execFileSync("node", [file, ...args], { encoding: "utf8" }).trim()); }
  catch (e) { console.log((e.stdout || "").toString().trim() || `${label}: check itself failed to run — ${e.message}`); }
};

run("token discipline", join(kitRoot, "tokens", "check-token-discipline.mjs"), [join(target, "kit", "components"), join(target, "kit", "tokens")].filter(existsSync).length ? [join(target, "kit")].filter(existsSync) : [target]);
run("site config validation", join(kitRoot, "builder", "validate-config.mjs"), [join(target, "site.config.json")]);
run("edit keys", join(kitRoot, "editing", "check-edit-keys.mjs"), [target]);
run("editability coverage", join(here, "check-editability.mjs"), [target]);
run("secret scan", join(here, "check-secrets.mjs"), [target]);
run("pointer-file drift", join(here, "check-drift.mjs"), [target]);
run("anti-patterns", join(here, "check-anti-patterns.mjs"), [target]);
console.log("\nrun-gates: all checks reported. Exit 0 by design — findings are work items for the handover, listed above.");
process.exit(0);
