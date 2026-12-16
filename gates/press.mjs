/* PRESS GATE — a control answers on POINTER-DOWN, and sliding off cancels it.
   =============================================================================
   Written 11 September 2026 as Stage 1 of the apple-design port (AD-1, QUEUE.md PRIORITY 12;
   docs/APPLE-DESIGN-PORT-PLAN-20260908.md Stage 1). apple-design §1 and §10.

   THE DEFECT CLASS. Before Stage 1 `.btn` had no `:active` rule at all — `:active` existed on
   exactly two controls site-wide, both in intranet.css (`.rs-chip`, `.rs-tag`). On a phone the
   first feedback a student got from a button was the page already changing underneath them.

   WHY THIS IS A GATE AND NOT ONLY A CALIBRATION. The plan and AD-1 both name
   `gates/cal_press.mjs`, a calibration. A calibration in this package breaks a source file and
   watches a GATE notice; with no press gate to break, cal_press would have had nothing to
   calibrate and would have been measuring the site rather than a check. So the check is here
   and gates/cal_press.mjs breaks the CSS underneath it — the same shape as motion_tokens and
   cal_motion_tokens, which Stage 0 settled three days ago.

   WHY REAL INPUT, AND NOT A SYNTHESISED EVENT. `el.dispatchEvent(new PointerEvent('pointerdown'))`
   does NOT set CSS `:active` in Chromium. A gate built on dispatchEvent would pass against a
   stylesheet with no press rule in it at all, which is to say it would prove itself and nothing
   else. Every press below goes through page.mouse, which Playwright injects through the browser's
   own input pipeline, so `:active` resolves the way it does for a finger.

   NOTHING IS EVER ACTIVATED. Every press either ends off the element (a cancel, which by
   definition performs no action) or is completed with a capture-phase listener that
   preventDefaults it. The gate presses real buttons on the running site and cannot fire one.

   FIVE ASSERTIONS, all measured off getComputedStyle on the rendered element, never off a rule:

     A1  the pressed state is present while the pointer is DOWN and before it is released
     A2  sliding off the element while still held returns it to rest — the §10 cancel
     A3  a press that ends off the element navigates nowhere
     A4  under prefers-reduced-motion: reduce the press is a COLOUR change and carries NO
         transform. This is the skill's ruling, and it is the one AD-1 got wrong: WCAG 2.3.3
         covers motion triggered by interaction, a colour or opacity cross-fade is outside its
         scope, and a transform is inside it. intranet.css:2007-2010 records the reasoning.
     A5  the tap target is still at least 44px and a completed tap still reaches the element

   A2 IS ALSO THE SCROLL ASSERTION. A finger that begins a scroll on a button sends pointerdown
   to it and then travels; the cancel is what stops that button flashing pressed. There is no
   separate "was it a scroll" test to write, and AD-1's Watch note is satisfied by A2 rather
   than by a second case — proved here, not by looking.

   Findings print to stdout and the process exits 0. THE STDOUT IS THE RESULT; the exit code
   says only that the file ran. Every gate in this folder follows that convention.

     node gates/press.mjs
     BSI_ROOT=/path/to/package node gates/press.mjs
*/
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

/* ---------------------------------------------------------------- findings, printed always */
const findings = [];
const find = (sev, code, where, what) => findings.push({ sev, code, where, what });
const verdicts = [];
const verdict = line => verdicts.push(line);
let printed = false;

function printAll() {
  if (printed) return; printed = true;
  console.log('');
  for (const v of verdicts) console.log('  ' + v);
  console.log('');
  if (findings.length) {
    for (const f of findings) console.log(`${f.sev} ${f.code}  ${f.where}\n      ${f.what}`);
    console.log('');
  }
  const p0 = findings.filter(f => f.sev === 'P0').length;
  const p1 = findings.filter(f => f.sev === 'P1').length;
  console.log(findings.length ? `${findings.length} findings (${p0} P0, ${p1} P1)` : 'no findings');
}
process.on('exit', printAll);
process.on('uncaughtException', e => { find('P0', 'GATE-CRASH', 'gates/press.mjs', 'the gate threw: ' + (e && e.message)); printAll(); process.exit(0); });
process.on('unhandledRejection', e => { find('P0', 'GATE-CRASH', 'gates/press.mjs', 'unhandled rejection: ' + (e && e.message ? e.message : String(e))); printAll(); process.exit(0); });

