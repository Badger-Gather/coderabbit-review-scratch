/* Reproduce gates/ux3.mjs's 2.4.11 conditions exactly: robinalva@wisc.edu, 1280x900, and
   NO walkthrough dismissal — ux3's session() waits 2200 ms and drives on. */
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { PREVIEW, refold } from './lib.mjs';

const CHROMIUM = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
refold();
const browser = await chromium.launch({ executablePath: CHROMIUM });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
await page.goto('file://' + PREVIEW);
await page.waitForSelector('#in-user');
await page.fill('#in-user', 'robinalva@wisc.edu');
await page.fill('#in-pass', '654321');
await page.click('#btn-signin');
await page.waitForTimeout(2200);

for (const hash of ['#/home', '#/module/compliance/payroll', '#/admin/training']) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForTimeout(1200);
  const out = await page.evaluate(() => {
    const bad = [];
    const els = Array.from(document.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'))
      .filter(e => e.getBoundingClientRect().height > 0);
    for (const el of els.slice(0, 90)) {
      el.focus(); el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect();
      if (b.height === 0 || b.width === 0) continue;
      if (b.bottom < 0 || b.top > innerHeight) continue;
      const fold = el.closest('details'); if (fold && !fold.open) continue;
      const ix = Math.min(10, b.width / 3), iy = Math.min(10, b.height / 3);
      const pts = [[b.left + b.width / 2, b.top + b.height / 2], [b.left + ix, b.top + iy], [b.right - ix, b.bottom - iy]];
      const seen = pts.some(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t) || t.contains(el)); });
      if (seen) continue;
      const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      bad.push({ what: (el.innerText || el.id || el.tagName).trim().slice(0, 24),
        rect: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)],
        by: t ? t.tagName + '.' + ((typeof t.className === 'string' ? t.className : '') || '') + '#' + (t.id || '') : '(nothing)' });
    }
    const ov = document.getElementById('spot-ov');
    return { bad, tour: !!(ov && !ov.classList.contains('hide')), dataTour: document.body.hasAttribute('data-tour') };
  });
  console.log(hash, 'tour up =', out.tour, 'data-tour =', out.dataTour, 'covered =', out.bad.length);
  for (const b of out.bad.slice(0, 4)) console.log('   ', JSON.stringify(b));
}
await browser.close();
