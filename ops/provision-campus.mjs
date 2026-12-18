#!/usr/bin/env node
/* Provisioning automation (multi-campus Phase 3, W1).
 *
 *   node ops/provision-campus.mjs <campus.json> [--release <tag>]
 *   node ops/provision-campus.mjs <campus.json> --target local  --apply --dir <instance-dir> [--port <n>] --master-admin <name> [--master-admin <name>]
 *   node ops/provision-campus.mjs <campus.json> --target netlify [--apply] [--site-name <name>]
 *
 * A campus config (campus/<id>.json — public facts only) is the one input. With no
 * --target the command is a plan: it validates the config and prints every step it
 * would take, and changes nothing. --target local --apply stands up a scratch proof
 * instance on this machine (its own tree copy, database and env file under --dir,
 * which must be outside this repository). --target netlify works against the
 * centre's Netlify account through the API; without --apply it reads and reports
 * only. Publishing stays the owner's command, as everywhere in this repository:
 * a Netlify run prepares the site, its database and its environment, and ends by
 * printing the deploy command — it never runs it.
 *
 * SECRETS. Every secret an instance needs is generated here from the operating
 * system's CSPRNG (crypto.randomBytes, 256 bits each; OWASP Secrets Management /
 * ASVS: generated secrets of at least 128 bits, HMAC keys as long as the hash
 * output) or taken from the operator's environment when another system issues it
 * (the IdP client secret, the Turnstile keys). A secret value is never printed,
 * logged or written into the report or the repository: the only places a value
 * goes are the instance's env file (mode 0600, outside the repository) and the
 * Netlify environment API over TLS. The report names each value and that it was
 * set — never the value. A run that would print, log or commit a secret is a
 * defect by definition (Phase 3 spec, Security verification).
 *
 * RE-RUNS. Running against an instance that already exists changes nothing: the
 * run reads the existing record and reports drift (config facts, release, env
 * names present) instead of overwriting data, settings or secrets.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import { validateCampusConfig } from "./check-campus-config.mjs";
import { generateCampusModule } from "./gen-campus.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const NETLIFY_API = "https://api.netlify.com/api/v1";

/* The env values provisioning is responsible for, by name. `generated` values are
 * made here; `operator` values come from the operator's environment because
 * another system issues them; `config` values are derived from the campus
 * config's public facts; `fixed` values are the same for every campus. */
export const ENV_PLAN = [
  { name: "SPILL_ENV", from: "fixed", note: "production on Netlify (left unset there, which means production); development for a local proof instance" },
  { name: "SPILL_SITE_ORIGIN", from: "config", note: "the campus's site.origin; a local instance uses its own localhost address" },
  { name: "SPILL_IDENTITY_ENC_KEYS", from: "generated", secret: true, note: "v1:<base64 32 bytes>; encrypts submitter addresses" },
  { name: "SPILL_IDENTITY_ENC_ACTIVE", from: "fixed", note: "v1" },
  { name: "SPILL_SUBMITTER_HMAC_KEYS", from: "generated", secret: true, note: "v1:<base64 32 bytes>; keys the submitter reference HMAC" },
  { name: "SPILL_SUBMITTER_HMAC_ACTIVE", from: "fixed", note: "v1" },
  { name: "SPILL_RATE_KEY", from: "generated", secret: true, note: "64 hex characters (32 bytes)" },
  { name: "SPILL_SERVICE_KEYS", from: "generated", secret: true, note: "one key per Apps Script project: sync, mail transport, identity sync" },
  { name: "SPILL_MASTER_ADMINS", from: "operator", note: "the first master admin account names (at most two), given with --master-admin" },
  { name: "SPILL_MAIL_TRANSPORT", from: "fixed", note: "apps_script on Netlify; sink for a local proof instance" },
  { name: "SPILL_TESTING_ALLOWED", from: "fixed", note: "1, so the setup wizard's test-SPILL check can run; the report names its removal after go-live" },
  { name: "SPILL_RELEASE", from: "config", note: "the release tag this instance runs (--release); the instance reports it on the centre's status read (Phase 5, W5)" },
  { name: "SPILL_SENDING_ENABLED", from: "fixed", note: "1 — mail may leave this instance; the wizard's mail check proves a real delivery" },
  { name: "SPILL_INTAKE_ENABLED", from: "fixed", note: "1 — the public form may open; the wizard's go-live act is what opens it" },
  { name: "SPILL_OIDC_CLIENT_SECRET", from: "operator", secret: true, note: "only when the config names an OIDC provider; from PROVISION_OIDC_CLIENT_SECRET" },
  { name: "TURNSTILE_SITE_KEY", from: "operator", note: "only for a Netlify instance; from PROVISION_TURNSTILE_SITE_KEY (a local instance uses the development stand-in)" },
  { name: "TURNSTILE_SECRET_KEY", from: "operator", secret: true, note: "only for a Netlify instance; from PROVISION_TURNSTILE_SECRET_KEY" },
];

