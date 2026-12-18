/* Publish-safety checks (the owner's ruling, 22 November 2026: "Make these checks permanent on
 * all three sites"). Two faults reached production in November 2026 because nothing in the gate
 * looked for them:
 *
 *   1. netlify.toml stopped being valid TOML — three header values in the /platform/* block lost
 *      their quote marks (WF-45) — and Netlify refused every deploy on 21–22 November while the
 *      old deploy kept answering health checks, so the failures read as success.
 *   2. Two lines of work numbered their database migrations from the same place, so 047–051 each
 *      existed twice, and Netlify's build refused the set at the migrations step (exit code 4).
 *
 * Both checks run inside `npm run check` (ops/check.mjs, step 11) — the gate every publisher
 * runs — and each returns a list of error strings; an empty list is a pass. The functions take
 * the tree to examine so test/publish-safety.test.mjs can point them at broken fixture copies
 * as well as at the real tree. */

import fs from "node:fs";
import path from "node:path";
import { parse } from "smol-toml";

/* netlify.toml must parse with a real TOML parser. A file that does not parse is refused by
 * Netlify before the build starts, so a green gate here is the only warning a publisher gets. */
export function tomlFindings(root) {
  const file = path.join(root, "netlify.toml");
  if (!fs.existsSync(file)) return [`netlify.toml is missing from ${root}`];
  try {
    parse(fs.readFileSync(file, "utf8"));
    return [];
  } catch (e) {
    return [`netlify.toml does not parse as TOML: ${String(e.message).split("\n")[0]}`];
  }
}

/* The migration directories of a tree, as { number, name } pairs in name order. */
export function migrationDirs(root) {
  const dir = path.join(root, "netlify", "database", "migrations");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      const m = e.name.match(/^(\d+)_/);
      return m ? { number: Number(m[1]), name: e.name } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.number - b.number || a.name.localeCompare(b.name));
}

/* No migration number may be used twice: Netlify applies migrations in number order and
 * refuses a set whose numbers repeat. The next free number is recorded in docs/QUEUE.md
 * (the standing note at its head) — take it from there, never from what a branch last used. */
export function migrationFindings(root) {
  const byNumber = new Map();
  for (const d of migrationDirs(root)) {
    if (!byNumber.has(d.number)) byNumber.set(d.number, []);
    byNumber.get(d.number).push(d.name);
  }
  const findings = [];
  for (const [number, names] of [...byNumber.entries()].sort((a, b) => a[0] - b[0])) {
    if (names.length > 1) {
      findings.push(`migration number ${String(number).padStart(3, "0")} is used ${names.length} times: ${names.join(", ")} — renumber the copy that has never run on production (see docs/QUEUE.md)`);
    }
  }
  return findings;
}

/* The highest migration number a tree uses (0 when it has none). */
export function highestMigrationNumber(root) {
  const dirs = migrationDirs(root);
  return dirs.length ? dirs[dirs.length - 1].number : 0;
}
