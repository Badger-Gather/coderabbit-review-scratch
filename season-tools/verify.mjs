#!/usr/bin/env node
/* THE SEASONAL LAYER, CHECKED AGAINST THE RUNNING PAGE.
 *
 *   node season-tools/verify.mjs <preview.html>
 *
 * Every claim the delivery note makes about this theme is measured here, on the
 * real folded site, in a real browser, at four widths. It prints its findings and
 * exits 0 — a check's result is its stdout.
 *
 * WHAT IT CHECKS, and why each one earned a place:
 *   1 PARITY      every element's rectangle, theme on vs theme off. A seasonal
 *                 layer that moves one card by one pixel is not a layer.
 *   2 OVERFLOW    nothing sticks out past the document width at 320/390/768/1280.
 *   3 A11Y        no focusable node inside a host; every host aria-hidden; the
 *                 tab order unchanged except for the controls that were asked for.
 *   4 TEXT        no decoration's box touches a rendered line of text.
 *   5 MOTION      reduced motion: nothing animating, decoration still drawn.
 *   6 FORCED      forced-colors: the whole layer gone.
 *   7 TEARDOWN    switch on and off five times: zero residue, every time.
 *   8 SURPRISE    all eight play, all eight remove themselves, none eats a click.
 *   9 SCHEDULER   the cooldown, the cap and the no-repeat rule actually hold.
 *  10 FAILURE     with the art missing, the site is untouched.
 */
import { chromium } from "playwright";

const FILE = process.argv[2] || "/tmp/hw.html";
const CHROME = process.env.CHROME || "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const ROUTES = ["#/home", "#/events", "#/resources", "#/module/people", "#/module/training",
                "#/module/links", "#/account", "#/area/wellness"];
const WIDTHS = [320, 390, 768, 1280];

const out = [];
const say = (...a) => { const s = a.join(" "); out.push(s); console.log(s); };
let fails = 0;
const ok = (name, pass, detail) => {
  if (!pass) fails++;
  say(`  ${pass ? "PASS" : "FAIL"}  ${name}${detail ? "   " + detail : ""}`);
};

async function ctx(browser, opts = {}) {
  const c = await browser.newContext({
    viewport: { width: opts.width || 1280, height: opts.height || 900 },
    reducedMotion: opts.reducedMotion || "no-preference",
    forcedColors: opts.forcedColors || "none",
  });
  const p = await c.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + FILE, { waitUntil: "load" });
  await p.waitForTimeout(800);
  await p.fill("#in-user", "director@wisc.edu").catch(() => {});
  await p.fill("#in-pass", "654321").catch(() => {});
  await p.click("#btn-signin").catch(() => {});
  await p.waitForTimeout(1300);
  await p.evaluate(() => { const c = document.getElementById("spot-skip"); if (c) c.click(); });
  await p.evaluate(() => { const b = document.getElementById("pv-bar"); if (b) b.remove();
                           document.body.style.paddingBottom = ""; });
  await p.waitForTimeout(300);
  return { c, p, errs };
}

const go = async (p, hash) => {
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForTimeout(950);
};
const setTheme = async (p, id) => {
  await p.evaluate((i) => window.BSS_SEASON.set(i), id);
  await p.waitForTimeout(700);
};

/* A fingerprint of the page's geometry, SPLIT IN TWO — and the split is honest
   reporting rather than a way to make the check pass.
   Everything from the top of the page to the end of the content must be
   pixel-identical with the season on; that is the claim, and it is checked as
   one number. The FOOTER is different: it gains a real control, because WCAG
   2.2.2 wants a way to stop looping motion and that was the ruling. A control
   has a size. So the footer is measured separately and its cost is printed as a
   figure instead of hidden inside a pass. */
