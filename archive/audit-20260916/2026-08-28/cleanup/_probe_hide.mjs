/* _probe_hide.mjs — asked: can a super admin hide the registry entry the Links head points
 * at, so the head's fallback can be driven rather than mutated into existence?
 * ANSWER: NO, and for a reason that has nothing to do with this pass. The Links editor's
 * Save is refused on the shipped registry — `spill-email-src` (added 24 Aug by 861b3a4) is
 * `mailto:confidentialbounce@gmail.com`, and both halves of adminSaveLinks require every
 * entry's address to start with https://, so the whole save is rejected with
 * "Row 75 needs an id, a label, and an address starting with https://."
 * Recorded as a finding in REPORT.md; NOT fixed here — outside this pass's three
 * workstreams. This file is the evidence, kept untracked with the rest of docs/audit/.
 */
import { chromium } from "playwright";
import { existsSync } from "fs";
import { dirname, resolve, join } from "path";
import { fileURLToPath } from "url";
const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(HERE, "..", "..", "..", "..");
const PREVIEW = join(PKG, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const CHROMIUM = process.env.BSI_CHROMIUM || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch({ executablePath: CHROMIUM }).catch(() => chromium.launch());
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
const page = await ctx.newPage();
page.on("dialog", (d) => d.dismiss().catch(() => {}));
await page.goto("file://" + PREVIEW, { timeout: 60000 });
await page.evaluate(() => { location.hash = "#/signin"; });
await page.waitForSelector("#in-user", { timeout: 15000 });
await page.fill("#in-user", "director@wisc.edu");
await page.fill("#in-pass", "654321");
await page.click("#btn-signin");
await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 });
await page.waitForTimeout(600);
if (await page.$("#spot-ov:not(.hide)")) { await page.click("#spot-skip").catch(() => {}); await page.waitForTimeout(500); }
await page.evaluate(() => { location.hash = "#/module/links"; });
await page.waitForSelector(".lk-hint", { timeout: 15000 });
const before = await page.evaluate(() => ({
  tiles: document.querySelectorAll('[data-block="link:links"]').length,
  anchors: document.querySelectorAll(".lk-hint a[href]").length,
}));
console.log("before", before);
await page.click("#lk-edit");
await page.waitForSelector('[data-lhide="links-directory"]', { timeout: 10000 });
await page.evaluate(() => document.querySelector('[data-lhide="links-directory"]').click());
await page.click("#lk-ed-save");
await page.waitForTimeout(2000);
const after = await page.evaluate(() => ({
  tiles: document.querySelectorAll('[data-block="link:links"]').length,
  anchors: document.querySelectorAll(".lk-hint a[href]").length,
  dlgOpen: !!document.querySelector("#lk-ed-dlg[open]"),
  msg: (document.querySelector("#lk-ed-msg") || {}).textContent || "",
}));
console.log("after", after);
await browser.close();
