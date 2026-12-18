/* The testing-mode announcement (the owner, 29 November 2026): while Development Mode is on, a
 * signed-in person's arrival in the portal opens the announcement as a pop-up — the portal's own
 * announcement pop-up (lib/announcements.js), his heading and body word for word, END in bold.
 * It behaves as those pop-ups do: shown once a visit, again on a reload, never while clicking
 * through pages, and the Safety Exit stays inside it while it is open. While Development Mode
 * is off, it is never there at all — and never as a banner either (the banner form was replaced
 * by the pop-up the same day, at the owner's word). */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { serveSite, signedInPage, playwright, skipUnless } from "./browser-site.mjs";

process.env.SPILL_TESTING_ALLOWED = "1";   // the deployment half of Development Mode (testing-flag.mjs)

const RC = "jordan.rivera@example.org";
const POPUP = "dialog.ann-dialog[data-ann-id=\"testing-mode\"]";
let browser, site, db;

before(async () => {
  db = await freshDatabase();
  await loadApp(); await seed();
  const { handle } = await import("../netlify/lib/router.mjs");
  browser = await playwright.chromium.launch();
  site = await serveSite(handle);
});
after(async () => { if (browser) await browser.close(); if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

test("the announcement opens as a pop-up, word for word, while Development Mode is on — and is gone when it is off", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const { page } = await signedInPage(browser, await sessionFor(RC));

  await setSettingRaw("testing.enabled", true);
  await page.goto(`${site.origin}/portal/#/today`);
  const pop = page.locator(POPUP);
  await pop.waitFor({ state: "visible", timeout: 20000 });
  // The words are his exactly; the pop-up's heading style shows them in capitals, as it does every heading.
  assert.equal(await pop.locator("#ann-title").textContent(), "Testing Mode Is Active");
  const paras = pop.locator(".ann-text p");
  assert.equal(await paras.count(), 2);
  assert.equal(await paras.nth(0).innerText(), "SPILL is temporarily closed to new submissions. All items marked “Test” are for testing purposes only and do not contain real SPILLs.");
  assert.equal(await paras.nth(1).innerText(), "To resume normal operations, open Development Mode and enter END.");
  assert.equal(await paras.nth(1).locator("strong").innerText(), "END", "END is bold");
  // Not a banner any more, on any page.
  assert.equal(await page.locator("#banners .portal-banner-announce").count(), 0, "no banner form");
  // The Safety Exit lives inside the open pop-up, where a press can always land.
  assert.equal(await pop.locator(".safety-exit").count(), 1, "the Safety Exit is inside the pop-up while it is open");

  // Closed the standard way (the pop-up's own button): it does not come back while clicking
  // through the portal's pages.
  await pop.locator(".ann-actions .btn").click();
  await pop.waitFor({ state: "detached", timeout: 10000 });
  await page.evaluate(() => { location.hash = "#/announcements"; });
  await page.waitForSelector(".portal-main > h1", { state: "attached", timeout: 20000 });
  await page.waitForTimeout(1600);
  assert.equal(await page.locator(POPUP).count(), 0, "not shown again while clicking through pages");

  // A reload is a new arrival: the pop-up shows again, as the portal's pop-ups do.
  await page.reload();
  await pop.waitFor({ state: "visible", timeout: 20000 });
  await pop.locator(".ann-actions .btn").click();
  await pop.waitFor({ state: "detached", timeout: 10000 });

  await setSettingRaw("testing.enabled", false);
  await page.reload();
  await page.waitForSelector(".portal-main > h1", { state: "attached", timeout: 20000 });
  await page.waitForTimeout(1600);
  assert.equal(await page.locator(POPUP).count(), 0, "no pop-up while Development Mode is off");
  assert.equal(await page.locator("#banners .portal-banner-announce").count(), 0, "no announcement while Development Mode is off");
  assert.equal(await page.locator("#banners .portal-banner-testing").count(), 0, "no testing strip while Development Mode is off");
});
