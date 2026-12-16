/* ITEM 14 — PRIV-003, the privacy notice's Google-fonts sentence.
   The notice told members "the current Website requests web fonts from Google". It does not:
   D2 (11 August 2026) took the fonts.googleapis.com <link> out of index.html and put real
   .woff2 files in repo/assets/fonts, served by repo/assets/css/fonts.css. A notice that names
   a third party the site does not use is a false statement about where a member's address
   goes, which is exactly what rule 7 is about.
   Two halves: the sentence, and the fact behind it — measured by loading the page and
   watching what it actually asks for. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { existsSync } from 'fs';
import { ok, note, report, refold, PREVIEW, ROOT } from './lib.mjs';

const TITLE = 'item 14 — the privacy notice and web fonts (PRIV-003)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

/* --- the sentence --- */
const legal = readFileSync(join(ROOT, 'repo', 'modules', 'legal.json'), 'utf8');
ok('the notice no longer says the site requests web fonts from Google',
  !/requests web fonts from Google/.test(legal));
ok('and the sentence it leaves behind is still a whole sentence',
  /For example, the current Website may request country, region, and city information from an IP-geolocation provider during sign-in\./.test(legal),
  (legal.match(/For example[^.]*\./) || [''])[0]);
ok('the document version is untouched', /"version":\s*"2\.0"/.test(legal),
  (legal.match(/"version":\s*"[^"]*"/) || [''])[0]);

/* --- the fact --- */
const idx = readFileSync(join(ROOT, 'repo', 'index.html'), 'utf8');
const css = readFileSync(join(ROOT, 'repo', 'assets', 'css', 'fonts.css'), 'utf8');
ok('index.html links no Google font stylesheet', !/<link[^>]*fonts\.googleapis/i.test(idx));
const faces = (css.match(/@font-face/g) || []).length;
const remote = (css.match(/url\(\s*["']?https?:/gi) || []).length;
ok('the faces are declared in this repo and none of them is fetched from another host',
  faces > 0 && remote === 0, faces + ' @font-face rule(s), ' + remote + ' remote url()');

/* And what the built site actually asks the network for. The published copy is what a member
   loads, so it is the one measured; a request to any Google host would show here. */
const CHROMIUM = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
refold();
let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); } catch { browser = await chromium.launch(); }
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const asked = [];
page.on('request', r => { const u = r.url(); if (!/^file:/.test(u)) asked.push(u); });
await page.goto('file://' + PREVIEW, { timeout: 60000 });
await page.waitForSelector('#in-user', { timeout: 30000 });
await page.waitForTimeout(1500);
const google = asked.filter(u => /google|gstatic/i.test(u));
note(`the page made ${asked.length} non-file request(s); ${google.length} to a Google host`);
for (const u of asked.slice(0, 6)) note('   ' + u.slice(0, 100));
ok('loading the folded preview asks Google for nothing', google.length === 0, google.join(' '));

/* THE PREVIEW HAS EVERYTHING INLINED, so "no requests" there is weak evidence. The published
   build is what a member loads; ops/dev.mjs serves exactly those bytes. Skipped, out loud,
   when the rig is not up — a check that cannot answer must not read as an answer. */
const SITE = process.env.SITE || 'http://127.0.0.1:8899';
let rigUp = false;
try { rigUp = (await fetch(SITE + '/', { method: 'GET' })).ok; } catch { rigUp = false; }
if (!rigUp) {
  note(`the published build was NOT measured: nothing answered at ${SITE}. Start it with`);
  note(`  PORT=8899 BOOTSTRAP_SECRET=local-build-key node ops/dev.mjs --seed`);
  ok('the published build was measured', false, 'the rig was not running');
} else {
  const p2 = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const out = [];
  p2.on('request', r => out.push(r.url()));
  await p2.goto(SITE + '/#/signin', { timeout: 60000 });
  await p2.waitForSelector('#in-user', { timeout: 30000 });
  await p2.waitForTimeout(1500);
  const offsite = out.filter(u => !u.startsWith(SITE));
  const g2 = out.filter(u => /google|gstatic/i.test(u));
  note(`the published build made ${out.length} request(s), ${offsite.length} of them off this origin`);
  for (const u of offsite.slice(0, 6)) note('   ' + u.slice(0, 100));
  ok('the published build asks Google for nothing', g2.length === 0, g2.join(' '));
  ok('and every font it fetches comes from this origin',
    out.filter(u => /\.woff2?$/i.test(u)).every(u => u.startsWith(SITE)),
    out.filter(u => /\.woff2?$/i.test(u)).length + ' font file(s)');
}

await browser.close();
