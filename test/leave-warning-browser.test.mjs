/* Leaving the write-a-SPILL form with words in it asks first (USER-JOURNEYS F15; fix C-35,
 * 13 November 2026). The form holds the only copy of what a student writes — nothing is saved
 * anywhere, by design, so the browser's own unsaved-changes question is the whole protection:
 * a link to an information page opens in a new tab and the words stay; anything else that
 * would leave the page, and a reload, asks first. The audit walk navigated programmatically
 * (page.goto), which never shows that question, so the form read as unguarded; this test walks
 * the paths a person actually takes, with clicks, and pins them. Chromium only; skipped where
 * Playwright has no browser installed. Fictional text only.
 *
 * Correction, 15 November 2026 (publish set 3): the team sign-in sections below once expected the
 * header jug to leave the page, so the warning had to fire at the click. That was true when this
 * test was written; the owner's approved sign-in pop-up (preview v6, 14 November 2026; 180913b)
 * then made the jug open the sign-in pop-up over this page instead of leaving it, and the test
 * failed on the shipped tree from that day. The expectation was stale, not the guard: the jug no
 * longer leaves, so nothing is asked at the click and the words stay behind the pop-up; an actual
 * leaving — the reload pinned below — still asks first. The sections now pin both halves. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const WORDS = "A fictional half-written SPILL, kept only in this page.";

test("unsent words: information links keep them, leaving asks first, an empty form asks nothing", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const dialogs = [];
    let acceptNext = false;
    page.on("dialog", async (d) => { dialogs.push(d.type()); if (acceptNext) { acceptNext = false; await d.accept(); } else await d.dismiss(); });
    // The development notice, when it shows, is a page dialog with a Got It button; it appears on a fresh load.
    const dismissNotice = async () => {
      const gotIt = page.getByRole("button", { name: /got it/i });
      if (await gotIt.count()) { try { await gotIt.first().click({ timeout: 1500 }); } catch { /* the notice is not always shown */ } }
    };
    await page.goto(site.origin + "/");
    await dismissNotice();
    await page.locator("#spill-message").waitFor({ state: "visible" });
    await page.locator("#spill-email").fill("fictional.writer@wisc.edu");
    await page.locator("#spill-message").fill(WORDS);

    // An information page opens in a new tab; this page and its words are untouched, no question asked.
    const [popup] = await Promise.all([
      context.waitForEvent("page", { timeout: 5000 }).catch(() => null),
      page.getByRole("link", { name: "How It Works" }).first().click(),
    ]);
    assert.ok(popup, "the information page opened in a new tab");
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words survive an information link");
    assert.deepEqual(dialogs, [], "no question for an information link");
    await popup.close();

    // The team sign-in jug opens the sign-in pop-up over this page (the owner's preview v6): the
    // page is not left, no question is asked, and the words stay in the form behind the pop-up.
    await page.locator("a.login-icon").click();
    await page.locator("#signin-pop").waitFor({ state: "visible" });
    await page.waitForTimeout(600);
    assert.deepEqual(dialogs, [], "the sign-in pop-up asks nothing — the page is not left");
    assert.equal(page.url(), site.origin + "/", "still on the form with the pop-up open");
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words survive the sign-in pop-up");
    await page.locator("#signin-pop-close").click();
    await page.locator("#signin-pop").waitFor({ state: "hidden" });
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words survive closing the pop-up");

    // A reload asks first too (accepted here so the reload can complete and be observed).
    dialogs.length = 0;
    acceptNext = true;
    await page.reload();
    assert.ok(dialogs.includes("beforeunload"), "a reload asks first");
    await dismissNotice();
    await page.locator("#spill-message").waitFor({ state: "visible" });
    assert.equal(await page.locator("#spill-message").inputValue(), "", "past the question there is no copy — the warning is the protection, not a draft");

    // The address alone counts as unsent: it was half the loss the journey recorded. The jug
    // still only opens the pop-up, and the address is still there behind it.
    await page.locator("#spill-email").fill("fictional.writer@wisc.edu");
    dialogs.length = 0;
    await page.locator("a.login-icon").click();
    await page.locator("#signin-pop").waitFor({ state: "visible" });
    await page.waitForTimeout(600);
    assert.deepEqual(dialogs, [], "an address on its own: the pop-up asks nothing either");
    assert.equal(page.url(), site.origin + "/", "still on the form with the pop-up open");
    assert.equal(await page.locator("#spill-email").inputValue(), "fictional.writer@wisc.edu", "the address survives the sign-in pop-up");
    await page.locator("#signin-pop-close").click();
    await page.locator("#signin-pop").waitFor({ state: "hidden" });

    // Nothing in the form: leaving asks nothing — a reload goes through with no question.
    await page.locator("#spill-email").fill("");
    dialogs.length = 0;
    await page.reload();
    assert.deepEqual(dialogs, [], "an untouched form leaves freely");
    await dismissNotice();
    await page.locator("#spill-message").waitFor({ state: "visible" });
    assert.equal(await page.locator("#spill-message").inputValue(), "", "the reloaded form is empty");
  } finally {
    await browser.close();
  }
});
