/* The delivery-problem error box in a real browser (the owner, 25 November 2026: "Where is my
 * retry button?"): for a final email that went out and then bounced, the box on the SPILL itself
 * offers "Retry the Send" — the same button a failed send gets — and pressing it leaves the box
 * showing the message is queued to send again. Fictional data only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { caseDetail, caseReadyToSend, claim, RC } from "./flow.mjs";
import { applyBounce } from "../netlify/lib/domain/inbound.mjs";

let db, site;
const bounced = {};   // one case per browser: pressing Retry changes the state the next visit sees

async function bouncedCase(email) {
  const c = await caseReadyToSend({ email });
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const msgId = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [c.caseId]))[0].id;
  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((t) => applyBounce(t, { reference: msgId, kind: "bounce", detail: "Delivery failed: the recipient mailbox was unavailable." }));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "delivery_problem");
  await claim(c.caseId, rc);
  return c.caseId;
}

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  bounced.chromium = await bouncedCase("fictional.bounced-browser@wisc.edu");
  bounced.webkit = await bouncedCase("fictional.bounced-browser2@wisc.edu");
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  test(`the error box offers Retry the Send for a bounced final email, and pressing it requeues the message (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC), { width: 1280, height: 1200 });
    try {
      await s.page.goto(`${site.origin}/portal/#/cases/${bounced[name]}`);
      await s.page.waitForSelector(".stepper", { timeout: 20000 });
      await s.page.waitForLoadState("networkidle").catch(() => {});
      for (const d of await s.page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
      const box = s.page.locator("#step-send .alert-error");
      await box.waitFor({ timeout: 20000 });
      const text = await box.innerText();
      assert.match(text, /could not be delivered/i, "the box names the problem");
      const retry = box.locator("button", { hasText: "Retry the Send" });
      assert.equal(await retry.count(), 1, "the box carries the retry button for a bounced send, as it does for a failed one");
      assert.equal(await box.locator("button", { hasText: "Email Operations" }).count(), 1, "the Email Operations button is still there");
      if (name === "chromium") await box.screenshot({ path: "/tmp/spill-retry-in-error-box.png" });
      await retry.click();
      const note = s.page.locator("#step-send .alert-info");
      await note.waitFor({ timeout: 20000 });
      assert.match(await note.innerText(), /queued to send again/i, "after the press, the box says the message is queued to send again");
      assert.deepEqual(s.errors, [], "no page errors");
    } finally { await browser.close(); }
  });
}
