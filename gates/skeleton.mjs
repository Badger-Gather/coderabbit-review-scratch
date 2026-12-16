/* SKELETON GATE — does the grey stand-in look like the page it stands in for?
   =============================================================================
   Written 27 August 2026 on Nicholas's report: "some of the skeleton audits aren't loading
   the shapes as they would appear in actuality."

   THE DEFECT CLASS. app.js draws a loading placeholder whose shape is chosen by the module's
   own registry `type` — SKEL_SHAPE, and a `_` fallback for any type with no entry. That
   fallback is one panel above a three-column grid of five image cards. Twenty of the
   twenty-six modules in the registry reach it, including five whose real page is ONE small
   card with a button on it. Nothing measured that, because nothing rendered the placeholder
   and the page side by side.

   WHY NO EXISTING GATE COULD SEE IT. Every browser gate here renders the folded preview, and
   the folded preview inlines every modules/*.json — so routeNeeds() returns an empty list,
   skelArm() is never reached and the placeholder NEVER PAINTS. The environment that proves
   the site is the one that is generous with it. This gate takes that generosity away on
   purpose: it strips the module files out of window.__INLINE_DATA__ before the app boots and
   holds the matching fetch open, so the 400 ms timer fires and the real placeholder — the one
   app.js draws, not a copy of it — paints for measurement.

   WHAT IT CHECKS

     SK1  Every registry `type` that can reach a placeholder has a shape of its own in
          SKEL_SHAPE, or is named in gates/skeleton-exemptions.json with a reason.
     SK2  Every shape IN SKEL_SHAPE is reachable — by a registry type, by a skelSlot() call in
          app.js, or by skelShapeFor()'s own three route names. A shape nothing can select is
          a shape nobody is maintaining.
     SK3  The placeholder's height is within tolerance of the real page's height.
     SK4  The placeholder OPENS with the same kind of block the page opens with. One position,
          not a sequence diff — that is the position directly under the header, and a fuzzy
          whole-sequence match fires on nearly every page, which an unattended fixing pass
          cannot separate from the real ones. The full sequences are printed as evidence and
          written to the JSON report; they are not themselves findings.
     SK5  The placeholder draws a picture strip only where the real page carries pictures.
     SK6  The placeholder draws a grid of boxes only where the real page has a grid, and draws
          one wherever the page does.

   WHAT IT DOES NOT CHECK, so a green run is not read as more than it is. It measures the real
   page SETTLED — after its own late-filling regions have filled. The height that decides
   layout shift is the one at the instant of the swap, when those regions are still empty;
   that number is printed beside each finding as `at-swap` and is NOT what SK3 judges. It also
   does not check timing, colour, contrast or motion: ux3.mjs owns those.

   Run:  node gates/skeleton.mjs
         BSI_SKEL_ROUTES='#/module/report,#/module/help' node gates/skeleton.mjs   # a subset
         BSI_SKEL_REPORT=_skel/report.json node gates/skeleton.mjs                 # where the
                                                                                   # JSON goes
   Prints findings and exits 0 — read stdout, not the exit code. Also writes a machine-readable
   report so a fixing pass can work through it one page at a time.                          */

import { chromium } from 'playwright';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';
const REPORT = join(ROOT, process.env.BSI_SKEL_REPORT || '_skel/report.json');

/* Tolerances. A placeholder is a promise about size, not a rendering of the page, so it is
   allowed to be wrong by the height of a card. 160px is one card plus its gap on this build;
   25% keeps a long page from failing on an absolute number it can never meet. */
const H_ABS = 160, H_PCT = 0.25;

const findings = [];
const rows = [];
const find = (sev, id, where, found, fix) => findings.push({ sev, id, where, found, fix });
const verdicts = [];
const verdict = l => verdicts.push(l);
let printed = false;

function printAll() {
  if (printed) return; printed = true;
  console.log('');
  const order = { P0: 0, P1: 1, P2: 2 };
  for (const f of [...findings].sort((a, b) => order[a.sev] - order[b.sev])) {
    console.log(`${f.sev} [${f.id}] ${f.where}`);
    console.log(`   found: ${f.found}`);
    console.log(`   fix:   ${f.fix}\n`);
  }
  for (const v of verdicts) console.log(v);
  const n = findings.length;
  const c = s => findings.filter(f => f.sev === s).length;
  console.log(`\nskeleton: ${n} finding${n === 1 ? '' : 's'} (${c('P0')} P0, ${c('P1')} P1, ${c('P2')} P2)`);
  try {
    mkdirSync(dirname(REPORT), { recursive: true });
    writeFileSync(REPORT, JSON.stringify({ generated: new Date().toISOString(), findings, rows }, null, 2));
    console.log(`report: ${REPORT.replace(ROOT + '/', '')}`);
  } catch (e) { console.log('report: could not be written — ' + String(e.message).slice(0, 120)); }
}
process.on('exit', printAll);

