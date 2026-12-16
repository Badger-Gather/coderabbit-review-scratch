/* verify8.mjs — HIS CHECKLIST, 18 August 2026, run rather than asserted.
   "test creating and editing an event; confirm event colors persist correctly;
    test each Events admin card; download and open both the workbook and CSV
    templates; upload a completed/corrected file and confirm the import flow
    works; test an event with signup, an event without signup, and a weekly
    event; check the Events area at normal desktop and narrower widths."     */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { execSync } from 'child_process';
const url = 'file://' + process.cwd() + '/EVENTS-WIZARD-PREVIEW.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const bad = [], note = [];
const T = (name, cond, detail) => { (cond ? note : bad).push((cond ? 'ok   ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
mkdirSync('/tmp/dl', { recursive: true });

async function fresh(w = 1280, role = 'super') {
  const p = await b.newPage({ viewport: { width: w, height: 1400 }, acceptDownloads: true });
  p.on('pageerror', e => bad.push('JS ERROR: ' + e.message));
  await p.goto(url); await p.waitForTimeout(200);
  await p.click(`[data-role="${role}"]`); await p.waitForTimeout(150);
  return p;
}

/* ---------- 1 · the tab bar is actually tighter ------------------------- */
{
  const p = await fresh();
  const m = await p.evaluate(() => {
    const bar = document.querySelector('.ev-toolbar');
    const seg = bar.querySelector('.ev-seg'), chips = bar.querySelector('.ev-chips');
    const btn = bar.querySelector('.ev-primary');
    const r = e => e.getBoundingClientRect();
    return { h: r(bar).height, gap: r(btn).left - r(chips).right,
             barW: r(bar).width, used: (r(chips).right - r(seg).left) + r(btn).width,
             emptyDiv: !!bar.querySelector('.ev-chips:empty') };
  });
  T('tab bar height under 70px', m.h < 70, Math.round(m.h) + 'px');
  T('one honest gap, not a dead pool', m.gap > 8, Math.round(m.gap) + 'px');
  await p.click('#pv-screens >> text=Month'); await p.waitForTimeout(150);
  const mo = await p.evaluate(() => !!document.querySelector('.ev-toolbar .ev-chips'));
  T('no empty spacer div in month view', !mo);
  await p.close();
}

/* ---------- 2 · the colour field, create AND edit ----------------------- */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Wizard — new'); await p.waitForTimeout(250);
  T('create: no colour field before a type is chosen',
    await p.locator('.ev-huehead').count() === 0);
  await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(200);
  T('create: colour field appears with the type', await p.locator('.ev-huehead').count() === 1);
  const shown = await p.locator('.ev-huehead .v').innerText();
  T('create: Craft Night resolves by keyword, not to the fallback',
    shown === 'Craft Nights', shown);
  await p.click('.ev-huehead button'); await p.waitForTimeout(150);
  const cards = await p.locator('.ev-huepick .ev-choice').count();
  T('create: picker offers Follow + all eight teams', cards === 9, cards + ' cards');
  await p.click('.ev-huepick .ev-choice >> nth=1'); await p.waitForTimeout(150);
  const picked = await p.locator('.ev-huehead .src').innerText();
  T('create: a chosen colour says so', picked === 'set on this event', picked);
  /* and it survives changing the type */
  await p.click('.ev-huehead button'); await p.waitForTimeout(100);
  await p.click('.ev-choices >> nth=0 >> .ev-choice >> nth=1'); await p.waitForTimeout(200);
  const still = await p.locator('.ev-huehead .src').innerText();
  T('create: changing the type does not wipe a hand-picked colour',
    still === 'set on this event', still);
  await p.close();
}
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Wizard — edit'); await p.waitForTimeout(300);
  T('edit: the colour field is present', await p.locator('.ev-huehead').count() === 1);
  const v = await p.locator('.ev-huehead .v').innerText();
  T('edit: it opens showing the colour the event carries', !!v, v);
  await p.close();
}

/* ---------- 3 · a type with NO team is honest about it ------------------ */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — Event Types'); await p.waitForTimeout(400);
  T('types: the explanatory paragraph is gone',
    await p.locator('.adm-main .msg-warn').count() === 0);
  const opts = await p.evaluate(() => {
    const sels = [...document.querySelectorAll('.ev-trow select')];
    const g = n => sels.find(s => s.closest('.ev-trow').querySelector('.nm').value === n);
    const dogs = g('Dogs on Call'), craft = g('Craft Night');
    return { dogs: dogs.options[dogs.selectedIndex].text, craft: craft.options[craft.selectedIndex].text,
             craftRow: craft.closest('.ev-trow').className };
  });
  T('types: a type with no keyword says "Not set · grey"', opts.dogs === 'Not set · grey', opts.dogs);
  T('types: a keyword-resolved type names the colour it is showing',
    opts.craft === 'Not set · Craft Nights', opts.craft);
  T('types: the row paints the DERIVED hue', opts.craftRow.includes('own-craft'), opts.craftRow);
  await p.close();
}

