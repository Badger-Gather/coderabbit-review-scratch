/* Leadership Applications review home — a failed list load is never silent (25 November
 * 2026, finding E4 of the full-site audit). The old code wrapped each position's list call
 * in catch { continue; }: a failed call skipped the position entirely, and if both failed
 * the page was its title alone, indistinguishable from "no applications anywhere". Now a
 * failed position shows its own card naming the failure with a Try Again button, and
 * pressing it loads that position again and replaces the card. The other position's card
 * is untouched, and a list that loads — empty or not — keeps the counts card as before.
 * The failure is forced at the API door (the signedInPage hook answers the one action
 * with a server error); fictional people only. Skipped for a browser Playwright hasn't
 * installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin

let db, site, origin, cookie;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.associate_director.enabled", true);
  site = await serveSite(handle);
  origin = site.origin;
  cookie = await sessionFor(TAYLOR);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const FAIL = { status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, code: "server.error" }) };
const cardFor = (page, heading) => page.locator("section.card", { has: page.locator("h2", { hasText: heading }) });

test("a failed position load shows its error card with Try Again; the other position is untouched (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors, hooks } = await signedInPage(browser, cookie);
    // Only the Coordinator list fails; the Associate Director list loads (empty).
    hooks["advancement.review.list"] = ({ body }) => (body.position === "coordinator" ? FAIL : null);
    await page.goto(`${origin}/portal/#/advancement/review`);
    await page.waitForSelector('a[href="#/advancement/review/associate_director"]', { timeout: 15000 });
    await page.waitForLoadState("networkidle");

    const coord = cardFor(page, "SPILL Coordinator");
    assert.equal(await coord.locator(".alert-error").count(), 1, "the failed position shows an error card");
    assert.match(await coord.locator(".alert-error").textContent(), /Something went wrong on our side/);
    assert.equal(await coord.locator("button", { hasText: "Try Again" }).count(), 1, "the error card offers Try Again");
    assert.equal(await coord.locator('a[href="#/advancement/review/coordinator"]').count(), 0, "no Review link on a card that never loaded");

    const assoc = cardFor(page, "Associate Director of SPILL");
    assert.match(await assoc.textContent(), /0 waiting · 0 in all/, "the position that loaded keeps its counts card");
    assert.equal(await assoc.locator(".alert-error").count(), 0);

    // Try Again with the failure cleared: the real card replaces the error card.
    delete hooks["advancement.review.list"];
    await coord.locator("button", { hasText: "Try Again" }).click();
    await page.waitForSelector('a[href="#/advancement/review/coordinator"]', { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    assert.match(await cardFor(page, "SPILL Coordinator").textContent(), /0 waiting · 0 in all/);
    assert.equal(await cardFor(page, "SPILL Coordinator").locator(".alert-error").count(), 0);
    // The only console noise is the browser noting the forced 500s themselves.
    assert.ok(errors.every((e) => /Failed to load resource: the server responded with a status of 500/.test(e)), `unexpected page errors: ${errors.join(" | ")}`);
  } finally { await browser.close(); }
});

test("both positions failing leaves two error cards, not a bare title (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors, hooks } = await signedInPage(browser, cookie);
    hooks["advancement.review.list"] = () => FAIL;
    await page.goto(`${origin}/portal/#/advancement/review`);
    await page.waitForSelector("section.card .alert-error", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("section.card").count(), 2, "both positions still get a card");
    assert.equal(await page.locator("section.card .alert-error").count(), 2);
    assert.equal(await page.locator("section.card button", { hasText: "Try Again" }).count(), 2);
    // The only console noise is the browser noting the forced 500s themselves.
    assert.ok(errors.every((e) => /Failed to load resource: the server responded with a status of 500/.test(e)), `unexpected page errors: ${errors.join(" | ")}`);
  } finally { await browser.close(); }
});
