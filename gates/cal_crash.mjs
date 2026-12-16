/* gates/cal_crash.mjs — every row in the registry, crashed on purpose, through the real runner.
   =============================================================================
   WHAT IT CALIBRATES, and why it is not `cal_rules.mjs`.

   The preflight review's finding 4 was written against gates/rules.mjs, and reading it as a
   rules.mjs defect is the mistake that would let it come back. rules.mjs is where it was SEEN;
   what was broken is ops/audit.mjs's classify(), which every one of the registry's rows is
   reported through. Any check that catches its own throw — and the 3 September edit that added
   the try/catch to rules.mjs is the kind of edit that gets copied — would have read exactly the
   same way:

       ok   <that check>   1 findings (1 P1, 0 P2)

   So this calibration is not about one gate. It takes EVERY row in gates/registry.mjs, puts a
   stand-in in the place of that row's file, runs the REAL ops/audit.mjs at that row with
   `--id=<id>`, and requires the verdict the runner prints under that row's own name.

   THE THREE STATES A CHECK CAN BE IN, and the three answers they must get:

     healthy   it printed a tally and found nothing            ->  ok
     silent    it printed nothing at all                       ->  DID NOT RUN
     escaped   an exception got out; node printed the stack    ->  CRASHED
     filed     it caught its own throw, filed it as a finding
               and printed a tally anyway — finding 4's shape  ->  CRASHED

   FOUR STAND-INS, THREE ANSWERS, AND THE ANSWERS MUST NOT COLLAPSE INTO EACH OTHER. That is the
   point of the last case in each row and it is not decoration: the three states are three
   different things for a person to do next — fix the site, find out why the check could not
   start, or fix the check — and the whole history of this class is two of them wearing the same
   word. Before 4 September a crash that ESCAPED was reported as DID NOT RUN (red, and pointing
   at the wrong cause) and a crash the check CAUGHT was reported as ok. So every row is required
   to produce three different words, and a runner that merges any two of them fails here.

   `healthy` is the baseline and it is here for the reason gates/honest.mjs H5 requires one: a
   case that only ever asserts "this went red" passes against a runner hardcoded to say red, and
   a calibration that cannot fail in both directions is not evidence in either. Every other
   verdict is compared against the verdict the SAME row gives when nothing is wrong with it.

   WHAT A STAND-IN PROVES, STATED PLAINLY, because a calibration that overclaims is worse than
   none. It does NOT prove that gates/rules.mjs itself crashes in a particular way — that is
   proved once, by hand, and recorded in the lane's report (BSI_ROOT pointed at a tree with no
   folded preview makes rules.mjs throw inside its own try, which is the finding verbatim). What
   it proves is the thing that was actually wrong and the thing that generalises: for every id
   the registry declares, at that row's dimension, browser flag, timeout and tier, a child that
   crashes is reported red under that id, and a child that does not is reported green. The
   runner cannot tell one node process from another, so the stand-in is the check as far as
   classify() is concerned — which is the whole reason one classify() bug covered every row at once.

   HOW IT AVOIDS MEASURING THE REAL TREE. Everything happens inside one temporary directory: a
   package root with its own gates/ and ops/, a copy of the real registry and the real runner,
   and empty repo/ and netlify/ directories to satisfy the runner's own root assertion. NOT ONE
   TRACKED FILE IS TOUCHED, so unlike every other calibration here this one writes no `.calbak`
   and can leave nothing broken behind if it is killed. `--repair` is still accepted, and still
   answers, because ops/audit.mjs runs it on any check it kills and a calibration that answers
   nothing there reads as one that could not be repaired.

   THE TWO ROWS THAT DECLARE A SERVER get a stand-in rig too — ops/dev.mjs in the temporary root
   prints the one line startRig() waits for and then sleeps. Whether a database is up has nothing
   to do with how a crash is classified, and starting a real one 8 times would put this
   calibration behind the browser gates for cost. What is NOT calibrated here, and is said rather
   than implied: the runner's own "it needs a server and the rig would not start" branch.

   RE-ENTRANCY. ops/audit.mjs refuses to run when BSI_AUDIT_RUNNING is set, which is what stops a
   check spawning the whole pass again. This calibration IS spawned by that runner and does spawn
   it, so it clears that variable for its children — and earns the right to by construction: every
   registered file in the temporary root is a stand-in that spawns nothing, so the recursion the
   guard exists to stop cannot be reached from here. BSI_CAL_CRASH is set as well, and this file
   refuses to start if it is already set, so even a mistake cannot nest twice.
*/
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { tmpdir } from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* Nothing tracked is ever broken, so there is nothing to put back — but the answer has to be in
   the shape ops/audit.mjs greps for, or a killed run reports "its --repair could not run". */
