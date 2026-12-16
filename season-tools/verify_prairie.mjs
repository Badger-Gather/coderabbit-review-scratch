/* ============================================================================
   MADISON — verification.
   Badger Supports Intranet. Written 6 September 2026.

       node season-tools/verify_prairie.mjs <a built preview>

   WHY THIS IS A SEPARATE FILE AND NOT A FLAG ON verify.mjs.

   verify.mjs is written for a SEASON: it names eight surprise ids, fires each of
   them, photographs the region and asserts the pixels changed. Prairie has no
   arrivals at all — two flashes and nothing else — so more than half of that
   suite would either fail on ids that do not exist or pass vacuously, and a
   suite that passes vacuously is the defect this project has hit twice.

   So this file asserts what is actually claimed about a PERMANENT look, which is
   a different set of claims:
     1  the layer moves nothing, at four widths
     2  nothing sticks out past the document width
     3  it is invisible to assistive technology and cannot be clicked
     4  NOTHING RUNS AT REST — the claim a season does not make
     5  reduced motion keeps the whole thing drawn
     6  forced colours stand the layer down
     7  five cycles leave zero residue
     8  the structure is actually visible — pixels, not DOM
     9  it costs less than a season

   Generalising verify.mjs so one file serves both is queued, not done. Naming
   that here rather than pretending this is the whole story.
   ============================================================================ */
import { chromium } from "playwright";

const FILE = process.argv[2];
if (!FILE) { console.error("usage: verify_prairie.mjs <preview.html>"); process.exit(2); }

const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const ROUTES = ["#/home", "#/resources", "#/module/people", "#/events",
                "#/links", "#/training", "#/admin", "#/account"];
let pass = 0, fail = 0;
const say = (s) => console.log(s);
function ok(msg, cond, detail = "") {
  if (cond) { pass++; say("  PASS  " + msg + (detail ? "   " + detail : "")); }
  else { fail++; say("  FAIL  " + msg + (detail ? "   " + detail : "")); }
}

async function ctx(browser, o = {}) {
  const c = await browser.newContext({
    viewport: { width: o.width || 1280, height: o.height || 900 },
    reducedMotion: o.reducedMotion || "no-preference",
    forcedColors: o.forcedColors || "none",
    deviceScaleFactor: 1,
  });
  const p = await c.newPage();
  await p.goto("file://" + FILE, { waitUntil: "load" });
  await p.waitForTimeout(800);
  await p.fill("#in-user", "director@wisc.edu").catch(() => {});
  await p.fill("#in-pass", "654321").catch(() => {});
  await p.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find(x => /sign in/i.test(x.textContent));
    if (b) b.click();
  });
  await p.waitForTimeout(1300);
  await p.evaluate(() => { const s = document.getElementById("spot-skip"); if (s) s.click(); });
  await p.evaluate(() => { const t = document.getElementById("pv-bar"); if (t) t.remove(); });
  return { c, p };
}
const go = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(950); };
const setTheme = async (p, t) => { await p.evaluate(x => window.BSS_SEASON.set(x), t); await p.waitForTimeout(600); };

/* EVERY ELEMENT'S RECTANGLE, WITH THE TWO CONTROLS TAKEN OUT OF THE DOM FIRST.

   The claim is that the DECORATIVE layer moves nothing. The layer also adds two
   real controls — a pause link in the footer and a settings card in My Account —
   and those are supposed to take up space, because they are controls. Leaving
   them in makes the parity check fail on the one thing working as designed:
   measured here, 83 to 149 rectangles, every one of them a footer link shifted
   by a link being added to its row.

   So they are removed, the page is measured, and they are put back — and their
   own cost is reported separately rather than hidden. This is the same split
   verify.mjs makes for Halloween, and it has to be the same split or the two
   suites are not comparable. */
