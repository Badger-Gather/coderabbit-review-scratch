/* The welcome pop-up in a real browser (the owner, 24 November 2026, from the previews he approved):
 * on Today after sign-in, the band holds the logo and the one headline; the body leads with the
 * person's greeting and their role's own line, then one tappable row per place their role can go —
 * the portal's own navigation, in its own order — each row landing where it says. Closing without
 * the tick lets it show again on a later sign-in; ticking "Don't show this again" and closing ends
 * it for good, on the server, not just in this browser. Fictional people only. Skipped for a browser
 * Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, sessionFor, api, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

const EMAILS = {
  supporter: "alex.moreno@example.org", practice: "blake.oneill@example.org",
  membership: "morgan.lee@example.org", response: "jordan.rivera@example.org",
  operations: "taylor.brooks@example.org", technical: "casey.kim@example.org",
  director: "priya.natarajan@example.org",
  landing: "charlie.nguyen@example.org", again: "dana.walsh@example.org",
  landingW: "sam.okafor@example.org", againW: "indigo.reyes@example.org",
  xclose: "emery.santos@example.org", dismiss: "finley.adeyemi@example.org", dismissW: "jules.bennett@example.org",
  account: "harper.quinn@example.org",
  todayOnly: "gray.lindqvist@example.org", escape: "hollis.park@example.org",
};
const ADMIN = "fictional.admin@example.org", PASSWORD = "fictional-start-2";
const LINES = {
  supporter: "As a Student Supporter, you provide thoughtful, compassionate written peer support to students who submit SPILLs.",
  membership: "As a Membership Coordinator, you welcome new supporters, manage applications, and support the ongoing needs of our supporter community.",
  response: "As a Response Coordinator, you review incoming SPILLs, coordinate supporter assignments, and help ensure students receive timely, thoughtful responses.",
  operations: "As an Operations Coordinator, you support SPILL's day-to-day operations, manage communications, and coordinate leadership applications.",
  technical: "As a Technical Coordinator, you help keep SPILL's website, email, and technical systems running smoothly.",
  director: "As an Associate Director, you oversee SPILL's programs, people, and operations, helping ensure a consistent and supportive experience for everyone.",
  admin: "As an Administrator, you manage portal access, system settings, permissions, and testing across Badger SPILL.",
};
const ROWS = {
  supporter: [["Today", "#/"], ["My Assignments", "#/assignments"], ["Directory", "#/directory"], ["Your Account", "#/account"]],
  practice: [["Today", "#/"], ["My Assignments", "#/assignments"], ["Directory", "#/directory"], ["Practice SPILL", "#/practice"], ["Your Account", "#/account"]],
  membership: [["Today", "#/"], ["Applicants", "#/applicants"], ["Membership", "#/membership"], ["Directory", "#/directory"], ["Practice", "#/practice-send"], ["Mail", "#/reminders"], ["Operations", "#/ops"], ["Your Account", "#/account"]],
  response: [["Today", "#/"], ["Case Queue", "#/queue"], ["Replies & Exceptions", "#/triage"], ["Directory", "#/directory"], ["Practice", "#/practice-review"], ["Coverage", "#/coverage"], ["Mail", "#/reminders"], ["Website & Email", "#/content"], ["Operations", "#/ops"], ["Your Account", "#/account"]],
  operations: [["Today", "#/"], ["Leadership Applications", "#/advancement/review"], ["Directory", "#/directory"], ["Mail", "#/mail"], ["Operations", "#/ops"], ["Your Account", "#/account"]],
  technical: [["Today", "#/"], ["Directory", "#/directory"], ["Mail", "#/mail"], ["Website & Email", "#/content"], ["Operations", "#/ops"], ["Your Account", "#/account"]],
  director: [["Today", "#/"], ["Case Queue", "#/queue"], ["Replies & Exceptions", "#/triage"], ["Leadership Review", "#/leadership"], ["Applicants", "#/applicants"], ["Leadership Applications", "#/advancement/review"], ["Membership", "#/membership"], ["Directory", "#/directory"], ["Practice", "#/practice-review"], ["Coverage", "#/coverage"], ["Mail", "#/mail"], ["Website & Email", "#/content"], ["Operations", "#/ops"], ["Identity Mappings", "#/purge"], ["Your Account", "#/account"]],
};
ROWS.admin = ROWS.director;

let db, site;
const cookies = {};
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ADMIN;
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ADMIN, PASSWORD);
  for (const [k, email] of Object.entries(EMAILS)) cookies[k] = await sessionFor(email);
  const r = await api("auth.master", { user: ADMIN, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  cookies.admin = cookieValue(r.setCookies, "__Host-spill_staff");
  site = await serveSite(handle);
});
after(async () => {
  if (site) await site.close();
  await db.close();
  await closeAdmin();
  delete process.env.SPILL_MASTER_ADMINS;
});

const DIALOG = "dialog.welcome-dialog[open]";
/* Opens the portal on Today for `who` and waits for the pop-up. */
const visit = async (browser, who, { practiceOpen = false } = {}) => {
  const s = await signedInPage(browser, cookies[who]);
  if (practiceOpen) s.hooks.me = ({ fetch }) => rewritten(fetch, (j) => { j.practiceOpen = true; });
  await s.page.goto(`${site.origin}/portal/#/`);
  await s.page.waitForSelector(DIALOG, { timeout: 20000 });
  return s;
};
const rowsOf = (page) => page.$$eval(`${DIALOG} .welcome-row`, (els) => els.map((a) => [a.querySelector(".welcome-label").textContent.trim(), a.getAttribute("href")]));
const gone = async (page) => { await page.waitForSelector(DIALOG, { state: "detached", timeout: 10000 }); };

