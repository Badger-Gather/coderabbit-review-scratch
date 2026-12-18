/* The case page's tutorial furniture (the owner, 28 November 2026):
 *   — the SPILL Workflow tutorial offer above the steps is ONE line: icon, heading and both
 *     actions in a single row, not stacked over three lines (the descriptive line that sat
 *     between the heading and the actions was removed later the same day, at the owner's direction);
 *   — the steps bar's two tools (Tutorial, Expand) sit behind ONE settings (gear) button whose
 *     menu holds the same two actions under their own names, doing what the buttons did;
 *   — a running tutorial's highlight ring stays on the element its step is about when that element
 *     MOVES without scrolling or resizing (content above it settling after the ring was placed —
 *     the misalignment the owner screenshotted: the ring left pointing at where the steps bar was).
 * Fictional data only: the scenario world, walked in the tutorials' own practice copy. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, setSettingRaw, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

let db, site, master, caseHash;
const ACCOUNT = "fictional.coach@example.org";

before(async () => {
  db = await freshDatabase();
  Object.assign(process.env, { SPILL_TESTING_ALLOWED: "1", SPILL_MASTER_ADMINS: ACCOUNT });
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, "fictional-coach-start");
  await setSettingRaw("mail.mode", "live");
  const r = await api("auth.master", { user: ACCOUNT, password: "fictional-coach-start" });
  assert.equal(r.ok, true, JSON.stringify(r));
  master = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("testing.set", { on: true }, { cookie: master })).ok, true);
  assert.equal((await api("testing.load", {}, { cookie: master })).ok, true);
  const cat = await api("testing.catalogue", {}, { cookie: master });
  const sc01 = cat.scenarios.find((s) => s.id === "SC-01");
  assert.ok(sc01 && sc01.link, "SC-01 loads with a case to open");
  caseHash = sc01.link;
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

const openCase = async (page) => {
  await page.goto(`${site.origin}/portal/${caseHash}`);
  await page.locator(".stepper[data-area='coord']").waitFor({ timeout: 30000 });
  // The Development Mode announcement is a modal pop-up (the owner, 29 November 2026): left
  // open it intercepts every click on the page behind it. Settle, then close announcements
  // until none stands, as the a11y gate does.
  await page.waitForTimeout(900);
  for (let i = 0; i < 6 && (await page.$("dialog.ann-dialog[open]")); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
};

test("the tutorial offer is one line, and the steps bar's tools sit behind one settings button", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await openCase(page);

    // One line: the offer card's parts share one row.
    const offer = await page.evaluate(() => {
      const c = document.querySelector(".coach-prompt");
      if (!c) return null;
      const parts = [...c.children].map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
      return { height: c.getBoundingClientRect().height, parts };
    });
    assert.ok(offer, "the tutorial offer shows above the steps");
    assert.ok(offer.height <= 100, `the offer is one line tall (was ${Math.round(offer.height)}px)`);
    const mid = (offer.parts[0].top + offer.parts[0].bottom) / 2;
    for (const p of offer.parts) assert.ok(Math.abs((p.top + p.bottom) / 2 - mid) <= 26, "every part of the offer sits on the same line");

    // One settings button in the bar; the two text buttons are gone from the bar itself.
    const bar = await page.evaluate(() => {
      const tools = document.querySelector(".stepper-tools");
      const gear = tools.querySelector(".stepper-menu-btn");
      return {
        gearLabel: gear && gear.getAttribute("aria-label"),
        gearIcon: gear && gear.querySelector("svg")?.getAttribute("data-i"),
        looseButtons: [...tools.querySelectorAll(":scope > button")].length,
      };
    });
    assert.equal(bar.gearLabel, "Settings");
    assert.equal(bar.gearIcon, "gear");
    assert.equal(bar.looseButtons, 0, "no loose buttons beside the settings button");

    // The menu holds the two actions under their own names; Expand works and renames as it did.
    await page.click(".stepper-menu-btn");
    await page.locator(".stepper-tools .menu-panel:not([hidden])").waitFor();
    const names = () => page.evaluate(() => [...document.querySelectorAll(".stepper-tools .menu-panel .menu-item")].map((b) => b.textContent.trim()));
    assert.deepEqual((await names())[1], "Expand");
    await page.click(".stepper-tools .menu-panel .stepper-toggle");
    await page.waitForFunction(() => document.querySelector(".stepper").classList.contains("is-full"));
    assert.equal(await page.evaluate(() => document.querySelector(".stepper-tools .menu-panel").hidden), true, "the menu closes behind the press");
    await page.click(".stepper-menu-btn");
    await page.locator(".stepper-tools .menu-panel:not([hidden])").waitFor();
    assert.deepEqual((await names())[1], "Collapse", "the toggle keeps its other name in the menu");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector(".stepper-tools .menu-panel").hidden);
    assert.deepEqual(errors, []);
  });
});

test("the highlight stays on its element when the element moves without a scroll or a resize", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  await run(async ({ page, errors }) => {
    await openCase(page);
    // Start the SPILL tutorial from the settings menu's Tutorial item.
    await page.click(".stepper-menu-btn");
    await page.locator(".stepper-tools .menu-panel:not([hidden])").waitFor();
    await page.click(".stepper-tools .menu-panel .stepper-help");
    await page.locator("dialog.coach .coach-card").waitFor({ timeout: 30000 });
    await page.waitForFunction(() => /^Step 1 of /.test(document.querySelector(".coach-pos")?.textContent || ""), null, { timeout: 30000 });
    await page.click(".coach-card .btn-primary");
    await page.waitForFunction(() => /^Step 2 of /.test(document.querySelector(".coach-pos")?.textContent || ""), null, { timeout: 30000 });

    const gap = () => page.evaluate(() => {
      const ring = document.getElementById("coach-ring").getBoundingClientRect();
      const nav = document.querySelector('.stepper[data-area="coord"] .stepper-nav').getBoundingClientRect();
      return { top: ring.top - (nav.top - 6), left: ring.left - (nav.left - 6), height: ring.height - (nav.height + 12) };
    });
    const onTarget = (g) => Math.abs(g.top) <= 3 && Math.abs(g.left) <= 3 && Math.abs(g.height) <= 3;
    await page.waitForFunction(() => {
      const ring = document.getElementById("coach-ring").getBoundingClientRect();
      const nav = document.querySelector('.stepper[data-area="coord"] .stepper-nav').getBoundingClientRect();
      return Math.abs(ring.top - (nav.top - 6)) <= 3;
    }, null, { timeout: 15000 });
    assert.ok(onTarget(await gap()), "the ring wraps the steps bar at step 2");

    // The fault's condition: the page above the steps changes height after the ring is placed, in
    // a browser with no scroll anchoring to mask it (Safari). No scroll, no resize, no size change
    // reaches the player — the ring has to notice the move itself.
    await page.addStyleTag({ content: "* { overflow-anchor: none !important; }" });
    await page.evaluate(() => {
      const div = document.createElement("div");
      div.id = "coach-test-spacer";
      div.style.height = "75px";
      document.getElementById("main").prepend(div);
    });
    await page.waitForTimeout(800);
    assert.ok(onTarget(await gap()), "the ring follows the steps bar down when the page above it grows");
    await page.evaluate(() => document.getElementById("coach-test-spacer").remove());
    await page.waitForTimeout(800);
    assert.ok(onTarget(await gap()), "the ring follows the steps bar back up when the page above it shrinks");

    await page.click(".coach-x");
    await page.waitForFunction(() => !document.querySelector("dialog.coach"), null, { timeout: 10000 });
    assert.deepEqual(errors, []);
  });
});
