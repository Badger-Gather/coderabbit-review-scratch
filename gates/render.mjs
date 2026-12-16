/* RENDER GATE — every address in the manifest paints something, quietly, and its primary
   control is visible.
   =============================================================================
   Written 14 August 2026 on Nicholas's ruling that the checks which run on every change
   "should be the minimum necessary to get the site working as it is expected for the user
   experience, and it should be written to actually try and catch the most things."

   THE DEFECT CLASS THIS EXISTS FOR is the one he kept finding himself, on the live site,
   after a clean report: a screen that paints nothing, a screen that throws to the console,
   and — the one that actually shipped — a primary button rendered transparent. Every gate in
   this folder measured that button. None of them looked at whether you could SEE it.

   Five assertions, per route, in one browser pass:

     R1  the outlet (#view) holds at least one element with visible text once the route settles
     R2  zero console messages of type "error" while that route painted
     R3  every .btn-primary has a background with alpha > 0 AND >= 4.5:1 against its own text
     R4  no element with non-whitespace text is 0px tall inside a parent that is not
     R5  (across all routes) no [data-edit] key appears on two elements with DIFFERENT text
     R6  the address is not a Page Not Found — added 4 September 2026, and it is the assertion
         this gate should have had from the first day. R1 asks only whether #view holds visible
         text, and a 404 has text: seven addresses in the manifest painted "Page Not Found" for
         weeks and this gate called the walk clean over all of them. A gate that reports a dead
         address as a working page is worse than no gate, because it is the reason nobody looked.

   R5 is the one that cannot be done per route: two elements can only share a key silently,
   and the sharing is only visible when you have seen both. Nothing else in the rig checks it.

   WHAT THIS IS NOT. It is not a layout gate (spacing.mjs), not a WCAG sweep (ux3.mjs) and
   not an editability inventory (editable.mjs). It asks one question — would a member see a
   broken screen — and it asks it about every address in gates/routes.json.

   Findings print to stdout and the process exits 0. THE STDOUT IS THE RESULT; the exit code
   says only that the file ran. That is the convention every gate here follows, and
   cal_events.mjs's first run is why: ux3/spacing/rules exit 0 even with findings.

   EVERY DRIVING ACTION IS WRAPPED. An uncaught page.click has killed a probe in this project
   before it printed the two findings that named the defect, so a timeout here becomes a
   NAMED finding and the run continues. The findings so far are printed on the way out of any
   exit path, including a crash.

     node gates/render.mjs
     BSI_ROOT=/path/to/package node gates/render.mjs
     BSI_RENDER_ROUTES='#/,#/account' node gates/render.mjs      # a subset, for calibration
*/
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it — same three lines every other browser gate carries. */
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

/* ---------------------------------------------------------------- findings, printed always */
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
  console.log(findings.length
    ? `${findings.length} findings (${p0} P0, ${p1} P1)`
    : 'no findings');
  console.log(findings.length
    ? 'render: at least one address does not paint the way a member expects.'
    : 'render: every address in the manifest paints, says nothing to the console, and shows its primary control.');
}
/* Belt and braces. A crash, a signal or an unhandled rejection must still print what was
   already known — that is the whole point of collecting findings rather than throwing. */
process.on('exit', printAll);
process.on('uncaughtException', e => { find('P0', 'GATE-CRASH', 'gates/render.mjs', 'the gate threw: ' + (e && e.message)); printAll(); process.exit(0); });
process.on('unhandledRejection', e => { find('P0', 'GATE-CRASH', 'gates/render.mjs', 'unhandled rejection: ' + (e && e.message ? e.message : String(e))); printAll(); process.exit(0); });

/* ------------------------------------------------------------------------- the route list */
const MANIFEST = join(ROOT, 'gates', 'routes.json');
if (!existsSync(MANIFEST)) {
  find('P0', 'NO-MANIFEST', MANIFEST, 'gates/routes.json is missing — this gate has no list to walk, and a run with no routes is not a clean run.');
  printAll(); process.exit(0);
}
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
let ROUTES = manifest.routes.slice();
if (process.env.BSI_RENDER_ROUTES) {
  ROUTES = process.env.BSI_RENDER_ROUTES.split(',').map(s => s.trim()).filter(Boolean);
}
if (!ROUTES.length) {
  find('P0', 'NO-ROUTES', MANIFEST, 'the manifest holds no routes — nothing was walked.');
  printAll(); process.exit(0);
}

