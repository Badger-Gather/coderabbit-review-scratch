/* cal_honest.mjs — prove the meta-gate can fail, and fail NAMING THE REAL CAUSE.

   Written 31 July 2026 alongside gates/honest.mjs, per Law 2: a check that has never failed is
   not evidence, and a check that goes red for a reason it does not name sends the next session
   to the wrong place with confidence.

   Each case breaks ONE thing, then asserts two separate properties:

     1. honest.mjs (or ops/audit.mjs, for the budget case) reports a finding at all.
     2. THE TEXT OF THE FINDING NAMES THE THING THAT WAS BROKEN. This is the half that is
        usually skipped, and it is the half that matters. cal_spacing was recorded 3/3 for
        weeks while running 2/3 precisely because nobody read what the failures said.

   Cases 1, 2 and 3 are the three named in AUDIT.md §7 A0's acceptance criteria. Cases 4 and 5
   calibrate the two assertions that caught real defects in this tree on the day they were
   written, so a later edit that quietly weakens them is caught.

   BREAK EACH GUARD SEPARATELY. Where two assertions could both catch the same break, the case
   would stay green with either one deleted, and the calibration could not say which was
   present. Every case below is written against exactly one assertion id.
*/
import { readFileSync, writeFileSync, existsSync, utimesSync, statSync, unlinkSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup as calBackup, drop as calDrop, repair as calRepair } from './_calbak.mjs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECKS = join(ROOT, 'gates/checks.json');
/* REPOINTED 2026-08-14, in the same edit that moved honest.mjs off checks.json. Four of the
   cases below broke a row in checks.json's `checks` array; that array is empty now and the
   registry every runner reads is this module. A calibration that keeps breaking the retired
   file would go on reporting CAUGHT while proving nothing — the exact failure this file
   exists to catch, aimed at itself. */
const REGISTRY = join(ROOT, 'gates/registry.mjs');
const EXEMPT = join(ROOT, 'gates/route-exemptions.json');
const SCRATCH = join(ROOT, 'gates/_cal_scratch.mjs');

/* Test WITHIN one finding block, never across the whole output. `parity.mjs` and the words
   "no calibration is declared" both appear on the clean tree — in two unrelated findings — so a
   conjunction over the full text reported the clean tree as already saying it. A predicate that
   can be satisfied by two different findings is not a predicate about either one. */
const blocks = (o, id) => o.split(/\n(?=P[012] \[)/).filter(b => b.startsWith('P0 [' + id + ']') ||
                                                                  b.startsWith('P1 [' + id + ']') ||
                                                                  b.startsWith('P2 [' + id + ']'));
const inBlock = (o, id, ...needles) => blocks(o, id).some(b => needles.every(n => n.test(b)));

const runHonest = () => {
  try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/honest.mjs')],
    { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } })); }
  catch (e) { return String(e.stdout || '') + String(e.stderr || ''); }
};
const runAudit = tier => {
  try { return String(execFileSync(process.execPath, [join(ROOT, 'ops/audit.mjs'), tier],
    { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } })); }
  catch (e) { return String(e.stdout || '') + String(e.stderr || ''); }
};

/* Snapshot everything any case touches, and restore in `finally` whatever happens. A
   calibration that leaves the tree broken is worse than no calibration. */
const SNAP = new Map();
const MTIME = new Map();
const snap = f => { SNAP.set(f, readFileSync(f, 'utf8')); const st = statSync(f); MTIME.set(f, [st.atime, st.mtime]); };
for (const f of [CHECKS, EXEMPT, REGISTRY]) snap(f);

/* Break ONE field on ONE row of the registry, by text, because registry.mjs is a module and
   not JSON. The assertion is the second half of the rule the framework skill states as "break
   it, AND prove it is broken": a regex that silently matches nothing gives a calibration that
   reports MISSED for a reason that has nothing to do with the gate. */
