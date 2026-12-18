/* My Assignments in a real browser: open rows as the table they have always been; a plain
 * "No open SPILL assignments" when nothing is open; finished rows folded into a Past Assignments
 * card that starts closed; a cancelled assignment's page as a centered notice, not a bare pill.
 * Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, sql, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const SHOTS = "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/Admin/Handoffs/active";
const PEOPLE = {
  open: ["blake.oneill@example.org", "#9002"],
  past: ["charlie.nguyen@example.org", "#9003"],
  mixed: ["dana.walsh@example.org", "#9004"],
  none: ["emery.santos@example.org", "#9005"],
  never: ["finley.adeyemi@example.org", "#9006"],
};
let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  const mk = async (who, spillId, asgId, status, offered, type = "Initial") => {
    const [email, ssid] = PEOPLE[who];
    const pid = await personId(email);
    const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ($1, '2026-27', 'cleared', NOW(), 'fixture') RETURNING id`, [spillId]))[0];
    await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, decision_due_at, reply_token)
      VALUES ($1, $2, $3, $4, 1, $5, $6, ${offered ? "NOW()" : "NULL"}, ${status === "offered" ? "NOW() + INTERVAL '2 days'" : "NULL"}, $7)`,
      [asgId, c.id, pid, ssid, type, status, `tok-${asgId}`]);
  };
  await mk("open", "SPILL-8101", "SPILL-8101-1", "offered", true);
  await mk("past", "SPILL-8102", "SPILL-8102-1", "declined", true);
  await mk("past", "SPILL-8103", "SPILL-8103-M1", "cancelled", true, "Manual Override");
  await mk("mixed", "SPILL-8104", "SPILL-8104-1", "accepted", true);
  await mk("mixed", "SPILL-8105", "SPILL-8105-1", "returned", true);
  await mk("never", "SPILL-8106", "SPILL-8106-M5", "cancelled", false, "Manual Override");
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
  const main = (page) => page.locator("#main");
  const card = (page) => page.locator("#main details.fold-card");
  const cardOpen = (page) => page.evaluate(() => document.querySelector("#main details.fold-card")?.open === true);

  test(`only open: the table, no plain line, no past card (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.open[0]);
    try {
      assert.ok(await main(page).getByText("SPILL-8101-1").count(), "the open assignment is listed");
      assert.equal(await main(page).getByText("No open SPILL assignments", { exact: true }).count(), 0);
      assert.equal(await card(page).count(), 0, "no past card");
    } finally { await browser.close(); }
  });

  test(`only past: the plain line and a closed Past Assignments card (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.past[0]);
    try {
      assert.equal(await main(page).getByText("No open SPILL assignments", { exact: true }).count(), 1);
      assert.equal(await card(page).count(), 1, "the past card is there");
      assert.equal(await cardOpen(page), false, "and it starts closed");
      assert.match(await card(page).locator("summary").innerText(), /Past Assignments/);
      assert.equal(await main(page).getByText("SPILL-8102-1").isVisible(), false, "past rows are hidden until it opens");
      await card(page).locator("summary").click();
      assert.equal(await cardOpen(page), true);
      assert.ok(await main(page).getByText("SPILL-8102-1").isVisible(), "declined row shows once opened");
      assert.ok(await main(page).getByText("SPILL-8103-M1").isVisible(), "the offered cancellation shows once opened");
      if (name === "chromium") await page.screenshot({ path: `${SHOTS}/SPILL-ASSIGNMENTS-LIST-past-card.png` });
    } finally { await browser.close(); }
  });

  test(`mixed: open table above, past folded below (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.mixed[0]);
    try {
      assert.ok(await main(page).getByText("SPILL-8104-1").isVisible(), "the open assignment is listed openly");
      assert.equal(await main(page).getByText("No open SPILL assignments", { exact: true }).count(), 0);
      assert.equal(await card(page).count(), 1);
      assert.equal(await cardOpen(page), false, "past starts closed");
      assert.equal(await main(page).getByText("SPILL-8105-1").isVisible(), false, "the returned row waits inside the card");
    } finally { await browser.close(); }
  });

  test(`neither: the plain line and nothing else (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.none[0]);
    try {
      assert.equal(await main(page).getByText("No open SPILL assignments", { exact: true }).count(), 1);
      assert.equal(await card(page).count(), 0, "no past card when there is no past");
      assert.equal(await main(page).locator("table").count(), 0, "no empty table");
    } finally { await browser.close(); }
  });

  test(`only a never-offered cancellation: treated as no assignments at all (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.never[0]);
    try {
      assert.equal(await main(page).getByText("No open SPILL assignments", { exact: true }).count(), 1);
      assert.equal(await card(page).count(), 0, "no past card for a record that was never the member's");
      assert.equal(await main(page).getByText("SPILL-8106-M5").count(), 0, "the record appears nowhere on the page");
    } finally { await browser.close(); }
  });

  test(`a cancelled assignment's page is a centered notice (${name})`, opts, async () => {
    const { browser, page } = await visit(PEOPLE.past[0]);
    try {
      await card(page).locator("summary").click();
      await main(page).getByRole("link", { name: "SPILL-8103-M1" }).click();
      // Both pages on this journey can hold an empty state since ASSIGNMENTS-STATES (the list's
      // no-open state is one too): wait for the notice itself, not for any empty state.
      await page.waitForFunction(() => location.hash.startsWith("#/assignments/") && [...document.querySelectorAll("#main .empty-state")].some((el) => /cancelled/i.test(el.textContent)), null, { timeout: 15000 });
      const box = page.locator("#main .empty-state");
      const text = await box.innerText();
      assert.match(text, /Cancelled/, "the status is named");
      assert.match(text, /SPILL-8103/, "the SPILL is named");
      assert.match(text, /This assignment was cancelled\. You don’t need to do anything\./, "the calm line is there");
      const centered = await box.evaluate((el) => getComputedStyle(el).textAlign);
      assert.equal(centered, "center", "the notice is centered");
      if (name === "chromium") await page.screenshot({ path: `${SHOTS}/SPILL-ASSIGNMENTS-LIST-cancelled-detail.png` });
    } finally { await browser.close(); }
  });
}
