/* Bounded public refresh, in a real browser (P S2): the footer never says when the words last changed, and shows the
 * funding acknowledgment instead; a page that couldn't load its words says it is showing its built-in text; Refresh
 * Now, for whoever may publish, purges (a stand-in here) and says so. Fictional data only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const purges = [];
let db, site, cookie;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  (await import("../netlify/lib/cdn.mjs")).setPurge(async (o) => { purges.push(o); });
  site = await serveSite(handle);
  cookie = await sessionFor("casey.kim@example.org");
});
after(async () => { (await import("../netlify/lib/cdn.mjs")).setPurge(null); if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    const browser = await playwright[name].launch();
    try { const s = await signedInPage(browser, cookie); await fn(s); await s.context.unrouteAll({ behavior: "ignoreErrors" }); }
    finally { await browser.close(); }
  };

  test(`public pages' footers show the funding line and never when the words changed (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    for (const path of ["/", "/about/", "/status/index.html", "/apply/index.html"]) {   // the test server maps only / and the information pages
      await page.goto(`${site.origin}${path}`);
      const funding = page.locator("footer .footer-funding");
      await funding.waitFor({ timeout: 15000 });
      await page.waitForLoadState("networkidle");
      assert.equal((await funding.textContent()).trim(), "Badger Supports is funded in part by the Associated Students of Madison", path);
      assert.equal(await funding.evaluate((el) => el.checkVisibility()), true, path);
      assert.doesNotMatch(await page.locator("footer").first().textContent(), /Page text updated|up to 30 minutes/, path);
    }
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`a page that couldn't load its words says it shows its built-in text (${name})`, opts, () => inBrowser(async ({ page, hooks }) => {
    hooks["/api/public/bundle"] = async ({ route }) => { await route.abort("failed"); return "handled"; };
    await page.goto(`${site.origin}/about/`);
    const line = page.locator(".site-footer [data-offline]");
    await line.waitFor({ timeout: 15000 });
    assert.match(await line.textContent(), /built-in text, which may be out of date/);
  }));

  test(`Refresh Now purges and says so, for whoever may publish (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/content?tab=site`);
    // The Screen card's one button row holds Refresh Now with the screen's other actions
    // (the card layout fix, 6 December 2026); the result lands in the card's live region.
    const card = page.locator(".card", { has: page.locator("#site-screen") });
    const btn = card.getByRole("button", { name: "Refresh Now" });
    await btn.waitFor({ timeout: 15000 });
    for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    purges.length = 0;
    await btn.click();
    await page.waitForFunction(() => /Public pages show the latest version/.test(document.querySelector("#site-screen")?.closest(".card")?.textContent || ""), null, { timeout: 15000 });
    assert.deepEqual(purges, [{ tags: ["spill-public"] }]);
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));
}
