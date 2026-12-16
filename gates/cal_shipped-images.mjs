/* cal_shipped-images.mjs — break it and watch it fail.

   A gate that has never failed is a gate nobody has tested. Two cases, one per shape the
   30 November 2026 fault actually took: a photo field in registry.json pointed back at a
   Drive URL, and a Drive URL inside the style guide's section HTML. Each case edits the
   file, runs shipped-images.mjs, restores the file, and reports. The restore runs in a
   finally block and from the pristine copy regardless: a calibration that dies half-way
   must not leave a broken module behind.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const REG = ROOT + '/repo/modules/registry.json';
const SG = ROOT + '/repo/modules/style-guide.json';
const DEAD = 'https://lh3.googleusercontent.com/d/10y0pTom51YMXnCnILmoVZvo__gaZjT-L=w1200';

const run = () => execFileSync(process.execPath, [ROOT + '/gates/shipped-images.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = out => Number((out.match(/(\d+) P1/) || [0, 0])[1]);

let pass = 0, total = 0;
const clean = p1(run());
console.log('baseline: ' + clean + ' P1' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));

const CASES = [
  ['a Drive URL back in a registry photo field', REG, 'hero-hub.jpg', DEAD],
  ['a Drive URL back inside style-guide section HTML', SG, 'assets/img/guide/RECAP.png', DEAD],
];
for (const [name, file, from, to] of CASES) {
  total++;
  const original = readFileSync(file, 'utf8');
  const broken = original.replace(from, to);
  if (broken === original) { console.log('  SKIP  ' + name + ' — the anchor text is not there any more'); continue; }
  try {
    backup(file);
    writeFileSync(file, broken);
    const got = p1(run());
    const ok = got > clean;
    if (ok) pass++;
    console.log('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  ' + name + '  (' + clean + ' -> ' + got + ' P1)');
    restore(file);
  } finally {
    restore(file);
    writeFileSync(file, original);
  }
}
console.log('\ncal_shipped-images ' + pass + '/' + total);