if (process.argv.includes('--repair')) {
  console.log('repaired 0 file(s) — this calibration breaks no tracked file; it works in a temporary root');
  process.exit(0);
}
if (process.env.BSI_CAL_CRASH) {
  console.error('cal_crash is already running (depth ' + process.env.BSI_CAL_CRASH + '). Refusing to nest.');
  process.exit(1);
}

const { CHECKS } = await import('file://' + join(ROOT, 'gates/registry.mjs'));

/* ------------------------------------------------------------------- the four stand-in states */

/* A tally and nothing else — what every clean gate in this package prints on its last line.
   A CALIBRATION ROW GETS A DIFFERENT ONE, and the difference is the whole of GATES-3. Since
   16 September 2026 ops/audit.mjs reads a `cal_*` row's verdict off its SCORE and reports a row
   that printed no N/M line as `SCORE NOT READ — FAIL`, which is correct and is the finding. This
   stand-in was a gate's clean tally for every row, so the healthy case of all twenty-six
   calibration rows started answering FAIL where it must answer ok: cal_crash went from 432/432
   on the base to 414/440, and every one of the twenty-six misses was `healthy`. That is the
   baseline case, and this file's own header says why it exists — "a calibration that cannot fail
   in both directions is not evidence in either" — so those rows had stopped proving anything in
   EITHER direction. A stand-in has to print what the real thing prints; for a calibration that is
   its score. */
const HEALTHY_GATE = "console.log('0 findings (0 P0, 0 P1, 0 P2)');\n";
const HEALTHY_CAL = "console.log('3/3 cases confirmed');\n";
const healthy = (c) => (/^cal_/.test(c.id) ? HEALTHY_CAL : HEALTHY_GATE);

/* An exception that gets out. Node prints its own report — a banner and stack frames indented by
   four spaces — and exits non-zero. This is what every check in the registry does today except
   one, and before 4 September it was reported as DID NOT RUN: red, but under the wrong cause. */
const ESCAPED = "throw new Error('page.waitForSelector: Timeout 30000ms exceeded waiting for #in-user');\n";

/* FINDING 4, VERBATIM. These are the four lines gates/rules.mjs actually printed when its walk
   threw, captured from the reproduction: the crash line, the finding filed under [crashed], a
   blank line and the tally. Exit 0, because the throw never escaped. Copied rather than
   paraphrased — a stand-in that prints a tidier version of the output proves the runner handles
   the tidier version. */
const FILED = [
  "console.log('the run did not finish — 0 surface(s) had been read when it threw');",
  "console.log('P1 [crashed] the gate threw while walking the site and stopped early  — \"page.goto: net::ERR_FILE_NOT_FOUND\"');",
  "console.log('');",
  "console.log('1 findings (1 P1, 0 P2)');",
].join('\n') + '\n';

/* A check that printed nothing and exited 0 — the ops/check.mjs PKG bug, where the gate
   directory resolved one level too high, every gate file was missing and the catch folded the
   spawn error into an empty string. Five gates printed "ok — clean" without executing. This is
   the state the runner already reported correctly, and it is here so that a change made for the
   crash case cannot quietly swallow it. */
