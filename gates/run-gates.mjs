#!/usr/bin/env node
/* run-gates.mjs — the kit's check suite for a site (or for the kit itself).
   Usage: node gates/run-gates.mjs <site-dir>
   Runs every structural check in order, prints each report in full, and
   ALWAYS exits 0: gates report, they never block (house rule L-12).
   The hard gates are human ones — editability of shipped content,
   security evaluation, visual approval (docs/QUALITY-GATES.md #4/#8/#14) —
   and they are enforced by the handover process, not by this script
   failing. A finding is a work item, not a stop sign; hiding one is the fault.

   Gate integrity (kit gap audit, 8 Dec 2026, Findings 2/16/23):
   - A run that checked nothing must not read as a clean run. When the
     target is missing, has no site.config.json, or the total number of
     files/keys/pages examined across all checks is 0, the summary
     prints a named NOT CHECKED finding instead of a passing summary.
   - Findings that match an entry in gates/KNOWN-FINDINGS.md (check +
     pattern + scope) are annotated as accepted in the summary, so
     "known and accepted" is separable from "new" at a glance. The
     findings themselves still print in full in their check's report.
   - The language suite (language/checks/run-language-gates.mjs) is part
     of this suite. Its one hard gate — locked files — is named as a
     HARD GATE FAILURE line in the summary when the language runner
     exits non-zero; this runner still exits 0 by design. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const kitRoot = join(here, "..");
const target = process.argv[2] || ".";
const targetAbs = resolve(target);

/* --- KNOWN-FINDINGS.md -------------------------------------------------
   Table rows: | Finding pattern | Check | Scope | Why accepted |
   A finding line is accepted when all three match:
   - Check: the entry's check name, normalised (spaces/hyphens removed,
     lower case), equals the check that produced the finding ("*" = any);
   - Pattern: the finding line contains the pattern text;
   - Scope: "*" = any target/finding; otherwise the scope text must
     appear in the target path or in the file path the finding names
     (a leading path before ":<line>"), so an entry scoped to one run
     or one file cannot silently accept findings anywhere else. */
const norm = (s) => (s || "").toLowerCase().replace(/[\s\-_]+/g, "");
function loadKnownFindings() {
  const file = join(here, "KNOWN-FINDINGS.md");
  if (!existsSync(file)) return [];
  const entries = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim().startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cells.length < 4 || /^finding/i.test(cells[0]) || /^-+$/.test(cells[0].replace(/[: ]/g, ""))) continue;
    entries.push({ pattern: cells[0], check: cells[1], scope: cells[2], why: cells[3] });
  }
  return entries;
}
const knownEntries = loadKnownFindings();
function findingFilePath(line) {
  const m = line.match(/^\s*-\s*(\S+?):\d+\b/) || line.match(/^(\S+?):/);
  return m ? m[1] : "";
}
function matchKnown(checkId, line) {
  return knownEntries.find((e) => {
    if (e.check !== "*" && norm(e.check) !== norm(checkId)) return false;
    if (!line.includes(e.pattern)) return false;
    if (!e.scope || e.scope === "*") return true;
    const hay = `${target} ${targetAbs} ${findingFilePath(line)}`;
    return e.scope.split(/\s+or\s+/i).some((s) => hay.includes(s.trim()));
  });
}

/* --- running checks ---------------------------------------------------- */
const results = []; // { id, label, out, status }
const run = (id, label, file, args) => {
  console.log(`\n=== ${label} ===`);
  let out = "", status = 0;
  try { out = execFileSync("node", [file, ...args], { encoding: "utf8" }); }
  catch (e) { out = (e.stdout || "").toString(); status = typeof e.status === "number" ? e.status : 1; if (!out.trim()) out = `${label}: check itself failed to run — ${e.message}`; }
  console.log(out.trim());
  results.push({ id, label, out, status });
  return out;
};

/* Items actually examined, counted only from each check's own checked/
   rendered/scanned count lines that name files, keys, pages or images.
   Deliberately not counted: pointer-drift's "possible" pointer files
   (they need not exist) and nav-coverage's section count. */
const COUNT_PATTERNS = [
  /checked (\d+) (?:CSS )?file\(s\)/g,
  /checked (\d+) key\(s\)/g,
  /checked (\d+) page\(s\)/g,
  /checked (\d+) locked file\(s\)/g,
  /rendered (\d+) page\(s\)/g,
  /scanned (\d+) image file\(s\)/g,
];
function countChecked(result) {
  /* The language suite's undefined-variables check reports the number
     of pattern files in the KIT's language/patterns/ as its checked
     count — those are not items examined in the target, so they are
     excluded; counting them would make an empty target look checked. */
  let out = result.out, n = 0;
  if (result.id === "language") {
    out = out.split(/\n(?==== )/).filter((chunk) => !/^=== undefined variables ===/.test(chunk)).join("\n");
  }
  for (const re of COUNT_PATTERNS) for (const m of out.matchAll(re)) n += Number(m[1]);
  return n;
}
/* Finding lines: the "  - …" lines under a FINDINGS (n) or
   HARD GATE FAILURE (n) header. For the language suite, findings are
   attributed to the sub-check section (=== label ===) they appear in. */
