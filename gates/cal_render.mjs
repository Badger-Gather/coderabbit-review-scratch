/* cal_render.mjs — calibration for gates/render.mjs.
   =============================================================================
   render.mjs shipped on 14 August 2026 with no calibration, and it is now a tier-1 check that
   can block a publish. A gate nobody has broken on purpose is a gate nobody has tested.

   ONE CASE PER ASSERTION THE GATE MAKES, and each case is judged on TWO questions, not one:

     * broken tree   — does the gate fail, UNDER THE RIGHT CODE? A check that goes red for a
                       reason it does not name sends the next person to the wrong file with
                       confidence, so `caught` requires the finding's own code (R1-BLANK,
                       R2-CONSOLE, …), never merely "findings went up".
     * pristine tree — is the gate QUIET about that same code? Without this half a case passes
                       whether or not its break was applied, which is how cal_editable came to
                       report 5/5 and measure 2/5.

   THE POSITIVE CASES
     R1  an address that paints nothing            -> R1-BLANK
     R2  an address that throws to the console     -> R2-CONSOLE
     R3  a primary button with a transparent bg    -> R3-INVISIBLE
     R4  a text element collapsed to zero height   -> R4-COLLAPSED
     R5  one data-edit key on two different texts  -> R5-DUPKEY
     R6  an address in the walk that paints a 404   -> R6-NOTFOUND

   THE NEGATIVE CASES — every false positive earns one, with the exact string that fooled it.
   Both of these were found and killed while render.mjs was being written, and both would come
   back the moment somebody "simplified" the exclusion that stops them:

     N1  <option> elements are ALWAYS 0px tall in Chromium — the platform draws that list, not
         the page. The gate's first run produced 36 findings and every one was an <option>
         inside a working <select>. An <option> is NOT an R4 finding.
     N2  innerText applies text-transform, so one source string rendered once under
         `text-transform:uppercase` and once plain comes back as "ROLES NEEDED" and
         "Roles Needed" and reads as two texts under one key. The gate's first run reported
         five such pairs and every one was a CSS rule. That is NOT an R5 finding.

   HOW IT RUNS. The whole tree is copied to a scratch directory in the system temp dir —
   OUTSIDE the mounted package, because the desktop bridge cannot unlink and a half-restored
   repo/ left behind is worse than no calibration. Each case is applied to a FRESH copy of the
   pristine scratch, refolded there, and the REAL gates/render.mjs is run with BSI_ROOT pointed
   at it. The gate under test is never itself copied or modified.

   Every case is confirmed APPLIED before it is run: a replace that matched nothing is reported
   SKIP with the anchor named, never counted as a pass. CHECKS.md rules a calibration SKIP whose
   reason is a missing anchor a finding at failure severity, so a SKIP here prints the anchor.

   One route, `#/account`, carries five of the six assertions and both negatives — it paints, it
   has exactly one visible .btn-primary, and it is reached signed in. That makes a case about
   three seconds instead of about ninety. R6 is the exception and needs a SECOND address, one
   that does not exist, because its subject is the route list rather than the page.

     node gates/cal_render.mjs
     BSI_ROOT=/path/to/package node gates/cal_render.mjs
*/
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { tmpdir } from 'os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, '..');
const GATE = join(HERE, 'render.mjs');
const ROUTE = '#/account';

/* ---- the files a case may break, named once so a SKIP can say which anchor went missing ---- */
const APP = 'repo/assets/js/app.js';
const CSS = 'repo/assets/css/intranet.css';

/* The dispatcher line every markup case hangs off. If this string ever changes, four cases
   SKIP and say so by name rather than quietly passing. */
const DISPATCH = '    else if (page === "account") renderAccount();';

/* A helper the injecting cases share: render the account page as normal, then add one thing.
   Injecting AFTER the real render keeps the break to exactly the thing under test — a case
   that also perturbs the page it measures is testing two things and naming one. */
const inject = html =>
  `    else if (page === "account") { renderAccount(); var __cal = document.createElement("div");` +
  ` __cal.innerHTML = ${JSON.stringify(html)}; document.getElementById("view").appendChild(__cal); }`;

