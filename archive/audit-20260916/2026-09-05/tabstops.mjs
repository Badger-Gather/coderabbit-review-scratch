/* TAB-STOP PROBE — reproduces M-14's disputed figure.
   Follows gates/render.mjs idioms: resolved chromium, file:// on the folded preview,
   its sign-in, its #spot-skip dismissal, 1280px, stdout is the result.
   Prints three counts per screen:
     painted  — focusable, visible, NOT inside a closed <details>
     lifted   — same rule with the closed-<details> exclusion lifted (the MEASURE-batch6 definition)
     opened   — every <details> under #view actually forced open, then the painted rule re-run   */
import { chromium } from 'playwright';
const PREVIEW = process.env.PROBE_PREVIEW;
const CH = process.env.BSI_CHROMIUM || undefined;
const REV = process.env.PROBE_REV || '?';
const SCREENS = (process.env.PROBE_SCREENS || '#/admin/links,#/admin/people,#/admin/notice,#/admin/contacts,#/module/skills-guide').split(',');

const COUNTER = `(mode) => {
  const view = document.getElementById('view');
  if (!view) return null;
  const SEL = 'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=""],[contenteditable="true"]';
  /* A <summary> is reachable even when its own <details> is closed — that is the control that
     opens it. So judge a summary by its ANCESTOR details only; judge everything else by the
     nearest details including its own. */
  const inClosed = (el) => {
    let d = el.tagName === 'SUMMARY'
      ? (el.parentElement && el.parentElement.parentElement ? el.parentElement.parentElement.closest('details') : null)
      : el.closest('details');
    while (d) { if (!d.open) return true; d = d.parentElement && d.parentElement.closest('details'); }
    return false;
  };
  const out = []; const radios = new Set();
  for (const el of view.querySelectorAll(SEL)) {
    if (el.disabled) continue;
    const ti = el.getAttribute('tabindex');
    if (ti !== null && Number(ti) < 0) continue;
    if (el.closest('[inert]')) continue;
    const closed = inClosed(el);
    if (mode === 'painted' && closed) continue;
    if (mode === 'painted' || !closed) {
      const vis = el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true;
      const r = el.getBoundingClientRect();
      if (!vis || (r.width === 0 && r.height === 0)) continue;
    }
    if (el.tagName === 'INPUT' && el.type === 'radio' && el.name) { if (radios.has(el.name)) continue; radios.add(el.name); }
    out.push(el);
  }
  return { stops: out.length, nodes: view.querySelectorAll('*').length, details: view.querySelectorAll('details').length, closedDetails: [...view.querySelectorAll('details')].filter(d => !d.open).length };
}`;

const b = await chromium.launch({ executablePath: CH });
const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
const page = await ctx.newPage();
await page.goto('file://' + PREVIEW, { timeout: 60000 });
await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
await page.evaluate(() => { location.hash = '#/signin'; });
await page.waitForSelector('#in-user', { timeout: 15000 });
await page.fill('#in-user', 'director@wisc.edu');
await page.fill('#in-pass', '654321');
await page.click('#btn-signin');
await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
await page.click('#spot-skip').catch(() => {});
await page.waitForTimeout(400);

console.log('REV ' + REV + '  |  screen | painted | lifted | opened | nodes | details(closed)');
for (const h of SCREENS) {
  await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForFunction(x => location.hash === x, h, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(900);
  const painted = await page.evaluate(`(${COUNTER})('painted')`);
  const lifted  = await page.evaluate(`(${COUNTER})('lifted')`);
  await page.evaluate(() => { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
  await page.waitForTimeout(700);
  const opened  = await page.evaluate(`(${COUNTER})('painted')`);
  console.log(`${h}\t${painted && painted.stops}\t${lifted && lifted.stops}\t${opened && opened.stops}\t${painted && painted.nodes}\t${painted && painted.details}(${painted && painted.closedDetails})`);
}
await b.close();
