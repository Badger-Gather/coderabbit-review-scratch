#!/usr/bin/env node
/* Stands up a new Connect instance from one organisation config (multi-organisation Phase 3).
 *
 *   node ops/provision-instance.mjs <config.json> [--release <tag>]
 *       No --target: plan only. Validates the config and prints every step it would take.
 *   node ops/provision-instance.mjs <config.json> --target local [--apply] --dir <instance-dir>
 *       Without --apply: reads and reports only. With --apply: prepares the instance folder —
 *       a copy of this tree with the organisation's config generated in, its content modules
 *       emptied when the config's profile is "empty", its own secrets generated into
 *       <dir>/instance.env (mode 0600, OUTSIDE the repository copy) — then boots the copy
 *       in-process and requires its sign-in answer to name the organisation's own domains.
 *       A machine-checked record lands at <dir>/provision.json.
 *   node ops/provision-instance.mjs <config.json> --target netlify [--apply] --dir <instance-dir> [--site-name <name>]
 *       Works through the Netlify API. Without --apply it reads and reports only. With --apply
 *       it prepares the instance folder exactly as the local target does (the folder is the
 *       deploy source), then finds or creates the site, confirms its database, sets only the
 *       environment values that are not already present, attaches the member domain, and ENDS
 *       by printing the deploy command. It never deploys: publishing an instance stays its
 *       owner's command, the same rule the SPILL centre settled.
 *
 * A secret value is never printed, logged, or written into the record or the repository: the
 * record names each value and that it was set, never the value. Secrets are generated here, or
 * taken from the operator's environment when another system issues them (the Google client,
 * the Turnstile keys, a paired door's keyring — provisioning cannot invent the other side's
 * keys, so a paired door whose keyring was not supplied is recorded as a follow-up and the
 * door stays shut until it is set).
 *
 * Re-runs change nothing: an existing provision.json makes the run a drift report (config
 * facts, release, environment names present) instead of an overwrite. If an environment file
 * exists but no record — a failed first run — its values are REUSED, so a half-created
 * instance is never stranded with a second set of secrets.
 *
 * THE HOME INSTANCE IS NEVER A TARGET. Provisioning refuses --apply for the badger-supports
 * config outright: instance #1 exists, it is live, and standing up a copy of it under the
 * same facts would be a way to break it. The guard is in code, not in this comment.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { validateOrgConfig, HOME_INSTANCE_ID } from "./check-org-config.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const NETLIFY_API = "https://api.netlify.com/api/v1";
/* The Google sign-in callback path, as netlify/lib/google-auth.mjs declares it
   (CALLBACK_PATH). Repeated here so this script imports no server module; the provisioning
   suite asserts the two agree, so a moved callback fails a check instead of a sign-in. */
export const GOOGLE_CALLBACK_PATH = "/api/google/callback";
export const redirectUriFor = (cfg) => `https://${cfg.web.memberDomain}${GOOGLE_CALLBACK_PATH}`;

/* The domain guard (Phase 3 security review, H1): a site found by name that already
 * carries a DIFFERENT domain is not this instance's site to take — provisioning never
 * replaces a domain. The same name and no domain, or the same name and this domain, are
 * the only found states an apply may proceed from. */
export function domainGuard(site, host) {
  const existing = String((site && site.custom_domain) || "");
  if (existing && existing !== host) return `the site already carries the domain ${existing}; provisioning never replaces a domain — if this is not the instance's own site, stop`;
  return null;
}

/* ---------------- the environment plan ----------------
 * Every value a new instance needs, and where it comes from. `generated` values are made
 * here; `operator` values are read from this process's environment under a PROVISION_ name,
 * so a secret is never typed on a command line or written into a shell history by this
 * script; `config` values are derived from the organisation config; `door` values belong to
 * a paired door and are required only when the config pairs that door. */
