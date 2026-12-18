/* A page that keeps itself current, in a real browser, Chromium and WebKit (Safari's engine), against slow, failed and
 * out-of-order answers (portal/app.js › live, lib/api.js › callsPending, today.js › reload): a Take still on its way is
 * never drawn over when the minute's marks move, and its answer lands on its card; of two Refreshes the newer answer is
 * the one shown; a page answered after the person moved on never draws over the newer page; a page that fails shows
 * the error pop-up and says so, and Try Again — once the pop-up is confirmed — draws it with the focus on its heading;
 * a failed Refresh, or a failed redraw, leaves the page as it was.
 * Fictional SPILLs only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor } from "./helpers.mjs";
import { newCase, RC } from "./flow.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten, dismissWelcome } from "./browser-site.mjs";

let db, site, cookie;

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
  cookie = await sessionFor(RC);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUIET = 4200;   // past the four seconds a press or a key holds the page (app.js › LIVE_QUIET_MS)
const TODAY = ".today-list, .today-empty";

/* An answer held until `release()`, for a hook to return. */
function holder() {
  let release; const gate = new Promise((r) => { release = r; });
  return { release: () => release(), hold: async (fetch, fn) => { await gate; return fn ? rewritten(fetch, fn) : { response: await fetch() }; } };
}

/* The minute's marks (notify.summary), asked for the way coming back to the tab asks. `move` makes every mark it
 * reports differ from the last, so a page watching any of them is drawn again unless something holds it. */
function marks(page, hooks) {
  let n = 0;
  hooks["notify.summary"] = ({ fetch }) => rewritten(fetch, (j) => { if (n && j.marks) for (const k of Object.keys(j.marks)) j.marks[k] = `${j.marks[k]}~${n}`; });
  return async ({ move = true } = {}) => {
    if (move) n++;
    const answered = page.waitForResponse((r) => (r.request().postData() || "").includes('"notify.summary"'));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await answered; await sleep(300);
  };
}

/* Marks what is on the page now, so drawing it again (which replaces it) shows as the marks gone. */
const tag = (page) => page.evaluate(() => { for (const x of document.querySelectorAll("#main *")) x.dataset.was = "1"; });
const kept = (page) => page.evaluate(() => document.querySelectorAll("#main [data-was]").length > 0);
const asked = (log, action) => log.filter((x) => x.action === action).length;

async function today(page) {
  await page.goto(`${site.origin}/portal/#/`);
  await page.waitForSelector(TODAY, { timeout: 15000 });
  await page.waitForLoadState("networkidle");
  for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  await dismissWelcome(page);
}