/* ---------- 4 · the admin area is the SITE'S shape, not my own ---------- */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — the five panes'); await p.waitForTimeout(500);
  const sec = await p.evaluate(() => ({
    shell: !!document.querySelector('.adm-cards .adm-shell'),
    side: document.querySelectorAll('.adm-sidecards .adm-sidecard').length,
    tools: [...document.querySelectorAll('.adm-toolcard-title')].map(x => x.textContent),
    deck: document.querySelectorAll('.ev-deck, .ev-panel').length
  }));
  T('admin: the site\'s own two-column shell', sec.shell);
  T('admin: the five real admin sections down the side', sec.side === 5, String(sec.side));
  T('admin: the five Events panes as tool cards',
    sec.tools.join('|') === 'Events|Weekly Meetings|Event Types|Event Roles|Bulk Add', sec.tools.join('|'));
  T('admin: my five-tile deck and bordered panel are gone', sec.deck === 0, String(sec.deck));

  /* ONE ROW STEP ACROSS BOTH COLUMNS — the 15 Aug "staircase spacing" fix, and
     the thing my own five-tile deck did not have. The tool grid is three cards
     wide, so compare DISTINCT row tops, not card tops: the first draft of this
     check compared card 0/1/2 in a 3-column grid against a 1-column rail and
     reported a staircase that was not there. */
  const rhythm = await p.evaluate(() => {
    const tops = sel => [...new Set([...document.querySelectorAll(sel)]
      .map(e => Math.round(e.getBoundingClientRect().top)))].sort((a, b) => a - b);
    return { s: tops('.adm-sidecard'), t: tops('.adm-toolcard') };
  });
  T('admin: both columns start at the same y',
    rhythm.s[0] === rhythm.t[0], JSON.stringify(rhythm));
  T('admin: both columns share one row step — no staircase',
    rhythm.s.length > 1 && rhythm.t.length > 1 &&
    (rhythm.s[1] - rhythm.s[0]) === (rhythm.t[1] - rhythm.t[0]),
    JSON.stringify(rhythm));

  for (const [screen, title] of [['Admin — All Events', 'Events'], ['Admin — Weekly', 'Weekly Meetings'],
                                 ['Admin — Event Types', 'Event Types'], ['Admin — Event Roles', 'Event Roles'],
                                 ['Admin — Bulk Add', 'Bulk Add']]) {
    await p.click(`#pv-screens >> text=${screen}`); await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({
      h1: (document.querySelector('.adm-header h1') || {}).innerText,
      card: document.querySelectorAll('.adm-main > .card').length,
      h1s: document.querySelectorAll('h1').length,
      ctrls: document.querySelectorAll('.adm-main .card button, .adm-main .card input, .adm-main .card select').length
    }));
    T(`admin: ${title} is one .card in .adm-main`, r.card === 1, String(r.card));
    T(`admin: ${title} does not repeat the title`, r.h1s === 1 && (r.h1 || '').indexOf(title) >= 0, r.h1 + ' / ' + r.h1s);
    T(`admin: ${title} has its own controls`, r.ctrls > 0, String(r.ctrls));
  }
  await p.close();
}