/* ============================================================ the source, read as source */
const APPPATH = join(REPO, 'assets', 'js', 'app.js');
if (!existsSync(APPPATH)) {
  find('P0', 'SK0', 'repo/assets/js/app.js', 'the app source is not at that path',
    'This gate cannot start. An empty run is not a clean run.');
  process.exit(0);
}
const APP = readFileSync(APPPATH, 'utf8');

/* SKEL_SHAPE is parsed by counting braces rather than by regex, for the reason
   route_manifest.mjs states about ADMIN_PANES: entries carry nested objects and comments with
   brackets in them, and a parser that over-reads agrees with itself in the wrong direction. */
function shapeBlock(src) {
  const start = src.indexOf('var SKEL_SHAPE = {');
  if (start < 0) return null;
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (!depth) return src.slice(open, i + 1); }
  }
  return null;
}
const BLOCK = shapeBlock(APP);
if (!BLOCK) {
  find('P0', 'SK0', 'repo/assets/js/app.js',
    'no `var SKEL_SHAPE = {` … `}` could be parsed',
    'Restore the plain object literal. This gate reads it the way route_manifest.mjs reads ADMIN_PANES; a computed map makes the check silently blind rather than loudly broken.');
  process.exit(0);
}
/* Keys at depth 1 only, so a nested field never reads as a shape name. */
const SHAPE_KEYS = (() => {
  const out = [];
  let depth = 0, i = 0;
  const src = BLOCK;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '{') { depth++; i++; continue; }
    if (c === '}') { depth--; i++; continue; }
    if (depth === 1) {
      /* A key may be quoted — "notice-doc", "design-system" — when the registry type it names is
         not an identifier (27 August 2026). A bare regex read those as no shape at all. */
      const m = /^(?:"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*:/.exec(src.slice(i));
      if (m) { out.push(m[1] || m[2]); i += m[0].length; continue; }
    }
    i++;
  }
  return out;
})();

