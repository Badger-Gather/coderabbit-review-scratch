/* The header search's loading card sits centred in its panel (the owner, 7 December 2026:
 * "The searching is not centered correctly"). The card is a .search-note, so it carries the
 * note's 10px side margins; the shared .loading-state rule's width: 100% counted those margins
 * a second time, and the card sat 10px right of centre with its right border on the panel's
 * own border — at desktop and phone widths alike. portal.css now gives the card in this panel
 * the space between the margins. This test holds the search open, measures the card against
 * the panel's content box, and pins the centred place: equal gaps, no overflow. The panel's
 * no-results note, which was always centred, is measured too, so the two stay alike.
 * Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const EDITOR = "casey.kim@example.org";      // the loading card shows for any signed-in search
const SUPPORTER = "alex.moreno@example.org"; // no Search All Text entry, so a bare query finds nothing
let db, site, cookie, cookieSupporter;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(EDITOR);
  cookieSupporter = await sessionFor(SUPPORTER);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const closeAnnouncements = async (page) => { for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {}); };

/* The panel's content box and one element inside it, as the browser measures them. */
const measure = (sel) => {
  const panel = document.querySelector(".search-results");
  const el = panel && panel.querySelector(sel);
  if (!panel || !el) return null;
  const cs = getComputedStyle(panel);
  const pr = panel.getBoundingClientRect();
  const content = {
    left: pr.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
    right: pr.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight),
  };
  content.cx = (content.left + content.right) / 2;
  const r = el.getBoundingClientRect();
  return { content, el: { left: r.left, right: r.right, cx: r.left + r.width / 2 } };
};

const assertCentred = (m, what) => {
  assert.ok(m, `${what} is on screen`);
  assert.ok(Math.abs(m.el.cx - m.content.cx) <= 1, `${what} is centred in the panel (card centre ${m.el.cx}, panel centre ${m.content.cx})`);
  assert.ok(m.el.right <= m.content.right + 0.5, `${what} does not cross the panel's right content edge (card right ${m.el.right}, edge ${m.content.right})`);
  const leftGap = m.el.left - m.content.left, rightGap = m.content.right - m.el.right;
  assert.ok(Math.abs(leftGap - rightGap) <= 1, `${what} has equal gaps on both sides (${leftGap} and ${rightGap})`);
};

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };

  test(`search: the loading card sits centred in the panel (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      // Desktop: the search is a field in the header.
      const desk = await signedInPage(browser, cookie, { width: 1440, height: 900 });
      desk.hooks["portal.search"] = async () => { await new Promise((r) => setTimeout(r, 4000)); return null; };
      await desk.page.goto(`${site.origin}/portal/`);
      await desk.page.waitForSelector(".portal-header", { timeout: 15000 });
      await closeAnnouncements(desk.page);
      await desk.page.fill("#portal-search", "sign");
      await desk.page.waitForSelector(".search-results .loading-state", { timeout: 10000 });
      assertCentred(await desk.page.evaluate(measure, ".loading-state"), "the desktop loading card");

      // Phone: the search opens across the header from its icon.
      const phone = await signedInPage(browser, cookie, { width: 390, height: 844 });
      phone.hooks["portal.search"] = async () => { await new Promise((r) => setTimeout(r, 4000)); return null; };
      await phone.page.goto(`${site.origin}/portal/`);
      await phone.page.waitForSelector(".portal-header", { timeout: 15000 });
      await closeAnnouncements(phone.page);
      await phone.page.click(".search-open");
      await phone.page.waitForSelector(".search-tool.is-open #portal-search", { timeout: 10000 });
      await phone.page.fill("#portal-search", "sign");
      await phone.page.waitForSelector(".search-results .loading-state", { timeout: 10000 });
      assertCentred(await phone.page.evaluate(measure, ".loading-state"), "the phone loading card");
    } finally { await browser.close(); }
  });

  test(`search: the no-results note keeps the same centred inset (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookieSupporter, { width: 1440, height: 900 });
      await s.page.goto(`${site.origin}/portal/`);
      await s.page.waitForSelector(".portal-header", { timeout: 15000 });
      await closeAnnouncements(s.page);
      await s.page.fill("#portal-search", "zzzzqq");
      await s.page.waitForFunction(() => { const n = document.querySelector(".search-results .search-note"); return n && !n.classList.contains("loading-state"); }, null, { timeout: 15000 });
      assertCentred(await s.page.evaluate(measure, ".search-note"), "the no-results note");
    } finally { await browser.close(); }
  });
}