const patchRow = (id, field, literal) => {
  const src = SNAP.get(REGISTRY);
  const row = new RegExp('(\\{\\s*id:\\s*"' + id + '"[^}]*?)' + field + ':\\s*(?:"[^"]*"|null)');
  if (!row.test(src)) throw new Error('cal_honest could not find the ' + id + ' row\'s ' + field +
    ' field in gates/registry.mjs — the break did not happen, so any verdict below would be a lie about the gate.');
  const out = src.replace(row, (m, head) => head + field + ': ' + literal);
  if (out === src) throw new Error('cal_honest matched the ' + id + ' row but changed nothing.');
  writeFileSync(REGISTRY, out);
};
/* Restore the MTIME as well as the bytes. honest.mjs's H3c compares modification times, so a
   calibration that rewrites four files "unchanged" still moves their clocks and adds a finding
   to the very gate it is proving. Measured 31 July 2026: byte-identical tree, one more finding. */
const restore = () => {
  for (const [f, s] of SNAP) {
    try { if (readFileSync(f, 'utf8') !== s) writeFileSync(f, s);
          const [a, m] = MTIME.get(f); utimesSync(f, a, m); } catch (e) {}
  }
  try { if (existsSync(SCRATCH)) unlinkSync(SCRATCH); } catch (e) {}
};

/* Defect found by adversarial review, 31 July 2026: `finally` does not run on SIGINT, so one
   Ctrl-C left gates/checks.json holding the deliberately-broken budget of 0.001 s. The runner
   was then permanently red for a fabricated reason and the meta-gate had nothing to say about
   it. A calibration that can leave the tree broken is worse than no calibration. */
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { restore(); dropMarkers(); console.log('\ninterrupted — tree restored\n'); process.exit(130); });
process.on('uncaughtException', e => { restore(); dropMarkers(); console.error('\nthrew — tree restored\n', e); process.exit(1); });


/* TEST-003, 3 September 2026 — THE MARKER, AND THE WAY BACK FROM A RUN THAT WAS KILLED.
   The pristine copy is written beside each file as <file>.calbak before the first break and
   dropped after the last, so a SIGKILL — which none of the handlers above can catch, and which
   is exactly what ops/audit.mjs sends at its timeout — leaves a copy the next runner can find.
   See gates/_calbak.mjs for the incident this closes. --repair is what puts them back. */
