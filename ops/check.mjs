#!/usr/bin/env node
/* npm run check (and the first step of npm run build).
 *
 *   1. the content registry loads (no duplicate keys, every key on a screen) and its defaults validate, with no space
 *      at either end
 *   2. every t()/md()/statusLabel key literal used in site/assets/js exists in the registry
 *   3. every default email template validates and renders without leftover placeholders, and the logo
 *      the server carries matches the image on the site
 *   4. the default theme passes every contrast pair
 *   5. the action table boots (every action declares auth and a known capability)
 *   6. no obvious secret is committed (private keys, long values assigned to *_SECRET/KEY names)
 *   7. the tutorials are in step with the site (ops/tutorial-gates.mjs): their screens, words and recorded actions
 *      exist, the recording is fictional and answers only reads, and it was made from the portal's current code
 *   8. START-HERE.md, the one current record, stays within its 180 lines
 *   9. the deployable site (ops/artifact.mjs) builds into a scratch folder, and reading it back finds no developer
 *      comment, source map or sourceMappingURL line, file off the allowlist, or reference that leads nowhere
 *  10. the campus configs validate with no P0 finding, and site/shared/campus.generated.mjs matches the config
 *      the build is for (multi-campus Phase 1, W1: ops/check-campus-config.mjs, ops/gen-campus.mjs)
 *  11. migrations added since 28 November 2026 are scanned for dangerous operations
 *      (the strong_migrations list); each one found is reported by name, marked
 *      WAIVED when a waiver covers it — written in the migration itself, or, for a
 *      migration that has already applied, recorded in docs/DECISIONS.md — and as
 *      an open problem when none does (ops/migration-safety.mjs)
 *  12. the feature-switch register (docs/FEATURE-SWITCHES.md) parses, and every switch
 *      in it is owned and inside its removal or review date; a switch that is not is
 *      reported by name (ops/switch-register.mjs). Items 11 and 12 report only —
 *      checks never block (owner ruling, 28 November 2026, 23:50)
 *  11. the publish-safety checks (ops/check-publish-safety.mjs, the owner's ruling of 22 November 2026):
 *      netlify.toml parses with a real TOML parser, and no migration number is used twice — the two
 *      faults Netlify refused deploys over on 21–22 November 2026 (WF-45; the doubled 047–051)
 *  14. the read-state gate's static half (ops/read-state-gate.mjs, 3 December 2026): the shared
 *      read-state piece exists with its three states and exact shared wording, and every surface
 *      that adopted it still draws its failed state; the behavioural half is
 *      test/read-state-gate-browser.test.mjs, run by npm test
 *  12. versioning currency (ops/check-versioning.mjs, the versioning convention of 28 November 2026):
 *      package.json's version, the changelog's newest shipped entry and PUBLISHES.md's newest
 *      publish agree, so a publish that bumps one record and forgets another fails here
 *  13. the split action-row scan (ops/check-button-rows.mjs, the owner's ruling of 3 December 2026:
 *      action buttons that belong to one row sit on one line): two button rows standing as
 *      consecutive siblings, holding buttons and nothing else, are reported by name.
 *      Report only, like items 11 and 12 — checks never block. The rendered half of the
 *      scan is test/button-rows-browser.test.mjs.
 *  14. link treatment (ops/check-link-style.mjs, the owner's ruling of 3 December 2026): an
 *      anchor or button carrying the text-link treatment (.btn-link, which renders as plain
 *      underlined text) is a recorded exception with its reason, or it is reported by name
 *  16. editability, REPORT ONLY (the owner's ruling of 3 December 2026: every user-visible text is
 *      editable through the site's own editor, and the check reports and never blocks a publish or
 *      a landing — what it reports goes to the next builder, who fixes it with immediate effect):
 *      the static shell scan (ops/editable-shells.mjs: each shell's title, meta description,
 *      no-JavaScript paragraph and Safety Exit label, and the manifest, held to the registry's
 *      words), the server-prose scan (ops/editable-prose.mjs: prose literals in netlify/ that are
 *      not read from the registry and not on its allowance list), and the crawl itself
 *      (ops/editable.mjs against a fresh dev copy, its UNOWNED strings reported one by one)
 *  17. the control-row spacing scan (ops/check-spacing.mjs, the spacing audit of 3 December 2026):
 *      for every button row built in site/assets/js/portal/**, whether a margin reaches the gap
 *      below it before the audit's sibling types (a plain div, a .field or fieldset, a ul/ol, a
 *      bare label/strong, another control row), and whether a stylesheet rule zeroes a field's
 *      bottom margin inside a control row with no compensating gap on the row. Reports only,
 *      like items 11 and 12 — its rendered half is the gap probe in the browser suite
 *      (test/spacing-gaps-browser.test.mjs)
 *  18. the clipped-content safeguard scan (ops/check-clipped.mjs, the owner, 4 December 2026,
 *      over a cut-off Next Step column on the Onboarding list): the table box still scrolls
 *      sideways, no rule hard-clips it (overflow: hidden), the line under a stage pill wraps
 *      inside a table and an email address breaks at its joints — and no rule lets a pill
 *      wrap inside a table (the owner, 5 December 2026, over the Onboarding list's readiness
 *      chips standing as tall ovals). Reports only, like items 11 and 12 — its rendered half is
 *      the clipped-content probe in the browser suite
 *      (test/clipped-content-browser.test.mjs), which also plants production-shaped rows on
 *      the Onboarding list, whose seeded rows are too short to stand in for them, and
 *      measures every pill on every screen it walks for the same wrap.
 *
 * Prints each finding and a summary; exits 1 when any finding is an error. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const findings = [];
const err = (area, msg) => findings.push({ level: "error", area, msg });
const warn = (area, msg) => findings.push({ level: "warn", area, msg });

function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", ".local", "brand-source"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// 1
let registry;
try {
  registry = await import("../site/shared/registry.mjs");
  const problems = registry.validateContent(registry.defaults());
  for (const p of problems) err("registry", `${p.key}: ${p.code} ${p.detail}`);
  // No shipped text starts or ends with a space (the editor trims a saved one the same way: netlify/lib/content.mjs › trimText).
  const strays = (v) => typeof v === "string" ? v !== v.trim() : v && typeof v === "object" ? Object.values(v).some(strays) : false;
  for (const f of registry.FIELDS) if (strays(f.default)) err("registry", `${f.key}: a space at the start or end of its default`);
  console.log(`registry: ${registry.FIELDS.length} editable keys on ${registry.SCREENS.length} screens`);
} catch (e) { err("registry", e.message); }

// 2
if (registry) {
  const keys = new Set(registry.FIELDS.map((f) => f.key));
  let used = 0;
  for (const file of walk(path.join(ROOT, "site", "assets", "js"), [".js"])) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/\b(?:t|md|mdInline|value)\(\s*["'`]([a-z][a-zA-Z0-9_.-]+)["'`]/g)) {
      used++;
      if (!keys.has(m[1])) err("copy", `${path.relative(ROOT, file)} uses unknown key ${m[1]}`);
    }
    for (const m of src.matchAll(/data-(?:copy|md|md-inline|placeholder|aria-label|icon|img)="([a-z][a-zA-Z0-9_.-]+)"/g)) if (!keys.has(m[1])) err("copy", `${path.relative(ROOT, file)} uses unknown key ${m[1]}`);
  }
  for (const file of walk(path.join(ROOT, "site"), [".html"])) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/data-(?:copy|md|md-inline|placeholder|aria-label|icon|img)="([a-z][a-zA-Z0-9_.-]+)"/g)) {
      used++;
      if (!keys.has(m[1])) err("copy", `${path.relative(ROOT, file)} uses unknown key ${m[1]}`);
    }
  }
  console.log(`copy: ${used} literal key uses checked`);
}

// 3
try {
  const { TEMPLATES, TEMPLATE_KEYS } = await import("../site/shared/email-templates.mjs");
  const { validateTemplate, renderEmail } = await import("../site/shared/render-email.mjs");
  const { SAMPLE_VARS, SAMPLE_DATA } = await import("../site/shared/sample-data.mjs");
  for (const k of TEMPLATE_KEYS) {
    for (const p of validateTemplate(k, TEMPLATES[k])) err("email", `${k}: ${p.code} ${p.detail}`);
    const out = renderEmail({ templateKey: k, vars: SAMPLE_VARS, data: SAMPLE_DATA });
    const left = `${out.subject} ${out.text} ${out.html}`.match(/\{\{[^}]+\}\}/g);
    if (left) err("email", `${k}: unfilled ${left.join(" ")}`);
    if (/<img[^>]+width="1"/.test(out.html)) err("email", `${k}: looks like a tracking pixel`);
  }
  console.log(`email: ${TEMPLATE_KEYS.length} templates validated and rendered`);
  // The logo the server carries (previews, inline in mail) is the image on the site, byte for byte.
  const { logoModuleText, LOGO_MODULE } = await import("./email-logo.mjs");
  if (!fs.existsSync(LOGO_MODULE) || fs.readFileSync(LOGO_MODULE, "utf8") !== await logoModuleText()) {
    err("email", `${path.relative(ROOT, LOGO_MODULE)} doesn't match the email logo: run npm run email-logo`);
  } else console.log("email: the logo the server carries matches the image");
} catch (e) { err("email", e.message); }

// 4
try {
  const { contrastProblems } = await import("../site/shared/theme.mjs");
  for (const c of contrastProblems({})) err("theme", `${c.surface} ${c.pair} ${c.ratio}:1 < ${c.min}:1`);
  console.log("theme: default contrast checked");
} catch (e) { err("theme", e.message); }

// 5
try {
  process.env.SPILL_ENV = process.env.SPILL_ENV || "test";
  const r = await import("../netlify/lib/router.mjs");
  console.log(`actions: ${Object.keys(r.ACTIONS).length} declared and checked`);
} catch (e) { err("actions", e.message); }

// 6
const SECRET_PATTERNS = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(?:SECRET|_KEY|PASSWORD|TOKEN)[A-Z_]*\s*[:=]\s*["']?[A-Za-z0-9+/_-]{32,}/];
for (const file of walk(ROOT, [".js", ".mjs", ".gs", ".json", ".md", ".toml", ".html", ".sql", ".example"])) {
  if (file.includes(`${path.sep}test${path.sep}`) || file.endsWith("package-lock.json")) continue;
  const src = fs.readFileSync(file, "utf8");
  for (const re of SECRET_PATTERNS) if (re.test(src)) warn("secrets", `${path.relative(ROOT, file)} matches ${re} — confirm it is not a real secret`);
}

// 7
try {
  const { tutorialFindings } = await import("./tutorial-gates.mjs");
  const found = await tutorialFindings();
  for (const f of found) (f.level === "error" ? err : warn)("tutorials", f.msg);
  console.log(`tutorials: checked against the recording (${found.filter((f) => f.level === "error").length} error(s))`);
} catch (e) { err("tutorials", e.message); }

// 8 (the owner's prompt F, 24 October 2026: a 180-line ceiling, in this checker rather than a gate of its own)
const START_HERE_MAX = 180;
try {
  const n = fs.readFileSync(path.join(ROOT, "START-HERE.md"), "utf8").replace(/\n$/, "").split("\n").length;
  if (n > START_HERE_MAX) err("start-here", `START-HERE.md is ${n} lines, over its ${START_HERE_MAX}: move history to a dated file and keep one current path`);
  console.log(`start-here: ${n} of ${START_HERE_MAX} lines`);
} catch (e) { err("start-here", e.message); }

// 9 (X Queue 2, 25 October 2026: the published files carry no internal commentary)
try {
  const { buildArtifact, auditArtifact } = await import("./artifact.mjs");
  const os = await import("node:os");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "spill-check-artifact-"));
  try {
    const built = await buildArtifact(path.join(out, "dist"));
    const leaks = await auditArtifact(path.join(out, "dist"));
    for (const l of leaks) err("artifact", l);
    console.log(`artifact: ${built.files.length} files built and read back, ${built.sourceBytes} → ${built.outputBytes} bytes, ${leaks.length} finding(s)`);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
} catch (e) { err("artifact", e.message); }

// 10
try {
  const { validateCampusConfig, loadCampusConfig } = await import("./check-campus-config.mjs");
  const { renderCampusModule, GENERATED, DEFAULT_CONFIG } = await import("./gen-campus.mjs");
  const campusDir = path.join(ROOT, "campus");
  for (const f of fs.readdirSync(campusDir).filter((x) => x.endsWith(".json") && x !== "campus.config.schema.json").sort()) {
    const { p0 } = validateCampusConfig(loadCampusConfig(path.join(campusDir, f)));
    for (const msg of p0) err("campus", `${f}: ${msg}`);
  }
  const active = process.env.CAMPUS_CONFIG ? path.resolve(process.env.CAMPUS_CONFIG) : DEFAULT_CONFIG;
  const expected = renderCampusModule(loadCampusConfig(active), path.relative(ROOT, active));
  const actual = fs.existsSync(GENERATED) ? fs.readFileSync(GENERATED, "utf8") : "";
  if (actual !== expected) err("campus", "site/shared/campus.generated.mjs does not match the campus config the build is for: run node ops/gen-campus.mjs");
  // The committed netlify.toml is this repository's own deployment (UW–Madison's): its retired-address
  // redirect must match the badger config, whatever campus a given build is for. Another campus's
  // netlify.toml is written at provisioning (Phase 3) from its own config.
  const badgerCfg = loadCampusConfig(DEFAULT_CONFIG);
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  for (const o of badgerCfg.site.retiredOrigins) {
    if (!toml.includes(`from = "${o}/*"`) || !toml.includes(`to = "${badgerCfg.site.origin}/:splat"`))
      err("campus", `netlify.toml's retired-address redirect does not match campus/badger.json (${o} → ${badgerCfg.site.origin})`);
  }
  console.log("campus: configs validated, the generated campus module matches, and netlify.toml matches the badger config");
} catch (e) { err("campus", e.message); }

// 11
try {
  const { tomlFindings, migrationFindings, highestMigrationNumber } = await import("./check-publish-safety.mjs");
  for (const f of tomlFindings(ROOT)) err("publish-safety", f);
  for (const f of migrationFindings(ROOT)) err("publish-safety", f);
  console.log(`publish-safety: netlify.toml parses, and migration numbers are unique (highest ${highestMigrationNumber(ROOT)})`);
} catch (e) { err("publish-safety", e.message); }

// 11
try {
  const { migrationSafetyProblems, migrationSafetyFindings } = await import("./migration-safety.mjs");
  const found = migrationSafetyProblems();
  for (const p of found) warn("migrations", p);
  const { findings, recordProblems } = migrationSafetyFindings();
  const waivedCount = findings.filter((f) => f.waived).length;
  console.log(`migrations: migrations added since the 28 November 2026 baseline scanned, ${findings.length} dangerous operation(s) found — ${waivedCount} waived, ${findings.length - waivedCount} open, ${recordProblems.length} record problem(s)`);
} catch (e) { err("migrations", e.message); }

// 12
try {
  const { switchRegisterProblems } = await import("./switch-register.mjs");
  const found = switchRegisterProblems();
  for (const p of found) warn("switches", p);
  console.log(`switches: the register in docs/FEATURE-SWITCHES.md read, ${found.length} problem(s)`);
} catch (e) { err("switches", e.message); }

// 13 (assembly 2026-11-29: renumbered from the versioning branch's 12, which the practices set also took)
try {
  const { versioningFindings } = await import("./check-versioning.mjs");
  for (const f of versioningFindings(ROOT)) err("versioning", f);
  console.log("versioning: package.json, the changelog's newest entry and PUBLISHES.md agree");
} catch (e) { err("versioning", e.message); }

// 14 (the read-state gate, 3 December 2026: see ops/read-state-gate.mjs)
try {
  const { readStateGateFindings, READ_STATE_SURFACES } = await import("./read-state-gate.mjs");
  const found = readStateGateFindings(ROOT);
  for (const f of found) err("read-state", f);
  console.log(`read-state: the shared piece and ${READ_STATE_SURFACES.length} adopted surface(s) checked against the gate (${found.length} finding(s))`);
} catch (e) { err("read-state", e.message); }

// 15
try {
  const { buttonRowFindings } = await import("./check-button-rows.mjs");
  const found = buttonRowFindings(ROOT);
  for (const p of found) warn("button-rows", p);
  console.log(`button-rows: action rows scanned, ${found.length} stacked pair(s) whose buttons belong on one line`);
} catch (e) { err("button-rows", e.message); }
// 16 — editability, report only (see the header): every finding here is a warning, and a step
// that cannot run warns once instead of failing — checks never block (owner ruling, 28 November
// 2026, and the editability ruling of 3 December 2026).
try {
  const { shellFindings } = await import("./editable-shells.mjs");
  const shells = await shellFindings(ROOT);
  for (const f of shells) warn("editable-shells", f);
  console.log(`editable-shells: ${shells.length} shell word(s) differ from the editable texts`);
} catch (e) { warn("editable-shells", `the shell scan did not run: ${e.message}`); }
try {
  const { proseFindings } = await import("./editable-prose.mjs");
  const prose = proseFindings(ROOT);
  for (const f of prose) warn("editable-prose", f);
  console.log(`editable-prose: ${prose.length} prose literal(s) in server code outside the registry`);
} catch (e) { warn("editable-prose", `the server-prose scan did not run: ${e.message}`); }
try {
  const { spawn } = await import("node:child_process");
  const net = await import("node:net");
  const freePort = () => new Promise((ok) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); });
  });
  const port = await freePort();
  const fakePort = await freePort();
  const NODE = process.execPath;
  const HERE = path.dirname(url.fileURLToPath(import.meta.url));
  const rig = spawn(NODE, [path.join(HERE, "dev-server.mjs"), "--fresh"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), FAKE_INTRANET_PORT: String(fakePort) },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let rigErr = "";
  rig.stderr.on("data", (d) => { rigErr += d; });
  try {
    const deadline = Date.now() + 90000;
    let up = false;
    while (Date.now() < deadline && !up) {
      if (rig.exitCode !== null) throw new Error(`the dev copy stopped: ${rigErr.slice(-300)}`);
      try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.status) up = true; } catch { /* not up yet */ }
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error("the dev copy did not answer within 90 seconds");
    const out = await new Promise((resolve) => {
      const child = spawn(NODE, [path.join(HERE, "editable.mjs")], {
        cwd: ROOT,
        /* The dev copy's own origin is localhost (ops/dev-server.mjs sets SPILL_SITE_ORIGIN so):
         * the crawl must visit it by that name, or the server refuses its form posts as
         * cross-site and the home screen's later states are never reached. */
        env: { ...process.env, SPILL_BASE: `http://localhost:${port}`, FAKE_INTRANET_PORT: String(fakePort) },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let buf = "";
      child.stdout.on("data", (d) => { buf += d; });
      child.stderr.on("data", (d) => { buf += d; });
      const killer = setTimeout(() => child.kill(), 45 * 60 * 1000);   // the full sweep walks every screen; on a busy machine it needs the room
      child.on("close", () => { clearTimeout(killer); resolve(buf); });
      child.on("error", () => { clearTimeout(killer); resolve(buf); });
    });
    let page = "";
    let unowned = 0;
    for (const line of out.split("\n")) {
      const m = /^\s*UNOWNED\s+(.*)$/.exec(line);
      if (m) { unowned++; warn("editability", `${page}: ${m[1]}`); }
      else if (line.trim() && !line.startsWith(" ") && !/^editable:/.test(line)) page = line.trim();
    }
    const summary = /editable: (\d+) unowned/.exec(out);
    if (!summary) {
      const tail = out.trim().split("\n").slice(-4).join(" | ").slice(0, 400);
      warn("editability", `the crawl did not report its summary line, so this run's count is not a clean bill; its last lines: ${tail}`);
    }
    console.log(`editability: the crawl reported ${unowned} unowned string(s)`);
  } finally { rig.kill(); }
} catch (e) { warn("editability", `the crawl did not run: ${e.message}`); }
// 17
try {
  const { spacingFindings } = await import("./check-spacing.mjs");
  const found = spacingFindings(ROOT);
  for (const p of found) warn("spacing", p);
  console.log(`spacing: control-row gaps scanned, ${found.length} finding(s)`);
} catch (e) { err("spacing", e.message); }

// 18 — clipped content, report only (see the header): the table safeguards the 4 December
// 2026 fix stands on, reported by name when one goes missing.
try {
  const { clippedFindings } = await import("./check-clipped.mjs");
  const found = clippedFindings(ROOT);
  for (const p of found) warn("clipped", p);
  console.log(`clipped: table safeguards scanned, ${found.length} finding(s)`);
} catch (e) { err("clipped", e.message); }

// 19 (the link-treatment scan, from the similar-fixes branch where it stood as 14;
// renumbered at assembly so both lists survive)
try {
  const { linkStyleFindings } = await import("./check-link-style.mjs");
  const found = linkStyleFindings(ROOT);
  for (const f of found) err("link-style", f);
  console.log(`link-style: anchors and buttons with the text-link treatment checked against the recorded exceptions, ${found.length} unrecorded`);
} catch (e) { err("link-style", e.message); }

for (const f of findings) console.log(`${f.level === "error" ? "ERROR" : "warn "} [${f.area}] ${f.msg}`);
const errors = findings.filter((f) => f.level === "error").length;
console.log(`check: ${errors} error(s), ${findings.length - errors} warning(s)`);
process.exit(errors ? 1 : 0);
