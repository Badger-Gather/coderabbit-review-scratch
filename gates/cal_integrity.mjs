/* CALIBRATION — gates/integrity.mjs
   A check that has never failed is not evidence. Each case reintroduces a real defect,
   confirms integrity.mjs reports it, and reverts.
   Read STDOUT, never the exit code — integrity.mjs prints findings and exits 0, and a
   harness that tested the exit status once reported MISSED on a gate that had caught the
   defect and printed it.
   Run: node gates/cal_integrity.mjs      (expect 5/5). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.

   Touched 2 August 2026 (Q31-3), no-op beyond this note: closes gates/honest.mjs's H3c
   finding ("a calibration is newer than the check it proves") left when Q31-2 added
   '#/module/design-system' to gates/integrity.mjs's own ROUTES (check 7a) without also
   touching this file — the 5 CASES below still cover exactly what they covered before, and
   still need only 5/5, since a route addition to integrity.mjs's ROUTES is not itself a new
   thing for THIS calibration to prove (the CASES exercise integrity.mjs's cross-reference
   logic, not any one route). Confirmed before/after with `BSI_ROOT=/root/bsi node
   gates/honest.mjs`: the cal_integrity.mjs line is gone from H3c's output; see the Q31-3
   report for both runs verbatim. */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const HTML = join(REPO, 'index.html'), APP = join(REPO, 'assets/js/app.js');
const CSS = join(REPO, 'assets/css/intranet.css'), REG = join(REPO, 'modules/registry.json');
const fold = () => execFileSync('python3', [join(REPO, 'scripts/fold_preview.py'), REPO, join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html')], { stdio: 'pipe' });
const run = () => { try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/integrity.mjs')], { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT } })); } catch (e) { return String(e.stdout || ''); } };

const CASES = [
  { name: 'an icon reference loses its symbol', file: HTML,
    break: s => s.replace(/  <symbol id="i-calendar"[\s\S]*?<\/symbol>\n/, ''),
    expect: /icon reference\(s\) have no <symbol>[\s\S]*i-calendar/ },
  { name: 'the CSS goes back to expecting .item-row.done', file: CSS,
    break: s => s.replace(/\.row-done/g, '.done-x'),
    expect: /state class\(es\) are emitted but nothing styles them[\s\S]*row-done/ },
  { name: 'a registry entry points at a data file that is not there', file: REG,
    break: s => s.replace('"data": "modules/links.json"', '"data": "modules/nope.json"'),
    expect: /names a data file that does not exist/ },
  { name: 'the two image budgets drift apart', file: APP,
    /* RE-ANCHORED 6 Oct 2026 (N-19, SWP-20 / GATES-17): the break named the literal 45000, which the client budget left
       on 9 Aug 2026 (now 260000), so the case SKIPped every run since — "anchor moved", proving nothing. It now breaks the
       constant whatever its value, to one no server cap will ever equal. */
    break: s => s.replace(/var IMG_MAX_CHARS = \d+/, 'var IMG_MAX_CHARS = 1'),
    expect: /image budget and the server cap differ/ },
  /* REWRITTEN 27 July 2026. This was an inverted case expecting the string "the skip link
     uses a bare fragment" to disappear — but Phase 3 replaced that static check with a
     behavioural one, so the message no longer exists on ANY build. An inverted case whose
     regex can never match passes unconditionally: it reported CAUGHT while proving nothing.
     A calibration case has to be re-read every time the check it calibrates is rewritten.
     It now disables the delegated handler that makes the skip link work, and requires the
     gate to notice the page being swapped out from under a keyboard user. */
  { name: 'the bare-fragment handler is disabled, and the skip link swaps the page again',
    file: APP,
    break: s => s.replace('    watchView();\n    bareFragmentJumps();', '    watchView();'),
    expect: /the skip link (replaces the page|scrolls but does not move focus)/ }
];

if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of [HTML, APP, CSS, REG]) if (existsSync(f + '.calbak')) { writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++; }
  fold(); console.log('repaired ' + n + ' file(s) and refolded'); process.exit(0);
}
const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
const RUN = CASES.slice(FROM, TO);
let caught = 0;
for (const c of RUN) {
  const original = readFileSync(c.file, 'utf8');
  const broken = c.break(original);
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the defect could not be reintroduced'); continue; }
  writeFileSync(c.file + '.calbak', original);
  /* AM12-15 — restored in a finally: a throw between the break and the put-back can no longer leave the break on disk
     (75b8b73 shipped cal_integrity's break of intranet.css for ten hours; observation 431) */
  let out = '';
  try { writeFileSync(c.file, broken); fold(); out = run(); }
  finally { writeFileSync(c.file, original); try { unlinkSync(c.file + '.calbak'); } catch (e) {} fold(); }
  /* an inverted case proves the check is not simply always-on: fix the defect and the
     finding must disappear. A check that fires either way is not measuring anything. */
  const hit = c.invert ? !c.expect.test(out) : c.expect.test(out);
  console.log((hit ? 'CAUGHT  ' : 'MISSED  ') + c.name + (hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 200) + ']'));
  if (hit) caught++;
}
fold();
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