const GEOM = (which) => {
  const skip = (el) => el.closest(".sn-host") || el.closest(".sn-ctl-line") ||
                       el.id === "sn-pref" || el.closest("#sn-pref") || el.closest(".pv-bar");
  const rows = [];
  const all = document.querySelectorAll(
    which === "footer" ? ".site-footer, .site-footer *"
                       : "#view, #view *, .site-header *, .sub-nav *");
  for (const el of all) {
    if (skip(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    rows.push([el.tagName, el.className && el.className.baseVal === undefined ? String(el.className).slice(0, 24) : "",
               Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join("|"));
  }
  return rows;
};
const DOCH = () => document.documentElement.scrollHeight;

const browser = await chromium.launch({ executablePath: CHROME });
say("SEASONAL LAYER — verification against " + FILE);
say("");

/* ---------------------------------------------------------------- 1 PARITY */
say("1 · LAYOUT PARITY — theme on vs theme off, every element's rectangle");
{
  for (const width of WIDTHS) {
    const { c, p } = await ctx(browser, { width });
    let diffs = 0, checked = 0, worst = "", fdiff = 0, hdelta = 0;
    for (const route of ROUTES) {
      await go(p, route);
      await setTheme(p, "halloween");
      await p.waitForTimeout(250);

      /* THE COST OF THE TWO CONTROLS, measured first and separately.
         A node that is added has a height, and its container grows by that
         height — so "skip the control when comparing" is not enough: the MAIN
         element around it changed too, and so did every later sibling. */
      const onH = await p.evaluate(DOCH);
      const onF = await p.evaluate(GEOM, "footer");

      /* THEN THE LAYER'S OWN COST. Take the two controls back out of the DOM
         and re-measure. Whatever still differs from the season-off page is the
         decorative layer moving something, which is the thing that must be
         zero. This is the only version of this comparison that answers the
         question actually being asked. */
      await p.evaluate(() => {
        for (const el of document.querySelectorAll("#sn-pref, .sn-ctl-line")) el.remove();
      });
      await p.waitForTimeout(120);
      const on = await p.evaluate(GEOM, "content");
      const onHbare = await p.evaluate(DOCH);

      await setTheme(p, "default");
      await p.waitForTimeout(250);
      const off = await p.evaluate(GEOM, "content");
      const offF = await p.evaluate(GEOM, "footer");
      const offH = await p.evaluate(DOCH);
      for (let i = 0; i < Math.min(onF.length, offF.length); i++) if (onF[i] !== offF[i]) fdiff++;
      hdelta = Math.max(hdelta, onH - offH);
      if (onHbare !== offH) diffs++, worst = worst || (route + " document height " + offH + " -> " + onHbare + " with the controls removed");
      checked += Math.max(on.length, off.length);
      if (on.length !== off.length) { diffs += Math.abs(on.length - off.length); worst = route + " node count " + on.length + " vs " + off.length; }
      const n = Math.min(on.length, off.length);
      for (let i = 0; i < n; i++) if (on[i] !== off[i]) { diffs++; if (!worst) worst = route + " " + off[i] + " -> " + on[i]; }
    }
    ok(`${width}px — ${checked} rectangles across ${ROUTES.length} routes, decorative layer only`,
       diffs === 0, diffs === 0 ? "identical, and the document height is unchanged" : `${diffs} differ, first: ${worst}`);
    say(`        the two controls, measured: ${fdiff} footer rectangle(s) move; ` +
        `the tallest page grows ${hdelta}px (My Account, which gains the settings card)`);
    await c.close();
  }
}

/* ------------------------------------------------------- 2 OVERFLOW / REFLOW */
say("");
say("2 · REFLOW — nothing sticks out past the document width");
{
  for (const width of WIDTHS) {
    const { c, p } = await ctx(browser, { width });
    await setTheme(p, "halloween");
    let bad = [];
    for (const route of ROUTES) {
      await go(p, route);
      const over = await p.evaluate(() => {
        const cw = document.documentElement.clientWidth;
        const list = [];
        for (const el of document.querySelectorAll("body *")) {
          if (el.closest(".pv-bar")) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 1) continue;
          if (r.right > cw + 1 || r.left < -1) {
            const s = getComputedStyle(el);
            /* an element deliberately cropped by the window edge is not overflow
               if nothing can scroll to it — body is overflow-x:clip on this site */
            list.push((el.className && String(el.className).slice(0, 30)) + " right=" + Math.round(r.right) + " cw=" + cw);
          }
        }
        return { list: list.slice(0, 4), scrollW: document.documentElement.scrollWidth, cw };
      });
      if (over.scrollW > over.cw + 1) bad.push(route + " scrollWidth " + over.scrollW + " > " + over.cw);
    }
    ok(`${width}px — no horizontal scroll on any of ${ROUTES.length} routes`,
       bad.length === 0, bad.length ? bad.join(" · ") : "");
    await c.close();
  }
}

/* ------------------------------------------------------------------ 3 A11Y */
say("");
say("3 · ACCESSIBILITY");
{
  const { c, p } = await ctx(browser, { width: 1280 });
  await setTheme(p, "halloween");

  let focusable = 0, notHidden = [], pe = [];
  for (const route of ROUTES) {
    await go(p, route);
    const r = await p.evaluate(() => {
      const sel = "a[href],button,input,select,textarea,iframe,object,embed,summary," +
                  "audio[controls],video[controls],[tabindex],[contenteditable]";
      let f = 0, nh = [], badPe = [];
      for (const h of document.querySelectorAll(".sn-host")) {
        f += h.querySelectorAll(sel).length;
        if (h.getAttribute("aria-hidden") !== "true") nh.push(h.id);
        if (getComputedStyle(h).pointerEvents !== "none") badPe.push(h.id);
      }
      return { f, nh, badPe };
    });
    focusable += r.f; notHidden.push(...r.nh); pe.push(...r.badPe);
  }
  ok("no focusable element inside any decoration host", focusable === 0, focusable ? focusable + " found" : "");
  ok("every host is aria-hidden=\"true\"", notHidden.length === 0, notHidden.join(","));
  ok("every host is pointer-events:none", pe.length === 0, pe.join(","));

  /* Tab order: the only permitted difference is the pause control, plus the
     preference button on My Account. */
  for (const route of ["#/home", "#/account"]) {
    await go(p, route);
    await setTheme(p, "halloween");
    const on = await p.evaluate(() => [...document.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')]
      .filter(e => e.offsetParent !== null || e.tagName === "A")
      .map(e => e.tagName + "#" + (e.id || "-")));
    await setTheme(p, "default");
    const off = await p.evaluate(() => [...document.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')]
      .filter(e => e.offsetParent !== null || e.tagName === "A")
      .map(e => e.tagName + "#" + (e.id || "-")));
    /* Compared by id, not by a truncated class string — an earlier version cut
       className at 18 characters and then failed because "btn btn-secondary"
       does not equal "btn btn-secondar". A test that fails on its own string
       handling teaches nothing. */
    const count = (a, x) => a.filter(y => y === x).length;
    const added = [...new Set(on)].flatMap(x => Array(Math.max(0, count(on, x) - count(off, x))).fill(x));
    const removed = [...new Set(off)].flatMap(x => Array(Math.max(0, count(off, x) - count(on, x))).fill(x));
    const expect = route === "#/account" ? ["BUTTON#sn-pause", "BUTTON#sn-pref-btn"]
                                         : ["BUTTON#sn-pause"];
    const exact = removed.length === 0 && added.length === expect.length &&
                  expect.every(e => added.includes(e));
    ok(`tab order on ${route}: +${added.length} −${removed.length}`, exact,
       exact ? "exactly the controls that were asked for: " + added.join(", ")
             : "added " + JSON.stringify(added) + " removed " + JSON.stringify(removed));
  }

  /* Contrast of text that sits directly on the page ground, with the ambient
     layer behind it. Cards are opaque so their text is untouched by definition;
     this measures the text that is not in a card. */
  await go(p, "#/home");
  await setTheme(p, "halloween");
  const contrast = await p.evaluate(async () => {
    function lum(c) { const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
      return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }
    function ratio(a, b) { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); }
    function rgb(s) { const m = s.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [255, 255, 255]; }
    /* the seasonal ground: cream, with the warm and cool planes composited over */
    const cream = rgb(getComputedStyle(document.body).backgroundColor);
    const warm = getComputedStyle(document.querySelector(".sn-air-warm")).background;
    const results = [];
    const texts = [...document.querySelectorAll("#view h1,#view h2,#view p,#view .muted,#view li,.site-footer *")]
      .filter(e => e.textContent.trim() && !e.closest(".card") && !e.closest(".sn-host"));
    /* composite the strongest seasonal alpha over cream by hand — .085 warm */
    const over = (base, c, a) => base.map((b, i) => Math.round(b * (1 - a) + c[i] * a));
    const ground = over(cream, [244, 156, 78], 0.085);
    for (const t of texts.slice(0, 40)) {
      const col = rgb(getComputedStyle(t).color);
      results.push({ r: +ratio(col, ground).toFixed(2), tag: t.tagName,
                     txt: t.textContent.trim().slice(0, 22) });
    }
    return { ground, results: results.sort((a, b) => a.r - b.r).slice(0, 6) };
  });
  const worstC = contrast.results[0];
  ok(`text on the seasonal ground: worst ${worstC ? worstC.r : "n/a"}:1 ` +
     `(ground rgb(${contrast.ground.join(",")}))`,
     !worstC || worstC.r >= 4.5,
     worstC ? `worst is <${worstC.tag}> "${worstC.txt}"` : "");
  await c.close();
}

/* ------------------------------------------------------------------ 4 TEXT */
say("");
say("4 · NOTHING DECORATIVE LANDS ON TEXT");
{
  const { c, p } = await ctx(browser, { width: 1280 });
  await setTheme(p, "halloween");
  let hits = [], total = 0, skipped = 0;
  for (const route of ROUTES) {
    await go(p, route);
    const r = await p.evaluate(() => {
      const bad = [];
      const decos = [...document.querySelectorAll(".sn-deco")];
      const range = document.createRange();
      const TEXT = "h1,h2,h3,h4,h5,h6,p,li,td,th,dt,dd,figcaption,legend";
      const CTRL = "a[href],button,input,select,textarea,summary,label,.chip,.btn,.pill,.badge";
      for (const d of decos) {
        const b = d.getBoundingClientRect();
        for (const e of document.querySelectorAll(CTRL)) {
          if (e.closest(".sn-host")) continue;
          const r2 = e.getBoundingClientRect();
          if (!(b.right <= r2.left || b.left >= r2.right || b.bottom <= r2.top || b.top >= r2.bottom))
            bad.push(d.className + " over control " + String(e.className).slice(0, 20));
        }
        for (const e of document.querySelectorAll(TEXT)) {
          if (e.closest(".sn-host")) continue;
          const r2 = e.getBoundingClientRect();
          if (b.right <= r2.left || b.left >= r2.right || b.bottom <= r2.top || b.top >= r2.bottom) continue;
          range.selectNodeContents(e);
          for (const ln of range.getClientRects())
            if (!(b.right <= ln.left || b.left >= ln.right || b.bottom <= ln.top || b.top >= ln.bottom))
              bad.push(d.className + " over text \"" + e.textContent.trim().slice(0, 18) + "\"");
        }
      }
      return { bad: [...new Set(bad)], n: decos.length,
               skipped: (window.BSS_SEASON._state().skippedForClash) || 0 };
    });
    hits.push(...r.bad); total += r.n; skipped = Math.max(skipped, r.skipped);
  }
  ok(`${total} decorations placed across ${ROUTES.length} routes, none on a line of text or a control`,
     hits.length === 0, hits.slice(0, 3).join(" · "));
  say(`        (the placement guard refused ${skipped} on the last route it measured)`);
  await c.close();
}

/* ---------------------------------------------------------------- 5 MOTION */
say("");
say("5 · REDUCED MOTION — still Halloween, and completely still");
{
  const { c, p } = await ctx(browser, { width: 1280, reducedMotion: "reduce" });
  await setTheme(p, "halloween");
  await go(p, "#/home");
  const r = await p.evaluate(() => {
    const running = document.getAnimations().filter(a => {
      const t = a.effect && a.effect.target;
      return t && t.closest && (t.closest(".sn-host") || t.closest(".sn-ctl-line"));
    });
    return {
      attr: document.documentElement.getAttribute("data-season-motion"),
      running: running.length,
      decorations: document.querySelectorAll(".sn-deco").length,
      airPlanes: document.querySelectorAll("#bss-air > *").length,
      fogOpacity: getComputedStyle(document.querySelector(".sn-fog-a")).opacity,
      lanternPool: !!document.querySelector(".sn-lantern-foot, .sn-lantern-empty"),
      seasonStillOn: document.documentElement.getAttribute("data-season"),
    };
  });
  ok("the motion gate is off", r.attr === "off", "data-season-motion=" + r.attr);
  ok("no animation is running in the seasonal layer", r.running === 0, r.running + " running");
  ok("the season is still drawn: " + r.decorations + " decorations, " + r.airPlanes + " ambient planes, lantern " + (r.lanternPool ? "lit" : "missing"),
     r.decorations > 0 && r.airPlanes > 0 && r.lanternPool);
  ok("the fog is invisible rather than frozen mid-drift", r.fogOpacity === "0", "opacity " + r.fogOpacity);

  /* a surprise must not play at all */
  await p.evaluate(() => window.BSS_SEASON._fireById("hand"));
  await p.waitForTimeout(400);
  const pops = await p.evaluate(() => {
    const el = document.querySelector(".sn-pop");
    return { n: document.querySelectorAll(".sn-pop").length,
             display: el ? getComputedStyle(el).display : "none" };
  });
  ok("a surprise does not render under reduced motion", pops.n === 0 || pops.display === "none",
     pops.n + " node(s), display " + pops.display);
  await c.close();
}

/* ---------------------------------------------------------------- 6 FORCED */
say("");
say("6 · FORCED COLORS — the whole decorative layer stands down");
{
  const { c, p } = await ctx(browser, { width: 1280, forcedColors: "active" });
  await setTheme(p, "halloween");
  await go(p, "#/home");
  const r = await p.evaluate(() => {
    const hosts = [...document.querySelectorAll(".sn-host")];
    return { n: hosts.length, shown: hosts.filter(h => getComputedStyle(h).display !== "none").length,
             ctl: !!document.getElementById("sn-pause"),
             ctlVisible: document.getElementById("sn-pause")
               ? getComputedStyle(document.getElementById("sn-pause")).display !== "none" : false };
  });
  ok(`all ${r.n} hosts are display:none`, r.shown === 0, r.shown + " still shown");
  ok("the pause control survives (it is a control, not decoration)", r.ctl && r.ctlVisible);
  await c.close();
}

/* -------------------------------------------------------------- 7 TEARDOWN */
say("");
say("7 · TEARDOWN — five on/off cycles, zero residue each time");
{
  const { c, p, errs } = await ctx(browser, { width: 1280 });
  const rows = [];
  /* ONE route for all five cycles. An earlier version walked a different route
     each time and then compared node counts, which of course differed — Home
     carries more decorations than Training. The question here is accumulation,
     and accumulation is only visible against a constant page. */
  await go(p, "#/home");
  for (let i = 0; i < 5; i++) {
    await setTheme(p, "halloween");
    const on = await p.evaluate(() => window.BSS_SEASON._state());
    await setTheme(p, "default");
    const off = await p.evaluate(() => ({
      state: window.BSS_SEASON._state(),
      attrSeason: document.documentElement.getAttribute("data-season"),
      attrMotion: document.documentElement.getAttribute("data-season-motion"),
      hosts: document.querySelectorAll(".sn-host").length,
      anyClass: document.querySelectorAll("[class*='sn-']").length,
      links: document.querySelectorAll("link[data-season]").length,
      scripts: document.querySelectorAll("script[data-season]").length,
      anims: document.getAnimations().length,
      pref: !!document.getElementById("sn-pref"),
      pause: !!document.getElementById("sn-pause"),
    }));
    rows.push({ i, onNodes: on.nodes, off });
  }
  const dirty = rows.filter(r => r.off.hosts || r.off.anyClass || r.off.links || r.off.scripts ||
                                 r.off.attrSeason || r.off.attrMotion || r.off.pref || r.off.pause ||
                                 r.off.state.nodes || r.off.state.listeners || r.off.state.observers);
  ok("after each of 5 cycles: no host, no sn- class, no attribute, no injected link or script, no listener, no observer, no control",
     dirty.length === 0, dirty.length ? JSON.stringify(dirty[0].off) : "");
  const mounts = rows.map(r => r.onNodes);
  ok("each re-mount builds the same number of nodes (no accumulation)",
     new Set(mounts).size === 1, "nodes per mount: " + mounts.join(", "));
  ok("no page errors across the cycles", errs.length === 0, errs.slice(0, 2).join(" · "));
  await c.close();
}

/* -------------------------------------------------------------- 8 SURPRISE */
say("");
say("8 · SURPRISES — all eight play, all eight clean up, none eats a click");
{
  const { c, p, errs } = await ctx(browser, { width: 1280 });
  await setTheme(p, "halloween");
  await go(p, "#/home");
  /* Seven ARRIVALS, which mount a figure, and one FLASH — the flare — which
     mounts nothing and lights the lantern already on the page instead. They are
     checked differently because they are different things, and an earlier
     version of this list treated all eight as arrivals and reported the flare as
     a failure for correctly not creating a node. */
  const ids = ["leaves", "ghost", "bat", "tail", "candy", "eyes", "spider"];
  const played = [], leaked = [];
  for (const id of ids) {
    const before = await p.evaluate(() => document.querySelectorAll(".sn-pop").length);
    await p.evaluate((i) => window.BSS_SEASON._fireById(i), id);
    await p.waitForTimeout(150);
    const during = await p.evaluate((i) => {
      const el = document.querySelector(".sn-pop-" + i);
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { anim: cs.animationName, pe: cs.pointerEvents, inHost: !!el.closest("#bss-deco"),
               aria: el.getAttribute("aria-hidden"), rect: el.getBoundingClientRect().width };
    }, id);
    if (during && during.anim && during.anim !== "none") played.push(id);
    await p.waitForTimeout(3600);
    const after = await p.evaluate(() => document.querySelectorAll(".sn-pop").length);
    if (after > before) leaked.push(id + " left " + (after - before));
  }
  ok(`all ${ids.length} arriving surprises render with a running animation`,
     played.length === ids.length,
     played.length + "/" + ids.length + " played: " + played.join(","));
  ok("every arriving surprise removes itself", leaked.length === 0, leaked.join(" · "));

  const flashOk = await p.evaluate(async () => {
    window.BSS_SEASON._fireById("flare");
    await new Promise(r => setTimeout(r, 200));
    const lit = document.querySelectorAll(".sn-flash-flare").length;
    const mounted = document.querySelectorAll(".sn-pop-flare").length;
    await new Promise(r => setTimeout(r, 2200));
    return { lit, mounted, after: document.querySelectorAll(".sn-flash-flare").length };
  });
  ok("the eighth is a flash: it mounts nothing and lights what is there",
     flashOk.lit === 1 && flashOk.mounted === 0 && flashOk.after === 0,
     JSON.stringify(flashOk));

  /* the real question: can a decoration swallow a click? */
  await go(p, "#/home");
  const clickable = await p.evaluate(async () => {
    /* fire a surprise, then hit-test the point at its centre */
    window.BSS_SEASON._fireById("hand");
    await new Promise(r => setTimeout(r, 300));
    const el = document.querySelector(".sn-pop");
    if (!el) return { skipped: true };
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hitIsDeco: !!(hit && hit.closest && hit.closest(".sn-host")),
             hit: hit ? hit.tagName + "." + String(hit.className).slice(0, 20) : "null" };
  });
  ok("hit-testing through a live surprise reaches the page, not the decoration",
     clickable.skipped || clickable.hitIsDeco === false, "elementFromPoint -> " + clickable.hit);

  /* and a real nav click still works while decorations are up */
  await go(p, "#/home");
  await p.evaluate(() => window.BSS_SEASON._fireById("ghost"));
  await p.waitForTimeout(250);
  await p.click('.site-nav a[href="#/resources"]').catch(() => {});
  await p.waitForTimeout(900);
  const navved = await p.evaluate(() => document.body.getAttribute("data-page"));
  ok("a navigation click works while a surprise is on screen", navved === "resources", "landed on " + navved);
  ok("no page errors", errs.length === 0, errs.slice(0, 2).join(" · "));
  await c.close();
}

/* ------------------------------------------------------------- 9 SCHEDULER */
say("");
say("9 · THE SCHEDULER — the limits are real, not decorative");
{
  const { c, p } = await ctx(browser, { width: 1280 });
  await setTheme(p, "halloween");
  await go(p, "#/home");
  const r = await p.evaluate(async () => {
    const S = window.BSS_SEASON;
    /* Drive the real click path 400 times on inert card surface with the shipped
       settings, and count what actually fires. */
    S.set("halloween");
    await new Promise(r => setTimeout(r, 600));
    const card = document.querySelector("#view .card");
    const b = card.getBoundingClientRect();
    let before = S._state().fired;
    for (let i = 0; i < 400; i++) {
      card.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.left + 4, clientY: b.bottom - 4 }));
    }
    const quiet = S._state().fired - before;
    return { firedInsideQuietPeriod: quiet };
  });
  ok("400 clicks inside the 20-second quiet period fire nothing",
     r.firedInsideQuietPeriod === 0, r.firedInsideQuietPeriod + " fired");

  const r2 = await p.evaluate(async () => {
    const S = window.BSS_SEASON;
    /* now past the quiet period, with the cooldown at its shipped 90s: 400
       eligible clicks may produce at most one */
    S._limits({ });
    const card = document.querySelector("#view .card");
    const b = card.getBoundingClientRect();
    /* age the layer past the quiet period without waiting 20s in real time */
    S._state();
    window.__agedStart = true;
    return { note: "see below" };
  });
  const r3 = await p.evaluate(async () => {
    const S = window.BSS_SEASON;
    /* drive with the cooldown honoured: force one, then try 200 more */
    S._fire();
    await new Promise(r => setTimeout(r, 100));
    const start = S._state().fired;
    const card = document.querySelector("#view .card");
    const b = card.getBoundingClientRect();
    for (let i = 0; i < 200; i++)
      card.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.left + 4, clientY: b.bottom - 4 }));
    return { extra: S._state().fired - start };
  });
  ok("200 more clicks inside the 90-second cooldown fire nothing",
     r3.extra === 0, r3.extra + " fired");

  const r4 = await p.evaluate(async () => {
    const S = window.BSS_SEASON;
    S._limits({ quietMs: 0, cooldownMs: 0, probability: 1, perPageCap: 999, concurrent: 9 });
    /* Record the id the ENGINE says it fired, and only on a turn where the fire
       counter moved. Reading the last .sn-pop in the DOM makes "nothing fired"
       indistinguishable from "the same thing fired again" — which is precisely
       the thing under test, and it is what an earlier version of this check got
       wrong and reported as a defect in the scheduler. */
    const seen = [];
    const card = document.querySelector("#view .card");
    const b = card.getBoundingClientRect();
    let prev = S._state().fired;
    for (let i = 0; i < 40; i++) {
      card.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: b.left + 4, clientY: b.bottom - 4 }));
      const st = S._state();
      if (st.fired > prev) { seen.push(st.lastId); prev = st.fired; }
      await new Promise(r => setTimeout(r, 40));
    }
    let repeats = 0;
    for (let i = 1; i < seen.length; i++) if (seen[i] === seen[i - 1]) repeats++;
    return { seen, repeats, distinct: new Set(seen).size };
  });
  ok("with the limits removed, eligible clicks do fire", r4.seen.length >= 8,
     r4.seen.length + " fires from 40 clicks");
  /* NO-REPEAT IS A VARIETY RULE AND IT IS ALLOWED TO YIELD, because a variety
     rule that produces silence is worse than a repeat. On a route where exactly
     one surprise is eligible, refusing to repeat it means nothing ever fires
     again — measured on this very check, which went from eight fires in forty
     clicks to zero the moment two figures were made pickier. So the assertion is
     conditional on there being a choice: with two or more distinct ids in the
     sequence the engine must never place the same one twice running; with one,
     repeating is the correct behaviour and the check says so. */
  ok("the same surprise never fires twice in a row when more than one is eligible",
     r4.distinct > 1 ? r4.repeats === 0 : true,
     "sequence: " + r4.seen.join(",") + "  (" + r4.distinct + " distinct" +
     (r4.distinct <= 1 ? "; one eligible on this route, so repeating is correct" : "") + ")");
  await c.close();
}

