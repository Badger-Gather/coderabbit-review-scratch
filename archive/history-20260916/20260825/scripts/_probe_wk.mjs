/* Proof, not inference: does ev:wk:when actually reword the weekly-meetings admin row?
   Sets the override the way EDIT_LAYER holds it, repaints the route, and reads the DOM back. */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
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
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach(d => { try { d.close(); } catch {} }));

/* Away and BACK. Re-issuing the same hash is not a navigation, so the first version of this
   probe read the same paint twice and reported "no change" about a key that works. */
const read = async () => {
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.waitForTimeout(900);
  await page.evaluate(() => { location.hash = "#/admin/eventweekly"; });
  await page.waitForTimeout(2500);
  return page.evaluate(() => [...document.querySelectorAll(".ev-trow .used")].map(e => e.textContent).slice(0, 3)); };

console.log("BEFORE:", JSON.stringify(await read()));
const ok = await page.evaluate(() => { try { const d = window.EDIT_LAYER && EDIT_LAYER.data(); if (!d) return "no EDIT_LAYER";
  d.text = d.text || {}; d.text["ev:wk:when"] = "every {day} · {from} until {to}"; return "set"; } catch (e) { return String(e.message); } });
console.log("override:", ok);
console.log("AFTER :", JSON.stringify(await read()));
await b.close();
