/* Calibration for rules.mjs. Reintroduce each banned thing and confirm the gate catches it. */
/* Paths are resolved from BSI_ROOT so this runs wherever the package is unpacked.
   Default: the folder that contains this file's parent. Override with
     BSI_ROOT=/path/to/package node <file>.mjs                                              */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const GATES = join(ROOT, 'gates');
import { readFileSync, writeFileSync, copyFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { backup as calBackup, drop as calDrop, repair as calRepair } from './_calbak.mjs';

const JSON_C = join(REPO, 'modules/compliance.json');
const JSON_R = join(REPO, 'modules/report.json');
const JSON_T = join(REPO, 'modules/training.json');
const JS = join(REPO, 'assets/js/app.js');
/* THE TWO STYLESHEETS JOINED ON 12 SEPTEMBER 2026 with rules 6 and 7. They are marked and
   restored on every path exactly as the four above are: a killed run that left a 340px cap or a
   22px checkbox in components.css would ship the squeeze this whole round removed. */
const CSS_C = join(REPO, 'assets/css/components.css');
const CSS_T = join(REPO, 'assets/css/tokens.css');
/* ui/components.js JOINED ON 12 SEPTEMBER 2026. The misspelled icon name rule 8 exists for was
   in app.js when the rule was written and moved HERE the same day, when apCombo() was folded
   into components.combo(). The calibration case looked for it in app.js, found nothing, and
   threw — which is the right failure, and is why this file is now one of the restored set. */
const JS_C = join(REPO, 'assets/js/ui/components.js');
/* TEST-003, 3 September 2026 — A COPY IN /tmp IS A COPY NOBODY CAN FIND.
   The four restores below are correct and stay; what they could not survive is SIGKILL, which
   is what ops/audit.mjs sends at its timeout and what killed this file on 28 August and on the
   batch-3 tip. Both times repo/modules/compliance.json was left carrying "Under review F16
   risk-high" in a member-facing section, and it was the ONE of the four killed calibrations with
   no marker beside its files — so nothing could put it back and nothing said it was broken.
   The marker goes beside each file, `git status` shows it, both runners refuse to start while one
   exists, and `--repair` is the way back. */
const MARKED = [JSON_C, JSON_R, JSON_T, JS, CSS_C, CSS_T, JS_C];
if (process.argv.includes('--repair')) {
  const done = calRepair(MARKED);
  console.log('repaired ' + done.length + ' file(s)' + (done.length ? ': ' + done.join(', ') : ''));
  process.exit(0);
}
for (const [f, t] of [[JSON_C, '/tmp/r_c.bak'], [JSON_R, '/tmp/r_r.bak'], [JSON_T, '/tmp/r_t.bak'], [JS, '/tmp/r_js.bak'], [CSS_C, '/tmp/r_cssc.bak'], [CSS_T, '/tmp/r_csst.bak'], [JS_C, '/tmp/r_jsc.bak']]) copyFileSync(f, t);
const dropMarkers = () => { for (const f of MARKED) calDrop(f); };
const restore = () => { copyFileSync('/tmp/r_c.bak', JSON_C); copyFileSync('/tmp/r_r.bak', JSON_R); copyFileSync('/tmp/r_t.bak', JSON_T); copyFileSync('/tmp/r_js.bak', JS); copyFileSync('/tmp/r_cssc.bak', CSS_C); copyFileSync('/tmp/r_csst.bak', CSS_T); copyFileSync('/tmp/r_jsc.bak', JS_C); };

/* RESTORE ON THE WAY OUT, HOWEVER THIS ENDS. Without these three lines a run killed
   part-way leaves the break on disk — and it is killed routinely, because the whole pass
   takes longer than a Bash tool call is allowed to. It happened: report.json shipped its
   members' welcome sentence replaced by "Compliance training, slide 37" into the working
   tree, and only a checksum against a copy taken before the run found it. */
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { restore(); dropMarkers(); process.exit(130); });
process.on('uncaughtException', (e) => { restore(); dropMarkers(); console.error(String(e && e.message || e)); process.exit(1); });

/* AND REFUSE A DIRTY START. The backups above are taken from whatever is on disk, so a run
   begun on a tree a killed run left broken captures the BREAK as the pristine copy, and
   every restore then reinstates it. Each case's own break string is searched for before
   anything is written, because a calibration that silently baselines a break is worse than
   one that does not run: it reports CAUGHT for a finding nobody caused. */
