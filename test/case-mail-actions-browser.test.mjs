/* A case's own mail, acted on where it is diagnosed (combine candidate 15, 3 December 2026):
 * the case page's Messages and History receipts carry the Mail Queue's delivery actions for
 * that case's emails, for someone holding the queue's own permission (ops.queue) — and for no
 * one else. The buttons call the queue's own actions (ops.mail.*), so the server still refuses
 * anyone without ops.queue; a coordinator who may read the case but holds no queue permission
 * sees the same list as before, with no actions on it. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, caseDetail } from "./flow.mjs";
import { serveSite, signedInPage, playwright, skipUnless } from "./browser-site.mjs";

const PRIYA = "priya.natarajan@example.org";   // Associate Director: case.read AND ops.queue
const RC = "jordan.rivera@example.org";        // Response Coordinator: case.read, no ops.queue
let browser, site, db;
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp(); await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);

  // Three untouched cases, each with its intake confirmation still waiting to go.
  for (const [key, email] of [["send", "fictional.case.mail.send@wisc.edu"], ["cancel", "fictional.case.mail.cancel@wisc.edu"], ["plain", "fictional.case.mail.plain@wisc.edu"]]) {
    const c = await newCase({ email });
    const d = await caseDetail(c.caseId);
    const m = d.outbound.find((x) => x.kind === "intake_confirmation");
    assert.equal(m.status, "queued", `${key}: the intake email waits`);
    S[key] = { caseId: c.caseId, id: m.id };
  }
  // The Send case's email is scheduled three days out, so Send has something to bring forward.
  await sql(`UPDATE outbound_messages SET not_before = NOW() + INTERVAL '3 days' WHERE id = $1`, [S.send.id]);

  const { handle } = await import("../netlify/lib/router.mjs");
  browser = await playwright.chromium.launch();
  site = await serveSite(handle);
});
after(async () => { if (browser) await browser.close(); if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

async function casePage(email, caseId) {
  const { page } = await signedInPage(browser, await sessionFor(email));
  await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
  await page.waitForSelector(".receipt-list li[data-id]", { state: "attached", timeout: 20000 });
  if (await page.locator("dialog.ann-dialog[open]").count()) await page.keyboard.press("Escape");
  await page.locator(".stepper-item", { hasText: "Messages and History" }).click();
  await page.waitForSelector(".receipt-list li[data-id]", { state: "visible", timeout: 20000 });
  return page;
}

const statusOf = async (c) => (await caseDetail(c.caseId)).outbound.find((x) => x.id === c.id).status;

test("the queue's holder gets the Send button on the case's queued email, and it sends", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(PRIYA, S.send.caseId);
  const row = page.locator(`.receipt-list li[data-id="${S.send.id}"]`);
  await row.waitFor();
  const sendBtn = row.locator(".receipt-actions button").filter({ hasText: /^Send$/ });
  assert.equal(await sendBtn.count(), 1, "the Send button (ops.mail.sendNow) is offered on the case page");
  assert.match(await row.innerText(), /Scheduled for/, "the email is scheduled for later before");
  await sendBtn.click();
  await page.locator("dialog[aria-labelledby='confirm-title'] button[value='yes']").click();
  // Send Now makes a queued email due at once (it goes when the queue next runs): the row
  // redraws from the case no longer reading Scheduled, and the stored time is now.
  await page.waitForFunction((id) => {
    const li = document.querySelector(`.receipt-list li[data-id="${id}"]`);
    return li && !li.textContent.includes("Scheduled for");
  }, S.send.id, { timeout: 20000 });
  const after = (await caseDetail(S.send.caseId)).outbound.find((x) => x.id === S.send.id);
  assert.equal(after.status, "queued");
  assert.ok(new Date(after.not_before).getTime() <= Date.now() + 5000, "the email is due now");
  await page.close();
});

test("Cancel on the case page stops the case's queued email", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(PRIYA, S.cancel.caseId);
  const row = page.locator(`.receipt-list li[data-id="${S.cancel.id}"]`);
  await row.waitFor();
  const cancelBtn = row.locator(".receipt-actions button", { hasText: "Cancel" });
  assert.equal(await cancelBtn.count(), 1, "Cancel is offered on the case page");
  await cancelBtn.click();
  await page.locator("dialog[aria-labelledby='confirm-title'] button[value='yes']").click();
  await page.waitForFunction((id) => {
    const li = document.querySelector(`.receipt-list li[data-id="${id}"]`);
    return li && !li.querySelector(".receipt-actions");
  }, S.cancel.id, { timeout: 20000 });
  assert.equal(await statusOf(S.cancel), "cancelled", "the email was stopped, from the case page");
  await page.close();
});

test("a coordinator without the queue permission sees the list and no actions", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(RC, S.plain.caseId);
  const row = page.locator(`.receipt-list li[data-id="${S.plain.id}"]`);
  await row.waitFor();
  assert.equal(await page.locator(".receipts .receipt-actions").count(), 0, "no delivery actions without ops.queue");
  assert.equal(await statusOf(S.plain), "queued", "the email is untouched");
  await page.close();
});
