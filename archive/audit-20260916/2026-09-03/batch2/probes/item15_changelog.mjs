/* ITEM 15 — R-09 (the four new release entries) and PRIV-002 (the changelog out of member
   search, his ruling of 3 September 2026).
   Site search walked every module in the registry, so a member typing a word that appears only
   in a release note got a Version History row back — a page renderChangelog() then redirects
   them away from. */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { open, signIn, goto, ok, note, report, refold, ROOT, ADMIN, ADMIN_PW, MEMBER, MEMBER_PW } from './lib.mjs';

const TITLE = 'item 15 — the changelog entries, and the changelog out of member search';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

/* --- the entries --- */
const log = JSON.parse(readFileSync(join(ROOT, 'repo', 'modules', 'changelog.json'), 'utf8'));
const vs = log.releases.map(r => r.v);
note('releases, newest first: ' + vs.join(' '));
ok('the four new versions are present', ['v1.0.1', 'v1.0.2', 'v1.0.3', 'v1.0.4'].every(v => vs.includes(v)), vs.join(' '));
ok('and the newest is v1.0.4', vs[0] === 'v1.0.4', vs[0]);
ok('every new entry carries the file\'s own shape',
  ['v1.0.1', 'v1.0.2', 'v1.0.3', 'v1.0.4'].every(v => {
    const r = log.releases.find(x => x.v === v);
    return r && r.date && r.title && r.tone === 'patch'
      && [r.members, r.admins, r.fixed, r.open].some(a => a && a.length);
  }));

/* THE WORD THE SEARCH IS RUN ON has to appear in a release note and NOWHERE else the index
   reads, or a member finding it would prove nothing. Derived from the file rather than
   chosen by hand: every other module's JSON is read and any word they share is discarded. */
const modDir = join(ROOT, 'repo', 'modules');
const other = readdirSync(modDir)
  .filter(f => f.endsWith('.json') && f !== 'changelog.json')
  .map(f => readFileSync(join(modDir, f), 'utf8'))
  .join(' ').toLowerCase();
/* From the RELEASE ENTRIES only. A word in the file's top-level `scheme` or `policy` prose is
   never indexed — the index walks objects and arrays, not a module's own top-level strings —
   so searching for one would prove nothing either way. */
const logText = JSON.stringify(log.releases).toLowerCase();
const words = [...new Set((logText.match(/[a-z][a-z-]{6,}/g) || []))]
  .filter(w => !other.includes(w));
const WORD = words[0];
note('a word that appears in the release notes and in no other module file: ' + JSON.stringify(WORD));
ok('such a word exists to search for', !!WORD, words.slice(0, 5).join(' '));

refold();
const { browser, page } = await open();

/* Driven the way a person drives it: press "/" to open the overlay, type into the box, read
   the rows it paints. The input's own listener is what calls paintSearch, so typing is the
   only honest way in — setting .value alone paints nothing. */
