/* ITEM 2 — ERR-001, the events error state.
   reload() sets S.error on a failed fetch and repaints; nothing read S.error, so a member whose
   `events` call failed was told "No Events Here Yet" — the site claiming there is nothing on,
   when in fact it could not ask.
   The probe fails the `events` action at the bridge, then lets it succeed and presses the
   button the error state offers. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

const TITLE = 'item 2 — events error state (ERR-001)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);

/* Fail `events` at the bridge — the same rejection a dead network gives reload(). */
await page.evaluate(() => {
  const host = window.BSI.host;
  window.__realApi = host.api.bind(host);
  window.__failEvents = true;
  host.api = function (action, payload) {
    if (window.__failEvents && action === 'events') return Promise.reject(new Error('probe: events is down'));
    return window.__realApi(action, payload);
  };
});

await goto(page, '#/events');
await page.waitForTimeout(1200);

const failed = await page.evaluate(() => {
  const view = document.getElementById('view');
  const err = view.querySelector('.state-error');
  const empty = view.querySelector('.empty:not(.state-error)');
  return {
    text: (view.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400),
    hasError: !!err,
    errorRole: err ? err.getAttribute('role') : null,
    errorHead: err ? (err.querySelector('h3') || {}).textContent || '' : '',
    errorBody: err ? (err.querySelector('p') || {}).textContent || '' : '',
    button: err ? (err.querySelector('button') || {}).textContent || '' : '',
    emptyHead: empty ? (empty.querySelector('h3') || {}).textContent || '' : '',
    cards: view.querySelectorAll('.ev-card, .ev-row, .ev-item').length
  };
});
note('view after the failed fetch: ' + JSON.stringify({ hasError: failed.hasError, errorHead: failed.errorHead, emptyHead: failed.emptyHead }));
ok('a failed events fetch paints the shared error state', failed.hasError, failed.hasError ? '' : 'the view shows: ' + failed.text.slice(0, 160));
ok('it names the failed action', /^Unable to Load Events\.?$/i.test((failed.errorHead || '').trim()), JSON.stringify(failed.errorHead));
ok('it offers the recovery', /try again/i.test(failed.errorBody || ''), JSON.stringify(failed.errorBody));
ok('it is announced (role=alert)', failed.errorRole === 'alert', String(failed.errorRole));
ok('it carries one retry button', /try again/i.test(failed.button || ''), JSON.stringify(failed.button));
ok('it does NOT claim there are no events', !/No Events Here Yet/i.test(failed.text), failed.text.slice(0, 120));

/* Let the action succeed and press the button the error state offered. */
await page.evaluate(() => { window.__failEvents = false; });
const pressed = await page.evaluate(() => {
  const b = document.querySelector('#view .state-error button');
  if (!b) return false;
  b.click();
  return true;
});
ok('the retry button is pressable', pressed);
await page.waitForTimeout(1500);
const after = await page.evaluate(() => {
  const view = document.getElementById('view');
  return {
    stillError: !!view.querySelector('.state-error'),
    rows: view.querySelectorAll('.evr-rail li, details.ev-month').length,
    text: (view.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)
  };
});
note('view after a successful retry: ' + JSON.stringify(after));
ok('a successful retry clears the error state', !after.stillError);
ok('a successful retry paints the list', after.rows > 0, 'rows=' + after.rows);

await browser.close();