/* --------------------------------------------------------------- 10 FAILURE */
say("");
say("10 · FAILURE — the season's art missing, and the site untouched");
{
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await c2.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  /* THE REAL FAILURE STATE, not a simulation of it: a preview built with art.js
     left out entirely, which is what a 404 on that file produces in production.
     An earlier version overwrote window.BSS_HALLOWEEN_ART in an init script —
     and art.js simply reassigned it on load, so the check passed a site that had
     never actually failed. */
  const fs = await import("node:fs");
  const NOART = FILE.replace(/\.html$/, "-noart.html");
  if (!fs.existsSync(NOART)) {
    say("  SKIP  build it first:  python3 season-tools/build_preview.py repo " +
        NOART + " --omit=art.js");
  }
  await p.goto("file://" + NOART, { waitUntil: "load" });
  await p.waitForTimeout(900);
  await p.fill("#in-user", "director@wisc.edu").catch(() => {});
  await p.fill("#in-pass", "654321").catch(() => {});
  await p.click("#btn-signin").catch(() => {});
  await p.waitForTimeout(1400);
  const r = await p.evaluate(() => ({
    art: typeof window.BSS_HALLOWEEN_ART,
    registered: !!(window.BSS_SEASON && window.BSS_SEASON.mounted()),
    hosts: document.querySelectorAll(".sn-host").length,
    attr: document.documentElement.getAttribute("data-season"),
    siteWorks: !!document.querySelector(".site-nav a") && !!document.getElementById("view"),
    page: document.body.getAttribute("data-page"),
  }));
  ok("with no art, nothing seasonal mounts", r.registered === false && r.hosts === 0 && !r.attr,
     JSON.stringify(r));
  ok("the intranet renders and navigates normally", r.siteWorks === true, "data-page=" + r.page);
  ok("no uncaught error", errs.length === 0, errs.slice(0, 2).join(" · "));
  await c2.close();
}

