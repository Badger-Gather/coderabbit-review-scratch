import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
mkdirSync('/tmp/s9', { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1500, height: 1150 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file:///tmp/live-fixed.html', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
await p.fill('#in-user', 'robinalva@wisc.edu'); await p.fill('#in-pass', '654321');
await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.evaluate(() => { const t=document.getElementById('tour-ov'); if(t) t.remove(); location.hash='#/events'; });
await p.waitForTimeout(2500);
await p.evaluate(() => { const t=document.getElementById('tour-ov'); if(t) t.remove(); });
await p.screenshot({ path: '/tmp/s9/live-page.png' });
await p.locator('[data-key="events:act:details"]').first().click().catch(async () => {
  await p.locator('.ev-page button').filter({ hasText: 'Details' }).first().click();
});
await p.waitForTimeout(900);
const r = await p.evaluate(() => {
  const s = document.querySelector('.ev-sheet'); if (!s) return { none: true };
  const band = s.querySelector('.ev-sheet-band');
  const g = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) }; };
  const wm = band && band.querySelector('img.wm');
  return {
    band: g(band), kind: band.querySelector('.kind') ? band.querySelector('.kind').textContent : 'MISSING',
    when: !!band.querySelector('.when .d'), where: !!band.querySelector('.where'),
    wmSrc: wm ? (wm.getAttribute('src') || '').slice(0, 60) : 'NO IMG',
    wmLoaded: wm ? (wm.complete && wm.naturalWidth > 0) : false,
    action: s.querySelector('.evr-signup') ? 'signup bar' : (s.querySelector('.ev-note') ? 'note' : 'NONE'),
    actionW: s.querySelector('.evr-signup, .ev-note') ? g(s.querySelector('.evr-signup, .ev-note')).w : 0,
    bodyW: g(s.querySelector('.ev-sheet-main')).w
  };
});
console.log(JSON.stringify(r, null, 1));
console.log('ERRORS', JSON.stringify(errs.slice(0,3)));
await p.screenshot({ path: '/tmp/s9/live-sheet.png' });
await b.close();
