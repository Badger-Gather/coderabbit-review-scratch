/* TYPE FLOOR GATE — no text is smaller than the floor its ROLE is entitled to.
   =============================================================================
   Written 12 September 2026 as Stage 4 of the apple-design port (AD-4).

   THE PLAN ASKED FOR A CHECK THAT CANNOT BE WRITTEN AS IT WAS ASKED FOR.
   docs/APPLE-DESIGN-PORT-PLAN-20260908.md:207 says "assert that no computed font-size falls
   below 14.4px on any screen". That check goes red on its first run against this design
   system's own sanctioned sizes: tokens.css:305-310 declares THREE floors, by role, on
   purpose —

       sentence  14.4px  anything a person reads as a sentence
       grid      12.5px  tight grid furniture — a column head, a count, a kicker
       dateedge  11px    the weekday and month lines inside .date-block, and nothing else

   — and a flat 14.4px rule forbids two states the design authority permits. That is
   docs/CHECKS.md's second rule: name the change that would make the check fail before you
   write it, and confirm that change is a defect rather than a decision.

   SO THE ROLE IS INFERRED FROM THE TEXT, NOT FROM THE CLASS LIST. A class allowlist would be a
   list of the places small text is allowed today, which grows every time somebody adds one and
   proves nothing. What separates a sentence from furniture is that a sentence is a sentence:

     P0  smaller than 11px                      — below every floor this system has
     P0  smaller than 12.5px outside .date-block — the dateedge floor is spent in ONE place
     P0  smaller than 14.4px AND sentence-shaped — 40+ characters of its own text, or text
         containing ". " — because that is prose, whatever it is wearing

   Anything else under 14.4px is furniture spending the grid floor legitimately, and is counted
   and named in the verdict rather than reported, so the tally is visible without being a finding.

   OWN TEXT, NEVER textContent. An element's textContent includes every descendant's, so a <main>
   would carry the whole page and every container would read as a sentence. Only direct text nodes
   count, which is also the only text whose computed font-size actually belongs to that element.

   Findings print to stdout and the process exits 0. THE STDOUT IS THE RESULT.

     node gates/type_floor.mjs
     BSI_ROOT=/path/to/package node gates/type_floor.mjs
     BSI_TYPE_ROUTES='#/,#/account' node gates/type_floor.mjs      # a subset, for calibration
*/
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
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
  if (findings.length) {
    for (const f of findings) console.log(`${f.sev} ${f.code}  ${f.where}\n      ${f.what}`);
    console.log('');
  }
  const p0 = findings.filter(f => f.sev === 'P0').length;
  const p1 = findings.filter(f => f.sev === 'P1').length;
  console.log(findings.length ? `${findings.length} findings (${p0} P0, ${p1} P1)` : 'no findings');
}
process.on('exit', printAll);
process.on('uncaughtException', e => { find('P0', 'GATE-CRASH', 'gates/type_floor.mjs', 'the gate threw: ' + (e && e.message)); printAll(); process.exit(0); });
process.on('unhandledRejection', e => { find('P0', 'GATE-CRASH', 'gates/type_floor.mjs', 'unhandled rejection: ' + (e && e.message ? e.message : String(e))); printAll(); process.exit(0); });

const MANIFEST = join(ROOT, 'gates', 'routes.json');
let manifest = null;
try { manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')); }
catch (e) {
  find('P0', 'NO-MANIFEST', MANIFEST, 'the route manifest would not parse: ' + String(e.message).slice(0, 160));
  printAll(); process.exit(0);
}
/* SLICED FROM THE MANIFEST, NEVER RE-LISTED, and assigned straight from it rather than declared
   empty and filled in afterwards. gates/honest.mjs H6 matches an assignment of a bracketed literal
   to a variable of this name and reads it as a gate declaring its OWN route list; it then reports
   every manifest route as absent from that list. It did exactly that on this file's first run,
   naming thirteen — and again on the second, because the comment explaining the problem quoted the
   pattern and the scanner matched the comment. gates/render.mjs takes the same slice for the same
   reason and is not reported. A file that describes a scanner must not spell what the scanner reads. */
let ROUTES = manifest.routes.slice();
let WIDTHS = (manifest.widths || []).slice();
if (process.env.BSI_TYPE_ROUTES) ROUTES = process.env.BSI_TYPE_ROUTES.split(',').map(s => s.trim()).filter(Boolean);
if (process.env.BSI_TYPE_WIDTHS) WIDTHS = process.env.BSI_TYPE_WIDTHS.split(',').map(n => Number(n.trim())).filter(n => n > 0);
if (!WIDTHS.length) WIDTHS = [1280, 390];

if (process.env.BSI_TYPE_NO_FOLD) {
  verdict('[fold] SKIPPED — BSI_TYPE_NO_FOLD was set, so this ran against whatever preview was already on disk.');
} else {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (!existsSync(PREVIEW)) { find('P0', 'NO-PREVIEW', PREVIEW, 'the preview is absent and folding it failed: ' + String(e.message).slice(0, 200)); printAll(); process.exit(0); }
    find('P1', 'STALE-PREVIEW', PREVIEW, 'the preview could not be refolded: ' + String(e.message).slice(0, 200));
  }
}
const FILE = 'file://' + PREVIEW;

