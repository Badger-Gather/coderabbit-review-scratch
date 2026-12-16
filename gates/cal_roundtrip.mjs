/* CALIBRATION — gates/roundtrip.mjs
   A check that has never failed is not evidence, and a persistence check is the easiest
   kind to write wrong: assert on the screen instead of on storage and it passes on every
   build, including the ones that lose the data.

   Each case breaks ONE thing a flow depends on and requires that flow's own message. Cases 1
   to 7 break a save; cases 8 to 34, from 14 September 2026, break a repaint, a key, focus or a style.
   What the loop checks is that message and that the suite did not collapse. It does NOT check
   that no other flow went red, so a break that reddens two flows still reads CAUGHT.
   Case 2 is the important one: it reintroduces the announcement-image defect exactly
   as it shipped, where the row saves, the toast says it worked, and the picture is gone.
   That is the bug this whole gate was written for, so if this case ever reports MISSED the
   gate has stopped being worth running for that bug.

   REPAIRED 14 SEPTEMBER 2026, WHICH IS WHY THE DATED PARAGRAPH BELOW NO LONGER HOLDS FOR
   CASES 1, 2 AND 7. All three read MISSED, or a CAUGHT that proved nothing, because the four
   flows behind them failed on a CLEAN build - and the cause was gates/roundtrip.mjs, not the
   site. Its signIn() clears every localStorage key except the demo store, which takes the
   "walkthrough seen" mark with it, so the first-run tour opened on Home on every run as a
   modal <dialog> and left the page behind it INERT: page.fill() typed into nothing, and both
   announcement flows failed long before any save. The two event flows failed separately, on a
   control that moved - Admin > Events opens the full form directly now (events.js:2965), so
   there is no "Use The Full Form" button left to press. Both are fixed; roundtrip.mjs runs
   19/19 clean, and its announcement flow now asserts the SCREEN before the reload as well.
   Cases 1, 2 and 7 were then driven BY HAND against a folded preview in a sandbox, each break
   applied to the preview rather than through this file, and each produced the message its own
   `expect` waits for: /editing a published event did not survive/, /it blanked on write/ and
   /normalisation did not run on the write path/.
   VERIFIED 14 September 2026, end to end, all 34 cases: 31 CAUGHT, 0 MISSED, 3 SKIP.
   Run in a cloud sandbox from a copy of the tree, because the machine the repair was made from
   has no browser; nothing on his disk was broken by it and no .calbak was left behind.
   Cases 1, 2 and 7 - the three this header used to record as MISSED or as a CAUGHT that proved
   nothing - all CAUGHT, case 2 among them, which is the announcement-image defect exactly as it
   shipped and the reason this whole gate exists.

   Read STDOUT, never the exit code, and read each case's line rather than the total. THE THREE
   SKIPS ARE THE HONEST OUTCOME AND ARE STILL OPEN: cases 4, 5 and 6 print SKIP because their
   anchors left app.js (de37a8f, 6da42ba, dc15289), so the break cannot be applied and those three
   flows have no calibration at all. Repointing them is real work and was not done here.
   The rule this header was written around stands: nothing checks that a message is ABSENT before
   a break, so a CAUGHT is evidence only for a flow that PASSES on a clean run - which, as of the
   repair to gates/roundtrip.mjs in the same commit as this note, every flow now does.
   Run: node gates/cal_roundtrip.mjs. CAL_FROM / CAL_TO slice it — each case runs a whole
   browser suite, so slicing is the normal way to work on one.
   --repair restores any file left broken by a run killed part-way. A run REFUSES to start while a
   .calbak marker exists, because it would read the broken file as the original and overwrite the
   only good copy.                                                                                */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const APP = join(REPO, 'assets/js/app.js');
/* A case names its own file when what it breaks is not in app.js. The page module, the component
   library and the stylesheet are all inlined by the fold exactly as app.js is, so breaking one and
   refolding breaks the rendered page. */
const EVENTS = join(REPO, 'assets/js/pages/events.js');
const COMPONENTS = join(REPO, 'assets/js/ui/components.js');
const COMPONENTS_CSS = join(REPO, 'assets/css/components.css');
const FILES = [APP, EVENTS, COMPONENTS, COMPONENTS_CSS];
const rel = f => f.slice(ROOT.length + 1);

