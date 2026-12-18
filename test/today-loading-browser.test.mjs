/* Today refresh, in a real browser (Chromium and WebKit): while the Refresh button's read is on
 * its way, the list area shows the read-state loading line (the owner, 6 December 2026: "When I
 * click refresh on today if it is taking a while to refresh it should say loading"); when the
 * answer arrives the list is drawn again and the loading line is gone; when the read fails the
 * loading line clears too and the list stands exactly as it was, the error in its pop-up. The
 * work.today answer is held at the door by the rig's call hook so the middle of the refresh
 * can be looked at. Fictional SPILLs only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site, origin, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle); origin = site.origin;
  cookie = await sessionFor(RC);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  test(`Today refresh says Loading while it works, and puts the list back when the read fails (${name})`, { skip: skipUnless(name) }, async () => {
    await sql(`UPDATE cases SET status = 'closed', current_coordinator = NULL`);   // start with nothing open
    const a = await newCase({ email: `fictional.today.loading.${name}@wisc.edu` });
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie);
      const page = s.page;
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(".today-list .task-card", { timeout: 15000 });
      for (const d of await page.$$("dialog.ann-dialog[open]")) { await d.press("Escape").catch(() => {}); }
      await dismissWelcome(page);

      /* The door: the rig's call hook holds a work.today answer until the test lets it
       * through; every other call, and any work.today call while the door is not armed,
       * passes straight on. Arming the door holds the next work.today answer only. */
      let gate = null, failNext = false;
      s.hooks["work.today"] = async ({ route }) => {
        if (!gate) return;
        const held = gate; gate = null;
        await held;
        if (failNext) { failNext = false; await route.abort("failed"); return "handled"; }
        return;
      };
      const holdNext = () => { let open; gate = new Promise((r) => { open = r; }); return open; };

      /* Held answer: the list area says Loading, and no card stands in it. */
      let open = holdNext();
      await page.click(".today-fresh button");
      await page.waitForSelector(".today-list .loading-state", { timeout: 10000 });
      const mid = await page.evaluate(() => ({
        text: document.querySelector(".today-list .loading-state")?.textContent.trim() || null,
        cards: document.querySelectorAll(".today-list .task-card").length,
      }));
      assert.match(mid.text || "", /Loading/, "the list area says it is loading");
      assert.equal(mid.cards, 0, "the cards give way to the loading line");
      if (process.env.SPILL_SHOTS) {
        await page.screenshot({ path: path.join(process.env.SPILL_SHOTS, `today-refresh-loading-${name}.png`) });
      }
      open();

      /* The answer lands: the list is drawn again, the loading line gone, the word said above. */
      await page.waitForSelector(".today-status .alert-success", { timeout: 15000 });
      await page.waitForSelector(".today-list .task-card", { timeout: 15000 });
      assert.equal(await page.evaluate(() => document.querySelectorAll(".today-list .loading-state").length), 0,
        "the loading line cleared when the answer landed");

      /* A failed read: the loading line clears and the list is put back as it was. */
      const beforeKeys = await page.evaluate(() =>
        [...document.querySelectorAll(".today-list .task-card")].map((c) => c.dataset.key));
      open = holdNext(); failNext = true;
      await page.click(".today-fresh button");
      await page.waitForSelector(".today-list .loading-state", { timeout: 10000 });
      open();
      await page.waitForSelector("dialog.error-dialog[open]", { timeout: 15000 });
      const afterFail = await page.evaluate(() => ({
        loading: document.querySelectorAll(".today-list .loading-state").length,
        keys: [...document.querySelectorAll(".today-list .task-card")].map((c) => c.dataset.key),
      }));
      assert.equal(afterFail.loading, 0, "the loading line cleared after the failure");
      assert.deepEqual(afterFail.keys, beforeKeys, "the list is back as it was");
    } finally {
      await browser.close();
    }
  });
}
