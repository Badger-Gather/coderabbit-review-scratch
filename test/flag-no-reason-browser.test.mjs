/* Flagging a SPILL no longer requires a typed reason (the owner, 28 November 2026): the flag
 * dialog's note field is optional, so confirming with it blank flags the case — the note is
 * sent empty and the server accepts it. A note, when one is written, still goes along and is
 * recorded for leadership (covered server-side in flagged.test.mjs). Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, claim, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site, caseId, rcCookie;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  ({ caseId } = await newCase({}));
  await screenAndClear(caseId);
  rcCookie = await sessionFor(RC);
  await claim(caseId, rcCookie);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the flag dialog's note is optional: confirming with it blank flags the case", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors, log } = await signedInPage(browser, rcCookie);
    await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await dismissWelcome(page);

    await page.getByRole("button", { name: "Flag for Review" }).first().click();
    const note = page.locator("#confirm-input");
    await note.waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await note.evaluate((el) => el.required), false, "the note field carries no required attribute");
    assert.equal(await note.inputValue(), "", "the note starts blank");

    await page.getByRole("button", { name: "Flag for Leadership Review" }).click();
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 15000 });

    const sent = log.filter((e) => e.action === "coord.flag");
    assert.equal(sent.length, 1, "the page sent exactly one flag request");
    assert.equal(sent[0].body.reason, "", "the flag request carried an empty note");

    let d;
    for (let i = 0; i < 20; i++) { d = await caseDetail(caseId, rcCookie); if (d.case.status === "flagged") break; await new Promise((r) => setTimeout(r, 500)); }
    assert.equal(d.case.status, "flagged", "the case is flagged after confirming with a blank note");
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
  } finally { await browser.close(); }
});
