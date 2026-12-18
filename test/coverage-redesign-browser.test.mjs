/* Supporters › Coverage, the A2 redesign (the owner, 21 November 2026, approved as rendered in the A2 mock-ups):
 * each week card is its heading, one "<n> available" line with the count at the heading's own size in the title
 * font (a low–high range when the week's days differ), and a "Show who is away" fold — no day lines, no away
 * counts, no "can take offers" anywhere. The fold names everyone away that week with their dates; a clear week's
 * fold says "Nobody is away." Fictional people only. Skipped for a browser Playwright hasn't installed.
 * The design pass (the owner, 3 December 2026: "not visually interesting enough") dressed the same words in the
 * portal's own pieces — a calendar disc beside the heading, the count in a tinted chip, one row per person away
 * with their avatar initials — and this file's fold assertions follow that shape: the "Away:" label, then one
 * row per person carrying the same name-and-dates line the comma-joined sentence used to carry. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { RC } from "./flow.mjs";
import { localDay } from "../site/shared/time.mjs";

let db, site, origin, rc, pool, d1, d2;

const noon = (ymd) => new Date(`${ymd}T12:00:00Z`);
const plusDays = (ymd, n) => new Date(noon(ymd).getTime() + n * 86400000).toISOString().slice(0, 10);
const short = (ymd) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(noon(ymd));

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  rc = await sessionFor(RC);
  const alex = await sessionFor("alex.moreno@example.org");
  const blake = await sessionFor("blake.oneill@example.org");
  // Two people away in the In 2 Weeks week: Alex on both days, Blake on the first — that week's days differ.
  const today = localDay(new Date());
  const monday = plusDays(today, -((noon(today).getUTCDay() + 6) % 7));
  d1 = plusDays(monday, 16);
  d2 = plusDays(monday, 17);
  assert.equal((await api("supporter.away.add", { startsOn: d1, endsOn: d2 }, { cookie: alex })).ok, true);
  assert.equal((await api("supporter.away.add", { startsOn: d1, endsOn: d1 }, { cookie: blake })).ok, true);
  pool = (await api("coord.coverage", {}, { cookie: rc })).pool;
  assert.ok(pool > 2, "the fictional pool leaves room for a range");
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); await sql(`DELETE FROM away_dates`); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  test(`Coverage cards: available line, range, and the away fold (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { page, errors } = await signedInPage(browser, await sessionFor(RC));
      await page.goto(`${origin}/portal/#/coverage`);
      await page.waitForSelector('[data-coverage="weeks"]', { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});

      const cards = page.locator('[data-coverage="week"]');
      assert.equal(await cards.count(), 4, "four week cards");

      // The available line: one number for a steady week, the low–high range for the mixed week.
      const line = async (i) => (await cards.nth(i).locator('[data-coverage="available"]').textContent()).replace(/\s+/g, " ").trim();
      assert.equal(await line(0), `${pool} available`, "this week");
      assert.equal(await line(1), `${pool} available`, "next week");
      assert.equal(await line(2), `${pool - 2}–${pool} available`, "in 2 weeks, the mixed week as a range");
      assert.equal(await line(3), `${pool} available`, "in 3 weeks");

      // The count sits at the week heading's own size in the heading's own font.
      const sizes = await cards.nth(0).evaluate((card) => {
        const h2 = card.querySelector("h2");
        const n = card.querySelector(".coverage-available-count");
        const hs = getComputedStyle(h2), ns = getComputedStyle(n);
        return { hSize: hs.fontSize, nSize: ns.fontSize, hFont: hs.fontFamily, nFont: ns.fontFamily };
      });
      assert.equal(sizes.nSize, sizes.hSize, "the count is the heading's size");
      assert.equal(sizes.nFont, sizes.hFont, "the count is the heading's font");

      // Nothing the redesign removed is on the page: no day lines, no away counts, no old wording.
      const text = (await page.locator("main").textContent()).replace(/\s+/g, " ");
      assert.equal(await page.locator(".coverage-day").count(), 0, "no per-day lines");
      assert.ok(!/can take offers/.test(text), "no 'can take offers'");
      assert.ok(!/·\s*\d+\s*away/.test(text), "no away count on any card");
      const outsideFolds = await page.evaluate(() => [...document.querySelectorAll('[data-coverage="week"]')]
        .map((c) => [...c.children].filter((el) => el.tagName !== "DETAILS").map((el) => el.textContent).join(" ")).join(" "));
      assert.ok(!/away/i.test(outsideFolds.replace(/Show who is away/g, "")), "no away wording outside the fold");

      // The help line points at the fold now, not at days.
      const help = (await page.locator("p.help").textContent()).replace(/\s+/g, " ").trim();
      assert.equal(help, "How many Student Supporters can take an offer each week, from the away dates they set.");

      // Every card carries the fold, closed; the mixed week's fold names both people with their dates, one row each.
      const folds = page.locator("details.coverage-away-toggle");
      assert.equal(await folds.count(), 4, "one fold per week");
      for (let i = 0; i < 4; i++) assert.equal(await folds.nth(i).evaluate((d) => d.open), false, `fold ${i} starts closed`);
      const mixedRows = folds.nth(2).locator(".coverage-away-row .coverage-away-who");
      assert.equal(await mixedRows.first().isVisible(), false, "the away names are hidden until the fold opens");
      await folds.nth(2).locator("summary").click();
      assert.equal(await mixedRows.first().isVisible(), true, "the fold opens");
      assert.equal((await folds.nth(2).locator("p").textContent()).replace(/\s+/g, " ").trim(), "Away:", "the fold's label");
      assert.deepEqual((await mixedRows.allTextContents()).map((s) => s.replace(/\s+/g, " ").trim()),
        [`Alex Moreno (${short(d1)} – ${short(d2)})`, `Blake O’Neill (${short(d1)})`], "one row per person, name then dates");

      // A clear week's fold opens to the one plain line.
      const clearBody = folds.nth(0).locator("p");
      await folds.nth(0).locator("summary").click();
      assert.equal((await clearBody.textContent()).replace(/\s+/g, " ").trim(), "Nobody is away.");

      assert.deepEqual(errors, [], "no page errors");
    } finally { await browser.close(); }
  });
}
