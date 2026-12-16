/* Calibration for gates/inplace.mjs. Six deliberate breaks, each the shape a real regression
 * would take, and each must fail UNDER ITS OWN TAG — a gate that goes red for a reason it does
 * not name sends the next person to the wrong file with confidence.
 *
 * Two of these matter more than the rest, because they are what the gate exists for and what no
 * other check in this repo can see:
 *
 *   B3 — a second surface posts `adminSaveEvent` itself instead of going through the shared
 *        form. Nobody writes a whole second editor; they write one more api() call. Every other
 *        gate passes: parity compares client-to-backend, ux3 sees a form and is happy, a
 *        screenshot shows two forms that look alike.
 *   B4 — the saving path stops validating. The panel still validates elsewhere in the file, so
 *        a naive "is the validator called?" check stays green. This is why the gate looks at
 *        the code AROUND the post rather than counting calls.
 *
 *   node gates/cal_inplace.mjs
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve, join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { backup, restore, repair } from './_calbak.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT || resolve(HERE, '..');
const APP = join(ROOT, 'repo/assets/js/app.js');
/* REPOINTED 3 September 2026 (TEST-002). Every one of the six breaks below patched app.js and
   every one of them reported SKIP — "the code it breaks is not there any more" — because the
   events editor was lifted out of app.js into repo/assets/js/pages/events.js on 11 August 2026
   and eventFormHtml()/wireEventForm() went with it. 0 of 6. A calibration at 0/6 reads on the
   report exactly like one that has nothing to say, which is why gates/inplace.mjs was sitting on
   six findings of its own with nothing to notice. Each case now breaks the file the gate reads,
   at the anchor the gate reads, and says which file it is. */
const PAGE = join(ROOT, 'repo/assets/js/pages/events.js');
const GATE = join(HERE, 'inplace.mjs');


/* TEST-003, 3 September 2026 — the marker, and the way back from a run that was killed.
   See gates/_calbak.mjs for the incident this closes. */
if (process.argv.includes('--repair')) {
  const done = repair([APP, PAGE]);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}

