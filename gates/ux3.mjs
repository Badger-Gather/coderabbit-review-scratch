/* Three-iteration UX + accessibility audit.
   Every check names the heuristic or success criterion it comes from, so a finding can be
   argued with rather than just asserted. Sources: Nielsen's 10 heuristics, NN/g's Top 10
   Application Design Mistakes, NN/g menu/breadcrumb/table/form guidance, WCAG 2.2. */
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


const F = [];
const find = (sev, sc, what, detail) => F.push({ sev, sc, what, detail: String(detail || '').slice(0, 150) });
const FILE = 'file://' + PREVIEW;
const browser = await chromium.launch({ executablePath: CHROMIUM });

async function session(email, pw, w = 1280, h = 900) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await page.goto(FILE);
  await page.waitForSelector('#in-user');
  await page.fill('#in-user', email);
  await page.fill('#in-pass', pw);
  await page.click('#btn-signin');
  await page.waitForTimeout(2200);
  /* THE WALKTHROUGH IS DISMISSED BEFORE ANYTHING IS MEASURED. Found by batch 2, 3 September
     2026, and it had been making this gate lie about one whole success criterion: #spot-ov is
     not a <dialog>, it is a full-viewport overlay that intercepts every click and hover
     beneath it, and it opens on Home after a first sign-in. This function signed in, waited
     2,200 ms and started measuring THROUGH it — so 2.4.11 ("focus not obscured") reported
     focused controls as covered, by the gate's own overlay, on every route. Measured at the
     time: 80 focusable controls on #/home were fully covered by `DIV.popup-ov spot-ov#spot-ov`,
     and `hidden.slice(0, 2)` is why only two of them were ever printed.
     These are the four lines gates/render.mjs has carried since 24 August 2026, copied rather
     than reinvented, including the reason its own comment gives: body[data-tour] marks the
     whole walk now, so waiting on it BEFORE dismissing would burn the timeout and dismiss
     nothing. Dismiss, then wait. */
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }
  return { ctx, page, errs };
}
let NAV_COUNT = 0;
  /* #/admin/eventtags was retired into the Events pane in Phase 7 — the taxonomies are a
     super-admin section of #/admin/events now, and the old address redirects there. A
     ROUTES list that keeps it measures the same page twice under two names. */
const ROUTES = ['#/home', '#/module/links', '#/module/people', '#/module/training',
  '#/module/compliance', '#/module/compliance/payroll', /* Q12 — the finder replaced the module. The old address still resolves (it forwards), but
     the routes a gate should DRIVE are the tab and its two states: a need category and a
     search. A route that lands in the build and in no gate's list is a whole screen nobody
     audits, and this one is now the largest screen on the site. */
  '#/resources', '#/resources/c/mental_emotional_health', '#/resources/s/food', '#/module/report',
  '#/module/jobaids', '#/module/shoutouts', '#/module/legal', '#/module/design-system', '#/account', '#/announcements', '#/announcements/nl-demo1',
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
  /* The article's own view, added 15 November 2026 in the same edit as the view itself —
     the richest of the six, so the gate walks the full article shape. */
  '#/module/initiatives/housing-hub',
  /* P2 · B1, 4 August 2026. The start-of-year checklist — where #/admin's page-head control
     points. Added to EVERY route-walking gate in the same edit; it was in route-exemptions'
     gapsOwned as a real admin pane no gate had ever rendered. */
  /* L3-B, 4 August 2026 — the director's view of the privacy notice and terms. Added to
     EVERY route-walking gate in the SAME edit as the pane, because a route that lands in the
     build and in no gate's list is a whole screen nobody audits. */
  '#/module/changelog',
  /* added 26 July with the surfaces themselves. A route list that lags the build is how a
     whole screen goes unaudited — the quiz was invisible to this file for three clean runs. */
  '#/person/robinalva@wisc.edu',
  'quiz:overview', 'quiz:payroll',
  /* Events, added 27 July with the surfaces themselves. States, not just addresses:
     the seeded set carries a full event (the greyed card) and a past one, and
     events:empty drives the empty state, which no hash can reach. */
  '#/events', '#/events/past', '#/events/weekly', '#/events/evseed1', /* EV-1, 11 August 2026 — the events file pane, added in the same edit that gave it a
     workbook. EV-2 built the route and correctly refused to touch gates/, which was not on its
     list; this is that debt paid. */
  'events:empty',
  /* added 27 July 2026 — integrity.mjs reported these as reachable and in no gate's
     list. #/module/legal/a11y is the real sub-route Phase 3 gave the accessibility
     statement, replacing the dead #/module/legal#lg-a11y. */
  '#/area/engagement', '#/area/programs', '#/area/wellness', '#/area/business', '#/area/executive', '#/module/skills-guide', '#/module/legal/a11y',
  /* SMALL-B, 8 August 2026 — missing from all seven route-walking gates since the page was
     built, and reachable from the Business Development area page since SMALL-A. */
  '#/module/ai-policy',
  /* Phase 8, added in the same edit as the surfaces. STATES, not just the address: the
     finder's whole job is narrowing, so the narrowed page and the nothing-matches page are
     the two that can break, and no hash reaches either. */
  'resources:filtered', 'resources:empty',
  /* Phase 12's Help page, added in the same edit as the page itself. It is reachable from
     the footer of EVERY route, so a gate list that missed it would be missing the one
     destination every other route links to. */
  '#/module/help',
    /* The per-route notes that stood here recorded one discipline — "added to EVERY
       route-walking gate in the same edit as the pane". gates/route_manifest.mjs asserts that
       now, against ADMIN_PANES, so the discipline is enforced instead of remembered. */
  ...adminRoutes(),
];

