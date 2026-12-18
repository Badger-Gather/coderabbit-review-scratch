/* Areas loaded on first use (portal/areas.js), in a real browser: a Student Supporter's portal never fetches the
 * coordinator, editor or operations code; a Response Coordinator opening the Queue fetches it then, and the page draws;
 * a load that fails shows the error pop-up and says so with Try Again, which draws the page once the pop-up is
 * confirmed; and a newer navigation wins over an area still on its way. Fictional data only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const AREA_FILES = /\/assets\/js\/portal\/(coordinator|practice-admin|leadership|membership|applicants|purge|editor|ops|mail|testing)\.js$/;

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (email, fn) => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(email));
      s.scripts = [];
      // The built site serves each script under a name carrying its content hash
      // (coordinator.<hash>.js); the checks below speak of the authored names, so the hash
      // comes off as the requests are recorded. Against site/ there is no hash to remove.
      s.page.on("request", (r) => { if (r.resourceType() === "script") s.scripts.push(new URL(r.url()).pathname.replace(/\.[0-9a-f]{10}(?=\.js$)/, "")); });
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };
  const ready = async (page, hash) => {
    await page.goto(`${site.origin}/portal/#${hash}`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  };

  test(`a Student Supporter's portal never fetches another area's code (${name})`, opts, () => inBrowser("alex.moreno@example.org", async ({ page, scripts, errors }) => {
    await ready(page, "/");
    for (const hash of ["/assignments", "/people", "/help", "/myforms"]) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForFunction(() => document.querySelector("#main")?.getAttribute("aria-busy") !== "true", null, { timeout: 15000 });
    }
    await page.waitForLoadState("networkidle");
    assert.deepEqual(scripts.filter((s) => AREA_FILES.test(s)), [], "no area code fetched");
    assert.ok(scripts.some((s) => s.endsWith("/portal/supporter.js")), "the supporter's own pages are there");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`a Response Coordinator's Queue area loads while the browser is idle, and the click draws without fetching again (${name})`, opts, () => inBrowser(RC, async ({ page, scripts, errors }) => {
    await ready(page, "/");
    // The idle-time prefetch (areas.js) fetches the areas this person can open before any click.
    for (let i = 0; i < 100 && !scripts.some((s) => s.endsWith("/portal/coordinator.js")); i++) await page.waitForTimeout(200);
    assert.equal(scripts.filter((s) => s.endsWith("/portal/coordinator.js")).length, 1, "prefetched once, while idle");
    await page.evaluate(() => { location.hash = "/queue"; });
    await page.waitForFunction(() => location.hash === "#/queue" && document.querySelector("#main")?.getAttribute("aria-busy") !== "true" && document.querySelector("#main h1"), null, { timeout: 15000 });
    assert.equal(scripts.filter((s) => s.endsWith("/portal/coordinator.js")).length, 1, "the click fetched nothing more");
    const title = await page.$eval("#page-title", (x) => x.textContent.trim());
    assert.notEqual(title, "");
    // Back to Today and again to the Queue: no second fetch.
    await page.evaluate(() => { location.hash = "/"; }); await page.waitForSelector(".today-list, .today-empty", { timeout: 15000 });
    await page.evaluate(() => { location.hash = "/queue"; }); await page.waitForFunction(() => document.querySelector("#page-title")?.textContent.trim(), null, { timeout: 15000 });
    assert.equal(scripts.filter((s) => s.endsWith("/portal/coordinator.js")).length, 1);
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`an area whose code fails to load says so, and Try Again draws it (${name})`, opts, () => inBrowser(RC, async ({ context, page, errors }) => {
    /* The first two loads fail: the idle prefetch's (silent — no pop-up at Today) and the click's
     * own (which says so, as a failed page does). Try Again's load is let through. The pattern
     * also matches the retry addresses a failed module is asked for again at (?retry=…). */
    let attempts = 0;
    await context.route(/\/assets\/js\/portal\/coordinator(\.[0-9a-f]{10})?\.js(\?retry=\d+)?$/, (route) => (++attempts <= 2 ? route.abort("failed") : route.continue()));
    await ready(page, "/");
    for (let i = 0; i < 100 && attempts < 1; i++) await page.waitForTimeout(200);
    assert.equal(attempts, 1, "the prefetch tried and failed");
    assert.equal(await page.locator("dialog.error-dialog[open]").count(), 0, "a failed prefetch says nothing");
    await page.evaluate(() => { location.hash = "/queue"; });
    const retry = page.locator("#main .btn-row .btn-primary");
    await retry.waitFor({ timeout: 15000 });
    /* The failure is an error like any other, so it also arrives as the error pop-up (approved
     * 17 November 2026): the pop-up holds the focus until it is confirmed, and only then can
     * the failed page's own Try Again be pressed. */
    const pop = page.locator("dialog.error-dialog[open]");
    await pop.waitFor({ timeout: 15000 });
    assert.equal(await page.evaluate(() => !!document.activeElement.closest("dialog.error-dialog")), true, "the focus is on the pop-up's button");
    await pop.getByRole("button", { name: /got it/i }).click();
    await pop.waitFor({ state: "detached" });
    await retry.click();
    await page.waitForFunction(() => location.hash === "#/queue" && document.querySelector("#main")?.getAttribute("aria-busy") !== "true" && !document.querySelector("#main .btn-row .btn-primary[data-retry]") && document.querySelector("#page-title")?.textContent.trim(), null, { timeout: 15000 });
    await page.waitForFunction((t) => document.querySelector("#page-title").textContent.trim() !== t, await page.$eval("#page-title", (x) => x.textContent.trim()), { timeout: 15000 }).catch(() => {});
    assert.equal(await page.locator("#main .btn-row .btn-primary").filter({ hasText: /try again/i }).count(), 0, "Try Again drew the Queue");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource|portal screen failed/.test(e)), []);
  }));

  test(`a newer navigation wins over an area still loading (${name})`, opts, () => inBrowser(RC, async ({ context, page, errors }) => {
    await ready(page, "/");
    let release; const gate = new Promise((r) => { release = r; });
    await context.route(/\/assets\/js\/portal\/editor(\.[0-9a-f]{10})?\.js$/, async (route) => { await gate; await route.continue(); });
    await page.evaluate(() => { location.hash = "/content"; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { location.hash = "/help"; });
    await page.waitForFunction(() => location.hash === "#/help" && document.querySelector("#main")?.getAttribute("aria-busy") !== "true", null, { timeout: 15000 });
    const helpTitle = await page.$eval("#page-title", (x) => x.textContent.trim());
    release(); await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => location.hash), "#/help");
    assert.equal(await page.$eval("#page-title", (x) => x.textContent.trim()), helpTitle, "the late area didn't draw over Help");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));
}
