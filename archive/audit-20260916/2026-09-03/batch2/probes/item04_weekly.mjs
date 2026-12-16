/* ITEM 4 — IA-L3, the weekly view: its address, and two controls that did nothing.
   #/events/weekly matched #/events/:id, so the address a person can copy out of the browser
   painted the ordinary list with an "Event Not Found." toast. "Open Agendas" was href="#" and
   a toast saying the link lives elsewhere; "Edit Meeting" was a button with no handler at all. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { open, signIn, goto, ok, note, report, refold, ROOT } from './lib.mjs';

const TITLE = 'item 4 — the weekly view (IA-L3)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

/* --- the source half: no dead href, no handlerless button --- */
const src = readFileSync(join(ROOT, 'repo', 'assets', 'js', 'pages', 'events.js'), 'utf8');
const deadHrefs = (src.match(/href:\s*"#"/g) || []).length;
ok('no href: "#" is left in pages/events.js', deadHrefs === 0, deadHrefs + ' found');
/* The words survive in the comment that says why the control went; what must not survive is
   anything that DRAWS them. */
ok('nothing in pages/events.js draws an "Edit Meeting" control',
  !/(text|label|html)\s*:\s*["']Edit Meeting/.test(src));

/* --- the registry the agendas button must resolve through --- */
const reg = JSON.parse(readFileSync(join(ROOT, 'repo', 'modules', 'link-registry.json'), 'utf8'));
const agenda = (reg.entries || []).find(e => e.id === 'agenda');
ok('the link registry holds an agendas entry', !!agenda, agenda ? agenda.url : 'none');

refold();
const { browser, page } = await open();
await signIn(page);

/* --- the address --- */
await goto(page, '#/events/weekly');
await page.waitForTimeout(700);
const weekly = await page.evaluate(() => {
  const view = document.getElementById('view');
  return {
    hash: location.hash,
    section: !!view.querySelector('.ev-wk'),
    heroes: view.querySelectorAll('.ev-hero').length,
    list: !!view.querySelector('details.ev-month, .ev-empty'),
    chipPressed: (() => { const c = view.querySelector('[data-key="events:chip:weekly"]'); return c ? c.getAttribute('aria-pressed') : null; })(),
    toast: (document.getElementById('toast') || {}).textContent || ''
  };
});
note('#/events/weekly painted: ' + JSON.stringify(weekly));
ok('#/events/weekly stays at its own address', weekly.hash === '#/events/weekly', weekly.hash);
ok('#/events/weekly paints the weekly view', weekly.section && weekly.heroes > 0, 'heroes ' + weekly.heroes);
ok('#/events/weekly does not paint the events list', !weekly.list);
ok('the weekly chip reads as pressed there', weekly.chipPressed === 'true', String(weekly.chipPressed));
ok('nothing is said about an event that was not found', !/not found/i.test(weekly.toast), JSON.stringify(weekly.toast));

/* --- the two controls on a weekly card --- */
const acts = await page.evaluate(() => {
  const hero = document.querySelector('#view .ev-hero');
  const box = hero ? hero.querySelector('.ev-hero-acts') : null;
  if (!box) return null;
  return {
    buttons: [...box.querySelectorAll('button')].map(b => b.textContent.trim()),
    links: [...box.querySelectorAll('a')].map(a => ({ text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') }))
  };
});
note('the actions on a weekly card: ' + JSON.stringify(acts));
ok('a weekly card still offers the agendas link', !!acts && acts.links.some(l => /open agendas/i.test(l.text)),
  acts ? JSON.stringify(acts.links) : 'no .ev-hero-acts');
const link = acts ? acts.links.find(l => /open agendas/i.test(l.text)) : null;
ok('it points at the registry\'s agendas address', !!link && link.href === (agenda || {}).url,
  link ? String(link.href) : 'no link');
ok('it opens in a new tab, safely', !!link && link.target === '_blank' && /noopener/.test(link.rel || ''),
  link ? link.target + ' ' + link.rel : 'no link');
ok('no button on the card is left without a handler', !!acts && acts.buttons.length === 0,
  acts ? JSON.stringify(acts.buttons) : 'no .ev-hero-acts');
const saysEdit = await page.evaluate(() => /Edit Meeting/.test(document.getElementById('view').textContent || ''));
ok('the weekly view no longer offers "Edit Meeting" to a director', !saysEdit);

/* --- the chip navigates --- */
await goto(page, '#/events');
await page.waitForTimeout(500);
await page.click('#view [data-key="events:chip:weekly"]');
await page.waitForTimeout(900);
const afterChip = await page.evaluate(() => ({ hash: location.hash, section: !!document.querySelector('#view .ev-wk') }));
note('after pressing the weekly chip: ' + JSON.stringify(afterChip));
ok('the chip navigates to the weekly address', afterChip.hash === '#/events/weekly', afterChip.hash);
ok('and paints the weekly view', afterChip.section);

/* --- and leaving it puts the address back --- */
await page.click('#view .ev-seg button:nth-child(1)');
await page.waitForTimeout(900);
const afterLeave = await page.evaluate(() => ({ hash: location.hash, list: !!document.querySelector('#view details.ev-month, #view .ev-empty') }));
note('after pressing List from the weekly view: ' + JSON.stringify(afterLeave));
ok('leaving the weekly view puts the address back', afterLeave.hash === '#/events' && afterLeave.list,
  JSON.stringify(afterLeave));

await browser.close();
