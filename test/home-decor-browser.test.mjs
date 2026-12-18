/* Homepage decoration placement and the short-page footer (the blob-and-footer fix,
 * 6 December 2026). Three faults, each measured on the live page the night it was reported:
 * the drawn top pair slid under the sticky header and was sliced at its lower border, since
 * the draw's top clamp reckoned from the page's top alone; a window narrowed after arrival
 * stranded the right-hand shapes across the layer's edge, since the re-placement left a shape
 * where it stood when its band had closed; and the sheet's fraction places (left 92%, top 94%)
 * set shapes across the layer's edge on any narrower or shorter page, phones included. The
 * footer fault: the sticky-footer rule in base.css named only the status and response
 * surfaces, so the break-mode homepage's footer rode up under the last card. These cases pin
 * the end state: every shape's box wholly inside the layer and clear of the header, at
 * arrival, at phone width, and after a narrowing; the footer at the window's foot on the
 * short public pages. Chromium only; skipped where Playwright has no browser installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site, browser;
const skip = skipUnless("chromium");

before(async () => {
  if (skip) return;
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  browser = await playwright.chromium.launch();
});
after(async () => { await browser?.close(); await site?.close(); await db?.close(); await closeAdmin(); });

/* Every shape's layout box against the layer's, and the page's own measures. The layout box
 * is the placement itself; the drift that plays over it aims at the form, inward by design. */
const MEASURE = () => {
  const layer = document.querySelector(".home-decor");
  const nav = document.querySelector(".site-nav");
  const footer = document.querySelector("footer");
  const out = {
    innerW: window.innerWidth, innerH: window.innerHeight,
    scrollW: document.documentElement.scrollWidth,
    footerBottom: footer ? Math.round(footer.getBoundingClientRect().bottom + window.scrollY) : -1,
    docH: document.documentElement.scrollHeight,
    navBottom: nav ? Math.round(nav.getBoundingClientRect().bottom + window.scrollY) : 0,
    layerW: layer ? layer.clientWidth : 0, layerH: layer ? layer.clientHeight : 0,
    blobs: layer ? [...layer.querySelectorAll(".home-blob")].map((el) => ({
      overR: (el.offsetLeft + el.offsetWidth / 2) - layer.clientWidth,
      overL: -(el.offsetLeft - el.offsetWidth / 2),
      overB: (el.offsetTop + el.offsetHeight / 2) - layer.clientHeight,
      topEdge: el.offsetTop - el.offsetHeight / 2,
    })) : [],
  };
  return out;
};

async function openHome(viewport) {
  const context = await browser.newContext({ viewport, locale: "en-US" });
  const page = await context.newPage();
  await page.goto(site.origin + "/", { waitUntil: "load" });
  await page.waitForTimeout(1800);
  return { context, page };
}

function assertBlobsInside(m, label) {
  assert.equal(m.blobs.length, 10, `${label}: all ten shapes present`);
  for (const [i, b] of m.blobs.entries()) {
    assert.ok(b.overR <= 1 && b.overL <= 1 && b.overB <= 1,
      `${label}: shape ${i + 1} stands wholly inside the layer (over R${b.overR} L${b.overL} B${b.overB})`);
    assert.ok(b.topEdge >= m.navBottom - 1,
      `${label}: shape ${i + 1} stands clear of the header (top edge ${b.topEdge}, header foot ${m.navBottom})`);
  }
  assert.equal(m.scrollW, m.innerW, `${label}: no sideways scroll`);
}

test("desktop arrival: shapes whole and clear of the header, footer at the window's foot", { skip }, async () => {
  const { context, page } = await openHome({ width: 1680, height: 1100 });
  const m = await page.evaluate(MEASURE);
  assertBlobsInside(m, "desktop");
  assert.ok(Math.abs(m.footerBottom - m.innerH) <= 2,
    `footer bottom ${m.footerBottom} at the window's foot ${m.innerH} on the short homepage`);
  await context.close();
});

test("narrowing the window re-places the shapes inside the layer", { skip }, async () => {
  const { context, page } = await openHome({ width: 2560, height: 1440 });
  assertBlobsInside(await page.evaluate(MEASURE), "wide");
  await page.setViewportSize({ width: 1024, height: 1000 });
  await page.waitForTimeout(1800);
  assertBlobsInside(await page.evaluate(MEASURE), "narrowed");
  await context.close();
});

test("phone width: the sheet's shapes stand whole inside the layer", { skip }, async () => {
  const { context, page } = await openHome({ width: 390, height: 844 });
  assertBlobsInside(await page.evaluate(MEASURE), "phone");
  await context.close();
});

test("the other short public pages keep their footer at the window's foot", { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1680, height: 1100 }, locale: "en-US" });
  const page = await context.newPage();
  for (const path of ["/status/index.html", "/info/index.html", "/records-d5zqrrql6dlk05jwj9/index.html"]) {
    await page.goto(site.origin + path, { waitUntil: "load" });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(MEASURE);
    assert.ok(m.footerBottom > 0, `${path}: a footer renders`);
    /* At the window's foot on a short page; after the content on a long one — either way the
     * document stands at least a window tall and no empty band hangs below the footer. */
    assert.ok(m.docH >= m.innerH - 2 && Math.abs(m.footerBottom - m.docH) <= 2,
      `${path}: footer bottom ${m.footerBottom}, document ${m.docH}, window ${m.innerH}`);
  }
  await context.close();
});
