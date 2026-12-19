#!/usr/bin/env node
/* upgrade-preview.mjs — shows what moving a vendored site to THIS
   version of the kit would change, without changing anything.
   Usage: node builder/upgrade-preview.mjs <site-dir>
   Compares the site's KIT-VERSION checksums against the kit's current
   files and the site's own copies:
     - "would update"      kit changed; the site's copy is untouched,
                           so sync would update it cleanly.
     - "locally modified"  the site changed its copy — sync skips
                           these; the preview names them so a human
                           can decide. Client content, branding, and
                           overrides are never overwritten by an
                           upgrade: they are either outside kit/ or
                           locally modified by definition.
     - "new in kit"        files this kit version would add.
     - "removed in kit"    files this kit version no longer ships;
                           sync leaves the site's copies in place.
   Read-only by construction: it writes nothing. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = process.argv[2];
if (!siteDir) { console.log("upgrade-preview: usage — node builder/upgrade-preview.mjs <site-dir>"); process.exit(0); }
const kvPath = join(siteDir, "KIT-VERSION");
if (!existsSync(kvPath)) { console.log("upgrade-preview: no KIT-VERSION in that directory — not a kit site."); process.exit(0); }

const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const recorded = {};
let fromVersion = "";
for (const line of readFileSync(kvPath, "utf8").split("\n")) {
  const head = line.match(/^badger-gather-kit (.+)$/); if (head) fromVersion = head[1];
  const m = line.match(/^([0-9a-f]{64})  (.+?)(  \(locally modified.*\))?$/); if (m) recorded[m[2]] = m[1];
}
const kitVersion = readFileSync(join(kitRoot, "VERSION"), "utf8").trim();
const branch = (() => { try { return readFileSync(join(kitRoot, ".git", "HEAD"), "utf8").includes("character-v1.1") ? "character-v1.1 (unreleased)" : kitVersion; } catch { return kitVersion; } })();

function filesUnder(dir, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(p, base)); else out.push(relative(base, p));
  }
  return out;
}
const kitFiles = new Set();
for (const top of ["tokens", "editing", "assets"]) filesUnder(join(kitRoot, top)).forEach((f) => kitFiles.add(join(top, f)));
/* Components: only the ones the site actually uses (its config +
   the substrate set sync always vendors) — the preview must not
   promise files an upgrade would never deliver. */
const siteCfg = JSON.parse(readFileSync(join(siteDir, "site.config.json"), "utf8"));
const wanted = new Set([...(siteCfg.components || []), "buttons-links", "programme-panels", "section-shell", "schema-form"]);
for (const name of wanted) filesUnder(join(kitRoot, "components", name)).forEach((f) => kitFiles.add(join("components", name, f)));
for (const f of ["gates/run-gates.mjs", "builder/validate-config.mjs", "builder/site-config.schema.json", "gates/check-secrets.mjs", "gates/check-drift.mjs", "gates/check-editability.mjs", "gates/KNOWN-FINDINGS.md"]) if (existsSync(join(kitRoot, f))) kitFiles.add(f);

const wouldUpdate = [], locallyModified = [], newInKit = [], removedInKit = [], unchanged = [];
for (const rel of Object.keys(recorded)) {
  const siteCopy = join(siteDir, "kit", rel);
  if (!kitFiles.has(rel)) { removedInKit.push(rel); continue; }
  const kitNow = sha(join(kitRoot, rel));
  if (kitNow === recorded[rel]) { unchanged.push(rel); continue; }
  if (existsSync(siteCopy) && sha(siteCopy) !== recorded[rel]) locallyModified.push(rel);
  else wouldUpdate.push(rel);
}
for (const rel of kitFiles) if (!(rel in recorded)) newInKit.push(rel);

console.log(`upgrade-preview: ${siteDir} is pinned at kit ${fromVersion}; this kit is ${branch}.`);
console.log(`  unchanged: ${unchanged.length} file(s)`);
console.log(`  would update cleanly: ${wouldUpdate.length}`);
wouldUpdate.forEach((f) => console.log("    ~ " + f));
console.log(`  locally modified (sync will skip; a human decides): ${locallyModified.length}`);
locallyModified.forEach((f) => console.log("    ! " + f));
console.log(`  new in this kit version: ${newInKit.length}`);
newInKit.forEach((f) => console.log("    + " + f));
console.log(`  no longer shipped (site copies are left in place): ${removedInKit.length}`);
removedInKit.forEach((f) => console.log("    - " + f));
console.log("Nothing was changed. To upgrade: node builder/sync.mjs <site-dir> (locally modified files are reported and skipped, never overwritten).");
