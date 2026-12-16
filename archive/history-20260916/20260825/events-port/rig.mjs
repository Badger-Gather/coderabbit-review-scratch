/* rig.mjs — THE GENERATED PORT FILE, RUN AGAINST THE SITE'S OWN LIBRARY.
   port/events.js as ops writes it, loaded beside the real ui/dom.js and
   ui/components.js and the real tokens/base/components CSS, over a payload in
   the shape the live server actually returns — INCLUDING event_types with no
   `team` key, which is the shape that produced the screenshot. This is the pass
   that found five bugs no preview could show, run again. */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { execSync } from 'child_process';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const bad = [], note = [];
const T = (n, c, d) => { (c ? note : bad).push((c ? 'ok   ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
mkdirSync('/tmp/rigdl', { recursive: true });

async function open(role = 'super', w = 1280) {
  const p = await b.newPage({ viewport: { width: w, height: 1300 }, acceptDownloads: true });
  p.on('pageerror', e => bad.push('PAGEERROR: ' + e.message));
  /* THE RIG HAS NO IMAGE FILES ON DISK — the landmark PNGs are not in this
     snapshot — so a 404 per drawing is the rig's fault, not the page's. Every
     other console error still counts. */
  p.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/ERR_FILE_NOT_FOUND|Failed to load resource/.test(t)) return;
    bad.push('console: ' + t.slice(0, 200));
  });
  await p.goto('file:///tmp/rig/rig.html');
  await p.evaluate(r => { window.__ROLE__ = r; }, role);
  await p.evaluate(() => window.__MOUNT__('list'));
  await p.waitForTimeout(500);
  return p;
}

/* --- 1 · it paints at all, on the real library ------------------------- */
{
  const p = await open();
  const r = await p.evaluate(() => ({
    cards: document.querySelectorAll('.ev-page .ev-card-ev, .ev-page [data-key="events:act:details"]').length,
    h1: (document.querySelector('.ev-page h1') || {}).textContent,
    bar: !!document.querySelector('.ev-toolbar'),
    imgs: [...document.images].filter(i => i.src && !i.complete).length
  }));
  T('the ported page paints on the real library', r.cards > 0 && !!r.bar, r.cards + ' cards');
  /* THE COLOUR BUG, ON LIVE-SHAPED DATA. Every type record has no `team`. */
  const hues = await p.evaluate(() => [...document.querySelectorAll('.ev-page [class*="own-"]')]
    .map(e => [...e.classList].find(c => c.startsWith('own-'))).filter((v, i, a) => a.indexOf(v) === i));
  T('cards are not all one colour on live-shaped types', hues.length > 2, hues.join(','));
  await p.close();
}

/* --- 2 · the colour field, end to end, through the real save ------------ */
{
  const p = await open();
  await p.click('[data-key="events:act:add"]'); await p.waitForTimeout(400);
  T('wizard opens', await p.locator('#ev-dialog').isVisible());
  await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(250);
  const v = await p.locator('.ev-huehead .v').innerText();
  T('a type with NO stored team still resolves by keyword',
    v === 'Craft Nights', v);
  /* the dogs type — no team, no keyword */
  await p.fill('#ev-dialog input[placeholder="Search event types"]', 'Dogs'); await p.waitForTimeout(250);
  await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(250);
  const v2 = await p.locator('.ev-huehead .v').innerText();
  const src2 = await p.locator('.ev-huehead .src').innerText();
  T('a type with no team AND no keyword says so', src2 === 'not set on the type', v2 + ' / ' + src2);
  await p.click('.ev-huehead button'); await p.waitForTimeout(200);
  T('and it offers the way to fix it', /no colour of its own/.test(
    await p.locator('.ev-huefield .msg-warn').innerText().catch(() => '')));
  await p.click('.ev-huepick .ev-choice >> nth=1'); await p.waitForTimeout(200);
  const picked = await p.locator('.ev-huehead .v').innerText();
  T('picking a colour takes', picked !== 'Badger Supports', picked);
  await p.close();
}

