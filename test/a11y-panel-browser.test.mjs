/* Accessibility settings in a real browser (the owner, 30 November 2026): the floating button
 * in the far bottom-left, clear of the Safety Exit in the bottom right; the panel as a dialog
 * (focus in, Escape out, focus back to the opener); choices applying at once and persisting on
 * the device across a reload; the footer's Accessibility link opening the same panel; and the
 * panel's focus-outline switch being the account's Focus Outline — one choice whose only
 * control is this panel (Your Account carries no switch; the owner, 3 December 2026),
 * written to the account while signed in and to the device always. Fictional people only.
 * Skipped for a browser Playwright hasn't installed. */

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
  await api("me.welcome.dismiss", {}, { cookie });
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const boxesOverlap = (a, b) => a && b && a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

test("the floating button, the panel, persistence, and the Safety Exit staying clickable (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${site.origin}/`);
    await page.waitForSelector(".a11y-fab", { timeout: 20000 });

    // The button: bottom-left, named, and clear of the Safety Exit in the bottom right.
    const fabBox = await page.locator(".a11y-fab").boundingBox();
    const exitBox = await page.locator(".safety-exit").boundingBox();
    assert.ok(fabBox && exitBox, "both buttons are on the page");
    assert.ok(fabBox.x < 40, `the button sits at the far left (x=${fabBox.x})`);
    assert.ok(exitBox.x > 1280 - exitBox.width - 40, "the Safety Exit still sits at the far right");
    assert.equal(boxesOverlap(fabBox, exitBox), false, "the two never overlap");
    assert.equal(await page.getByRole("button", { name: "Accessibility settings" }).count(), 1);

    // The footer's Accessibility link opens the panel, not the statement pop-up.
    await page.click('footer a[data-copy="home.footer.accessibility"]');
    await page.waitForSelector("dialog.a11y-dialog[open]", { timeout: 10000 });
    assert.equal(await page.evaluate(() => document.activeElement.closest("dialog.a11y-dialog") !== null), true, "focus moved into the panel");

    // With the panel open, the Safety Exit lives inside it (kept on top) and is the topmost
    // element at its own centre — a press can land on it.
    const exitInPanel = await page.evaluate(() => {
      const exit = document.querySelector(".safety-exit");
      const dialog = document.querySelector("dialog.a11y-dialog[open]");
      if (!exit || !dialog || !dialog.contains(exit)) return false;
      const r = exit.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!hit && (hit === exit || exit.contains(hit));
    });
    assert.equal(exitInPanel, true, "the Safety Exit stays clickable while the panel is open");

    // Choices apply at once and persist on the device.
    await page.check('dialog.a11y-dialog input[name="a11y-text"][value="150"]');
    await page.waitForFunction(() => document.documentElement.classList.contains("a11y-text-150"));
    await page.check("#a11y-underline");
    await page.waitForFunction(() => document.documentElement.classList.contains("a11y-underline"));
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("spill-a11y-v1")));
    assert.equal(stored.textSize, 150);
    assert.equal(stored.underlineLinks, true);
    assert.match(await page.textContent("dialog.a11y-dialog .a11y-status"), /saved on this device/i);

    // Escape closes, and focus returns to the opener (the footer link).
    await page.keyboard.press("Escape");
    await page.waitForSelector("dialog.a11y-dialog[open]", { state: "detached", timeout: 10000 }).catch(async () => {
      assert.equal(await page.locator("dialog.a11y-dialog[open]").count(), 0);
    });
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.copy), "home.footer.accessibility");

    // A reload keeps the choices (the head script applies them before paint; the class is here).
    await page.reload();
    await page.waitForSelector(".a11y-fab", { timeout: 20000 });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("a11y-text-150")), true);

    // Reset clears the device store and the classes.
    await page.click(".a11y-fab");
    await page.waitForSelector("dialog.a11y-dialog[open]", { timeout: 10000 });
    await page.click("dialog.a11y-dialog .a11y-reset");
    await page.waitForFunction(() => localStorage.getItem("spill-a11y-v1") === null);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("a11y-text-150")), false);
    await context.close();
  } finally { await browser.close(); }
});

test("the panel's focus-outline switch and the account setting are one choice (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    assert.equal((await api("me", {}, { cookie })).focusOutline, false, "off by default on the account");
    const s = await signedInPage(browser, cookie);
    await s.page.goto(`${site.origin}/portal/#/`);
    await s.page.waitForSelector(".a11y-fab", { timeout: 20000 });
    // The account sync registers once the portal knows who is signed in (renderChrome);
    // wait for that — a signed-out-speed click would be a device-only choice by design.
    await s.page.waitForSelector("#page-title", { timeout: 20000 });
    await s.page.waitForFunction(() => document.body.classList.contains("signed-in"), null, { timeout: 20000 });

    // Turn it on in the panel: the account is written, the device store agrees, the box is on.
    await s.page.click(".a11y-fab");
    await s.page.waitForSelector("dialog.a11y-dialog[open]", { timeout: 10000 });
    assert.equal(await s.page.isChecked("#a11y-focus-outline"), false);
    await s.page.check("#a11y-focus-outline");
    await s.page.waitForFunction(() => document.body.classList.contains("focus-outline-on"), null, { timeout: 10000 });
    await s.page.waitForFunction(() => (JSON.parse(localStorage.getItem("spill-a11y-v1") || "{}").focusOutline === true), null, { timeout: 10000 });
    // The panel's account write is in flight from the browser; wait for it to land.
    let landed = false;
    for (let i = 0; i < 40 && !landed; i++) { landed = (await api("me", {}, { cookie })).focusOutline === true; if (!landed) await new Promise((r) => setTimeout(r, 250)); }
    assert.equal(landed, true, "the panel wrote the account setting");
    await s.page.keyboard.press("Escape");

    // Your Account carries no focus-outline switch: the panel is the only control, and the
    // choice it wrote is still the account's choice, readable on the account itself.
    await s.page.goto(`${site.origin}/portal/#/account`);
    await s.page.waitForFunction(() => document.querySelector("#page-title")?.textContent.trim() === "Your Account", null, { timeout: 20000 });
    assert.equal(await s.page.locator("#focus-outline").count(), 0, "no focus-outline switch on Your Account");

    // Turning it off in the panel clears the account and the device too.
    await s.page.click(".a11y-fab");
    await s.page.waitForSelector("dialog.a11y-dialog[open]", { timeout: 10000 });
    assert.equal(await s.page.isChecked("#a11y-focus-outline"), true, "the panel switch shows the account's choice");
    await s.page.uncheck("#a11y-focus-outline");
    await s.page.waitForFunction(() => !document.body.classList.contains("focus-outline-on"), null, { timeout: 10000 });
    await s.page.waitForFunction(() => (JSON.parse(localStorage.getItem("spill-a11y-v1") || "{}").focusOutline === false), null, { timeout: 10000 });
    let cleared = false;
    for (let i = 0; i < 40 && !cleared; i++) { cleared = (await api("me", {}, { cookie })).focusOutline === false; if (!cleared) await new Promise((r) => setTimeout(r, 250)); }
    assert.equal(cleared, true, "the panel cleared the account setting");
    await s.context.close();
  } finally { await browser.close(); }
});
