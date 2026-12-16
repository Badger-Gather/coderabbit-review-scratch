/* CALIBRATION — gates/quiz.mjs
   A check that has never failed is not evidence. Nine cases. Case 1 reintroduces the exact
   defect the gate exists for — the line that marked the correct option on any attempt — and
   case 2 puts back the `— this one` label, because both of those shipped and both read as
   working code.

   Cases 1, 2 and 7 touch the built page, so they refold before running. That is slow and it
   is the point: a behaviour assertion that reads the source instead of the render is not a
   behaviour assertion.

   CASES 1, 2, 3 AND 7 NEED A BROWSER; 4, 5 AND 6 READ JSON. Worth knowing which is which,
   because on 25 August 2026 this file reported 3 of 7 and the three that fired were exactly the
   three that read JSON. Every one of the seven breaks was checked against its file and all seven
   applied, so it was not a break that silently did nothing - it was the gate, which had been
   throwing on a click under the walkthrough overlay since 24 August and testing no behaviour at
   all. If this ever again reports exactly 4, 5 and 6, look at gates/quiz.mjs before looking at
   the cases: that split is the signature of a dead behaviour half.

   Read STDOUT, never the exit code.
   Run: node gates/cal_quiz.mjs          (expect 9/9). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.                       */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const APP = join(REPO, 'assets/js/app.js');
const CSS = join(REPO, 'assets/css/intranet.css');
const COMP = join(REPO, 'modules/compliance.json');
const GUIDE = join(REPO, 'modules/skills-guide.json');
const SKILLS = join(REPO, 'assets/js/module-skills.js');
/* API-5's two cases break the SERVER's copy of quizFault. Nothing else in this file touches
   netlify/, and restoreAll() below lists it so a run killed part-way can be repaired. */
const SRV = join(ROOT, 'netlify/actions/content.mjs');

const fold = () => execFileSync('python3', [join(REPO, 'scripts/fold_preview.py'), REPO, join(ROOT, 'preview/Badger_Supports_Intranet_PREVIEW.html')],
  { stdio: 'pipe' });

const run = () => {
  try {
    return String(execFileSync(process.execPath, [join(ROOT, 'gates/quiz.mjs')],
      { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT } }));
  } catch (e) { return String(e.stdout || ''); }
};

const CASES = [
  { name: 'the old behaviour is back: a wrong pick marks the correct option',
    file: APP, refold: true,
    break: s => s.replace(
      '          if (ok) {\n            row.querySelectorAll(".qz-opt").forEach(function (b2) {\n              b2.classList.remove("wrong");\n              b2.disabled = true;\n            });',
      '          row.querySelectorAll(".qz-opt").forEach(function (b2) {\n            if (Number(b2.getAttribute("data-o")) === want) b2.classList.add("right");\n          });\n          if (ok) {\n            row.querySelectorAll(".qz-opt").forEach(function (b2) {\n              b2.classList.remove("wrong");\n              b2.disabled = true;\n            });'),
    expect: /P1 \[leak\] a wrong pick marks the correct option/ },

  { name: 'the correct option is labelled for the developer again',
    file: CSS, refold: true,
    break: s => s.replace('content:" Correct!"', 'content:" — this one"'),
    expect: /P1 \[label\][\s\S]{0,200}this one/ },

  { name: 'a wrong pick is shown the copy that explains the right answer',
    file: APP, refold: true,
    break: s => s.replace(
      'var src = row.querySelector(ok ? "[data-qzright]" : "[data-qzwrong]");',
      'var src = row.querySelector("[data-qzright]");'),
    expect: /P1 \[(leak|wrong-copy)\]/ },

  { name: 'a question loses its whyWrong',
    file: COMP, refold: false,
    break: s => { const d = JSON.parse(s); d.modules[0].quiz[0].whyWrong = '   '; return JSON.stringify(d, null, 1); },
    expect: /P1 \[empty\][\s\S]{0,120}whyWrong/ },

  { name: 'two options say the same thing, so there are two correct answers',
    file: COMP, refold: false,
    break: s => { const d = JSON.parse(s); const q = d.modules[1].quiz[0]; q.options[1] = q.options[q.answer]; return JSON.stringify(d, null, 1); },
    expect: /P1 \[duplicate\]/ },

  { name: 'a source label points at a slide instead of a section',
    file: COMP, refold: false,
    break: s => { const d = JSON.parse(s); d.modules[2].quiz[0].src = 'Slide 27 of the deck'; return JSON.stringify(d, null, 1); },
    expect: /P1 \[slide-ref\]/ },

  { name: 'the skills guide reveals its answer on a wrong pick',
    file: SKILLS, refold: true,
    break: s => s.replace(
      '          b.classList.add(ok ? "right" : "wrong");\n          b.disabled = true;',
      '          b.classList.add(ok ? "right" : "wrong");\n          b.disabled = true;\n          if (!ok) opts[s.mcq.answer].classList.add("reveal");'),
    expect: /P1 \[leak\][\s\S]{0,120}skills-guide/ },

  /* API-5, 16 September 2026 — THE TWO VALIDATORS. Both cases put back exactly what the
     server was doing on 16 September: no maximum option count, and no whole-number test on the
     correct-answer index. Neither break touches the built page, so neither refolds. */
  { name: 'the server takes a question with seven options again',
    file: SRV, refold: false,
    break: s => s.replace(
      '  if (opts.length < QUIZ_MIN_OPTS || opts.length > QUIZ_MAX_OPTS)',
      '  if (opts.length < QUIZ_MIN_OPTS)'),
    expect: /P1 \[validator\][\s\S]{0,160}seven options/ },

  { name: 'the server takes a correct-answer index of 1.5 again',
    file: SRV, refold: false,
    break: s => s.replace(
      '  if (typeof a !== "number" || a !== Math.floor(a) || a < 0 || a >= opts.length)',
      '  if (typeof a !== "number" || a < 0 || a >= opts.length)'),
    expect: /P1 \[validator\][\s\S]{0,160}fractional answer index/ },
];

