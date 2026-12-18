/* Homepage form motion and SPILL's own Reduce Motion setting (the form-conversation fix,
 * 6 December 2026): home.js's motion guard once read only the system setting, so a visitor
 * who chose Reduce Motion in SPILL's own panel — carried by the a11y-reduce-motion class
 * on <html> — still got the conversation animations on the homepage form (and on /embed/,
 * which runs the same code). The guard now reads both, the way the shared form sheet
 * (lib/form-flow.js) always did. These cases pin it: the site's setting on with the system
 * setting off stills the prompt's arrival, the send flight and the reply's arrival, while
 * the form itself works exactly as before; with neither on, all three move. Chromium only;
 * skipped where Playwright has no browser installed. Fictional text only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site;
const WORDS = "A fictional SPILL written to watch the form move, or not.";

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  // Cloudflare's test key stands in through the site key (as in embed-browser):
  // testing mode stays off, so the form is live rather than on its break.
  process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

/* A recorder installed before the page's own scripts: every 20ms it notes whether the
 * prompt, the sent bubble or the reply carries an animation, and the prompt's lowest
 * opacity seen. Latched, so a finished animation still counts as having run. */
const RECORDER = () => {
  window.__motion = { prompt: false, promptMinOpacity: 1, out: false, reply: false };
  const watch = (sel, key, opKey) => {
    setInterval(() => {
      const el = document.querySelector(sel);
      if (!el) return;
      if (el.getAnimations().length) window.__motion[key] = true;
      if (opKey) {
        const op = parseFloat(getComputedStyle(el).opacity);
        if (!Number.isNaN(op) && op < window.__motion[opKey]) window.__motion[opKey] = op;
      }
    }, 20);
  };
  watch("#spill-message-prompt", "prompt", "promptMinOpacity");
  watch(".bubble-out", "out");
  watch(".success-reply", "reply");
};

/* The system setting is off in both cases (no-preference): the only difference between
 * them is SPILL's own setting, stored the way the panel stores it, before the page loads. */
async function openHome(browser, { siteSetting }) {
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago", reducedMotion: "no-preference" });
  if (siteSetting) {
    await context.addInitScript(() => {
      try { localStorage.setItem("spill-a11y-v1", JSON.stringify({ v: 1, motion: "reduce" })); } catch { /* no storage: the class simply never lands */ }
    });
  }
  await context.addInitScript(RECORDER);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(site.origin + "/");
  await page.locator("#spill-message").waitFor({ state: "visible" });
  return { context, page };
}

/* An announcement pop-up, when the seed carries one, is dismissed first (the pattern in
 * embed-browser), so it never sits over the form. */
async function dismissPopups(page) {
  for (let n = 0; n < 10; n++) {
    const opened = await page.locator("dialog.ann-dialog[open]").first()
      .waitFor({ state: "visible", timeout: n === 0 ? 10000 : 2000 }).then(() => true, () => false);
    if (!opened) break;
    for (const d of await page.$$("dialog[open]:not(.error-dialog)")) await d.press("Escape").catch(() => {});
    await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  }
}

async function sendTheSpill(page, email) {
  await page.locator("#spill-email").fill(email);
  await page.locator("#spill-message").fill(WORDS);
  await page.waitForSelector('#captcha[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
  await page.locator("#spill-submit").click();
  await page.locator("#success").waitFor({ state: "visible" });
}

test("SPILL's own Reduce Motion setting stills the homepage form, system setting off", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await openHome(browser, { siteSetting: true });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("a11y-reduce-motion")), true,
      "the site's own setting reached the page as its class");
    assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), false,
      "the system setting is off — the case the guard used to miss");
    await dismissPopups(page);
    await page.locator("#spill-message-prompt").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    let seen = await page.evaluate(() => window.__motion);
    assert.equal(seen.prompt, false, "the prompt never animated");
    assert.equal(seen.promptMinOpacity, 1, "the prompt was simply there, at full opacity");
    await sendTheSpill(page, "fictional.motion@wisc.edu");
    await page.waitForTimeout(800);
    seen = await page.evaluate(() => window.__motion);
    assert.equal(seen.out, false, "the sent words never flew");
    assert.equal(seen.reply, false, "the reply never animated in — and the send itself still landed");
  } finally { await browser.close(); }
});

test("with no reduced-motion request anywhere, the homepage form moves like a conversation", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await openHome(browser, { siteSetting: false });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("a11y-reduce-motion")), false,
      "no site setting is in force");
    assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), false,
      "and the system setting is off too");
    await dismissPopups(page);
    await page.locator("#spill-message-prompt").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.__motion.prompt, null, { timeout: 5000 });
    await sendTheSpill(page, "fictional.moving@wisc.edu");
    await page.waitForFunction(() => window.__motion.out && window.__motion.reply, null, { timeout: 5000 });
  } finally { await browser.close(); }
});
