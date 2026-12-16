#!/usr/bin/env node
/* scan_residue.mjs — count what is left of the previous organisation in a tree.
 *
 * Run it on Badger's own tree to see the baseline; run it on a fork to see how far the
 * fork has got. It is the only honest answer to "is this clean yet", because a rename
 * that looks finished on the screens is usually still carrying the module JSON.
 *
 * It separates GENERATED files from HAND-EDIT files, because a hit in a generated file
 * is not work — it disappears when the source changes and the build is re-run. Counting
 * them together is how a 689-hit job gets reported as a 982-hit job.
 *
 * Usage:  node starter-kit/scripts/scan_residue.mjs [tree-root] [--terms a,b,c] [--full]
 */
import { readdirSync, readFileSync, statSync, existsSync } from "fs";
import { join, relative, sep } from "path";

const args = process.argv.slice(2);
const ROOT = args.find((a) => !a.startsWith("--")) || ".";
const FULL = args.includes("--full");
const termArg = (args.find((a) => a.startsWith("--terms=")) || "").split("=")[1];

/* The previous organisation's words. Defaults to Badger's; a fork overrides with --terms
   so it can scan for its OWN leftovers if it is ever forked again. */
const TERMS = (termArg ? termArg.split(",") : [
  "Badger", "badgersupports", "BSS", "bsi_", "SPILL",
  "wisc.edu", "UW–Madison", "UW-Madison", "Madison", "GSSF", "ASM", "SSFC", "UHS",
]).map((t) => t.trim()).filter(Boolean);

/* What a fork actually carries. Everything else in this tree is working material —
   audit output, design sources, previews, seasonal experiments — and counting it makes a
   rename job look four times bigger than it is. --all includes them. */
const SKIP_DIRS = new Set([
  ".git", "node_modules", "public", "preview", "out", "archive", "starter-kit",
  "__pycache__", ".netlify", ".claude", "skill-observations",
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

/* Written by a script. A hit here is not work — it goes when the source goes.
   Sourced from docs/BUILD-AND-DEPLOY.md section 3, read 16 September 2026. */
const GENERATED = [
  "repo/assets/js/copy-index.js",
  "repo/assets/js/img-manifest.js",
  "MAP.md", "MAP.html",
];
const GENERATED_GLOB = [/^netlify\/lib\/builtin-.*\.mjs$/];

const TEXT = /\.(mjs|js|json|css|html|md|py|toml|txt|csv|sql|yml|yaml)$/i;

const isGenerated = (rel) =>
  GENERATED.includes(rel) || GENERATED_GLOB.some((re) => re.test(rel));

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
      files.push(full);
    }
  }
})(ROOT);

const rows = [];
let totalHand = 0, totalGen = 0;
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
  const gen = isGenerated(rel);
  if (gen) totalGen += n; else totalHand += n;
  rows.push({ rel, n, gen, hits });
}

rows.sort((a, b) => b.n - a.n);

const pad = (s, w) => String(s).padStart(w);
console.log(`scan_residue — ${ROOT}${ALL ? "  (--all: working material included)" : "  (shipped system only; --all for everything)"}`);
console.log(`terms: ${TERMS.join(" ")}`);
console.log(`${files.length} text files scanned, ${rows.length} carry at least one term.\n`);

console.log("BY TERM");
for (const [t, c] of Object.entries(byTerm).sort((a, b) => b[1] - a[1])) {
  if (c) console.log(`  ${pad(c, 6)}  ${t}`);
}

const hand = rows.filter((r) => !r.gen);
const gen = rows.filter((r) => r.gen);
const show = FULL ? hand : hand.slice(0, 20);

console.log(`\nHAND-EDIT FILES — ${totalHand} hit(s) across ${hand.length} file(s)` +
            (FULL ? "" : `  (top ${show.length}; --full for all)`));
for (const r of show) console.log(`  ${pad(r.n, 6)}  ${r.rel}`);

console.log(`\nGENERATED FILES — ${totalGen} hit(s) across ${gen.length} file(s). ` +
            `Not work: these rebuild from the sources above.`);
for (const r of gen) console.log(`  ${pad(r.n, 6)}  ${r.rel}`);

console.log(`\nVERDICT`);
if (!totalHand && !totalGen) {
  console.log(`  clean — no term from the previous organisation survives in this tree.`);
} else {
  console.log(`  ${totalHand} hand-edit hit(s) remain. That is the real number.`);
  console.log(`  ${totalGen} more sit in generated files and will go on the next build.`);
  console.log(`  A fork is not finished while the hand-edit number is above zero, and a `
            + `\n  hit inside repo/modules/ usually means content, not wording.`);
}
