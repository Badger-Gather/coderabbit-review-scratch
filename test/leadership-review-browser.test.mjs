/* Leadership Applications in a real browser — the reviewers' side (stream 3, 21 November
 * 2026): the review home with both positions, the Coordinator list with its filters, the
 * side-by-side comparison, the full application with every answer shown whole, the stage
 * moves clicked through to Approve, and Confirm Appointment & Promote — the dialog, then
 * the appointment standing on the page with its Connect update still waiting to be sent.
 * Fictional people only. Screenshots land in SPILL_SHOTS when it is set — they are the
 * shots the owner approves before anything publishes. Skipped for a browser Playwright
 * hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const ALEX = "alex.moreno@example.org";
const JULES = "jules.bennett@example.org";
const SAM = "sam.okafor@example.org";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

let db, site, origin, cookie;
const shots = process.env.SPILL_SHOTS || null;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };

function fullAnswers(def, files = {}, overrides = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return { ...out, ...overrides };
}

async function applyAs(cookie, position, overrides = {}) {
  assert.equal((await api("advancement.interest", { position, on: true }, { cookie })).ok, true);
  const started = await api("advancement.start", { position }, { cookie });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  const appId = started.view.application.id;
  const files = {};
  for (const s of started.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: appId, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: appId, answers: fullAnswers(started.form.def, files, overrides) }, { cookie });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  return appId;
}

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  const julesId = await personId(JULES);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at, record_status) VALUES ($1,'#9201',NOW(),'Active')
             ON CONFLICT (person_id) DO UPDATE SET record_status = 'Active'`, [julesId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW())
             ON CONFLICT (person_id, program_year)
             DO UPDATE SET annual_status = 'Active', availability = 'Available', activated_at = NOW()`, [julesId, label]);
  const alex = await sessionFor(ALEX);
  const jules = await sessionFor(JULES);
  const sam = await sessionFor(SAM);
  await applyAs(alex, "coordinator", { area: ["Membership Coordinator", "Operations Coordinator"] });
  await applyAs(jules, "coordinator", { area: ["Response Coordinator"] });
  await applyAs(sam, "associate_director");
  site = await serveSite(handle);
  origin = site.origin;
  cookie = await sessionFor(TAYLOR);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the reviewer journey: home, list, comparison, the full application, moves, confirm (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie);
    const settle = async () => { await page.waitForLoadState("networkidle"); };

    // The review home: both positions, with their counts.
    await page.goto(`${origin}/portal/#/advancement/review`);
    await page.waitForSelector('a[href="#/advancement/review/coordinator"]', { timeout: 15000 });
    await settle();
    await shot(page, "01-review-home.png");

    // The Coordinator list: two applications waiting.
    await page.locator('a[href="#/advancement/review/coordinator"]').click();
    await page.waitForSelector(".table-wrap tbody tr", { timeout: 15000 });
    await settle();
    assert.equal(await page.locator(".table-wrap tbody tr").count(), 2);
    await shot(page, "02-review-list.png");

    // Comparison: tick both, compare, and the answers align on the questions.
    const boxes = page.locator(".table-wrap tbody tr input[type=checkbox]");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await page.locator("button", { hasText: "Compare" }).click();
    await page.waitForSelector("table.adv-compare", { timeout: 15000 });
    await settle();
    const cmpText = await page.locator("table.adv-compare").textContent();
    assert.match(cmpText, /Membership Coordinator/);
    assert.match(cmpText, /Response Coordinator/);
    await shot(page, "03-compare.png");

    // The full application: both of Alex's roles shown whole, files listed, the record beside.
    // The name link is the row's first anchor; the row also carries its Review button now
    // (the missing-buttons fix, 6 December 2026), which opens the same application.
    await page.locator(".table-wrap tbody tr", { hasText: "Alex" }).locator("a").first().click();
    await page.waitForSelector("dl.answers", { timeout: 15000 });
    await settle();
    const body = await page.textContent("body");
    assert.match(body, /Membership Coordinator/);
    assert.match(body, /Operations Coordinator/);
    assert.match(body, /resume\.pdf/);
    await shot(page, "04-application.png");

    // The stage moves, clicked through: Start Review, Recommend, Approve.
    await page.locator("button", { hasText: "Start Review" }).click();
    await page.waitForSelector("button:text-is('Recommend')", { timeout: 15000 });
    await page.locator("button", { hasText: "Recommend" }).click();
    await page.waitForSelector("button:text-is('Approve')", { timeout: 15000 });
    await page.locator("button", { hasText: "Approve" }).click();
    await page.waitForSelector("button:text-is('Confirm Appointment & Promote')", { timeout: 15000 });
    await settle();
    await shot(page, "05-approved.png");

    // The confirm dialog: the roles the appointment carries, the effective date, the
    // optional record of who decided.
    await page.locator("button", { hasText: "Confirm Appointment & Promote" }).click();
    await page.waitForSelector("dialog.adv-dialog[open]", { timeout: 15000 });
    await settle();
    const dlg = page.locator("dialog.adv-dialog");
    assert.match(await dlg.textContent(), /SPILL Membership Coordinator/);
    assert.match(await dlg.textContent(), /SPILL Operations Coordinator/);
    await dlg.locator("input[type=date]").first().fill("2027-01-05");
    await shot(page, "06-confirm-dialog.png");

    // Confirm: the appointment stands on the page, its Connect update still waiting.
    await dlg.locator("button", { hasText: "Confirm Appointment" }).click();
    await page.waitForSelector("dialog.adv-dialog[open]", { state: "detached", timeout: 15000 }).catch(() => {});
    await page.waitForFunction(
      () => document.body.textContent.includes("Waiting to be sent to Connect."), { timeout: 15000 });
    await settle();
    const after = await page.textContent("body");
    assert.match(after, /Appointment/);
    assert.match(after, /Waiting to be sent to Connect\./);
    await shot(page, "07-appointment.png");

    assert.deepEqual(errors, [], "no page errors on the reviewer journey");
  } finally {
    await browser.close();
  }
});
