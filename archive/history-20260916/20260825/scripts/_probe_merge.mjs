/* The merged keys must still PAINT. A rename that blanks a button reports as a win: the element
   is stamped, the count goes down, and a director sees an empty control. Check the words. */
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
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
const ROUTES = ["#/admin/links", "#/announcements", "#/admin/announce", "#/admin/contacts", "#/area/engagement", "#/module/people", "#/admin/eventweekly"];
const seen = new Map();
for (const r of ROUTES) {
  await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2200);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-edit="app:row:remove"],[data-edit="app:paint:remove"],[data-edit="app:area:ask"],[data-edit="app:area:open"]')]
    .map((e) => ({ k: e.getAttribute("data-edit"), t: String(e.textContent || "").trim() })));
  for (const g of got) {
    const p = seen.get(g.k) || { n: 0, blank: 0, text: "" };
    p.n++; if (!g.t) p.blank++; else p.text = g.t;
    seen.set(g.k, p);
  }
  process.stdout.write(`  ${String(got.length).padStart(3)} merged stamps  ${r}\n`);
}
console.log("");
let blank = 0;
for (const [k, v] of [...seen.entries()].sort()) {
  blank += v.blank;
  console.log(`  ${k.padEnd(22)} ${String(v.n).padStart(3)} on screen · ${v.blank} blank · ${JSON.stringify(v.text)}`);
}
console.log(`\n${blank} merged stamp(s) painting nothing`);
await b.close();
process.exit(blank === 0 ? 0 : 1);
