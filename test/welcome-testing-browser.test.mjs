/* The welcome pop-up and the Testing Mode pop-up (3 December 2026): with Development Mode on,
 * the Testing Mode pop-up opens on arrival, a moment after the page — and "Show the welcome
 * message again" on Your Account first asks the server to restore the welcome, which takes a
 * moment too. Asked for in that moment, the welcome used to land on top of the Testing Mode
 * pop-up and leave it waiting underneath: close the welcome and the Testing Mode pop-up was
 * still there, in its place. Pop-ups here are never stacked (lib/announcements.js keeps the
 * same rule for its own): the welcome now stands behind the pop-up that is up and opens when
 * it closes. Fictional people only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, sessionFor, api, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ADMIN = "fictional.admin@example.org", PASSWORD = "fictional-start-2";
const ACCOUNT = "harper.quinn@example.org";   // the welcome test's own account-page person
const TESTING = "dialog[data-ann-id=\"testing-mode\"][open]";
const WELCOME = "dialog.welcome-dialog[open]";

let db, site, cookie;
before(async () => {
  Object.assign(process.env, { SPILL_MASTER_ADMINS: ADMIN, SPILL_TESTING_ALLOWED: "1" });
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ADMIN, PASSWORD);
  const r = await api("auth.master", { user: ADMIN, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  const adminCookie = cookieValue(r.setCookies, "__Host-spill_staff");
  const on = await api("testing.set", { on: true }, { cookie: adminCookie });
  assert.equal(on.ok, true, JSON.stringify(on));
  cookie = await sessionFor(ACCOUNT);
  assert.equal((await api("me", {}, { cookie })).testing, true, "development mode is on for the visit");
  site = await serveSite(handle);
});
after(async () => {
  if (site) await site.close();
  await db.close();
  await closeAdmin();
  delete process.env.SPILL_TESTING_ALLOWED;
});

test("asked for while the Testing Mode pop-up is on its way, the welcome waits behind it (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie);
    // The restore answer slowed, as a live round-trip can be: the pop-up's moment comes first.
    s.hooks["me.welcome.restore"] = async ({ fetch }) => {
      const resp = await fetch(); const j = await resp.json();
      await new Promise((res) => setTimeout(res, 1500));
      return { status: resp.status(), headers: resp.headers(), body: JSON.stringify(j) };
    };
    const page = s.page;
    await page.goto(`${site.origin}/portal/#/account`);
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Show the welcome message again")), null, { timeout: 20000 });
    await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Show the welcome message again"));
      b.scrollIntoView(); b.click();
    });
    await page.waitForSelector(TESTING, { timeout: 20000 });
    await page.waitForTimeout(2500);   // the restore has come back by now; the welcome must still be waiting
    assert.equal(await page.locator(WELCOME).count(), 0, "the welcome is not stacked over the Testing Mode pop-up");
    await page.locator(`${TESTING} .ann-actions .btn`).click();
    await page.waitForSelector(WELCOME, { timeout: 10000 });
    assert.equal(await page.locator(TESTING).count(), 0, "nothing is left waiting underneath the welcome");
    await page.locator(`${WELCOME} .welcome-foot .btn-primary`).click();
    await page.waitForSelector(WELCOME, { state: "detached", timeout: 10000 });
    assert.equal(await page.locator("dialog[open]").count(), 0, "closing the welcome returns to the page, not to another pop-up");
    assert.deepEqual(s.errors, [], "no page errors");
    await s.context.close();
  } finally { await browser.close(); }
});

test("the plain order still works: close the Testing Mode pop-up, then the button opens the welcome at once (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie);
    const page = s.page;
    await page.goto(`${site.origin}/portal/#/account`);
    await page.waitForSelector(TESTING, { timeout: 20000 });
    await page.locator(`${TESTING} .ann-actions .btn`).click();
    await page.waitForSelector(TESTING, { state: "detached", timeout: 10000 });
    const btn = page.getByRole("button", { name: "Show the welcome message again" });
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForSelector(WELCOME, { timeout: 10000 });
    assert.equal(await page.locator(`${WELCOME} .welcome-hi`).innerText(), "HI, HARPER!", "her own pop-up, for her own role");
    await page.locator(`${WELCOME} .welcome-foot .btn-primary`).click();
    await page.waitForSelector(WELCOME, { state: "detached", timeout: 10000 });
    assert.deepEqual(s.errors, [], "no page errors");
    await s.context.close();
  } finally { await browser.close(); }
});