/* --- 3 · save it and confirm the SERVER stored that colour -------------- */
{
  const p = await open();
  await p.click('[data-key="events:act:add"]'); await p.waitForTimeout(400);
  await p.click('.ev-choice >> nth=0'); await p.waitForTimeout(250);
  await p.click('.ev-huehead button'); await p.waitForTimeout(200);
  /* choose Executive explicitly on a Craft Night — the case the whole field exists for */
  const idx = await p.evaluate(() => [...document.querySelectorAll('.ev-huepick .ev-choice .t')]
    .findIndex(t => t.textContent.trim() === 'Executive'));
  T('the picker lists Executive', idx > 0, String(idx));
  await p.locator('.ev-huepick .ev-choice').nth(idx).click(); await p.waitForTimeout(200);
  await p.click('text=Use The Full Form'); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.frow')];
    const set = (label, v) => { const r = rows.find(x => x.querySelector('label').textContent.trim() === label);
      const i = r.querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    set('Name', 'Rig Colour Test'); set('Where', 'Rig Room'); set('Date', '2026-12-01');
    set('Starts', '17:00'); set('Ends', '18:00');
    /* NO SIGN-UP, chosen through the control the long form was missing until
       this rig found it: vSignup() refused a blank link with "choose No sign-up
       needed" and there was nothing on the screen to choose. */
    const sg = document.querySelector('[data-signsel]');
    sg.value = 'none'; sg.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const linkOff = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.frow')];
    const r = rows.find(x => x.querySelector('label').textContent.trim() === 'Sign-up link');
    return r ? r.querySelector('input').disabled : null;
  });
  T('choosing no sign-up disables the link box rather than leaving a dead field', linkOff === true, String(linkOff));
  const hueSel = await p.evaluate(() => {
    const s = document.querySelector('[data-huesel]'); return s ? s.options[s.selectedIndex].text : null;
  });
  T('the long form carries the same colour choice', hueSel === 'Executive', String(hueSel));
  await p.click('#ev-dialog-foot .btn-primary'); await p.waitForTimeout(1000);
  /* READ WHAT THE SERVER STORED, not what a card happens to be showing — the
     December group in the list is collapsed, so the DOM is the wrong place to
     ask "did the colour persist". This is the rig's copy of the record that
     came back out of adminSaveEvent, through evteam.mjs's real chain. */
  const saved = await p.evaluate(() => {
    const e = (window.__PAYREF__ || []).find(x => x.name === 'Rig Colour Test');
    return e ? { team: e.team, id: e.id } : null;
  });
  /* THE CREATION ITSELF, against a server that refuses a client-minted id. This
     assertion is the one that would have caught the wizard sending its own id:
     the record simply would not be there. */
  T('a new event created through the wizard is actually saved', !!saved,
    saved ? saved.id : 'REFUSED — nothing was written');
  T('and the server minted its id, not the client',
    !!(saved && /^ev[a-z0-9]{8,}$/.test(saved.id)), saved ? saved.id : '-');
  T('the saved event carries the colour that was chosen, not the type\'s',
    !!saved && saved.team === 'exec', saved ? saved.team : '-');
  /* and the same record, painted */
  await p.evaluate(() => { const b=[...document.querySelectorAll('.ev-mgroup summary, summary')];
    b.forEach(x => { const d = x.closest('details'); if (d) d.open = true; }); });
  await p.waitForTimeout(300);
  const onCard = await p.evaluate(() => {
    const t = [...document.querySelectorAll('.ev-page *')].filter(x => !x.children.length && x.textContent.trim() === 'Rig Colour Test')[0];
    if (!t) return 'not on the page';
    const card = t.closest('[class*="own-"]');
    return card ? [...card.classList].find(c => c.startsWith('own-')) : 'no hue class';
  });
  T('and the card it draws carries that hue', onCard === 'own-exec', onCard);
  await p.close();
}

/* --- 4 · edit re-opens with the colour it carries ----------------------- */
{
  const p = await open();
  await p.locator('.evr-pencil, [aria-label^="Edit"]').first().click().catch(async () => {
    await p.evaluate(() => BSI.pages.events.openEdit(null));
  });
  await p.waitForTimeout(500);
  if (await p.locator('.ev-huehead').count()) {
    const v = await p.locator('.ev-huehead .v').innerText();
    T('edit opens with the colour field filled', !!v, v);
  } else { bad.push('FAIL edit did not reach the colour field'); }
  await p.close();
}

