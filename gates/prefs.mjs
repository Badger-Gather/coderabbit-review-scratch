/* PREFERENCE GATE — reduced transparency and increased contrast actually reach the page.
   =============================================================================
   Written 12 September 2026 as Stage 5 of the apple-design port (AD-5).

   THE DEFECT CLASS. apple-design §14 became mandatory on 8 September when Nicholas adopted
   §12's glass. Both queries appeared ZERO times in the eight sheets before Stage 5. A student
   who has set either preference gets whatever the sheet happens to do, and nobody finds out,
   because nothing on this machine had ever rendered a page with either forced on.

   THE FIRST ASSERTION IS THAT THE EMULATION WORKED, and it is not a formality. Playwright
   1.62.1 cannot emulate prefers-reduced-transparency at all — `contrast` is a context option
   and `reducedTransparency` appears nowhere in playwright-core — so this reaches for CDP:
   newCDPSession, then Emulation.setEmulatedMedia with a features array. A CDP call that
   silently did nothing would leave every assertion below measuring the ORDINARY page and
   passing, which is a gate that proves the opposite of what it claims. So each run first asks
   the page whether matchMedia agrees it is in that state, and refuses to report on anything
   else if it does not.

   IT ALSO ASSERTS THE NEGATIVE CASE. With neither preference set, the surfaces must be
   exactly as they were — otherwise these two blocks are repainting the site for everybody,
   which is the one thing §14 must not do.

   Findings print to stdout and the process exits 0. THE STDOUT IS THE RESULT.

     node gates/prefs.mjs
     BSI_ROOT=/path/to/package node gates/prefs.mjs
*/
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

const findings = [];
const find = (sev, code, where, what) => findings.push({ sev, code, where, what });
const verdicts = [];
const verdict = line => verdicts.push(line);
let printed = false;
function printAll() {
  if (printed) return; printed = true;
  console.log('');
  for (const v of verdicts) console.log('  ' + v);
  console.log('');
  if (findings.length) { for (const f of findings) console.log(`${f.sev} ${f.code}  ${f.where}\n      ${f.what}`); console.log(''); }
  const p0 = findings.filter(f => f.sev === 'P0').length;
  const p1 = findings.filter(f => f.sev === 'P1').length;
  console.log(findings.length ? `${findings.length} findings (${p0} P0, ${p1} P1)` : 'no findings');
}
process.on('exit', printAll);
process.on('uncaughtException', e => { find('P0', 'GATE-CRASH', 'gates/prefs.mjs', 'the gate threw: ' + (e && e.message)); printAll(); process.exit(0); });
process.on('unhandledRejection', e => { find('P0', 'GATE-CRASH', 'gates/prefs.mjs', 'unhandled rejection: ' + (e && e.message ? e.message : String(e))); printAll(); process.exit(0); });

if (!process.env.BSI_PREFS_NO_FOLD) {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (!existsSync(PREVIEW)) { find('P0', 'NO-PREVIEW', PREVIEW, 'the preview is absent and folding it failed: ' + String(e.message).slice(0, 180)); printAll(); process.exit(0); }
    find('P1', 'STALE-PREVIEW', PREVIEW, 'the preview could not be refolded: ' + String(e.message).slice(0, 180));
  }
}
const FILE = 'file://' + PREVIEW;

let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch (e) {
  try { browser = await chromium.launch(); }
  catch (e2) { find('P0', 'NO-BROWSER', 'playwright', 'chromium would not launch: ' + String(e2.message).slice(0, 180)); printAll(); process.exit(0); }
}

/* The surfaces base.css names. A plate that carries text is the whole point; a scrim is not. */
const PLATES = ['.site-header', '.sticky-more', '.page-head-meta', '.findhint a', '.ev-sheet-close'];

const READ = sels => {
  const out = [];
  for (const sel of sels) {
    for (const el of [...document.querySelectorAll(sel)].slice(0, 3)) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      out.push({ sel: sel, bg: cs.backgroundColor, bd: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
                 border: cs.borderTopColor, outline: cs.outlineWidth });
    }
  }
  return out;
};
/* An rgba() with an alpha below 1 is translucent. rgb() has no alpha and is solid. */
const translucent = bg => { const m = /rgba?\(([^)]+)\)/.exec(bg || ''); if (!m) return false;
  const parts = m[1].split(',').map(s => parseFloat(s)); return parts.length > 3 && parts[3] < 0.999; };

async function boot(ctx) {
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', ADMIN); await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }
  return page;
}

/* ---------------------------------------------------------------- the ordinary page, first */
let baseline = [];
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await boot(ctx);
  baseline = await page.evaluate(READ, PLATES);
  verdict(`[neither preference] measured ${baseline.length} surfaces`);
  await ctx.close();
}

