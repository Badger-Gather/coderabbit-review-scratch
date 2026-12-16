/* cal_type_floor.mjs — move the type floor three ways and watch gates/type_floor.mjs notice.

   Written 12 September 2026 with the gate it calibrates, as Stage 4 of the apple-design port.

   IT CALIBRATES THE MEASUREMENT, NOT THE RATCHET, and that is deliberate. type_floor's finding
   is a comparison against a recorded number, so breaking the CSS and watching the P0 appear
   would prove only that `>` works. What can actually rot here is the MEASUREMENT underneath it
   — a wrong floor constant, a selector that matches nothing, a walk that fails to sign in and
   silently measures the signed-out site. All three show up as the counted debt moving the wrong
   way, so each case below changes the type scale and requires the count to follow it.

   IT RUNS THE GATE IN REBASELINE MODE OVER THREE ROUTES AT ONE WIDTH. The full walk is 66
   routes at four widths and takes about twelve minutes; four of those would be most of an hour
   and would be SIGKILLed at the twenty-minute browser ceiling. Rebaseline mode prints the tally
   and compares nothing, which is exactly what this needs.

   THE THIRD CASE MUST STAY SILENT. Making text BIGGER must not raise the debt, and a gate that
   reported it would be counting something other than what it claims.

   A run that misses any case ends on a FAIL line. It refuses a dirty start and puts the sheet
   back on SIGINT, SIGTERM and SIGHUP.
*/
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup, restore, repair, MARK } from './_calbak.mjs';

const ROOT = process.env.BSI_ROOT || '.';
const SHEET = ROOT + '/repo/assets/css/tokens.css';

if (process.argv.includes('--repair')) {
  const done = repair([SHEET]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
if (existsSync(SHEET + MARK)) {
  console.log('FAIL  REFUSING TO RUN — ' + SHEET + MARK + ' is on disk, so a previous run left its break in the sheet.\n' +
    '      Run node gates/cal_type_floor.mjs --repair first.');
  process.exit(1);
}
const original = readFileSync(SHEET, 'utf8');
const putBack = () => { restore(SHEET); writeFileSync(SHEET, original); };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { putBack(); console.log('\ninterrupted — tokens.css restored\n'); process.exit(130); });

const ENV = {
  ...process.env, BSI_ROOT: ROOT, BSI_TYPE_REBASELINE: '1',
  /* ROUTES CHOSEN FOR WHAT THEY CONTAIN, NOT FOR BEING FIRST IN THE MANIFEST. The first version
     of this calibration walked '#/', '#/account' and '#/training' and every case MISSED: the
     tally sat at exactly 13 through both token changes. Two reasons, and both are the kind a
     calibration is for. '#/training' is not a route this app has — it is absent from
     gates/routes.json, so it rendered nothing and contributed nothing. And Home and the account
     page carry almost no PROSE at --fs-sentence, so moving the sentence floor moved nothing that
     the measurement counts. A calibration that walks pages without the thing it is breaking
     proves only that the number is stable. These three are prose-heavy and use both bands. */
  BSI_TYPE_ROUTES: '#/module/help,#/module/legal,#/module/people', BSI_TYPE_WIDTHS: '390',
};
const run = () => execFileSync(process.execPath, [ROOT + '/gates/type_floor.mjs'],
  { encoding: 'utf8', env: ENV, maxBuffer: 8 << 20 });
const tally = out => { const m = out.match(/"total":\s*(\d+)/); return m ? Number(m[1]) : null; };
const count = (hay, needle) => hay.split(needle).length - 1;

/* THE BAND TOKENS, NOT THE ROLE ALIASES, AND THE DIFFERENCE IS THE WHOLE CASE. The first two
   versions of this calibration broke `--fs-sentence` and `--fs-grid` and missed every case: the
   tally sat at 13, then at 55, unmoved. Those are ROLE ALIASES pointing at a band, and
   intranet.css — which paints the module pages this walks — reads `--fs-sentence` ZERO times.
   body is a flat `1rem`. So the alias was changed, the preview was refolded, the new value was
   confirmed present in the folded bytes, and nothing on screen moved, because nothing on those
   screens was reading it.

   Breaking the BAND moves everything downstream of it, alias and direct consumer alike, which is
   what a floor check has to notice. It is also the honest regression to rehearse: a band is what
   somebody actually nudges. */
const BAND4 = '--fs-4:.90rem;';

const CASES = [
  ['the 14.4px band is nudged down, so everything reading it drops under the sentence floor',
    BAND4, '--fs-4:.80rem;', 'rise'],
  ['the 12.5px grid band is nudged under the 11px date edge',
    '--fs-2:.78rem;', '--fs-2:.62rem;', 'rise'],
  ['the 14.4px band is nudged UP, which must not raise the debt',
    BAND4, '--fs-4:.96rem;', 'not-rise'],
];

let pass = 0;
try {
  const cleanOut = run();
  const clean = tally(cleanOut);
  if (clean === null) {
    console.log('FAIL  the clean run printed no tally, so nothing below can be compared.');
    console.log(cleanOut.slice(0, 600));
    process.exit(0);
  }
  console.log('baseline: 0 P0  ok — ' + clean + ' elements under their role floor across three routes at 390px');
  for (const [name, from, to, expect] of CASES) {
    const n = count(original, from);
    if (n !== 1) { console.log('  SKIP     ' + name + ' — the anchor occurs ' + n + ' times, not once'); continue; }
    backup(SHEET);
    writeFileSync(SHEET, original.replace(from, () => to));
    let out = '';
    try { out = run(); } catch (e) { out = String((e && e.stdout) || '') + String((e && e.stderr) || ''); }
    const got = tally(out);
    const ok = got === null ? false : (expect === 'rise' ? got > clean : got <= clean);
    if (ok) pass++;
    const label = ok ? (expect === 'rise' ? 'CAUGHT ' : 'IGNORED') : (expect === 'rise' ? 'MISSED ' : 'FIRED  ');
    console.log('  ' + label + '  ' + name + '  (' + clean + ' -> ' + (got === null ? 'no tally' : got) + ')');
    restore(SHEET);
  }
} finally {
  putBack();
}
console.log('\ncal_type_floor ' + pass + '/' + CASES.length);
if (pass < CASES.length) console.log('FAIL  ' + (CASES.length - pass) + ' of ' + CASES.length + ' cases missed — the gate no longer measures what the lines above name');
