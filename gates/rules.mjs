/* CONTENT RULES GATE
   Rules that are easy to state and easy to forget, so they are checked mechanically on the
   rendered page rather than trusted.

   RULE 1 — the intranet never points at the internal deck.
   This site is the source of truth now. "Slide 37", "the deck", "slides 43 and 44" all send
   someone to a document they may not have and cannot be sure is current. The word survives
   only where it means a work product someone makes — a Canva slide set, the author's own
   "i.e. slides, posters, social media posts" — never as a citation. 128 references existed
   when this rule was written.

   RULE 2 — no compliance-audit surface.
   The audit layer is gone. Nothing renders findings, risk levels, or "under review".

   RULE 3 — a fold label names its contents.
   "The exact wording", "The form's own list of what it takes" describe the content instead
   of labelling it, which is the register the site is trying not to write in.

   RULE 4 — every requirement has a way to finish.
   Either a module you can walk, or a link plus a confirm that says it is self-reported.

   RULE 5 — one label, one destination.
   Two Admin panes carrying the same nav label is a menu that cannot be read: Find in Admin
   prints the label and nothing else, so the two rows are identical and the reader picks by
   luck. It has happened twice — "One person" (addperson vs person, fixed 3 Aug 2026 by hiding
   one) and "Changes" (editlog, the Change History, vs changelog, the release notes, fixed
   7 Sept 2026 by naming the second one Versions). Static, because ADMIN_PANES is the fact and
   the search box only shows it a few rows at a time.

   RULE 6 — one cap on a field's width, and it is the token.
   `--maxw-field` was one of TWO caps: `.ctl` carried a bare 460px and the element rule carried
   the token, in one file, decided by a specificity tie nobody could see from either rule, so a
   text input and an email input drew at different widths on the same form. Both now read the
   token. A third cap — any `max-width` on a bare text-control selector that is not the token,
   not 100% and not `none` — puts it back, so it is counted rather than remembered.

   RULE 7 — nothing but the switch sizes the switch.
   The quick slider has been flattened to a browser checkbox TWICE by a bare
   `input[type=checkbox]{width:…}` written at the same specificity as `.sw > input`.
   intranet.css:5774 records the first, in August, in its own words — and a note is not a check,
   which is why the second one shipped. Measured on the RENDERED control, not read from the
   sheet: the track is 42x24 and the knob's right edge is inside it.

   RULE 8 — every icon name resolves to a symbol.
   `d.icon("chevron")` asked for `#i-chevron`; the sprite ships `i-chev-d`. dom.icon() sets
   data-missing and components.css draws a red dashed outline on it — visible, on purpose — so
   twelve field chevrons on Add an Account painted as red dashed squares. One misspelled word,
   and nothing in the rig looked. Static over every icon() call in app.js against the symbols
   the sprite actually declares, with both populations asserted.

   RULE 9 — no decorative coloured bar.
   His request of 10 October 2026, recorded as addendum H of docs/EVENTS-DECISIONS.md: the
   coloured bars go — the accent edge on an event card, the rank band on a person, the cap on a
   page, the stripe on a tile — and the request SUPERSEDES the earlier rulings that asked for
   them. Restoring one needs a ruling of his given after this one; an older ruling, a prototype,
   a plan or a skill line that shows one is not that ruling. 115 rules drew one on 9 October.
   Static over every stylesheet: a solid border wider than 1px on fewer than four sides, a side
   recoloured on its own, an inset edge or a hard offset shadow, in a COLOUR. A neutral line
   passes, measured rather than named, because the same message asked to see SPILL's thick ink
   lines. What stays is KEPT_MARKS, each with its reason: the tab you are on, the rules under
   the tabs (kept, his answer of 10 October 2026), three title stamps and one drawing.
   The one-sided edges addendum H kept for warnings, errors and current rows went on
   14 November 2026 (addendum J): a coloured side bar is banned, curved or straight.
   Not seen: a bar painted as a ::before background. Four narrow pseudo-element strips exist and
   none is an edge (the current-page underline, a ribbon tail, two step connectors).

   RULE 10 — who it comes from decides the mark.
   His ruling of 10 October 2026, recorded as addendum I of docs/EVENTS-DECISIONS.md (POPUP-STYLE):
   every pop-up opens under one heading, and its one mark says who opened it. The ribbon goes on
   the five the site opens when you arrive — the privacy and terms agreement, Create a New
   Password, the arrival pop-up, the walkthrough and the weekly invitation — and the stamp, with
   the pop-up's own icon, on every other. Static over the four scripts that build pop-ups: the
   post-sign-in sequence is the calls this rule knows, the five say `arrives` and nothing else
   does, the ribbon carries the hand and never an icon or a word, the stamp never carries the
   hand, and every other pop-up names an icon the sprite ships. A call added to that sequence is
   a finding until it is named here, because a pop-up the site raises on arrival is one of the
   five, and he decides which.

   WHO IS A VOLUNTEER is NOT here. `ops/p22_levelparity.mjs` holds it, because it must RUN two
   implementations against each other and this gate reads a rendered page.

   Calibrated in cal_rules.mjs against a deliberate reintroduction of each. */
/* Paths are resolved from BSI_ROOT so this suite runs wherever the package is unpacked.
   Default: the folder that contains this file. Override with
     BSI_ROOT=/path/to/package node <gate>.mjs                                             */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const FIXTURES = join(ROOT, 'gates', 'fixtures');
const SHOTS = join(ROOT, 'shots');
import { chromium } from 'playwright';

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it: BSI_CHROMIUM wins, then the sandbox path if it is
   really there, otherwise `undefined` — which tells Playwright to use the browser it
   installed itself. Without this every gate throws on a machine that is not the sandbox. */
import { existsSync as __ex, readFileSync, readdirSync } from 'fs';
import { execFileSync as __fold } from 'child_process';

/* THE PREVIEW IS REFOLDED EVERY RUN, added 12 September 2026 — the same fix render.mjs was
   given on 27 August and this gate never got.

   IT WAS FOUND THE WAY IT WOULD HAVE BEEN FOUND ON THE LIVE SITE. RULE 7 measures the rendered
   switch, and the first run after it was written reported the quick slider at 22x22 with its
   knob 16px outside the track — the exact defect that had just been REPAIRED. The repair was
   real; the preview on disk was 95 seconds older than components.css, left behind by a
   calibration run that had deliberately broken the track, and this gate read those bytes.
   A browser gate reads a GENERATED file, and a generated file older than its source is a
   different site. Every other browser gate here already says so in its own words.

   BSI_RULES_NO_FOLD=1 skips it, for measuring a preview built on purpose, and SAYS SO on the
   way out, so a stale run can never read as a fresh one. */
