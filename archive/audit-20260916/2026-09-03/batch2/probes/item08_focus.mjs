/* ITEM 8 — A11Y-005 / WCAG 2.4.11 Focus Not Obscured.
   gates/ux3.mjs reports "focused control is fully covered" for the wordmark and the Home
   link on three addresses. This asks the same question the gate asks — focus it, scroll it
   into view the way a browser does on Tab, then look at what is actually painted at three
   points inside its box — and NAMES what is on top, which the gate does not. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

const TITLE = 'item 8 — focus obscured by the sticky header (A11Y-005)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

const PROBE = `(() => {
  const out = [];
  const els = Array.from(document.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'))
    .filter(e => e.getBoundingClientRect().height > 0);
  for (const el of els.slice(0, 90)) {
    el.focus();
    el.scrollIntoView({ block: 'center' });
    const b = el.getBoundingClientRect();
    if (b.height === 0 || b.width === 0) continue;
    if (b.bottom < 0 || b.top > innerHeight) continue;
    const fold = el.closest('details');
    if (fold && !fold.open) continue;
    const ix = Math.min(10, b.width / 3), iy = Math.min(10, b.height / 3);
    const pts = [[b.left + b.width / 2, b.top + b.height / 2], [b.left + ix, b.top + iy], [b.right - ix, b.bottom - iy]];
    const seen = pts.some(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t) || t.contains(el)); });
    if (seen) continue;
    const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    /* Off the side of the window is not "obscured": elementFromPoint answers about the
       viewport, so a control scrolled out horizontally reports nothing on top of it. That is
       a different failure with a different check (ux3's own navigation sweep). */
    const offside = b.left > innerWidth || b.right < 0;
    out.push({
      what: (el.innerText || el.id || el.tagName).trim().slice(0, 24),
      cls: (typeof el.className === 'string' ? el.className : '') || el.tagName,
      inHeader: !!el.closest('header.site-header'),
      top: Math.round(b.top), left: Math.round(b.left), offside: offside,
      coveredBy: t ? (t.tagName + '.' + ((typeof t.className === 'string' ? t.className : '') || '') + '#' + (t.id || '')) : '(nothing)',
      coveredByPos: t ? getComputedStyle(t).position : '',
      margin: getComputedStyle(el).scrollMarginTop
    });
  }
  return out;
})()`;

refold();
const { browser, page } = await open();
await signIn(page);

let total = 0;
for (const hash of ['#/home', '#/module/compliance/payroll', '#/admin/training']) {
  await goto(page, hash);
  await page.waitForTimeout(400);
  const all = await page.evaluate(PROBE);
  const bad = all.filter(x => !x.offside);
  total += bad.length;
  note(`${hash} — ${all.length} control(s) failed the point test, ${bad.length} of them with something actually on top`);
  for (const b of all.slice(0, 6)) {
    note(`   ${JSON.stringify(b.what)} [.${b.cls}] header=${b.inHeader} at left=${b.left} top=${b.top} offside=${b.offside} scroll-margin-top=${b.margin} covered by ${b.coveredBy} (position:${b.coveredByPos})`);
  }
  ok(`${hash}: nothing is covered by the sticky chrome when it takes focus`, bad.length === 0,
    bad.map(b => JSON.stringify(b.what) + ' under ' + b.coveredBy).join(' · '));
}
note(`total across the three addresses: ${total}`);

await browser.close();