export const ENV_PLAN = [
  { name: "BOOTSTRAP_SECRET", from: "generated", secret: true, note: "the bootstrap door's secret; the operator account is created through it once, on first boot" },
  { name: "MAIL_TRANSPORT_KEY", from: "generated", secret: true, note: "shared with the organisation's own Apps Script mail sender; the sender checks in with it, and that check-in is the setup wizard's mail evidence" },
  { name: "NEWSLETTER_INGEST_KEY", from: "generated", secret: true, note: "the newsletter door's key" },
  { name: "EMAIL_SENDS_KEY", from: "generated", secret: true, note: "the professional-development email door's key" },
  { name: "VOL_BACKUP_KEY", from: "generated", secret: true, note: "the volunteer-backup door's key" },
  { name: "GOOGLE_SIGNIN_REDIRECT_URI", from: "config", note: "the member domain plus the callback path; set only when the organisation has a Google client" },
  { name: "GOOGLE_SIGNIN_CLIENT_ID", from: "operator", secret: true, env: "PROVISION_GOOGLE_CLIENT_ID", note: "the organisation's own Google client; absent means password sign-in only, which the settled model allows" },
  { name: "GOOGLE_SIGNIN_CLIENT_SECRET", from: "operator", secret: true, env: "PROVISION_GOOGLE_CLIENT_SECRET", note: "the organisation's own Google client secret" },
  { name: "TURNSTILE_SITE_KEY", from: "operator", env: "PROVISION_TURNSTILE_SITE_KEY", note: "the organisation's own human-verification site key; absent means no widget is drawn" },
  { name: "TURNSTILE_SECRET_KEY", from: "operator", secret: true, env: "PROVISION_TURNSTILE_SECRET_KEY", note: "the organisation's own human-verification secret key" },
  { name: "WALL_NOTES_URL", from: "operator", env: "PROVISION_WALL_NOTES_URL", note: "the organisation's wall-notes sheet address, when it uses one" },
];
export const DOOR_ENV_PLAN = {
  spill: [
    { name: "SPILL_SERVICE_KEYS", from: "operator", secret: true, env: "PROVISION_SPILL_SERVICE_KEYS" },
    { name: "SPILL_SSO_SECRET", from: "operator", secret: true, env: "PROVISION_SPILL_SSO_SECRET" },
    { name: "SPILL_SSO_CLIENTS", from: "operator", secret: true, env: "PROVISION_SPILL_SSO_CLIENTS" },
  ],
  public: [
    { name: "PUBLIC_SITE_SERVICE_KEYS", from: "operator", secret: true, env: "PROVISION_PUBLIC_SITE_SERVICE_KEYS" },
    { name: "PUBLIC_SSO_SECRET", from: "operator", secret: true, env: "PROVISION_PUBLIC_SSO_SECRET" },
    { name: "PUBLIC_SSO_CLIENTS", from: "operator", secret: true, env: "PROVISION_PUBLIC_SSO_CLIENTS" },
  ],
  formSync: [
    { name: "FORM_SYNC_SERVICE_KEYS", from: "operator", secret: true, env: "PROVISION_FORM_SYNC_SERVICE_KEYS" },
  ],
};

/* ---------------- the content-emptying specification ----------------
 * A fresh instance ships structure, never another organisation's content. Ported from the
 * fork-era starter kit's seed table (archive/starter-kit-20260916/scripts/seed_modules.mjs),
 * whose fork model is superseded but whose list of what an organisation owes is the settled
 * one: for each content module, the data keys a provisioning run empties in the instance's
 * copy, keeping the module's wording and shape. What the organisation then owes is entered
 * in-portal — the legal notices and the safety content through the setup wizard, which keeps
 * the instance closed until they exist. Modules not listed keep their coded content because
 * it is generic (the competencies, the search vocabulary, the design system). */
export const EMPTY_SPEC = {
  "resources.json": ["items", "featured"],
  "compliance.json": ["modules"],
  "legal.json": ["sections", "terms", "access"],
  "ai-policy.json": ["sections", "terms"],
  "spill-ai-policy.json": ["sections", "terms"],
  "contacts.json": ["contacts"],
  "links.json": ["items"],
  "link-registry.json": ["items", "links", "entries"],
  "initiatives.json": ["items"],
  "workshops.json": ["items"],
  "jobaids.json": ["aids"],
  "training.json": ["requirements"],
  "report.json": ["steps", "areas"],
  "help.json": ["sections", "admin"],
  "changelog.json": ["entries", "releases", "items"],
  "registry.json": ["gallery"],
  "phishing.json": ["items", "rounds", "scenarios", "modules"],
  "skills-guide.json": ["items", "sections", "modules", "lessons"],
  "campus-map.json": ["*"],
};

