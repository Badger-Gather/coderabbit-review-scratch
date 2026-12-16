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
await page.goto(SITE + "/#/module/compliance", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
console.log(JSON.stringify(await page.evaluate(() => {
  const out = [];
  document.querySelectorAll("[data-edit]").forEach((e) => {
    if (e.children.length) return;
    if (String(e.textContent || "").replace(/[\s ]/g, "").length) return;
    if (!e.getClientRects().length) return;
    out.push({ tag: e.tagName.toLowerCase(), cls: String(e.className || ""),
               k: e.getAttribute("data-edit"), html: e.outerHTML.slice(0, 130) });
  });
  return out;
}), null, 1));
await b.close();
