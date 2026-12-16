/* HAND-CHECKS — phase I of the 27 August port plan, the four things automation is weakest at,
   captured as pictures for a person to look at:
     1  focus visibility on the new surfaces — Tab through the first controls on Home, the
        People band, an admin pane and a dialog, one screenshot per stop
     2  the editor overlay under the new look — enter edit mode on Home and on Resources
     3  print — Home, a legal page and the Skills Guide under print media emulation
     4  the evening tint — the sign-in page with the clock at 20:00 and at 14:00
   Writes PNGs to --out and a short index of what each one is. Nothing here asserts; the
   assertion is a person reading the pictures, which is the point of a hand-check.

   node _run/handchecks.mjs --out <dir>                                                    */
import { chromium } from 'playwright';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 && args[i + 1] ? args[i + 1] : d; };
const OUT = resolve(arg('--out', join(ROOT, '_run', 'shots', 'handchecks')));
mkdirSync(OUT, { recursive: true });
if (!args.includes('--no-fold')) execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW], { cwd: ROOT, stdio: 'ignore' });
const FILE = 'file://' + PREVIEW;
const index = [];
const shot = async (page, name, what, opts = {}) => {
  const p = join(OUT, name + '.png');
  await page.screenshot({ path: p, animations: 'disabled', caret: 'hide', ...opts });
  index.push(`${name}.png — ${what}`);
  console.log('  ' + name + '  ' + what);
};

const browser = await chromium.launch();
async function fresh(time, width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/Chicago' });
  await ctx.clock.setFixedTime(new Date(time));
  await ctx.addInitScript(() => { let s = 7; Math.random = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  return { ctx, page };
}
async function signin(page) {
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', 'director@wisc.edu');
  await page.fill('#in-pass', '654321');
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) { await page.click('#spot-skip'); await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 }).catch(() => {}); }
}
async function go(page, h, wait = 1500) {
  await page.evaluate(x => { location.hash = x; }, h);
  await page.waitForTimeout(wait);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/* ---- 4  the evening tint (signed out, the one screen the clock tints) ------------------- */
console.log('evening tint');
for (const [label, time] of [['1400', '2026-08-27T14:00:00-05:00'], ['2000', '2026-08-27T20:00:00-05:00']]) {
  const { ctx, page } = await fresh(time);
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.waitForTimeout(2200);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor + ' / body.is-evening=' + document.body.classList.contains('is-evening'));
  await shot(page, `evening-${label}`, `sign-in at ${label.slice(0, 2)}:00 — body background ${bg}`);
  await ctx.close();
}

/* ---- 1  focus visibility --------------------------------------------------------------- */
console.log('focus rings');
{
  const { ctx, page } = await fresh('2026-08-27T14:00:00-05:00');
  await signin(page);
  for (const [h, tabs, name] of [['#/home', 6, 'home'], ['#/module/people', 5, 'people'], ['#/resources', 5, 'resources'], ['#/admin/contacts', 5, 'admin-contacts'], ['#/events', 5, 'events']]) {
    await go(page, h);
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
    for (let i = 1; i <= tabs; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(120);
      const desc = await page.evaluate(() => {
        const a = document.activeElement; if (!a) return 'nothing';
        const cs = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        return `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}${a.className && typeof a.className === 'string' ? '.' + a.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${(a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 30)}" outline ${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} offset ${cs.outlineOffset} at y${Math.round(r.y)}`;
      });
      const y = await page.evaluate(() => { const a = document.activeElement; const r = a ? a.getBoundingClientRect() : null; return r ? Math.max(0, r.y + window.scrollY - 200) : 0; });
      await page.evaluate(yy => window.scrollTo(0, yy), y);
      await page.waitForTimeout(80);
      await shot(page, `focus-${name}-${i}`, `${h} Tab ×${i}: ${desc}`);
    }
  }
  await ctx.close();
}

/* ---- 2  the editor overlay ------------------------------------------------------------- */
console.log('editor overlay');
{
  const { ctx, page } = await fresh('2026-08-27T14:00:00-05:00');
  await signin(page);
  for (const [h, name] of [['#/home', 'home'], ['#/resources', 'resources'], ['#/module/people', 'people']]) {
    await go(page, h);
    /* The intranet renders its own Edit control (#btn-edit.edit-fab, index.html:424; the
       editor's fallback .el-editbtn is off because app.js passes ownButton:true). */
    const btn = await page.$('#btn-edit:not(.hide), .el-editbtn');
    if (!btn) { index.push(`editor-${name}: NO visible #btn-edit on ${h}`); console.log('  no edit button on ' + h); continue; }
    await btn.click().catch(() => {});
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => 'body.el-editing=' + document.body.classList.contains('el-editing') + ' el-ui nodes=' + document.querySelectorAll('.el-ui').length + ' pencils=' + document.querySelectorAll('.el-imgpencil, .ip-pencil, .btn-pencil').length);
    await shot(page, `editor-${name}`, `${h} after pressing Edit: ${state}`, { fullPage: true });
    /* open the first text editor if a stamped element is clickable */
    const first = await page.$('[data-edit]');
    if (first) { await first.click().catch(() => {}); await page.waitForTimeout(800); await shot(page, `editor-${name}-open`, `${h} first [data-edit] clicked in edit mode`); }
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
  }
  await ctx.close();
}

/* ---- 3  print ---------------------------------------------------------------------------- */
console.log('print');
{
  const { ctx, page } = await fresh('2026-08-27T14:00:00-05:00');
  await signin(page);
  for (const [h, name] of [['#/home', 'home'], ['#/module/legal', 'legal'], ['#/module/skills-guide', 'skills-guide'], ['#/events', 'events']]) {
    await go(page, h, h.includes('skills') ? 2600 : 1500);
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(400);
    await shot(page, `print-${name}`, `${h} under print media emulation`, { fullPage: true });
    await page.emulateMedia({ media: 'screen' });
  }
  await ctx.close();
}

await browser.close();
writeFileSync(join(OUT, 'INDEX.txt'), index.join('\n') + '\n');
console.log(`\nhandchecks: ${index.length} pictures → ${OUT}`);
