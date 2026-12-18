/* A stale saved text blocks every publish (25 November 2026): a value saved under an older
 * release — testing.loaded carrying {{spills}}, a placeholder the field no longer allows —
 * made every editor Save fail, and the person saw only a generic line that named nothing.
 * The error now names the field and offers the fix inside the error itself: reset that text
 * to its original, one press, through the same save. This test plants the stale value
 * directly in the content store — the way production got it, written before the field
 * changed — and walks both editor surfaces through the remedy. Fictional data only.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api, sql, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const EDITOR = "casey.kim@example.org";
const STALE = "Fictional Data Loaded. {{people}} Fictional People; {{spills}} New Test SPILL(s).";
let db, site, cookie, editorId;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(EDITOR);
  editorId = await personId(EDITOR);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const published = async (key) => (await api("editor.state", { scope: "site" }, { cookie })).published.data[key];
const closeAnnouncements = async (page) => { for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {}); };

/* Write the stale value as a published version, bypassing validation — an older release's
 * save, which passed the field's rules as they then stood, is how production got it. */
async function plantStale() {
  const st = await api("editor.state", { scope: "site" }, { cookie });
  const data = { ...st.published.data, "testing.loaded": STALE };
  const next = st.published.version + 1;
  await sql(`INSERT INTO content_versions (scope, version, data, source, based_on, note, created_by) VALUES ('site', $1, $2, 'publish', $3, 'planted stale fixture', $4)`,
    [next, JSON.stringify(data), st.published.version, editorId]);
  await sql(`INSERT INTO content_heads (scope, version, updated_by, updated_at) VALUES ('site', $1, $2, NOW())
             ON CONFLICT (scope) DO UPDATE SET version = $1, updated_by = $2, updated_at = NOW()`, [next, editorId]);
  assert.equal(await published("testing.loaded"), STALE, "the stale value is live for the test");
}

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

  test(`on the page: a blocked Save names the stale field, and its reset in the error clears it (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await plantStale();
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
    const words = `Fictional Heading ${name}`;
    await dialog.locator("textarea, input[type=text]").first().fill(words);
    await dialog.locator(".btn-primary").click();
    const pop = page.locator(".error-dialog[open]");
    await pop.waitFor({ timeout: 15000 });
    const popText = await pop.textContent();
    assert.match(popText, /testing\.loaded/, "the pop-up names the blocking field's key");
    assert.match(popText, /\{\{spills\}\}/, "the pop-up says what is wrong");
    assert.doesNotMatch(popText, /review the flagged fields/i, "the generic line is not what the person sees");
    await pop.locator("button", { hasText: "Reset to Original" }).click();
    await page.waitForFunction(() => /Reset to the original and published\./.test(document.querySelector(".error-dialog[open]")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(await published("testing.loaded"), undefined, "the stale saved value is cleared");
    await pop.locator("button.btn-primary").click();   // Got It
    await page.waitForFunction(() => !document.querySelector(".error-dialog[open]"), null, { timeout: 10000 });
    await dialog.locator(".btn-primary").click();   // Save again: the person's own change now publishes
    await page.waitForFunction(() => !document.querySelector(".edit-dialog[open]"), null, { timeout: 15000 });
    assert.equal(await published(key), words, "the edit saved after the reset");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));

  test(`Website & Email: the problems panel offers the same reset (${name})`, opts, () => inBrowser(async ({ page, errors }) => {
    await plantStale();
    const key = "panel.about.body";
    const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
    await page.goto(`${site.origin}/portal/#/content?tab=site&screen=${FIELD_BY_KEY[key].screen}&key=${key}`);
    const row = page.locator(`.edit-field[data-key="${key}"]`);
    await row.waitFor({ timeout: 15000 });
    await closeAnnouncements(page);
    const words = `Fictional About wording remedy ${name}.`;
    await row.locator("textarea, input[type=text]").first().fill(words);
    await page.locator(".editor-toolbar .btn-primary").click();
    const panel = page.locator(".editor-messages .alert-error");
    await panel.waitFor({ timeout: 15000 });
    assert.match(await panel.textContent(), /\{\{spills\}\}/, "the panel says what is wrong");
    await panel.locator("button", { hasText: "Reset to Default" }).click();
    await page.waitForFunction(() => /Published\. Version \d+ is live\./.test(document.querySelector(".editor-messages")?.textContent || ""), null, { timeout: 15000 });
    assert.equal(await published("testing.loaded"), undefined, "the stale saved value is cleared");
    assert.equal(await published(key), words, "the change published with the reset");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  }));
}