/* ------------------------------------------------------------------------- the widths
   RESP-001, 3 September 2026. This gate walked every address at ONE width — 1280 — so the two
   layouts a member is most likely to be holding were never rendered by anything: the area pages
   drop from two columns to one, and the admin rows reflow, somewhere between a phone and a
   laptop, and no check had ever looked. Four now, and they are in gates/routes.json beside the
   addresses rather than in this file, for the same reason the addresses are: a list a gate keeps
   to itself is a list every other gate has to be told about separately.
   390 is the narrowest phone the site claims to support, 768 and 1024 are the two the CSS
   actually breaks at, 1280 is what this gate has always used and stays the last one walked so
   its numbers are directly comparable with every run before this change.
   THE WALK IS THE SAME WALK AT EACH ONE. Every finding names the width it was measured at, and
   R1/R2/R3/R4 report per width; R5 is the one judgement that spans them, because a copy key
   carrying two different texts is a fact about the build and not about the viewport. */
const WIDTHS = (Array.isArray(manifest.widths) && manifest.widths.length ? manifest.widths : [1280])
  .map(Number).filter(n => n > 0);
if (process.env.BSI_RENDER_WIDTHS) {
  WIDTHS.length = 0;
  for (const w of process.env.BSI_RENDER_WIDTHS.split(',')) { const n = Number(w.trim()); if (n > 0) WIDTHS.push(n); }
}
if (!WIDTHS.length) {
  find('P0', 'NO-WIDTHS', MANIFEST, 'the manifest holds no widths — nothing was walked.');
  printAll(); process.exit(0);
}

/* ------------------------------------------------------------------------- the preview file */
/* THE PREVIEW IS REFOLDED EVERY RUN — changed 27 August 2026, on Nicholas's ruling.
   It used to fold only when the file was ABSENT, so the moment a preview existed this gate
   measured whatever bytes were on disk. It had been reporting a clean render on a week-old
   preview; four P0 duplicate-key findings appeared the night somebody refolded by hand, and
   all four were then proved present in the tree days earlier. A browser gate reads a GENERATED
   file, and a generated file older than its source is a different site. The fold costs about
   two seconds against this gate's own runtime.
   BSI_RENDER_NO_FOLD=1 skips it, for measuring a preview built on purpose, and says so on the
   way out so a stale run can never read as a fresh one. */
if (process.env.BSI_RENDER_NO_FOLD) {
  verdict('[fold] SKIPPED — BSI_RENDER_NO_FOLD was set, so every route below was measured against whatever preview was already on disk.');
} else {
  try {
    execFileSync('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (!existsSync(PREVIEW)) {
      find('P0', 'NO-PREVIEW', PREVIEW, 'the preview is absent and folding it failed: ' + String(e.message).slice(0, 200));
      printAll(); process.exit(0);
    }
    /* A fold that fails over a preview that EXISTS is the stale-bytes case this change was made
       for, so it is a finding rather than a silent fallback. */
    find('P1', 'STALE-PREVIEW', PREVIEW, 'the preview could not be refolded, so every route below was measured against the bytes already on disk: ' + String(e.message).slice(0, 200));
  }
}
const FILE = 'file://' + PREVIEW;

/* ------------------------------------------------------------------------------ console noise
   EXCLUDED BY SHAPE, NOT BY PLACE — the lesson verify_v8.mjs's README paid for. The sandbox
   has no outbound network, so the Google Fonts stylesheet and any other remote asset fail and
   Chromium logs each as a console error. That is the sandbox, not the site. Anything else is
   the site's, including a bare "Failed to load resource" for a LOCAL file.
   ERR_BLOCKED_BY_RESPONSE is the same class told a different way: it is the error Chromium
   gives when a CROSS-ORIGIN response is refused (opaque-response blocking, a
   Cross-Origin-Resource-Policy of same-origin, a frame refused by its own headers). It
   cannot name a local file or a same-origin asset — production serves the site's own files
   from the member's own origin, where this error does not occur — so in this file:// walk,
   where the site's production pictures and the third-party embeds are cross-origin by
   construction, it is the sandbox again. Added 15 November 2026, when the Mail Templates
   preview began drawing itself on paint and its pictures — addressed at the live site, as
   email pictures are — started failing here in exactly this shape. */
