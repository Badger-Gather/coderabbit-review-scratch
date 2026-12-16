/* The standalone instance: a second organisation, running on its own config alone.
 * Run:  node --test ops/standalone.test.mjs
 *
 * Multi-organisation Phase 2, 30 November 2026, in the same edit as the probes it drives.
 * Phase 1 (ops/org-config.test.mjs) proved the config is valid and that the code reads it; it
 * never booted the second organisation. This suite does: it generates the instance module from
 * org/example.json — a fictional organisation with every door closed — and from a temporary
 * paired variant of it, starts ops/standalone-probes.mjs against each in a child process whose
 * environment is built from nothing (PATH and HOME, the local-database switch, the bootstrap
 * secret, and in the paired run the one keyring), and requires every probe inside the instance
 * to pass. Then it puts back the exact bytes of instance #1's module that it found, so the
 * suite leaves the tree exactly as it found it.
 *
 * WHY IT LIVES IN SOURCE_CHECKS AND NOWHERE ELSE: the suite rewrites a committed generated
 * file while it runs. SOURCE_CHECKS run one at a time, before every suite that boots a rig,
 * and this suite restores the file in an after() hook that runs whatever a probe did — so no
 * other check can ever read the fictional organisation's module. Listed anywhere the lanes
 * run in parallel, it would be a race wearing a proof's clothes. For the same reason: run
 * this suite through ops/check.mjs, or alone — never alongside ops/org-config.test.mjs
 * under a glob runner (node --test ops/*.test.mjs runs its files concurrently, and the two
 * race over the generated module; the org-config suite failing on the fictional module
 * mid-run is that race, not a regression).
 *
 * Phase 3 (30 November 2026) adds the third run: the wizard. The test first provisions the
 * example organisation for real (ops/provision-instance.mjs --target local --apply into a
 * temporary folder — its own boot check must pass), reads the bootstrap secret and the mail
 * transport key out of the instance's environment file, and runs the probes in wizard mode
 * with those values: the instance the provisioning script stood up, walked through its
 * setup wizard (probes section 3B) to open. The doorless run walks the same wizard with a
 * suite-minted mail key.
 *
 * A KILLED RUN: the restore lives in the after() hook and in SIGINT/SIGTERM handlers below,
 * which between them cover failures, crashes and an operator's stop. A SIGKILL or a power
 * loss cannot be caught by any code in the process; if one lands mid-run the tree is left
 * holding the fictional module, and the backstop is the org-config suite, whose byte-for-byte
 * assertion on this file fails loudly at the start of the next full check — never silently.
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
const MAIL_KEY = "standalone-mail-key-phase3";
const SPILL_SECRET = "standalone-phase2-spill-secret-0123456789";
let pairedDir = null;

/* The restore, reachable from the after() hook and from a signal: write back the bytes the
 * suite found — never a regeneration, which would overwrite a locally modified module
 * before anyone saw it (fresh-context verification, 30 November 2026, finding L1). */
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

function probes(mode, extraEnv = {}) {
  const env = {
    PATH: process.env.PATH || "",
    HOME: process.env.HOME || "",
    BSI_LOCAL_DB: "1",
    STANDALONE_MAIL_KEY: MAIL_KEY,
    BOOTSTRAP_SECRET: "standalone-phase2-secret",
    STANDALONE_MODE: mode,
    ...extraEnv,
  };
  return spawnSync("node", [path.join(ROOT, "ops", "standalone-probes.mjs")], {
    cwd: ROOT, env, encoding: "utf8", timeout: 900000,
  });
}

test("a doorless second instance runs whole on its own config", () => {
  generate("org/example.json");
  const r = probes("doorless");
  assert.equal(r.status, 0, `doorless probes failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

test("the same instance, paired by config and keyring alone, opens its SPILL door to a signed call only", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "standalone-paired-"));
  pairedDir = dir;
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "org", "example.json"), "utf8"));
  cfg.doors.spill = { paired: true, origin: "https://spill.example.edu" };
  const cfgPath = path.join(dir, "example-paired.json");
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  generate(cfgPath);
  const r = probes("paired", {
    STANDALONE_SPILL_SECRET: SPILL_SECRET,
    SPILL_SERVICE_KEYS: JSON.stringify({ "standalone-test": { secret: SPILL_SECRET } }),
    SPILL_SSO_SECRET: "standalone-phase2-sso-secret-0123456789abcd",
    SPILL_SSO_CLIENTS: JSON.stringify({ "example-spill": { redirect: ["https://spill.example.edu/api/auth/callback"] } }),
  });
  assert.equal(r.status, 0, `paired probes failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

test("a provisioned instance walks its setup wizard to open", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "standalone-wizard-"));
  pairedDir = dir;
  const prov = spawnSync("node", [path.join(ROOT, "ops", "provision-instance.mjs"), "org/example.json",
    "--target", "local", "--apply", "--dir", dir], {
    cwd: ROOT, encoding: "utf8", timeout: 900000,
    env: { PATH: process.env.PATH || "", HOME: process.env.HOME || "" },
  });
  assert.equal(prov.status, 0, `provisioning failed:\n${prov.stdout || ""}\n${prov.stderr || ""}`);
  const record = JSON.parse(fs.readFileSync(path.join(dir, "provision.json"), "utf8"));
  assert.ok(Array.isArray(record.checks) && record.checks.length && record.checks.every((c) => c.ok),
    `the provisioning boot checks: ${JSON.stringify(record.checks)}`);
  const envFile = {};
  for (const line of fs.readFileSync(path.join(dir, "instance.env"), "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) envFile[m[1]] = m[2];
  }
  assert.ok(envFile.BOOTSTRAP_SECRET && envFile.MAIL_TRANSPORT_KEY, "the instance's environment file carries its secrets");
  generate("org/example.json");
  const r = probes("wizard", { BOOTSTRAP_SECRET: envFile.BOOTSTRAP_SECRET, STANDALONE_MAIL_KEY: envFile.MAIL_TRANSPORT_KEY });
  assert.equal(r.status, 0, `wizard probes failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

after(() => {
  restoreModule();
  assert.deepEqual(fs.readFileSync(GENERATED), savedModule,
    "the suite must leave instance #1's generated module byte-identical to the one it found");
  if (pairedDir) fs.rmSync(pairedDir, { recursive: true, force: true });
});
