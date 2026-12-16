/* cal_prefs.mjs — break the two preference blocks three ways and watch gates/prefs.mjs notice.

   Written 12 September 2026 with the gate it calibrates, as Stage 5 of the apple-design port.

   Every case edits base.css at an anchor that occurs EXACTLY ONCE — a case whose anchor is
   missing or repeated prints SKIP and scores as a miss, never as a pass — refolds the preview
   through prefs.mjs, forces the preference, restores the file, and reports.

   THE THIRD CASE IS THE IMPORTANT ONE AND IT IS NOT ABOUT THE CSS. It breaks the gate's own
   ability to force `prefers-reduced-transparency` by pointing the CDP call at a feature name
   Chromium does not know. Playwright cannot emulate that query at all, so the whole stage rests
   on one CDP call working; if it ever stops working the gate must say so rather than quietly
   measure an ordinary page and report it clean. prefs.mjs asks matchMedia whether the page
   agrees it is in that state before it asserts anything, and this proves that guard fires.

   THE FOURTH MUST STAY SILENT. Changing the solid ground from --surface-card to --white is a
   change of taste between two tokens that are the same colour; a gate that reddened on it would
   forbid a permitted state.

   A run that misses any case ends on a FAIL line, because ops/audit.mjs reads a calibration as
   red only on a P0, an "N failed" or a FAIL line, and the first P0 figure here is always the
   clean baseline. It refuses a dirty start and puts the sheet back on SIGINT, SIGTERM and SIGHUP.
*/
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair, MARK } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const SHEET = ROOT + '/repo/assets/css/base.css';
const GATE = ROOT + '/gates/prefs.mjs';

if (process.argv.includes('--repair')) {
  const done = repair([SHEET, GATE]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
for (const f of [SHEET, GATE]) if (existsSync(f + MARK)) {
  console.log('FAIL  REFUSING TO RUN — ' + f + MARK + ' is on disk, so a previous run left its break in place.\n' +
    '      Run node gates/cal_prefs.mjs --repair first; taking the file as it stands would make that break the original.');
  process.exit(1);
}
const originals = { [SHEET]: readFileSync(SHEET, 'utf8'), [GATE]: readFileSync(GATE, 'utf8') };
const putBack = () => { for (const f of [SHEET, GATE]) { restore(f); writeFileSync(f, originals[f]); } };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { putBack(); console.log('\ninterrupted — base.css and prefs.mjs restored\n'); process.exit(130); });

const run = () => execFileSync(process.execPath, [GATE],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT }, maxBuffer: 8 << 20 });
const p0 = out => Number((out.match(/(\d+) findings \((\d+) P0/) || [0, 0, 0])[2]);
const p0lines = out => out.split('\n').filter(l => l.startsWith('P0 '));
const codeOf = l => (l.match(/^P0 (\S+)/) || [])[1];
const count = (hay, needle) => hay.split(needle).length - 1;

const SOLID = '    background-color: var(--surface-card) !important;';
const KILLBLUR = `    -webkit-backdrop-filter: none !important;
            backdrop-filter: none !important;
  }
  /* the hairlines drawn in rgba resolve to the one border colour this site has */`;
const FEATURE = "{ name: 'prefers-reduced-transparency', value: 'reduce' }";

const CASES = [
  // name, file, anchor, replacement, must it fire, the code a new finding must carry
  ['the plates stay translucent under reduced transparency', SHEET,
    SOLID, '    background-color: rgba(255, 255, 255, .55) !important;', true, 'STILL-TRANSLUCENT'],

  ['the blur is no longer killed under reduced transparency', SHEET,
    KILLBLUR, `    -webkit-backdrop-filter: blur(6px) !important;
            backdrop-filter: blur(6px) !important;
  }
  /* the hairlines drawn in rgba resolve to the one border colour this site has */`, true, 'STILL-BLURRED'],

  ['the gate can no longer force the preference it cannot emulate', GATE,
    FEATURE, "{ name: 'prefers-reduced-transparency-NOT-A-FEATURE', value: 'reduce' }", true, 'NO-EMULATION'],

  ['the solid ground is --white rather than --surface-card, which is the same colour', SHEET,
    SOLID, '    background-color: var(--white) !important;', false],
];

let pass = 0;
try {
  const cleanOut = run();
  const clean = p0(cleanOut);
  const before = new Set(p0lines(cleanOut));
  console.log('baseline: ' + clean + ' P0' + (clean === 0 ? '  ok' : '  !! not clean, calibration is meaningless'));
  for (const [name, file, from, to, shouldFire, code] of CASES) {
    const n = count(originals[file], from);
    if (n !== 1) { console.log('  SKIP     ' + name + ' — the anchor occurs ' + n + ' times, not once'); continue; }
    backup(file);
    writeFileSync(file, originals[file].replace(from, () => to));
    let out = '';
    try { out = run(); } catch (e) { out = String((e && e.stdout) || '') + String((e && e.stderr) || ''); }
    const got = p0(out);
    const fresh = p0lines(out).filter(l => !before.has(l));
    const codes = [...new Set(fresh.map(codeOf).filter(Boolean))];
    const ok = shouldFire ? (got > clean && codes.includes(code)) : got === clean;
    if (ok) pass++;
    const label = ok ? (shouldFire ? 'CAUGHT ' : 'IGNORED') : (shouldFire ? 'MISSED ' : 'FIRED  ');
    console.log('  ' + label + '  ' + name + '  (' + clean + ' -> ' + got + ' P0' + (codes.length ? ', ' + codes.join(' ') : '') + ')');
    restore(file);
  }
} finally {
  putBack();
}
console.log('\ncal_prefs ' + pass + '/' + CASES.length);
if (pass < CASES.length) console.log('FAIL  ' + (CASES.length - pass) + ' of ' + CASES.length + ' cases missed — the gate no longer notices what the lines above name');