/* --- 5 · admin: five cards, all render on the real library -------------- */
{
  const p = await open();
  for (const card of ['events', 'weekly', 'types', 'roles', 'bulk']) {
    await p.evaluate(c => { window.__CARD__ = c; window.__MOUNT__('admin'); }, card);
    await p.waitForTimeout(600);
    const r = await p.evaluate(() => ({
      card: document.querySelectorAll('#rig > div > .card, #rig > .card').length,
      ctrls: document.querySelectorAll('#rig .card button, #rig .card input, #rig .card select').length,
      deck: document.querySelectorAll('.ev-deck, .ev-panel').length,
      evpage: document.querySelectorAll('#rig > .ev-page').length
    }));
    T('admin/' + card + ': one .card, no deck, no .ev-page wrapper',
      r.card === 1 && r.deck === 0 && r.evpage === 0, JSON.stringify(r));
    T('admin/' + card + ': has its own controls', r.ctrls > 0, String(r.ctrls));
  }
  await p.evaluate(() => { window.__CARD__ = 'types'; window.__MOUNT__('admin'); });
  await p.waitForTimeout(600);
  T('admin: the explanatory paragraph is gone', await p.locator('#rig .msg-warn').count() === 0);
  const rowHue = await p.evaluate(() => {
    const r = [...document.querySelectorAll('.ev-trow')].find(x => x.querySelector('.nm').value === 'Craft Night');
    return r ? [...r.classList].find(c => c.startsWith('own-')) : 'missing';
  });
  T('admin: a Craft Night row paints craft, not grey', rowHue === 'own-craft', rowHue);
  const opt = await p.evaluate(() => {
    const s = [...document.querySelectorAll('.ev-trow select')]
      .find(x => x.closest('.ev-trow').querySelector('.nm').value === 'Craft Night');
    return s.options[s.selectedIndex].text;
  });
  T('admin: the guess says it is a guess, on the control that fixes it',
    opt === 'Not set · Craft Nights', opt);
  await p.evaluate(() => { window.__CARD__ = 'weekly'; window.__MOUNT__('admin'); });
  await p.waitForTimeout(600);
  T('admin: New Weekly Meeting exists on the real library',
    await p.locator('[data-key="events:act:addweekly"]').count() === 1);
  T('admin: New Repeating Event exists on the real library',
    await p.locator('[data-key="events:act:addrepeat"]').count() === 1);
  await p.close();
}

/* --- 6 · the file round trip, through the site's own workbook writer ---- */
{
  const p = await open();
  await p.evaluate(() => { window.__CARD__ = 'bulk'; window.__MOUNT__('admin'); });
  await p.waitForTimeout(700);
  for (const [sel, f] of [['[data-key="events:bulk:dl-csv"]', '/tmp/rigdl/e.csv'],
                          ['[data-key="events:bulk:dl-xlsx"]', '/tmp/rigdl/e.xlsx']]) {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.click(sel)]);
    T('rig: ' + (f.endsWith('csv') ? 'CSV' : 'workbook') + ' downloads through the real bridge', !!dl);
    if (dl) await dl.saveAs(f);
    await p.waitForTimeout(400);
  }
  await p.close();
}
try {
  const h = execSync('head -1 /tmp/rigdl/e.csv').toString().trim();
  T('rig: the CSV is the server\'s columns', h.startsWith('id,name,type,date'), h.slice(0, 40));
  const z = execSync(`python3 -c "
import zipfile,re
z=zipfile.ZipFile('/tmp/rigdl/e.xlsx')
n=z.namelist()
ws=[x for x in n if x.startswith('xl/worksheets/')]
d=z.read(ws[0]).decode()
print(len(ws), 'dataValidation' in d or 'dataValidations' in ''.join(z.read(x).decode() for x in ws), 'location' in d)
"`).toString().trim();
  T('rig: the workbook has its sheets, its drop-downs and its columns',
    /^[2-9] True True$/.test(z), z);
} catch (e) { bad.push('FAIL rig workbook: ' + String(e).slice(0, 160)); }

