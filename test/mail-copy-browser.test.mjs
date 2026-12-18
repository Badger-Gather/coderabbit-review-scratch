/* Email links in the portal, in a real browser (the owner, 12 November 2026): a press copies the address and
 * opens the pop-up instead of a mail program; Copy again copies again; Open in mail app keeps the link's whole
 * mailto: href; Escape gives the focus back; a press elsewhere closes it. Where copying can't happen, the
 * pop-up says so and offers the address in a field, selected. Fictional accounts only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const AD = "priya.natarajan@example.org";   // an Associate Director: the Directory is hers to read, like everyone's
let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  cookie = await sessionFor(AD);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

async function directoryPage(browser) {
  const { context, page, errors } = await signedInPage(browser, cookie);
  await page.goto(`${site.origin}/portal/#/directory`);
  await page.waitForSelector(".person-card-email", { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  return { context, page, errors };
}

const popShown = (page) => page.waitForSelector(".mail-copy-pop:not([hidden])", { timeout: 5000 });
const popHidden = (page) => page.waitForFunction(() => document.querySelector(".mail-copy-pop")?.hidden === true, null, { timeout: 5000 });

const popState = (page) => page.evaluate(() => {
  const pop = document.querySelector(".mail-copy-pop");
  if (!pop) return { found: false };
  const r = pop.getBoundingClientRect();
  return { found: true, hidden: pop.hidden, left: r.left, right: r.right, vw: innerWidth,
    note: pop.querySelector(".mail-copy-note")?.textContent.trim(),
    addr: pop.querySelector(".mail-copy-addr")?.textContent ?? pop.querySelector(".mail-copy-addr-input")?.value ?? null,
    openHref: pop.querySelector(".mail-copy-open")?.getAttribute("href"),
    copyLabel: pop.querySelector(".mail-copy-copy")?.getAttribute("aria-label"),
    copyTitle: pop.querySelector(".mail-copy-copy")?.getAttribute("title"),
    openLabel: pop.querySelector(".mail-copy-open")?.getAttribute("aria-label"),
    rowIcons: pop.querySelectorAll(".mail-copy-row svg").length,
    focusIn: pop.contains(document.activeElement) };
});

/* Copying sabotaged in the page before the portal loads: the Clipboard API refuses, and (with `exec` false)
 * the older copy command refuses too. Each refusal is installed on its own, so one failing can't disarm the
 * other and leave the copy working — the first draft of this test did exactly that and "copied" honestly. */
const DENY_COPY = (exec) => {
  const deny = () => Promise.reject(new Error("denied"));
  try { if (navigator.clipboard) navigator.clipboard.writeText = deny; } catch { /* the defineProperty below */ }
  try { Object.defineProperty(navigator, "clipboard", { value: { writeText: deny }, configurable: true }); } catch { /* already refusing */ }
  if (!exec) document.execCommand = () => false;
};

test("a press copies, the pop-up offers the choice, Escape returns the focus (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, errors } = await directoryPage(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: site.origin });
    const link = page.locator(".person-card-email").first();
    const href = await link.getAttribute("href");
    assert.ok(href.startsWith("mailto:"), `the link is a real mailto: (${href})`);
    const address = href.slice("mailto:".length);

    await link.click();
    await popShown(page);
    let s = await popState(page);
    assert.equal(s.note, "Email address copied", JSON.stringify(s));
    assert.equal(s.addr, address);
    assert.equal(s.openHref, href, "Open in mail app keeps the whole href");
    assert.equal(s.copyLabel, "Copy again");
    assert.equal(s.copyTitle, "Copy again", "the copy button's name is also its tooltip");
    assert.equal(s.openLabel, "Open in mail app");
    assert.equal(s.rowIcons, 2, "both actions are icons, side by side in the one row");
    assert.equal(s.focusIn, true, "the focus moves into the pop-up");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address, "the address is on the clipboard");
    assert.equal(await link.getAttribute("href"), href, "the href itself is untouched");

    await page.evaluate(() => navigator.clipboard.writeText("something else"));
    await page.click(".mail-copy-copy");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), address, "Copy again copies again");

    await page.keyboard.press("Escape");
    await popHidden(page);
    assert.equal(await link.evaluate((el) => document.activeElement === el), true, "Escape gives the focus back to the link");

    await link.click();
    await popShown(page);
    await page.click("h1");
    await popHidden(page);

    // A mailto: with a subject: the address alone is copied, the whole href is kept for the mail program.
    await page.evaluate(() => {
      const a = document.createElement("a");
      a.href = "mailto:someone@example.org?subject=Hello%20there";
      a.textContent = "Email someone";
      a.id = "mail-copy-probe";
      document.querySelector("#main").appendChild(a);
    });
    await page.click("#mail-copy-probe");
    await popShown(page);
    s = await popState(page);
    assert.equal(s.addr, "someone@example.org", JSON.stringify(s));
    assert.equal(s.openHref, "mailto:someone@example.org?subject=Hello%20there");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "someone@example.org");
    await page.keyboard.press("Escape");
    await popHidden(page);

    // On a phone the pop-up sits wholly on screen.
    await page.setViewportSize({ width: 390, height: 844 });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await popShown(page);
    s = await popState(page);
    assert.ok(s.left >= 0 && s.right <= s.vw, `wholly on screen at 390px: ${JSON.stringify(s)}`);

    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});

