/* The Phase 4 testing piece: a fresh fictional organisation, provisioned and walked to open.
 * Run:  node --test ops/phase4.test.mjs
 *
 * Multi-organisation Phase 4 (testing piece), 1 December 2026 — authorised by Nicholas in
 * place of a real pilot: no pilot organisation is named and no outside contact is permitted,
 * so the full pilot path is proved against org/lakeshore.json, a fictional organisation the
 * earlier phases never used (the Phase 2/3 suites run on org/example.json).
 *
 * The test provisions Lakeshore for real (ops/provision-instance.mjs --target local --apply
 * into a fresh temporary folder outside the repository, provisioned new on every run and
 * removed when the run ends — its own boot check must pass), reads the bootstrap
 * secret and the mail transport key out of the instance's environment file, generates the
 * instance module from the Lakeshore config, and runs ops/phase4-probes.mjs with those
 * values: the operator walks the setup wizard on the org's own evidence to go-live, then the
 * instance is exercised as a member and as an admin.
 *
 * WHY IT LIVES IN SOURCE_CHECKS AND NOWHERE ELSE: like ops/standalone.test.mjs, this suite
 * rewrites a committed generated file while it runs and restores the exact bytes it found in
 * an after() hook. Run it through ops/check.mjs, or alone — never alongside the org-config
 * or standalone suites under a glob runner.
 *
 * A KILLED RUN: the restore lives in the after() hook and in SIGINT/SIGTERM handlers below,
 * which between them cover failures, crashes and an operator's stop. A SIGKILL or a power
 * loss cannot be caught by any code in the process; if one lands mid-run the tree is left
 * holding the fictional module, and the backstop is the org-config suite, whose byte-for-byte
 * assertion on this file fails loudly at the start of the next full check — never silently.
 *
 * The isolation half of the proof lives here, not in the probes: when the run is over, the
 * driver regenerates the module from instance #1's own config and requires it to be
 * byte-identical to the bytes the suite found — the Lakeshore walk leaves no trace in the
 * home instance's module, and nothing the Lakeshore operator wrote (section 7's quote, the
 * notice, the catalogue) exists anywhere in it.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const GENERATED = path.join(ROOT, "netlify", "lib", "instance.generated.mjs");
const savedModule = fs.readFileSync(GENERATED);
let instanceDir = null;

function restoreModule() {
  fs.writeFileSync(GENERATED, savedModule);
}
for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.on(sig, () => {
    try { restoreModule(); } catch { /* the org-config suite is the backstop; see the header */ }
    process.exit(code);
  });
}

function generate(configArg) {
  execFileSync("node", [path.join(ROOT, "ops", "gen-org-config.mjs"), configArg], { cwd: ROOT, stdio: "pipe" });
}

test("a fresh fictional organisation provisions, walks its wizard to open, and runs whole", () => {
  /* Provision fresh into a temp folder on every run (fresh-context review, 1 December 2026,
   * finding M1): the suite never reuses a standing instance folder, so a stale or
   * hand-touched instance can never stand in for a real provisioning. The after() hook
   * removes the folder, so the run leaves nothing behind. */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "phase4-lakeshore-"));
  instanceDir = dir;
  const prov = spawnSync("node", [path.join(ROOT, "ops", "provision-instance.mjs"), "org/lakeshore.json",
    "--target", "local", "--apply", "--dir", dir], {
    cwd: ROOT, encoding: "utf8", timeout: 900000,
    env: { PATH: process.env.PATH || "", HOME: process.env.HOME || "" },
  });
  assert.equal(prov.status, 0, `provisioning failed:\n${prov.stdout || ""}\n${prov.stderr || ""}`);
  const record = JSON.parse(fs.readFileSync(path.join(instanceDir, "provision.json"), "utf8"));
  assert.ok(Array.isArray(record.checks) && record.checks.length && record.checks.every((c) => c.ok),
    `the provisioning boot checks: ${JSON.stringify(record.checks)}`);
  const envFile = {};
  for (const line of fs.readFileSync(path.join(instanceDir, "instance.env"), "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) envFile[m[1]] = m[2];
  }
  assert.ok(envFile.BOOTSTRAP_SECRET && envFile.MAIL_TRANSPORT_KEY, "the instance's environment file carries its secrets");
  const bs = envFile.BOOTSTRAP_SECRET;

  generate("org/lakeshore.json");
  const env = {
    PATH: process.env.PATH || "",
    HOME: process.env.HOME || "",
    BSI_LOCAL_DB: "1",
    STANDALONE_MAIL_KEY: envFile.MAIL_TRANSPORT_KEY,
    BOOTSTRAP_SECRET: bs,
    STANDALONE_MODE: "phase4",
  };
  const r = spawnSync("node", [path.join(ROOT, "ops", "phase4-probes.mjs")], {
    cwd: ROOT, env, encoding: "utf8", timeout: 900000,
  });
  assert.equal(r.status, 0, `phase4 probes failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

test("the home instance's module is untouched by the Lakeshore walk", () => {
  generate("org/badger-supports.json");
  const home = fs.readFileSync(GENERATED, "utf8");
  assert.deepEqual(fs.readFileSync(GENERATED), savedModule,
    "regenerating from instance #1's config reproduces the exact module the suite found");
  assert.ok(!home.includes("Lakeshore") && !home.includes("lakeshore.edu"),
    "nothing of the testing organisation exists in the home instance's module");
});

after(() => {
  restoreModule();
  assert.deepEqual(fs.readFileSync(GENERATED), savedModule,
    "the suite must leave instance #1's generated module byte-identical to the one it found");
  if (instanceDir) fs.rmSync(instanceDir, { recursive: true, force: true });
});