/* `let`, not `const`: the main session is REPLACED periodically — see the recycle in go().
   Everything below reads the current binding at call time, so nothing else changes. */
let { ctx, page, errs } = await session('robinalva@wisc.edu', '654321');

/* The end-of-module check is a step inside a route, so a hash alone never lands on it and
   nothing here had ever seen a quiz. quiz:<module> means "open that module and walk to its
   check" — overview because that is where the paused question is, payroll for a full one. */
const go = async r => {
  if (r === 'events:empty') {
    /* An empty state is a state, not an address. Clear the demo store's events, land on
       the page, then put them back so nothing after this sees a stripped build. */
    await page.evaluate(() => {
      const k = 'bsi_mock_v5', s = JSON.parse(localStorage.getItem(k) || '{}');
      window.__EV_SAVED__ = s.events; s.events = []; localStorage.setItem(k, JSON.stringify(s));
      location.hash = '#/events';
    });
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const k = 'bsi_mock_v5', s = JSON.parse(localStorage.getItem(k) || '{}');
      s.events = window.__EV_SAVED__ || []; localStorage.setItem(k, JSON.stringify(s));
    });
    return;
  }
  /* The finder's two states. Driven, never waited for: a filter that has been applied is
     not an address, and the nothing-matches card is only reachable by typing. */
  const rs = /^resources:(filtered|empty)$/.exec(r);
  if (rs) {
    /* REPOINTED 4 September 2026. This drove `#/module/resources` and `#res-q`, and both
       were the wrong component. app.js:13817 forwards #/module/resources to #/resources
       (gates/routes.json:86 records it as "the old address forwards here"), and the finder
       that renders there is renderFinder() — whose search box is `#find-q`. `#res-q` belongs
       to renderResources() at app.js:26197, the renderer for a MODULE of type "resources",
       which is a different screen this gate never visits. So the nothing-matches state was
       never driven and reported itself as a finding on every run.
       The `filtered` half was worse: it clicked `#res-needs`/`#res-crits` behind `if (n)`
       guards, so it silently applied NO filter and said nothing at all — a check that cannot
       fail. It now clicks the finder's own rail and reports when it finds nothing to click. */
    await page.evaluate(() => { location.hash = '#/resources'; });
    await page.waitForSelector('#find-q', { timeout: 20000 }).catch(() => { /* reported below */ });
    await page.waitForTimeout(400);
    if (rs[1] === 'empty') {
      const typed = await page.evaluate(() => {
        const q2 = document.getElementById('find-q');
        if (!q2) return false;
        q2.value = 'zzqqnothingmatchesthis';
        q2.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      });
      /* And if it still is not there, that is a FINDING, not an exception: the gate walks the
         remaining thirteen routes and says out loud which state it could not reach. */
      if (!typed) find('P1', 'gate', 'the Resource Finder search box never rendered, so its nothing-matches state was not driven', '#find-q missing at #/resources');
    } else {
      /* NAMED BY ROLE, NOT BY VALUE. The old code hardcoded data-need="Support_Group" and
         data-crit="Confidental" — the second is a misspelling of Confidential, which is the
         clearest possible evidence that neither selector ever matched anything. Clicking the
         first topic chip that carries a non-empty data-need asks the same question of the
         screen without betting on which topics the seed happens to hold. */
      const clicked = await page.evaluate(() => {
        const chips = [...document.querySelectorAll('#find-needs [data-need]')]
          .filter(b => (b.getAttribute('data-need') || '').trim());
        if (!chips.length) return false;
        chips[0].click();
        return true;
      });
      if (!clicked) find('P1', 'gate', 'the Resource Finder topic rail had no chip to click, so its filtered state was not driven', 'no #find-needs [data-need] with a value at #/resources');
    }
    await page.waitForTimeout(600);
    return;
  }
  const q = /^quiz:(.+)$/.exec(r);
  /* Progress to STDERR, so a killed run and a clean run can be told apart. This gate prints
     its findings only at the end; when the route list grew it ran past every timeout it was
     given and produced an empty log, which reads exactly like "0 findings". Findings still
     go to stdout and nothing downstream changes — but you can now see where it is. */
  const t0 = Date.now();
  process.stderr.write('  → ' + r + ' ');
  /* RECYCLE THE TAB. This gate walks its whole ROUTES list nine times — 37 routes is over
     330 navigations in one page context, on a 7.2 MB document that inlines every image. It
     was crashing the tab outright ("Target crashed") somewhere past the 231st, and because
     findings print only at the end, the crash produced an EMPTY LOG — indistinguishable from
     "0 findings". Two runs were read as clean before the progress line above showed the
     truth. A reload keeps the session (it is restored from localStorage) and hands the tab
     back its memory. */
  if (++NAV_COUNT % 60 === 0) {
    /* A RELOAD IS NOT ENOUGH — it reuses the same renderer process, and the tab still died,
       just later (231 navigations, then 357). A fresh context gets a fresh renderer, which
       is what actually returns the memory. Errors collected so far are carried across so the
       pageerror tally stays whole. */
    const carried = errs.slice();
    try { await ctx.close(); } catch (e) {}
    ({ ctx, page, errs } = await session('robinalva@wisc.edu', '654321'));
    errs.push(...carried);
    process.stderr.write('[context recycled] ');
  }
  const want = q ? '#/module/compliance/' + q[1] : r;
  await page.evaluate(x => { location.hash = x; }, want);
  /* WAITED FOR, NOT SLEPT THROUGH. This was `waitForTimeout(q ? 900 : 1200)` - a flat sleep on
     every navigation. This gate's own header says it walks its route list nine times, "over 330
     navigations in one page context", so the flat 1.2 s was around 400 s of pure sleep in a
     1,130 s gate: roughly a third of the longest check in the harness, spent waiting for
     something that had already happened.

     The condition is the two things the flat sleep was standing in for: the router has actually
     applied the address, and the view it repaints has something in it. Both are properties of
     the page, so a fast machine stops waiting immediately and a slow one waits as long as it
     needs - which a flat sleep gets wrong in both directions at once.

     IT DOES NOT THROW, AND THAT IS DELIBERATE. A route whose view legitimately renders nothing
     would time out here; this gate prints its findings only at the end, so an exception during
     the walk produces an EMPTY LOG, which reads exactly like "0 findings" - the failure this
     file already carries two comments about, from a crash at navigation 231 and again at 357.
     So the wait is bounded, the failure is swallowed, and the run continues; the per-navigation
     timing on stderr below is what shows a route that took the full eight seconds.

     The 120 ms after it is one settle frame, bounded and named. It is the only sleep left on
     this path and it is here because the router paints in a microtask after the hash lands. */
  await page.waitForFunction(
    x => location.hash === x && !!document.querySelector('#view') && document.querySelector('#view').children.length > 0,
    want, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(120);
  process.stderr.write('(' + (Date.now() - t0) + 'ms)\n');
  if (!q) return;
  await page.evaluate(async () => {
    const n = document.querySelectorAll('#view .step-dot').length;
    for (let i = 0; i < n; i++) {
      document.querySelectorAll('#view .step-dot')[i].click();
      await new Promise(r2 => setTimeout(r2, 140));
      if (document.querySelector('#view [data-quizbox]')) return;
    }
  });
  await page.waitForTimeout(500);
};

