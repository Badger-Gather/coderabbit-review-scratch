#!/usr/bin/env node
/* npm run test:changed — while fixing, runs only the test files that ran or read something changed since the last
 * commit (git diff HEAD, plus new files), using the map the last `npm test` left (ops/test.mjs › saveMap). A change to
 * what every test stands on (a migration, the test runner, test/helpers.mjs, package.json) runs everything, and so does
 * a missing map. `--wide` also counts modules a test only loaded; `--list` names the files without running them.
 * The full `npm test` runs once, on the assembled set before a publish, and nightly; a full run refreshes the map.
 * A file whose last recorded verdict in the map is a failure is always picked, whatever changed (S3,
 * 13 November 2026): ops/test.mjs records a verdict per file on every run, and a selector that can leave
 * a failing test out because today's diff does not touch it reports a partial green over a known red.
 * A file whose last verdict is "flaky" or "not-run" is always picked the same way (S06, 4 December
 * 2026): the first passed only on a re-run, the second never ran at all — neither is a pass to rest on.
 * The selection stays advisory until it has been validated the way the audit named (a selected-then-all
 * comparison, Microsoft's T1/T2 exercise); the assembly's full gate is what a publish rests on. */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const MAP = path.join(ROOT, "node_modules", ".cache", "spill-tests", "map.json");
const WIDE = process.argv.includes("--wide");
const LIST = process.argv.includes("--list");
const EVERYTHING = ["package.json", "package-lock.json", "ops/test.mjs", "ops/test-trace.mjs", "ops/test-changed.mjs", "test/helpers.mjs", "netlify/database/migrations/"];

// --no-optional-locks: reading the status leaves no index.lock behind.
const git = (...a) => execFileSync("git", ["--no-optional-locks", ...a], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const changed = [...new Set([...git("diff", "--name-only", "--no-renames", "HEAD"), ...git("ls-files", "--others", "--exclude-standard")])].sort();

const run = (files, why) => {
  console.log(why);
  if (LIST) { for (const f of files) console.log(`  ${f}`); return 0; }
  const r = spawnSync(process.execPath, [path.join(ROOT, "ops", "test.mjs"), ...files], { cwd: ROOT, stdio: "inherit" });
  if (files.length) console.log("\ntest:changed ran part of the suite: run `npm test` once, in full, before the commit.");
  return r.status ?? 1;
};

if (!changed.length) { console.log("Nothing has changed since the last commit, so there's nothing to run."); process.exit(0); }

let map = null;
try { map = JSON.parse(fs.readFileSync(MAP, "utf8")); } catch { /* none yet */ }
if (!map || !map.fullRun) process.exit(run([], "No map from a full `npm test` yet: running every test (this run makes the map)."));
const global = changed.filter((f) => EVERYTHING.some((g) => (g.endsWith("/") ? f.startsWith(g) : f === g)));
if (global.length) process.exit(run([], `Every test stands on ${global.join(", ")}: running them all.`));

const tests = Object.keys(map.tests).filter((t) => fs.existsSync(path.join(ROOT, t)));
const isTest = (f) => /^test\/.*\.test\.mjs$/.test(f);
// A file the test ran or read, or a new file in a folder it listed.
const reads = (t, f) => (WIDE ? [...map.tests[t].files, ...map.tests[t].loaded] : map.tests[t].files).some((u) => u === f || f.startsWith(`${u}/`));
const picked = new Map();   // test file → the changed file that picked it
for (const f of changed) if (isTest(f) && fs.existsSync(path.join(ROOT, f))) picked.set(f, "itself");
for (const t of tests) {
  const hit = !picked.has(t) && changed.find((f) => reads(t, f));
  if (hit) picked.set(t, hit);
}
/* Previously failing, always picked (S3 — see the header); flaky and not-run verdicts ride along (S06). */
for (const t of tests) {
  if (picked.has(t)) continue;
  const v = map.tests[t].verdict;
  if (v === "fail") picked.set(t, "failed on its last recorded run");
  else if (v === "flaky") picked.set(t, "passed only on a re-run on its last recorded run");
  else if (v === "not-run") picked.set(t, "did not run on its last recorded run (browser missing)");
}
const unread = changed.filter((f) => !isTest(f) && !tests.some((t) => reads(t, f)));

const age = Math.round((Date.now() - Date.parse(map.fullRun)) / 3600000);
console.log(`Changed since the last commit: ${changed.length} file(s). Map from the full run ${age < 1 ? "under an hour" : `${age} hour(s)`} ago.`);
for (const [t, f] of picked) console.log(f.includes("last recorded run") ? `  ${t}  (${f})` : `  ${t}  ← ${f}`);
if (unread.length) {
  console.log(`No test ran or read: ${unread.join(", ")}.`);
  if (unread.some((f) => f.startsWith("site/"))) console.log("  A screen's code or styles: check it with the sweeps, e.g. `ONLY=<screen> SPILL_BASE=http://localhost:<port> npm run a11y`.");
}
if (!picked.size) { console.log("No test to run."); process.exit(0); }
process.exit(run([...picked.keys()].sort(), `Running ${picked.size} of ${tests.length} test files.`));
