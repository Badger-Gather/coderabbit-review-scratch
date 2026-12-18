/* Provisioning automation (multi-campus Phase 3, W1): the plan fails closed, the
 * secrets are the right shapes and never reach a printed or recorded surface, a
 * local apply stands an instance up (its boot stubbed — the real boot is the W6
 * proof), a re-run reports drift instead of overwriting, and the Netlify path
 * (stub API) sets names and values without ever echoing a value back. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { generateInstanceSecrets, buildEnvMap, envPlanFor, missingOperatorInputs, applyLocal, applyNetlify } from "../ops/provision-campus.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const example = JSON.parse(fs.readFileSync(path.join(ROOT, "campus", "example.json"), "utf8"));
const badger = JSON.parse(fs.readFileSync(path.join(ROOT, "campus", "badger.json"), "utf8"));

test("generated secrets have the shapes the system requires, and differ per call", () => {
  const a = generateInstanceSecrets();
  const b = generateInstanceSecrets();
  assert.match(a.SPILL_IDENTITY_ENC_KEYS, /^v1:[A-Za-z0-9+/=]{44}$/);
  assert.equal(Buffer.from(a.SPILL_IDENTITY_ENC_KEYS.slice(3), "base64").length, 32);
  assert.match(a.SPILL_SUBMITTER_HMAC_KEYS, /^v1:[A-Za-z0-9+/=]{44}$/);
  assert.match(a.SPILL_RATE_KEY, /^[a-f0-9]{64}$/);
  const keys = JSON.parse(a.SPILL_SERVICE_KEYS);
  assert.deepEqual(Object.keys(keys).sort(), ["identity-v1", "mail-v1", "sync-v1"]);
  assert.ok(keys["mail-v1"].scopes.includes("mail:transport"));
  for (const k of Object.keys(a)) assert.notEqual(a[k], b[k], `${k} must be generated fresh per instance`);
});

test("the env plan follows the campus: OIDC secret only with a provider, Turnstile only for Netlify", () => {
  const names = (cfg, target) => envPlanFor(cfg, target).map((r) => r.name);
  assert.ok(names(example, "local").includes("SPILL_OIDC_CLIENT_SECRET"));       // example names Google
  assert.ok(names(badger, "local").includes("SPILL_OIDC_CLIENT_SECRET"));        // UW names an OIDC client for its backup sign-in door (23 November 2026)
  assert.ok(!names(example, "local").some((n) => n.startsWith("TURNSTILE_")));  // local uses the stand-in check
  assert.ok(names(example, "netlify").some((n) => n.startsWith("TURNSTILE_")));
});

test("missing operator inputs are named, never valued", () => {
  assert.ok(missingOperatorInputs({ cfg: example, target: "local", masterAdmins: [], operatorEnv: {} }).some((m) => m.includes("--master-admin")));
  const netlifyMissing = missingOperatorInputs({ cfg: badger, target: "netlify", masterAdmins: ["a@b.edu"], operatorEnv: {} });
  assert.ok(netlifyMissing.includes("NETLIFY_AUTH_TOKEN"));
  assert.ok(missingOperatorInputs({ cfg: example, target: "local", masterAdmins: ["a@b.edu"], operatorEnv: {} }).includes("PROVISION_OIDC_CLIENT_SECRET"));
  assert.deepEqual(missingOperatorInputs({ cfg: badger, target: "local", masterAdmins: ["a@b.edu"], operatorEnv: {} }), ["PROVISION_OIDC_CLIENT_SECRET"]);
});

test("the local env map points at the instance's own address and sink", () => {
  const env = buildEnvMap({ cfg: example, target: "local", port: 9123, masterAdmins: ["root@example.edu"], operatorEnv: { PROVISION_OIDC_CLIENT_SECRET: "operator-given" }, secrets: generateInstanceSecrets() });
  assert.equal(env.SPILL_SENDING_ENABLED, "1");
  assert.equal(env.SPILL_INTAKE_ENABLED, "1");
  assert.equal(env.SPILL_SITE_ORIGIN, "http://localhost:9123");
  assert.equal(env.SPILL_MAIL_TRANSPORT, "sink");
  assert.equal(env.SPILL_OIDC_CLIENT_SECRET, "operator-given");
  assert.equal(env.SPILL_MASTER_ADMINS, "root@example.edu");
});

/* A tiny stand-in root so the copy step has something small to copy. */
function fakeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mc3-prov-root-"));
  for (const d of ["site/shared", "campus", "node_modules", "ops"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.writeFileSync(path.join(root, "package.json"), "{}");
  return root;
}
const bootOk = async () => ({ ok: true, health: { schema: 7, expected: 7, behind: [] } });

test("central mail route: the mail key is the centre's, supplied by the operator, never generated", () => {
  const cfg = structuredClone(example);
  cfg.mail.route = "central";
  cfg.mail.centralService = "central-mail";
  assert.ok(missingOperatorInputs({ cfg, target: "local", masterAdmins: ["a@b.edu"], operatorEnv: {} }).includes("PROVISION_CENTRAL_MAIL_SECRET"));
  const env = buildEnvMap({ cfg, target: "local", masterAdmins: ["root@example.edu"], operatorEnv: { PROVISION_CENTRAL_MAIL_SECRET: "centre-secret-1", PROVISION_OIDC_CLIENT_SECRET: "oidc-1" }, secrets: generateInstanceSecrets() });
  const keys = JSON.parse(env.SPILL_SERVICE_KEYS);
  assert.equal(keys["central-mail"].secret, "centre-secret-1");
  assert.deepEqual(keys["central-mail"].scopes, ["mail:transport"]);
  assert.equal(keys["mail-v1"], undefined);
  const campusEnv = buildEnvMap({ cfg: example, target: "local", masterAdmins: ["root@example.edu"], operatorEnv: { PROVISION_OIDC_CLIENT_SECRET: "oidc-1" }, secrets: generateInstanceSecrets() });
  assert.ok(JSON.parse(campusEnv.SPILL_SERVICE_KEYS)["mail-v1"], "the campus route keeps its own generated mail key");
});

test("a local apply writes the env file at 0600, a report with no secret in it, and a re-run reports no drift and changes nothing", async () => {
  const root = fakeRoot();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mc3-prov-inst-"));
  const configFile = path.join(ROOT, "campus", "example.json");
  const out = await applyLocal({ cfg: example, configFile, dir, release: "test-release", port: 9123, masterAdmins: ["root@example.edu"], operatorEnv: {}, root, boot: bootOk });
  assert.equal(out.already, false);
  const envFile = path.join(dir, "instance.env");
  assert.equal(fs.statSync(envFile).mode & 0o777, 0o600);
  const envText = fs.readFileSync(envFile, "utf8");
  const secretValues = envText.split("\n").filter((l) => /^(SPILL_IDENTITY_ENC_KEYS|SPILL_SUBMITTER_HMAC_KEYS|SPILL_RATE_KEY|SPILL_SERVICE_KEYS)=/.test(l)).map((l) => l.slice(l.indexOf("=") + 1));
  assert.ok(!/^SPILL_(BOOTSTRAP_SECRET|MASTER_PASSWORD)=/m.test(envText), "no retired credential is provisioned");
  assert.ok(secretValues.length >= 4);
  const report = fs.readFileSync(path.join(dir, "provision.json"), "utf8");
  for (const v of secretValues) assert.ok(!report.includes(v), "the report must never carry a secret value");
  assert.ok(fs.existsSync(path.join(dir, "tree", "site", "shared", "campus.generated.mjs")), "the copy's campus module was generated");
  const before = fs.readFileSync(envFile, "utf8");
  const again = await applyLocal({ cfg: example, configFile, dir, release: "test-release", port: 9123, masterAdmins: ["root@example.edu"], operatorEnv: {}, root, boot: bootOk });
  assert.equal(again.already, true);
  assert.deepEqual(again.drift, []);
  assert.equal(fs.readFileSync(envFile, "utf8"), before, "a re-run never rotates or rewrites the env file");
  const drifted = await applyLocal({ cfg: { ...example, timeZone: "America/Chicago" }, configFile, dir, release: "test-release", port: 9123, masterAdmins: ["root@example.edu"], operatorEnv: {}, root, boot: bootOk });
  assert.ok(drifted.drift.some((d) => d.includes("timeZone")), "a changed config fact is reported as drift");
});

test("a local apply over another campus's instance is refused", async () => {
  const root = fakeRoot();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mc3-prov-inst-"));
  await applyLocal({ cfg: example, configFile: path.join(ROOT, "campus", "example.json"), dir, release: "r", masterAdmins: ["root@example.edu"], operatorEnv: {}, root, boot: bootOk });
  await assert.rejects(() => applyLocal({ cfg: badger, configFile: path.join(ROOT, "campus", "badger.json"), dir, release: "r", masterAdmins: ["root@wisc.edu"], operatorEnv: {}, root, boot: bootOk }), /already holds the example instance/);
});

test("the Netlify path (stub API) creates, sets names — never values in its report — and attaches the domain", async () => {
  const calls = [];
  const fetchFn = async (u, init = {}) => {
    calls.push({ u, method: init.method || "GET", body: init.body ? JSON.parse(init.body) : null, auth: (init.headers || {}).authorization });
    if (u.endsWith("/sites?filter=all")) return { ok: true, status: 200, json: async () => [] };
    if (u.endsWith("/sites") && init.method === "POST") return { ok: true, status: 201, json: async () => ({ id: "site-1", name: "spill-example", account_id: "acct-1" }) };
    if (u.includes("/env?site_id=") && (init.method || "GET") === "GET") return { ok: true, status: 200, json: async () => [{ key: "NETLIFY_DB_URL" }] };
    if (u.includes("/env?site_id=") && init.method === "POST") return { ok: true, status: 201, json: async () => ({}) };
    if (u.endsWith("/sites/site-1") && init.method === "PUT") return { ok: true, status: 200, json: async () => ({ id: "site-1" }) };
    throw new Error(`unexpected call ${init.method} ${u}`);
  };
  const out = await applyNetlify({ cfg: example, siteName: "spill-example", release: "r1", masterAdmins: ["root@example.edu"], operatorEnv: { NETLIFY_AUTH_TOKEN: "tok", PROVISION_OIDC_CLIENT_SECRET: "oidc-secret", PROVISION_TURNSTILE_SITE_KEY: "ts-site", PROVISION_TURNSTILE_SECRET_KEY: "ts-secret" }, fetchFn });
  assert.ok(!out.blocked);
  assert.ok(calls.every((c) => c.auth === "Bearer tok"));
  const envPosts = calls.filter((c) => c.method === "POST" && c.u.includes("/env"));
  assert.ok(envPosts.length >= 10, "the full env set was posted");
  const reportText = JSON.stringify(out.steps);
  for (const v of ["oidc-secret", "ts-secret"]) assert.ok(!reportText.includes(v), "step details never carry a secret value");
  const posted = JSON.stringify(envPosts.map((c) => c.body));
  assert.ok(!posted.includes("SPILL_MASTER_PASSWORD") && !posted.includes("SPILL_BOOTSTRAP_SECRET"), "the retired credentials are never provisioned");
  assert.ok(calls.some((c) => c.method === "PUT" && c.body && c.body.custom_domain === "spill.example.edu"));
});

test("the Netlify path stops at the database step when no database exists and no CLI runner is given", async () => {
  const calls = [];
  const fetchFn = async (u, init = {}) => {
    calls.push({ u, method: init.method || "GET" });
    if (u.endsWith("/sites?filter=all")) return { ok: true, status: 200, json: async () => [{ id: "site-1", name: "spill-example", account_id: "acct-1" }] };
    if (u.includes("/env?site_id=")) return { ok: true, status: 200, json: async () => [] };
    throw new Error(`unexpected call ${init.method} ${u}`);
  };
  const out = await applyNetlify({ cfg: example, siteName: "spill-example", release: "r1", masterAdmins: ["root@example.edu"], operatorEnv: { NETLIFY_AUTH_TOKEN: "tok", PROVISION_TURNSTILE_SITE_KEY: "a", PROVISION_TURNSTILE_SECRET_KEY: "b" }, fetchFn });
  assert.equal(out.blocked, "database");
  assert.ok(!calls.some((c) => c.method === "POST"), "nothing was set on a site with no database");
});
