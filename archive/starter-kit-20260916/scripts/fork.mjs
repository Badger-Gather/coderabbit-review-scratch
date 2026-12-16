#!/usr/bin/env node
/* fork.mjs — copy this system into a new tree carrying another organisation's name.
 *
 * WHAT IT DOES AND WHAT IT REFUSES TO DO. It performs the rewrites that are provably
 * mechanical: the constants that name the organisation, the unit taxonomy in the three
 * files a gate already checks for agreement, the storage prefix, the redirect hosts, and
 * the asset files that are pictures of one organisation. Everything else it REPORTS.
 *
 * Every rewrite is anchored on a string and must match EXACTLY ONCE. Zero matches or two
 * matches stops the run. Anchoring on a line number is how every stale anchor in this
 * repo's history got stale, and a rewrite that silently hits the wrong line is worse than
 * one that does not run.
 *
 * It never writes inside the source tree. It never runs git. It never deploys.
 *
 * Usage:
 *   node starter-kit/scripts/fork.mjs --config <org.config.json> --out <new-tree-dir> [--force]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync,
         statSync } from "fs";
import { join, dirname, relative, sep } from "path";
import { execFileSync } from "child_process";

/* ---------------------------------------------------------------- arguments */
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i === -1 ? null : argv[i + 1]; };
const CONFIG = flag("--config") || "starter-kit/org.config.json";
const OUT = flag("--out");
const FORCE = argv.includes("--force");
const SRC = process.cwd();

const stop = (msg) => { console.log(`\nREFUSED  ${msg}`); process.exit(1); };
const say = [];
const owed = [];

if (!OUT) stop("no --out given. fork.mjs writes a NEW tree; it never edits this one.");
if (existsSync(OUT) && readdirSync(OUT).length && !FORCE)
  stop(`${OUT} exists and is not empty. Pass --force only if you meant to overwrite it.`);

/* ---------------------------------------------------------------- the config */
let cfg;
try { cfg = JSON.parse(readFileSync(CONFIG, "utf8")); }
catch (e) { stop(`${CONFIG} is not readable JSON: ${e.message}`); }
if (cfg._reference === true)
  stop(`${CONFIG} is the worked example, not a fork's config. Copy org.config.json, fill ` +
       `it in, and point --config at that.`);

console.log("checking the config first\n");
let check = "";
try {
  check = execFileSync("node", [join(SRC, "starter-kit/scripts/check_config.mjs"), CONFIG],
                       { encoding: "utf8" });
} catch (e) { stop(`check_config.mjs would not run: ${e.message}`); }
console.log(check);
if (/^P0 /m.test(check)) stop("check_config.mjs found a P0. Fix the config and run again.");

const slug   = cfg.org.slug;
const prefix = cfg.identity.storagePrefix || slug + "_";
const units  = cfg.taxonomy.units;
const placeOn = cfg.place && cfg.place.enabled === true;

/* ---------------------------------------------------------------- 1. copy */
/* Only the shipped system travels. Working material — audits, design sources, previews,
   seasonal experiments, the container/laptop transfer folders — stays behind, because a
   fork that inherits another organisation's audit trail inherits its confusion. */
const CARRY = ["repo", "netlify", "ops", "gates", "tools", "docs", ".githooks", "starter-kit"];
const CARRY_FILES = ["netlify.toml", "package.json", "package-lock.json", "CLAUDE.md",
                     "README.md", "QUEUE.md", ".gitignore"];
const SKIP_PATHS = new Set([
  "docs/sources", "docs/audit", "docs/history", "docs/directorates",
  "docs/signin-rebuild", "docs/competencies-2026",
  "repo/scripts/__pycache__", "tools/__pycache__",
  /* NOT COPIED, RATHER THAN COPIED AND THEN DELETED. repo/assets/img/photos holds
     photographs of real people. Copying them into another organisation's repository and
     removing them afterwards puts real faces in that repository's git history from its
     first commit, which is rule 4 of CLAUDE.md — no real member data in repo/, ever — and
     it is not undone by deleting the file. So they never travel.
     repo/assets/img top level and repo/assets/email are marks and banners: one
     organisation's identity, and nothing a fork may ship under its own name. */
  "repo/assets/img/photos", "repo/assets/email",
]);
/* Top-level files under repo/assets/img are handled by name: the organisation's marks and
   the landmark drawings go, the folders beneath (skills/) travel whole. */
