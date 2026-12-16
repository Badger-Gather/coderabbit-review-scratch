/* ITEM 1 — R-15, the skip link.
   Signed in on #/home, ONE Tab from the top of the document must land on the skip link, and
   Enter on it must move focus into #view.
   Asserted from the contract, not from the code: the link is the first focusable thing in the
   document, it says "Skip to content", and activating it moves the CARET, not just the scroll. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

process.on('exit', () => report('item 1 — skip link (R-15)'));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report('item 1 — skip link (R-15)'); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/home');

/* RELOAD FIRST, and do nothing else before the Tab. Clicking anything — the walkthrough's
   Skip, for instance — moves the sequential-focus starting point to that element, so "Tab once"
   measured after a click is not the keyboard user's first Tab. A fresh document with no click
   on it is. The device stays signed in across the reload, which is the point of remembering it. */
await page.reload({ timeout: 60000 });
await page.waitForSelector('header.site-header', { timeout: 30000 });
await page.waitForTimeout(1200);
if (await page.$('#spot-ov:not(.hide)')) {
  await page.click('#spot-skip');
  await page.waitForTimeout(600);
  await page.reload({ timeout: 60000 });
  await page.waitForSelector('header.site-header', { timeout: 30000 });
  await page.waitForTimeout(1200);
}
await page.keyboard.press('Tab');

const first = await page.evaluate(() => {
  const a = document.activeElement;
  if (!a) return null;
  return { tag: a.tagName, cls: a.className || '', text: (a.textContent || '').trim(), href: a.getAttribute('href') || '' };
});
note('after one Tab the focused element is: ' + JSON.stringify(first));
ok('one Tab from the top focuses the skip link', !!first && /\bskip-link\b/.test(first.cls),
  first ? first.tag + '.' + first.cls : 'nothing was focused');
ok('the skip link says "Skip to content"', !!first && /^skip to content$/i.test(first.text),
  first ? JSON.stringify(first.text) : '(no element)');
ok('the skip link points at #view', !!first && first.href === '#view', first ? first.href : '(no element)');

/* Enter must MOVE FOCUS. A bare in-page anchor scrolls and leaves focus on the link unless the
   target can take focus, which is the half of R-15 that is easy to ship broken. */
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
const after = await page.evaluate(() => {
  const a = document.activeElement;
  const view = document.getElementById('view');
  return {
    id: a ? (a.id || '') : '',
    tag: a ? a.tagName : '',
    insideView: !!(a && view && (a === view || view.contains(a))),
    viewTabindex: view ? view.getAttribute('tabindex') : null
  };
});
note('after Enter the focused element is: ' + JSON.stringify(after));
ok('#view can take focus', after.viewTabindex !== null, 'tabindex=' + after.viewTabindex);
ok('Enter on the skip link moves focus into #view', after.insideView, after.tag + '#' + after.id);

await browser.close();