test("where the Clipboard API refuses, the older copy still lands (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, errors } = await signedInPage(browser, cookie);
    await page.addInitScript(DENY_COPY, true);
    await page.goto(`${site.origin}/portal/#/directory`);
    await page.waitForSelector(".person-card-email", { timeout: 15000 });
    await page.locator(".person-card-email").first().click();
    await popShown(page);
    const s = await popState(page);
    assert.equal(s.note, "Email address copied", `the selected-field copy reports honestly: ${JSON.stringify(s)}`);
    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});

test("where copying can't happen, the pop-up says so and offers the address selected (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, errors } = await signedInPage(browser, cookie);
    await page.addInitScript(DENY_COPY, false);
    await page.goto(`${site.origin}/portal/#/directory`);
    await page.waitForSelector(".person-card-email", { timeout: 15000 });
    const link = page.locator(".person-card-email").first();
    const address = (await link.getAttribute("href")).slice("mailto:".length);
    await link.click();
    await popShown(page);
    let s = await popState(page);
    assert.equal(s.note, "Copy the address", `no claim of a copy that didn't happen: ${JSON.stringify(s)}`);
    assert.equal(s.addr, address);
    assert.equal(s.copyLabel, "Copy", "not 'Copy again' for a copy that never happened");
    const sel = await page.evaluate(() => { const i = document.querySelector(".mail-copy-addr-input"); return i && { a: i.selectionStart, b: i.selectionEnd, n: i.value.length, focused: document.activeElement === i }; });
    assert.deepEqual(sel, { a: 0, b: address.length, n: address.length, focused: true }, "the address is in a field, selected, ready to copy by hand");
    await page.click(".mail-copy-copy");
    s = await popState(page);
    assert.equal(s.note, "Copy the address", "pressing Copy while copying is impossible still claims nothing");
    await page.keyboard.press("Escape");
    await popHidden(page);
    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});

test("the pop-up opens and closes with the focus returned (webkit)", { skip: skipUnless("webkit") }, async () => {
  const browser = await playwright.webkit.launch();
  try {
    const { context, page, errors } = await directoryPage(browser);
    const link = page.locator(".person-card-email").first();
    await link.click();
    await popShown(page);
    const s = await popState(page);
    assert.ok(["Email address copied", "Copy the address"].includes(s.note), `a truthful note: ${JSON.stringify(s)}`);
    assert.equal(s.openHref, await link.getAttribute("href"));
    await page.keyboard.press("Escape");
    await popHidden(page);
    assert.equal(await link.evaluate((el) => document.activeElement === el), true, "Escape gives the focus back");
    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});

/* The self-close clock (the owner, 12 November 2026): left alone, the pop-up closes by itself after six
 * seconds; hovering over it, or keyboard focus on one of its controls, pauses the count; a press inside
 * stops the clock for good, and scrolling away closes it even then. The clock is a real six seconds, so
 * these tests take their time on purpose rather than pretend a shorter one. */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const popVisible = (page) => page.evaluate(() => { const p = document.querySelector(".mail-copy-pop"); return !!p && !p.hidden; });
const popGone = (page, timeout) => page.waitForFunction(() => document.querySelector(".mail-copy-pop")?.hidden === true, null, { timeout });

test("left alone, the pop-up closes by itself in about six seconds; a hover or keyboard focus holds it (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, errors } = await directoryPage(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: site.origin });
    const link = page.locator(".person-card-email").first();

    // Untouched: still there at three and a half seconds, gone by itself at about six.
    await link.click();
    await popShown(page);
    const t0 = Date.now();
    await wait(3500);
    assert.equal(await popVisible(page), true, "still open at three and a half seconds");
    await popGone(page, 7000);
    const elapsed = Date.now() - t0;
    assert.ok(elapsed >= 5000 && elapsed <= 11000, `it closed by itself at ${elapsed}ms — about six seconds, not sooner`);

    // Hovering holds it past the six seconds; moving away resumes the count with what was left.
    await link.click();
    await popShown(page);
    await page.hover(".mail-copy-pop");
    await wait(7000);
    assert.equal(await popVisible(page), true, "hovering holds it past six seconds");
    await page.mouse.move(5, 5);
    await popGone(page, 9000);

    // Keyboard focus on a control inside holds it too.
    await link.click();
    await popShown(page);
    await page.keyboard.press("Tab");
    const landed = await page.evaluate(() => document.activeElement?.className || "");
    assert.match(String(landed), /mail-copy/, `Tab lands on a control inside the pop-up (${landed})`);
    await wait(7000);
    assert.equal(await popVisible(page), true, "focus inside holds it past six seconds");
    await page.keyboard.press("Escape");
    await popHidden(page);

    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});

test("a press inside stops the clock for good; scrolling away still closes it; the × closes it at once (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page, errors } = await directoryPage(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: site.origin });
    const link = page.locator(".person-card-email").first();

    await link.click();
    await popShown(page);
    await page.click(".mail-copy-copy");   // Copy again: the reader takes the pop-up up
    await wait(7000);
    assert.equal(await popVisible(page), true, "a press inside stops the clock — still open at seven seconds");

    // Scrolling away closes it even so.
    await page.mouse.move(640, 500);
    await page.mouse.wheel(0, 900);
    await page.evaluate(() => { window.scrollTo(0, 900); const m = document.querySelector("#main"); if (m) m.scrollTop = 900; });
    await popHidden(page);

    // The × closes it at once, clock or no clock.
    await link.click();
    await popShown(page);
    const t0 = Date.now();
    await page.click(".mail-copy-x");
    await popHidden(page);
    assert.ok(Date.now() - t0 < 3000, "the × closes it straight away");

    assert.deepEqual(errors, [], "no script errors");
    await context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
});