const DIRTY = [
  [JSON_R, 'Compliance training, slide 37'],
  [JSON_C, 'Slide 6 puts University requirements above internal rules.'],
  [JSON_C, 'Under review F16 risk-high'],
  [JSON_R, 'The exact wording'],
  [JS, 'var selfTick = false; /* CAL */'],
  [CSS_T, '--maxw-field:340px'],
  [CSS_C, '.sw > input[type=checkbox] {\n  appearance: none; -webkit-appearance: none;\n  width: 22px'],
  [JS_C, 'd.icon("chevron"));'],
  [JS, 'quiet-note'],
  [CSS_C, 'border:var(--card-edge);border-left:5px solid var(--acc);'],
  [CSS_C, 'box-shadow: none; /* CAL */'],
  [JS, 'arrivez: true, /* CAL */'],
  [JS, 'arrives: true, /* CAL */'],
  [JS_C, 'd.icon("i-heart") /* CAL */'],
  [JS_C, 'alt: "" }) /* CAL */'],
  [JS, 'iconz: "i-flag", /* CAL */'],
  [JS, 'showBanner(); /* CAL */'],
];
for (const [f, marker] of DIRTY) {
  if (readFileSync(f, 'utf8').includes(marker)) {
    console.error('REFUSING TO RUN — a previous run left its break on disk:\n  ' + f +
                  '\n  contains: ' + JSON.stringify(marker) +
                  '\nRestore that file from git before calibrating, or this run will baseline the break.');
    process.exit(1);
  }
}
/* AFTER the dirty check, never before it: a marker taken over a break somebody left behind would
   hold that break as the pristine copy, which is the failure the check above exists to stop. */
for (const f of MARKED) calBackup(f);

const run = () => {
  execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html')], { stdio: 'ignore' });
  try { return execFileSync(process.execPath, [join(GATES,'rules.mjs')], { encoding: 'utf8' }); }
  catch (e) { return String(e.stdout || '') + String(e.stderr || ''); }
};

