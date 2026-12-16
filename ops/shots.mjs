/* Screenshots for the Policy Index, against the local rig (seed data) — v2. */
import { chromium } from "playwright";
import fs from "node:fs";
import vm from "node:vm";

const SITE = "http://127.0.0.1:8888";
const OUT = "/tmp/shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", String(e).slice(0, 200)));

await page.goto(SITE, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
const emailBox = page.locator('input[type="email"], input[name="email"], #in-email, input[autocomplete="username"]').first();
await emailBox.fill("director@wisc.edu");
await page.keyboard.press("Enter");
await page.waitForTimeout(1200);
const pwBox = page.locator('input[type="password"]').first();
if (await pwBox.count()) { await pwBox.fill("local-demo-1"); await page.keyboard.press("Enter"); }
await page.waitForTimeout(2500);

/* dismiss whatever the demo account puts in the way: the must-change password
   prompt ("Not Now") and any notice ("I agree" / "Accept"). */
for (let i = 0; i < 4; i++) {
  const notNow = page.getByRole("button", { name: "Not Now" }).first();
  if (await notNow.count()) { await notNow.click().catch(() => {}); await page.waitForTimeout(900); continue; }
  const agree = page.getByRole("button", { name: /^(I agree|Agree|Accept)$/ }).first();
  if (await agree.count()) { await agree.click().catch(() => {}); await page.waitForTimeout(900); continue; }
  break;
}

await page.goto(SITE + "/#/module/policies", { waitUntil: "networkidle" });
await page.waitForSelector(".pol-area", { timeout: 15000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/policy-index-browse-2026-11-14.png` });
console.log("browse shot done");

await page.fill("#pol-q", "food");
await page.waitForTimeout(1300);
await page.screenshot({ path: `${OUT}/policy-index-search-2026-11-14.png` });
console.log("search shot done");

const id = await page.evaluate(async () => {
  const r = await fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "policyList", q: "" }) }).then((x) => x.json());
  const e = r.entries.find((x) => x.citation === "Board Policy XVII");
  return e && e.id;
});
await page.goto(SITE + "/#/module/policies/" + id, { waitUntil: "networkidle" });
await page.waitForSelector(".pol-bar", { timeout: 15000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/policy-index-detail-2026-11-14.png` });
console.log("detail shot done");

/* bulk preview: download, edit one row on disk, upload, screenshot the plan */
await page.goto(SITE + "/#/module/policies", { waitUntil: "networkidle" });
await page.waitForSelector("#pol-download", { timeout: 15000 });
const dlPromise = page.waitForEvent("download", { timeout: 30000 });
await page.click("#pol-download");
const dl = await dlPromise;
await dl.saveAs("/tmp/shots/register.xlsx");
console.log("downloaded register");

const appSrc = fs.readFileSync("repo/assets/js/app.js", "utf8");
const block = appSrc.slice(appSrc.indexOf("/* ===== events workbook — start ===== */"), appSrc.indexOf("/* ===== events workbook — end ===== */"));
const wb = new vm.Script(`(function () {\n${block}\nreturn { build: evWorkbookBuild, read: evWorkbookRead }; })`).runInThisContext()();
const rows = await wb.read(new Uint8Array(fs.readFileSync("/tmp/shots/register.xlsx")));
const H = rows[0], oi = H.indexOf("owner"), ti = H.indexOf("title");
let changed = 0;
for (let i = 1; i < rows.length && changed < 2; i++) {
  if (rows[i][ti]) { rows[i][oi] = "Executive Board (edited)"; changed++; }
}
const bytes = wb.build(H, rows.slice(1), {}, { textCols: H });
fs.writeFileSync("/tmp/shots/register-edited.xlsx", Buffer.from(bytes));
console.log("edited rows:", changed);

await page.setInputFiles("#pol-file", "/tmp/shots/register-edited.xlsx");
await page.waitForSelector(".pol-plan", { timeout: 20000 });
await page.waitForTimeout(700);
await page.locator(".pol-plan").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/policy-index-bulk-preview-2026-11-14.png` });
console.log("bulk preview shot done");

/* v2 shots (design fix, 14 November 2026): the colour-coded browse page, and
   Board Policy I — the policy whose sections and clauses the first seed had
   flattened — rendered at the page's full width, whole page. */
if (process.env.POL2) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(SITE + "/?pol2=1#/module/policies", { waitUntil: "networkidle" });
  await page.waitForSelector(".pol-area", { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/policy-index-browse2-2026-11-14.png` });
  console.log("browse2 shot done");
  const id1 = await page.evaluate(async () => {
    const r = await fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "policyList", q: "" }) }).then((x) => x.json());
    const e = r.entries.find((x) => x.citation === "Board Policy I");
    return e && e.id;
  });
  await page.goto(SITE + "/?pol2=1#/module/policies/" + id1, { waitUntil: "networkidle" });
  await page.waitForSelector(".pol-body-card", { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/policy-index-detail2-2026-11-14.png`, fullPage: true });
  console.log("detail2 shot done");
}

await browser.close();
console.log("ALL SHOTS DONE");
