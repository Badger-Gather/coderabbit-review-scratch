/* PORT-READINESS GATE — what must be true before this repo is pushed in public.
   =============================================================================
   The repo goes public the moment it is pushed, and one of the things this gate watches is
   the only one on the list that cannot be taken back: a real person's address in a commit
   stays in the history after it is deleted from the file. Everything else here is a bad
   afternoon; that one is a disclosure.

   Nicholas asked (27 July 2026) for port-readiness to be a gate rather than a checklist,
   on the reasoning the rest of this build already runs on: a document is only as current as
   the last person who remembered to edit it, and a gate that fails cannot go stale.

   WHAT IT CHECKS, in the order it bites:

     1. AN ADDRESS THAT IS NOT DECLARED. Every email in the repo must be one of four declared
        things — a fictional demo account, an org role address, a named campus contact whose
        address UW already publishes, or an obvious placeholder. Anything else is a finding.
        The four tables below are DECLARED, never inferred: `editable.mjs` reported 602
        "defects" the day it tried to infer its categories, and the lesson stuck. A new
        address in the demo seed therefore also fires — which is the point. Someone should
        look at a new name before it ships, and confirming a fictional one costs one line.

     2. AN ACTION THE CLIENT CALLS THAT CODE.GS DOES NOT ANSWER. Re-derived here rather than
        taken on trust from `parity.mjs`, because a port-readiness gate that depends on
        somebody having remembered to run a different gate is a checklist wearing a gate's
        clothes. Same three-line derivation, deliberately.

     3. THE SYSTEM OF RECORD, NAMED IN PUBLIC. The EXEC: Administration workbook id sits in
        `config.js` and `Code.gs`. It is not a credential and sharing still controls access —
        but a public repo publishes exactly which document holds the roster, and that is a
        decision to take deliberately rather than to discover afterwards. Reported every run
        until it is either moved out or accepted in writing.

     4. DEPLOY FILES STILL CARRYING A PLACEHOLDER. README, the go-live checklist and
        index.html, checked for the words that mean "somebody was going to come back to this".

     5. THE SMALL MECHANICAL ONES. `.nojekyll` present · API_URL blank, because demo mode is
        the shipped state until go-live · nothing secret-shaped anywhere.
        The two CNAME checks were retired here on 1 August 2026 — see section 5 for why.

     6. A CHECK THAT DEFAULTS TO THE MEMBERS' SITE. Added 16 September 2026. Seventeen files
        under `ops/` read `process.env.SITE || "<the deployed address>"`, so `node
        ops/p9_grants.mjs` typed by hand signed in to production — and did, twice: 25 August
        2026 (`ops/audit.mjs:194`) and the night of 15/16 September, sixteen failed sign-in
        rows with a container's IP written into the live database and the build account locked
        out. The fix was to default all of them to loopback; this assertion is what stops the
        default drifting back. Every `.mjs` under `ops/` and `gates/` is scanned and every
        `process.env.SITE ||` / `process.env.LIVE ||` fallback is read. A fallback that is an
        absolute http(s) URL whose host is not loopback is a P0, named with its file and its
        URL. The counts are printed on every run, clean or not, because a sweep that prints
        nothing is a sweep nobody can tell ran.
        FOUR SPELLINGS, WIDENED BY REVIEW 16 September 2026, because the first version read
        one: `process.env["SITE"] || "<url>"`, `process.env.SITE ?? "<url>"`,
        `process.env.LIVE_SITE || "<url>"` and `process.env.SITE || DEPLOYED` all went through
        it — and each one LOWERED the printed fallback count while the sentence beside it still
        said `all loopback`, so the sweep read safer the moment it went blind. Either spelling
        of the read, either operator, any env name carrying SITE or LIVE. A fallback that is a
        NAME rather than a literal is resolved against a `const NAME = "<address>"` in the same
        file, and reported at P1 when it does not resolve — a default this gate cannot read is
        a finding, not a silence. Still not read, and said so rather than left to be assumed:
        an address that arrives from an import, a function or a template hole.
     7. A CALIBRATION'S BREAK, COMMITTED. Every `cal_*.mjs` deliberately breaks a tracked
        source file and puts it back. When one is killed, or loses the race described in
        `gates/_calbak.mjs`, the break stays — and on 16 September 2026 one of them was found
        committed in `repo/assets/js/app.js`, in the published bundle and in the folded
        preview, where it had been shipping to members (DEP-1/GATES-1). The replacement text
        of every calibration case is derived from the calibration files AT RUN TIME and must
        appear nowhere under `repo/` or `netlify/`. Nothing is hardcoded here: adding a
        calibration case adds a forbidden string without anyone editing this gate.

   WHAT IT DOES NOT CHECK, stated so a green run is not read as more than it is:

     - **Names.** It checks addresses, because addresses have a shape. There is no list of
       real member names anywhere in this repo to check against — the roster lives in the
       workbook, which is the whole design — so a real name pasted into demo data would pass
       this gate. A human reads the seed.
     - **Registry drift.** `drift.mjs` owns that and reports it well. Duplicating a check is
       how two checks come to disagree, and a URL written out twice is a maintenance worklist
       rather than a reason not to push.

   Run:  node gates/portready.mjs        Calibrated by gates/cal_portready.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                          */

import { dirname, resolve, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const GATES = join(ROOT, 'gates');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });
let calCorpus = '';
let declaredCorpus = '';

/* ========================================================================== declared tables
   Each entry earns its place with a reason. An address with no reason beside it is not
   allowlisted — it is a finding waiting for someone to write the reason down. */

