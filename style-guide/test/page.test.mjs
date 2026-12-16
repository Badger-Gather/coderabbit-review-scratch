/* Proves the PAGE half in a real browser: what renders, what the pencil does, what the panel
   refuses, what gets posted. Nothing reaches the network — Drive and the editor service are
   both routed. */
import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { existsSync, readFileSync } from 'fs';
import { extname, join } from 'path';
import assert from 'assert';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const ID = '1UwZ3Wu99d1fUIhAoiZ8H1roEsqNBE3tx';
const CANON = (w) => `https://lh3.googleusercontent.com/d/${ID}=w${w}`;
const PNG = readFileSync(join(ROOT, 'images/LOGO.png'));

let CONTENT = { text: {}, images: {}, adds: {} };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
               '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = createServer(async (req, res) => {
  const p = decodeURI(req.url.split('?')[0]);
  if (p === '/content.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(CONTENT)); }
  if (p === '/history.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('[]'); }
  const f = join(ROOT, p === '/' ? 'index.html' : p);
  if (!existsSync(f)) { res.writeHead(404); return res.end(''); }
  res.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' });
  res.end(await readFile(f));
});
await new Promise(r => srv.listen(8731, '127.0.0.1', r));

const results = [];
const check = (n, fn) => { try { fn(); results.push(['PASS', n]); } catch (e) { results.push(['FAIL', n, e.message.split('\n')[0]]); } };

const exe = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
const browser = await chromium.launch({ executablePath: exe });

let posted = [];
let workerReply = { ok: true, committed: ['content.json'], imagesSaved: [], imagesRejected: [] };
let deadDrive = false;
let hangDrive = false;

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('requestfailed', r => {
    const u = r.url();
    const mine = u.startsWith('http://127.0.0.1:8731') || u.startsWith('https://lh3.') || u.startsWith('https://bs-style-editor');
    if (mine && !deadDrive) errs.push('requestfailed: ' + u + ' ' + ((r.failure() || {}).errorText || ''));
  });
  await page.route('https://lh3.googleusercontent.com/**', route => {
    if (hangDrive) return;                       // never settles: neither onload nor onerror fires
    if (deadDrive) return route.abort('failed');
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
  });
  await page.route('https://bs-style-editor.nicholas-9d9.workers.dev/**', route => {
    const b = JSON.parse(route.request().postData() || '{}');
    posted.push(b);
    if (b.action === 'verify') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(workerReply) });
  });
  await page.goto('http://127.0.0.1:8731/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  return { ctx, page, errs };
}
async function signIn(page) {
  await page.click('#cmsEdit');
  await page.fill('#cmsEmail', 'nicholas@badgersupports.org');
  await page.fill('#cmsPw', 'x');
  await page.click('#cmsUnlock');
  await page.waitForSelector('.cmsBar', { timeout: 5000 });
  await page.waitForTimeout(250);
}

/* ---------- A: read-only render ---------- */
CONTENT = { text: {}, images: { WEEK: 'images/VOICE.jpg', ASM: { src: CANON(800) } }, adds: {} };
let { ctx, page, errs } = await open();
check('page loads with no console or page errors', () => assert.deepStrictEqual(errs, [], JSON.stringify(errs)));
let n = await page.locator('.cmsImgPencil').count();
check('0 pencils before edit mode', () => assert.strictEqual(n, 0));
let weekSrc = await page.getAttribute('[data-cms-img="WEEK"]', 'src');
check('a LEGACY STRING override still renders (history restores hand back strings)', () =>
  assert.ok(/VOICE\.jpg$/.test(weekSrc), weekSrc));
let asm = await page.evaluate(() => { const e = document.querySelector('[data-cms-img="ASM"]'); return { src: e.src, nw: e.naturalWidth }; });
check('an OBJECT override renders and actually paints', () => {
  assert.strictEqual(asm.src, CANON(800));
  assert.ok(asm.nw > 2, 'naturalWidth ' + asm.nw);
});
await ctx.close();

