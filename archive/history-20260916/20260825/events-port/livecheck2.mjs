import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1900, height: 1200 } });
const errs = [];
p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
await p.goto('file:///tmp/live-fixed.html', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const fields = await p.evaluate(() => [...document.querySelectorAll('input')].map(i => i.id).filter(Boolean));
console.log('sign-in fields:', JSON.stringify(fields));
await p.fill('#in-user', 'robinalva@wisc.edu').catch(()=>{});
await p.fill('#in-pass', '654321').catch(()=>{});
await p.keyboard.press('Enter');
await p.waitForTimeout(3000);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await p.evaluate(() => { const t=document.getElementById('tour-ov'); if(t) t.remove(); });
await p.evaluate(() => { location.hash = '#/events'; });
await p.waitForTimeout(3000);
await p.evaluate(() => { const t=document.getElementById('tour-ov'); if(t) t.remove(); });
const r = await p.evaluate(() => {
  const rail = document.querySelector('.evr-rail');
  if (!rail) return { none: true, html: document.querySelector('#view') ? document.querySelector('#view').className : '?' };
  const box = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width) }; };
  const ul = rail.querySelector('ul');
  const chain = [];
  let n = rail;
  while (n && n !== document.body) {
    const cs = getComputedStyle(n);
    chain.push({ tag: n.tagName + (n.className ? '.' + String(n.className).split(' ').join('.') : ''),
                 display: cs.display, cols: cs.gridTemplateColumns, w: Math.round(n.getBoundingClientRect().width) });
    n = n.parentElement;
  }
  return { rail: box(rail), h2: box(rail.querySelector('h2')), ul: box(ul),
           ulCols: getComputedStyle(ul).gridTemplateColumns, chain };
});
console.log(JSON.stringify(r, null, 1));
console.log('ERRORS', JSON.stringify(errs.slice(0,3)));
await p.screenshot({ path: '/tmp/s9/live-fixed.png' });
await b.close();
