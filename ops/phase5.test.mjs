/* The Phase 5 exercise: the centre console, end to end.
 * Run:  node --test ops/phase5.test.mjs
 *
 * Multi-organisation Phase 5, 2 December 2026 — authorised by Nicholas's tap
 * the day the Phase 4 testing piece landed. The console (centre/) is
 * exercised the way it will be used, with every substitution named:
 *
 *   · A temporary centre home and a temporary PGlite console database stand
 *     in for the console's Netlify site and its Neon database — creating
 *     those is Nicholas's, and this build creates neither.
 *   · The centre keypair is generated through the centre key tool's own
 *     code (centre/ops/centre-key.mjs); the private half is written to the
 *     temporary centre home and passed to the walk only as the console's
 *     CENTRE_SIGNING_KEY environment value. It is never printed.
 *   · UW (org/badger-supports.json, unpinned) is registered in the console
 *     and its channel proved closed, and the UW instance — booted
 *     in-process from its own config — answers all three centre actions
 *     with unknown-action parity.
 *   · Lakeshore is provisioned fresh from a TEMPORARY variant of
 *     org/lakeshore.json pinning the generated centre public key (the
 *     committed lakeshore.json is not edited — the Phase 2 temp-variant
 *     precedent), walked to open, and the console's sends are routed
 *     in-process to its handler.
 *
 * WHY IT LIVES IN SOURCE_CHECKS AND NOWHERE ELSE: like the Phase 2/3/4
 * suites, this suite rewrites a committed generated file while it runs and
 * restores the exact bytes it found in an after() hook. Run it through
 * ops/check.mjs, or alone — never alongside the org-config, standalone,
 * provision or Phase 4 suites under a glob runner.
 *
 * The isolation half of the proof lives here: when the run is over, the
 * driver regenerates the module from instance #1's own config and requires
 * it byte-identical to the bytes the suite found, and reads UW live
 * (home.badgersupports.org) before and after and requires the same bytes —
 * the Phase 4 pattern. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const GENERATED = path.join(ROOT, "netlify", "lib", "instance.generated.mjs");
const savedModule = fs.readFileSync(GENERATED);

const { generateCentreKeypair, writeCentrePrivateKey } = await import("../centre/ops/centre-key.mjs");

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "phase5-"));
const centreHome = path.join(scratch, "centre-home");
const centreDbDir = path.join(centreHome, "db");
fs.mkdirSync(centreHome, { recursive: true });
const keypair = generateCentreKeypair();
writeCentrePrivateKey(centreHome, keypair.privateJwk);

function restoreModule() { fs.writeFileSync(GENERATED, savedModule); }
for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.on(sig, () => { try { restoreModule(); } catch { /* the org-config suite is the backstop */ } process.exit(code); });
}
function generate(configArg) {
  execFileSync("node", [path.join(ROOT, "ops", "gen-org-config.mjs"), configArg], { cwd: ROOT, stdio: "pipe" });
}
async function liveBuild() {
  const res = await fetch("https://home.badgersupports.org/");
  const text = await res.text();
  return crypto.createHash("sha256").update(text).digest("hex");
}
let liveBefore = null;

function runProbes(mode, extraEnv) {
  const env = {
    PATH: process.env.PATH || "",
    HOME: process.env.HOME || "",
    BSI_LOCAL_DB: "1",
    PHASE5_MODE: mode,
    ...extraEnv,
  };
  return spawnSync("node", [path.join(ROOT, "ops", "phase5-probes.mjs")], {
    cwd: ROOT, env, encoding: "utf8", timeout: 900000,
  });
}

test("UW live is read before the exercise", async () => {
  liveBefore = await liveBuild();
  assert.ok(liveBefore);
});

test("the unpinned home instance answers the centre door with unknown-action parity", () => {
  generate("org/badger-supports.json");
  const r = runProbes("uw", {});
  assert.equal(r.status, 0, `uw probes failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

test("the console walks a pinned instance: status, disable, reinstate", () => {
  /* The temporary pinned variant of the Lakeshore config. */
  const lake = JSON.parse(fs.readFileSync(path.join(ROOT, "org", "lakeshore.json"), "utf8"));
  lake.centre = { publicKey: keypair.publicX };
  const lakeDir = path.join(scratch, "lake-config");
  fs.mkdirSync(lakeDir, { recursive: true });
  const lakeConfig = path.join(lakeDir, "lakeshore.json");
  fs.writeFileSync(lakeConfig, JSON.stringify(lake));

  /* Provisioned fresh into a temp dir (the Phase 4 M1 pattern). */
  const instanceDir = path.join(scratch, "instance");
  const prov = spawnSync("node", [path.join(ROOT, "ops", "provision-instance.mjs"), lakeConfig,
    "--target", "local", "--apply", "--dir", instanceDir], {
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

  generate(lakeConfig);
  const r = runProbes("walk", {
    BOOTSTRAP_SECRET: envFile.BOOTSTRAP_SECRET,
    STANDALONE_MAIL_KEY: envFile.MAIL_TRANSPORT_KEY,
    CENTRE_SIGNING_KEY: JSON.stringify(keypair.privateJwk),
    CENTRE_DB_DIR: centreDbDir,
    CENTRE_HOME: centreHome,
    PHASE5_UW_CONFIG: path.join(ROOT, "org", "badger-supports.json"),
    PHASE5_LAKE_CONFIG: lakeConfig,
  });
  assert.equal(r.status, 0, `phase5 walk failed:\n${r.stdout || ""}\n${r.stderr || ""}`);
  assert.match(r.stdout, /0 failed/);
});

test("the home instance's module is untouched, and UW live is unchanged", async () => {
  generate("org/badger-supports.json");
  assert.deepEqual(fs.readFileSync(GENERATED), savedModule,
    "regenerating from instance #1's config reproduces the exact module the suite found");
  const home = fs.readFileSync(GENERATED, "utf8");
  assert.ok(!home.includes("Lakeshore") && !home.includes(keypair.publicX),
    "nothing of the testing organisation, and no centre key, exists in the home instance's module");
  const liveAfter = await liveBuild();
  assert.equal(liveAfter, liveBefore, "UW live (home.badgersupports.org) is byte-identical before and after");
});

after(() => {
  restoreModule();
  assert.deepEqual(fs.readFileSync(GENERATED), savedModule,
    "the suite must leave instance #1's generated module byte-identical to the one it found");
  fs.rmSync(scratch, { recursive: true, force: true });
});
