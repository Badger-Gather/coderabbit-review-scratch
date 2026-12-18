/* The ⋯ menus in a real browser, Chromium and WebKit (Safari's engine), at 320, 390 and 1280 pixels wide: every page
 * menu opens wholly on screen at its full width, takes the focus, and gives it back to its button on Escape; on a phone
 * the header's panels span the header. Until this test a phone-only rule took the page menus' anchor away with the
 * header's (portal.css › `.portal-tools .tool`), so the section menu under the header opened off the left edge.
 * Fictional accounts only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const AD = "priya.natarajan@example.org";   // sees Supporters, whose page has a menu in the section bar, the view tabs and the list
let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  cookie = await sessionFor(AD);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

/* Where a button's panel is, whether it has the focus, and whether the page now scrolls sideways. */
const panelOf = (btn) => btn.evaluate((b) => {
  const p = b.parentElement.querySelector(":scope > .popover");
  const r = p.getBoundingClientRect();
  return { left: r.left, right: r.right, width: r.width, shown: !p.hidden && r.width > 0, focusIn: p.contains(document.activeElement),
    sideways: document.documentElement.scrollWidth > innerWidth, vw: innerWidth };
});

for (const name of ["chromium", "webkit"]) {
  test(`every ⋯ menu opens on screen and gives the focus back (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, errors } = await signedInPage(browser, cookie);
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${site.origin}/portal/#/applicants`);
        await page.waitForSelector("#subnav .menu-btn", { timeout: 15000 });
        await page.waitForLoadState("networkidle");
        for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});

        const menus = page.locator(".page-menu-wrap > .menu-btn:visible");
        const n = await menus.count();
        assert.ok(n >= 2, `the section bar and the page have menus at ${width} (${n})`);
        for (let i = 0; i < n; i++) {
          const btn = menus.nth(i);
          await btn.scrollIntoViewIfNeeded(); await btn.focus(); await page.keyboard.press("Enter");
          await page.waitForFunction((el) => el.getAttribute("aria-expanded") === "true", await btn.elementHandle());
          const p = await panelOf(btn);
          const where = `page menu ${i} at ${width}: ${JSON.stringify(p)}`;
          assert.ok(p.shown, where);
          assert.ok(p.left >= 0 && p.right <= p.vw, `on screen, ${where}`);
          assert.ok(p.width >= Math.min(300, p.vw - 24) - 1, `its full width, ${where}`);
          assert.ok(p.focusIn, `the focus moves in, ${where}`);
          assert.equal(p.sideways, false, `the page doesn't scroll sideways, ${where}`);
          await page.keyboard.press("Escape");
          assert.equal(await btn.evaluate((b) => document.activeElement === b && b.getAttribute("aria-expanded") === "false"), true, `Escape gives the focus back, ${where}`);
        }

        if (width > 760) continue;
        // On a phone the header's panels span the header, 12 pixels in from each side.
        const tools = page.locator("#tools .tool > [aria-expanded]:visible");
        assert.ok(await tools.count() >= 1, "the header has a panel to open");
        for (let i = 0; i < await tools.count(); i++) {
          const btn = tools.nth(i);
          await btn.focus(); await page.keyboard.press("Enter");
          await page.waitForFunction((el) => el.getAttribute("aria-expanded") === "true", await btn.elementHandle());
          const p = await panelOf(btn);
          assert.deepEqual([Math.round(p.left), Math.round(p.right)], [12, p.vw - 12], `header panel ${i} at ${width}: ${JSON.stringify(p)}`);
          await page.keyboard.press("Escape");
        }
      }
      assert.deepEqual(errors, [], "no script errors");
      await context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  });
}
