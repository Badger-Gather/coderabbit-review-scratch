/* Proves the SERVER half: what it stores, what it refuses, and what it no longer writes.
   Every GitHub call is stubbed, so what the Worker tried to PUT is the assertion. */
import { readFileSync } from 'fs';
import assert from 'assert';

const src = readFileSync(new URL('../worker.js', import.meta.url), 'utf8');
const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const worker = mod.default;

const PW = 'letmein';
let puts = [];
const files = {
  'content.json': { sha: 'c1', text: JSON.stringify({ text: {}, images: {}, adds: {} }) },
  'history.json': { sha: 'h1', text: '[]' },
  'signins.jsonl': { sha: 's1', text: '' }
};
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const path = decodeURI(u.split('/contents/')[1] || '').split('?')[0];
  if ((opts.method || 'GET') === 'GET') {
    const f = files[path];
    if (!f) return new Response('', { status: 404 });
    return new Response(JSON.stringify({ sha: f.sha, content: Buffer.from(f.text, 'utf8').toString('base64') }), { status: 200 });
  }
  const body = JSON.parse(opts.body);
  puts.push({ path, body });
  files[path] = { sha: 'x', text: Buffer.from(body.content, 'base64').toString('utf8') };
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

async function save(images) {
  puts = [];
  const req = new Request('https://w/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': 'https://style.badgersupports.org' },
    body: JSON.stringify({ password: PW, email: 'x@badgersupports.org', texts: {}, images, adds: {} })
  });
  const res = await worker.fetch(req, { GH_TOKEN: 'tok', EDIT_PASSWORD: PW });
  return { res: await res.json(), puts, content: JSON.parse(files['content.json'].text) };
}

const results = [];
const check = (name, fn) => { try { fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); } };
const ID = '1UwZ3Wu99d1fUIhAoiZ8H1roEsqNBE3tx';

/* 1 — a raw Drive share link is converted and stored as an object */
let r = await save({ WEEK: { src: `https://drive.google.com/file/d/${ID}/view?usp=share_link` } });
check('raw Drive link is normalised to the lh3 form', () =>
  assert.strictEqual(r.content.images.WEEK.src, `https://lh3.googleusercontent.com/d/${ID}=w1200`));
check('stored shape is an object carrying src', () =>
  assert.strictEqual(typeof r.content.images.WEEK, 'object'));

/* 2 — THE WIDTH THE PAGE CHOSE SURVIVES. This is the regression that would be silent. */
r = await save({ ASM: { src: `https://lh3.googleusercontent.com/d/${ID}=w400` } });
check('a canonical address keeps the width the page chose', () =>
  assert.strictEqual(r.content.images.ASM.src, `https://lh3.googleusercontent.com/d/${ID}=w400`));

/* 3 — three refusals, each named */
r = await save({ A: { src: 'https://evil.example.com/x.jpg' } });
check('a host off the allow-list is refused, not stored', () => {
  assert.deepStrictEqual(r.res.imagesSaved, []);
  assert.match(r.res.imagesRejected[0].why, /host/);
  assert.strictEqual(r.content.images.A, undefined);
});
r = await save({ B: { src: 'http://drive.google.com/file/d/' + ID + '/view' } });
check('a plain http address is refused', () => assert.match(r.res.imagesRejected[0].why, /https:\/\//));
r = await save({ C: { src: '' } });
check('an empty address is refused', () => assert.match(r.res.imagesRejected[0].why, /no address/));

/* 4 — the upload path is gone: base64 is refused, and NO file is written under images/ */
r = await save({ D: { name: 'x.jpg', ext: 'jpg', b64: 'iVBORw0KGgo=' } });
check('base64 is refused rather than silently skipped', () =>
  assert.strictEqual(r.res.imagesRejected.length, 1));
check('no file is ever committed under images/', () =>
  assert.strictEqual(r.puts.filter(p => p.path.startsWith('images/')).length, 0));

/* 5 — imagesSaved is always present, so the page can tell an old service from an empty save */
r = await save({});
check('imagesSaved is present even when nothing was sent', () =>
  assert.ok(Array.isArray(r.res.imagesSaved)));

/* 6 — a legacy string value still normalises (history.json restores hand back strings) */
r = await save({ E: `https://drive.google.com/file/d/${ID}/view` });
check('a bare string address is accepted and upgraded to the object shape', () =>
  assert.strictEqual(r.content.images.E.src, `https://lh3.googleusercontent.com/d/${ID}=w1200`));

let bad = 0;
for (const [s, n, m] of results) { console.log(s.padEnd(5), n, m ? '— ' + m : ''); if (s === 'FAIL') bad++; }
console.log(`\nWORKER: ${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