/* ---------- B: a dead link falls back to the shipped file ---------- */
deadDrive = true;
CONTENT = { text: {}, images: { CC: { src: CANON(400) } }, adds: {} };
({ ctx, page, errs } = await open());
await page.waitForTimeout(900);
let off = await page.evaluate(() => { const e = document.querySelector('[data-cms-img="OFFICE"]'); return { src: e.src, nw: e.naturalWidth }; });
check('a dead address falls back to the picture that ships with the page', () => {
  assert.ok(/images\/OFFICE.jpg$/.test(off.src), off.src);
  assert.ok(off.nw > 2, 'naturalWidth ' + off.nw);
});
await ctx.close();
deadDrive = false;

/* ---------- C: edit mode ---------- */
CONTENT = { text: {}, images: {}, adds: {} };
({ ctx, page, errs } = await open());
await signIn(page);
const geo = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('[data-cms-img]')];
  const pens = [...document.querySelectorAll('.cmsImgPencil')];
  let offImage = 0, wrong = 0; const offNames = [];
  imgs.forEach(im => {
    const p = im.parentElement.querySelector(':scope > [data-cms-pencil="' + im.getAttribute('data-cms-img') + '"]');
    if (!p) { wrong++; return; }
    const a = im.getBoundingClientRect(), b = p.getBoundingClientRect();
    if (Math.round(b.width) !== 44 || Math.round(b.height) !== 44) wrong++;
    const overlap = b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
    if (!overlap) { offImage++; offNames.push(im.getAttribute('data-cms-img') + ' img@' + Math.round(a.left) + ',' + Math.round(a.top) + ' ' + Math.round(a.width) + 'x' + Math.round(a.height) + ' pen@' + Math.round(b.left) + ',' + Math.round(b.top) + ' parent=' + im.parentElement.className); }
  });
  return { imgs: imgs.length, pens: pens.length, offImage, wrong, off: offNames,
           inputs: document.querySelectorAll('input[type=file]').length };
});
check('one 44x44 pencil per stamped picture', () => {
  assert.strictEqual(geo.pens, geo.imgs, `${geo.pens} pencils for ${geo.imgs} pictures`);
  assert.strictEqual(geo.wrong, 0, geo.wrong + ' pencils missing or the wrong size');
});
check('every pencil sits on its own picture', () => assert.strictEqual(geo.offImage, 0, geo.offImage + ' off: ' + JSON.stringify(geo.off)));
check('NO file input exists anywhere in edit mode', () => assert.strictEqual(geo.inputs, 0));
const focusable = await page.evaluate(() => {
  const p = document.querySelector('.cmsImgPencil'); p.focus();
  return { tag: p.tagName, focused: document.activeElement === p, label: p.getAttribute('aria-label') };
});
check('the pencil is a real button, focusable, and names its picture', () => {
  assert.strictEqual(focusable.tag, 'BUTTON');
  assert.ok(focusable.focused);
  assert.ok(/picture \w+/.test(focusable.label), focusable.label);
});

/* ---------- D: the panel and its three refusals ---------- */
await page.evaluate(() => document.querySelector('[data-cms-pencil="ASM"]').click());
await page.waitForSelector('.cmsImgCard');
const head = await page.textContent('.cmsImgCard .cmsP');
check('the panel names the picture and the width it will ask Drive for', () => {
  assert.ok(head.includes('ASM'), head);
  assert.ok(head.includes('800 px'), head);
});
async function refuse(v) {
  await page.fill('#cmsImgUrl', v);
  await page.click('#cmsImgUse');
  await page.waitForTimeout(120);
  return (await page.textContent('#cmsImgErr')).trim();
}
let m1 = await refuse('');
check('an empty address is refused by name', () => assert.match(m1, /Paste an address first/));
let m2 = await refuse('http://drive.google.com/file/d/' + ID + '/view');
check('a plain http address is refused by name', () => assert.match(m2, /start with https/));
let m3 = await refuse('https://images.example.com/photo.jpg');
check('a host off the allow-list is refused and the allowed hosts are named', () => {
  assert.match(m3, /not allowed/);
  assert.match(m3, /lh3\.googleusercontent\.com/);
});

