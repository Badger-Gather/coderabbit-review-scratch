/* The embed page in a browser: the form alone on a transparent page, a submission made inside
 * another site's frame landing as an ordinary case, the confirmation carrying the embed-only
 * line there and not on the homepage, the height messages reaching the host page, and the
 * Get Involved section offering the code — closed until opened. Chromium only; skipped where
 * Playwright has no browser installed. Fictional text only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sql } from "./helpers.mjs";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let db, site, host;
const WORDS = "A fictional SPILL sent from another site's page, for the embed test.";
const LINE = "Visit badgerspill.org to see more of SPILL, including how it works and campus resources.";

before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  // Cloudflare's test key stands in through the site key (as in error-popups-browser):
  // testing mode stays off, so the form is live rather than on its break.
  process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await host?.close(); await site?.close(); await db?.close(); await closeAdmin(); });

/* A page on another origin (another port) carrying the frame and the offered script, built the
 * way Get Involved offers them, plus a recorder so the test can see the messages themselves. */
async function hostPage() {
  const origin = site.origin;
  const html = `<!doctype html><meta charset="utf-8"><title>Host page</title><body style="background:#ffffff">
<iframe src="${origin}/embed" title="Submit a SPILL" style="width:100%;max-width:640px;height:710px;border:0" loading="lazy"></iframe>
<script>
window.addEventListener("message", function (e) { if (e.data && e.data.type === "spill:resize") window.__lastResize = e.data; });
window.addEventListener("message", function (e) {
  if (e.origin !== "${origin}") return;
  var f = document.querySelector('iframe[src="${origin}/embed"]');
  if (!f || e.source !== f.contentWindow) return;
  if (!e.data || e.data.type !== "spill:resize") return;
  var hgt = Number(e.data.height);
  if (!isFinite(hgt)) return;
  f.style.height = Math.min(2400, Math.max(420, Math.ceil(hgt))) + "px";
});
</script></body>`;
  host = http.createServer((req, res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(html); });
  await new Promise((r) => host.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${host.address().port}/`;
}

test("the embed page: the form alone, on no background, with no cookie set or needed", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(site.origin + "/embed/");
    await page.locator("#spill-message").waitFor({ state: "visible" });
    for (const sel of [".site-header", ".site-nav", ".site-footer", ".home-hero", "#crisis", ".safety-exit", "#learn", "#signin-pop"]) {
      assert.equal(await page.locator(sel).count(), 0, `the embed page has no ${sel}`);
    }
    const crisis = page.locator(".immediate-support a");
    assert.equal(await crisis.getAttribute("href"), "/resources/", "the immediate-support link points at the Campus Resources page - the crisis band it names on the homepage is not on this page");
    assert.equal(await crisis.getAttribute("target"), "_top", "and opens it in the full window, not inside the frame");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(bg, "rgba(0, 0, 0, 0)", "the page's background is transparent — the host page shows around the card");
    assert.deepEqual(await context.cookies(), [], "the embed page works with no cookie at all");
  } finally { await browser.close(); }
});

test("a framed submission is an ordinary submission, and its confirmation carries the line", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(await hostPage());
    const frame = page.frameLocator("iframe");
    await frame.locator("#spill-message").waitFor({ state: "visible" });
    // The height messages arrive and the offered script sizes the frame to the form.
    await page.waitForFunction(() => window.__lastResize && window.__lastResize.type === "spill:resize", null, { timeout: 10000 });
    const seen = await page.evaluate(() => window.__lastResize);
    assert.ok(seen.height >= 420 && seen.height <= 2400, `a sane height was reported (${seen.height})`);
    assert.deepEqual(Object.keys(seen).sort(), ["height", "type"], "the message carries a height and nothing else");
    const sized = await page.evaluate(() => document.querySelector("iframe").style.height);
    assert.match(sized, /^\d+px$/, "the offered script set the frame's height");

    await frame.locator("#spill-email").fill("fictional.embed@wisc.edu");
    await frame.locator("#spill-message").fill(WORDS);
    await frame.locator('#captcha[data-captcha-passed="true"]').waitFor({ state: "attached", timeout: 30000 });
    await frame.locator("#spill-submit").click();
    await frame.locator("#success").waitFor({ state: "visible" });
    const confirmation = await frame.locator("#success").innerText();
    assert.match(confirmation, /[A-Z0-9]{4}-[A-Z0-9]{4}|reference/i, "the confirmation shows its reference");
    assert.ok(confirmation.includes(LINE), "the embed confirmation ends with the invitation to SPILL's own site");
    assert.ok(!confirmation.includes(WORDS), "the confirmation never echoes what was written");
    const rows = await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE status = 'awaiting_screening'`);
    assert.ok(rows[0].n >= 1, "the framed submission is a case awaiting screening, like any other");
  } finally { await browser.close(); }
});

