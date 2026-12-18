/* The two supporter-email features in a real browser (the owner, 23 November 2026): the
 * portal-changes callout on Membership › Active Supporters, the Write an Email composer
 * (filled, and its preview pop-up), and a template saved from the composer appearing in
 * the content editor's Email Templates list. Screenshots are saved to
 * evidence/supporter-email/. Fictional data only; Sending mode is paused, so nothing
 * leaves the rig. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const EDITOR = "casey.kim@example.org";
const OUT = path.join(process.cwd(), "evidence/supporter-email");

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  fs.mkdirSync(OUT, { recursive: true });
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the callout, the composer, and the saved template in the editor list", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const morgan = await sessionFor(MEMBERSHIP);
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, morgan);
    const page = s.page;

    // 1. The portal-changes callout, above Active Supporters.
    await page.goto(`${site.origin}/portal/#/membership?tab=active`);
    const callout = page.locator("section.send-callout", { hasText: "Tell Active Supporters the Portal Has Changed" });
    await callout.waitFor({ timeout: 15000 });
    await callout.screenshot({ path: path.join(OUT, "01-portal-update-callout.png") });

    // 2. The composer, filled in.
    await page.goto(`${site.origin}/portal/#/write`);
    await page.locator("#mw-name").waitFor({ timeout: 15000 });
    await page.locator("#mw-name").fill("Winter Social Invite");
    await page.locator("#mw-subject").fill("Winter social on Friday");
    await page.locator("#mw-heading").fill("Winter social");
    await page.locator("#mw-body").fill("Hi {{first_name}},\n\nBring a friend.");
    await page.locator("#mw-button").fill("Open the portal");
    await page.screenshot({ path: path.join(OUT, "02-write-composer.png"), fullPage: true });

    // Its preview pop-up: the send is shown before anything is queued.
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const dialog = page.locator("dialog.mail-preview[open]");
    await dialog.waitFor({ timeout: 15000 });
    await page.waitForFunction(() => [...document.querySelectorAll("dialog.mail-preview[open] option")].some((o) => o.textContent.includes("Winter social on Friday")), null, { timeout: 15000 });
    await dialog.screenshot({ path: path.join(OUT, "03-write-preview.png") });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }

  // Keep as a Template (sending alone saves nothing since the combine, 3 December 2026;
  // the send itself is covered by the node suite).
  const sent = await api("mail.custom.saveTemplate", { audience: "supporters",
    create: { name: "Winter Social Invite", subject: "Winter social on Friday", heading: "Winter social",
      body: "Hi {{first_name}},\n\nBring a friend.", buttonLabel: "Open the portal", buttonLink: "portal" } }, { cookie: morgan });
  assert.equal(sent.ok, true, JSON.stringify(sent));

  // 3. The saved template in the editor's Email Templates list.
  const casey = await sessionFor(EDITOR);
  const browser2 = await playwright.chromium.launch();
  try {
    const s2 = await signedInPage(browser2, casey);
    const page = s2.page;
    await page.goto(`${site.origin}/portal/#/content?tab=email`);
    await page.waitForFunction(() => [...document.querySelectorAll("option")].some((o) => o.value === "custom_winter_social_invite"), null, { timeout: 20000 });
    const picker = page.locator("select:has(option[value='custom_winter_social_invite'])");
    await picker.selectOption("custom_winter_social_invite");
    await page.waitForFunction(() => [...document.querySelectorAll("input")].some((i) => i.value === "Winter social on Friday"), null, { timeout: 20000 });
    await page.screenshot({ path: path.join(OUT, "04-editor-list.png") });
    await s2.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser2.close(); }
});