const SILENT = "/* prints nothing and exits 0 — a check that never started */\n";

const STATES = [
  ['healthy', null, 'ok'],          /* null — the source is per row, see healthy() above */
  ['silent', SILENT, 'DID NOT RUN'],
  ['escaped', ESCAPED, 'CRASHED'],
  ['filed', FILED, 'CRASHED'],
];

/* -------------------------------------------------------------------- the temporary package */

const SHADOW = mkdtempSync(join(tmpdir(), 'cal_crash-'));
const clean = () => { try { rmSync(SHADOW, { recursive: true, force: true }); } catch { /* a directory already gone is not a finding */ } };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { clean(); process.exit(130); });
process.on('uncaughtException', (e) => { clean(); console.error(String((e && e.message) || e)); process.exit(1); });

for (const d of ['gates', 'ops', 'repo', 'netlify']) mkdirSync(join(SHADOW, d), { recursive: true });
/* The real runner and the real registry — copies, so the run is against what ships. */
for (const f of ['gates/registry.mjs', 'gates/_calfp.mjs', 'gates/_calbak.mjs', 'gates/_crash.mjs', 'ops/audit.mjs'])
  copyFileSync(join(ROOT, f), join(SHADOW, f));
/* The stand-in rig: startRig() waits for this one line and kills the child when the pass ends. */
writeFileSync(join(SHADOW, 'ops/dev.mjs'),
  "console.log('the site is at http://127.0.0.1:' + (process.env.PORT || '8904'));\nsetInterval(() => {}, 1 << 30);\n");

/* EVERY registered file is a stand-in before the first run, not just the one under test. A
   mistake in the loop below can then only ever run another stand-in — it cannot reach a real
   check, and it cannot reach this file. */
for (const c of CHECKS) {
  mkdirSync(dirname(join(SHADOW, c.file)), { recursive: true });
  writeFileSync(join(SHADOW, c.file), healthy(c));
}

/* ------------------------------------------------------------------------------- running one */

const env = { ...process.env, BSI_ROOT: SHADOW, BSI_CAL_CRASH: '1', BSI_AUDIT_PORT: '8904', PORT: '8904' };
delete env.BSI_AUDIT_RUNNING;                 /* see RE-ENTRANCY in the header */

function runAudit(id) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [join(SHADOW, 'ops/audit.mjs'), '--id=' + id],
      { cwd: SHADOW, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 }) };
  } catch (e) {
    return { code: e.status == null ? 1 : e.status, out: String((e.stdout || '') + (e.stderr || '')) };
  }
}

/* THE VERDICT IS READ OFF THE REPORT A PERSON READS, not off --json. The false green in finding 4
   was a word in this table — `ok` beside a gate that had walked nothing — and a calibration that
   asserts on the machine-readable shape would have passed while that word was still wrong.
   The collapsed-row branch below is the shape the runner printed until 16 September 2026, when
   GATES-3 removed the `quiet` set and gave every calibration its own row carrying its own score.
   It is kept as a fallback and named as history rather than deleted, because a reader who meets
   it should not go looking for a runner that prints it. Anything red always kept its own row. */
function verdictOf(out, id) {
  const row = out.split('\n').find(l => new RegExp('^(?:  ok  |CRASH | FAIL | SKIP ) ' + id + '(\\s|$)').test(l));
  if (row) {
    if (/CRASHED —/.test(row)) return 'CRASHED';
    if (/DID NOT RUN —/.test(row)) return 'DID NOT RUN';
    if (/MISSING —/.test(row)) return 'MISSING';
    if (/SKIPPED —/.test(row)) return 'SKIPPED';
    if (/^ {2}ok {2}/.test(row)) return 'ok';
    return 'FAIL';
  }
  const collapsed = out.split('\n').find(l => /^ {2}ok {3}\d+ calibrations? clean/.test(l));
  if (collapsed && new RegExp('(^|\\s)' + id.replace(/^cal_/, '') + '(\\s|$)').test(collapsed)) return 'ok';
  return '(no row for ' + id + ')';
}

