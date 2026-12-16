/* ITEM 3 — ERR-002, the global error handler.
   Nothing in assets/js listened for an uncaught error or an unhandled rejection, so anything
   that threw while a page was being drawn left the member on an empty white column under a
   working header.
   Three questions: does a throw over a blank #view paint the shared error state; does it paint
   ONCE; and does it leave a page that is already up alone. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

const TITLE = 'item 3 — global error handler (ERR-002)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/home');

/* A page that IS painted must be left alone — the worse of the two failures is replacing what
   somebody is reading with an error screen. */
await page.evaluate(() => { Promise.reject(new Error('probe: boom over a painted page')); });
await page.waitForTimeout(600);
const painted = await page.evaluate(() => ({
  errors: document.querySelectorAll('#view .state-error').length,
  hasContent: !!document.querySelector('#view').textContent.trim()
}));
ok('a throw over a page that is already up changes nothing', painted.errors === 0 && painted.hasContent,
  'state-error count ' + painted.errors);

/* Now the case this exists for: the outlet is empty, and something throws. */
await page.evaluate(() => {
  document.getElementById('view').textContent = '';
  Promise.reject(new Error('probe: boom during a render'));
});
await page.waitForTimeout(700);
const crashed = await page.evaluate(() => {
  const err = document.querySelector('#view .state-error');
  return {
    count: document.querySelectorAll('#view .state-error').length,
    role: err ? err.getAttribute('role') : null,
    head: err ? (err.querySelector('h3') || {}).textContent || '' : '',
    body: err ? (err.querySelector('p') || {}).textContent || '' : '',
    button: err ? (err.querySelector('button') || {}).textContent || '' : '',
    reference: err ? ([...err.querySelectorAll('p')].map(p => p.textContent).find(t => /^Reference:/.test(t)) || '') : ''
  };
});
note('after a rejection over a blank #view: ' + JSON.stringify(crashed));
ok('an unhandled rejection over a blank #view paints the error state', crashed.count === 1, 'count ' + crashed.count);
ok('it says what happened', /^Something Went Wrong\.?$/i.test((crashed.head || '').trim()), JSON.stringify(crashed.head));
ok('it says what to do', /^Reload the page\.$/i.test((crashed.body || '').trim()), JSON.stringify(crashed.body));
ok('it is announced (role=alert)', crashed.role === 'alert', String(crashed.role));
ok('it offers a Reload button', /^reload$/i.test((crashed.button || '').trim()), JSON.stringify(crashed.button));
ok('the Mock returns no request id, so there is no reference line', crashed.reference === '',
  JSON.stringify(crashed.reference));

/* NEVER LOOP. A second throw — including one thrown by the painting itself — must not paint
   the error state AGAIN. Counting nodes cannot see that: mounting replaces the outlet, so a
   handler that repaints every time still shows exactly one. The node itself is marked, and
   the mark surviving is what proves nothing was drawn a second time. */
await page.evaluate(() => {
  document.querySelector('#view .state-error').setAttribute('data-probe-mark', 'first');
  Promise.reject(new Error('probe: a second boom'));
  setTimeout(() => { throw new Error('probe: a third boom'); }, 0);
});
await page.waitForTimeout(700);
const again = await page.evaluate(() => ({
  count: document.querySelectorAll('#view .state-error').length,
  sameNode: !!document.querySelector('#view .state-error[data-probe-mark="first"]')
}));
ok('it paints once, however many things throw after it', again.count === 1 && again.sameNode,
  'count ' + again.count + ', the first node ' + (again.sameNode ? 'survived' : 'was replaced'));

/* THE LOOP ITSELF. An error thrown BY the painting leaves #view blank again, and a handler
   that only asks "is the view blank" would paint, throw, and paint for ever. The blank view
   is reproduced by hand here, so the door has to be shut by the flag and by nothing else. */
await page.evaluate(() => {
  document.getElementById('view').textContent = '';
  Promise.reject(new Error('probe: a boom while the error state was being drawn'));
});
await page.waitForTimeout(700);
const relit = await page.evaluate(() => document.querySelectorAll('#view .state-error').length);
ok('an error thrown while painting the error does not start it again', relit === 0, 'count ' + relit);

/* AN UNCAUGHT THROW, not only a rejection. A fresh document, because the once-only flag has
   already fired on this one and would hide whether the second listener exists at all. */
await page.reload({ timeout: 60000 });
await page.waitForSelector('header.site-header', { timeout: 30000 });
await page.waitForTimeout(1200);
if (await page.$('#spot-ov:not(.hide)')) { await page.click('#spot-skip'); await page.waitForTimeout(500); }
await page.evaluate(() => {
  document.getElementById('view').textContent = '';
  setTimeout(() => { throw new Error('probe: uncaught inside a render'); }, 0);
});
await page.waitForTimeout(700);
const uncaught = await page.evaluate(() => {
  const err = document.querySelector('#view .state-error');
  return { count: document.querySelectorAll('#view .state-error').length,
           head: err ? (err.querySelector('h3') || {}).textContent || '' : '' };
});
note('after an uncaught throw over a blank #view: ' + JSON.stringify(uncaught));
ok('an uncaught error over a blank #view paints the error state too', uncaught.count === 1,
  'count ' + uncaught.count + ' head ' + JSON.stringify(uncaught.head));

await browser.close();
