/* The Leadership Applications link card on Operations › Settings, and the split-row
 * ruling (the owner's rule of 3 December 2026: action buttons that belong to one row sit
 * on ONE line). The split-row sweep of 7 December 2026 (Q-1056) found this card as the
 * fault's last occurrence: its one .btn-row holds the two application links — SPILL
 * Coordinator and Associate Director — and at one grid column's width the row wrapped,
 * so the second link rendered on its own line below the first. The card now takes two
 * grid columns (setting-wizards.js › is-wide; portal-admin.css), which is what lets the
 * row hold both links side by side.
 *
 * What this asserts, in the seeded rig at the standard width: the card stands wider
 * than a one-column card in its own grid, both links stand on one line, and both stand
 * inside the card. At a phone width the span is off (a span in the one-column grid
 * would open an implicit column and push the card past its edge); there the row may
 * wrap, as button rows do on phones, and what is asserted is containment — the card
 * and both links inside the screen, nothing past the edge. On the base this card is
 * one column wide and the desktop assertions fail. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const ADMIN = "priya.natarajan@example.org"; // the seeded administrator: sees the settings cards

let db, site, origin;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* Arrive on Operations › Settings signed in as the administrator and measure the
 * Leadership Applications card: its box, its grid neighbours' widths, and its two
 * links' boxes. Returns plain data only. */
async function measureCard(browser, viewport) {
  const { page } = await signedInPage(browser, await sessionFor(ADMIN), viewport);
  try {
    await page.goto(`${origin}/portal/#/ops/settings`, { waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await dismissWelcome(page, 2000).catch(() => {});
    await page.evaluate(() => { for (const d of document.querySelectorAll("details:not([open])")) d.open = true; });
    await page.waitForSelector("#wz-card-advancement", { timeout: 10000 });
    await page.waitForTimeout(300);
    return await page.evaluate(() => {
      const card = document.querySelector("#wz-card-advancement").closest("li.wizard-card");
      const grid = card.closest("ul.wizard-cards");
      const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, width: r.width }; };
      return {
        card: box(card),
        siblings: [...grid.querySelectorAll("li.wizard-card")].filter((li) => li !== card).map(box),
        links: [...card.querySelectorAll(".btn-row a.btn")].map((a) => ({ href: a.getAttribute("href"), ...box(a) })),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
  } finally {
    await page.context().close();
  }
}

function assertOneLine(m, where) {
  assert.equal(m.links.length, 2, `${where}: the card's row holds ${m.links.length} link(s), not the two application links`);
  assert.deepEqual(m.links.map((l) => l.href).sort(), ["#/content?tab=forms&form=leadership_associate_director", "#/content?tab=forms&form=leadership_coordinator"],
    `${where}: the row's links are not the two leadership application editors`);
  const widestSibling = Math.max(...m.siblings.map((s) => s.width));
  assert.ok(m.card.width > widestSibling * 1.5,
    `${where}: the card is ${Math.round(m.card.width)}px wide against a one-column card's ${Math.round(widestSibling)}px — the wide span is not in effect`);
  assert.ok(Math.abs(m.links[0].top - m.links[1].top) <= 2,
    `${where}: the two links render on separate lines (tops ${Math.round(m.links[0].top)} and ${Math.round(m.links[1].top)}) — the split-row fault`);
  for (const l of m.links) {
    assert.ok(l.left >= m.card.left - 1 && l.right <= m.card.right + 1,
      `${where}: a link stands outside the card (link ${Math.round(l.left)}–${Math.round(l.right)}, card ${Math.round(m.card.left)}–${Math.round(m.card.right)})`);
  }
  assert.ok(m.scrollWidth <= m.innerWidth, `${where}: the page overflows its width (${m.scrollWidth} > ${m.innerWidth})`);
}

test("leadership applications card: the two links share one line at the standard width (chromium)", { skip: skipUnless("chromium"), timeout: 300000 }, async () => {
  const browser = await playwright.chromium.launch();
  try { assertOneLine(await measureCard(browser, { width: 1280, height: 900 }), "chromium 1280"); }
  finally { await browser.close(); }
});

test("leadership applications card: the two links share one line at the standard width (webkit)", { skip: skipUnless("webkit"), timeout: 300000 }, async () => {
  const browser = await playwright.webkit.launch();
  try { assertOneLine(await measureCard(browser, { width: 1280, height: 900 }), "webkit 1280"); }
  finally { await browser.close(); }
});

test("leadership applications card: card and links stay inside a phone screen", { skip: skipUnless("chromium"), timeout: 300000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const m = await measureCard(browser, { width: 390, height: 844 });
    assert.equal(m.links.length, 2, "phone: the card's row does not hold the two application links");
    assert.ok(m.card.left >= 0 && m.card.right <= m.innerWidth + 1,
      `phone: the card stands past the screen's edge (card ${Math.round(m.card.left)}–${Math.round(m.card.right)} of ${m.innerWidth})`);
    for (const l of m.links) {
      assert.ok(l.left >= m.card.left - 1 && l.right <= m.card.right + 1,
        `phone: a link stands outside the card (link ${Math.round(l.left)}–${Math.round(l.right)}, card ${Math.round(m.card.left)}–${Math.round(m.card.right)})`);
    }
    assert.ok(m.scrollWidth <= m.innerWidth, `phone: the page overflows its width (${m.scrollWidth} > ${m.innerWidth})`);
  } finally { await browser.close(); }
});
