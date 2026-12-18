/* The scenario guide (the step-through card, Option C of 7 December 2026, restored
 * by the owner's ruling of 9 December 2026 over the all-at-once drawer of
 * 8 December): a floating card that walks a tester through one Development Mode
 * scenario — a Start screen (objective, Jump to, starting state, precautions),
 * one step at a time with its Expected beneath the action, an All steps view, and
 * a Reset screen (the seeded Reset scenario, or the guided scenario's manual
 * restoration). The ruling also moved the guide's entry off Today: no Scenario
 * Library stands there any more; the entry points are the Scenario Library's ID
 * pill and the pill on the scenario's own case, which carries the scenario's ID
 * and name together and stands only while Development Mode is on for a reader
 * holding the testing cap. This suite proves: (a) all 69 scenarios carry a
 * structured guide — objective, Jump to, starting state, numbered steps each
 * with its own Expected, precautions, and reset/restoration — never one
 * paragraph; (b) ticked steps persist across in-portal navigation and a reload,
 * held in the Development Mode session; (c) Restart walkthrough clears the
 * ticks without touching scenario data, and Reset scenario asks first; (d) a
 * Jump to lands on the real authorised destination, SC-49's Triage included;
 * (e) the case page's combined pill opens the card, and a reader without the
 * testing cap sees no pill at all; (f) Today carries no Scenario Library panel;
 * (g) at phone width the card never covers the Safety Exit or the accessibility
 * button. Fictional data only. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, setSettingRaw, cookieValue, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site, master;
const ACCOUNT = "fictional.guide@example.org";
const COORD = "sam.okafor@example.org"; // in the loaded fictional world a Response Coordinator: reads cases, holds no testing cap (the fictional Jordan Rivera holds the cap — the scenario world needs a testing manager)
const section = (page) => page.locator("section[aria-labelledby='s-scenario-library']");
const rows = (page) => page.locator("details.catalogue-group tbody tr");
const openAllGroups = async (page) => {
  const groups = page.locator("details.catalogue-group");
  await groups.first().waitFor();
  for (let i = 0; i < await groups.count(); i++) {
    const g = groups.nth(i);
    if (!(await g.evaluate((el) => el.open))) await g.locator("> summary").click();
  }
};
const rowFor = (page, name) => page.locator("details.catalogue-group tbody tr", { hasText: name });
const card = (page) => page.locator(".sg-card");
const openGuide = async (page, name) => {
  const pill = rowFor(page, name).locator(".scenario-id-pill");
  /* The catalogue can redraw under the walk (its own load, a return through
   * history); if the row's group stands closed again, open the groups afresh. */
  if (!(await pill.isVisible().catch(() => false))) await openAllGroups(page);
  await pill.click();
  await card(page).waitFor();
};
/* While Development Mode is on, its announcement pop-up opens on arrival in the
 * portal (and again on a reload) and stands over the page until it is closed the
 * standard way; Today also lands under the welcome announcement. Announcements
 * arrive on their own timing, so a fresh page in these tests closes whatever
 * stands open, and keeps an eye out for a late one before settling. */
const dismissPopup = async (page) => {
  /* Announcements arrive on their own timing: wait for the first to land
   * before deciding none is coming. */
  await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "visible", timeout: 3000 }).catch(() => {});
  const deadline = Date.now() + 8000;
  for (;;) {
    let closed = false;
    /* Each announcement kind closes by its own control: the announcement
     * pop-ups by their action row, the welcome by its foot's Close button.
     * Every click is guarded, so a kind that is not standing costs nothing. */
    for (const sel of ["dialog.ann-dialog[data-ann-id] .ann-actions .btn", "dialog.welcome-dialog .welcome-foot .btn"]) {
      const btn = page.locator(sel).first();
      if ((await btn.count()) && (await btn.isVisible().catch(() => false))) {
        closed = await btn.click({ timeout: 5000 }).then(() => true, () => false);
        if (closed) { await page.waitForTimeout(300); break; }
      }
    }
    if (closed) continue;
    if (Date.now() > deadline) break;
    await page.waitForTimeout(400);
    if (!(await page.locator("dialog.ann-dialog[open]").count())) break;
  }
};
const gotoLibrary = async (page) => {
  await page.goto(`${site.origin}/portal/#/ops/testing`);
  await dismissPopup(page);
  await section(page).getByRole("heading", { name: "Scenario Library" }).waitFor();
  await rows(page).first().waitFor({ state: "attached" });
  await openAllGroups(page);
};

