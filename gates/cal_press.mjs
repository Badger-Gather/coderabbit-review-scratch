/* cal_press.mjs — break the press four ways and watch gates/press.mjs notice three of them.

   Written 12 September 2026 with the gate it calibrates, as Stage 1 of the apple-design port.

   Every case edits components.css at an anchor that occurs EXACTLY ONCE in the file — a case whose
   anchor is missing or repeated prints SKIP and scores as a miss, never as a pass — refolds the
   preview through press.mjs, drives a real pointer, restores the file, and reports.

   IT DIFFERS FROM cal_motion_tokens IN ONE DELIBERATE WAY, and the difference is the difference
   between a source gate and a behavioural one. motion_tokens reports one finding per broken line,
   so that calibration can require EVERY new finding to carry the case's code. press.mjs reports
   what a person would meet, and one broken rule is met in more than one place: deleting the colour
   channel is both "nothing happened when I pressed" and "reduced motion has no feedback left", and
   they are two codes for one defect. So a case here passes when the P0 count rises AND the named
   code is among the new findings — not when it is the only one. Requiring `every` would mark a
   gate that reported a defect twice as having missed it.

   THE FOURTH CASE MUST STAY SILENT. brightness(.92) to brightness(.90) is a change of taste, not a
   defect, and a gate that reddens on it forbids a permitted state — docs/CHECKS.md's second rule.

   A run that misses any case ends on a FAIL line, because ops/audit.mjs reads a calibration as red
   only on a P0, an "N failed" or a FAIL line, and the first P0 figure here is always the clean
   baseline. It refuses a dirty start — a .calbak already beside the sheet — rather than take a
   broken sheet for the original, and it puts the sheet back on SIGINT, SIGTERM and SIGHUP. The
   restore also runs in a finally block, and the .calbak marker stands while a break is live
   (gates/_calbak.mjs).

   IT IS SLOW AND IT IS REGISTERED browser: true FOR THAT REASON. Five browser passes, each folding
   a ten-megabyte preview and signing in three times. Registered as a source check it would take the
   six-minute ceiling, be SIGKILLed on every pass, and read as DID NOT RUN having proved nothing.
*/
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair, MARK } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const SHEET = ROOT + '/repo/assets/css/components.css';

if (process.argv.includes('--repair')) {
  const done = repair([SHEET]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
if (existsSync(SHEET + MARK)) {
  console.log('FAIL  REFUSING TO RUN — ' + SHEET + MARK + ' is on disk, so a previous run left its break in the sheet.\n' +
    '      Run node gates/cal_press.mjs --repair first; taking the sheet as it stands would make that break the original.');
  process.exit(1);
}
const original = readFileSync(SHEET, 'utf8');
const putBack = () => { restore(SHEET); writeFileSync(SHEET, original); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { putBack(); console.log('\ninterrupted — components.css restored\n'); process.exit(130); });

const run = () => execFileSync(process.execPath, [ROOT + '/gates/press.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT }, maxBuffer: 8 << 20 });
const p0 = out => Number((out.match(/(\d+) findings \((\d+) P0/) || [0, 0, 0])[2]);
const p0lines = out => out.split('\n').filter(l => l.startsWith('P0 '));
const codeOf = l => (l.match(/^P0 (\S+)/) || [])[1];
const count = (hay, needle) => hay.split(needle).length - 1;

/* THE COLOUR CHANNEL — the one rule that makes a press visible at all. */
const COLOUR = ':where(button, .btn):active:not([disabled]):not([aria-disabled="true"]) { filter: brightness(.92); }';
/* THE CANCEL — scoped to a pointer that can hover, because losing :hover is the cancel. */
const CANCEL_Q = '@media (hover: hover) {';
/* THE MOVEMENT CHANNEL, and the guard that keeps it off under reduced motion. Anchored across all
   three lines because `@media (prefers-reduced-motion: no-preference) {` alone is not unique in
   this sheet — the armed state opens one too. */
const MOVE = `@media (prefers-reduced-motion: no-preference) {
  .btn:active:not([disabled]):not([aria-disabled="true"]) { transform: translateY(1px); }
}`;

const CASES = [
  // name, anchor, replacement, must it fire, the code a new finding must carry
  ['the colour channel is deleted',
    COLOUR, '/* the press rule, removed by cal_press */', true, 'A1-NO-PRESS'],

  ['the cancel stops matching a mouse',
    CANCEL_Q, '@media (hover: none) {', true, 'A2-NO-CANCEL'],

  ['the movement escapes its reduced-motion guard',
    MOVE, '.btn:active:not([disabled]):not([aria-disabled="true"]) { transform: translateY(1px); }',
    true, 'A4-TRANSFORM-UNDER-REDUCE'],

  ['the press is merely darker, which is taste and not a defect',
    'filter: brightness(.92);', 'filter: brightness(.90);', false],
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
    backup(SHEET);
    writeFileSync(SHEET, original.replace(from, () => to));
    let out = '';
    try { out = run(); }
    catch (e) { out = String((e && e.stdout) || '') + String((e && e.stderr) || ''); }
    const got = p0(out);
    const fresh = p0lines(out).filter(l => !before.has(l));
    const codes = [...new Set(fresh.map(codeOf).filter(Boolean))];
    const ok = shouldFire ? (got > clean && codes.includes(code)) : got === clean;
    if (ok) pass++;
    const label = ok ? (shouldFire ? 'CAUGHT ' : 'IGNORED') : (shouldFire ? 'MISSED ' : 'FIRED  ');
    console.log('  ' + label + '  ' + name + '  (' + clean + ' -> ' + got + ' P0' + (codes.length ? ', ' + codes.join(' ') : '') + ')');
    restore(SHEET);
  }
} finally {
  putBack();
}
console.log('\ncal_press ' + pass + '/' + CASES.length);
if (pass < CASES.length) console.log('FAIL  ' + (CASES.length - pass) + ' of ' + CASES.length + ' cases missed — the gate no longer notices what the lines above name');
