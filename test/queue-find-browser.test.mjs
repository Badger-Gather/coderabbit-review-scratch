/* The case queue's find box (the owner, 15 November 2026): a tab's rows arrive in one answer, and the box
 * narrows the rows already on screen as you type — by reference, by coordinator, and by the words the stage
 * column shows. Clearing the box brings the whole tab back. It asks the server for nothing and can only
 * narrow what the signed-in role was already sent. Fictional data only. Skipped for a browser Playwright
 * hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, sql, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { RC } from "./flow.mjs";

const SAM = "sam.okafor@example.org";
const SCREENING = 14, JORDAN = 5, SAM_CASES = 3;
let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  const mk = async (spillId, status, coordinatorEmail, hoursAgo) => {
    const pid = coordinatorEmail ? await personId(coordinatorEmail) : null;
    await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, current_coordinator)
      VALUES ($1, '2026-27', $2, NOW() - ($3 || ' hours')::interval, 'fixture', $4)`, [spillId, status, String(hoursAgo), pid]);
  };
  for (let i = 1; i <= SCREENING; i++) await mk(`SPILL-91${String(i).padStart(2, "0")}`, "awaiting_screening", null, SCREENING - i);
  for (let i = 1; i <= JORDAN; i++) await mk(`SPILL-92${String(i).padStart(2, "0")}`, "cleared", RC, 30 - i);
  for (let i = 1; i <= SAM_CASES; i++) await mk(`SPILL-93${String(i).padStart(2, "0")}`, "cleared", SAM, 20 - i);
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const visit = async (tab) => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC));
    await s.page.goto(`${site.origin}/portal/#/queue?tab=${tab}`);
    await s.page.waitForSelector("#queue-find", { timeout: 15000 });
    for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    return { browser, ...s };
  };
  const rows = (page) => page.locator("#main tbody tr").count();
  const find = async (page, text, expected) => {
    await page.fill("#queue-find", text);
    await page.waitForFunction((n) => document.querySelectorAll("#main tbody tr").length === n, expected, { timeout: 10000 });
  };

  test(`screening: find narrows by reference and clearing restores the tab (${name})`, opts, async () => {
    const { browser, page, errors } = await visit("screening");
    try {
      assert.equal(await rows(page), SCREENING, "the whole tab is there first");
      assert.equal(await page.locator(".list-count").innerText(), `${SCREENING} of ${SCREENING} shown`);
      await find(page, "SPILL-9107", 1);
      assert.ok(await page.getByText("SPILL-9107").count(), "the matching SPILL is the one left");
      assert.equal(await page.locator(".list-count").innerText(), `1 of ${SCREENING} shown`);
      await find(page, "", SCREENING);
      assert.equal(await page.locator(".list-count").innerText(), `${SCREENING} of ${SCREENING} shown`, "clearing restores the full tab");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`screening: the stage words and No Coordinator Assigned match; a miss says so (${name})`, opts, async () => {
    const { browser, page } = await visit("screening");
    try {
      await find(page, "awaiting screening", SCREENING);
      await find(page, "no coordinator assigned", SCREENING);
      await find(page, "zzzzqq", 0);
      assert.equal(await page.getByText("No SPILLs match that search.", { exact: true }).count(), 1, "the no-match line shows");
      await find(page, "", SCREENING);
    } finally { await browser.close(); }
  });

  test(`active: find narrows by coordinator and by stage (${name})`, opts, async () => {
    const { browser, page, errors } = await visit("active");
    try {
      assert.equal(await rows(page), JORDAN + SAM_CASES, "both coordinators' SPILLs are there first");
      await find(page, "jordan", JORDAN);
      await find(page, "okafor", SAM_CASES);
      await find(page, "needs matches", JORDAN + SAM_CASES);
      await find(page, "", JORDAN + SAM_CASES);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
