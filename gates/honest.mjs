/* honest.mjs — the gate that audits the gates.

   Written 31 July 2026. Tier T0, dimension `honest`, no browser, target under 10 seconds.

   This project has shipped "clean" three times while running nothing at all:

     · `node a.mjs b.mjs c.mjs` runs a.mjs and hands the rest to it as arguments. Four gates
       read as clean for an unknown number of sessions.
     · ops/check.mjs resolved its gate directory one level too high, so every gate file was
       missing and the catch turned "file not found" into an empty findings list.
     · cal_spacing was recorded 3/3 and was 2/3; cal_editable was recorded 5/5 and was 2/5.

   A check that did not run reads exactly like a check that found nothing. Every assertion in
   this file exists to make one member of that class impossible. Nothing here needs a browser
   and nothing here needs the site to be running — it reads source, so it can run after every
   edit without anyone deciding to.

   Every finding is { id, tier, dimension, rule, file, evidence, fix }. A finding with no `fix`
   is an observation and goes in a different list, per Law 6.
*/
import { readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { join, dirname, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT || resolve(HERE, '..');
const p = (...a) => join(ROOT, ...a);
const read = f => { try { return readFileSync(p(f), 'utf8'); } catch (e) { return null; } };
const mtime = f => { try { return statSync(p(f)).mtimeMs; } catch (e) { return null; } };

const F = [];
const find = (id, rule, file, evidence, fix, sev) =>
  F.push({ id, tier: 'T0', dimension: 'honest', rule, file, evidence, fix, sev: sev || 'P1' });

/* Corpus, Law 1. Every number printed at the end is accumulated here as the check runs, so the
   verdict line reports what was actually READ rather than what was expected to be there. */
const corpus = { checksDeclared: 0, gateFilesOnDisk: 0, calibrationsParsed: 0, routesDerived: 0,
                 routeListsCompared: 0, actionsParsed: 0, documentsScanned: 0, documentBytes: 0,
                 sourceBytesParsed: 0 };

const parse = (src, file) => {
  try { corpus.sourceBytesParsed += src.length; return acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' }); }
  catch (e) { find('H0', 'every file this gate reasons about must parse', file,
    'acorn could not parse it: ' + e.message,
    'Fix the syntax error. Until it parses, every assertion below is silently skipped for this file — which is the defect class this gate exists for.', 'P0'); return null; }
};

/* ------------------------------------------------------------------ H1 · the registry ↔ disk */

/* THE REGISTRY THIS GATE AUDITS — repointed 2026-08-14, and this was the largest single hole
   in the harness. H1-H5 read gates/checks.json, which holds 18 rows. Every runner that
   actually executes anything — ops/check.mjs and ops/audit.mjs — reads gates/registry.mjs,
   which holds 136. So 118 registered checks were audited by NOTHING: no assertion that their
   file exists, that their tier and dimension are declared, that a calibration was ever
   written. The meta-gate reported a clean tree while knowing about an eighth of it.

   The source of truth is now gates/registry.mjs, imported the same way the runners import it,
   so this gate cannot drift from what runs. Two fields have no equivalent there and are still
   read from gates/checks.json, which keeps them and nothing else:
     budgets                 — a per-tier time ceiling
     _notRegisteredAndWhy    — the DECLARED exemption table, the one place a file on disk is
                               allowed to be absent from the registry with a written reason.
   checks.json's own `checks` and `notRun` arrays are emptied in the same edit. Leaving a
   second registry standing is how the two came to disagree in the first place, and H1d below
   is what stops one growing back. */
const REG = await (async () => {
  const budgetsSrc = read('gates/checks.json');
  let side = {};
  if (budgetsSrc) {
    try { side = JSON.parse(budgetsSrc); } catch (e) {
      find('H1', 'gates/checks.json must be readable', 'gates/checks.json', 'JSON parse failed: ' + e.message,
        'Fix the JSON. It no longer holds the check list, but it still holds the budgets and the declared exemptions.', 'P0');
    }
  }
  let mod = null;
  try { mod = await import('file://' + p('gates/registry.mjs')); } catch (e) {
    find('H1', 'the check registry must be importable', 'gates/registry.mjs', 'import failed: ' + e.message,
      'Fix the module. With no registry this gate has no list of checks and cannot tell a missing check from a passing one — and neither can ops/check.mjs or ops/audit.mjs, which import the same file.', 'P0');
    return null;
  }
  const rows = (mod.CHECKS || []).map(c => ({
    id: c.id, file: c.file, dimension: c.dimension, browser: !!c.browser,
    /* registry.mjs calls it `calibration` and stores a BARE FILENAME for gates ("cal_honest.mjs");
       checks.json called it `calibratedBy` and stored a path. Normalised here, once, to a path,
       because every assertion below resolves it against the package root. */
    calibratedBy: c.calibration ? (c.calibration.includes('/') ? c.calibration : c.dir + '/' + c.calibration) : null,
    tier: c.tier, broken: c.broken,
  }));
  return { checks: rows, notRun: [], budgets: side.budgets || {},
           dimensions: mod.DIMENSIONS || {}, _notRegisteredAndWhy: side._notRegisteredAndWhy || {},
           _sideChecks: Array.isArray(side.checks) ? side.checks : [] };
})();

if (!REG) {
  console.log('\nhonest.mjs could not read gates/registry.mjs — 1 P0 finding, nothing else ran.');
  console.log('corpus: 0 checks declared, 0 files read. This line is the point: a gate that cannot start says so.');
  process.exitCode = 1;
} else {

const CHECKS = REG.checks || [];
const NOTRUN = REG.notRun || [];
corpus.checksDeclared = CHECKS.length;

/* H1d — checks.json must not grow a second check list back. This is the assertion that makes
   the repoint above permanent rather than a one-time tidy. */
if (REG._sideChecks.length)
  find('H1d', 'there is exactly one check registry', 'gates/checks.json',
    'it carries ' + REG._sideChecks.length + ' rows in its own `checks` array while every runner reads gates/registry.mjs',
    'Move the rows into gates/registry.mjs and empty this array. Two registries is how 118 registered checks came to be audited by nothing — the smaller list looked complete because it was internally consistent.', 'P0');

/* Walk BOTH directories. The first version walked gates/ only, and on 31 July 2026 a new gate
   — ops/p7_tiers.mjs — landed from another session, was wired into ops/check.mjs, and this gate
   said nothing. A registry that only notices half the tree is a registry that reports a gap as
   coverage. */
const onDisk = [
  ...readdirSync(p('gates')).filter(f => f.endsWith('.mjs')).map(f => 'gates/' + f),
  ...readdirSync(p('ops')).filter(f => f.endsWith('.mjs')).map(f => 'ops/' + f),
];
corpus.gateFilesOnDisk = onDisk.length;

const declared = new Set([...CHECKS.map(c => c.file), ...NOTRUN.map(c => c.file),
                          ...Object.keys(REG._notRegisteredAndWhy || {})]);

for (const f of onDisk) {
  if (/(^|\/)cal_/.test(f)) continue;                      /* calibrations are reached via calibratedBy */
  if (!declared.has(f))
    find('H1a', 'every check file on disk is either registered with a tier or explicitly not run',
      f, 'present on disk and absent from gates/checks.json',
      'Add it to `checks` with a tier and a dimension, or to `_notRegisteredAndWhy` with a reason. A check nobody registered is a check nobody runs, and it reads the same as a check that passed.');
}
for (const c of CHECKS) {
  if (!existsSync(p(c.file)))
    find('H1b', 'every registered check has a file on disk', c.file,
      'gates/checks.json declares it and the file does not exist',
      'Restore the file or remove the entry. This is the ops/check.mjs PKG bug in registry form: a declared check whose file is missing must fail loudly, never silently.', 'P0');
}

/* H1c — THE EXEMPTION TABLE, WALKED THE OTHER WAY. GATES-11, 16 September 2026.
   H1a fires for a file on disk with no row. Nothing fired for a ROW WITH NO FILE, and twenty of
   the forty-one rows in `_notRegisteredAndWhy` named files deleted in the probe sweep of
   18 August 2026. A row here is what declares a check file exempt from H1a, so a row whose file
   is gone exempts nothing — Observation 326 — and half the table read as coverage of work that
   had already been deleted. The count prints in the corpus line either way, so a clean run is a
   measurement rather than a silence. */
{
  const rows = Object.keys(REG._notRegisteredAndWhy || {});
  const orphaned = rows.filter(f => !existsSync(p(f)));
  corpus.exemptionRows = (rows.length - orphaned.length) + ' of ' + rows.length;
  if (orphaned.length)
    find('H1c', 'every declared exemption names a file on disk', 'gates/checks.json',
      orphaned.length + ' of ' + rows.length + ' rows in `_notRegisteredAndWhy` name a file that is not there: ' + orphaned.join(' '),
      'Delete the rows. A declared exemption for a file nobody has exempts nothing, and its reason text reads as coverage of work that has already been deleted. Keep the reasons in the file\'s _notRegisteredRemoved_ note if they are worth keeping.');
}

/* --------------------------------------------------- H2 · tier and dimension declared, valid */

/* Tiers are the runner's own two — 1 is ops/check.mjs, 2 is ops/audit.mjs — read off the
   registry rather than off checks.json's budget keys, which still name the retired T0-T3
   model. Comparing a check's tier against a list of budget names is how a valid tier could
   read as an invalid one. */
const TIERS = [...new Set(CHECKS.map(c => c.tier))].filter(t => t === 1 || t === 2);
const DIMS = Object.keys(REG.dimensions || {});
for (const c of CHECKS) {
  if (!TIERS.includes(c.tier))
    find('H2a', 'every check declares one of the four runner tiers', c.file,
      'tier is ' + JSON.stringify(c.tier) + ', not one of ' + TIERS.join(' '),
      'Set `tier` to T0, T1, T2 or T3. An unrecognised tier means the runner never dispatches this check and nothing says so.', 'P0');
  if (!DIMS.includes(c.dimension))
    find('H2b', 'every check declares one of the nine dimensions', c.file,
      'dimension is ' + JSON.stringify(c.dimension),
      'Set `dimension` to one of: ' + DIMS.join(' ') + '. The reporter groups by dimension, so an empty group is how a coverage gap becomes visible.');
}

/* ------------------------------------------------- H3 · calibration exists and is not stale */

/* WHICH CHECKS OWE A CALIBRATION, and why that is not all of them. Scoped 2026-08-14, in the
   same edit that repointed this gate from checks.json's 18 rows to registry.mjs's 136.

   Tier 1 is the seven that run on every change; nothing there may be uncalibrated, and that
   ratchet is per-row and P1. Tier 2 is the audit pass, and 120 of its 129 rows carry no
   calibration — overwhelmingly one-mechanism browser probes. Printing 120 findings restates
   ONE fact 120 times, and a gate whose output is mostly one repeated fact is a gate people
   stop reading. So the tier-2 gap is reported ONCE, as a measured count, with the ids named
   in the finding so it is still actionable. The distinction is deliberate and it is written
   here rather than left as a filter somebody later reads as an oversight. */
const UNCAL2 = CHECKS.filter(c => c.tier !== 1 && !c.calibratedBy && !/(^|\/)cal_/.test(c.file));
if (UNCAL2.length)
  find('H3d', 'the uncalibrated share of the audit pass is measured, not assumed',
    'gates/registry.mjs',
    UNCAL2.length + ' of ' + CHECKS.filter(c => c.tier !== 1).length + ' tier-2 checks declare no calibration: ' +
      UNCAL2.map(c => c.id).sort().join(' '),
    'Calibrate the ones whose green is load-bearing. This is one finding rather than ' + UNCAL2.length +
      ' because it is one fact; the ids are here so it stays a work list.', 'P2');

for (const c of CHECKS) {
  if (!c.calibratedBy) {
    if (c.tier !== 1) continue;                       /* counted once, above */
    find('H3a', 'a check that has never failed is not evidence — every check ships a calibration',
      c.file, 'no calibration is declared for this check',
      'Write a cal_*.mjs that breaks the thing this check watches and confirm the check goes red NAMING THE REAL CAUSE. Until then this check\'s green is an assumption. Tier 1 runs on every change, so this one is not optional.');
    continue;
  }
  if (!existsSync(p(c.calibratedBy))) {
    find('H3b', 'a declared calibration exists on disk', c.file,
      'calibratedBy points at ' + c.calibratedBy + ', which does not exist',
      'Write it or clear the field. A calibration named but absent is worse than none — it reads as covered.', 'P0');
    continue;
  }
  const gm = mtime(c.file), cm = mtime(c.calibratedBy);
  const day = t => new Date(t).toISOString().slice(0, 10);
  /* Compare calendar DAYS, not milliseconds. Saving a gate 51 seconds after its calibration is
     not staleness, and reporting it as such — with two identical dates as the evidence — is a
     finding that refutes itself in its own text. honest.mjs did that to its own calibration on
     the day both were written. */
  if (gm && cm && day(cm) < day(gm))
    find('H3c', 'a calibration is newer than the check it proves', c.calibratedBy,
      c.file + ' changed ' + day(gm) + '; its calibration ' + c.calibratedBy + ' last changed ' + day(cm),
      'Re-run the calibration and update it to cover whatever the check grew. This is exactly how cal_spacing came to be recorded 3/3 while running 2/3: the gate moved and its proof did not.');
}

/* ---------------------------- H4 · the calibration can actually START (the three that crash) */

/* The same analysis over the CHECKS as over the calibrations. The first version ran it on
   calibratedBy only, so gates/integrity.mjs — a registered T2 check that dies on the first line
   with ENOENT reading the deleted repo/apps-script/Code.gs — was a P0 in a calibration and
   invisible in a gate. Same defect, same file, two different verdicts, which is exactly the
   inconsistency this rig exists to remove. */
const calFiles = [...new Set([...CHECKS.map(c => c.calibratedBy), ...CHECKS.map(c => c.file)]
  .filter(Boolean).filter(f => f.endsWith('.mjs')))];
for (const cf of calFiles) {
  const src = read(cf); if (src === null) continue;
  const ast = parse(src, cf); if (!ast) continue;
  corpus.calibrationsParsed++;

  /* A calibration that names a file which no longer exists cannot run its cases. It does not
     fail politely: it throws — at import if the read is top-level, at case 1 if the read is in
     the loop — prints a stack trace, and the gate it was supposed to prove is left silently
     uncalibrated with nothing reporting that. Three calibrations in this tree do this today,
     all of them naming repo/apps-script/Code.gs, which was deleted with the Apps Script
     backend. Rather than guess where the read happens, resolve every static path the file
     builds and check it exists — the path being dead is the defect, wherever it is read. */
  const consts = new Map();                              /* NAME -> resolved static path string */
  const decls = [];
  walk.simple(ast, { VariableDeclarator(d) {
    if (d.id.type === 'Identifier' && d.init) decls.push([d.id.name, d.init]);
  }});
  /* Every calibration derives its root the same way — `process.env.BSI_ROOT ? resolve(...) :
     resolve(dirname(fileURLToPath(import.meta.url)), '..')` — which is not a static string, so
     a single pass leaves ROOT unresolved and every path built from it unresolved with it. Seed
     the root names to the package root and bind twice, so `join(REPO, 'apps-script/Code.gs')`
     resolves. Missing this is why the first run of this check caught one of the three dead
     calibrations and reported the other two as fine. */
  for (const [n] of decls) if (/^(ROOT|PKG|BASE|BSI_ROOT)$/.test(n)) consts.set(n, '');
  for (let pass = 0; pass < 2; pass++)
    for (const [name, init] of decls) {
      if (/^(ROOT|PKG|BASE|BSI_ROOT)$/.test(name)) continue;
      const lit = staticString(init, consts);
      if (lit !== null) consts.set(name, lit);
    }
  /* A path the calibration CREATES is not a dead reference. Collect every identifier that is
     written before it is read — scratch files, fixtures a case builds — and skip them. Without
     this the check fires on its own calibration's scratch file, which is a false positive, and
     a gate that cries wolf gets switched off. Found by cal_honest.mjs on its first honest run. */
  const written = new Set();
  walk.simple(ast, { CallExpression(node) {
    const n = node.callee.type === 'Identifier' ? node.callee.name
            : node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier' ? node.callee.property.name : '';
    if (!/^(writeFileSync|writeFile|appendFileSync|mkdirSync|cpSync|copyFileSync|symlinkSync)$/.test(n)) return;
    const target = n === 'copyFileSync' || n === 'cpSync' ? node.arguments[1] : node.arguments[0];
    if (target && target.type === 'Identifier') written.add(target.name);
  }});

  /* Same idea one step further: a path that is only ever read INSIDE an existsSync() guard
     cannot throw, so a missing file there is a branch that does not run, not a crash. The
     first version of this assertion did not check for the guard and reported gates/
     portready.mjs — which wraps its whole Code.gs block in `if (existsSync(gsFile))` and had
     already been migrated to the Netlify backend — as a P0 that would "throw and run zero
     cases". It would not. Narrowed 31 July 2026 after checking the source rather than
     editing the gate to satisfy the rule. */
  const guarded = new Set();
  walk.simple(ast, { CallExpression(node) {
    const n = node.callee.type === 'Identifier' ? node.callee.name
            : node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier' ? node.callee.property.name : '';
    if (n !== 'existsSync') return;
    const a = node.arguments[0];
    if (a && a.type === 'Identifier') guarded.add(a.name);
    /* existsSync(join(REPO, 'apps-script/Code.gs')) — guard the constant it resolves from */
    if (a && a.type === 'CallExpression') walk.simple(a, { Identifier(id) { guarded.add(id.name); } });
  }});

  const seen = new Set();
  for (const [name, val] of consts) {
    if (written.has(name)) continue;
    if (guarded.has(name)) continue;
    if (!/[/\\]/.test(val)) continue;                    /* not a path                          */
    if (/^https?:/.test(val)) continue;
    const rel = val.replace(new RegExp('^' + ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/?'), '')
                   .replace(/^\.?\/+/, '');
    if (!rel || seen.has(rel)) continue;
    if (!/^(repo|gates|ops|netlify|preview|docs)\//.test(rel)) continue;
    seen.add(rel);
    if (!existsSync(p(rel)))
      find('H4', 'a calibration only names files that exist — otherwise it throws instead of running',
        cf, '`' + name + '` resolves to ' + rel + ', which does not exist',
        'Delete the cases that need it, or point them at a file that is still here. As written this calibration throws, runs zero cases, and the gate it proves reads as calibrated because nothing checks that its calibration finished.', 'P0');
  }

  /* H4b · a calibration invokes its gate through an argv array, never a command STRING.
     On 31 July 2026 cal_drift read 5/5 in the container and 0/5 on the laptop on the same
     day, from the same source. The package root on the laptop is "Badger Supports (2)/…";
     `execSync(`node ${path}`)` hands that to /bin/sh, the parens are a syntax error, the
     gate never runs, and `catch (e) { return String(e.stdout || '') }` turns the crash into
     an empty string — so every case reports MISSED and the calibration reports that the gate
     caught nothing. A calibration that reports a different score depending on where the
     folder sits is not evidence in either direction, and NOTHING IN THE OUTPUT SAID WHICH
     RUN YOU WERE LOOKING AT. Quoting the interpolation fixes this instance; an argv array
     removes the shell from the path entirely and closes the class. execFileSync/spawnSync
     with process.execPath is the shape — see gates/cal_placeholders.mjs. */
  {
    const SHELL_FNS = new Set(['exec', 'execSync']);
    const EXEC_FNS = /^(exec|execSync|execFile|execFileSync|spawn|spawnSync)$/;
    const bad = [];
    walk.simple(ast, { CallExpression(n) {
      const c = n.callee;
      /* BARE IDENTIFIER ONLY. The first version of this also matched member calls, and
         `re.exec(html)` — RegExp.prototype.exec — made it report eight gates as building
         shell commands, none of which import child_process at all. A rule that fires on
         the wrong thing gets waved through, which is worse than not having it. The exec
         family is imported and called by bare name everywhere in this repo. */
      const fn = c.type === 'Identifier' ? c.name : null;
      if (!fn || !EXEC_FNS.test(fn)) return;
      const arg0 = n.arguments[0];
      /* A template literal or a concatenation in argv[0] is a command being assembled as
         text. A bare execSync/exec is shelled by definition whatever its argument shape. */
      const assembled = arg0 && (arg0.type === 'TemplateLiteral' || arg0.type === 'BinaryExpression');
      if (SHELL_FNS.has(fn) || assembled)
        bad.push(fn + '() at line ' + (src.slice(0, n.start).split('\n').length));
    }});
    if (bad.length)
      find('H4b', 'a calibration invokes its gate through an argv array, never a command string',
        cf, bad.length + ' call(s) build a shell command: ' + bad.join(' · '),
        'Use execFileSync(process.execPath, [gatePath], { encoding: "utf8", env: { ...process.env, BSI_ROOT: ROOT } }). An argv array never reaches a shell, so no character in any path can change what runs. Quoting the interpolation only fixes the paths you thought of.', 'P0');
  }

  /* A calibration that measures the clean tree and then never COMPARES against it is not
     measuring a delta — it is testing an absolute threshold, and a tree with pre-existing
     findings makes every case's verdict a foregone conclusion. cal_coverage does this: it
     binds the clean count and uses it only inside a console.log, so its two PASSes are
     produced identically by a gate hardcoded to notice nothing. Verified by experiment,
     31 July 2026. */
  /* A BASELINE IS A MEASURED VALUE, NEVER A FUNCTION. gates/drift.mjs declares
     `const clean = u => u.replace(...)` — a URL tidier — and the name alone made this rule
     report it as a baseline that is measured and never compared. It is not a baseline at all;
     a function is called, and a call is not a comparison, so the rule could never be
     satisfied however the gate was written. Narrowed 31 July 2026 after reading drift.mjs
     rather than renaming its variable to please the check. */
  const isMeasured = d => d.init && d.init.type !== 'ArrowFunctionExpression' &&
    d.init.type !== 'FunctionExpression' && d.init.type !== 'ClassExpression';
  const baselineNames = [];
  for (const n of ast.body) {
    if (n.type !== 'VariableDeclaration') continue;
    for (const d of n.declarations) {
      if (d.id.type === 'Identifier' && /^(clean|baseline|before|base)$/i.test(d.id.name) && isMeasured(d))
        baselineNames.push(d.id.name);
    }
  }
  /* also catch the `try { const clean = ... }` shape cal_coverage actually uses */
  walk.simple(ast, { VariableDeclarator(d) {
    if (d.id.type === 'Identifier' && /^(clean|baseline|before)$/i.test(d.id.name) && isMeasured(d) &&
        !baselineNames.includes(d.id.name))
      baselineNames.push(d.id.name);
  }});
  /* WHAT A BASELINE IS COMPARED *THROUGH*, added 3 September 2026.
     The walk below asked whether the baseline IDENTIFIER itself sits inside a comparison, and
     that is one shape of the right question. A stronger comparison than `>` does not look like
     one: gates/cal_inplace.mjs measures the clean run, turns it into the SET of finding lines it
     printed, and requires every case to add a line that set does not hold — a set difference,
     which is a per-line delta rather than a delta on a count. The identifier appears once, as an
     argument, and the rule reported it as never compared. Same shape in ops/suite_taxonomy.mjs,
     where the clean read is turned into the list of categories already in use and that list is
     what every later decision is made against.
     So the value is FOLLOWED one hop: a variable initialised from an expression that mentions a
     baseline carries the baseline's standing, and a comparison or a membership test on either
     satisfies the rule. One hop, not transitively — a rule that follows a value forever ends up
     satisfied by anything, which is the failure this whole file is written against. */
  const MEMBERSHIP = /^(has|includes|some|every|find|findIndex|filter|indexOf|delete|get)$/;
  const derivedNames = [];
  walk.simple(ast, { VariableDeclarator(d) {
    if (d.id.type !== 'Identifier' || !d.init) return;
    if (baselineNames.includes(d.id.name) || derivedNames.includes(d.id.name)) return;
    const init = src.slice(d.init.start, d.init.end);
    if (baselineNames.some(bn => new RegExp('\\b' + bn + '\\b').test(init))) derivedNames.push(d.id.name);
  }});
  const COMPARISON = new Set(['<', '>', '<=', '>=', '==', '===', '!=', '!==']);
  const NAMES = [...baselineNames, ...derivedNames];
  for (const bn of baselineNames) {
    let usedInComparison = false, usedAtAll = 0;
    walk.ancestor(ast, { Identifier(node, _st, anc) {
      if (!NAMES.includes(node.name)) return;
      if (node.name !== bn && !derivedNames.includes(node.name)) return;
      const parent = anc[anc.length - 2];
      if (parent && parent.type === 'VariableDeclarator' && parent.id === node) return;   /* the declaration */
      if (parent && parent.type === 'MemberExpression' && parent.property === node) return;
      usedAtAll++;
      /* String concatenation is also a BinaryExpression, so `'baseline: ' + clean` would read
         as a comparison if the operator were not checked. That is precisely how cal_coverage's
         only use of its clean baseline — printing it — passed for a comparison. */
      for (const a of anc) {
        if (a.type === 'BinaryExpression' && COMPARISON.has(a.operator)) usedInComparison = true;
        /* A membership test against the clean run is a comparison against the clean run, and a
           per-line one at that. `baseLines.has(l)`, `usedTypes.includes(id)`. */
        if (a.type === 'CallExpression' && a.callee.type === 'MemberExpression'
            && a.callee.property.type === 'Identifier' && MEMBERSHIP.test(a.callee.property.name))
          usedInComparison = true;
        /* AN `if` COUNTS FOR THE BASELINE ITSELF AND NOT FOR ANYTHING MADE FROM IT, and that
           asymmetry is the other half of following the value. `if (baseline)` is the shape this
           arm was written for and it stays. `if (!bm)`, where bm is a regex match ON the
           baseline, asks whether the clean run printed a findings line at all — a liveness test,
           not a delta — and if a derived name inherited the arm, one of those anywhere in the
           file would satisfy the rule for every case in it. Measured 3 September 2026 by
           mutating gates/cal_inplace.mjs back to an absolute test: with the arm inherited the
           rule stayed silent, and with it withheld the rule named the file. */
        if (a.type === 'IfStatement' && a.test !== undefined && node.name === bn) usedInComparison = true;
      }
    }});
    if (usedAtAll > 0 && !usedInComparison)
      find('H5', 'a calibration compares against its own clean run, never against an absolute threshold',
        cf, '`' + bn + '` is measured from the clean tree and then only printed — it is never compared',
        'Make each case assert a DELTA against `' + bn + '` (did this case change the number?) instead of asking whether the number is above zero. On a tree that already carries findings, an absolute threshold passes every positive case and fails every negative one no matter what the gate does.', 'P0');
  }
}

/* --------------------------------------------------------- H6 · ROUTES lists against the app */

const regTxt = read('repo/modules/registry.json');
const appTxt = read('repo/assets/js/app.js');
const realRoutes = new Set(['#/home', '#/signin', '#/account', '#/announcements', '#/events', '#/admin']);
if (regTxt) {
  try {
    const reg = JSON.parse(regTxt);
    const mods = Array.isArray(reg) ? reg : (reg.modules || []);
    for (const m of mods) if (m && m.id) realRoutes.add('#/module/' + m.id);
    const areas = new Set(mods.map(m => m && m.area).filter(Boolean));
    for (const a of areas) realRoutes.add('#/area/' + a);
  } catch (e) {
    find('H6a', 'the module registry must parse for route derivation to be possible',
      'repo/modules/registry.json', 'JSON parse failed: ' + e.message,
      'Fix the JSON. Route coverage cannot be derived without it, and a derived list is the only kind that cannot drift.', 'P0');
  }
}
if (appTxt) {
  const block = appTxt.match(/ADMIN_PANES\s*=\s*\[([\s\S]*?)\n\s*\]/);
  if (block) for (const m of block[1].matchAll(/\bid\s*:\s*["']([a-z0-9_-]+)["']/gi)) realRoutes.add('#/admin/' + m[1]);
  else find('H6b', 'the admin pane list must be derivable from the app', 'repo/assets/js/app.js',
    'no ADMIN_PANES array literal found',
    'Keep ADMIN_PANES as a literal array the gate can read, or export the pane ids. A hand-maintained copy of a list that already exists is the defect class this repo has been bitten by four times.');
}
corpus.routesDerived = realRoutes.size;

const EXFILE = JSON.parse(read('gates/route-exemptions.json') || '{}');
const EXEMPT = EXFILE.exempt || {};
/* A GATE THAT READS THE MANIFEST IS NOT A GATE WITH A SHORT LIST. Added 2026-08-14 with
   gates/routelist.mjs. Six gates hand-carried the same admin addresses; they take them from
   gates/routes.json now, so those routes are not literals in their source any more and this
   loop would report every one of them as missing — 6 gates x 20 addresses of pure noise, for
   a change that makes the coverage MORE reliable rather than less.

   The rule H6 is really enforcing is "no gate can silently miss a route". A gate deriving its
   list from the one manifest cannot miss one by omission, which is a stronger guarantee than
   a literal that somebody has to remember to edit. So it is credited with what the manifest
   holds, and it is exempt from H6e for the same reason: the list IS enumerable, it is just
   enumerable from a file rather than from this file. This is the ONLY non-literal source that
   earns that credit, and it earns it because gates/route_manifest.mjs asserts the manifest is
   complete against ADMIN_PANES — without that check on the other end this would be a hole. */
let MANIFEST_ROUTES = [];
try { MANIFEST_ROUTES = JSON.parse(read('gates/routes.json') || '{}').routes || []; } catch (e) {}
/* TWO WAYS TO REACH THE ONE MANIFEST, AND BOTH EARN THE SAME CREDIT. Corrected 3 September 2026.
   Only the `routelist.mjs` import was recognised, so the gate with the STRONGEST derivation in
   this harness was the one reported as having no enumerable list at all, at P0, on every run:
   gates/render.mjs reads gates/routes.json itself and walks ALL of it, every address, not just
   the admin half the helper hands out. The rule H6e defends is "no gate can silently miss a
   route"; a gate whose list IS the manifest cannot, and the paragraph above already says so in
   those words. The finding was right about the mechanism it looked for and wrong about the
   sentence it defends, so the DERIVATION is what changes — never the finding, and never the
   file it accused.
   Both halves are required, so a gate that merely mentions the manifest in a comment does not
   collect the credit: the path as a string literal, and a read of its `routes`. */
const readsManifest = src => /from\s+['"]\.\/routelist\.mjs['"]/.test(src)
  || (/(['"])routes\.json\1/.test(src) && /\.routes\b/.test(src));

for (const c of CHECKS) {
  const src = read(c.file); if (!src) continue;
  const derived = readsManifest(src)
    ? MANIFEST_ROUTES.filter(r => /adminRoutes\s*\(/.test(src) ? (r === '#/admin' || r.startsWith('#/admin/')) : true)
    : [];
  const lists = [...src.matchAll(/\b(ROUTES|ADMIN_ROUTES)\s*=\s*\[([\s\S]*?)\]/g)];
  if (!lists.length) {
    /* Mirrors H7c. Without this, replacing a 33-route literal with `const ROUTES = build()`
       makes the gate walk two routes and LOWERS honest.mjs's finding count by one — the
       coverage vanishes and the meta-gate reports an improvement. Measured 31 July 2026.

       NARROWED 31 July 2026, after checking all five gates it accused rather than editing
       them to satisfy it. The old test was `mentions playwright && mentions a hash route &&
       has no const named ROUTES`, and it was wrong about every one of them:

         · gates/honest.mjs      — flagged ITSELF. The only occurrence of the word
                                   "playwright" in this file is the detection regex on this
                                   very line, and the `#/` came from its own route analysis.
                                   It opens no browser: zero goto(), zero location.hash writes.
         · gates/verify_v8.mjs   — 111 go() calls with STRING LITERALS and 7 literal route
                                   arrays. Every route it visits is readable in the source.
         · gates/roundtrip.mjs   — 12 literal go() calls, no variable navigation at all.
         · gates/quiz.mjs        — three inline addresses in a scripted quiz flow, no list.
         · gates/states.mjs      — has a literal list; it is called SURFACES, not ROUTES.

       The defect actually named in the fix text is "a list built at runtime cannot be
       enumerated". That is what is tested now: a gate fires only if it navigates using a
       NON-LITERAL route AND carries no literal array of hash routes anywhere in its source.
       `const ROUTES = build()` followed by `for (const r of ROUTES) go(r)` still fires; a
       gate whose routes are literals at the call site cannot silently drop one, whatever
       the variable holding them is called. A rule that fires on five gates that are all
       fine gets waved through, and then it is not protecting anything. */
    let navVariable = 0, litRouteArrays = 0;
    let ast6 = null;
    try { ast6 = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' }); } catch (e) {}
    if (ast6) {
      const isRouteLit = n => n && n.type === 'Literal' && /^#\//.test(String(n.value));
      /* ONLY AN ITERATION-BOUND ROUTE COUNTS AS A LIST. The first version of this narrowing
         counted any Identifier argument and still accused gates/roundtrip.mjs, whose two
         "variable" sites are `async function go(page, hash, ms)` and `reloadTo(page, hash)`
         forwarding their own PARAMETER — the caller passes a literal at all twelve call
         sites. Parameter forwarding is not a route list; iterating a collection is. */
      const iterBound = new Set();
      walk.simple(ast6, {
        ForOfStatement(n) {
          if (n.left.type === 'VariableDeclaration')
            for (const d of n.left.declarations) if (d.id.type === 'Identifier') iterBound.add(d.id.name);
          else if (n.left.type === 'Identifier') iterBound.add(n.left.name);
        },
        ForInStatement(n) {
          if (n.left.type === 'VariableDeclaration')
            for (const d of n.left.declarations) if (d.id.type === 'Identifier') iterBound.add(d.id.name);
        },
        CallExpression(n) {
          const m = n.callee.type === 'MemberExpression' && n.callee.property.type === 'Identifier'
            ? n.callee.property.name : null;
          if (!m || !/^(forEach|map|flatMap)$/.test(m)) return;
          const cb = n.arguments[0];
          if (cb && (cb.type === 'ArrowFunctionExpression' || cb.type === 'FunctionExpression') &&
              cb.params[0] && cb.params[0].type === 'Identifier') iterBound.add(cb.params[0].name);
        }
      });
      walk.simple(ast6, {
        ArrayExpression(n) { if (n.elements.some(isRouteLit)) litRouteArrays++; },
        CallExpression(n) {
          const nm = n.callee.type === 'Identifier' ? n.callee.name : null;
          if (!nm || !/^(go|nav|visit|goto|route)$/i.test(nm)) return;
          if (!n.arguments.length) return;
          if (n.arguments.some(isRouteLit)) return;              /* literal call site        */
          if (n.arguments.some(a => a.type === 'Identifier' && iterBound.has(a.name))) navVariable++;
        },
        AssignmentExpression(n) {
          const l = n.left;
          const isHash = l.type === 'MemberExpression' && l.property.type === 'Identifier' &&
            l.property.name === 'hash';
          if (isHash && n.right.type === 'Identifier' && iterBound.has(n.right.name)) navVariable++;
        },
        /* THE IDIOM THIS REPO ACTUALLY USES. Nearly every browser gate navigates with
           `page.evaluate(x => { location.hash = x; }, r)` — the route crosses into the page
           as a trailing ARGUMENT and the assignment inside names the callback's parameter,
           never the loop variable. Without this arm the rule missed the real defect: a
           spacing.mjs with `const ROUTES = buildRoutes()` was caught only because that file
           happens to sit in route-exemptions.json, and it reported "0 site(s)" while doing
           so. Verified by building that exact defect on 31 July 2026. */
        CallExpression(n) {
          const m = n.callee.type === 'MemberExpression' && n.callee.property.type === 'Identifier'
            ? n.callee.property.name : null;
          if (!m || !/^(evaluate|goto|waitForFunction)$/.test(m)) return;
          const passesIterRoute = n.arguments.some(a => a.type === 'Identifier' && iterBound.has(a.name));
          if (!passesIterRoute) return;
          const cb = n.arguments[0];
          const body = cb && (cb.type === 'ArrowFunctionExpression' || cb.type === 'FunctionExpression')
            ? src.slice(cb.start, cb.end) : '';
          if (m !== 'evaluate' || /location\.hash|\.hash\s*=/.test(body)) navVariable++;
        }
      });
    }
    const listBuiltAtRuntime = navVariable > 0 && litRouteArrays === 0;
    if ((listBuiltAtRuntime || EXEMPT[c.file] || EXEMPT[c.id]) && !derived.length)
      find('H6e', 'a route-walking gate exposes its route list as a literal array', c.file,
        'it navigates with a route variable (' + navVariable + ' site(s)) and carries no literal array of routes this gate can read',
        'Keep the list as a literal. A list built at runtime cannot be enumerated, so route coverage silently drops to whatever the code happens to visit — and the finding count goes DOWN, which reads as an improvement.', 'P0');
    continue;
  }
  corpus.routeListsCompared++;
  const has = new Set(derived);
  for (const l of lists) for (const m of l[2].matchAll(/["'`](#\/[^"'`]*)["'`]/g)) has.add(m[1]);
  const entry = EXEMPT[c.file] || EXEMPT[c.id];
  if (entry && !entry.reason)
    find('H6d', 'an exempted route carries a written reason', 'gates/route-exemptions.json',
      c.file + ' has an exemption list and no `reason`',
      'Write one sentence saying why this gate does not walk those routes. An untested area with a written reason is a decision; without one it is an oversight that looks like a decision.');
  const exempt = new Set((entry && entry.routes) || []);
  const missing = [...realRoutes].filter(r => !has.has(r) && !exempt.has(r)).sort();
  if (missing.length)
    find('H6', 'every route the app can render appears in every route-walking gate\'s list',
      c.file, missing.length + ' route(s) absent from its ROUTES list: ' + missing.join(' '),
      'Add them, or list them in gates/route-exemptions.json with a reason. A route in no gate\'s list is a page nothing has ever looked at, and it will read as covered.');
  const gone = [...has].filter(r => !realRoutes.has(r) && !/\/[^/]+\/[^/]+$/.test(r) && !r.includes(':'));
  if (gone.length)
    find('H6c', 'a gate\'s route list contains no route the app cannot render', c.file,
      'route(s) the app no longer has: ' + gone.join(' '),
      'Remove them. A gate walking a dead route spends time proving nothing and its pass count stays reassuringly high.', 'P2');
}

/* ------------------------------------------- H7 · every action the router dispatches is tiered */

const MEAS = JSON.parse(read('gates/measured.json') || '{"figures":[]}');
const figure = id => (MEAS.figures || []).find(f => f.id === id);
const MEAS_DATE = MEAS.recorded + ', ' + MEAS.machine;

const apiTxt = read('netlify/functions/api.mjs');
/* THE ACTION FILES ARE READ OFF THE DISK, NOT LISTED HERE. GATES-5B, 16 September 2026.
   This was five hardcoded paths and netlify/actions/ held five files, so it looked complete.
   It was four of them plus the router: `usage.mjs` was added on 16 September and nobody
   remembered this line, so logUse, adminResourceUsage and adminResourceUsageCsv were outside
   every tier and shape assertion this gate makes about "every action" — 122 of 125 — and the
   arithmetic it prints about the action table was wrong by exactly those three. The gate's own
   H7e finding said so and named this as one of the two possible causes: "this gate's table
   detection is missing a file, in which case some actions are being checked by nothing."
   A directory read cannot forget the next file. */
const actionFiles = ['netlify/functions/api.mjs'].concat(
  (() => {
    try {
      return readdirSync(join(ROOT, 'netlify/actions'))
        .filter(n => n.endsWith('.mjs')).sort().map(n => 'netlify/actions/' + n);
    } catch (e) { return []; }
  })());
const VALID_TIERS = ['public', 'user', 'admin', 'area', 'super'];
/* Each route entry is `name: { tier: "...", run() {...} }`. A regex over this is not good
   enough — the handler bodies contain braces, strings and object literals of their own, and a
   brace-counting regex silently mis-slices them. Parse it.

   The rule being enforced: an entry with a missing or MISSPELT tier is a perfectly valid
   object literal, so nothing at runtime rejects it. The router's checks are positive `===`
   tests, so such an entry falls through every one and lands at the admin-equivalent default.
   Against `admin` that is identical and harmless. Against `super` and `area` it is FAIL-OPEN:
   every director gets in where one super admin should, and the directorate scope check never
   runs at all. `"supper"` and `"aera"` are the two typos that matter. */
if (apiTxt) {
  /* THE TABLE NAMES ARE A SHAPE, NOT A LIST — same correction as actionFiles above, and made
     in the same edit, because the list was wrong in both places at once. This was five literal
     names; `usageRoutes` was the sixth and was not among them, so even once the file was being
     read its three actions were still invisible. The convention the backend actually follows
     is `<area>Routes` beside the router's own `ROUTES`. */
  const TABLES = /^(ROUTES|[a-z][A-Za-z0-9]*Routes)$/;
  for (const f of actionFiles) {
    const src = read(f); if (!src) continue;
    const ast = parse(src, f); if (!ast) continue;
    const tables = [];
    walk.simple(ast, {
      VariableDeclarator(d) {
        if (d.id.type === 'Identifier' && TABLES.test(d.id.name) && d.init && d.init.type === 'ObjectExpression')
          tables.push(d.init);
      }
    });
    if (!tables.length) {
      find('H7c', 'the router\'s action table must be findable from source', f,
        'no route table object literal found (looked for ' + TABLES.source + ')',
        'Keep the table as a named object literal. If it is built dynamically, nothing can enumerate the actions, and every tier assertion below silently checks zero of them — which reads exactly like every action passing.', 'P0');
      continue;
    }
    for (const tbl of tables) for (const prop of tbl.properties) {
      if (prop.type !== 'Property') continue;                       /* ...spread of another table */
      const name = prop.key.type === 'Identifier' ? prop.key.name
                 : prop.key.type === 'Literal' ? String(prop.key.value) : null;
      if (!name) continue;
      if (!prop.value || prop.value.type !== 'ObjectExpression') {
        /* `deleteAllEvents: makeRoute(...)` is a dispatchable action with no readable tier. The
           first version skipped it BEFORE incrementing the counter, so it was uncounted,
           untiered and unflagged all at once — and H7e's count-match check stayed green. */
        find('H7f', 'every route-table entry is a plain object literal with a declared tier', f,
          'action `' + name + '` is built by a call or spread rather than declared',
          'Write it as `{ tier: "...", run(...) }`. An entry the rig cannot read is an action nothing checks the permission of, and by this file\'s own H7a rule that is fail-open against super and area.', 'P0');
        corpus.actionsParsed++;
        continue;
      }
      corpus.actionsParsed++;
      const tierProp = prop.value.properties.find(q =>
        q.type === 'Property' && ((q.key.type === 'Identifier' && q.key.name === 'tier') ||
                                  (q.key.type === 'Literal' && q.key.value === 'tier')));
      if (!tierProp)
        find('H7a', 'every action in the router declares a tier', f,
          'action `' + name + '` has no tier',
          'Give it one of ' + VALID_TIERS.join(' ') + '. The router does NOT refuse an untiered action — it refuses an action that is not in the table. An action in the table with no tier dispatches at admin-equivalent, which is fail-OPEN against super and area.', 'P0');
      else if (tierProp.value.type !== 'Literal' || typeof tierProp.value.value !== 'string')
        find('H7d', 'an action\'s tier is a plain string literal', f,
          'action `' + name + '` computes its tier rather than declaring one',
          'Write the tier as a literal. A computed tier cannot be read by any gate, so the tier matrix in A3 would have to trust it — and a permission nothing can enumerate is a permission nobody checks.', 'P0');
      else if (!VALID_TIERS.includes(tierProp.value.value))
        find('H7b', 'an action\'s tier is spelt correctly', f,
          'action `' + name + '` declares tier ' + JSON.stringify(tierProp.value.value),
          'A misspelt tier is not rejected anywhere. `"supper"` dispatches to every director instead of one super admin; `"aera"` skips the directorate scope check entirely. Correct the spelling.', 'P0');
    }
  }
  const expectActions = figure('action_count');
  if (expectActions && corpus.actionsParsed !== expectActions.value)
    find('H7e', 'the number of actions the rig can see matches the measured count',
      'netlify/functions/api.mjs',
      'enumerated ' + corpus.actionsParsed + ' actions; gates/measured.json records ' + expectActions.value + ' (' + MEAS_DATE + ')',
      'Either an action was added or removed — update gates/measured.json with today\'s date — or this gate\'s table detection is missing a file, in which case some actions are being checked by nothing. Do not update the number without confirming which.');
}

/* -------------------------------------------------------- H8 · the no-hard-waits ratchet */

let wft = 0;
for (const f of readdirSync(p('gates')).filter(f => f.endsWith('.mjs')))
  wft += ((read('gates/' + f) || '').match(/waitForTimeout\s*\(/g) || []).length;
const ceiling = (figure('waitfortimeout_gates') || {}).value;
if (typeof ceiling === 'number' && wft > ceiling)
  find('H8', 'the number of hard waits in the rig never goes up', 'gates/',
    wft + ' waitForTimeout call sites, ceiling is ' + ceiling + ' (' + MEAS.recorded + ')',
    'Replace the new ones with web-first assertions, or page.clock for anything time-based. Then lower the ceiling in gates/measured.json. The ceiling ratchets DOWN only — that is what stops the 35-minute suite re-growing.', 'P0');

/* ------------------------------------- H9 · RETIRED 25 August 2026 */
/* H9a and H9b both read gates/verify_v8.mjs, which the 18 August tidy-up (b16c67a) deleted. The
   read was guarded by `if (v8)`, so both checks have been silently absent since — coverage that
   reads as coverage. Retired rather than repaired: the suite they measured no longer exists. The
   RULE they enforced is still worth having, so if a self-counting suite is ever written again,
   bring H9 back in the same edit as that suite. */

const v8 = null;
if (v8) {
  const cm = v8.match(/const\s+EXPECTED_CHECKS\s*=\s*(\d+)/);
  const assertion = v8.match(/results\.length\s*(>=|===|==)\s*EXPECTED_CHECKS/);
  if (assertion && assertion[1] !== '===')
    find('H9a', 'a suite\'s self-count is an equality, not a floor', 'gates/verify_v8.mjs',
      'asserts `results.length ' + assertion[1] + ' EXPECTED_CHECKS`',
      'Make it `===`. A floor tolerates a swap: add five checks, silently lose five, and it still passes. That is this rig\'s own defect class living inside the mechanism built to prevent it.', 'P0');
  const expect = figure('verify_v8_checks');
  if (cm && expect && Number(cm[1]) !== expect.value - 1)
    find('H9b', 'EXPECTED_CHECKS matches the measured count', 'gates/verify_v8.mjs',
      'constant is ' + cm[1] + '; the suite runs ' + expect.value + ' checks, so the constant must be ' + (expect.value - 1),
      'Set it to ' + (expect.value - 1) + '. results.length is read as an argument BEFORE that assertion pushes its own result, so the comparison sees one fewer than the printed total. Setting it to the printed total turns a green suite red.');
}

/* ------------------------------------- H10 · no document states a figure that contradicts one */

const SEEN_NOPAT = new Set();
for (const doc of (MEAS.documentsToCheck || [])) {
  const txt = read(doc); if (txt === null) continue;
  corpus.documentsScanned++; corpus.documentBytes += txt.length;
  const lines = txt.split('\n');
  for (const fig of (MEAS.figures || [])) {
    /* A bare number is not a claim. `4` appears in "Law 4" and in every date; `90` appears in
       "1990" and in "90 %". So each figure carries its OWN pattern in gates/measured.json —
       the number welded to the unit or noun that makes it a claim about this project. Without
       that, the first run of this check produced 25 findings of which most were the word "Law"
       next to a digit, and a gate that cries wolf gets switched off, which is the same outcome
       as not having written it. */
    if (!fig.pattern) {
      if (!SEEN_NOPAT.has(fig.id)) { SEEN_NOPAT.add(fig.id);
        find('H10b', 'every measured figure is actually looked for in the documents', 'gates/measured.json',
          'figure `' + fig.id + '` has no `pattern`, so no document is checked against it',
          'Give it a pattern, or delete the figure. A figure recorded and never compared is the same shape as a check that never runs: its absence from the findings list means nothing.'); }
      continue;
    }
    for (const stale of (fig.staleValues || [])) {
      let re; try { re = new RegExp(fig.pattern.replace(/__N__/g, String(stale).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'i'); }
      catch (e) { find('H10a', 'every measured figure carries a valid detection pattern', 'gates/measured.json',
        'figure `' + fig.id + '` has an unparseable pattern: ' + e.message,
        'Fix the regex. Until then this figure is not being checked in any document and its absence from the findings list means nothing.', 'P1'); continue; }
      lines.forEach((ln, i) => {
        if (!re.test(ln)) return;
        /* Do not flag a line whose whole job is to say the number is wrong — this rig's own
           documents quote the stale figures in order to correct them. */
        /* Three ways a line mentions a stale number WITHOUT claiming it, all of them real in
           this tree: it says the number is wrong; it prints the correct number alongside; or it
           quotes the stale figure as an example of a stale figure. Missing the last two made
           this check flag a ledger row that existed to record the correction and a paragraph
           that cited the bad line as a cautionary example. A gate that cries wolf gets switched
           off, which is the same outcome as never writing it. */
        const clause = (ln.split(/[.;·|—]|" /).find(x => re.test(x)) || ln);
        const saysCorrect = new RegExp('(^|[^\\d.])' + fig.value + '([^\\d%]|$)').test(ln);
        const quoted = new RegExp('["\u201c\u2018`]\\s*[^"\u201d\u2019`]{0,60}' +
                       String(stale).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
                       '[^"\u201d\u2019`]{0,60}\\s*["\u201d\u2019`]').test(ln);
        const disclaimed = saysCorrect || quoted ||
          /wrong|stale|superseded|no longer|historical|corrected|correct the|still say|measured false|it is \d+|not \d+|used to|remembered|contract preserved/i.test(clause);
        if (!disclaimed)
          find('H10', 'no document states a figure the rig can measure and finds different',
            doc + ':' + (i + 1), 'states ' + stale + '; measured ' + fig.value + ' (' + MEAS.recorded + ', ' + MEAS.machine + ') — ' + fig.what,
            'Correct the line to ' + fig.value + ' with its date, or mark it explicitly as a historical figure. This project\'s documents drift against its code repeatedly and no human notices; this assertion is the only durable fix.', 'P2');
      });
    }
  }
}

/* ------------------------------------------------------------------------------- the verdict */

const bySev = s => F.filter(f => f.sev === s).length;
const byDim = {};
for (const f of F) byDim[f.dimension] = (byDim[f.dimension] || 0) + 1;

console.log('\nhonest.mjs — the gate that audits the gates\n' + '='.repeat(66));
for (const f of F.sort((a, b) => (a.sev > b.sev ? 1 : -1))) {
  console.log('\n' + f.sev + ' [' + f.id + '] ' + f.rule);
  console.log('   where: ' + f.file);
  console.log('   found: ' + f.evidence);
  console.log('   fix:   ' + f.fix);
}

console.log('\ncorpus: ' + corpus.checksDeclared + ' checks declared · ' + corpus.gateFilesOnDisk +
  ' gate files on disk · ' + corpus.exemptionRows + ' declared exemption rows name a file that exists · ' +
  corpus.calibrationsParsed + ' calibrations parsed · ' +
  corpus.routesDerived + ' routes derived · ' + corpus.routeListsCompared + ' route lists compared · ' +
  corpus.actionsParsed + ' router actions read · ' + corpus.documentsScanned + ' documents scanned (' +
  Math.round(corpus.documentBytes / 1024) + ' KB) · ' + Math.round(corpus.sourceBytesParsed / 1024) + ' KB of source parsed');

console.log('\n' + F.length + ' findings (' + bySev('P0') + ' P0, ' + bySev('P1') + ' P1, ' + bySev('P2') + ' P2)');
process.exitCode = bySev('P0') > 0 ? 1 : 0;

}

/* ------------------------------------------------------------------------------------ helpers */

function staticString(node, consts) {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'Identifier' && consts && consts.has(node.name)) return consts.get(node.name);
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const l = staticString(node.left, consts), r = staticString(node.right, consts);
    return l !== null && r !== null ? l + r : null;
  }
  if (node.type === 'CallExpression') {                        /* join(A, 'b/c') and resolve(...) */
    const n = node.callee.type === 'Identifier' ? node.callee.name
            : node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier' ? node.callee.property.name : '';
    if (n === 'join' || n === 'resolve') {
      const parts = node.arguments.map(a => staticString(a, consts));
      if (parts.every(x => x !== null)) return parts.join('/').replace(/\/+/g, '/');
    }
  }
  if (node.type === 'LogicalExpression' && node.operator === '||') return staticString(node.right, consts);
  return null;
}

function topLevel(ast, target) {
  /* True when `target` is not inside any function — i.e. it runs the moment the file is imported,
     which is what makes a bad path fatal rather than merely a failing case. */
  let inside = false;
  walk.ancestor(ast, { CallExpression(node, _st, anc) {
    if (node !== target) return;
    inside = anc.some(a => a.type === 'FunctionDeclaration' || a.type === 'FunctionExpression' ||
                           a.type === 'ArrowFunctionExpression' || a.type === 'TryStatement');
  }});
  return !inside;
}