before(async () => {
  db = await freshDatabase();
  Object.assign(process.env, { SPILL_TESTING_ALLOWED: "1", SPILL_MASTER_ADMINS: ACCOUNT });
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, "fictional-guide-start");
  await setSettingRaw("mail.mode", "live");
  const r = await api("auth.master", { user: ACCOUNT, password: "fictional-guide-start" });
  assert.equal(r.ok, true, JSON.stringify(r));
  master = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("testing.set", { on: true }, { cookie: master })).ok, true);
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const run = async (fn, viewport) => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, master, viewport);
    await fn(s);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
};
const runAs = async (cookie, fn, viewport) => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie, viewport);
    await fn(s);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
};

test("catalogue action: all 69 scenarios carry a structured guide, names corrected", { timeout: 60000 }, async () => {
  const r = await api("testing.catalogue", {}, { cookie: master });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.scenarios.length, 69);
  let restores = 0;
  for (const s of r.scenarios) {
    const g = s.guide;
    assert.ok(g, `${s.id} has a guide`);
    assert.equal(g.title, s.name, `${s.id} guide title is the scenario name`);
    assert.ok(typeof g.objective === "string" && g.objective.length > 0, `${s.id} objective`);
    assert.ok(Array.isArray(g.jumpTo) && g.jumpTo.length >= 1, `${s.id} jumpTo`);
    assert.ok(typeof g.startingState === "string" && g.startingState.length > 0, `${s.id} starting state`);
    assert.ok(Array.isArray(g.steps) && g.steps.length >= 2, `${s.id} steps`);
    for (const st of g.steps) {
      assert.ok(typeof st.action === "string" && st.action.length > 0, `${s.id} step action`);
      assert.ok(st.expected === null || typeof st.expected === "string", `${s.id} step expected is its own field, never folded into the action`);
    }
    assert.ok(["reset", "restore"].includes(g.cleanupType), `${s.id} cleanup type`);
    assert.ok(typeof g.cleanup === "string" && g.cleanup.length > 0, `${s.id} cleanup text`);
    if (g.cleanupType === "restore") restores++;
  }
  assert.equal(restores, 11, "the eleven guided scenarios restore by hand");
  // The name corrections of the owner's 7 December 2026 ruling, spot-checked in the data:
  const sc01 = r.scenarios.find((s) => s.id === "SC-01").guide;
  assert.ok(sc01.jumpTo.includes("Case Queue") && !sc01.jumpTo.includes("Cases"), "Cases is corrected to Case Queue");
  assert.match(sc01.steps[1].action, /Claim/, "SC-01 step 2 presses Claim: opening a case does not claim it");
  const sc16 = r.scenarios.find((s) => s.id === "SC-16").guide;
  assert.ok(sc16.jumpTo.includes("Operations → Mail Queue"), "Mail Queue is not under Development");
  assert.match(sc16.steps[0].expected, /Send Failed/, "the dispatch status reads Send Failed");
  const sc53 = r.scenarios.find((s) => s.id === "SC-53").guide;
  assert.equal(sc53.jumpTo[0], "Operations → Development", "testing.mail_copies_to is set on the Development page");
  // The SC-49 correction of the owner's 8 December 2026 ruling stands in the data:
  const sc49 = r.scenarios.find((s) => s.id === "SC-49").guide;
  assert.ok(sc49.jumpTo.includes("Triage"), "SC-49's Jump to carries Triage again");
  assert.match(sc49.steps[3].action, /Triage/, "SC-49 step 4 names the Triage page");
});

