/* The case page's email list, opened (the owner, 25 November 2026): every email in Messages and
 * History answers a press — the row itself, or its View button — with a pop-up showing the email:
 * who it went to, its subject, when it went, and the body where one was kept. A Development Mode
 * email shows the body caught in the test mailbox; a sent email shows its subject and says no
 * body was kept. Grouped rows (the Offers card) open their own email. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, offer } from "./flow.mjs";
import { serveSite, signedInPage, playwright, skipUnless } from "./browser-site.mjs";

process.env.SPILL_TESTING_ALLOWED = "1";   // the deployment half of Development Mode (testing-flag.mjs)

const RC = "jordan.rivera@example.org";
let browser, site, db;
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp(); await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);

  // A live case, fully worked to the offers going out: every email on it has been sent for
  // real, so no body was kept for any of them.
  const live = await newCase({ email: "fictional.browser.live@wisc.edu" });
  S.liveCase = live.caseId;
  await screenAndClear(live.caseId);
  await offer(live.caseId);
  const ld = await caseDetail(live.caseId);
  S.liveIntake = ld.outbound.find((x) => x.kind === "intake_confirmation").id;
  S.liveOffer = ld.outbound.find((x) => x.kind === "assignment_offer").id;

  // A Development Mode case: its intake email is caught whole in the test mailbox.
  await setSettingRaw("testing.enabled", true);
  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const seeded = await tx((t) => recordIntake(t, { address: "fictional.browser.test@wisc.edu",
    message: "A fictional SPILL written while Development Mode is on, long enough to pass.", nonce: null, isTest: true }));
  S.testCase = (await sql(`SELECT id FROM cases WHERE spill_id = $1`, [seeded.spillId]))[0].id;
  const td = await caseDetail(S.testCase);
  S.testIntake = td.outbound.find((x) => x.kind === "intake_confirmation").id;
  const opened = await api("coord.email", { caseId: S.testCase, messageId: S.testIntake }, { cookie: await sessionFor(RC) });
  assert.equal(opened.ok, true, JSON.stringify(opened));
  assert.ok(opened.email.html, "the caught body is there to show");
  S.testSubject = opened.email.subject;

  const { handle } = await import("../netlify/lib/router.mjs");
  browser = await playwright.chromium.launch();
  site = await serveSite(handle);
});
after(async () => { if (browser) await browser.close(); if (site) await site.close(); if (db) await db.close(); await closeAdmin(); });

async function casePage(browserRef, caseId) {
  const { page } = await signedInPage(browserRef, await sessionFor(RC));
  await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
  await page.waitForSelector(".receipt-list li[data-id]", { state: "attached", timeout: 20000 });
  // The welcome pop-up, where it appears, is not what is being read here.
  if (await page.locator("dialog.ann-dialog[open]").count()) await page.keyboard.press("Escape");
  // The list lives on the stepper's last step; open it, as a coordinator does.
  await page.locator(".stepper-item", { hasText: "Messages and History" }).click();
  await page.waitForSelector(".receipt-list li[data-id]", { state: "visible", timeout: 20000 });
  return page;
}

test("a Development Mode email opens from its row, and from its View button, body and all", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(browser, S.testCase);
  const row = page.locator(`.receipt-list li[data-id="${S.testIntake}"]`);
  await row.waitFor();
  assert.equal(await row.locator(".receipt-view").count(), 1, "the row carries a View button");

  await row.click({ position: { x: 40, y: 10 } });   // the row itself, not the button
  const dlg = page.locator("dialog.mail-preview[open]");
  await dlg.waitFor({ timeout: 10000 });
  assert.ok((await dlg.locator(".mail-preview-meta").innerText()).includes(S.testSubject), "the subject heads the pop-up");
  const frame = await dlg.locator("iframe").getAttribute("srcdoc");
  assert.ok(frame && frame.length > 200, "the body is shown in its frame");
  assert.ok(frame.includes("Badger SPILL"), "the body is the email itself");
  await dlg.locator(".dialog-head .icon-btn").click();
  await page.waitForSelector("dialog.mail-preview[open]", { state: "detached" });

  await row.locator(".receipt-view").click();        // the button opens it too
  await page.locator("dialog.mail-preview[open]").waitFor({ timeout: 10000 });
  await page.close();
});

test("a sent email opens with its subject and the word that no body was kept", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(browser, S.liveCase);
  const row = page.locator(`.receipt-list li[data-id="${S.liveIntake}"]`);
  await row.waitFor();
  await row.locator(".receipt-view").click();
  const dlg = page.locator("dialog.mail-preview[open]");
  await dlg.waitFor({ timeout: 10000 });
  const text = await dlg.innerText();
  assert.ok(text.includes("The body of this email was not kept."), text.slice(0, 400));
  assert.equal(await dlg.locator("iframe").count(), 0, "no frame: there is no body to frame");
  await page.close();
});

test("a row inside the grouped Offers card opens its own email", { skip: skipUnless("chromium") }, async () => {
  const page = await casePage(browser, S.liveCase);
  const row = page.locator(`.receipt-group li[data-id="${S.liveOffer}"]`);
  await row.waitFor();
  await row.click({ position: { x: 40, y: 8 } });
  const dlg = page.locator("dialog.mail-preview[open]");
  await dlg.waitFor({ timeout: 10000 });
  const head = await dlg.locator("h2").innerText();
  assert.ok(head.length > 0, "the pop-up names the email it opened");
  const text = await dlg.innerText();
  assert.ok(text.includes("Offer") || text.includes("offer"), text.slice(0, 400));
  await page.close();
});
