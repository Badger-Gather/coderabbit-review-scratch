/* The owner's preview set (22 November 2026) in a real browser: Leadership Opportunities
 * side by side with the Associate Director card greyed for a non-Coordinator, interest
 * recorded while applications are closed, the Today prompt and the email when a position
 * opens, the Your Account profile card as the owner chose it (the tighter head band, the
 * status row in a panel, no paragraph under Availability), and the AI Policy pop-up a
 * person who has not agreed meets on arrival. Fictional people only.
 * Screenshots land in SPILL_SHOTS when it is set — element shots at the owner's size.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ALEX = "alex.moreno@example.org";       // Student Supporter — not a Coordinator
const SAM = "sam.okafor@example.org";         // Student Supporter AND confirmed Response Coordinator
const ROBIN = "robin.newcomer@example.org";   // trainee who has not agreed to the AI Policy

let db, site, origin, tx, openings, queue;
let alexCookie, jordanCookie, robinCookie, alexId;
const shots = process.env.SPILL_SHOTS || null;
const VIEW = { width: 1304, height: 1000 };
const shotEl = async (locator, name) => { if (shots) await locator.screenshot({ path: path.join(shots, name) }); };

const leadershipSection = (page) =>
  page.locator("xpath=//h2[@id='s-leadership-opportunities']/ancestor::section[1]");

async function openAccount(browser, cookie) {
  const { page } = await signedInPage(browser, cookie, VIEW);
  await page.goto(`${origin}/portal/#/account`);
  await page.waitForSelector(".adv-position", { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  return page;
}

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  openings = await import("../netlify/lib/domain/advancement-openings.mjs");
  queue = await import("../netlify/lib/mail/queue.mjs");
  // Both positions CLOSED, as in the owner's screenshot. Coordinator eligibility an
  // Active Student Supporter in good standing meets; the Associate Director position
  // asks for a Coordinator on top.
  await setSettingRaw("advancement.coordinator.enabled", false);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", false);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  alexId = await personId(ALEX);
  const samId = await personId(SAM);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  for (const [id, ssid] of [[alexId, "#9001"], [samId, "#9010"]]) {
    await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,NOW()) ON CONFLICT DO NOTHING`, [id, ssid]);
    await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
               VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [id, label]);
  }
  site = await serveSite(handle);
  origin = site.origin;
  alexCookie = await sessionFor(ALEX);
  jordanCookie = await sessionFor(SAM);
  robinCookie = await sessionFor(ROBIN);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("leadership: side by side, greyed Associate Director card, interest while closed (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const page = await openAccount(browser, alexCookie);
    const section = leadershipSection(page);
    const cards = page.locator(".adv-position");
    assert.equal(await cards.count(), 2);
    const b1 = await cards.nth(0).boundingBox();
    const b2 = await cards.nth(1).boundingBox();
    assert.ok(b2.x > b1.x + 100, "the second card sits beside the first, not under it");
    assert.ok(Math.abs(b2.y - b1.y) < 12, "the two cards share a row");

    const text = await section.innerText();
    assert.ok(!text.includes("Record your interest here"), "the helper paragraph is gone");

    // The owner's own card titles and descriptions (22 November 2026). The card
    // headings are styled uppercase, so compare on the DOM text, not the rendering.
    assert.equal((await cards.nth(0).locator("h3").textContent()).trim(), "SPILL Coordinator");
    assert.equal((await cards.nth(1).locator("h3").textContent()).trim(), "Associate Director of SPILL");
    assert.ok(text.includes("helping manage SPILL's daily operations, membership, responses, and website"));
    assert.ok(text.includes("Coordinators can apply to lead the SPILL team, oversee operations"));

    const ad = cards.nth(1);
    assert.ok((await ad.getAttribute("class")).includes("is-ineligible"), "the Associate Director card is greyed");
    assert.ok((await ad.innerText()).includes("Only Coordinators are eligible to apply"));
    assert.equal(await ad.locator("button.adv-interest").isDisabled(), true, "its interest button cannot be used");

    const coord = cards.nth(0);
    assert.ok(!(await coord.getAttribute("class")).includes("is-ineligible"));
    const toggle = coord.locator("button.adv-interest");
    assert.equal(await toggle.isDisabled(), false, "interest can be recorded while applications are closed");
    assert.equal(await toggle.getAttribute("aria-pressed"), "false", "the pill stands unpressed before interest is recorded");
    await shotEl(section, "leadership-sidebyside-supporter.png");

    // Record the interest while closed: it stands, and no application form opens.
    await toggle.click();
    await page.waitForFunction(() =>
      document.querySelectorAll(".adv-position")[0].querySelector("button.adv-interest").getAttribute("aria-pressed") === "true");
    const rows = await sql(`SELECT COUNT(*)::int AS n FROM leadership_interest WHERE person_id = $1 AND ended_at IS NULL`, [alexId]);
    assert.equal(rows[0].n, 1, "the interest is recorded");
    assert.equal(await coord.locator("a.btn").count(), 0, "no Start Application button while closed");
    const apps = await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications WHERE person_id = $1`, [alexId]);
    assert.equal(apps[0].n, 0, "recording interest started no application");
  } finally { await browser.close(); }
});

test("leadership: a Coordinator sees nothing greyed, and no interest offer for the role held (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const page = await openAccount(browser, jordanCookie);
    const cards = page.locator(".adv-position");
    assert.equal(await cards.count(), 2);
    for (const i of [0, 1]) {
      assert.ok(!(await cards.nth(i).getAttribute("class")).includes("is-ineligible"), `card ${i} is not greyed`);
    }
    const ad = cards.nth(1);
    assert.ok(!(await ad.innerText()).includes("Only Coordinators are eligible to apply"));
    assert.equal(await ad.locator("button.adv-interest").isDisabled(), false);
    // Sam already holds the Coordinator role: that card offers no interest button for it.
    assert.equal(await cards.nth(0).locator("button.adv-interest").count(), 0, "no interest offer for a role already held");
    await shotEl(leadershipSection(page), "leadership-sidebyside-coordinator.png");
  } finally { await browser.close(); }
});

test("the opening: a Today prompt and the email, as rendered (chromium)", { skip: skipUnless("chromium") }, async () => {
  await setSettingRaw("advancement.coordinator.enabled", true);
  const result = await tx((d) => openings.notifyAdvancementOpenings(d));
  assert.equal(result.notified, 1, "Alex, who recorded interest while closed, is emailed");

  const browser = await playwright.chromium.launch();
  try {
    const { page } = await signedInPage(browser, alexCookie, VIEW);
    await page.goto(`${origin}/portal/#/`);
    await page.waitForLoadState("networkidle");
    const prompt = page.getByText(/Start Your SPILL Coordinator/).first();
    await prompt.scrollIntoViewIfNeeded();
    assert.ok(await prompt.isVisible(), "the Today prompt is showing");
    if (shots) await page.screenshot({ path: path.join(shots, "leadership-today-open.png") });

    // The email itself, rendered by the mail queue's own renderer from the queued row.
    const [row] = await sql(`SELECT * FROM outbound_messages WHERE kind = 'advancement_open' AND recipient_ref = $1`, [alexId]);
    assert.ok(row, "the opening email is queued");
    const rendered = await tx((d) => queue.renderMessage(d, row));
    assert.match(rendered.subject, /Applications are open/);
    const tmp = path.join(process.cwd(), "site", "email-preview-open.html");
    // The renderer addresses images at the site's configured origin (the rig's
    // placeholder); point them at the origin actually serving this run.
    fs.writeFileSync(tmp, rendered.html.replace(/http:\/\/localhost:\d+/g, origin));
    try {
      await page.goto(`${origin}/email-preview-open.html`);
      await page.waitForLoadState("networkidle");
      if (shots) await page.screenshot({ path: path.join(shots, "leadership-email-open.png") });
    } finally { fs.rmSync(tmp, { force: true }); }
  } finally { await browser.close(); }
});

test("profile card: the owner's chosen design is the card (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await signedInPage(browser, alexCookie, VIEW);
    await page.goto(`${origin}/portal/#/account`);
    await page.waitForSelector(".acct-card", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    const card = page.locator(".acct-card");
    const cls = await card.getAttribute("class");
    assert.ok(!cls.includes("acct-card--va") && !cls.includes("acct-card--vb"), "no preview variant classes remain");
    const text = (await card.innerText()).toLowerCase();
    assert.ok(!text.includes("coordinators can offer you spills"), "the paragraph under Availability is gone");
    assert.ok(text.includes("availability"), "the Availability heading stays");
    await shotEl(card, "profile-variant-b.png");
  } finally { await browser.close(); }
});

test("ai policy pop-up: a person who has not agreed meets it on arrival, and Escape does not clear it (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page } = await signedInPage(browser, robinCookie, VIEW);
    await page.goto(`${origin}/portal/#/`);
    // An announcement of the moment goes first; clear any that opened, then the pop-up follows.
    await page.waitForLoadState("networkidle");
    for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
    const popup = page.locator("dialog.ai-policy-dialog[open]");
    await popup.waitFor({ timeout: 15000 });
    assert.equal(await page.locator(".ai-policy-banner").count(), 0, "the banner is gone");
    const text = await popup.innerText();
    assert.ok(text.includes("Agree to the Badger SPILL AI Policy."), "the pop-up carries the banner's heading");
    assert.equal(await popup.locator("a.btn-primary").getAttribute("href"), "#/ai-policy", "Read and Agree leads to the policy page");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    assert.equal(await popup.count(), 1, "Escape does not clear the pop-up");
    await shotEl(popup, "ai-policy-popup.png");
  } finally { await browser.close(); }
});
