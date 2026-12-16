/* CALIBRATION — gates/parity.mjs
   A check that has never failed is not evidence. Five cases, each reintroducing a real way
   the two halves drift apart, then reverting.

   Case 1 is the one this gate exists for: it deletes an action from Code.gs and requires the
   gate to notice. That is the shape of the defect already on this project's record — three
   permission tiers that were documented, worked perfectly in the demo, and existed only in
   the browser, so every super-admin pane was unreachable on the deployed site. No suite that
   drives the demo can catch it, because the demo is the half that works.

   Read STDOUT, never the exit code.
   Run: node gates/cal_parity.mjs     (expect 5/5). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.                       */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const APP = join(REPO, 'assets/js/app.js');
/* Was repo/apps-script/Code.gs. That file was deleted with the Apps Script backend on
   30 July 2026 and this calibration then threw on the read at import time — it ran zero
   cases and the audit reported "no N/N tally" rather than a crash, so parity.mjs read as
   proven for a day while nothing had exercised it. parity.mjs itself had already migrated;
   only its proof lagged. The backend half is now the Netlify action table. */
const BACK = join(ROOT, 'netlify/actions/content.mjs');
/* Case 5 breaks the ROUTER's own table rather than an action file: `bootstrap` is declared in
   netlify/functions/api.mjs, and parity.mjs reads that file as part of the backend half. */
const API = join(ROOT, 'netlify/functions/api.mjs');

const run = () => { try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/parity.mjs')], { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT } })); } catch (e) { return String(e.stdout || ''); } };

const CASES = [
  /* Renaming the key is what removes the action: parity reads the backend's action set from
     `name: { tier: "…" }`, so a renamed key leaves the file parseable and the action gone. */
  { name: 'an action is removed from the backend while the client still calls it',
    file: BACK,
    break: s => s.replace('  savePref: {\n    tier: "user",', '  savePrefRenamed: {\n    tier: "user",'),
    expect: /in the Mock and NOT in the Netlify function[\s\S]{0,200}savePref/ },

  { name: 'an admin action loses its server-side tier check',
    file: BACK,
    break: s => s.replace('  adminSaveLinks: {\n    tier: "admin",', '  adminSaveLinks: {\n    tier: "user",'),
    expect: /reach the Netlify function without a server-side tier check[\s\S]{0,160}adminSaveLinks/ },

  /* RE-ANCHORED 16 September 2026, GATES-4. Both of these were dead and had been for weeks —
     `cal_parity` scored 2/4 and the two SKIPs were reported as `ok`. Observation 331 is the
     rule that fixes them: ANCHOR ON AN IDENTIFIER, NOT ON A SHAPE. The old case 3 matched a
     whole line, `if (action === "linkRegistry") return done({ ok: true, registry:
     s.linkRegistry || null });`, and the inline expression became the helper call
     `mockListOv(s, "links")`, so the line stopped existing while the action did not move.
     THE TARGET WAS ALSO WRONG, which the dead anchor was hiding: no client call site names
     `linkRegistry` at all, so "while the client still calls it" was false of it and the case
     could not have fired even with a live anchor. `savePref` is called twice from the client
     and implemented once in each half, which is what these two cases need. */
  { name: 'an action is removed from the Mock while the client still calls it',
    file: APP,
    break: s => s.replace('action === "savePref"', 'action === "savePrefRenamedInMock"'),
    expect: /in the Netlify function and NOT in the Mock[\s\S]{0,200}\bsavePref\b/ },

  { name: 'the client calls something neither half implements',
    file: APP,
    break: s => s.replace('api("savePref"', 'api("savePrefTypo"'),
    expect: /implemented nowhere[\s\S]{0,120}savePrefTypo/ },

  /* Added 16 September 2026. fb802cd gave SERVER_ONLY_BY_DESIGN a stale-row assertion and no
     case, so "1 of 1 declared row(s) match" proved only that the map had been read. A DECLARED
     EXEMPTION THAT MATCHES NOTHING EXEMPTS NOTHING (Observation 326) — and this one is the more
     dangerous direction of the two, because the row's job is to silence a P1 about an action
     living in one half only: the day `bootstrap` is renamed or removed, the row goes on
     silencing a name that is gone while the new name is reported as an undeclared orphan.
     The break renames the router's declaration, which is exactly that day. */
  { name: 'a server-only-by-design row names an action the backend no longer has',
    file: API,
    break: s => s.replace('  bootstrap: {\n    tier: "public",', '  bootstrapRenamed: {\n    tier: "public",'),
    expect: /SERVER_ONLY_BY_DESIGN row\(s\) describe an action that is no longer server-only[\s\S]{0,200}\bbootstrap\b/ },

  /* Added when the gate stopped hardcoding /withAdmin_|withSuper_/ and started deriving which
     wrappers are gated from their own bodies. The derivation must not accept a wrapper merely
     for being NAMED with*_ — so hollow out withArea_'s admin check and require the gate to
     report every action behind it. Without this case the derivation could quietly degrade
     into "any wrapper counts", which is worse than the list it replaced. */
  /* This case first removed ONLY the `!s.a` line and MISSED — correctly, and the miss is the
     more useful result. withArea_ still mentioned isSuperTier_ further down, so the gate still
     saw a privilege check, which is all it claims to see. The derivation answers "does this
     wrapper check privilege at all", not "is the check right"; a half-removed guard is invisible
     to it. That limit is now stated in parity.mjs's header, and the correctness of withArea_'s
     scope is proven behaviourally in verify_v8 instead — by signing in as a director and being
     refused another area. The case tests what the derivation actually claims. */
  /* RETIRED 31 July 2026 with the Apps Script backend. The wrapper derivation this case
     protected runs only on the Code.gs path; the Netlify backend declares a tier per action
     and parity.mjs reads that declaration directly, so there is no wrapper body to hollow
     out. The case above ('an admin action loses its server-side tier check') is the Netlify
     equivalent and covers the same P0. Restore this one only if wrappers ever come back. */
];

const FILES = [APP, BACK, API];
if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of FILES) if (existsSync(f + '.calbak')) { writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++; }
  console.log('repaired ' + n + ' file(s)'); process.exit(0);
}

const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
const RUN = CASES.slice(FROM, TO);
let caught = 0;
for (const c of RUN) {
  const original = readFileSync(c.file, 'utf8');
  const broken = c.break(original);
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the change could not be made'); continue; }
  writeFileSync(c.file + '.calbak', original);
  /* AM12-15 — restored in a finally: a throw between the break and the put-back can no longer leave the break on disk
     (75b8b73 shipped cal_integrity's break of intranet.css for ten hours; observation 431) */
  let out = '';
  try { writeFileSync(c.file, broken); out = run(); }
  finally { writeFileSync(c.file, original); try { unlinkSync(c.file + '.calbak'); } catch (e) {} }
  const hit = c.expect.test(out);
  console.log((hit ? 'CAUGHT  ' : 'MISSED  ') + c.name + (hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 220) + ']'));
  if (hit) caught++;
}
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