const BREAKS = [
  /* A TRUE duplicate, same name. The first attempt at this break added
     `function eventFormHtml2()` and the gate stayed green — correctly, and the break was the
     thing that was wrong. A second builder nobody wires and nobody posts from is not a second
     editor; a second builder that IS wired trips [one-post] or [two-surfaces] instead. Fixing
     the break rather than loosening the gate is the whole point of calibrating. */
  { name: 'B1 · the editor gains a second definition under the same name',
    tag: 'one-form', file: PAGE,
    apply: (s) => s.replace('function openWizard(existing, opts) {',
      'function openWizard() { return null; }\nfunction openWizard(existing, opts) {') },

  { name: 'B2 · the drawing gains a second definition',
    tag: 'one-wire', file: PAGE,
    apply: (s) => s.replace('function drawWizard() {',
      'function drawWizard() { return null; }\nfunction drawWizard() {') },

  /* THE LOAD-BEARING ONE. A surface that posts the save itself rather than going through the
     one WRITE adapter is the "second, weaker editor" in the shape it actually takes. Placed
     deliberately OUTSIDE `var WRITE = {…}` — inside it, it would be a legitimate second save,
     which is the distinction the repointed gate now draws and the old count could not. */
  { name: 'B3 · a second surface posts the save action itself',
    tag: 'one-post', file: PAGE,
    apply: (s) => s.replace('function openWizard(existing, opts) {',
      'function quickSave(rec) { return api("adminSaveEvent", { event: rec }); }\n' +
      'function openWizard(existing, opts) {') },

  /* The saving path stops rendering the server's answer, so a refusal reads as a success. The
     module keeps its own rules nowhere — netlify/lib/evvalid.mjs is the one copy — so said() IS
     the validation as far as a director is concerned. */
  { name: 'B4 · the saving path stops rendering what the server refused',
    tag: 'refusal-path', file: PAGE,
    apply: (s) => s.replace('.then(function (r) { if (said(r)) reload(); });',
      '.then(function () { reload(); });\n    /* CAL */') },

  { name: 'B5 · the in-place editor is unwired and only the pane is left',
    tag: 'two-surfaces', file: PAGE,
    /* Every call but one goes. The old break renamed only the two exact shapes
       `openWizard(e)` and `openWizard(null)`, and the `openWizard(null, { full: true })` and
       `openWizard(null, { repeat: true })` calls it did not match left the gate's mount count
       at its threshold of two — so the gate said nothing and the case passed doing nothing
       (SWP-22, measured 12 November 2026: MISS, 0 added lines). One surviving call is the
       pane's, which is what this case's name says is left. The definition is not a call. */
    apply: (s) => {
      let kept = false;
      return s.replace(/openWizard\(/g, (m, off) => {
        if (s.slice(Math.max(0, off - 9), off) === 'function ') return m;
        if (!kept && s.startsWith('openWizard(null, { repeat: true })', off)) { kept = true; return m; }
        return 'noEditor(';
      });
    } },

  /* The one link back, and it lives in the events module now rather than in app.js — the pane
     is a node this module returns, so the way back is drawn beside the page's own admin bar. */
  { name: 'B6 · the event page loses its way back to the panel',
    tag: 'signpost', file: PAGE,
    apply: (s) => s.split('href: "#/admin/events"').join('href: "#/events"') },
];

const run = () => {
  try {
    return execFileSync('node', [GATE], { encoding: 'utf8', env: { ...process.env, BSI_ROOT: ROOT } });
  } catch (e) { return String((e.stdout || '') + (e.stderr || '')); }
};

/* THE FINDING LINES, AS A SET, SO A CASE CAN BE ASKED WHAT IT ADDED.
   H5, 3 September 2026 — gates/honest.mjs reported this file at P0 for exactly this: "`baseline`
   is measured from the clean tree and then only printed — it is never compared", and it was
   right. `lines.some(l => l.startsWith('P1 [tag]'))` asks whether the gate SAID the thing, never
   whether this break MADE it say it, so a case whose tag the untouched tree already reports
   passes with its break doing nothing at all. That is not hypothetical here: this gate reported
   six findings on an untouched tree until the commit before this one, and the whole set of tags
   the cases test for was among them. The comparison is now a DELTA — the tag has to appear on a
   line the baseline run did not print — which is the same rule gates/cal_rules.mjs and
   gates/cal_coverage.mjs already work by, for the same reason.
   AND A RED BASELINE IS NOW A FAILURE RATHER THAN A REMARK. It used to print "NOT GREEN to begin
   with — calibrating against a red baseline proves nothing" and then calibrate anyway, which is
   a warning nobody reads inside a verdict everybody does. */
const lineSet = (out) => new Set(out.split('\n').map((l) => l.trim()).filter((l) => /^P[12] \[/.test(l)));

console.log(`\nCalibrating inplace.mjs — ${BREAKS.length} deliberate breaks\n${'='.repeat(62)}`);
const baseline = run();
const baseLines = lineSet(baseline);
const bm = /(\d+) findings \((\d+) P1/.exec(baseline);
console.log(`  baseline: ${bm ? bm[0] + ')' : 'unreadable'} — ${baseLines.size} finding line(s) each case must add to`);
let caught = 0;
if (!bm) {
  console.log(' MISS  the gate printed no findings line at all, so there is no baseline to compare against');
  console.log(`\n0/${BREAKS.length} deliberate breaks caught under their own name`);
  process.exit(0);
}
for (const b of BREAKS) {
  const original = readFileSync(b.file, 'utf8');
  const broken = b.apply(original);
  if (broken === original) { console.log(` SKIP  ${b.name} — the anchor is gone from ${b.file.replace(ROOT + '/', '')}`); continue; }
  backup(b.file);
  /* AM12-15 — restored in a finally: a throw between the break and the put-back can no longer leave the break on disk
     (75b8b73 shipped cal_integrity's break of intranet.css for ten hours; observation 431) */
  let out = '';
  try { writeFileSync(b.file, broken); out = run(); }
  finally { restore(b.file); }

  const lines = [...lineSet(out)];
  const added = lines.filter((l) => !baseLines.has(l));
  const named = added.some((l) => l.startsWith(`P1 [${b.tag}]`) || l.startsWith(`P2 [${b.tag}]`));
  const ok = named;
  if (ok) caught++;
  console.log(`${ok ? '  ok  ' : ' MISS '} ${b.name}`);
  console.log(`         the break ADDED ${added.length} finding line(s) to the baseline's ${baseLines.size}` +
    `${named ? `, and one of them is under [${b.tag}] as it should be` : `, none under [${b.tag}]`}`);
  if (!named) console.log('         added: ' + (added.join(' | ').slice(0, 260) || '(nothing — the gate said exactly what it says about the clean tree)'));
}

console.log(`\n${caught}/${BREAKS.length} deliberate breaks caught under their own name`);