const SKIP_IMG_TOP = true;
const SKIP_NAME = new Set([".DS_Store"]);

let copied = 0;
const notCarried = [];
const copyDir = (relDir) => {
  const from = join(SRC, relDir);
  if (!existsSync(from)) return;
  for (const e of readdirSync(from, { withFileTypes: true })) {
    const r = `${relDir}/${e.name}`;
    if (SKIP_NAME.has(e.name) || SKIP_PATHS.has(r)) continue;
    if (e.isDirectory()) copyDir(r);
    else if (e.isFile()) {
      if (SKIP_IMG_TOP && relDir === "repo/assets/img") { notCarried.push(r); continue; }
      const dst = join(OUT, r);
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(join(SRC, r), dst);
      copied++;
    }
  }
};
mkdirSync(OUT, { recursive: true });
for (const d of CARRY) copyDir(d);
for (const f of CARRY_FILES) {
  if (existsSync(join(SRC, f))) { copyFileSync(join(SRC, f), join(OUT, f)); copied++; }
}
say.push(`copied ${copied} file(s) into ${OUT}`);

/* ------------------------------------------------- 2. anchored rewrites */
const edits = [];
const rewrite = (relPath, anchor, replacement, why) => {
  const p = join(OUT, relPath);
  if (!existsSync(p)) stop(`${relPath} is not in the copied tree — cannot rewrite ${why}`);
  const body = readFileSync(p, "utf8");
  const parts = body.split(anchor);
  if (parts.length === 1) stop(`anchor not found in ${relPath}: ${JSON.stringify(anchor.slice(0, 60))}\n` +
    `         The source has changed since this script was written. Re-read the file and ` +
    `update the anchor rather than loosening it.`);
  if (parts.length > 2) stop(`anchor matches ${parts.length - 1} times in ${relPath}: ` +
    `${JSON.stringify(anchor.slice(0, 60))}\n         A rewrite that cannot tell which one ` +
    `it means does not run.`);
  writeFileSync(p, parts.join(replacement));
  edits.push(`${relPath}  ${why}`);
};

const q = (s) => JSON.stringify(s);
const unitIds = units.map((u) => u.id);
const unitTitles = units.map((u) => u.title);

rewrite("repo/assets/js/config.js", `ORG_NAME: "Badger Supports"`,
        `ORG_NAME: ${q(cfg.org.name)}`, "the organisation's name");
rewrite("repo/assets/js/config.js", `DOMAIN: "home.badgersupports.org"`,
        `DOMAIN: ${q(cfg.web.memberDomain)}`, "the member domain");

/* THE SIGN-IN COUNTRY GATE, BOTH HALVES.
   The shipped code hardcodes "US" and refuses anything else, and it does it in two places:
   netlify/lib/auth.mjs for the server and MOCK_SIGNIN_COUNTRY in app.js for the Mock. Rule 2
   of CLAUDE.md — every backend change lands in both halves — so both are rewritten here.

   The DECLARATION alone is not enough. The test beside it is `country !== SIGNIN_COUNTRY`,
   so setting the constant to null makes every country unequal to it and refuses EVERYONE.
   Rewriting one and not the other locks a new organisation out of its own site, and the
   symptom is a sign-in that fails with no message, because geoGate's refusal is silent by
   design. So the test is rewritten too, into one that accepts all three shapes: null for
   no restriction, an array for a set, a string for a single country. */
const countries = cfg.identity.signinCountries || [];
const countryValue = countries.length === 0 ? "null"
                   : countries.length === 1 ? q(countries[0])
                   : q(countries);
const GATE = (name) =>
  `!!country && ${name} !== null && (Array.isArray(${name}) ? !${name}.includes(country) : country !== ${name})`;

rewrite("netlify/lib/auth.mjs", `export const SIGNIN_COUNTRY = "US";`,
        `export const SIGNIN_COUNTRY = ${countryValue};` +
        `  /* null = every country allowed · an array = the allowed set · a string = one country */`,
        "the sign-in country restriction (server)");
rewrite("netlify/lib/auth.mjs", `refused: !!country && country !== SIGNIN_COUNTRY,`,
        `refused: ${GATE("SIGNIN_COUNTRY")},`,
        "the sign-in country test (server)");