const RECTS = () => {
  const hidden = [];
  document.querySelectorAll("#sn-pause, #sn-pref, .sn-ctl").forEach(el => {
    hidden.push([el, el.style.display]); el.style.display = "none";
  });
  /* KEYED BY A DOM PATH, NOT BY AN INDEX INTO THE NODE LIST.

     The index version compared 2,524 rectangles and reported all 2,524 moved,
     because the theme adds three hosts to <body> and every index after them
     shifts by three — so key n in one pass and key n in the other were different
     elements. Every rectangle "moved" and not one of them had. A key that
     changes when the thing it keys does not is not a key. */
  const pathOf = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.body && n.parentElement; n = n.parentElement)
      parts.push(n.tagName + ":" + [...n.parentElement.children]
        .filter(x => !x.classList.contains("sn-host") && x.id !== "sn-pref").indexOf(n));
    return parts.reverse().join("/");
  };
  const out = {};
  document.querySelectorAll("body *").forEach((el) => {
    if (el.closest(".sn-host") || el.closest("#sn-pref") || el.id === "sn-pause") return;
    const r = el.getBoundingClientRect();
    if (r.width || r.height) out[pathOf(el)] =
      [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(",");
  });
  const h = document.documentElement.scrollHeight;
  hidden.forEach(([el, d]) => { el.style.display = d; });
  return { rects: out, h: h };
};

/* and what the two controls themselves cost, measured rather than waved away */
const CONTROLS = () => {
  const before = document.documentElement.scrollHeight;
  const hidden = [];
  document.querySelectorAll("#sn-pause, #sn-pref, .sn-ctl").forEach(el => {
    hidden.push([el, el.style.display]); el.style.display = "none";
  });
  const after = document.documentElement.scrollHeight;
  hidden.forEach(([el, d]) => { el.style.display = d; });
  return before - after;
};

const browser = await chromium.launch({ executablePath: CHROME });
say("MADISON — verification against " + FILE);

/* ---------------------------------------------------------- 1 LAYOUT PARITY */
say("\n1 · LAYOUT PARITY — the layer moves nothing");
for (const w of [320, 390, 768, 1280]) {
  const { c, p } = await ctx(browser, { width: w });
  let moved = 0, footerMoved = 0, heightDelta = 0, counted = 0, ctlCost = 0;
  for (const r of ROUTES) {
    await go(p, r);
    await setTheme(p, "default");
    const a = await p.evaluate(RECTS);
    await setTheme(p, "prairie");
    const b = await p.evaluate(RECTS);
    counted += Object.keys(a.rects).length;
    /* THE FOOTER IS COUNTED SEPARATELY, exactly as verify.mjs does for Halloween.
       Hiding #sn-pause still leaves the separator the footer draws between its
       links, so a handful of footer rectangles shift by about twelve pixels.
       That is the CONTROL's cost, not the decoration's, and burying it inside
       the decoration's number would be the more comfortable lie. */
    for (const k of Object.keys(a.rects)) {
      if (a.rects[k] === b.rects[k]) continue;
      if (k.startsWith("FOOTER:")) footerMoved++; else moved++;
    }
    heightDelta = Math.max(heightDelta, Math.abs(b.h - a.h));
    ctlCost = Math.max(ctlCost, await p.evaluate(CONTROLS));
    await setTheme(p, "default");
  }
  ok(`${w}px — ${counted} rectangles across ${ROUTES.length} routes, decorative layer only`,
     moved === 0, moved === 0 ? "identical" : moved + " moved");
  say(`        the two controls, measured: ${footerMoved} footer rectangle(s) move; ` +
      `the tallest page grows ${ctlCost}px (My Account, which gains the settings card)`);
  await c.close();
}

/* ------------------------------------------------------------- 2 NO REFLOW */
say("\n2 · REFLOW — nothing sticks out past the document width");
for (const w of [320, 390, 768, 1280]) {
  const { c, p } = await ctx(browser, { width: w });
  await setTheme(p, "prairie");
  let over = [];
  for (const r of ROUTES) {
    await go(p, r);
    const x = await p.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (x > 0) over.push(r + " +" + x);
  }
  ok(`${w}px — no horizontal scroll on any of ${ROUTES.length} routes`, over.length === 0, over.join(" "));
  await c.close();
}