/* ---------- WCAG 2.2 additions, which no automated tool covers ---------- */

/* 3.3.8 Accessible Authentication — paste and autofill must work */
{
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.goto(FILE);
  await p2.waitForSelector('#in-pass');
  const auth = await p2.evaluate(() => {
    const u = document.getElementById('in-user'), pw = document.getElementById('in-pass');
    const blocked = el => {
      if (!el) return 'missing';
      const on = ['onpaste', 'oncopy', 'ondrop'].filter(k => el.getAttribute(k));
      return on.length ? on.join(',') : '';
    };
    return {
      userAuto: u && u.getAttribute('autocomplete'),
      passAuto: pw && pw.getAttribute('autocomplete'),
      pasteBlocked: blocked(u) + blocked(pw),
      captcha: /captcha|prove you are human|type the characters/i.test(document.body.innerText)
    };
  });
  if (auth.userAuto !== 'username') find('P1', '3.3.8', 'the username field is not marked autocomplete="username"', auth.userAuto);
  if (!/password/.test(auth.passAuto || '')) find('P1', '3.3.8', 'the password field is not marked for a password manager', auth.passAuto);
  if (auth.pasteBlocked) find('P0', '3.3.8', 'paste is blocked on a sign-in field', auth.pasteBlocked);
  if (auth.captcha) find('P1', '3.3.8', 'a cognitive-function test appears in sign-in', '');
  await c2.close();
}


/* ONE WALK, NOT NINE. =========================================================
   MEASURED 25 August 2026: this gate made 577 navigations and took 1,165 s, 63% of the whole
   audit pass. Its own header already said it - "this gate walks its whole ROUTES list nine
   times" - and that was the cost: nine separate loops, each re-navigating all 31 routes to ask
   one WCAG question about each.

   Every one of those eight 1280px loops is READ-ONLY. Each did `await go(r)` and then a single
   page.evaluate() that only reads the rendered page. So one visit per route can answer all
   eight, and the walk below does exactly that: navigate once, run the eight reads, keep the
   answers.

   THE NINTH LOOP IS NOT HERE, AND THAT IS THE POINT. It measures reflow at 320px and the
   viewport is changed just before it runs. Folding it in would have measured reflow at 1280px
   and reported it clean - a silent coverage loss in the accessibility gate, which is precisely
   the failure class this harness exists to catch. It keeps its own walk.

   NOTHING BELOW THIS BLOCK MOVED. Every check keeps its own comments, its own locals and its
   own find() calls exactly where they were; each now reads its answer out of this walk instead
   of navigating for itself. The proof that it is the same gate is that the finding set is
   unchanged and the ROUTE COUNT is unchanged - equal findings alone could not tell "walked
   faster" from "walked fewer routes". */
