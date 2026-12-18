/* One filled button in the step footer (the owner, 25 November 2026): the Offer step's bar
 * pairs its own Save button with Next, and both rendered filled (btn-primary) — Save blue
 * beside Next blue. The bar now holds one filled button at a time: while the step's own
 * action in the footer is the filled one, Next renders secondary; when that action goes
 * quiet (saved offers waiting, when "Approve and Send Offers" in the body is the filled
 * one), Next takes the fill back. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, claim, screenAndClear, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site, caseId, rc;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  rc = await sessionFor(RC);
  ({ caseId } = await newCase({}));
  await claim(caseId, rc);
  await screenAndClear(caseId, {});
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

/* The Offer step footer's buttons, in order: [{ text, primary, secondary }]. */
const bar = (page) => page.evaluate(() => [...document.querySelectorAll("#step-offer .step-foot > button")].map((b) => ({
  text: b.textContent.replace(/\s+/g, " ").trim(),
  primary: b.classList.contains("btn-primary"),
  secondary: b.classList.contains("btn-secondary"),
  hidden: b.hidden,
})));

async function waitOffer(page) {
  await page.waitForSelector("#main h1", { timeout: 15000 });
  await dismissWelcome(page);
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => {
    const s = document.querySelector("#step-offer .foot-action");
    return s && !s.hidden && s.textContent.includes("Save");
  }, null, { timeout: 15000 });
}
async function openCase(page) {
  await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
  await waitOffer(page);
}

test("the Offer bar holds one filled button: Save filled, Next quiet; offers saved, Next filled", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, rc);
    await openCase(page);

    // Nothing saved yet: Save is the step's own filled action, so Next is quiet.
    let buttons = await bar(page);
    const save = buttons.find((b) => b.text.includes("Save"));
    const next = buttons.find((b) => b.text.startsWith("Next"));
    const back = buttons.find((b) => b.text === "Back");
    assert.ok(save && next && back, `the bar holds Back, Save and Next, got: ${JSON.stringify(buttons)}`);
    assert.equal(save.primary, true, "Save is the filled button before anything is saved");
    assert.equal(next.primary, false, "Next is not filled while Save is");
    assert.equal(next.secondary, true, "Next takes the secondary style while Save is filled");
    assert.equal(back.secondary, true, "Back keeps its quiet style");
    assert.equal(buttons.filter((b) => b.primary).length, 1, "exactly one filled button in the bar");

    // Save two offers: the footer's Save goes quiet (the body's Approve and Send Offers is
    // the filled action now), so the bar's fill passes to Next.
    const rec = await api("coord.recommend", { caseId }, { cookie: rc });
    assert.equal(rec.ok, true, JSON.stringify(rec));
    const d = await caseDetail(caseId, rc);
    const proposed = await api("coord.propose", { caseId, version: d.case.version, personIds: rec.candidates.slice(0, 2).map((x) => x.personId) }, { cookie: rc });
    assert.equal(proposed.ok, true, JSON.stringify(proposed));

    // A reload, not a second goto: the address is unchanged, so goto would keep the old page.
    await page.reload();
    await waitOffer(page);
    buttons = await bar(page);
    const save2 = buttons.find((b) => b.text.includes("Save"));
    const next2 = buttons.find((b) => b.text.startsWith("Next"));
    assert.ok(next2, `the bar still holds Next, got: ${JSON.stringify(buttons)}`);
    if (save2 && !save2.hidden) assert.equal(save2.primary, false, "Save is quiet once offers are saved");
    assert.equal(next2.primary, true, "Next is filled once the bar's own action is quiet");
    assert.equal(buttons.filter((b) => b.primary).length, 1, "still exactly one filled button in the bar");
    assert.deepEqual(errors, [], "no page errors");
  } finally { await browser.close(); }
});
