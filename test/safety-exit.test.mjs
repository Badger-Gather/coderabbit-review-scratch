/* The Safety Exit: one button on every page (public and portal) that leaves at once for a calmer
 * place. Where it goes is a setting (Operations › Settings › Safety Exit destination); unset,
 * empty or unusable, it is Google. Proven here: the shared rule for a
 * usable destination; the setting's own rule, label and seeded default; the read-side fallback
 * (a value that reached the table past validation still falls back); the public bundle carrying
 * the destination in force; and, in a real browser, the button on public pages and in the
 * portal — fixed at the bottom right, clear of each surface's own controls, a real link with
 * JavaScript off, leaving on a press (even mid-SPILL, with no unsaved-changes prompt) and on
 * three Shift presses — the destination opens in a new tab and this tab is replaced by it, so
 * Back does not return, and nothing about the press is sent anywhere — and never on Escape,
 * which belongs to menus and dialogs. And, since the owner's direction of 28 November 2026, that
 * no pop-up can hold the button: while any modal pop-up is open — an announcement, the sign-in
 * pop-up, the break-support panel, an error pop-up, the portal's welcome pop-up, a portal
 * confirmation pop-up, a walkthrough, the editor's own dialog —
 * the button lives inside the topmost one (lib/on-top.js), where a press can land, and a press
 * still leaves at once; as pop-ups close it steps back down and out into the page. Fictional
 * accounts only; the destinations a press reaches are answered by a stub, never the real sites. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, sessionFor, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, dismissWelcome } from "./browser-site.mjs";
import { SAFETY_EXIT_DEFAULT, isSafetyExitDestination, safetyExitDestination } from "../site/shared/safety-exit.mjs";
import { setSetting, safetyExitUrl, settingWords } from "../netlify/lib/settings.mjs";

const KEY = "safety.exit_url";
const CUSTOM = "https://example.org/";
const AD = "priya.natarajan@example.org";   // an administrator: holds settings.intake
const TRAINEE = "jules.bennett@example.org";   // a trainee: the rig's API hooks ride on the session

test("a destination counts only as a complete https address, exactly as written", () => {
  assert.equal(SAFETY_EXIT_DEFAULT, "https://www.google.com/");
  assert.equal(isSafetyExitDestination("https://www.google.com/"), true);
  assert.equal(isSafetyExitDestination(CUSTOM), true);
  assert.equal(isSafetyExitDestination("https://example.org/some/page?x=1"), true);
  for (const bad of ["", "  ", null, undefined, 42, {}, "http://example.org/", "javascript:alert(1)",
    "//example.org/", "https://", "https://exa mple.org/", " https://example.org/", "https://example.org/ ",
    "https://example.org/\"onclick=\"x", "ftp://example.org/"])
    assert.equal(isSafetyExitDestination(bad), false, JSON.stringify(bad));
  assert.equal(safetyExitDestination(""), SAFETY_EXIT_DEFAULT);
  assert.equal(safetyExitDestination(null), SAFETY_EXIT_DEFAULT);
  assert.equal(safetyExitDestination("http://example.org/"), SAFETY_EXIT_DEFAULT);
  assert.equal(safetyExitDestination(CUSTOM), CUSTOM);
});

let db, site, handle;
before(async () => {
  db = await freshDatabase(); ({ handle } = await loadApp()); await seed();
  await setSettingRaw("intake.enabled", true);   // the write-in form is open, as in the widths tests
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the setting is labelled for Operations › Settings and seeded with the default", async () => {
  // The label lives in the copy registry since the editability fix (c682e6ad, 3 December 2026);
  // SETTING_RULES carries only the permission and the validation now, so the label is read
  // through settingWords, the resolver the Settings page itself uses.
  assert.equal(settingWords(null, KEY).label, "Safety Exit destination");
  const rows = (await sql(`SELECT value FROM settings WHERE key = $1`, [KEY]));
  assert.equal(rows.length, 1, "migrations 043/044 seed the row at the default");
  assert.equal(rows[0].value, SAFETY_EXIT_DEFAULT);
  const r = await api("ops.settings", {}, { cookie: await sessionFor(AD) });
  const row = (r.settings || []).find((x) => x.key === KEY);
  assert.ok(row, "listed by ops.settings");
  assert.equal(row.label, "Safety Exit destination");
  assert.equal(row.editable, true, "an administrator can change it");
});

test("a change saves through the settings action and is the destination in force, site-wide", async () => {
  const cookie = await sessionFor(AD);
  const before = (await sql(`SELECT version FROM settings WHERE key = $1`, [KEY]))[0].version;
  const saved = await api("ops.setting.save", { key: KEY, value: CUSTOM, version: before, reason: "safety exit test" }, { cookie });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(await safetyExitUrl(db.adapter), CUSTOM);
  const bundle = await (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
  assert.equal(bundle.safetyExit.url, CUSTOM, "the public bundle carries it, for public pages and the portal alike");
  await setSetting(db.adapter, KEY, "", { reason: "safety exit test" });   // clearing is allowed and unsets it
  assert.equal(await safetyExitUrl(db.adapter), SAFETY_EXIT_DEFAULT);
});

test("saving refuses a destination that is not a complete https address", async () => {
  for (const bad of ["http://example.org/", "javascript:alert(1)", "example.org", 42])
    await assert.rejects(() => setSetting(db.adapter, KEY, bad, { reason: "safety exit test" }), /invalid value/, JSON.stringify(bad));
});

test("a value that reached the table past validation still falls back when it is read", async () => {
  await setSettingRaw(KEY, "http://insecure.example/");
  assert.equal(await safetyExitUrl(db.adapter), SAFETY_EXIT_DEFAULT);
  const bundle = await (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
  assert.equal(bundle.safetyExit.url, SAFETY_EXIT_DEFAULT);
  await setSettingRaw(KEY, "not a url at all");
  assert.equal(await safetyExitUrl(db.adapter), SAFETY_EXIT_DEFAULT);
  await sql(`DELETE FROM settings WHERE key = $1`, [KEY]);
  assert.equal(await safetyExitUrl(db.adapter), SAFETY_EXIT_DEFAULT, "no row at all is the default too");
  await setSettingRaw(KEY, SAFETY_EXIT_DEFAULT);
});

/* ---- in a real browser ---- */

