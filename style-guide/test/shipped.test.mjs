/* Proves the PAGE AS SHIPPED: every picture that moved to Drive is addressed from index.html,
   paints, and asks for a width computed here from the contract — and nothing on the page still
   points at a file that was removed. Expectations come from test/expected-images.json, written
   by hand from the Drive listing, never read back from the page. */
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { existsSync, readFileSync } from 'fs';
import { extname, join } from 'path';
import assert from 'assert';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const PNG = readFileSync(join(ROOT, 'images/LOGO.png'));
const EXPECT = JSON.parse(readFileSync(join(ROOT, 'test/expected-images.json'), 'utf8'));
const KEYS = Object.keys(EXPECT);
const canon = (k) => `https://lh3.googleusercontent.com/d/${EXPECT[k].id}=w${EXPECT[k].w}`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const missed = new Set();
const srv = createServer(async (req, res) => {
  const p = decodeURI(req.url.split('?')[0]);
  const f = join(ROOT, p === '/' ? 'index.html' : p);
  if (!existsSync(f)) { missed.add(p); res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' });
  res.end(await readFile(f));
});
await new Promise(r => srv.listen(8732, '127.0.0.1', r));

const results = [];
const check = (n, fn) => { try { fn(); results.push(['PASS', n]); } catch (e) { results.push(['FAIL', n, e.message.split('\n')[0]]); } };

const exe = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const served = new Set();
await page.route('https://lh3.googleusercontent.com/**', route => {
  served.add(route.request().url());
  route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
});
await page.goto('http://127.0.0.1:8732/index.html', { waitUntil: 'load' });
await page.waitForTimeout(1200);

const seen = await page.evaluate(() => {
  const m = {}; const local = [];
  document.querySelectorAll('img').forEach(el => {
    const raw = el.getAttribute('src') || '';
    if (/^images\//.test(raw)) local.push(raw);
    const k = el.getAttribute('data-cms-img'); if (!k) return;
    const r = el.getBoundingClientRect();
    if (!m[k]) m[k] = { src: el.src, drawn: 0, nw: el.naturalWidth, n: 0 };
    m[k].drawn = Math.max(m[k].drawn, Math.round(r.width));
    m[k].nw = Math.min(m[k].nw, el.naturalWidth);
    m[k].n++;
  });
  return { m, local: [...new Set(local)] };
});
const M = seen.m;
const LADDER = [400, 800, 1200, 1600, 2400];
const wantWidth = (drawn) => LADDER.find(w => w >= drawn * 2) || 2400;

check('every moved picture still has a slot on the page', () =>
  assert.deepStrictEqual(KEYS.filter(k => !M[k]), []));
check('every moved picture is addressed from index.html, at the expected Drive file', () =>
  assert.deepStrictEqual(KEYS.filter(k => M[k].src !== canon(k)).map(k => [k, M[k].src]), []));
check('every moved picture actually paints', () =>
  assert.deepStrictEqual(KEYS.filter(k => !(M[k].nw > 2)), []));
check('every width matches what the slot is actually drawn at', () =>
  assert.deepStrictEqual(KEYS.map(k => {
    const want = wantWidth(M[k].drawn);
    return EXPECT[k].w === want ? null : `${k}: drawn ${M[k].drawn} wants w${want}, has w${EXPECT[k].w}`;
  }).filter(Boolean), []));
check('every address was actually requested by the browser', () =>
  assert.deepStrictEqual(KEYS.filter(k => !served.has(canon(k))), []));
check('no two slots point at the same Drive file', () => {
  const ids = KEYS.map(k => EXPECT[k].id);
  assert.strictEqual(new Set(ids).size, ids.length);
});
check('nothing on the page still points at a removed file', () => {
  const gone = new Set(KEYS.map(k => EXPECT[k].was));
  assert.deepStrictEqual(seen.local.filter(s => gone.has(s)), []);
});
check('every picture still served from the repo resolves to a file that exists', () =>
  assert.deepStrictEqual([...missed], []));
check('the Recap post example has its own slot, separate from the two student photos', () => {
  assert.strictEqual(M.RECAP.n, 2);
  assert.strictEqual(M.RECAP_POST.n, 1);
  assert.notStrictEqual(EXPECT.RECAP.id, EXPECT.RECAP_POST.id);
});
check('the black-and-white flyer no longer shows the colour flyer', () =>
  assert.notStrictEqual(EXPECT.FLYER_BW.id, EXPECT.FLYER1.id));
check('content.json holds no picture override — the address lives in one place', () => {
  const c = JSON.parse(readFileSync(join(ROOT, 'content.json'), 'utf8'));
  assert.deepStrictEqual(Object.keys(c.images || {}), []);
});

console.log('slot · drawn · asked of Drive');
for (const k of KEYS) console.log('  ' + k.padEnd(11), String(M[k].drawn).padStart(4) + 'px in ' + M[k].n + ' place(s)  →  =w' + EXPECT[k].w);
console.log('');
await ctx.close(); await browser.close(); srv.close();
let bad = 0;
for (const [s, n, m] of results) { console.log(s.padEnd(5), n, m ? '— ' + m : ''); if (s === 'FAIL') bad++; }
console.log(`\nSHIPPED: ${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