async function search(term) {
  await page.keyboard.press('/');
  await page.waitForTimeout(400);
  await page.fill('#search-in', '');
  await page.type('#search-in', term, { delay: 20 });
  await page.waitForTimeout(700);
  const out = await page.evaluate(() => {
    const ov = document.getElementById('search-ov');
    const open = !!ov && !ov.classList.contains('hide');
    const rows = [...document.querySelectorAll('#search-results .search-hit')].map(a => ({
      kind: (a.querySelector('.search-kind') || {}).textContent || '',
      title: (a.querySelector('strong') || {}).textContent || '',
      sub: (a.querySelector('.muted') || {}).textContent || '',
      href: a.getAttribute('href') || ''
    }));
    const empty = !!document.querySelector('#search-results .empty');
    return { open, rows, empty };
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  return out;
}

/* --- as a member --- */
await signIn(page, MEMBER, MEMBER_PW);
await goto(page, '#/home');
const asMember = await page.evaluate(() => ({ admin: !!(window.BSI.host && window.BSI.host.isAdmin && window.BSI.host.isAdmin()) }));
ok('the probe is signed in as a member', asMember.admin === false, JSON.stringify(asMember));

const memberHit = await search(WORD);
note('member search for ' + JSON.stringify(WORD) + ': ' + JSON.stringify(memberHit).slice(0, 400));
ok('the search overlay opened for the member', memberHit.open);
ok('a member searching a word only the release notes use gets nothing back',
  memberHit.rows.length === 0, JSON.stringify(memberHit.rows.slice(0, 4)));
ok('and nothing in a member\'s results is the Version History page',
  memberHit.rows.every(r => !/version history/i.test(r.title + ' ' + r.kind) && !/changelog/.test(r.href)),
  JSON.stringify(memberHit.rows.slice(0, 4)));

/* THE HIDDEN DESIGN SYSTEM, the other half of his ruling. It is not admin-only and a member
   may still open it by address — it is out of their SEARCH, and only that. */
/* Asked by its own name, and answered on the ADDRESS rather than on the words: "design
   system" matches prose on other pages too, and what must not come back is the row that
   opens #/module/design-system. */
const DS_WORD = 'design system';
const memberDs = await search(DS_WORD);
note('member search for ' + JSON.stringify(DS_WORD) + ': ' + JSON.stringify(memberDs.rows.map(r => r.href)));
ok('a member searching for the design system is not offered it',
  memberDs.rows.every(r => r.href !== '#/module/design-system'),
  JSON.stringify(memberDs.rows.slice(0, 3)));

/* --- and the page itself is still refused --- */
await goto(page, '#/module/changelog');
await page.waitForTimeout(900);
const bounced = await page.evaluate(() => location.hash);
ok('a member typing the changelog address is still sent to Home', bounced === '#/home', bounced);

/* --- as a super admin --- */
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload({ timeout: 60000 });
await page.waitForSelector('#in-user', { timeout: 30000 });
await signIn(page, ADMIN, ADMIN_PW);
await goto(page, '#/home');
const asAdmin = await page.evaluate(() => ({ admin: !!(window.BSI.host && window.BSI.host.isAdmin && window.BSI.host.isAdmin()) }));
ok('the probe is now signed in as a super admin', asAdmin.admin === true, JSON.stringify(asAdmin));
const adminHit = await search(WORD);
note('super admin search for ' + JSON.stringify(WORD) + ': ' + JSON.stringify(adminHit).slice(0, 400));
ok('the same search as a super admin finds it', adminHit.rows.length > 0,
  JSON.stringify(adminHit.rows.slice(0, 4)));
ok('and what it finds is the Version History page',
  adminHit.rows.some(r => /version history/i.test(r.title + ' ' + r.kind) || /changelog/.test(r.href)),
  JSON.stringify(adminHit.rows.slice(0, 4)));

const adminDs = await search(DS_WORD);
note('super admin search for ' + JSON.stringify(DS_WORD) + ': ' + JSON.stringify(adminDs).slice(0, 300));
ok('and the design system is offered to a super admin',
  adminDs.rows.some(r => r.href === '#/module/design-system'),
  JSON.stringify(adminDs.rows.map(r => r.href).slice(0, 6)));

/* A member can still OPEN the design system — it is out of their search, not out of reach. */
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload({ timeout: 60000 });
await page.waitForSelector('#in-user', { timeout: 30000 });
await signIn(page, MEMBER, MEMBER_PW);
await goto(page, '#/module/design-system');
await page.waitForTimeout(1000);
const dsOpen = await page.evaluate(() => ({ hash: location.hash, h1: (document.querySelector('#view h1') || {}).textContent || '' }));
note('a member at #/module/design-system: ' + JSON.stringify(dsOpen));
ok('a member can still open the design system by address',
  dsOpen.hash === '#/module/design-system' && /design system/i.test(dsOpen.h1), JSON.stringify(dsOpen));

await browser.close();
