/* The Updates panel, folded (the owner, 23 November 2026): the bell opens on the work that still needs
 * the person, with the finished items behind one line — "Show N finished items" — and opening the line
 * shows the finished items with repeats of a kind folded into one row (the fold's size on the "N updates"
 * line, the newest member's title and date, a reference only when every member shares it). An empty
 * finished set shows no line. The feed is answered by a fixture shaped like the owner's own list —
 * 3 practice SPILLs to send over 7 finished items with the repeat pairs — because what is under test is
 * how the panel draws a list, not how the list is built (today.test.mjs covers that). Fictional people
 * only. Skipped for a browser Playwright hasn't installed.
 *
 * Opening the panel and pressing its line are retried in the helpers below: in WebKit the focus that a
 * closing panel lets go of can land outside the pop-up a moment after it reopens and close it again
 * (portal/popover.js › the focusin guard), which is the browser's timing, not the panel's drawing. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor } from "./helpers.mjs";
import { RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";

let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  site = await serveSite(handle);
  cookie = await sessionFor(RC);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const item = (over = {}) => ({ state: "done", vars: {}, labels: {}, owner: null, mine: false, due: null, overdue: false, blocker: null, urgent: false, ...over });
const open = (id, kind, at, vars = {}) => ({ id, key: `open:${id}`, kind, ref: "", href: "#/practice-send", reason: "new", updates: 1, unread: true, resolved: false, at, item: item({ state: "action", vars }) });
const done = (id, kind, at, { ref = "", vars = {}, updates = 1 } = {}) => ({ id, key: `done:${id}`, kind, ref, href: "#/", reason: "done", updates, unread: false, resolved: true, at, item: item({ vars }) });

/* The owner's list, in the order the server sends it (unread first, then newest): three practice sends
 * over seven finished items — two unpublished-changes rows, two application reviews with different
 * references, two practice sends already grouped by the server, one attendance row. */
const FULL = [
  open("1", "person.practice", "2026-11-23T16:42:00Z", { name: "Sid" }),
  open("2", "person.practice", "2026-11-23T16:41:00Z", { name: "Ava" }),
  open("3", "person.practice", "2026-11-21T17:08:00Z", { name: "Cece" }),
  done("4", "content.draft", "2026-11-23T20:12:00Z", { vars: { count: 2 } }),
  done("5", "training.attendance", "2026-11-22T04:00:00Z", { vars: { count: 2 } }),
  done("6", "applicant.review", "2026-11-21T20:58:00Z", { ref: "AP-V7A60R86" }),
  done("7", "applicant.review", "2026-11-21T20:57:00Z", { ref: "AP-2H03QWH5" }),
  done("8", "person.practice", "2026-11-17T21:15:00Z", { updates: 2 }),
  done("9", "person.practice", "2026-11-17T20:15:00Z", { updates: 2 }),
  done("10", "content.draft", "2026-11-16T18:00:00Z", { vars: { count: 2 } }),
];
const list = (notifications) => ({ ok: true, notifications, unread: notifications.filter((n) => n.unread).length, open: 4, urgent: 0 });

const PANEL = "#updates-panel";
const ROWS = `${PANEL} .update`;
const TOGGLE = `${PANEL} .updates-finished-line button`;

/* Press the bell and keep the panel: it counts as open only once it has stayed open past the moment
 * WebKit's focus settles (see the note at the top). */
