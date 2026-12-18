/* The confirm pop-up's new controls in a real browser (the owner, 12 November 2026):
 * Edit Template shows only for whoever may edit templates and takes them to the editor and
 * back — to the new preview when the edit was published, the original when it was not;
 * Custom opens the composer with the stored one-offs for that email.
 * Screenshots are saved to evidence/email-oneoff/. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, caseDetail, claim, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const PRIYA = "priya.natarajan@example.org";
const CASEY = "casey.kim@example.org";
const OUT = path.join(process.cwd(), "evidence/email-oneoff");

let db, site, priyaCase, jordanCase;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  fs.mkdirSync(OUT, { recursive: true });
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

async function proposedBy(cookie) {
  const { caseId } = await newCase({});
  await claim(caseId, cookie);
  const d0 = await caseDetail(caseId, cookie);
  const s = await api("coord.screen", { caseId, version: d0.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d0.original, reviewed: true }, { cookie });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal((await api("coord.clear", { caseId, version: s.version }, { cookie })).ok, true);
  const rec = await api("coord.recommend", { caseId }, { cookie });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  const d = await caseDetail(caseId, cookie);
  const ids = rec.candidates.slice(0, 2).map((x) => x.personId);
  assert.equal((await api("coord.propose", { caseId, version: d.case.version, personIds: ids }, { cookie })).ok, true);
  return caseId;
}

async function openPopup(page, caseId) {
  await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
  await page.waitForSelector("#main h1", { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  await page.getByRole("button", { name: "Approve and Send Offers" }).first().click();
  await page.waitForSelector("dialog.mail-preview[open]", { timeout: 15000 });
  return page.locator("dialog.mail-preview[open]");
}

test("the pop-up: Edit for editors only, the one-off composer, and the return from editing", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const priya = await sessionFor(PRIYA);
  priyaCase = await proposedBy(priya);
  const storedSave = await api("mail.oneoffs.save", { template: "assignment_offer", name: "Warmer offer", subject: "A warmer stored subject", body: "A warmer stored body." }, { cookie: priya });
  assert.equal(storedSave.ok, true, JSON.stringify(storedSave));

  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, priya);
    const page = s.page;
    const dialog = await openPopup(page, priyaCase);
    // (a) The pop-up with both new controls, for someone who may edit templates.
    await dialog.getByRole("button", { name: "Edit Template" }).waitFor();
    await dialog.getByRole("button", { name: "Custom" }).waitFor();
    // The pop-up scrolls: bring the Edit / one-off / Send rows into view for the picture.
    await dialog.evaluate((el) => { el.scrollTop = el.scrollHeight; const f = el.querySelector("form"); if (f) f.scrollTop = f.scrollHeight; });
    await page.waitForTimeout(300);
    await dialog.screenshot({ path: path.join(OUT, "confirm-popup.png") });
    const subjectBefore = (await dialog.locator(".mail-preview-meta dd").nth(1).innerText()).trim();

    // The composer, with the stored one-off offered as a starting point.
    await dialog.getByRole("button", { name: "Custom" }).click();
    await dialog.locator("#oneoff-body").waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll("dialog.mail-preview[open] #oneoff-stored option")].some((o) => o.textContent.includes("Warmer offer")), null, { timeout: 15000 });
    const options = await dialog.locator("#oneoff-stored option").allInnerTexts();
    assert.ok(options.some((x) => x.includes("Warmer offer")), `stored one-off offered: ${options}`);
    await dialog.screenshot({ path: path.join(OUT, "oneoff-composer.png") });
    await dialog.locator("#oneoff-subject").fill("A unique subject from the browser");
    await dialog.locator("#oneoff-body").fill("A unique body written in the browser, for this send only.");
    await dialog.getByRole("button", { name: "Preview the One-Off" }).click();
    await dialog.getByText("Custom wording applies to this email only").waitFor({ timeout: 15000 });
    const oneOffSubject = (await dialog.locator(".mail-preview-meta dd").nth(1).innerText()).trim();
    assert.equal(oneOffSubject, "A unique subject from the browser");
    await dialog.screenshot({ path: path.join(OUT, "oneoff-preview.png") });
    await dialog.getByRole("button", { name: "Back to the Template Email" }).click();
    await dialog.getByRole("button", { name: "Edit Template" }).waitFor();

    // Edit: to the editor, and back with nothing saved — the original preview returns.
    await dialog.getByRole("button", { name: "Edit Template" }).click();
    await page.waitForSelector(".mail-return-bar", { timeout: 15000 });
    await page.getByRole("button", { name: "Back to the Email You're Sending" }).click();
    await page.waitForSelector("dialog.mail-preview[open]", { timeout: 20000 });
    const dialog2 = page.locator("dialog.mail-preview[open]");
    assert.equal((await dialog2.locator(".mail-preview-meta dd").nth(1).innerText()).trim(), subjectBefore, "cancelled edit: the original preview");

    // Edit again; this time the template is published (by the editor persona, through the
    // same editor.save the editor page uses) while we are away — the return shows it.
    await dialog2.getByRole("button", { name: "Edit Template" }).click();
    await page.waitForSelector(".mail-return-bar", { timeout: 15000 });
    const casey = await sessionFor(CASEY);
    const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
    const { digest } = await import("../netlify/lib/content.mjs");
    const tpl = TEMPLATES.assignment_offer;
    const current = { subject: tpl.subject, preheader: tpl.preheader, blocks: tpl.blocks, footer: tpl.footer };
    const savedEdit = await api("editor.save", { scope: "email", changes: { "templates.assignment_offer": { value: { ...current, subject: "Edited while you were sending" }, base: digest(current) } } }, { cookie: casey });
    assert.equal(savedEdit.published, true, JSON.stringify(savedEdit));
    await page.getByRole("button", { name: "Back to the Email You're Sending" }).click();
    await page.waitForSelector("dialog.mail-preview[open]", { timeout: 20000 });
    const dialog3 = page.locator("dialog.mail-preview[open]");
    assert.equal((await dialog3.locator(".mail-preview-meta dd").nth(1).innerText()).trim(), "Edited while you were sending", "the new preview after an edit");
    await dialog3.screenshot({ path: path.join(OUT, "after-edit-preview.png") });
    await dialog3.getByRole("button", { name: "Cancel" }).click();
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }

  // A Response Coordinator who may send offers but not edit templates: no Edit control.
  // Since the grants ruling (6 December 2026) a Response Coordinator holds the content area
  // whole, so the cannot-edit sender is made by removing the role's content caps in the
  // setting for this section, and the setting is restored after.
  await setSettingRaw("roles.permissions", { response_coordinator: { remove: ["content.edit", "content.publish"] } });
  const rc = await sessionFor(RC);
  jordanCase = await proposedBy(rc);
  const browser2 = await playwright.chromium.launch();
  try {
    const s2 = await signedInPage(browser2, rc);
    const dialog = await openPopup(s2.page, jordanCase);
    await dialog.getByRole("button", { name: "Custom" }).waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Edit Template" }).count(), 0, "no Edit control without content.edit");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await s2.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser2.close(); }
  await setSettingRaw("roles.permissions", {});
});
