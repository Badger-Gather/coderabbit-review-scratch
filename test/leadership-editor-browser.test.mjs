/* The leadership applications are edited in the form editor (the owner, 3 December 2026):
 * the two applications sit in the Forms tab's picker beside the other forms, carrying their
 * lifecycle settings (who can apply, and when), their stages and questions, and their own
 * Publish — and Operations › Settings no longer carries a Leadership Applications section.
 * The gate is unchanged: a person who may configure the applications but holds no content
 * capability (the Operations Coordinator) still reaches them here; a content editor without
 * that gate is offered no leadership application, not even by typing its address.
 * Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, personId, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

const PRIYA = "priya.natarajan@example.org";   // Associate Director — content.edit and advancement.configure
const TAYLOR = "taylor.brooks@example.org";    // Operations Coordinator — advancement.configure only
const CASEY = "casey.kim@example.org";         // Technical Coordinator — content.edit only
let db, site;
const cookies = {};

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylor = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylor, "Taylor Brooks", position, cur.def);
    }
  });
  site = await serveSite(handle);
  for (const [name, email] of [["priya", PRIYA], ["taylor", TAYLOR], ["casey", CASEY]]) cookies[name] = await sessionFor(email);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const inBrowser = async (who, fn) => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookies[who]);
    await fn(s);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
};
const open = async (page, hash) => {
  await page.goto(`${site.origin}/portal/#${hash}`);
  await page.waitForSelector("#main h1", { timeout: 90000 });
  await dismissWelcome(page);
};

test("the form editor carries the leadership applications, lifecycle settings and all", { skip: skipUnless("chromium") }, () => inBrowser("priya", async ({ page }) => {
  await open(page, "/content?tab=forms&form=leadership_coordinator");
  await page.waitForSelector("#la-enabled", { timeout: 90000 });
  const values = await page.$$eval("#fe-form option", (os) => os.map((o) => o.value));
  assert.ok(values.includes("leadership_coordinator") && values.includes("leadership_associate_director"), "both applications are in the picker");
  assert.ok(values.includes("application"), "the other forms are still in the picker");
  assert.equal(await page.locator(".editor-status").count(), 0, "no forms draft toolbar stands over a leadership application — it publishes through its own button");
  assert.match(await page.locator("body").innerText(), /Who can apply, and when/, "the lifecycle section is named for what it carries");

  // The lifecycle Save saves through the advancement action, as it always did: open
  // applications for the Coordinator and read the setting back from the server.
  const lifecycle = page.locator("#fold-la-lifecycle");
  if (!(await page.isChecked("#la-enabled"))) await page.check("#la-enabled");
  await lifecycle.getByRole("button", { name: "Save", exact: true }).click({ timeout: 120000 });
  let saved = null;
  for (let i = 0; i < 20 && !saved; i++) {
    const st = await api("advancement.templates.get", {}, { cookie: cookies.priya });
    if (st.positions.coordinator.lifecycle.enabled) saved = st;
    else await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(saved, "the lifecycle Save opened applications on the server");

  // Publishing from the editor publishes a new version, as it always did.
  const line = await page.getByText(/Published as version \d+\./).first().innerText();
  const n = Number(line.match(/version (\d+)/)[1]);
  await page.locator("summary", { hasText: "The application" }).first().click();
  await page.fill("#la-cycle", "Fictional Cycle 2099");
  const tplFold = page.locator("#fold-la-template");
  await tplFold.getByRole("button", { name: "Publish", exact: true }).click({ timeout: 120000 });
  await page.getByText(`Published as version ${n + 1}.`, { exact: false }).first().waitFor({ timeout: 90000 });
}));

test("Operations settings no longer carries a Leadership Applications section, and search points at the form editor", { skip: skipUnless("chromium") }, () => inBrowser("priya", async ({ page }) => {
  await open(page, "/ops/settings");
  await page.waitForSelector("#wz-card-intake", { state: "attached", timeout: 15000 });
  assert.equal(await page.locator('[data-setting="advancement"]').count(), 0, "the Leadership Applications section is gone from Settings (its guided-changes wizard card stays, as it should)");
  // The search opens by its button, or by "/" where the button is tucked away.
  await page.locator(".search-open").click({ timeout: 10000 }).catch(async () => { await page.keyboard.press("/"); });
  await page.fill("#portal-search", "Applications open");
  const hit = page.locator('#search-results a[href^="#/content?tab=forms&form=leadership_"]').first();
  await hit.waitFor({ timeout: 90000 });
  assert.match(await hit.innerText(), /Forms/, "the result names the Forms tab as where the setting lives");
}));

test("a person who may only configure the applications still reaches them in the form editor", { skip: skipUnless("chromium") }, () => inBrowser("taylor", async ({ page }) => {
  await open(page, "/content?tab=forms");
  await page.waitForSelector("#la-enabled", { timeout: 90000 });
  const values = await page.$$eval("#fe-form option", (os) => os.map((o) => o.value));
  assert.deepEqual(values.sort(), ["leadership_associate_director", "leadership_coordinator"], "the picker holds the two applications and nothing this person may not edit");
  assert.ok(await page.locator('a[href="#/content"]').count() >= 1, "Website & Email is in the navigation (tucked under More, as it is for every role)");
}));

test("a content editor without the advancement gate is offered no leadership application, not even by address", { skip: skipUnless("chromium") }, () => inBrowser("casey", async ({ page }) => {
  await open(page, "/content?tab=forms");
  await page.waitForSelector("#fe-form", { timeout: 90000 });
  const values = await page.$$eval("#fe-form option", (os) => os.map((o) => o.value));
  assert.ok(values.length > 0 && values.every((v) => !v.startsWith("leadership_")), "no leadership application is offered");
  await open(page, "/content?tab=forms&form=leadership_coordinator");
  await page.waitForSelector("#fe-form", { timeout: 90000 });
  assert.equal(await page.locator("#la-enabled").count(), 0, "typing the leadership address opens no leadership editor");
  const picked = await page.$eval("#fe-form", (el) => el.value);
  assert.ok(!picked.startsWith("leadership_"), "the picker fell back to an ordinary form");
}));
