import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const b = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await b.newPage();
await page.goto(SITE, { waitUntil: "domcontentloaded" });
await page.getByPlaceholder("you@wisc.edu").fill(process.env.BSI_DEMO_USER || "director@wisc.edu");
await page.locator('input[type="password"]').first().fill(process.env.BSI_DEMO_PASSWORD || "");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
const r = await page.evaluate(() => ({
  view: !!document.getElementById("view"),
  stillOnSignin: !!document.querySelector("#in-pass"),
  isSuper: (() => { try { return !!(window.BSI && BSI.host && BSI.host.isSuper && BSI.host.isSuper()); } catch (e) { return "threw"; } })(),
  who: (document.querySelector(".you-name") || {}).textContent || "(none)",
}));
console.log("  #view present      :", r.view);
console.log("  still on sign-in   :", r.stillOnSignin);
console.log("  isSuper()          :", r.isSuper);
console.log("  signed in as       :", JSON.stringify(r.who));
await b.close();
process.exit(r.view && !r.stillOnSignin ? 0 : 1);