let browser;
try { browser = await chromium.launch({ executablePath: CHROMIUM }); }
catch (e) {
  try { browser = await chromium.launch(); }
  catch (e2) { find('P0', 'NO-BROWSER', 'playwright', 'chromium would not launch: ' + String(e2.message).slice(0, 200)); printAll(); process.exit(0); }
}

async function guard(code, where, what, fn, fallback) {
  try { return await fn(); }
  catch (e) { find('P0', code, where, what + ' — ' + String(e && e.message ? e.message : e).split('\n')[0].slice(0, 200)); return fallback; }
}

/* THE MEASUREMENT. Own text only, computed size off the rendered element. */
const MEASURE = () => {
  /* THE FLOORS AS THEY COMPUTE, NOT AS THE COMMENT ROUNDS THEM. --fs-2 is .78rem, which is
     12.48px at a 16px root, and tokens.css:300 documents it as "12.5px". The first version of
     this gate compared against 12.5 and reported 496 elements sitting exactly ON the grid floor
     as breaking it. Read the token, never the comment — this design system's own rule. */
  const SENTENCE = 14.4, GRID = 12.48, EDGE = 11;
  const out = { small: [], furniture: 0, measured: 0 };
  const seen = new Set();
  for (const el of document.querySelectorAll('#view *, .site-header *, .sub-nav *')) {
    let own = '';
    for (const n of el.childNodes) if (n.nodeType === 3) own += n.nodeValue;
    own = own.replace(/\s+/g, ' ').trim();
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const px = parseFloat(cs.fontSize);
    out.measured++;
    if (!(px < SENTENCE - 0.01)) continue;

    const inDateBlock = !!el.closest('.date-block');
    const sentenceShaped = own.length >= 40 || /\.\s/.test(own);
    let sev = null, why = '';
    if (px < EDGE - 0.05) { sev = 'below-every-floor'; why = 'below 11px, which is under every floor this system has'; }
    else if (px < GRID - 0.05 && !inDateBlock) { sev = 'edge-floor-spent-outside-date-block'; why = 'under the 12.48px grid floor and outside .date-block, where the 11px floor is the only place it may be spent'; }
    else if (sentenceShaped) { sev = 'prose-under-the-sentence-floor'; why = 'prose below the 14.4px sentence floor'; }
    if (!sev) { out.furniture++; continue; }

    const key = el.tagName + '.' + el.className + '|' + own.slice(0, 30);
    if (seen.has(key)) continue;
    seen.add(key);
    out.small.push({ px: Math.round(px * 100) / 100, kind: sev, tag: el.tagName.toLowerCase(),
                     cls: String(el.className || '').split(' ')[0].slice(0, 40), text: own.slice(0, 50), why });
  }
  return out;
};

let totalMeasured = 0, totalFurniture = 0;
const buckets = new Map();
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 } });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await guard('BOOT', FILE, 'the gate could not load the preview', async () => {
    await page.goto(FILE, { timeout: 60000 });
    await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  });
  await guard('BOOT', '#/signin', 'the demo director could not sign in', async () => {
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
  });

  for (const route of ROUTES) {
    const got = await guard('ROUTE', route + ' @' + width, 'the route would not settle', async () => {
      await page.evaluate(r => { location.hash = r; }, route);
      await page.waitForTimeout(260);
      return await page.evaluate(MEASURE);
    }, null);
    if (!got) continue;
    totalMeasured += got.measured; totalFurniture += got.furniture;
    for (const s of got.small) {
      const key = `${s.kind}|${s.px}px|${s.tag}.${s.cls}`;
      const b = buckets.get(key) || { ...s, n: 0, where: `${route} @${width}` };
      b.n++; buckets.set(key, b);
    }
  }
  await ctx.close();
}
verdict(`measured ${totalMeasured} elements carrying their own text across ${ROUTES.length} routes at ${WIDTHS.join(' and ')}px`);
verdict(`${totalFurniture} of them sit under 14.4px as grid or date-edge furniture, which the three floors permit`);