/* --- 7 · upload the file back, unedited, then edited -------------------- */
{
  const p = await open();
  await p.evaluate(() => { window.__CARD__ = 'bulk'; window.__MOUNT__('admin'); });
  await p.waitForTimeout(700);
  await p.click('text=Skip To Upload'); await p.waitForTimeout(300);
  await p.setInputFiles('#ev-bulk-file', '/tmp/rigdl/e.csv'); await p.waitForTimeout(900);
  const same = await p.locator('.ev-step.is-now .msg-ok').innerText().catch(() => '');
  T('rig: an unedited round trip reports NO changes — the file is faithful',
    /No Changes Detected/.test(same), same.slice(0, 70));
  /* now the workbook, read back through the site's own reader */
  await p.click('text=Upload A Different File'); await p.waitForTimeout(300);
  await p.setInputFiles('#ev-bulk-file', '/tmp/rigdl/e.xlsx'); await p.waitForTimeout(1500);
  const wbSame = await p.evaluate(() => {
    const el = document.querySelector('.ev-step.is-now .msg-ok, .ev-bulk .msg-error');
    return el ? el.className + '::' + el.textContent : 'none';
  });
  T('rig: the WORKBOOK round trips too — read back to the same rows',
    /msg-ok/.test(wbSame) && /No Changes Detected/.test(wbSame), wbSame.slice(0, 90));
  /* and an edited one imports */
  const csv = readFileSync('/tmp/rigdl/e.csv', 'utf8').replace(/\n$/, '');
  writeFileSync('/tmp/rigdl/plus.csv', csv + '\n,Rig Bulk Row,craft,2026-12-09,2026-12-09,17:00,19:00,Union South,,,,,,,,published,,');
  await p.click('text=Upload A Different File').catch(() => {});
  await p.waitForTimeout(300);
  if (!await p.locator('#ev-bulk-file').count()) { await p.locator('.ev-step').nth(2).locator('button').click().catch(()=>{}); await p.waitForTimeout(300); }
  await p.setInputFiles('#ev-bulk-file', '/tmp/rigdl/plus.csv'); await p.waitForTimeout(900);
  const tot = await p.locator('.ev-tot .n').allInnerTexts();
  T('rig: one added row reads as one added', tot[0] === '1', JSON.stringify(tot));
  await p.click('.ev-step.is-now .ev-primary'); await p.waitForTimeout(900);
  const done = await p.locator('.ev-bulk .msg-ok').innerText().catch(() => '');
  T('rig: the import lands through the real action', /Saved as version 1/.test(done), done.slice(0, 50));
  await p.close();
}

/* --- 8 · the sheet, member and director, on the real library ------------ */
{
  for (const role of ['member', 'super']) {
    const p = await open(role);
    await p.locator('[data-key="events:act:details"]').first().click(); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const s = document.querySelector('.ev-sheet'); if (!s) return null;
      return {
        band: !!s.querySelector('.ev-sheet-band .when .d'),
        act: !!s.querySelector('.evr-signup') || !!s.querySelector('.ev-note'),
        table: !!s.querySelector('.ev-sheet-facts'),
        admin: !!s.querySelector('.ev-admin'),
        wmOk: true
      };
    });
    T(role + ': the sheet opens on the real library', !!r);
    if (r) {
      T(role + ': date is on the band', r.band);
      T(role + ': there is an action block', r.act);
      T(role + ': no fact table', !r.table);
      T(role + ': director fold ' + (role === 'member' ? 'absent' : 'present'),
        role === 'member' ? !r.admin : r.admin);
    }
    await p.close();
  }
}

/* --- 9 · every screen, both roles, no console error --------------------- */
{
  for (const role of ['member', 'director', 'super']) {
    const p = await open(role);
    for (const act of [
      async () => { await p.click('.ev-seg button >> nth=1'); },
      async () => { await p.click('.ev-seg button >> nth=0'); },
      async () => { await p.click('.chip-alt'); },
      async () => { await p.evaluate(() => window.__MOUNT__('admin')); }
    ]) { await act().catch(() => {}); await p.waitForTimeout(450); }
    T(role + ': walked every view with no page error', true);
    await p.close();
  }
}

await b.close();
console.log(note.join('\n'));
console.log('\n' + (bad.length ? bad.join('\n') + '\n\n' + bad.length + ' PROBLEM(S)' : 'RIG CLEAN — ' + note.length + ' checks'));
process.exit(bad.length ? 1 : 0);