const NOISE = [
  /Failed to load resource[\s\S]*(fonts\.googleapis|fonts\.gstatic|https?:\/\/)/i,
  /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|BLOCKED_BY_CLIENT)/i,
  /net::ERR_BLOCKED_BY_RESPONSE/i,
];
const isNoise = t => NOISE.some(re => re.test(t));

/* ------------------------------------------------------------------------------ the browser */
let browser, ctx, page;
try {
  browser = await chromium.launch({ executablePath: CHROMIUM });
} catch (e) {
  try { browser = await chromium.launch(); }
  catch (e2) {
    find('P0', 'NO-BROWSER', 'playwright', 'chromium would not launch: ' + String(e2.message).slice(0, 200));
    printAll(); process.exit(0);
  }
}

let CURRENT = '(before any route)';
const consoleByRoute = new Map();
const noteConsole = text => {
  if (isNoise(text)) return;
  const bucket = consoleByRoute.get(CURRENT) || [];
  bucket.push(text);
  consoleByRoute.set(CURRENT, bucket);
};

ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
page = await ctx.newPage();
page.on('dialog', d => d.dismiss().catch(() => {}));
page.on('console', m => { if (m.type() === 'error') noteConsole('console: ' + m.text()); });
page.on('pageerror', e => noteConsole('pageerror: ' + String(e).split('\n')[0]));

/* Wrap every driving action. A timeout becomes a finding under its own name and the walk
   carries on to the next route, which is the difference between a report and a corpse. */
async function guard(code, where, what, fn, fallback) {
  try { return await fn(); }
  catch (e) {
    find('P0', code, where, what + ' — ' + String(e && e.message ? e.message : e).split('\n')[0].slice(0, 240));
    return fallback;
  }
}

/* ------------------------------------------------------------------------------ readiness
   CONVERTED 20 October 2026 FROM A STOPWATCH TO THE SITE'S OWN SIGNAL. Every navigation used to
   sleep a fixed 650 ms (1200 on the Skills Guide) and hope the route had painted: 428 of them a
   run, most of this gate's time, and a guess either way. The site says when a route has painted:
   route() takes body.view-ready away the moment the address changes, and footSettle() puts it
   back once every api() call has answered and the route has drawn (repo/assets/js/app.js). So
   armSettle() starts watching in the SAME evaluate that changes the hash — watching after it
   would race the router — and settle() then waits for all four of:
     · view-ready going off and coming back, or nothing when the hash did not change, because
       the router then has no arrival to run;
     · no skeleton and no aria-busy in #view;
     · QUIET_MS with no change anywhere in the page, because a page that draws again after its
       last answer is still drawing;
     · no finite animation running on a property MEASURE reads (opacity, visibility, size,
       transform), because a fade-in mid-flight measures as invisible. A glow on a shadow is not
       waited for; nothing below reads a shadow.
   The cap is the fixed wait it replaced, counted from the same moment, so a route that never
   settles is measured exactly when the old gate measured it and the gate is never slower. The
   [settle] line says how many navigations reached the cap, and where. */
const QUIET_MS = 120;
const MEASURED_PROPS = ['opacity', 'visibility', 'display', 'transform', 'translate', 'scale', 'rotate',
  'width', 'height', 'maxHeight', 'minHeight', 'clipPath'];