/* Every key any skelSlot() call can ask for, read from the call sites themselves. */
const SLOT_KEYS = [...new Set([...APP.matchAll(/skelSlot\(\s*[^,]+,\s*"([a-z0-9_-]+)"/g)].map(m => m[1]))];
/* The names skelShapeFor() chooses on its own, by route rather than by registry type — read off
   the function's own `key: "…"` literals (27 August 2026; it was a hand-kept list of three, and
   the skeleton run gave the area pages and five untyped pages shapes of their own). */
const ROUTE_KEYS = (() => {
  const at = APP.indexOf('function skelShapeFor(');
  const fn = at < 0 ? '' : APP.slice(at, APP.indexOf('\n  }', at));
  return [...new Set(['_', ...[...fn.matchAll(/key:\s*"([a-z0-9_-]+)"/g)].map(m => m[1])])];
})();

const REG = JSON.parse(readFileSync(join(REPO, 'modules', 'registry.json'), 'utf8'));
const MODULES = REG.modules || [];

let EXEMPT = { types: {}, routes: {} };
const EXPATH = join(ROOT, 'gates', 'skeleton-exemptions.json');
if (existsSync(EXPATH)) { try { EXEMPT = JSON.parse(readFileSync(EXPATH, 'utf8')); } catch { /* reported below */ } }
const exemptType = t => EXEMPT.types && EXEMPT.types[t];
const exemptRoute = r => EXEMPT.routes && EXEMPT.routes[r];
/* "TALL" — his ruling, 27 August 2026: a page taller than the screen gets a stand-in one screen
   tall, not one page tall (the legal page settles at 18,504px; a placeholder that tall is a wall
   of grey). A route named under `tall` has its SK3 base capped at the viewport height, so the
   comparison is honest about what the stand-in is for rather than quiet by accident. */
const exemptTall = r => EXEMPT.tall && EXEMPT.tall[r];
const VIEW_H = 800;

/* ------------------------------------------------------------------------------- SK1, SK2 */
const typesSeen = new Map();
for (const m of MODULES) if (m.type) typesSeen.set(m.type, (typesSeen.get(m.type) || 0) + 1);

for (const [t, n] of [...typesSeen].sort()) {
  if (SHAPE_KEYS.includes(t)) continue;
  if (exemptType(t)) continue;
  const ids = MODULES.filter(m => m.type === t).map(m => m.id);
  find('P1', 'SK1', `registry type "${t}" — ${n} page${n === 1 ? '' : 's'}: ${ids.join(', ')}`,
    'no shape of its own, so every one of those pages loads behind the generic `_` placeholder: one panel above a three-column grid of five image cards',
    `Add a "${t}" entry to SKEL_SHAPE in repo/assets/js/app.js measured against the real page, or name the type in gates/skeleton-exemptions.json with the reason it is deliberately generic.`);
}
for (const k of SHAPE_KEYS) {
  if (typesSeen.has(k) || SLOT_KEYS.includes(k) || ROUTE_KEYS.includes(k)) continue;
  find('P2', 'SK2', `SKEL_SHAPE key "${k}"`,
    'no registry type carries that name, no skelSlot() call asks for it and skelShapeFor() never chooses it — nothing on the site can select this shape',
    `Delete the "${k}" entry, or point a skelSlot() call at it. A shape nothing can reach is a shape nobody is maintaining.`);
}
verdict(`[SK1] ${typesSeen.size} registry types, ${[...typesSeen.keys()].filter(t => SHAPE_KEYS.includes(t)).length} with a shape of their own`);
verdict(`[SK2] ${SHAPE_KEYS.length} shapes declared, ${SLOT_KEYS.length} of them reachable through a skelSlot() call`);

/* ============================================================================ the browser */
/* SOURCE ONLY. SK1 and SK2 are answered by reading app.js and the registry, and a fixing pass
   editing SKEL_SHAPE wants that answer in a second rather than in five minutes. The browser
   half is what proves a shape against a page, so this mode says so on the way out rather than
   printing a short report that reads like a clean one. */
if (process.env.BSI_SKEL_SOURCE_ONLY) {
  verdict('[SK3-6] not run — BSI_SKEL_SOURCE_ONLY was set, so no shape was measured against a page.');
  process.exit(0);
}
/* THE PREVIEW IS REFOLDED EVERY RUN, and this is not a convenience.
   Written this way on 27 August after gates/render.mjs was found to fold ONLY when the file is
   absent — so once a preview existed it measured whatever bytes were on disk, for a week, and
   four P0 findings surfaced the night somebody happened to refold by hand. A browser gate reads
   a GENERATED file; a generated file that is older than its source is a different site. Folding
   costs about two seconds against this gate's four minutes.
   BSI_SKEL_NO_FOLD=1 skips it, for the one case that needs it: measuring a preview you built
   deliberately. A skipped fold is announced, so a stale run can never read as a fresh one. */
if (process.env.BSI_SKEL_NO_FOLD) {
  verdict('[fold] SKIPPED — BSI_SKEL_NO_FOLD was set, so everything below was measured against whatever preview was already on disk.');
} else {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW], { stdio: 'ignore' });
  } catch (e) {
    if (!existsSync(PREVIEW)) {
      find('P0', 'SK0', 'preview/Badger_Supports_Intranet_PREVIEW.html',
        'the preview is absent and folding it failed: ' + String(e.message).slice(0, 160),
        'Run python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html and try again.');
      process.exit(0);
    }
    find('P1', 'SK0', 'preview/Badger_Supports_Intranet_PREVIEW.html',
      'the preview could not be refolded, so everything below was measured against the bytes already on disk: ' + String(e.message).slice(0, 160),
      'Fix the fold before reading any measurement here. A generated file older than its source is a different site.');
  }
}
const FILE = 'file://' + PREVIEW;

const MANIFEST = join(ROOT, 'gates', 'routes.json');
let ROUTES = existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, 'utf8')).routes || []) : [];
if (process.env.BSI_SKEL_ROUTES) ROUTES = process.env.BSI_SKEL_ROUTES.split(',').map(s => s.trim()).filter(Boolean);
else ROUTES = ROUTES.filter(r => !exemptRoute(r));
if (!ROUTES.length) {
  find('P0', 'SK0', 'gates/routes.json', 'no addresses were left to walk', 'A run with no routes is not a clean run.');
  process.exit(0);
}