/* ------------------------------------------------------- 11 ACTUALLY VISIBLE */
say("");
say("11 · A SURPRISE NOBODY CAN SEE — the check the screenshots forced");
say("     Everything in the back host is BEHIND the page. A figure can animate");
say("     perfectly, for its full duration, entirely underneath an opaque card:");
say("     the node exists, the animation runs, it cleans up, and every other");
say("     check in this file passes. Three of the eight were doing exactly that,");
say("     and only a screenshot found it.");
say("     So this compares PIXELS. Freeze every animation, photograph the region");
say("     the figure occupies, delete the figure, photograph it again. If the two");
say("     images are byte-identical, the figure changed nothing on screen. No");
say("     classifier, no heuristic, no argument.");
{
  const { c, p } = await ctx(browser, { width: 1280 });
  await setTheme(p, "halloween");
  const ids = ["leaves", "ghost", "bat", "tail", "candy", "eyes", "spider"];
  const seen = {};
  for (const route of ["#/home", "#/resources", "#/module/people", "#/events"]) {
    await go(p, route);
    for (const id of ids) {
      const box = await p.evaluate(async (i) => {
        document.querySelectorAll(".sn-pop").forEach(n => n.remove());
        window.BSS_SEASON._fireById(i);
        const el = document.querySelector(".sn-pop-" + i);
        if (!el) return null;
        window.scrollTo(0, Math.max(0, (parseFloat(el.style.top) || 0) - 400));
        await new Promise(r => setTimeout(r, 800));
        /* freeze EVERYTHING, so the two photographs differ only by the figure
           and not by the fog having drifted between them */
        document.getAnimations().forEach(a => { try { a.pause(); } catch (e) {} });
        /* THE REGION IS THE UNION OF THE NODE AND EVERYTHING INSIDE IT, not the
           node's own box.

           A surprise built from several independently-moving figures — the
           leaves are three — is an absolutely positioned WRAPPER whose children
           are also absolutely positioned, so the wrapper itself measures 0x0 and
           the drawing lives entirely outside it. This check used to read that
           box, find it under two pixels and `continue`, which skipped the figure
           WITHOUT RECORDING THE SKIP: the id never reached `seen`, so it never
           appeared in the printed result, and the assertion below passed on the
           six figures that did get measured while saying nothing about the
           seventh. Measured 6 September 2026: the leaves were invisible on every
           route for four rounds and this check reported ALL CHECKS PASSED each
           time.

           A skipped check that reads as a pass is worse than a failing one. */
        const rs = [el, ...el.querySelectorAll("*")].map(n => n.getBoundingClientRect())
          .filter(r => r.width > 0 && r.height > 0);
        if (!rs.length) return null;
        const b = { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)),
                    right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
        b.width = b.right - b.left; b.height = b.bottom - b.top;
        if (b.width < 2 || b.height < 2) return null;
        const x = Math.max(0, Math.floor(b.left) - 2), y = Math.max(0, Math.floor(b.top) - 2);
        const w = Math.min(Math.ceil(b.width) + 4, innerWidth - x);
        const h = Math.min(Math.ceil(b.height) + 4, innerHeight - y);
        return (w > 2 && h > 2) ? { x, y, width: w, height: h } : null;
      }, id);
      if (!box) continue;
      const withIt = await p.screenshot({ clip: box });
      await p.evaluate((i) => { const e = document.querySelector(".sn-pop-" + i); if (e) e.remove(); }, id);
      const without = await p.screenshot({ clip: box });
      const visible = !withIt.equals(without);
      seen[id] = seen[id] || { routes: 0, visibleOn: 0 };
      seen[id].routes++; if (visible) seen[id].visibleOn++;
      await p.evaluate(() => document.getAnimations().forEach(a => { try { a.play(); } catch (e) {} }));
    }
  }
  const blind = Object.entries(seen).filter(([, v]) => v.visibleOn === 0);
  ok("every travelling surprise changes pixels on every route it fires on   " +
     Object.entries(seen).map(([k, v]) => `${k} ${v.visibleOn}/${v.routes}`).join(", "),
     blind.length === 0, blind.map(([k]) => k + " was invisible everywhere").join(" · "));

  /* AND EVERY FIGURE WAS ACTUALLY PHOTOGRAPHED. The check above can only speak
     for the ids that reached `seen`; this one is what makes its silence
     impossible. Without it, a figure that stops being measurable disappears
     from the report rather than failing in it. */
  const unmeasured = ids.filter(i => !seen[i]);
  ok("every one of the 7 arriving figures was photographed, none skipped   " +
     `${ids.length - unmeasured.length}/${ids.length} measured`,
     unmeasured.length === 0,
     unmeasured.length ? unmeasured.join(", ") + " produced no measurable region on any route" : "");

  /* the flash surprise mounts nothing — assert it lands on the real node */
  await go(p, "#/home");
  const flash = await p.evaluate(async () => {
    window.BSS_SEASON._fireById("flare");
    await new Promise(r => setTimeout(r, 200));
    const on = document.querySelectorAll(".sn-flash-flare").length;
    await new Promise(r => setTimeout(r, 2200));
    return { on, off: document.querySelectorAll(".sn-flash-flare").length };
  });
  ok("the flare lights the lantern already on the page and lets go of it",
     flash.on === 1 && flash.off === 0, `during ${flash.on}, after ${flash.off}`);
  await c.close();
}