test("the library loads, so the walks have their cases", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const load = await api("testing.load", {}, { cookie: master });
  assert.equal(load.ok, true, JSON.stringify(load));
});

test("the glowing ID pill is the library's only launch point", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    const row = rowFor(page, "First snow, empty dorm");
    const pill = row.locator(".scenario-id-pill");
    await pill.waitFor();
    assert.equal(await pill.textContent(), "SC-01", "the pill carries the scenario ID alone");
    assert.equal(await pill.getAttribute("aria-label"), "Open the scenario guide for SC-01");
    const shadow = await pill.evaluate((el) => getComputedStyle(el).boxShadow);
    assert.notEqual(shadow, "none", "the ID pill glows");
    // The scenario name is a link to the case and opens no guide.
    await row.getByRole("link", { name: "First snow, empty dorm" }).click();
    await page.waitForURL(/#\/cases\//);
    assert.equal(await card(page).count(), 0, "pressing the scenario name opens no guide");
    await page.goBack();
    await rows(page).first().waitFor({ state: "attached" });
    await openAllGroups(page);
    await openGuide(page, "First snow, empty dorm");
    assert.match(await card(page).locator(".sg-title").textContent(), /First snow, empty dorm/);
    assert.deepEqual(errors, []);
  });
});

test("the card walks a scenario as structured steps, not a paragraph", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const c = card(page);
    await c.getByRole("heading", { name: "Objective" }).waitFor();
    await c.getByRole("heading", { name: "Jump to" }).waitFor();
    await c.getByRole("heading", { name: "Starting state" }).waitFor();
    await c.getByRole("link", { name: "Case Queue" }).waitFor();
    // The whole walkthrough on one view: three steps, each with its Expected beneath it.
    await c.getByRole("button", { name: "All steps" }).click();
    assert.equal(await c.locator(".sg-step").count(), 3, "the steps stand as separate items");
    assert.equal(await c.locator(".sg-step .sg-expected").count(), 3, "each step carries its own Expected");
    assert.equal(await c.locator("details").count(), 0, "nothing in the card is the old folded paragraph");
    // Step by step: one step at a time, its Expected directly beneath the action.
    await c.getByRole("button", { name: "Step by step" }).click();
    await c.getByRole("button", { name: "Begin step 1" }).click();
    assert.match(await c.locator(".sg-step-kicker").textContent(), /Step 1 of 3/);
    assert.match(await c.locator(".sg-action").textContent(), /read the original message/);
    assert.match(await c.locator(".sg-expected").textContent(), /identifying details are flagged/);
    assert.deepEqual(errors, []);
  });
});

test("ticked steps persist across in-portal navigation and a reload", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const c = card(page);
    await c.getByRole("button", { name: "Begin step 1" }).click();
    await c.getByRole("button", { name: "Mark done & next" }).click();
    await c.getByText("1 of 3 steps done").waitFor();
    // Move around the portal: the card and its ticks are the session's, not the page's.
    await page.evaluate(() => { location.hash = "#/"; });
    await page.getByRole("heading", { name: "Today" }).waitFor();
    await page.evaluate(() => { location.hash = "#/ops/testing"; });
    await rows(page).first().waitFor({ state: "attached" });
    await openAllGroups(page);
    assert.equal(await card(page).count(), 1, "the card itself survives in-portal navigation");
    await page.reload();
    await dismissPopup(page);
    await rows(page).first().waitFor({ state: "attached" });
    await openAllGroups(page);
    await openGuide(page, "First snow, empty dorm");
    await card(page).getByText("1 of 3 steps done").waitFor();
    const step1Node = card(page).getByRole("button", { name: "Step 1", exact: true });
    assert.match(await step1Node.getAttribute("class"), /is-done/, "step 1 still stands ticked after a reload");
    await page.keyboard.press("Escape");
    assert.equal(await card(page).count(), 0, "Escape dismisses the card");
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
    assert.equal(focused, "SC-01", "focus returns to the ID pill that opened the card");
    assert.deepEqual(errors, []);
  });
});