/* The two readers below run IN THE PAGE and are the whole comparison. They are deliberately
   coarse: a placeholder is a promise about the SHAPE of what is coming, so the vocabulary is
   the six things a member can actually see — a bar across the top, a big banner, a grid of tiles, a
   wall of notes, a panel, a grid of cards — and a count where a count is what differs. */
const READERS = `
/* THE VOCABULARY. Six words, and they are the six things a member can see on one of these
   pages: a bar across the top, a row of text, a grid of cards, a panel, a grid of tiles or a
   wall of notes. A TITLE BAND AND A SEARCH BAR ARE ONE WORD, because the stand-in has exactly
   one block for both of them — reading them as two reported every admin address and the
   resource finder as opening wrongly when they open exactly as they should. Both readers below answer in the SAME six words, which
   is the only reason the two answers can be compared at all. Grounded in the real class names
   on this build — read off the pages themselves on 27 August 2026, not guessed. */
window.__realTokens = function (view) {
  function classify(c, depth) {
    var tag = c.tagName.toLowerCase(), cl = ' ' + (c.className && c.className.baseVal !== undefined ? '' : String(c.className || '')) + ' ';
    if (/\\bcrumb\\b/.test(cl)) return null;
    if (/\\bsk\\b/.test((String(c.className || '')).split(' ')[0] || '')) return null;
    if (c.getBoundingClientRect().height < 4) return null;
    if (/\\bpage-head\\b/.test(cl)) return 'bar';
    if (/\\bsk-slot\\b/.test(cl)) return 'slot';
    if (c.querySelector('.psg-tile')) return 'tiles:' + c.querySelectorAll('.psg-tile').length;
    if (c.querySelector('.dp-note')) return 'notes:' + c.querySelectorAll('.dp-note').length;
    if (/\\bhero\\b|home-welcome/.test(cl)) return 'hero';
    if (/\\bjump-list\\b/.test(cl)) return 'jump';
    if (/\\bfindbar\\b|\\bsearch-row\\b|\\bfinder-bar\\b/.test(cl) || c.querySelector('input[type=search]')) return 'bar';
    if (/\\bgrid\\b/.test(cl)) return 'cards:' + (((cl.match(/grid-(\\d)/) || [])[1]) || '?') + 'x' + c.children.length;
    if (/\\bdirgrid\\b/.test(cl)) return 'cards:3x' + c.children.length;
    if (/\\bres-list\\b|\\brs-list\\b|\\blk\\b|\\bjump-list\\b/.test(cl)) return 'rows:' + c.children.length;
    if (/\\bcard\\b/.test(cl)) return 'panel';
    if (tag === 'p' || /\\bmuted\\b|\\bnote\\b|\\bsrc-note\\b|\\bcampus-only\\b/.test(cl)) return 'text';
    /* AN UNCLASSED WRAPPER IS NOT A BLOCK — it is whatever it is holding. Several pages wrap
       one real thing in a bare div, and reading those as 'block' made a page that opens with a
       form read as opening with nothing in particular. One level only. */
    if (!String(c.className || '').trim() && depth < 2 && c.firstElementChild) return classify(c.firstElementChild, depth + 1);
    /* A BLOCK NAMES ITSELF. 'block' on its own tells a fixing pass nothing it can act on, so
       the element's own first class name is carried through — the reader stays coarse and the
       report stays diagnosable. */
    var own = String(c.className || '').trim().split(/\\s+/)[0];
    return own ? 'block(' + own + ')' : 'block';
  }
  var out = [];
  for (var i = 0; i < view.children.length; i++) {
    var t = classify(view.children[i], 0);
    if (t === null) continue;
    if (out.length && out[out.length - 1] === t && /^(text|block|jump)$/.test(t)) continue;
    out.push(t);
  }
  return out;
};
window.__skelTokens = function (root) {
  var out = [], body = root.querySelector('.sk-body'); if (!body) return out;
  for (var i = 0; i < body.children.length; i++) {
    var c = body.children[i], cl = ' ' + String(c.className || '') + ' ';
    if (/sk-hero/.test(cl)) out.push('hero');
    else if (/sk-bar/.test(cl)) out.push('bar');
    else if (/sk-tiles/.test(cl)) out.push('tiles:' + c.children.length);
    else if (/sk-pins/.test(cl)) out.push('notes:' + c.children.length);
    else if (/sk-panel/.test(cl)) out.push('panel');
    else if (/sk-lines/.test(cl)) out.push('text');
    else if (/sk-h/.test(cl)) out.push('bar');
    else if (/\\bgrid\\b/.test(cl)) {
      var cols = (cl.match(/grid-(\\d)/) || [])[1] || '?';
      var cards = c.querySelectorAll(':scope > .sk-card').length;
      var pans = c.querySelectorAll(':scope > .sk-panel').length;
      out.push('cards:' + cols + 'x' + (cards || pans));
    } else out.push('block');
  }
  var m = [];
  for (var j = 0; j < out.length; j++) { if (m.length && m[m.length - 1] === out[j] && /^(text|block)$/.test(out[j])) continue; m.push(out[j]); }
  return m;
};
(function () {
  /* THE HEIGHT AT THE INSTANT THE PAGE LANDS, which is the number layout shift is measured
     against and is NOT the number SK3 judges. #view is built by the shell after this script
     runs, so arming on DOMContentLoaded observed nothing and every page reported its settled
     height twice. Poll until the outlet exists, then watch it. */
  window.__firstPaint = 0;
  var tries = 0;
  var arm = function () {
    var v = document.getElementById('view');
    if (!v) { if (tries++ < 400) return setTimeout(arm, 20); return; }
    new MutationObserver(function () {
      if (window.__firstPaint) return;
      if (v.querySelector('.sk')) return;
      if (!(v.textContent || '').trim()) return;
      requestAnimationFrame(function () {
        if (!window.__firstPaint) window.__firstPaint = Math.round(v.getBoundingClientRect().height);
      });
    }).observe(v, { childList: true });
  };
  arm();
})();
`;

