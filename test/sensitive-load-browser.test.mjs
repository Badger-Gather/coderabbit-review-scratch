/* The sensitive-load mark on the matching screen (Wellbeing Procedure, Wellbeing article;
 * gap item N9): in the Choose Supporters list, a Supporter who accepted a sensitive SPILL in
 * the last 30 days carries the mark — the heart glyph and the count, in the same time-line
 * pattern the assignments table uses — and a press opens the same popover with the count and
 * the most recent date. A Supporter with no sensitive load shows nothing at all: no mark, no
 * zero. Display only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import playwright from "playwright";
import { freshDatabase, loadApp, seed, sessionFor, sql, personId, setSettingRaw, closeAdmin } from "./helpers.mjs";
import { newCase, screenAndClear, RC } from "./flow.mjs";
import { skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";

let db, site, caseId;
const daysAgo = (d) => new Date(Date.now() - d * 86400000);
let seq = 0;

async function historyCase({ primary, secondary = null }) {
  const { recordIntake } = await import("../netlify/lib/domain/cases.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  seq += 1;
  const r = await tx((t) => recordIntake(t, {
    address: `sensitive.load.browser.${seq}@wisc.edu`,
    message: `Fictional sensitive-load browser history SPILL ${seq}.`,
    nonce: `sens-load-browser-${seq}`,
    isTest: false, now: new Date(),
  }));
  const c = (await sql(`SELECT id FROM cases WHERE spill_id = $1`, [r.spillId]))[0];
  await sql(`UPDATE cases SET primary_topic = $2, secondary_topic = $3 WHERE id = $1`, [c.id, primary, secondary]);
  return c.id;
}

async function onFile(caseId, email, days) {
  const pid = await personId(email);
  const ssid = (await sql(`SELECT ssid FROM supporters WHERE person_id = $1`, [pid]))[0].ssid;
  seq += 1;
  await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, accepted_at, closed_at, reply_token)
             VALUES ($1, $2, $3, $4, 1, 'Initial', 'included', $5, $5, $6)`,
    [`SENS-B-${seq}`, caseId, pid, ssid, daysAgo(days), `sens-b-token-${seq}`]);
}

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  // The monthly caps (2df52029, 3 December 2026) would cap Alex out of the list on his two
  // on-file accepts this month; this test is not about the caps, so it lifts them, as the
  // check-in suite does (fa1593f1).
  await setSettingRaw("matching.max_assignments_per_month", 0);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
  for (const key of ["suicide", "self-harm", "violence", "abuse", "sexual-assault"])
    await sql(`INSERT INTO topics (key, label) VALUES ($1, $1) ON CONFLICT DO NOTHING`, [key]);
  /* Alex carries a load of 2; Blake carries none. */
  await onFile(await historyCase({ primary: "violence" }), ALEX, 5);
  await onFile(await historyCase({ primary: "relationships", secondary: "abuse" }), ALEX, 20);
  const c = await newCase();
  await screenAndClear(c.caseId);
  caseId = c.caseId;
  const { handle } = await loadApp();
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };

  test(`the mark shows only for the Supporter with a load, and its popover carries the detail (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC), { width: 1280, height: 1200 });
    const page = s.page;
    try {
      await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
      await page.waitForSelector(".stepper", { timeout: 20000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      for (const d of await page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
      await page.locator(".stepper-item", { hasText: "Offer to Supporters" }).first().click();
      await page.waitForFunction(() => { const p = document.querySelector("#step-offer"); return p && !p.hidden; }, null, { timeout: 15000 });
      const tbl = page.locator("#step-offer .recommend-out table");
      await tbl.waitFor({ timeout: 15000 });
      await page.waitForFunction(() => { const t = document.querySelector("#step-offer .recommend-out table"); return t && t.innerText.includes("#9001"); }, null, { timeout: 15000 });
      const more = page.locator("#step-offer button", { hasText: "Show" }).first();
      if (await more.count()) { await more.click().catch(() => {}); }

      const alexRow = tbl.locator("tr", { hasText: "#9001" });
      const mark = alexRow.locator("button.time-line").first();
      assert.ok(await mark.count(), "Alex's row carries the mark");
      assert.equal(await mark.locator("svg").count(), 1, "the mark leads with the heart glyph");
      assert.match((await mark.innerText()).trim(), /2/, "the mark carries the count");
      assert.match(await mark.getAttribute("aria-label"), /2 sensitive SPILLs in the last 30 days/, "the mark's name carries the count sentence");

      const blakeRow = tbl.locator("tr", { hasText: "#9002" });
      assert.equal(await blakeRow.locator("button.time-line").count(), 0, "Blake, with no load, shows nothing");

      if (process.env.SENSITIVE_LOAD_SHOT) {
        await mark.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.SENSITIVE_LOAD_SHOT}-list.png` });
      }

      await mark.click();
      const pop = page.locator(".time-pop:not([hidden])");
      assert.equal(await pop.count(), 1, "one popover open");
      assert.equal(await pop.getAttribute("aria-label"), "Sensitive SPILLs", "the popover is named for the load");
      const text = await pop.innerText();
      assert.ok(text.includes("2 sensitive SPILLs in the last 30 days"), "the popover shows the count");
      assert.ok(text.includes("Most recent:"), "the popover shows the most recent date");
      if (process.env.SENSITIVE_LOAD_SHOT) await page.screenshot({ path: `${process.env.SENSITIVE_LOAD_SHOT}-popover.png` });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".time-pop:not([hidden])"), null, { timeout: 5000 });
    } finally { await browser.close(); }
  });
}