const PAGE_DATA = [];
for (const r of ROUTES) {
  await go(r);
  PAGE_DATA.push({
    r,
    k0: await page.evaluate(() => document.querySelectorAll('[draggable="true"]').length),
    k1: await page.evaluate(() => {
      /* Report a Bug is a button from 7 October 2026 (REPORTS-7OCT): still a help mechanism, so still in the order. */
      const links = Array.from(document.querySelectorAll('.site-footer a, .site-footer .foot-btn'));
      return links.map(a => a.textContent.trim()).join('>');
    }),
    k2: await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#view a,#view button,.site-nav a,.sub-inner a').forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.height === 0 || b.width === 0) return;
      if (b.height >= 24 && b.width >= 24) return;
      /* inline exception: inside a sentence */
      const p = el.parentElement;
      const inline = p && /^(P|LI|SPAN|TD|H1|H2|H3|H4)$/.test(p.tagName) && p.innerText.trim().length > el.innerText.trim().length + 12;
      if (inline) return;
      out.push((el.innerText || el.getAttribute('aria-label') || '?').trim().slice(0, 22) + '@' + Math.round(b.width) + 'x' + Math.round(b.height));
    });
    return out;
  }),
    k3: await page.evaluate(() => {
    const out = [];
    const boxes = el => {
      const kids = Array.from(el.children).filter(k => {
        const b = k.getBoundingClientRect();
        const cs = getComputedStyle(k);
        return b.width > 2 && b.height > 2 && cs.position !== 'absolute' && cs.position !== 'fixed' &&
               cs.float === 'none' && (k.innerText || '').trim().length > 0;
      });
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const A = kids[i].getBoundingClientRect(), B = kids[j].getBoundingClientRect();
        /* 2px of tolerance: a border or a rounded corner can share an edge */
        if (A.top < B.bottom - 2 && B.top < A.bottom - 2 && A.left < B.right - 2 && B.left < A.right - 2) {
          out.push((el.className || el.tagName) + ' :: ' + (kids[i].className || kids[i].tagName) +
                   ' over ' + (kids[j].className || kids[j].tagName));
        }
      }
    };
    document.querySelectorAll('#view .card, #view .contact-card, #view .person, #view .tile, #view .item-row, #view .qz')
      .forEach(boxes);
    return out;
  }),
    k4: await page.evaluate(() => ({ h1: document.querySelectorAll('#view h1').length, t: document.title })),
    k5: await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#view button,#view a').forEach(el => {
      if (el.getBoundingClientRect().height === 0) return;
      const txt = (el.innerText || el.textContent || '').trim();
      const lab = el.getAttribute('aria-label') || el.getAttribute('title');
      if (!txt && !lab && el.querySelector('svg')) out.push(el.className || el.tagName);
    });
    return out;
  }),
    k6: await page.evaluate(() => ({
    h: document.documentElement.scrollHeight,
    /* `#dir-q` was named literally, so the next search box built — #res-q, #rsx-q — counted
       for nothing and its page was measured against the prose cap. A list of known-good names
       fails in exactly one direction: it calls a new instance of a solved problem a defect.
       `.search-row` is the wrapper this build puts around every search field, so the rule is
       now structural. Same correction parity.mjs needed for its wrapper list. */
    nav: !!document.querySelector('#view .jump-list, #view .filter-row, #view .search-row input, #view .seg, #view .steps-rail') ||
         document.querySelectorAll('#view .area-card, #view .tile').length >= 4
  })),
    k7: await page.evaluate(() => {
    const out = { contrast: [], noAlt: [], dup: [] };
    const lum = c => {
      const s = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      return .2126 * s[0] + .7152 * s[1] + .0722 * s[2];
    };
    const bgOf = el => {
      let n = el;
      while (n && n !== document.documentElement) {
        const b = getComputedStyle(n).backgroundColor;
        if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b;
        n = n.parentElement;
      }
      return 'rgb(255,255,255)';
    };
    document.querySelectorAll('#view *').forEach(el => {
      if (!el.firstChild || el.firstChild.nodeType !== 3 || !el.firstChild.textContent.trim()) return;
      const r2 = el.getBoundingClientRect();
      if (r2.width < 2 || r2.height < 2) return;
      const cs = getComputedStyle(el);
      const l1 = lum(cs.color), l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
      const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
      const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
      if (ratio < need) out.contrast.push(el.tagName + ' ' + ratio.toFixed(2) + '<' + need + ' "' + el.firstChild.textContent.trim().slice(0, 22) + '"');
    });
    document.querySelectorAll('#view img').forEach(i => { if (!i.hasAttribute('alt')) out.noAlt.push(i.src.slice(0, 24)); });
    const ids = {};
    document.querySelectorAll('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
    Object.keys(ids).forEach(k => { if (ids[k] > 1) out.dup.push(k); });
    return out;
  }),
  });
}

