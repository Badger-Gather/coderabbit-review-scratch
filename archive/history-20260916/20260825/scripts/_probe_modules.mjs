/* Are the five modules' strings ALREADY reachable, or does the pool just not see them?
   shell.js renders nav labels with d.edit(el, "chrome:nav:" + key) — a stamp applied at render
   time, which no grep over source can see. Ask the live DOM instead. */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const b = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await b.newPage();
await page.goto(SITE, { waitUntil: "domcontentloaded" });
await page.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
await page.locator('input[type="password"]').first().fill(process.env.BSI_DEMO_PASSWORD || "");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
await page.goto(`${SITE}/#/home`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const r = await page.evaluate(() => {
  const out = { nav: [], chrome: [] };
  document.querySelectorAll(".site-nav-link .lbl").forEach((e) => out.nav.push({
    text: e.textContent.trim(), key: e.getAttribute("data-edit") || e.getAttribute("data-cms") || null }));
  document.querySelectorAll("[data-edit^='chrome:']").forEach((e) => out.chrome.push(e.getAttribute("data-edit")));
  return out;
});
console.log("  shell.js nav labels, as they render:");
for (const n of r.nav) console.log(`     ${JSON.stringify(n.text).padEnd(14)} key=${n.key || "NONE — unreachable"}`);
console.log(`\n  distinct chrome:* keys stamped on the page: ${new Set(r.chrome).size}`);
const unstamped = r.nav.filter((n) => !n.key).length;
console.log(`  nav labels with no key: ${unstamped}`);
await b.close();