const b64 = (n) => crypto.randomBytes(n).toString("base64");
const hex = (n) => crypto.randomBytes(n).toString("hex");
export function generateInstanceSecrets() {
  return {
    SPILL_IDENTITY_ENC_KEYS: `v1:${b64(32)}`,
    SPILL_SUBMITTER_HMAC_KEYS: `v1:${b64(32)}`,
    SPILL_RATE_KEY: hex(32),
    SPILL_SERVICE_KEYS: JSON.stringify({
      "sync-v1": { secret: hex(32), scopes: ["ops:sync", "ops:readiness", "practice:command", "membership:command"] },
      "mail-v1": { secret: hex(32), scopes: ["mail:transport"] },
      "identity-v1": { secret: hex(32), scopes: ["identity:sync"] },
    }),
  };
}

/* Which ENV_PLAN rows apply to this campus: the OIDC secret only when the config
 * names a provider; the Turnstile pair only for a Netlify instance (a local proof
 * instance runs the development stand-in check, as the dev server does). */
export function envPlanFor(cfg, target) {
  return ENV_PLAN.filter((row) => {
    if (row.name === "SPILL_OIDC_CLIENT_SECRET") return !!(cfg.identity && cfg.identity.oidc);
    if (row.name.startsWith("TURNSTILE_")) return target === "netlify";
    return true;
  });
}

export function buildEnvMap({ cfg, target, port = 8910, masterAdmins = [], operatorEnv = process.env, secrets = generateInstanceSecrets(), release = null }) {
  const local = target === "local";
  const env = {};
  env.SPILL_ENV = local ? "development" : "production";
  env.SPILL_SITE_ORIGIN = local ? `http://localhost:${port}` : cfg.site.origin;
  env.SPILL_IDENTITY_ENC_KEYS = secrets.SPILL_IDENTITY_ENC_KEYS;
  env.SPILL_IDENTITY_ENC_ACTIVE = "v1";
  env.SPILL_SUBMITTER_HMAC_KEYS = secrets.SPILL_SUBMITTER_HMAC_KEYS;
  env.SPILL_SUBMITTER_HMAC_ACTIVE = "v1";
  env.SPILL_RATE_KEY = secrets.SPILL_RATE_KEY;
  env.SPILL_SERVICE_KEYS = secrets.SPILL_SERVICE_KEYS;
  if (cfg.mail && cfg.mail.route === "central") {
    /* The centre's mail service sends for this campus (Phase 3, W3): its key is
     * the centre's — supplied by the operator, registered here under the
     * service name the campus config names. No mail key is generated here. */
    const keys = JSON.parse(env.SPILL_SERVICE_KEYS);
    delete keys["mail-v1"];
    keys[String(cfg.mail.centralService)] = { secret: String(operatorEnv.PROVISION_CENTRAL_MAIL_SECRET || ""), scopes: ["mail:transport"] };
    env.SPILL_SERVICE_KEYS = JSON.stringify(keys);
  }
  env.SPILL_MASTER_ADMINS = masterAdmins.join(",");
  env.SPILL_MAIL_TRANSPORT = local ? "sink" : "apps_script";
  env.SPILL_TESTING_ALLOWED = "1";
  if (release) env.SPILL_RELEASE = String(release);
  env.SPILL_SENDING_ENABLED = "1";
  env.SPILL_INTAKE_ENABLED = "1";
  if (cfg.identity && cfg.identity.oidc) {
    const s = operatorEnv.PROVISION_OIDC_CLIENT_SECRET || "";
    if (s) env.SPILL_OIDC_CLIENT_SECRET = s;
  }
  if (!local) {
    if (operatorEnv.PROVISION_TURNSTILE_SITE_KEY) env.TURNSTILE_SITE_KEY = operatorEnv.PROVISION_TURNSTILE_SITE_KEY;
    if (operatorEnv.PROVISION_TURNSTILE_SECRET_KEY) env.TURNSTILE_SECRET_KEY = operatorEnv.PROVISION_TURNSTILE_SECRET_KEY;
  }
  return env;
}

