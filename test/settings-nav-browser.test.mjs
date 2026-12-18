/* Settings navigation (owner direction, 21 November 2026): Operations › Settings lands with everything
 * collapsed except the wizards; each Match Topics topic is a fold; and a link that names a setting or a
 * section (?set=<address> — portal search's links, the Applicants menu's Settings, the setup checklist's
 * deadline fallback) lands with that fold open and focus where editing starts, through the one landing
 * (ui.js › landOnSetting) every settings surface shares. The Announcements editor folds too (the owner's
 * later ruling, same day), under its setting's own key as its address. The same visit pins the Match Topics
 * "Checked by default" display: no saved row renders unticked, ticking a category pre-ticks its default,
 * and a saved explicit false renders as stored. Fictional data only. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { RESOURCE_CATEGORIES } from "../site/shared/categories.mjs";

let db, site, admin, adminCookie, membershipKey, firstTopic, firstCategory;
before(async () => {
  db = await freshDatabase();
  Object.assign(process.env, { SPILL_TESTING_ALLOWED: "1", SPILL_MASTER_ADMINS: "fictional.browser@example.org" });
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount("fictional.browser@example.org", "fictional-browser-password");
  const r = await api("auth.master", { user: "fictional.browser@example.org", password: "fictional-browser-password" });
  assert.equal(r.ok, true);
  admin = cookieValue(r.setCookies, "__Host-spill_staff");
  adminCookie = admin;
  const s = await api("ops.settings", {}, { cookie: adminCookie });
  assert.equal(s.ok, true, JSON.stringify(s));
  membershipKey = (s.settings || []).find((x) => x.perm === "settings.membership" && x.editable).key;
  assert.ok(membershipKey, "a membership setting to deep-link to");
  const topics = await api("coord.topics", {}, { cookie: adminCookie });
  assert.equal(topics.ok, true, JSON.stringify(topics));
  firstTopic = (topics.topics || []).find((x) => x.active).key;
  firstCategory = RESOURCE_CATEGORIES[0].id;
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

for (const engine of ["chromium", "webkit"]) {
  const run = async (fn) => {
    const browser = await playwright[engine].launch();
    try {
      const s = await signedInPage(browser, admin, { width: 1440, height: 1000 });
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };
  const shot = async (page, name) => {
    if (engine === "chromium" && process.env.SPILL_REVIEW_SHOTS) {
      await mkdir(process.env.SPILL_REVIEW_SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.SPILL_REVIEW_SHOTS, `${name}.png`), fullPage: true });
    }
  };
  const settingsPage = async (page, extra = "") => {
    await page.goto(`${site.origin}/portal/#/ops/settings${extra}`);
    await page.locator("#wz-heading").waitFor();
    await page.locator('details[data-setting="coord.topicMap"]').waitFor();
  };
  const openFold = async (page, selector) => {
    await page.locator(`${selector} > summary`).click();
    await page.waitForFunction((sel) => document.querySelector(sel).open === true, selector);
  };

  test(`settings land collapsed, wizards open (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await settingsPage(page);
    assert.equal(await page.locator("#wz-heading").isVisible(), true, "guided changes stand open");
    for (const address of ["deadlines.policies", "coord.topicMap", "policy.ai_check", "ops.declines"]) {
      const fold = page.locator(`details[data-setting="${address}"]`);
      assert.equal(await fold.count(), 1, `${address} is a fold`);
      assert.equal(await fold.evaluate((el) => el.open), false, `${address} starts closed`);
    }
    const areas = page.locator("details.settings-area");
    assert.ok(await areas.count() >= 5, "the area folds are there");
    assert.deepEqual(await areas.evaluateAll((els) => els.map((el) => el.open)), await areas.evaluateAll((els) => els.map(() => false)), "every area fold starts closed");
    const topics = page.locator("details[data-topic]");
    assert.ok(await topics.count() >= 1, "topic folds are there");
    assert.deepEqual(await topics.evaluateAll((els) => els.map((el) => el.open)), await topics.evaluateAll((els) => els.map(() => false)), "every topic fold starts closed");
    assert.equal(await page.locator("#all-settings-q").isVisible(), true, "the settings filter still stands");
    await shot(page, "settings-landing-collapsed");
    assert.deepEqual(errors, []);
  }));

  test(`a topic fold opens to its categories (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await settingsPage(page);
    await openFold(page, 'details[data-setting="coord.topicMap"]');
    const topic = page.locator("details[data-topic]").first();
    await topic.locator("> summary").click();
    await page.waitForFunction(() => document.querySelector("details[data-topic]").open === true);
    assert.equal(await topic.locator(".tm-cat").first().isVisible(), true, "categories show when the topic opens");
    // Consistency item 39 (3 December 2026): the topic's Save stays hidden until a value
    // differs from what loaded, so opening the fold alone must not show it.
    const save = topic.getByRole("button", { name: "Save" });
    assert.equal(await save.isVisible(), false, "the topic's Save stays hidden until a value changes");
    await topic.locator(".tm-cat").first().locator("label.check").first().click();
    await save.waitFor({ state: "visible" });
    assert.equal(await save.isVisible(), true, "the topic's Save shows once a value changes");
    await shot(page, "match-topics-collapsed");
    assert.deepEqual(errors, []);
  }));

  test(`deep link to an area address opens its fold and focuses inside (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await settingsPage(page, "?set=settings.membership");
    const fold = page.locator('details[data-setting="settings.membership"]');
    await page.waitForFunction(() => document.querySelector('[data-setting="settings.membership"]').open === true);
    assert.equal(await fold.evaluate((el) => el.classList.contains("edit-field-found")), true, "the fold is marked");
    assert.equal(await fold.evaluate((el) => el.contains(document.activeElement)), true, "focus landed inside the fold");
    await shot(page, "settings-membership-open");
    assert.deepEqual(errors, []);
  }));

  test(`deep link by setting key opens its area fold and marks the card (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await settingsPage(page, `?set=${membershipKey}`);
    const card = page.locator(`.card.setting[data-setting="${membershipKey}"]`);
    await card.waitFor();
    await page.waitForFunction((key) => document.querySelector(`.card.setting[data-setting="${key}"]`).classList.contains("edit-field-found"), membershipKey);
    assert.equal(await card.evaluate((el) => el.closest("details").open), true, "the card's area fold opened");
    assert.equal(await card.evaluate((el) => el.contains(document.activeElement)), true, "focus landed on the card's control");
    assert.deepEqual(errors, []);
  }));

  test(`section deep links open their folds (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    for (const address of ["deadlines.policies", "policy.ai_check", "coord.topicMap"]) {
      await settingsPage(page, `?set=${address}`);
      await page.waitForFunction((a) => document.querySelector(`details[data-setting="${a}"]`).open === true, address);
    }
    assert.deepEqual(errors, []);
  }));

  test(`announcements land as a plain section, no fold (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/announcements`);
    const sec = page.locator('.ann-editor[data-setting="announcements"]');
    await sec.waitFor();
    assert.equal(await sec.count(), 1, "the announcements editor is a section carrying its address");
    assert.equal(await sec.evaluate((el) => el.tagName), "SECTION", "a plain section, not a fold — it does not collapse (the owner, 6 December 2026)");
    assert.equal(await sec.locator(":scope > summary").count(), 0, "with no fold control to open or close it");
    assert.equal(await page.locator(".ann-destination").first().isVisible(), true, "the editor's content shows at once");
    await shot(page, "announcements-landing-open");
    assert.deepEqual(errors, []);
  }));

  test(`an addressed arrival marks the announcements section (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/announcements?set=announcements`);
    const sec = page.locator('.ann-editor[data-setting="announcements"]');
    await sec.waitFor();
    await page.waitForFunction(() => document.querySelector('.ann-editor[data-setting="announcements"]').classList.contains("edit-field-found"));
    assert.equal(await sec.evaluate((el) => el.contains(document.activeElement)), true, "focus landed inside the section");
    assert.equal(await page.locator(".ann-destination").first().isVisible(), true, "the editor shows, ready to change");
    assert.deepEqual(errors, []);
  }));

  test(`recruitment deep links focus the button that makes the change (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, errors }) => {
    await page.goto(`${site.origin}/portal/#/ops/recruitment?set=recruitment.contact_config`);
    await page.waitForFunction(() => (document.activeElement.dataset.setting || "").split(" ").includes("recruitment.contact_config"));
    await page.goto(`${site.origin}/portal/#/ops/recruitment?set=recruitment.groups_enabled`);
    await page.waitForFunction(() => (document.activeElement.dataset.setting || "").split(" ").includes("recruitment.groups_enabled"));
    assert.deepEqual(errors, []);
  }));

  test(`checked by default: an unmapped topic shows unticked defaults, ticking pre-ticks (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, hooks, errors }) => {
    hooks["coord.topicMap"] = () => ({ json: { ok: true, map: [] } });
    await settingsPage(page);
    await openFold(page, 'details[data-setting="coord.topicMap"]');
    const topic = page.locator(`details[data-topic="${firstTopic}"]`);
    await topic.locator("> summary").click();
    await page.waitForFunction((key) => document.querySelector(`details[data-topic="${key}"]`).open === true, firstTopic);
    const defaults = topic.locator('input[id^="tmd-"]');
    assert.ok(await defaults.count() >= 10, "the default ticks are there");
    assert.deepEqual(await defaults.evaluateAll((els) => els.map((el) => el.checked)), await defaults.evaluateAll((els) => els.map(() => false)), "no saved row: every default tick renders unticked");
    assert.deepEqual(await defaults.evaluateAll((els) => els.map((el) => el.disabled)), await defaults.evaluateAll((els) => els.map(() => true)), "and disabled until its category is ticked");
    const row = topic.locator(".tm-cat").first();
    await row.locator("label.check").first().click();
    assert.equal(await row.locator('input[id^="tmd-"]').isChecked(), true, "ticking the category pre-ticks its default");
    assert.equal(await row.locator('input[id^="tmd-"]').isEnabled(), true, "and enables it");
    assert.deepEqual(errors, []);
  }));

  test(`checked by default: a saved explicit false renders unticked (${engine})`, { skip: skipUnless(engine), timeout: 60000 }, () => run(async ({ page, hooks, errors }) => {
    hooks["coord.topicMap"] = () => ({ json: { ok: true, map: [{ topic_key: firstTopic, category: firstCategory, checked_by_default: false }] } });
    await settingsPage(page);
    await openFold(page, 'details[data-setting="coord.topicMap"]');
    const topic = page.locator(`details[data-topic="${firstTopic}"]`);
    await topic.locator("> summary").click();
    await page.waitForFunction((key) => document.querySelector(`details[data-topic="${key}"]`).open === true, firstTopic);
    const row = topic.locator(".tm-cat").first();
    assert.equal(await row.locator('input[id^="tm-"]:not([id^="tmd-"])').isChecked(), true, "the saved category is ticked");
    assert.equal(await row.locator('input[id^="tmd-"]').isChecked(), false, "its saved false renders unticked");
    assert.equal(await row.locator('input[id^="tmd-"]').isEnabled(), true, "and can be changed");
    assert.deepEqual(errors, []);
  }));
}
