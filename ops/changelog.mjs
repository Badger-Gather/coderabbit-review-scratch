#!/usr/bin/env node
/* Regenerates site/shared/changelog.mjs from docs/CHANGELOG.md, the tracked history source
 * (.version-history/config.json). The displayed Version History page (SPILL-CHANGELOG-OPEN-5) is a
 * projection of that file: everything before the first period heading — the title and the
 * how-to-read helper text — is dropped; every period, its introduction, every category and every
 * bullet is kept, in the source's order. Run after editing the changelog:
 *   node ops/changelog.mjs
 * test/changelog.test.mjs fails while the generated modules are stale.
 *
 * The [Unreleased] period is generated separately, into site/shared/changelog-internal.mjs
 * (the split, 15 November 2026): it names work in progress and the settings it will touch, so
 * it is not part of the published site. The source document keeps it; only its delivery split. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

export function parseChangelog(source) {
  const periods = [];
  let period = null, category = null, para = [];
  const flushPara = () => {
    if (period && para.length) period.intro.push(para.join(" "));
    para = [];
  };
  for (const line of source.split("\n")) {
    if (line.startsWith("## ")) {
      flushPara();
      period = { heading: line.slice(3).trim(), intro: [], categories: [] };
      periods.push(period);
      category = null;
    } else if (!period) {
      continue; // the title and how-to-read helper text, before the first period
    } else if (line.startsWith("### ")) {
      flushPara();
      category = { name: line.slice(4).trim(), bullets: [] };
      period.categories.push(category);
    } else if (line.startsWith("- ") && category) {
      flushPara();
      category.bullets.push(line.slice(2).trim());
    } else if (line.trim()) {
      if (!category) para.push(line.trim());
      else if (category.bullets.length) {
        // A bullet wrapped over two lines in the source is one bullet: join its continuation.
        const last = category.bullets.length - 1;
        category.bullets[last] = `${category.bullets[last]} ${line.trim()}`;
      }
    } else {
      flushPara();
    }
  }
  flushPara();
  return periods;
}

export function renderChangelogModule(source) {
  const released = parseChangelog(source).filter((p) => p.heading !== "[Unreleased]");
  return `/* GENERATED from docs/CHANGELOG.md by ops/changelog.mjs — do not edit by hand.
 * The Version History page is a projection of that file (SPILL-CHANGELOG-OPEN-5): the title and
 * how-to-read helper text are dropped; every released period, category and bullet is kept, in
 * order. The [Unreleased] period is generated separately (changelog-internal.mjs) and is not
 * published. */

export const CHANGELOG = ${JSON.stringify(released, null, 2)};
`;
}

export function renderChangelogInternalModule(source) {
  const unreleased = parseChangelog(source).filter((p) => p.heading === "[Unreleased]");
  return `/* GENERATED from docs/CHANGELOG.md by ops/changelog.mjs — do not edit by hand.
 * The [Unreleased] period only: work in progress, kept with the source document and never
 * published (the split, 15 November 2026; ops/artifact.mjs › INTERNAL). */

export const CHANGELOG_UNRELEASED = ${JSON.stringify(unreleased, null, 2)};
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
  const source = fs.readFileSync(path.join(root, "docs/CHANGELOG.md"), "utf8");
  fs.writeFileSync(path.join(root, "site/shared/changelog.mjs"), renderChangelogModule(source));
  fs.writeFileSync(path.join(root, "site/shared/changelog-internal.mjs"), renderChangelogInternalModule(source));
  console.log("site/shared/changelog.mjs + changelog-internal.mjs regenerated from docs/CHANGELOG.md");
}
