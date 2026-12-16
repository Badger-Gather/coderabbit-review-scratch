#!/usr/bin/env node
/* scan-residue.mjs — count what is left of the home organisation in the shipped tree.
 *
 * Adapted from archive/starter-kit-20260916/scripts/scan_residue.mjs (multi-organisation
 * Phase 1, 29 November 2026). Run it to see the baseline: which of Badger Supports' facts
 * still sit in hand-written code and content now that the frozen constants read the
 * organisation config (org/badger-supports.json). A hit is not automatically work — most
 * of what remains is CONTENT (the Compass catalogue, the legal notices, the training
 * library), which is the home organisation's own material, carried as coded defaults and
 * edited in-portal; it becomes another instance's work only when that instance enters
 * its own. The phase handoff classifies what this scan reports.
 *
 * It separates three classes, because counting them together is how a content library
 * gets reported as a code problem:
 *   HOME      — org/*.json: the facts' one home. A hit here is the system working.
 *   GENERATED — files a script writes (the builtin modules, the generated instance
 *               module, the maps). A hit here goes when its source goes.
 *   HAND-EDIT — everything else. This is the number that describes the tree.
 *
 * The scan's own machinery (this file, the validator, the generator, the org suite) is
 * skipped by name and the skip is printed: those files carry the terms as data.
 *
 * Usage:  node ops/scan-residue.mjs [tree-root] [--terms a,b,c] [--full]
 */
import { readdirSync, readFileSync, statSync, existsSync } from "fs";
import { join, relative, sep, dirname, resolve } from "path";
import { fileURLToPath } from "url";

const args = process.argv.slice(2);
const ROOT = args.find((a) => !a.startsWith("--")) || resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FULL = args.includes("--full");
const termArg = (args.find((a) => a.startsWith("--terms=")) || "").split("=")[1];

/* The home organisation's words. */
const TERMS = (termArg ? termArg.split(",") : [
  "Badger Supports", "badgersupports", "wisc.edu", "UW–Madison", "UW-Madison", "Madison",
  "Badger SPILL", "badgerspill", "GSSF", "SSFC", "UHS", "America/Chicago",
]).map((t) => t.trim()).filter(Boolean);

/* What an instance actually carries. Everything else in this tree is working material —
 * audit output, design sources, previews, seasonal experiments — and counting it makes
 * the residue look several times bigger than it is. --all includes them. */
const SKIP_DIRS = new Set([
  ".git", "node_modules", "public", "preview", "out", "archive",
  "__pycache__", ".netlify", ".claude", "skill-observations", "_work",
]);
const SKIP_PATHS = [
  "docs/sources", "docs/audit", "docs/history", "docs/directorates",
  "docs/signin-rebuild", "docs/competencies-2026",
  "season-tools", "seasonal-themes", "brand", "Claude outputs",
  "_to_delete", "_xfer", "_run", "_skel", "_dbclean", "_decisions",
  "_leftover-20260913", "_history-20260825",
  "_review_materials_codex_2026-09-04", "_skills-20260906",
];
const SKIP_PREFIX = ["public.stale-"];
const SKIP_FILE = [/-PREVIEW.*\.html$/i, /^ADMIN-.*PREVIEW\.html$/i];
const ALL = process.argv.includes("--all");

/* Written by a script. A hit here is not work — it goes when the source goes. */
const GENERATED = [
  "repo/assets/js/copy-index.js",
  "repo/assets/js/img-manifest.js",
  "MAP.md", "MAP.html",
];
const GENERATED_GLOB = [/^netlify\/lib\/builtin-.*\.mjs$/, /^netlify\/lib\/.*\.generated\.mjs$/];

/* The scan's own machinery: skipped by name, and the skip is printed below. */
const SELF = ["ops/scan-residue.mjs", "ops/check-org-config.mjs", "ops/gen-org-config.mjs", "ops/org-config.test.mjs"];

const TEXT = /\.(mjs|js|json|css|html|md|py|toml|txt|csv|sql|yml|yaml)$/i;

const isGenerated = (rel) =>
  GENERATED.includes(rel) || GENERATED_GLOB.some((re) => re.test(rel));
const isHome = (rel) => rel.startsWith("org/") && rel.endsWith(".json");

const files = [];
(function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = join(dir, e.name);
    const rel = relative(ROOT, full).split(sep).join("/");
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (SKIP_PREFIX.some((p) => e.name.startsWith(p))) continue;
      if (!ALL && SKIP_PATHS.some((p) => rel === p || rel.startsWith(p + "/"))) continue;
      walk(full);
    } else if (e.isFile() && TEXT.test(e.name)) {
      if (!ALL && SKIP_FILE.some((re) => re.test(e.name))) continue;
      if (SELF.includes(rel)) continue;
      files.push(full);
    }
  }
})(ROOT);

const rows = [];
let totalHand = 0, totalGen = 0, totalHome = 0;
const byTerm = Object.fromEntries(TERMS.map((t) => [t, 0]));

for (const f of files) {
  let body;
  try { body = readFileSync(f, "utf8"); } catch { continue; }
  let n = 0;
  const hits = {};
  for (const t of TERMS) {
    let c = 0, i = 0;
    while ((i = body.indexOf(t, i)) !== -1) { c++; i += t.length; }
    if (c) { hits[t] = c; n += c; byTerm[t] += c; }
  }
  if (!n) continue;
  const rel = relative(ROOT, f).split(sep).join("/");
  const home = isHome(rel), gen = !home && isGenerated(rel);
  if (home) totalHome += n; else if (gen) totalGen += n; else totalHand += n;
  rows.push({ rel, n, gen, home, hits });
}

rows.sort((a, b) => b.n - a.n);

const pad = (s, w) => String(s).padStart(w);
console.log(`scan_residue — ${ROOT}${ALL ? "  (--all: working material included)" : "  (shipped system only; --all for everything)"}`);
console.log(`terms: ${TERMS.join(" · ")}`);
console.log(`skipped as the scan's own machinery: ${SELF.join(", ")}`);
console.log(`${files.length} text files scanned, ${rows.length} carry at least one term.\n`);

console.log("BY TERM (all classes)");
for (const [t, c] of Object.entries(byTerm).sort((a, b) => b[1] - a[1])) {
  if (c) console.log(`  ${pad(c, 6)}  ${t}`);
}

const hand = rows.filter((r) => !r.gen && !r.home);
const gen = rows.filter((r) => r.gen);
const home = rows.filter((r) => r.home);
const show = FULL ? hand : hand.slice(0, 25);

console.log(`\nHAND-EDIT FILES — ${totalHand} hit(s) across ${hand.length} file(s)` +
            (FULL ? "" : `  (top ${show.length}; --full for all)`));
for (const r of show) console.log(`  ${pad(r.n, 6)}  ${r.rel}`);

console.log(`\nGENERATED FILES — ${totalGen} hit(s) across ${gen.length} file(s). ` +
            `Not work: these rebuild from the sources above.`);
for (const r of gen) console.log(`  ${pad(r.n, 6)}  ${r.rel}`);

console.log(`\nHOME (org/*.json) — ${totalHome} hit(s) across ${home.length} file(s). ` +
            `The facts' one home: a hit here is the system working.`);
for (const r of home) console.log(`  ${pad(r.n, 6)}  ${r.rel}`);

console.log(`\nVERDICT`);
console.log(`  ${totalHand} hand-edit hit(s) remain outside the config. Most are content — ` +
            `\n  the home organisation's own material, carried as coded defaults — not code ` +
            `\n  constants; the phase handoff classifies them by kind.`);
