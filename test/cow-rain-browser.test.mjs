/* Cow rain (7 December 2026, the owner's direction): three taps or clicks on the header brand — the cow
 * over the wordmark — inside a second rain the site's own cow picture down the screen. These cases pin
 * the shape of the trick on the public home page and in the portal shell, whose brand links are the two
 * places the mascot stands in the header: one or two taps do nothing (they are ordinary use of the home
 * link); the third sets the rain off; the rain layer takes no clicks, so the page under it still works
 * while it falls; it clears itself away and can be set off again; and nothing at all happens when less
 * motion is asked for, by the system setting or by SPILL's own Reduce Motion setting — the dual check
 * lib/cow-rain.js shares with the homepage form. The owner's correction of the same day pins the
 * shower's shape as well, and the cases measure it live: every cow the same size, every fall the same
 * duration, no spin and no sideways drift, and no cow's box ever entering the header's box — the rain
 * runs from the header's lower edge down, on a phone's narrow screen as on a desktop. Taps are
 * dispatched as pointerdowns, the event the watcher counts, so no case has to fight the home link's
 * own navigation. Chromium only; skipped where Playwright has no browser installed. Fictional data
 * only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* One tap on a brand link, as a finger or a mouse sends it. */
const TAP = (sel) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`no brand link at ${sel}`);
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
};
async function tap(page, sel, times) {
  for (let i = 0; i < times; i++) await page.evaluate(TAP, sel);
}

/* Watch a falling shower frame by frame and report its shape: any cow whose box enters the header's
 * box (the owner's correction — the rain keeps out of the header), the set of cow widths and of fall
 * durations seen (one of each, or the shower is not the even rain he asked for), and any cow that spun
 * (a rotated transform) or drifted sideways (its left edge moving between frames). */
const RAIN_WATCH = async (args) => {
  const header = document.querySelector(args.headerSel);
  const layer = document.querySelector(".cow-rain");
  if (!header || !layer) throw new Error("the header or the rain layer is missing");
  const out = { violations: [], widths: new Set(), durations: new Set(), spun: 0, drifted: 0, samples: 0, cowsSeen: 0, layerTop: 0, headerBottom: 0 };
  const lefts = new Map();
  const t0 = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      const hb = header.getBoundingClientRect().bottom;
      out.headerBottom = hb;
      out.layerTop = layer.getBoundingClientRect().top;
      const cows = layer.querySelectorAll(".cow-rain-cow");
      out.cowsSeen = Math.max(out.cowsSeen, cows.length);
      cows.forEach((cow, i) => {
        const r = cow.getBoundingClientRect();
        if (r.top < hb - 1 && out.violations.length < 3) out.violations.push({ cow: i, top: Math.round(r.top), headerBottom: Math.round(hb) });
        out.widths.add(Math.round(r.width));
        const anims = cow.getAnimations();
        if (anims.length) out.durations.add(Math.round(anims[0].effect.getTiming().duration));
        const m = new DOMMatrixReadOnly(getComputedStyle(cow).transform);
        if (Math.abs(m.b) > 0.01 || Math.abs(m.c) > 0.01) out.spun++;
        /* Keyed by the cow itself, not its place in the list: a cow that lands and is removed
         * mid-watch shifts every later cow one place up, which is not drift. */
        if (lefts.has(cow) && Math.abs(lefts.get(cow) - r.left) > 1) out.drifted++;
        lefts.set(cow, r.left);
      });
      out.samples++;
      if (performance.now() - t0 < args.ms && document.body.contains(layer)) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  return { ...out, widths: [...out.widths], durations: [...out.durations] };
};
async function watchRain(page, headerSel, ms) {
  return page.evaluate(RAIN_WATCH, { headerSel, ms });
}

/* The even shower, asserted the same way on every screen: no cow in the header, one size, one fall
 * duration, no spin, no drift — and the layer itself standing at the header's lower edge. */
function assertEvenShower(w, label) {
  assert.deepEqual(w.violations, [], `${label}: no cow's box enters the header's box`);
  assert.ok(Math.abs(w.layerTop - w.headerBottom) <= 1, `${label}: the rain layer starts at the header's lower edge`);
  assert.equal(w.widths.length, 1, `${label}: every cow is the same size (saw ${w.widths})`);
  assert.ok(w.widths[0] >= 44 && w.widths[0] <= 72, `${label}: the one size is inside the shower's band (saw ${w.widths[0]})`);
  assert.equal(w.durations.length, 1, `${label}: every cow falls for the same duration (saw ${w.durations})`);
  assert.equal(w.spun, 0, `${label}: no cow spins`);
  assert.equal(w.drifted, 0, `${label}: no cow drifts sideways`);
  assert.equal(w.cowsSeen, 24, `${label}: the watch saw the whole shower`);
}

/* An announcement pop-up, when the seed carries one, is dismissed first (the pattern in
 * home-motion-browser), so it never sits over the page controls a case needs to click. */
