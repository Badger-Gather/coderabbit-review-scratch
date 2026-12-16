/* cal_motion_tokens.mjs — break a sheet twenty-three ways and watch the gate notice twenty of them.

   Every case edits components.css at an anchor that occurs EXACTLY ONCE in the file — a case whose
   anchor is missing or repeated prints SKIP and scores as a miss, never as a pass — runs
   motion_tokens.mjs, restores the file, and reports. A case that must fire passes only when the P0
   count rises AND every new finding carries the code the case names, so a literal caught under the
   wrong code (a var() fallback reported as a plain literal, with advice to use the token already
   there) is a miss. Three cases must stay silent: a literal inside a comment, which the plan's
   one-line grep would count; a transition-duration longhand in a sibling rule inside a
   reduced-motion block, which a flat pattern would report; and a selector named `.transition:`.

   A run that misses any case ends on a FAIL line, because ops/audit.mjs reads a calibration as red
   only on a P0, an "N failed" or a FAIL line, and the first P0 figure here is always the clean
   baseline: until 11 September 2026 a 6/17 run read as ok. It refuses a dirty start — a .calbak
   already beside the sheet — rather than take a broken sheet for the original, and it puts the
   sheet back on SIGINT, SIGTERM and SIGHUP. The restore also runs in a finally block, and the
   .calbak marker stands while a break is live (gates/_calbak.mjs).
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
    '      Run node gates/cal_motion_tokens.mjs --repair first; taking the sheet as it stands would make that break the original.');
  process.exit(1);
}
const original = readFileSync(SHEET, 'utf8');
const putBack = () => { restore(SHEET); writeFileSync(SHEET, original); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { putBack(); console.log('\ninterrupted — components.css restored\n'); process.exit(130); });

const run = () => execFileSync(process.execPath, [ROOT + '/gates/motion_tokens.mjs'],
  { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
const p0 = out => Number((out.match(/(\d+) P0/) || [0, 0])[1]);
const p0lines = out => out.split('\n').filter(l => l.startsWith('P0 '));
const count = (hay, needle) => hay.split(needle).length - 1;

/* .ev-evrow's hover, the one-property shorthand Stage 0 tokenised at components.css:2854 — a live
   rule, outside every media query. */
const LIVE = 'transition:background var(--dur-1) ease;';
/* The end of the universal rule inside the reduced-motion block that opens at components.css:2246. */
const REDUCE = 'transition-duration:.001ms!important;scroll-behavior:auto!important}';
/* That block's last rule and its closing brace: whatever follows is outside it again. */
const REDUCE_END = '.evr-card:hover,.evr-card:focus-within{transform:none}\n}';
/* THE ARMED STATE'S no-preference block, anchored by the RULE INSIDE IT rather than by the
   block's opening line. The bare `@media (prefers-reduced-motion: no-preference) {` is not
   unique and was never safe as an anchor: components.css now opens three of them — the armed
   state's, the press transform Stage 1 added on 12 September 2026, and one at :2110 that has
   always been written without the space before its brace and so never matched. A case whose
   anchor occurs twice prints SKIP and scores as a MISS, so this calibration dropped to 22/23
   and ended on a FAIL line the moment a legitimate new block landed — the check reporting a
   defect in itself as a defect in the gate. Anchor on something that identifies ONE block. */
const NOPREF = '@media (prefers-reduced-motion: no-preference) {\n  :where(button, .btn)[data-armed="1"] {';
const NOPREF_PROBED = '@media (prefers-reduced-motion: no-preference) {\n  .cal-probe{transition-duration:.3s}\n  :where(button, .btn)[data-armed="1"] {';