const cases = [
  ['a quiz explanation cites a slide number again', () => {
    const d = JSON.parse(readFileSync(JSON_C, 'utf8'));
    d.modules[0].quiz[0].why = 'Slide 6 puts University requirements above internal rules.';
    writeFileSync(JSON_C, JSON.stringify(d, null, 1));
  }, /\[deck\]/],
  /* REPOINTED 25 August 2026, not retired. This case broke `d.routes[1].quoteSrc` in
     repo/modules/report.json to prove the [deck] rule fires on the REPORT surface and not only
     on the compliance one. That field is gone - the Report a Concern page was rebuilt as one
     form with two owners and no picker, and report.json now has no `routes` array and no
     `quoteSrc` anywhere in any module. So the case threw TypeError at the destructure, before
     its first assertion, and took the whole calibration with it: gates/cal_rules.mjs has been
     reported DID NOT RUN alongside the gate it calibrates.

     `openDoorQuote` is the quotation the rebuilt page still renders, so it is the same
     assertion on the same surface with the field it moved to. Verified by hand before this
     edit: putting a slide citation in it produces
       P1 [deck] the page cites the internal deck on #/module/report - "slide 37"
     which is the finding this case has always required. */
  ['a report route cites the deck again', () => {
    const d = JSON.parse(readFileSync(JSON_R, 'utf8'));
    d.openDoorQuote = 'Compliance training, slide 37';
    writeFileSync(JSON_R, JSON.stringify(d, null, 1));
  }, /\[deck\]/],
  ['an audit surface comes back', () => {
    const d = JSON.parse(readFileSync(JSON_C, 'utf8'));
    d.modules[0].sections[0].html = '<p>Under review F16 risk-high</p>' + d.modules[0].sections[0].html;
    writeFileSync(JSON_C, JSON.stringify(d, null, 1));
  }, /\[audit\]/],
  /* REPOINTED 25 August 2026. This broke the literal `<summary>What the policy says</summary>`
     in app.js. Every fold label goes through edb() now, so that literal is gone and the
     replace() was a SILENT NO-OP - the break did not apply, the gate stayed quiet, and the case
     reported MISSED for a reason that had nothing to do with the gate. That is the cal_spacing
     failure this project already paid for once: recorded 3/3, actually 2/3.
     The rule is /the exact wording|the form's own list|what it takes/, so the break now puts a
     describing label into a fold that the walked training route actually renders. Guarded, so a
     future rename fails loudly the way case 5 below does rather than reporting a false MISSED. */
  /* REPOINTED 25 August 2026, for the second time, and this time the reason was not a moved
     anchor. It broke the fold label inside app.js's renderTraining(), and NOTHING CALLS
     renderTraining() — one occurrence in the file, its own definition, while `type ===
     "training"` dispatches to renderTrainingHub(). The break applied, the guard was
     satisfied, and no alarm could ever sound because the code does not run. Reported MISSED
     twice, written up twice as a fixture problem, and the function is deleted in the same
     commit as this edit.
     `universityTitle` is the label on a real <details> that renderReport() draws on
     #/module/report — a route this gate already walks, in a file it already backs up and
     restores. Verified by hand before this edit: the fold renders, and this break produces
       P2 [label] a fold label describes its content instead of naming it on #/module/report
     which is the finding this case has always required. */
  ['a fold label describes its content again', () => {
    const d = JSON.parse(readFileSync(JSON_R, 'utf8'));
    if (!d.universityTitle) throw new Error('calibration target universityTitle not found - the break did not apply');
    d.universityTitle = 'The exact wording';
    writeFileSync(JSON_R, JSON.stringify(d, null, 1));
  }, /\[label\]/],
  ['a requirement loses its way to finish', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    /* REPOINTED 25 August 2026. The anchor was `var selfTick = canMark && !walkable;`; the
       line now reads `var selfTick = !!canMark && !walkable && !reqDerivedElsewhere(r);`. The
       guard below caught it properly - it threw rather than reporting a false MISSED - which is
       why this one was found immediately and the fold-label case above was not. */
    s = s.replace('var selfTick = !!canMark && !walkable && !reqDerivedElsewhere(r);', 'var selfTick = false; /* CAL */');
    if (s === before) throw new Error('calibration target string not found — the break did not apply');
    writeFileSync(JS, s);
  }, /\[dead-end\]/],
  /* Rename the class rather than deleting the block: the point is to prove the check sees the
     note, and a regex that removes a nested ternary from a render string breaks the parse and
     the app never boots, which reports as a crash rather than as a finding. */
  ['a self-reported requirement stops saying so', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace("'<p class=\"self-note\">'", "'<p class=\"quiet-note\">'");
    if (s === before) throw new Error('calibration target for the self-note not found');
    writeFileSync(JS, s);
  }, /\[honesty\]/],
  /* RULE 5, AND THE PANE IT IS BROKEN ON IS DELIBERATE. The first version of that rule read a
     `nav:` only when it sat on the same line as the title, so `backup`, `yearsetup` and
     `notice` were compared by their titles and a collision with any of the three was invisible.
     Breaking it on `backup` — one of those three — is what makes this case prove the fix rather
     than the rule: on the pattern as first shipped it reports nothing at all. */
  ['two Admin panes are given the same nav label, on a pane whose nav wraps', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace('nav: edt("app:top:edit-log-nav", "Changes")',
                  'nav: edt("app:top:edit-log-nav", "Restore Points")');
    if (s === before) throw new Error("calibration target for the edit log's nav label not found");
    writeFileSync(JS, s);
  }, /\[one-label\]/],
  /* AND THE HARNESS GUARD, which is the half a duplicate case cannot reach: a pattern that
     stops matching reports no duplicates and reads exactly like a clean run. Moving one nav
     past the icon leaves it declared and out of the pattern's reach, which is the drift that
     actually happened. */
  ['a pane declares its nav where the rule cannot read it', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace('title: edt("app:top:edit-log", "Change History"), nav: edt("app:top:edit-log-nav", "Changes"), icon: "i-pencil"',
                  'title: edt("app:top:edit-log", "Change History"), icon: "i-pencil", nav: edt("app:top:edit-log-nav", "Changes")');
    if (s === before) throw new Error('calibration target for the edit log pane declaration not found');
    writeFileSync(JS, s);
  }, /\[harness\]/],

  /* RULE 6 — the cap goes back to a fixed value. This is the 26 August state, exactly. */
  ['the field cap token is a fixed width again', () => {
    let s = readFileSync(CSS_T, 'utf8');
    const before = s;
    s = s.replace('--maxw-field:100%;', '--maxw-field:340px;');
    if (s === before) throw new Error('calibration target --maxw-field:100% not found in tokens.css');
    writeFileSync(CSS_T, s);
  }, /\[field-cap\]/],
  /* RULE 6 — a SECOND cap, which is the shape the defect actually had: not one wrong number
     but two rules disagreeing. `.ctl`'s own 460px is put back. */
  ['.ctl carries its own cap again, beside the token', () => {
    let s = readFileSync(CSS_C, 'utf8');
    const before = s;
    s = s.replace('  max-width: var(--maxw-field, 100%);\n  padding: var(--s2) var(--s3);',
                  '  max-width: 460px;\n  padding: var(--s2) var(--s3);');
    if (s === before) throw new Error("calibration target for .ctl's cap not found in components.css");
    writeFileSync(CSS_C, s);
  }, /\[field-cap\]/],
  /* RULE 7 — the switch track is flattened to a checkbox, which is what shipped twice. The
     break is made ON THE TRACK rather than by adding a bare checkbox rule, because this rule
     measures the RENDERED control and does not care which rule won — only what the user sees. */
  ['the quick slider is a 22px checkbox again', () => {
    let s = readFileSync(CSS_C, 'utf8');
    const before = s;
    s = s.replace('  width: 42px; height: 24px; border-radius: var(--radius-pill);',
                  '  width: 22px; height: 22px; border-radius: var(--radius-pill);');
    if (s === before) throw new Error('calibration target for the switch track not found in components.css');
    writeFileSync(CSS_C, s);
  }, /\[switch\]/],
  /* RULE 8 — one misspelled icon name, which is the whole of the Add People screenshot. */
  ['an icon name no symbol answers to', () => {
    let s = readFileSync(JS_C, 'utf8');
    const before = s;
    s = s.replace('d.icon("chev-d"));', 'd.icon("chevron"));');
    if (s === before) throw new Error('calibration target d.icon("chev-d") not found in ui/components.js');
    writeFileSync(JS_C, s);
  }, /\[icon\]/],
  /* RULE 9 — the event card's accent edge comes back, exactly as 9 October drew it. The bar this
     rule exists for, on the card he looked at. Re-read 10 October 2026 (POPUP-STYLE): the bold lines
     (NO-COLOUR-BARS) renamed this line's tokens, and from then every run threw here, before any case after it. */
  ['the event card draws its accent edge again', () => {
    let s = readFileSync(CSS_C, 'utf8');
    const before = s;
    s = s.replace('  background:var(--white);border:var(--card-edge);\n  border-radius:var(--radius);overflow:hidden;box-shadow:var(--card-shadow);',
                  '  background:var(--white);border:var(--card-edge);border-left:5px solid var(--acc);\n  border-radius:var(--radius);overflow:hidden;box-shadow:var(--card-shadow);');
    if (s === before) throw new Error("calibration target for .evr-card's border not found in components.css");
    writeFileSync(CSS_C, s);
  }, /\[colour-bar\]/],
  /* RULE 9's OTHER HALF — a kept mark that stops being drawn. Without it the list of kept marks
     only ever grows, and a permission outlives the mark it was written for. The case rode on
     .frow-hit until 14 November 2026, when addendum J withdrew that kept mark with the rest of
     the one-sided edges; it rides on .pop-stamp now, a kept mark in the same file. */
  ['a kept mark stops being drawn and stays on the list', () => {
    let s = readFileSync(CSS_C, 'utf8');
    const before = s;
    s = s.replace('  transform:rotate(-6deg);box-shadow:0 2px 0 var(--pop-deep)}', '  transform:rotate(-6deg);box-shadow:none /* CAL */}');
    if (s === before) throw new Error('calibration target for .pop-stamp not found in components.css');
    writeFileSync(CSS_C, s);
  }, /\[harness\] rule 9 keeps/],
  /* RULE 10 — who it comes from decides the mark (POPUP-STYLE, his ruling of 10 October 2026, addendum I). One
     break for each way the ruling could slip: an arrival that stops saying so, a pop-up that starts saying so, the
     ribbon given an icon, the stamp given the hand, a pop-up with no icon for its stamp, and a pop-up added to the
     post-sign-in sequence without being added to the five. */
  ['the privacy and terms agreement stops saying it arrives', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace('id: "notice-ask",\n      arrives: true,', 'id: "notice-ask",\n      arrivez: true, /* CAL */');
    if (s === before) throw new Error("calibration target for notice-ask's arrives not found in app.js");
    writeFileSync(JS, s);
  }, /\[popup-arrival\]/],
  ['a pop-up the site does not open on arrival says it arrives', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace('id: "rpt-dlg", icon: "i-flag",', 'id: "rpt-dlg", arrives: true, /* CAL */ icon: "i-flag",');
    if (s === before) throw new Error("calibration target for rpt-dlg's icon not found in app.js");
    writeFileSync(JS, s);
  }, /\[popup-arrival\]/],
  ['the ribbon carries an icon', () => {
    let s = readFileSync(JS_C, 'utf8');
    const before = s;
    s = s.replace('d.h("img", { src: d.imgSrc("bss-hand-cream.png"), alt: "" }));',
                  'd.h("img", { src: d.imgSrc("bss-hand-cream.png"), alt: "" }), d.icon("i-heart") /* CAL */);');
    if (s === before) throw new Error("calibration target for the ribbon's hand not found in ui/components.js");
    writeFileSync(JS_C, s);
  }, /\[popup-ribbon\]/],
  ['the stamp carries the hand', () => {
    let s = readFileSync(JS_C, 'utf8');
    const before = s;
    s = s.replace('return d.h("span", { class: "pop-stamp", "aria-hidden": "true" }, d.icon(icon || "i-star"));',
                  'return d.h("span", { class: "pop-stamp", "aria-hidden": "true" }, d.icon(icon || "i-star"), d.h("img", { src: d.imgSrc("bss-hand-cream.png"), alt: "" }) /* CAL */);');
    if (s === before) throw new Error('calibration target for the stamp not found in ui/components.js');
    writeFileSync(JS_C, s);
  }, /\[popup-stamp\]/],
  ['a pop-up names no icon for its stamp', () => {
    let s = readFileSync(JS, 'utf8');
    const before = s;
    s = s.replace('id: "rpt-dlg", icon: "i-flag",', 'id: "rpt-dlg", iconz: "i-flag", /* CAL */');
    if (s === before) throw new Error("calibration target for rpt-dlg's icon not found in app.js");
    writeFileSync(JS, s);
  }, /\[popup-mark\]/],
  ['a pop-up joins the post-sign-in sequence without joining the five', () => {
    let s = readFileSync(JS, 'utf8');
    if (s.split('    mailCheckWaiting();\n  }').length !== 2) throw new Error('calibration target for the end of afterSignInPaint() is not unique in app.js');
    const before = s;
    s = s.replace('    mailCheckWaiting();\n  }', '    mailCheckWaiting(); showBanner(); /* CAL */\n  }');
    if (s === before) throw new Error('calibration target for the end of afterSignInPaint() not found in app.js');
    writeFileSync(JS, s);
  }, /\[popup-arrival\]/]
];