const kind = t => String(t).split(':')[0].split('(')[0];
/* The six words, for the sentence a finding is read in. */
const WORD = { bar: 'bar across the top', hero: 'big banner', panel: 'panel',
               text: 'row of text', jump: 'row of links', cards: 'grid of boxes',
               tiles: 'grid of tiles', notes: 'wall of notes', rows: 'long list',
               slot: 'reserved slot', block: 'block' };

const browser = await chromium.launch({ executablePath: CHROMIUM });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();          /* the real page — never holds anything back */
await page.addInitScript(READERS);

async function guard(id, where, what, fn, fallback) {
  try { return await fn(); }
  catch (e) {
    find('P1', id, where, what + ' — ' + String(e && e.message ? e.message : e).split('\n')[0].slice(0, 200),
      'Re-run this one address with BSI_SKEL_ROUTES set to it and watch the browser; a driving failure here is not a finding about the placeholder.');
    return fallback;
  }
}

/* Sign in once. Every cold load below restores the session from localStorage, which is what
   makes 2 × N page loads affordable — the sign-in round trip is paid once, not per route. */
await guard('SK0', FILE, 'the gate could not sign the demo director in', async () => {
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
  if (await page.$('#in-user')) {
    await page.fill('#in-user', ADMIN);
    /* Staged sign-in (pass 3 restyle): Continue advances the email stage, and only then
       is the password field visible to fill. Same repair gates/render.mjs already carries;
       without it the fill waits on a hidden field and the gate reports a driving failure
       as an SK0 finding. Repair made 15 November 2026 with the skeleton audit. */
    await page.click('#btn-signin');
    await page.waitForSelector('#in-pass', { state: 'visible', timeout: 15000 });
    await page.fill('#in-pass', ADMIN_PW);
    await page.click('#btn-signin');
    await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
    await page.waitForTimeout(400);
  }
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 }).catch(() => {});
  }
});
const signedIn = await page.evaluate(() => !document.getElementById('in-user')).catch(() => false);
if (!signedIn) {
  find('P0', 'SK0', '#/signin', 'the sign-in form is still on screen after signing in as the demo director',
    'Every measurement below would have been taken signed out. Fix the sign-in before reading anything else here.');
  process.exit(0);
}

/* THE HOLD. __INLINE_DATA__ is assigned by a script the folded preview writes, and this init
   script runs before it, so the assignment is intercepted rather than raced: the module files
   are removed on the way in and the matching fetch is held open for ever. registry.json is
   left alone — nothing boots without it, and skelShapeFor() reads it to pick the shape. */
