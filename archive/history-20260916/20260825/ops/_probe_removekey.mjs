import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(SITE + "/#/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await page.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
await page.locator('input[type="password"]').first().fill("local-demo-1");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(2500);
}
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach(d => { try { d.close(); } catch {} }));
await page.goto(SITE + "/#/admin/links", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
console.log(JSON.stringify(await page.evaluate(() => ({
  removeButtons: document.querySelectorAll("[data-lkdel]").length,
  outer: Array.from(document.querySelectorAll("[data-lkdel]")).slice(0,2).map(b => b.outerHTML),
  rects: Array.from(document.querySelectorAll("[data-lkdel]")).slice(0,2).map(b => {
    const s = b.querySelector("span"); const r = s && s.getBoundingClientRect();
    return { btnW: Math.round(b.getBoundingClientRect().width), btnH: Math.round(b.getBoundingClientRect().height),
             spanRects: s ? s.getClientRects().length : -1, spanW: r ? Math.round(r.width) : -1,
             spanDisp: s ? getComputedStyle(s).display : "", spanText: s ? s.textContent : "" };
  }),
  keyedSpans: document.querySelectorAll('[data-lkdel] span[data-edit="app:row:remove"]').length,
  firstText: (document.querySelector("[data-lkdel]") || {}).textContent,
  anyBareRemove: Array.from(document.querySelectorAll("#view span:not([data-edit])"))
    .filter(s => s.textContent.trim() === "Remove").length,
  totalVisibleStrings: document.querySelectorAll("#view *").length
})), null, 1));
await b.close();
