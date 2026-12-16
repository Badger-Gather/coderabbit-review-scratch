/* Provisioning: a new instance, stood up from its config alone.
 * Run:  node --test ops/provision.test.mjs
 *
 * Multi-organisation Phase 3, 30 November 2026, in the same edit as the script it drives
 * (ops/provision-instance.mjs). It proves the scripted stand-up end to end against the
 * fictional example organisation: the plan validates, the local target prepares a folder
 * whose copy carries the organisation's own generated module and emptied content modules,
 * whose secrets exist only in a 0600 environment file outside the repository copy, and
 * whose boot check passed against the organisation's own domains; a re-run reports no
 * drift and changes nothing; and the home instance is refused as a target in code.
 *
 * It lives in SOURCE_CHECKS beside the standalone suite: it rewrites nothing in this tree
 * (its instance folder is a temporary directory), but it boots a full copy of the tree and
 * belongs with the sequential checks for the same reason — a check that exists and is not
 * listed reads exactly like a check that found nothing.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "ops", "provision-instance.mjs");
const EXAMPLE = path.join(ROOT, "org", "example.json");
const HOME = path.join(ROOT, "org", "badger-supports.json");
const dirs = [];

function run(args, env = {}) {
  return spawnSync("node", [SCRIPT, ...args], {
    cwd: ROOT, encoding: "utf8", timeout: 900000,
    env: { PATH: process.env.PATH || "", HOME: process.env.HOME || "", ...env },
  });
}
function tmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "provision-test-"));
  dirs.push(d);
  return d;
}
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

test("the callback path the script derives a redirect from is the one the server uses", async () => {
  const { GOOGLE_CALLBACK_PATH, redirectUriFor, domainGuard } = await import("./provision-instance.mjs");
  /* The domain guard (security review H1): a found site carrying a different domain is
   * never taken over; no domain, or this instance's own domain, are the only proceed
   * states. */
  assert.equal(domainGuard({ custom_domain: "" }, "connect.example.edu"), null);
  assert.equal(domainGuard({}, "connect.example.edu"), null);
  assert.equal(domainGuard({ custom_domain: "connect.example.edu" }, "connect.example.edu"), null);
  assert.match(domainGuard({ custom_domain: "home.badgersupports.org" }, "connect.example.edu"), /never replaces a domain/);
  const src = fs.readFileSync(path.join(ROOT, "netlify", "lib", "google-auth.mjs"), "utf8");
  const m = /CALLBACK_PATH = "([^"]+)"/.exec(src);
  assert.ok(m, "google-auth.mjs declares CALLBACK_PATH");
  assert.equal(GOOGLE_CALLBACK_PATH, m[1]);
  const cfg = JSON.parse(fs.readFileSync(EXAMPLE, "utf8"));
  assert.equal(redirectUriFor(cfg), "https://connect.example.edu/api/google/callback");
});

test("the environment plan generates its own secrets and names what it cannot invent", async () => {
  const { planEnvValues } = await import("./provision-instance.mjs");
  const cfg = JSON.parse(fs.readFileSync(EXAMPLE, "utf8"));
  const { values, followUps } = planEnvValues(cfg, {}, {});
  for (const k of ["BOOTSTRAP_SECRET", "MAIL_TRANSPORT_KEY", "NEWSLETTER_INGEST_KEY", "EMAIL_SENDS_KEY", "VOL_BACKUP_KEY"])
    assert.ok(typeof values[k] === "string" && values[k].length >= 32, `${k} generated`);
  assert.ok(!("GOOGLE_SIGNIN_CLIENT_ID" in values), "no Google client is invented");
  assert.ok(followUps.some((f) => /Google sign-in is not configured/.test(f)), "the missing Google client is a named follow-up");
  const paired = JSON.parse(JSON.stringify(cfg));
  paired.doors.spill = { paired: true, origin: "https://spill.example.edu" };
  const p2 = planEnvValues(paired, {}, {});
  assert.ok(p2.followUps.some((f) => /keyring was not supplied/.test(f)), "a paired door without its keyring is a named follow-up, not an invented key");
  const p3 = planEnvValues(paired, {}, { PROVISION_SPILL_SERVICE_KEYS: "{}", PROVISION_SPILL_SSO_SECRET: "s", PROVISION_SPILL_SSO_CLIENTS: "{}" });
  assert.equal(p3.values.SPILL_SSO_SECRET, "s", "an operator-supplied keyring is taken from the environment");
});

test("the local target stands the example instance up, and a re-run changes nothing", () => {
  const dir = path.join(tmpDir(), "instance");
  const r1 = run([EXAMPLE, "--target", "local", "--apply", "--dir", dir]);
  assert.equal(r1.status, 0, `provisioning failed:\n${r1.stdout}\n${r1.stderr}`);

  const record = JSON.parse(fs.readFileSync(path.join(dir, "provision.json"), "utf8"));
  assert.equal(record.orgId, "example");
  assert.ok(record.checks.length >= 2 && record.checks.every((c) => c.ok), `boot checks: ${JSON.stringify(record.checks)}`);

  const envStat = fs.statSync(path.join(dir, "instance.env"));
  assert.equal(envStat.mode & 0o777, 0o600, "instance.env is 0600");
  const envText = fs.readFileSync(path.join(dir, "instance.env"), "utf8");
  assert.match(envText, /^BOOTSTRAP_SECRET=.+$/m);
  assert.ok(!JSON.stringify(record).includes(envText.match(/^BOOTSTRAP_SECRET=(.+)$/m)[1]), "no secret value reaches the record");

  const copyLegal = JSON.parse(fs.readFileSync(path.join(dir, "site", "repo", "modules", "legal.json"), "utf8"));
  assert.deepEqual(copyLegal.sections, [], "the copy's legal module ships structure, not the home organisation's notices");
  const homeLegal = JSON.parse(fs.readFileSync(path.join(ROOT, "repo", "modules", "legal.json"), "utf8"));
  assert.ok(Array.isArray(homeLegal.sections) && homeLegal.sections.length > 0, "the home tree's legal module is untouched");
  const gen = fs.readFileSync(path.join(dir, "site", "netlify", "lib", "instance.generated.mjs"), "utf8");
  assert.match(gen, /connect\.example\.edu/, "the copy's generated module is the example organisation's");

  const before = fs.readFileSync(path.join(dir, "provision.json"), "utf8");
  const r2 = run([EXAMPLE, "--target", "local", "--apply", "--dir", dir]);
  assert.equal(r2.status, 0, `re-run failed:\n${r2.stdout}\n${r2.stderr}`);
  assert.match(r2.stdout, /Already provisioned/);
  assert.match(r2.stdout, /No drift/);
  assert.equal(fs.readFileSync(path.join(dir, "provision.json"), "utf8"), before, "the re-run rewrote nothing");
});

test("the home instance is refused as a provisioning target", () => {
  const dir = path.join(tmpDir(), "home");
  const r = run([HOME, "--target", "local", "--apply", "--dir", dir]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /never applies against the home instance/);
  assert.ok(!fs.existsSync(path.join(dir, "provision.json")), "nothing was provisioned");
});

test("plan only validates and prints, changing nothing", () => {
  const r = run([EXAMPLE]);
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /Plan only/);
  assert.match(r.stdout, /MAIL_TRANSPORT_KEY/);
});