rewrite("repo/assets/js/app.js", `var MOCK_SIGNIN_COUNTRY = "US";`,
        `var MOCK_SIGNIN_COUNTRY = ${countryValue};`,
        "the sign-in country restriction (Mock)");
rewrite("repo/assets/js/app.js", `refused: !!country && country !== MOCK_SIGNIN_COUNTRY,`,
        `refused: ${GATE("MOCK_SIGNIN_COUNTRY")},`,
        "the sign-in country test (Mock)");
if (countries.length === 0) {
  owed.push(`netlify/lib/auth.mjs — the country gate is OFF (identity.signinCountries was ` +
    `empty). Anyone anywhere may sign in with a valid password. That is a policy choice, ` +
    `not a default: the original refused every sign-in resolved outside one country.`);
}

/* THE YEAR BOUNDARY, BOTH HALVES. Wired into the code on 16 September 2026, so these fields
   are now read rather than merely declared. One constant per half; everything else calls
   through it. The two must agree — the year is part of the progress key, so a disagreement
   files a member's work under a year the other half cannot read. */
{
  const bm = cfg.year.boundaryMonth, bd = cfg.year.boundaryDay;
  rewrite("netlify/lib/store.mjs", "export const YEAR_BOUNDARY = { month: 7, day: 1 };",
    `export const YEAR_BOUNDARY = { month: ${bm}, day: ${bd} };`,
    "the year boundary (server)");
  rewrite("repo/assets/js/app.js", "var YEAR_BOUNDARY_MONTH = 7, YEAR_BOUNDARY_DAY = 1;",
    `var YEAR_BOUNDARY_MONTH = ${bm}, YEAR_BOUNDARY_DAY = ${bd};`,
    "the year boundary (Mock)");

  /* The zone has ONE home per half: TZ in netlify/lib/evtime.mjs and SITE_TZ in app.js. */
  const tz = cfg.year.timezone;
  if (tz && tz !== "America/Chicago") {
    rewrite("netlify/lib/evtime.mjs", '"America/Chicago"', q(tz), "the time zone (server)");
    rewrite("repo/assets/js/app.js", 'var SITE_TZ = "America/Chicago";',
      `var SITE_TZ = ${q(tz)};`, "the time zone (Mock)");
    owed.push(`the time zone moved to ${tz}. ops/p3_yearsetup.mjs asserts the two halves agree ` +
      `using cases written for the old zone — its CASES table names instants in the previous ` +
      `zone and will fail until it is rewritten for yours.`);
  }
}

/* The unit taxonomy: three files, and gates/drift.mjs already checks they agree. */
const storeSrc = readFileSync(join(SRC, "netlify/lib/store.mjs"), "utf8");
const oldAreas = storeSrc.slice(storeSrc.indexOf("export const AREAS = ["),
                                storeSrc.indexOf("];", storeSrc.indexOf("export const AREAS = [")) + 2);
const newAreas = "export const AREAS = [\n" +
  units.map((u) => `  { id: ${q(u.id)}, title: ${q(u.title)} },`).join("\n") + "\n];";
rewrite("netlify/lib/store.mjs", oldAreas, newAreas, `the ${units.length}-unit taxonomy`);

rewrite("repo/assets/js/app.js",
        `var AREA_IDS = ["engagement", "programs", "wellness", "business", "spill", "executive"];`,
        `var AREA_IDS = ${q(unitIds).replace(/","/g, '", "')};`, "the Mock's unit ids");
rewrite("repo/assets/js/app.js",
        `var AREA_TITLES = ["Engagement", "Programs", "Wellness & Support", "Business Development", "Badger SPILL", "Executive"];`,
        `var AREA_TITLES = ${q(unitTitles).replace(/","/g, '", "')};`, "the Mock's unit titles");

