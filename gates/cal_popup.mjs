/* cal_popup.mjs — break the pop-up's gestures four ways and watch gates/popup.mjs notice three.

   Written 12 September 2026 with the gate it calibrates, as Stage 3 of the apple-design port —
   the half of Stage 3 that survived, the quick-slider half having been struck the same day.

   Every case edits ui/components.js at an anchor that occurs EXACTLY ONCE — a case whose anchor
   is missing or repeated prints SKIP and scores as a miss — refolds the preview through
   popup.mjs, drives a real pointer, restores the file, and reports.

   IT RUNS THE GATE'S FIRST PASS ONLY, through BSI_POPUP_ONE. Five runs of both passes would be
   most of twenty minutes and would be SIGKILLed at the browser ceiling; the reduced-motion pass
   re-proves the same handlers with one extra assertion, and the cases below are not about it.

   THE FOURTH MUST STAY SILENT. Moving the spring's damping from 0.82 to 0.70 changes how the
   panel settles and nothing else — a gate that reddened on it would forbid a permitted state.

   A run that misses any case ends on a FAIL line. It refuses a dirty start and puts the file back
   on SIGINT, SIGTERM and SIGHUP.
*/
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair, MARK } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const SRC = ROOT + '/repo/assets/js/ui/components.js';

if (process.argv.includes('--repair')) {
  const done = repair([SRC]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
if (existsSync(SRC + MARK)) {
  console.log('FAIL  REFUSING TO RUN — ' + SRC + MARK + ' is on disk, so a previous run left its break in the file.\n' +
    '      Run node gates/cal_popup.mjs --repair first.');
  process.exit(1);
}
const original = readFileSync(SRC, 'utf8');
const putBack = () => { restore(SRC); writeFileSync(SRC, original); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { putBack(); console.log('\ninterrupted — ui/components.js restored\n'); process.exit(130); });

const run = () => execFileSync(process.execPath, [ROOT + '/gates/popup.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT, BSI_POPUP_ONE: '1' }, maxBuffer: 8 << 20 });
const p0 = out => Number((out.match(/(\d+) findings \((\d+) P0/) || [0, 0, 0])[2]);
const p0lines = out => out.split('\n').filter(l => l.startsWith('P0 '));
const codeOf = l => (l.match(/^P0 (\S+)/) || [])[1];
const count = (hay, needle) => hay.split(needle).length - 1;

const CASES = [
  ['the panel stops being told where it came from',
    '        setOrigin(originRect);', '        /* setOrigin removed by cal_popup */', true, 'P1-ORIGIN'],

  ['the upward drag stops resisting and tracks 1:1',
    'M.rubberBand(dy, el.getBoundingClientRect().height || 400, 0.55)', 'dy', true, 'P3-NO-RUBBERBAND'],

  /* THE THRESHOLD ITSELF IS NOT OBSERVABLE, and two runs of this calibration proved it. Putting
     `Math.abs(v) > 250` out of reach routes a fast flick to the projection branch, which carries
     the same gesture 499px and dismisses it anyway — both rules agree, so nothing changes on
     screen and the case MISSED. What IS observable is the projection: remove it and a drag in
     the band between the two thresholds stops being dismissed. */
  ['the resting point stops accounting for momentum',
    '(dy + (M ? M.project(v) : 0)) > h * 0.4', '(dy + 0) > h * 0.4', true, 'P9-NO-PROJECTION'],

  ['the spring settles differently, which is taste and not a defect',
    'damping: dismiss ? 1 : 0.82,', 'damping: dismiss ? 1 : 0.70,', false],
];

let pass = 0;
try {
  const cleanOut = run();
  const clean = p0(cleanOut);
  const before = new Set(p0lines(cleanOut));
  console.log('baseline: ' + clean + ' P0' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));
  for (const [name, from, to, shouldFire, code] of CASES) {
    const n = count(original, from);
    if (n !== 1) { console.log('  SKIP     ' + name + ' — the anchor occurs ' + n + ' times, not once'); continue; }
    backup(SRC);
    writeFileSync(SRC, original.replace(from, () => to));
    let out = '';
    try { out = run(); } catch (e) { out = String((e && e.stdout) || '') + String((e && e.stderr) || ''); }
    const got = p0(out);
    const fresh = p0lines(out).filter(l => !before.has(l));
    const codes = [...new Set(fresh.map(codeOf).filter(Boolean))];
    const ok = shouldFire ? (got > clean && codes.includes(code)) : got === clean;
    if (ok) pass++;
    const label = ok ? (shouldFire ? 'CAUGHT ' : 'IGNORED') : (shouldFire ? 'MISSED ' : 'FIRED  ');
    console.log('  ' + label + '  ' + name + '  (' + clean + ' -> ' + got + ' P0' + (codes.length ? ', ' + codes.join(' ') : '') + ')');
    restore(SRC);
  }
} finally {
  putBack();
}
console.log('\ncal_popup ' + pass + '/' + CASES.length);
if (pass < CASES.length) console.log('FAIL  ' + (CASES.length - pass) + ' of ' + CASES.length + ' cases missed — the gate no longer notices what the lines above name');