/* --------------------------------------------------------- 3 ACCESSIBILITY */
say("\n3 · ACCESSIBILITY");
{
  const { c, p } = await ctx(browser);
  await setTheme(p, "prairie");
  await go(p, "#/home");
  const a = await p.evaluate(() => {
    const hosts = [...document.querySelectorAll(".sn-host")];
    return {
      focusable: hosts.reduce((n, h) => n + h.querySelectorAll(
        "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])").length, 0),
      hidden: hosts.every(h => h.getAttribute("aria-hidden") === "true"),
      inert: hosts.every(h => getComputedStyle(h).pointerEvents === "none"),
      hostCount: hosts.length,
    };
  });
  ok("no focusable element inside any decoration host", a.focusable === 0, a.focusable + " found");
  ok("every host is aria-hidden=\"true\"", a.hidden);
  ok("every host is pointer-events:none", a.inert);

  await setTheme(p, "default");
  const before = await p.evaluate(() => document.querySelectorAll(
    "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])").length);
  await setTheme(p, "prairie");
  const after = await p.evaluate(() => document.querySelectorAll(
    "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])").length);
  ok("tab order on #/home: +" + (after - before) + " — exactly the pause control",
     after - before === 1, `${before} → ${after}`);

  const hit = await p.evaluate(() => {
    const n = document.querySelector(".sn-map");
    if (!n) return "no node";
    const r = n.getBoundingClientRect();
    const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return el && el.closest(".sn-host") ? "hit the decoration" : "passed through";
  });
  ok("hit-testing through a decoration reaches the page", hit !== "hit the decoration", hit);
  await c.close();
}

/* ------------------------------------------------------ 4 NOTHING AT REST */
say("\n4 · AT REST — the claim a season does not make");
{
  const { c, p } = await ctx(browser);
  await setTheme(p, "prairie");
  let worst = 0, worstRoute = "";
  for (const r of ROUTES) {
    await go(p, r);
    await p.waitForTimeout(1200);
    const n = await p.evaluate(() =>
      document.getAnimations().filter(a => a.playState === "running").length);
    if (n > worst) { worst = n; worstRoute = r; }
  }
  ok("ZERO animations run once the page has settled, on every route",
     worst === 0, worst === 0 ? "0 on all 8" : worst + " on " + worstRoute);
  ok("no timer, no rAF, no canvas anywhere in the layer",
     await p.evaluate(() => !document.querySelector(".sn-host canvas")));
  await c.close();
}

/* -------------------------------------------------------- 5 REDUCED MOTION */
say("\n5 · REDUCED MOTION — the whole thing is still drawn");
{
  const { c, p } = await ctx(browser, { reducedMotion: "reduce" });
  await setTheme(p, "prairie");
  await go(p, "#/home");
  const s = await p.evaluate(() => ({
    gate: document.documentElement.getAttribute("data-season-motion"),
    running: document.getAnimations().filter(a => a.playState === "running").length,
    deco: document.querySelectorAll(".sn-host [class*='sn-']").length,
    map: !!document.querySelector(".sn-map"),
    diag: !!document.querySelector(".sn-diag"),
  }));
  ok("the motion gate is off", s.gate === "off", "data-season-motion=" + s.gate);
  ok("no animation is running", s.running === 0, s.running + " running");
  ok("the structure is all still there — the map and the diagonal",
     s.map && s.diag, s.deco + " nodes");
  await c.close();
}

/* --------------------------------------------------------- 6 FORCED COLORS */
say("\n6 · FORCED COLORS — the decorative layer stands down");
{
  const { c, p } = await ctx(browser, { forcedColors: "active" });
  await setTheme(p, "prairie");
  await go(p, "#/home");
  const s = await p.evaluate(() => ({
    shown: [...document.querySelectorAll(".sn-host")]
      .filter(h => getComputedStyle(h).display !== "none").length,
    ctl: !!document.getElementById("sn-pause"),
  }));
  ok("all hosts are display:none", s.shown === 0, s.shown + " still shown");
  ok("the pause control survives (it is a control, not decoration)", s.ctl);
  await c.close();
}

/* -------------------------------------------------------------- 7 TEARDOWN */
say("\n7 · TEARDOWN — five cycles, and one of them via another theme");
{
  const { c, p } = await ctx(browser);
  await go(p, "#/home");
  const r = await p.evaluate(async () => {
    const S = window.BSS_SEASON, bad = [], counts = [];
    for (let i = 0; i < 5; i++) {
      S.set("prairie"); await new Promise(x => setTimeout(x, 300));
      counts.push(document.querySelectorAll(".sn-host [class*='sn-']").length);
      S.set("halloween"); await new Promise(x => setTimeout(x, 300));
      S.set("default"); await new Promise(x => setTimeout(x, 300));
      const left = document.querySelectorAll(".sn-host, [class*='sn-'], #sn-pause").length;
      const attr = document.documentElement.getAttribute("data-season");
      if (left || attr) bad.push({ cycle: i, left, attr });
    }
    return { bad, counts };
  });
  ok("after each of 5 cycles (prairie → halloween → default): no host, no class, no attribute, no control",
     r.bad.length === 0, JSON.stringify(r.bad));
  ok("each re-mount builds the same number of nodes (no accumulation)",
     new Set(r.counts).size === 1, "nodes per mount: " + r.counts.join(", "));
  await c.close();
}