function collectFindings(result) {
  const found = [];
  let section = result.id;
  let inFindings = false;
  for (const line of result.out.split("\n")) {
    const sec = line.match(/^=== (.+) ===$/);
    if (sec) { section = sec[1]; inFindings = false; continue; }
    if (/^(FINDINGS|HARD GATE FAILURE) \(\d+\)/.test(line.trim())) { inFindings = true; continue; }
    if (inFindings && /^\s+- /.test(line)) found.push({ check: section, line: line.trim().replace(/^-\s*/, "") });
    else if (inFindings && line.trim() && !/^\s/.test(line)) inFindings = false;
  }
  return found;
}

/* --- target shape ------------------------------------------------------ */
const targetExists = existsSync(targetAbs);
const targetIsDir = targetExists && statSync(targetAbs).isDirectory();
const hasConfig = targetIsDir && existsSync(join(targetAbs, "site.config.json"));
const notCheckedReasons = [];
if (!targetExists) notCheckedReasons.push(`target does not exist: ${target}`);
else if (!targetIsDir) notCheckedReasons.push(`target is not a directory: ${target}`);
else if (!hasConfig) notCheckedReasons.push(`no site.config.json in ${target}`);

if (!targetIsDir) {
  console.log(`\nNOT CHECKED — target is not a kit-shaped site: ${notCheckedReasons[0]}. No check was run against it; this is not a clean result.`);
} else {
  run("token-discipline", "token discipline", join(kitRoot, "tokens", "check-token-discipline.mjs"), [join(target, "kit", "components"), join(target, "kit", "tokens")].filter(existsSync).length ? [join(target, "kit")].filter(existsSync) : [target]);
  run("validate-config", "site config validation", join(kitRoot, "builder", "validate-config.mjs"), [join(target, "site.config.json")]);
  run("edit-keys", "edit keys", join(kitRoot, "editing", "check-edit-keys.mjs"), [target]);
  run("editability", "editability coverage", join(here, "check-editability.mjs"), [target]);
  run("secret-scan", "secret scan", join(here, "check-secrets.mjs"), [target]);
  run("privacy-scan", "privacy scan (emails, phones, staff paths)", join(here, "check-privacy.mjs"), [target]);
  run("pointer-drift", "pointer-file drift", join(here, "check-drift.mjs"), [target]);
  run("anti-patterns", "anti-patterns", join(here, "check-anti-patterns.mjs"), [target]);
  run("button-rows", "button rows (one line)", join(here, "check-button-rows.mjs"), [target]);
  run("photos", "photographs (used once, none banned)", join(here, "check-photos.mjs"), [target]);
  run("nav-coverage", "navigation coverage", join(here, "check-nav-coverage.mjs"), [target]);
  run("unstyled-markup", "unstyled markup (classes resolve, chrome present)", join(here, "check-unstyled-markup.mjs"), [target]);
  run("publish-safety", "publish safety (netlify.toml, migration numbers, migration safety)", join(here, "check-publish-safety.mjs"), [target]);
  run("scheduled", "scheduled functions (idle rule)", join(here, "check-scheduled.mjs"), [target]);
  run("switch-register", "feature-switch register", join(here, "check-switch-register.mjs"), [target]);
  run("versioning", "versioning currency", join(here, "check-versioning.mjs"), [target]);
  run("error-reference", "error references", join(here, "check-error-reference.mjs"), [target]);
  run("text-provenance", "text provenance", join(here, "check-text-provenance.mjs"), [target]);
  run("copy", "copy volume, duplication, and helper text", join(here, "check-copy.mjs"), [target]);
  run("language", "language checks", join(kitRoot, "language", "checks", "run-language-gates.mjs"), [target]);
}

/* --- summary ------------------------------------------------------------ */
const totalChecked = results.reduce((n, r) => n + countChecked(r), 0);
if (targetIsDir && totalChecked === 0) notCheckedReasons.push("every check examined 0 files/keys/pages in this target");
const allFindings = results.flatMap((r) => collectFindings(r));
const accepted = [], live = [];
for (const f of allFindings) {
  const entry = matchKnown(f.check, f.line);
  if (entry) accepted.push({ ...f, entry }); else live.push(f);
}
const languageResult = results.find((r) => r.id === "language");
const hardGateFailed = languageResult && languageResult.status !== 0;

console.log("\n=== run-gates summary ===");
console.log(`target: ${target}`);
console.log(`items checked (files/keys/pages/images counted from each check's own count line): ${totalChecked}`);
console.log(`findings: ${allFindings.length} total — ${accepted.length} accepted (KNOWN-FINDINGS), ${live.length} live`);
if (accepted.length) {
  console.log("accepted findings (matched gates/KNOWN-FINDINGS.md — check + pattern + scope):");
  accepted.forEach((f) => console.log(`  - [accepted] [${f.check}] ${f.line}`));
}
if (live.length) {
  console.log("live findings (not in KNOWN-FINDINGS.md):");
  live.forEach((f) => console.log(`  - [${f.check}] ${f.line}`));
}
for (const reason of notCheckedReasons) {
  console.log(`NOT CHECKED — target is not a kit-shaped site: ${reason}. Do not read this run as a clean result for that target.`);
}
if (hardGateFailed) {
  console.log("HARD GATE FAILURE — locked-files (language checks): the language runner exited non-zero; the locked-files hard gate failed for this target — see the language checks report above. This is the language system's one hard gate (SENSITIVE.md H5).");
}
console.log("\nrun-gates: all checks reported. Exit 0 by design — findings are work items for the handover, listed above.");
process.exit(0);
