/* ITEM 3, the other half — the reference line, driven on ops/dev.mjs.
   The preview runs the Mock, which returns no header, so the folded probe can only prove the
   absence of a reference. This one drives the REAL function through ops/dev.mjs, so the id the
   crash screen prints is one netlify/functions/api.mjs actually minted and logged.
     PORT=8899 BOOTSTRAP_SECRET=local-build-key node ops/dev.mjs --seed
     node out/batch2/probes/item03_reference.mjs */
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { ok, note, report } from './lib.mjs';

const SITE = process.env.SITE || 'http://127.0.0.1:8899';
const USER = process.env.RIG_USER || 'director@wisc.edu';
const PW = process.env.RIG_PW || 'local-demo-1';
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const TITLE = 'item 3 — the request id, client and server together (ERR-002)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch { browser = await chromium.launch(); }
const page = await (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
page.on('dialog', d => d.dismiss().catch(() => {}));

/* Read the header off the wire as well, so the value on screen can be compared with a value
   the server demonstrably sent rather than with itself. */
const seen = [];
page.on('response', async r => {
  if (r.url().endsWith('/api')) { const id = r.headers()['x-request-id']; if (id) seen.push(id); }
});

await page.goto(SITE + '/#/signin', { timeout: 60000 });
await page.waitForSelector('#in-user', { timeout: 30000 });
await page.fill('#in-user', USER);
await page.fill('#in-pass', PW);
await page.click('#btn-signin');
await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
await page.waitForTimeout(1200);
if (await page.$('#spot-ov:not(.hide)')) { await page.click('#spot-skip'); await page.waitForTimeout(600); }

ok('the published bundle is talking to the real function', seen.length > 0, seen.length + ' /api replies carried x-request-id');
ok('every id the server sent looks like one', seen.every(x => /^[0-9a-f]{6}$/.test(x)), JSON.stringify(seen.slice(0, 4)));

await page.evaluate(() => {
  document.getElementById('view').textContent = '';
  Promise.reject(new Error('probe: boom during a render'));
});
await page.waitForTimeout(800);
const crash = await page.evaluate(() => {
  const err = document.querySelector('#view .state-error');
  return {
    head: err ? (err.querySelector('h3') || {}).textContent || '' : '',
    reference: err ? ([...err.querySelectorAll('p')].map(p => p.textContent).find(t => /^Reference:/.test(t)) || '') : ''
  };
});
note('the crash screen read: ' + JSON.stringify(crash));
ok('the crash screen paints on the published bundle too', /Something Went Wrong/i.test(crash.head), JSON.stringify(crash.head));
const shown = (crash.reference.match(/^Reference:\s*([0-9a-f]{6})$/) || [])[1] || '';
ok('it prints a reference', !!shown, JSON.stringify(crash.reference));
ok('the reference is an id the server sent on this page', seen.includes(shown),
  'shown ' + JSON.stringify(shown) + ', sent ' + JSON.stringify(seen.slice(-4)));
ok('it is the LAST one the server sent', shown === seen[seen.length - 1],
  'shown ' + shown + ', last sent ' + seen[seen.length - 1]);

await browser.close();
