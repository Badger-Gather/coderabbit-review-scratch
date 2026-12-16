/* Migration numbers are unique — the rule the platform enforces and nothing local did.
 *
 * This exists because of a deploy that failed on 13 November 2026. Merge pass 3 pushed
 * 36ab7c3; Netlify's build command finished and its functions bundled, and the deploy then
 * failed at the "Netlify Database migrations" stage with a validation error (exit code 4):
 * two migration directories carried the number 51 — 051_mail_hold and 051_passkeys, built
 * the same day on two branches that never saw each other. The platform validates the whole
 * set's numbers as unique BEFORE it applies any of them, so the failure applied nothing:
 * neither 051 is recorded in production, and the passkeys migration was renumbered 052 in
 * the same fix that added this check.
 *
 * Nothing local could have caught it, and the reason is worth keeping: the local database
 * (netlify/lib/db.mjs) applies the directories in name order and remembers them by their
 * full directory name in _local_migrations. 051_mail_hold and 051_passkeys are different
 * names, so both apply and no number is ever compared. The full check ran green on the
 * merged tree with the duplicate in it. This check compares the numbers themselves: it
 * reads only the directory listing, needs no database, no rig and no network.
 *
 * CALIBRATED 13 November 2026: green on the renumbered tree; a throwaway 052_fake
 * directory added beside 052_passkeys failed it, naming both directories.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const MIGRATIONS = path.join(ROOT, "netlify", "database", "migrations");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

const dirs = fs.readdirSync(MIGRATIONS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

console.log(`\nMigration numbers — ${dirs.length} migrations\n${"=".repeat(62)}\n`);

check("every migration directory carries a numeric prefix",
  dirs.every((d) => /^\d+_/.test(d)),
  dirs.filter((d) => !/^\d+_/.test(d)).join(", "));

check("every migration directory holds a migration.sql",
  dirs.every((d) => fs.existsSync(path.join(MIGRATIONS, d, "migration.sql"))),
  dirs.filter((d) => !fs.existsSync(path.join(MIGRATIONS, d, "migration.sql"))).join(", "));

const byNumber = new Map();
for (const d of dirs) {
  const n = /^(\d+)_/.exec(d)?.[1];
  if (!n) continue;
  byNumber.set(n, [...(byNumber.get(n) || []), d]);
}
const dupes = [...byNumber.entries()].filter(([, v]) => v.length > 1);
check("no two migrations share a number — the platform refuses the whole deploy",
  dupes.length === 0,
  dupes.map(([n, v]) => `${n}: ${v.join(", ")}`).join("; "));

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
