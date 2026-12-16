import { chromium } from "playwright";
const SITE = "http://127.0.0.1:8888";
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
await page.goto(SITE + "/#/admin/resources", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
// open the first folded resource row
await page.evaluate(() => { const d = document.querySelector("details.ct-edit[data-rsx]"); if (d) { d.open = true; d.dispatchEvent(new Event("toggle")); } });
await page.waitForTimeout(1200);
const out = await page.evaluate(() => {
  const rows = [];
  const row = document.querySelector("details.ct-edit[data-rsx][open]");
  if (!row) return { err: "no open row" };
  const body = row.querySelector(".ct-body");
  const chain = [];
  let n = row;
  while (n && n !== document.body) { const r = n.getBoundingClientRect();
    chain.push({ sel: n.tagName.toLowerCase() + (n.className ? "." + String(n.className).split(/\s+/).filter(Boolean).join(".") : ""), w: Math.round(r.width) }); n = n.parentElement; }
  body.querySelectorAll("input,textarea,select").forEach((el) => {
    const r = el.getBoundingClientRect();
    const lab = el.closest("label");
    const lr = lab ? lab.getBoundingClientRect() : null;
    const cs = getComputedStyle(el);
    rows.push({ f: el.getAttribute("data-f") || el.type, w: Math.round(r.width),
      label: lr ? Math.round(lr.width) : null, body: Math.round(body.getBoundingClientRect().width),
      cssW: cs.width, maxW: cs.maxWidth, disp: cs.display });
  });
  return { chain, rows, view: Math.round(document.getElementById("view").getBoundingClientRect().width),
           inner: window.innerWidth };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