/* ------------------------------------------------------------------------- the preview file
   REFOLDED EVERY RUN, for the reason render.mjs records at its own fold: a browser gate reads
   a GENERATED file, and a generated file older than its source is a different site. A press
   rule added to repo/ is invisible here until the fold runs. */
if (process.env.BSI_PRESS_NO_FOLD) {
  verdict('[fold] SKIPPED — BSI_PRESS_NO_FOLD was set, so this ran against whatever preview was already on disk.');
} else {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (!existsSync(PREVIEW)) {
      find('P0', 'NO-PREVIEW', PREVIEW, 'the preview is absent and folding it failed: ' + String(e.message).slice(0, 200));
      printAll(); process.exit(0);
    }
    find('P1', 'STALE-PREVIEW', PREVIEW, 'the preview could not be refolded, so the press below was measured against the bytes already on disk: ' + String(e.message).slice(0, 200));
  }
}
const FILE = 'file://' + PREVIEW;

/* ------------------------------------------------------------------------------ the browser */
let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch (e) {
  try { browser = await chromium.launch(); }
  catch (e2) {
    find('P0', 'NO-BROWSER', 'playwright', 'chromium would not launch: ' + String(e2.message).slice(0, 200));
    printAll(); process.exit(0);
  }
}

async function guard(code, where, what, fn, fallback) {
  try { return await fn(); }
  catch (e) {
    find('P0', code, where, what + ' — ' + String(e && e.message ? e.message : e).split('\n')[0].slice(0, 240));
    return fallback;
  }
}

/* Sign in and dismiss the walkthrough. #spot-ov intercepts every click and hover beneath it,
   so a press measured through it is a press on the overlay. Copied from render.mjs:213-249. */
async function boot(ctx) {
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await guard('BOOT', FILE, 'the gate could not load the preview', async () => {
    await page.goto(FILE, { timeout: 60000 });
    await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  });
  await guard('BOOT', '#/signin', 'the demo director could not sign in', async () => {
    await page.evaluate(() => { location.hash = '#/signin'; });
    await page.waitForSelector('#in-user', { timeout: 15000 });
    await page.fill('#in-user', ADMIN);
    await page.fill('#in-pass', ADMIN_PW);
    await page.click('#btn-signin');
    await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
    await page.waitForTimeout(400);
    if (await page.$('#spot-ov:not(.hide)')) {
      await page.click('#spot-skip');
      await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
    }
  });
  const tourGone = await page.evaluate(() => {
    const ov = document.getElementById('spot-ov');
    return (!ov || ov.classList.contains('hide')) && !document.body.hasAttribute('data-tour');
  }).catch(() => true);
  if (!tourGone) find('P0', 'TOUR', '#/home', 'the walkthrough overlay (#spot-ov) is still up, so every press below was measured through it.');
  return page;
}

/* THE SUBJECT. The first visible, enabled `.btn` inside #view that is not the one thing we must
   never press — nothing is activated anyway, but a control that navigates on pointerdown would
   make A3 meaningless. Reported by selector so a failure names what was pressed. */
const PICK = () => {
  const view = document.getElementById('view') || document.body;
  const all = [...view.querySelectorAll('button.btn, .btn')];
  for (const el of all) {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width < 24 || r.height < 24) continue;
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    if (r.top < 80 || r.bottom > innerHeight - 8) continue;   /* clear of the sticky header */
    el.setAttribute('data-press-subject', '1');
    return { ok: true, cls: el.className, text: (el.textContent || '').trim().slice(0, 40),
             x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }
  return { ok: false };
};

const STYLE = () => {
  const el = document.querySelector('[data-press-subject]');
  if (!el) return null;
  const cs = getComputedStyle(el);
  return { filter: cs.filter, transform: cs.transform, background: cs.backgroundColor,
           minH: cs.minHeight, h: el.getBoundingClientRect().height };
};

