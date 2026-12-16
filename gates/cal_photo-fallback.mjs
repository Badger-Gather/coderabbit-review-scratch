/* cal_photo-fallback.mjs — break it and watch it fail.

   A gate that has never failed is a gate nobody has tested. One case, the exact shape
   the CON-01 fault took: the floor line in photo() pointed back at the source itself,
   so a remote picture's fallback re-requested the failing address. The case edits
   app.js, runs photo-fallback.mjs, restores the file, and reports. The restore runs
   in a finally block and from the pristine copy regardless: a calibration that dies
   half-way must not leave a broken app.js behind.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';

const run = () => execFileSync(process.execPath, [ROOT + '/gates/photo-fallback.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = out => Number((out.match(/(\d+) P1/) || [0, 0])[1]);

let pass = 0, total = 0;
const clean = p1(run());
console.log('baseline: ' + clean + ' P1' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));

const CASES = [
  ['the floor points back at the source itself', '? markSrc() : shipped;', '? shipped : shipped;'],
];
for (const [name, from, to] of CASES) {
  total++;
  const original = readFileSync(APP, 'utf8');
  const broken = original.replace(from, to);
  if (broken === original) { console.log('  SKIP  ' + name + ' — the anchor text is not there any more'); continue; }
  try {
    backup(APP);
    writeFileSync(APP, broken);
    const got = p1(run());
    const ok = got > clean;
    if (ok) pass++;
    console.log('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  ' + name + '  (' + clean + ' -> ' + got + ' P1)');
    restore(APP);
  } finally {
    restore(APP);
    writeFileSync(APP, original);
  }
}
console.log('\ncal_photo-fallback ' + pass + '/' + total);