const settleLog = { n: 0, ms: [], capped: [] };
async function armSettle(hash) {
  await page.evaluate(h => {
    if (window.__bsiSettle) window.__bsiSettle.stop();
    const body = document.body;
    const has = v => String(v || '').split(/\s+/).includes('view-ready');
    const same = h !== null && (location.hash === h || (h === '#/' && (location.hash === '' || location.hash === '#/')));
    const S = window.__bsiSettle = { same, off: false, on: false, last: performance.now() };
    /* The class records are read in order, each one's new value being the next one's old value,
       so an off-and-on inside one batch is still seen as both. */
    const ob = new MutationObserver(recs => {
      S.last = performance.now();
      const vals = recs.filter(r => r.target === body && r.attributeName === 'class').map(r => r.oldValue);
      vals.push(body.className);
      for (let i = 1; i < vals.length; i++) {
        if (has(vals[i - 1]) && !has(vals[i])) S.off = true;
        else if (S.off && has(vals[i])) S.on = true;
      }
    });
    ob.observe(body, { attributes: true, attributeOldValue: true, childList: true, subtree: true, characterData: true });
    /* An arrival that starts with view-ready already off removes nothing a record can show, so the
       hashchange — which reaches this listener after route() has run — says the arrival began. */
    const onHash = () => { if (!has(body.className)) S.off = true; };
    window.addEventListener('hashchange', onHash);
    S.stop = () => { ob.disconnect(); window.removeEventListener('hashchange', onHash); };
    if (h !== null) location.hash = h;
  }, hash);
}
async function settle(capMs, where) {
  const t0 = Date.now();
  settleLog.n++;
  try {
    await page.waitForFunction(([props, quiet]) => {
      const S = window.__bsiSettle;
      if (!S) return true;
      if (!S.same && !S.on) return false;
      const view = document.getElementById('view');
      if (view && (view.getAttribute('aria-busy') === 'true' || view.querySelector('[data-skel], [aria-busy="true"]'))) return false;
      if (performance.now() - S.last < quiet) return false;
      for (const a of document.getAnimations()) {
        if (a.playState !== 'running' || !a.effect || !a.effect.target) continue;
        if (a.effect.getComputedTiming().iterations === Infinity) continue;
        if (a.effect.getKeyframes().some(k => props.some(p => p in k))) return false;
      }
      return true;
    }, [MEASURED_PROPS, QUIET_MS], { timeout: capMs });
    settleLog.ms.push(Date.now() - t0);
  } catch (e) {
    settleLog.capped.push(where);
  }
}

/* ------------------------------------------------------------------------------- sign in
   Copied from gates/verify_v8.mjs:70-99 rather than reinvented, including the settle. The
   walkthrough is NOT a <dialog>: it is #spot-ov, it intercepts every click and hover
   beneath it, and it opens on Home after a first sign-in. body[data-tour] is the site's own
   synchronous answer to "is a walkthrough covering this page?" — set the instant the walk
   opens, cleared the instant it closes.

   UPDATED 24 August 2026 WITH THE WALKTHROUGH ITSELF. It was #tour-ov / #tour-skip, and the
   wait below was for data-tour to GO AWAY, which was right while that flag only marked the
   window between deciding and painting. It now marks the whole walk, so waiting on it first
   would burn the ten seconds on every run and then dismiss nothing. Dismiss, then assert. */
await guard('SIGNIN', FILE, 'the gate could not load the preview', async () => {
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector('#in-user, #view .hero', { timeout: 30000 });
});

await guard('SIGNIN', '#/signin', 'the demo director could not sign in, so every authenticated route below is unproven', async () => {
  await page.evaluate(() => { location.hash = '#/signin'; });
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', ADMIN);
  await armSettle(null);
  /* The staged flow (the sign-in restyle, merged in pass 3): Continue advances the email
     stage on its own, and only then is the password field visible to fill. */
  await page.click('#btn-signin');
  await page.waitForSelector('#in-pass', { state: 'visible', timeout: 15000 });
  await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  /* afterSignInPaint() opens the walkthrough in the same turn that changes the hash, so it is
     already up or not by now; the settle is for the Home it opens over. */
  await settle(400, '#/signin');
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }
});

const signedIn = await page.evaluate(() => !document.getElementById('in-user')).catch(() => false);
if (!signedIn) find('P0', 'SIGNIN', '#/signin', 'the sign-in form is still on screen after signing in as the demo director — the authenticated routes below were walked signed out.');
const tourGone = await page.evaluate(() => {
  const ov = document.getElementById('spot-ov');
  return (!ov || ov.classList.contains('hide')) && !document.body.hasAttribute('data-tour');
}).catch(() => true);
if (!tourGone) find('P0', 'TOUR', '#/home', 'the walkthrough overlay (#spot-ov) is still up after #spot-skip — it eats clicks and hover, so everything measured below was measured through it.');