/* ------------------------------------------------------------------------------------ the run */

const t0 = Date.now();
const skipped = CHECKS.filter(c => c.broken);
const rows = CHECKS.filter(c => !c.broken);
console.log('every row in gates/registry.mjs, through the real ops/audit.mjs, in ' + STATES.length + ' states\n' +
  '  ' + rows.length + ' rows x (' + STATES.length + ' verdicts + ' + (STATES.length - 1) +
  ' against this row\'s own clean run + 1 that the three answers are three different words) = ' +
  (rows.length * (STATES.length * 2)) + ' cases' +
  (skipped.length ? ' · ' + skipped.length + ' row(s) registered as broken and not run: ' + skipped.map(c => c.id).join(' ') : '') + '\n');

let pass = 0, total = 0;
const wrong = [];

for (const c of rows) {
  const got = {};
  let line = '';
  for (const [state, source, want] of STATES) {
    writeFileSync(join(SHADOW, c.file), source === null ? healthy(c) : source);
    const r = runAudit(c.id);
    writeFileSync(join(SHADOW, c.file), healthy(c));        /* back to the baseline for the next state */
    const verdict = verdictOf(r.out, c.id);
    got[state] = verdict;
    total++;
    /* The exit code must not disagree with the word. A runner that prints CRASHED and exits 0
       hands a green light to anything that reads `$?` — which is what the pre-commit hooks and
       any wrapper do. */
    const wantCode = want === 'ok' ? 0 : 1;
    const ok = verdict === want && r.code === wantCode;
    if (ok) pass++;
    else wrong.push({ id: c.id, state, want, verdict, code: r.code, wantCode,
      tail: r.out.split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 200) });
    line += (ok ? ' ' : ' !') + state + '=' + verdict;
  }
  /* A red verdict is only evidence if the SAME row answers differently when nothing is wrong
     with it. This is the comparison against the clean run, per row, not a threshold. */
  const baseline = got.healthy;
  for (const [state] of STATES.slice(1)) {
    total++;
    if (got[state] !== baseline) pass++;
    else wrong.push({ id: c.id, state, want: 'anything but the healthy verdict "' + baseline + '"',
      verdict: got[state], code: null, wantCode: null,
      tail: 'this row\'s broken run and its clean run got the same verdict — the runner cannot tell them apart' });
  }
  /* AND THE TWO RED ANSWERS MUST NOT COLLAPSE EITHER. "it crashed" and "it did not run" are
     different facts with different next steps, and reporting one as the other is how a crash
     spent six days looking like a gate that had nothing to say. The two crash SHAPES are
     allowed to agree with each other — they are the same fact — so what is required here is
     that silence is neither of them. */
  total++;
  if (got.silent !== got.escaped && got.silent !== got.filed) pass++;
  else wrong.push({ id: c.id, state: 'silent vs crashed', want: 'a different word from both crash shapes',
    verdict: got.silent + ' / ' + got.escaped + ' / ' + got.filed, code: null, wantCode: null,
    tail: 'a check that never started and a check that threw are being reported the same way' });
  console.log((wrong.some(w => w.id === c.id) ? 'MISSED  ' : 'CAUGHT  ') + c.id.padEnd(22) + line);
}

clean();

if (wrong.length) {
  console.log('\nwhat was wrong:');
  for (const w of wrong.slice(0, 40))
    console.log('  ' + w.id + ' · ' + w.state + ' — wanted ' + w.want +
      (w.wantCode === null ? '' : ' and exit ' + w.wantCode) + ', got ' + w.verdict +
      (w.code === null ? '' : ' and exit ' + w.code) + '\n      ' + w.tail);
}

console.log('\n' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
console.log('cal_crash ' + pass + '/' + total + ' caught');
