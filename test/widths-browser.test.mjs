/* The portal's widths, in a real browser, Chromium and WebKit (Safari's engine), at 320, 390 and 1280 pixels wide and at
 * 200% zoom (640 by 450): a SPILL, a reply being written and Operations › Settings never scroll the page sideways and
 * nothing on them runs off the screen, even with a long address that has nowhere to break; the reply area fills its
 * column; and on a phone no keyboard stop lands under the floating ? (portal.css › scroll-padding-bottom, which until
 * this test left room for the tab bar alone). Fictional SPILLs and accounts only. Skipped for a browser Playwright
 * hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { newCase, screenAndClear, offer, acceptAndRespond, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const AD = "priya.natarajan@example.org";
const LONG = "https://example.org/fictional/a-very-long-address-with-nowhere-to-break-" + "x".repeat(90);
const SIZES = [{ width: 320, height: 700 }, { width: 390, height: 844 }, { width: 640, height: 450 }, { width: 1280, height: 900 }];
let db, site, cookies, caseId, writing;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");   // "live" in a test is the outbox (helpers.mjs › drain)
  const c = await newCase({ email: "fictional.widths@wisc.edu", message: `Fictional SPILL for the widths test. A link I was sent: ${LONG} and I am not sure what to make of it.` });
  caseId = c.caseId;
  await screenAndClear(caseId);
  const asg = await offer(caseId, 2);
  await acceptAndRespond(asg[0], `Fictional reply with a long address in it: ${LONG}`);
  writing = asg[1];
  assert.equal((await api("supporter.accept", { id: writing.id }, { cookie: await sessionFor(writing.email) })).ok, true);
  site = await serveSite(handle);
  cookies = { rc: await sessionFor(RC), ad: await sessionFor(AD), ss: await sessionFor(writing.email) };
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const PAGES = () => [
  { who: "rc", route: `#/cases/${caseId}`, ready: "#main .responses, #main .long-text" },
  { who: "ss", route: `#/assignments/${writing.id}`, ready: "#main textarea", fills: "#main textarea" },
  { who: "ad", route: "#/ops/settings", ready: "#main details.settings-area > summary", unfold: true },   // a long label, one with no space after "or"
  { who: "rc", route: "#/", ready: ".today-list, .today-empty" },
];

/* Whether the page scrolls sideways, what visible element runs past either edge outside a scrolling box, and how much
 * of its column `fills` (if any) leaves empty. */
const measure = (page, fills) => page.evaluate((sel) => {
  const vw = innerWidth;
  const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const past = [];
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("dialog:not([open]), [hidden], .skip-link, .sr-only, .visually-hidden")) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (cs.visibility === "hidden" || cs.display === "none" || cs.position === "fixed" || !r.width || !r.height) continue;
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) past.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 40)}" [${Math.round(r.left)}..${Math.round(r.right)}]`);
  }
  let fill = null;
  if (sel) {
    const c = document.querySelector(sel); let col = c.parentElement;
    while (getComputedStyle(col).display.startsWith("inline")) col = col.parentElement;
    const cs = getComputedStyle(col);
    const inner = col.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    fill = c.getBoundingClientRect().width / inner;
  }
  return { sideways: document.documentElement.scrollWidth - vw, past: past.slice(0, 5), fill };
}, fills || null);

/* Tab through the page; every stop not inside the page's own chrome, and short enough to be shown whole, with how much
 * of it the ? covers. A field is left out: while one has the keyboard the ? steps aside (help-fab.js › typing). */
async function underTheQ(page) {
  await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
  const hits = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(60);   // WebKit finishes revealing the stop a moment after the key
    const r = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body || a.closest("footer")) return { end: true };
      if (a.closest(".help-fab-wrap, .edit-fab-wrap, .portal-tabbar, header") || document.body.classList.contains("help-fab-typing")) return {};
      const r = a.getBoundingClientRect(), q = document.querySelector(".help-fab").getBoundingClientRect();
      if (r.height > innerHeight / 3) return {};
      const x = Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left)), y = Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top));
      return { covered: x * y > 0 ? `${a.tagName.toLowerCase()} "${(a.textContent || "").trim().slice(0, 30)}" ${Math.round((x * y) / (r.width * r.height) * 100)}%` : null };
    });
    if (r.end) break;
    if (r.covered) hits.push(r.covered);
  }
  return hits;
}

for (const name of ["chromium", "webkit"]) {
  test(`pages fit every width, the reply area fills its column, and no keyboard stop is under the ? (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const tabs = {};
      for (const who of ["rc", "ss", "ad"]) tabs[who] = await signedInPage(browser, cookies[who]);
      for (const size of SIZES) {
        for (const p of PAGES()) {
          const { page } = tabs[p.who];
          await page.setViewportSize(size);
          await page.goto(`${site.origin}/portal/${p.route}`);
          await page.waitForSelector(p.ready, { timeout: 15000 });
          await page.waitForLoadState("networkidle");
          for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
          if (p.unfold) await page.evaluate(() => { for (const d of document.querySelectorAll("#main details")) d.open = true; });
          const at = `${p.route} at ${size.width}`;
          const m = await measure(page, p.fills);
          assert.equal(m.sideways, 0, `${at}: the page scrolls sideways`);
          assert.deepEqual(m.past, [], `${at}: nothing runs off the screen`);
          if (p.fills) assert.ok(m.fill > 0.95, `${at}: the reply area fills its column (${Math.round(m.fill * 100)}%)`);
          if (size.width === 390 && p.who !== "ad") assert.deepEqual(await underTheQ(page), [], `${at}: no keyboard stop under the ?`);
        }
      }
      for (const { errors } of Object.values(tabs)) assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), [], "no script errors");
    } finally { await browser.close(); }
  });
}