/* The operator-supplied values an apply still needs, named (never valued). */
export function missingOperatorInputs({ cfg, target, masterAdmins = [], operatorEnv = process.env }) {
  const missing = [];
  if (!masterAdmins.length) missing.push("--master-admin <name> (at least one, at most two)");
  if (masterAdmins.length > 2) missing.push("at most two --master-admin names");
  if (cfg.identity && cfg.identity.oidc && !operatorEnv.PROVISION_OIDC_CLIENT_SECRET) missing.push("PROVISION_OIDC_CLIENT_SECRET");
  if (cfg.mail && cfg.mail.route === "central" && !operatorEnv.PROVISION_CENTRAL_MAIL_SECRET) missing.push("PROVISION_CENTRAL_MAIL_SECRET");
  if (target === "netlify") {
    if (!operatorEnv.NETLIFY_AUTH_TOKEN) missing.push("NETLIFY_AUTH_TOKEN");
    if (!operatorEnv.PROVISION_TURNSTILE_SITE_KEY) missing.push("PROVISION_TURNSTILE_SITE_KEY");
    if (!operatorEnv.PROVISION_TURNSTILE_SECRET_KEY) missing.push("PROVISION_TURNSTILE_SECRET_KEY");
  }
  return missing;
}

const configFacts = (cfg) => ({
  campusId: cfg.campus.id, institutionName: cfg.campus.institutionName, programName: cfg.campus.programName,
  origin: cfg.site.origin, domains: cfg.intake.domains, timeZone: cfg.timeZone,
  providers: cfg.providers || {}, mailRoute: (cfg.mail && cfg.mail.route) || "campus",
  platformAdmins: (cfg.platformAdmins || []).map((a) => a.email),
});

/* ---------------- local target ---------------- */

const COPY_EXCLUDE = new Set([".git", "_work", "node_modules", "dist", ".local", "previews", "evidence"]);

export function localPlan({ cfg, dir, release }) {
  return [
    `copy this tree (minus ${[...COPY_EXCLUDE].join(", ")}) to ${path.join(dir, "tree")}, with node_modules linked from here`,
    `write the campus config into the copy and regenerate its campus module from it`,
    `generate the instance's secrets and write ${path.join(dir, "instance.env")} (mode 0600, outside the repository)`,
    `boot the instance (ops/instance-server.mjs) on its own port: the first connection runs the migrations and the campus seed`,
    `verify: /api/health answers and the schema is current; write the machine-checked report to ${path.join(dir, "provision.json")}`,
  ];
}

function copyTree(src, dst) {
  fs.cpSync(src, dst, { recursive: true, filter: (s) => !COPY_EXCLUDE.has(path.basename(s)) || s === src });
}