const fold = () => execFileSync('python3', [join(REPO, 'scripts/fold_preview.py'), REPO, join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html')], { stdio: 'pipe' });
const run = () => { try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/roundtrip.mjs')], { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT }, timeout: 900000 })); } catch (e) { return String(e.stdout || ''); } };

const CASES = [
  { name: 'an event edit updates nothing in the store',
    break: s => s.replace(
      'if (prev) s.events = s.events.map(function (x) { return x.id === eid ? recEv : x; });',
      'if (prev) { /* calibration: the edit is dropped */ }'),
    expect: /editing a published event did not survive/ },

  { name: 'the announcement image blanks on write — the defect exactly as it shipped',
    break: s => s.replace(
      'title: title, html: html, img: img, by: u',
      'title: title, html: html, img: "", by: u'),
    expect: /it blanked on write/ },

  { name: 'a completion updates the bag but is never persisted',
    break: s => s.replace(
      'rb["req:" + p.requirementId] = !!p.done;\n        put(s);',
      'rb["req:" + p.requirementId] = !!p.done;'),
    expect: /marking a requirement done did not survive/ },

  { name: 'the contacts list is accepted and never persisted',
    break: s => s.replace('s.contacts = clean; put(s);', 's.contacts = clean;'),
    expect: /editing a contact row did not survive/ },

  /* REPOINTED 25 August 2026, not retired. The anchor was the one-line
       put(s); return done({ ok: true, overrides: s.overrides });
     and adminSaveOverrides has since been rebuilt: the persist is on its own line and the answer
     is assembled into `var res` over the eleven lines after it, so the literal no longer exists
     anywhere in app.js. The case has been reporting SKIP - which is the honest outcome and the
     reason it was found at all, rather than the silent MISSED that a bare .replace() would have
     produced. Same break, same assertion, at the line the write moved to. */
  { name: 'the edit layer reports a successful save and stores nothing',
    break: s => s.replace(
      '        put(s);\n        var res = {\n          ok: true, overrides: s.overrides,',
      '        /* calibration: the save is never persisted */\n        var res = {\n          ok: true, overrides: s.overrides,'),
    expect: /an in-page text edit did not survive/ },

  /* CASE 6 IS A DEFECT THIS BUILD ACTUALLY SHIPPED, FOR ABOUT FORTY MINUTES.
     When the uploader came out and the link box went in, the submit handler still sent
     `annImg` - the value behind the PREVIEW, which checkAnnouncementImage sets to "" for a link
     it will not show. So a director could paste a link the form had already refused under the
     field, press Post, and get an announcement with the picture silently dropped. The screen
     said Posted. Nothing said otherwise.

     The new announcement-bad-link flow caught it on its first run, which is the only reason it
     is not in this commit. This case is that run, kept: it puts the old `img: annImg` back and
     requires the flow to say so. A gate that catches a defect once and cannot catch it again is
     an anecdote. */
  { name: 'a refused picture link posts anyway, with the picture silently dropped',
    break: s => s.replace(
      'html: sanitizeHTML(edr.innerHTML), img: annUrl.value.trim() })',
      'html: sanitizeHTML(edr.innerHTML), img: annImg })'),
    expect: /picture silently dropped/ },

  /* CASE 7 CALIBRATES THE SHAPE, NOT THE LENGTH. The old announcement-image flow asserted the
     stored value was longer than 100 characters, which a base64 photo either is or is not. A
     LINK breaks that test: an address stored exactly as pasted is a perfectly respectable
     length and renders nothing at all, because the address Drive's Share button gives you is a
     web page and not a picture. So the flow now compares against the exact normalised address,
     and this case proves that comparison is load-bearing by storing the raw one. */
  { name: 'the picture link is stored exactly as pasted, so it renders as a broken image',
    break: s => s.replace(
      'if (achk.err) return done({ ok: false, error: achk.err });   /* say so; never post the announcement minus its picture */\n        var img = achk.img;',
      'if (achk.err) return done({ ok: false, error: achk.err });\n        var img = String(p.img || "");'),
    expect: /normalisation did not run on the write path/ },

  /* CASE 8 PUTS BACK THE DEFECT THE CONTINUITY BATCH COMMITTED, EXACTLY AS IT WAS AT 4dd0bf1.
     Every Events press navigated, and a press on the address already showing called page(),
     which points ROOT at a node nothing ever mounts. It removes no write — it is the first case here
     that breaks a repaint rather than a save, which is the whole point of the flow it calibrates:
     a page that stops answering loses what a person does just as surely as a store that drops it. */
  { name: 'pressing the selected Events control rebuilds the page off-screen — the defect as it was committed',
    file: EVENTS,
    break: s => s.replace(
      '  if ((location.hash || "") !== h && evCrossesWeekly(cur, next)) { H().go(h); return; }\n' +
      '  S.chip = next.scope;\n  S.view = next.view;\n  S.layers = evLayers(S.chip);\n' +
      '  if ((location.hash || "") !== h && H().setHashQuiet) H().setHashQuiet(h);\n  FOCUS_HASH = location.hash || "";\n  render();',
      '  if ((location.hash || "") === h) { page(next.scope, next.view); render(); return; }\n  H().go(h);'),
    expect: /left the page detached/ },

  /* CASES 9 TO 17 CALIBRATE continuity-view-switch-keys, ONE ASSERTION EACH, 14 September 2026. The
     two switches share one helper but are wired separately, so each wiring has its own case; and
     the helper's guards — the Tab stop, Home/End, modifier keys, auto-repeat — each have one, so no
     half of "a check that proves the keys" rests on another half going red. */
  { name: 'the Events List/Month radiogroup has no keyboard',
    file: EVENTS,
    break: s => s.replace('  if (C().radioKeys) C().radioKeys(seg);\n', ''),
    expect: /the Events switch is not one Tab stop|ArrowRight on List did not choose Month/ },

  { name: 'the chosen view is styled for aria-pressed only — the defect as it was committed',
    file: COMPONENTS_CSS,
    break: s => s.replace(
      '.ev-seg button[aria-pressed="true"],.ev-seg button[aria-checked="true"]{background:var(--white);',
      '.ev-seg button[aria-pressed="true"]{background:var(--white);'),
    expect: /the chosen Events view is drawn exactly like the other one/ },

  { name: 'the Links Board/List radiogroup has no keyboard',
    break: s => s.replace('      if (comps && comps.radioKeys) comps.radioKeys($view.querySelector(\'.page-ctl-side [role="radiogroup"]\'));\n', ''),
    expect: /the Links switch is not one Tab stop|ArrowRight on Links/ },

  { name: 'the Tab stop stays on the first option instead of following the choice',
    file: COMPONENTS,
    break: s => s.replace(
      'var on = radios.filter(function (r) { return r.getAttribute("aria-checked") === "true"; })[0] || radios[0];',
      'var on = radios[0];'),
    expect: /after ArrowRight the Tab stop did not follow the choice/ },

  { name: 'the Links switch loses the class that draws its chosen option',
    break: s => s.replace(
      '\'<div class="page-ctl-side"><div class="ev-seg" role="radiogroup" aria-label="\' +',
      '\'<div class="page-ctl-side"><div role="radiogroup" aria-label="\' +'),
    expect: /the chosen Links view is drawn exactly like the other one/ },

  { name: 'every Events press that changes the address navigates again, as when it was committed (the same-address half is case 8)',
    file: EVENTS,
    break: s => s.replace(
      '  if ((location.hash || "") !== h && evCrossesWeekly(cur, next)) { H().go(h); return; }',
      '  if ((location.hash || "") !== h) { H().go(h); return; }'),
    expect: /ArrowRight on the Events switch navigated instead of repainting in place/ },

  { name: 'Home and End choose nothing',
    file: COMPONENTS,
    break: s => s.replace(
      '            : ev.key === "Home" ? 0\n            : ev.key === "End" ? n - 1 : -1;',
      '            : -1;'),
    expect: /End on List did not choose Month/ },

  { name: 'an arrow held with Alt still chooses',
    file: COMPONENTS,
    break: s => s.replace(
      '      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;',
      '      if (j < 0) return;'),
    expect: /Alt\+ArrowRight on List changed the view/ },

  { name: 'an auto-repeated arrow still chooses',
    file: COMPONENTS,
    break: s => s.replace(
      '      if (!ev.repeat && j !== i) radios[j].click();',
      '      if (j !== i) radios[j].click();'),
    expect: /a repeated ArrowRight on List chose/ },

  /* CASES 18 TO 24, added the same day after the second review of the fix: the rest of what a radiogroup
     promises (ArrowDown, ArrowUp, the wrap), the other two modifier chords, the Weekly Meetings pair that
     stopped navigating, and the chosen Links option pressed again. */
  { name: 'ArrowDown chooses nothing',
    file: COMPONENTS,
    break: s => s.replace('(ev.key === "ArrowRight" || ev.key === "ArrowDown") ? (i + 1) % n', 'ev.key === "ArrowRight" ? (i + 1) % n'),
    expect: /ArrowDown on List did not choose Month/ },

  { name: 'ArrowUp chooses nothing',
    file: COMPONENTS,
    break: s => s.replace('(ev.key === "ArrowLeft" || ev.key === "ArrowUp") ? (i - 1 + n) % n', 'ev.key === "ArrowLeft" ? (i - 1 + n) % n'),
    expect: /ArrowUp on List did not choose Month/ },

  { name: 'the last option does not wrap to the first',
    file: COMPONENTS,
    break: s => s.replace('? (i + 1) % n', '? Math.min(i + 1, n - 1)'),
    expect: /ArrowRight on Month did not wrap to List/ },

  { name: 'an arrow held with Cmd still chooses',
    file: COMPONENTS,
    break: s => s.replace('      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;', '      if (j < 0 || ev.altKey || ev.ctrlKey) return;'),
    expect: /Meta\+ArrowRight on List changed the view/ },

  { name: 'an arrow held with Ctrl still chooses',
    file: COMPONENTS,
    break: s => s.replace('      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;', '      if (j < 0 || ev.altKey || ev.metaKey) return;'),
    expect: /Control\+ArrowRight on List changed the view/ },

  { name: 'List/Month on the Weekly Meetings list navigates again, as round 1 of the fix did',
    file: EVENTS,
    break: s => s.replace('(cur.scope === "weekly") !== (next.scope === "weekly") &&', 'true &&'),
    expect: /Month on the Weekly Meetings list navigated instead of repainting in place/ },

  { name: 'the chosen Links view pressed again repaints and saves the preference again',
    break: s => s.replace('          if (b.getAttribute("data-lview") === view) {\n            if (!b.contains(document.activeElement)) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }\n            return;\n          }\n', ''),
    expect: /pressing the chosen Links view again repainted the page/ },

  /* CASES 25 TO 29, added after the third review of the fix: the focus assertions, which no case had ever
     turned red; a modified arrow left to the browser rather than cancelled (Alt here, Ctrl and Cmd in 31 and 32); the chosen Links option taking focus
     from an arrow pressed on the other one; and Month back to List inside Weekly Meetings. */
  { name: 'the Events switch drops focus after a press',
    file: EVENTS,
    break: s => s.replace('    if (f && f.focus) {\n      try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }', '    if (f && f.focus && false) {\n      try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }'),
    expect: /ArrowRight left focus on/ },

  { name: 'Links drops focus after its repaint',
    break: s => s.replace('          if (chosen) { try { chosen.focus({ preventScroll: true }); } catch (e) { chosen.focus(); } }\n', ''),
    expect: /ArrowRight chose Links \w+ but focus is on/ },

  { name: 'an arrow on the unchosen Links option leaves focus there',
    break: s => s.replace(
      '            if (!b.contains(document.activeElement)) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }\n',
      ''),
    expect: /an arrow on the unchosen Links option left/ },

  { name: 'an Alt arrow is cancelled before the browser sees it',
    file: COMPONENTS,
    break: s => s.replace(
      '      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;\n      ev.preventDefault();',
      '      if (j < 0 || ev.ctrlKey || ev.metaKey) return;\n      ev.preventDefault();\n      if (ev.altKey) return;'),
    expect: /Alt\+ArrowLeft on List was cancelled/ },

  { name: 'List on the Weekly Meetings month navigates again',
    file: EVENTS,
    break: s => s.replace('(cur.scope === "weekly") !== (next.scope === "weekly") &&',
      '((cur.scope === "weekly") !== (next.scope === "weekly") || (cur.view === "month" && next.scope === "weekly")) &&'),
    expect: /List on the Weekly Meetings month navigated instead of repainting in place/ },

  /* CASES 30 TO 32, added after the fourth review of the fix: a click into the chosen Links label in
     edit mode keeping its caret, and the Ctrl and Cmd halves of the modified-arrow check (Alt is 28). */
  { name: 'the chosen Links option takes focus even from a click into its own label',
    break: s => s.replace('            if (!b.contains(document.activeElement)) { try', '            if (true) { try'),
    expect: /clicking into the chosen Links label in edit mode left focus on/ },

  { name: 'a Ctrl arrow is cancelled before the browser sees it',
    file: COMPONENTS,
    break: s => s.replace(
      '      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;\n      ev.preventDefault();',
      '      if (j < 0 || ev.altKey || ev.metaKey) return;\n      ev.preventDefault();\n      if (ev.ctrlKey) return;'),
    expect: /Ctrl\+ArrowLeft on List was cancelled/ },

  { name: 'a Cmd arrow is cancelled before the browser sees it',
    file: COMPONENTS,
    break: s => s.replace(
      '      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;\n      ev.preventDefault();',
      '      if (j < 0 || ev.altKey || ev.ctrlKey) return;\n      ev.preventDefault();\n      if (ev.metaKey) return;'),
    expect: /Cmd\+ArrowLeft on List was cancelled/ },

  /* CASE 33, added after the fifth review of the fix: the arrow-key half of continuity-label-edit. In edit
     mode an option's words are a field, and radioKeys must leave a key typed into them to the caret. */
  { name: 'an arrow key typed into an editable option label chooses instead of moving the caret',
    file: COMPONENTS,
    break: s => s.replace('      if (!t || t.isContentEditable) return;\n', '      if (!t) return;\n'),
    expect: /ArrowRight in the chosen Links label switched the view/ },

  /* CASE 34, added after the sixth review of the fix: the quiet address write. Every in-place press
     rewrites the address with setHashQuiet(), so the screen and the address never disagree; no case
     before this one broke that write on its own. */
  { name: 'an in-place Events press repaints but leaves the address behind',
    file: EVENTS,
    break: s => s.replace('  if ((location.hash || "") !== h && H().setHashQuiet) H().setHashQuiet(h);\n', ''),
    expect: /ArrowRight on List did not choose Month — month is chosen and the address reads #\/events(?!\/)/ },

  { name: 'the compact Month filter paints both layers selected for a weekly-only address',
    file: EVENTS,
    break: s => s.replace('"aria-pressed": S.layers[o[0]] ? "true" : "false"', '"aria-pressed": "true"'),
    expect: /Month drew layers "events,weekly" — the scope was weekly/ }
];

if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of FILES) {
    if (existsSync(f + '.calbak')) { writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++; }
  }
  fold(); console.log('repaired ' + n + ' file(s) and refolded'); process.exit(0);
}

for (const f of FILES) {
  if (existsSync(f + '.calbak')) {
    console.log('REFUSING  ' + rel(f) + '.calbak exists — a run was killed part-way and ' + rel(f) +
      ' may still be broken. Run: node gates/cal_roundtrip.mjs --repair');
    process.exit(1);
  }
}

const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
const RUN = CASES.slice(FROM, TO);
let caught = 0;
for (const c of RUN) {
  const file = c.file || APP;
  const original = readFileSync(file, 'utf8');
  const broken = c.break(original);
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the break could not be applied to ' + rel(file)); continue; }
  writeFileSync(file + '.calbak', original);
  writeFileSync(file, broken);
  fold();
  const out = run();
  writeFileSync(file, original);
  try { unlinkSync(file + '.calbak'); } catch (e) {}
  fold();
  const hit = c.expect.test(out);
  /* a break that fails EVERY flow means the app stopped booting, not that the check works */
  const passes = (out.match(/PASS/g) || []).length;
  const collapsed = passes < 5;
  console.log((hit && !collapsed ? 'CAUGHT  ' : 'MISSED  ') + c.name +
    (collapsed ? '   [the whole suite collapsed — ' + passes + ' flows passed, so this proves nothing]' :
     hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 200) + ']'));
  if (hit && !collapsed) caught++;
}
fold();
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
