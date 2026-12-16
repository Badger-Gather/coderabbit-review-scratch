/* SHOTS — the screenshot-and-style rig for the 27 August refresh run.
   =============================================================================
   Walks every address in gates/routes.json in the folded preview, signed in as the demo
   director, at two widths, and writes for each: a full-page PNG and a per-element dump of
   the rendered rectangle plus the computed properties that decide what a member sees.
   `_run/shotdiff.py before after` then says, for each address, whether the two are the same
   and if not exactly which element and which property moved.

   WHY BOTH. A screenshot is what he would see and it catches the things a style dump cannot
   name (a gradient that rendered wrong, a font that fell back). The style dump names the
   property, which a picture cannot, and it reaches below the fold and inside `overflow:auto`
   panes a picture cannot. Phases B and C of the port plan are "pixel-identical" and "invisible
   by definition" — this is the instrument that makes those claims measurable.

   DETERMINISM IS THE WHOLE VALUE. Three things on this site vary between visits and each is
   pinned here, so a diff can only come from the stylesheet: the clock (the greeting and the
   evening tint read the hour, the events page reads the date), Math.random (the page
   watermark picks a landmark at random every visit), and every animation (finished before
   the shot; the shot itself is taken with animations disabled). The rig is calibrated by
   running it twice on the same tree and requiring zero differences — see RUN-LOG.md.

   Run:  node _run/shots.mjs --out <dir> [--routes '#/,#/home'] [--widths 1280,390] [--no-fold]
         BSI_ROOT=<package> node _run/shots.mjs --out <dir>
   Prints one line per address and a tally; exits 0. The stdout is the result.            */

import { chromium } from 'playwright';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

/* ------------------------------------------------------------------------------ arguments */
const args = process.argv.slice(2);
const arg = (name, dflt) => { const i = args.indexOf(name); return i > -1 && args[i + 1] ? args[i + 1] : dflt; };
const OUT = resolve(arg('--out', join(ROOT, '_run', 'shots', 'latest')));
const WIDTHS = arg('--widths', '1280,390').split(',').map(Number);
const NO_FOLD = args.includes('--no-fold');
let ROUTES = JSON.parse(readFileSync(join(ROOT, 'gates', 'routes.json'), 'utf8')).routes.slice();
if (arg('--routes', '')) ROUTES = arg('--routes', '').split(',').map(s => s.trim()).filter(Boolean);
/* Frozen at a weekday afternoon in the academic year the demo seed belongs to. Any date would
   do; what matters is that every run in this project uses the SAME one. */
const FIXED_TIME = new Date('2026-08-27T14:00:00-05:00');

mkdirSync(OUT, { recursive: true });
for (const w of WIDTHS) mkdirSync(join(OUT, String(w)), { recursive: true });

/* ------------------------------------------------------------------------------ fold */
if (!NO_FOLD) {
  execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
if (!existsSync(PREVIEW)) { console.log('shots: no preview to measure — fold failed and nothing was on disk'); process.exit(0); }
const previewHash = createHash('md5').update(readFileSync(PREVIEW)).digest('hex');
const FILE = 'file://' + PREVIEW;
const slug = r => r.replace(/^#\//, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '') || 'root';

/* ------------------------------------------------------------------------------ the dump
   One evaluate per address. Every element in <body> that is not a script or style, in
   document order, with its rectangle (rounded to a quarter pixel) and the computed values of
   the properties below. Selector paths are positional so the same element gets the same name
   in both runs even when its classes change (a class rename is exactly what a merge does).
   Long background-image data URIs are replaced by a hash so the file stays readable. */
const DUMP = () => {
  const PROPS = ['display', 'visibility', 'opacity', 'position',
    'color', 'background-color', 'background-image', 'background-size', 'background-position', 'background-attachment',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'box-shadow', 'outline-width', 'outline-style', 'outline-color', 'outline-offset',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform',
    'text-decoration-line', 'text-align', 'white-space', 'overflow-x', 'overflow-y',
    'width', 'height', 'min-height', 'max-width', 'gap', 'filter', 'transform', 'z-index', 'fill', 'stroke'];
  const path = el => {
    const parts = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      let i = 1; for (let s = n.previousElementSibling; s; s = s.previousElementSibling) i++;
      parts.unshift(n.tagName.toLowerCase() + ':' + i);
    }
    return parts.join('>');
  };
  const q = v => Math.round(v * 4) / 4;
  const out = [];
  const seenImg = {};
  for (const el of document.body.querySelectorAll('*')) {
    const t = el.tagName;
    if (t === 'SCRIPT' || t === 'STYLE' || t === 'TEMPLATE' || t === 'NOSCRIPT') continue;
    /* The rig's own pins leave nothing in the DOM, but a route's toast or the tour would. */
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const props = [];
    for (const p of PROPS) {
      let v = cs.getPropertyValue(p);
      if (p === 'background-image' && v.length > 120) {
        v = v.replace(/url\("data:[^"]{40,}"\)/g, m => {
          if (!seenImg[m]) { let h = 0; for (let i = 0; i < m.length; i++) h = (h * 31 + m.charCodeAt(i)) >>> 0; seenImg[m] = 'url(data#' + h.toString(16) + ')'; }
          return seenImg[m];
        });
      }
      props.push(v);
    }
    out.push(path(el) + '\t' + [q(r.x), q(r.y), q(r.width), q(r.height)].join(',') + '\t' +
      (el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 4).join('.') : '') +
      '\t' + props.join('|'));
  }
  return { rows: out, h: document.documentElement.scrollHeight, title: document.title,
    text: (document.getElementById('view') || document.body).innerText.replace(/\s+/g, ' ').trim().slice(0, 200) };
};

