/* scratch: where does the competencies quiz actually paint? */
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
for (const h of ["#/module/competencies", "#/module/competencies/basic-listening-techniques"]) {
  await page.evaluate((x) => { location.hash = "about:blank-x"; location.hash = x; }, h);
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({
    h1: (document.querySelector("#view h1") || {}).innerText || "",
    qz: document.querySelectorAll(".qz-q").length,
    steps: document.querySelectorAll("[data-step], .step").length,
    links: [...document.querySelectorAll("#view a[href^='#/module/competencies']")].map((a) => a.getAttribute("href")).slice(0, 12),
    text: (document.getElementById("view").innerText || "").slice(0, 240).replace(/\s+/g, " "),
  }));
  console.log(h, JSON.stringify(r, null, 1));
}
await browser.close();
