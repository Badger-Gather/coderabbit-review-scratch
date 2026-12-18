/* Leadership Applications in a real browser (stream 2, 21 November 2026): the Leadership
 * Opportunities section in Your Account, the interest toggle, the stepped application with its
 * autosave, the documents step taking a real PDF, review-before-send, the sent confirmation,
 * and the tracking the applicant sees afterwards. Fictional people only. Screenshots land in
 * SPILL_SHOTS when it is set — they are the shots the owner approves before anything publishes.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ALEX = "alex.moreno@example.org";
const TAYLOR = "taylor.brooks@example.org";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

let db, site, origin, cookie;
const shots = process.env.SPILL_SHOTS || null;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylor = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    await adv.publishTemplate(d, taylor, "Taylor Brooks", "coordinator", cur.def);
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  const alexId = await personId(ALEX);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,'#9001',NOW()) ON CONFLICT DO NOTHING`, [alexId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [alexId, label]);
  site = await serveSite(handle);
  origin = site.origin;
  cookie = await sessionFor(ALEX);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the applicant journey: interest, the stepped application, documents, review, send, tracking (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie);
    const settle = async () => {
      await page.waitForLoadState("networkidle");
      for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    };

    // Your Account: the Leadership Opportunities section, interest not yet recorded.
    await page.goto(`${origin}/portal/#/account`);
    await page.waitForSelector(".adv-position", { timeout: 15000 });
    await settle();
    const card = page.locator(".adv-position").first();
    assert.match(await card.locator("h3").textContent(), /Coordinator/);
    await shot(page, "01-account-interest-off.png");

    // Record interest: the Start button appears on the card.
    await card.locator("button.adv-interest").click();
    await page.waitForSelector(".adv-position a.btn-primary", { timeout: 15000 });
    await settle();
    await shot(page, "02-account-interest-on.png");

    // The application: start sheet, then Begin into the first step.
    await card.locator("a.btn-primary").click();
    await page.waitForSelector(".form-sheet", { timeout: 15000 });
    await settle();
    await page.locator("button", { hasText: "Begin" }).click();
    await page.waitForSelector(".form-section", { timeout: 15000 });
    await settle();
    await shot(page, "03-application-step-1.png");

    // Walk the steps: write in every box, pick the first choice where there is one, upload
    // both documents on the documents step, until the review step offers Send.
    let sawDocuments = false;
    for (let i = 0; i < 8; i++) {
      if (await page.locator("button", { hasText: "Send Application" }).count()) break;
      for (const ta of await page.locator(".form-section textarea").all()) {
        await ta.fill("A considered answer in my own words, written for this step of the application.");
      }
      const radios = await page.locator(".form-section input[type=radio]").all();
      if (radios.length) await radios[0].check();
      // The role question is select-all-that-apply: tick two roles, not one.
      const boxes = await page.locator(".form-section input[type=checkbox]").all();
      if (boxes.length) { await boxes[0].check(); if (boxes[1]) await boxes[1].check(); }
      const files = await page.locator(".form-section input[type=file]").all();
      if (files.length) {
        sawDocuments = true;
        const names = ["resume.pdf", "cover-letter.pdf"];
        for (const [j, input] of files.entries()) {
          await input.setInputFiles({ name: names[j] || `document-${j}.pdf`, mimeType: "application/pdf", buffer: PDF });
        }
        await page.waitForFunction(() => document.querySelector(".form-section")?.textContent.includes("resume.pdf"), null, { timeout: 15000 });
        await page.waitForFunction(() => document.querySelector(".form-section")?.textContent.includes("cover-letter.pdf"), null, { timeout: 15000 });
        await settle();
        await shot(page, "04-documents-step.png");
      }
      await page.locator(".form-sheet .btn-primary").last().click();
      await page.waitForTimeout(400);
      await settle();
    }
    assert.equal(sawDocuments, true, "the walk reached the documents step");
    assert.equal(await page.locator("button", { hasText: "Send Application" }).count(), 1, "the review step offers Send");
    await shot(page, "05-review.png");

    // Send: the confirmation sheet, in the template's own words.
    await page.locator("button", { hasText: "Send Application" }).click();
    await page.waitForFunction(() => document.body.textContent.includes("Application Sent"), null, { timeout: 15000 });
    await settle();
    await shot(page, "06-sent.png");

    // Back in Your Account the card now tracks the application: its stage, and withdrawal.
    await page.goto(`${origin}/portal/#/account`);
    await page.waitForSelector(".adv-position", { timeout: 15000 });
    await settle();
    const tracked = page.locator(".adv-position").first();
    assert.match(await tracked.textContent(), /Submitted/);
    await shot(page, "07-account-tracking.png");
    await tracked.locator("button", { hasText: "Withdraw Application" }).click();
    await page.waitForSelector("dialog.adv-dialog[open]", { timeout: 15000 });
    await shot(page, "08-withdraw-dialog.png");
    await page.locator("dialog.adv-dialog button", { hasText: "Keep My Application" }).click();
    await page.waitForSelector("dialog.adv-dialog[open]", { state: "detached", timeout: 15000 }).catch(() => {});

    // And the server agrees: submitted, with its two documents kept.
    const r = await api("advancement.application", { position: "coordinator" }, { cookie });
    assert.equal(r.view.application.status, "submitted");
    assert.equal(r.view.files.length, 2);
    assert.deepEqual(errors, [], "no script errors");
  } finally { await browser.close(); }
});
