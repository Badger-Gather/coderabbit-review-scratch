#!/usr/bin/env node
/* sync.mjs — vendors pinned kit files into a consuming site.
   Usage: node builder/sync.mjs <site-dir> [--force]
   Copies: tokens/ (whole), the components named in the site's
   site.config.json, editing/ contracts, and the gates runner.
   Writes <site-dir>/KIT-VERSION recording the kit version and a sha256
   checksum per vendored file. A vendored file whose checksum no longer
   matches its KIT-VERSION record has been locally modified: sync reports
   it and skips it unless --force is given. The site owns its copies —
   it must still build with the kit repository deleted. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { expandComponents } from "./dependencies.mjs";

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = process.argv[2];
const force = process.argv.includes("--force");
if (!siteDir) { console.log("sync: usage — node builder/sync.mjs <site-dir> [--force]"); process.exit(0); }

const version = readFileSync(join(kitRoot, "VERSION"), "utf8").trim();
const cfg = JSON.parse(readFileSync(join(siteDir, "site.config.json"), "utf8"));
const wanted = expandComponents([...(cfg.components || []),
  "buttons-links", // every page needs the button/link treatment
  "programme-panels", // substrate: .k-section/.k-card live here — a spec that omits it produces uncontained pages (found on the Harbourview demo, refinement Pass 6)
  "section-shell", // substrate: open sections and bands
  "schema-form", // substrate: the billing and form templates' .k-field markup renders raw without it (found on the Badger Gather billing demo, refinement Pass 7)
]);

const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
function filesUnder(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...filesUnder(p, base)); else out.push(relative(base, p));
  }
  return out;
}

const sources = [];
sources.push(...filesUnder(join(kitRoot, "tokens")).map((f) => join("tokens", f)));
for (const name of wanted) {
  const dir = join(kitRoot, "components", name);
  if (existsSync(dir)) sources.push(...filesUnder(dir).map((f) => join("components", name, f)));
  else console.log(`sync: component "${name}" is not in the kit — skipped. Add it to the kit first (admission: workflows/WORKFLOWS.md #3).`);
}
if (existsSync(join(kitRoot, "editing"))) sources.push(...filesUnder(join(kitRoot, "editing")).map((f) => join("editing", f)));
if (existsSync(join(kitRoot, "assets"))) sources.push(...filesUnder(join(kitRoot, "assets")).map((f) => join("assets", f)));
/* The gates runner resolves its sibling checks relative to itself, so
   every check it calls must be vendored too (found by running the gates
   against the first generated site, 3 Dec 2026). The list is NOT
   hardcoded: a hardcoded list silently went stale on 4 Dec 2026, when
   three new gates (button rows, photographs, navigation coverage) were
   added to the kit but never vendored, and every fresh site's gate run
   crashed on them (kit builder proofs 1–2, gap A-2). The gates are
   therefore vendored by enumerating the gates/ directory itself, so a
   gate added to the kit reaches new sites by existing. */
if (existsSync(join(kitRoot, "gates"))) sources.push(...filesUnder(join(kitRoot, "gates")).map((f) => join("gates", f)));
for (const f of ["builder/validate-config.mjs", "builder/site-config.schema.json"])
  if (existsSync(join(kitRoot, f))) sources.push(f);

let prior = {};
const kvPath = join(siteDir, "KIT-VERSION");
if (existsSync(kvPath)) {
  for (const line of readFileSync(kvPath, "utf8").split("\n")) {
    const m = line.match(/^([0-9a-f]{64})  (.+)$/); if (m) prior[m[2]] = m[1];
  }
}

const record = [`badger-gather-kit ${version}`, `synced: ${new Date().toISOString()}`, ""];
let copied = 0, skipped = 0;
for (const rel of sources.sort()) {
  const src = join(kitRoot, rel), dst = join(siteDir, "kit", rel);
  if (existsSync(dst) && prior[rel] && sha(dst) !== prior[rel] && !force) {
    console.log(`sync: ${rel} differs from its KIT-VERSION checksum (locally modified) — skipped. Re-run with --force to overwrite, or record the divergence in the site's notes.`);
    record.push(`${prior[rel]}  ${rel}  (locally modified — not overwritten)`);
    skipped++; continue;
  }
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  record.push(`${sha(dst)}  ${rel}`);
  copied++;
}
writeFileSync(kvPath, record.join("\n") + "\n");
console.log(`sync: kit ${version} -> ${siteDir}/kit/ — ${copied} file(s) copied, ${skipped} skipped. KIT-VERSION updated.`);