/* ------------------------------------------------------------------------------ the ratchet
   THIS IS A RATCHET AND NOT A PASS/FAIL, and the reason is the number. On the day it was
   written this gate found 1,124 elements under the floor their role is entitled to, every one
   of them pre-existing: 464 at 13.44px (--fs-3, which tokens.css:301 marks "LEGACY. Below the
   sentence floor. Do not use in new work."), 432 at 11px spending the date-edge floor outside
   .date-block — `.you-ini` is one the design skill names as a live violation in its own sheet —
   and 220 at 11.52px (--fs-1, "LEGACY. Below every floor").

   A gate that reports eleven hundred P0 on its first run is the hundred-red-lines problem
   docs/CHECKS.md already paid for once: a real failure becomes one red line among a hundred
   that were already red, and nobody looks. So the debt is RECORDED, named by band, and an
   INCREASE is the P0. That makes the check answerable — it cannot be satisfied by a legitimate
   decision, and the only thing that reddens it is somebody adding a new one. */
const BASE = join(ROOT, 'gates', 'type-floor-baseline.json');
const byKind = {};
for (const b of buckets.values()) byKind[b.kind] = (byKind[b.kind] || 0) + b.n;
const total = Object.values(byKind).reduce((a, n) => a + n, 0);

let base = null;
try { base = JSON.parse(readFileSync(BASE, 'utf8')); } catch (e) { base = null; }

if (process.env.BSI_TYPE_REBASELINE) {
  console.log(JSON.stringify({ recorded: 'the debt as measured', total, byKind }, null, 2));
} else if (!base) {
  find('P1', 'NO-BASELINE', BASE, `no recorded debt to compare against, so this run can only report: ${total} elements under the floor their role is entitled to.`);
} else if (total > base.total) {
  /* THE RED NAMES WHAT IT MEASURED, not a cause it has not established. Corrected 16 September
     2026 (GATES-2's governing rule, applied here): this said "Something new is painting text
     under the floor its role is entitled to", which is a claim about a CODE change — and this
     debt is an absolute COUNT of elements over a route set, against demo data seeded relative
     to the clock. Two things move it with no commit behind them, and this file's own baseline
     header names the second: a longer route list walks more of the same design, and the event
     rows on #/admin/events are "whatever is still upcoming", so the count "will rise again,
     with no commit behind it, the next time more events are ahead of the measuring moment".
     Measured on this tree on 16 September: 1180 over the 71-route manifest of d2c8913 against a
     baseline of 1120, of which 56 of the 60 are in the calendar-tracking band; and 1268 over
     the 80-route manifest, the extra 88 being the same design at nine addresses nothing used to
     walk. Neither is new debt and the old sentence said both were. The P0 still fires — a rise
     is a rise and re-cutting is a ruling, not a fix — but the line now hands the reader the
     corpus it was measured over so the comparison can be seen for what it is. */
  find('P0', 'FLOOR-WORSE', 'repo/assets/css',
    `the type-floor debt ROSE from ${base.total} to ${total}. By band: ` +
    Object.entries(byKind).map(([k, n]) => `${k} ${n} (was ${base.byKind[k] || 0})`).join(', ') +
    `. MEASURED OVER ${totalMeasured} elements across ${ROUTES.length} routes at ${WIDTHS.join('/')}px` +
    ` — the recorded debt was taken over a different corpus (the baseline file says which), so a` +
    ` rise is only a code regression if the route list and the seeded calendar have not moved.` +
    ` The per-selector work list below is what makes it attributable; compare that first.`);
} else if (total < base.total * 0.5) {
  /* A GATE THAT STOPPED MEASURING READS AS AN IMPROVEMENT, and this is the guard against it.
     A ratchet only ever P0s on a RISE, so the cheapest way to make this check green forever is
     to break its measurement — a wrong floor constant, a selector that matches nothing, a walk
     that signs in and gets the signed-out site. Every one of those shows up as the debt
     collapsing rather than as an error. Halving is far outside what a real repair does in one
     commit: the largest single band here is 344 elements of one selector. */
  find('P0', 'FLOOR-COLLAPSED', 'gates/type_floor.mjs',
    `the measured debt fell from ${base.total} to ${total}, which is more than half. That is far more likely to be this gate measuring less than the site improving — check that the walk signed in, that the floors are still the computed token values, and that the routes still render. If the drop is real, re-cut the baseline deliberately with BSI_TYPE_REBASELINE=1.`);
} else {
  verdict(`the recorded type-floor debt is ${base.total}; this run measured ${total}${total < base.total ? ' — lower, so the baseline can be re-cut' : ''}`);
}
for (const [k, n] of Object.entries(byKind)) verdict(`  ${k}: ${n}`);

/* The work list, so the debt stays a list of places rather than a number. */
const worst = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 10);
for (const w of worst) {
  find('P1', 'FLOOR-DEBT', `<${w.tag}${w.cls ? ' class="' + w.cls + '"' : ''}>  first seen ${w.where}`,
    `${w.px}px on ${w.n} element(s) — ${w.why}. Example text: "${w.text}"`);
}

await browser.close().catch(() => {});
printAll();
process.exit(0);