/* ------------------------------------------------------------------------------ browser */
let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch (e) { browser = await chromium.launch(); }

const manifest = { generated: new Date().toISOString(), root: ROOT, previewHash, widths: WIDTHS, routes: ROUTES, results: {} };
let shots = 0, failures = 0;

for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/Chicago' });
  await ctx.clock.setFixedTime(FIXED_TIME);
  await ctx.addInitScript(() => {
    /* A seeded generator so the page watermark, and anything else that draws lots, draws the
       same lot every run. Restarted per page load, which is once per width. */
    let s = 20260827;
    Math.random = function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).split('\n')[0]));

  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', ADMIN);
  await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 }).catch(() => {});
  }
  const signedIn = await page.evaluate(() => !document.getElementById('in-user')).catch(() => false);
  if (!signedIn) { console.log(`shots: SIGN-IN FAILED at ${width}px — every address below is signed out`); failures++; }

  for (const r of ROUTES) {
    const key = `${width}/${slug(r)}`;
    try {
      /* Leave the previous route entirely before arriving, so a route that is the same as
         the one before still re-renders. */
      await page.evaluate(h => { location.hash = h; }, r);
      await page.waitForFunction(h => location.hash === h || (h === '#/' && (location.hash === '' || location.hash === '#/')), r, { timeout: 8000 }).catch(() => {});
      await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 4000 }).catch(() => {});
      /* The bookmark's wave is 450ms delay + 1500ms; the settle waits past it so the dump reads
         the resting transform, and the screenshot disables animations besides. */
      await page.waitForTimeout(r.indexOf('skills') > -1 ? 2600 : 2100);
      /* Any toast still fading is a difference that is not the stylesheet's. */
      await page.evaluate(() => { for (const t of document.querySelectorAll('.toast')) t.remove(); });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);
      const png = join(OUT, String(width), slug(r) + '.png');
      await page.screenshot({ path: png, fullPage: true, animations: 'disabled', caret: 'hide' });
      const d = await page.evaluate(DUMP);
      writeFileSync(join(OUT, String(width), slug(r) + '.tsv'), d.rows.join('\n') + '\n');
      manifest.results[key] = { route: r, width, elements: d.rows.length, scrollHeight: d.h, text: d.text, errors: errors.splice(0) };
      shots++;
      console.log(`  ${String(width).padStart(4)}  ${r.padEnd(42)} ${String(d.rows.length).padStart(5)} elements  ${String(d.h).padStart(6)}px`);
    } catch (e) {
      failures++;
      manifest.results[key] = { route: r, width, failed: String(e && e.message ? e.message : e).split('\n')[0].slice(0, 200) };
      console.log(`  ${String(width).padStart(4)}  ${r.padEnd(42)} FAILED ${manifest.results[key].failed}`);
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`\nshots: ${shots} address-widths captured, ${failures} failed, preview ${previewHash.slice(0, 12)} → ${OUT}`);
