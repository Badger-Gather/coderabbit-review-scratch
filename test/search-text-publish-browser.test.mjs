/* Search All Text publishes its own changes at once, in a real browser (the owner, 3 December 2026):
 * there is no Publish bar on the screen — Done on an edit, and Replace, put the keys they changed
 * live immediately. The separation this pins: the editor's sessions are shared with the other tabs,
 * so a change typed in the Website tab and left unsaved must still be unsaved after Search All Text
 * publishes its own edit — publishing from here never puts another tab's changes live. Fictional
 * data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const EDITOR = "casey.kim@example.org";
let db, site, cookie;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(EDITOR);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const published = async (scope, key) => (await api("editor.state", { scope }, { cookie })).published.data[key];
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

  test(`Search All Text: Done publishes the edit at once, and only that edit (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    const heldKey = "panel.about.body";
    const editKey = "panel.involved.body";
    const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
    const heldBefore = await published("site", heldKey);
    // A change typed in the Website tab and left unsaved there.
    await page.goto(`${site.origin}/portal/#/content?tab=site&screen=${FIELD_BY_KEY[heldKey].screen}&key=${heldKey}`);
    const row = page.locator(`.edit-field[data-key="${heldKey}"]`);
    await row.waitFor({ timeout: 15000 });
    await closeAnnouncements(page);
    const heldWords = `Fictional About wording held back in ${name}.`;
    await row.locator("textarea, input[type=text]").first().fill(heldWords);
    // To Search All Text by the hash alone, so the page — and the tab's unsaved change — stays.
    await page.evaluate(() => { location.hash = "/content?tab=find"; });
    await page.waitForSelector(".find-text #find-q", { timeout: 15000 });
    await closeAnnouncements(page);
    assert.equal(await page.locator(".find-save").count(), 0, "no Publish bar on Search All Text");
    assert.equal(await page.locator(".find-text button", { hasText: /^Publish$/ }).count(), 0, "no Publish button to press");
    // Edit a different text here and finish it: it goes live at once.
    await page.fill("#find-q", "thoughtful");
    const hit = page.locator(".find-hit", { hasText: "Get involved: sentence under the heading" });
    await hit.waitFor({ timeout: 15000 });
    await hit.locator("button", { hasText: /^Edit$/ }).click();
    const words = `Fictional Involved wording, thoughtful as ever, written in Search All Text in ${name}.`;
    await hit.locator("textarea, input[type=text]").first().fill(words);
    await hit.locator("button", { hasText: /^Done$/ }).click();
    await page.waitForFunction(() => [...document.querySelectorAll("[aria-live]")].some((x) => /Published\. The changes are live\./.test(x.textContent)), null, { timeout: 15000 });
    assert.equal(await published("site", editKey), words, "the Search All Text edit is live at once, no Publish step");
    assert.equal(await published("site", heldKey), heldBefore, "the Website tab's unsaved change is still unsaved");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  // Each engine replaces a different form's word: the two runs share one published database, so a
  // word one run replaced is gone for the other.
  const REPLACE = {
    chromium: { term: "Agreement", with: "Compact", form: "agreement_form", title: "Badger Supports Volunteer Compact" },
    webkit: { term: "Coverage", with: "Covering", form: "topic_form", title: "Covering & Comfort: SPILL Topics" },
  }[name];

  test(`Search All Text: Replace publishes the changed texts at once (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/content?tab=find`);
    await page.waitForSelector(".find-text #find-q", { timeout: 15000 });
    await closeAnnouncements(page);
    await page.selectOption("#find-area", "forms");
    await page.fill("#find-q", REPLACE.term);
    await page.waitForFunction(() => /\d+ text\(s\) match/.test(document.querySelector("#find-count")?.textContent || ""), null, { timeout: 15000 });
    await page.locator(".find-replace summary").click();
    await page.fill("#find-with", REPLACE.with);
    await page.locator(".find-replace-go button").click();
    const confirm = page.locator("dialog button[value=yes]");
    await confirm.waitFor({ timeout: 15000 });
    await confirm.click();
    await page.waitForFunction(() => /Changed \d+ text\(s\)\. The changes are live\./.test(document.querySelector(".find-text")?.textContent || ""), null, { timeout: 15000 });
    const forms = (await api("editor.state", { scope: "forms" }, { cookie })).published.data.forms;
    assert.equal(forms[REPLACE.form].title, REPLACE.title, "the replaced title is live at once");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));
}