/* 2.5.7 Dragging Movements — every drag needs a single-pointer alternative */
{
  let drag = 0;
  for (const d of PAGE_DATA) {
        const r = d.r;
        drag += d.k0;
   
      }
  if (drag) find('P1', '2.5.7', 'a drag interaction has no stated single-pointer alternative', 'n=' + drag);
}

/* 3.2.6 Consistent Help — help must sit in the same place on every page */
{
  const pos = {};
  for (const d of PAGE_DATA) {
        const r = d.r;
        pos[r] = d.k1;
  
    
      }
  const shapes = new Set(Object.values(pos));
  if (shapes.size > 1) find('P1', '3.2.6', 'the help block is not in the same order on every page', Array.from(shapes).join(' || '));
}

/* 2.4.11 Focus Not Obscured — tab the page, nothing fully hidden behind sticky chrome */
for (const r of ['#/home', '#/module/compliance/payroll', '#/admin/training']) {
  await go(r);
  const hidden = await page.evaluate(() => {
    const bad = [];
    const els = Array.from(document.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'))
      .filter(e => e.getBoundingClientRect().height > 0);
    for (const el of els.slice(0, 90)) {
      el.focus();
      el.scrollIntoView({ block: 'center' });   /* what a browser does on tab */
      const b = el.getBoundingClientRect();
      if (b.height === 0 || b.width === 0) continue;
      if (b.bottom < 0 || b.top > innerHeight) continue;
      /* Contents of a closed <details> have a box but do not paint, and are hidden from
         sight and from assistive tech alike. That is correct behaviour, not an obscured
         focus. Rounded corners also miss on an exact corner hit, so test inside the box. */
      const fold = el.closest('details');
      if (fold && !fold.open) continue;
      const ix = Math.min(10, b.width / 3), iy = Math.min(10, b.height / 3);
      const pts = [[b.left + b.width / 2, b.top + b.height / 2], [b.left + ix, b.top + iy], [b.right - ix, b.bottom - iy]];
      const seen = pts.some(([x, y]) => {
        const t = document.elementFromPoint(x, y);
        return t && (t === el || el.contains(t) || t.contains(el));
      });
      if (!seen) bad.push((el.innerText || el.id || el.tagName).slice(0, 24));
    }
    return bad;
  });
  hidden.slice(0, 2).forEach(x => find('P1', '2.4.11', 'focused control is fully covered on ' + r, x));
}

/* 2.5.8 Target Size — 24x24, with the spacing exception */
for (const d of PAGE_DATA) {
      const r = d.r;
      const small = d.k2;

  small.slice(0, 3).forEach(x => find('P2', '2.5.8', 'target under 24px on ' + r, x));

    }

/* Navigation must not hide a destination. A row that scrolls sideways with its scrollbar
   suppressed looks like the whole list; the primary nav must not do it at all, and a
   secondary row that does must say so at the live edge. Checked at three widths because
   the failure only appears where the labels stop fitting. */
for (const w of [1280, 768, 390]) {
  await page.setViewportSize({ width: w, height: 844 });
  for (const r of ['#/home', '#/admin', '#/module/compliance']) {
    await go(r);
    const nav = await page.evaluate(() => {
      const vw = window.innerWidth;
      const top = document.querySelector('.site-nav');
      const sub = document.getElementById('sub-inner');
      const off = el => !el ? [] : Array.from(el.querySelectorAll('a')).filter(a => {
        const b = a.getBoundingClientRect();
        return b.width > 0 && (b.right > vw + 1 || b.left < -1);
      }).map(a => a.innerText.trim().slice(0, 18));
      const bar = document.getElementById('sub-nav');
      const clipped = sub ? sub.scrollWidth - sub.clientWidth > 2 : false;
      const arrow = document.querySelector('.sub-r');
      return {
        topHidden: off(top),
        subClipped: clipped,
        /* the affordance: a fade class and a visible control, not a hidden scrollbar */
        subSays: !clipped || (bar.classList.contains('more-r') && !!arrow && !arrow.hidden)
      };
    });
    if (nav.topHidden.length) find('P0', 'nav', 'a top-level destination is off-screen at ' + w + 'px on ' + r, nav.topHidden.join(', '));
    if (!nav.subSays) find('P1', 'nav', 'the section row clips with no affordance at ' + w + 'px on ' + r, '');
    /* and the affordance has to be in the bar: an absolutely-positioned control escapes to
       the nearest positioned ancestor, which once put this arrow inside the hero photo */
    const stray = await page.evaluate(() => {
      const bar = document.getElementById('sub-nav');
      if (!bar || bar.classList.contains('hide')) return null;
      const bb = bar.getBoundingClientRect();
      return Array.from(bar.querySelectorAll('.sub-arrow')).filter(a => !a.hidden).map(a => {
        const r2 = a.getBoundingClientRect();
        return (r2.top < bb.top - 1 || r2.bottom > bb.bottom + 1) ? Math.round(r2.top) + 'vs' + Math.round(bb.top) : null;
      }).filter(Boolean);
    });
    if (stray && stray.length) find('P1', 'nav', 'a section-row control renders outside its bar at ' + w + 'px on ' + r, stray.join(', '));
  }
}
await page.setViewportSize({ width: 1280, height: 900 });

/* No two siblings may overlap.
   Twice now a more specific rule has quietly beaten a layout rule — .contact-card a (0,1,1)
   over .contact-who (0,1,0), and earlier a disabled-button colour — and both times the
   symptom was elements drawn on top of each other. Specificity is not readable from the DOM,
   but the symptom is. Text nodes only: decorative absolute layers overlap by design. */
for (const d of PAGE_DATA) {
      const r = d.r;
      const clash = d.k3;

  clash.slice(0, 2).forEach(x => find('P1', 'layout', 'two siblings are drawn on top of each other on ' + r, x));

    }

/* ---------- Nielsen's heuristics, checkable parts ---------- */

/* H1 Visibility of system status + menu-design "indicate current location" */
for (const r of ['#/home', '#/module/training', '#/module/people', '#/admin']) {
  await go(r);
  const cur = await page.evaluate(() => document.querySelectorAll('.site-nav a[aria-current="page"]').length);
  if (!cur) find('P1', 'H1', 'no current-location marker in the top nav on ' + r, '');
}

/* H4 Consistency: one h1 per route, and the title says where you are */
for (const d of PAGE_DATA) {
      const r = d.r;
      const s = d.k4;

  if (s.h1 !== 1) find('P2', 'H4', 'route does not have exactly one h1: ' + r, 'n=' + s.h1);
  if (!/·/.test(s.t)) find('P2', '2.4.2', 'document title does not name the page on ' + r, s.t);

    }

/* App mistake #5: no icon-only control without a name */
for (const d of PAGE_DATA) {
      const r = d.r;
      const bare = d.k5;

  bare.slice(0, 2).forEach(x => find('P1', 'App#5', 'icon-only control with no name on ' + r, x));

    }

/* App mistake #8: no machine identifiers shown to a person */
for (const r of ['#/module/people', '#/admin/people', '#/admin/training']) {
  await go(r);
  const junk = await page.evaluate(() => {
    const t = document.getElementById('view').innerText;
    const m = t.match(/\b[a-f0-9]{16,}\b|\b[A-Za-z]\d{9,}\b/g);
    return m ? m.slice(0, 2) : [];
  });
  junk.forEach(x => find('P2', 'App#8', 'a machine identifier is shown to a person on ' + r, x));
}

/* App mistake #10: destructive action must not sit against a confirm */
for (const r of ['#/admin/people', '#/admin/training', '#/admin/announce']) {
  await go(r);
  const near = await page.evaluate(() => {
    const vis = b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const kill = Array.from(document.querySelectorAll('#view button')).filter(b => vis(b) && /remove|delete|pause|hide|discard/i.test(b.innerText));
    const safe = Array.from(document.querySelectorAll('#view button')).filter(b => vis(b) && /save|post|add|apply|import/i.test(b.innerText));
    const out = [];
    kill.forEach(k => safe.forEach(s => {
      const a = k.getBoundingClientRect(), b = s.getBoundingClientRect();
      if (Math.abs(a.top - b.top) < 6 && Math.abs(a.left - b.right) < 14) out.push(k.innerText + '|' + s.innerText);
    }));
    return out;
  });
  near.slice(0, 2).forEach(x => find('P1', 'App#10', 'destructive control sits against a confirm on ' + r, x));
}

/* NN/g menu-design: no junk-drawer labels in the nav */
{
  await go('#/home');
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll('.site-nav a')).map(a => a.innerText.trim()));
  labels.filter(l => /^(more|other|misc|resources|tools|stuff|info)$/i.test(l))
    .forEach(l => find('P2', 'App#9', 'junk-drawer nav label', l));
}

