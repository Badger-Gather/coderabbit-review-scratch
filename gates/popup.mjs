/* POP-UP GATE — the edit pop-up arrives from its opener and can be thrown away.
   =============================================================================
   Written 12 September 2026 as Stage 3 of the apple-design port (AD-3). apple-design §2, §3,
   §5, §6, §7 and §9. The quick-slider half of Stage 3 is STRUCK on Nicholas's ruling the same
   day — both switches on this site are two-state controls with no pointer handlers — so the
   pop-up is the only adoption site those sections have, and it carries all of them.

   IT DRIVES THE REAL FACTORY. The dialog under test is built by BSI.components.dialog() on the
   running page and opened from a real element, so what is measured is the code every C.dialog
   call site runs, not a fixture that resembles it.

   REAL INPUT, for the reason gates/press.mjs already paid for: a synthesised PointerEvent does
   not produce a pointer capture, does not generate the coalesced moves a velocity tracker reads,
   and would let this gate pass against handlers that never ran. Every drag below goes through
   page.mouse.

   SEVEN ASSERTIONS:

     P1  transform-origin lands on the control that opened the panel, inside the panel's own box
     P2  dragging the header down moves the panel 1:1
     P3  dragging up resists — §9's rubber-band, because dismissal is downward and up has
         nowhere to go
     P4  a fast flick down dismisses, and the close path runs: the panel closes and focus returns
         to the opener
     P5  a small slow drag returns the panel to rest and leaves it open
     P6  at rest the panel carries NO transform. This is the hazard assertion, not a tidiness
         one: a transform makes an element the containing block for every position:fixed
         DESCENDANT, and components.css:495 records that `.ap-drop` is fixed and parented to the
         <dialog> on purpose. A default `translateY(0)` would have re-anchored that picker to the
         panel instead of the viewport, at rest, on every admin dialog.
     P7  under prefers-reduced-motion: reduce the drag still tracks and the release snaps

   Findings print to stdout and the process exits 0. THE STDOUT IS THE RESULT.
*/
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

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
  if (findings.length) { for (const f of findings) console.log(`${f.sev} ${f.code}  ${f.where}\n      ${f.what}`); console.log(''); }
  const p0 = findings.filter(f => f.sev === 'P0').length;
  const p1 = findings.filter(f => f.sev === 'P1').length;
  console.log(findings.length ? `${findings.length} findings (${p0} P0, ${p1} P1)` : 'no findings');
}
process.on('exit', printAll);
process.on('uncaughtException', e => { find('P0', 'GATE-CRASH', 'gates/popup.mjs', 'the gate threw: ' + (e && e.message)); printAll(); process.exit(0); });
process.on('unhandledRejection', e => { find('P0', 'GATE-CRASH', 'gates/popup.mjs', 'unhandled rejection: ' + (e && e.message ? e.message : String(e))); printAll(); process.exit(0); });

if (!process.env.BSI_POPUP_NO_FOLD) {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (!existsSync(PREVIEW)) { find('P0', 'NO-PREVIEW', PREVIEW, 'the preview is absent and folding it failed: ' + String(e.message).slice(0, 180)); printAll(); process.exit(0); }
    find('P1', 'STALE-PREVIEW', PREVIEW, 'the preview could not be refolded: ' + String(e.message).slice(0, 180));
  }
}
const FILE = 'file://' + PREVIEW;

let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch (e) {
  try { browser = await chromium.launch(); }
  catch (e2) { find('P0', 'NO-BROWSER', 'playwright', 'chromium would not launch: ' + String(e2.message).slice(0, 180)); printAll(); process.exit(0); }
}

/* Build a dialog with the REAL factory and open it from a real element. */
const OPEN = () => {
  const C = window.BSI && window.BSI.components;
  if (!C || !C.dialog) return { no: 'BSI.components.dialog is not published' };
  let btn = document.getElementById('popup-opener');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'popup-opener'; btn.type = 'button'; btn.textContent = 'Edit';
    btn.style.cssText = 'position:fixed;left:48px;top:160px;z-index:5;width:44px;height:44px';
    document.body.appendChild(btn);
  }
  const dlg = C.dialog({ title: 'Gesture probe', body: document.createTextNode('probe body') });
  window.__probe = dlg;
  dlg.open(btn);
  const el = dlg.el;
  const box = el.getBoundingClientRect();
  const ob = btn.getBoundingClientRect();
  const head = el.querySelector('.dlg-head');
  const hb = head ? head.getBoundingClientRect() : null;
  return {
    box: { x: box.x, y: box.y, w: box.width, h: box.height },
    opener: { cx: ob.left + ob.width / 2, cy: ob.top + ob.height / 2 },
    head: hb ? { cx: hb.left + hb.width / 2, cy: hb.top + hb.height / 2 } : null,
    origin: getComputedStyle(el).transformOrigin,
    touchAction: head ? getComputedStyle(head).touchAction : null,
  };
};
const STATE = () => {
  const dlg = window.__probe; if (!dlg) return null;
  const el = dlg.el; const cs = getComputedStyle(el);
  let ty = 0;
  const m = /matrix\(([^)]+)\)/.exec(cs.transform || '');
  if (m) ty = parseFloat(m[1].split(',')[5]);
  return { open: !!el.open, transform: cs.transform, ty,
           dragging: el.classList.contains('dlg-drag'),
           focus: document.activeElement ? document.activeElement.id || document.activeElement.className : null };
};

