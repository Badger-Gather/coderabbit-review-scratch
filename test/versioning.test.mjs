/* The versioning convention's machinery: the publish line's fixed form, the append step's
 * refusal of a second line for one publish, and the currency check — passing on the real
 * tree, and biting on a tree whose records disagree. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { publishLine, appendPublishLine } from "../ops/publish-line.mjs";
import { versioningFindings } from "../ops/check-versioning.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

test("the publish line is the fixed form, shortened the way the record keeps it", () => {
  assert.equal(
    publishLine({ date: "2026-11-28", version: "1.0.0", commit: "0dbba9f0108a09ae84a3afa8b7963bf5a83a5fc9", deploy: "6b0b7e10de79f3a4dd15a173", migrations: 77 }),
    "2026-11-28 · SPILL v1.0.0 · commit 0dbba9f · Netlify deploy 6b0b7e10 · migrations to 077");
  assert.throws(() => publishLine({ date: "28 Nov 2026", version: "1.0.0", commit: "0dbba9f", deploy: "6b0b7e10", migrations: 77 }), /date must be/);
  assert.throws(() => publishLine({ date: "2026-11-28", version: "1.0", commit: "0dbba9f", deploy: "6b0b7e10", migrations: 77 }), /version must be/);
});

test("the append step writes one line per publish and refuses a second", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spill-publishes-"));
  fs.writeFileSync(path.join(dir, "PUBLISHES.md"), "# Publishes\n");
  const facts = { date: "2026-11-28", version: "1.0.0", commit: "0dbba9f", deploy: "6b0b7e10", migrations: 77 };
  appendPublishLine(dir, facts);
  assert.match(fs.readFileSync(path.join(dir, "PUBLISHES.md"), "utf8"), /2026-11-28 · SPILL v1\.0\.0 · commit 0dbba9f · Netlify deploy 6b0b7e10 · migrations to 077\n$/);
  assert.throws(() => appendPublishLine(dir, facts), /already records/);
});

test("the currency check passes on the repository as committed", () => {
  assert.deepEqual(versioningFindings(ROOT), []);
});

test("the currency check bites when the records disagree", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spill-versioning-"));
  fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "fixture", version: "9.9.9" }));
  fs.writeFileSync(path.join(dir, "docs", "CHANGELOG.md"),
    "# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-11-28\n\n- Shipped.\n");
  fs.writeFileSync(path.join(dir, "PUBLISHES.md"),
    "# Publishes\n\n2026-11-28 · SPILL v1.0.0 · commit 0dbba9f · Netlify deploy 6b0b7e10 · migrations to 077\n");
  const findings = versioningFindings(dir);
  assert.ok(findings.some((f) => f.includes("package.json says 9.9.9")), findings.join("\n"));
  assert.ok(findings.some((f) => f.includes("PUBLISHES.md's newest publish is v1.0.0")), findings.join("\n"));
});