/* Tree-copy exclusions, by basename: version control, other worktrees, installed
 * dependencies (linked instead of copied), local databases and rig output. */
const COPY_EXCLUDES = new Set([".git", "_work", "node_modules", ".local-db", "preview", "public", "_run", ".claude", ".mcp.json", ".github"]);

const genSecret = (bytes) => crypto.randomBytes(bytes).toString("hex");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function parseArgs(argv) {
  const out = { config: null, release: "working-tree", target: null, apply: false, dir: null, siteName: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--release") out.release = String(argv[++i] || "");
    else if (a === "--target") out.target = String(argv[++i] || "");
    else if (a === "--dir") out.dir = String(argv[++i] || "");
    else if (a === "--site-name") out.siteName = String(argv[++i] || "");
    else if (a.startsWith("--")) throw new Error(`unknown flag ${a}`);
    else if (!out.config) out.config = a;
    else throw new Error(`unexpected argument ${a}`);
  }
  return out;
}

function parseEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2];
  }
  return out;
}
function writeEnvFile(file, values) {
  for (const [k, v] of Object.entries(values)) {
    if (/[\r\n]/.test(String(v))) throw new Error(`environment value ${k} contains a newline; an env value is one line, in the file and on the site`);
  }
  const lines = Object.keys(values).sort().map((k) => `${k}=${values[k]}`);
  fs.writeFileSync(file, lines.join("\n") + "\n", { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}

/* The environment an instance runs with: generated values made once (or reused from an
 * existing file), operator values taken from this process's environment, config values
 * derived. Returns the values and the follow-ups a missing input leaves behind. */
export function planEnvValues(cfg, existing = {}, environ = process.env) {
  const values = { ...existing };
  const followUps = [];
  const have = (name) => typeof values[name] === "string" && values[name] !== "";
  for (const row of ENV_PLAN) {
    if (have(row.name)) continue;
    if (row.from === "generated") values[row.name] = genSecret(row.name === "BOOTSTRAP_SECRET" ? 48 : 32);
    else if (row.from === "config") {
      if (environ.PROVISION_GOOGLE_CLIENT_ID || have("GOOGLE_SIGNIN_CLIENT_ID")) values[row.name] = redirectUriFor(cfg);
    } else if (row.from === "operator") {
      const v = environ[row.env];
      if (typeof v === "string" && v !== "") values[row.name] = v;
    }
  }
  if (!have("GOOGLE_SIGNIN_CLIENT_ID") || !have("GOOGLE_SIGNIN_CLIENT_SECRET")) {
    delete values.GOOGLE_SIGNIN_REDIRECT_URI;
    followUps.push("Google sign-in is not configured: no Google client was supplied (PROVISION_GOOGLE_CLIENT_ID / PROVISION_GOOGLE_CLIENT_SECRET). The instance signs in by password, which the settled model allows; add the client later and set the three GOOGLE_SIGNIN_* values to open the Google door.");
  }
  for (const [door, rows] of Object.entries(DOOR_ENV_PLAN)) {
    const paired = !!(cfg.doors && cfg.doors[door] && cfg.doors[door].paired === true);
    if (!paired) continue;
    const missing = [];
    for (const row of rows) {
      if (have(row.name)) continue;
      const v = environ[row.env];
      if (typeof v === "string" && v !== "") values[row.name] = v;
      else missing.push(row.name);
    }
    if (missing.length) followUps.push(`The ${door} door is recorded as paired, but its keyring was not supplied (${missing.join(", ")}). The door stays shut until those values are set on the site.`);
  }
  if (!have("MAIL_TRANSPORT_KEY")) followUps.push("No mail transport key exists, so the mail step of setup cannot be evidenced.");
  else followUps.push("Hand the MAIL_TRANSPORT_KEY value from instance.env to the organisation's Apps Script mail sender setup — the sender checks in with it, and that check-in is what the setup wizard's mail step reads. The value is never printed here.");
  return { values, followUps };
}

/* Empty one module file's data keys, in place. Returns what was emptied. */
export function emptyModuleFile(file, keys) {
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return [];
  const emptied = [];
  const wipe = (k) => {
    if (!(k in doc)) return;
    if (Array.isArray(doc[k])) { if (doc[k].length) emptied.push(k); doc[k] = []; }
    else if (doc[k] && typeof doc[k] === "object") { if (Object.keys(doc[k]).length) emptied.push(k); doc[k] = {}; }
    else if (typeof doc[k] === "string" && doc[k] !== "") { emptied.push(k); doc[k] = ""; }
  };
  if (keys.length === 1 && keys[0] === "*") for (const k of Object.keys(doc)) wipe(k);
  else for (const k of keys) wipe(k);
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  return emptied;
}

/* The boot check, written beside the instance (never inside the repository copy): it boots
 * the copy's real function in-process against a fresh local database and asks the one
 * question a new instance must answer before anything else is believed — does its sign-in
 * surface name its own organisation? The full wizard walk is the standalone suite's job;
 * this is the provisioning run's own evidence that what it made boots. */
const BOOT_CHECK = `
import path from "node:path";
import url from "node:url";
const site = process.argv[2], origin = process.argv[3], operator = process.argv[4];
process.env.BSI_LOCAL_DB = "1";
const { default: handler } = await import(url.pathToFileURL(path.join(site, "netlify", "functions", "api.mjs")).href);
const call = async (payload) => {
  const res = await handler(new Request(origin + "/api", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  }), {});
  const text = await res.text();
  try { return JSON.parse(text); } catch { return null; }
};
const config = await call({ action: "signinConfig", door: "main" });
const stranger = await call({ action: "login", username: "nobody@boot-check.invalid", password: "boot-check" });
const operatorDoor = await call({ action: "login", username: operator, password: "boot-check-wrong" });
const invite = await call({ action: "inviteOpen", token: "boot-check" });
console.log(JSON.stringify({ config, stranger, operatorDoor, invite }));
process.exit(config && config.ok === true ? 0 : 1);
`;

async function prepareLocal(cfg, cfgPath, args, report) {
  const rawDir = path.resolve(args.dir);
  const envFile0 = path.join(rawDir, "instance.env");
  const recordFile0 = path.join(rawDir, "provision.json");

  if (fs.existsSync(recordFile0)) {
    const rec = JSON.parse(fs.readFileSync(recordFile0, "utf8"));
    const nowHash = sha256(fs.readFileSync(cfgPath));
    const envNow = parseEnvFile(envFile0);
    const drift = [];
    if (rec.configSha256 !== nowHash) drift.push("the config file has changed since provisioning");
    if (rec.release !== args.release) drift.push(`the release differs (recorded ${rec.release}, asked ${args.release})`);
    for (const n of rec.envNames || []) if (!(n in envNow)) drift.push(`environment value ${n} is missing from instance.env`);
    console.log(`Already provisioned: ${rec.orgId} at ${rawDir} (release ${rec.release}).`);
    if (drift.length) { console.log("Drift:"); for (const d of drift) console.log(`  - ${d}`); }
    else console.log("No drift: the record, the config and the environment file agree. Nothing was changed.");
    return { done: true, drift };
  }

  /* The REAL path, from here on: the generator decides it is the main module by comparing
   * its own path with the one it was invoked under, and a symlinked folder (a temporary
   * directory on macOS resolves through /private) makes those two paths differ, which
   * silently skips generation and leaves the copied home module in place. Working through
   * the resolved path makes the copy's tools behave exactly as they do in the real tree. */
  fs.mkdirSync(path.join(rawDir, "site"), { recursive: true });
  const dir = fs.realpathSync(rawDir);
  const siteDir = path.join(dir, "site");
  const envFile = path.join(dir, "instance.env");
  const recordFile = path.join(dir, "provision.json");
  fs.cpSync(ROOT, siteDir, {
    recursive: true,
    filter: (src) => !COPY_EXCLUDES.has(path.basename(src)),
  });
  /* Dependencies are linked, not copied — and the link points at the node_modules this
   * tree itself resolves against, found the way Node finds it: this folder first, then
   * each parent. A worktree carries no node_modules of its own and runs on its main
   * checkout's, two levels up; a plain checkout carries its own. Linking only a
   * node_modules sitting in the tree's root would leave a worktree's copy unable to
   * resolve a single package. */
  const nmLink = path.join(siteDir, "node_modules");
  if (!fs.existsSync(nmLink)) {
    let hunt = ROOT, found = null;
    for (;;) {
      const cand = path.join(hunt, "node_modules");
      if (fs.existsSync(cand)) { found = cand; break; }
      const parent = path.dirname(hunt);
      if (parent === hunt) break;
      hunt = parent;
    }
    if (found) fs.symlinkSync(found, nmLink, "dir");
    else report.notes.push("no node_modules was found in this tree or any parent; the copy links none, and its boot check will say so");
  }
  report.steps.push({ name: "copy", ok: true, detail: `the release tree copied to ${siteDir} (dependencies linked, not copied)` });

  const cfgName = path.basename(cfgPath);
  fs.copyFileSync(cfgPath, path.join(siteDir, "org", cfgName));
  const gen = spawnSync("node", [path.join(siteDir, "ops", "gen-org-config.mjs"), `org/${cfgName}`], { cwd: siteDir, encoding: "utf8" });
  if (gen.status !== 0) {
    report.steps.push({ name: "generate", ok: false, detail: `the instance module did not generate: ${String(gen.stderr || gen.stdout || "").trim().slice(0, 400)}` });
    return { done: false, report };
  }
  report.steps.push({ name: "generate", ok: true, detail: `netlify/lib/instance.generated.mjs regenerated in the copy from org/${cfgName}` });

  if (cfg.content && cfg.content.profile === "empty") {
    const emptied = [];
    for (const [mod, keys] of Object.entries(EMPTY_SPEC)) {
      const f = path.join(siteDir, "repo", "modules", mod);
      if (!fs.existsSync(f)) { report.notes.push(`content module ${mod} is not in the tree; nothing to empty`); continue; }
      const did = emptyModuleFile(f, keys);
      emptied.push({ module: mod, keys: did });
    }
    report.emptiedModules = emptied;
    report.steps.push({ name: "content", ok: true, detail: "the content modules were emptied in the copy — structure kept, the organisation's own words owed in-portal" });
  }

  const existing = parseEnvFile(envFile);
  const reused = Object.keys(existing).length > 0;
  const { values, followUps } = planEnvValues(cfg, existing);
  writeEnvFile(envFile, values);
  report.envNames = Object.keys(values).sort();
  report.followUps.push(...followUps);
  report.steps.push({ name: "environment", ok: true, detail: reused
    ? "an existing instance.env was found without a record; its values were reused, never regenerated"
    : `secrets generated and written to ${envFile} (mode 0600, outside the repository copy); values are never printed` });

  const bootFile = path.join(dir, "boot-check.mjs");
  fs.writeFileSync(bootFile, BOOT_CHECK);
  const boot = spawnSync("node", [bootFile, siteDir, `https://${cfg.web.memberDomain}`, cfg.operator.account], {
    cwd: dir,
    encoding: "utf8",
    timeout: 300000,
    env: { PATH: process.env.PATH || "", HOME: process.env.HOME || "", BSI_LOCAL_DB_PATH: path.join(dir, "db"), ...values },
  });
  let answer = null;
  try { answer = JSON.parse(String(boot.stdout || "").trim().split("\n").pop()); } catch { answer = null; }
  const checks = [];
  const cfgAns = answer && answer.config ? answer.config : null;
  checks.push({ name: "boots and answers signinConfig", ok: !!(cfgAns && cfgAns.ok === true), detail: cfgAns ? "" : String(boot.stderr || "").slice(0, 400) });
  if (cfgAns) {
    const want = (cfg.identity && cfg.identity.googleDomains) || [];
    const got = Array.isArray(cfgAns.domains) ? cfgAns.domains : [];
    checks.push({ name: "the sign-in answer names the organisation's own domains", ok: JSON.stringify(got) === JSON.stringify(want), detail: `answered ${JSON.stringify(got)}, config says ${JSON.stringify(want)}` });
    checks.push({ name: "a fresh instance starts closed, and its sign-in answer says so", ok: !!(cfgAns.setup && cfgAns.setup.live === false), detail: `setup answered ${JSON.stringify(cfgAns.setup || null)}` });
  }
  checks.push({ name: "a stranger's sign-in is refused as not open", ok: !!(answer && answer.stranger && answer.stranger.ok === false && answer.stranger.setup === true), detail: answer ? JSON.stringify(answer.stranger || null).slice(0, 160) : "no answer" });
  checks.push({ name: "the operator's own sign-in door is not the closed refusal", ok: !!(answer && answer.operatorDoor && answer.operatorDoor.setup !== true), detail: answer ? JSON.stringify(answer.operatorDoor || null).slice(0, 160) : "no answer" });
  checks.push({ name: "an invitation cannot be opened before go-live", ok: !!(answer && answer.invite && answer.invite.ok === false && answer.invite.setup === true), detail: answer ? JSON.stringify(answer.invite || null).slice(0, 160) : "no answer" });
  report.checks = checks;
  const bootOk = checks.every((c) => c.ok);
  report.steps.push({ name: "boot", ok: bootOk, detail: bootOk ? "the copy booted on its own database and answered as its own organisation" : "the boot check failed; see checks in the record" });
  if (!bootOk) return { done: false, report };

  const record = {
    orgId: cfg.org.id, orgName: cfg.org.name, release: args.release, target: "local",
    provisionedAt: new Date().toISOString(), configFile: cfgName, configSha256: sha256(fs.readFileSync(cfgPath)),
    facts: { memberDomain: cfg.web.memberDomain, operator: cfg.operator.account, timezone: cfg.year && cfg.year.timezone, profile: cfg.content && cfg.content.profile },
    envNames: report.envNames, emptiedModules: report.emptiedModules || [], checks,
    followUps: report.followUps,
  };
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 2) + "\n");
  report.steps.push({ name: "record", ok: true, detail: `the run's record is at ${recordFile}` });
  return { done: true, report, record };
}

