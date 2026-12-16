/* render-before-after.mjs — the SAME probe against BOTH builds, in one run.
 * ==========================================================================================
 * logs/render-before.txt was written by render-strings.mjs as it stood when the reproduction
 * was taken; logs/render-after.txt by a later copy carrying more assertions. Those two are not
 * the same measurement, and part of the difference between them is the probe rather than the
 * site — which is exactly the kind of thing this pass exists to stop other people doing.
 *
 * This builds a throwaway copy of repo/ with `git show <base>:repo/...` in place of the three
 * files workstream A changed, folds it with the same fold_preview.py, and runs ONE version of
 * render-strings.mjs against both. Same assertions, same browser, same fold.
 *
 *   node docs/audit/2026-08-28/cleanup/render-before-after.mjs [<base-ref>]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const BASE = process.argv[2] || "60f30c6";
const PROBE = "docs/audit/2026-08-28/cleanup/render-strings.mjs";
/* Every tracked file workstream A touched. The generated ones are folded from these, so
   restoring the three sources and refolding reproduces the published build. */
const FILES = [
  "repo/assets/js/app.js",
  "repo/assets/css/intranet.css",
  "repo/modules/links.json",
  "repo/modules/competencies.json",
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cleanup-render-"));
const beforeRepo = path.join(dir, "repo");
const beforeFile = path.join(dir, "before.html");
fs.cpSync(path.join(ROOT, "repo"), beforeRepo, { recursive: true });
/* The fold shells out to repo/scripts/scan_app_strings.mjs, which imports acorn; Node resolves
   node_modules upward, so one link beside the copied repo/ is the whole of what it needs. */
fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
for (const f of FILES) {
  const at = execFileSync("git", ["show", `${BASE}:${f}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(path.join(dir, f), at);
}
console.log(execFileSync("python3", [path.join(ROOT, "repo/scripts/fold_preview.py"), beforeRepo, beforeFile],
                         { cwd: ROOT, encoding: "utf8" }).trim().split("\n")[0]);
/* The after side is refolded here too, so both halves are built by the same command in the same
   run and neither is whatever happened to be on disk. */
const AFTER = path.join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html");
console.log(execFileSync("python3", [path.join(ROOT, "repo/scripts/fold_preview.py"), path.join(ROOT, "repo"), AFTER],
                         { cwd: ROOT, encoding: "utf8" }).trim().split("\n")[0]);

const run = (preview) => {
  try { return execFileSync("node", [PROBE, "--preview", preview], { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }); }
  catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};
const tally = (s) => (/(\d+) passed, (\d+) failed/.exec(s) || [null, "?", "?"]).slice(1);

console.log(`\n${"=".repeat(72)}\nBEFORE — ${BASE}\n${"=".repeat(72)}`);
const before = run(beforeFile);
console.log(before);
console.log(`${"=".repeat(72)}\nAFTER — the working tree\n${"=".repeat(72)}`);
const after = run(AFTER);
console.log(after);

const [bp, bf] = tally(before), [ap, af] = tally(after);
console.log(`\nONE probe, two builds:  before ${bp} passed / ${bf} failed  ->  after ${ap} passed / ${af} failed`);
console.log(`(the quiz block reads the shipped file beside each build, so the before side reads ${BASE}'s copy)`);
