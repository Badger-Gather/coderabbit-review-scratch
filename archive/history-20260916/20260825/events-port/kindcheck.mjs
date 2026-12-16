import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1500, height: 1150 } });
await p.goto('file:///tmp/live-fixed.html', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
await p.fill('#in-user','robinalva@wisc.edu'); await p.fill('#in-pass','654321');
await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.evaluate(()=>{const t=document.getElementById('tour-ov');if(t)t.remove();location.hash='#/events';});
await p.waitForTimeout(2500);
await p.evaluate(()=>{const t=document.getElementById('tour-ov');if(t)t.remove();});
await p.locator('[data-key="events:act:details"]').first().click();
await p.waitForTimeout(800);
const r = await p.evaluate(() => {
  const k = document.querySelector('.ev-sheet-band .kind');
  if (!k) return 'no .kind element';
  const cs = getComputedStyle(k), b = k.getBoundingClientRect();
  const win = [];
  for (const sh of document.styleSheets) {
    let rl; try { rl = sh.cssRules; } catch(e){ continue; }
    const walk = l => { for (const r of l) {
      if (r.media) { walk(r.cssRules); continue; }
      if (!r.selectorText) continue;
      let m=false; try{ m=k.matches(r.selectorText); }catch(e){}
      if (m && (r.style.display||r.style.opacity||r.style.color||r.style.fontSize||r.style.position))
        win.push(r.selectorText + ' {' + r.style.cssText.slice(0,90) + '}');
    } };
    walk(rl);
  }
  return { text: k.textContent, display: cs.display, opacity: cs.opacity, color: cs.color,
           fontSize: cs.fontSize, position: cs.position, rect: {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)},
           matched: win };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