/* THE FOURTH COPY OF THE TAXONOMY, and the reason this script does not trust its own
   documentation. netlify/lib/store.mjs's comment says AREA_TITLE_LIST is what writes "the
   Directorate column's own help in netlify/lib/fields.mjs". It is not: fields.mjs imports
   only spillRoleFromWord and spells the list out by hand. Found by running gates/drift.mjs
   against a real fork on 16 September 2026, which failed with `missing from takes:
   ["Outreach"]` — the roster upload assigns a unit only on an exact match, so the sentence
   somebody copies out of the template was naming units that no longer existed. */
{
  const noun = (cfg.taxonomy.unitNoun || "Directorate").trim();
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
  const list = unitTitles.length === 1 ? unitTitles[0]
             : unitTitles.slice(0, -1).join(", ") + ", or " + unitTitles[unitTitles.length - 1];
  rewrite("netlify/lib/fields.mjs",
    `takes: "Engagement, Programs, Wellness & Support, Business Development, Badger SPILL, or Executive. An exact match assigns them to that directorate; anything else is stored as a label only." }`,
    `takes: "${list}. An exact match assigns them to that ${noun.toLowerCase()}; anything else is stored as a label only." }`,
    "the roster template's unit help (gates/drift.mjs checks this one)");
  rewrite("netlify/lib/fields.mjs", `label: "Directorate"`, `label: ${q(Noun)}`,
    "the roster column heading");
  const mail = (cfg.identity.emailDomains || [])[0];
  rewrite("netlify/lib/fields.mjs",
    `takes: "Their wisc.edu address. This is the account, so it cannot be blank." }`,
    `takes: "Their ${mail ? mail + " " : ""}email address. This is the account, so it cannot be blank." }`,
    "the roster template's email help");
}

{ /* registry.json is the reference set gates/drift.mjs measures the other two against. */
  const p = join(OUT, "repo/modules/registry.json");
  const doc = JSON.parse(readFileSync(p, "utf8"));
  const old = Object.fromEntries((doc.areas || []).map((a) => [a.id, a]));
  doc.areas = units.map((u) => ({
    id: u.id, title: u.title,
    blurb: u.blurb || "", photo: "", photoAlt: "", intro: u.intro || "",
    icon: (old[u.id] || {}).icon || "", accent: u.accent || "",
  }));
  writeFileSync(p, JSON.stringify(doc, null, 2) + "\n");
  edits.push(`repo/modules/registry.json  the unit taxonomy (reference set for gates/drift.mjs)`);
  owed.push(`repo/modules/registry.json — every unit now has an empty blurb, intro, photo ` +
    `and accent colour. The unit pages render, and say nothing.`);
}

/* The browser storage prefix. A rename here is a migration for an existing site and a
   free choice for a new one, which is why it happens at fork time and never after. */
{
  let n = 0, files = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "__pycache__") walk(p); }
      else if (/\.(js|mjs|py|json|md)$/.test(e.name)) {
        const b = readFileSync(p, "utf8");
        if (!b.includes("bsi_")) continue;
        const c = b.split("bsi_").length - 1;
        writeFileSync(p, b.split("bsi_").join(prefix)); n += c; files++;
      }
    }
  };
  for (const d of ["repo", "netlify", "ops", "gates"]) {
    const p = join(OUT, d); if (existsSync(p)) walk(p);
  }
  say.push(`storage prefix bsi_ -> ${prefix} in ${n} place(s) across ${files} file(s)`);
}

/* netlify.toml: the redirect hosts and the content-security-policy image sources. */
{
  const p = join(OUT, "netlify.toml");
  let b = readFileSync(p, "utf8");
  const from = cfg.web.redirectFrom || [];
  const home = cfg.web.memberDomain, pub = cfg.web.publicDomain || home;
  b = b.split("intranet.badgersupports.org").join(from[0] || `old.${pub}`);
  b = b.split("home.badgersupports.org").join(home);
  b = b.split("https://badgersupports.org https://*.badgersupports.org https://supportbadgers.org https://*.supportbadgers.org")
       .join(`https://${pub} https://*.${pub}`);
  b = b.split("www.badgersupports.org").join(`www.${pub}`);
  writeFileSync(p, b);
  edits.push(`netlify.toml  redirect hosts and the image sources in the content-security-policy`);
  if (!from.length) owed.push(`netlify.toml — web.redirectFrom was empty, so the two 301 ` +
    `rules now point at a placeholder host. Delete them or name a real old address.`);
}

/* ------------------------------------------------- 3. the content modules */
console.log("\nemptying the content modules\n");
const seeded = execFileSync("node",
  [join(SRC, "starter-kit/scripts/seed_modules.mjs"), OUT, ...(placeOn ? [] : ["--place-off"])],
  { encoding: "utf8" });