/* ------------------------------------------------------------------------- the measurement
   One evaluate per route. Everything is measured on the RENDERED result — a computed style,
   a bounding box — because the intent is not the thing that ships. */
const MEASURE = () => {
  const out = { text: '', textNodes: 0, buttons: [], collapsed: [], keys: [], viewKeys: [] };
  const view = document.getElementById('view');
  if (!view) return { missingOutlet: true, text: '', textNodes: 0, buttons: [], collapsed: [], keys: [], viewKeys: [] };
  /* R6 — the keys INSIDE the outlet, which is what identifies the page the router chose. The
     document's own keys (nav, header, the account menu) are on every screen and would make
     every screen look alike. */
  out.viewKeys = [...view.querySelectorAll('[data-edit]')].map(el => el.getAttribute('data-edit'));

  const visible = el => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };
  /* "at least one element with visible text" — an element whose own text is not whitespace
     and which is actually drawn. innerText already collapses what is hidden, which is the
     point: a screen that paints an empty shell reads as '' here. */
  out.text = (view.innerText || '').trim();
  out.textNodes = [...view.querySelectorAll('*')].filter(el => {
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    return own && visible(el);
  }).length;

  /* R3 — the primary control. .btn-primary is the red brand button
     (repo/assets/css/components.css:181). Measured, never assumed. */
  const parse = c => {
    const m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  for (const b of document.querySelectorAll('.btn-primary')) {
    if (!visible(b)) continue;
    const cs = getComputedStyle(b);
    const bg = parse(cs.backgroundColor);
    const fg = parse(cs.color);
    out.buttons.push({
      label: (b.innerText || b.getAttribute('aria-label') || b.id || b.className || '').trim().slice(0, 60),
      id: b.id || '', bg: cs.backgroundColor, fg: cs.color,
      alpha: bg ? bg.a : 1,
      /* An image or a gradient behind a transparent colour is still a background you can see,
         so say so rather than calling it invisible. */
      hasImage: cs.backgroundImage && cs.backgroundImage !== 'none',
      ratio: (bg && fg && bg.a > 0) ? Number(ratio(bg, fg).toFixed(2)) : null,
    });
  }

  /* R4 — text with nowhere to be. Own-text only: a wrapper is 0px tall for perfectly good
     reasons, and its child's text is the child's problem. Excluded, deliberately and by
     shape: anything hidden (display, visibility, opacity, hidden, aria-hidden, .hide, a
     closed <details>), and anything the accessible-name pattern parks off-screen — those are
     0px BY DESIGN, and a check that reports them reports nothing but itself. */
  const hiddenAncestor = el => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.hasAttribute && (n.hasAttribute('hidden') || n.getAttribute('aria-hidden') === 'true')) return true;
      if (n.classList && (n.classList.contains('hide') || n.classList.contains('sr-only') || n.classList.contains('visually-hidden'))) return true;
      if (n.tagName === 'DETAILS' && !n.open) return true;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return true;
      if (cs.position === 'absolute' && (cs.clip !== 'auto' || cs.clipPath !== 'none')) return true;
      if (cs.overflow === 'hidden' && n.getBoundingClientRect().height === 0) return true;
    }
    return false;
  };
  /* <option> and <optgroup> are ALWAYS 0px tall in Chromium — the list is drawn by the
     platform, not by the page, so their boxes have no height and never will. Reporting them
     is reporting the browser, not the site: the first run of this gate produced 36 findings
     and every one of them was a <option> inside a working <select>. */
  const PLATFORM_DRAWN = new Set(['OPTION', 'OPTGROUP']);
  for (const el of view.querySelectorAll('*')) {
    if (PLATFORM_DRAWN.has(el.tagName)) continue;
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (r.height !== 0) continue;
    const p = el.parentElement;
    if (!p) continue;
    if (p.getBoundingClientRect().height === 0) continue;
    if (hiddenAncestor(el)) continue;
    out.collapsed.push({
      tag: el.tagName.toLowerCase(),
      cls: (el.className && String(el.className).slice(0, 40)) || '',
      text: own.slice(0, 60),
      parent: p.tagName.toLowerCase() + (p.className ? '.' + String(p.className).split(/\s+/)[0] : ''),
    });
  }

  /* R5 — the keys, collected here and compared across routes by the caller.
     textContent, NOT innerText. innerText applies text-transform, so the same string rendered
     once as a caps label and once as a heading comes back as "ROLES NEEDED" and "Roles
     Needed" and reads as two different texts. The first run of this gate reported five such
     pairs and every one of them was a CSS rule, not a shared key. What R5 is asking about is
     the SOURCE string behind the key, and textContent is that string. */
  for (const el of document.querySelectorAll('[data-edit]')) {
    out.keys.push({
      key: el.getAttribute('data-edit'),
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      tag: el.tagName.toLowerCase(),
    });
  }
  return out;
};

