/* The two assignment states, designed (the owner, 12 November 2026): "No open SPILL assignments"
 * and a cancelled assignment's page are drawn the way an empty list of SPILLs is drawn — the large
 * logo and the words in the title font — not as bare lines of text. And the portal footer, on a
 * member's page and on an Admin's page alike, no longer links to the changelog.
 * Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, sql, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const SHOTS = "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/Admin/Handoffs/active";
const MEMBER = "emery.santos@example.org";       // a supporter with no assignments at all
const PAST = "charlie.nguyen@example.org";       // a supporter whose past holds an offered cancellation
const ADMIN = "priya.natarajan@example.org";     // an Associate Director: the Admin surface
let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  const pid = await personId(PAST);
  const mk = async (spillId, asgId, status, type = "Initial") => {
    const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ($1, '2026-27', 'cleared', NOW(), 'fixture') RETURNING id`, [spillId]))[0];
    await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, reply_token)
      VALUES ($1, $2, $3, '#9003', 1, $4, $5, NOW(), $6)`, [asgId, c.id, pid, type, status, `tok-${asgId}`]);
  };
  await mk("SPILL-8202", "SPILL-8202-1", "declined");
  await mk("SPILL-8203", "SPILL-8203-M1", "cancelled", "Manual Override");
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const visit = async (email, hash = "/assignments") => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(email));
    await s.page.goto(`${site.origin}/portal/#${hash}`);
    await s.page.waitForSelector("#main h1", { timeout: 15000 });
    await s.page.waitForLoadState("networkidle");
    for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    return { browser, ...s };
  };

  test(`the portal footer shows no changelog link, member or Admin (${name})`, opts, async () => {
    for (const [email, hash] of [[MEMBER, "/assignments"], [ADMIN, "/today"]]) {
      const { browser, page } = await visit(email, hash);
      try {
        const footer = page.locator(".portal-footer");
        assert.equal(await footer.locator('a[href="/changelog/"]').count(), 0, `no changelog link in the footer for ${email}`);
        assert.doesNotMatch(await footer.innerText(), /Version History/, "the words are not in the footer");
        assert.ok(await footer.getByRole("link", { name: "Privacy" }).count(), "the other footer links remain");
      } finally { await browser.close(); }
    }
  });

  test(`no open assignments: the logo-led empty state, not a bare line (${name})`, opts, async () => {
    const { browser, page } = await visit(MEMBER);
    try {
      const box = page.locator("#main .empty-state.empty-big");
      assert.equal(await box.count(), 1, "the composed empty state is there");
      assert.ok(await box.locator(".logo-stage.spill-mark-large").count(), "the large staged logo leads it");
      assert.ok(await box.locator("img.logo-bottle").count(), "the logo picture itself is in it");
      assert.equal(await box.locator(".empty-title").evaluate((el) => el.textContent), "No open SPILL assignments", "the words, unchanged, in the title slot");
      assert.equal(await page.locator("#main details.fold-card").count(), 0, "still no past card when there is no past");
      if (name === "chromium") await page.screenshot({ path: `${SHOTS}/SPILL-ASSIGNMENTS-STATES-no-open.png` });
    } finally { await browser.close(); }
  });

  test(`a cancelled assignment's page: the same logo-led treatment (${name})`, opts, async () => {
    const { browser, page } = await visit(PAST);
    try {
      await page.locator("#main details.fold-card summary").click();
      await page.getByRole("link", { name: "SPILL-8203-M1" }).click();
      await page.waitForFunction(() => location.hash.startsWith("#/assignments/") && [...document.querySelectorAll("#main .empty-state")].some((el) => /cancelled/i.test(el.textContent)), null, { timeout: 15000 });
      const box = page.locator("#main .empty-state.today-empty");
      assert.equal(await box.count(), 1, "the composed empty state is there");
      assert.ok(await box.locator(".logo-stage.spill-mark-large").count(), "the large staged logo leads it");
      assert.ok(await box.locator("img.logo-bottle").count(), "the logo picture itself is in it");
      assert.equal(await box.locator("h2").evaluate((el) => el.textContent), "Cancelled", "the status is the heading");
      const text = await box.innerText();
      assert.match(text, /This assignment was cancelled\. You don’t need to do anything\./, "the calm line is under the heading");
      assert.match(text, /SPILL-8203/, "the SPILL is named under it");
      if (name === "chromium") await page.screenshot({ path: `${SHOTS}/SPILL-ASSIGNMENTS-STATES-cancelled-detail.png` });
    } finally { await browser.close(); }
  });
}
