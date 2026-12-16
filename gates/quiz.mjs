/* QUIZ GATE — one shape, exactly one answer, and a wrong attempt that reveals nothing.
   =============================================================================
   The defect this exists for is not a crash and does not look like one. Both quizzes
   marked the CORRECT option on any attempt:

       row.querySelectorAll('.qz-opt').forEach(function (b2) {
         if (Number(b2.getAttribute('data-o')) === want) b2.classList.add('right');
       });

   so one wrong guess put the answer on screen and every later "attempt" was reading it
   back. The module still gated on all-correct, so the gate stayed green while the check
   stopped checking anything. A presence assertion cannot see this — the markup, the
   handler and the completion rule are all individually right. Only driving a WRONG pick
   and reading what appears afterwards finds it.

   Four things are asserted here, and each of them has been wrong at some point:

     1  SHAPE — every question on { q, options[], answer, why, whyWrong, src }. Two tracks
        had two vocabularies, and a migration that flips one `answer` index teaches the
        wrong thing forever.
     2  EXACTLY ONE ANSWER — `answer` is a single in-range index and no two options are
        the same string. Two identical options are two correct answers wearing one label.
     3  NO LEAK — after a wrong pick: no option carries the correct marker, no option is
        disabled, and the visible feedback is the question's `whyWrong` and not its `why`.
        `why` explains the correct answer, so showing it after a wrong pick hands it over.
     4  NO SLIDE NUMBERS — a `src` names a section of the module. The site is what the
        reader has in front of them; a slide reference sends them to a file they do not have.

   Run:  node gates/quiz.mjs            Calibrated by gates/cal_quiz.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                        */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync as __ex } from 'fs';
import { chromium } from 'playwright';

const CHROMIUM = process.env.BSI_CHROMIUM
  || (__ex('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });

const SHAPE = ['q', 'options', 'answer', 'why', 'whyWrong', 'src'];
/* A slide reference in any of its shapes. "slide 12", "Slide 12", "s.12", "(12)" on its
   own is too loose to catch safely, so this stays on the word. */
const SLIDE_REF = /\bslides?\s*\.?\s*\d+|\bdeck\b|\bpowerpoint\b|\bpptx\b/i;

/* ---------------------------------------------------------------- 1-2-4: the data */

function checkQuestion(where, q) {
  for (const k of SHAPE) {
    if (!(k in q)) { find('P1', 'shape', `${where}: no \`${k}\``, JSON.stringify(q.q || '').slice(0, 70)); return; }
  }
  if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) {
    find('P1', 'options', `${where}: ${Array.isArray(q.options) ? q.options.length : 'no'} options, needs 2 to 6`, q.q);
  }
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) {
    find('P1', 'answer', `${where}: \`answer\` ${JSON.stringify(q.answer)} is not an index into options`, q.q);
  }
  const seen = new Map();
  (q.options || []).forEach((o, i) => {
    const k = String(o).trim().toLowerCase();
    if (seen.has(k)) find('P1', 'duplicate', `${where}: options ${seen.get(k)} and ${i} are the same string`, q.q);
    else seen.set(k, i);
  });
  for (const k of ['why', 'whyWrong']) {
    if (!String(q[k] || '').trim()) find('P1', 'empty', `${where}: \`${k}\` is empty`, q.q);
  }
  if (String(q.why).trim() === String(q.whyWrong).trim()) {
    find('P2', 'same-copy', `${where}: \`why\` and \`whyWrong\` are the same string`, q.q);
  }
  /* whyWrong must not name an option: one string serves every wrong pick, so naming one
     answers a choice the reader did not make — and naming the right one hands it over. */
  const wl = String(q.whyWrong || '').toLowerCase();
  (q.options || []).forEach((o, i) => {
    const t = String(o).trim().toLowerCase().replace(/[.]$/, '');
    if (t.length >= 12 && wl.includes(t)) {
      find(i === q.answer ? 'P1' : 'P2', 'names-option',
        `${where}: \`whyWrong\` quotes option ${i}${i === q.answer ? ' — which is the ANSWER' : ''}`, q.q);
    }
  });
  if (SLIDE_REF.test(String(q.src || ''))) {
    find('P1', 'slide-ref', `${where}: \`src\` references the source deck`, q.src);
  }
}

