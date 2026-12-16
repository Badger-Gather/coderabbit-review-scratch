/* cal_skeleton.mjs — break the skeleton gate on purpose, one assertion at a time.

   Written 27 August 2026 beside gates/skeleton.mjs. A check nobody has broken on purpose is a
   check nobody has tested, and a check that goes red for a reason it does not NAME sends the
   next session to the wrong file with confidence.

   THE ONE THING THIS FILE HAS TO DO DIFFERENTLY from every other calibration here. The gate it
   calibrates reads app.js and then renders the FOLDED PREVIEW, and the preview is a generated
   file: editing SKEL_SHAPE in repo/ changes nothing a browser can see until the preview is
   folded again. Every break below therefore refolds, and the restore refolds a last time. A
   version of this file that skipped the refold reported 0/6 with six perfectly good cases.

   AND THE BROWSER CASES ARE SCOPED TO ONE ADDRESS EACH. The full walk is forty-two addresses;
   run six times that is most of an evening. Each case names the single address that proves it,
   through BSI_SKEL_ROUTES, and the address is chosen to be one the CLEAN tree does not already
   report under that assertion — otherwise the case passes with the gate deleted.

     node gates/cal_skeleton.mjs
*/
import { readFileSync, writeFileSync, statSync, utimesSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup as calBackup, drop as calDrop, repair as calRepair } from './_calbak.mjs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'repo/assets/js/app.js');
const PREVIEW = join(ROOT, 'preview/Badger_Supports_Intranet_PREVIEW.html');

const fold = () => {
  try { execFileSync('python3', [join(ROOT, 'repo/scripts/fold_preview.py'), join(ROOT, 'repo'), PREVIEW], { stdio: 'ignore' }); }
  catch (e) { console.log('  (the preview could not be folded — ' + String(e.message).slice(0, 90) + ')'); }
};

const run = (routes, sourceOnly) => {
  const env = { ...process.env, BSI_ROOT: ROOT };
  if (routes) env.BSI_SKEL_ROUTES = routes;
  if (sourceOnly) env.BSI_SKEL_SOURCE_ONLY = '1';
  env.BSI_SKEL_REPORT = '_skel/cal-report.json';
  try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/skeleton.mjs')], { encoding: 'utf8', env, timeout: 240000 })); }
  catch (e) { return String(e.stdout || '') + String(e.stderr || ''); }
};

/* THE VERDICT LINES ARE NOT FINDINGS, and they carry the assertion ids in square brackets.
   Splitting the whole output glues "[SK2] 17 shapes declared" onto the last finding block, so
   the clean tree appeared to already report SK2 and the case for it read MISSED while the gate
   was catching it perfectly. Cut the tail off first. */
