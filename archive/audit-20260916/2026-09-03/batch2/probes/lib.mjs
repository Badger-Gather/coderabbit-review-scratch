/* Shared rig for the Batch 2 reproduction probes.
   Loads the folded preview in Chromium and signs in, exactly the way gates/render.mjs does
   (same demo director, same walkthrough dismissal). Every probe prints "N passed, M failed"
   and exits 0 — the stdout is the result, never the exit code. */
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

export const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const REPO = join(ROOT, 'repo');
export const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
export const FILE = 'file://' + PREVIEW;

const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
export const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';
/* volunteer@wisc.edu is the member demo account that does NOT have to change its password
   on first sign-in (demo@wisc.edu does, and lands on the change-password screen). */
export const MEMBER = process.env.PROBE_MEMBER || 'volunteer@wisc.edu';
export const MEMBER_PW = process.env.PROBE_MEMBER_PW || '111111';

let pass = 0, fail = 0;
const lines = [];
export function ok(name, cond, detail = '') {
  if (cond) { pass++; lines.push(`  ok   ${name}${detail ? '  — ' + detail : ''}`); }
  else { fail++; lines.push(` FAIL  ${name}${detail ? '  — ' + detail : ''}`); }
}
export function note(text) { lines.push(`       ${text}`); }
let printed = false;
export function report(title) {
  if (printed) return; printed = true;
  console.log('');
  console.log(title);
  for (const l of lines) console.log(l);
  console.log('');
  console.log(`${pass} passed, ${fail} failed`);
}

export function refold() {
  execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

export async function open({ width = 1280, height = 1000 } = {}) {
  let browser;
  try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
  catch { browser = await chromium.launch(); }
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).split('\n')[0]));
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  return { browser, ctx, page, errors };
}

export async function signIn(page, user = ADMIN, pw = ADMIN_PW) {
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', user);
  await page.fill('#in-pass', pw);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }
  await page.waitForTimeout(300);
}

export async function goto(page, hash) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForTimeout(900);
}
