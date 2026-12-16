/* The training badges draw on a PERSON'S plan, which no route in gates/routes.json shows on its
   own. Walk to a person and read whatever [data-edit^="app:trn:"] is on screen — the riskiest
   shape tonight is edb(k, edt(k, A(k))), where A() returns "" until the admin text lands, so the
   question is not "is it stamped" but "does it paint". */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const browser = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await browser.newPage();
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

const ROUTES = ["#/admin/people","#/admin/person/blairholl@wisc.edu","#/admin/trainingrecords","#/module/training","#/person/robinalva@wisc.edu","#/admin/training"];
const all = new Map();
for (const r of ROUTES) {
  await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2200);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
  const got = await page.evaluate(() => [...document.querySelectorAll('[data-edit^="app:trn:"],[data-edit^="app:train:"],[data-edit^="find:lbl:"]')]
    .map((e) => ({ k: e.getAttribute("data-edit"), t: String(e.textContent || "").trim() })));
  for (const g of got) if (!all.has(g.k)) all.set(g.k, { t: g.t, r });
  process.stdout.write(`  ${String(got.length).padStart(3)} stamped on screen  ${r}\n`);
}
console.log("");
let blank = 0;
for (const [k, v] of [...all.entries()].sort()) {
  const empty = v.t.replace(/\s| /g, "").length === 0;
  if (empty) blank++;
  console.log(`  ${k.padEnd(30)} ${empty ? "PAINTS NOTHING" : JSON.stringify(v.t.slice(0, 34))}   (${v.r})`);
}
console.log(`\n${all.size} distinct stamps seen live · ${blank} painting nothing`);
await browser.close();
process.exit(blank === 0 ? 0 : 1);