const body = o => { const i = o.search(/^\[[A-Z]/m); return i < 0 ? o : o.slice(0, i); };
const blocks = (o, id) => body(o).split(/\n(?=P[012] \[)/).filter(b => /^P[012] \[/.test(b) && b.includes('[' + id + ']'));
const inBlock = (o, id, ...needles) => blocks(o, id).some(b => needles.every(n => n.test(b)));


/* TEST-003, 3 September 2026 — THE MARKER, AND THE WAY BACK FROM A RUN THAT WAS KILLED.
   The pristine copy is written beside each file as <file>.calbak before the first break and
   dropped after the last, so a SIGKILL — which none of the handlers above can catch, and which
   is exactly what ops/audit.mjs sends at its timeout — leaves a copy the next runner can find.
   See gates/_calbak.mjs for the incident this closes. --repair is what puts them back. */
const MARKED = [APP];
if (process.argv.includes('--repair')) {
  const done = calRepair(MARKED);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
for (const f of MARKED) calBackup(f);
const dropMarkers = () => { for (const f of MARKED) calDrop(f); };

const SNAP = new Map(), MTIME = new Map();
const snap = f => { SNAP.set(f, readFileSync(f, 'utf8')); const st = statSync(f); MTIME.set(f, [st.atime, st.mtime]); };
snap(APP);
let dirty = false;
const restore = () => {
  for (const [f, s] of SNAP) {
    try {
      if (readFileSync(f, 'utf8') !== s) writeFileSync(f, s);
      const [a, m] = MTIME.get(f); utimesSync(f, a, m);
    } catch (e) { /* nothing useful to say here that the next read will not say louder */ }
  }
  if (dirty) { fold(); dirty = false; }
};
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { restore(); dropMarkers(); console.log('\ninterrupted — tree restored\n'); process.exit(130); });
process.on('uncaughtException', e => { restore(); dropMarkers(); console.error('\nthrew — tree restored\n', e); process.exit(1); });

/* Every mutation goes through this, and it throws when nothing changed — a regex that quietly
   matches nothing gives a calibration reporting MISSED for a reason with nothing to do with
   the gate, which is how cal_editable came to be recorded 5/5 while running 2/5. */
const editApp = (from, to, refold) => {
  const src = SNAP.get(APP);
  if (!src.includes(from)) throw new Error('cal_skeleton could not find ' + JSON.stringify(from.slice(0, 70)) + ' in app.js — the break did not happen.');
  writeFileSync(APP, src.replace(from, to));
  if (refold) { dirty = true; fold(); }
};

/* The two shapes the cases below rewrite, quoted exactly as app.js carries them today. */
const SKILLS_LINE = '    skills:    {"seq": ["bar", "panel:28"]},';
const GENERIC_LINE = '    _:         { panel: 1, lines: 20 }';
/* Home is the subject for the grid case: its stand-in draws the directorate grid the page draws.
   Quoted exactly as app.js carries it; batch 13 of the skeleton run retunes it, and this line
   moves with it — an anchor that quietly stops matching is a case that quietly stops breaking. */
const HOME_LINE = '    home:      {"seq": ["hero", "cards:2x2", "text:1", "cards:3x3", "cards:2x2"], "lines": 3},';

const CASES = [
  { id: 'SK1', name: 'a registry type loses the shape written for it',
    routes: null, sourceOnly: true,
    break: () => editApp(SKILLS_LINE, '', false),
    expect: o => inBlock(o, 'SK1', /registry type "skills"/, /skills-guide/),
    names: 'the type "skills" and the page that carries it' },

  { id: 'SK2', name: 'a shape is added that nothing on the site can select',
    routes: null, sourceOnly: true,
    break: () => editApp(GENERIC_LINE, '    ledger:    { panel: 1, lines: 4 },\n' + GENERIC_LINE, false),
    expect: o => inBlock(o, 'SK2', /SKEL_SHAPE key "ledger"/, /nothing on the site can select/),
    names: 'the unreachable key "ledger"' },

  /* #/module/style-guide is the address these three use because the CLEAN tree reports no SK3
     and no SK4 there — the shared shape happens to stand at nearly the right height in front of
     it, and both open with a panel. Any address the clean run already reports would pass these
     cases with the assertion deleted. */
  { id: 'SK3', name: 'a shape is made far taller than the page it stands in for',
    routes: '#/module/style-guide',
    break: () => editApp(GENERIC_LINE, '    _:         { panel: 1, lines: 80 }', true),
    expect: o => inBlock(o, 'SK3', /#\/module\/style-guide/, /tolerance/),
    names: 'the address, both heights and the tolerance' },

  { id: 'SK4', name: 'a shape opens with a block the page does not open with',
    routes: '#/module/style-guide',
    break: () => editApp(GENERIC_LINE, '    _:         { seq: ["hero", "panel:20"] }', true),
    expect: o => inBlock(o, 'SK4', /#\/module\/style-guide/, /opens with a big banner/),
    names: 'the address and what each side opens with' },

  { id: 'SK5', name: 'a shape draws picture strips in front of a page with no pictures',
    /* #/admin is used here because the `admin` shape draws no cards at all today, so it draws
       no picture strips and the clean tree reports no SK5 there. Give it cards with pictures
       and the assertion has something to catch. */
    routes: '#/admin',
    break: () => editApp('    admin:     {"seq": ["bar", "panel:24"]},',
                         '    admin:     { bar: 1, panel: 1, cols: 3, cards: 3, img: 1, lines: 8 },', true),
    expect: o => inBlock(o, 'SK5', /#\/admin\b/, /picture strip/),
    names: 'the address and the picture strips it draws' },

  { id: 'SK6', name: 'a shape stops drawing the grid the page draws',
    /* #/home is the subject (it was #/module/report until batch 1 of the skeleton run took the
     grid out of the shared shape, after which the clean tree already said this there): Home's
     page HAS grids and its stand-in draws them, so removing the grid from the shape exercises
     the second arm — the page draws boxes and the stand-in holds no room for them. */
    routes: '#/home',
    /* EVERY grid comes off, not just the cards: the two-up row and the foot row are `.grid`s of
       panels and the gate reads those as grids too, so a break that leaves them proves nothing. */
    break: () => editApp(HOME_LINE, '    home:      { seq: ["hero", "text:1"] },', true),
    expect: o => inBlock(o, 'SK6', /#\/home/, /the page draws a grid of boxes/),
    names: 'the address and the grid the page draws' },
];

/* NEGATIVE CASES. Every false positive this gate has produced earns one. Both of these were
   real: the first version read a title band and a search bar as two different things, and
   reported every admin address and the resource finder as opening wrongly when they open
   exactly as they should. */
const NEGATIVES = [
  { name: 'a page whose stand-in draws no pictures is not reported for pictures',
    routes: '#/module/style-guide',
    break: () => editApp(GENERIC_LINE, '    _:         { panel: 1, cols: 3, cards: 3, img: 0, lines: 3 }', true),
    expect: o => blocks(o, 'SK5').length === 0 },

  { name: 'a title band and a search bar are not reported as a mismatched opening',
    routes: '#/admin',
    break: () => { /* nothing is broken: the clean tree must already be quiet here */ },
    expect: o => !inBlock(o, 'SK4', /#\/admin\b/) },
];

let caught = 0, total = 0;
try {
  const cleanSrc = run(null, true);
  const cleanSG = run('#/module/style-guide');
  const cleanRP = run('#/home');
  const cleanAD = run('#/admin');
  const cleanFor = c => (c.sourceOnly ? cleanSrc : c.routes === '#/home' ? cleanRP : c.routes === '#/admin' ? cleanAD : cleanSG);

  console.log('\ncontrol: on the unmodified tree the gate reports ' +
    [...new Set([...(cleanSrc + cleanSG + cleanRP + cleanAD).matchAll(/^P[012] \[([A-Z0-9]+)\]/gm)].map(m => m[1]))].join(' ') +
    ' across the four control runs. Every case below must ADD a finding of its own.');

  for (const c of CASES) {
    total++;
    let out = '';
    try { c.break(); out = run(c.routes, c.sourceOnly); }
    catch (e) { out = 'BREAK FAILED: ' + e.message; }
    finally { restore(); }
    const clean = cleanFor(c);
    const cleanCount = blocks(clean, c.id).length;
    const caseCount = blocks(out, c.id).length;
    if (caseCount <= cleanCount && c.expect(clean)) {
      console.log('  MISSED  ' + c.name + '\n          THE CLEAN TREE ALREADY SAYS THIS, so the case proves nothing.');
    } else if (caseCount > cleanCount && c.expect(out)) {
      caught++;
      console.log('  CAUGHT  ' + c.name + '\n          expected the failure to name: ' + c.names);
    } else {
      console.log('  MISSED  ' + c.name + '\n          expected the failure to name: ' + c.names +
        '\n          got: ' + (out.split('\n').filter(l => /^P[012] \[/.test(l)).join(' | ') || '(no findings)'));
    }
  }

  for (const n of NEGATIVES) {
    total++;
    let out = '';
    try { n.break(); out = run(n.routes); } catch (e) { out = 'BREAK FAILED: ' + e.message; }
    finally { restore(); }
    if (n.expect(out)) { caught++; console.log('  QUIET   ' + n.name); }
    else console.log('  FALSE+  ' + n.name + '\n          the gate reported something it should have stayed quiet about.');
  }
} finally { restore(); dropMarkers(); }

console.log('\ncorpus: ' + CASES.length + ' deliberate breaks (one per assertion) and ' + NEGATIVES.length + ' negative cases, each restored and refolded');
console.log('cal_skeleton ' + caught + '/' + total + ' cases confirmed');
