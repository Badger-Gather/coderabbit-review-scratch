/* cal_coverage.mjs — prove the ratchet bites.

   Three cases, and the third is the one that matters: a gate that only ever reports a number
   is not a gate. It has to notice when a phase ADDS an uncovered string, which is the whole
   reason it exists now that Nicholas edits the sheet once at the end.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair } from './_calbak.mjs';
const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';
const original = readFileSync(APP, 'utf8');
const run = () => execFileSync(process.execPath, [ROOT + '/gates/coverage.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = o => Number((o.match(/(\d+) P1/) || [0, 0])[1]);
const count = o => Number((o.match(/(\d+) uncovered/) || [0, 0])[1]);


/* TEST-003, 3 September 2026 — the marker, and the way back from a run that was killed.
   See gates/_calbak.mjs for the incident this closes. */
if (process.argv.includes('--repair')) {
  const done = repair([APP]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}

const ANCHOR = 'function ovText(key) {';
const CASES = [
  ['a phase adds an unkeyed sentence',
   ANCHOR, 'var LEAK = "This sentence was never given a key."; ' + ANCHOR],
  ['a phase adds three of them',
   ANCHOR, 'var A = "One more unkeyed sentence here."; var B = "And a second unkeyed sentence."; ' +
           'var C = "And a third unkeyed sentence too."; ' + ANCHOR],
  ['a phase adds one INSIDE a wrapper — must NOT fire',
   ANCHOR, 'var OK = edt("app:cal:probe", "This sentence does have a key."); ' + ANCHOR],
  ['a Web Crypto algorithm is protocol — must NOT fire',
   ANCHOR, 'crypto.subtle.digest("SHA-256", new Uint8Array()); ' + ANCHOR],
  ['an ordinary digest call still carries unkeyed copy',
   ANCHOR, 'other.digest("This displayed sentence remains unkeyed."); ' + ANCHOR]
];

let pass = 0;
try {
  const cleanOut = run();
  const clean = count(cleanOut);
  /* The tree already carries a nonzero P1 count — 31 P1 at the baseline measured 12 November 2026, and the run prints its own baseline every time. Asking `p1 > 0` therefore answers yes for every case
     including the negative one — it passed the two positive cases without the gate having
     done anything, and failed the must-NOT-fire case while the gate behaved correctly.
     Every case asserts a DELTA against this baseline, never an absolute threshold. */
  const cleanP1 = p1(cleanOut);
  console.log('baseline: ' + clean + ' uncovered, ' + cleanP1 + ' P1');
  for (const [name, from, to] of CASES) {
    const broken = original.replace(from, to);
    if (broken === original) { console.log('  SKIP  ' + name); continue; }
    backup(APP);
    writeFileSync(APP, broken);
    const out = run();
    const expectFire = !/must NOT fire/.test(name);
    /* Both numbers are asserted as a delta against the baseline. Watching P1 alone would let
       a case pass while the uncovered count stood still, which is the same absolute-threshold
       blindness in a smaller form. */
    const fired = p1(out) > cleanP1 && count(out) > clean;
    const ok = fired === expectFire;
    if (ok) pass++;
    console.log('  ' + (ok ? 'PASS  ' : 'FAIL  ') + name + '  (' + count(out) + ' uncovered, ' + p1(out) + ' P1)');
    restore(APP);
  }
} finally { restore(APP); writeFileSync(APP, original); }
console.log('\ncal_coverage ' + pass + '/' + CASES.length);