const read = p => JSON.parse(readFileSync(join(ROOT, 'repo', 'modules', p), 'utf8'));

let nQ = 0;
const comp = read('compliance.json');
for (const m of comp.modules) {
  (m.quiz || []).forEach((q, i) => { nQ++; checkQuestion(`compliance/${m.id} q${i + 1}`, q); });
}
const guide = read('skills-guide.json');
for (const it of guide.items) {
  if (it.mcq) { nQ++; checkQuestion(`skills-guide/${it.id}`, it.mcq); }
}
/* A gate that silently reads nothing reports clean. Assert the corpus size. */
if (nQ < 40) find('P1', 'corpus', `only ${nQ} questions found — the gate is reading the wrong files`);

/* Slide references anywhere in the compliance module, not just in `src`. */
(function () {
  const flat = JSON.stringify(comp);
  if (/"slide"\s*:/.test(flat)) find('P1', 'slide-ref', 'compliance.json still carries a `slide` field');
  for (const m of comp.modules) {
    for (const s of m.sections) {
      if (SLIDE_REF.test(String(s.title || ''))) find('P1', 'slide-ref', `section ${s.id} title references the deck`, s.title);
    }
  }
})();

/* ------------------------------------------------- 5: the two validators, one corpus */
/* API-5, 16 September 2026. `quizFault` is the whole rule and it is written TWICE — once in
   repo/assets/js/app.js, where the editor calls it so a person is told before they lose their
   typing, and once in netlify/actions/content.mjs, because a rule enforced only in a browser is
   not enforced. app.js's own header says so: "when one changes, change the other: two validators
   that disagree let a question through one door that the other refuses, and the member sees
   whichever won."

   Nothing checked that. On 16 September 2026 the server had no maximum option count at all and
   tested `typeof q.answer !== "number"` without testing that it was a whole number, so a
   seven-option question and a question whose correct-answer index was 1.5 were both refused in
   the preview and accepted live — a stored index pointing at no option, which is a question
   every member gets wrong and no screen can explain.

   BOTH BODIES ARE LIFTED OUT OF THE SHIPPED SOURCES AND RUN, the way ops/p17_storedtext.mjs and
   ops/p18_templatetext.mjs lift theirs: a grep for the fix passes against a fix that does
   nothing. Two claims, not one — the halves must AGREE, and on the two cases above they must
   both REFUSE, because two halves that agree on the wrong answer is the shape gates/parity.mjs
   is blind to and agreement alone would pass it. */
