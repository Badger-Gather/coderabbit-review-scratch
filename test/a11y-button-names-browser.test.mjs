/* Button names on the public pages, measured on the rendered page (6 December 2026).
 *
 * Why this probe exists: the pa11y cross-check (ops/a11y-crosscheck.mjs, the second
 * accessibility engine) found the Development Mode sign-in pop-up's close button carrying
 * aria-label="" — no accessible name at all, which is worse than no label, because an
 * empty label overrides the button's content. The cause: home.js built that one button
 * from a portal-bundle key (portal.close) that the public bundle does not carry, so the
 * word resolved to nothing on every public page. Neither standing gate could see it:
 * the browser rig runs SPILL_ENV=test, where the dev pop-up is never built, and axe
 * skips the contents of a closed dialog. So this probe boots the app the way the dev
 * server does (SPILL_ENV=development, dev login on) and measures the page the
 * cross-check saw.
 *
 * What it measures, on the home page and the portal sign-in route (the two surfaces
 * that build the pop-up): every button whose aria-label attribute is present but
 * empty, and every button with no text of its own and no accessible name from
 * aria-label, aria-labelledby or title.
 *
 * Report only, like the button-rows probe and items 11–12 of ops/check.mjs: findings
 * are listed, never asserted — checks report, they never block (owner ruling,
 * 28 November 2026). The only assertions are that the probe really measured: the dev
 * pop-up was built, its close button was among the buttons measured, and the page
 * carried buttons at all — so an empty run cannot pass itself off as a clean one. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setTestEnv } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site;

before(async () => {
  db = await freshDatabase();
  // The dev pop-up exists only when the bundle says development (netlify/actions/public.mjs:
  // dev: config().isDevelopment), so boot this file's app the dev server's way.
  setTestEnv({ SPILL_ENV: "development", SPILL_DEV_LOGIN: "1" });
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  resetConfig();
  const { handle } = await loadApp();
  await seed();
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

/* Runs in the page: every button in the accessibility tree, with the pieces of its
 * accessible name (an aria-hidden button, like the logo that is the hidden admin door,
 * is out of the tree by design and is not measured). Plain data only. */
function measureButtons() {
  const path = (el) => {
    const parts = [];
    for (let n = el; n && n.nodeName !== "BODY" && parts.length < 5; n = n.parentElement) {
      parts.unshift(n.nodeName.toLowerCase() + (n.id ? `#${n.id}` : "") + (typeof n.className === "string" && n.className ? `.${n.className.trim().split(/\s+/).join(".")}` : ""));
    }
    return parts.join(" > ");
  };
  const hidden = (el) => { for (let n = el; n && n.nodeName !== "BODY"; n = n.parentElement) if (n.getAttribute && n.getAttribute("aria-hidden") === "true") return true; return false; };
  const contentName = (b) => (b.textContent || "").trim() || [...b.querySelectorAll("img")].map((i) => (i.getAttribute("alt") || "").trim()).filter(Boolean).join(" ");
  return [...document.querySelectorAll("button")].filter((b) => !hidden(b)).map((b) => {
    const label = b.getAttribute("aria-label");
    const by = b.getAttribute("aria-labelledby");
    const byText = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || "").join(" ").trim() : "";
    return {
      where: path(b),
      labelAttr: label,
      text: contentName(b),
      name: ((label ?? "").trim() || byText || contentName(b) || (b.getAttribute("title") || "").trim()),
      inDevDialog: !!b.closest("#signin-pop-dev dialog"),
    };
  });
}

const opts = { skip: skipUnless("chromium"), timeout: 300000 };

test("button names: no button on the public surfaces carries an empty label or no name", opts, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    let devCloseMeasured = false;
    let total = 0;
    for (const [name, target] of [["home", "/"], ["portal-signin", "/portal/#/signin"]]) {
      await page.goto(`${site.origin}${target}`);
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(900);
      const buttons = await page.evaluate(measureButtons);
      total += buttons.length;
      if (buttons.some((b) => b.inDevDialog)) devCloseMeasured = true;
      for (const b of buttons) {
        if (b.labelAttr !== null && b.labelAttr.trim() === "")
          console.log(`button-names [${name}] empty aria-label: ${b.where}`);
        else if (!b.text && !b.name)
          console.log(`button-names [${name}] no accessible name: ${b.where}`);
      }
    }
    assert.ok(devCloseMeasured, "the Development Mode pop-up was built and its dialog buttons were measured");
    assert.ok(total > 10, `buttons were measured (${total})`);
    await context.close();
  } finally { await browser.close(); }
});