/* ============================================ the declared tables live in a data file
   THE ADDRESSES ARE NOT IN THIS FILE, and that is the point. This gate scans its own source,
   so an address written here is an address this gate has to allowlist against itself — and
   the file's own rule has always been that hardcoding an allowlist is the defect it exists to
   catch. `ops/resource-addresses.json` already worked this way; the five hand-written tables
   now do too.

   `gates/portready-declared.json` carries every declared address with the reason it earns its
   place, grouped the way the comments used to group them. An address with no reason beside it
   is not allowlisted — it is a finding waiting for someone to write the reason down.

   It also makes a fork honest: another organisation swaps one file and none of this gate's
   logic changes. Every entry in there is Badger's and is wrong for anyone else.

   A MISSING OR UNREADABLE FILE DECLARES NOTHING. It does not mean "allow everything" and it
   does not mean "the sweep is clean" — every address in the repo then reads as undeclared and
   this gate says why. That is the safe direction for a check whose job is catching real
   personal data in a repository that goes public once pushed.

   The file is .json and gateFiles only walks .mjs, so its own contents are not re-scanned. */
const DECLARED_FILE = join(GATES, 'portready-declared.json');
let DEMO_ACCOUNTS = new Set(), ORG_ADDRESSES = new Set(), PLACEHOLDER_ADDRESSES = new Set();
let PUBLIC_CONTACTS = new Map(), TRAINING_ADDRESSES = new Map();
{
  let doc = null;
  try { doc = JSON.parse(readFileSync(DECLARED_FILE, 'utf8')); }
  catch (e) {
    find('P0', 'gate', 'gates/portready-declared.json could not be read, so nothing is declared',
      String(e.message) + '  — every address in the repo will read as undeclared below. That is ' +
      'deliberate: a check that cannot load its own reference set has not passed, it has not run.');
  }
  if (doc) {
    const BY_KIND = { demo: DEMO_ACCOUNTS, org: ORG_ADDRESSES, placeholder: PLACEHOLDER_ADDRESSES };
    for (const g of doc.groups || []) {
      const target = BY_KIND[g.kind];
      if (!target) {
        find('P1', 'gate', 'a group in portready-declared.json names a kind this gate does not know',
          'kind "' + g.kind + '" — its ' + (g.addresses || []).length + ' address(es) are NOT ' +
          'declared and will fire below. Known kinds: demo, org, placeholder.');
        continue;
      }
      if (!g.reason) {
        find('P1', 'gate', 'a group in portready-declared.json has no reason, so it declares nothing',
          'group "' + (g.label || g.kind) + '" — the rule this file has always carried is that ' +
          'an address with no reason beside it is a finding waiting for someone to write the ' +
          'reason down. Its addresses are left undeclared.');
        continue;
      }
      for (const a of g.addresses || []) target.add(String(a).toLowerCase());
    }
    for (const [key, map] of [['publicContacts', PUBLIC_CONTACTS], ['trainingAddresses', TRAINING_ADDRESSES]]) {
      for (const row of doc[key] || []) {
        if (!row || !row.address || !row.reason) {
          find('P1', 'gate', 'a row in portready-declared.json has no address or no reason',
            key + ': ' + JSON.stringify(row) + ' — left undeclared.');
          continue;
        }
        map.set(String(row.address).toLowerCase(), row.reason);
      }
    }
  }
}

/* CONTACTS DECLARE THEMSELVES. The work-injury supervisor's personal address used to be a
   sixth entry above, hardcoded, because a training section named her in a mailto. (Her address
   is deliberately not written here either — this gate reads its own file, and it caught this
   comment on the first run when it did name her. Correct behaviour, kept.) Q2 made contacts
   configuration:
   the section now carries a contact id and the address is gone from `repo/` entirely, so the
   hardcode had nothing left to declare. Anything an address a contact entry DOES carry is
   read from the registry here rather than copied into this file, because a list that has to be
   kept in step with another list is the defect class this repo has been bitten by four times.
   Add a contact with a mailto: in the admin pane and this gate knows about it; delete the
   contact and the declaration goes with it. */
/* THE GENERATED RESOURCE LIBRARY'S ADDRESSES — the fifth declared source, added 1 August 2026
   with Q12's generator.

   `repo/modules/resources.json` carries ~100 published organisational inboxes: basic.needs@
   finaid.wisc.edu, info@riverfoodpantry.org, soli@union.wisc.edu and the rest. They are
   organisational, not personal, and the organisations that own them publish them. But
   undeclared is undeclared, and this gate is right to say so.

   HARDCODING AN ALLOWLIST IS THE DEFECT THIS FILE EXISTS TO CATCH — and the explanation is
   written WITHOUT the payload, because this gate scans its own source and an example address
   in a comment is a finding. RUN.md records the one named-individual entry Q2 deleted as "the
   exact defect class these rules forbid". So instead `ops/build_resources.mjs` writes down every address it put in the file
   and this reads that. Regenerate with a different source and the declaration follows;
   hand-type an address into resources.json and it is NOT in the manifest, so it still fires.
   Same shape as the contacts-registry derivation above. */
function resourceManifestAddresses() {
  const out = new Map();
  let raw;
  try { raw = JSON.parse(readFileSync(join(ROOT, 'ops', 'resource-addresses.json'), 'utf8')); }
  catch (e) { return out; }
  /* An empty or absent manifest must not read as "nothing to declare" when the library is
     present — that is the silent-pass shape this repo has been bitten by. Say so instead. */
  for (const a of (raw.addresses || [])) {
    out.set(String(a).toLowerCase(),
      'written into repo/modules/resources.json by ops/build_resources.mjs, declared in ops/resource-addresses.json (generated ' + (raw.generated || '?') + ')');
  }
  return out;
}

