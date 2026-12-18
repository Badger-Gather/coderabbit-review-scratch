/* The displayed version history (SPILL-CHANGELOG-OPEN-5): site/shared/changelog.mjs is a
 * projection of docs/CHANGELOG.md — the same periods, introductions, categories and bullets, in
 * the source's order, with only the title and how-to-read helper text dropped. The [Unreleased]
 * period is projected separately into site/shared/changelog-internal.mjs (the split,
 * 15 November 2026): it names work in progress, so it is not part of the published site. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { parseChangelog, renderChangelogModule, renderChangelogInternalModule } from "../ops/changelog.mjs";
import { CHANGELOG } from "../site/shared/changelog.mjs";
import { CHANGELOG_UNRELEASED } from "../site/shared/changelog-internal.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(ROOT, "docs/CHANGELOG.md"), "utf8");

test("the generated modules are fresh: regenerate them with node ops/changelog.mjs", () => {
  assert.equal(fs.readFileSync(path.join(ROOT, "site/shared/changelog.mjs"), "utf8"), renderChangelogModule(source));
  assert.equal(fs.readFileSync(path.join(ROOT, "site/shared/changelog-internal.mjs"), "utf8"), renderChangelogInternalModule(source));
});

test("the projection matches the source line for line, minus the helper text; the unreleased period is projected apart", () => {
  const all = parseChangelog(source);
  assert.deepEqual(CHANGELOG, all.filter((p) => p.heading !== "[Unreleased]"));
  assert.deepEqual(CHANGELOG_UNRELEASED, all.filter((p) => p.heading === "[Unreleased]"));
  // The helper text (everything before the first period) reaches no reader.
  for (const phrase of ["All notable changes", "Open work is not history"]) {
    assert.ok(source.includes(phrase), `the source carries the helper phrase: ${phrase}`);
    assert.ok(!JSON.stringify(CHANGELOG).includes(phrase), `the page drops the helper phrase: ${phrase}`);
    assert.ok(!JSON.stringify(CHANGELOG_UNRELEASED).includes(phrase), `the internal projection drops it too: ${phrase}`);
  }
  // Every released bullet in the source survives, in order; the unreleased bullets are all
  // in the internal projection and none is on the page.
  const bulletsOf = (periods) => periods.flatMap((p) => p.categories.flatMap((c) => c.bullets));
  // A bullet wrapped over two lines in the source is one bullet, joined — the same reading
  // ops/changelog.mjs gives it, written out here so this test still checks the parser's work.
  const sourceBullets = [];
  let inBullet = false;
  for (const line of source.split("\n")) {
    if (line.startsWith("- ")) { sourceBullets.push(line.slice(2).trim()); inBullet = true; }
    else if (inBullet && line.trim() && !line.startsWith("#")) sourceBullets[sourceBullets.length - 1] += ` ${line.trim()}`;
    else inBullet = false;
  }
  assert.deepEqual([...bulletsOf(CHANGELOG_UNRELEASED), ...bulletsOf(CHANGELOG)], sourceBullets);
  assert.equal(CHANGELOG_UNRELEASED[0].heading, "[Unreleased]");
  assert.ok(CHANGELOG.every((p) => p.heading !== "[Unreleased]"), "no unreleased period is published");
});
