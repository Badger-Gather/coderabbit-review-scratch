/* The application wizard's start page (/apply/), in a real browser, Chromium and WebKit: the form's
 * introduction is a page of its own ending in a Start button (no step row, nothing counted as Step 1),
 * Start opens Step 1 at the top of its own screen with its heading and confirmation box in the first
 * screenful, Step 1's check and the move to Step 2 and back are unchanged, and a draft that has
 * already started resumes at its step without the start page in the way. Fictional sessions only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site;
before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("applications.open", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const startBtn = (page) => page.getByRole("button", { name: "Start", exact: true });
const box = (page) => page.locator("#apply-eligibility");
/* The position in the first screenful: the element's place on screen as the step opens (scroll is at 0). */
const screenTop = async (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? el.getBoundingClientRect().top : null;
}, sel);

async function openApply(page) {
  await page.goto(`${site.origin}/apply/index.html`);   // the harness serves the file; /apply/ is Netlify's pretty address
  await startBtn(page).waitFor({ timeout: 15000 });
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
}

for (const engine of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(engine), timeout: 90000 };
  const run = async (viewport, fn) => {
    const browser = await playwright[engine].launch();
    try {
      const s = await signedInPage(browser, "", viewport);
      await fn(s);
      assert.deepEqual(s.errors, [], "no page errors");
    } finally { await browser.close(); }
  };

  test(`the introduction is a start page of its own, and Step 1 starts at the top of its own screen (${engine})`, opts, () =>
    run({ width: 1440, height: 900 }, async ({ page }) => {
      await openApply(page);
      assert.equal(await page.locator("h1").textContent(), "Student Supporter application");
      assert.match(await page.locator(".form-sheet-intro").textContent(), /In this application you/);
      assert.equal(await page.locator(".form-steps").count(), 0, "the start page shows no step row: it is not Step 1");
      assert.equal(await page.locator("#step-heading").count(), 0, "no step heading on the start page");
      assert.equal(await box(page).count(), 0, "no part of Step 1's task on the start page");
      assert.doesNotMatch(await page.title(), /Step 1/, "the start page's title names no step");
      await startBtn(page).click();
      await page.locator("#step-heading").waitFor();
      assert.match(await page.locator("#step-heading").textContent(), /Step 1 of 5/);
      assert.match(await page.locator("#step-heading").textContent(), /Before you start/i);
      assert.equal(await page.locator(".form-sheet-intro").count(), 0, "the introduction is not repeated on Step 1");
      assert.equal(await page.locator('.form-steps li.is-now').count(), 1, "the step row marks Step 1 as current");
      const boxY = await screenTop(page, "#apply-eligibility");
      const nextY = await screenTop(page, ".form-sheet-foot .btn-primary");
      assert.ok(boxY !== null && boxY < 900, `Step 1's confirmation box is in the first screenful (y=${boxY})`);
      assert.ok(nextY !== null && nextY < 900, `Step 1's Next button is in the first screenful (y=${nextY})`);
    }));

  test(`Step 1 still checks before moving on, Step 2 and Back are unchanged, and a started draft resumes in place (${engine})`, opts, () =>
    run({ width: 1440, height: 900 }, async ({ page }) => {
      await openApply(page);
      await startBtn(page).click();
      await page.locator("#step-heading").waitFor();
      /* The required confirmation is still required: Next without it stays on Step 1 with the problem shown. */
      await page.getByRole("button", { name: "Next", exact: true }).click();
      const pop = page.locator("dialog.error-dialog[open]");
      await pop.waitFor({ timeout: 10000 });
      assert.match(await page.locator("#step-heading").textContent(), /Step 1 of 5/, "still on Step 1 until the confirmation is ticked");
      await pop.getByRole("button", { name: /got it/i }).click();
      await pop.waitFor({ state: "detached" });
      await box(page).check();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("#step-heading")?.textContent.includes("Step 2 of 5"));
      assert.match(await page.locator("#step-heading").textContent(), /About you/);
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("#step-heading")?.textContent.includes("Step 1 of 5"));
      assert.equal(await box(page).isChecked(), true, "the ticked confirmation is kept after going back");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("#step-heading")?.textContent.includes("Step 2 of 5"));
      /* A return visit resumes at the draft's step, as it always has — no start page in the way. */
      await page.reload();
      await page.locator("#step-heading").waitFor({ timeout: 15000 });
      assert.match(await page.locator("#step-heading").textContent(), /Step 2 of 5/);
      assert.equal(await startBtn(page).count(), 0, "a resumed applicant is not held behind the start page");
    }));

  test(`a draft at Step 1 with an answer resumes on Step 1, and a phone sees the start page then Step 1's heading first (${engine})`, opts, () =>
    run({ width: 390, height: 844 }, async ({ page }) => {
      await page.goto(`${site.origin}/apply/index.html`);
      await startBtn(page).waitFor({ timeout: 15000 });   // the first visit has fully loaded before the reload below
      await page.evaluate(() => sessionStorage.setItem("spill.apply.draft", JSON.stringify({ answers: { eligibility: true }, step: 0 })));
      await page.reload();
      await page.locator("#step-heading").waitFor({ timeout: 15000 });
      assert.match(await page.locator("#step-heading").textContent(), /Step 1 of 5/);
      assert.equal(await box(page).isChecked(), true);
      assert.equal(await startBtn(page).count(), 0);
      /* A fresh phone visit: the start page, then Step 1's heading in its first screenful. */
      await page.evaluate(() => sessionStorage.removeItem("spill.apply.draft"));
      await openApply(page);
      assert.equal(await page.locator(".form-steps").count(), 0);
      await startBtn(page).click();
      await page.locator("#step-heading").waitFor();
      const headY = await screenTop(page, "#step-heading");
      assert.ok(headY !== null && headY < 844, `Step 1's heading is in the phone's first screenful (y=${headY})`);
    }));
}