/* THE BASELINE, AND WHY EVERY CASE IS MEASURED AGAINST IT.
   `want.test(out)` asked whether the gate SAID the thing, never whether this break MADE it
   say it. rules.mjs reports findings on an untouched tree — today two — so a case wanting
   /\[deck\]/ matched a [deck] finding that was already there and read CAUGHT with its break
   doing nothing at all. Three of six did exactly that.
   So the untouched tree is run FIRST, its findings are held, and a case is caught only when
   the pattern matches a line the baseline does not contain. A gate that already reports the
   thing you are testing for cannot be calibrated by looking for it. */
const lines = (s) => s.trim().split('\n').map((l) => l.trim()).filter(Boolean);
restore();
const baseline = lines(run());
const baseSet = new Set(baseline);
console.log('the untouched tree already reports ' + baseline.length + ' line(s); each case must add one\n');

let pass = 0;
for (const [name, brk, want] of cases) {
  restore(); brk();
  const fresh = lines(run()).filter((l) => !baseSet.has(l));
  const caught = fresh.some((l) => want.test(l));
  console.log((caught ? 'CAUGHT  ' : 'MISSED  ') + name);
  if (!caught) {
    console.log('   the break added ' + fresh.length + ' line(s), none matching ' + want);
    fresh.slice(0, 3).forEach((l) => console.log('     + ' + l));
  }
  if (caught) pass++;
}
restore();
/* The tree has to come back to where it started, and saying so is the only way a leak like
   the one this fixes is visible from the output rather than from a checksum days later. */
const after = lines(run());
const sameAsStart = after.length === baseline.length && after.every((l, i) => l === baseline[i]);
console.log('\nreverted, gate reads: ' + (after.length ? after[after.length - 1] : '(nothing)'));
console.log('tree restored to where it started: ' + (sameAsStart ? 'yes' : 'NO — SOMETHING WAS LEFT BROKEN'));
dropMarkers();
console.log(pass + '/' + cases.length + ' caught');