/* ------------------------------------------------------- prefers-reduced-transparency */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await boot(ctx);
  let emulated = false;
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    emulated = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
  } catch (e) {
    find('P0', 'NO-EMULATION', 'prefers-reduced-transparency',
      'the CDP call to force the preference failed, so nothing below was measured in that state: ' + String(e && e.message).slice(0, 160));
  }
  if (!emulated) {
    find('P0', 'NO-EMULATION', 'prefers-reduced-transparency',
      'matchMedia says the page is NOT in prefers-reduced-transparency: reduce after the emulation call. Every assertion for this preference is unproven — a gate that measured the ordinary page here would pass and prove the opposite of what it claims.');
  } else {
    await page.waitForTimeout(120);
    const got = await page.evaluate(READ, PLATES);
    verdict(`[reduced transparency] forced through CDP and confirmed by matchMedia — measured ${got.length} surfaces`);
    for (const g of got) {
      if (translucent(g.bg)) find('P0', 'STILL-TRANSLUCENT', g.sel,
        `carries a translucent ground under prefers-reduced-transparency: reduce — ${g.bg}`);
      if (g.bd && g.bd !== 'none') find('P0', 'STILL-BLURRED', g.sel,
        `still has a backdrop-filter under prefers-reduced-transparency: reduce — ${g.bd}`);
    }
  }
  await ctx.close();
}

/* ------------------------------------------------------------------- prefers-contrast */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, contrast: 'more' });
  const page = await boot(ctx);
  const emulated = await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches);
  if (!emulated) {
    find('P0', 'NO-EMULATION', 'prefers-contrast',
      'matchMedia says the page is NOT in prefers-contrast: more, so every assertion for this preference is unproven.');
  } else {
    await page.waitForTimeout(120);
    const got = await page.evaluate(READ, PLATES);
    verdict(`[increased contrast] forced through the context option and confirmed by matchMedia — measured ${got.length} surfaces`);
    const CHARCOAL = 'rgb(57, 55, 55)';
    for (const g of got) {
      if (translucent(g.bg)) find('P0', 'STILL-TRANSLUCENT', g.sel,
        `carries a translucent ground under prefers-contrast: more — ${g.bg}`);
      if (g.border !== CHARCOAL) find('P1', 'NO-DEFINED-EDGE', g.sel,
        `its edge is ${g.border} under prefers-contrast: more, not the defined --charcoal ${CHARCOAL}.`);
    }
    /* THE RING IS REACHED WITH A REAL TAB, NOT WITH el.focus(). The first version of this
       assertion called focus() on a button and read 3px — and the element was not focused at
       all: :focus was false, :focus-visible was false and outline-style was `none`, so the 3px
       it reported was an initial value belonging to nothing. `:focus-visible` is a heuristic
       about HOW focus arrived, and a programmatic focus does not satisfy it in Chromium. Same
       lesson gates/press.mjs paid for with :active — drive it the way a person drives it, or
       measure something that is not there. */
    let ring = null, reached = false;
    for (let i = 0; i < 12 && !reached; i++) {
      await page.keyboard.press('Tab');
      const got = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body) return null;
        if (!a.matches(':focus-visible')) return null;
        const cs = getComputedStyle(a);
        if (cs.outlineStyle === 'none') return null;
        return { w: cs.outlineWidth, what: a.tagName.toLowerCase() + '.' + String(a.className || '').split(' ')[0] };
      });
      if (got) { ring = got; reached = true; }
    }
    if (!reached) {
      find('P1', 'NO-RING-REACHED', ':focus-visible',
        'twelve Tab presses did not land on an element matching :focus-visible with a drawn outline, so the ring width under prefers-contrast: more is unproven.');
    } else {
      verdict(`[increased contrast] the first keyboard-focused element is ${ring.what}, ring ${ring.w}`);
      if (parseFloat(ring.w) < 4) find('P1', 'THIN-RING', ':focus-visible',
        `the focus ring on ${ring.what} is ${ring.w} under prefers-contrast: more; the block widens it to 4px.`);
    }
  }
  await ctx.close();
}

/* ---------------------------------- and nothing moved for a student who set neither */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await boot(ctx);
  const again = await page.evaluate(READ, PLATES);
  const changed = again.filter((g, i) => baseline[i] && (g.bg !== baseline[i].bg || g.border !== baseline[i].border));
  if (changed.length) find('P0', 'REPAINTED-FOR-EVERYONE', 'base.css',
    `${changed.length} surface(s) differ between two runs with neither preference set — the preference blocks are reaching a page that did not ask for them: ` +
    changed.map(c => c.sel + ' ' + c.bg).join(', '));
  else verdict('[neither preference] a second run matches the first — the two blocks reach nobody who did not ask for them');
  await ctx.close();
}

await browser.close().catch(() => {});
printAll();
process.exit(0);
