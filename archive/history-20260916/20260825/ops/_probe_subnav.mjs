import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8890";
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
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
for (const r of ["#/home", "#/area/wellness", "#/module/compliance"]) {
  await page.goto(SITE + "/" + r, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2800);
  console.log(r, JSON.stringify(await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll(".sub-link"));
    return { total: links.length,
             stamped: links.filter(a => a.hasAttribute("data-edit")).length,
             sample: links.slice(0, 3).map(a => ({ t: a.textContent.trim().slice(0,24), k: a.getAttribute("data-edit") })),
             emptyKeys: links.filter(a => a.hasAttribute("data-edit") && !a.getAttribute("data-edit")).length,
             blank: links.filter(a => !a.textContent.trim()).length };
  })));
}
await b.close();
