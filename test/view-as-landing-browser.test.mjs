/* View-as landings in a real browser (the owner, 12 November 2026): the Directory's View as
 * button opens the member's portal on Today — the page a member lands on — and the banner's
 * Back to My Admin Account returns to the Directory. The first build sent both switches to a
 * "/dashboard" page the portal has never had, so each opened on "That couldn't be found."
 * Fictional accounts only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site, origin, masterCk, alexId;

// Fictional values only, as in view-as.test.mjs.
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const ALEX = "alex.moreno@example.org";   // a Student Supporter: the viewed member
const NOT_FOUND = "That couldn’t be found.";

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  site = await serveSite(handle);
  origin = site.origin;
  alexId = (await sql(`SELECT id FROM people WHERE email = $1`, [ALEX]))[0].id;
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  masterCk = cookieValue(r.setCookies, "__Host-spill_staff");
});

after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

/* The announcements pop-up, when it opens, is put away before pressing anything under it. */
const dismiss = async (page) => { for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {}); };

for (const name of ["chromium", "webkit"]) {
  test(`view-as: Back to My Admin Account returns to the Directory (${name})`, { skip: skipUnless(name) }, async () => {
    const start = await api("admin.viewas.start", { personId: alexId }, { cookie: masterCk });
    assert.equal(start.ok, true, JSON.stringify(start));
    const pair = cookieValue(start.setCookies, "__Host-spill_viewas");
    const browser = await playwright[name].launch();
    try {
      const { page, log } = await signedInPage(browser, `${masterCk}; ${pair}`);
      await page.goto(`${origin}/portal/#/`);
      await page.waitForSelector(".portal-banner-viewas", { timeout: 15000 });
      await dismiss(page);
      const banner = await page.textContent(".portal-banner-viewas");
      assert.ok(banner.includes("Alex Moreno"), banner);
      await page.click(".portal-banner-viewas button");
      await page.waitForFunction(() => location.hash === "#/directory", null, { timeout: 15000 });
      await page.waitForSelector(".people-grid", { timeout: 15000 });
      await page.waitForFunction(() => !document.querySelector(".portal-banner-viewas"), null, { timeout: 15000 });
      assert.equal((await page.textContent("main h1")).trim(), "Directory");
      assert.ok(!(await page.textContent("main")).includes(NOT_FOUND), "the Directory drew, not the not-found page");
      assert.ok(log.some((x) => x.action === "admin.viewas.end"), "the view was ended at the server");
    } finally { await browser.close(); }
  });

  test(`view-as: the Directory's View as button opens on Today (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, log } = await signedInPage(browser, masterCk);
      await page.goto(`${origin}/portal/#/directory`);
      await page.waitForSelector(".person-card", { timeout: 15000 });
      await dismiss(page);
      await page.locator(".person-card", { has: page.locator(".person-card-email[href='mailto:alex.moreno@example.org']") }).getByRole("button", { name: "View as" }).click();
      await page.waitForFunction(() => location.hash === "#/", null, { timeout: 15000 });
      await page.waitForFunction(() => document.querySelector("main h1")?.textContent.trim() === "Today", null, { timeout: 15000 });
      assert.ok(!(await page.textContent("main")).includes(NOT_FOUND), "Today drew, not the not-found page");
      assert.ok(log.some((x) => x.action === "admin.viewas.start"), "the view was started at the server");
      // The view the click opened stands at the server; end it there so nothing is left viewing.
      const ended = await sql(`UPDATE view_as_sessions SET ended_at = NOW() WHERE target_id = $1 AND ended_at IS NULL RETURNING id`, [alexId]);
      assert.equal(ended.length, 1, "the click opened exactly one view, now ended");
    } finally { await browser.close(); }
  });
}