test("Restart walkthrough clears the ticks and leaves the scenario's data alone", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const beforeCat = await api("testing.catalogue", {}, { cookie: master });
  const sc01Before = beforeCat.scenarios.find((s) => s.id === "SC-01");
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const c = card(page);
    await c.getByRole("button", { name: "Begin step 1" }).click();
    await c.getByRole("button", { name: "Mark done & next" }).click();
    await c.getByRole("button", { name: "Mark done & next" }).click();
    await c.getByText("2 of 3 steps done").waitFor();
    await c.getByRole("button", { name: "Reset", exact: true }).click();
    await c.getByRole("button", { name: "Restart walkthrough" }).click();
    await c.getByText("0 of 3 steps done").waitFor();
    await c.getByRole("button", { name: "Begin step 1" }).waitFor();
    assert.deepEqual(errors, []);
  });
  const afterCat = await api("testing.catalogue", {}, { cookie: master });
  const sc01After = afterCat.scenarios.find((s) => s.id === "SC-01");
  assert.deepEqual([sc01After.loaded, sc01After.link, sc01After.spillId],
    [sc01Before.loaded, sc01Before.link, sc01Before.spillId],
    "Restart touched no scenario data: the seeded case stands exactly as it was");
});

test("Reset scenario asks first; cancelling leaves the walkthrough standing", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const c = card(page);
    await c.getByRole("button", { name: "Begin step 1" }).click();
    await c.getByRole("button", { name: "Mark done & next" }).click();
    await c.getByText("1 of 3 steps done").waitFor();
    await c.getByRole("button", { name: "Reset", exact: true }).click();
    // The card's Reset screen states what the reset restores, as the catalogue does.
    assert.match(await c.textContent(), /The original unscreened SPILL returns/);
    await c.getByRole("button", { name: "Reset scenario" }).click();
    const dialog = page.locator("dialog[open]");
    await dialog.waitFor({ timeout: 10000 });
    assert.match(await dialog.locator("h2").textContent(), /Reset scenario/);
    await dialog.locator('button[value="no"]').click();
    await dialog.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
    await c.getByText("1 of 3 steps done").first().waitFor(); // head and Reset screen both carry the line here
    assert.deepEqual(errors, []);
  });
});

test("a Jump to lands on the real authorised destination", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    await card(page).getByRole("link", { name: "Case Queue" }).click();
    await page.waitForURL(/#\/queue/);
    await page.getByRole("heading", { name: "Case Queue" }).waitFor();
    // And the case itself, from the same card (it stands open across the navigation).
    await card(page).getByRole("link", { name: "Open case · Screen" }).click();
    await page.waitForURL(/#\/cases\/[0-9a-f-]{36}/);
    await page.locator(".scenario-id-pill").waitFor();
    assert.deepEqual(errors, []);
  });
});

test("SC-49's Triage Jump to is a live link to the Triage page", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "Replies and exceptions");
    const chip = card(page).getByRole("link", { name: "Triage" });
    await chip.waitFor();
    assert.equal(await chip.getAttribute("href"), "#/triage", "Triage resolves to the Triage page, not a path in words");
    await chip.click();
    await page.waitForURL(/#\/triage/);
    assert.deepEqual(errors, []);
  });
});

