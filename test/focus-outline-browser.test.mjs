/* The Focus Outline choice in a real browser (the owner, 30 November 2026, from his screenshot
 * of Today): clicking the page heading drew the site's 3px box around it. Now the box is off
 * by default — a click on the heading draws nothing, and the browser's own focus indication is
 * what remains — until the person turns on Focus Outline; then the box is theirs, in this tab
 * at once and on later sign-ins. The switch's only home is the Accessibility panel (the owner,
 * 3 December 2026: the Your Account card is gone), so this test drives the panel's switch,
 * #a11y-focus-outline — the same control test/a11y-panel-browser.test.mjs proves is the
 * account setting's one choice. Fictional people only. Skipped for a browser Playwright
 * hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site, cookie;
before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  cookie = await sessionFor("alex.moreno@example.org");
  await api("me.welcome.dismiss", {}, { cookie });        // the welcome pop-up is not this test's subject
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const outlineOf = (page, sel) => page.evaluate((s) => {
  const cs = getComputedStyle(document.querySelector(s));
  return { style: cs.outlineStyle, width: cs.outlineWidth };
}, sel);

/* Open the Accessibility panel and wait for its switch. The account sync registers once the
 * portal knows who is signed in; the caller waits for body.signed-in before opening, so a
 * toggle here is the account's choice, not a device-only one. */
async function openPanel(page) {
  await page.waitForSelector(".a11y-fab", { timeout: 20000 });
  await page.click(".a11y-fab");
  await page.waitForSelector("dialog.a11y-dialog[open]", { timeout: 10000 });
  await page.waitForSelector("#a11y-focus-outline", { timeout: 10000 });
}

/* The panel's account write is in flight from the browser; wait for it to land. */
async function accountFocusOutline(want) {
  for (let i = 0; i < 40; i++) {
    if ((await api("me", {}, { cookie })).focusOutline === want) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

test("no box on a click by default; the Accessibility panel switch brings it back, for that person (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie);
    await s.page.goto(`${site.origin}/portal/#/`);
    await s.page.waitForSelector("#page-title", { timeout: 20000 });
    await s.page.waitForFunction(() => document.body.classList.contains("signed-in"), null, { timeout: 20000 });

    // Off by default: no class on the body, and a mouse click on the heading draws no box.
    assert.equal(await s.page.evaluate(() => document.body.classList.contains("focus-outline-on")), false);
    await s.page.click("#page-title");
    const off = await outlineOf(s.page, "#page-title");
    assert.equal(off.style, "none", `clicking the heading drew a box: ${JSON.stringify(off)}`);

    // The Accessibility panel carries the switch, under its own label, off.
    await openPanel(s.page);
    const label = await s.page.textContent("label[for='a11y-focus-outline']");
    assert.match(label, /Stronger focus outline/);
    assert.equal(await s.page.isChecked("#a11y-focus-outline"), false);

    // Turn it on: the class lands at once, the account is written, and the same click now
    // draws the 3px box.
    await s.page.check("#a11y-focus-outline");
    await s.page.waitForFunction(() => document.body.classList.contains("focus-outline-on"), null, { timeout: 10000 });
    assert.equal(await accountFocusOutline(true), true, "the panel wrote the account setting");
    await s.page.keyboard.press("Escape");
    await s.page.goto(`${site.origin}/portal/#/`);
    await s.page.waitForSelector("#page-title", { timeout: 20000 });
    await s.page.click("#page-title");
    const on = await outlineOf(s.page, "#page-title");
    assert.equal(on.style, "solid", `with the setting on, the click drew no box: ${JSON.stringify(on)}`);
    assert.equal(on.width, "3px");

    // It is the server's answer, not this tab's: a fresh page in a fresh context shows it on.
    const s2 = await signedInPage(browser, cookie);
    await s2.page.goto(`${site.origin}/portal/#/`);
    await s2.page.waitForSelector("#page-title", { timeout: 20000 });
    assert.equal(await s2.page.evaluate(() => document.body.classList.contains("focus-outline-on")), true);
    await s2.context.close();

    // Turn it off again at the switch: the box goes away.
    await openPanel(s.page);
    assert.equal(await s.page.isChecked("#a11y-focus-outline"), true, "the panel switch shows the account's choice");
    await s.page.uncheck("#a11y-focus-outline");
    await s.page.waitForFunction(() => !document.body.classList.contains("focus-outline-on"), null, { timeout: 10000 });
    assert.equal(await accountFocusOutline(false), true, "the panel cleared the account setting");
    await s.page.keyboard.press("Escape");
    await s.page.goto(`${site.origin}/portal/#/`);
    await s.page.waitForSelector("#page-title", { timeout: 20000 });
    await s.page.click("#page-title");
    const offAgain = await outlineOf(s.page, "#page-title");
    assert.equal(offAgain.style, "none", `after turning it off, the click drew a box: ${JSON.stringify(offAgain)}`);
    await s.context.close();
  } finally { await browser.close(); }
});