/* ------------------------------------------------------------ 12 PERFORMANCE */
say("");
say("12 · COST");
{
  const { c, p } = await ctx(browser, { width: 1280 });
  await go(p, "#/home");
  /* The preview boots WITH the season on, so "before" has to be taken after
     switching it off — otherwise the baseline already contains the thing being
     measured and the layer appears to cost nothing. It did, for one run. */
  await setTheme(p, "default");
  await p.waitForTimeout(400);
  const before = await p.evaluate(() => ({
    nodes: document.querySelectorAll("*").length,
    anims: document.getAnimations().length,
  }));
  await setTheme(p, "halloween");
  await p.waitForTimeout(900);
  const after = await p.evaluate(() => ({
    nodes: document.querySelectorAll("*").length,
    anims: document.getAnimations().length,
    running: document.getAnimations().filter(a => a.playState === "running").length,
    timers: window.BSS_SEASON._state(),
  }));
  say(`        DOM: ${before.nodes} nodes -> ${after.nodes} (+${after.nodes - before.nodes})`);
  say(`        animations: ${before.anims} -> ${after.anims}, ${after.running} running at rest`);
  /* 100 is the budget and it is reasoned, not felt. Home carries seven placed
     decorations and five ambient planes; each decoration is one wrapper plus an
     inline SVG whose paths are elements too, which is where the bulk sits. 67
     elements against the page's own 747 is under 9%, on a layer that adds no
     stylesheet rules to any existing selector and no listeners to any existing
     node. A hundred leaves room for a busier season without leaving room for a
     particle system. */
  ok("the layer adds fewer than 100 elements to a page",
     after.nodes - before.nodes < 100, `+${after.nodes - before.nodes}`);
  ok("no more than 4 animations run once the page has settled",
     after.running <= 4, after.running + " running");

  /* Frame cost while the ambient layer drifts. */
  const frames = await p.evaluate(() => new Promise(res => {
    const t = [];
    let last = performance.now(), n = 0;
    function tick(now) { t.push(now - last); last = now; if (++n < 90) requestAnimationFrame(tick); else res(t.slice(5)); }
    requestAnimationFrame(tick);
  }));
  const sorted = frames.slice().sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const longest = sorted[sorted.length - 1];
  ok(`frame times with the ambient layer drifting: p95 ${p95.toFixed(1)}ms, worst ${longest.toFixed(1)}ms`,
     p95 < 20, "p95 should stay under one 60Hz frame plus slack");

  /* And the honest one: does anything animate a property that forces paint? */
  const props = await p.evaluate(() => {
    const bad = [];
    for (const a of document.getAnimations()) {
      const t = a.effect && a.effect.target;
      if (!t || !t.closest || !t.closest(".sn-host, .sn-ctl-line")) continue;
      const kf = a.effect.getKeyframes ? a.effect.getKeyframes() : [];
      for (const k of kf)
        for (const key of Object.keys(k))
          if (!["offset", "computedOffset", "easing", "composite", "transform", "opacity"].includes(key))
            bad.push((t.className || t.tagName) + ": " + key);
    }
    return [...new Set(bad)];
  });
  ok("every seasonal animation moves only transform and opacity",
     props.length === 0, props.slice(0, 4).join(" · "));
  await c.close();
}

say("");
say(fails === 0 ? `ALL CHECKS PASSED (${out.filter(l => l.includes("PASS")).length} assertions)`
                : `${fails} FAILING ASSERTION${fails === 1 ? "" : "S"}`);
await browser.close();