async function bellOpen(page) {
  await page.waitForSelector("#bell-btn", { timeout: 15000 });
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  for (let tries = 0; tries < 3; tries++) {
    await page.click("#bell-btn");
    try {
      await page.waitForSelector(PANEL, { state: "visible", timeout: 5000 });
      await page.waitForTimeout(600);
      if (await page.locator(PANEL).isVisible()) return;
    } catch { /* not open yet — press the bell again */ }
  }
  throw new Error("the updates panel would not stay open");
}
async function openPanel(page) {
  await page.goto(`${site.origin}/portal/#/`);
  await dismissWelcome(page);
  await bellOpen(page);
}
/* Press the finished-items line and wait for it to take: the fold drawn, or folded away again. */
async function pressToggle(page, rowsExpected) {
  for (let tries = 0; tries < 3; tries++) {
    await page.click(TOGGLE);
    try {
      await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length === n, [ROWS, rowsExpected], { timeout: 5000 });
      return;
    } catch { /* the press was lost with the panel's focus — press it again */ }
  }
  throw new Error(`the finished items would not settle at ${rowsExpected} rows`);
}
const rowTexts = (page) => page.locator(ROWS).allTextContents().then((xs) => xs.map((x) => x.replace(/\s+/g, " ").trim()));

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie);
      s.hooks["notify.dismiss"] = () => ({ json: { ok: true, unread: 0 } });
      s.hooks["notify.read"] = () => ({ json: { ok: true, unread: 0 } });
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };

  test(`the panel opens on the work that needs the person, finished folded behind one line (${name})`, opts, () => inBrowser(async ({ page, hooks }) => {
    hooks["notify.list"] = () => ({ json: list(FULL) });
    await openPanel(page);
    await page.waitForSelector(ROWS, { timeout: 15000 });
    assert.equal(await page.locator(ROWS).count(), 3, "only the three open items are rows on open");
    assert.equal(await page.locator(TOGGLE).textContent(), "Show 7 finished items");
    const closed = (await rowTexts(page)).join(" | ");
    assert.match(closed, /Send Sid a Practice SPILL/);
    assert.doesNotMatch(closed, /Application from someone/, "no finished item is drawn before the line is opened");
  }));

  test(`opening the line shows the finished items folded by kind (${name})`, opts, () => inBrowser(async ({ page, hooks }) => {
    hooks["notify.list"] = () => ({ json: list(FULL) });
    await openPanel(page);
    await page.waitForSelector(TOGGLE, { timeout: 15000 });
    await pressToggle(page, 7);
    assert.equal(await page.locator(TOGGLE).textContent(), "Hide finished items");
    const rows = await rowTexts(page);
    const finishedRows = rows.slice(3);
    assert.equal(finishedRows.length, 4, "seven finished items fold into four rows");
    const draft = finishedRows.find((x) => x.includes("Unpublished Changes"));
    assert.match(draft, /Unpublished Changes in the website: 2/, "the fold keeps the newest member's title, change count and all");
    assert.match(draft, /2 updates/, "the fold's size rides the grouped line");
    assert.match(draft, /Nov 23, 2026/, "the fold keeps the newest member's date");
    assert.doesNotMatch(draft, /Nov 16, 2026/, "the older member's date is not the one shown");
    const application = finishedRows.find((x) => x.includes("Application from someone"));
    assert.match(application, /2 updates/);
    assert.doesNotMatch(application, /AP-/, "a folded row carries neither member's reference");
    const practice = finishedRows.find((x) => x.includes("Send someone a Practice SPILL"));
    assert.match(practice, /2 updates/, "two folded rows read as 2 updates, not the sum of their own counts");
    const attendance = finishedRows.find((x) => x.includes("Record who came"));
    assert.doesNotMatch(attendance, /updates/, "a single finished row keeps its own count line — none, here");
    await pressToggle(page, 3);
    assert.equal(await page.locator(TOGGLE).textContent(), "Show 7 finished items", "the line folds them away again");
  }));

  test(`dismissing a folded row dismisses every member (${name})`, opts, () => inBrowser(async ({ page, hooks, log }) => {
    hooks["notify.list"] = () => ({ json: list(FULL) });
    await openPanel(page);
    await page.waitForSelector(TOGGLE, { timeout: 15000 });
    await pressToggle(page, 7);
    const practice = page.locator(ROWS).filter({ hasText: "Send someone a Practice SPILL" });
    await practice.locator("button").click();
    await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 6, ROWS, { timeout: 15000 });
    const dismissed = log.filter((x) => x.action === "notify.dismiss").map((x) => String(x.body.id));
    assert.deepEqual(dismissed.sort(), ["8", "9"], "both members of the fold were dismissed");
  }));

  test(`no finished items, no line; nothing but finished items, the line still shows (${name})`, opts, () => inBrowser(async ({ page, hooks }) => {
    hooks["notify.list"] = () => ({ json: list(FULL.slice(0, 3)) });
    await openPanel(page);
    await page.waitForSelector(ROWS, { timeout: 15000 });
    assert.equal(await page.locator(ROWS).count(), 3);
    assert.equal(await page.locator(TOGGLE).count(), 0, "an empty finished set shows no line");
    hooks["notify.list"] = () => ({ json: list(FULL.slice(3)) });
    await page.reload();
    await dismissWelcome(page);
    await bellOpen(page);
    await page.waitForSelector(TOGGLE, { timeout: 15000 });
    assert.equal(await page.locator(ROWS).count(), 0, "no open rows when everything is finished");
    assert.equal(await page.locator(TOGGLE).textContent(), "Show 7 finished items");
  }));
}
