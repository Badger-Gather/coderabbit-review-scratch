/* The reminders combine (3 December 2026): the case page and the Case Queue only nudge towards
 * Mail > Reminders — the case page's per-assignment control is a link that lands on the Reminders
 * page with that assignment already ticked, and a held assignment shows why instead of a send
 * control; the queue's bulk control is the same kind of link. Nothing on either page sends, and
 * the Reminders page's own hold rules govern every send. Fictional data only. Skipped for a
 * browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, sql } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { RC, newCase, screenAndClear, offer } from "./flow.mjs";

let db, site, caseId, dueId, heldId;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");   // the offers must actually go out, or the assignments never stand at "offered" and carry no reminder state
  ({ caseId } = await newCase());
  await screenAndClear(caseId);
  const rows = await offer(caseId, 2);
  dueId = rows[0].id; heldId = rows[1].id;
  // The first offer is three hours old, so its reminder is due; the second was offered just now,
  // so its reminder is held (the case is under two hours old).
  await sql(`UPDATE assignments SET offer_sent_at = NOW() - INTERVAL '3 hours', decision_due_at = NOW() + INTERVAL '6 hours' WHERE id = $1`, [dueId]);
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const dismissAnnouncements = async (page) => {
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
};

test("case page: the due assignment nudges into Reminders; the held one explains itself and offers no send", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, await sessionFor(RC));
    await s.page.goto(`${site.origin}/portal/#/cases/${caseId}`);
    await s.page.waitForSelector(".stepper", { timeout: 15000 });
    await dismissAnnouncements(s.page);
    await s.page.locator(".stepper-item", { hasText: "Track Decisions" }).first().click();
    await s.page.waitForSelector(`a[href="#/reminders?process=response&tick=assignment:${dueId}"]`, { timeout: 15000 });
    await dismissAnnouncements(s.page);
    // The held assignment has no nudge link and no send button anywhere on the page; the hold is
    // explained in the Reminders page's own words instead.
    assert.equal(await s.page.locator(`a[href*="tick=assignment:${heldId}"]`).count(), 0);
    assert.equal(await s.page.getByRole("button", { name: "Send a Reminder" }).count(), 0);
    assert.ok((await s.page.locator("body").innerText()).includes("reminder from"), "the held row shows when its reminder can go");
  } finally { await browser.close(); }
});

test("queue: the bulk control is a link into Reminders, not a send button", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, await sessionFor(RC));
    await s.page.goto(`${site.origin}/portal/#/queue`);
    await s.page.waitForSelector("a.reminder-bulk-btn", { timeout: 15000 });
    assert.equal(await s.page.locator("a.reminder-bulk-btn").getAttribute("href"), "#/reminders?process=response");
    assert.equal(await s.page.locator("button.reminder-bulk-btn").count(), 0);
  } finally { await browser.close(); }
});

test("reminders page: the nudge link lands with only that assignment ticked; held rows stay unticked", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, await sessionFor(RC));
    await s.page.goto(`${site.origin}/portal/#/reminders?process=response&tick=assignment:${dueId}`);
    await s.page.waitForSelector("#process-response table", { timeout: 15000 });
    await dismissAnnouncements(s.page);
    // A row's tick is its checkbox, input#rem-<type>-<id>, standing in its padded label.
    const dueBox = s.page.locator(`#rem-spill_offer-${dueId}`);
    assert.equal(await dueBox.isChecked(), true);
    assert.equal(await dueBox.isDisabled(), false);
    const heldBox = s.page.locator(`#rem-spill_offer-${heldId}`);
    assert.equal(await heldBox.isChecked(), false);
    assert.equal(await heldBox.isDisabled(), true);
    // Without the nudge parameter, the due row still starts ticked (the page's standing behaviour).
    await s.page.goto(`${site.origin}/portal/#/reminders`);
    await s.page.waitForSelector("#process-response table", { timeout: 15000 });
    assert.equal(await s.page.locator(`#rem-spill_offer-${dueId}`).isChecked(), true);
  } finally { await browser.close(); }
});
