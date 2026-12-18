/* The screening step's change marks (25 November 2026): the screened text is read against the
 * original — added words tinted, removed words struck through — and the Original Message
 * panel stands only while the two differ. In the form the marks follow the editor's text as
 * it is typed and as Auto-fill rewrites it; after screening, the Screened Version box carries
 * the whole passage. Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { newCase, claim, caseDetail, screenAndClear, RC } from "./flow.mjs";

const MESSAGE = "Fictional screen-diff case: my professor keeps using my old name in his lectures. The roster still lists my old name, so it happens again every week. I am tired of correcting him in front of everyone.";
const EDITED = "Fictional screen-diff case: my instructor keeps using my old name in his lectures. I am tired of correcting him in front of everyone.";
const WITH_EMAIL = "Fictional screen-diff case: please reach me at casey.fictional@wisc.edu if anything about my message is unclear, I check it every day.";
const SAME_MESSAGE = "Fictional screen-diff case, unchanged: my professor keeps using my old name in his lectures. The roster still lists my old name, so it happens again every week. I am tired of correcting him in front of everyone.";
const EDITED_MESSAGE = "Fictional screen-diff case, edited: my professor keeps using my old name in his lectures. The roster still lists my old name, so it happens again every week. I am tired of correcting him in front of everyone.";
const EDITED_SCREENED = "Fictional screen-diff case, edited: my instructor keeps using my old name in his lectures. I am tired of correcting him in front of everyone.";

let db, site, formCase, fillCase, sameCase, editedCase;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  formCase = await newCase({ message: MESSAGE });
  await claim(formCase.caseId);
  fillCase = await newCase({ message: WITH_EMAIL });
  await claim(fillCase.caseId);
  sameCase = await newCase({ message: SAME_MESSAGE });
  await screenAndClear(sameCase.caseId);
  editedCase = await newCase({ message: EDITED_MESSAGE });
  const rc = await sessionFor(RC);
  await claim(editedCase.caseId, rc);
  const d = await caseDetail(editedCase.caseId, rc);
  const s = await api("coord.screen", { caseId: editedCase.caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: EDITED_SCREENED, reviewed: true }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const c = await api("coord.clear", { caseId: editedCase.caseId, version: s.version }, { cookie: rc });
  assert.equal(c.ok, true, JSON.stringify(c));
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const partHidden = (page) => page.evaluate(() => {
  const el = document.querySelector('[data-coach="original"]');
  const part = el && el.closest(".sub-step");
  return part ? part.hidden : null;
});

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const visit = async (caseId) => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC));
    await s.page.goto(`${site.origin}/portal/#/cases/${caseId}`);
    return { browser, ...s };
  };

  test(`form: the original panel follows the editor's text (${name})`, opts, async () => {
    const { browser, page, errors } = await visit(formCase.caseId);
    try {
      await page.waitForSelector("#scr-screened", { timeout: 15000 });
      assert.equal(await partHidden(page), true, "word for word the same: no Original Message panel");
      assert.equal(await page.locator(".hl-shade mark.diff-add").count(), 0, "and no change marks in the editor");

      await page.fill("#scr-screened", EDITED);
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-coach="original"]');
        return el && !el.closest(".sub-step").hidden;
      }, null, { timeout: 10000 });
      const struck = await page.locator('[data-coach="original"] .message-box mark.diff-del').allTextContents();
      assert.ok(struck.join(" ").includes("professor"), `the removed word is struck in the original (got ${JSON.stringify(struck)})`);
      assert.ok(struck.join(" ").includes("roster"), "the removed clause is struck too");
      const added = await page.locator(".hl-shade mark.diff-add").allTextContents();
      assert.ok(added.join(" ").includes("instructor"), `the added word is tinted in the editor (got ${JSON.stringify(added)})`);

      await page.fill("#scr-screened", MESSAGE);
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-coach="original"]');
        return el && el.closest(".sub-step").hidden;
      }, null, { timeout: 10000 });
      assert.equal(await page.locator(".hl-shade mark.diff-add").count(), 0, "back to the original: the marks go too");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`form: Auto-fill moves the panel and the marks (${name})`, opts, async () => {
    const { browser, page, errors } = await visit(fillCase.caseId);
    try {
      await page.waitForSelector("#scr-screened", { timeout: 15000 });
      assert.equal(await partHidden(page), true, "no panel before the fill");
      await page.getByRole("button", { name: "Auto-fill Screened Version" }).click();
      await page.waitForFunction(() => !document.querySelector("#scr-screened").value.includes("casey.fictional@wisc.edu"), null, { timeout: 10000 });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-coach="original"]');
        return el && !el.closest(".sub-step").hidden;
      }, null, { timeout: 10000 });
      const struck = await page.locator('[data-coach="original"] .message-box mark.diff-del').allTextContents();
      assert.ok(struck.join(" ").includes("casey.fictional@wisc.edu"), `the filled address is struck in the original (got ${JSON.stringify(struck)})`);
      assert.ok(await page.locator(".hl-shade mark").count() > 0, "the editor's backdrop carries marks after the fill");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`summary: an unchanged screening shows the screened version alone (${name})`, opts, async () => {
    const { browser, page, errors } = await visit(sameCase.caseId);
    try {
      await page.waitForSelector("#step-screen", { state: "attached", timeout: 15000 });
      await page.evaluate(() => document.querySelector(".stepper").showStep("screen"));
      const panel = page.locator("#step-screen");
      assert.equal(await panel.locator(".message-box").count(), 1, "one box only: the screened version");
      assert.equal(await panel.locator(".message-box mark").count(), 0, "no marks on an unchanged text");
      assert.equal((await panel.locator(".message-box").innerText()).trim(), SAME_MESSAGE, "the box holds the text itself");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`summary: an edited screening marks the passage in the screened box (${name})`, opts, async () => {
    const { browser, page, errors } = await visit(editedCase.caseId);
    try {
      await page.waitForSelector("#step-screen", { state: "attached", timeout: 15000 });
      await page.evaluate(() => document.querySelector(".stepper").showStep("screen"));
      const panel = page.locator("#step-screen");
      assert.equal(await panel.locator(".message-box").count(), 2, "the original stands as the reference");
      const screenedBox = panel.locator(".message-box").nth(1);
      const added = await screenedBox.locator("mark.diff-add").allTextContents();
      assert.ok(added.join(" ").includes("instructor"), `added word tinted (got ${JSON.stringify(added)})`);
      const struck = await screenedBox.locator("mark.diff-del").allTextContents();
      assert.ok(struck.join(" ").includes("professor"), `removed word struck in place (got ${JSON.stringify(struck)})`);
      assert.ok(struck.join(" ").includes("roster"), "removed clause struck in place");
      const passage = await screenedBox.innerText();
      assert.ok(passage.includes("keeps using my old name in his lectures"), "the passage still reads as one text");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
