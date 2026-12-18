/* Scenario catalogue (Testing Mode Set 2, extended by Set 4): the Scenario Library section on
 * Operations › Testing renders the registry after a load, searches and filters like the case
 * queue's find box, expands a row to its verification note, resets a spent scenario from its
 * row, resets every loaded scenario at once from the section's Reset All Scenarios control,
 * and carries the people card's own Act As button. Set 4: the guided rows SC-35…SC-38
 * are present before any load, carry their marker, and have no Reset button; the test
 * mailbox finds by ID and pages. The library's workflow groups start folded (the owner,
 * 25 November 2026: everything on the page starts collapsed), so the suite opens them
 * before reading or pressing anything inside. Fictional data only. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, setSettingRaw, cookieValue, sql } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site, master;
const ACCOUNT = "fictional.catalogue@example.org";
const section = (page) => page.locator("section[aria-labelledby='s-scenario-library']");
const rows = (page) => page.locator("details.catalogue-group tbody tr");
const openAllGroups = async (page) => {
  const summaries = page.locator("details.catalogue-group > summary");
  await summaries.first().waitFor();
  for (let i = 0; i < await summaries.count(); i++) await summaries.nth(i).click();
};

before(async () => {
  db = await freshDatabase();
  Object.assign(process.env, { SPILL_TESTING_ALLOWED: "1", SPILL_MASTER_ADMINS: ACCOUNT });
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, "fictional-catalogue-start");
  await setSettingRaw("mail.mode", "live");
  const r = await api("auth.master", { user: ACCOUNT, password: "fictional-catalogue-start" });
  assert.equal(r.ok, true, JSON.stringify(r));
  master = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("testing.set", { on: true }, { cookie: master })).ok, true);
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const run = async (fn) => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, master);
    await fn(s);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
};

test("catalogue action: registry definitions with live state, behind testing.manage", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  const r = await api("testing.catalogue", {}, { cookie: master });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.scenarios.length, 69);
  const sc01 = r.scenarios.find((s) => s.id === "SC-01");
  assert.deepEqual([sc01.name, sc01.workflow, sc01.loaded], ["First snow, empty dorm", "Intake and screening", false]);
  const sc35 = r.scenarios.find((s) => s.id === "SC-35");
  assert.deepEqual([sc35.guided, sc35.loaded, sc35.actAs], [true, true, null], "a guided row is present and covered before any load, with no Act As");
  assert.equal((await api("testing.catalogue", {})).ok, false, "no session, no catalogue");
});

test("guided rows alone before a load; the whole library renders after it", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await section(page).getByRole("heading", { name: "Scenario Library" }).waitFor();
    // The catalogue fills itself in as the page settles (the speed fixes, 2 December 2026):
    // the section and heading draw with the page, the rows a moment later.
    await rows(page).first().waitFor({ state: "attached" });
    // Before a load only the guided rows stand: they seed nothing and are always present.
    assert.equal(await rows(page).count(), 11, "the eleven guided rows show before any load");
    const summaries = (await page.locator("details.catalogue-group > summary").allTextContents()).join(" ");
    assert.match(summaries, /0 of 6 states covered/);
    assert.match(summaries, /Guided states: 11 of 11 states covered/, "guided rows count as covered by guidance");
    const load = await api("testing.load", {}, { cookie: master });
    assert.equal(load.ok, true, JSON.stringify(load));
    await page.reload();
    await openAllGroups(page);
    await page.getByText("First snow, empty dorm").waitFor();
    assert.equal(await rows(page).count(), 69, "every scenario in the registry is a row");
    assert.match((await page.locator("details.catalogue-group > summary").allTextContents()).join(" "), /6 of 6 states covered/);
    assert.deepEqual(errors, []);
  });
  const r = await api("testing.catalogue", {}, { cookie: master });
  const sc11 = r.scenarios.find((s) => s.id === "SC-11");
  assert.equal(sc11.loaded, true);
  assert.equal(sc11.liveStatus, "cleared");
  assert.match(sc11.link, /^#\/cases\/[0-9a-f-]{36}$/);
  assert.ok(sc11.actAs && sc11.actAs.name, "SC-11 names a person to view as");
});

test("search narrows the list and the no-match state shows", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    await page.getByText("First snow, empty dorm").waitFor();
    await section(page).getByLabel("Find a scenario").fill("First snow");
    assert.equal(await rows(page).count(), 1);
    await section(page).getByLabel("Find a scenario").fill("zzzz-no-such-scenario");
    await page.getByText("No scenario matches that search.").waitFor();
    assert.deepEqual(errors, []);
  });
});

test("the workflow and view-as filters narrow the list", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    await page.getByText("First snow, empty dorm").waitFor();
    await page.locator("#catalogue-filter-workflow").selectOption("Matching and offers");
    assert.equal(await rows(page).count(), 8, "SC-48 joined Matching and offers in the gaps build");
    await page.locator("#catalogue-filter-workflow").selectOption("");
    await page.locator("#catalogue-filter-viewas").selectOption("Associate Director");
    assert.equal(await rows(page).count(), 4, "SC-07, SC-08, SC-09 and SC-52 are viewed as the Associate Director");
    assert.deepEqual(errors, []);
  });
});

test("expanding a row shows its verification note", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    const row = page.locator("details.catalogue-group tbody tr", { hasText: "First snow, empty dorm" });
    const note = row.locator("details p");
    assert.equal(await note.isVisible(), false, "the verification note starts folded away");
    await row.locator("summary").click();
    await note.waitFor();
    assert.equal(await note.textContent(), "Open the screening form. Verify identifier detection finds Maya's name, Sellery Hall and the phone number. Claim the case and check that a second reviewer cannot edit it.");
    assert.deepEqual(errors, []);
  });
});

test("reset on a spent scenario restores its seeded state", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const beforeReset = await api("testing.catalogue", {}, { cookie: master });
  const sc01 = beforeReset.scenarios.find((s) => s.id === "SC-01");
  const caseId = sc01.link.replace("#/cases/", "");
  // Spend it: the case is junked, away from its seeded awaiting_screening state.
  await sql(`UPDATE cases SET status = 'junk' WHERE id = $1`, [caseId]);
  const spent = await api("testing.catalogue", {}, { cookie: master });
  assert.equal(spent.scenarios.find((s) => s.id === "SC-01").liveStatus, "junk");
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    const row = page.locator("details.catalogue-group tbody tr", { hasText: "First snow, empty dorm" });
    await row.getByRole("button", { name: "Reset scenario: SC-01 First snow, empty dorm" }).click();
    const dialog = page.locator("dialog");
    await dialog.getByText("Put this scenario back as it was loaded? Work done on it since is removed.").waitFor();
    await dialog.getByRole("button", { name: "Reset scenario", exact: true }).click();
    await page.waitForURL(/r=\d+/, { timeout: 30000 });
    // The rerender folds the groups again, so the restored state is read from the row's text.
    await page.waitForFunction(() => {
      const el = [...document.querySelectorAll("details.catalogue-group tbody tr")].find((r) => r.textContent.includes("First snow, empty dorm"));
      return el && el.textContent.includes("Awaiting Screening");
    }, null, { timeout: 30000 });
    assert.deepEqual(errors, []);
  });
  const afterReset = await api("testing.catalogue", {}, { cookie: master });
  assert.equal(afterReset.scenarios.find((s) => s.id === "SC-01").liveStatus, "awaiting_screening");
});

test("guided rows carry the marker and their instruction line, and no Reset button", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    const row = page.locator("details.catalogue-group tbody tr", { hasText: "Intake closed, on break, closed while writing" });
    await row.getByText("Guided — set it up yourself").waitFor();
    assert.equal(await row.getByRole("button", { name: /Reset scenario/ }).count(), 0, "a guided row has no Reset button");
    assert.equal(await row.getByRole("button", { name: /View:/ }).count(), 0, "a guided row has no Act As button");
    const note = row.locator("details p");
    await row.locator("summary").click();
    await note.waitFor();
    assert.match(await note.textContent(), /Turn off Accept new SPILLs in Operations › Settings, then open the home page/);
    assert.deepEqual(errors, []);
  });
});

test("mailbox find narrows the list, and the list pages", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const box = await api("testing.mailbox", {}, { cookie: master });
  assert.equal(box.ok, true, JSON.stringify(box));
  assert.ok(box.total > 25, `the mailbox holds more than one page (${box.total})`);
  const target = box.messages[0];
  const mailbox = (page) => page.locator("details[data-mailbox]");
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await mailbox(page).locator("summary").click();
    const rowsInBox = () => mailbox(page).locator("tbody tr");
    await rowsInBox().first().waitFor();
    assert.equal(await rowsInBox().count(), 25, "the first page holds 25 messages");
    const firstPageHead = await rowsInBox().first().textContent();
    // Paging: Older moves to the next page of the same table.
    await mailbox(page).getByRole("button", { name: "Older" }).click();
    await page.waitForFunction((head) => {
      const el = document.querySelector("details[data-mailbox] tbody tr");
      return el && el.textContent !== head;
    }, firstPageHead, { timeout: 30000 });
    assert.equal(await rowsInBox().count(), 25, "the second page holds 25 more");
    // Find by the ID at the email's foot narrows the list to that one email.
    await mailbox(page).getByRole("searchbox", { name: "Find an Email by Its ID" }).fill(target.message_id);
    await mailbox(page).getByRole("searchbox", { name: "Find an Email by Its ID" }).press("Enter");
    await page.waitForFunction(() => document.querySelectorAll("details[data-mailbox] tbody tr").length === 1, null, { timeout: 30000 });
    assert.match(await rowsInBox().first().textContent(), new RegExp(target.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.deepEqual(errors, []);
  });
});

test("Act As on a catalogue row calls the people card's own action for that person", { skip: skipUnless("chromium"), timeout: 60000 }, async () => {
  const cat = await api("testing.catalogue", {}, { cookie: master });
  const sc11 = cat.scenarios.find((s) => s.id === "SC-11");
  await run(async ({ page, log }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    const row = page.locator("details.catalogue-group tbody tr", { hasText: "SC-11" });
    await row.getByRole("button", { name: `View: ${sc11.actAs.name}` }).click();
    // No errors assertion here: Act As ends the master session, so the harness's later calls
    // with the original cookie answer 401 — that is the mechanism working, not a page error.
    for (let i = 0; i < 40 && !log.some((x) => x.action === "testing.actAs"); i++) await page.waitForTimeout(250);
    const hit = log.find((x) => x.action === "testing.actAs");
    assert.ok(hit, "the row's button called testing.actAs");
    assert.equal(hit.body.personId, sc11.actAs.personId);
  });
});

test("reset all scenarios: the control restores a spent scenario through its confirmation", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  // The Act As test above ended the master session (its own note says so); sign in again.
  const r = await api("auth.master", { user: ACCOUNT, password: "fictional-catalogue-start" });
  assert.equal(r.ok, true, JSON.stringify(r));
  master = cookieValue(r.setCookies, "__Host-spill_staff");
  const beforeReset = await api("testing.catalogue", {}, { cookie: master });
  const sc01 = beforeReset.scenarios.find((s) => s.id === "SC-01");
  const caseId = sc01.link.replace("#/cases/", "");
  // Spend it, the way the per-scenario reset test does: the case is junked, away from seeded.
  await sql(`UPDATE cases SET status = 'junk' WHERE id = $1`, [caseId]);
  assert.equal((await api("testing.catalogue", {}, { cookie: master })).scenarios.find((s) => s.id === "SC-01").liveStatus, "junk");
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/testing`);
    await openAllGroups(page);
    await page.getByText("First snow, empty dorm").waitFor();
    await section(page).getByRole("button", { name: "Reset All Scenarios" }).click();
    const dialog = page.locator("dialog");
    await dialog.getByText("Put every loaded scenario back as it was loaded? Work done on any of them since is removed.").waitFor();
    await dialog.getByRole("button", { name: "Reset All Scenarios", exact: true }).click();
    await page.waitForURL(/r=\d+/, { timeout: 90000 });
    // The rerender folds the groups again, so the restored state is read from the row's text.
    await page.waitForFunction(() => {
      const el = [...document.querySelectorAll("details.catalogue-group tbody tr")].find((r) => r.textContent.includes("First snow, empty dorm"));
      return el && el.textContent.includes("Awaiting Screening");
    }, null, { timeout: 30000 });
    assert.deepEqual(errors, []);
  });
  const afterReset = await api("testing.catalogue", {}, { cookie: master });
  assert.equal(afterReset.scenarios.find((s) => s.id === "SC-01").liveStatus, "awaiting_screening", "the reset-all put SC-01 back at its seeded state");
});