/* A page on the test site whose every step off it is answered by a stub page; `left` collects the
 * addresses it left for, in order. */
async function publicPage(browser, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, locale: "en-US", timezoneId: "America/Chicago" });
  const left = [];
  await context.route((u) => !u.href.startsWith(site.origin), (route) => {
    const req = route.request();
    if (req.isNavigationRequest()) { left.push(req.url()); route.fulfill({ status: 200, contentType: "text/html", body: "<title>elsewhere</title><p>elsewhere</p>" }); }
    else route.abort();   // a subresource (the CAPTCHA's script): not a step off the site, and never loaded
  });
  const page = await context.newPage();
  const errors = [], dialogs = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
  return { context, page, errors, dialogs, left };
}

/* Any announcement pop-up is closed by its own button here, so the keyboard tests below start
 * from the page itself. */
async function closeAnnouncements(page) {
  for (let i = 0; i < 6; i++) {
    const close = page.locator("dialog.ann-dialog[open] .ann-close");
    if (!(await close.count())) break;
    await close.first().click().catch(() => {});
    await page.waitForTimeout(150);
  }
}

const pill = (page) => page.locator(".safety-exit");
const rectsOverlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function pillFacts(page) {
  return pill(page).evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { position: cs.position, rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      href: el.getAttribute("href"), text: el.textContent.trim(), vw: innerWidth, vh: innerHeight };
  });
}

/* The pill on a page: fixed, at the bottom right, inside the window, and over nothing the page itself
 * offers to press (`controls` are selectors for that page's own controls the pill could cover). */