/* What a failed load leaves in the console (WebKit prints the ApiError as "Error: network"); anything else is a fault. */
const unexpected = (errors) => errors.filter((e) => !/Failed to load resource|portal screen failed: (ApiError|Error: network)/.test(e));

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const inBrowser = async (fn) => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, cookie);
      await fn(s);
      await s.context.unrouteAll({ behavior: "ignoreErrors" });
    } finally { await browser.close(); }
  };

  test(`a Take on its way is never drawn over, and its answer lands on its card (${name})`, opts, () => inBrowser(async ({ page, hooks, log, errors }) => {
    await newCase({ email: `fictional.live.take.${name}@wisc.edu` });
    const tick = marks(page, hooks);
    await today(page); await tick({ move: false });
    const take = page.locator(".task-card[data-key^='case:'] .task-claim").first();
    const key = await take.evaluate((b) => b.closest(".task-card").dataset.key);
    const held = holder();
    for (const a of ["work.claim", "coord.claim", "lead.assign"]) hooks[a] = ({ fetch }) => held.hold(fetch);
    await take.click();
    await sleep(QUIET);   // only the Take on its way holds the page now
    await tag(page);
    const before = asked(log, "work.today");
    await tick();
    await sleep(1000);
    assert.equal(await kept(page), true, "not drawn again while the Take is on its way");
    assert.equal(asked(log, "work.today"), before, "nothing asked for while it is held");
    held.release();
    await page.waitForSelector(`.task-card[data-key="${key}"] .task-note .alert-success`, { timeout: 10000 });
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`of two Refreshes, the newer answer is the one shown (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    await today(page);
    const first = holder();
    let n = 0;
    hooks["work.today"] = ({ fetch }) => (++n === 1
      ? first.hold(fetch, (j) => { j.at = "2000-01-01T06:00:00Z"; })     // 12:00 AM in Madison
      : rewritten(fetch, (j) => { j.at = "2030-01-01T18:45:00Z"; }));   // 12:45 PM
    const stamp = () => page.$eval(".today-tools .muted", (x) => x.textContent);
    await page.click(".today-fresh button");
    await page.click(".today-fresh button");
    await page.waitForFunction(() => document.querySelector(".today-tools .muted").textContent.includes("12:45 PM"), null, { timeout: 10000 });
    const late = page.waitForResponse((r) => (r.request().postData() || "").includes('"work.today"'));
    first.release(); await late; await sleep(500);
    assert.equal(n, 2);
    assert.match(await stamp(), /12:45 PM/, "the earlier answer, arriving last, changed nothing");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a page answered after the person moved on never draws over the newer page (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    await today(page);
    const slow = holder();
    let heldAction = null;
    hooks["*"] = ({ action, fetch }) => {
      if (heldAction || /^notify\.|^me$|^\/api\//.test(action)) return null;
      heldAction = action; return slow.hold(fetch);
    };
    await page.evaluate(() => { location.hash = "/queue"; });
    await page.waitForFunction(() => document.getElementById("main").getAttribute("aria-busy") === "true" || location.hash === "#/queue");
    await sleep(300);
    await page.evaluate(() => { location.hash = "/"; });
    await page.waitForSelector(TODAY, { timeout: 15000 });
    assert.ok(heldAction, "the Queue's answer was held");
    const late = page.waitForResponse((r) => (r.request().postData() || "").includes(`"${heldAction}"`));
    slow.release(); await late; await sleep(500);
    assert.equal(await page.evaluate(() => location.hash), "#/");
    assert.equal(await page.locator(TODAY).count() > 0, true, `Today is still drawn after ${heldAction} answered late`);
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a page that fails says so, Try Again draws it, and a failed Refresh keeps the list (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    await newCase({ email: `fictional.live.fail.${name}@wisc.edu` });
    await page.goto(`${site.origin}/portal/#/myforms`);
    await page.waitForSelector("main h1", { timeout: 15000 }); await page.waitForLoadState("networkidle");
    let fail = true;
    hooks["work.today"] = async ({ route }) => { if (!fail) return null; fail = false; await route.abort("failed"); return "handled"; };
    await page.evaluate(() => { location.hash = "/"; });
    await dismissWelcome(page);
    const retry = page.locator("#main .btn-row .btn-primary");
    await retry.waitFor({ timeout: 10000 });
    const failed = await page.$eval("#page-title", (x) => x.textContent.trim());
    assert.equal(await page.locator(TODAY).count(), 0, "no list drawn from a failed answer");
    /* Since the read-state piece (3 December 2026) a failed first read of a list surface is
     * the piece's own failed state — "This could not be loaded." with Try again inside the
     * error itself — not the router's failed-page screen or the error pop-up, and never the
     * surface's empty state (test/read-state-gate-browser.test.mjs is the gate for this). */
    const failedState = page.locator("#main .read-state-failed");
    assert.equal(await failedState.count(), 1, "the read-state failed state is drawn");
    assert.match(await failedState.innerText(), /This could not be loaded\./, "the failed state's line is shown");
    assert.equal(await page.locator("dialog.error-dialog[open]").count(), 0, "no error pop-up over the failed state");
    await retry.click();
    await page.waitForSelector(TODAY, { timeout: 10000 });
    assert.equal(await page.evaluate(() => document.activeElement.id), "page-title", "Try Again arrives on the page's heading");
    assert.equal(await page.locator("#main .read-state-failed").count(), 0, "the failed state is gone once the read succeeds");

    hooks["work.today"] = () => ({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, code: "server.error" }) });
    await tag(page);
    await page.click(".today-fresh button");
    /* A failed Refresh is an error like any other: since the pop-ups (approved 17 November
     * 2026) it arrives in the pop-up, not under the filters — and the list stays as it was. */
    const pop2 = page.locator("dialog.error-dialog[open]");
    await pop2.waitFor({ timeout: 10000 });
    assert.equal(await kept(page), true, "the list stays as it was");
    await pop2.getByRole("button", { name: /got it/i }).click();
    await pop2.waitFor({ state: "detached" });
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));

  test(`a redraw that fails leaves the page as it was, and the next marks draw it (${name})`, opts, () => inBrowser(async ({ page, hooks, errors }) => {
    const tick = marks(page, hooks);
    await today(page); await tick({ move: false });
    await sleep(QUIET);
    await tag(page);
    hooks["work.today"] = async ({ route }) => { await route.abort("failed"); return "handled"; };
    await tick();
    await sleep(1000);
    assert.equal(await kept(page), true, "unchanged after a failed redraw");
    assert.equal(await page.locator("#main .btn-row .btn-primary").count(), 0, "no failed-page screen for a quiet redraw");
    delete hooks["work.today"];
    await tick();
    await page.waitForFunction(() => !document.querySelector("#main [data-was]"), null, { timeout: 10000 });
    assert.equal(await page.locator(TODAY).count() > 0, true, "drawn again once the server answers");
    assert.deepEqual(unexpected(errors), [], "no script errors");
  }));
}
