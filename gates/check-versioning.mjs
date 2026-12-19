#!/usr/bin/env node
/* check-versioning.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-versioning.mjs <site-dir>
   Versioning currency (SPILL ops/check.mjs item 12, convention
   28 November 2026): a site's version records must agree, so a publish
   that bumps one record and forgets another is reported instead of
   shipping a version the records cannot support. This gate compares
   only facts the files themselves state, across whichever of these a
   target carries: a VERSION file or package.json version, a
   KIT-VERSION pin, and a changelog (CHANGELOG.md / docs/CHANGELOG.md)
   or PUBLISHES record (PUBLISHES.md / docs/PUBLISHES.md). Where a
   comparison is not possible — a record absent, or carrying no version
   the files state — the gate says not applicable for that pair rather
   than guessing. Fewer than two records in total is not applicable. */
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const dir = process.argv[2] || ".";
const kitRoot = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const findings = [];
const notes = [];
const SEMVER = /\b(\d+\.\d+\.\d+)\b/;
const read = (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } };
const firstSemver = (text) => { const m = (text || "").match(SEMVER); return m ? m[1] : null; };
const allSemvers = (text) => [...new Set([...(text || "").matchAll(/\b(\d+\.\d+\.\d+)\b/g)].map((m) => m[1]))];

/* The records this target carries. */
const records = {};
const versionFile = read(join(dir, "VERSION"));
if (versionFile !== null && firstSemver(versionFile)) records["VERSION file"] = firstSemver(versionFile);
const pkgText = read(join(dir, "package.json"));
if (pkgText !== null) {
  try { const v = JSON.parse(pkgText).version; if (v && SEMVER.test(v)) records["package.json"] = v; } catch { notes.push("package.json exists but does not parse — its version is not counted as a record."); }
}
const pinText = read(join(dir, "KIT-VERSION"));
let pin = null;
if (pinText !== null) { pin = firstSemver(pinText.split("\n")[0]) || firstSemver(pinText); if (pin) records["KIT-VERSION pin"] = pin; }
const changelogPath = [join(dir, "CHANGELOG.md"), join(dir, "docs", "CHANGELOG.md")].find(existsSync);
const changelog = changelogPath ? read(changelogPath) : null;
const changelogVersions = changelog !== null ? allSemvers(changelog) : [];
const publishesPath = [join(dir, "PUBLISHES.md"), join(dir, "docs", "PUBLISHES.md")].find(existsSync);
const publishes = publishesPath ? read(publishesPath) : null;
const publishVersions = publishes !== null ? allSemvers(publishes) : [];

const names = Object.keys(records);
/* Inside the kit tree, the kit's own VERSION is a second record the
   KIT-VERSION pin can be compared against, so it counts toward the two. */
const targetAbs0 = resolve(dir);
const insideKit = targetAbs0 === kitRoot || targetAbs0.startsWith(kitRoot + sep);
const kitVersion = insideKit ? firstSemver(read(join(kitRoot, "VERSION")) || "") : null;
if (names.length + (changelog !== null ? 1 : 0) + (publishes !== null ? 1 : 0) + (pin && kitVersion ? 1 : 0) < 2) {
  console.log(`versioning: not applicable — fewer than two version records in ${dir} (found: ${[...names, ...(changelog !== null ? ["changelog"] : []), ...(publishes !== null ? ["PUBLISHES record"] : [])].join(", ") || "none"}). Nothing to compare.`);
  process.exit(0);
}
console.log(`versioning: comparing the version records in ${dir}: ${[...names.map((n) => `${n} = ${records[n]}`), ...(changelog !== null ? [`changelog (${changelogVersions.length} version(s) stated)`] : []), ...(publishes !== null ? [`PUBLISHES record (${publishVersions.length} version(s) stated)`] : [])].join("; ")}.`);

/* The site's own stated version, from whichever primary record exists. */
const own = records["package.json"] || records["VERSION file"] || null;

/* Pair: own version vs changelog. */
if (own && changelog !== null) {
  if (!changelogVersions.length) notes.push(`own version vs changelog: not applicable — the changelog states no version number to compare against ${own}.`);
  else if (!changelogVersions.includes(own)) findings.push(`package/VERSION says ${own} but the changelog states no entry for it (it states: ${changelogVersions.join(", ")}) — a publish bumps the version and the changelog together.`);
} else if (own && changelog === null && publishes === null) notes.push("own version vs changelog/PUBLISHES: not applicable — this target carries neither record.");

/* Pair: own version vs PUBLISHES record. */
if (own && publishes !== null) {
  if (!publishVersions.length) notes.push(`own version vs PUBLISHES: not applicable — the PUBLISHES record states no version number to compare against ${own}.`);
  else if (!publishVersions.includes(own)) findings.push(`package/VERSION says ${own} but the PUBLISHES record states no publish of it (it states: ${publishVersions.join(", ")}) — the publish was not recorded, or the version was bumped without one.`);
}

/* Pair: VERSION file vs package.json, when both exist. */
if (records["VERSION file"] && records["package.json"] && records["VERSION file"] !== records["package.json"])
  findings.push(`VERSION file says ${records["VERSION file"]} but package.json says ${records["package.json"]} — the two records of the same version disagree.`);

/* Pair: KIT-VERSION pin vs the kit's own VERSION — only inside the kit
   tree, where the kit's VERSION file is the record the pin names. */
if (pin) {
  if (insideKit) {
    if (kitVersion && kitVersion !== pin) findings.push(`KIT-VERSION pins kit ${pin} but the kit's own VERSION in this tree is ${kitVersion} — the pin is stale; re-sync the site or record the deliberate hold.`);
    else if (kitVersion) console.log(`  ok: KIT-VERSION pin ${pin} matches the kit's VERSION in this tree.`);
  } else notes.push(`KIT-VERSION pin vs kit VERSION: not applicable — ${dir} is not inside the kit tree, so the kit version the pin names cannot be read from here.`);
}
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