async function assertPill(page, controls, where) {
  const f = await pillFacts(page);
  assert.equal(f.position, "fixed", `${where}: fixed`);
  assert.equal(f.text, "Safety Exit", `${where}: the owner's words`);
  assert.ok(f.rect.x >= 0 && f.rect.x + f.rect.width <= f.vw + 1, `${where}: inside the window's width`);
  assert.ok(f.rect.y >= 0 && f.rect.y + f.rect.height <= f.vh, `${where}: inside the window`);
  assert.ok(f.rect.x + f.rect.width >= f.vw - 20, `${where}: at the right edge`);
  for (const sel of controls) {
    for (const el of await page.locator(sel).all()) {
      if (!(await el.isVisible())) continue;
      const box = await el.boundingBox();
      assert.ok(!rectsOverlap(f.rect, box), `${where}: does not cover ${sel}`);
    }
  }
  return f;
}

/* Where the pill lives while pop-ups are open: back in the page's body, or inside the topmost
 * modal dialog — the one place a press can land while that dialog makes the rest of the page
 * inert. */
async function pillHome(page) {
  return page.evaluate(() => {
    const el = document.querySelector(".safety-exit");
    const modals = [...document.querySelectorAll("dialog[open]")].filter((d) => { try { return d.matches(":modal"); } catch { return false; } });
    const top = modals[modals.length - 1] || null;
    return { top: top ? (top.className || top.id) : null, inTop: top ? top.contains(el) : false,
      inBody: el.parentElement === document.body };
  });
}

/* A signed-in context whose every step off the site is answered by a stub page, as publicPage
 * does for signed-out ones; `left` collects the addresses it left for, in order. */
async function stubLeaves(context, origin) {
  const left = [];
  await context.route((u) => !u.href.startsWith(origin), (route) => {
    const req = route.request();
    if (req.isNavigationRequest()) { left.push(req.url()); route.fulfill({ status: 200, contentType: "text/html", body: "<title>elsewhere</title><p>elsewhere</p>" }); }
    else route.abort();
  });
  // The one off-site subresource a page here may still complete against: the verification check's
  // script is answered by a stub that passes the check at once (the dummy token Cloudflare's test
  // key issues), the way the destinations above are stubbed — this rig never loads the real one.
  await context.route((u) => u.href.startsWith("https://challenges.cloudflare.com/turnstile/"), (route) => route.fulfill({
    contentType: "text/javascript",
    body: `window.turnstile = { _n: 0, _cb: {},
      render(el, opts) { const id = "stub-" + (++this._n); this._cb[id] = opts.callback;
        el.innerHTML = '<div style="width:300px;height:65px">Verification check (stubbed)</div>';
        setTimeout(() => opts.callback("XXXX.DUMMY.TOKEN.XXXX"), 10); return id; },
      reset(id) { const cb = this._cb[id]; if (cb) setTimeout(() => cb("XXXX.DUMMY.TOKEN.XXXX"), 10); },
      remove(id) { delete this._cb[id]; } };
    if (window.spillTurnstileReady) window.spillTurnstileReady();`,
  }));
  return left;
}

/* Press the pill and prove the whole exit: a new tab opens on the destination and this tab is
 * replaced by it, so Back does not return. */
async function pressAndLeave(page, context, left, dest) {
  const tabPromise = context.waitForEvent("page", { timeout: 10000 });
  await pill(page).click();
  const tab = await tabPromise;
  await tab.waitForURL(dest, { timeout: 10000 });
  await page.waitForURL(dest, { timeout: 10000 });
  assert.deepEqual([...left].sort(), [dest, dest], "the new tab and this tab both go straight to the destination");
}

