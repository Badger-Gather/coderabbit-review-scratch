/* The break-mode form (the owner, 7 December 2026): while SPILL is on a break, the homepage
 * form keeps its whole shape — the email field, the "What's on your mind?" box, the human
 * check, the SPILL button and the terms line all stand, and a visitor can type into the
 * fields — but pressing SPILL sends nothing at all: no request leaves the page, nothing is
 * stored, the words stay in the box, and the break notice jiggles so the eye goes to it.
 * The "What's on your mind?" prompt itself does not show on a break — the notice stands in
 * its place in the thread (the owner's correction, later the same day); the last case pins
 * the prompt showing again when intake is open.
 * A visitor who asks for less motion gets no jiggle: the notice is scrolled into view and
 * outlined for a moment instead. On the tree before this change the break took the send
 * parts away (hidden, the box read-only), so the first case fails there at the first fill.
 * Chromium only; skipped where Playwright has no browser installed. Fictional text only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site;
const WORDS = "A fictional SPILL written during the break, long enough to matter.";

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  // Cloudflare's test key stands in through the site key (as in home-motion-browser):
  // the human check renders and passes itself, so the form's shape is complete.
  process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("intake.break", true);
  await setSettingRaw("intake.break_until", "2027-01-19");
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

/* A recorder installed before the page's own scripts: every 20ms it notes whether the
 * break notice carries an animation. Latched, so a finished jiggle still counts; a case
 * resets the latch just before pressing SPILL, so only the press can set it. */
const RECORDER = () => {
  window.__jiggle = { note: false };
  setInterval(() => {
    const el = document.querySelector("#break-note");
    if (el && el.getAnimations().length) window.__jiggle.note = true;
  }, 20);
};

async function openBreakHome(browser, { reducedMotion }) {
  const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago", reducedMotion });
  await context.addInitScript(RECORDER);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const apiRequests = [];
  page.on("request", (r) => { if (r.url().includes("/api/")) apiRequests.push(r.url()); });
  await page.goto(site.origin + "/");
  await page.locator("#break-note").waitFor({ state: "visible" });
  return { context, page, apiRequests };
}

/* An announcement pop-up, when the seed carries one, is dismissed first (the pattern in
 * home-motion-browser), so it never sits over the form. */
async function dismissPopups(page) {
  for (let n = 0; n < 10; n++) {
    const opened = await page.locator("dialog.ann-dialog[open]").first()
      .waitFor({ state: "visible", timeout: n === 0 ? 10000 : 2000 }).then(() => true, () => false);
    if (!opened) break;
    for (const d of await page.$$("dialog[open]:not(.error-dialog)")) await d.press("Escape").catch(() => {});
    await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  }
}

test("on a break: the whole form stands and can be filled in, SPILL sends nothing, and the notice jiggles", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, apiRequests } = await openBreakHome(browser, { reducedMotion: "no-preference" });
    await dismissPopups(page);
    // (a) The form's whole shape stands, in its break look, and accepts typing.
    assert.match(await page.locator("#break-note h3").innerText(), /break/i, "the break notice stands over the form");
    for (const sel of ["#spill-email", "#spill-message", "#captcha", "#spill-submit", "#spill-agree"]) {
      await page.locator(sel).waitFor({ state: "visible" });
    }
    assert.equal(await page.locator("#spill-message").evaluate((el) => el.readOnly), false, "the box can be written in");
    // The prompt does not show on a break: the notice stands in its place in the thread,
    // between the email row and the writing box, where the prompt sits when intake is open.
    const layout = await page.evaluate(() => {
      const rect = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return { top: b.top, bottom: b.bottom, height: b.height }; };
      const promptEl = document.querySelector("#spill-message-prompt");
      // "Not shown" the way the site's own checks read it: the visually-hidden class, clipped
      // to nothing — the label paints nothing and takes no room in the thread.
      const promptPutAway = promptEl.classList.contains("visually-hidden")
        && getComputedStyle(promptEl).clip === "rect(0px, 0px, 0px, 0px)";
      return { email: rect("#email-field"), note: rect("#break-note"), promptPutAway, box: rect("#spill-message") };
    });
    assert.ok(layout.promptPutAway, "the 'What's on your mind?' prompt is not shown on a break");
    assert.ok(layout.note.height > 0, "the break notice stands in the thread");
    assert.ok(layout.note.top > layout.email.bottom && layout.note.bottom < layout.box.top,
      "the notice stands where the prompt sits: between the email row and the writing box");
    await page.locator("#spill-email").fill("fictional.break@wisc.edu");
    await page.locator("#spill-message").fill(WORDS);
    assert.equal(await page.locator("#spill-email").inputValue(), "fictional.break@wisc.edu");
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS);
    // (b) Pressing SPILL: no request leaves, no navigation, the words stay put.
    const before = apiRequests.length;
    const url = page.url();
    await page.evaluate(() => { window.__jiggle.note = false; });
    await page.locator("#spill-submit").click();
    await page.waitForTimeout(1200);
    assert.equal(apiRequests.length, before, "pressing SPILL sent no request");
    assert.equal(page.url(), url, "and went nowhere");
    assert.equal(await page.locator("#spill-email").inputValue(), "fictional.break@wisc.edu", "the email stays in its field");
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words stay in the box");
    assert.equal(await page.locator("#success").count(), 0, "nothing was received");
    // (c) The notice jiggled.
    assert.equal(await page.evaluate(() => window.__jiggle.note), true, "the break notice jiggled");
  } finally { await browser.close(); }
});

test("on a break with reduced motion: no jiggle — the notice is outlined instead", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, apiRequests } = await openBreakHome(browser, { reducedMotion: "reduce" });
    await dismissPopups(page);
    await page.locator("#spill-email").fill("fictional.still@wisc.edu");
    await page.locator("#spill-message").fill(WORDS);
    const before = apiRequests.length;
    await page.evaluate(() => { window.__jiggle.note = false; });
    await page.locator("#spill-submit").click();
    await page.waitForFunction(() => document.querySelector("#break-note").classList.contains("is-flagged"), null, { timeout: 5000 });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__jiggle.note), false, "the notice never moved");
    assert.equal(apiRequests.length, before, "and pressing SPILL still sent no request");
    assert.equal(await page.locator("#spill-message").inputValue(), WORDS, "the words stay in the box");
  } finally { await browser.close(); }
});

test("when intake is open: the prompt shows and no break notice stands", { skip: skipUnless("chromium") }, async () => {
  await setSettingRaw("intake.break", false);
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(site.origin + "/");
    await page.locator("#spill-message-prompt").waitFor({ state: "visible" });
    assert.match(await page.locator("#spill-message-prompt").innerText(), /what's on your mind/i, "the prompt shows when intake is open");
    assert.equal(await page.locator("#break-note").isHidden(), true, "and the break notice does not stand");
  } finally { await browser.close(); await setSettingRaw("intake.break", true); }
});
