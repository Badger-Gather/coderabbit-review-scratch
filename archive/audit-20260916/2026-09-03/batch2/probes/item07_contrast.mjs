/* ITEM 7 — A11Y-001, "14px --muted rgb(92,87,85) on the SPILL tint rgb(152,186,213) at 3.5:1
   on the weekly-meeting time lines".
   VERIFY BEFORE TOUCHING. This works out the colour actually painted behind every text-bearing
   element and reports every pairing under its WCAG threshold: on the weekly view, on the month
   view in both of its modes with the weekly layer switched on (which is where a row sits on a
   team tint at all), and then across every address in gates/routes.json — because the item
   also asks for every other muted-on-tint pairing on a coloured card.
   Measured at 1280 and at 390. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { open, signIn, goto, ok, note, report, refold, ROOT } from './lib.mjs';

const TITLE = 'item 7 — contrast on the weekly cards (A11Y-001)';
process.on('exit', () => report(TITLE));
process.on('uncaughtException', e => { ok('the probe ran', false, String(e && e.message)); report(TITLE); process.exit(0); });

const SWEEP = `(() => {
  const rgb = s => (String(s).match(/[\\d.]+/g) || []).map(Number);
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const l1 = L(a), l2 = L(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  /* The painted background: the first ancestor whose own background is opaque. A ring drawn
     with box-shadow is not a background and does not sit behind the text. */
  const bgOf = el => {
    let n = el;
    while (n && n !== document.documentElement) {
      const p = rgb(getComputedStyle(n).backgroundColor);
      if (p.length >= 3 && (p.length < 4 || p[3] > 0.99)) return { rgb: p.slice(0, 3), from: (typeof n.className === 'string' ? n.className : '') || n.tagName };
      n = n.parentElement;
    }
    return { rgb: [255, 255, 255], from: '(page)' };
  };
  const out = [];
  const root = document.getElementById('view');
  if (!root) return out;
  root.querySelectorAll('*').forEach(el => {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) return;
    const fg = rgb(cs.color).slice(0, 3);
    const bg = bgOf(el);
    const size = parseFloat(cs.fontSize);
    const weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    out.push({
      text: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 44),
      cls: (typeof el.className === 'string' ? el.className : '') || el.tagName,
      fg: 'rgb(' + fg.join(',') + ')', bg: 'rgb(' + bg.rgb.join(',') + ')', bgFrom: String(bg.from).slice(0, 44),
      size: Math.round(size * 100) / 100, weight,
      need: large ? 3 : 4.5, ratio: Math.round(ratio(fg, bg.rgb) * 100) / 100
    });
  });
  return out;
})()`;

const isTime = t => /\d\s*(AM|PM)|\bto\b\s+\d/i.test(t);
const MUTED = 'rgb(92,87,85)';

refold();
const ROUTES = JSON.parse(readFileSync(join(ROOT, 'gates', 'routes.json'), 'utf8')).routes;

for (const width of [1280, 390]) {
  const { browser, page } = await open({ width, height: 1000 });
  await signIn(page);

  /* ---- 1. the weekly view itself ---- */
  await goto(page, '#/events/weekly');
  let rows = await page.evaluate(SWEEP);
  let times = rows.filter(r => isTime(r.text));
  let worst = times.reduce((a, r) => (a === null || r.ratio < a.ratio ? r : a), null);
  note(`${width}px #/events/weekly — ${rows.length} text elements, ${times.length} of them a time line`);
  if (worst) note(`   the worst weekly time line: ${worst.ratio}:1 · ${worst.size}px/${worst.weight} · ${worst.fg} on ${worst.bg} · [.${worst.cls}] inside .${worst.bgFrom} · ${JSON.stringify(worst.text)}`);
  ok(`${width}px: the weekly-meeting time lines are at least 4.5:1`, !!worst && worst.ratio >= 4.5,
    worst ? `worst ${worst.ratio}:1` : 'no time line was found to measure');
  ok(`${width}px: nothing on the weekly view is under its threshold`, rows.every(r => r.ratio >= r.need),
    rows.filter(r => r.ratio < r.need).slice(0, 4).map(r => `${r.ratio}:1 .${r.cls} ${r.fg} on ${r.bg}`).join(' · '));

  /* ---- 1b. the exact element the item names: the "to 7 PM" line inside .ev-date, which sits
     on the team tint on the events list. This is where the 3.5:1 was. ---- */
  await goto(page, '#/events');
  rows = await page.evaluate(SWEEP);
  const dateSmall = rows.filter(r => /(^|\s)ev-date|SMALL/.test(r.cls) && /ev-date/.test(r.bgFrom));
  const worstSmall = dateSmall.reduce((a, r) => (a === null || r.ratio < a.ratio ? r : a), null);
  if (worstSmall) note(`   the worst .ev-date time line on #/events: ${worstSmall.ratio}:1 · ${worstSmall.size}px/${worstSmall.weight} · ${worstSmall.fg} on ${worstSmall.bg} · ${JSON.stringify(worstSmall.text)}`);
  ok(`${width}px: every .ev-date time line on the events list is at least 4.5:1`,
    !!worstSmall && worstSmall.ratio >= 4.5,
    worstSmall ? `worst ${worstSmall.ratio}:1 ${JSON.stringify(worstSmall.text)}` : 'no .ev-date line was found to measure');

  /* ---- 2. the month view, agenda mode, weekly layer on — where a row IS on a team tint ---- */
  await page.evaluate(() => {
    const m = [...document.querySelectorAll('#view .ev-seg button')].find(b => /^month$/i.test(b.textContent.trim()));
    if (m) m.click();
  });
  await page.waitForTimeout(700);
  const turnedOn = await page.evaluate(() => {
    const seg = [...document.querySelectorAll('#view .ev-layers button')];
    const agenda = seg.find(b => /agenda|list/i.test(b.textContent.trim()));
    if (agenda) agenda.click();
    const weekly = seg.find(b => /weekly meetings/i.test(b.textContent.trim()));
    if (weekly && weekly.getAttribute('aria-pressed') !== 'true') weekly.click();
    return true;
  });
  await page.waitForTimeout(800);
  const tinted = await page.evaluate(() => ({
    rows: document.querySelectorAll('#view .ev-ag-row').length,
    rep: document.querySelectorAll('#view .ev-ag-row.rep').length
  }));
  note(`${width}px #/events month/agenda with the weekly layer on: ${tinted.rows} rows, ${tinted.rep} of them weekly meetings`);
  ok(`${width}px: the tinted agenda rows were actually on screen to measure`, tinted.rows > 0, JSON.stringify(tinted));
  rows = await page.evaluate(SWEEP);
  const badAgenda = rows.filter(r => r.ratio < r.need);
  for (const r of badAgenda.slice(0, 8)) {
    note(`   FAIL ${r.ratio}:1 (needs ${r.need}) ${r.size}px/${r.weight} ${r.fg} on ${r.bg} [.${r.cls}] inside .${r.bgFrom} — ${JSON.stringify(r.text)}`);
  }
  const mutedOnTint = rows.filter(r => r.fg === MUTED && r.bg !== 'rgb(255,255,255)');
  note(`${width}px: ${mutedOnTint.length} element(s) paint --muted ${MUTED} on something other than white here` +
    (mutedOnTint.length ? '; worst ' + Math.min(...mutedOnTint.map(r => r.ratio)) + ':1' : ''));
  ok(`${width}px: nothing on the tinted agenda is under its threshold`, badAgenda.length === 0,
    badAgenda.slice(0, 4).map(r => `${r.ratio}:1 .${r.cls}`).join(' · '));

  /* ---- 3. the whole site, for every other muted-on-tint pairing ---- */
  const failures = [];
  let walked = 0;
  for (const hash of ROUTES) {
    await goto(page, hash);
    const r = await page.evaluate(SWEEP);
    if (!r.length) continue;
    walked++;
    for (const x of r) if (x.ratio < x.need) failures.push({ hash, ...x });
  }
  const seen = new Set();
  const distinct = failures.filter(f => {
    const k = f.cls + '|' + f.fg + '|' + f.bg;
    if (seen.has(k)) return false; seen.add(k); return true;
  });
  note(`${width}px: ${walked} of ${ROUTES.length} addresses painted something to measure; ${failures.length} element(s) under threshold, ${distinct.length} distinct colour pairings`);
  for (const f of distinct.slice(0, 15)) {
    note(`   ${f.ratio}:1 (needs ${f.need}) ${f.size}px/${f.weight} ${f.fg} on ${f.bg} [.${f.cls}] inside .${f.bgFrom} — ${f.hash} — ${JSON.stringify(f.text)}`);
  }
  const mutedTint = distinct.filter(f => f.fg === MUTED && f.bg !== 'rgb(255,255,255)');
  ok(`${width}px: no muted-on-tint pairing anywhere on the site is under 4.5:1`, mutedTint.length === 0,
    mutedTint.slice(0, 4).map(f => `${f.ratio}:1 .${f.cls} on ${f.bg} (${f.hash})`).join(' · '));

  await browser.close();
}