console.log(seeded.split("\nWHAT EACH ONE NOW OWES")[0]);
owed.push(`repo/modules/ — every emptied file carries a "_seeded" key naming what it owes. ` +
  `Run: grep -l '"_seeded"' repo/modules/*.json`);

/* A MODULE WITH NO CONTENT IS REMOVED, NOT EMPTIED.
   This system refuses to ship an empty gated module, on purpose, and it says why:
   derive-builtin-modules.mjs throws "a guard derived from an empty list is an allow", and
   derive-builtin-lists.mjs throws "an empty shipped list makes every saved row look new".
   Both are right, and both mean a fork cannot simply blank a file and carry on. So the four
   finishable modules come OUT of the registry — the page stops existing rather than existing
   and promising nothing, which is rule 8 of CLAUDE.md — and the three derived lists are
   seeded with one row each that is TRUE of the new organisation.
   Found by running the real derive scripts against a real fork, 16 September 2026. */
{
  const regP = join(OUT, "repo/modules/registry.json");
  const reg = JSON.parse(readFileSync(regP, "utf8"));
  const FINISHABLE = new Set(["track", "skills"]);
  const dropped = [];
  reg.modules = (reg.modules || []).filter((m) => {
    const finishable = FINISHABLE.has(m.type) && m.data;
    const noCatalogue = m.id === "workshops";
    if (finishable || noCatalogue) { dropped.push(`${m.id} (${m.type})`); return false; }
    return true;
  });
  writeFileSync(regP, JSON.stringify(reg, null, 2) + "\n");
  edits.push(`repo/modules/registry.json  removed ${dropped.length} module(s) with no content`);
  owed.push(`repo/modules/registry.json — ${dropped.join(", ")} were removed from the module ` +
    `list because the build refuses a gated module with no items. Their data files are still ` +
    `in repo/modules/ with their shape intact: fill one, then add its row back to the registry.`);

  /* One true row each, so the three derived lists have something real to key against. */
  const pub = cfg.web.publicDomain || cfg.web.memberDomain;
  const lrP = join(OUT, "repo/modules/link-registry.json");
  const lr = JSON.parse(readFileSync(lrP, "utf8"));
  lr.entries = [{ id: "public-site", label: `${cfg.org.name} website`, short: pub,
                  url: `https://${pub}`, owner: unitIds[0],
                  lastChecked: new Date().toISOString().slice(0, 10) }];
  writeFileSync(lrP, JSON.stringify(lr, null, 2) + "\n");

  const cP = join(OUT, "repo/modules/contacts.json");
  const c = JSON.parse(readFileSync(cP, "utf8"));
  const approver = cfg.governance.approvesSpendAndDeploys || "the person who runs this site";
  c.contacts = [{ id: "c1", need: "Report a Concern or Mistake",
                  area: unitIds[unitIds.length - 1], match: [approver.toLowerCase()],
                  url: "", urlLabel: "", tone: "urgent", role: approver, kind: "role" }];
  writeFileSync(cP, JSON.stringify(c, null, 2) + "\n");
  edits.push(`repo/modules/link-registry.json + contacts.json  one true row each`);
  owed.push(`repo/modules/contacts.json — one row exists and it has no URL. The "Report a ` +
    `Concern" route is a safety path; an empty one is a gap, not a blank field.`);

  /* THE GATED LIST IS A SIXTH AND SEVENTH COPY OF THE SAME FACT, and build_public.mjs
     refuses to run when either disagrees with the registry: "gated module X is named in no
     registry entry — it would gate nothing". So the list is recomputed from what SURVIVED
     the prune rather than edited by hand, which is the only version of this that stays true
     when the prune changes. Found by running ops/build_public.mjs on a real fork. */
  {
    const alive = new Set(reg.modules.map((m) => m.id));
    const kept = ["compliance", "skills-guide", "competencies", "ai-policy", "spill-ai-policy", "phishing"]
                   .filter((id) => alive.has(id));
    rewrite("ops/publish.mjs",
      `export const GATED_MODULES = ["compliance", "skills-guide", "competencies", "ai-policy", "spill-ai-policy", "phishing"];`,
      `export const GATED_MODULES = ${JSON.stringify(kept).replace(/","/g, '", "')};`,
      "the gated module list (build half)");
    rewrite("repo/assets/js/app.js",
      `var GATED_MODULE = { compliance: 1, "skills-guide": 1, competencies: 1, "ai-policy": 1, "spill-ai-policy": 1, phishing: 1 };`,
      `var GATED_MODULE = { ${kept.map((k) => `${JSON.stringify(k)}: 1`).join(", ")} };`,
      "the gated module list (browser half)");
    owed.push(`the gated module list is now [${kept.join(", ") || "empty"}]. Adding a module ` +
      `back to repo/modules/registry.json means adding its id to BOTH ops/publish.mjs ` +
      `GATED_MODULES and repo/assets/js/app.js GATED_MODULE, or the build refuses to run.`);
  }

  /* workshops has no truthful seed, so its source comes out of the derivation entirely. */
  rewrite("netlify/lib/derive-builtin-lists.mjs",
    `  workshops: { file: "modules/workshops.json",     key: "items" },\n`, "",
    "removed the workshops list source (this fork has no workshop catalogue)");
  owed.push(`netlify/lib/derive-builtin-lists.mjs — the workshops source was removed. Put the ` +
    `line back, and the registry row with it, when you have a catalogue to ship.`);
}