/* Breadcrumb rules: present where deep, current page not a link */
for (const r of ['#/module/compliance/payroll', '#/admin/people', '#/module/jobaids']) {
  await go(r);
  const crumb = await page.evaluate(() => {
    const c = document.querySelector('#view .crumb');
    return c ? { text: c.innerText.trim(), href: c.getAttribute('href') } : null;
  });
  if (!crumb) find('P2', 'NN/g', 'no breadcrumb on a page three levels deep: ' + r, '');
  else if (!crumb.href) find('P2', 'NN/g', 'breadcrumb is not a link on ' + r, crumb.text);
  else if (/^back$/i.test(crumb.text)) find('P1', 'NN/g', 'back control has no information scent on ' + r, crumb.text);
}

/* NN/g scrolling-and-attention: nothing critical past the third screenful */
for (const d of PAGE_DATA) {
      const r = d.r;
      const pg = d.k6;

  const cap = pg.nav ? 900 * 7 : 900 * 3;
  if (pg.h > cap)
    find('P2', 'NN/g', 'page runs long with no way through on ' + r, pg.h + 'px, cap ' + cap + (pg.nav ? ' (has a filter or jump list)' : ' (prose)'));

    }

/* Forms: labels, no placeholder-as-label, no Reset */
for (const r of ['#/admin/add', '#/admin/announce', '#/admin/import', '#/module/shoutouts', '#/account']) {
  await go(r);
  const f = await page.evaluate(() => {
    const out = { unlabelled: [], phOnly: [], reset: 0 };
    document.querySelectorAll('#view input,#view select,#view textarea').forEach(el => {
      if (el.type === 'hidden' || el.className.indexOf('sr-only') > -1) return;
      const lab = el.id && document.querySelector('label[for="' + el.id + '"]');
      const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
      const wrapped = el.closest('label');
      if (!lab && !aria && !wrapped) out.unlabelled.push(el.id || el.name || el.type);
      else if (!lab && !wrapped && el.getAttribute('placeholder') && !aria) out.phOnly.push(el.id);
    });
    out.reset = document.querySelectorAll('#view button[type="reset"]').length;
    return out;
  });
  f.unlabelled.slice(0, 2).forEach(x => find('P1', '3.3.2', 'form control with no label on ' + r, x));
  f.phOnly.slice(0, 2).forEach(x => find('P2', 'NN/g', 'placeholder used as the only label on ' + r, x));
  if (f.reset) find('P2', 'NN/g', 'a Reset button exists on ' + r, '');
}

