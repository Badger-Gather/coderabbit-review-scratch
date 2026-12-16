/* resolve_where.mjs — where does each stamped string actually appear?

   The export's `Where` column starts as the enclosing function's name, which is a guess for
   any string emitted by a shared helper. `paint` is used by four modules and `(top level)`
   means module scope, so 230 of the code strings would arrive labelled "used on several
   pages" — true, and no use at all to somebody deciding whether a sentence sounds right.

   So: drive the built preview, walk every route, and record which routes each data-edit key
   is actually present on. That answers it for the ~370 strings that reach the DOM as an
   element. The rest (edt: a title attribute, a toast, a confirm body) never appear as a
   stamped node and keep the function-name label, which the sheet marks as derived rather
   than observed. Guessing quietly is the thing to avoid; a labelled guess is fine.

     node repo/scripts/resolve_where.mjs > where.json
*/
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = process.env.BSI_ROOT || '.';
const FILE = 'file://' + resolve(ROOT + '/preview/Badger_Supports_Intranet_PREVIEW.html');

const ROUTES = [
  ['#/home', 'Home'],
  ['#/area/engagement', 'Engagement'], ['#/area/programs', 'Programs'],
  ['#/area/wellness', 'Wellness & Support'], ['#/area/business', 'Business & Operations'],
  ['#/area/executive', 'Executive'],
  ['#/events', 'Events'], ['#/people', 'People'], ['#/training', 'Training'],
  ['#/account', 'My account'], ['#/announcements', 'Announcements'], ['#/search', 'Search'],
  ['#/module/compliance', 'Compliance training'], ['#/module/jobaids', 'Job aids'],
  ['#/module/resources', 'Resources'], ['#/module/links', 'Links'],
  ['#/module/report', 'Raise something'], ['#/module/legal', 'Legal & terms'],
  ['#/module/shoutouts', 'Shoutouts'], ['#/module/initiatives', 'Initiatives'],
  ['#/module/changelog', 'Changelog'], ['#/module/skills-guide', 'Skills Guide'],
  ['#/admin', 'Admin panel'], ['#/admin/people', 'Admin → People'],
  ['#/admin/training', 'Admin → Training'], ['#/admin/content', 'Admin → Content'],
  ['#/admin/events', 'Admin → Events'], ['#/admin/system', 'Admin → System']
];

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const seen = new Map();

await page.goto(FILE);
/* sign in as the super admin, or every admin route renders the sign-in screen */
await page.evaluate(() => { location.hash = '#/signin'; });
await page.waitForSelector('#in-user', { timeout: 8000 });
await page.fill('#in-user', 'director@wisc.edu');
await page.fill('#in-pass', '654321');
await page.click('#btn-signin');
await page.waitForTimeout(1200);
/* If sign-in did not take, every admin route silently renders the sign-in screen and this
   script reports 33 keys instead of 400 — which reads like a thin site rather than a failed
   login. Fail loudly instead. */
if (await page.locator('#in-user').count())
  throw new Error('sign-in did not take — every route below would be the sign-in screen');

for (const [hash, label] of ROUTES) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForTimeout(450);
  const keys = await page.evaluate(() =>
    [...document.querySelectorAll('[data-edit]')].map(el => el.getAttribute('data-edit')));
  for (const k of keys) {
    if (!seen.has(k)) seen.set(k, new Set());
    seen.get(k).add(label);
  }
}
await browser.close();

const out = {};
for (const [k, v] of seen) out[k] = [...v];
writeFileSync(ROOT + '/where.json', JSON.stringify(out, null, 1));
console.error('resolved ' + Object.keys(out).length + ' keys across ' + ROUTES.length + ' routes');
