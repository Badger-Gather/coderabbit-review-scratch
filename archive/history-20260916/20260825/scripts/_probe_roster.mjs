/* What does adminRoster actually return to the pass? The driver reports "the roster sheet
   carries 8 values", which is far fewer than a seeded roster holds — so either the fetch is
   refused or it answers a shape the collector does not walk. */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(SITE, { waitUntil: "networkidle" });
await page.getByPlaceholder("you@wisc.edu").fill(process.env.BSI_DEMO_USER || "director@wisc.edu");
await page.locator('input[type="password"]').first().fill(process.env.BSI_DEMO_PASSWORD || "");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
const res = await page.evaluate(async () => {
  const r = await fetch("/api", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "adminRoster" }) });
  const j = await r.json();
  return { keys: Object.keys(j || {}), ok: j && j.ok, error: j && j.error,
           sample: JSON.stringify(j).slice(0, 400) };
});
console.log(JSON.stringify(res, null, 1));
await b.close();