/* Status must never be carried by colour alone (1.4.1) */
for (const r of ['#/admin/people', '#/admin/person', '#/module/training']) {
  await go(r);
  const bare = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#view .state,#view .req-state,#view .tier-pill').forEach(el => {
      if (!el.innerText.trim()) out.push(el.className);
    });
    return out;
  });
  bare.slice(0, 2).forEach(x => find('P1', '1.4.1', 'a state is carried by colour with no word on ' + r, x));
}

/* EVENT TYPE COLOUR — the second granted carve-out, asserted rather than trusted.
   intranet.css states the contract and this is the file that holds it, so the two moved in
   the same edit (Phase 7). The original first assertion existed because a selector that
   matches nothing reads exactly like a clean pass — this project has already shipped two
   checks that had never once executed. That instinct was right and the target moved: the
   channel itself was retired (decision 18, DS-001), so the coverage reports became noise and
   are now an assertion that it STAYS retired. See the note beside it. */
for (const r of ['#/events', '#/events/past', '#/events/weekly', '#/events/evseed1']) {
  await go(r);
  const ev = await page.evaluate(() => {
    const out = { toned: 0, silent: [], low: [], roleColours: [], roleToned: [], kinds: 0, tags: 0 };
    const lum = c => {
      const s = (c.match(/\d+(\.\d+)?/g) || ['0', '0', '0']).slice(0, 3).map(Number)
        .map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      return .2126 * s[0] + .7152 * s[1] + .0722 * s[2];
    };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    /* Walk up for the first background that actually paints. A transparent parent is not
       the backdrop; the thing behind it is. */
    const bgOf = el => {
      let n = el;
      while (n && n !== document.documentElement) {
        const c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'transparent' && !/rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(c)) return c;
        n = n.parentElement;
      }
      return 'rgb(255, 255, 255)';
    };
    out.kinds = document.querySelectorAll('#view .ev-kind').length;
    out.tags  = document.querySelectorAll('#view .ev-tag').length;
    document.querySelectorAll('#view .ev-kind').forEach(k => {
      const tone = [...k.classList].find(c => c.indexOf('ev-t-') === 0);
      if (!tone) return;
      out.toned++;
      const t = k.querySelector('.ev-kind-t');
      if (!t || !(t.innerText || '').trim()) { out.silent.push(tone); return; }
      const cr = ratio(getComputedStyle(t).color, bgOf(t));
      if (cr < 4.5) out.low.push(tone + ' ' + cr.toFixed(2) + ':1');
    });
    /* THE RULE IS "a Role never carries an EVENT-TYPE colour", and the first version of this
       check tested a proxy for it — that every Role on the page renders in one colour. That
       fired immediately, and correctly, on two colours: brand red on a live card and muted on
       a full one. The second of those is the STATE channel doing its job (full and past go
       greyscale), so the proxy forbade something the contract allows. It now measures the
       thing the contract actually names: no Role may render in any --evT-* value. The proxy
       did find a real defect on its way out — Roles were brand red, a second coloured
       taxonomy beside the type — and that is fixed in the stylesheet, not here. */
    const toneVals = ['aubergine', 'teal', 'brick', 'bronze', 'mulberry', 'ink']
      .map(n => getComputedStyle(document.documentElement).getPropertyValue('--evT-' + n).trim().toLowerCase())
      .filter(Boolean);
    const hexOf = c => {
      const m = (c.match(/\d+/g) || []).slice(0, 3).map(Number);
      return m.length === 3 ? '#' + m.map(v => v.toString(16).padStart(2, '0')).join('') : '';
    };
    out.toneVals = toneVals;
    document.querySelectorAll('#view .ev-tag').forEach(t => {
      if ([...t.classList].some(c => c.indexOf('ev-t-') === 0)) out.roleToned.push(t.textContent.trim());
      const st = getComputedStyle(t);
      [st.color, st.borderTopColor, st.backgroundColor].forEach(c => {
        const h = hexOf(c);
        if (h && toneVals.indexOf(h) !== -1 && out.roleColours.indexOf(h) === -1) out.roleColours.push(h);
      });
    });
    return out;
  });
  ev.silent.slice(0, 2).forEach(x => find('P0', '1.4.1', 'an event type is colour with no words on ' + r, x));
  ev.low.slice(0, 2).forEach(x => find('P0', '1.4.3', 'an event type colour is under 4.5:1 on its own backdrop on ' + r, x));
  ev.roleToned.slice(0, 2).forEach(x => find('P0', 'contract', 'a Role carries an event-type colour class on ' + r, x + ' — Roles are never coloured; one channel, one meaning'));
  ev.roleColours.slice(0, 2).forEach(x => find('P0', 'contract', 'a Role renders in an event-type colour on ' + r,
    x + ' — that value belongs to the type channel; Roles carry their meaning in words'));
  /* THE CHANNEL IS RETIRED, AND THIS IS WHAT NOW GUARDS IT. Until 4 September 2026 the two
     branches above reported "this check did not run" on every route, four findings a run,
     because nothing they read exists any more: `.ev-kind` and `.ev-tag` are rendered nowhere
     in repo/, and the six --evT-* tokens were deleted by e627c9d on 12 August 2026 along with
     the .ev-t-* mappings that referenced them. Decision 18 moved the card to OWNERSHIP colour
     and DS-001 (app.js:21711) ratified the token removal, so absence is the correct state and
     reporting it as a gap trained the reader to skip four P1s.
     What the contract was actually for — "one channel, one meaning" — is still worth holding,
     so the check is inverted rather than deleted: absence is silent, and a RETURN is the
     finding. If a second colour taxonomy comes back on the card, this says so on the run it
     comes back, which is the only moment anyone can act on it cheaply. */
  if (ev.kinds || ev.tags || (ev.toneVals && ev.toneVals.length)) {
    find('P1', 'contract', 'the retired event-type colour channel is back on ' + r,
      [ev.kinds ? ev.kinds + ' .ev-kind' : '', ev.tags ? ev.tags + ' .ev-tag' : '',
       (ev.toneVals || []).length ? (ev.toneVals.length + ' --evT-* tokens') : '']
        .filter(Boolean).join(', ') + ' — decision 18 gave the card ownership colour; re-check before allowing a second taxonomy');
  }
}