const MARKED = [CHECKS, EXEMPT, REGISTRY, join(ROOT, 'gates/ux3.mjs')];
if (process.argv.includes('--repair')) {
  const done = calRepair(MARKED);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
for (const f of MARKED) calBackup(f);
const dropMarkers = () => { for (const f of MARKED) calDrop(f); };

const CASES = [

  /* ---------------------------------------------------------------- A0 acceptance, case 1 */
  { id: 'H3a', name: 'a check is left with no calibration',
    assertion: 'H3a — every check ships a calibration',
    break: () => patchRow('parity', 'calibration', 'null'),
    run: runHonest,
    /* The finding must name the check that lost its calibration, not merely report a count. */
    expect: o => inBlock(o, 'H3a', /gates\/parity\.mjs/, /no calibration is declared/),
    names: 'gates/parity.mjs and the words "no calibration is declared"' },

  /* -------- case 2 · THE FORK BOMB. Replaces the retired budget case, 2026-08-14.

     What the old case did: set `budgets.T0` to 1 ms in checks.json and run `audit.mjs T0`,
     expecting the runner to say OVER BUDGET. Two things were wrong with it and both are the
     reason this file carried a "do not run" warning for a fortnight.

       1. ops/audit.mjs HAS NO BUDGET ENFORCEMENT. `grep -n budget ops/audit.mjs` returns one
          line, in a comment saying the previous runner's tier model went away. The case could
          never pass. A case that cannot pass is not a calibration, it is a permanent red.
       2. `T0` is a BARE POSITIONAL argument. The runner parses only --flags, so it discarded
          the argument and ran the whole tier-2 registry — which contains cal_honest, which
          ran this case, which spawned the runner again. Unbounded, and it survived a kill.

     So the case now calibrates the guard that closed it. The break is the exact call the old
     case made; the assertion is that the runner REFUSES and names the positional argument
     rather than quietly running everything. This is the shape the framework rule asks for:
     the check must go red UNDER THE RIGHT NAME, not merely go red. */
  { id: 'STRAY-ARG', name: 'a bare positional argument is silently swallowed and runs everything',
    assertion: 'ops/audit.mjs refuses an argument it does not understand',
    break: () => {},                    /* nothing to break — the defect was in the CALL */
    run: () => runAudit('T0'),
    expect: o => /positional argument/i.test(o) && /"T0"/.test(o) && /--dimension=/.test(o),
    names: 'the words "positional argument", the rejected argument "T0", and the flags it should have used' },

  /* ---------------------------------------------------------------- A0 acceptance, case 3 */
  { id: 'H6', name: 'a route is removed from a gate\'s ROUTES list',
    assertion: 'H6 — every route appears in every route-walking gate\'s list',
    break: () => {
      /* Delete one route from a route-walking gate's own list and require honest.mjs to name
         BOTH the gate and the route. Re-pointed from gates/spacing.mjs to gates/ux3.mjs on
         25 August 2026: spacing.mjs was deleted by the 18 August tidy-up (b16c67a), so
         snap() threw ENOENT and this whole calibration died before its first case — which is
         why gates/cal_honest.mjs read as "did not run" in every audit pass since. The
         assertion is unchanged; only the gate it is performed on has moved to one that
         exists. ux3.mjs carries #/module/resources exactly once, same as spacing did. */
      snap(join(ROOT, 'gates/ux3.mjs'));
      const src = SNAP.get(join(ROOT, 'gates/ux3.mjs'));
      writeFileSync(join(ROOT, 'gates/ux3.mjs'),
        src.replace(/(["'])#\/module\/resources\1,?\s*/, ''));
    },
    run: runHonest,
    expect: o => inBlock(o, 'H6', /gates\/ux3\.mjs/, /#\/module\/resources/),
    names: 'gates/ux3.mjs and the exact route #/module/resources' },

  /* ------------------------------------- case 4 · the assertion that caught cal_coverage */
  { id: 'H5', name: 'a calibration measures a clean baseline and never compares against it',
    assertion: 'H5 — a calibration compares against its own clean run',
    break: () => {
      /* A minimal calibration with exactly cal_coverage's defect: it binds `clean` from a clean
         run and then only prints it, so every case's verdict is decided by the tree's
         pre-existing findings rather than by anything the case did. Proven by experiment on
         31 July 2026: a gate hardcoded to notice nothing produced byte-identical output. */
      writeFileSync(SCRATCH, [
        "import { execFileSync } from 'child_process';",
        "const run = () => String(execFileSync('node', ['gates/coverage.mjs']));",
        "const cleanOut = run();",
        "const clean = Number((cleanOut.match(/(\\d+) uncovered/) || [0,0])[1]);",
        "console.log('baseline: ' + clean + ' uncovered');",
        "const out = run();",
        "const fired = Number((out.match(/(\\d+) P1/) || [0,0])[1]) > 0;",
        "console.log(fired ? 'PASS' : 'FAIL');",
      ].join('\n'));
      patchRow('parity', 'calibration', '"_cal_scratch.mjs"');
    },
    run: runHonest,
    expect: o => inBlock(o, 'H5', /_cal_scratch\.mjs/, /`clean`/, /never compared/),
    names: 'the scratch calibration, the variable `clean`, and the words "never compared"' },

  /* case 5 · RETIRED 25 August 2026 with honest.mjs's H9. It loosened verify_v8.mjs's
     self-count from an equality back to a floor and required the meta-gate to object. That
     suite was deleted by the 18 August tidy-up, so the case had nothing to break. */

  /* --------------------- case 6 · the assertion that closes the shell-quoting class */
  { id: 'H4b', name: 'a calibration builds its command as a template string',
    assertion: 'H4b — a calibration invokes its gate through an argv array, never a string',
    break: () => {
      /* The exact shape every calibration in this repo carried until 31 July 2026. It is not
         a hypothetical: cal_drift scored 5/5 in the container and 0/5 on the laptop on the
         same day from identical source, because the laptop's package root is
         "Badger Supports (2)/…" and the unquoted parens are a /bin/sh syntax error. The
         gate never ran; catch() turned the crash into '' and every case read MISSED.
         Reproduced by hand before this case was written: reverting cal_drift alone took it
         from 5/5 to 0/5 on this machine.

         The scratch file uses execFileSync for the FIRST call and execSync for the second,
         so this case also proves the assertion reports the offending call rather than
         condemning the whole file the moment it sees child_process. */
      writeFileSync(SCRATCH, [
        "import { execSync, execFileSync } from 'child_process';",
        "const ROOT = process.env.BSI_ROOT || '.';",
        "const fine = () => String(execFileSync(process.execPath, [ROOT + '/gates/coverage.mjs']));",
        "const broken = () => String(execSync(`node ${ROOT}/gates/coverage.mjs`));",
        "console.log(fine().length, broken().length);",
      ].join('\n'));
      patchRow('parity', 'calibration', '"_cal_scratch.mjs"');
    },
    run: runHonest,
    expect: o => inBlock(o, 'H4b', /_cal_scratch\.mjs/, /execSync\(\)/, /argv array/),
    names: 'the scratch calibration, the execSync() call site, and the words "argv array"' },

  /* ---------------- case 7 · the assertion that must not go quiet when H6e was narrowed */
  { id: 'H6e', name: 'a route list is built at runtime instead of written as a literal',
    assertion: 'H6e — a route-walking gate exposes its route list as a literal array',
    break: () => {
      /* H6e was narrowed on 31 July 2026 because it was accusing five gates that were all
         fine — it fired on "mentions playwright && has no const named ROUTES", which caught
         honest.mjs flagging ITSELF off its own detection regex. A narrowed rule is worth
         nothing unless it still catches the real thing, so this case builds the real thing:
         a list built at runtime, walked with a for-of, navigated by the idiom every browser
         gate in this repo uses. Note the route must NOT appear as a literal anywhere in the
         file — that is the whole point of the defect.

         It is written to a SCRATCH gate rather than to spacing.mjs on purpose: spacing.mjs
         sits in route-exemptions.json, so the exemption arm of the rule would fire whatever
         the detection did, and the case would pass while proving nothing. Verified by
         building the defect in spacing.mjs first and watching it report "0 site(s)". */
      writeFileSync(SCRATCH, [
        "import { chromium } from 'playwright';",
        "const buildRoutes = () => ['#' + '/home', '#' + '/account'];",
        "const ROUTES = buildRoutes();",
        "const browser = await chromium.launch();",
        "const page = await browser.newPage();",
        "for (const r of ROUTES) {",
        "  await page.evaluate(x => { location.hash = x; }, r);",
        "}",
        "await browser.close();",
      ].join('\n'));
      patchRow('parity', 'file', '"gates/_cal_scratch.mjs"');
    },
    run: runHonest,
    expect: o => inBlock(o, 'H6e', /_cal_scratch\.mjs/, /route variable \(1 site/),
    names: 'the scratch gate and the count of route-variable navigation sites it found' },

  /* ------------------- case 8 · the exemption table, walked the other way
     GATES-11 added H1c on 16 September 2026 and shipped it with no case, so the corpus line
     "23 of 23 declared exemption rows name a file that exists" proved only that the table had
     been read. This breaks the one thing H1c asserts: a row in `_notRegisteredAndWhy` naming a
     file that is not on disk. It is the opposite direction from H1a, which is why the two need
     separate cases — H1a fires for a FILE with no row and can never see a ROW with no file.
     The break is in gates/checks.json, which the table still lives in (honest.mjs:59-67), and
     that file is already in SNAP and in MARKED, so a killed run is repairable by --repair. */
  { id: 'H1c', name: 'a declared exemption names a file nobody has',
    assertion: 'H1c — every declared exemption names a file on disk',
    break: () => {
      const src = SNAP.get(CHECKS);
      const at = '"_notRegisteredAndWhy": {';
      if (!src.includes(at)) throw new Error('cal_honest could not find the exemption table in ' +
        'gates/checks.json — the break did not happen, so any verdict below would be a lie about the gate.');
      writeFileSync(CHECKS, src.replace(at, at +
        '\n    "ops/_probe_deleted_in_the_sweep.mjs": "a reason kept for a file the probe sweep removed",'));
    },
    run: runHonest,
    expect: o => inBlock(o, 'H1c', /_probe_deleted_in_the_sweep\.mjs/, /name a file that is not there/),
    names: 'the row ops/_probe_deleted_in_the_sweep.mjs and the words "name a file that is not there"' },
];

let caught = 0;
const lines = [];
try {
  /* The clean run is the control. Every case's verdict is a DELTA against it — never an
     absolute threshold, which is the exact defect this file's case 4 exists to catch and which
     three calibrations in this tree still have. */
  const cleanOut = runHonest();
  const cleanIds = new Set([...cleanOut.matchAll(/\[(H\d+[a-z]?)\]/g)].map(m => m[1]));
  console.log('control: honest.mjs on the unmodified tree reports ' +
    (cleanIds.size ? [...cleanIds].sort().join(' ') : 'nothing') +
    ' — every case below must add its own id to that set, not merely be present in it.');

  for (const c of CASES) {
    try {
      /* Sample the control BEFORE the break, not after. Computing it inside the try after
         c.break() had already run meant the "clean" comparison was taken against the broken
         tree, so every case reported that the clean tree already said it. Order is the whole
         mechanism here. */
      const controlOut = c.control ? c.control() : cleanOut;
      c.break();
      const out = c.run();
      const fired = c.expect(out);
      /* The delta, stated without special cases. `expect` is the same predicate applied to both
         runs: it must be TRUE after the break and FALSE on the untouched tree. An assertion id
         that already fires on the clean tree proves nothing on its own — which is why the first
         version of this file needed a hand-written list of exceptions, and a hand-written list
         of exceptions is how a calibration stops being evidence. */
      /* The control must come from the SAME program this case runs. The budget case drives
         ops/audit.mjs while the shared control came from gates/honest.mjs, so a tree already
         over budget — exactly what an interrupted run leaves behind — reported CAUGHT without
         the break changing anything. That is this file's own case 4 defect, living in this file. */
      const alreadyTrue = c.expect(controlOut);
      const ok = fired && !alreadyTrue;
      if (ok) caught++;
      lines.push('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  ' + c.name +
        '\n          expected the failure to name: ' + c.names +
        (ok ? '' : '\n          ' + (alreadyTrue
          ? 'THE CLEAN TREE ALREADY SAYS THIS, so the case proves nothing. Fix the tree first, or rewrite the case to name something only the break produces.'
          : 'IT DID NOT. The assertion under test is ' + c.assertion)));
    } finally {
      for (const [f, s] of SNAP) writeFileSync(f, s);
      if (existsSync(SCRATCH)) unlinkSync(SCRATCH);
    }
  }
} finally { restore(); }

dropMarkers();
console.log('');
for (const l of lines) console.log(l);
console.log('\ncorpus: ' + CASES.length + ' deliberate breaks, one per assertion, each restored');
console.log('cal_honest ' + caught + '/' + CASES.length + ' cases confirmed');
process.exitCode = caught === CASES.length ? 0 : 1;
