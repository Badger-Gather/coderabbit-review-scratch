import { chromium } from 'playwright';
const url = 'file://' + process.cwd() + '/EVENTS-WIZARD-PREVIEW.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const problems = [];
const EXC_11 = ['dow','mon'];                 // the date block, named exception
const EXC_125 = ['n','dn','ev-blk','ev-more'];// dense grid furniture
for (const w of [320, 390, 768, 1280]) {
  for (const role of ['member','director','super']) {
    for (const screen of ['Events list','Month','Admin — All Events','Weekly meetings']) {
      const p = await b.newPage({ viewport: { width: w, height: 1200 } });
      p.on('pageerror', e => problems.push(`JS ${w}/${role}/${screen}: ${e.message}`));
      await p.goto(url); await p.waitForTimeout(250);
      await p.click(`[data-role="${role}"]`);
      await p.click(`#pv-screens >> text=${screen}`);
      await p.waitForTimeout(250);
      const r = await p.evaluate(({EXC_11, EXC_125}) => {
        const out = { small: [], tiny: [], overflow: false, dupIds: [] };
        document.querySelectorAll('#ev-root *').forEach(el => {
          if (!el.textContent.trim() || el.children.length) return;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          const cls = (el.className||'').toString();
          if (fs < 14) {
            /* the granted exceptions may be claimed by the element OR by its
               nearest classed ancestor — a <span> inside a month block is the
               block's ink, not a new exception. */
            const own = cls.split(' ');
            const par = ((el.parentElement && el.parentElement.className)||'').toString().split(' ');
            const ok = (fs === 11 && EXC_11.some(c=>own.includes(c)||par.includes(c)))
                    || (fs <= 12.5 && fs >= 12.4 && EXC_125.some(c=>own.includes(c)||par.includes(c)));
            if (!ok) out.small.push(cls+'|'+Math.round(fs*10)/10+'|'+el.textContent.trim().slice(0,20));
          }
        });
        document.querySelectorAll('#ev-root button, #ev-root a.btn, #ev-root input, #ev-root select').forEach(el => {
          const rect = el.getBoundingClientRect(); if (rect.width < 1) return;
          let hh = rect.height;
          const a = getComputedStyle(el, '::after');
          if (a.content !== 'none' && a.position === 'absolute') hh -= (parseFloat(a.top)||0) + (parseFloat(a.bottom)||0);
          if (hh < 43.5) out.tiny.push((el.textContent.trim()||el.getAttribute('aria-label')||'?').slice(0,20)+'|'+Math.round(hh));
        });
        out.overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const seen = {}; document.querySelectorAll('[id]').forEach(e => seen[e.id]=(seen[e.id]||0)+1);
        out.dupIds = Object.keys(seen).filter(k=>seen[k]>1);
        return out;
      }, {EXC_11, EXC_125});
      const tag = `${w}/${role}/${screen}`;
      if (r.small.length)   problems.push(`UNDER14 ${tag}: ${[...new Set(r.small)].join(' ; ')}`);
      if (r.tiny.length)    problems.push(`TARGET ${tag}: ${[...new Set(r.tiny)].join(' ; ')}`);
      if (r.overflow)       problems.push(`HSCROLL ${tag}`);
      if (r.dupIds.length)  problems.push(`DUPID ${tag}: ${r.dupIds.join(',')}`);
      await p.close();
    }
  }
}
// contrast: the date block on all seven hues
{
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto(url); await p.waitForTimeout(300);
const c = await p.evaluate(() => {
  function lum(rgb){const [r,g,bl]=rgb.match(/\d+/g).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*bl;}
  const out = [];
  document.querySelectorAll('.evr-card').forEach(card => {
    const d = card.querySelector('.ev-date .dnum');
    const bgEl = card.querySelector('.ev-date');
    const l1 = lum(getComputedStyle(d).color), l2 = lum(getComputedStyle(bgEl).backgroundColor);
    const ratio = (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
    out.push({ own: [...card.classList].find(c=>c.startsWith('own-')), r: Math.round(ratio*100)/100 });
  });
  return out;
});
console.log('DATEBLOCK_CONTRAST', JSON.stringify(c));
c.forEach(x => { if (x.r < 4.5) problems.push(`CONTRAST ${x.own}: ${x.r}`); });
await p.close();
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'ALL CLEAN');
await b.close();
