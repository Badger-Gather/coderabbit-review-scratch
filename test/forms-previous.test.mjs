/* Updating your own forms shows what you answered before (the owner, 12 November 2026: "when you are
 * updating your own forms, it should show you what your answers were before").
 *
 * Two surfaces, both drawn from the newest saved record:
 *   - Portal › My forms: a form sent before opens with those answers in the fields to start from; an
 *     answer changed and sent again is the one shown next time, and the rest are still there.
 *   - A practice SPILL's resource recommendations: saved on the server, so leaving and coming back
 *     shows the set that was saved — the same as a live assignment already did.
 * Fictional people only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TRAINEE = "jules.bennett@example.org";   // a Student Supporter still in training: the onboarding forms are theirs
const PRACTICE = "harper.quinn@example.org";  // a ready trainee: a practice SPILL can be theirs
const P = "#my-onboarding_form";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c60000000049454e44ae426082", "hex");
const PROOF = process.env.SPILL_PROOF_DIR || "/tmp";
let db, site, cookie, pid;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  cookie = await sessionFor(TRAINEE);
  pid = await personId(TRAINEE);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

async function open(page) {
  await page.goto(`${site.origin}/portal/#/myforms/onboarding_form`);
  await page.waitForSelector(`${P}-majors`, { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
}
async function choose(page, id, name, buffer, mimeType) {
  await page.setInputFiles(`${P}-${id}`, { name, mimeType, buffer });
}
const ready = (page, id, name) => page.waitForFunction(([sel, n]) => document.querySelector(sel).closest(".q-file").querySelector(".file-status").textContent.includes(n),
  [`${P}-${id}`, name], { timeout: 10000 });
async function fill(page) {
  await choose(page, "rrr", "rrr.png", PNG, "image/png"); await ready(page, "rrr", "rrr.png");
  await page.fill(`${P}-wiscard`, "123456");
  await page.selectOption(`${P}-tshirt`, { index: 1 });
  await page.fill(`${P}-majors`, "Fictional Studies");
}
const send = (page) => page.locator("form .form-sheet-foot .btn-primary");
const sent = (page) => page.waitForSelector("#main a[href='#/myforms'].btn-primary", { timeout: 10000 });
/* From the sent page back into the same form, the way a person goes: My forms, then the form again.
 * (The address never changes on the sent page, so going straight to the form's address does nothing.) */
async function reopen(page) {
  await page.click("#main a[href='#/myforms'].btn-primary");
  await page.waitForSelector("a[href='#/myforms/onboarding_form']", { timeout: 15000 });
  await page.click("a[href='#/myforms/onboarding_form']");
  await page.waitForSelector(`${P}-majors`, { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
}
const fileStatus = (page, id) => page.evaluate((qid) => document.querySelector(`#${qid}-q .file-status`).textContent, `my-onboarding_form-${id}`);

test("a form sent before opens with its answers in place, and a changed answer is the one kept", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie, { width: 1280, height: 900 });
    await open(page); await fill(page);
    const shirt = await page.inputValue(`${P}-tshirt`);
    await send(page).click(); await sent(page);

    /* Leave, come back to update it: the answers sent before are the ones in the fields. */
    await reopen(page);
    assert.equal(await page.inputValue(`${P}-majors`), "Fictional Studies", "the majors answer is there to start from");
    assert.equal(await page.inputValue(`${P}-wiscard`), "123456", "the Wiscard answer is there");
    assert.equal(await page.inputValue(`${P}-tshirt`), shirt, "the T-shirt answer is there");
    assert.match(await fileStatus(page, "rrr"), /rrr\.png/, "the RRR file sent before is kept");
    await page.locator(`${P}-majors`).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(PROOF, "spill-forms-previous-1280.png") });

    /* Change one answer, send again: next time, the changed answer is the one shown — the rest stay. */
    await page.fill(`${P}-majors`, "Changed Studies");
    await send(page).click(); await sent(page);
    await reopen(page);
    assert.equal(await page.inputValue(`${P}-majors`), "Changed Studies", "the changed answer is the one kept");
    assert.equal(await page.inputValue(`${P}-wiscard`), "123456", "the answers not changed are still there");
    assert.equal(await page.inputValue(`${P}-tshirt`), shirt);
    await page.locator(`${P}-majors`).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(PROOF, "spill-forms-updated-1280.png") });
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), [], "no script errors");
  } finally { await browser.close(); }
});

test("a practice SPILL's saved recommendations are the ones shown on return", async () => {
  const harper = await personId(PRACTICE);
  const jordan = await personId("jordan.rivera@example.org");
  const scenario = (await sql(`SELECT id FROM practice_scenario_versions ORDER BY created_at LIMIT 1`))[0].id;
  const policy = (await sql(`SELECT id FROM deadline_policies ORDER BY created_at LIMIT 1`))[0].id;
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const attempt = (await sql(
    `INSERT INTO practice_attempts (practice_id, person_id, scenario_version_id, reviewer_id, requested_by, program_year, status, policy_id, decision_hours, response_hours, reply_token, accepted_at)
     VALUES ('PRAC-9901', $1, $2, $3, $3, $4, 'accepted', $5, 12, 24, 'proof-reply-token', NOW()) RETURNING id`,
    [harper, scenario, jordan, year, policy]))[0];
  // Practice SPILL is the Admin tier's alone since 24 November 2026, so the trainee whose saved
  // recommendations these are holds SPILL Admin standing; the saving and the return are unchanged.
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [harper]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [harper]);
  const ck = await sessionFor(PRACTICE);
  const found = await api("resources.search", { q: "", pageSize: 5 }, { cookie: ck });
  assert.ok(found.resources && found.resources.length, "the seeded catalogue has a resource to recommend");
  const resourceId = found.resources[0].id;
  const saved = await api("practice.recommend", { id: attempt.id, items: [{ resourceId, note: "Proof note" }] }, { cookie: ck });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const back = await api("practice.get", { id: attempt.id }, { cookie: ck });
  assert.equal(back.ok, true, JSON.stringify(back));
  assert.ok(Array.isArray(back.recommendations), "practice.get returns the saved recommendations");
  assert.equal(back.recommendations.length, 1, "the saved set is the one returned");
  assert.equal(back.recommendations[0].resourceId, resourceId);
  assert.equal(back.recommendations[0].note, "Proof note");
  assert.ok(back.recommendations[0].resource && back.recommendations[0].resource.name, "with the resource itself, as an assignment's are");
  if (process.env.SPILL_PROOF_DIR) fs.writeFileSync(path.join(PROOF, "practice-recommendations-proof.json"), JSON.stringify(back.recommendations, null, 2));
});