const seenKeys = new Map();          /* key -> [{ text, route, tag }] */
const perWidth = new Map();          /* width -> { walked, painted, buttonsSeen, collapsed } */

/* ------------------------------------------------------- R6 · what a Page Not Found looks like
   DERIVED FROM THE SITE, NOT DESCRIBED HERE. The obvious way to spot a 404 is to look for the
   words "Page Not Found", and it is the wrong way twice over: those words are a copy key a
   director can reword, and this site renders TWO different not-found pages — renderNotFound()
   for an unknown top-level address and the module renderer's own for an unknown module id. A
   list of either would be exactly the hardcoded-names defect the gate rules forbid.

   So the gate ASKS THE SITE. It visits two addresses that cannot exist, in each family, and
   takes the [data-edit] keys the outlet paints for them. The keys the two visits SHARE are the
   signature: the per-address auto key ("auto:<page>:div>p", which carries the address itself)
   differs between them and drops out of the intersection with no rule about prefixes. Any
   address in the manifest whose outlet carries every key of a signature is that page.

   If either signature comes back empty the gate says so at P0 and makes no R6 judgement at
   all — a check that cannot compute its own reference set is not a pass, which is this
   package's own rule and the reason it is written out here. */
const NOTFOUND_SIGS = [];
{
  const probeKeys = async (hash) => {
    const got = await guard('R6-DERIVE', hash, 'the gate could not visit an address that cannot exist, so it does not know what a Page Not Found looks like', async () => {
      await armSettle(hash);
      await page.waitForFunction(h => location.hash === h, hash, { timeout: 8000 }).catch(() => {});
      await settle(650, hash);
      return page.evaluate(() => [...document.querySelectorAll('#view [data-edit]')].map(el => el.getAttribute('data-edit')));
    }, null);
    return got;
  };
  const family = async (name, a, b) => {
    const ka = await probeKeys(a), kb = await probeKeys(b);
    if (!ka || !kb) return;
    const shared = ka.filter(k => kb.includes(k));
    if (!shared.length) {
      find('P0', 'R6-NOSIG', name,
        `two addresses that cannot exist (${a}, ${b}) painted no [data-edit] key in common, so this gate cannot tell a Page Not Found from a page. R6 made no judgement on any address.`);
      return;
    }
    NOTFOUND_SIGS.push({ name, keys: shared, from: a });
  };
  await family('an unknown address', '#/no-such-page-aa1', '#/no-such-page-bb2');
  await family('an unknown module', '#/module/no-such-module-aa1', '#/module/no-such-module-bb2');
  verdict('[R6] a Page Not Found is recognised by ' + (NOTFOUND_SIGS.length
    ? NOTFOUND_SIGS.map(s => s.name + ' → ' + s.keys.join(' + ')).join('  ·  ')
    : 'NOTHING — the signature could not be derived, so no address was judged'));
}