const SRV_JS = join(ROOT, 'netlify', 'actions', 'content.mjs');
let nPair = 0;
(function () {
  /* One pair of braces counted from the declaration. Quotes are deliberately not tracked — the
     lift is asserted to PARSE below rather than trusted, which is p18's rule and its reason. */
  const lift = (src, decl) => {
    const at = src.indexOf(decl);
    if (at < 0) return null;
    let depth = 0, started = false;
    for (let i = at; i < src.length; i++) {
      if (src[i] === '{') { depth++; started = true; }
      else if (src[i] === '}') { depth--; if (started && depth === 0) return src.slice(at, i + 1); }
    }
    return null;
  };
  const halves = [
    ['the Mock', readFileSync(join(ROOT, 'repo', 'assets', 'js', 'app.js'), 'utf8'),
     /var QUIZ_MIN_OPTS = (\d+), QUIZ_MAX_OPTS = (\d+);/],
    ['the Netlify function', readFileSync(SRV_JS, 'utf8'),
     /const QUIZ_MIN_OPTS = (\d+), QUIZ_MAX_OPTS = (\d+);/],
  ];
  const built = [];
  for (const [name, src, capsRe] of halves) {
    const body = lift(src, 'function quizFault(q, n) {');
    const caps = capsRe.exec(src);
    if (!body || !caps) {
      find('P1', 'validator', `${name} no longer declares quizFault and its two option bounds`,
        'this check compares the two halves and has just stopped comparing anything');
      return;
    }
    try {
      built.push([name, new Function(
        'function fmt(k, tpl, vars) { return String(tpl).replace(/\\{(\\w+)\\}/g,' +
        ' function (m, n) { return (vars && vars[n] != null) ? String(vars[n]) : m; }); }\n' +
        `var QUIZ_MIN_OPTS = ${caps[1]}, QUIZ_MAX_OPTS = ${caps[2]};\n` +
        body + '\nreturn quizFault;')()]);
    } catch (e) {
      find('P1', 'validator', `${name}'s quizFault did not parse when lifted`, String(e && e.message).slice(0, 140));
      return;
    }
  }
  const Q = o => Object.assign({ q: 'Q', options: ['a', 'b'], answer: 0 }, o);
  /* The corpus. The first two are the defect this check was written for; the rest are every
     other branch of the rule, so a half that answers differently ANYWHERE is reported. */
  const CORPUS = [
    ['seven options', Q({ options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), 'refuse'],
    ['a fractional answer index', Q({ answer: 1.5 }), 'refuse'],
    ['six options', Q({ options: ['a', 'b', 'c', 'd', 'e', 'f'] }), 'accept'],
    ['one option', Q({ options: ['a'] }), 'refuse'],
    ['no options list at all', Q({ options: 'ab' }), 'refuse'],
    ['a blank option', Q({ options: ['a', '  '] }), 'refuse'],
    ['no question text', Q({ q: '  ' }), 'refuse'],
    ['not an object', null, 'refuse'],
    ['two answers marked', Q({ answer: [0, 1] }), 'refuse'],
    ['the answer index is a string', Q({ answer: '0' }), 'refuse'],
    ['the answer index is past the end', Q({ answer: 2 }), 'refuse'],
    ['a negative answer index', Q({ answer: -1 }), 'refuse'],
    ['an ordinary question', Q({}), 'accept'],
  ];
  for (const [what, q, want] of CORPUS) {
    nPair++;
    const answers = built.map(([name, f]) => {
      try { return [name, f(q, 1)]; } catch (e) { return [name, 'THREW ' + (e && e.message)]; }
    });
    if (answers[0][1] !== answers[1][1]) {
      find('P1', 'validator', `${what}: the two halves do not answer the same`,
        answers.map(([n, a]) => `${n}: ${a || 'accepted'}`).join('  ·  '));
      continue;
    }
    /* AGREEMENT IS NOT ENOUGH. Both halves accepting a seven-option question is agreement. */
    const refused = !!answers[0][1];
    if (want === 'refuse' && !refused) {
      find('P1', 'validator', `${what}: both halves accept it, and it is not a question a member can answer`);
    }
    if (want === 'accept' && refused) {
      find('P1', 'validator', `${what}: both halves refuse it, and it is an ordinary question`, answers[0][1]);
    }
  }
})();

/* ---------------------------------------------------------------- 3: the behaviour */

const browser = await chromium.launch({ executablePath: CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const boom = [];
page.on('pageerror', e => boom.push(String(e)));

try {
  await page.goto('file://' + PREVIEW);
  await page.waitForSelector('#in-user, #view .hero', { timeout: 20000 });
  await page.evaluate(() => location.hash = '#/signin');
  await page.waitForSelector('#in-user', { timeout: 8000 });
  await page.fill('#in-user', 'director@wisc.edu');
  await page.fill('#in-pass', '654321');
  await page.click('#btn-signin');
  /* THE WALKTHROUGH SITS ON TOP OF THIS GATE, AND HAS SINCE 24 AUGUST 2026.
     This was `await page.waitForTimeout(1200)` and nothing else. Two things were wrong with it
     and they compound, exactly as they did in gates/rules.mjs:

       1. A flat sleep is not a signal. On a slow machine 1.2 s is not enough and on a fast one
          it is 1.2 s of nothing; either way it asserts NOTHING about whether the sign-in landed.
       2. The walkthrough opens over the whole page on a first sign-in and its overlay
          intercepts every click. The dot loop twelve lines below then clicked at an element
          underneath #spot-ov, Playwright waited its full 30 s for that element to become
          clickable, and threw.

     The throw is why this was invisible. It happened inside the try, so the gate still printed
     the six findings its DATA half had already collected and looked like a gate that ran - while
     the leak check, the marking check, the retry check, the wrong-copy check, the label check and
     the entire skills-guide section had not executed at all. gates/cal_quiz.mjs said so, in the
     only way it could: 3 of 7 cases fired, and the four that missed are exactly the four that
     need a browser.

     Same three lines as gates/rules.mjs, gates/editing.mjs and gates/render.mjs, copied
     verbatim rather than rewritten - a second way of doing the same thing is how the four
     copies drift apart. Wait for the ROUTER, not for one screen's markup: `#view .hero` is a
     property of one page, so waiting on it asserts which page you landed on. */
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }

  /* --- the compliance check --- */
  await page.evaluate(() => location.hash = '#/module/compliance/overview');
  await page.waitForTimeout(700);
  for (let i = 0; i < 40 && !(await page.$('[data-quizbox]')); i++) {
    const dots = await page.$$('.step-dot');
    if (!dots.length) break;
    /* BOUNDED AND CAUGHT, SO A BLOCKED CLICK IS A FINDING AND NOT A DEAD GATE.
       This was a bare .click(). Playwright's default is 30 s and a throw, which took the whole
       behaviour half with it and left a gate that printed findings from its data half and read
       as healthy. The dismissal above is the fix for the overlay that is there TODAY; this is
       the fix for the next thing that covers this control, whatever it turns out to be.
       8 s because a dot that has not become clickable in eight is not going to. */
    const hit = await dots[dots.length - 1].click({ timeout: 8000 }).then(() => true).catch(() => false);
    if (!hit) {
      find('P1', 'blocked', 'a step dot could not be clicked — something is covering the module controls',
        await page.evaluate(() => {
          const d = [...document.querySelectorAll('.step-dot')].pop();
          if (!d) return '(no dot)';
          const r = d.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return el ? (el.tagName + '#' + el.id + '.' + el.className).slice(0, 90) : '(nothing on top)';
        }));
      break;
    }
    await page.waitForTimeout(150);
  }
  if (!(await page.$('[data-quizbox]'))) {
    find('P1', 'unreachable', 'the compliance check never rendered — nothing below was tested');
  } else {
    const res = await page.evaluate(() => {
      const row = document.querySelector('.qz');
      const want = Number(row.getAttribute('data-a'));
      const opts = [...row.querySelectorAll('.qz-opt')];
      const wrong = opts[want === 0 ? 1 : 0];
      wrong.click();
      const say = () => (row.querySelector('[data-qzsay]') || {}).textContent || '';
      const out = {
        marked: opts.map(b => b.className.replace('qz-opt', '').trim()),
        disabled: opts.map(b => b.disabled),
        afterWrong: say(),
        wrongCopy: (row.querySelector('[data-qzwrong]') || {}).textContent || '',
        rightCopy: (row.querySelector('[data-qzright]') || {}).textContent || '',
        visible: !row.querySelector('.qz-why').classList.contains('hide')
      };
      opts[want].click();
      out.afterRight = say();
      out.rightMarked = opts.map(b => b.className.replace('qz-opt', '').trim());
      out.allDisabled = opts.every(b => b.disabled);
      out.label = getComputedStyle(row.querySelector('.qz-opt.right'), '::after').content;
      return out;
    });

    if (res.marked.filter(c => /\bright\b/.test(c)).length) {
      find('P1', 'leak', 'a wrong pick marks the correct option — the answer is on screen',
        JSON.stringify(res.marked));
    }
    if (res.marked.filter(c => /\bwrong\b/.test(c)).length !== 1) {
      find('P1', 'marking', 'a wrong pick should mark exactly one option', JSON.stringify(res.marked));
    }
    if (res.disabled.some(Boolean)) {
      find('P1', 'retry', 'options are disabled after a wrong pick — there is no second try',
        JSON.stringify(res.disabled));
    }
    if (!res.visible) find('P1', 'silent', 'no feedback appears after a wrong pick');
    if (res.afterWrong.trim() !== res.wrongCopy.trim()) {
      find('P1', 'wrong-copy', 'a wrong pick does not show `whyWrong`', res.afterWrong.slice(0, 90));
    }
    if (res.afterWrong.trim() === res.rightCopy.trim()) {
      find('P1', 'leak', 'a wrong pick shows `why`, which explains the correct answer');
    }
    if (res.afterRight.trim() !== res.rightCopy.trim()) {
      find('P1', 'right-copy', 'a correct pick does not show `why`', res.afterRight.slice(0, 90));
    }
    if (!res.allDisabled) find('P2', 'settled', 'options stay live after the question is answered correctly');
    if (!/correct/i.test(res.label)) {
      find('P1', 'label', 'the correct option is not labelled `Correct!`', res.label);
    }
    if (/this one/i.test(res.label)) {
      find('P1', 'label', 'the correct option still reads `— this one`', res.label);
    }
  }

  /* --- the skills guide check, which had the same defect ---
     The correct index is not in the DOM, so choosing a wrong option by clicking and
     hoping is a coin toss: the first calibration run clicked option 0 on a lesson whose
     answer WAS option 0, the gate correctly saw no leak, and the case reported quiet.
     Pick the lesson from the data instead — one whose answer is not index 0 — so
     clicking index 0 is wrong by construction. */
  await page.evaluate(() => location.hash = '#/module/skills-guide');
  await page.waitForTimeout(1400);
  /* Identify the lesson from what is on screen rather than navigating to a chosen one.
     Setting `location.hash` to a lesson id does not move the module's own view — the
     first calibration run assumed it did, landed on a lesson whose answer was index 0,
     clicked index 0, saw no leak, and reported the case quiet. Reading the question text
     back and looking it up in the data cannot make that mistake. */
  const onScreen = await page.evaluate(() => {
    const c = document.querySelector('.check');
    return c ? (c.querySelector('.q') || {}).textContent || '' : null;
  });
  let gres = null;
  if (onScreen === null) {
    find('P2', 'unreachable', 'no skills-guide check rendered — its behaviour was not tested');
  } else {
    const norm = s => String(s).replace(/\s+/g, ' ').trim();
    const item = guide.items.find(it => it.mcq && norm(it.mcq.q) === norm(onScreen));
    if (!item) {
      find('P2', 'unreachable', 'the check on screen matches no question in skills-guide.json', norm(onScreen).slice(0, 70));
    } else if ((item.mcq.options || []).length < 2) {
      find('P2', 'unreachable', `${item.id} has fewer than two options — nothing to click wrongly`);
    } else {
      const wrongIdx = item.mcq.answer === 0 ? 1 : 0;
      gres = await page.evaluate(i => {
        const c = document.querySelector('.check');
        const opts = [...c.querySelectorAll('.opt')];
        opts[i].click();
        return {
          clicked: opts[i].className.replace('opt', '').trim(),
          marked: opts.map(b => b.className.replace('opt', '').trim()),
          disabled: opts.map(b => b.disabled)
        };
      }, wrongIdx);
      if (!/\bwrong\b/.test(gres.clicked)) {
        find('P2', 'unreachable', `clicking option ${wrongIdx} of ${item.id} did not register as wrong — untested`,
          JSON.stringify(gres.marked));
        gres = null;
      }
    }
  }
  if (!gres) {
    find('P2', 'unreachable', 'no skills-guide check rendered — its behaviour was not tested');
  } else {
    if (gres.marked.some(c => /\breveal\b/.test(c))) {
      find('P1', 'leak', 'the skills-guide check reveals the correct option on a wrong pick',
        JSON.stringify(gres.marked));
    }
    if (gres.disabled.filter(Boolean).length > 1 && !gres.marked.some(c => /\bright\b/.test(c))) {
      find('P1', 'retry', 'the skills-guide check disables every option after one wrong pick',
        JSON.stringify(gres.disabled));
    }
  }
} catch (e) {
  find('P1', 'threw', 'the gate threw before finishing', String(e).slice(0, 200));
} finally {
  await browser.close();
}

for (const b of boom) find('P1', 'pageerror', 'uncaught error on the page', b.slice(0, 160));

const p1 = F.filter(f => f.sev === 'P1').length;
console.log(`\nQUIZ GATE — ${nQ} questions read · ${nPair} inputs through both validators · ${F.length} findings (${p1} P1)\n`);
for (const f of F) console.log(`  ${f.sev} [${f.code}] ${f.what}${f.detail ? '\n        ' + f.detail : ''}`);
if (!F.length) console.log('  clean');
console.log('');
