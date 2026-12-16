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
for (const r of ["#/area/wellness", "#/area/business"]) {
  await page.goto(SITE + "/" + r, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2200);
  console.log(r, JSON.stringify(await page.evaluate(() => {
    const sel = ".dp-rrr-t,.dp-rrr-d,.dp-rrr-go,.dp-res-t,.dp-res-act,.dp-mrow-d,.dp-mgroup-t,.dp-sech-more";
    const els = Array.from(document.querySelectorAll(sel));
    return { total: els.length,
             stamped: els.filter(e => e.hasAttribute("data-edit")).length,
             blank: els.filter(e => e.hasAttribute("data-edit") && !e.textContent.trim()).length,
             sample: els.slice(0, 5).map(e => ({ c: e.className, t: e.textContent.trim().slice(0,26), k: e.getAttribute("data-edit") })) };
  })));
}
// and it must still WORK: focus it and check it is revealed, then that it targets #view
await page.goto(SITE + "/#/home", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
await page.evaluate(() => { document.body.focus(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
console.log("DOM order of first focusables:", JSON.stringify(await page.evaluate(() => {
  const sel = 'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])';
  return Array.from(document.querySelectorAll(sel)).slice(0, 5).map(e => ({
    tag: e.tagName.toLowerCase(), cls: String(e.className || "").slice(0, 22),
    ti: e.getAttribute("tabindex"), txt: (e.textContent || "").trim().slice(0, 18) }));
})));
await page.keyboard.press("Tab");
console.log("after one Tab:", JSON.stringify(await page.evaluate(() => {
  const a = document.activeElement;
  const r = a && a.getBoundingClientRect();
  return { focused: a ? a.className : null, visibleLeft: r ? Math.round(r.left) : null, targetExists: !!document.getElementById("view") };
})));
await b.close();