const HOLD = `(function () {
  var real = null, stash = {}, waiting = [], released = false, seen = [], opened = {};
  var keep = /modules\\/registry\\.json$/;
  var answer = function (key) {
    return { ok: true, json: function () { return Promise.resolve(key ? stash[key] : {}); } };
  };
  var keyFor = function (s) {
    var k = Object.keys(stash);
    for (var i = 0; i < k.length; i++) if (s.indexOf(k[i]) > -1) return k[i];
    return null;
  };
  Object.defineProperty(window, '__INLINE_DATA__', {
    configurable: true,
    get: function () { return real; },
    set: function (v) {
      real = v; if (!v) return;
      var k = Object.keys(v);
      for (var i = 0; i < k.length; i++) {
        if (/^modules\\//.test(k[i]) && !keep.test(k[i])) { stash[k[i]] = v[k[i]]; delete v[k[i]]; }
      }
    }
  });
  var of = window.fetch;
  window.fetch = function (u) {
    var s = String(u).split('?')[0];
    if (/modules\\//.test(s) && !keep.test(s)) {
      var key = keyFor(s);
      if (seen.indexOf(s) < 0) seen.push(s);
      /* A KEY THAT HAS BEEN LET GO STAYS LET GO. The gated modules go round a longer path —
         ensureData → api → the Mock → loadJSON → fetch — and the Mock re-issues the request
         AFTER the release rather than before it. Answering only what happened to be in flight
         at that instant left those five pages holding for ever and measured the honest-failure
         card as if it were the page. Found by counting the requests, not by reading the code. */
      console.log('HOLD ask ' + s + ' key=' + key + ' have=' + (key && stash[key] ? 'yes' : 'NO') + (released || opened[key] ? ' (open)' : ' (held)'));
      if (released || opened[key]) return Promise.resolve(answer(key));
      return new Promise(function (res) { waiting.push({ key: key, res: res }); });
    }
    return of.apply(this, arguments);
  };
  /* THE RELEASE, IN TWO STEPS, AND THE TWO STEPS ARE THE WHOLE POINT.

     __skelRelease() answers ONLY the requests that were already outstanding when the stand-in
     was standing. Those are exactly the files routeNeeds() asked for — the page's own data —
     so the page paints, and every region the page reserves for itself STAYS RESERVED, because
     the files those regions read are still held. That is the height at hand-off, and it is the
     number a jump is measured against.

     Without this split the folded preview answers everything out of memory in the same turn,
     the page's own regions fill before anything can be measured, and hand-off and settled come
     out as the same number — which reads as a stand-in that is short by the height of an
     Instagram embed nobody was ever waiting on.

     __skelReleaseAll() then lets the rest go, and the page settles. */
  window.__skelRelease = function () {
    var w = waiting; waiting = [];
    for (var j = 0; j < w.length; j++) {
      if (w[j].key) { opened[w[j].key] = 1; if (real && !(w[j].key in real)) real[w[j].key] = stash[w[j].key]; }
      w[j].res(answer(w[j].key));
    }
    return w.length;
  };
  window.__skelStats = function () { return { held: waiting.length, seen: seen.slice(), opened: Object.keys(opened) }; };
  window.__skelReleaseAll = function () {
    released = true;
    var k = Object.keys(stash);
    for (var i = 0; i < k.length; i++) if (real && !(k[i] in real)) real[k[i]] = stash[k[i]];
    var w = waiting; waiting = [];
    for (var j = 0; j < w.length; j++) w[j].res(answer(w[j].key));
    return w.length;
  };
})();`;

/* ONE LOAD PER ADDRESS, AND THE RELEASE IN THE MIDDLE OF IT. The first version measured the
   page twice — once held, once free — and the two numbers were taken from two different loads
   of the site, which is two different pages as far as any height is concerned. Worse, an init
   script is permanent once added, so the hold installed for the placeholder was still holding
   when the free load was measured and every address after the first reported a page that drew
   NOTHING. Holding, measuring, releasing and measuring again inside ONE load is also the only
   way to see the height at HAND-OFF: the instant the placeholder is replaced, before the
   page's own late-filling regions have filled. That is the number layout shift is measured
   against.
   A hash-only goto is a same-document navigation and runs no init script, so about:blank in
   between is what makes each load genuinely cold. */
const held = await ctx.newPage();
if (process.env.BSI_SKEL_DEBUG) {
  held.on('console', m => { const t = m.text(); if (t.startsWith('HOLD ')) console.log('        ' + t); else if (m.type() === 'error') console.log('        CONSOLE-ERROR ' + t.slice(0, 200)); });
  held.on('pageerror', e => console.log('        PAGEERROR ' + String(e).slice(0, 200)));
}
await held.addInitScript(READERS);
await held.addInitScript(HOLD);

