/* The publish-safety checks (the owner's ruling, 22 November 2026) pin the two faults that
 * reached production that month: a netlify.toml that no longer parsed (WF-45 — every deploy
 * refused on 21–22 November while the old deploy kept answering) and migration numbers used
 * twice (047–051 doubled — Netlify's build refused the set). Each check is shown failing on a
 * deliberately broken fixture copy and passing on the real tree, so a future edit that softens
 * either check fails here first. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { tomlFindings, migrationFindings, highestMigrationNumber } from "../ops/check-publish-safety.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

function fixture(build) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spill-publish-safety-"));
  build(dir);
  return dir;
}

test("the TOML check fails on an unquoted header value, the WF-45 fault", () => {
  const dir = fixture((d) => {
    fs.writeFileSync(path.join(d, "netlify.toml"), "[build]\n  command = \"npm run build\"\n\n[[headers]]\n  for = \"/platform/*\"\n  [headers.values]\n    Referrer-Policy = no-referrer\n");
  });
  const found = tomlFindings(dir);
  assert.equal(found.length, 1);
  assert.match(found[0], /does not parse as TOML/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the TOML check passes on the real netlify.toml", () => {
  assert.deepEqual(tomlFindings(ROOT), []);
});

test("the migration check fails on a number used twice, the 047–051 fault", () => {
  const dir = fixture((d) => {
    const mig = path.join(d, "netlify", "database", "migrations");
    for (const name of ["047_sequential_display_ids", "047_standalone_identity", "048_supporter_pauses"]) {
      fs.mkdirSync(path.join(mig, name), { recursive: true });
      fs.writeFileSync(path.join(mig, name, "migration.sql"), "select 1;\n");
    }
  });
  const found = migrationFindings(dir);
  assert.equal(found.length, 1);
  assert.match(found[0], /047 is used 2 times/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the migration check passes on the real tree, and the highest number is the one QUEUE.md records", () => {
  assert.deepEqual(migrationFindings(ROOT), []);
  const queue = fs.readFileSync(path.join(ROOT, "docs", "QUEUE.md"), "utf8");
  assert.match(queue, new RegExp(`highest used number is ${String(highestMigrationNumber(ROOT)).padStart(3, "0")}\\b`));
});
