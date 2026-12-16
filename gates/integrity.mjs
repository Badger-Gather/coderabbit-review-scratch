/* INTEGRITY GATE — every reference resolves.
   =============================================================================
   The class of bug this exists for: a reference that points at nothing. It has now
   bitten four times in this codebase and each time it survived to a build:

     · `icon("i-mail")` with no <symbol id="i-mail"> — the <use> resolves to nothing,
       the CSS reserves the box, and the label sits beside a blank gap.
     · CSS matching `.item-row.done` while the renderer emits `row-done` — so a
       completed module shows a white tick on white.
     · a jump-list `<a href="#lg-x">` with no preventDefault — the hash changes,
       route() cannot parse it, and the else-chain silently swaps the view to Home.
     · a stylesheet the fold script does not list — no 404, the rules just vanish.

   None of these throw. Nothing goes red. They are only visible if you enumerate the
   references and check the other end, which is what this file does.

   Every check is TWO-WAY where both directions are the same bug: a CSS class no
   renderer emits is dead code, and a class a renderer emits that no CSS styles is an
   invisible feature. You cannot tell which one you have by reading either file.

   Run:  node gates/integrity.mjs        Calibrated by gates/cal_integrity.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                     */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { chromium } from 'playwright';

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it: BSI_CHROMIUM wins, then the sandbox path if it is
   really there, otherwise `undefined` — which tells Playwright to use the browser it
   installed itself. Without this every gate throws on a machine that is not the sandbox. */
import { existsSync as __ex } from 'fs';

/* THE ADMIN ADDRESSES COME FROM gates/routes.json. Repointed 2026-08-14.

   This list used to carry them by hand, and so did five other gates and two ops scripts: one
   pane meant eight edits, and none of the six ran when somebody forgot. The member routes
   below stay literal — each gate drives a deliberately different set of those and collapsing
   them would be a coverage change wearing a refactor's clothes. Only the admin half moves,
   because the admin half is the half that goes stale.

   The immediate reason: the Admin port stops #/admin being a destination and deletes the
   Permissions pane. A hand list holding either address goes green against a page it is not
   measuring. gates/route_manifest.mjs asserts the manifest is complete against ADMIN_PANES,
   which is what makes reading it safe rather than merely shorter. */
import { adminRoutes } from './routelist.mjs';

const CHROMIUM = process.env.BSI_CHROMIUM
  || (__ex('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);


const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });
const read = p => readFileSync(join(REPO, p), 'utf8');

const html = read('index.html');
const app = read('assets/js/app.js');
const mod = existsSync(join(REPO, 'assets/js/module-skills.js')) ? read('assets/js/module-skills.js') : '';
const editor = existsSync(join(REPO, 'assets/js/editor.js')) ? read('assets/js/editor.js') : '';
const css = read('assets/css/intranet.css');
const cssSkills = existsSync(join(REPO, 'assets/css/skills-guide.css')) ? read('assets/css/skills-guide.css') : '';
/* Was `read('apps-script/Code.gs')`. That file went with the Apps Script backend on 30 July
   2026 and this line threw ENOENT before any assertion ran — integrity.mjs is a REGISTERED
   T2 check, so it has been dead in a tier nobody runs since. Same migration portready.mjs
   and parity.mjs already made. */
const readRoot = p => readFileSync(join(ROOT, p), 'utf8');
const srvStore = readRoot('netlify/lib/store.mjs');
const srvEvents = readRoot('netlify/actions/events.mjs');
const srvContent = readRoot('netlify/actions/content.mjs');
/* The Skills Guide ships its own icon() and its own ICONS map (module-skills.js:14,68),
   so its references must be checked against ITS sprite, not the shell's. Checking them
   against the shell reported sixteen false orphans on the first run — the module contract
   says a self-rendering module owns its own internals, and a gate that forgets that
   manufactures work. */
const shellJs = app + '\n' + editor;
const js = app + '\n' + mod + '\n' + editor;
const allCss = css + '\n' + cssSkills;