function contactAddresses() {
  const out = new Map();
  let raw;
  try { raw = JSON.parse(readFileSync(join(REPO, 'modules', 'contacts.json'), 'utf8')); }
  catch (e) { return out; }
  for (const c of (raw.contacts || [])) {
    /* Its own regex: the sweep's EMAIL is function-scoped further down, and reaching for a
       binding that is not in scope here is a ReferenceError at run time, not at parse time —
       the gate would have died on its first real use. */
    for (const m of String(c.url || '').matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
      out.set(m[0].toLowerCase(),
        'declared by contact ' + (c.id || '?') + ' (' + (c.need || '') + ') in repo/modules/contacts.json' +
        (c.note ? ' — ' + c.note : ''));
    }
  }
  return out;
}

/* Obvious non-addresses used as examples in form hints and docs. */

/* Words that mean somebody meant to come back. Checked only in the deploy-critical files —
   the site's own copy is governed by rule 11 and by rules.mjs, not by this gate. */
/* Deliberately SHOUTING. The first version matched /\bPASTE[_ -]/i and fired on the go-live
   checklist's "Paste the whole of `apps-script/Code.gs`" — which is an instruction to Nicholas,
   not a slot nobody filled. An unfilled placeholder is written in capitals precisely so it is
   visible; a check that also catches ordinary prose teaches people to skim its findings. */
const PLACEHOLDER_WORDS = [
  /\bTODO\b/, /\bTBD\b/, /\bFIXME\b/, /\bXXX+\b/, /<your\b/i,
  /\bREPLACE[_-](ME|THIS)\b/, /\bPASTE[_-][A-Z]/, /\bexample\.com\b/i,
  /\bYOUR[_-](URL|ID|DOMAIN|KEY)\b/
];
/* CNAME left this list on 1 August 2026, deleted with the GitHub Pages plan. */
const DEPLOY_FILES = ['README.md', '.nojekyll', 'index.html',
  'docs/GO-LIVE-CHECKLIST.md', 'docs/SHEET-STRUCTURE.md', 'docs/ADMIN-GUIDE.md'];

/* Shapes that are secrets wherever they appear. */
const SECRET_SHAPES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key block'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key id'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'a Google API key'],
  [/\bghp_[0-9A-Za-z]{36}\b/, 'a GitHub personal access token'],
  [/\bxox[baprs]-[0-9A-Za-z-]{10,}/, 'a Slack token'],
  [/\bsk-[0-9A-Za-z]{32,}\b/, 'an API secret key']
];

/* The workbook that holds the roster. */
const SYSTEM_OF_RECORD_ID = '1aeWh31USs0se49IS2cv39ifZeE40pVcN6VBamskIgiE';

/* ============================================================================ walk the repo */

const TEXT_EXT = new Set(['.js', '.json', '.html', '.gs', '.css', '.md', '.txt', '.mjs', '']);
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === '_to_delete') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else {
      const dot = name.lastIndexOf('.');
      const ext = dot === -1 ? '' : name.slice(dot);
      if (TEXT_EXT.has(ext)) out.push(full);
    }
  }
  return out;
}

const repoFiles = existsSync(REPO) ? walk(REPO) : [];
/* Section 6 scans the backend as well: a calibration break committed into netlify/ deploys
   exactly as far as one committed into repo/. */
const NETLIFY = join(ROOT, 'netlify');
const netlifyFiles = existsSync(NETLIFY) ? walk(NETLIFY) : [];
/* The gate reads the gate directory, and CALIBRATION FILES ARE EXCLUDED FROM IT — declared,
   not an oversight. A calibration file's entire job is to hold the strings this gate hunts
   for: cal_portready.mjs contains a fabricated address and an AWS example key on purpose.
   Including them made the gate report its own fixtures on a clean build, and worse, made
   calibration case 1 pass whether or not the case's own change had been made — the exact
   "an inverted case whose regex can never miss" failure this project has already paid for
   once. The cost of the exclusion is stated plainly: a real address hidden inside a cal_
   file would not be found here. A human reads those. */
const gateFiles = existsSync(GATES) ? readdirSync(GATES)
  .filter(n => n.endsWith('.mjs') && !n.startsWith('cal_')).map(n => join(GATES, n)) : [];
