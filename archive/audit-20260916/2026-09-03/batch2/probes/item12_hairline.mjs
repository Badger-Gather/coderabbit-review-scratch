/* ITEM 12 — DS-002, two hairline tokens.
   --line is "the hairline. One border colour on this site" and was retuned to #E8E0D4 on
   27 August 2026; --hairline kept the value --line used to have, #E6DDD0. So three rules
   drew a border a shade darker than every other border on the page.
   This is a change rather than a defect report, so it is proved by RENDERING: the three
   elements that read --hairline are measured against an element that reads --line, and the
   two must resolve to the same colour. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { open, signIn, goto, ok, note, report, refold, ROOT } from './lib.mjs';

const TITLE = 'item 12 — one border colour (DS-002)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/home');

const tokens = await page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const probe = document.createElement('div');
  document.body.appendChild(probe);
  const read = v => { probe.style.borderTopColor = 'transparent'; probe.style.borderTopColor = v; return getComputedStyle(probe).borderTopColor; };
  const out = {
    line: cs.getPropertyValue('--line').trim(),
    hairline: cs.getPropertyValue('--hairline').trim(),
    lineComputed: read('var(--line)'),
    hairlineComputed: read('var(--hairline)')
  };
  probe.remove();
  return out;
});
note('--line = ' + JSON.stringify(tokens.line) + ' -> ' + tokens.lineComputed);
note('--hairline = ' + JSON.stringify(tokens.hairline) + ' -> ' + tokens.hairlineComputed);
/* getPropertyValue() substitutes var() before it answers, so the alias has to be read from
   the source. That is the whole of the change: one declaration, not two hex values. */
const src = readFileSync(join(ROOT, 'repo', 'assets', 'css', 'tokens.css'), 'utf8');
const decl = (src.match(/--hairline\s*:\s*([^;]+);/) || [])[1] || '';
note('tokens.css declares --hairline as ' + JSON.stringify(decl.trim()));
ok('--hairline is declared as an alias, not as a second hex', /^var\(--line\)$/.test(decl.trim()), decl.trim());
ok('and no hairline token is declared as a hex of its own any more',
  !/--hairline\s*:\s*#/.test(src), (src.match(/--hairline\s*:[^;]+;/) || []).join(' '));
ok('and it resolves to a colour, not to nothing', /^rgb/.test(tokens.hairlineComputed), tokens.hairlineComputed);
ok('and it is the same colour as --line', tokens.hairlineComputed === tokens.lineComputed,
  tokens.hairlineComputed + ' vs ' + tokens.lineComputed);

/* The three rules that read it, on the screens that draw them. A token nobody paints with is
   not a rendering proof. */
/* .ys-step is styled and nothing renders it today — grep across repo/ finds it only in
   intranet.css — so the two rules that ARE drawn are the ones measured. */
const SEEN = { '.op-grants': '#/admin/person/blairholl@wisc.edu', '.op-grant': '#/admin/person/blairholl@wisc.edu' };
for (const [sel, hash] of Object.entries(SEEN)) {
  await goto(page, hash);
  await page.waitForTimeout(1000);
  const got = await page.evaluate(s => {
    const el = document.querySelector('#view ' + s);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const ref = document.createElement('div');
    ref.style.borderTopColor = 'var(--line)';
    document.body.appendChild(ref);
    const line = getComputedStyle(ref).borderTopColor;
    ref.remove();
    return { top: cs.borderTopColor, bottom: cs.borderBottomColor, width: cs.borderTopWidth, line };
  }, sel);
  note(`${hash} ${sel}: ${JSON.stringify(got)}`);
  ok(`${sel} draws the site's one border colour`, !!got && (got.top === got.line || got.bottom === got.line),
    got ? JSON.stringify(got) : 'the element is not on that page');
}

await browser.close();