const CASES = [
  {
    id: 'R1', code: 'R1-BLANK',
    name: 'an address that paints nothing',
    file: APP, from: DISPATCH,
    to: '    else if (page === "account") { document.getElementById("view").innerHTML = ""; }',
  },
  {
    id: 'R2', code: 'R2-CONSOLE',
    name: 'an address that throws to the console',
    file: APP, from: DISPATCH,
    /* A REAL uncaught throw, not console.error(). The gate is asked whether a member's browser
       logged an error while the page painted, and a hand-written console.error would prove only
       that console.error reaches the listener. The setTimeout takes it out of any try/catch the
       router wraps the render in — which is exactly how the errors Nicholas found himself got
       past every gate that measured the same page. */
    to: '    else if (page === "account") { renderAccount(); setTimeout(function () { window.__calRenderNothing.boom(); }, 0); }',
  },
  {
    id: 'R3', code: 'R3-INVISIBLE',
    name: 'a primary button with a transparent background',
    file: CSS, append:
      '\n/* cal_render R3 */\n.btn-primary{background-color:rgba(0,0,0,0) !important;background-image:none !important}\n',
  },
  {
    id: 'R4', code: 'R4-COLLAPSED',
    name: 'a text element collapsed to zero height',
    /* overflow stays visible on purpose. The gate excludes `overflow:hidden` at height 0 by
       shape, because that pattern is a deliberate clip and not a collapse — break it the way a
       regression would, or the case measures the exclusion instead of the assertion. */
    file: CSS, append:
      '\n/* cal_render R4 */\n#view h1{height:0 !important;min-height:0 !important;overflow:visible}\n',
  },
  {
    id: 'R5', code: 'R5-DUPKEY',
    name: 'two elements carrying the same data-edit key with different text',
    file: APP, from: DISPATCH,
    to: inject('<span data-edit="cal.render.dup">Open the Team Canva</span>' +
               '<span data-edit="cal.render.dup">Open the Badger Supports Canva Team</span>'),
  },

  {
    id: 'R6', code: 'R6-NOTFOUND',
    name: 'an address in the walk that paints a Page Not Found',
    /* NO FILE IS BROKEN. The break IS the route list: an address the manifest claims this site
       serves, which the router does not. BSI_RENDER_ROUTES is the manifest substitute the gate
       offers for exactly this — the gate reads it into the same ROUTES variable — so a case
       costs three seconds instead of the seven minutes a real manifest edit and a full walk
       would. #/account is walked alongside it so a run that finds nothing at all is still
       distinguishable from a run that found the 404: the baseline covers the first.

       4 September 2026. The gate had no R6 and reported the walk CLEAN over seven manifest
       addresses that painted "Page Not Found" at all four widths. */
    routes: ROUTE + ',#/module/not-a-real-page-cal',
  },

  /* ---- negatives: the gate must stay QUIET ------------------------------------------------ */
  /* Each negative carries a CONTROL: the same injection, at the same anchor, changed only in the
     one respect that makes it a real defect. The control MUST fire. Without it a negative passes
     when the injection never reached the page at all — a quiet gate and an empty page produce the
     same "quiet", and that is precisely how a calibration comes to report a number it has not
     measured. The control is not counted in the score; it is the licence to count the negative. */
  {
    id: 'N1', code: 'R4-COLLAPSED', negative: true,
    name: '<option> elements, 0px tall in Chromium by platform, are not an R4 finding',
    file: APP, from: DISPATCH,
    to: inject('<label>Directorate<select><option>Choose one</option>' +
               '<option>Peer Support</option><option>Outreach</option></select></label>'),
    /* Same words, same place, in a <span> forced to 0px instead of an <option> that is 0px by
       platform. One is the browser; one is a member who cannot read the label. */
    control: inject('<label>Directorate<span style="height:0;display:block;overflow:visible">Choose one</span></label>'),
  },
  {
    id: 'N2', code: 'R5-DUPKEY', negative: true,
    name: '"ROLES NEEDED" and "Roles Needed" under one key are one string, not an R5 finding',
    file: APP, from: DISPATCH,
    /* The exact string that fooled the first run. One source text, two CSS treatments, one key —
       which is a legitimate, common state. If this case ever fires, someone has changed the
       collector back from textContent to innerText. */
    to: inject('<span data-edit="cal.render.caps" style="text-transform:uppercase">Roles Needed</span>' +
               '<span data-edit="cal.render.caps">Roles Needed</span>'),
    /* Same key, same casing trick, but the SOURCE strings genuinely differ. */
    control: inject('<span data-edit="cal.render.caps" style="text-transform:uppercase">Roles Needed</span>' +
                    '<span data-edit="cal.render.caps">Shifts Needed</span>'),
  },
];

