/* The error pop-up (17 November 2026, the owner's direction: "When you get any error on SPILL it
 * should appear as a pop up, so you can confirm the error, so it doesn't get hidden above"):
 * lib/error-popup.js, driven here on the public write-a-SPILL form — a failed send opens the
 * pop-up with the error's own words and the form's retry line, the focus sits on its button,
 * Escape and the button both dismiss it, and the words written are given back. Two errors raised
 * together appear one at a time, in the order they arrived, none dropped and none stacked.
 * The portal's own send failures are pinned in forms-browser.test.mjs. Chromium only; skipped
 * where Playwright has no browser installed. Fictional text only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TRAINEE = "jules.bennett@example.org";   // any signed-in session: the rig's API hooks ride on it
const WORDS = "A fictional SPILL whose send is made to fail, to see the error pop-up.";
let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  // Cloudflare's test key stands in through the site key. It used to ride on testing mode, but
  // since 24 November 2026 testing mode puts the break notice over this form, so the form is
  // driven here with testing off and the test key named as the key instead.
  process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(TRAINEE);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const unexpected = (errors) => errors.filter((e) => !/Failed to load resource/.test(e));

test("a failed SPILL send opens the error pop-up, and two errors queue in order", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie, { width: 1280, height: 900 });
    const { page, errors } = s;
    page.setDefaultTimeout(10000);
    await page.goto(site.origin + "/");
    await page.locator("#spill-message").waitFor({ state: "visible" });
    // An announcement pop-up, when the seed carries one, is waited on itself rather than given a
    // fixed beat: the first opens when the page presents it, and each one queued behind it opens
    // a moment after the last one closes, so wait for one to be open, dismiss it, and look
    // again until none opens.
    let beat = 10000;   // the first pop-up rides on the page's own loading
    for (let n = 0; n < 10; n++) {
      const opened = await page.locator("dialog.ann-dialog[open]").first()
        .waitFor({ state: "visible", timeout: beat }).then(() => true, () => false);
      if (!opened) break;
      beat = 2000;      // one queued behind it follows within a moment of this one closing
      for (const d of await page.$$("dialog[open]:not(.error-dialog)")) await d.press("Escape").catch(() => {});
      await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "detached", timeout: beat }).catch(() => {});
    }

    await page.locator("#spill-email").fill("fictional.writer@wisc.edu");
    await page.locator("#spill-message").fill(WORDS);
    await page.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });

    /* The send fails at the server: the pop-up carries the error's words and the form's retry line. */
    s.hooks["intake.submit"] = () => ({ json: { ok: false, code: "server.error" } });
    await page.locator("#spill-submit").click();
    const pop = page.locator("dialog.error-dialog[open]");
    await pop.waitFor();
    const body = await pop.locator(".error-popup-body").textContent();
    assert.match(body, /Something went wrong on our side/, "the error's own words are in the pop-up");
    assert.match(body, /try again/i, "and the form's retry line with them");
    assert.equal(await page.evaluate(() => !!document.activeElement.closest("dialog.error-dialog")), true,
      "the focus is on the pop-up's button");
    await page.keyboard.press("Escape");
    await pop.waitFor({ state: "detached" });
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words written are given back");

    /* The button dismisses it too. (A failed send resets the captcha, as it always has.) */
    await page.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await page.locator("#spill-submit").click();
    await pop.waitFor();
    await pop.getByRole("button", { name: /got it/i }).click();
    await pop.waitFor({ state: "detached" });

    /* Two errors together: one pop-up at a time, in order, none dropped. */
    await page.evaluate(async () => {
      const m = await import("/assets/js/lib/error-popup.js");
      window.__seen = [];
      window.__first = m.errorPopup("First fictional error").then(() => window.__seen.push("first"));
      window.__second = m.errorPopup("Second fictional error").then(() => window.__seen.push("second"));
    });
    await pop.waitFor();
    assert.match(await pop.locator(".error-popup-body").textContent(), /First fictional error/);
    assert.equal(await page.locator("dialog.error-dialog").count(), 1, "only one pop-up exists at a time");
    await pop.getByRole("button", { name: /got it/i }).click();
    await page.waitForFunction(() => document.querySelector("dialog.error-dialog .error-popup-body")?.textContent.includes("Second fictional error"));
    await page.keyboard.press("Escape");
    await pop.waitFor({ state: "detached" });
    await page.waitForFunction(() => window.__seen.length === 2);
    assert.deepEqual(await page.evaluate(() => window.__seen), ["first", "second"], "both were confirmed, in order");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  } finally { await browser.close(); }
});