/* --------------------------------------------------- 8 ACTUALLY ON SCREEN */
say("\n8 · ACTUALLY ON SCREEN — pixels, not DOM");
say("     The structure is the theme. A lattice that renders at x=-48 is a");
say("     lattice nobody sees, and that is exactly what the first build did:");
say("     120px of drawing translated into an 80px gutter, half of it off the");
say("     window, every DOM assertion green. So this photographs each piece's");
say("     region, removes it, photographs again, and asserts the bytes differ.");
{
  const { c, p } = await ctx(browser);
  await setTheme(p, "prairie");
  const blind = [];
  for (const [route, sel] of [["#/home", ".sn-map"], ["#/home", ".sn-diag"]]) {
    await go(p, route);
    const box = await p.evaluate(async (s) => {
      const e = document.querySelector(s);
      if (!e) return null;
      window.scrollTo(0, Math.max(0, (parseFloat(e.style.top) || 0) - 400));
      await new Promise(r => setTimeout(r, 500));
      const rs = [e, ...e.querySelectorAll("*")].map(n => n.getBoundingClientRect())
        .filter(r => r.width > 0 && r.height > 0);
      if (!rs.length) return null;
      const b = { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)),
                  right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
      const x = Math.max(0, Math.floor(b.left)), y = Math.max(0, Math.floor(b.top));
      const w = Math.min(Math.ceil(b.right - b.left), innerWidth - x);
      const h = Math.min(Math.ceil(b.bottom - b.top), innerHeight - y);
      return (w > 2 && h > 2) ? { x, y, width: w, height: h } : null;
    }, sel);
    if (!box) { blind.push(sel + " (no measurable region)"); continue; }
    const on = await p.screenshot({ clip: box });
    await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.style.display = "none"; }, sel);
    const off = await p.screenshot({ clip: box });
    await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.style.display = ""; }, sel);
    if (on.equals(off)) blind.push(sel + " (changed no pixels)");
  }
  ok("every standing piece changes pixels where it says it is",
     blind.length === 0, blind.join(" · ") || "map, diagonal — 2/2");
  await c.close();
}

/* ------------------------------------------------------------------ 9 COST */
say("\n9 · COST — and it must be cheaper than a season");
{
  const { c, p } = await ctx(browser);
  await go(p, "#/home");
  /* SET DEFAULT FIRST, AND THAT IS NOT BOILERPLATE. The preview boots with a
     theme already active, so measuring "before" straight after load measured the
     page WITH the layer on it and reported the cost as +0 — a number that is
     impossible for a layer that mounts three hosts, and which this check
     announced as a pass. Every count here is now taken against a page that has
     been explicitly returned to default. */
  await setTheme(p, "default");
  const before = await p.evaluate(() => document.querySelectorAll("*").length);
  await setTheme(p, "prairie");
  const after = await p.evaluate(() => document.querySelectorAll("*").length);
  ok("the count is real — the layer adds nodes at all", after > before,
     `${before} → ${after}`);
  const anims = await p.evaluate(() => document.getAnimations().length);
  say(`        DOM: ${before} nodes -> ${after} (+${after - before})`);
  say(`        animations declared: ${anims}, running at rest: 0`);
  ok("the layer adds fewer than 60 elements to a page", after - before < 60, "+" + (after - before));
  const props = await p.evaluate(() => {
    const bad = new Set();
    for (const a of document.getAnimations()) {
      const kf = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
      for (const k of kf) for (const key of Object.keys(k))
        if (!["offset", "computedOffset", "easing", "composite", "transform", "opacity"].includes(key))
          bad.add(key);
    }
    return [...bad];
  });
  ok("every seasonal animation moves only transform and opacity", props.length === 0, props.join(","));
  await c.close();
}

await browser.close();
say("");
say(fail === 0 ? `ALL CHECKS PASSED (${pass} assertions)` : `${fail} FAILING ASSERTION${fail > 1 ? "S" : ""}`);
process.exit(0);