/* Contrast, alt text, duplicate ids */
for (const d of PAGE_DATA) {
      const r = d.r;
      const a = d.k7;

  a.contrast.slice(0, 2).forEach(x => find('P1', '1.4.3', 'contrast below AA on ' + r, x));
  a.noAlt.slice(0, 2).forEach(x => find('P1', '1.1.1', 'image with no alt on ' + r, x));
  a.dup.slice(0, 2).forEach(x => find('P1', '4.1.1', 'duplicate id on ' + r, x));

    }

/* Reflow at 320px */
await page.setViewportSize({ width: 320, height: 720 });
for (const r of ROUTES) {
  await go(r);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 2) find('P1', '1.4.10', 'sideways scrolling at 320px on ' + r, over + 'px');
}
await page.setViewportSize({ width: 1280, height: 900 });

/* Reduced motion */
{
  const c3 = await browser.newContext({ reducedMotion: 'reduce' });
  const p3 = await c3.newPage();
  await p3.goto(FILE);
  await p3.waitForTimeout(700);
  const still = await p3.evaluate(() => {
    const bad = [];
    document.querySelectorAll('*').forEach(el => {
      const cs = getComputedStyle(el);
      const d = parseFloat(cs.transitionDuration) + parseFloat(cs.animationDuration);
      if (d > 0.001) bad.push(el.tagName + ':' + cs.transitionDuration);
    });
    return bad.slice(0, 3);
  });
  still.forEach(x => find('P2', '2.3.3', 'motion still runs under prefers-reduced-motion', x));
  await c3.close();
}

/* Scope: a director must not see beyond their directorate */
await ctx.close();
{
  const d = await session('quinnelli@wisc.edu', '123456');
  await d.page.evaluate(() => location.hash = '#/admin/people');
  await d.page.waitForTimeout(1800);
  const leak = await d.page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('#admin-box tbody tr')).map(r => r.innerText);
    return rows.filter(r => !/Wellness/.test(r)).length;
  });
  if (leak) find('P0', 'scope', 'a director sees people outside their directorate', 'n=' + leak);
  await d.page.evaluate(() => location.hash = '#/admin/permissions');
  await d.page.waitForTimeout(1200);
  if (await d.page.locator('#view .perm-row').count()) find('P0', 'scope', 'a director reached the permissions pane', '');
  await d.ctx.close();
}

if (errs.length) find('P1', 'errors', 'uncaught page errors', errs.slice(0, 2).join(' | '));
await browser.close();

const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
console.log(F.length ? F.map(f => `${f.sev} [${f.sc}] ${f.what}${f.detail ? '  — ' + f.detail : ''}`).join('\n') : 'no findings');
console.log(`\n${F.length} findings (${F.filter(f => f.sev === 'P0').length} P0, ${F.filter(f => f.sev === 'P1').length} P1, ${F.filter(f => f.sev === 'P2').length} P2)`);