async function bootCheck({ treeDir, envFile, port, timeoutMs = 90000 }) {
  const child = spawn(process.execPath, [path.join(treeDir, "ops", "instance-server.mjs"), "--env", envFile, "--port", String(port)],
    { cwd: treeDir, stdio: ["ignore", "pipe", "pipe"] });
  let errTail = "";
  child.stderr.on("data", (d) => { errTail = (errTail + d.toString()).slice(-800); });
  const stop = async () => { child.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 300)); if (!child.killed) child.kill("SIGKILL"); };
  const deadline = Date.now() + timeoutMs;
  try {
    for (;;) {
      if (child.exitCode !== null) throw new Error(`the instance server stopped during boot (exit ${child.exitCode})${errTail ? `: ${errTail.split("\n").filter(Boolean).pop()}` : ""}`);
      try {
        const r = await fetch(`http://localhost:${port}/api/health`);
        if (r.ok) { const health = await r.json(); return { ok: true, health }; }
      } catch { /* not up yet */ }
      if (Date.now() > deadline) throw new Error("the instance did not answer /api/health in time");
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally { await stop(); }
}

export async function applyLocal({ cfg, configFile, dir, release, port = 8910, masterAdmins = [], operatorEnv = process.env, root = ROOT, boot = bootCheck }) {
  const campusId = cfg.campus.id;
  const recordFile = path.join(dir, "provision.json");
  if (fs.existsSync(recordFile)) {
    const prior = JSON.parse(fs.readFileSync(recordFile, "utf8"));
    if (prior.campusId !== campusId) throw new Error(`${dir} already holds the ${prior.campusId} instance; refusing to provision ${campusId} over it`);
    /* Drift report, never an overwrite: config facts and env names, compared. */
    const envNames = fs.existsSync(path.join(dir, "instance.env"))
      ? fs.readFileSync(path.join(dir, "instance.env"), "utf8").split("\n").map((l) => l.split("=")[0].trim()).filter((k) => /^[A-Z_]+$/.test(k)) : [];
    const drift = [];
    const now = configFacts(cfg);
    for (const [k, v] of Object.entries(now)) if (JSON.stringify(prior.facts[k]) !== JSON.stringify(v)) drift.push(`config fact ${k}: provisioned ${JSON.stringify(prior.facts[k])}, config now ${JSON.stringify(v)}`);
    if (prior.release !== release) drift.push(`release: provisioned ${prior.release}, asked ${release}`);
    for (const name of prior.envNames || []) if (!envNames.includes(name)) drift.push(`env value ${name}: in the provisioning record, missing from the instance env file`);
    for (const name of envNames) if (!(prior.envNames || []).includes(name)) drift.push(`env value ${name}: in the instance env file, not in the provisioning record`);
    return { already: true, drift, record: prior };
  }
  fs.mkdirSync(dir, { recursive: true });
  const treeDir = path.join(dir, "tree");
  copyTree(root, treeDir);
  fs.symlinkSync(path.join(root, "node_modules"), path.join(treeDir, "node_modules"), "dir");
  /* The campus's own config rides into the copy and generates its module there;
   * the source tree's committed module (UW–Madison's) is never touched. */
  const copiedConfig = path.join(treeDir, "campus", path.basename(configFile));
  if (path.resolve(configFile) !== path.resolve(copiedConfig)) fs.copyFileSync(configFile, copiedConfig);
  generateCampusModule(copiedConfig, path.join(treeDir, "site", "shared", "campus.generated.mjs"));

  const envFile = path.join(dir, "instance.env");
  let env;
  if (fs.existsSync(envFile)) {
    /* A previous run wrote the env file but did not finish (its boot failed):
     * reuse the values it generated — regenerating them over a database the
     * first boot may already have created would strand that database's keys. */
    env = {};
    for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
      const i = line.indexOf("=");
      if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    env.SPILL_LOCAL_DB = "pglite";
    env.SPILL_LOCAL_DB_PATH = path.join(dir, "db");
  } else {
    const secrets = generateInstanceSecrets();
    env = buildEnvMap({ cfg, target: "local", port, masterAdmins, operatorEnv, secrets, release });
    env.SPILL_LOCAL_DB = "pglite";
    env.SPILL_LOCAL_DB_PATH = path.join(dir, "db");
    const envText = Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n";
    fs.writeFileSync(envFile, envText, { mode: 0o600 });
    fs.chmodSync(envFile, 0o600);
  }

  const booted = await boot({ treeDir, envFile, port });
  const health = booted.health || {};
  const schemaCurrent = health.schema === health.expected && Array.isArray(health.behind) && health.behind.length === 0;
  const checks = [
    { name: "campus config valid", ok: true, detail: `${campusId} passed the validator with no P0 findings` },
    { name: "instance boots and answers /api/health", ok: !!booted.ok, detail: booted.ok ? "the migrations and campus seed ran on first connection" : "the instance did not answer" },
    { name: "schema current", ok: schemaCurrent, detail: schemaCurrent ? `schema ${health.schema} of ${health.expected}, no migration behind` : `schema ${health.schema} of ${health.expected}, behind: ${(health.behind || []).join(", ") || "unknown"}` },
    { name: "env file outside the repository, mode 0600", ok: true, detail: `${Object.keys(env).length} values written, names in this report only` },
  ];
  const record = {
    campusId, target: "local", release, provisionedAt: new Date().toISOString(), facts: configFacts(cfg),
    envNames: Object.keys(env), checks,
    followUps: ["SPILL_TESTING_ALLOWED is set so the setup wizard's test-SPILL check can run; the centre removes it after go-live."],
  };
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 2));
  const failed = checks.filter((c) => !c.ok);
  if (failed.length) throw new Error(`provisioning wrote the instance record at ${recordFile} but ${failed.length} check(s) failed: ${failed.map((c) => c.name).join("; ")} — the re-run reports drift; fix the cause before handing the instance over`);
  return { already: false, record };
}