/* ---------- 1. icons: every reference has a symbol, every symbol is referenced ---- */
{
  const symbols = new Set([...html.matchAll(/<symbol id="([^"]+)"/g)].map(m => m[1]));
  const refs = new Set([...shellJs.matchAll(/\bicon\(\s*["']([^"']+)["']/g)].map(m => m[1]));
  [...html.matchAll(/<use href="#(i-[^"]+)"/g)].forEach(m => refs.add(m[1]));

  const orphanRefs = [...refs].filter(r => !symbols.has(r));
  if (orphanRefs.length) find('P1', 'icon', orphanRefs.length + ' icon reference(s) have no <symbol> in the sprite', orphanRefs.join(', '));

  /* the module's own sprite, same check, its own two ends */
  if (mod) {
    const modIcons = new Set([...(/(var ICONS = \{[\s\S]*?\n  \};)/.exec(mod) || ['', ''])[1]
      .matchAll(/["']?([a-z][\w-]*)["']?\s*:/g)].map(m => m[1]));
    const modRefs = new Set([...mod.matchAll(/\bicon\(\s*["']([^"']+)["']/g)].map(m => m[1]));
    const modOrphans = [...modRefs].filter(r => !modIcons.has(r));
    if (modOrphans.length) find('P1', 'icon', modOrphans.length + ' Skills Guide icon reference(s) have no entry in its own ICONS map', modOrphans.join(', '));
  }

  const unused = [...symbols].filter(s => !refs.has(s));
  if (unused.length) find('P2', 'icon', unused.length + ' sprite symbol(s) are never referenced', unused.join(', '));

  /* icon() must refuse to emit a <use> for a name it cannot resolve — the guard that
     would have made the i-mail orphan visible on the first render instead of never. */
  const iconFn = /function icon\s*\([\s\S]{0,600}?\n  \}/.exec(app);
  if (iconFn && !/SPRITE|symbol|known|guard/i.test(iconFn[0])) {
    find('P2', 'icon-guard', 'icon() emits a <use> without checking the symbol exists',
      'a missing symbol renders as a blank gap and nothing reports it');
  }
}

/* ---------- 2. modules: registry ↔ data files, both directions ------------------- */
{
  const reg = JSON.parse(read('modules/registry.json'));
  const files = new Set(readdirSync(join(REPO, 'modules')).filter(f => f.endsWith('.json') && f !== 'registry.json'));
  const declared = new Set();
  (reg.modules || []).forEach(m => {
    if (m.data) {
      const base = m.data.replace(/^modules\//, '');
      declared.add(base);
      if (!files.has(base)) find('P1', 'module', 'registry names a data file that does not exist: ' + m.data, 'module id ' + m.id);
    }
    if (m.area && !(reg.areas || []).some(a => a.id === m.area)) {
      find('P1', 'module', 'module "' + m.id + '" is filed under an area that does not exist: ' + m.area);
    }
  });
  /* Intentional exceptions, each with its reason. An allowlist keeps the check honest:
     without one, the true finding sits in a list of known-fine noise and stops being read. */
  const NOT_A_MODULE = {
    'contacts.json': 'the who-to-reach-out-to seed; rendered inside area pages and overridden by the admin pane, never routed to',
    'link-registry.json': 'the URL registry — data every page may reference by id, not a module anyone visits; loaded in boot() beside contacts.json'
  };
  [...files].filter(f => !declared.has(f)).forEach(f => {
    if (NOT_A_MODULE[f]) return;
    find('P2', 'module', 'modules/' + f + ' has no registry entry, so nothing can reach it');
  });
}

/* ---------- 3. state classes: CSS ↔ renderer, both directions -------------------
   Scoped to STATE-shaped classes, because a full class diff is noise. A state class is
   one that appears as the second class of a compound selector (.item-row.done) or whose
   name is a known state word. Those are the ones where a mismatch is invisible. */
{
  /* Narrow on purpose. Generic English words — active, past, selected, disabled — are
     also JSON field names and prose in this codebase, and including them produced four
     false findings that would have sent someone hunting dead CSS that was never dead.
     The check earns its keep on PROJECT-SHAPED state names plus anything the CSS itself
     treats as a state by using it as the second half of a compound selector. */
  const STATE = /^(done|row-done|locked|armed|revised|row-[a-z-]+|is-[a-z-]+|has-[a-z-]+|ev-is-[a-z-]+)$/;
  const cssClasses = new Set();
  const compound = new Set();
  for (const m of allCss.matchAll(/\.([a-zA-Z][\w-]*)/g)) cssClasses.add(m[1]);
  for (const m of allCss.matchAll(/\.([a-zA-Z][\w-]*)\.([a-zA-Z][\w-]*)/g)) { compound.add(m[2]); compound.add(m[1]); }

  /* every class name any renderer can put in the DOM */
  const emitted = new Set();
  /* A class list built by concatenation — `class="ev-card' + (full ? " ev-is-full" : "")`
     — is truncated by a naive class="..." match, so the conditional half looks unemitted.
     That produced three false "styled but never emitted" findings on the first run. Take
     every string literal that looks like a bare class list too. */
  for (const m of js.matchAll(/class="([^"'+]*)/g)) m[1].split(/\s+/).filter(Boolean).forEach(c => emitted.add(c));
  for (const m of js.matchAll(/class="/g)) {
    /* take the window from class=" up to the tag close, and read every quoted fragment
       inside it — that is the whole concatenated attribute, conditionals included.
       Scanning ALL string literals instead was too broad and invented three findings
       from ordinary prose ("past", "selected", "disabled"). */
    const win = js.slice(m.index, m.index + 320).split(/>['"]/)[0];
    for (const f of win.matchAll(/["']([^"'<>]*)["']/g)) {
      f[1].split(/\s+/).filter(t => /^[a-z][\w-]*$/.test(t)).forEach(c => emitted.add(c));
    }
    (win.match(/class="([^"]*)/) || ['', ''])[1].split(/\s+/).filter(Boolean).forEach(c => emitted.add(c));
  }
  for (const m of js.matchAll(/classList\.(?:add|toggle|remove)\(\s*["']([^"']+)["']/g)) emitted.add(m[1]);
  for (const m of js.matchAll(/className\s*=\s*["']([^"']+)["']/g)) m[1].split(/\s+/).forEach(c => emitted.add(c));
  for (const m of html.matchAll(/class="([^"]*)"/g)) m[1].split(/\s+/).filter(Boolean).forEach(c => emitted.add(c));

  /* A class built as a PREFIX plus a variable — `class="item-row row-' + state + '"` —
     leaves only `row-` in the extract, so `row-todo` and `row-overdue` looked unemitted
     and were reported as dead CSS for a whole phase. They are emitted on every render.
     A truncated prefix means the gate CANNOT know the suffixes, so it must not claim
     they are absent: treat any styled class the prefix covers as possibly emitted. */
  const partials = [...emitted].filter(c => c.endsWith('-') && c.length > 2);
  const coveredByPrefix = c => partials.some(pre => c.startsWith(pre) && c !== pre);
  const styledStates = [...cssClasses].filter(c => STATE.test(c) || compound.has(c));
  const deadInCss = styledStates.filter(c => STATE.test(c) && !emitted.has(c) && !coveredByPrefix(c));
  if (deadInCss.length) {
    find('P1', 'state', deadInCss.length + ' state class(es) are styled but no renderer emits them',
      deadInCss.join(', ') + ' — the style never applies and nothing reports it');
  }
  const isState = c => STATE.test(c) || compound.has(c);
  const unstyled = [...emitted].filter(c => isState(c) && !cssClasses.has(c));
  if (unstyled.length) {
    find('P1', 'state', unstyled.length + ' state class(es) are emitted but nothing styles them',
      unstyled.join(', '));
  }
}

/* ---------- 4. edit keys: every key a renderer stamps is one the editor can save --- */
{
  const keys = new Set();
  for (const m of js.matchAll(/\bedt?\(\s*["']([^"']+)["']/g)) keys.add(m[1]);
  for (const m of html.matchAll(/data-edit="([^"]+)"/g)) keys.add(m[1]);
  const bad = [...keys].filter(k => /[<>"']/.test(k) || k.trim() !== k);
  if (bad.length) find('P1', 'editkey', bad.length + ' edit key(s) are malformed', bad.slice(0, 5).join(', '));
  /* every key must be a stable string, not built at render time — a computed key cannot
     be reset, because snapshotOriginals() never saw it */
  const computed = [...app.matchAll(/\bedt?\(\s*[^"'\s)]/g)].length;
  if (computed) find('P2', 'editkey', computed + ' ed()/edt() call(s) build their key from an expression',
    'a computed key cannot be reset — the editor never captured an original for it');
}

/* ---------- 5. the image budget (Rule 14) --------------------------------------- */
{
  const cliCap = (/var IMG_MAX_CHARS = (\d+)/.exec(app) || [])[1];
  const srvCap = (/export const IMG_MAX_CHARS = (\d+)/.exec(srvStore) || [])[1];
  if (!cliCap || cliCap !== srvCap) find('P1', 'imgcap', 'the client image budget and the server cap differ', 'client=' + cliCap + ' server=' + srvCap);
  /* The Apps Script version stored the record with its picture blanked and still answered ok.
     The Netlify backend returns checkImage()'s error instead, so this asserts the REFUSAL is
     present rather than that the old blanking line is absent — an absence test passes on any
     file that never had the defect, including an empty one. */
  if (!/const err = checkImage\(inc\.image, IMG_MAX_CHARS\)/.test(srvEvents) ||
      !/if \(err\) return no\(err\)/.test(srvEvents)) {
    find('P1', 'imgcap', 'the server can still store a record with its image silently blanked');
  }

  /* THE SAME ASSERTION FOR ANNOUNCEMENTS, ADDED 25 August 2026. The check above has guarded the
     EVENT write since it was written; the announcement write - the one the whole roundtrip gate
     was built around, where the row saved and the picture vanished - was never covered by it,
     because it called a different function. Nobody noticed while both called checkImage. The
     announcement takes a Drive link now and has its own rule, so the gap is worth closing in
     the same shape and for the same reason: a PRESENCE test, because an absence test passes on
     any file that never had the defect, including an empty one.

     Both halves are asserted. Checking and then storing body.img rather than the checked value
     is the specific way this can be got wrong - the check passes, the raw address is stored, and
     it renders as a broken image on every member's home page. */
  if (!/const imgChk = checkAnnouncementImage\(body\.img\)/.test(srvContent) ||
      !/if \(imgChk\.err\) return no\(imgChk\.err\)/.test(srvContent)) {
    find('P1', 'imgcap', 'the announcement write no longer refuses a picture it cannot show');
  }
  if (/img: String\(body\.img/.test(srvContent)) {
    find('P1', 'imgcap', 'the announcement stores the raw pasted address rather than the normalised one',
      'a Drive share link stored as pasted is a web page, not a picture, and renders as nothing');
  }

  /* repo assets: report every one that is large enough to be worth re-encoding. The
     fold inlines all of them, so an oversized asset is paid for on every page load. */
  const budget = { '.png': 60000, '.jpg': 90000, '.jpeg': 90000 };
  const big = [];
  const walk = d => readdirSync(d).forEach(n => {
    const p = join(d, n), st = statSync(p);
    if (st.isDirectory()) return walk(p);
    const ext = n.slice(n.lastIndexOf('.')).toLowerCase();
    if (budget[ext] && st.size > budget[ext]) big.push({ p: p.slice(REPO.length + 1), kb: Math.round(st.size / 1024) });
  });
  walk(join(REPO, 'assets/img'));
  big.sort((a, b) => b.kb - a.kb);
  if (big.length) {
    const total = big.reduce((t, x) => t + x.kb, 0);
    find('P2', 'imgsize', big.length + ' repo asset(s) are larger than their rendered size justifies (' + total + ' KB, all inlined into every page load)',
      big.slice(0, 6).map(x => x.p + ' ' + x.kb + 'KB').join(' · '));
  }
}

/* ---------- 6. the fold script lists every stylesheet ---------------------------- */
{
  const fold = read('scripts/fold_preview.py');
  const linked = [...html.matchAll(/<link rel="stylesheet" href="(assets\/[^"]+)"/g)].map(m => m[1]);
  linked.forEach(href => {
    if (href.endsWith('intranet.css')) return;                 /* the base, handled explicitly */
    if (!fold.includes(href)) {
      find('P1', 'fold', 'index.html loads ' + href + ' but fold_preview.py does not inline it',
        'it does not 404 — the fold strips the <link> and the rules silently vanish');
    }
  });
}

/* ---------- 7. rendered: navigation lands where the control says ----------------- */
/* Everything from here is in a try: this file prints only at the end, so an exception in
   the browser half used to produce TOTAL SILENCE — and a calibration runner reads silence
   as "the gate did not catch it". A gate that can fail quietly is worse than no gate. */
let browser;
try {
browser = await chromium.launch({ executablePath: CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto('file://' + PREVIEW);
await page.waitForSelector('#in-user', { timeout: 15000 });
await page.fill('#in-user', 'director@wisc.edu');
await page.fill('#in-pass', '654321');
await page.click('#btn-signin');
await page.waitForSelector('#view', { timeout: 15000 });
await page.waitForTimeout(900);

const go = async h => { await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(1100); };

/* 7a. a bare-fragment link inside the app silently swaps the view to Home, because the
   hash changes, route() cannot parse it, and the else-chain falls through. */
{
  const ROUTES = ['#/home', '#/module/legal', '#/module/ai-policy', '#/module/design-system', '#/module/people', '#/module/links',
    /* Q12 — the finder replaced the module. The old address still resolves (it forwards), but
     the routes a gate should DRIVE are the tab and its two states: a need category and a
     search. A route that lands in the build and in no gate's list is a whole screen nobody
     audits, and this one is now the largest screen on the site. */
  '#/resources', '#/resources/c/mental_emotional_health', '#/resources/s/food', '#/module/jobaids', '#/events', '#/account', /* P2 · B1, 4 August 2026. The start-of-year checklist — where #/admin's page-head control
       points. Added to EVERY route-walking gate in the same edit; it was in route-exemptions'
       gapsOwned as a real admin pane no gate had ever rendered. */
    /* added 27 July 2026 with the module itself */
    '#/module/initiatives',
    /* added 28 July 2026 with the resources pane */
    /* L2-B · the notice gate, added in the same edit as the route. It stays a real page once
       the account has agreed rather than bouncing to Home, so what this walks is the agreed
       state; the blocking state (a pop-up since NOTICE-POPUP, 10 October 2026) is walked by no
       gate: gates/route-exemptions.json owns that gap under #/notice. */
    /* L3-B, 4 August 2026 — the director's view of the privacy notice and terms, added in
       the same edit as the pane. */
    /* EV-1, 11 August 2026 — the events file pane, added in the same edit that gave it a
       workbook. EV-2 built the route and correctly refused to touch gates/, which was not on its
       list; this is that debt paid. */
    '#/notice',
    /* The per-route notes that stood here recorded one discipline — "added to EVERY
       route-walking gate in the same edit as the pane". gates/route_manifest.mjs asserts that
       now, against ADMIN_PANES, so the discipline is enforced instead of remembered. */
  ...adminRoutes(),
];
  for (const r of ROUTES) {
    await go(r);
    const bare = await page.evaluate(() => Array.from(document.querySelectorAll('#view a[href^="#"]'))
      .map(a => a.getAttribute('href'))
      .filter(h => h && !h.startsWith('#/') && h !== '#'));
    if (bare.length) {
      /* prove it rather than assume it: click the first one and see where we land */
      const before = await page.evaluate(() => document.querySelector('#view h1, #view h2') ? document.querySelector('#view h1, #view h2').innerText : '');
      await page.evaluate(h => { const a = document.querySelector('#view a[href="' + h + '"]'); if (a) a.click(); }, bare[0]);
      await page.waitForTimeout(900);
      const after = await page.evaluate(() => document.querySelector('#view h1, #view h2') ? document.querySelector('#view h1, #view h2').innerText : '');
      if (after !== before) {
        find('P1', 'nav', 'a jump link on ' + r + ' replaces the page instead of scrolling',
          bare[0] + ' — was "' + before + '", became "' + after + '"');
      } else {
        find('P2', 'nav', bare.length + ' bare-fragment link(s) on ' + r + ' are one router change from swapping the view',
          bare.slice(0, 4).join(' '));
      }
      await go(r);
    }
  }
  /* the skip link is the same shape and is the first control a keyboard user meets */
  /* CLICK it. Reading the href only ever measured the markup, and the markup is not
     where the fix lives: a delegated handler intercepts every bare fragment, so the href
     stays `#view` and the behaviour is correct. A static check reported a defect on a
     build that had none — and would have reported none on a build where the handler was
     removed and the href left tidy. */
  {
    await go('#/module/training');
    const before = await page.evaluate(() => (document.querySelector('#view h1') || {}).innerText || '');
    const res = await page.evaluate(() => {
      const a = document.querySelector('.skip-link');
      if (!a) return { err: 'no .skip-link' };
      a.click();
      return { href: a.getAttribute('href') };
    });
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => ({
      h1: (document.querySelector('#view h1') || {}).innerText || '',
      focusedInView: !!(document.activeElement && document.getElementById('view') &&
        (document.activeElement.id === 'view' || document.getElementById('view').contains(document.activeElement)))
    }));
    if (res.err) find('P1', 'nav', 'the skip link is missing', res.err);
    else if (after.h1 !== before) {
      find('P1', 'nav', 'the skip link replaces the page instead of skipping into it',
        res.href + ' — was "' + before + '", became "' + after.h1 + '"');
    } else if (!after.focusedInView) {
      find('P1', 'nav', 'the skip link scrolls but does not move focus into the content',
        'a keyboard user lands back at the top of the nav on the next Tab');
    }
  }
}

/* 7b. every primary nav destination arrives somewhere, and Back returns you */
{
  const navs = await page.evaluate(() => Array.from(document.querySelectorAll('.site-nav a[href^="#/"]')).map(a => a.getAttribute('href')));
  for (const h of navs) {
    await go(h);
    const empty = await page.evaluate(() => (document.getElementById('view').innerText || '').trim().length < 20);
    if (empty) find('P1', 'nav', 'nav destination ' + h + ' renders an empty view');
  }
  await go('#/home');
  await go('#/events');
  await page.goBack();
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => location.hash);
  if (back !== '#/home') find('P1', 'nav', 'Back does not return where you were', 'expected #/home, got ' + back);
}

/* 7c. every route the router can reach is in the gates' ROUTES lists.
   A gate covers only what its list names, and nothing else can find a stale entry. */
{
  const listed = new Set();
  for (const g of ['ux3.mjs', 'rules.mjs']) {
    const src = readFileSync(join(ROOT, 'gates', g), 'utf8');
    for (const m of src.matchAll(/'(#\/[^']*)'/g)) listed.add(m[1]);
  }
  const reachable = await page.evaluate(() => {
    const out = new Set();
    document.querySelectorAll('a[href^="#/"]').forEach(a => out.add(a.getAttribute('href')));
    return Array.from(out);
  });
  const generic = h => h.replace(/\/(ev|person)[^/]*$/, '/*');
  const missing = reachable.filter(h => !listed.has(h) && !listed.has(generic(h)) && !/^#\/person\//.test(h));
  if (missing.length) find('P2', 'routes', missing.length + ' reachable route(s) are in no gate ROUTES list', missing.slice(0, 8).join(' '));
}

} catch (e) {
  find('P0', 'harness', 'integrity.mjs did not finish', String(e).split('\n')[0].slice(0, 160));
} finally {
  if (browser) await browser.close();
}
if (!F.length) console.log('no findings');
const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '  — ' + f.detail : '')));
/* P0 BELONGS IN THIS LINE. It was left out until 25 August 2026, and ops/audit.mjs reads this
   line with /(\d+)\s+P0/ to decide whether a run is blocking — so this gate reported a P0 (the
   deleted gates/spacing.mjs, caught by its own harness catch) and the audit table printed `ok`.
   A summary that cannot express a severity guarantees its reader's silence about it. */
console.log('\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P0').length + ' P0, ' + F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');