/* ------------------------------------------------------------------ the scratch tree */
const BASE = mkdtempSync(join(tmpdir(), 'bsi-cal-render-'));
const PRISTINE = join(BASE, 'pristine');
const WORK = join(BASE, 'work');

const fold = tree => execFileSync('python3',
  [join(tree, 'repo/scripts/fold_preview.py'), join(tree, 'repo'),
   join(tree, 'preview/Badger_Supports_Intranet_PREVIEW.html')],
  { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const runGate = (tree, routes) => {
  try {
    return execFileSync(process.execPath, [GATE], {
      encoding: 'utf8',
      env: { ...process.env, BSI_ROOT: tree, BSI_RENDER_ROUTES: routes || ROUTE },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) { return String((e.stdout || '') + (e.stderr || '')); }
};

/* A gate's result is its stdout. An empty one means it did not run, never that it found
   nothing — so say which, rather than counting a silent crash as "quiet". */
const codesIn = out => {
  if (!/\d+ findings|no findings/.test(out)) return null;
  return (out.match(/^P[01] ([A-Z0-9-]+)/gm) || []).map(l => l.replace(/^P[01] /, ''));
};

let ran = 0, passed = 0, skipped = 0;
try {
  console.log(`\nCalibrating render.mjs — ${CASES.length} cases (${CASES.filter(c => !c.negative).length} breaks, ` +
    `${CASES.filter(c => c.negative).length} negatives) on ${ROUTE}\n${'='.repeat(74)}`);

  mkdirSync(join(PRISTINE, 'gates'), { recursive: true });
  mkdirSync(join(PRISTINE, 'preview'), { recursive: true });
  cpSync(join(ROOT, 'repo'), join(PRISTINE, 'repo'), { recursive: true });
  cpSync(join(ROOT, 'gates/routes.json'), join(PRISTINE, 'gates/routes.json'));
  /* node_modules is SHARED by symlink, not copied — CHECKS.md's rule for a second tree, and the
     reason this matters here rather than being an optimisation: fold_preview.py shells out to
     repo/scripts/scan_app_strings.mjs, which imports acorn. Without the link the fold dies with
     ERR_MODULE_NOT_FOUND and every case below SKIPs on "would not refold" — a whole calibration
     reading as inconclusive because of a missing dependency, not because of the gate. */
  const nm = join(ROOT, 'node_modules');
  if (existsSync(nm)) symlinkSync(nm, join(PRISTINE, 'node_modules'), 'dir');
  fold(PRISTINE);

  const baseOut = runGate(PRISTINE);
  const baseCodes = codesIn(baseOut);
  if (baseCodes === null) {
    console.log('  baseline: THE GATE DID NOT RUN against the pristine copy — every case below\n' +
      '            would be meaningless. Its output was:\n' +
      baseOut.split('\n').slice(0, 8).map(l => '            ' + l).join('\n'));
    throw new Error('no usable baseline');
  }
  console.log(`  baseline on the unbroken copy: ${baseCodes.length ? baseCodes.join(', ') : 'no findings'}`);
  if (baseCodes.length) {
    console.log('  NOT GREEN to begin with — a case whose code is already in that list proves nothing,\n' +
      '  and is reported below as INVALID rather than as a pass.');
  }

  for (const c of CASES) {
    /* A CASE THAT BREAKS NO FILE. Its break is the ROUTE LIST itself, so the pristine tree is
       what it is walked against — no copy and no refold, one gate run. R6 is the only one. */
    if (!c.file) {
      const codes = codesIn(runGate(PRISTINE, c.routes));
      ran++;
      if (codes === null) {
        console.log(` MISS  ${c.id} · ${c.name}`);
        console.log('         the gate printed no findings line at all — it crashed rather than reported.');
        continue;
      }
      if (baseCodes.includes(c.code)) {
        console.log(` INVALID ${c.id} · ${c.name}`);
        console.log(`         ${c.code} is already in the pristine baseline, so this case cannot tell`);
        console.log('         its break from the standing finding. Fix the tree, then re-run.');
        continue;
      }
      const hit = codes.includes(c.code);
      if (hit) passed++;
      console.log(`${hit ? '  ok  ' : ' MISS '} ${c.id} · ${c.name}`);
      console.log(`         walked ${JSON.stringify(c.routes)}`);
      console.log(`         ${hit ? `caught, and reported as ${c.code} — the right name`
        : `NOT caught under ${c.code}`}  (codes: ${codes.length ? codes.join(', ') : 'none — the gate stayed green'})`);
      continue;
    }
    rmSync(WORK, { recursive: true, force: true });
    cpSync(PRISTINE, WORK, { recursive: true });

    const target = join(WORK, c.file);
    const before = readFileSync(target, 'utf8');
    let after;
    if (c.append) {
      after = before + c.append;
    } else {
      after = before.replace(c.from, c.to);
    }
    if (after === before) {
      skipped++;
      console.log(` SKIP  ${c.id} · ${c.name}`);
      console.log(`         the anchor is gone from ${c.file}: ${JSON.stringify((c.from || '').slice(0, 70))}`);
      console.log('         CHECKS.md rules this a finding at failure severity, not a neutral skip.');
      continue;
    }
    writeFileSync(target, after);
    /* Prove the break is really in the file that will be folded — the second half of a
       calibration is confirming what you removed is gone. */
    const applied = c.append ? readFileSync(target, 'utf8').includes(c.append.trim().split('\n').pop())
                             : !readFileSync(target, 'utf8').includes(c.from);
    if (!applied) {
      skipped++;
      console.log(` SKIP  ${c.id} · ${c.name} — the edit did not stick in ${c.file}`);
      continue;
    }

    try { fold(WORK); } catch (e) {
      skipped++;
      console.log(` SKIP  ${c.id} · ${c.name} — the tree would not refold: ${String(e.message).slice(0, 120)}`);
      continue;
    }

    const out = runGate(WORK);
    const codes = codesIn(out);
    ran++;

    if (codes === null) {
      console.log(` MISS  ${c.id} · ${c.name}`);
      console.log('         the gate printed no findings line at all — it crashed rather than reported.');
      continue;
    }
    const hit = codes.includes(c.code);
    const alreadyThere = baseCodes.includes(c.code);

    if (alreadyThere) {
      console.log(` INVALID ${c.id} · ${c.name}`);
      console.log(`         ${c.code} is already in the pristine baseline, so this case cannot tell`);
      console.log('         its break from the standing finding. Fix the tree, then re-run.');
      continue;
    }
    if (c.negative) {
      /* The control run: same anchor, same injection point, one honest defect in it. */
      let controlFired = null;
      if (c.control) {
        rmSync(WORK, { recursive: true, force: true });
        cpSync(PRISTINE, WORK, { recursive: true });
        const ct = join(WORK, c.file);
        const cbefore = readFileSync(ct, 'utf8');
        const cafter = cbefore.replace(c.from, c.control);
        if (cafter !== cbefore) {
          writeFileSync(ct, cafter);
          try {
            fold(WORK);
            const ccodes = codesIn(runGate(WORK));
            controlFired = ccodes !== null && ccodes.includes(c.code);
          } catch { controlFired = null; }
        }
      }
      const ok = !hit && controlFired === true;
      if (ok) passed++;
      console.log(`${ok ? '  ok  ' : (hit ? ' FIRED' : ' WEAK ')} ${c.id} · ${c.name}`);
      console.log(`         ${hit ? `FALSE POSITIVE: the gate reported ${c.code} for a permitted state`
        : `quiet, as it must be — ${c.code} not reported`}` +
        `  (codes: ${codes.length ? codes.join(', ') : 'none'})`);
      console.log('         control (the same injection, made a real defect): ' + (
        controlFired === true ? `fired ${c.code} — the injection does reach the page, so the quiet above is a measurement`
          : controlFired === false ? `DID NOT FIRE ${c.code}. The quiet above proves nothing: the injected markup may never have reached the page at all.`
            : 'could not be run — treat the quiet above as unproven'));
    } else {
      if (hit) passed++;
      console.log(`${hit ? '  ok  ' : ' MISS '} ${c.id} · ${c.name}`);
      console.log(`         ${hit ? `caught, and reported as ${c.code} — the right name`
        : `NOT caught under ${c.code}`}  (codes: ${codes.length ? codes.join(', ') : 'none — the gate stayed green'})`);
    }
  }
} finally {
  /* The scratch tree lives in the system temp dir precisely so this can delete it. Nothing in
     the package was ever written to, so there is nothing in it to restore. */
  rmSync(BASE, { recursive: true, force: true });
  if (existsSync(BASE)) console.log(`\n  WARNING: the scratch tree at ${BASE} was not removed.`);
}

console.log(`\ncal_render ${passed}/${CASES.length} cases held` +
  (skipped ? `  ·  ${skipped} SKIPPED — read them, a skip is not a pass` : '') +
  `\n${ran} case(s) actually drove the gate. Read the lines above, not this number.`);
