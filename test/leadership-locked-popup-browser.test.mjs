/* The advancement.locked pop-up fault, pinned in a real browser (stream 6, 22 November 2026).
 * Found during the stream-2 tracking previews: an autosave still in flight when the applicant
 * pressed Send landed after the application was sent, the server refused it, and the pop-up
 * showed the raw code "advancement.locked" instead of its mapped sentence. The fix stops the
 * autosave once the application is sent (a save already in flight may land, but its refusal is
 * not shown) and routes the apply flow's pop-ups through errorText. This test holds a save in
 * flight across the send — the exact race — and asserts no pop-up and no raw code ever appear
 * over the sent page. Fictional people only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ALEX = "alex.moreno@example.org";
const TAYLOR = "taylor.brooks@example.org";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

let db, site, origin, cookie;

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

test("a save still in flight at Send never pops a raw error code over the sent page (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie);
    const settle = async () => {
      await page.waitForLoadState("networkidle");
      for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    };
    // Hold the FIRST advancement.save in flight until the test releases it; every other
    // call passes straight through. This is the late-autosave race, made deterministic.
    // The hold wraps window.fetch inside the page (an init script), NOT a network route:
    // Playwright's route.continue() drops the session cookie on this rig and signs the
    // page out (proven by a probe run — the "me" call answered 401).
    await page.addInitScript(() => {
      const origFetch = window.fetch.bind(window);
      window.__holdSave = true;
      window.__saveHeld = false;
      window.fetch = async (input, init) => {
        const body = init && typeof init.body === "string" ? init.body : "";
        if (window.__holdSave && body.includes("\"advancement.save\"")) {
          window.__saveHeld = true;
          const started = Date.now();
          while (window.__holdSave && Date.now() - started < 30000) {
            await new Promise((r) => setTimeout(r, 100));
          }
        }
        return origFetch(input, init);
      };
    });

    await page.goto(`${origin}/portal/#/account`);
    await page.waitForSelector(".adv-position", { timeout: 15000 });
    await settle();
    const card = page.locator(".adv-position").first();
    await card.locator("button.adv-interest").click();
    await page.waitForSelector(".adv-position a.btn-primary", { timeout: 15000 });
    await card.locator("a.btn-primary").click();
    await page.waitForSelector(".form-sheet", { timeout: 15000 });
    await page.locator("button", { hasText: "Begin" }).click();
    await page.waitForSelector(".form-section", { timeout: 15000 });
    await settle();

    // Type an answer: the autosave fires and is held in flight by the wrap.
    const firstBox = page.locator(".form-section textarea").first();
    await firstBox.fill("A considered answer in my own words, written for this step of the application.");
    await page.waitForFunction(() => window.__saveHeld === true, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__saveHeld), true, "the autosave is in flight, held by the wrap");

    // Walk to the review step and send while that save is still in flight.
    for (let i = 0; i < 8; i++) {
      if (await page.locator("button", { hasText: "Send Application" }).count()) break;
      for (const ta of await page.locator(".form-section textarea").all()) {
        if (!(await ta.inputValue())) await ta.fill("A considered answer in my own words, written for this step of the application.");
      }
      const radios = await page.locator(".form-section input[type=radio]").all();
      if (radios.length) await radios[0].check();
      const boxes = await page.locator(".form-section input[type=checkbox]").all();
      if (boxes.length) { await boxes[0].check(); if (boxes[1]) await boxes[1].check(); }
      const files = await page.locator(".form-section input[type=file]").all();
      for (const [j, input] of files.entries()) {
        await input.setInputFiles({ name: ["resume.pdf", "cover-letter.pdf"][j] || `document-${j}.pdf`, mimeType: "application/pdf", buffer: PDF });
      }
      if (files.length) await page.waitForTimeout(600);
      await page.locator(".form-sheet .btn-primary").last().click();
      await page.waitForTimeout(400);
    }
    assert.equal(await page.locator("button", { hasText: "Send Application" }).count(), 1, "the review step offers Send");
    await page.locator("button", { hasText: "Send Application" }).click();
    await page.waitForFunction(() => document.body.textContent.includes("Application Sent"), null, { timeout: 15000 });

    // Now the held save lands, against an application that has been sent. The server refuses
    // it (advancement.locked) — and nothing may appear over the sent page: no pop-up, and the
    // raw code nowhere in the page's words.
    await page.evaluate(() => { window.__holdSave = false; });
    await page.waitForTimeout(3000);
    assert.equal(await page.locator("dialog.error-dialog[open]").count(), 0, "no error pop-up over the sent page");
    const bodyText = await page.evaluate(() => document.body.textContent);
    assert.doesNotMatch(bodyText, /advancement\.locked/, "the raw code is never shown");
    assert.match(bodyText, /Application Sent/, "the sent page stands");
    const r = await api("advancement.application", { position: "coordinator" }, { cookie });
    assert.equal(r.view.application.status, "submitted");
    assert.deepEqual(errors, [], "no script errors");
  } finally { await browser.close(); }
});