async function run(label, reduced) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', ADMIN); await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }

  const o = await page.evaluate(OPEN);
  if (!o || o.no) { find('P0', 'NO-FACTORY', label, o && o.no ? o.no : 'the dialog factory could not be driven'); await ctx.close(); return; }
  await page.waitForTimeout(400);            /* let the materialise finish and drop dlg-in */
  verdict(`[${label}] panel ${Math.round(o.box.w)}x${Math.round(o.box.h)} · transform-origin ${o.origin} · header touch-action ${o.touchAction}`);

  /* P1 — the origin points at the opener. transformOrigin computes to px inside the box. */
  /* THE ORIGIN IS CLAMPED TO -25%..125% ON PURPOSE, and the first version of this assertion did
     not know that and reported the clamp as a defect. A pencil at the top-left of the viewport
     with a centred panel resolves to about -40% horizontally and -139% vertically; growing from
     a point that far outside the box reads as a slide across the screen rather than as the panel
     appearing from the control. So what is asserted is the clamped value, and — the part that
     actually matters — that the origin still points in the DIRECTION of the opener. */
  const parts = String(o.origin).split(' ').map(parseFloat);
  if (parts.length >= 2 && !isNaN(parts[0])) {
    const rawX = (o.opener.cx - o.box.x) / o.box.w * 100;
    const rawY = (o.opener.cy - o.box.y) / o.box.h * 100;
    const cl = n => (n < -25 ? -25 : (n > 125 ? 125 : n));
    const wantX = cl(rawX) / 100 * o.box.w, wantY = cl(rawY) / 100 * o.box.h;
    const dx = Math.abs(parts[0] - wantX), dy = Math.abs(parts[1] - wantY);
    if (dx > Math.max(8, o.box.w * 0.03) || dy > Math.max(8, o.box.h * 0.03)) find('P0', 'P1-ORIGIN', label,
      `transform-origin is ${Math.round(parts[0])},${Math.round(parts[1])} but the opener at ${rawX.toFixed(0)}%,${rawY.toFixed(0)}% clamps to ${Math.round(wantX)},${Math.round(wantY)} — the panel does not grow from the control that opened it.`);
    else if (Math.sign(parts[0] - o.box.w / 2) !== Math.sign(rawX - 50) && Math.abs(rawX - 50) > 5)
      find('P0', 'P1-ORIGIN-DIRECTION', label,
        `the origin is on the wrong side of the panel: opener at ${rawX.toFixed(0)}% but origin at ${(parts[0] / o.box.w * 100).toFixed(0)}%.`);
    else verdict(`[P1] opener at ${rawX.toFixed(0)}%,${rawY.toFixed(0)}% clamps to origin ${Math.round(parts[0])},${Math.round(parts[1])}px`);
  } else find('P1', 'P1-ORIGIN-UNREADABLE', label, 'transform-origin did not parse: ' + o.origin);

  /* P6 — at rest, no transform at all. */
  const rest = await page.evaluate(STATE);
  if (rest && rest.transform && rest.transform !== 'none') find('P0', 'P6-TRANSFORM-AT-REST', label,
    `the panel carries ${rest.transform} at rest. A transform makes it the containing block for every position:fixed descendant, and components.css:495 parents .ap-drop into this dialog on purpose.`);
  else verdict(`[P6] at rest the panel's transform is ${rest && rest.transform}`);

  if (!o.head) { find('P0', 'NO-HEAD', label, 'the panel has no .dlg-head to drag.'); await ctx.close(); return; }

  /* P2 AND P5 — a drag that is SLOW, and SHORT relative to this panel.
     The first version moved 60px in six 30ms steps: that is about 330 px/s, over the 250 px/s
     threshold at which the plan says the SIGN of the velocity decides, so it dismissed on a
     deliberate flick and the test called it a bug. It was also 43% of a 140px probe panel, past
     the 40% resting-point threshold, so it would have dismissed at any speed. Both numbers are
     now taken from the panel rather than assumed: a sixth of its height, moved over most of a
     second. */
  const small = Math.max(18, Math.round(o.box.h * 0.16));
  await page.mouse.move(o.head.cx, o.head.cy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(o.head.cx, o.head.cy + (small * i) / 8); await page.waitForTimeout(90); }
  const down = await page.evaluate(STATE);
  if (!down || Math.abs(down.ty - small) > Math.max(6, small * 0.12)) find('P0', 'P2-NOT-1-TO-1', label,
    `after dragging the header ${small}px down the panel moved ${down ? down.ty.toFixed(1) : 'null'}px. §2 asks for 1:1 tracking.`);
  else verdict(`[P2] ${small}px of slow drag moved the panel ${down.ty.toFixed(1)}px`);

  await page.mouse.up();
  await page.waitForTimeout(900);
  const back = await page.evaluate(STATE);
  if (!back || !back.open) find('P0', 'P5-DISMISSED-EARLY', label, `a slow ${small}px drag dismissed a ${Math.round(o.box.h)}px panel. Below 250 px/s the projected resting point decides, and that is under the 40% threshold.`);
  else if (Math.abs(back.ty) > 1.5) find('P0', 'P5-NOT-AT-REST', label, `after release the panel sits at ${back.ty.toFixed(1)}px rather than back at rest.`);
  else if (back.dragging) find('P1', 'P5-CLASS-STUCK', label, 'the panel still carries dlg-drag after settling, so its transform — and the containing block it creates — never went away.');
  else verdict(`[P5] a slow ${small}px drag returned to ${back.ty.toFixed(1)}px and the panel is still open`);

  /* P3 — upward resists. Re-opened first: if anything above closed the panel, every drag after
     it would measure a closed dialog and report 0px as a pass. cal_popup's first run showed
     exactly that cascade. */
  const stillOpen = await page.evaluate(() => { const d = window.__probe; return !!(d && d.el.open); });
  if (!stillOpen) { await page.evaluate(OPEN); await page.waitForTimeout(350); }
  await page.mouse.move(o.head.cx, o.head.cy);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(o.head.cx, o.head.cy - i * 10); await page.waitForTimeout(25); }
  const up = await page.evaluate(STATE);
  if (!up) find('P1', 'P3-UNREADABLE', label, 'the panel state could not be read during the upward drag.');
  else if (up.ty <= -55) find('P0', 'P3-NO-RUBBERBAND', label,
    `dragging 60px UP moved the panel ${up.ty.toFixed(1)}px, which is 1:1. Up is not a direction that does anything, so §9 asks it to resist.`);
  else verdict(`[P3] 60px of upward drag moved the panel only ${up.ty.toFixed(1)}px`);
  await page.mouse.up();
  await page.waitForTimeout(600);

  /* P4 — a fast flick down dismisses and the close path runs. Re-opened for the same reason. */
  const open4 = await page.evaluate(() => { const d = window.__probe; return !!(d && d.el.open); });
  if (!open4) { await page.evaluate(OPEN); await page.waitForTimeout(350); }
  await page.mouse.move(o.head.cx, o.head.cy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(o.head.cx, o.head.cy + i * 40); }
  await page.mouse.up();
  await page.waitForTimeout(900);
  const gone = await page.evaluate(STATE);
  if (!gone || gone.open) find('P0', 'P4-NOT-DISMISSED', label, 'a fast flick down left the panel open. Above 250 px/s the sign of the velocity decides.');
  else {
    const focus = await page.evaluate(() => document.activeElement && document.activeElement.id);
    if (focus !== 'popup-opener') find('P0', 'P4-FOCUS-LOST', label,
      `the panel was dismissed but focus went to "${focus}" rather than back to the control that opened it. A dismissal must run the same close path as the close button.`);
    else verdict(`[P4] a flick dismissed the panel and focus returned to the opener`);
  }

  /* P8 — THE VELOCITY BRANCH, ISOLATED. §5's whole point is that a deliberate flick means what
     it says whatever distance it covered, so a SHORT fast throw must dismiss even though it
     never travels far enough for the resting-point rule to fire.

     It exists because cal_popup proved P4 could not see the difference: P4's flick travels 320px
     past a 140px panel, which is over the 40% threshold, so it dismissed on POSITION and putting
     the velocity threshold out of reach changed nothing. A case that passes whatever the code
     does is not testing the code. This one moves a quarter of the panel's height in 32ms — about
     a thousand px/s — which only the velocity rule can act on. */
  const open8 = await page.evaluate(() => { const d = window.__probe; return !!(d && d.el.open); });
  if (!open8) { await page.evaluate(OPEN); await page.waitForTimeout(350); }
  const flick = Math.max(16, Math.round(o.box.h * 0.25));
  await page.mouse.move(o.head.cx, o.head.cy);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) { await page.mouse.move(o.head.cx, o.head.cy + (flick * i) / 4); await page.waitForTimeout(8); }
  await page.mouse.up();
  await page.waitForTimeout(900);
  const flicked = await page.evaluate(STATE);
  if (!flicked || flicked.open) find('P0', 'P8-SLOW-FLICK-IGNORED', label,
    `a fast ${flick}px throw did not dismiss a ${Math.round(o.box.h)}px panel. It never reaches the 40% resting-point threshold, so only the velocity rule can act on it — above 250 px/s the SIGN of the velocity is supposed to decide.`);
  else verdict(`[P8] a fast ${flick}px throw — under the ${Math.round(o.box.h * 0.4)}px position threshold — dismissed on velocity alone`);

  /* P9 — THE MOMENTUM PROJECTION, ISOLATED, and it took two attempts to find a case that can
     see it. §6 asks that the resting point be chosen from where momentum would have carried the
     panel, not from where the finger stopped.

     P8 cannot prove it: at about a thousand px/s the velocity SIGN rule fires first, and even
     with that threshold put out of reach the projection carries the same flick 499px, so both
     rules agree and breaking either changes nothing observable. cal_popup showed that as case 3
     MISSED, twice — a distinction without a difference is not a test.

     This drag sits in the band where only the projection can decide: about 150 px/s, under the
     250 px/s sign threshold, travelling a quarter of the panel — short of the 40% resting-point
     line on its own, past it once momentum is added. Remove the projection and it stays open. */
  const open9 = await page.evaluate(() => { const d = window.__probe; return !!(d && d.el.open); });
  if (!open9) { await page.evaluate(OPEN); await page.waitForTimeout(350); }
  const glide = Math.max(16, Math.round(o.box.h * 0.25));
  await page.mouse.move(o.head.cx, o.head.cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(o.head.cx, o.head.cy + (glide * i) / 12); await page.waitForTimeout(20); }
  await page.mouse.up();
  await page.waitForTimeout(900);
  const glided = await page.evaluate(STATE);
  if (!glided || glided.open) find('P0', 'P9-NO-PROJECTION', label,
    `a ${glide}px drag at roughly 150 px/s did not dismiss a ${Math.round(o.box.h)}px panel. It stops short of the ${Math.round(o.box.h * 0.4)}px resting-point line on its own and is under the 250 px/s sign threshold, so only the momentum projection can carry it past — §6 asks the resting point to be chosen from where momentum would have taken it, not from where the finger stopped.`);
  else verdict(`[P9] a ${glide}px glide under both thresholds dismissed once momentum was projected`);

  /* P7 — reduced motion: the drag still tracks. */
  if (reduced) {
    const again = await page.evaluate(OPEN);
    await page.waitForTimeout(250);
    if (again && again.head) {
      await page.mouse.move(again.head.cx, again.head.cy);
      await page.mouse.down();
      for (let i = 1; i <= 5; i++) { await page.mouse.move(again.head.cx, again.head.cy + i * 10); await page.waitForTimeout(25); }
      const rd = await page.evaluate(STATE);
      if (!rd || Math.abs(rd.ty - 50) > 10) find('P0', 'P7-NO-DRAG-UNDER-REDUCE', label,
        `under prefers-reduced-motion the drag moved the panel ${rd ? rd.ty.toFixed(1) : 'null'}px instead of 50. A finger moving a panel is direct manipulation, not motion the interface started, and removing it takes the gesture away rather than the animation.`);
      else verdict(`[P7] under reduced motion the drag still tracks — ${rd.ty.toFixed(1)}px`);
      await page.mouse.up();
      await page.waitForTimeout(300);
      const snap = await page.evaluate(STATE);
      if (snap && snap.open && Math.abs(snap.ty) > 1.5) find('P1', 'P7-NOT-SNAPPED', label,
        `under reduced motion the release left the panel at ${snap.ty.toFixed(1)}px after 300ms; it should snap rather than spring.`);
    }
  }

  await ctx.close();
}

await run('motion allowed', false);
/* BSI_POPUP_ONE runs the first pass only. gates/cal_popup.mjs sets it: five full runs of both
   passes would be most of twenty minutes and would be SIGKILLed at the browser ceiling, and the
   reduced-motion pass re-proves the same handlers with one extra assertion. */
if (!process.env.BSI_POPUP_ONE) await run('reduced motion', true);

await browser.close().catch(() => {});
printAll();
process.exit(0);