/* ---------- E: a good address, at the width this slot deserves ---------- */
await page.fill('#cmsImgUrl', `https://drive.google.com/file/d/${ID}/view?usp=share_link`);
await page.click('#cmsImgUse');
await page.waitForTimeout(700);
const applied = await page.evaluate(() => {
  const e = document.querySelector('[data-cms-img="ASM"]');
  return { src: e.src, nw: e.naturalWidth, note: document.querySelector('#cmsImgNote').textContent };
});
check('a Drive share link is converted and painted at the chosen width', () => {
  assert.strictEqual(applied.src, CANON(800), applied.src);
  assert.ok(applied.nw > 2);
});
check('the panel reports the size that came back', () => assert.match(applied.note, /Loaded, \d+×\d+/));

/* the width is per-slot, not a constant: WEEK is drawn at 150 px, so it asks for 400 */
await page.click('#cmsImgCancel');
await page.evaluate(() => document.querySelector('[data-cms-pencil="WEEK"]').click());
await page.fill('#cmsImgUrl', `https://drive.google.com/file/d/${ID}/view`);
await page.click('#cmsImgUse');
await page.waitForTimeout(700);
const wk = await page.getAttribute('[data-cms-img="WEEK"]', 'src');
check('a small picture asks for 400, not the 1200 default', () => assert.strictEqual(wk, CANON(400), wk));
await page.click('#cmsImgCancel');

/* ---------- F: what gets posted ---------- */
posted = [];
workerReply = { ok: true, committed: ['content.json'], imagesSaved: ['ASM', 'WEEK'], imagesRejected: [] };
await page.click('#cmsSave');
await page.waitForTimeout(400);
const body = posted[posted.length - 1];
check('the save posts addresses, never bytes', () => {
  assert.deepStrictEqual(body.images.ASM, { src: CANON(800) });
  assert.deepStrictEqual(body.images.WEEK, { src: CANON(400) });
  assert.strictEqual(JSON.stringify(body).includes('b64'), false);
});
let st = await page.textContent('#cmsStatus');
check('a clean save says saved', () => assert.match(st, /Saved/));

/* ---------- G: an old editor service must not read as success ---------- */
await page.evaluate(() => document.querySelector('[data-cms-pencil="OFFICE"]').click());
await page.fill('#cmsImgUrl', `https://drive.google.com/file/d/${ID}/view`);
await page.click('#cmsImgUse');
await page.waitForTimeout(700);
await page.click('#cmsImgCancel');
workerReply = { ok: true, committed: ['content.json'] };            // the service deployed today
await page.click('#cmsSave');
await page.waitForTimeout(400);
st = await page.textContent('#cmsStatus');
check('a service that drops pictures is reported, not read as saved', () => {
  assert.match(st, /NOT saved/);
  assert.match(st, /redeploy/i);
});

/* ---------- H: a refused picture is named ---------- */
workerReply = { ok: true, committed: ['content.json'], imagesSaved: [], imagesRejected: [{ key: 'CC', why: 'that host is not one this site will load a picture from' }] };
await page.click('#cmsSave');
await page.waitForTimeout(400);
st = await page.textContent('#cmsStatus');
check('a picture the service refused is named back to the editor', () => assert.match(st, /CC \(/));

/* ---------- I: a hang is not an error ---------- */
if (!process.env.SKIP_HANG) {
hangDrive = true;
await page.evaluate(() => document.querySelector('[data-cms-pencil="DOGS"]').click());
await page.fill('#cmsImgUrl', `https://drive.google.com/file/d/${ID}/view`);
await page.click('#cmsImgUse');
await page.waitForTimeout(9000);
const hung = (await page.textContent('#cmsImgErr')).trim();
check('an address that never answers is reported after 8 seconds, not waited on forever', () => {
  assert.match(hung, /8 seconds/);
  assert.match(hung, /hang rather than a refusal/);
});
const stillEnabled = await page.isEnabled('#cmsImgUse');
check('the Use button comes back after a hang', () => assert.ok(stillEnabled));
await page.click('#cmsImgCancel');
hangDrive = false;
}

check('edit mode raised no console or page errors', () => assert.deepStrictEqual(errs, [], JSON.stringify(errs)));
await ctx.close();
await browser.close();
srv.close();

let bad = 0;
for (const [s, n, m] of results) { console.log(s.padEnd(5), n, m ? '— ' + m : ''); if (s === 'FAIL') bad++; }
console.log(`\nPAGE: ${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