let walked = 0, painted = 0;
for (const r of ROUTES) {
  const row = { route: r };

  const m = await guard('SK0', r, 'this address could not be measured', async () => {
    await held.goto('about:blank');
    await held.goto(FILE + r, { timeout: 60000 });

    /* ---- the stand-in, forced. 400 ms is app.js's own delay before it paints. */
    const there = await held.waitForSelector('#view .sk', { timeout: 6000 }).then(() => true).catch(() => false);
    let skel = { none: true };
    if (there) {
      skel = await held.evaluate(() => {
        const sk = document.querySelector('#view .sk');
        return {
          key: sk.getAttribute('data-skel'),
          h: Math.round(sk.getBoundingClientRect().height),
          tokens: window.__skelTokens(sk),
          pics: sk.querySelectorAll('.sk-img').length
        };
      });
    }

    /* ---- let the page's OWN data go, and measure it landing */
    const let1 = await held.evaluate(() => (window.__skelRelease ? window.__skelRelease() : -1));
    const cleared = await held.waitForFunction(() => !document.querySelector('#view .sk'), { timeout: 9000 }).then(() => true).catch(() => false);
    if (!cleared) {
      const st = await held.evaluate(() => (window.__skelStats ? window.__skelStats() : null)).catch(() => null);
      find('P1', 'SK0', r, `the stand-in never came down after the page's own data was released (${let1} request${let1 === 1 ? '' : 's'} answered; still held: ${st ? st.held : '?'})`,
        'Everything measured for this address after this point is the failure card, not the page. Walk this address on its own with BSI_SKEL_DEBUG=1.');
    }
    if (process.env.BSI_SKEL_DEBUG) {
      const st = await held.evaluate(() => (window.__skelStats ? window.__skelStats() : null)).catch(() => null);
      const tx = await held.evaluate(() => (document.getElementById('view').textContent || '').trim().slice(0, 90)).catch(() => '');
      console.log(`  debug ${r}: answered ${let1}, cleared ${cleared}, asked for ${st ? st.seen.join(' ') : '?'}`);
      console.log(`        settled text: ${JSON.stringify(tx)}`);
    }
    await held.waitForTimeout(650);
    const handoff = await held.evaluate(() => {
      const v = document.getElementById('view');
      return window.__firstPaint || Math.round(v.getBoundingClientRect().height);
    });
    /* ---- now let everything else go, and let it settle */
    await held.evaluate(() => window.__skelReleaseAll && window.__skelReleaseAll());
    await held.waitForTimeout(1600);
    const real = await held.evaluate(() => {
      const v = document.getElementById('view');
      const key = k => !!v.querySelector('[data-edit^="' + k + '"]');
      return {
        h: Math.round(v.getBoundingClientRect().height),
        tokens: window.__realTokens(v),
        pics: v.querySelectorAll('img').length,
        text: (v.textContent || '').trim().length,
        notFound: key('app:notfound:') || key('app:module:page-not-found'),
        failed: key('app:route:gated-title')
      };
    });
    return { skel, real: { ...real, atSwap: handoff || real.h } };
  }, null);
  if (!m) continue;

  walked++;
  const { skel, real } = m;
  row.real = real; row.skel = skel;
  rows.push(row);

  if (!real.text) {
    find('P1', 'SK0', r, 'the page painted nothing at all after the stand-in was released',
      'Nothing below can be measured against an empty page. Walk this one address on its own and watch it.');
    continue;
  }
  /* NOTHING TO COMPARE A STAND-IN WITH. Three addresses in the manifest render the site's own
     "Page Not Found" card, and a fourth names a module the registry does not carry. Measuring a
     stand-in against a not-found card reports the stand-in as wrong about a page that does not
     exist — which is a finding about the manifest, and route_manifest.mjs is where it belongs. */
  if (real.notFound) {
    row.note = 'the address does not resolve to a page';
    find('P2', 'SK0', r, 'this address renders the site\'s own "Page Not Found" card, so there is no page for a stand-in to stand in for',
      'Nothing here is a defect in the loading state. Take the address out of gates/routes.json or give it a page — gates/route_manifest.mjs is the gate that owns this.');
    continue;
  }
  if (real.failed) {
    row.note = 'the page never loaded its data';
    find('P1', 'SK0', r, 'the page settled on "Unable to Load Page" rather than on its own content',
      'The stand-in cannot be measured against a failure card. Walk this address on its own with BSI_SKEL_DEBUG=1 and see which file never answered.');
    continue;
  }
  if (skel.none) { row.note = 'no stand-in — this address has its data before it routes'; continue; }
  painted++;

  /* ---- SK3, the height. Judged against the page AT HAND-OFF, which is the instant the
     stand-in is replaced and the moment any jump is visible. The settled height is printed
     beside it because a page that grows a long way after hand-off has its OWN reserved regions
     doing that work, and that is not this shape's job. */
  const base = exemptTall(r) ? Math.min(real.atSwap, VIEW_H) : real.atSwap;
  if (exemptTall(r) && real.atSwap > VIEW_H) row.tall = `judged against one screen (${VIEW_H}px) by ruling; the page is ${real.atSwap}px`;
  const gap = skel.h - base;
  const tol = Math.max(H_ABS, Math.round(base * H_PCT));
  row.gap = gap; row.tolerance = tol;
  if (Math.abs(gap) > tol) {
    find(gap < 0 ? 'P1' : 'P2', 'SK3', `${r} — shape "${skel.key}"`,
      `the grey stand-in is ${skel.h}px and the page is ${base}px at hand-off (${gap > 0 ? '+' : ''}${gap}px, tolerance ±${tol}px; it settles at ${real.h}px)`,
      gap < 0
        ? `The stand-in is short, so everything below it jumps down when the page lands. Give "${skel.key}" more of what the page actually has, or a shape of its own.`
        : `The stand-in is tall, so the page collapses upward when it lands. Take blocks out of "${skel.key}" until it matches.`);
  }

  /* ---- SK4, the block the page OPENS with. One comparison, not a sequence diff: a fuzzy
     sequence match produces a finding on nearly every page and an unattended fixing pass
     cannot tell a real one from noise. This is the position that matters — directly under the
     header, the worst place on a page to be wrong — and it is either right or it is not. */
  const sk = skel.tokens.map(kind), rk = real.tokens.map(kind);
  row.skelTokens = skel.tokens; row.realTokens = real.tokens;
  if (rk.length && sk.length && sk[0] !== rk[0]) {
    find('P1', 'SK4', `${r} — shape "${skel.key}"`,
      `the stand-in opens with a ${WORD[sk[0]] || sk[0]} and the page opens with a ${WORD[rk[0]] || rk[0]} · stand-in [${skel.tokens.join(' · ')}] · page [${real.tokens.join(' · ')}]`,
      `Make "${skel.key}" open with the same kind of block the page opens with. Every module page on this site opens with the bar across the top, so a shape for one of them starts with bar: 1.`);
  }

  /* ---- SK6, the boxes. A grid of card placeholders is the loudest thing a stand-in can draw
     and the easiest to be wrong about: five of these pages are one small card and get three. */
  const skGrid = skel.tokens.filter(t => t.startsWith('cards:'));
  const rlGrid = real.tokens.filter(t => t.startsWith('cards:'));
  if (skGrid.length && !rlGrid.length) {
    const instead = real.tokens.filter(t => /^(rows|tiles|notes|panel)/.test(t));
    find('P1', 'SK6', `${r} — shape "${skel.key}"`,
      `the stand-in draws a grid of boxes (${skGrid.join(', ')}) and the page draws ${instead.length ? instead.join(', ') + ' instead' : 'no grid at all'} · page [${real.tokens.join(' · ')}]`,
      `Take the grid out of "${skel.key}", or give this type a shape of its own. A stand-in may not promise boxes that never arrive.`);
  } else if (!skGrid.length && rlGrid.length) {
    find('P2', 'SK6', `${r} — shape "${skel.key}"`,
      `the page draws a grid of boxes (${rlGrid.join(', ')}) and the stand-in draws none · stand-in [${skel.tokens.join(' · ')}]`,
      `Add the grid to "${skel.key}" so the space the boxes will take is held while they load.`);
  }

  /* ---- SK5, the pictures */
  if (skel.pics > 0 && real.pics === 0) {
    find('P1', 'SK5', `${r} — shape "${skel.key}"`,
      `the stand-in draws ${skel.pics} picture strip${skel.pics === 1 ? '' : 's'} and the page carries no pictures at all`,
      `A stand-in may not promise a picture that never arrives. Set img: 0 on "${skel.key}", or give this type a shape of its own.`);
  }
}

verdict(`[SK3-6] ${walked} of ${ROUTES.length} addresses were measured; ${painted} of them paint a grey stand-in at all`);
await browser.close();
process.exit(0);