test("each role's pop-up: its greeting, its own line, and its rows in the portal's order (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    for (const who of ["supporter", "membership", "response", "operations", "technical", "director", "admin"]) {
      const { context, page, errors } = await visit(browser, who);
      const d = page.locator(DIALOG);
      assert.equal(await d.locator(".ann-hero h2").innerText(), "Welcome to Badger SPILL.", `${who}: the one headline`);
      assert.equal(await d.locator(".welcome-role").innerText(), LINES[who], `${who}: the role line`);
      assert.equal(await d.locator(".welcome-leadin").innerText(), "Here's what you can do — tap one to jump straight there.", `${who}: the lead-in`);
      assert.deepEqual(await rowsOf(page), ROWS[who], `${who}: the rows`);
      assert.deepEqual(errors, [], `${who}: no page errors`);
      await context.close();
    }
    // The supporter's own framing, in full.
    const { context, page } = await visit(browser, "supporter");
    const d = page.locator(DIALOG);
    assert.equal(await d.locator(".welcome-hi").innerText(), "HI, ALEX!", "the greeting leads with the first name, in the title case the design sets");
    assert.equal(await d.locator(".welcome-noshow span").innerText(), "Don't show this again", "the tick's words");
    assert.equal(await d.locator(".welcome-foot .btn-primary").innerText(), "Close", "the Close button");
    await context.close();
    // A supporter with a practice SPILL in progress gets its row, after the Directory.
    const p = await visit(browser, "practice", { practiceOpen: true });
    assert.deepEqual(await rowsOf(p.page), ROWS.practice, "the practice row, while a practice SPILL is open");
    await p.context.close();
  } finally { await browser.close(); }
});

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const who = (base) => (name === "webkit" ? base + "W" : base);

  test(`a row jumps straight there and closes the pop-up (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page } = await visit(browser, who("landing"));
      await page.locator(`${DIALOG} .welcome-row[href="#/directory"]`).click();
      await gone(page);
      assert.equal(await page.evaluate(() => location.hash), "#/directory", "the row landed on the Directory");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`closing without the tick shows it again on a later sign-in (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page } = await visit(browser, who("again"));
      await page.locator(`${DIALOG} .welcome-foot .btn-primary`).click();
      await gone(page);
      await page.reload();
      await page.waitForSelector(DIALOG, { timeout: 20000 });
      await context.close();
    } finally { await browser.close(); }
  });

  test(`ticking the box and closing ends it for good (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, log } = await visit(browser, who("dismiss"));
      await page.locator(`${DIALOG} .welcome-noshow input`).check();
      await page.locator(`${DIALOG} .welcome-foot .btn-primary`).click();
      await gone(page);
      for (let i = 0; i < 50 && !log.some((x) => x.action === "me.welcome.dismiss"); i++) await page.waitForTimeout(100);
      assert.ok(log.some((x) => x.action === "me.welcome.dismiss"), "the dismissal was sent to the server");
      let held = false;
      for (let i = 0; i < 50 && !held; i++) { held = (await api("me", {}, { cookie: cookies[who("dismiss")] })).welcomeDismissed === true; if (!held) await new Promise((r) => setTimeout(r, 100)); }
      assert.ok(held, "the server holds it");
      await page.reload();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(2500);
      assert.equal(await page.locator(DIALOG).count(), 0, "it does not show again");
      await context.close();
    } finally { await browser.close(); }
  });
}

test("the X closes it without dismissing it; Escape does the same (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const x = await visit(browser, "xclose");
    await x.page.locator(`${DIALOG} .ann-close`).click();
    await gone(x.page);
    await x.page.reload();
    await x.page.waitForSelector(DIALOG, { timeout: 20000 });
    await x.context.close();

    const e = await visit(browser, "escape");
    await e.page.keyboard.press("Escape");
    await gone(e.page);
    assert.equal((await api("me", {}, { cookie: cookies.escape })).welcomeDismissed, false, "Escape did not dismiss it");
    await e.context.close();
  } finally { await browser.close(); }
});

test("it waits for Today: another page first shows nothing, Today shows it (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { context, page } = await signedInPage(browser, cookies.todayOnly);
    await page.goto(`${site.origin}/portal/#/directory`);
    await page.waitForSelector("#main h1", { timeout: 20000 });
    await page.waitForTimeout(2500);
    assert.equal(await page.locator(DIALOG).count(), 0, "no pop-up over the Directory");
    await page.goto(`${site.origin}/portal/#/`);
    await page.waitForSelector(DIALOG, { timeout: 20000 });
    await context.close();
  } finally { await browser.close(); }
});

