import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
await p.goto('file:///tmp/rig/rig.html');
await p.evaluate(() => { window.__ROLE__='super'; window.__MOUNT__('list'); });
await p.waitForTimeout(700);
const r = await p.evaluate(() => {
  const rail = document.querySelector('.evr-rail');
  if (!rail) return 'no rail';
  const h2 = rail.querySelector('h2'), ul = rail.querySelector('ul');
  const box = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width), y: Math.round(b.top), h: Math.round(b.height) }; };
  const cs = getComputedStyle(rail), cu = getComputedStyle(ul);
  return {
    rail: box(rail), h2: box(h2), ul: box(ul),
    railDisplay: cs.display, ulDisplay: cu.display, ulCols: cu.gridTemplateColumns,
    li: [...ul.children].map(box)
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
