/* Your Account in its R1 layout (the owner, 21 November 2026, from the revised mock-ups he approved): one header
 * card — your photo at reading size with Change Photo as a pencil button over its corner, your name as the
 * heading and the details Connect syncs beside it, then a status row with availability on the left and
 * readiness progress plus the away summary on the right — with Away Dates and Readiness folded below it, and a
 * master admin's two sections folded at the bottom. Each assertion below fails on the stacked-sections page
 * this replaced. Fictional people only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, setSettingRaw, sessionFor, api, sql, personId, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { fictionalPhoto } from "../ops/fake-intranet.mjs";
import { localDay } from "../site/shared/time.mjs";

const ALEX = "alex.moreno@example.org", BLAKE = "blake.oneill@example.org", CHARLIE = "charlie.nguyen@example.org";
const ADMIN = "fictional.admin@example.org", PASSWORD = "fictional-start-2";
const day = (n) => localDay(new Date(Date.now() + n * 86400000));

let db, site, alexCookie, masterCookie;

const stagePause = async (email, setBy, coordinatorClear) => {
  const pid = await personId(email);
  await sql(`UPDATE supporter_years SET availability = 'Unavailable' WHERE person_id = $1`, [pid]);
  await sql(`INSERT INTO supporter_pauses (person_id, program_year, set_by, coordinator_clear)
    SELECT person_id, program_year, $2, $3 FROM supporter_years WHERE person_id = $1 ORDER BY program_year DESC LIMIT 1`, [pid, setBy, coordinatorClear]);
};

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ADMIN;
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ADMIN, PASSWORD);
  await setSettingRaw("mail.mode", "paused");
  // Alex as the approved mock-ups staged him: pronouns on the record, a photo uploaded (so the waiting note
  // shows under the profile), and two away ranges — one he is in now, one next month.
  await sql(`UPDATE people SET pronouns = 'he/him' WHERE email = $1`, [ALEX]);
  alexCookie = await sessionFor(ALEX);
  const photo = await api("me.photo.set", { dataUrl: fictionalPhoto(1) }, { cookie: alexCookie });
  assert.equal(photo.ok, true, JSON.stringify(photo));
  assert.equal((await api("supporter.away.add", { startsOn: day(0), endsOn: day(2) }, { cookie: alexCookie })).ok, true);
  assert.equal((await api("supporter.away.add", { startsOn: day(28), endsOn: day(43) }, { cookie: alexCookie })).ok, true);
  // Blake's pause only a coordinator can clear; Charlie's is the automatic one.
  await stagePause(BLAKE, "coordinator", true);
  await stagePause(CHARLIE, "system", false);
  const r = await api("auth.master", { user: ADMIN, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  masterCookie = cookieValue(r.setCookies, "__Host-spill_staff");
  site = await serveSite(handle);
});
after(async () => {
  if (site) await site.close();
  await db.close();
  await closeAdmin();
  delete process.env.SPILL_MASTER_ADMINS;
});

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const visit = async (cookie) => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, cookie);
    await s.page.goto(`${site.origin}/portal/#/account`);
    await s.page.waitForSelector("#main h1", { timeout: 15000 });
    await s.page.waitForLoadState("networkidle");
    for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    return { browser, ...s };
  };
  const main = (page) => page.locator("#main");

  test(`the header card: photo with its pencil button, name as the heading, the synced details (${name})`, opts, async () => {
    const { browser, page } = await visit(alexCookie);
    try {
      const card = main(page).locator("section.acct-card");
      assert.equal(await card.count(), 1, "one header card");
      assert.equal(await card.locator(".acct-name").innerText(), "Alex Moreno", "the name is the heading");
      assert.ok(await card.getByText("Student Supporter", { exact: true }).count(), "the highest-role badge");
      const dts = await card.locator("dl.profile-list dt").allInnerTexts();
      assert.deepEqual(dts, ["Email", "Pronouns", "Supporter ID"], "the name is not repeated as a row");
      assert.ok(await card.getByText("alex.moreno@example.org").count(), "the email shows");
      assert.ok(await card.getByText("he/him", { exact: true }).count(), "the pronouns show");
      assert.ok(await card.getByText("#9001", { exact: true }).count(), "the Supporter ID shows");
      assert.ok(await card.getByText("sync from Badger Supports Connect").count(), "the synced note is kept in full");
      assert.ok(await card.getByText("Your new photo shows here now.").count(), "the waiting note sits in the photo tools");
      const edit = card.locator("button.photo-edit");
      assert.equal(await edit.count(), 1, "one photo button");
      assert.equal(await edit.getAttribute("aria-label"), "Change Photo", "the button keeps its name");
      const face = await card.locator(".photo-own-face").boundingBox();
      const pic = await card.locator(".photo-own-face .avatar-xl").boundingBox();
      const btn = await edit.boundingBox();
      assert.ok(pic.width >= 96, `the photo reads as a photo (${Math.round(pic.width)}px)`);
      assert.ok(btn.x > face.x + face.width / 2 && btn.y > face.y + face.height / 2, "the button overlaps the photo's bottom-right corner");
      const chooser = page.waitForEvent("filechooser", { timeout: 5000 });
      await edit.click();
      assert.ok(await chooser, "pressing it opens the photo flow");
    } finally { await browser.close(); }
  });

  test(`the status row: availability, readiness progress and the away summary (${name})`, opts, async () => {
    const { browser, page } = await visit(alexCookie);
    try {
      const row = main(page).locator(".acct-status");
      assert.equal(await row.count(), 1, "one status row under the rule");
      assert.ok(await row.getByText("Availability", { exact: true }).count(), "availability on the left");
      const toggle = row.locator("input#availability");
      assert.equal(await toggle.count(), 1, "the switch is there");
      assert.equal(await toggle.isChecked(), true, "and on, as staged");
      assert.match(await row.locator(".ready-progress-label").innerText(), /\d+ of \d+ Steps Done/, "the readiness progress line");
      const away = row.locator(".acct-away");
      assert.equal(await away.locator(".acct-away-line").count(), 2, "each away range on its own line");
      assert.ok(await away.getByText("Away:", { exact: true }).count(), "the Away label from Coverage");
      assert.equal(await away.getByText("Away Now", { exact: true }).count(), 1, "the current range is badged");
    } finally { await browser.close(); }
  });

  test(`Away Dates and Readiness are folds below the card, and the summary follows the fold (${name})`, opts, async () => {
    const { browser, page } = await visit(alexCookie);
    try {
      const folds = main(page).locator("details.fold-card");
      assert.equal(await folds.count(), 2, "two folds for a supporter");
      const titles = await folds.locator("summary strong").allInnerTexts();
      assert.equal(titles[0], "Away Dates");
      assert.match(titles[1], /^Your \d{4}-\d{2} Readiness$/, "the readiness fold keeps its year's heading");
      const open = () => page.evaluate(() => [...document.querySelectorAll("#main details.fold-card")].map((d) => d.open));
      assert.deepEqual(await open(), [false, false], "both start closed");
      await folds.nth(0).locator("summary").click();
      const list = folds.nth(0).locator('[data-away="list"]');
      assert.equal(await list.locator("li").count(), 2, "both ranges are listed in the fold");
      assert.ok(await folds.nth(0).locator('[data-away="form"]').count(), "the add form is in the fold");
      await list.locator("li").nth(1).getByRole("button", { name: /Remove away dates/ }).click();
      await page.waitForFunction(() => document.querySelectorAll(".acct-away .acct-away-line").length === 1, null, { timeout: 10000 });
      assert.equal(await list.locator("li").count(), 1, "the fold's list drops the range");
      // Put the range back through the fold's own form, so the next browser's tests stage from the same two.
      const form = folds.nth(0).locator('[data-away="form"]');
      await form.locator("input[type='date']").nth(0).fill(day(28));
      await form.locator("input[type='date']").nth(1).fill(day(43));
      await form.locator('[data-away="add"]').click();
      await page.waitForFunction(() => document.querySelectorAll(".acct-away .acct-away-line").length === 2, null, { timeout: 10000 });
      await folds.nth(1).locator("summary").click();
      assert.ok(await folds.nth(1).locator(".readiness-list li").count() > 0, "the checklist is in the readiness fold");
      assert.ok(await folds.nth(1).getByText("Training", { exact: true }).count(), "with its steps named");
    } finally { await browser.close(); }
  });

  test(`a coordinator pause replaces the switch; a system pause sits above it (${name})`, opts, async () => {
    const blake = await visit(await sessionFor(BLAKE));
    try {
      const row = main(blake.page).locator(".acct-status");
      assert.ok(await row.getByText("a coordinator needs to turn them back on").count(), "the coordinator pause is stated");
      assert.equal(await row.locator("input#availability").count(), 0, "no switch a coordinator must clear");
    } finally { await blake.browser.close(); }
    const charlie = await visit(await sessionFor(CHARLIE));
    try {
      const row = main(charlie.page).locator(".acct-status");
      assert.ok(await row.getByText("paused after you declined several SPILLs in a row").count(), "the system pause is stated");
      const toggle = row.locator("input#availability");
      assert.equal(await toggle.count(), 1, "the switch stays for a pause you can clear yourself");
      assert.equal(await toggle.isChecked(), false, "and it is off while paused");
    } finally { await charlie.browser.close(); }
  });

  test(`a master admin's Connect and password sections are folds at the bottom (${name})`, opts, async () => {
    const { browser, page } = await visit(masterCookie);
    try {
      assert.equal(await main(page).locator("section.acct-card").count(), 1, "the header card is there for an admin too");
      const folds = main(page).locator("details.fold-card");
      const titles = await folds.locator("summary strong").allInnerTexts();
      assert.ok(titles.includes("Sign in with Badger Supports Connect"), `the Connect section is a fold (${titles.join(" | ")})`);
      assert.ok(titles.includes("Your Password"), "the password section is a fold");
      assert.ok(titles.includes("Recovery Codes"), "the recovery codes section is a fold (28 November 2026)");
      const pw = folds.nth(titles.indexOf("Your Password"));
      await pw.locator("summary").click();
      assert.ok(await pw.locator("#mp-current").count(), "the password form is inside its fold");
    } finally { await browser.close(); }
  });
}