const same = (a, b) => a && b && a.filter === b.filter && a.transform === b.transform && a.background === b.background;

async function run(label, reduced) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 1000 },
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await boot(ctx);

  const subject = await page.evaluate(PICK).catch(() => ({ ok: false }));
  if (!subject || !subject.ok) {
    find('P0', 'NO-SUBJECT', label, 'no visible enabled .btn was found inside #view, so nothing was pressed and every assertion below is unproven.');
    await ctx.close(); return;
  }
  verdict(`[${label}] pressing .${String(subject.cls).split(' ').join('.')} — "${subject.text}" (${Math.round(subject.w)}x${Math.round(subject.h)})`);

  const rest = await page.evaluate(STYLE);
  const hashBefore = await page.evaluate(() => location.hash);

  /* A1 — down, and read it BEFORE the release. */
  await page.mouse.move(subject.x, subject.y);
  await page.waitForTimeout(60);
  const hover = await page.evaluate(STYLE);
  await page.mouse.down();
  await page.waitForTimeout(220);              /* longer than --dur-2 so the transition has landed */
  const down = await page.evaluate(STYLE);

  if (same(down, hover)) {
    find('P0', 'A1-NO-PRESS', label,
      `holding the pointer down on ${subject.text || subject.cls} changed nothing: filter ${down && down.filter}, transform ${down && down.transform} — identical to the hover state. Feedback does not begin on pointer-down.`);
  }

  /* A2 — slide off while still held. The §10 cancel, and the scroll case. */
  await page.mouse.move(4, Math.max(4, subject.y - 200));
  await page.waitForTimeout(220);
  const off = await page.evaluate(STYLE);
  if (!same(off, rest)) {
    find('P0', 'A2-NO-CANCEL', label,
      `sliding off the element while still holding it left it pressed: filter ${off && off.filter}, transform ${off && off.transform}, against a resting filter ${rest && rest.filter}, transform ${rest && rest.transform}. A finger that starts a scroll on this control flashes it pressed.`);
  }

  /* A3 — releasing outside performs nothing. */
  await page.mouse.up();
  await page.waitForTimeout(250);
  const hashAfter = await page.evaluate(() => location.hash);
  if (hashAfter !== hashBefore) {
    find('P0', 'A3-NAVIGATED', label,
      `releasing the pointer OFF the element still navigated: ${hashBefore} -> ${hashAfter}. A cancelled press must do nothing.`);
  }
  const afterUp = await page.evaluate(STYLE);
  if (!same(afterUp, rest)) {
    find('P1', 'A3-STUCK', label,
      `after a cancelled press the control did not return to rest: filter ${afterUp && afterUp.filter}, transform ${afterUp && afterUp.transform}.`);
  }

  /* A4 — the skill's ruling, measured. Only meaningful in the reduced run. */
  if (reduced) {
    if (down && down.transform && down.transform !== 'none') {
      find('P0', 'A4-TRANSFORM-UNDER-REDUCE', label,
        `under prefers-reduced-motion: reduce the pressed state carries a transform (${down.transform}). The skill rules a press under reduced motion a COLOUR or OPACITY change and never a transform: WCAG 2.3.3 covers motion triggered by interaction, a cross-fade is outside its scope and a transform is inside it.`);
    }
    if (down && hover && down.filter === hover.filter) {
      find('P0', 'A4-NO-COLOUR-UNDER-REDUCE', label,
        `under prefers-reduced-motion: reduce the press changed no colour either (filter ${down.filter}). Reduced motion must remove the movement, not the feedback — it is the one signal a touch user gets.`);
    }
  } else {
    if (down && (!down.transform || down.transform === 'none')) {
      find('P1', 'A4-NO-TRANSFORM', label,
        `with motion allowed the pressed state carries no transform (${down && down.transform}), so the press has only one channel. intranet.css:1325 records why two are wanted: colour alone is gone in forced-colors mode.`);
    }
  }

  /* A5 — the target is still 44px, and a completed tap still reaches the element. */
  if (subject.h < 44 && !/btn-compact/.test(String(subject.cls))) {
    find('P1', 'A5-TARGET', label,
      `the pressed control is ${Math.round(subject.h)}px tall, under the 44px target this design system sets.`);
  }
  /* The listener is armed WITHOUT awaiting it — awaiting here would block until its own
     timeout and the tap below would never happen inside the window. It preventDefaults and
     stops propagation, so the control is reached and nothing is fired. */
  const tapped = page.evaluate(() => new Promise(res => {
    const el = document.querySelector('[data-press-subject]');
    if (!el) return res(false);
    const h = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); el.removeEventListener('click', h, true); res(true); };
    el.addEventListener('click', h, true);
    setTimeout(() => { el.removeEventListener('click', h, true); res(false); }, 4000);
  })).catch(() => false);
  await page.mouse.move(subject.x, subject.y);
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  const didTap = await tapped;
  if (didTap === false) {
    find('P0', 'A5-TAP-DEAD', label,
      'a completed tap on the control did not reach it as a click. The press state has broken what a tap does.');
  }

  await ctx.close();
}

