/* Greyed-out controls on a SPILL nobody has claimed (the owner, 25 November 2026): pressing one
 * used to do nothing at all, so the person had to hunt for the Claim button. Now the press is
 * answered with why — the same words as the note at the top of the case — as floating notes in
 * the bottom corner that interrupt nothing. Every press adds a new note in front, up to three,
 * the older ones fanning out behind it like a deck of cards; each note clears itself on its own
 * clock. Once the SPILL is claimed, the same controls simply work. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, claim, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site, caseId;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  const rc = await sessionFor(RC);
  ({ caseId } = await newCase({}));
  await claim(caseId, rc);
  let d = await caseDetail(caseId, rc);
  const s = await api("coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal((await api("coord.clear", { caseId, version: s.version }, { cookie: rc })).ok, true);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  d = await caseDetail(caseId, rc);
  assert.equal((await api("coord.propose", { caseId, version: d.case.version, personIds: rec.candidates.slice(0, 2).map((x) => x.personId) }, { cookie: rc })).ok, true);
  // Let go again: saved offers, nobody working on the SPILL.
  d = await caseDetail(caseId, rc);
  assert.equal((await api("coord.claim", { caseId, version: d.case.version, personId: null }, { cookie: rc })).ok, true);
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

test("a press on a greyed control floats a claim note; presses fan the notes; claimed, the control works", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const rc = await sessionFor(RC);
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, rc);
    await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await dismissWelcome(page);
    await page.waitForLoadState("networkidle");

    const approve = page.getByRole("button", { name: "Approve and Send Offers" }).first();
    await approve.scrollIntoViewIfNeeded();
    assert.equal(await approve.evaluate((b) => b.matches(":disabled")), true, "the button is greyed while unclaimed");
    await pressGreyed(page, "Approve and Send Offers");
    await waitCount(page, 1);
    const hint = await frontText(page);
    assert.ok(hint && hint.includes("Please Press Claim above"), `the press is answered, got: ${hint}`);
    assert.ok(hint.includes("Press Claim to start working on this SPILL."), "the answer is the claim note's own words");
    assert.equal(await page.evaluate(() => !!document.querySelector("dialog[open]")), false, "nothing modal opens over the page");

    // The page stays usable while the notes show — it scrolls — and each further press adds a
    // new note in front, the older ones fanning out behind it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await pressGreyed(page, "Withdraw Proposal");
    await waitCount(page, 2);
    await pressGreyed(page, "Approve and Send Offers");
    await waitCount(page, 3);
    assert.deepEqual(await depths(page), ["2", "1", "0"], "the older notes fan out behind the front one");
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".claim-toast-x")].map((b) => b.disabled)), [true, true, false], "only the front note's close button can be pressed");

    // A fourth press takes the oldest note out as the new one lands — still three.
    await pressGreyed(page, "Withdraw Proposal");
    await page.waitForTimeout(600);
    assert.equal(await hintCount(page), 3, "a fourth press keeps the stack at three");
    assert.deepEqual(await depths(page), ["2", "1", "0"], "the fan is whole again");

    // The front note's close button clears it, and the next note comes forward.
    await page.locator(".claim-toast.is-front").getByRole("button", { name: "Close" }).click();
    await waitCount(page, 2);
    assert.deepEqual(await depths(page), ["1", "0"], "the next note comes forward");

    // Each note keeps its own clock: a note pressed later outlives the one before it.
    await page.reload();
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await dismissWelcome(page);
    await page.waitForLoadState("networkidle");
    await pressGreyed(page, "Approve and Send Offers");
    await waitCount(page, 1);
    await page.waitForTimeout(3000);
    await pressGreyed(page, "Withdraw Proposal");
    await waitCount(page, 2);
    await waitCount(page, 1);
    assert.ok(await frontText(page), "the later note is still showing after the first one's time ends");
    await waitCount(page, 0);

    // A press on the step's plain words is not answered.
    const words = page.locator("#step-offer fieldset.claim-lock p").first();
    await words.scrollIntoViewIfNeeded();
    const wb = await words.boundingBox();
    await page.mouse.click(wb.x + 30, wb.y + wb.height / 2);
    await page.waitForTimeout(400);
    assert.equal(await hintCount(page), 0, "plain words stay quiet");

    // Claim it, and the same button does its real work with no note in between.
    await page.getByRole("button", { name: "Claim", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.waitForLoadState("networkidle");
    assert.equal(await page.evaluate(() => !!document.querySelector("fieldset.claim-lock")), false, "the lock is gone once claimed");
    await page.getByRole("button", { name: "Approve and Send Offers" }).first().click();
    await page.waitForSelector("dialog.mail-preview[open]", { timeout: 15000 });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