async function dismissPopups(page) {
  for (let n = 0; n < 10; n++) {
    const opened = await page.locator("dialog.ann-dialog[open]").first()
      .waitFor({ state: "visible", timeout: n === 0 ? 10000 : 2000 }).then(() => true, () => false);
    if (!opened) break;
    for (const d of await page.$$("dialog[open]:not(.error-dialog)")) await d.press("Escape").catch(() => {});
    await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  }
}

async function openHome(browser, { reducedMotion = "no-preference", siteSetting = false, viewport = null } = {}) {
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago", reducedMotion, ...(viewport ? { viewport } : {}) });
  if (siteSetting) {
    await context.addInitScript(() => {
      try { localStorage.setItem("spill-a11y-v1", JSON.stringify({ v: 1, motion: "reduce" })); } catch { /* no storage: the class simply never lands */ }
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(site.origin + "/");
  await page.locator(".site-brand .logo-stage").waitFor({ state: "attached", timeout: 15000 });
  await dismissPopups(page);
  return { context, page };
}

const opts = { skip: skipUnless("chromium"), timeout: 300000 };

test("three quick taps on the header brand rain cows; one or two do nothing", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openHome(browser, {});
    await tap(page, ".site-brand", 2);
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".cow-rain").count(), 0, "two taps are ordinary use: no rain");

    await tap(page, ".site-brand", 1);
    await page.locator(".cow-rain").waitFor({ state: "attached", timeout: 3000 });
    assert.equal(await page.locator(".cow-rain-cow").count(), 24, "the rain is the bounded run of cows");
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".cow-rain")).pointerEvents), "none",
      "the rain layer takes no clicks");

    // The corrected shape, measured while it falls: an even shower that keeps out of the header.
    assertEvenShower(await watchRain(page, "header.site-nav", 2500), "home page");

    // The page under the rain still works: a real click lands through the falling cows and opens
    // the accessibility panel, the one control that is always on the page.
    const box = await page.locator(".a11y-fab").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator("dialog.a11y-dialog[open]").waitFor({ state: "visible", timeout: 5000 });
    await page.keyboard.press("Escape");

    await page.locator(".cow-rain").waitFor({ state: "detached", timeout: 15000 });
    assert.equal(await page.locator(".cow-rain-cow").count(), 0, "no cows are left behind");

    await tap(page, ".site-brand", 3);
    await page.locator(".cow-rain").waitFor({ state: "attached", timeout: 3000 });
    await page.locator(".cow-rain").waitFor({ state: "detached", timeout: 15000 });
    await context.close();
  } finally { await browser.close(); }
});

test("the system Reduce Motion setting stills the rain", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openHome(browser, { reducedMotion: "reduce" });
    assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true,
      "the system setting is on for this case");
    await tap(page, ".site-brand", 3);
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".cow-rain").count(), 0, "no rain for anyone who asks for less motion");
    await context.close();
  } finally { await browser.close(); }
});

test("SPILL's own Reduce Motion setting stills the rain, system setting off", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openHome(browser, { siteSetting: true });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("a11y-reduce-motion")), true,
      "the site's own setting reached the page as its class");
    assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), false,
      "the system setting is off — the half of the check the logo's own moves once missed elsewhere");
    await tap(page, ".site-brand", 3);
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".cow-rain").count(), 0, "no rain under SPILL's own setting either");
    await context.close();
  } finally { await browser.close(); }
});

test("the portal's header brand rains cows the same way", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signedInPage(browser, await sessionFor(RC));
    await page.goto(`${site.origin}/portal/#/`);
    await dismissWelcome(page).catch(() => {});
    await page.locator(".portal-brand .logo-stage").waitFor({ state: "attached", timeout: 15000 });
    await tap(page, ".portal-brand", 2);
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".cow-rain").count(), 0, "two taps in the portal do nothing either");
    await tap(page, ".portal-brand", 1);
    await page.locator(".cow-rain").waitFor({ state: "attached", timeout: 3000 });
    assert.equal(await page.locator(".cow-rain-cow").count(), 24, "the same bounded rain falls in the portal");
    assertEvenShower(await watchRain(page, ".portal-header", 2500), "portal");
    await page.locator(".cow-rain").waitFor({ state: "detached", timeout: 15000 });
    await context.close();
  } finally { await browser.close(); }
});

test("on a phone the shower is just as even and still keeps out of the header", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await openHome(browser, { viewport: { width: 390, height: 844 } });
    await tap(page, ".site-brand", 3);
    await page.locator(".cow-rain").waitFor({ state: "attached", timeout: 3000 });
    assert.equal(await page.locator(".cow-rain-cow").count(), 24, "the same bounded rain falls on a phone");
    const w = await watchRain(page, "header.site-nav", 2500);
    assertEvenShower(w, "phone");
    assert.equal(w.widths[0], 44, "on a narrow screen the one size is the small end of the band, so the herd fits the width");
    await page.locator(".cow-rain").waitFor({ state: "detached", timeout: 15000 });
    assert.equal(await page.locator(".cow-rain-cow").count(), 0, "no cows are left behind on a phone either");
    await context.close();
  } finally { await browser.close(); }
});