const CASES = [
  // name, anchor, replacement, must it fire, the code a new finding must carry
  ['a literal duration returns',                           LIVE, 'transition:background .12s ease;',                              true,  'literal-duration'],
  ['a literal easing function returns',                    LIVE, 'transition:background var(--dur-1) cubic-bezier(.2,.7,.3,1);', true,  'literal-easing'],
  ['a token that tokens.css does not define',              LIVE, 'transition:background var(--dur-9) ease;',                      true,  'undefined-token'],
  ['a literal inside a comment, which must not count',     LIVE, '/* transition: opacity .15s ease */ ' + LIVE,                   false],
  ['a literal transition-duration on a live rule',         LIVE, LIVE + 'transition-duration:.3s;',                               true,  'literal-duration'],
  ['a transition-duration in a sibling rule inside a reduce block, which must not count',
                                                          REDUCE, REDUCE + '\n  .cal-probe{transition-duration:.3s}',           false],
  ['a literal transition: shorthand inside a reduce block', REDUCE, REDUCE + '\n  .cal-probe{transition:opacity .3s ease}',     true,  'literal-duration'],
  ['a transition-duration inside a no-preference block',   NOPREF, NOPREF_PROBED,                                          true,  'literal-duration'],
  ['a transition-duration just after a reduce block closes', REDUCE_END, REDUCE_END + '\n.cal-probe{transition-duration:.3s}',  true,  'literal-duration'],
  ['a transition-duration under a reduce query that is one of a list', REDUCE_END,
    REDUCE_END + '\n@media (prefers-reduced-motion: reduce), (min-width: 1px){.cal-probe{transition-duration:.3s}}',             true,  'literal-duration'],
  ['a selector named .transition:, which must not count',  REDUCE_END, REDUCE_END + '\n.transition:hover{color:var(--cal-nothing)}', false],
  ['a unit in capitals',                                   LIVE, 'transition:background .12S ease;',                              true,  'literal-duration'],
  ['a property name in capitals',                          LIVE, 'TRANSITION:background .12s ease;',                              true,  'literal-duration'],
  ['a vendor-prefixed shorthand',                          LIVE, LIVE + '-webkit-transition:background .12s ease;',               true,  'literal-duration'],
  ['a vendor-prefixed longhand',                           LIVE, LIVE + '-webkit-transition-duration:.3s;',                       true,  'literal-duration'],
  ['a token in the wrong letter case',                     LIVE, 'transition:background var(--DUR-1) ease;',                      true,  'undefined-token'],
  ['a token with its prefix mistyped',                     LIVE, 'transition:background var(--dru-1) ease;',                      true,  'undefined-token'],
  ['a token with a non-ASCII suffix',                      LIVE, 'transition:background var(--dur-1é) ease;',                     true,  'undefined-token'],
  ['a literal written as a var() fallback',                LIVE, 'transition:background var(--dur-1, 120ms) ease;',              true,  'literal-fallback'],
  ['a negative delay',                                     LIVE, 'transition:background var(--dur-1) ease -.05s;',                true,  'literal-duration'],
  ['a literal linear() easing function',                   LIVE, 'transition:background var(--dur-1) linear(0,.5,1);',            true,  'literal-easing'],
  ['a motion token redefined outside tokens.css',          LIVE, '--dur-1:900ms;' + LIVE,                                         true,  'token-redefined'],
  ['a transition value carrying a var() this sheet defines', LIVE, '--cal-t:background .9s ease;transition:var(--cal-t);',       true,  'not-a-motion-token'],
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
    const out = run();
    const got = p0(out);
    const fresh = p0lines(out).filter(l => !before.has(l));
    const codes = [...new Set(fresh.map(l => (l.match(/\[([\w-]+)\]/) || [])[1]))];
    const ok = shouldFire ? got > clean && fresh.length > 0 && codes.every(c => c === code) : got === clean;
    if (ok) pass++;
    const label = ok ? (shouldFire ? 'CAUGHT ' : 'IGNORED') : (shouldFire ? 'MISSED ' : 'FIRED  ');
    console.log('  ' + label + '  ' + name + '  (' + clean + ' -> ' + got + ' P0' + (codes.length ? ', ' + codes.join(' ') : '') + ')');
    restore(SHEET);
  }
} finally {
  putBack();
}
console.log('\ncal_motion_tokens ' + pass + '/' + CASES.length);
if (pass < CASES.length) console.log('FAIL  ' + (CASES.length - pass) + ' of ' + CASES.length + ' cases missed — the gate no longer notices what the lines above name');
