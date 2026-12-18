/* Save publishes, in a real browser (P S1, 25 October 2026): in Website & Email, whoever may publish has one main button,
 * Publish, and pressing it puts the change live at once; on the page itself, Edit Text on This Page › Save
 * does the same and says so. A conflict keeps what the person typed. Fictional data only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const EDITOR = "casey.kim@example.org";
let db, site, cookie;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(EDITOR);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const published = async (key) => (await api("editor.state", { scope: "site" }, { cookie })).published.data[key];
const closeAnnouncements = async (page) => { for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {}); };

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie);
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };

  test(`Website & Email: Publish is the one main button, and it publishes (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    const key = "panel.about.body";
    const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
    await page.goto(`${site.origin}/portal/#/content?tab=site&screen=${FIELD_BY_KEY[key].screen}&key=${key}`);
    const row = page.locator(`.edit-field[data-key="${key}"]`);
    await row.waitFor({ timeout: 15000 });
    await closeAnnouncements(page);
    const toolbar = page.locator(".editor-toolbar");
    assert.equal(await toolbar.locator(".btn-primary").count(), 1, "one main button");
    assert.equal((await toolbar.locator(".btn-primary").textContent()).trim(), "Publish");
    const words = `Fictional About wording saved in ${name}.`;
    await row.locator("textarea, input[type=text]").first().fill(words);
    await toolbar.locator(".btn-primary").click();
    await page.waitForFunction(() => /Published\. Version \d+ is live\./.test(document.querySelector(".editor-messages")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(await published(key), words, "live at once, no second step");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`on the page: Edit Text › Save publishes and says so (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    await closeAnnouncements(page);
    await dismissWelcome(page);
    await page.click(".edit-fab"); await page.click(".edit-fab-item.is-primary");
    await page.waitForSelector(".edit-bar");
    await page.waitForTimeout(400);
    const key = await page.$eval("#main h1 [data-edit-key], #main h1[data-edit-key]", (x) => x.dataset.editKey.split(" ")[0]);
    await page.click("#main h1");
    const dialog = page.locator(".edit-dialog[open]");
    await dialog.waitFor({ timeout: 10000 });
    assert.equal((await dialog.locator(".btn-primary").textContent()).trim(), "Save");
    const words = `Fictional Heading ${name}`;
    await dialog.locator("textarea, input[type=text]").first().fill(words);
    await dialog.locator(".btn-primary").click();
    await page.waitForFunction(() => !document.querySelector(".edit-dialog[open]"), null, { timeout: 15000 });
    assert.equal(await published(key), words, "live at once");
    await page.waitForFunction(() => [...document.querySelectorAll("[aria-live]")].some((x) => /Saved and published/.test(x.textContent)), null, { timeout: 10000 });
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`a Save that conflicts keeps what was typed and shows both versions (${name})`, opts, () => inBrowser(async ({ page }) => {
    const key = "panel.involved.body";
    const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
    await page.goto(`${site.origin}/portal/#/content?tab=site&screen=${FIELD_BY_KEY[key].screen}&key=${key}`);
    const row = page.locator(`.edit-field[data-key="${key}"]`);
    await row.waitFor({ timeout: 15000 });
    await closeAnnouncements(page);
    // Someone else saves the same text while this page is open.
    const st = await api("editor.state", { scope: "site" }, { cookie });
    const { digest } = await import("../netlify/lib/content.mjs");
    await api("editor.save", { scope: "site", changes: { [key]: { value: "Fictional wording from another editor.", base: digest(st.published.data[key] ?? null) } } }, { cookie });
    const mine = `Fictional wording typed here in ${name}.`;
    await row.locator("textarea, input[type=text]").first().fill(mine);
    await page.locator(".editor-toolbar .btn-primary").click();
    await page.waitForSelector(".conflict-panel", { timeout: 15000 });
    assert.match(await page.locator(".conflict-panel").textContent(), new RegExp(mine.replace(/\./g, "\\.")), "what was typed is shown, not lost");
    assert.equal(await published(key), "Fictional wording from another editor.", "nothing of mine went live");
    await page.locator(".conflict-panel .btn", { hasText: /Keep Mine/i }).first().click();
    await page.waitForFunction(() => /Published\./.test(document.querySelector(".editor-messages")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(await published(key), mine, "Keep Mine saves and publishes it");
  }));

  test(`the top bar's order is editable: a Save reorders it on the homepage and every information page (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    const order = ["about", "involved", "resources", "explore", "testimonials", "confidential", "how"];   // every top-bar page, Explore included (EXPLORE-PAGE, 12 November 2026): the order must list each once
    const { digest } = await import("../netlify/lib/content.mjs");
    const st = await api("editor.state", { scope: "site" }, { cookie });
    const r = await api("editor.save", { scope: "site", changes: { "home.nav.order": { value: order, base: digest(st.published.data["home.nav.order"] ?? null) } } }, { cookie });
    assert.equal(r.published, true, JSON.stringify(r));
    try {
      for (const path of ["/", "/about/"]) {
        await page.goto(`${site.origin}${path}`);
        await page.waitForFunction(() => document.querySelector(".site-links a .nav-i"), null, { timeout: 15000 });
        assert.deepEqual(await page.$$eval(".site-links ul > li a[data-page]", (as) => as.map((a) => a.dataset.page)), order, path);
      }
      assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally {
      const now = await api("editor.state", { scope: "site" }, { cookie });
      await api("editor.save", { scope: "site", changes: { "home.nav.order": { value: null, base: digest(now.published.data["home.nav.order"] ?? null) } } }, { cookie });
    }
  }));

  test(`a page's top-bar switch: Save in Website & Email hides its link on every page, and its address still opens it (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    const key = "home.nav.about.visible";
    const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
    const { digest } = await import("../netlify/lib/content.mjs");
    await page.goto(`${site.origin}/portal/#/content?tab=site&screen=${FIELD_BY_KEY[key].screen}&key=${key}`);
    const row = page.locator(`.edit-field[data-key="${key}"]`);
    await row.waitFor({ timeout: 15000 });
    await closeAnnouncements(page);
    const box = row.locator("input[type=checkbox]");
    assert.equal(await box.isChecked(), true, "shown until switched off");
    await box.uncheck();
    await page.locator(".editor-toolbar .btn-primary").click();
    await page.waitForFunction(() => /Published\. Version \d+ is live\./.test(document.querySelector(".editor-messages")?.textContent || ""), null, { timeout: 15000 });
    try {
      assert.equal(await published(key), false, "live at once, no second step");
      for (const path of ["/", "/how-it-works/"]) {
        await page.goto(`${site.origin}${path}`);
        // A page first draws from this tab's cached words, then from the fresh ones: wait for the fresh state.
        await page.waitForFunction(() => { const a = document.querySelector(".site-links a[data-page='about']"); return a && a.querySelector(".nav-i") && !a.checkVisibility(); }, null, { timeout: 15000 });
        const shown = await page.$$eval(".site-links a[data-page]", (as) => as.filter((a) => a.checkVisibility()).map((a) => a.dataset.page));
        assert.deepEqual(shown, ["how", "confidential", "testimonials", "resources", "involved"], path);
      }
      const res = await page.goto(`${site.origin}/about/`);
      assert.equal(res.status(), 200);
      await page.waitForFunction(() => document.querySelector("#info-title")?.textContent.trim(), null, { timeout: 15000 });
      assert.equal((await page.textContent("#info-title")).trim(), FIELD_BY_KEY["panel.about.title"].default, "the hidden page still opens at its address");
      assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally {
      const now = await api("editor.state", { scope: "site" }, { cookie });
      await api("editor.save", { scope: "site", changes: { [key]: { value: null, base: digest(now.published.data[key] ?? null) } } }, { cookie });
    }
  }));
}