for (const name of ["chromium", "webkit"]) {
  test(`the button is on the public pages, clear of their controls, at desktop and phone widths (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, errors } = await publicPage(browser);
      await page.goto(`${site.origin}/`);
      await page.waitForSelector("#spill-form");
      await closeAnnouncements(page);
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const f = await assertPill(page, [".nav-spill", ".login-icon", "#nav-menu-btn"], `home at ${width}`);
        assert.equal(f.href, SAFETY_EXIT_DEFAULT, "the default destination");
        assert.ok(f.rect.y + f.rect.height >= f.vh - 20, `home at ${width}: at the bottom edge (window is ${f.vh} tall, pill ends ${Math.round(f.rect.y + f.rect.height)})`);
      }
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${site.origin}/privacy/`);
      await page.waitForSelector(".safety-exit");
      await assertPill(page, [".nav-spill", ".login-icon"], "privacy");
      await page.goto(`${site.origin}/status/index.html`);   // the harness serves the file; the pretty address is Netlify's
      await page.waitForSelector(".safety-exit");
      await assertPill(page, [], "status");
      await page.goto(`${site.origin}/apply/index.html`);
      await page.waitForSelector(".safety-exit");
      await assertPill(page, [], "apply");
      assert.deepEqual(errors, [], "no script errors");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`a press leaves for the destination and Back does not return, even mid-SPILL (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, dialogs, left } = await publicPage(browser);
      await page.goto(`${site.origin}/`);
      await page.waitForSelector("#spill-message");
      await closeAnnouncements(page);
      const apiCalls = [];
      page.on("request", (r) => { if (r.url().startsWith(`${site.origin}/api/`)) apiCalls.push(r.url()); });
      await page.fill("#spill-email", "fictional.spiller@wisc.edu");
      await page.fill("#spill-message", "Fictional words, still being written when I have to leave.");
      await page.waitForTimeout(500);
      const apiBefore = apiCalls.length;
      const tabPromise = context.waitForEvent("page", { timeout: 10000 });
      await pill(page).click();
      const tab = await tabPromise;
      await tab.waitForURL(SAFETY_EXIT_DEFAULT, { timeout: 10000 });
      await page.waitForURL(SAFETY_EXIT_DEFAULT, { timeout: 10000 });
      assert.equal(context.pages().length, 2, "the press opens one new tab");
      assert.deepEqual([...left].sort(), [SAFETY_EXIT_DEFAULT, SAFETY_EXIT_DEFAULT],
        "both tabs go straight to the destination: the new one opens on it, this one is replaced by it");
      assert.equal(apiCalls.length, apiBefore, "the exit sends nothing anywhere: it is never tracked");
      assert.deepEqual(dialogs, [], "no unsaved-changes prompt, no prompt of any kind");
      await page.goBack();
      await page.waitForTimeout(400);
      assert.ok(!page.url().startsWith(site.origin), `Back does not return here (it is on ${page.url()})`);
      await context.close();
    } finally { await browser.close(); }
  });

  test(`Shift three times leaves; twice does not, and Escape never does (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, left } = await publicPage(browser);
      await page.goto(`${site.origin}/how-it-works/`);
      await page.waitForSelector(".safety-exit");
      await closeAnnouncements(page);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      assert.ok(page.url().startsWith(site.origin), "Escape closes menus and dialogs; it is never the exit");
      assert.deepEqual(left, []);
      await page.keyboard.press("Shift");
      await page.keyboard.press("Shift");
      await page.waitForTimeout(1300);
      assert.ok(page.url().startsWith(site.origin), "two presses are not the exit");
      assert.deepEqual(left, []);
      await page.keyboard.press("Shift");
      await page.keyboard.press("Shift");
      await page.keyboard.press("Shift");
      await page.waitForURL(SAFETY_EXIT_DEFAULT, { timeout: 10000 });
      assert.ok(left.includes(SAFETY_EXIT_DEFAULT) && left.every((u) => u === SAFETY_EXIT_DEFAULT),
        "this tab is replaced by the destination (whether a new tab opens too is the browser's pop-up call on a keyboard gesture)");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`an announcement pop-up cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, dialogs, left } = await publicPage(browser);
      await page.goto(`${site.origin}/`);
      await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "visible", timeout: 10000 });
      const home = await pillHome(page);
      assert.match(home.top, /ann-dialog/, "the announcement is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(page, context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(dialogs, [], "no prompt of any kind on the way out");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`the sign-in pop-up cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, dialogs, left } = await publicPage(browser);
      await page.goto(`${site.origin}/?signin=1`);
      await page.locator("#signin-pop").waitFor({ state: "visible", timeout: 10000 });
      const home = await pillHome(page);
      assert.match(home.top, /signin-pop/, "the sign-in pop-up is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(page, context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(dialogs, [], "no prompt of any kind on the way out");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`the break-support panel cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    await setSettingRaw("intake.break", true);   // SPILL is on a break: the homepage offers the panel instead of the form
    const browser = await playwright[name].launch();
    try {
      const { context, page, dialogs, left } = await publicPage(browser);
      await page.goto(`${site.origin}/`);
      await page.locator("#break-support").waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(1500);   // the announcement pass has had its moment before the panel opens
      await closeAnnouncements(page);
      await page.locator("#break-support").click();
      await page.locator("dialog#panel[open]").waitFor({ state: "visible", timeout: 10000 });
      const home = await pillHome(page);
      assert.equal(home.top, "panel", "the break-support panel is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(page, context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(dialogs, [], "no prompt of any kind on the way out");
      await context.close();
    } finally {
      await browser.close();
      await setSettingRaw("intake.break", false);
    }
  });

  test(`an error pop-up over a half-written SPILL cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";   // Cloudflare's test key stands in, as in error-popups-browser
      (await import("../netlify/lib/config.mjs")).resetConfig();
      const s = await signedInPage(browser, await sessionFor(TRAINEE));
      const { page } = s;
      const left = await stubLeaves(s.context, site.origin);
      const dialogs = [];
      page.on("dialog", (d) => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
      page.setDefaultTimeout(10000);
      await page.goto(`${site.origin}/`);
      await page.locator("#spill-message").waitFor({ state: "visible" });
      await closeAnnouncements(page);
      await page.fill("#spill-email", "fictional.writer@wisc.edu");
      await page.fill("#spill-message", "Fictional words, still being written when the send fails.");
      await page.waitForSelector('#captcha[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
      s.hooks["intake.submit"] = () => ({ json: { ok: false, code: "server.error" } });
      await page.locator("#spill-submit").click();
      await page.locator("dialog.error-dialog[open]").waitFor({ state: "visible", timeout: 10000 });
      const home = await pillHome(page);
      assert.match(home.top, /error-dialog/, "the error pop-up is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(page, s.context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(dialogs, [], "no unsaved-changes prompt, even with words still in the form");
      await s.context.close();
    } finally {
      await browser.close();
      process.env.TURNSTILE_SITE_KEY = "test-site-key";
      (await import("../netlify/lib/config.mjs")).resetConfig();
    }
  });

  test(`the portal's welcome pop-up cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(AD));
      const left = await stubLeaves(s.context, site.origin);
      await s.page.goto(`${site.origin}/portal/`);
      await s.page.locator("dialog.welcome-dialog[open]").waitFor({ state: "visible", timeout: 15000 });
      const home = await pillHome(s.page);
      assert.match(home.top, /welcome-dialog/, "the welcome pop-up is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(s.page, s.context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(s.errors, [], "no script errors");
      await s.context.close();
    } finally { await browser.close(); }
  });

  test(`a portal confirmation pop-up cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(AD));
      const left = await stubLeaves(s.context, site.origin);
      const { page } = s;
      page.setDefaultTimeout(12000);
      await page.goto(`${site.origin}/portal/#/ops/announcements?set=announcements`);
      await page.waitForSelector(".safety-exit");
      await dismissWelcome(page);
      await closeAnnouncements(page);
      const sec = page.locator('.ann-editor[data-setting="announcements"]');
      await sec.waitFor({ state: "visible", timeout: 15000 });
      await sec.locator(".ann-card").first().getByRole("button", { name: "Edit" }).click();
      await page.locator("dialog.ann-edit-dialog[open]").waitFor({ state: "visible", timeout: 10000 });
      let home = await pillHome(page);
      assert.match(home.top, /ann-edit-dialog/, "the editor pop-up is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await page.locator(".ann-edit-remove").click();
      await page.locator("dialog[open]:has(#confirm-title)").waitFor({ state: "visible", timeout: 10000 });
      home = await pillHome(page);
      assert.equal(home.inTop, true, "the button has moved inside the confirmation pop-up, where a press can land");
      const topIsConfirm = await page.evaluate(() => {
        const modals = [...document.querySelectorAll("dialog[open]")].filter((d) => { try { return d.matches(":modal"); } catch { return false; } });
        const top = modals[modals.length - 1];
        return !!top && !!top.querySelector("#confirm-title");
      });
      assert.equal(topIsConfirm, true, "the confirmation pop-up is the pop-up on top");
      await pressAndLeave(page, s.context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(s.errors, [], "no script errors");
      await s.context.close();
    } finally { await browser.close(); }
  });

  test(`a walkthrough cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(AD));
      const left = await stubLeaves(s.context, site.origin);
      const { page } = s;
      page.setDefaultTimeout(12000);
      await page.goto(`${site.origin}/portal/`);
      await page.waitForSelector(".safety-exit");
      await closeAnnouncements(page);
      await dismissWelcome(page);
      await page.locator(".tour-go").first().waitFor({ state: "visible", timeout: 15000 });
      await page.locator(".tour-go").first().click();
      await page.locator("dialog.coach[open]").waitFor({ state: "visible", timeout: 15000 });
      const home = await pillHome(page);
      assert.match(home.top, /coach/, "the walkthrough is the pop-up on top");
      assert.equal(home.inTop, true, "the button has moved inside it, where a press can land");
      await pressAndLeave(page, s.context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(s.errors, [], "no script errors");
      await s.context.close();
    } finally { await browser.close(); }
  });

  test(`the editor's own pop-up cannot hold the button (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const s = await signedInPage(browser, await sessionFor(AD));
      const left = await stubLeaves(s.context, site.origin);
      const { page } = s;
      const dialogs = [];
      page.on("dialog", (d) => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
      page.setDefaultTimeout(12000);
      await page.goto(`${site.origin}/portal/#/`);
      await page.waitForSelector("#main h1", { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await closeAnnouncements(page);
      await dismissWelcome(page);
      await page.click(".edit-fab");
      await page.click(".edit-fab-item.is-primary");
      await page.waitForSelector(".edit-bar");
      await page.waitForTimeout(400);
      await page.click("#main h1");
      await page.locator(".edit-dialog[open]").waitFor({ state: "visible", timeout: 10000 });
      const home = await pillHome(page);
      assert.match(home.top, /edit-dialog/, "the editor's pop-up is the pop-up on top");
      assert.equal(home.inTop, true, "the button moves inside even this pop-up, where the editor's own tools wait outside it");
      await pressAndLeave(page, s.context, left, SAFETY_EXIT_DEFAULT);
      assert.deepEqual(dialogs, [], "no unsaved-changes prompt on the way out");
      assert.deepEqual(s.errors, [], "no script errors");
      await s.context.close();
    } finally { await browser.close(); }
  });

  test(`the button steps into each pop-up as it opens and back out as it closes (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, left } = await publicPage(browser);
      await page.goto(`${site.origin}/privacy/`);
      await page.waitForSelector(".safety-exit");
      /* Two modal pop-ups the site has never met, opened the way every pop-up on the site is
       * opened: the guarantee is in the shared mechanism, not in any one pop-up. */
      await page.evaluate(() => {
        for (const id of ["se-exit-under", "se-exit-over"]) {
          const d = document.createElement("dialog");
          d.id = id;
          d.innerHTML = "<p>A pop-up the site has not met yet.</p><button autofocus>OK</button>";
          document.body.appendChild(d);
          d.showModal();
        }
      });
      let home = await pillHome(page);
      assert.equal(home.top, "se-exit-over", "the newest pop-up is on top");
      assert.equal(home.inTop, true, "and the button is inside it, not the one underneath");
      await page.evaluate(() => document.getElementById("se-exit-over").close());
      home = await pillHome(page);
      assert.equal(home.top, "se-exit-under", "when the top one closes, the one underneath is on top");
      assert.equal(home.inTop, true, "and the button steps down into it");
      await page.evaluate(() => document.getElementById("se-exit-under").close());
      home = await pillHome(page);
      assert.equal(home.inBody, true, "with every pop-up closed, the button is back in the page");
      await pressAndLeave(page, context, left, SAFETY_EXIT_DEFAULT);
      await context.close();
    } finally { await browser.close(); }
  });

  test(`a set destination is where the button points and goes, in the portal too (${name})`, { skip: skipUnless(name) }, async () => {
    await setSettingRaw(KEY, CUSTOM);
    const browser = await playwright[name].launch();
    try {
      const { context, page, left } = await publicPage(browser);
      await page.goto(`${site.origin}/`);
      await page.waitForSelector(".safety-exit");
      await page.waitForFunction(() => document.querySelector(".safety-exit").getAttribute("href") === "https://example.org/", null, { timeout: 10000 });
      const tabPromise = context.waitForEvent("page", { timeout: 10000 });
      await pill(page).click();
      const tab = await tabPromise;
      await tab.waitForURL(CUSTOM, { timeout: 10000 });
      await page.waitForURL(CUSTOM, { timeout: 10000 });
      assert.deepEqual([...left].sort(), [CUSTOM, CUSTOM], "the new tab and this tab both go to the set destination");
      await context.close();

      const portal = await signedInPage(browser, await sessionFor(AD));
      const portalLeft = [];
      await portal.context.route((u) => !u.href.startsWith(site.origin), (route) => {
        const req = route.request();
        if (req.isNavigationRequest()) { portalLeft.push(req.url()); route.fulfill({ status: 200, contentType: "text/html", body: "<title>elsewhere</title><p>elsewhere</p>" }); }
        else route.abort();
      });
      await portal.page.goto(`${site.origin}/portal/`);
      await portal.page.waitForSelector(".safety-exit");
      await portal.page.waitForFunction(() => !!document.querySelector(".portal-header .account-btn"), null, { timeout: 15000 });
      await portal.page.waitForFunction(() => document.querySelector(".safety-exit").getAttribute("href") === "https://example.org/", null, { timeout: 10000 });
      for (const width of [1280, 390]) {
        await portal.page.setViewportSize({ width, height: 844 });
        const f = await assertPill(portal.page, ["#tools .tool-btn", ".account-btn"], `portal at ${width}`);
        if (width <= 760) {
          const bar = await portal.page.locator(".portal-tabbar").boundingBox();
          if (bar) assert.ok(!rectsOverlap(f.rect, bar), `portal at ${width}: clear of the phone tab bar along the bottom`);
        } else {
          assert.ok(f.rect.y + f.rect.height >= f.vh - 20, `portal at ${width}: at the bottom edge (window is ${f.vh} tall, pill ends ${Math.round(f.rect.y + f.rect.height)})`);
        }
      }
      await portal.page.setViewportSize({ width: 1280, height: 900 });
      await portal.page.goto(`${site.origin}/portal/#/applicants`);
      await portal.page.waitForSelector("#subnav:not([hidden])", { timeout: 15000 });
      await portal.page.waitForLoadState("networkidle");   // the screen's own calls settle, so the exit is what is measured, not a screen still loading
      const f = await pillFacts(portal.page);
      for (const el of await portal.page.locator("#subnav a, #subnav button").all()) {
        if (!(await el.isVisible())) continue;
        assert.ok(!rectsOverlap(f.rect, await el.boundingBox()), "portal: clear of the section bar's controls too");
      }
      const portalTabPromise = portal.context.waitForEvent("page", { timeout: 10000 });
      await pill(portal.page).click();
      const portalTab = await portalTabPromise;
      await portalTab.waitForURL(CUSTOM, { timeout: 10000 });
      await portal.page.waitForURL(CUSTOM, { timeout: 10000 });
      assert.deepEqual([...portalLeft].sort(), [CUSTOM, CUSTOM], "in the portal too, the new tab and this tab both go to the destination");
      assert.deepEqual(portal.errors, [], "no script errors in the portal");
      await portal.context.close();
    } finally { await browser.close(); await setSettingRaw(KEY, SAFETY_EXIT_DEFAULT); }
  });

  test(`with JavaScript off the button is still a real link to the destination (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(`${site.origin}/`);
      const a = page.locator(".safety-exit");
      assert.equal(await a.count(), 1);
      assert.equal(await a.getAttribute("href"), SAFETY_EXIT_DEFAULT, "the shipped link is the default destination");
      assert.equal((await a.textContent()).trim(), "Safety Exit");
      await context.close();
    } finally { await browser.close(); }
  });
}