test("guided scenarios restore by hand; seeded scenarios keep Reset scenario", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "Intake closed, on break, closed while writing");
    const c = card(page);
    await c.getByRole("button", { name: "Restore", exact: true }).click();
    await c.getByRole("heading", { name: "Restore by hand" }).waitFor();
    assert.match(await c.textContent(), /Return intake and break settings to their original values/);
    assert.equal(await c.getByRole("button", { name: "Reset scenario" }).count(), 0,
      "a guided scenario never offers a reset that would imply it undoes settings");
    await page.keyboard.press("Escape");
    await openGuide(page, "First snow, empty dorm");
    await card(page).getByRole("button", { name: "Reset", exact: true }).click();
    await card(page).getByRole("button", { name: "Reset scenario" }).waitFor();
    assert.match(await card(page).textContent(), /The original unscreened SPILL returns/);
    assert.deepEqual(errors, []);
  });
});

test("the case page: one pill beside the SPILL ID, carrying the scenario's ID and name, opens the card", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const cat = await api("testing.catalogue", {}, { cookie: master });
  const sc01 = cat.scenarios.find((s) => s.id === "SC-01");
  assert.ok(sc01.link, "SC-01 is loaded with a case");
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/${sc01.link}`);
    await dismissPopup(page);
    const title = page.locator("#page-title");
    const pill = title.locator(".scenario-id-pill");
    await pill.waitFor();
    assert.equal(await pill.textContent(), "SC-01 · First snow, empty dorm",
      "the pill itself names the scenario this case belongs to, ID and name together");
    assert.equal(await pill.getAttribute("aria-label"), "Open the scenario guide for SC-01");
    assert.equal(await title.locator(".case-scenario-name").count(), 0, "the name stands in the pill, not as text beside it");
    await pill.click();
    await card(page).waitFor();
    assert.match(await card(page).locator(".sg-title").textContent(), /First snow, empty dorm/);
    assert.deepEqual(errors, []);
  });
});

test("the case page: a reader without the testing cap sees no scenario pill", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const cat = await api("testing.catalogue", {}, { cookie: master });
  const sc01 = cat.scenarios.find((s) => s.id === "SC-01");
  assert.ok(sc01.link, "SC-01 is loaded with a case");
  await runAs(await sessionFor(COORD), async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/${sc01.link}`);
    await dismissPopup(page);
    const title = page.locator("#page-title");
    await title.waitFor();
    assert.match(await title.textContent(), new RegExp(sc01.spillId.replace(/-/g, "\\-")), "the case itself opens for the coordinator");
    assert.equal(await title.locator(".scenario-id-pill").count(), 0, "no guide pill without the testing cap");
    assert.equal(await title.locator(".case-scenario").count(), 0, "no scenario marker of any kind without the testing cap");
    assert.equal(await page.locator(".sg-card").count(), 0, "no guide card — and no minimized tab — stands without the testing cap");
    assert.deepEqual(errors, []);
  });
});