/* THE SERVER'S FROZEN COPIES. netlify/lib/builtin-*.mjs are generated from
   repo/modules/*.json at build time, so emptying the modules without re-deriving leaves the
   server enforcing the PREVIOUS organisation's rules while the site shows none. Measured on
   the first real fork: gates/drift.mjs reported builtin-notice.mjs drifted from legal.json
   the moment the modules were emptied. The derive scripts need node_modules, which a fresh
   fork does not have, so this is attempted and reported rather than assumed. */
for (const script of ["netlify/lib/derive-builtin-modules.mjs", "netlify/lib/derive-builtin-lists.mjs"]) {
  if (!existsSync(join(OUT, script))) continue;
  try {
    execFileSync("node", [script], { cwd: OUT, encoding: "utf8", stdio: "pipe" });
    say.push(`re-derived from ${script}`);
  } catch (e) {
    owed.push(`${script} would not run here (${String(e.message).split("\n")[0].slice(0, 60)}). ` +
      `Run \`npm install\` in the fork, then both derive scripts, then \`npm run build\`. ` +
      `Until then netlify/lib/builtin-*.mjs still holds the previous organisation's content ` +
      `and the server will enforce it.`);
  }
}

/* ------------------------------------------------- 4. pictures of one organisation */
/* Nothing is deleted here. The files above were never copied; this step only writes down
   which ones are missing, because every one of them is still referenced BY NAME in the code
   and the site renders with broken images until each is replaced or its reference removed. */
{
  for (const d of ["repo/assets/img/photos", "repo/assets/email"]) {
    const from = join(SRC, d);
    if (!existsSync(from)) continue;
    for (const f of readdirSync(from)) {
      if (f === ".DS_Store" || statSync(join(from, f)).isDirectory()) continue;
      notCarried.push(`${d}/${f}`);
    }
  }
  mkdirSync(join(OUT, "repo/assets"), { recursive: true });
  writeFileSync(join(OUT, "repo/assets/ASSETS-OWED.md"),
    `# Pictures this fork still owes\n\n` +
    `${notCarried.length} image file(s) belonging to the organisation this tree was forked ` +
    `from were NOT carried across. Photographs of real people never travel to another ` +
    `organisation's repository; marks and banners are one organisation's identity.\n\n` +
    `Every one is still referenced by name somewhere in the code, so the site renders with ` +
    `broken images until each is replaced by a file of the same name or the reference is ` +
    `removed.\n\n` +
    `Find the references: \`grep -rn "<filename>" repo/\`\n\n` +
    notCarried.sort().map((g) => `- ${g}`).join("\n") + "\n");
  say.push(`${notCarried.length} image file(s) were not carried across; ` +
           `repo/assets/ASSETS-OWED.md lists every one`);
  owed.push(`repo/assets/ — ${notCarried.length} images are absent and still referenced by ` +
    `name. ASSETS-OWED.md has the list; the site shows broken images until they are replaced.`);
}

