/* cal_placeholders.mjs — break it case by case and watch it fail.

   A gate that has never failed is a gate nobody has tested. The ruling asked for this one to
   be "calibrated against a build with one removed", so the first case is exactly that: delete
   a placeholder from a template and confirm the gate notices the value has nowhere to go.

   Each case edits app.js, runs placeholders.mjs, restores the file, and reports. The restore
   runs in a finally block: a calibration that dies half-way must not leave a broken app.js
   behind, because the next thing anybody does is refold.
*/
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';
const MOD = ROOT + '/repo/modules/initiatives.json';
const original = readFileSync(APP, 'utf8');

const run = () => execFileSync(process.execPath, [ROOT + '/gates/placeholders.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p1 = out => Number((out.match(/(\d+) P1/) || [0, 0])[1]);

/* Two further cases used to break Code.gs to prove the server half of the fmt() comparison.
   The Apps Script backend was deleted on 30 July 2026 and both were retired. The Netlify
   actions now say their sentences through fmt() too, and the last case below breaks the Mock's
   copy of one of them (20 Oct 2026). */
const CASES = [
  ['a placeholder removed from the template',
    '"Due in {days} days · {date}", { days: days, date: txt }',
    '"Due soon", { days: days, date: txt }'],
  ['a placeholder renamed in the template',
    '"Due in {days} days · {date}", { days: days, date: txt }',
    '"Due in {day} days · {date}", { days: days, date: txt }'],
  ['the values object dropped',
    'edf("app:due:overdue", "Overdue since {date}", { date: txt })',
    'edf("app:due:overdue", "Overdue since {date}")'],
  ['a value renamed but not the template',
    'edf("app:admin:imported", "Imported {n}.", { n: r2.imported })',
    'edf("app:admin:imported", "Imported {n}.", { count: r2.imported })'],
  /* The old anchor for this case lived in Code.gs. The srv: templates it covered are now
     implemented in the Mock inside app.js, so the case is repointed rather than retired —
     an fmt() template and its values object still have to agree. SWP-21 (GATES-18), re-anchored
     6 Oct 2026: the sentence gained "or mailto:", and the case had SKIPPED since. */
  ['a server template supplied with the wrong value name',
    '"Row {row} needs an id, a label, and an address starting with https:// or mailto:.", { row: badRow }',
    '"Row {row} needs an id, a label, and an address starting with https:// or mailto:.", { line: badRow }'],
  /* 20 Oct 2026: the shadowing test now counts an anonymous function's parameters, which took
     35 false findings away. This proves a real one inside an anonymous function still counts. */
  ['a function concatenated inside an anonymous function',
    'paid.forEach(function (r) { p += r.points || 0;',
    'paid.forEach(function (r) { p += r.points || 0; p += "" + toast;'],
  /* 20 Oct 2026: the backend is now read with its quote escapes undone. This proves the quote
     itself is still compared, not dropped: one half saying ' where the other says " is drift. */
  ['a Mock sentence that differs from the server only in its quote mark',
    '"srv:import:name-none", "No account is named \\"{name}',
    '"srv:import:name-none", "No account is named \'{name}']
];


/* TEST-003, 3 September 2026 — the marker, and the way back from a run that was killed.
   See gates/_calbak.mjs for the incident this closes. */
if (process.argv.includes('--repair')) {
  const done = repair([APP, MOD]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}

let pass = 0;
let total = CASES.length;
let clean = 0;
try {
  clean = p1(run());
  console.log('baseline: ' + clean + ' P1' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));
  for (const [name, from, to] of CASES) {
    const broken = original.replace(from, to);
    if (broken === original) { console.log('  SKIP  ' + name + ' — the anchor text is not there any more'); continue; }
    backup(APP);
    writeFileSync(APP, broken);
    const got = p1(run());
    const ok = got > clean;
    if (ok) pass++;
    console.log('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  ' + name + '  (' + clean + ' -> ' + got + ' P1)');
    restore(APP);
  }
} finally {
  restore(APP);
  writeFileSync(APP, original);
}
/* DEF-9, 11 November 2026 - the phrase check gets the same treatment as the token
   checks: "Coming soon" written onto a tile's title in a content module must come
   back reported, with the file named. The module is restored from its own backup
   whatever happens, and then from the pristine copy regardless. */
const modOriginal = readFileSync(MOD, 'utf8');
total++;
try {
  const brokenMod = modOriginal.replace('"title": "Initiatives"', '"title": "Coming soon"');
  if (brokenMod === modOriginal) {
    console.log('  SKIP  a placeholder phrase on a tile - the anchor text is not there any more');
  } else {
    backup(MOD);
    writeFileSync(MOD, brokenMod);
    const out = run();
    const ok = p1(out) > clean && /P1\s+phrase/.test(out) && out.includes('initiatives.json');
    if (ok) pass++;
    console.log('  ' + (ok ? 'CAUGHT' : 'MISSED') + '  a placeholder phrase on a tile  (' + clean + ' -> ' + p1(out) + ' P1)');
    restore(MOD);
  }
} finally {
  restore(MOD);
  writeFileSync(MOD, modOriginal);
}
console.log('\ncal_placeholders ' + pass + '/' + total);
