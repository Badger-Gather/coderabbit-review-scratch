import { chromium } from 'playwright';
const url = 'file://' + process.cwd() + '/EVENTS-WIZARD-PREVIEW.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const problems = [];
const EXC_11 = ['dow','mon'], EXC_125 = ['n','dn','ev-blk','ev-more'];

async function audit(p, tag) {
  const r = await p.evaluate(({EXC_11, EXC_125}) => {
    const out = { small: [], tiny: [], dup: [], overflow: false };
    const root = document.querySelector('#ev-dialog[open]') || document.querySelector('#ev-root');
    root.querySelectorAll('*').forEach(el => {
      if (!el.textContent.trim() || el.children.length || el.hidden) return;
      if (el.closest('[hidden]')) return;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      const own = (el.className||'').toString().split(' ');
      const par = ((el.parentElement&&el.parentElement.className)||'').toString().split(' ');
      if (fs < 14) {
        const ok = (fs === 11 && EXC_11.some(c=>own.includes(c)||par.includes(c)))
                || (fs <= 12.5 && fs >= 12.4 && EXC_125.some(c=>own.includes(c)||par.includes(c)));
        if (!ok) out.small.push(own.join('.')+'|'+fs+'|'+el.textContent.trim().slice(0,22));
      }
    });
    root.querySelectorAll('button, a.btn, input, select, textarea, summary').forEach(el => {
      const rect = el.getBoundingClientRect(); if (rect.width < 1 || rect.height < 1) return;
      let hh = rect.height;
      const a = getComputedStyle(el, '::after');
      if (a.content !== 'none' && a.position === 'absolute') hh -= (parseFloat(a.top)||0) + (parseFloat(a.bottom)||0);
      if (hh < 43.5) out.tiny.push((el.textContent.trim()||el.getAttribute('aria-label')||'?').slice(0,22)+'|'+Math.round(hh));
    });
    /* OVERLAPPING TARGETS — SIBLINGS ONLY. Comparing every pair in the tree
       flags content scrolled under a sticky footer, which is not a collision.
       A real one is two controls in the same row stealing each other's taps. */
    const groups = new Map();
    [...root.querySelectorAll('button, a.btn')].forEach(e => {
      const r = e.getBoundingClientRect(); if (r.width < 1) return;
      const k = e.parentElement;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ e, r });
    });
    groups.forEach(list => {
      for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++) {
        const A=list[i].r, B=list[j].r;
        const ox = Math.min(A.right,B.right)-Math.max(A.left,B.left);
        const oy = Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top);
        if (ox>4 && oy>4) out.dup.push(
          (list[i].e.textContent.trim()||list[i].e.getAttribute('aria-label')||'?').slice(0,16) + ' ~ ' +
          (list[j].e.textContent.trim()||list[j].e.getAttribute('aria-label')||'?').slice(0,16) +
          ' [' + Math.round(ox)+'x'+Math.round(oy) + ']');
      }
    });
    out.overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    return out;
  }, {EXC_11, EXC_125});
  if (r.small.length) problems.push(`UNDER14 ${tag}: ${[...new Set(r.small)].join(' ; ')}`);
  if (r.tiny.length)  problems.push(`TARGET ${tag}: ${[...new Set(r.tiny)].join(' ; ')}`);
  if (r.dup.length)   problems.push(`OVERLAP ${tag}: ${r.dup.join(',')}`);
  if (r.overflow)     problems.push(`HSCROLL ${tag}`);
}

for (const w of [320, 390, 768, 1280]) {
  // the wizard, every step
  const p = await b.newPage({ viewport: { width: w, height: 1000 } });
  p.on('pageerror', e => problems.push(`JS ${w}: ${e.message}`));
  await p.goto(url); await p.waitForTimeout(300);
  await p.click('#pv-screens >> text=Wizard — new'); await p.waitForTimeout(250);
  await audit(p, `${w}/wiz1`);
  await p.click('.ev-dlg-bd .ev-choice');
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(120);
  await p.fill('#ev-w-name','Pumpkin Painting'); await p.fill('#ev-w-loc','Union South');
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(120);
  await audit(p, `${w}/wiz3-when`);
  await p.fill('#ev-w-date','2026-10-21'); await p.fill('#ev-w-start','17:30'); await p.fill('#ev-w-end','19:30');
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(120);
  await audit(p, `${w}/wiz4-signup`);
  await p.fill('#ev-w-url','https://example.invalid/x');
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(120);
  await p.fill('#ev-w-contact','A. Director');
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(120);
  await p.click('.wiz-adv summary'); await p.waitForTimeout(200);
  await audit(p, `${w}/wiz6-details`);
  await p.click('.ev-dlg-ft .btn-primary'); await p.waitForTimeout(250);
  await audit(p, `${w}/wiz7-review`);
  await p.close();

  // the event sheet, both roles
  for (const role of ['member','director']) {
    const q = await b.newPage({ viewport: { width: w, height: 1000 } });
    q.on('pageerror', e => problems.push(`JS ${w}/${role}: ${e.message}`));
    await q.goto(url); await q.waitForTimeout(250);
    await q.click(`[data-role="${role}"]`); await q.waitForTimeout(150);
    await q.click('.evr-card .btn-secondary'); await q.waitForTimeout(250);
    if (role === 'director') { await q.click('.ev-admin summary'); await q.waitForTimeout(200); }
    await audit(q, `${w}/sheet-${role}`);
    await q.close();
  }

  // the month, both layouts, and weekends off
  {
    const m = await b.newPage({ viewport: { width: w, height: 1000 } });
    m.on('pageerror', e => problems.push(`JS ${w}/month: ${e.message}`));
    await m.goto(url); await m.waitForTimeout(250);
    await m.click('#pv-screens >> text=Month'); await m.waitForTimeout(300);
    await audit(m, `${w}/month-cal`);
    await m.click('.ev-layers .chip >> text=Weekends'); await m.waitForTimeout(200);
    await audit(m, `${w}/month-cal-wkend`);
    await m.click('.ev-layers .ev-seg >> text=Agenda'); await m.waitForTimeout(300);
    await audit(m, `${w}/month-agenda`);
    await m.close();
  }

  // the weekly meetings view, both roles
  for (const role of ['member','director']) {
    const k = await b.newPage({ viewport: { width: w, height: 1000 } });
    k.on('pageerror', e => problems.push(`JS ${w}/weekly-${role}: ${e.message}`));
    await k.goto(url); await k.waitForTimeout(250);
    await k.click(`[data-role="${role}"]`); await k.waitForTimeout(150);
    await k.click('#pv-screens >> text=Weekly meetings'); await k.waitForTimeout(300);
    await audit(k, `${w}/weekly-${role}`);
    await k.close();
  }
}
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'ALL CLEAN');
await b.close();