for (const W of WIDTHS) {
  const tally = { walked: 0, painted: 0, buttonsSeen: 0, collapsed: 0 };
  perWidth.set(W, tally);
  const resized = await guard('VIEWPORT', String(W) + 'px', 'the viewport could not be resized, so this width was not walked', async () => {
    await page.setViewportSize({ width: W, height: 1000 });
    /* A resize is a layout, not a navigation: give the media queries a frame to settle before
       anything is measured, or the first address of each width is measured mid-reflow. Two
       frames, not 300 ms: the first runs the resize listeners, the second paints what they
       changed, and the first address of the width is then navigated to and settled anyway. */
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    return true;
  }, false);
  if (!resized) continue;

for (const r of ROUTES) {
  const at = r + ' @' + W + 'px';
  CURRENT = at;
  consoleByRoute.set(at, consoleByRoute.get(at) || []);

  const arrived = await guard('NAV', at, 'navigating to this address threw or timed out, so nothing below was measured for it', async () => {
    await armSettle(r);
    /* Two settles, cheaply. The hash is the router's input; body[data-tour] is the site's own
       synchronous answer to "is a walkthrough covering this". After the dismissal above the
       walk cannot reopen in this session — its flag is written when it opens — so this
       resolves immediately and costs nothing; it is kept because a route walked before the
       dismissal, or by a future caller that skips it, must not be measured through an overlay. */
    await page.waitForFunction(h => location.hash === h || (h === '#/' && (location.hash === '' || location.hash === '#/')), r, { timeout: 8000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 4000 }).catch(() => {});
    await settle(r.indexOf('skills') > -1 ? 1200 : 650, at);
    return true;
  }, false);
  if (!arrived) continue;
  tally.walked++;

  const m = await guard('MEASURE', at, 'measuring this address threw', () => page.evaluate(MEASURE), null);
  if (!m) continue;

  /* R1 */
  if (m.missingOutlet) {
    find('P0', 'R1-OUTLET', at, 'there is no #view on the page at all — the app shell did not render.');
  } else if (!m.text || m.textNodes === 0) {
    find('P0', 'R1-BLANK', at, `#view holds no element with visible text after the route settled (${m.textNodes} text-bearing elements, innerText ${m.text.length} chars). A member landing here sees an empty page.`);
  } else tally.painted++;

  /* R6 — is this address a Page Not Found? Asked before R2 and R3 because a 404 paints
     cleanly: no console error, no primary button, plenty of text. Nothing else here would
     ever say a word about it. */
  for (const sig of NOTFOUND_SIGS) {
    if (sig.keys.every(k => (m.viewKeys || []).includes(k))) {
      find('P0', 'R6-NOTFOUND', at,
        `this address paints a Page Not Found — the same page the site gives ${sig.from}, matched on the keys it renders (${sig.keys.join(' + ')}). It is in gates/routes.json, so something claims it is an address this site serves. Point the manifest at the address that exists, or take the row out with a note saying what replaced it.`);
      break;
    }
  }

  /* R2 */
  const errs = consoleByRoute.get(at) || [];
  if (errs.length) {
    find('P0', 'R2-CONSOLE', at, `${errs.length} console error(s) while this route painted: ` +
      errs.slice(0, 4).map(t => t.slice(0, 200)).join(' | ') + (errs.length > 4 ? ` | …and ${errs.length - 4} more` : ''));
  }

  /* R3 — the assertion this gate was written for. */
  for (const b of m.buttons) {
    tally.buttonsSeen++;
    const who = b.id ? '#' + b.id : (b.label ? `"${b.label}"` : '.btn-primary');
    if (!(b.alpha > 0)) {
      if (b.hasImage) continue;   /* a picture behind it is still something you can see */
      find('P0', 'R3-INVISIBLE', at, `the primary button ${who} has background-color ${b.bg} — alpha 0. It is transparent. This exact defect shipped to production once behind a clean report.`);
      continue;
    }
    if (b.ratio !== null && b.ratio < 4.5) {
      find('P0', 'R3-CONTRAST', at, `the primary button ${who} measures ${b.ratio}:1 between its text (${b.fg}) and its own background (${b.bg}). WCAG 1.4.3 wants 4.5:1.`);
    }
  }

  /* R4 */
  tally.collapsed += m.collapsed.length;
  for (const c of m.collapsed.slice(0, 6)) {
    find('P1', 'R4-COLLAPSED', at, `<${c.tag}${c.cls ? ' class="' + c.cls + '"' : ''}> has text and a computed height of 0 inside a ${c.parent} that does not — "${c.text}"`);
  }
  if (m.collapsed.length > 6) find('P1', 'R4-COLLAPSED', at, `…and ${m.collapsed.length - 6} more zero-height text elements on this address.`);

  /* R5, collected now and judged once at the end. Keyed by ADDRESS, not by address-and-width:
     a copy key is a fact about the build, so the same element measured at four widths is one
     observation, not four, and reporting it four times would turn one defect into a crowd. */
  if (W === WIDTHS[0]) for (const k of m.keys) {
    const list = seenKeys.get(k.key) || [];
    list.push({ text: k.text, route: r, tag: k.tag });
    seenKeys.set(k.key, list);
  }
}
}

