/* cal_link-names.mjs — break it and watch it fail.

   A gate that has never failed is a gate nobody has tested. Two cases, one per half
   of the CON-02 correction: the aria-label taken off the strip link, and the picture's
   alt emptied again. Each case edits app.js, runs link-names.mjs, restores the file,
   and reports. The restore runs in a finally block and from the pristine copy
   regardless: a calibration that dies half-way must not leave a broken app.js behind.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';

const run = () => execFileSync(process.execPath, [ROOT + '/gates/link-names.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = out => Number((out.match(/(\d+) P1/) || [0, 0])[1]);

let pass = 0, total = 0;
const clean = p1(run());
console.log('baseline: ' + clean + ' P1' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));

const CASES = [
  ['the strip link loses its name', `'" aria-label="' + esc(name) + '">'`, `'">'`],
  ['the strip picture loses its alt', 'photo("area:" + id + ":photo:" + n, f, "", alt)', 'photo("area:" + id + ":photo:" + n, f, "", "")'],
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
console.log('\ncal_link-names ' + pass + '/' + total);
