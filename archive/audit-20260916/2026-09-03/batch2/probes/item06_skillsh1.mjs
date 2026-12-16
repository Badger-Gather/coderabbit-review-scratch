/* ITEM 6 — A11Y-002, the Skills Guide has no h1.
   renderSkills() emitted an <h1> only in its "Unable to Load Module" branch, so the page that
   works had no top-level heading at all: a screen-reader user landing there has nothing to
   jump to and no name for the page.
   Exactly one h1, and it names the module. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

const TITLE = 'item 6 — the Skills Guide heading (A11Y-002)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/module/skills-guide');
await page.waitForTimeout(1400);

const seen = await page.evaluate(() => {
  const view = document.getElementById('view');
  const h1s = [...view.querySelectorAll('h1')];
  return {
    count: h1s.length,
    texts: h1s.map(h => h.textContent.trim()),
    keys: h1s.map(h => h.getAttribute('data-edit') || ''),
    mounted: !!view.querySelector('#skills-root'),
    /* The heading must come BEFORE the mounted content, not somewhere inside it. */
    firstIsBeforeMount: (() => {
      const root = view.querySelector('#skills-root');
      const h1 = h1s[0];
      if (!root || !h1) return false;
      return !!(h1.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING);
    })()
  };
});
note('#/module/skills-guide h1s: ' + JSON.stringify(seen));
ok('the module actually mounted', seen.mounted);
ok('the page has exactly one h1', seen.count === 1, 'count ' + seen.count + ' ' + JSON.stringify(seen.texts));
ok('the h1 names the module', /skills? guide/i.test(seen.texts[0] || ''), JSON.stringify(seen.texts[0]));
ok('the h1 comes before the mounted content', seen.firstIsBeforeMount);
ok('the h1 carries a copy key like every other page title', /^module:skills-guide:title$/.test(seen.keys[0] || ''),
  JSON.stringify(seen.keys[0]));

/* The comparison that says this is a defect and not a choice: every other module page has one. */
await goto(page, '#/module/shoutouts');
await page.waitForTimeout(900);
const other = await page.evaluate(() => document.querySelectorAll('#view h1').length);
ok('a module page that was already right still has exactly one', other === 1, 'count ' + other);

await browser.close();
