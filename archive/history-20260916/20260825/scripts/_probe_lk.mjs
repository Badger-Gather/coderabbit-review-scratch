/* The links usage count is now three keys inside the ADMIN-TEXT region, where the build strips the
   built-in and the backend serves it. A key that resolves to "" paints a blank marker beside every
   link row — the 75-blank-buttons failure again — so read the words off the live page. */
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
await page.goto(`${SITE}/#/admin/links`, { waitUntil: "domcontentloaded", timeout: 20000 });
await page.waitForTimeout(2600);
const r = await page.evaluate(() => {
  const els = [...document.querySelectorAll(".lk-used")];
  const texts = els.map((e) => (e.textContent || "").trim());
  return { n: els.length, blank: texts.filter((t) => !t).length, sample: [...new Set(texts)].slice(0, 5) };
});
console.log(`  .lk-used markers on the page: ${r.n}`);
console.log(`  painting nothing            : ${r.blank}`);
console.log(`  distinct values             : ${JSON.stringify(r.sample)}`);
await b.close();
process.exit(r.n > 0 && r.blank === 0 ? 0 : 1);