/* THE SCROLL, ON A REAL TOUCH SCREEN. AD-1's Watch note asks for this and says to prove it in
   the check rather than by looking, and it cannot be proved with a mouse: the mouse case is a
   drag, and the drag is cancelled by `:hover` going away, which is a mechanism a finger does not
   have. Chromium is supposed to defer `:active` on a touch until it knows the gesture is not a
   scroll. This dispatches a real touch sequence through CDP — Playwright's touchscreen can only
   tap — and asserts the control is at rest once the finger has travelled. */
async function runTouchScroll() {
  const label = 'touch scroll';
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    reducedMotion: 'no-preference',
  });
  const page = await boot(ctx);
  const subject = await page.evaluate(PICK).catch(() => ({ ok: false }));
  if (!subject || !subject.ok) {
    find('P0', 'NO-SUBJECT', label, 'no visible enabled .btn was found inside #view at 390px, so the scroll case is unproven.');
    await ctx.close(); return;
  }
  verdict(`[${label}] 390px — touching .${String(subject.cls).split(' ').join('.')} — "${subject.text}" then travelling 200px`);

  const rest = await page.evaluate(STYLE);
  let cdp;
  try { cdp = await ctx.newCDPSession(page); }
  catch (e) {
    find('P1', 'NO-CDP', label, 'no CDP session, so the scroll case could not be dispatched: ' + String(e && e.message).slice(0, 160));
    await ctx.close(); return;
  }

  const pt = (x, y) => ({ x: Math.round(x), y: Math.round(y), radiusX: 12, radiusY: 12, force: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(subject.x, subject.y)] });
  await page.waitForTimeout(160);
  const held = await page.evaluate(STYLE);
  verdict(`[${label}] at touch-down the control read filter ${held && held.filter}, transform ${held && held.transform}`);

  /* The travel, in steps, the way a finger actually moves. One jump can be read as a fling. */
  for (const dy of [20, 60, 120, 200]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(subject.x, subject.y - dy)] });
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(220);
  const moved = await page.evaluate(STYLE);
  if (!same(moved, rest)) {
    find('P0', 'A2-SCROLL-STICKS', label,
      `a finger that began a scroll on the control left it pressed after travelling 200px: filter ${moved && moved.filter}, transform ${moved && moved.transform}, against a resting filter ${rest && rest.filter}, transform ${rest && rest.transform}. This is the case AD-1's Watch note names.`);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
  await page.waitForTimeout(200);
  const after = await page.evaluate(STYLE);
  if (!same(after, rest)) {
    find('P1', 'A2-SCROLL-STUCK-AFTER', label,
      `after the finger lifted, the control was still not at rest: filter ${after && after.filter}, transform ${after && after.transform}.`);
  }
  await ctx.close();
}

await run('motion allowed', false);
await run('reduced motion', true);
await runTouchScroll();

await browser.close().catch(() => {});
printAll();
process.exit(0);
