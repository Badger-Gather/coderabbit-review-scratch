/* The Events page's toasts now go through a key. A key that resolves to "" is a toast with no
   words — the same failure that nearly shipped 75 blank Remove buttons — so read the words back,
   do not trust the fact that a key exists. */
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
await page.goto(`${SITE}/#/events`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const r = await page.evaluate(() => {
  const H = (window.BSI && window.BSI.host) || {};
  const out = { hasText: typeof H.text === "function", hasFmt: typeof H.fmt === "function", vals: {} };
  if (out.hasText) {
    for (const [k, d] of [["ev:toast:not-found", "Event Not Found."],
                          ["ev:toast:saved", "Saved."],
                          ["ev:toast:link-copied", "Link copied."]]) out.vals[k] = H.text(k, d);
  }
  if (out.hasFmt) out.tpl = H.fmt("ev:toast:type-added", "“{name}” added.", { name: "Craft Night" });
  return out;
});
console.log("  host.text present:", r.hasText, " host.fmt present:", r.hasFmt);
let blank = 0;
for (const [k, v] of Object.entries(r.vals)) {
  if (!String(v).trim()) blank++;
  console.log(`  ${k.padEnd(26)} -> ${JSON.stringify(v)}`);
}
console.log("  template ->", JSON.stringify(r.tpl));
console.log(`\n${blank} keyed toast(s) resolving to nothing`);
await b.close();
process.exit(blank === 0 && r.hasText && r.hasFmt ? 0 : 1);