function printReport(report) {
  for (const s of report.steps) console.log(`  ${s.ok ? "ok  " : "FAIL"} ${s.name} — ${s.detail}`);
  for (const c of report.checks || []) if (!c.ok) console.log(`  FAIL check: ${c.name}${c.detail ? ` — ${c.detail}` : ""}`);
  for (const n of report.notes) console.log(`  note ${n}`);
  if (report.followUps.length) { console.log("Follow-ups:"); for (const f of report.followUps) console.log(`  - ${f}`); }
}

/* ---------------- the Netlify side ---------------- */

async function netlifyApi(token, method, p, body) {
  const res = await fetch(`${NETLIFY_API}${p}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  if (!res.ok) throw new Error(`Netlify API ${method} ${p} answered ${res.status}: ${text.slice(0, 300)}`);
  return json;
}

async function provisionNetlify(cfg, cfgPath, args, report) {
  const token = process.env.NETLIFY_AUTH_TOKEN || "";
  const siteName = args.siteName || `connect-${cfg.org.id}`;
  const host = cfg.web.memberDomain;
  if (!token) {
    report.steps.push({ name: "netlify", ok: false, detail: "NETLIFY_AUTH_TOKEN is not set, so the live state cannot be read and nothing was changed. Set it and re-run." });
    return { done: false, report };
  }
  const found = await netlifyApi(token, "GET", `/sites?name=${encodeURIComponent(siteName)}`);
  let site = Array.isArray(found) ? found.find((s) => s.name === siteName) : null;

  if (!args.apply) {
    report.steps.push({ name: "netlify", ok: true, detail: site
      ? `site ${siteName} exists (${site.id}); apply would confirm its database, set only the environment values not already present, attach ${host}, and print the deploy command`
      : `site ${siteName} does not exist; apply would create it, confirm its database, set its environment values, attach ${host}, and print the deploy command` });
    return { done: true, report };
  }

  if (!args.dir) {
    report.steps.push({ name: "netlify", ok: false, detail: "--target netlify --apply needs --dir: the instance folder is prepared and boot-checked first, because it is the deploy source" });
    return { done: false, report };
  }
  const dirGuardPath = path.resolve(args.dir);
  if (dirGuardPath === ROOT || dirGuardPath.startsWith(ROOT + path.sep)) {
    report.steps.push({ name: "netlify", ok: false, detail: "the instance folder must be outside this repository" });
    return { done: false, report };
  }
  const local = await prepareLocal(cfg, cfgPath, args, report);
  if (!local.done) return { done: false, report };
  if (local.drift && local.drift.length) {
    report.steps.push({ name: "folder", ok: false, detail: "the instance folder has drifted from its record (see the drift report above); the Netlify path stops here rather than provision a site from a changed folder — settle the folder first, then re-run" });
    return { done: false, report };
  }
  const values = parseEnvFile(path.join(path.resolve(args.dir), "instance.env"));

  if (!site) {
    site = await netlifyApi(token, "POST", "/sites", { name: siteName });
    report.steps.push({ name: "site", ok: true, detail: `site ${siteName} created (${site.id})` });
  } else report.steps.push({ name: "site", ok: true, detail: `site ${siteName} already exists (${site.id}); it was not recreated` });
  const dg = domainGuard(site, host);
  if (dg) { report.steps.push({ name: "domain", ok: false, detail: dg }); return { done: false, report }; }
  const priorRecordFile = path.join(path.resolve(args.dir), "provision.json");
  if (fs.existsSync(priorRecordFile)) {
    const prev = JSON.parse(fs.readFileSync(priorRecordFile, "utf8"));
    if (prev.site && prev.site.id && prev.site.id !== site.id) {
      report.steps.push({ name: "site", ok: false, detail: `the instance folder's record names a different site (${prev.site.id}) than the one found by name (${site.id}); provisioning stops rather than guess which is this instance's` });
      return { done: false, report };
    }
  }
  const accountId = site.account_id || site.account_slug;
  const envList = await netlifyApi(token, "GET", `/accounts/${accountId}/env?site_id=${site.id}`);
  const present = new Map((envList || []).map((e) => [e.key, e]));
  if (!present.has("NETLIFY_DATABASE_URL")) {
    const cli = spawnSync("netlify", ["--version"], { encoding: "utf8" });
    if (cli.status === 0) {
      const init = spawnSync("netlify", ["db", "init", "--site", site.id], { encoding: "utf8", timeout: 300000 });
      if (init.status === 0) report.steps.push({ name: "database", ok: true, detail: "Netlify Database enabled through the CLI (netlify db init)" });
    }
    if (!report.steps.some((s) => s.name === "database")) {
      report.steps.push({ name: "database", ok: false, detail: "Netlify Database is not enabled on this site: run `netlify db init` for it, then re-run provisioning (the re-run reports drift until the database exists). Provisioning never invents a database." });
      return { done: false, report };
    }
  } else report.steps.push({ name: "database", ok: true, detail: "the site already carries NETLIFY_DATABASE_URL" });

  const setNames = [];
  const plannedNames = new Set(report.envNames || []);
  const skippedNames = [];
  for (const [key, value] of Object.entries(values)) {
    if (!plannedNames.has(key)) { skippedNames.push(key); continue; }
    if (present.has(key)) continue;
    await netlifyApi(token, "POST", `/accounts/${accountId}/env?site_id=${site.id}`, { key, scopes: ["builds", "functions", "runtime"], values: [{ context: "all", value }] });
    setNames.push(key);
  }
  report.steps.push({ name: "environment", ok: true, detail: (setNames.length ? `set on the site: ${setNames.join(", ")} (values never printed)` : "every planned value was already present on the site; nothing was overwritten") + (skippedNames.length ? `; not in this instance's plan, left off the site: ${skippedNames.join(", ")}` : "") });

  if (site.custom_domain === host) report.steps.push({ name: "domain", ok: true, detail: `${host} is already attached` });
  else {
    await netlifyApi(token, "PUT", `/sites/${site.id}`, { custom_domain: host });
    report.steps.push({ name: "domain", ok: true, detail: `${host} attached to the site` });
  }
  report.followUps.push(`Point ${host}'s DNS at the site at the registrar — that step belongs to whoever holds the domain, and nothing here can do it.`);
  report.followUps.push(`Deploy is the owner's command, never this script's: cd "${path.join(path.resolve(args.dir), "site")}" && netlify deploy --prod`);
  const recordFile = path.join(path.resolve(args.dir), "provision.json");
  if (fs.existsSync(recordFile)) {
    const rec = JSON.parse(fs.readFileSync(recordFile, "utf8"));
    rec.target = "netlify"; rec.site = { name: siteName, id: site.id };
    fs.writeFileSync(recordFile, JSON.stringify(rec, null, 2) + "\n");
  }
  return { done: true, report };
}

/* ---------------- main ---------------- */

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfgPath = args.config ? path.resolve(args.config) : path.join(ROOT, "org", "badger-supports.json");
  if (!fs.existsSync(cfgPath)) { console.error(`No config at ${cfgPath}.`); process.exit(2); }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  const { p0, notes } = validateOrgConfig(cfg);
  for (const n of notes) console.log(`  note ${n}`);
  if (p0.length) { console.error(`The config does not validate; provisioning stops here:\n${p0.map((m) => `  - ${m}`).join("\n")}`); process.exit(2); }
  console.log(`Provisioning plan for ${cfg.org.name} (${cfg.org.id}) — release ${args.release}, member domain ${cfg.web.memberDomain}, operator ${cfg.operator.account}.`);

  if (args.apply && cfg.org.id === HOME_INSTANCE_ID) {
    console.error("Refused: provisioning never applies against the home instance (badger-supports). Instance #1 exists and is live; a second instance starts from its own config.");
    process.exit(2);
  }

  const report = { steps: [], notes: [], followUps: [], envNames: [], emptiedModules: [], checks: [] };

  if (!args.target) {
    console.log("Plan only (no --target). Steps:");
    console.log(`  1. copy this tree to the instance folder, link its dependencies, generate its module from ${path.basename(cfgPath)}`);
    if (cfg.content && cfg.content.profile === "empty") console.log("  2. empty the content modules in the copy (structure kept; the organisation's words are owed in-portal)");
    console.log("  3. generate its secrets into instance.env beside the copy (mode 0600); take operator-issued values from the environment");
    console.log("  4. boot the copy and require its sign-in answer to name its own domains");
    console.log("  5. (netlify) find or create the site, confirm its database, set only the missing environment values, attach the member domain, print the deploy command");
    console.log("Environment plan:");
    for (const row of ENV_PLAN) console.log(`  ${row.name} — ${row.from}${row.secret ? ", secret" : ""}: ${row.note}`);
    return;
  }
  if (args.target === "local") {
    if (!args.apply) { console.log(`Read-only: --target local without --apply changes nothing. ${args.dir && fs.existsSync(path.join(path.resolve(args.dir), "provision.json")) ? "A provision record exists in that folder; run with --apply to read its drift report." : "No provision record was found to report on."}`); return; }
    if (!args.dir) { console.error("--target local --apply needs --dir <instance-dir>, outside this repository."); process.exit(2); }
    const dir = path.resolve(args.dir);
    if (dir === ROOT || dir.startsWith(ROOT + path.sep)) { console.error("Refused: the instance folder must be outside this repository."); process.exit(2); }
    const r = await prepareLocal(cfg, cfgPath, args, report);
    printReport(report);
    if (!r.done) { console.error("Provisioning stopped; the folder is left as it stands for inspection, and no record was written over it."); process.exit(1); }
    return;
  }
  if (args.target === "netlify") {
    const r = await provisionNetlify(cfg, cfgPath, args, report);
    printReport(report);
    if (!r.done) process.exit(1);
    return;
  }
  console.error(`Unknown --target ${args.target} (local or netlify).`);
  process.exit(2);
}

if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Provisioning failed: ${e && e.message ? e.message : e}`); process.exit(1); });
}
