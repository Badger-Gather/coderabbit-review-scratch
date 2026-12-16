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
await page.goto(SITE + "/#/admin/training", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);                     // long: let every async load land
const cdp = await page.context().newCDPSession(page);
await cdp.send("Runtime.enable");
for (const id of ["trn-add", "trn-assign", "trn-plan"]) {
  const { result } = await cdp.send("Runtime.evaluate", { expression: `document.getElementById(${JSON.stringify(id)})` });
  if (!result.objectId) { console.log(id, "— NOT ON THE PAGE"); continue; }
  const own = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId, depth: 0 });
  const deep = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId, depth: 3 });
  console.log(id, "— own listeners:", (own.listeners||[]).map(l=>l.type).join(",") || "NONE",
              "| incl. descendants:", (deep.listeners||[]).map(l=>l.type).join(",") || "NONE");
}
// and what ancestors carry, in case of delegation
console.log(JSON.stringify(await page.evaluate(() => {
  const el = document.getElementById("trn-add");
  if (!el) return "no button";
  const anc = []; let n = el;
  while (n && n !== document.body) { anc.push(n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (n.className ? "." + String(n.className).split(/\s+/)[0] : "")); n = n.parentElement; }
  return { attrs: [...el.attributes].map(a => a.name), ancestors: anc };
})));
await b.close();