const read = f => { try { return readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const rel = f => relative(ROOT, f);

/* --------------------------------------------------------------- 1. undeclared addresses */
{
  const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const seen = new Map();   /* address -> Set(file) */
  /* An ESCAPED newline inside a source string is the two characters \\ and n, and `n` is a
     perfectly good email-local character — so a CSV fixture written as "…\\nverify.one@wisc.edu"
     reads as an address called `nverify.one`. The first run of this gate reported exactly that
     as a P0. Same shape as the textContent defect in the observation log: the preparation of
     the text defeated the pattern, and loosening the pattern would have been the wrong repair. */
  const unescape = t => t.replace(/\\[nrt]/g, ' ');
  for (const f of [...repoFiles, ...gateFiles]) {
    const body = unescape(read(f));
    for (const m of body.matchAll(EMAIL)) {
      const a = m[0].toLowerCase();
      if (!seen.has(a)) seen.set(a, new Set());
      seen.get(a).add(rel(f));
    }
  }
  const fromRegistry = contactAddresses();
  const fromResources = resourceManifestAddresses();
  /* The library is present but nothing declared it — the generator did not run, or ran and
     wrote nothing. Either way this is a finding, not a clean sweep. */
  if (existsSync(join(REPO, 'modules', 'resources.json')) && fromResources.size === 0) {
    find('P1', 'gate', 'the resource library is in the repo but ops/resource-addresses.json declares no addresses',
      'Run `node ops/build_resources.mjs` from the package root. Until it runs, every address in the library reads as undeclared below and this gate cannot tell a published inbox from a leaked one.');
  }
  const declared = a => DEMO_ACCOUNTS.has(a) || ORG_ADDRESSES.has(a) ||
    PUBLIC_CONTACTS.has(a) || PLACEHOLDER_ADDRESSES.has(a) || TRAINING_ADDRESSES.has(a) ||
    fromRegistry.has(a) || fromResources.has(a);
  const undeclared = [...seen.keys()].filter(a => !declared(a)).sort();
  if (undeclared.length) {
    find('P0', 'pii', undeclared.length + ' address(es) in the repo are not declared demo, org, public-contact or placeholder',
      undeclared.map(a => a + ' (' + [...seen.get(a)].join(', ') + ')').join(' · ') +
      '  — the repo is public once pushed and a commit keeps what a file no longer says. Confirm each one is fictional or already published, then declare it in portready.mjs with its reason.');
  }
  /* There was a second check here that re-reported the gate files' own addresses under a
     different heading. It fired on the same eight strings the sweep above already covers and
     on nothing else, so it did not add a fact — it added a second name for one. A signal shown
     twice needs an assertion naming the place it means, and this one had no such place: the
     sweep already includes gates/ and already prints which file each address is in. */
}

/* ------------------------------------------------------------------ 2. the backend exists */
{
  const app = read(join(REPO, 'assets/js/app.js'));

  /* WHICH BACKEND SERVES THIS SITE. The Netlify function if it is here, Apps Script
     otherwise. Reading the retired half means every action added to the live one reports as
     "fails on the deployed site" — a P0 about a file nobody calls, which teaches people to
     wave a red gate through. */
  const netDir = [join(ROOT, 'netlify'), join(ROOT, 'site', 'netlify')]
    .find(d => existsSync(join(d, 'functions/api.mjs')));
  const BACKEND = netDir ? 'the Netlify function' : 'Code.gs';

  let backend = '';
  if (netDir) {
    backend = read(join(netDir, 'functions/api.mjs'));
    const actionsDir = join(netDir, 'actions');
    if (existsSync(actionsDir)) {
      for (const f of readdirSync(actionsDir)) {
        if (f.endsWith('.mjs')) backend += '\n' + read(join(actionsDir, f));
      }
    }
  } else {
    backend = read(join(REPO, 'apps-script/Code.gs'));
  }

  const called = new Set();
  for (const m of app.matchAll(/\bapi\(\s*["']([a-zA-Z_][\w]*)["']/g)) called.add(m[1]);
  for (const m of app.matchAll(/\bapi\([^)]*?\?\s*["']([a-zA-Z_][\w]*)["']\s*:\s*["']([a-zA-Z_][\w]*)["']/g)) {
    called.add(m[1]); called.add(m[2]);
  }

  const served = new Set();
  if (netDir) {
    for (const m of backend.matchAll(/^\s{2,}([a-zA-Z_][\w]*):\s*\{\s*\n?\s*tier:\s*["'](?:public|user|admin|super|area)["']/gm)) served.add(m[1]);
  } else {
    for (const m of backend.matchAll(/case\s+["']([a-zA-Z_][\w]*)["']\s*:/g)) served.add(m[1]);
  }

  const missing = [...called].filter(a => !served.has(a)).sort();
  if (missing.length) {
    find('P0', 'backend', missing.length + ' action(s) the client calls are not implemented in ' + BACKEND,
      missing.join(' ') + '  — these work in the preview and fail on the deployed site');
  }
}

/* --------------------------------------------------- 3. the system of record, named aloud
   SETTLED 28 JULY 2026: Nicholas ruled the id moves to a Script Property. So this check now
   watches TWO things, because watching only the literal would go quiet the day somebody
   deleted the mechanism that replaced it — and a quiet gate reads as a solved problem.

     a. the id itself, anywhere in the repo. Unchanged, still P1.
     b. the mechanism. Code.gs must still READ SHEET_ID from Script Properties, and
        config.js's SHEET_URL must still be blank — nothing reads that key since MAINT-002
        removed the action that used it, and it is guarded because the file is public, not
        because anything is listening. Hardcoding either one back is how the
        disclosure returns without anyone deciding to bring it back.                       */
{
  const where = [];
  for (const f of repoFiles) if (read(f).includes(SYSTEM_OF_RECORD_ID)) where.push(rel(f));
  if (where.length) {
    find('P1', 'disclosure', 'the EXEC: Administration workbook id is written into ' + where.length + ' repo file(s)',
      where.join(' · ') + '  — not a credential, and sharing still controls access, but a public repo names the document that holds the roster. It was moved to a Script Property on 28 July 2026; putting it back is a decision, not a tidy-up.');
  }
  const gsFile = join(REPO, 'apps-script/Code.gs');
  const cfgFile = join(REPO, 'assets/js/config.js');
  if (existsSync(gsFile)) {
    const gsBody = read(gsFile);
    if (!/getScriptProperties\(\)\.getProperty\(\s*["']SHEET_ID["']\s*\)/.test(gsBody))
      find('P1', 'disclosure', 'Code.gs no longer reads SHEET_ID from Script Properties',
        'the workbook id was moved out of the repo on 28 July 2026 and the mechanism that replaced it is gone — check what opens the spreadsheet now');
    const hard = /SHEET_ID:\s*["']([^"']+)["']/.exec(gsBody);
    if (hard && hard[1].trim())
      find('P1', 'disclosure', 'CONFIG.SHEET_ID in Code.gs is set to a literal id again',
        hard[1].slice(0, 12) + '…  — blank is the shipped state; the Script Property is where the id belongs');
  }
  if (existsSync(cfgFile)) {
    const url = /SHEET_URL:\s*["']([^"']*)["']/.exec(read(cfgFile));
    if (url && url[1].trim())
      find('P1', 'disclosure', 'config.js carries a workbook URL again',
        url[1].slice(0, 48) + '…  — config.js ships to every visitor, and nothing reads this key: there is no workbook behind this site (MAINT-002, 3 September 2026)');
  }
}

/* ------------------------------------------------------- 4. placeholders in deploy files */
{
  for (const name of DEPLOY_FILES) {
    const f = join(REPO, name);
    if (!existsSync(f)) continue;
    const body = read(f);
    const hits = PLACEHOLDER_WORDS.filter(re => re.test(body)).map(re => String(re));
    if (hits.length) {
      find('P1', 'placeholder', name + ' still carries ' + hits.length + ' placeholder marker(s)',
        hits.join(' ') + '  — a deploy file that says TODO deploys the TODO');
    }
  }
}

/* ------------------------------------------------------------- 5. the mechanical handful */
{
  const cfg = read(join(REPO, 'assets/js/config.js'));
  /* The two CNAME checks — "no CNAME file" and "CNAME and CONFIG.DOMAIN disagree" — were
     retired on 1 August 2026 with `repo/CNAME` itself. That file existed so GitHub Pages could
     serve a custom domain; Netlify takes the domain from the site settings and the DNS record,
     not from a file in the bundle, so the gate was demanding a fixture for a platform that is
     gone and reporting its absence as a P1 on every run. The address now lives in exactly two
     places, neither of them here: the Squarespace DNS record for `home`, and the redirect pair
     in `netlify.toml` that moves the old `intranet` name onto it. */
  if (!existsSync(join(REPO, '.nojekyll'))) {
    find('P2', 'deploy', 'no .nojekyll file', 'Pages runs Jekyll without it and drops any path beginning with an underscore');
  }
  const api = (cfg.match(/API_URL:\s*["']([^"']*)["']/) || [])[1] || '';
  if (api) {
    find('P2', 'deploy', 'CONFIG.API_URL is set in the repo',
      '"' + api + '" — demo mode is the shipped state until go-live, and a live endpoint in the repo means the preview stops being the demo');
  }
  for (const f of [...repoFiles, ...gateFiles]) {
    const body = read(f);
    for (const [re, what] of SECRET_SHAPES) {
      if (re.test(body)) find('P0', 'secret', what + ' appears in ' + rel(f), 'rotate it, then remove it — a pushed commit keeps it');
    }
  }
}

/* ---------------------------------------- 5b. a declaration that declares nothing
   GATES-21, 16 September 2026. Four addresses in gates/portready-declared.json appeared NOWHERE
   in the corpus this gate walks, so they allowlisted nothing. That is the mirror of the rule at
   the top of that file — an address with no reason beside it is not allowlisted — and it has the
   same cost: the reason text stops being the answer to "where did this change" and becomes a
   description of a tree that has moved. Observation 326, in the declaration direction.

   P1 rather than P0, and the difference is real. A stale DECLARATION cannot hide a leak: the
   address it names is not in the repo, so there is nothing for it to wave through. A stale
   EXEMPTION can hide a gap, and gates/route_manifest.mjs files that one at P0 in the same edit.

   The count prints on every run, clean or not, so the line is a measurement rather than a
   silence — which is the whole of GATES-14's complaint about a gate with no corpus. */
{
  const declaredRows = [];
  for (const [kind, set] of [['demo', DEMO_ACCOUNTS], ['org', ORG_ADDRESSES], ['placeholder', PLACEHOLDER_ADDRESSES]])
    for (const a of set) declaredRows.push([kind, a]);
  for (const [kind, map] of [['publicContacts', PUBLIC_CONTACTS], ['trainingAddresses', TRAINING_ADDRESSES]])
    for (const a of map.keys()) declaredRows.push([kind, a]);
  /* The same unescaping the address sweep uses, for the same reason: an escaped newline in a
     CSV fixture is two characters and would hide a real match. */
  const corpus = [...repoFiles, ...gateFiles]
    .map(f => read(f)).join('\n').replace(/\\[nrt]/g, ' ').toLowerCase();
  const orphaned = declaredRows.filter(([, a]) => !corpus.includes(String(a).toLowerCase()));
  if (orphaned.length) {
    find('P1', 'declared', orphaned.length + ' declared address(es) appear nowhere in the repo, so they declare nothing',
      orphaned.map(([k, a]) => a + ' [' + k + ']').join(' · ') +
      '  — delete the row, or point it at the address that replaced it. Keep its reason in the ' +
      'file\'s _removed_ note so re-declaring costs one line. A reason with no address beside it ' +
      'is not a decision; it is a record of a tree that has moved.');
  }
  declaredCorpus = (declaredRows.length - orphaned.length) + ' of ' + declaredRows.length +
    ' declared addresses appear in the corpus (' + repoFiles.length + ' repo + ' + gateFiles.length + ' gate files)';
}

/* ------------------------------------------- 6. a runner or suite that defaults to production
   THE FALLBACK IS THE WHOLE DEFECT. `SITE` is always set by the two runners, so a bad default
   is invisible until somebody types the file name on its own — which is the documented way to
   run these. Both times it happened, the suite signed in to the members' site.

   WHAT COUNTS AS SAFE is a loopback host: 127.0.0.0/8, ::1, or the name `localhost`. There are
   no deploy previews and no branch deploys on this project, so anything else is production.

   WHY A URL AND NOT ANY STRING. `ops/audit.mjs:196` quotes this very pattern inside the comment
   that records the August accident, writing the address as `"<the live site>"` — deliberately
   not a URL, so the incident can be described without the description becoming the defect. A
   fallback that is not an absolute http(s) URL is counted and left alone; that convention is
   the one this repo already uses, and a comment that quotes a REAL deployed address in this
   exact shape is a template somebody will copy, so firing on it is correct.

   THE LOOPBACK TEST IS WRITTEN OUT TWICE ON PURPOSE — here, and in `ops/target.mjs`, which is
   what the three most destructive suites call at run time to refuse a live target. Rule 3 says
   one copy of any fact and this is the declared exception: a gate that imported the module it
   polices could be silenced by one edit to that module, which would silence the run-time guard
   in the same keystroke. Two independent readings of "is this loopback" is the point.

   CALIBRATION FILES ARE INCLUDED HERE, unlike the address sweep above. A calibration that
   carries a production default runs against production exactly as a suite does, and none of
   them needs the pattern: `cal_portready.mjs` writes its deliberate break as the fallback half
   alone, without `process.env.SITE` beside it, precisely so this assertion stays quiet on a
   clean tree. */
let siteScanned = 0, siteFallbacks = 0, siteProse = 0, siteIndirect = 0;
{
  const walkMjs = (dir, out = []) => {
    if (!existsSync(dir)) return out;
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.git' || name === '_to_delete') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walkMjs(full, out);
      else if (name.endsWith('.mjs') || name.endsWith('.js')) out.push(full);
    }
    return out;
  };
  const files = [...walkMjs(join(ROOT, 'ops')), ...walkMjs(GATES)];
  /* FOUR SPELLINGS OF ONE DECLARATION, AND THE CENSUS IS WHAT MADE THE OTHER THREE DANGEROUS.
     The first version of this section matched `process.env.(SITE|LIVE) || "<literal>"` and
     nothing else. Measured on this tree 16 September 2026, one file at a time, each against a
     clean run: `process.env["SITE"] || "<url>"`, `process.env.SITE ?? "<url>"`,
     `process.env.LIVE_SITE || "<url>"` and `process.env.SITE || DEPLOYED` were all missed —
     and every one of them made the printed line read `23 fallbacks found, all loopback` where
     a clean tree reads 24. A declaration that drifts out of the pattern LOWERS the count and
     the sentence beside it still says `all loopback`, so the sweep reads SAFER the moment it
     goes blind. That is the governing law of this whole file, in the one place that watches
     the members\' site.
     So: either spelling of the read (`.SITE` and `["SITE"]`), either operator (`||` and `??`),
     any env name that carries SITE or LIVE, and a fallback that is an IDENTIFIER rather than a
     literal is now read too — resolved against a `const NAME = "<literal>"` in the same file
     when there is one, and reported at P1 when there is not, because "this gate cannot see
     what this check defaults to" is a finding and not a silence.
     THE INDIRECT ARM SKIPS COMMENTS, and the literal arm deliberately does not. An ADDRESS
     written in prose is a template somebody will copy, which is why `ops/audit.mjs:196` firing
     would be correct; an IDENTIFIER written in prose names nothing and cannot be followed — the
     header of this very file quotes `process.env.SITE || DEPLOYED` to say what it could not
     read, and a gate that fires on its own description of its own blind spot teaches people to
     stop describing them. The test is the local one ops/p21_motion.mjs uses: an unclosed `/*`
     before the match, or a `//` earlier on the same line. */
  const ENVREAD = /process\.env\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(["'])([A-Za-z_$][\w$]*)\2\s*\])\s*(?:\|\||\?\?)\s*/g;
  const inComment = (src, at) => {
    const lastOpen = src.lastIndexOf('/*', at), lastClose = src.lastIndexOf('*/', at);
    if (lastOpen > lastClose) return true;
    const lineStart = src.lastIndexOf('\n', at) + 1;
    return src.slice(lineStart, at).includes('//');
  };
  const judge = (literal, where, bad) => {
    if (!/^https?:\/\//i.test(literal)) { siteProse++; return; }   /* not an address — see the note above */
    siteFallbacks++;
    let host = '';
    try { host = new URL(literal).hostname.replace(/^\[|\]$/g, '').toLowerCase(); } catch (e) { host = ''; }
    const loopback = host === 'localhost' || host === '::1' || host === '0:0:0:0:0:0:0:1' ||
      /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
    if (loopback) return;
    bad.push(where + ' → ' + literal);
  };
  const bad = [], unread = [];
  for (const f of files) {
    siteScanned++;
    const body = read(f);
    /* `const NAME = "<literal>"` in this file, so one level of indirection is followed rather
       than reported. Anything deeper — an import, a function, a template hole — is not. */
    const consts = new Map();
    for (const c of body.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*(["'`])([^"'`]*)\2/g)) consts.set(c[1], c[3]);
    for (const m of body.matchAll(ENVREAD)) {
      const name = m[1] || m[3];
      if (!/SITE|LIVE/.test(name)) continue;
      const line = body.slice(0, m.index).split('\n').length;
      const where = rel(f) + ':' + line;
      const rest = body.slice(m.index + m[0].length);
      const lit = /^(["'`])([^"'`]*)\1/.exec(rest);
      if (lit) { judge(lit[2], where, bad); continue; }
      if (inComment(body, m.index)) continue;
      const id = /^([A-Za-z_$][\w$]*)/.exec(rest);
      if (id && consts.has(id[1])) { siteIndirect++; judge(consts.get(id[1]), where + ' (via ' + id[1] + ')', bad); continue; }
      siteIndirect++;
      unread.push(where + ' → process.env.' + name + ' ?? ' + (id ? id[1] : rest.split('\n')[0].trim().slice(0, 40)));
    }
  }
  if (bad.length) {
    find('P0', 'live', bad.length + ' check(s) under ops/ or gates/ fall back to a target that is not this machine',
      bad.join(' · ') + '  — SITE is set by the runners, so this default only ever applies when somebody ' +
      'types the file name on its own, and there are no deploy previews on this project: that address is ' +
      'the members\' site. It has signed in to production twice (ops/audit.mjs:194, and 16 September 2026). ' +
      'Default to http://127.0.0.1:8888, which is what ops/dev.mjs prints when it starts.');
  }
  if (unread.length) {
    find('P1', 'live', unread.length + ' check(s) default their target to something this gate cannot read',
      unread.join(' · ') + '  — the fallback is not a string literal and does not resolve to a `const NAME = ' +
      '"<address>"` in the same file, so nothing here knows whether it is this machine or the members\' site. ' +
      'Write the address out, or point the name at a const in the same file. A default nobody can read is the ' +
      'shape that signed in to production twice.');
  }
}

/* ------------------------------------- 7. a calibration's deliberate break, left in the tree */
/* THE ACCIDENT THIS CLOSES. gates/cal_coverage.mjs injects
   `var LEAK = "This sentence was never given a key."; ` ahead of `function ovText(key) {`,
   proves the coverage gate bites, and puts the file back. On 16 September 2026 that exact line
   was found COMMITTED at repo/assets/js/app.js:553, in public/assets/v/…/js/app.js and in the
   folded preview — every member's browser was downloading a sentence that exists only to prove
   a check works. gates/_calbak.mjs:4-15 records how: a run killed at the source timeout takes
   SIGKILL, which no `finally` catches, and leaves the break behind; the next calibration then
   reads the broken file as its own "pristine" copy and writes it back as the restore.

   The forbidden strings are DERIVED, never listed. Every `cal_*.mjs` in gates/ and ops/ is
   parsed for its break pairs — `.replace(FROM, TO)` and `editText(FILE, FROM, TO)`, plus the
   `[name, FROM, TO]` array form cal_coverage uses — and every TO becomes a string that must
   not be in the tree. Anchors (the FROM side) are removed from the set, because an anchor is
   text that MUST be there. A new calibration case is therefore covered the moment it is
   written, with no list to keep in step (rule 3).

   WHAT IT CANNOT SEE, stated so a green line is not read as more than it is: a break that
   DELETES text leaves nothing to search for, and a break built programmatically — a JSON
   round trip, a regex, a function of the source — has no literal to derive. Thirteen of the
   twenty-five calibrations are in that class. This section covers the ones that inject. */
{
  const CAL_DIRS = [GATES, join(ROOT, 'ops')];
  const calFiles = [];
  for (const d of CAL_DIRS) {
    if (!existsSync(d)) continue;
    for (const n of readdirSync(d).sort()) if (/^cal_.*\.mjs$/.test(n)) calFiles.push(join(d, n));
  }

  /* String literals with their positions. Comments are skipped, because a calibration's
     header quotes its own break strings in prose and those are not injections. */
  const litsOf = (src) => {
    const out = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { const n = src.indexOf('\n', i); i = n < 0 ? src.length : n; continue; }
      if (c === '/' && src[i + 1] === '*') { const n = src.indexOf('*/', i); i = n < 0 ? src.length : n + 2; continue; }
      if (c === "'" || c === '"' || c === '`') {
        const q = c; let j = i + 1, buf = '';
        while (j < src.length) {
          const d = src[j];
          if (d === '\\') { const e = src[j + 1]; buf += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e; j += 2; continue; }
          if (d === q) break;
          buf += d; j++;
        }
        out.push({ start: i, end: j + 1, value: buf });
        i = j + 1; continue;
      }
      i++;
    }
    return out;
  };
  /* `const ANCHOR = '…'` — the one indirection the calibrations actually use. */
  const constsOf = (src, lits) => {
    const m = new Map(); const re = /const\s+([A-Za-z_$][\w$]*)\s*=\s*(['"`])/g; let r;
    while ((r = re.exec(src))) {
      const at = r.index + r[0].length - 1;
      const lit = lits.find(l => l.start === at);
      if (lit) m.set(r[1], lit.value);
    }
    return m;
  };
  /* One expression of string literals and known consts joined by `+`. Anything else — a
     function call, an unknown identifier, a template hole — returns null and the case is
     skipped rather than guessed at. */
  const exprAt = (src, lits, cmap, p) => {
    let val = null, cur = p;
    for (;;) {
      cur += /^\s*/.exec(src.slice(cur))[0].length;
      const lit = lits.find(l => l.start === cur);
      if (lit) { val = (val === null ? '' : val) + lit.value; cur = lit.end; }
      else {
        const id = /^([A-Za-z_$][\w$]*)/.exec(src.slice(cur));
        if (id && cmap.has(id[1])) { val = (val === null ? '' : val) + cmap.get(id[1]); cur += id[1].length; }
        else return null;
      }
      const plus = /^\s*\+\s*/.exec(src.slice(cur));
      if (plus) { cur += plus[0].length; continue; }
      return { value: val, end: cur };
    }
  };

  /* A one-character replacement is not evidence of anything — `'true &&'` is in the tree a
     hundred times over. Twenty-four characters is the length at which a replacement is a
     fingerprint of the calibration that wrote it rather than ordinary code. */
  const MIN_BREAK = 24;
  const anchors = new Set();
  const injected = new Map();   /* replacement text -> Set(calibration file) */
  for (const f of calFiles) {
    const src = read(f);
    const lits = litsOf(src), cmap = constsOf(src, lits);
    const relCal = rel(f);
    const record = (from, to) => {
      if (from !== null) anchors.add(from);
      if (to && to.length >= MIN_BREAK) {
        if (!injected.has(to)) injected.set(to, new Set());
        injected.get(to).add(relCal);
      }
    };
    let r;
    const reCall = /\.replace\s*\(|\beditText\s*\(/g;
    while ((r = reCall.exec(src))) {
      let p = r.index + r[0].length;
      if (r[0].startsWith('editText')) {                       /* skip the file argument */
        const a = exprAt(src, lits, cmap, p); if (!a) continue;
        const c = /^\s*,\s*/.exec(src.slice(a.end)); if (!c) continue;
        p = a.end + c[0].length;
      }
      const a1 = exprAt(src, lits, cmap, p); if (!a1) continue;
      const c1 = /^\s*,\s*/.exec(src.slice(a1.end)); if (!c1) continue;
      const a2 = exprAt(src, lits, cmap, a1.end + c1[0].length); if (!a2) continue;
      record(a1.value, a2.value);
    }
    const reRow = /\[\s*(?=['"`])/g;                           /* [ name, FROM, TO ] */
    while ((r = reRow.exec(src))) {
      const a0 = exprAt(src, lits, cmap, r.index + r[0].length); if (!a0) continue;
      const c0 = /^\s*,\s*/.exec(src.slice(a0.end)); if (!c0) continue;
      const a1 = exprAt(src, lits, cmap, a0.end + c0[0].length); if (!a1) continue;
      const c1 = /^\s*,\s*/.exec(src.slice(a1.end)); if (!c1) continue;
      const a2 = exprAt(src, lits, cmap, a1.end + c1[0].length); if (!a2) continue;
      record(a1.value, a2.value);
    }
  }
  const anchorList = [...anchors];
  const forbidden = [...injected].filter(([v]) => !anchors.has(v) && !anchorList.some(a => a.includes(v)));

  const scanned = [...repoFiles, ...netlifyFiles];
  if (!calFiles.length) {
    find('P1', 'gate', 'no calibration files were found, so no break string could be derived',
      'Expected gates/cal_*.mjs and ops/cal_*.mjs. A section that derives its own inputs and ' +
      'finds none has not passed — it has not run.');
  }
  for (const [text, from] of forbidden) {
    for (const f of scanned) {
      const body = read(f);
      const at = body.indexOf(text);
      if (at === -1) continue;
      const lineNo = body.slice(0, at).split('\n').length;
      find('P0', 'calibration-break',
        rel(f) + ':' + lineNo + ' carries a calibration\'s deliberate break',
        'injected by ' + [...from].join(', ') + ' — "' + text.replace(/\s+/g, ' ').slice(0, 90) +
        (text.length > 90 ? '…' : '') + '"  — a calibration was killed or lost the race before ' +
        'it could restore this file. Put the file back (`node ' + [...from][0] + ' --repair`, or ' +
        'revert the line), then re-run. Do NOT push: this text ships to members.');
    }
  }
  calCorpus = calFiles.length + ' calibrations parsed · ' + forbidden.length +
    ' injected string(s) derived · ' + scanned.length + ' repo and netlify files scanned' +
    ' — deletions and programmatic breaks leave no literal and are not covered';
}

/* -------------------------------------------------------------------------- weight, noted */
let assetKb = 0, assetCount = 0;
{
  const imgDir = join(REPO, 'assets/img');
  const walkAll = (dir) => {
    if (!existsSync(dir)) return;
    for (const n of readdirSync(dir)) {
      const full = join(dir, n);
      if (statSync(full).isDirectory()) walkAll(full);
      else { assetCount++; assetKb += statSync(full).size / 1024; }
    }
  };
  walkAll(imgDir);
}
const preview = join(ROOT, 'preview/Badger_Supports_Intranet_PREVIEW.html');
const previewKb = existsSync(preview) ? statSync(preview).size / 1024 : 0;

console.log('repo: ' + repoFiles.length + ' text files · ' + assetCount + ' images totalling ' +
  Math.round(assetKb) + ' KB · folded preview ' + Math.round(previewKb) + ' KB' +
  ' — every image byte is inlined on every page load');
/* Printed clean or not: a sweep that says nothing cannot be told from a sweep that did not run. */
console.log('targets: ' + siteScanned + ' files scanned, ' + siteFallbacks + ' address fallback(s) found, ' +
  (F.some(f => f.code === 'live' && f.sev === 'P0') ? 'NOT all loopback — see the P0 below' : 'all loopback') +
  (siteProse ? '  ·  ' + siteProse + ' more matched the shape but hold no address — prose and comments' : '') +
  (siteIndirect ? '  ·  ' + siteIndirect + ' named a constant rather than an address' : '') +
  '  — `.SITE` and `["SITE"]`, `||` and `??`, any env name carrying SITE or LIVE');
console.log(declaredCorpus);
console.log(calCorpus);
if (!F.length) console.log('no findings — nothing this gate watches is blocking a push');
const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '\n     — ' + f.detail : '')));
console.log('\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P0').length + ' P0, ' +
  F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');