test("the homepage confirmation does not carry the embed line", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(site.origin + "/");
    await page.locator("#spill-message").waitFor({ state: "visible" });
    // An announcement pop-up, when the seed carries one, is dismissed first (the pattern in
    // error-popups-browser) — the embed page never shows one, which is part of what it is.
    for (let n = 0; n < 10; n++) {
      const opened = await page.locator("dialog.ann-dialog[open]").first()
        .waitFor({ state: "visible", timeout: n === 0 ? 10000 : 2000 }).then(() => true, () => false);
      if (!opened) break;
      for (const d of await page.$$("dialog[open]:not(.error-dialog)")) await d.press("Escape").catch(() => {});
      await page.locator("dialog.ann-dialog[open]").first().waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
    }
    const homeCrisis = page.locator(".immediate-support a");
    assert.equal(await homeCrisis.getAttribute("href"), "#crisis-heading", "on the homepage the immediate-support link still jumps to the crisis band");
    assert.equal(await homeCrisis.getAttribute("target"), null, "and opens in the same window, as before");
    await page.locator("#spill-email").fill("fictional.home@wisc.edu");
    await page.locator("#spill-message").fill(WORDS);
    await page.waitForSelector('#captcha[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await page.locator("#spill-submit").click();
    await page.locator("#success").waitFor({ state: "visible" });
    const confirmation = await page.locator("#success").innerText();
    assert.ok(!confirmation.includes(LINE), "the line belongs to the embed page only");
  } finally { await browser.close(); }
});

test("Get Involved offers the code in a pop-up, nothing folded away", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "America/Chicago" });
    await context.grantPermissions(["clipboard-write", "clipboard-read"], { origin: site.origin });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(site.origin + "/get-involved/");
    const toggle = page.locator(".embed-share-toggle");
    await toggle.waitFor({ state: "visible" });
    assert.equal(await page.locator("dialog.embed-dialog").count(), 0, "no pop-up stands on the page until the button is pressed");
    assert.equal(await page.locator(".embed-code").count(), 0, "the code itself is not on the page");
    await toggle.click();
    const dialog = page.locator("dialog.embed-dialog[open]");
    await dialog.waitFor({ state: "visible" });
    // The pop-up is a container in the dialog dress, not a see-through layer.
    const dialogBg = await dialog.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.notEqual(dialogBg, "rgba(0, 0, 0, 0)", "the pop-up's contents sit inside a container");
    const boxes = page.locator(".embed-dialog .embed-code code");
    assert.equal(await boxes.count(), 3, "three code boxes: the full code, the smaller code, the button");
    // The default box is the whole embed code as one block: the frame, then the sizing script.
    const full = await boxes.nth(0).evaluate((el) => el.textContent);
    assert.ok(full.includes(`<iframe src="${site.origin}/embed"`), "the full code carries the frame");
    assert.ok(full.includes("height:710px"), "the frame code carries the fixed height for sites that add no script");
    assert.ok(full.includes("spill:resize"), "and the sizing script is in the same block");
    assert.ok(full.indexOf("<iframe") < full.indexOf("<script"), "the frame comes first, the script after it");
    // Nothing in the pop-up folds: no details element anywhere, and the smaller code stands in full.
    assert.equal(await page.locator(".embed-dialog details").count(), 0, "nothing in the pop-up folds away");
    const plain = await boxes.nth(1).evaluate((el) => el.textContent);
    assert.ok(plain.includes(`<iframe src="${site.origin}/embed"`), "the smaller code is the frame");
    assert.ok(!plain.includes("<script"), "and nothing else - no script");
    assert.ok((await boxes.nth(2).innerText()).includes(`<a href="${site.origin}">Submit a SPILL</a>`), "the button box is the plain link");
    // The default copy button puts the whole block on the clipboard, byte for byte.
    await page.locator(".embed-dialog .embed-copy-row .btn").first().click();
    await page.locator(".embed-dialog .embed-copied").first().waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), full, "the copy button copied the full code exactly");
    // The smaller code's copy button is in reach at once — no fold to open first — and copies the plain frame alone.
    await page.locator(".embed-small .embed-copy-row .btn").click();
    await page.locator(".embed-small .embed-copied").waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), plain, "the smaller code's copy button copied it exactly");
    // The example button sits centred at the pop-up's foot.
    assert.equal(await page.locator(".embed-example").evaluate((el) => getComputedStyle(el).textAlign), "center", "the example button sits centred");
    // Escape closes the pop-up, and it leaves the page behind it as it was.
    await page.keyboard.press("Escape");
    await page.locator("dialog.embed-dialog").waitFor({ state: "detached" });
  } finally { await browser.close(); }
});