const bak = f => f + '.calbak';
const restoreAll = () => {
  for (const f of [APP, CSS, COMP, GUIDE, SKILLS, SRV]) {
    if (existsSync(bak(f))) { writeFileSync(f, readFileSync(bak(f))); unlinkSync(bak(f)); }
  }
};

if (process.argv.includes('--repair')) {
  restoreAll();
  fold();
  console.log('repaired: originals restored and the preview refolded');
  process.exit(0);
}

const from = Number(process.env.CAL_FROM || 0);
const to = Number(process.env.CAL_TO || CASES.length);
let pass = 0, ran = 0;

/* The clean run first. A case that "fails" because the build was already broken proves
   nothing, and this is the cheapest way to know. */
const baseline = run();
const baseP1 = (baseline.match(/^\s+P1 /gm) || []).length;
console.log(`\nbaseline: ${baseP1} P1 findings before anything is broken` +
  (baseP1 ? ' — FIX THESE FIRST, the cases below are not meaningful' : ''));

/* THE BASELINE IS COMPARED, NOT JUST PRINTED. It used to be measured here and used only in
   the line above, which is the cal_coverage defect in a different costume: if a case's marker
   is ALREADY in the clean output, that case reports PASS without the break having caused
   anything. Each case's verdict below is now a delta — the marker must be absent before the
   break and present after it. A case whose marker is already present is reported as VOID
   rather than counted, because it proves nothing either way. */
const alreadyThere = CASES.map(c => c.expect.test(baseline));
if (alreadyThere.some(Boolean))
  console.log('  !! ' + alreadyThere.filter(Boolean).length +
    ' case(s) match the CLEAN output — those cases cannot prove anything and are voided below');

for (let i = from; i < to && i < CASES.length; i++) {
  const c = CASES[i];
  ran++;
  const original = readFileSync(c.file, 'utf8');
  writeFileSync(bak(c.file), original);
  const broken = c.break(original);
  if (broken === original) {
    console.log(`  ${i}. ${c.name}\n     SKIP — the anchor moved, this case edited nothing`);
    unlinkSync(bak(c.file));
    continue;               /* a SKIP is not a pass; the tally below counts it as neither */
  }
  writeFileSync(c.file, broken);
  if (c.refold) fold();
  const out = run();
  writeFileSync(c.file, original);
  unlinkSync(bak(c.file));
  if (c.refold) fold();
  if (alreadyThere[i]) {
    ran--;
    console.log(`  ${i}. ${c.name}\n     VOID — this marker is in the clean output too; the break proved nothing`);
    continue;
  }
  /* Three conjuncts, and the third is the one that closes the H5 class: the gate's output
     must actually DIFFER from the clean run. A break that produces byte-identical output to
     the clean tree was not noticed, however well the marker regex matches — that is how an
     absolute threshold passes a case the gate slept through. */
  const fired = c.expect.test(out) && !c.expect.test(baseline) && out !== baseline;
  if (fired) pass++;
  console.log(`  ${i}. ${c.name}\n     ${fired ? 'PASS — the gate fired' : 'FAIL — THE GATE STAYED QUIET'}`);
}

console.log(`\n${pass}/${ran} cases fired.` +
  (pass === ran ? ' The gate has failed for every reason it claims to watch.\n'
                : ' A quiet case means the gate is not watching what it says it is.\n'));