/* THE GATE THAT CATCHES REAL PERSONAL DATA KEEPS ITS LOGIC AND LOSES ITS DATA.
   gates/portready.mjs allowlists addresses from gates/portready-declared.json. Every entry in
   the original is the previous organisation's, so the fork gets an EMPTY declaration with the
   shape intact — which means the gate fires on every address in the tree until somebody
   declares them. That is the intended direction: this gate's job is catching real personal
   data in a repository that goes public once pushed, and a fork that inherits somebody else's
   allowlist is a fork whose gate is lying to it. */
{
  const p = join(OUT, "gates/portready-declared.json");
  if (existsSync(p)) {
    const doc = JSON.parse(readFileSync(p, "utf8"));
    const was = (doc.groups || []).reduce((n, g) => n + (g.addresses || []).length, 0) +
                (doc.publicContacts || []).length + (doc.trainingAddresses || []).length;
    writeFileSync(p, JSON.stringify({
      note: doc.note,
      forkNote: `Emptied for ${cfg.org.name} on ${new Date().toISOString().slice(0, 10)}. The ` +
        `${was} addresses that were here belonged to the organisation this tree was forked ` +
        `from. Until you declare your own, every address in repo/ reads as undeclared and ` +
        `gates/portready.mjs says so — which is correct. Keep a reason on every group: an ` +
        `address with no reason beside it is a finding waiting for someone to write the ` +
        `reason down. Never widen a rule to make a finding go away.`,
      gate: doc.gate,
      groups: [
        { kind: "demo", label: "your fictional seed", reason: "", addresses: [] },
        { kind: "org", label: "role addresses your organisation publishes itself", reason: "", addresses: [] },
        { kind: "placeholder", label: "placeholders", reason: "", addresses: [] },
      ],
      publicContacts: [], publicContactsNote: doc.publicContactsNote,
      trainingAddresses: [], trainingAddressesNote: doc.trainingAddressesNote,
    }, null, 1) + "\n");
    edits.push(`gates/portready-declared.json  emptied (${was} of the previous organisation's addresses)`);
    owed.push(`gates/portready-declared.json is EMPTY, so gates/portready.mjs fires on every ` +
      `address in the tree. Work through them, declare each with a reason, and never weaken ` +
      `the gate to silence it — the thing it catches is the thing that matters.`);
  }
}

/* ------------------------------------------------- 5. the fork's link home */
{
  let head = "unknown", branch = "unknown";
  try {
    head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: SRC, encoding: "utf8" }).trim();
    branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: SRC, encoding: "utf8" }).trim();
  } catch { /* a source tree with no git history is legitimate; say so rather than guess */ }
  writeFileSync(join(OUT, "ORIGIN.json"), JSON.stringify({
    _readme: "Where this tree came from. Keep it honest: it is the only thing that makes a " +
             "fix in the original replayable here. starter-kit/docs/SYNC.md says how.",
    forkedFrom: { commit: head, branch, describedAs: "Badger Supports intranet" },
    forkedOn: new Date().toISOString().slice(0, 10),
    forkedWith: { config: CONFIG, org: cfg.org.name, slug },
    divergedDeliberately: [
      "repo/modules/*.json — content emptied; this fork never takes the original's back",
      "repo/assets/img, repo/assets/email — the original's pictures were removed",
      "netlify/lib/store.mjs AREAS, repo/modules/registry.json areas, repo/assets/js/app.js " +
        "AREA_IDS/AREA_TITLES — a different unit taxonomy",
    ],
    answers: cfg,
  }, null, 2) + "\n");
  say.push(`wrote ORIGIN.json — forked from ${head.slice(0, 8)} on ${branch}`);
}

/* ------------------------------------------------- 6. what is left */
console.log("\nwhat is left of the previous organisation\n");
try {
  console.log(execFileSync("node", [join(SRC, "starter-kit/scripts/scan_residue.mjs"), OUT],
                           { encoding: "utf8" }));
} catch (e) { console.log(`scan_residue would not run: ${e.message}`); }

console.log("\nDONE — WHAT THIS RUN DID");
for (const s of say) console.log(`  ${s}`);
console.log("\nREWRITES");
for (const e of edits) console.log(`  ${e}`);
console.log("\nOWED — none of this is mechanical, and the fork is not finished without it");
owed.forEach((o, i) => console.log(`  ${i + 1}. ${o}`));
console.log(`\nNext: starter-kit/docs/SETUP.md, from step 3.`);
