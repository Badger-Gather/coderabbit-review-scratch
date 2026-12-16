/* ITEM 11 — MAINT-L32, the payroll address written out twice.
   repo/modules/help.json and repo/modules/jobaids.json each carried
   https://payroll.badgersupports.org as a literal, so the address the registry already owns as
   `accountability-tracker` lived in three files and gates/drift.mjs reported it on every run.
   The two data rows now carry `ref` and the renderers resolve it. The point of the check is
   that the buttons still open the same address — a data change that quietly removed a control
   would also make the drift finding go away. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { open, signIn, goto, ok, note, report, refold, ROOT } from './lib.mjs';

const TITLE = 'item 11 — the payroll address (MAINT-L32)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

const reg = JSON.parse(readFileSync(join(ROOT, 'repo', 'modules', 'link-registry.json'), 'utf8'));
const entry = (reg.entries || []).find(e => e.id === 'accountability-tracker');
ok('the registry owns the address', !!entry && !!entry.url, entry ? entry.url : 'no entry');
const URL = (entry || {}).url;

const help = readFileSync(join(ROOT, 'repo', 'modules', 'help.json'), 'utf8');
const aids = readFileSync(join(ROOT, 'repo', 'modules', 'jobaids.json'), 'utf8');
ok('help.json no longer writes the address out', !/payroll\.badgersupports\.org/.test(help));
ok('jobaids.json no longer writes the address out', !/payroll\.badgersupports\.org/.test(aids));
ok('help.json references it by registry id', /"ref":\s*"accountability-tracker"/.test(help));
ok('jobaids.json references it by registry id', /"ref":\s*"accountability-tracker"/.test(aids));

refold();
const { browser, page } = await open();
await signIn(page);

await goto(page, '#/module/help');
await page.waitForTimeout(900);
const helpBtn = await page.evaluate(() => {
  const a = [...document.querySelectorAll('#view .help-go a')].find(x => /open payroll/i.test(x.textContent));
  return a ? { href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
               key: a.querySelector('[data-edit]') ? a.querySelector('[data-edit]').getAttribute('data-edit') : '' } : null;
});
note('the help page\'s payroll button: ' + JSON.stringify(helpBtn));
ok('the help page still draws Open Payroll', !!helpBtn, helpBtn ? '' : 'no such button');
ok('and it opens the registry\'s address', !!helpBtn && helpBtn.href === URL, helpBtn ? helpBtn.href : '');
ok('and it still opens in a new tab', !!helpBtn && helpBtn.target === '_blank' && /noopener/.test(helpBtn.rel || ''),
  helpBtn ? helpBtn.target + ' ' + helpBtn.rel : '');
ok('and its copy key is unchanged', !!helpBtn && helpBtn.key === 'help:hours:go:https-payroll-badgersupports-org',
  helpBtn ? JSON.stringify(helpBtn.key) : '');

await goto(page, '#/module/jobaids/description');
await page.waitForTimeout(900);
const aidBtn = await page.evaluate(() => {
  const a = document.querySelector('#view nav.sec-nav a');
  return a ? { text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target') } : null;
});
note('the job aid\'s tracker button: ' + JSON.stringify(aidBtn));
ok('the job aid still draws its Accountability Tracker link', !!aidBtn && /accountability tracker/i.test(aidBtn.text),
  aidBtn ? aidBtn.text : 'no such link');
ok('and it opens the registry\'s address', !!aidBtn && aidBtn.href === URL, aidBtn ? aidBtn.href : '');

/* One resolver, one answer. The host bridge exposes the same function the two renderers use,
   so this is the resolver itself being asked — including for a ref that names nothing, which
   must come back empty so a caller draws no control at all. */
const resolver = await page.evaluate(() => ({
  known: window.BSI.host.linkUrl('accountability-tracker'),
  missing: window.BSI.host.linkUrl('no-such-entry'),
  blank: window.BSI.host.linkUrl('')
}));
note('the resolver answered: ' + JSON.stringify(resolver));
ok('the resolver returns the registry address for a known id', resolver.known === URL, resolver.known);
ok('and nothing at all for an id the registry does not hold', resolver.missing === '', JSON.stringify(resolver.missing));
ok('and nothing at all for no id', resolver.blank === '', JSON.stringify(resolver.blank));

await browser.close();
