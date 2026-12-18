#!/usr/bin/env node
/* Rebuild patch/ from the intranet's SPILL branch, so the patch is what the branch is rather than a
 * second copy that drifts from it.
 *
 *   node integrations/intranet/regenerate.mjs <intranet repo> <base commit> <branch checkout> [<branch>]
 *
 * <branch checkout> is read as it is on disk, uncommitted work included. Each file in DIFFS becomes
 * patch/diffs/NN-name.diff, a plain unified diff against <base> with no index lines (for `git apply`);
 * each file in NEW is copied to patch/new/. Given <branch>, every file the branch changes since <base>
 * must be in DIFFS, NEW or LEFT_OUT, so nothing it touches is dropped without a reason, and
 * patch/SOURCE.json records which listed files differ from the branch's last commit.
 *
 * It only reads the intranet (git show, git diff --name-only, git cat-file, file reads), with
 * GIT_OPTIONAL_LOCKS=0 so no lock is left behind there. It removes nothing: a file in patch/ that this
 * run did not write is listed at the end, to remove by hand. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* Files the branch changes, in the order the diffs are numbered. */
const DIFFS = [
  "netlify/functions/api.mjs", "netlify/lib/ratelimit.mjs", "netlify/lib/store.mjs", "netlify/lib/fields.mjs",
  "netlify/actions/people.mjs", "repo/assets/js/app.js", "gates/parity.mjs", "gates/security.mjs",
  "ops/build_public.mjs", "ops/p11_siteroll.mjs", "ops/dev.mjs", "ops/fixtures/demo-account.json",
  "ops/suite_matrix.mjs", "netlify/actions/content.mjs", "netlify/lib/editlog.mjs", "ops/commit_scope.mjs",
  "tools/precommit_check.py", "ops/suite_areaimport.mjs", "ops/suite_peoplequiz.mjs", "ops/suite_safety.mjs",
  "gates/coverage-baseline.json",
];
/* Files the branch adds. */
const NEW = [
  "netlify/actions/spill.mjs", "netlify/database/migrations/027_spill_integration/migration.sql",
  "netlify/database/rollbacks/027_spill_integration.sql", "netlify/lib/derive-builtin-resources.mjs",
  "netlify/lib/builtin-resources.mjs", "netlify/lib/spill-service.mjs", "repo/assets/css/spill-sso.css", "repo/assets/js/spill-sso.js",
  "repo/assets/js/spill-welcome.js", "repo/spill-sso.html", "repo/spill-welcome.html",
];
/* Changed on the branch, not part of the patch, and why. */
const LEFT_OUT = {
  "MAP.md": "the intranet's generated map (python3 tools/make_map.py --html)",
  "QUEUE.md": "the intranet's own work queue",
  "docs/BUILD-AND-DEPLOY.md": "the intranet's own documentation",
  "docs/WORK.md": "the intranet's own documentation",
  "skill-observations/log.md": "the intranet's own observation log",
  "netlify/lib/builtin-admintext.mjs": "generated: node ops/build_public.mjs",
  "repo/assets/js/copy-index.js": "generated when the intranet's preview is folded",
};

const [repo, base, tree, branch] = process.argv.slice(2);
if (!repo || !base || !tree) {
  console.error("usage: node integrations/intranet/regenerate.mjs <intranet repo> <base commit> <branch checkout> [<branch>]");
  process.exit(2);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "patch");
const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" };

function git(args, { ok = [0] } = {}) {
  const r = spawnSync("git", args, { env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (!ok.includes(r.status)) throw new Error(`git ${args.join(" ")}: ${r.stderr || r.status}`);
  return r;
}
const atBase = (p) => git(["-C", repo, "cat-file", "-e", `${base}:${p}`], { ok: [0, 128] }).status === 0;
const name = (p) => p.replace(/\.[^./]+$/, "").replace(/\//g, "_");

const problems = [];
if (branch) {
  const changed = git(["-C", repo, "diff", "--name-only", base, branch]).stdout.split("\n").filter(Boolean);
  const listed = new Set([...DIFFS, ...NEW, ...Object.keys(LEFT_OUT)]);
  for (const p of changed) if (!listed.has(p)) problems.push(`${p}: the branch changes it but it is in no list`);
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "spill-patch-"));
const written = new Set();
DIFFS.forEach((p, i) => {
  if (!atBase(p)) { problems.push(`${p}: not in ${base}, so it belongs in NEW`); return; }
  const was = path.join(scratch, "base");
  fs.writeFileSync(was, spawnSync("git", ["-C", repo, "show", `${base}:${p}`], { env, maxBuffer: 256 * 1024 * 1024 }).stdout);
  const d = git(["diff", "--no-index", "--no-color", "--", was, path.join(tree, p)], { ok: [0, 1] }).stdout;
  const lines = d.split("\n");
  const first = lines.findIndex((l) => l.startsWith("@@"));
  if (first < 0) { problems.push(`${p}: no change against ${base}; drop it from DIFFS`); return; }
  const file = `${String(i + 1).padStart(2, "0")}-${name(p)}.diff`;
  fs.mkdirSync(path.join(out, "diffs"), { recursive: true });
  fs.writeFileSync(path.join(out, "diffs", file), `--- a/${p}\n+++ b/${p}\n${lines.slice(first).join("\n")}`);
  written.add(`diffs/${file}`);
});
for (const p of NEW) {
  if (atBase(p)) { problems.push(`${p}: already in ${base}, so it belongs in DIFFS`); continue; }
  fs.mkdirSync(path.dirname(path.join(out, "new", p)), { recursive: true });
  fs.copyFileSync(path.join(tree, p), path.join(out, "new", p));
  written.add(`new/${p}`);
}
fs.rmSync(scratch, { recursive: true, force: true });

/* Which listed files the checkout holds differently from the branch's last commit. */
let uncommitted = null;
if (branch) {
  uncommitted = [...DIFFS, ...NEW].filter((p) => {
    const r = spawnSync("git", ["-C", repo, "show", `${branch}:${p}`], { env, maxBuffer: 256 * 1024 * 1024 });
    return r.status !== 0 || !r.stdout.equals(fs.readFileSync(path.join(tree, p)));
  });
}
const head = branch ? git(["-C", repo, "rev-parse", "--short", branch]).stdout.trim() : null;
fs.writeFileSync(path.join(out, "SOURCE.json"), JSON.stringify({
  base: git(["-C", repo, "rev-parse", "--short", base]).stdout.trim(), branch: branch || null, branchHead: head, uncommitted,
}, null, 2) + "\n");
written.add("SOURCE.json");

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(out, path.join(d, e.name))]);
const stale = walk(out).filter((f) => !written.has(f));

console.log(`patch/: ${DIFFS.length} diffs and ${NEW.length} new files from ${base}${branch ? ` → ${branch} (${head})` : ""}`);
if (uncommitted && uncommitted.length) console.log(`read from the checkout, not yet committed on the branch: ${uncommitted.join(", ")}`);
if (stale.length) console.log(`not written by this run (remove with git rm if no longer wanted): ${stale.join(", ")}`);
for (const p of problems) console.error(`problem: ${p}`);
process.exit(problems.length ? 1 : 0);