/* ---------- 4b · a weekly meeting can be CREATED, and a repeating event -- */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — Weekly'); await p.waitForTimeout(400);
  T('weekly: there is a New Weekly Meeting button',
    await p.locator('[data-key="events:act:addweekly"]').count() === 1);
  T('weekly: and a New Repeating Event button',
    await p.locator('[data-key="events:act:addrepeat"]').count() === 1);
  const before = await p.locator('.ev-trow').count();
  await p.click('[data-key="events:act:addweekly"]'); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const rows = [...document.querySelectorAll('#ev-dialog .frow')];
    const set = (l, v) => { const r = rows.find(x => x.querySelector('label').textContent.trim() === l);
      const i = r.querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    set('Team name', 'Rig Team'); set('Where', 'Rig Room');
  });
  await p.click('#ev-dialog-foot .btn-primary'); await p.waitForTimeout(600);
  const after = await p.locator('.ev-trow').count();
  T('weekly: creating one actually adds a row', after === before + 1, before + ' -> ' + after);
  /* the repeating event opens the wizard on When with the fold already open */
  await p.click('[data-key="events:act:addrepeat"]'); await p.waitForTimeout(500);
  const rep = await p.evaluate(() => {
    const d = [...document.querySelectorAll('#ev-dialog .wiz-adv')].find(x => /Repeat this event/.test(x.textContent));
    const now = document.querySelector('.wiz-node[data-state="now"] .nm');
    return { open: !!(d && d.open), step: now ? now.textContent : '?' };
  });
  T('repeating: the wizard opens on the When step', rep.step === 'When', rep.step);
  T('repeating: with the repeat rule already unfolded', rep.open);
  await p.close();
}

/* ---------- 5 · both downloads produce real, openable files ------------- */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — Bulk Add'); await p.waitForTimeout(400);
  T('bulk: the card opens on step 1', await p.locator('.ev-step.is-now .t').first().innerText()
    === 'Download');
  T('bulk: no explanatory note under the download buttons',
    await p.locator('.ev-step-note').count() === 0);
  for (const [sel, file] of [['[data-key="events:bulk:dl-csv"]', '/tmp/dl/events.csv'],
                             ['[data-key="events:bulk:dl-xlsx"]', '/tmp/dl/events.xlsx']]) {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.click(sel)]);
    T('bulk: ' + (file.endsWith('csv') ? 'CSV' : 'workbook') + ' download fires', !!dl);
    if (dl) { await dl.saveAs(file); }
    await p.waitForTimeout(300);
  }
  await p.close();
}
/* opened with a real reader, outside the browser */
try {
  const csv = execSync('head -1 /tmp/dl/events.csv').toString().trim();
  T('CSV opens and carries the record\'s own columns',
    csv.startsWith('id,name,type,date,endDate,start,end,location'), csv.slice(0, 60));
  const rows = execSync('wc -l < /tmp/dl/events.csv').toString().trim();
  T('CSV has a row per event', Number(rows) >= 5, rows + ' lines');
} catch (e) { bad.push('FAIL CSV unreadable: ' + e.message); }
try {
  const names = execSync('cd /tmp/dl && python3 -c "import zipfile;print(\' \'.join(sorted(zipfile.ZipFile(\'events.xlsx\').namelist())))"').toString().trim();
  T('workbook is a valid zip Excel will open',
    names.includes('xl/workbook.xml') && names.includes('[Content_Types].xml'), names.slice(0, 90));
  const sheets = execSync('cd /tmp/dl && python3 -c "import zipfile;z=zipfile.ZipFile(\'events.xlsx\');import re;print(len(re.findall(rb\'<sheet \',z.read(\'xl/workbook.xml\'))))"').toString().trim();
  T('workbook carries the data sheet and the Help sheet', Number(sheets) >= 2, sheets + ' sheets');
  const hdr = execSync('cd /tmp/dl && python3 -c "\nimport zipfile,re\nz=zipfile.ZipFile(\'events.xlsx\')\nn=[x for x in z.namelist() if x.startswith(\'xl/worksheets/\')][0]\nd=z.read(n).decode()\nprint(\'name\' in d and \'location\' in d)"').toString().trim();
  T('workbook first sheet carries the column names', hdr === 'True', hdr);
} catch (e) { bad.push('FAIL workbook unreadable: ' + e.message); }