test("Today carries no Scenario Library panel, even in Development Mode", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/`);
    await dismissPopup(page);
    await page.getByRole("heading", { name: "Today" }).waitFor();
    await page.waitForTimeout(1000); // let anything asynchronous stand before judging its absence
    assert.equal(await page.getByRole("heading", { name: "Scenario Library" }).count(), 0,
      "the library no longer stands on Today (the owner's ruling, 9 December 2026)");
    assert.equal(await page.locator(".today-scenario").count(), 0, "no scenario rows stand on Today");
    assert.deepEqual(errors, []);
  });
});

test("at phone width the card never covers the Safety Exit or the accessibility button", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const overlap = async (a, b) => {
      const [ra, rb] = await Promise.all([a.boundingBox(), b.boundingBox()]);
      assert.ok(ra && rb, "both elements have boxes");
      const x = Math.max(0, Math.min(ra.x + ra.width, rb.x + rb.width) - Math.max(ra.x, rb.x));
      const y = Math.max(0, Math.min(ra.y + ra.height, rb.y + rb.height) - Math.max(ra.y, rb.y));
      return x * y;
    };
    assert.equal(await overlap(card(page), page.locator(".safety-exit")), 0, "the card leaves the Safety Exit clear");
    assert.equal(await overlap(card(page), page.locator(".a11y-fab")), 0, "the card leaves the accessibility button clear");
    assert.deepEqual(errors, []);
  }, { width: 390, height: 844 });
});

test("Minimize folds the card to a tab on the same edge; the tab and the pill reopen it where it stood", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await gotoLibrary(page);
    await openGuide(page, "First snow, empty dorm");
    const c = card(page);
    // The open card is fully opaque: its surface computes to a solid colour, never a translucent one.
    const bg = await c.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.match(bg, /^rgb\(\d+, \d+, \d+\)$/, `the card's surface is solid, not translucent (${bg})`);
    await c.getByRole("button", { name: "Begin step 1" }).click();
    await c.getByRole("button", { name: "Mark done & next" }).click();
    await c.getByText("1 of 3 steps done").waitFor();
    const openBox = await c.boundingBox();
    await c.getByRole("button", { name: "Minimize the scenario guide" }).click();
    const tab = c.locator(".sg-tab");
    await tab.waitFor();
    assert.match(await c.getAttribute("class"), /is-min/, "the card folds to its minimized state");
    assert.equal(await c.locator(".sg-title").count(), 0, "no walkthrough stands while folded");
    assert.match(await tab.textContent(), /SC-01/, "the tab carries the scenario ID");
    const tabBox = await c.boundingBox();
    assert.ok(tabBox.height < openBox.height && tabBox.width < openBox.width, "the folded tab is slim beside the open card");
    assert.equal(tabBox.x, openBox.x, "the folded tab stands on the same left edge as the card");
    // The tabs fill is the accent pink, and solid like the cards: it computes to rgb(230, 160, 202), never a translucent rgba.
    const tabBg = await c.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(tabBg, "rgb(230, 160, 202)", );
    // The folded state is the session's own: it rides in the same store as the ticks.
    const stored = await page.evaluate(() => sessionStorage.getItem("spill.scenarioGuide.v1"));
    assert.match(stored, /"min":true/, "the minimized state persists in the session store");
    // The tab survives moving around the portal, as the card does.
    await page.evaluate(() => { location.hash = "#/"; });
    await page.getByRole("heading", { name: "Today" }).waitFor();
    assert.equal(await card(page).count(), 1, "the tab survives in-portal navigation");
    assert.match(await card(page).getAttribute("class"), /is-min/, "still folded after navigation");
    await page.evaluate(() => { location.hash = "#/ops/testing"; });
    await rows(page).first().waitFor({ state: "attached" });
    await openAllGroups(page);
    // One press on the tab restores the walkthrough exactly where it stood.
    await tab.click();
    await c.locator(".sg-title").waitFor();
    assert.match(await c.locator(".sg-step-kicker").textContent(), /Step 2 of 3/, "the walkthrough reopens on the step where it stood");
    await c.getByText("1 of 3 steps done").waitFor();
    assert.match(await c.getByRole("button", { name: "Step 1", exact: true }).getAttribute("class"), /is-done/, "the tick stands as it was left");
    // The pill reopens the full card from the folded state too.
    await c.getByRole("button", { name: "Minimize the scenario guide" }).click();
    await c.locator(".sg-tab").waitFor();
    await rowFor(page, "First snow, empty dorm").locator(".scenario-id-pill").click();
    await c.locator(".sg-title").waitFor();
    assert.doesNotMatch(await c.getAttribute("class"), /is-min/, "the pill opens the full card from the folded state");
    // Minimizing is not closing: Escape still dismisses the guide from its folded state.
    await c.getByRole("button", { name: "Minimize the scenario guide" }).click();
    await c.locator(".sg-tab").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await card(page).count(), 0, "Escape dismisses the guide from its folded state");
    assert.deepEqual(errors, []);
  });
});