if (process.env.BSI_RULES_NO_FOLD) {
  console.log('[fold] SKIPPED — BSI_RULES_NO_FOLD was set, so everything below was measured against whatever preview was already on disk.');
} else {
  try {
    __fold('python3', [join(REPO, 'scripts', 'fold_preview.py'), REPO, PREVIEW],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    console.log('[fold] FAILED — ' + String(e && e.message).slice(0, 160) +
      (__ex(PREVIEW) ? '\n[fold] the bytes already on disk were measured instead, and they may be older than the source.'
                     : '\n[fold] and there is no preview on disk, so nothing below ran against this site.'));
  }
}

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


  /* #/admin/eventtags was retired into the Events pane in Phase 7 — the taxonomies are a
     super-admin section of #/admin/events now, and the old address redirects there. A
     ROUTES list that keeps it measures the same page twice under two names. */
const ROUTES = ['#/home', '#/module/links', '#/module/people', '#/module/training',
  '#/module/compliance', /* Q12 — the finder replaced the module. The old address still resolves (it forwards), but
     the routes a gate should DRIVE are the tab and its two states: a need category and a
     search. A route that lands in the build and in no gate's list is a whole screen nobody
     audits, and this one is now the largest screen on the site. */
  '#/resources', '#/resources/c/mental_emotional_health', '#/resources/s/food', '#/module/report', '#/module/jobaids',
  '#/module/shoutouts', '#/module/legal', '#/module/changelog', '#/module/design-system', '#/account', '#/announcements', '#/announcements/nl-demo1',
  /* L2-B · the notice gate, added in the same edit as the route. Reached after sign-in until
     the account has agreed to the current privacy notice and terms, and it stays a real page
     afterwards (it shows the notice and when they agreed) rather than bouncing to Home — a
     bounce would have this gate measure Home under this address's name. The demo store seeds an
     acceptance for every demo account, so what this gate walks is the agreed state; the
     blocking state (a pop-up since NOTICE-POPUP, 10 October 2026) is walked by no gate:
     gates/route-exemptions.json owns that gap under #/notice. */
  '#/notice',
  /* Initiatives, added 27 July 2026 in the same edit as the module. A route that lands in
     the build and in no gate's list is a whole screen nobody audits. */
  '#/module/initiatives',
  /* P2 · B1, 4 August 2026. The start-of-year checklist — where #/admin's page-head control
     points. Added to EVERY route-walking gate in the same edit; it was in route-exemptions'
     gapsOwned as a real admin pane no gate had ever rendered. */
  /* L3-B, 4 August 2026 — the director's view of the privacy notice and terms. Added to
     EVERY route-walking gate in the SAME edit as the pane, because a route that lands in the
     build and in no gate's list is a whole screen nobody audits. */
  '#/events', '#/events/past', '#/events/weekly', '#/events/evseed1', /* EV-1, 11 August 2026 — the events file pane, added in the same edit that gave it a
     workbook. EV-2 built the route and correctly refused to touch gates/, which was not on its
     list; this is that debt paid. */
  /* added 27 July 2026 — integrity.mjs reported these as reachable and in no gate's
     list. #/module/legal/a11y is the real sub-route Phase 3 gave the accessibility
     statement, replacing the dead #/module/legal#lg-a11y. */
  '#/area/engagement', '#/area/programs', '#/area/wellness', '#/area/business', '#/area/executive', '#/module/skills-guide', '#/module/legal/a11y',
  /* Phase 8, added in the same edit as the pane. */
  /* Phase 12's Help page, added in the same edit as the page itself. It is reachable from
     the footer of EVERY route, so a gate list that missed it would be missing the one
     destination every other route links to. */
  '#/module/help',
  /* SMALL-B, 8 August 2026 — missing from all seven route-walking gates since the page was
     built, and reachable from the Business Development area page since SMALL-A. */
  '#/module/ai-policy',
    /* The per-route notes that stood here recorded one discipline — "added to EVERY
       route-walking gate in the same edit as the pane". gates/route_manifest.mjs asserts that
       now, against ADMIN_PANES, so the discipline is enforced instead of remembered. */
  ...adminRoutes(),
];
/* every module of the track, and every step of every module */
const TRACK = ['overview', 'eligibility', 'programming', 'payroll', 'documentation',
  'communications', 'space', 'reporting'];

const findings = [];
const find = (sev, code, what, detail) => findings.push({ sev, code, what, detail: detail || '' });

/* --------------------------------------------------------- A THROW IS A FINDING, NOT A SILENCE
   3 September 2026. Everything below used to run at the top level with nothing around it, so any
   throw — a selector that never appears, a route that stops rendering, a timeout — ended the
   process before the findings line was printed. ops/audit.mjs then reported this gate as DID NOT
   RUN, correctly and uselessly: a gate that says nothing is indistinguishable from a gate that
   found nothing, and this one spent six days that way after the walkthrough shipped and the
   sign-in wait sat behind an overlay it had not learned to dismiss (see the note at the wait
   below, which is the fix for that particular throw).
   THE THROW IS NOW A FINDING WITH A NAME. `[crashed]` at P1, carrying the message and the line
   the stack points at, and the tally still prints — so the run is reported as a run that hit
   something, under this gate's own name, with everything it had already found still on the
   report. The findings it had collected before the throw are kept for the same reason: they
   were measured and they are true. */
let CRASH = null;
/* Declared out here so the crash line below can say how far the walk got. */
const seen = [];
const b = await chromium.launch({ executablePath: CHROMIUM });
const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
try {
await page.goto('file://' + PREVIEW);
await page.waitForSelector('#in-user');
/* Signed in as the demo super admin, not the advisor: the advisor is assigned one
   requirement, so a gate using that account never sees the link-backed or the skills-backed
   one and cannot tell whether they have a way to finish. This account is assigned all three. */
await page.fill('#in-user', 'director@wisc.edu');
await page.fill('#in-pass', '654321');
await page.click('#btn-signin');
/* WAIT FOR THE ROUTER, NOT FOR ONE PAGE'S MARKUP. This was
     await page.waitForSelector('#view .hero', { timeout: 15000 });
   and it is why this gate and its calibration have not run since the walkthrough shipped on
   24 August 2026. Two things were wrong with it and they compound:

     1. `#view .hero` is a property of ONE screen. Waiting on it asserts which page you landed
        on, not that you signed in - so a change to the landing screen stops the gate rather
        than reporting on it.
     2. It ran BEFORE the spotlight dismissal twelve lines below. The walkthrough opens over
        the whole page on a first sign-in, so the gate sat waiting for an element underneath
        the overlay it had not dismissed yet, timed out at 15 s, and threw. The runner saw a
        gate that printed no findings line and reported DID NOT RUN - correctly, and for six
        days nobody could tell that from a gate finding nothing.

   gates/editing.mjs and gates/render.mjs both wait on the ROUTER instead - the address stops
   saying signin - and both have been passing throughout. The comment below already says "same
   three lines as editing.mjs and render.mjs"; this is the line that was missing from that
   alignment. */
await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
await page.waitForTimeout(400);
/* The walkthrough opens over the whole page on a first sign-in and its overlay intercepts
   every click. This gate never learned to dismiss it, so it died on its first click with a
   Playwright timeout — 65 s of nothing, reported by the runner as "no findings line and no
   corpus size". Dismissed the way a person does, by the button, so the page underneath is
   the one a member actually lands on. Same three lines as editing.mjs and render.mjs.
   The ids changed on 24 August 2026: #tour-ov / #tour-skip became #spot-ov / #spot-skip. */
if (await page.$('#spot-ov:not(.hide)')) {
  await page.click('#spot-skip');
  await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
}
const go = async r => { await page.evaluate(x => { location.hash = x; }, r); await page.waitForTimeout(1100); };

/* Text as a reader sees it.
   Not innerText — that skips a collapsed <details>, and a citation hidden inside a fold is
   still a citation. Not raw textContent either: it concatenates adjacent elements with no
   separator, so a citation at the start of an element gets glued to the previous element's
   last word. "…most recently" + "Slide 6 puts…" became "recentlySlide 6", and every pattern
   anchored on a word boundary silently stopped matching. Strip tags to spaces instead, which
   keeps every word separate and every hidden node visible. */
const readable = () => page.evaluate(() => {
  const v = document.getElementById('view').cloneNode(true);
  v.querySelectorAll('script,style').forEach(n => n.remove());
  return v.innerHTML.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#\d+;|&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ').trim();
});

/* A citation, not the noun. "slide 37", "slides 43 and 44", "the deck", "of the deck". The
   author's "i.e. slides, posters…" and the Canva guide's "announcement slides" are the noun
   and are allowed. */
const CITE = /\bslides?\s*\d+|\bslides?\s+\d+\s+and\s+\d+|\bthe deck\b|\bof the deck\b|\bin the deck\b/i;
const AUDIT = /under review\b|audit flag|\bF\d{2}\b\s|risk-(?:critical|high)|Critical\s+finding|paused until the slide/i;
const AI_LABEL = /the exact wording|the form's own list|what it takes\b/i;

for (const r of ROUTES) {
  await go(r);
  seen.push([r, await readable()]);
}
/* The report page shows one route at a time, so a gate that only loads the route never reads
   the other two — a citation in either was invisible to this check. Click each one. */
await go('#/module/report');
const routes = await page.evaluate(() => Array.from(document.querySelectorAll('#route-seg button')).map(b2 => b2.getAttribute('data-route')));
for (const rid of routes) {
  await page.click(`#route-seg button[data-route="${rid}"]`);
  await page.waitForTimeout(420);
  await page.evaluate(() => document.querySelectorAll('#view details').forEach(d => { d.open = true; }));
  seen.push(['#/module/report route ' + rid, await readable()]);
}

for (const mid of TRACK) {
  await go('#/module/compliance/' + mid);
  const steps = await page.locator('#view .step-dot').count();
  for (let i = 0; i < steps; i++) {
    await page.click(`#view .step-dot[data-step="${i}"]`);
    await page.waitForTimeout(140);
    seen.push(['#/module/compliance/' + mid + ' step ' + (i + 1), await readable()]);
  }
}

for (const [where, text] of seen) {
  const c = text.match(CITE);
  if (c) find('P1', 'deck', 'the page cites the internal deck on ' + where, c[0]);
  const a = text.match(AUDIT);
  if (a) find('P1', 'audit', 'an audit surface is still rendered on ' + where, a[0]);
  const l = text.match(AI_LABEL);
  if (l) find('P2', 'label', 'a fold label describes its content instead of naming it on ' + where, l[0]);
}

/* RULE 4 — every assigned requirement offers a way to finish */
await go('#/module/training');
await page.waitForTimeout(1400);
/* A link out is not a way to complete something. What counts is a control that records it:
   a tick, a named confirm, or a link into a module on this site that can report back. */
const stuck = await page.evaluate(() => Array.from(document.querySelectorAll('#train-box .item-row'))
  .filter(r => !r.querySelector('[data-reqkey], [data-confirm], .item-acts a[href^="#/module/"]'))
  .map(r => (r.querySelector('h3') || {}).innerText || '?'));
if (stuck.length) find('P1', 'dead-end', 'a requirement has no way to be completed', stuck.join(', '));
const selfUnlabelled = await page.evaluate(() => Array.from(document.querySelectorAll('#train-box .item-row'))
  .filter(r => r.querySelector('[data-confirm]') && !r.querySelector('.self-note') && !/DONE/i.test(r.innerText))
  .map(r => (r.querySelector('h3') || {}).innerText || '?'));
if (selfUnlabelled.length) find('P2', 'honesty', 'a self-reported requirement does not say it is self-reported', selfUnlabelled.join(', '));

/* RULE 5 — one label, one destination.
   Read from the source rather than the page: a pane's nav label reaches the screen only
   through adminSearchDestinations(), which prints a few matching rows at a time, so walking
   the site would test whichever two happened to match one query. ADMIN_PANES is the whole
   list, and `nav || title` is the same fallback that function applies.

   THREE PANES WERE READ BY THEIR TITLE INSTEAD, and an external review of this rule's own
   first commit found it. The pattern required a literal ", nav:" straight after the title,
   and `backup`, `yearsetup` and `notice` declare theirs on the next line — so the rule
   compared "Restore Points and Downloads" where the menu shows "Restore Points", and a future
   pane labelled "Restore Points" would not have been flagged. `\s*` across the comma is the
   fix; the COUNT below is the lesson. A static check whose pattern silently matches less than
   it should is the same defect as no check, and the defence is to assert the population: every
   `nav: edt(` inside ADMIN_PANES must end up in a captured label, and the rule fails loudly
   when one does not. That guard covers a nav declared where this pattern cannot reach it —
   the drift that actually happened, and the one to expect again. It does NOT cover the field
   being renamed, because both numbers would fall together; the pane floor below is what
   stands between this rule and a shape it no longer understands.

   COMPARED CASE-INSENSITIVELY, because the screen is. adminSearchDestinations() prints
   tcHead(x.nav || x.title), so two labels differing only in capitalisation are one label to a
   reader and would have passed a raw string comparison. */
{
  const appSrc = readFileSync(join(REPO, 'assets', 'js', 'app.js'), 'utf8');
  /* Only the array itself: `nav: edt(` appears in prose elsewhere in the file, and counting
     those would make the population assertion below fail for the wrong reason. */
  const from = appSrc.indexOf('var ADMIN_PANES');
  const to = appSrc.indexOf('return ADMIN_PANES;');
  const paneSrc = from !== -1 && to > from ? appSrc.slice(from, to) : '';
  const paneRe = /\{ id: "([a-z]+)", group: "([a-z]+)", title: edt\("[^"]+", "([^"]*)"\)(?:,\s*nav: edt\("[^"]+", "([^"]*)"\))?/g;
  const byLabel = new Map();
  let pm, panes = 0, navsFound = 0;
  while ((pm = paneRe.exec(paneSrc))) {
    panes++;
    if (pm[4]) navsFound++;
    const label = (pm[4] || pm[3] || '').trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (!byLabel.has(key)) byLabel.set(key, { label, ids: [] });
    byLabel.get(key).ids.push(pm[1]);
  }
  const navsDeclared = (paneSrc.match(/nav: edt\(/g) || []).length;
  /* A regex that matched nothing would pass this rule silently, which is the failure mode a
     static check is most prone to. Both numbers are asserted, not assumed. */
  if (panes < 20) find('P1', 'harness', 'rule 5 parsed ' + panes + ' admin panes out of app.js, which is too few to be the real list', 'the ADMIN_PANES shape changed — fix the pattern in gates/rules.mjs');
  if (navsFound !== navsDeclared) find('P1', 'harness', 'rule 5 read ' + navsFound + ' of the ' + navsDeclared + ' nav labels ADMIN_PANES declares', 'the panes it missed are being compared by their title instead — fix the pattern in gates/rules.mjs');
  for (const { label, ids } of byLabel.values()) {
    if (ids.length > 1) find('P1', 'one-label', 'two Admin panes share the nav label "' + label + '"', ids.join(' + ') + ' — Find in Admin prints two identical rows going to different screens');
  }
}

/* --------------------------------------------------------- RULE 6, 7, 8, 9 and 10 · static --
   All five read SOURCE, and two of them also read a rendered control, because the defect each
   exists for was invisible in the stylesheet and obvious on the screen. Every one asserts the
   POPULATION it walked as well as what it found: `no duplicates` is a sentence a broken pattern
   satisfies perfectly, and this repo has shipped that mistake (observation 291). */
{
  const cssDir = join(ROOT, 'repo', 'assets', 'css');
  const read = (f) => { try { return readFileSync(join(cssDir, f), 'utf8'); } catch (e) { return ''; } };
  const comp = read('components.css'), toks = read('tokens.css'), intra = read('intranet.css');

  /* --- RULE 6 · one cap, and it is the token --------------------------------------------- */
  if (!comp || !toks) {
    find('P1', 'harness', 'rule 6 could not read components.css and tokens.css', 'it measured nothing');
  } else {
    if (!/--maxw-field:\s*100%/.test(toks)) {
      find('P1', 'field-cap', 'the field cap token is not 100%', 'tokens.css --maxw-field decides every single-line field; a fixed value here is the 340px squeeze returning');
    }
    /* Every `max-width` on a rule whose selector is a BARE text-control element or `.ctl`. A
       class scoped to one component (.ev-trow select, .ap-drop) is a deliberate exception and is
       not matched: the rule is about the site-wide cap, not about every narrow box. */
    const capRe = /(^|\})\s*([^{}]*?(?:^|,)\s*(?:\.ctl|input\[type=text\]|textarea|select)\b[^{}]*?)\{([^}]*)\}/gm;
    let cm, caps = 0, rulesSeen = 0;
    while ((cm = capRe.exec(comp))) {
      rulesSeen++;
      const sel = cm[2].trim(), body = cm[3];
      if (/^\s*\./.test(sel) && !/^\s*\.ctl\b/.test(sel)) continue;   /* a scoped component */
      const mw = /max-width:\s*([^;}]+)/.exec(body);
      if (!mw) continue;
      const v = mw[1].trim();
      if (/var\(--maxw-field/.test(v) || v === '100%' || v === 'none') continue;
      caps++;
      find('P1', 'field-cap', 'a second cap on a field width: `' + sel.slice(0, 60) + '` sets max-width:' + v,
        'one cap, and it is var(--maxw-field) — two caps in one sheet is decided by a specificity tie nobody can see from either rule');
    }
    if (rulesSeen < 3) find('P1', 'harness', 'rule 6 parsed ' + rulesSeen + ' control rules out of components.css, which is too few to be the real set', 'the pattern stopped matching — repair it rather than trusting the run');
  }

  /* --- RULE 7 · nothing but the switch sizes the switch ----------------------------------- */
  const swTrack = await page.evaluate(() => {
    const l = document.createElement('label'); l.className = 'sw';
    const i = document.createElement('input'); i.type = 'checkbox'; i.className = 'sw-in';
    const s = document.createElement('span'); s.className = 'lbl'; s.textContent = 'x';
    l.appendChild(i); l.appendChild(s);
    l.style.position = 'fixed'; l.style.left = '-9999px';
    document.body.appendChild(l);
    i.checked = true;
    const cs = getComputedStyle(i), a = getComputedStyle(i, '::after');
    const r = i.getBoundingClientRect();
    const out = { w: Math.round(r.width), h: Math.round(r.height),
      knobRight: (parseFloat(a.left) || 0) + (parseFloat(a.width) || 0) };
    l.remove();
    return out;
  }).catch(() => null);
  if (!swTrack) find('P1', 'harness', 'rule 7 could not render a switch to measure', 'it measured nothing');
  else {
    if (swTrack.w !== 42 || swTrack.h !== 24) {
      find('P1', 'switch', 'the quick slider renders ' + swTrack.w + 'x' + swTrack.h + ', not the 42x24 track the design system settled',
        'a bare input[type=checkbox] width rule has beaten `.sw > input[type=checkbox]` again — this is the third time');
    }
    if (swTrack.knobRight > swTrack.w) {
      find('P1', 'switch', 'the switch knob ends ' + Math.round(swTrack.knobRight - swTrack.w) + 'px outside its own track',
        'it lands on the label beside it — the Coming Up screenshot, 12 September 2026');
    }
  }

  /* --- RULE 8 · every icon name resolves ---------------------------------------------------- */
  /* EVERY SCRIPT THAT DRAWS FROM THE SITE SPRITE, and only those. Two corrections are baked
     into this list and both were made by running it:
       · app.js ALONE was wrong. The misspelled `chevron` was in app.js when this rule was
         written and moved into ui/components.js the same day, when the two typeaheads were
         consolidated — a rule that names one file measures one file, and the thing it exists
         to catch had walked out of it.
       · module-skills.js is DELIBERATELY ABSENT. It carries its own `icon(name)` reading its
         own `ICONS` map (module-skills.js:68) and never touches the sprite, so measuring it
         against the sprite reported fifteen of its own icons as missing — i-zoom, i-why,
         i-steps and the rest. A false finding in a gate is worse than a gap: it is the reason
         the next person stops reading the output.
     ui/dom.js defines icon() and calls it nowhere; pages/events.js makes no bare icon() call.
     Both are left out so the population number below means what it says. */
  const ICON_FILES = ['app.js', 'ui/components.js', 'ui/shell.js'];
  let appJs = '', iconFilesRead = 0;
  for (const f of ICON_FILES) {
    try { appJs += '\n' + readFileSync(join(ROOT, 'repo', 'assets', 'js', f), 'utf8'); iconFilesRead++; }
    catch (e) { /* an optional file */ }
  }
  if (iconFilesRead < ICON_FILES.length) {
    find('P1', 'harness', 'rule 8 read ' + iconFilesRead + ' of the ' + ICON_FILES.length + ' scripts it names', 'a file it lists is gone — fix the list rather than trusting the run');
  }
  /* THE SYMBOLS ARE READ FROM THE RENDERED DOCUMENT, not from a file. dom.icon() resolves a
     name against `document.querySelectorAll('symbol')` at runtime, so the running page is the
     only place that knows what the sprite actually ships — the first version of this rule
     grepped two JS files for `<symbol`, found ONE, and would have reported the whole icon set
     as missing. Reading the value from the tool that owns it. */
  const symbols = new Set(await page.evaluate(
    () => [...document.querySelectorAll('symbol[id]')].map((s) => s.id)).catch(() => []));
  /* A NAME BUILT AT RUN TIME is not a name. `icon("i-" + goalIconId(g))` — the goal tiles of
     7 October — was read as a call for an icon called `i-`, and this rule reported a P1 that
     was not there from that day until 10 October. The prefix is skipped and the names it is
     built from, GOAL_ICON_IDS, are measured instead; a built name with no list this rule can
     read is a harness finding, never a silent pass. */
  const used = new Set();
  for (const m of appJs.matchAll(/\bicon\(\s*"(i?-?[a-z0-9-]+)"(?!\s*\+)/g)) used.add(m[1].startsWith('i-') ? m[1] : 'i-' + m[1]);
  for (const m of appJs.matchAll(/\bd\.icon\(\s*"(i?-?[a-z0-9-]+)"(?!\s*\+)/g)) used.add(m[1].startsWith('i-') ? m[1] : 'i-' + m[1]);
  const builtNames = (appJs.match(/\bicon\(\s*"i-"\s*\+/g) || []).length;
  const goalIconList = /GOAL_ICON_IDS\s*=\s*\[([^\]]*)\]/.exec(appJs);
  if (builtNames && !goalIconList) {
    find('P1', 'harness', 'rule 8 found ' + builtNames + ' icon names built at run time and no GOAL_ICON_IDS list to measure them by', 'a built name it cannot read is unmeasured — name its list here rather than trusting the run');
  } else if (goalIconList) for (const m of goalIconList[1].matchAll(/"([a-z0-9-]+)"/g)) used.add('i-' + m[1]);
  if (symbols.size < 20) find('P1', 'harness', 'rule 8 found ' + symbols.size + ' sprite symbols, which is too few to be the real sprite', 'the pattern stopped matching — repair it rather than trusting the run');
  else if (used.size < 20) find('P1', 'harness', 'rule 8 found ' + used.size + ' icon() calls, which is too few to be the real set', 'the pattern stopped matching');
  else {
    const missing = [...used].filter((n) => !symbols.has(n));
    for (const n of missing) {
      find('P1', 'icon', 'app.js asks for the icon `' + n + '` and the sprite does not ship it',
        'dom.icon() marks it data-missing and components.css draws a red dashed outline on it — every call site paints a dashed square');
    }
    console.log('  rule 8: ' + used.size + ' icon names used across ' + iconFilesRead + ' scripts, ' + symbols.size + ' symbols shipped, ' + missing.length + ' unresolved');
  }

  /* --- RULE 9 · no decorative coloured bar ------------------------------------------------- */
  /* EVERY STYLESHEET, read off the folder rather than named: a bar written into a new sheet is
     the same bar. Comments are blanked to spaces so a line number still lands on its line. */
  const BAR_FILES = (() => { try { return readdirSync(cssDir).filter((f) => f.endsWith('.css')).sort(); } catch (e) { return []; } })();
  const unc = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  /* Rule blocks with the at-rules around them. A brace inside a string is skipped (none exist on
     10 October 2026; a data: URI is where one would arrive). @keyframes and @font-face hold no
     page rules and are left out. */
  const cssBlocks = (src) => {
    const out = [], stack = [];
    let buf = '', line = 1, q = '';
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) { buf += c; if (c === q) q = ''; }
      else if (c === '"' || c === "'") { q = c; buf += c; }
      else if (c === '{') { stack.push({ head: buf.trim(), open: line }); buf = ''; }
      else if (c === '}') {
        const top = stack.pop() || { head: '', open: line };
        const ats = stack.map((s) => s.head).filter((h) => h.startsWith('@'));
        if (!top.head.startsWith('@') && !ats.some((h) => /^@(-webkit-)?keyframes|^@font-face/.test(h))) out.push({ sel: top.head, body: buf, open: top.open });
        buf = '';
      } else buf += c;
      if (c === '\n') line++;
    }
    return out;
  };
  const cssDecls = (body, open) => {
    const out = []; let cur = '', depth = 0, ln = open, at = open;
    for (const c of body) {
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ';' && !depth) { if (cur.trim()) out.push({ text: cur.trim(), line: at }); cur = ''; }
      else { if (!cur.trim() && c.trim()) at = ln; cur += c; }
      if (c === '\n') ln++;
    }
    if (cur.trim()) out.push({ text: cur.trim(), line: at });
    return out;
  };
  const splitAt = (v, sep) => { const out = []; let d = 0, cur = ''; for (const c of v) { if (c === '(') d++; if (c === ')') d--; if (d === 0 && (sep === ' ' ? /\s/.test(c) : c === sep)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += c; } if (cur.trim()) out.push(cur.trim()); return out; };
  const parsedCss = [], cssVars = new Map();
  let barFilesRead = 0;
  for (const f of BAR_FILES) {
    let src = '';
    try { src = readFileSync(join(cssDir, f), 'utf8'); barFilesRead++; } catch (e) { continue; }
    for (const b of cssBlocks(unc(src))) {
      const ds = cssDecls(b.body, b.open).map((d) => {
        const m = /^([-\w]+)\s*:\s*([\s\S]+)$/.exec(d.text);
        return m ? { prop: m[1].toLowerCase(), val: m[2].replace(/!important/i, '').replace(/\s+/g, ' ').trim(), line: d.line } : null;
      }).filter(Boolean);
      parsedCss.push({ f, sel: b.sel.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim(), ds });
      for (const d of ds) if (d.prop.startsWith('--') && !cssVars.has(d.prop)) cssVars.set(d.prop, d.val);
    }
  }
  const varOut = (v, n = 0) => n > 8 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/g,
    (all, name, fb) => cssVars.has(name) ? varOut(cssVars.get(name), n + 1) : (fb != null ? varOut(fb, n + 1) : all));
  const px = (t) => {
    if (t === 'thin') return 1; if (t === 'medium') return 3; if (t === 'thick') return 5;
    const m = /^(-?\d*\.?\d+)(px|r?em)?$/.exec(t);
    if (!m) return null;
    const n = parseFloat(m[1]);
    return m[2] ? (m[2] === 'px' ? n : n * 16) : (n === 0 ? 0 : null);
  };
  /* NEUTRAL IS MEASURED, NOT NAMED. A colour is neutral when its sRGB channels sit within 0.17
     of each other — the hairline darkened, #CDBBA2, is 0.169 and is the reason for the figure —
     or when it is one of the surface neutrals by name; color-mix() is neutral when everything it
     mixes is. Anything this cannot resolve counts as a COLOUR, so a new shape is reported rather
     than waved through. */
  const NEUTRAL_NAME = /^--(ink|ink-muted|ink-soft|charcoal|line|line-strong|rule-strong|white|black|muted|cream[\w-]*|surface[\w-]*|paper[\w-]*|grey[\w-]*|gray[\w-]*)$/;
  const isNeutral = (raw, n = 0) => {
    const v = String(raw || '').trim();
    if (!v || n > 8) return false;
    if (/^(transparent|white|black|gr[ae]y|silver)$/i.test(v)) return true;
    let m;
    if ((m = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]*))?\)$/.exec(v))) {
      if (NEUTRAL_NAME.test(m[1])) return true;
      if (cssVars.has(m[1])) return isNeutral(cssVars.get(m[1]), n + 1);
      return m[2] != null ? isNeutral(m[2], n + 1) : false;
    }
    if ((m = /^color-mix\(\s*in [\w-]+\s*,([\s\S]*)\)$/.exec(v))) {
      return splitAt(m[1], ',').every((p) => isNeutral(p.replace(/\s+\d+(\.\d+)?%$/, ''), n + 1));
    }
    let r, g, bl;
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(v))) {
      let h = m[1]; if (h.length <= 4) h = h.split('').map((x) => x + x).join('');
      [r, g, bl] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16));
    } else if ((m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(v))) [r, g, bl] = [+m[1], +m[2], +m[3]];
    else return false;
    return (Math.max(r, g, bl) - Math.min(r, g, bl)) / 255 < 0.17;
  };
  const DRAWN = /^(solid|double|groove|ridge|inset|outset)$/;
  /* The colour a rule gives one side: the last declaration in that rule that sets it. Undefined
     when the rule does not say, which is judged as a colour. */
  const SIDE_INDEX = { top: 0, right: 1, bottom: 2, left: 3 };
  const sideColour = (ds, side) => {
    let col;
    for (const d of ds) {
      if (d.prop === 'border' || d.prop === 'border-' + side) {
        const t = splitAt(d.val, ' ').filter((x) => px(varOut(x)) == null && !DRAWN.test(x) && !/^(none|hidden|dotted|dashed)$/.test(x));
        col = t.length ? t.join(' ') : 'currentColor';
      } else if (d.prop === 'border-' + side + '-color') col = d.val;
      else if (d.prop === 'border-color') {
        const t = splitAt(d.val, ' '), i = SIDE_INDEX[side];
        col = i == null ? t[0] : (t.length === 1 ? t[0] : t.length === 2 ? t[i % 2] : t.length === 3 ? t[i === 3 ? 1 : i] : t[i]);
      }
    }
    return col;
  };
  let barRules = 0, barEdges = 0, barShadows = 0, barNeutral = 0, barPseudo = 0;
  const bars = [];
  const SIDE_RE = /^border-(left|right|top|bottom|inline-start|inline-end|block-start|block-end|inline|block)$/;
  const SIDE_W = /^border-(left|right|top|bottom|inline-start|inline-end|block-start|block-end)-width$/;
  const SIDE_C = /^border-(left|right|top|bottom|inline-start|inline-end|block-start|block-end)-color$/;
  for (const { f, sel, ds } of parsedCss) {
    barRules++;
    /* A rule drawn only on ::before/::after is a drawing — the chevrons, the carets and the ring
       tick are borders turned into a shape — and is counted, not judged. */
    if (splitAt(sel, ',').every((p) => /::?(before|after)$/.test(p))) {
      if (ds.some((d) => /^border|^box-shadow$/.test(d.prop))) barPseudo++;
      continue;
    }
    for (const d of ds) {
      const flag = (why, col) => {
        if (/^currentcolor$/i.test(col || '')) { const own = ds.filter((x) => x.prop === 'color').pop(); if (own) col = own.val; }
        if (col !== undefined && isNeutral(col)) { barNeutral++; return; }
        bars.push({ f, line: d.line, sel, prop: d.prop, why: why + (col ? ' in ' + col : ' in a colour this rule does not set') });
      };
      let m;
      if ((m = SIDE_RE.exec(d.prop))) {
        barEdges++;
        const t = splitAt(varOut(d.val), ' ');
        const w = t.map(px).find((x) => x != null), style = t.find((x) => DRAWN.test(x));
        if (w > 1 && style && !t.some((x) => /^transparent$/i.test(x))) {
          const own = splitAt(d.val, ' ').filter((x) => px(varOut(x)) == null && !DRAWN.test(x));
          flag(d.prop + ' ' + w + 'px ' + style, own.length ? own.join(' ') : 'currentColor');
        }
      } else if ((m = SIDE_W.exec(d.prop))) {
        barEdges++;
        const w = px(varOut(d.val));
        const st = ds.filter((x) => x.prop === 'border-style' || x.prop === 'border-' + m[1] + '-style').pop();
        if (w > 1 && !(st && /^(dotted|dashed|none|hidden)\b/.test(st.val))) flag(d.prop + ' ' + w + 'px', sideColour(ds, m[1]));
      } else if (d.prop === 'border-width') {
        barEdges++;
        const ws = splitAt(varOut(d.val), ' ').map(px);
        if (ws.length > 1 && ws.every((x) => x != null) && new Set(ws).size > 1 && Math.max(...ws) > 1) {
          flag('border-width ' + ws.join(' '), sideColour(ds, ['top', 'right', 'bottom', 'left'][ws.indexOf(Math.max(...ws))] || 'top'));
        }
      } else if ((m = SIDE_C.exec(d.prop))) {
        barEdges++;
        if (/^transparent$/i.test(d.val)) continue;
        /* A side recoloured on its own draws a coloured edge once that side is wider than 1px.
           Where this rule sets the width, the width decides; where another rule does, it is a bar. */
        const wd = ds.filter((x) => x.prop === 'border-' + m[1] + '-width' || x.prop === 'border-' + m[1] || x.prop === 'border').pop();
        const w = wd ? splitAt(varOut(wd.val), ' ').map(px).find((x) => x != null) : undefined;
        if (w === undefined || w > 1) flag(d.prop + (w ? ' on a ' + w + 'px side' : ''), d.val);
      } else if (d.prop === 'border') {
        const t = splitAt(varOut(d.val), ' ');
        const w = t.map(px).find((x) => x != null), style = t.find((x) => DRAWN.test(x));
        const cut = ds.some((x) => /^border-(left|right|top|bottom)(-width)?$/.test(x.prop) && /^(0|none)\b/.test(x.val));
        if (w > 1 && style && cut) flag('border ' + w + 'px with a side taken off', sideColour(ds, 'top'));
      } else if (d.prop === 'box-shadow') {
        barShadows++;
        for (const s of splitAt(d.val, ',')) {
          if (/^none$/i.test(s)) continue;
          const inset = /\binset\b/.test(s);
          const nums = [], col = [];
          for (const x of splitAt(s.replace(/\binset\b/, ''), ' ')) {
            const p = px(varOut(x));
            if (p != null && nums.length < 4) nums.push(p); else col.push(x);
          }
          const [x = 0, y = 0, blur = 0] = nums;
          const c = col.join(' ') || 'currentColor';
          if (/^transparent$/i.test(c)) continue;
          if (inset && blur === 0 && ((x !== 0) !== (y !== 0)) && Math.max(Math.abs(x), Math.abs(y)) > 1) flag('an inset edge ' + x + ' ' + y, c);
          else if (!inset && blur === 0 && (Math.abs(x) > 1 || Math.abs(y) > 1)) flag('a hard offset shadow ' + x + ' ' + y, c);
        }
      }
    }
  }
  /* THE MARKS THAT STAY, each by file, selector and the one property it may draw with, and why.
     Addendum H of docs/EVENTS-DECISIONS.md names them. A kept mark that nothing draws any more is
     reported, so this list stays the set of marks that exist rather than a pile of permissions.
     14 November 2026 (addendum J): the one-sided edge marks addendum H kept — the warning/error
     left edge, the matched settings row, the urgent resource, the editor error, your own
     leaderboard row and the guide's current page — are GONE from this list and from the sheets:
     his ruling of that day bans coloured side bars, curved or straight, and each now draws a
     full outline or a uniform border instead, which this rule does not flag. What remains here
     is not an edge on a card, row or panel: tab rules, stamp depth, a pressed chip's ledge, a
     table row's rule and one drawing. */
  const KEPT_MARKS = {
    'intranet.css|.rca-table tr.rca-probs td|border-bottom': 'the row that carries the problems',
    'intranet.css|.lb-board .lb-tab[aria-selected="true"]|border-bottom-color': 'the board you are on',
    'intranet.css|.rs-chip[aria-pressed="true"]:not(:active)|box-shadow': 'a pressed filter',
    'intranet.css|.lb-mark|box-shadow': 'a title stamp: the 2px under a solid red mark is its depth, not an edge',
    'intranet.css|.wtb-mark|box-shadow': 'a title stamp: the 2px under a solid red mark is its depth, not an edge',
    'components.css|.pop-stamp|box-shadow': 'a title stamp: the 2px under the pop-up stamp is its depth, not an edge (POPUP-STYLE, addendum I)',
    'intranet.css|.org-bracket|border': 'a drawing: the bracket on the Organizational Design',
    'intranet.css|div.tab-head|border-bottom': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.dp-area .dp-sech|border-bottom': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.dp-area .dp-sech-mid > h2|border-bottom': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.people-group + .grid|border-top': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.people-group.grp-executive-directors + .grid|border-top-color': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.people-group.grp-staff + .grid|border-top-color': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.people-group.grp-volunteers-student-supporters + .grid|border-top-color': 'the rule under a tab — kept, his answer of 10 October 2026',
    'intranet.css|.people-group.grp-advisors-and-campus-partners + .grid|border-top-color': 'the rule under a tab — kept, his answer of 10 October 2026',
  };
  const keptSeen = new Set();
  let newBars = 0;
  for (const h of bars) {
    const k = h.f + '|' + h.sel + '|' + h.prop;
    if (KEPT_MARKS[k]) { keptSeen.add(k); continue; }
    newBars++;
    find('P1', 'colour-bar', 'a coloured bar is back: `' + h.sel.slice(0, 70) + '` draws ' + h.why,
      h.f + ':' + h.line + ' — decorative coloured bars were withdrawn on 10 October 2026 (docs/EVENTS-DECISIONS.md, addendum H), and the one-sided edges it kept were withdrawn on 14 November 2026 (addendum J); a mark that works is named in KEPT_MARKS with its reason');
  }
  for (const k of Object.keys(KEPT_MARKS)) {
    if (!keptSeen.has(k)) find('P2', 'harness', 'rule 9 keeps `' + k + '` and nothing draws it any more', 'take it out of KEPT_MARKS so the list stays the set of marks that exist');
  }
  /* THE POPULATION, because "no coloured bars" is also what a parser that stopped reading says.
     Measured 10 October 2026: 9 stylesheets, 6,157 rules, 239 edge declarations, 198 shadows. */
  if (BAR_FILES.length < 8 || barFilesRead !== BAR_FILES.length) {
    find('P1', 'harness', 'rule 9 read ' + barFilesRead + ' of ' + BAR_FILES.length + ' stylesheets', 'it expects every file in repo/assets/css, and at least 8 — fix the read rather than trusting the run');
  } else if (barRules < 3000) {
    find('P1', 'harness', 'rule 9 parsed ' + barRules + ' rules, which is too few to be the real set', 'the block parser stopped reading — repair it rather than trusting the run');
  } else if (barEdges < 120 || barShadows < 100) {
    find('P1', 'harness', 'rule 9 saw ' + barEdges + ' border-edge declarations and ' + barShadows + ' shadows, which is too few to be the real set', 'the declaration split stopped matching — repair it rather than trusting the run');
  }
  console.log('  rule 9: ' + barFilesRead + ' stylesheets, ' + barRules + ' rules, ' + barEdges + ' edge declarations and ' + barShadows + ' shadows read; ' +
    barNeutral + ' neutral lines and ' + barPseudo + ' drawn shapes passed; ' + keptSeen.size + ' of ' + Object.keys(KEPT_MARKS).length + ' kept marks drawn; ' + newBars + ' coloured bar' + (newBars === 1 ? '' : 's'));

  /* --- RULE 10 · who it comes from decides the mark ------------------------------------------ */
  /* His ruling of 10 October 2026 (POPUP-STYLE, addendum I). The marks are drawn by components.popDress(), and a
     frame chooses between them with one word, `arrives`, so the ruling holds exactly while the right five frames
     say it and no other does. Read from the scripts, because a pop-up the walk never opens is still a pop-up. */
  try {
    const r10Dir = join(ROOT, 'repo', 'assets', 'js');
    const R10_FILES = ['app.js', 'ui/components.js', 'pages/events.js', 'editor.js'];
    const r10 = {};
    for (const f of R10_FILES) {
      try { r10[f] = readFileSync(join(r10Dir, f), 'utf8'); }
      catch (e) { find('P1', 'harness', 'rule 10 could not read ' + f, 'it reads the four scripts that build a pop-up — fix the list rather than trusting the run'); }
    }
    if (Object.keys(r10).length === R10_FILES.length) {
      /* A SCANNER THAT KNOWS WHAT A STRING IS. A brace inside a string, a template, a comment or a regex is not
         a brace, and app.js is full of all four: "{name}" templates, HTML in strings, regexes over markup. */
      const REGEX_PREV = new Set('(,=:[!&|?{};+-*%<>~^'.split(''));
      const KW_BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else']);
      const regexOk = (s, i) => {
        let j = i - 1;
        while (j >= 0 && (s[j] === ' ' || s[j] === '\t' || s[j] === '\r' || s[j] === '\n')) j--;
        if (j < 0 || REGEX_PREV.has(s[j])) return true;
        if (!/[A-Za-z]/.test(s[j])) return false;
        let k = j;
        while (k >= 0 && /[\w$]/.test(s[k])) k--;
        return KW_BEFORE_REGEX.has(s.slice(k + 1, j + 1));
      };
      /* the index just past the string, template, comment or regex that opens at i; -1 when none opens there */
      const jsSkip = (s, i) => {
        const c = s[i];
        if (c === '"' || c === "'") {
          let k = i + 1;
          while (k < s.length) { if (s[k] === '\\') { k += 2; continue; } if (s[k] === c || s[k] === '\n') return k + 1; k++; }
          return k;
        }
        if (c === '`') {
          let k = i + 1, depth = 0;
          while (k < s.length) {
            if (s[k] === '\\') { k += 2; continue; }
            if (s[k] === '`' && depth === 0) return k + 1;
            if (s[k] === '$' && s[k + 1] === '{') { depth++; k += 2; continue; }
            if (s[k] === '}' && depth > 0) depth--;
            k++;
          }
          return k;
        }
        if (c !== '/') return -1;
        const n = s[i + 1];
        if (n === '/') { const e = s.indexOf('\n', i); return e < 0 ? s.length : e; }
        if (n === '*') { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 2; }
        if (!regexOk(s, i)) return -1;
        let k = i + 1, cls = false;
        while (k < s.length) {
          const ch = s[k];
          if (ch === '\\') { k += 2; continue; }
          if (ch === '\n') return -1;
          if (cls) { if (ch === ']') cls = false; }
          else if (ch === '[') cls = true;
          else if (ch === '/') { k++; while (k < s.length && /[A-Za-z]/.test(s[k])) k++; return k; }
          k++;
        }
        return -1;
      };
      const opens = (c) => c === '"' || c === "'" || c === '`' || c === '/';
      const PAIRS = { '(': ')', '[': ']', '{': '}' };
      const jsClose = (s, i) => {
        const stack = [PAIRS[s[i]]];
        let k = i + 1;
        while (k < s.length) {
          const ch = s[k];
          if (opens(ch)) { const sk = jsSkip(s, k); if (sk >= 0) { k = sk; continue; } }
          if (PAIRS[ch]) stack.push(PAIRS[ch]);
          else if (ch === ')' || ch === ']' || ch === '}') {
            if (ch !== stack[stack.length - 1]) throw new Error('rule 10 found an unbalanced ' + ch + ' at offset ' + k);
            stack.pop();
            if (!stack.length) return k;
          }
          k++;
        }
        throw new Error('rule 10 found nothing closing the ' + s[i] + ' at offset ' + i);
      };
      /* the same length as s, with every string, template, comment and regex blanked, so a pattern over it finds
         code, at the offsets it has in s. A string keeps its quotes, so a literal's place stays visible. */
      const jsMask = (s) => {
        const out = []; let last = 0, k = 0;
        while (k < s.length) {
          const c = s[k];
          if (!opens(c)) { k++; continue; }
          const sk = jsSkip(s, k);
          if (sk < 0) { k++; continue; }
          out.push(s.slice(last, k));
          const blank = s.slice(k, sk).replace(/[^\n]/g, ' ');
          out.push(c === '/' ? blank : c + blank.slice(1, blank.length - 1) + (sk - 1 > k ? s[sk - 1] : ''));
          last = k = sk;
        }
        out.push(s.slice(last));
        return out.join('');
      };
      const jsNoComments = (s) => {
        const out = []; let last = 0, k = 0;
        while (k < s.length) {
          const c = s[k];
          if (!opens(c)) { k++; continue; }
          const sk = jsSkip(s, k);
          if (sk < 0) { k++; continue; }
          if (c === '/' && (s[k + 1] === '/' || s[k + 1] === '*')) { out.push(s.slice(last, k), ' '); last = sk; }
          k = sk;
        }
        out.push(s.slice(last));
        return out.join('');
      };
      /* the index of the next top-level comma (or cb) at or after j */
      const toComma = (s, j, cb) => {
        while (j < cb) {
          const ch = s[j];
          if (opens(ch)) { const sj = jsSkip(s, j); if (sj >= 0) { j = sj; continue; } }
          if (PAIRS[ch]) { j = jsClose(s, j) + 1; continue; }
          if (ch === ',') break;
          j++;
        }
        return j;
      };
      /* the top-level keys of the object literal from ob to its closer cb: { key, start, vs, ve, text } */
      const jsKeys = (s, ob, cb) => {
        const out = [], keyRe = /(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))\s*:/y;
        let k = ob + 1;
        while (k < cb) {
          if (s[k] === '/' && (s[k + 1] === '/' || s[k + 1] === '*')) { k = jsSkip(s, k); continue; }
          if (/[\s,]/.test(s[k])) { k++; continue; }
          keyRe.lastIndex = k;
          const m = keyRe.exec(s);
          if (m) {
            const vs = k + m[0].length, ve = toComma(s, vs, cb);
            out.push({ key: m[1] || m[2] || m[3], start: k, vs, ve, text: s.slice(vs, ve).trim() });
            k = ve + 1; continue;
          }
          k = toComma(s, k, cb) + 1;
        }
        return out;
      };
      const fnRange = (s, mask, name) => {
        const m = new RegExp('\\bfunction\\s+' + name + '\\s*\\(').exec(mask);
        if (!m) return null;
        const ob = mask.indexOf('{', jsClose(s, m.index + m[0].length - 1));
        return ob < 0 ? null : { ob, cb: jsClose(s, ob) };
      };
      const NL = {};
      const lineAt = (f, i) => {
        if (!NL[f]) { NL[f] = []; for (let k = r10[f].indexOf('\n'); k >= 0; k = r10[f].indexOf('\n', k + 1)) NL[f].push(k); }
        let lo = 0, hi = NL[f].length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (NL[f][mid] < i) lo = mid + 1; else hi = mid; }
        return f + ':' + (lo + 1);
      };

      const app = r10['app.js'], compJs = r10['ui/components.js'];
      const appMask = jsMask(app), compMask = jsMask(compJs);
      const calls = (re) => [...appMask.matchAll(re)].map((m) => {
        const ob = m.index + m[0].length - 1, cb = jsClose(app, ob), keys = jsKeys(app, ob, cb);
        return { at: m.index, kv: Object.fromEntries(keys.map((k) => [k.key, k])) };
      });
      const shared = calls(/\bappDialog\(\{/g), comps = calls(/\.dialog\(\{/g), wizards = calls(/\.wizard\(\{/g);
      const ARRIVE_IDS = ['notice-ask', 'pw-dlg', 'pq-inv'];
      const RIBBON = 'the five the site opens when you arrive wear the ribbon (POPUP-STYLE, addendum I)';
      const allowed = new Set();
      let arrived = 0, stamped = 0;
      const needIcon = (kv, where) => {
        if (!kv.icon) { find('P1', 'popup-mark', 'a pop-up names no icon for its stamp', where + ' — every pop-up the site does not open on arrival carries the stamp with its own icon (POPUP-STYLE, addendum I)'); return; }
        stamped++;
        if (symbols.size >= 20) for (const m of kv.icon.text.matchAll(/"(i-[a-z0-9-]+)"/g)) {
          if (!symbols.has(m[1])) find('P1', 'popup-mark', "a pop-up's stamp asks for the icon `" + m[1] + '` and the sprite does not ship it', where);
        }
      };

      /* (b) THE FIVE SAY SO. Three on the shared frame, by id; two written into index.html, in popDressStatic(). */
      for (const id of ARRIVE_IDS) {
        const c = shared.find((x) => x.kv.id && x.kv.id.text === '"' + id + '"');
        if (!c) { find('P1', 'popup-arrival', 'the site opens ' + id + ' on arrival and appDialog() no longer builds it', 'rule 10 cannot see its ribbon — name where it is built, in gates/rules.mjs'); continue; }
        if (!c.kv.arrives || c.kv.arrives.text !== 'true') { find('P1', 'popup-arrival', 'the site opens ' + id + ' when you arrive and it does not say arrives: true', lineAt('app.js', c.at) + ' — it would wear the stamp; ' + RIBBON); continue; }
        allowed.add(c.kv.arrives.start); arrived++;
      }
      const statics = fnRange(app, appMask, 'popDressStatic');
      let staticArrive = 0;
      if (!statics) find('P1', 'popup-arrival', 'popDressStatic() is gone from app.js', 'the arrival pop-up and the walkthrough are dressed there; rule 10 cannot see their ribbon');
      else {
        for (const m of appMask.slice(statics.ob, statics.cb).matchAll(/\bpopDress\(/g)) {
          const op = statics.ob + m.index + m[0].length - 1, cp = jsClose(app, op), c1 = toComma(app, op + 1, cp);
          const ob2 = app.indexOf('{', c1);
          if (c1 >= cp || ob2 < 0 || ob2 > cp || app.slice(c1 + 1, ob2).trim()) { find('P1', 'harness', 'rule 10 cannot read a popDress() call in popDressStatic()', lineAt('app.js', op) + ' — its options are not an object literal'); continue; }
          const kv = Object.fromEntries(jsKeys(app, ob2, jsClose(app, ob2)).map((k) => [k.key, k]));
          if (/#popup-ov|#spot-box/.test(app.slice(op + 1, c1))) {
            if (kv.arrives && kv.arrives.text === 'true') { allowed.add(kv.arrives.start); staticArrive++; arrived++; }
          } else needIcon(kv, lineAt('app.js', op));
        }
        if (staticArrive !== 2) find('P1', 'popup-arrival', 'the arrival pop-up and the walkthrough: ' + staticArrive + ' of 2 say arrives: true', lineAt('app.js', statics.ob) + ' — ' + RIBBON);
      }

      /* (c) AND NOTHING ELSE DOES. popDressDialog() passes the word through, and is the one other place it is written. */
      const dressDialog = fnRange(app, appMask, 'popDressDialog');
      for (const m of appMask.matchAll(/(^|[{,\s])arrives\s*:/g)) {
        const at = m.index + m[1].length;
        if (allowed.has(at) || (dressDialog && at > dressDialog.ob && at < dressDialog.cb)) continue;
        find('P1', 'popup-arrival', 'a pop-up the site does not open on arrival says arrives', lineAt('app.js', at) + ' — only ' + RIBBON + '; every other pop-up names its icon');
      }
      for (const f of ['pages/events.js', 'editor.js']) {
        for (const m of jsMask(r10[f]).matchAll(/(^|[{,\s])arrives\s*:/g)) {
          find('P1', 'popup-arrival', f + ' says arrives, and nothing it builds is opened by the site on arrival', lineAt(f, m.index + m[1].length) + ' — ' + RIBBON);
        }
      }

      /* (d) THE RIBBON IS THE HAND, and (e) THE HAND IS THE RIBBON'S. */
      const rib = fnRange(compJs, compMask, 'popRibbon'), stamp = fnRange(compJs, compMask, 'popStamp');
      if (!rib || !stamp) find('P1', 'harness', 'rule 10 cannot find popRibbon() and popStamp() in ui/components.js', 'the two marks are drawn there — fix the rule rather than trusting the run');
      else {
        if (/\b(icon|edt|edb)\s*\(|\btext\s*:|\btextContent\b|\binnerHTML\b/.test(compMask.slice(rib.ob, rib.cb + 1)) || !/bss-hand/.test(jsNoComments(compJs.slice(rib.ob, rib.cb + 1)))) {
          find('P1', 'popup-ribbon', 'the ribbon carries something other than the hand', lineAt('ui/components.js', rib.ob) + " — always brand red and always the hand, never an icon or a word: the corner bookmark's own rule (POPUP-STYLE, addendum I)");
        }
        if (/bss-hand/.test(jsNoComments(compJs.slice(stamp.ob, stamp.cb + 1))) || /\bimgSrc\s*\(/.test(compMask.slice(stamp.ob, stamp.cb + 1))) {
          find('P1', 'popup-stamp', 'the stamp carries the hand', lineAt('ui/components.js', stamp.ob) + " — the hand is the ribbon's; the stamp carries the pop-up's own icon (POPUP-STYLE, addendum I)");
        }
      }

      /* (f) EVERY OTHER POP-UP NAMES ITS ICON, and the sprite ships it. */
      for (const c of [...shared, ...comps, ...wizards]) if (!c.kv.arrives) needIcon(c.kv, lineAt('app.js', c.at));

      /* (a) THE POST-SIGN-IN SEQUENCE IS THE CALLS THIS RULE KNOWS. Of these, startWalk() opens the walkthrough,
         showPopup() the arrival pop-up and noticeOutstanding() the agreement, all three with the ribbon; the starting
         password's prompt follows route(). pqMaybeAuto() opens the weekly game on the week's first arrival — pq-dlg,
         which is opened by a press as often as by the site and was not one of his five, so it keeps the stamp — or,
         later that week, the weekly invitation, pq-inv, with the ribbon. rcCheckAwaiting() and mailCheckWaiting()
         paint a count on the Admin tab and open nothing. */
      const SEQ = 'route noticeOutstanding showBanner showPopup refreshEventsBadge startWalk pqMaybeAuto rcCheckAwaiting mailCheckWaiting';
      const NOT_CALLS = new Set(['if', 'for', 'while', 'switch', 'return', 'typeof', 'function', 'catch']);
      const asp = fnRange(app, appMask, 'afterSignInPaint');
      let seqLen = 0;
      if (!asp) find('P1', 'popup-arrival', 'afterSignInPaint() is gone from app.js', 'it is where the site opens pop-ups on arrival; rule 10 cannot read the sequence');
      else {
        /* a lookbehind, so the bracket of `if (` stays with the call inside it: `if (noticeOutstanding())` is read */
        const got = [...appMask.slice(asp.ob + 1, asp.cb).matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]).filter((n) => !NOT_CALLS.has(n));
        seqLen = got.length;
        if (got.join(' ') !== SEQ) {
          find('P1', 'popup-arrival', 'the post-sign-in sequence changed: ' + got.join(' '), lineAt('app.js', asp.ob) + ' — a pop-up the site opens on arrival is one of the five and wears the ribbon; he decides which (POPUP-STYLE, addendum I). Name the call in gates/rules.mjs once that is settled');
        }
      }

      /* THE POPULATION, because "every pop-up names an icon" is also what a pattern that stopped matching says.
         Measured 10 October 2026: 29 on the shared frame, 14 component dialogs, 20 wizards. */
      if (shared.length < 25 || comps.length < 10 || wizards.length < 15) {
        find('P1', 'harness', 'rule 10 read ' + shared.length + ' shared-frame, ' + comps.length + ' component and ' + wizards.length + ' wizard pop-ups, which is too few to be the real set', 'the call pattern stopped matching — repair it rather than trusting the run');
      }
      console.log('  rule 10: ' + shared.length + ' shared-frame, ' + comps.length + ' component and ' + wizards.length + ' wizard pop-ups read; ' +
        arrived + ' of 5 arrive with the ribbon; ' + stamped + ' carry a stamp with their own icon; the post-sign-in sequence is ' + seqLen + ' calls');
    }
  } catch (e) {
    find('P1', 'harness', 'rule 10 stopped part-way', String((e && e.message) || e).split('\n')[0] + ' — repair the scanner rather than trusting the run');
  }
}

} catch (e) {
  /* The message says what went wrong; the FIRST stack frame inside this package says which line
     to open, and that is the half a bare message loses. */
  const where = (String((e && e.stack) || '').split('\n')
    .find((l) => /gates\/rules\.mjs/.test(l)) || '').trim();
  CRASH = String((e && e.message) || e).split('\n')[0];
  find('P1', 'crashed', 'the gate threw while walking the site and stopped early', CRASH + (where ? '  ' + where : ''));
}
try { await b.close(); } catch (e) { /* a browser that is already gone is not a finding */ }
if (CRASH) console.log('the run did not finish — ' + seen.length + ' surface(s) had been read when it threw');
if (!findings.length) console.log('no findings');
findings.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '  — "' + f.detail + '"' : '')));
console.log('\n' + findings.length + ' findings (' +
  findings.filter(f => f.sev === 'P1').length + ' P1, ' + findings.filter(f => f.sev === 'P2').length + ' P2)');
