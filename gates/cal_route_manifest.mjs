/* cal_route_manifest.mjs — break the manifest gate on purpose, one assertion at a time.

   Written 2026-08-14 beside gates/route_manifest.mjs. A check nobody has broken on purpose is
   a check nobody has tested, and a check that goes red for a reason it does not NAME sends the
   next session to the wrong file with confidence.

   Two rules this file is written to obey, both paid for elsewhere in this package:

     BREAK EACH GUARD SEPARATELY. One case per assertion id. Where two assertions could both
     catch one break, the case would pass with either deleted and could not say which is live.

     PROVE THE BREAK HAPPENED. Every mutation below is asserted to have changed the file. A
     regex that quietly matches nothing gives a calibration reporting MISSED for a reason with
     nothing to do with the gate — which is how cal_editable came to be recorded 5/5 while
     running 2/5.

   The clean tree is measured first and every case must ADD its own id to what the clean run
   already says. A case satisfied by a pre-existing finding proves nothing.
*/
import { readFileSync, writeFileSync, statSync, utimesSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup as calBackup, drop as calDrop, repair as calRepair } from './_calbak.mjs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROUTES = join(ROOT, 'gates/routes.json');
const APP = join(ROOT, 'repo/assets/js/app.js');
/* RM6's subject. Added 16 September 2026 by review — the assertion shipped uncalibrated
   and this file's own corpus line said 'one per assertion' while it held five of six. */
const EXEMPT = join(ROOT, 'gates/route-exemptions.json');

const run = () => {
  try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/route_manifest.mjs')],
    { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } })); }
  catch (e) { return String(e.stdout || '') + String(e.stderr || ''); }
};