test("Your Account brings it back: the button opens it at once and clears the dismissal (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    assert.equal((await api("me.welcome.dismiss", {}, { cookie: cookies.account })).ok, true);
    assert.equal((await api("me", {}, { cookie: cookies.account })).welcomeDismissed, true, "dismissed before the visit");
    const { context, page } = await signedInPage(browser, cookies.account);
    await page.goto(`${site.origin}/portal/#/account`);
    await page.waitForSelector("#main h1", { timeout: 20000 });
    assert.equal(await page.locator("#main h1").textContent(), "Your Account", "the page's own name");
    const btn = page.getByRole("button", { name: "Show the welcome message again" });
    assert.equal(await btn.count(), 1, "the option is on the page");
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForSelector(DIALOG, { timeout: 20000 });
    assert.equal(await page.locator(`${DIALOG} .welcome-hi`).innerText(), "HI, HARPER!", "her own pop-up, for her own role");
    assert.equal(await page.locator(`${DIALOG} .welcome-role`).innerText(), LINES.supporter);
    await page.locator(`${DIALOG} .welcome-foot .btn-primary`).click();
    await gone(page);
    let restored = false;
    for (let i = 0; i < 50 && !restored; i++) { restored = (await api("me", {}, { cookie: cookies.account })).welcomeDismissed === false; if (!restored) await new Promise((r) => setTimeout(r, 100)); }
    assert.ok(restored, "the dismissal is cleared on the server");
    await page.goto(`${site.origin}/portal/#/`);
    await page.waitForSelector(DIALOG, { timeout: 20000 });
    await context.close();
  } finally { await browser.close(); }
});