/* ---------- 6 · upload → validation → import, for real ------------------ */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — Bulk Add'); await p.waitForTimeout(400);
  const before = await p.evaluate(() => window.__EVCOUNT ? 0 : document.querySelectorAll('.ev-evlist .ev-erow').length);
  /* take the site's own file, add two rows, upload it — the round trip he asked for */
  const csv = execSync('cat /tmp/dl/events.csv').toString().replace(/\n$/, '');
  const addRows = csv + '\n,Bulk Test One,craft,2026-11-04,2026-11-04,17:30,19:30,Union South,,,,,,,,published,,'
                      + '\n,Bulk Test Two,craft,2026-11-11,2026-11-11,17:30,19:30,Union South,,,,,,,,published,,';
  writeFileSync('/tmp/dl/edited.csv', addRows);
  await p.click('.ev-step >> nth=2 >> .ev-step-hd').catch(() => {});
  await p.evaluate(() => { const s=[...document.querySelectorAll('.ev-step')][0]; });
  await p.click('text=Skip To Upload'); await p.waitForTimeout(250);
  await p.setInputFiles('#ev-bulk-file', '/tmp/dl/edited.csv'); await p.waitForTimeout(700);
  const tot = await p.locator('.ev-tot .n').allInnerTexts();
  T('bulk: two added rows are reported as two added', tot[0] === '2', JSON.stringify(tot));
  T('bulk: nothing is reported as removed on an add-only file', tot[2] === '0', JSON.stringify(tot));
  T('bulk: no removal gate when nothing is removed', await p.locator('.ev-danger').count() === 0);
  const btn = await p.locator('.ev-step.is-now .ev-primary').innerText();
  T('bulk: the import button counts the changes', /Import 2 change/.test(btn), btn);
  await p.click('.ev-step.is-now .ev-primary'); await p.waitForTimeout(600);
  const okmsg = await p.locator('.ev-bulk .msg-ok').innerText().catch(() => '');
  T('bulk: the import lands and names its version', /Imported\. Saved as version 1/.test(okmsg), okmsg.slice(0, 60));
  await p.click('#pv-screens >> text=Admin — All Events'); await p.waitForTimeout(400);
  const rows = await p.evaluate(() => [...document.querySelectorAll('.ev-evlist')].length
    ? document.querySelectorAll('.ev-evlist > *').length : -1);
  T('bulk: the two events are actually on the site now', rows >= 9, rows + ' rows');
  await p.close();
}
/* ---------- 6b · a REMOVING file is gated, and a broken row is plain ---- */
{
  const p = await fresh();
  await p.click('#pv-screens >> text=Admin — Bulk Add'); await p.waitForTimeout(400);
  await p.click('text=Skip To Upload'); await p.waitForTimeout(250);
  const csv = execSync('cat /tmp/dl/events.csv').toString().trim().split('\n');
  writeFileSync('/tmp/dl/short.csv', [csv[0], csv[1], csv[2]].join('\n'));
  await p.setInputFiles('#ev-bulk-file', '/tmp/dl/short.csv'); await p.waitForTimeout(700);
  T('bulk: a file that drops rows shows the removal gate', await p.locator('.ev-danger').count() === 1);
  const dis = await p.locator('.ev-step.is-now .ev-primary').isDisabled();
  T('bulk: import is blocked until the removal is ticked on purpose', dis);
  await p.click('#ev-bulk-agree'); await p.waitForTimeout(250);
  T('bulk: ticking it unblocks the import',
    !(await p.locator('.ev-step.is-now .ev-primary').isDisabled()));
  /* a row with no date */
  writeFileSync('/tmp/dl/broken.csv', csv[0] + '\n,Broken Row,craft,,,,,,,,,,,,,published,,');
  await p.reload(); await p.waitForTimeout(250);
  await p.click('[data-role="super"]'); await p.click('#pv-screens >> text=Bulk Add'); await p.waitForTimeout(300);
  await p.click('text=Skip To Upload'); await p.waitForTimeout(250);
  await p.setInputFiles('#ev-bulk-file', '/tmp/dl/broken.csv'); await p.waitForTimeout(700);
  const err = await p.locator('.ev-bulk .msg-error').innerText().catch(() => '');
  T('bulk: a bad row gets a sentence, not a dump',
    /^Unable to Read Row 2\. Give the row a date/.test(err) && !/\{|\[|error:|400/.test(err), err.slice(0, 90));
  await p.close();
}

/* ---------- 7 · the details sheet, in its four states ------------------- */
{
  for (const role of ['member', 'super']) {
    const p = await fresh(1280, role);
    /* ONE OF EACH STATE, DETERMINISTICALLY — not "click the third card and
       hope". The first version of this file clicked a list container and every
       sheet assertion silently skipped, which is the failure mode a `continue`
       inside a test loop always has. */
    const states = await p.evaluate(() => {
      const out = [];
      document.querySelectorAll('[data-key="events:act:details"]').forEach((b, i) => out.push(i));
      return out.length;
    });
    T(role + ': the list offers a Details control', states > 0, states + ' cards');
    const seen = {};
    for (let i = 0; i < states && Object.keys(seen).length < 3; i++) {
      await p.locator('[data-key="events:act:details"]').nth(i).click();
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => {
        const s = document.querySelector('.ev-sheet'); if (!s) return null;
        const band = s.querySelector('.ev-sheet-band');
        const sign = s.querySelector('.evr-signup'), note = s.querySelector('.ev-note');
        const lead = s.querySelector('.ev-sheet-main p.lead');
        const act = sign || note;
        return {
          state: sign ? 'open' : (note ? [...note.classList].find(c => c.startsWith('is-')) : 'none'),
          hasFactTable: !!s.querySelector('.ev-sheet-facts'),
          dateInBand: !!band.querySelector('.when .d') && band.querySelector('.when .d').textContent.trim().length > 3,
          placeInBand: !!band.querySelector('.where'),
          leadTop: lead ? lead.getBoundingClientRect().top : null,
          actTop: act ? act.getBoundingClientRect().top : null,
          actW: act ? act.getBoundingClientRect().width : 0,
          bodyW: s.querySelector('.ev-sheet-main').clientWidth,
          deadPill: !!s.querySelector('.ev-sheet-main > .pill'),
          rolesShown: !!s.querySelector('.ev-sheet-main > .ev-sheet-need'),
          editedBy: /Last edited by/.test(s.querySelector('.ev-sheet-main').innerText),
          admin: !!s.querySelector('.ev-admin'),
          noteText: note ? note.innerText.replace(/\n/g, ' · ') : '',
          signText: sign ? sign.innerText.replace(/\n/g, ' · ') : ''
        };
      });
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      if (!r || seen[r.state]) continue;
      seen[r.state] = 1;
      const tag = role + '/' + r.state;
      T(tag + ': the labelled fact table is gone', !r.hasFactTable);
      T(tag + ': date and place sit with the name', r.dateInBand && r.placeInBand);
      T(tag + ': why-you-would-come is above the action',
        r.leadTop === null || r.actTop === null || r.leadTop < r.actTop);
      T(tag + ': the action is a full-width bar', r.actW > r.bodyW * 0.9,
        Math.round(r.actW) + '/' + r.bodyW);
      T(tag + ': no dead pill in the action slot', !r.deadPill);
      if (r.state === 'open') T(tag + ': the action says what it does', /Sign Up/.test(r.signText), r.signText);
      if (r.state === 'is-open') T(tag + ': a no-signup event says what to do instead',
        /Just turn up/.test(r.noteText), r.noteText.slice(0, 44));
      if (r.state === 'is-full') T(tag + ': a full event names the way onto the list',
        /waiting list/.test(r.noteText), r.noteText.slice(0, 60));
      if (role === 'member') {
        T(tag + ': event roles are not shown to a member', !r.rolesShown);
        T(tag + ': "last edited by" is not shown to a member', !r.editedBy);
        T(tag + ': no director fold for a member', !r.admin);
      } else {
        T(tag + ': the director fold exists', r.admin);
      }
    }
    T(role + ': more than one sign-up state was actually exercised',
      Object.keys(seen).length >= 2, Object.keys(seen).join(','));
    await p.close();
  }
}

/* ---------- 8 · a weekly event, and narrow widths ----------------------- */
for (const w of [1280, 900, 768, 390]) {
  const p = await fresh(w);
  for (const scr of ['Events list', 'Month', 'Weekly meetings', 'Admin — the five panes',
                     'Admin — All Events', 'Admin — Event Types', 'Admin — Bulk Add']) {
    await p.click(`#pv-screens >> text=${scr}`); await p.waitForTimeout(250);
    const r = await p.evaluate(() => ({
      of: document.documentElement.scrollWidth > window.innerWidth + 1,
      empty: document.querySelector('#ev-root').textContent.trim().length < 40,
      /* THE SAME RULE final.mjs USES — "grow the box, never the ink". A control
         may reach 44px through an absolutely-positioned ::after expander, and
         .evr-sw / .evr-pencil both do; measuring the visible chip alone reports
         every switch on the page as a 32px target, which is a false alarm the
         first version of this file raised four times. */
      tiny: [...document.querySelectorAll('#ev-root button, #ev-root a.btn, #ev-root select, #ev-root input:not([type=checkbox]):not([type=file])')]
        .filter(e => {
          const b = e.getBoundingClientRect(); if (b.width < 1) return false;
          let hh = b.height;
          const a = getComputedStyle(e, '::after');
          if (a.content !== 'none' && a.position === 'absolute')
            hh -= (parseFloat(a.top) || 0) + (parseFloat(a.bottom) || 0);
          return hh < 43.5;
        })
        .map(e => (e.textContent.trim() || e.getAttribute('aria-label') || '?').slice(0, 18) + '|' + Math.round(e.getBoundingClientRect().height))
    }));
    T(w + 'px ' + scr + ': no horizontal overflow', !r.of);
    T(w + 'px ' + scr + ': renders something', !r.empty);
    T(w + 'px ' + scr + ': every target 44px', r.tiny.length === 0, r.tiny.join(', '));
  }
  await p.close();
}
{
  const p = await fresh(1280, 'member');
  await p.click('#pv-screens >> text=Weekly meetings'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({
    halo: !!document.querySelector('.ev-wk-mine, .is-mine, [class*="mine"]'),
    n: document.querySelectorAll('#ev-root .ev-wk, #ev-root [class*="wk"]').length
  }));
  T('weekly view still renders', r.n > 0, r.n + ' nodes');
  await p.close();
}

await b.close();
console.log(note.join('\n'));
console.log('\n' + (bad.length ? bad.join('\n') + '\n\n' + bad.length + ' PROBLEM(S)' : 'ALL CLEAN — ' + note.length + ' checks'));
process.exit(bad.length ? 1 : 0);
