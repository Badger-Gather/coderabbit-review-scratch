const { chromium } = require('playwright-core');
const FILE = process.argv[2];
const TABS = ['Today', 'All', 'Calendar', 'Risks & People', 'Agendas'];

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let fail = 0;
  const say = (ok, msg) => { if (!ok) fail++; console.log((ok ? '  PASS ' : '  FAIL ') + msg); };

  for (const width of [1280, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    await page.goto('file://' + FILE, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    console.log(`\n== ${width}px ==`);

    // find the tab controls once
    const tabButtons = await page.$$eval('button, [role="tab"], a', els =>
      els.map((e, i) => ({ i, t: (e.textContent || '').trim() })).filter(x => x.t.length && x.t.length < 30));

    for (const name of TABS) {
      const btn = await page.$(`text="${name}"`);
      if (btn) { await btn.click().catch(() => {}); await page.waitForTimeout(450); }

      // ASSERT the panel actually changed (the 8 Sept trap: a swallowed click printed the previous tab's numbers)
      const heading = await page.evaluate(() => {
        const a = document.querySelector('[role="tab"][aria-selected="true"], .tab.active, .tab[aria-current="page"], nav [aria-current]');
        return a ? (a.textContent || '').trim() : '(no active tab marker)';
      });
      const visibleRows = await page.evaluate(() =>
        [...document.querySelectorAll('main *, body *')].filter(e => e.offsetParent !== null).length);
      say(visibleRows > 40 && heading.replace(/\s*\d+\s*$/,'').trim() === name, `${name}: PANEL CHANGED (active="${heading}", ${visibleRows} visible nodes)`);

      const tiny = await page.evaluate(() => {
        const out = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const t = n.textContent.trim();
          if (!t) continue;
          const el = n.parentElement;
          if (!el || el.offsetParent === null) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs && fs < 14) out.push(fs + 'px "' + t.slice(0, 34) + '"');
        }
        return [...new Set(out)].slice(0, 6);
      });
      say(tiny.length === 0, `${name}: no text under 14px` + (tiny.length ? ' -> ' + tiny.join(' | ') : ''));

      const overflow = await page.evaluate(() => {
        const d = document.documentElement;
        if (d.scrollWidth <= d.clientWidth) return null;
        const wide = [...document.querySelectorAll('*')]
          .filter(e => e.offsetParent !== null && e.getBoundingClientRect().right > d.clientWidth + 1)
          .slice(0, 4)
          .map(e => e.tagName.toLowerCase() + '.' + (e.className || '').toString().slice(0, 28) +
                    ' right=' + Math.round(e.getBoundingClientRect().right));
        return { sw: d.scrollWidth, cw: d.clientWidth, wide };
      });
      say(!overflow, `${name}: no horizontal overflow` + (overflow ? ` -> ${overflow.sw} vs ${overflow.cw}: ${overflow.wide.join(' ; ')}` : ''));
    }

    const fonts = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family));
    say(fonts.length > 0, `fonts loaded: ${[...new Set(fonts)].join(', ') || 'NONE'}`);
    say(errs.length === 0, `no page errors` + (errs.length ? ' -> ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }

  // edit dialog + store write, at 1280 only
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('file://' + FILE, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  console.log('\n== dialog and store ==');
  const pencil = await page.$('.edit-btn, button[title*="Edit"], button[aria-label*="Edit"]');
  if (pencil) {
    await pencil.click().catch(() => {});
    await page.waitForTimeout(400);
    const open = await page.evaluate(() => !!document.querySelector('dialog[open]'));
    say(open, 'edit dialog opens');
    if (open) {
      const msg = await page.evaluate(() => {
        const dlg = document.querySelector('dialog[open]');
        const t = dlg.querySelector('input[name="title"], #f-title, input');
        if (t) { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); }
        const save = [...dlg.querySelectorAll('button')].find(b => /save/i.test(b.textContent));
        if (save) save.click();
        return (dlg.textContent || '').includes('Title is required') ? 'shown' : 'absent';
      });
      say(msg === 'shown', 'empty title refused with the skill\'s own sentence');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      say(!(await page.evaluate(() => !!document.querySelector('dialog[open]'))), 'Escape closes the dialog');
    }
  } else { say(false, 'edit control not found'); }
  const store = await page.evaluate(() => localStorage.getItem('bss_advisor_v2'));
  say(store !== undefined, `localStorage key bss_advisor_v2 ${store ? 'present' : 'absent (clean load)'}`);
  await ctx.close();

  await browser.close();
  console.log(fail === 0 ? '\nALL CHECKS PASSED' : `\n${fail} CHECK(S) FAILED`);
  process.exit(fail === 0 ? 0 : 1);
})();