const blocks = (o, id) => o.split(/\n(?=P[012] \[)/).filter(b => /^P[012] \[/.test(b) && b.includes('[' + id + ']'));
const inBlock = (o, id, ...needles) => blocks(o, id).some(b => needles.every(n => n.test(b)));
const ids = o => [...new Set([...o.matchAll(/^P[012] \[([A-Z0-9]+)\]/gm)].map(m => m[1]))];


/* TEST-003, 3 September 2026 — THE MARKER, AND THE WAY BACK FROM A RUN THAT WAS KILLED.
   The pristine copy is written beside each file as <file>.calbak before the first break and
   dropped after the last, so a SIGKILL — which no handler below can catch, and which is exactly
   what ops/audit.mjs sends at its timeout — leaves a copy the next runner can find. See
   gates/_calbak.mjs for the incident. --repair is what puts them back. */
if (process.argv.includes('--repair')) {
  const done = calRepair([ROUTES, APP, EXEMPT]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
for (const f of [ROUTES, APP, EXEMPT]) calBackup(f);
const dropMarkers = () => { for (const f of [ROUTES, APP, EXEMPT]) calDrop(f); };

const SNAP = new Map(), MTIME = new Map();
const snap = f => { SNAP.set(f, readFileSync(f, 'utf8')); const st = statSync(f); MTIME.set(f, [st.atime, st.mtime]); };
for (const f of [ROUTES, APP, EXEMPT]) snap(f);
const restore = () => {
  for (const [f, s] of SNAP) {
    try { if (readFileSync(f, 'utf8') !== s) writeFileSync(f, s);
          const [a, m] = MTIME.get(f); utimesSync(f, a, m); } catch (e) {}
  }
};
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(sig, () => { restore(); dropMarkers(); console.log('\ninterrupted — tree restored\n'); process.exit(130); });
process.on('uncaughtException', e => { restore(); dropMarkers(); console.error('\nthrew — tree restored\n', e); process.exit(1); });

/* Every mutation goes through one of these two, and both throw when nothing changed. */
const editRoutes = fn => {
  const j = JSON.parse(SNAP.get(ROUTES));
  const before = JSON.stringify(j.routes);
  fn(j);
  if (JSON.stringify(j.routes) === before) throw new Error('the route mutation changed nothing — the case would be testing the clean tree.');
  writeFileSync(ROUTES, JSON.stringify(j, null, 2));
};
/* RM6's mutation. Same shape as editRoutes: it throws when nothing changed, so a case that
   silently edits nothing cannot report a pass. */
const editExempt = fn => {
  const j = JSON.parse(SNAP.get(EXEMPT));
  const before = JSON.stringify(j);
  fn(j);
  if (JSON.stringify(j) === before) throw new Error('the exemption mutation changed nothing — the case would be testing the clean tree.');
  writeFileSync(EXEMPT, JSON.stringify(j, null, 1));
};
const editText = (file, from, to) => {
  const src = SNAP.get(file);
  if (!src.includes(from)) throw new Error('cal_route_manifest could not find ' + JSON.stringify(from.slice(0, 60)) + ' in ' + file + ' — the break did not happen.');
  writeFileSync(file, src.replace(from, to));
};

const CASES = [
  { id: 'RM1', name: 'a pane that renders is dropped from the manifest',
    break: () => editRoutes(j => { j.routes = j.routes.filter(r => r !== '#/admin/people'); }),
    expect: o => inBlock(o, 'RM1', /#\/admin\/people/, /"people"/),
    names: 'the missing address #/admin/people and the pane id it belongs to' },

  { id: 'RM2', name: 'an address is left behind after its pane is deleted',
    break: () => editRoutes(j => { j.routes.push('#/admin/permissions2'); }),
    expect: o => inBlock(o, 'RM2', /#\/admin\/permissions2/, /no ADMIN_PANES entry/),
    names: 'the orphaned address and the words "no ADMIN_PANES entry"' },

  { id: 'RM3', name: 'a signpost is walked as though it were a pane',
    /* changelog carries route: "#/module/changelog" — walking it measures that module under an
       admin name. It used to be `areapages`, which DBGIT-1 deleted on 3 September 2026: an
       address with no pane behind it fires RM2, and this case is about RM3, so the calibration
       had to move to a signpost that still exists rather than keep a name that no longer does. */
    break: () => editRoutes(j => { j.routes.push('#/admin/changelog'); }),
    expect: o => inBlock(o, 'RM3', /#\/admin\/changelog/, /#\/module\/changelog/),
    names: 'the signpost address and the page it actually redirects to' },

  { id: 'RM4', name: 'an address that redirects is put back in the manifest',
    break: () => editRoutes(j => { j.routes.push('#/admin/person'); }),
    expect: o => inBlock(o, 'RM4', /#\/admin\/person/, /redirectRoute\(\)/),
    names: 'the redirecting address and the call that answers it' },

  /* RM6, added 16 September 2026 by review. The assertion landed in 78524f3 as a TIER-1 P0 with
     no case in this file, and this file's corpus line has said "one per assertion" throughout —
     so the line was a claim about six assertions measured over five. The break is the exact one
     the assertion exists to catch: a row in gates/route-exemptions.json naming an address the
     manifest does not carry, which is what twenty-four rows were doing when GATES-10 found them.
     The first `exempt` block is taken by name off the file rather than written here, so the case
     does not go stale the day a gate is renamed. */
  { id: 'RM6', name: 'an exemption row names an address the manifest does not carry',
    break: () => editExempt(j => {
      const gate = Object.keys(j.exempt || {}).sort()[0];
      if (!gate) throw new Error('gates/route-exemptions.json has no exempt block to break.');
      (j.exempt[gate].routes = j.exempt[gate].routes || []).push('#/admin/zz-not-a-route');
    }),
    expect: o => inBlock(o, 'RM6', /#\/admin\/zz-not-a-route/, /exempt\[/),
    names: 'the dead address and the exemption block it sits in' },

  { id: 'RM5-literal', assertId: 'RM5', name: 'ADMIN_PANES stops being a plain array literal',
    /* honest.mjs H6b and ops/_probe_skeleton.mjs both regex-parse this array. A computed list
       makes all three readers silently blind instead of loudly broken, which is why the
       structural break gets its own case rather than sharing RM5's. */
    break: () => editText(APP, '  var ADMIN_PANES = [', '  var ADMIN_PANES = buildAdminPanes(); var ADMIN_PANES_SRC = ['),
    expect: o => inBlock(o, 'RM5', /plain array literal/, /honest\.mjs|_probe_skeleton/),
    names: 'the words "plain array literal" and the other readers that depend on it' },
];

/* A NEGATIVE CASE. Every false positive this gate ever produces should earn one; this is the
   first, and it is the shape the rest follow — the exact input that could fool the gate, with
   the gate required to stay quiet. #/admin/person/<address> is a real deep link: it dispatches
   through the hidden `person` pane and paints. RM2 splits on the first segment, and a version
   that split on the whole tail reported it as an unknown pane. */
const NEGATIVE = {
  name: 'a deep link under a hidden pane is not reported as an unknown pane',
  break: () => editRoutes(j => { j.routes.push('#/admin/person/demo.arun@wisc.edu'); }),
  expect: o => !/#\/admin\/person\/demo\.arun@wisc\.edu/.test(o),
};

let caught = 0, total = 0;
try {
  const clean = run();
  const cleanIds = ids(clean);
  console.log('\ncontrol: route_manifest on the unmodified tree reports ' +
    (cleanIds.length ? cleanIds.join(' ') : 'NOTHING — every case below must produce its own finding from nothing') + '.');

  for (const c of CASES) {
    total++;
    const assertId = c.assertId || c.id;
    let out = '';
    try { c.break(); out = run(); } catch (e) { out = 'BREAK FAILED: ' + e.message; }
    finally { restore(); }
    /* A DELTA against the clean run, not an absolute threshold. Two properties, and the
       second is the one that is usually skipped: the case must ADD a finding under this
       assertion id — `caseCount > cleanCount` — AND the text of that finding must name what
       was broken. On a tree that already carries findings, "is there a finding" passes every
       positive case whatever the gate does; that is cal_coverage's recorded defect and
       honest.mjs's H5 exists to catch it. */
    const cleanCount = blocks(clean, assertId).length;
    const caseCount = blocks(out, assertId).length;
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

  total++;
  let nout = '';
  try { NEGATIVE.break(); nout = run(); } catch (e) { nout = 'BREAK FAILED: ' + e.message; }
  finally { restore(); }
  if (NEGATIVE.expect(nout)) { caught++; console.log('  QUIET   ' + NEGATIVE.name); }
  else console.log('  FALSE+  ' + NEGATIVE.name + '\n          the gate reported a legitimate address as a finding.');
} finally { restore(); dropMarkers(); }

console.log('\ncorpus: ' + CASES.length + ' deliberate breaks (one per assertion) and 1 negative case, each restored');
console.log('cal_route_manifest ' + caught + '/' + total + ' cases confirmed');
