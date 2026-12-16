/* cal_image-provenance.mjs — break it and watch it fail.

   A gate that has never failed is a gate nobody has tested. Two cases, one per way the
   30 November 2026 fault would have had to move under the provenance rule:

     1. A bundled picture's recorded hash no longer matches the file — the swap itself.
        The break is made on the RECORD side (the entry's hash is falsified) rather than
        by writing to the .jpg: _calbak keeps its pristine copies as text, and a binary
        picture read and rewritten as text is a corrupted picture, so the one file this
        calibration writes to is the JSON record. The gate compares the same two values
        either way; which side moved is not the thing being proved.
     2. A bundled picture with no entry at all — its entry is removed from the record,
        which is what a shipped default pointing at an unrecorded picture looks like to
        the gate's first rule.

   Each case edits gates/image-provenance.json, runs image-provenance.mjs, restores the
   record, and reports. The restore runs in a finally block and from the pristine copy
   regardless: a calibration that dies half-way must not leave a broken record behind.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const RECORD = ROOT + '/gates/image-provenance.json';
const TARGET = 'repo/assets/img/photos/g6.jpg';

const run = () => execFileSync(process.execPath, [ROOT + '/gates/image-provenance.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = out => Number((out.match(/(\d+) P1/) || [0, 0])[1]);

let pass = 0, total = 0;
const clean = p1(run());
console.log('baseline: ' + clean + ' P1' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));

const original = readFileSync(RECORD, 'utf8');

const CASES = [
  ['a recorded hash that no longer matches the bundled picture', (doc) => {
    doc.images[TARGET].sha256 = '0'.repeat(64);
  }],
  ['a bundled picture with its entry removed', (doc) => {
    delete doc.images[TARGET];
  }],
];
for (const [name, breakIt] of CASES) {
  total++;
  try {
    backup(RECORD);
    const doc = JSON.parse(original);
    if (!doc.images[TARGET]) { console.log('  SKIP  ' + name + ' — the target entry is not in the record'); continue; }
    breakIt(doc);
    writeFileSync(RECORD, JSON.stringify(doc, null, 2) + '\n');
    const got = p1(run());
    const ok = got > clean;
    if (ok) pass++;
    console.log('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  ' + name + '  (' + clean + ' -> ' + got + ' P1)');
    restore(RECORD);
  } finally {
    restore(RECORD);
    writeFileSync(RECORD, original);
  }
}
console.log('\ncal_image-provenance ' + pass + '/' + total);