/* ------------------------------------------------------- R5, the one that needs every route */
let dupKeys = 0;
for (const [key, list] of seenKeys) {
  const texts = [...new Set(list.map(x => x.text).filter(Boolean))];
  if (texts.length > 1) {
    dupKeys++;
    const where = [...new Set(list.map(x => x.route))].slice(0, 4).join(' ');
    find('P0', 'R5-DUPKEY', where || 'several routes',
      `the copy key "${key}" is on ${list.length} elements carrying ${texts.length} DIFFERENT texts — ` +
      texts.slice(0, 3).map(t => `"${t.slice(0, 50)}"`).join(' vs ') +
      '. Two elements sharing a key share content: editing one changes the other, silently.');
  }
}

await guard('CLOSE', 'browser', 'the browser would not close cleanly', async () => { await ctx.close(); await browser.close(); });

/* --------------------------------------------------------------------------------- verdicts
   Every check reports, even when it is quiet. A silent check and a check that did not run
   read identically, and this suite has already shipped five gates that never executed. */
/* PER WIDTH, because "72 of 72 painted" summed over four widths hides a width where nothing
   did. One line each, and the line names the width. */
for (const W of WIDTHS) {
  const t = perWidth.get(W);
  if (!t) { verdict(`[R1] ${W}px — NOT WALKED, the viewport would not resize`); continue; }
  const errs = [...consoleByRoute.entries()].filter(([k]) => k.endsWith(' @' + W + 'px'))
    .reduce((n, [, a]) => n + a.length, 0);
  verdict(`[R1] ${W}px — ${t.walked} of ${ROUTES.length} addresses reached, ${t.painted} painted at least one element with visible text` +
    `  ·  [R2] ${errs} console error(s)  ·  [R3] ${t.buttonsSeen} primary control(s) measured  ·  [R4] ${t.collapsed} zero-height text element(s)`);
}
verdict(`[R2] ${[...consoleByRoute.values()].reduce((n, a) => n + a.length, 0)} console errors across every address at every width, sandbox network noise excluded by shape`);
verdict(`[R3] ${[...perWidth.values()].reduce((n, t) => n + t.buttonsSeen, 0)} visible .btn-primary controls measured for background alpha and text contrast`);
verdict(`[R4] ${findings.filter(f => f.code === 'R4-COLLAPSED').length} zero-height text elements reported, hidden and off-screen patterns excluded`);
verdict(`[R5] ${seenKeys.size} distinct [data-edit] keys collected at ${WIDTHS[0]}px, ${dupKeys} carry two different texts`);
{
  const ms = [...settleLog.ms].sort((a, b) => a - b);
  const mid = ms.length ? ms[Math.floor(ms.length / 2)] : 0;
  const where = [...new Set(settleLog.capped.map(w => w.replace(/ @\d+px$/, '')))];
  verdict(`[settle] ${settleLog.n} waits: ${ms.length} ended on the site's own readiness signal (median ${mid} ms), ` +
    `${settleLog.capped.length} reached the old fixed wait and were measured there` +
    (where.length ? ` — ${where.slice(0, 8).join(' ')}${where.length > 8 ? ` …and ${where.length - 8} more` : ''}` : ''));
}

printAll();
process.exit(0);