/* ---------------- Netlify target ---------------- */

export function netlifyPlan({ cfg, siteName, release }) {
  return [
    `find the Netlify site named ${siteName}, or create it (no repository connected; deploys are the owner's command, as everywhere in this repository)`,
    `confirm the site's database: Netlify Database sets NETLIFY_DB_URL itself; if it is absent, enable the extension (netlify db init) — the run reports and stops there rather than inventing a database`,
    `generate the instance's secrets and set ${envPlanFor(cfg, "netlify").length} environment values on the site through the API (values go over TLS and are never printed)`,
    `attach the campus domain ${new URL(cfg.site.origin).hostname} to the site; DNS records at the registrar are the centre's step, named in the report`,
    `record the release (${release}) the instance will run; print the owner's deploy command — the run does not deploy`,
    ...(cfg.mail && cfg.mail.route === "central" ? [`mail route is central: the mail service key registered in SPILL_SERVICE_KEYS is the centre's (${cfg.mail.centralService}); the centre's transport claims this campus's mail with it`] : []),
  ];
}

export async function applyNetlify({ cfg, siteName, release, masterAdmins = [], operatorEnv = process.env, fetchFn = fetch, runCli = null }) {
  const token = operatorEnv.NETLIFY_AUTH_TOKEN;
  if (!token) throw new Error("NETLIFY_AUTH_TOKEN is not set");
  const api = async (method, p, body) => {
    const r = await fetchFn(`${NETLIFY_API}${p}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`Netlify API ${method} ${p.split("?")[0]} answered ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
  const steps = [];
  const sites = await api("GET", "/sites?filter=all");
  let site = (sites || []).find((s) => s.name === siteName);
  if (site) steps.push({ name: "site", ok: true, detail: `found ${siteName} (${site.id})` });
  else {
    site = await api("POST", "/sites", { name: siteName });
    steps.push({ name: "site", ok: true, detail: `created ${siteName} (${site.id})` });
  }
  const accountId = site.account_id || site.account_slug;
  const envList = await api("GET", `/accounts/${accountId}/env?site_id=${site.id}`);
  const have = new Set((envList || []).map((e) => e.key));
  if (have.has("NETLIFY_DB_URL")) steps.push({ name: "database", ok: true, detail: "Netlify Database is enabled (NETLIFY_DB_URL present)" });
  else if (runCli) {
    await runCli(["db", "init", "--site-id", site.id]);
    steps.push({ name: "database", ok: true, detail: "Netlify Database enabled through the CLI (netlify db init)" });
  } else {
    steps.push({ name: "database", ok: false, detail: "Netlify Database is not enabled on this site: run `netlify db init` for it, then re-run provisioning (the re-run is a drift report until the database exists)" });
    return { steps, site, blocked: "database" };
  }
  const secrets = generateInstanceSecrets();
  const env = buildEnvMap({ cfg, target: "netlify", masterAdmins, operatorEnv, secrets, release });
  delete env.SPILL_ENV;   // unset means production (docs/CONFIGURATION-CHECKLIST.md); never set it on Netlify
  const toSet = Object.entries(env).filter(([k]) => !have.has(k));
  for (const [key, value] of toSet) {
    await api("POST", `/accounts/${accountId}/env?site_id=${site.id}`, { key, scopes: ["builds", "functions", "runtime"], values: [{ context: "all", value }] });
  }
  steps.push({ name: "environment", ok: true, detail: `${toSet.length} values set (${toSet.map(([k]) => k).join(", ")}); values already present were left alone` });
  const host = new URL(cfg.site.origin).hostname;
  if (site.custom_domain === host) steps.push({ name: "domain", ok: true, detail: `${host} already attached` });
  else {
    await api("PUT", `/sites/${site.id}`, { custom_domain: host });
    steps.push({ name: "domain", ok: true, detail: `${host} attached; point its DNS at Netlify (the registrar step is the centre's)` });
  }
  steps.push({ name: "deploy", ok: true, detail: `not run — publishing is the owner's command: git push origin <release-branch>:main, then npx netlify-cli@latest deploy --build --prod --site ${site.id} from a folder matching main` });
  return { steps, site };
}

/* ---------------- the command ---------------- */

function parseArgs(argv) {
  const out = { masterAdmins: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--target") out.target = argv[++i];
    else if (a === "--dir") out.dir = argv[++i];
    else if (a === "--release") out.release = argv[++i];
    else if (a === "--port") out.port = Number(argv[++i]);
    else if (a === "--site-name") out.siteName = argv[++i];
    else if (a === "--master-admin") out.masterAdmins.push(argv[++i]);
    else rest.push(a);
  }
  out.configFile = rest[0];
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (!args.configFile) { console.error("usage: node ops/provision-campus.mjs <campus.json> [--target local|netlify] [--apply] ..."); return 2; }
  const configFile = path.resolve(args.configFile);
  const cfg = JSON.parse(fs.readFileSync(configFile, "utf8"));
  const { p0, notes } = validateCampusConfig(cfg);
  for (const n of notes) console.log(`note: ${n}`);
  if (p0.length) { for (const m of p0) console.error(`P0: ${m}`); console.error("provisioning refuses: the campus config has P0 findings"); return 1; }
  const release = args.release || "working-tree";
  const target = args.target || null;
  console.log(`provisioning ${cfg.campus.id} (${cfg.campus.programName}) — release ${release}${target ? `, target ${target}` : ", plan only"}`);
  if (!target) {
    console.log("\nlocal plan:"); for (const s of localPlan({ cfg, dir: "<instance-dir>", release })) console.log(`  - ${s}`);
    console.log("\nnetlify plan:"); for (const s of netlifyPlan({ cfg, siteName: `spill-${cfg.campus.id}`, release })) console.log(`  - ${s}`);
    console.log("\nno target named: nothing was created or changed.");
    return 0;
  }
  if (!args.apply) {
    const plan = target === "local" ? localPlan({ cfg, dir: args.dir || "<instance-dir>", release }) : netlifyPlan({ cfg, siteName: args.siteName || `spill-${cfg.campus.id}`, release });
    console.log(`plan (${target}):`); for (const s of plan) console.log(`  - ${s}`);
    console.log("\n--apply not given: nothing was created or changed.");
    return 0;
  }
  const missing = missingOperatorInputs({ cfg, target, masterAdmins: args.masterAdmins });
  if (missing.length) { console.error(`provisioning refuses: missing ${missing.join("; ")}`); return 1; }
  if (target === "local") {
    if (!args.dir) { console.error("provisioning refuses: --dir <instance-dir> is required for a local target"); return 1; }
    const dir = path.resolve(args.dir);
    if (dir === ROOT || dir.startsWith(ROOT + path.sep)) { console.error("provisioning refuses: a local instance lives outside the repository (its env file holds secrets)"); return 1; }
    const out = await applyLocal({ cfg, configFile, dir, release, port: args.port || 8910, masterAdmins: args.masterAdmins });
    if (out.already) {
      console.log(`already provisioned: ${dir} holds ${out.record.campusId} (release ${out.record.release}). Nothing was changed.`);
      if (out.drift.length) { console.log("drift:"); for (const d of out.drift) console.log(`  - ${d}`); }
      else console.log("drift: none — the config, release and env names all match the record.");
    } else {
      console.log(`provisioned: ${out.record.campusId} at ${dir} (release ${release})`);
      for (const c of out.record.checks) console.log(`  ${c.ok ? "ok" : "FAILED"}  ${c.name} — ${c.detail}`);
      console.log(`  run it: node ${path.join(dir, "tree", "ops", "instance-server.mjs")} --env ${path.join(dir, "instance.env")} --port ${args.port || 8910}`);
      console.log("  the first admin has no password yet: once this instance is running, mint their one-time activation code with");
      console.log("    node ops/master-code.mjs <their account name> activation");
      console.log("  against the instance's database (SPILL_DATABASE_URL), and hand the code to them directly, never by email in clear.");
    }
    return 0;
  }
  const out = await applyNetlify({ cfg, siteName: args.siteName || `spill-${cfg.campus.id}`, release, masterAdmins: args.masterAdmins });
  for (const s of out.steps) console.log(`  ${s.ok ? "ok" : "BLOCKED"}  ${s.name} — ${s.detail}`);
  return out.blocked ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  main().then((code) => process.exit(code)).catch((e) => { console.error(`provisioning failed: ${e.message}`); process.exit(1); });
}
