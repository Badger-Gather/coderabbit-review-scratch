/* The last three pieces of the 21 November 2026 UI round, in a real browser (Chromium and WebKit):
 * the See Email envelope's pink arrow badge, in the Mail Queue and in Held Mail alike; Today's
 * "Refreshed" confirmation clearing itself away after a while; and (replacing the third piece,
 * whose page retired) the combined Overview of 3 December 2026. Fictional data only. Skipped for
 * a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

/* Two seeded holders: Taylor Brooks (Operations) opens the mail pages — access.test.mjs proves
 * ops.queue for that account — and Morgan Lee (Membership) opens the Applicants pages and the
 * Supporters Overview, which ask for applicants.read. */
const OPS = "taylor.brooks@example.org";
const MEMBERSHIP = "morgan.lee@example.org";

let db, site, origin, opsCookie, memberCookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  const taylor = await personId(OPS);
  const ins = (id, status, held) => sql(
    `INSERT INTO outbound_messages (id, dedupe_key, kind, template_key, recipient_kind, recipient_ref, render_spec, status, is_test, reply_token${held ? ", held_at, held_by" : ""})
     VALUES ($1, $2, 'application_received', 'application_received', 'person', $5, '{}'::jsonb, $3, false, $4${held ? ", NOW(), $6::uuid" : ""})`,
    held ? [id, `fx-ui-${id}`, status, `tok-${id}`, taylor, taylor] : [id, `fx-ui-${id}`, status, `tok-${id}`, taylor]);
  await ins("OM-FXUIQ1", "queued", false);
  await ins("OM-FXUIH1", "held", true);
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  await sql(`INSERT INTO applicants (ref, program_year, email, name, status) VALUES ('AP-FXUI1', $1, 'fictional.ui.applicant@wisc.edu', 'Fictional UI Applicant', 'applied')`, [year]);
  site = await serveSite(handle); origin = site.origin;
  opsCookie = await sessionFor(OPS);
  memberCookie = await sessionFor(MEMBERSHIP);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const open = async (browser, hash, cookie = null) => {
  const s = await signedInPage(browser, cookie || opsCookie);
  await s.page.goto(`${origin}/portal/#/${hash}`);
  await s.page.waitForLoadState("networkidle");
  for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  if (hash === "") await dismissWelcome(s.page);
  return s;
};

/* The See Email control as rendered: its words (tooltip and screen-reader label), the envelope, and
 * the badge — a pink disc carrying an arrow. */
const seeEmail = (page) => page.evaluate(() => {
  const btn = document.querySelector("button.mail-id");
  if (!btn) return null;
  const badge = btn.querySelector(".mail-see-badge");
  return {
    label: btn.getAttribute("aria-label"),
    title: btn.getAttribute("title"),
    envelope: !!btn.querySelector(".mail-see > .i svg"),
    badge: !!badge,
    badgeBg: badge ? getComputedStyle(badge).backgroundColor : null,
    badgeArrow: badge ? !!badge.querySelector("svg path") : false,
  };
});
const ACCENT = "rgb(230, 160, 202)";   // --c-accent, the portal's pink

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };

  test(`See Email carries the pink arrow badge in the Mail Queue (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await open(browser, "mail");
      await page.waitForSelector("button.mail-id", { timeout: 15000 });
      const seen = await seeEmail(page);
      assert.ok(seen, "the queue lists a See Email control");
      assert.equal(seen.title, "See Email", "the tooltip keeps the words");
      assert.match(seen.label, /^See email /, "the screen-reader label keeps the words");
      assert.equal(seen.envelope, true, "the plain envelope is still the face");
      assert.equal(seen.badge, true, "the badge rides the envelope");
      assert.equal(seen.badgeBg, ACCENT, "the badge is the portal's accent pink");
      assert.equal(seen.badgeArrow, true, "the badge carries the up-right arrow");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`See Email carries the pink arrow badge in Held Mail (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await open(browser, "held");
      await page.waitForSelector("button.mail-id", { timeout: 15000 });
      const seen = await seeEmail(page);
      assert.ok(seen, "Held Mail lists a See Email control");
      assert.equal(seen.title, "See Email", "the tooltip keeps the words");
      assert.match(seen.label, /^See email /, "the screen-reader label keeps the words");
      assert.equal(seen.envelope, true, "the plain envelope is still the face");
      assert.equal(seen.badge, true, "the badge rides the envelope");
      assert.equal(seen.badgeBg, ACCENT, "the badge is the portal's accent pink");
      assert.equal(seen.badgeArrow, true, "the badge carries the up-right arrow");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`Today's Refreshed confirmation appears, then clears itself away (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await open(browser, "");
      await page.waitForSelector(".today-list", { timeout: 15000 });
      await page.locator("button", { hasText: "Refresh" }).first().click();
      await page.waitForSelector(".today-status .alert", { timeout: 15000 });
      assert.equal((await page.textContent(".today-status .alert")).trim(), "Refreshed");
      await page.waitForFunction(() => !document.querySelector(".today-status .alert"), null, { timeout: 15000 });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  /* The two Overview dashboards combined (3 December 2026): Applicants keeps no Overview of its
   * own — its old address lands on the list, with no Overview tab — and Supporters › Overview, the
   * one Overview now, carries the applications state line the retired page used to show. */
  test(`One Overview: the Applicants Overview address lands on the list, and Supporters Overview carries the state line (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await open(browser, "applicants?tab=overview", memberCookie);
      await page.waitForSelector(".view-tabs", { timeout: 15000 });
      const gone = await page.evaluate(() => ({
        funnel: !!document.querySelector(".funnel"),
        overviewTab: [...document.querySelectorAll(".view-tabs a")].some((a) => a.textContent.trim() === "Overview"),
      }));
      assert.equal(gone.funnel, false, "the Applicants funnel dashboard no longer renders");
      assert.equal(gone.overviewTab, false, "Applicants has no Overview tab");
      assert.deepEqual(errors, []);
      const surv = await open(browser, "people", memberCookie);
      await surv.page.waitForSelector(".applicants-state", { timeout: 15000 });
      assert.deepEqual(surv.errors, []);
    } finally { await browser.close(); }
  });
}
