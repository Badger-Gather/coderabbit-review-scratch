/* ITEM 5 — UX-CAP-1, the shoutout cap, on the MOCK half.
   ops/p2_smoke.mjs proves the server; this proves the other half and the box itself, which is
   where the 400 was promised in the first place. */
import { open, signIn, goto, ok, note, report, refold } from './lib.mjs';

const TITLE = 'item 5 — the shoutout cap (UX-CAP-1), Mock half';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

refold();
const { browser, page } = await open();
await signIn(page);
await goto(page, '#/module/shoutouts');
await page.waitForTimeout(700);

const cap = await page.evaluate(() => {
  const t = document.querySelector('#view textarea.shout-textarea');
  return t ? t.getAttribute('maxlength') : null;
});
ok('the box still promises 400 characters', cap === '400', String(cap));

const TEXT = 'Thank you for covering the drop-in hour on Thursday. '.repeat(20).slice(0, 350);
ok('the fixture is 350 characters', TEXT.length === 350, String(TEXT.length));

const posted = await page.evaluate(async (text) => {
  const r = await window.BSI.host.api('postShoutout', { who: 'The Wellness team', text: text });
  if (!r.ok) return { error: r.error };
  const mine = (r.shoutouts || []).find(s => s.who === 'The Wellness team');
  return { stored: mine ? mine.text : '', id: mine ? mine.id : '' };
}, TEXT);
note('the Mock stored ' + (posted.stored || '').length + ' characters');
ok('the Mock stores all 350 characters', posted.stored === TEXT,
  posted.error ? String(posted.error) : 'stored ' + (posted.stored || '').length);

const refused = await page.evaluate(async () => {
  const before = (await window.BSI.host.api('shoutouts', {})).shoutouts || [];
  const r = await window.BSI.host.api('postShoutout', { who: 'Too long', text: 'x'.repeat(401) });
  const after = (await window.BSI.host.api('shoutouts', {})).shoutouts || [];
  return { ok: r.ok, error: r.error || '', grew: after.length !== before.length };
});
note('over the cap, the Mock said: ' + JSON.stringify(refused));
ok('over the cap the Mock refuses rather than shortening', refused.ok === false, String(refused.ok));
ok('and says what the limit is', /400 characters/.test(refused.error), JSON.stringify(refused.error));
ok('and stores nothing', !refused.grew);

/* The one that reaches a member: type it into the real box and press the real button. */
await goto(page, '#/module/shoutouts');
await page.waitForTimeout(700);
const typed = await page.evaluate(async (text) => {
  const who = document.getElementById('sh-who'), body = document.getElementById('sh-text');
  if (!who || !body) return { error: 'the form is not on this page' };
  who.value = 'The Programs team'; body.value = text;
  document.getElementById('f-shout').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  await new Promise(r => setTimeout(r, 600));
  const r = await window.BSI.host.api('shoutouts', {});
  const mine = (r.shoutouts || []).find(s => s.who === 'The Programs team');
  return { stored: mine ? mine.text : '' };
}, TEXT);
ok('a shoutout typed into the box and posted comes back whole', typed.stored === TEXT,
  typed.error || ('stored ' + (typed.stored || '').length + ' of 350'));

await browser.close();
