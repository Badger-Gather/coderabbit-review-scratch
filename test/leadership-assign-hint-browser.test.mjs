/* Greyed-out controls on a flagged SPILL's leadership review that nobody has taken as reviewer
 * (the owner, 25 November 2026): the case page answers a press on a claim-locked control with a
 * floating note in the corner saying to press Claim; the review page now answers the same way,
 * with its own words — the note carries the same words as the Assigned Reviewer card's note
 * (lead.claim.first), under the title "Please Press Assign to Me above". The note only speaks
 * for the controls: Assign to Me itself is pressed on the card, and once the review is the
 * reader's, the same controls simply work. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const PRIYA = "priya.natarajan@example.org";   // a leadership reviewer (leadership.act)

let db, site, caseId;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  ({ caseId } = await newCase({}));
  await screenAndClear(caseId);
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  const f = await api("coord.flag", { caseId, version: d.case.version, reason: "Fictional concern for the assign-hint test", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const hintCount = (page) => page.evaluate(() => document.querySelectorAll(".claim-toast").length);
const frontText = (page) => page.evaluate(() => { const x = document.querySelector(".claim-toast.is-front"); return x ? x.textContent.replace(/\s+/g, " ").trim() : null; });
const depths = (page) => page.evaluate(() => [...document.querySelectorAll(".claim-toast")].map((n) => n.style.getPropertyValue("--depth")));
const waitCount = (page, n) => page.waitForFunction((want) => document.querySelectorAll(".claim-toast").length === want, n, { timeout: 9000 });

/* A press on a greyed control, by its centre — a disabled control takes no click of its own, so
 * the press has to land where it sits, as a person's would. */
async function pressGreyed(page, name) {
  const btn = page.getByRole("button", { name }).first();
  await btn.evaluate((b) => b.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(250);
  const box = await btn.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("a press on a greyed review control floats the assign note; assigned, the control works", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const pr = await sessionFor(PRIYA);
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, pr);
    await page.goto(`${site.origin}/portal/#/leadership/${caseId}`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await dismissWelcome(page);
    await page.waitForLoadState("networkidle");

    const save = page.getByRole("button", { name: "Record Consultation" }).first();
    await save.scrollIntoViewIfNeeded();
    assert.equal(await save.evaluate((b) => b.matches(":disabled")), true, "the button is greyed while nobody is the reviewer");
    await pressGreyed(page, "Record Consultation");
    await waitCount(page, 1);
    const hint = await frontText(page);
    assert.ok(hint && hint.includes("Please Press Assign to Me above"), `the press is answered, got: ${hint}`);
    assert.ok(hint.includes("Press Assign to Me before you record anything on this review."), "the answer is the reviewer card note's own words");
    assert.equal(await page.evaluate(() => !!document.querySelector("dialog[open]")), false, "nothing modal opens over the page");
    // The shot the owner sees: the note in its corner, the greyed step behind it. A viewport shot,
    // not a full page — the stack is fixed, and a stitched page would misplace it. The wait lets
    // the note finish rising into place before the shutter.
    if (process.env.SPILL_SHOTS) { await page.waitForTimeout(1200); await page.screenshot({ path: path.join(process.env.SPILL_SHOTS, "leadership-assign-hint.png") }); }

    // A press on another step's greyed control adds a second note in front of the first.
    await pressGreyed(page, "Close Leadership Review");
    await waitCount(page, 2);
    assert.deepEqual(await depths(page), ["1", "0"], "the older note fans out behind the front one");

    // The front note's close button clears it, and the next note comes forward.
    await page.locator(".claim-toast.is-front").getByRole("button", { name: "Close" }).click();
    await waitCount(page, 1);
    assert.deepEqual(await depths(page), ["0"], "the next note comes forward");

    // Take the review, and the lock and the notes are gone; the same control simply works.
    await page.reload();
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await dismissWelcome(page);
    await page.waitForLoadState("networkidle");
    assert.equal(await hintCount(page), 0, "a fresh page starts with no notes");
    await page.getByRole("button", { name: "Assign to Me", exact: true }).first().click();
    await page.waitForFunction(() => !document.querySelector("fieldset.claim-lock"), null, { timeout: 15000 });
    await pressGreyed(page, "Record Consultation");
    await page.waitForTimeout(600);
    assert.equal(await hintCount(page), 0, "no note answers once the review is the reader's");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
