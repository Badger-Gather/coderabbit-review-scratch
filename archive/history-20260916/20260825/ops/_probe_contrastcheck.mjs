import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8890";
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
await page.goto(SITE + "/#/area/business", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(() => {
  const h = Array.from(document.querySelectorAll("h1")).find(x => /Business Development/.test(x.textContent));
  if (!h) return { err: "no h1" };
  const chain = []; let n = h;
  while (n && n !== document.documentElement) {
    const cs = getComputedStyle(n);
    chain.push({ sel: n.tagName.toLowerCase() + (n.className ? "." + String(n.className).split(/\s+/).filter(Boolean).slice(0,3).join(".") : ""),
                 bg: cs.backgroundColor, bgImg: cs.backgroundImage.slice(0, 60), color: cs.color, op: cs.opacity });
    n = n.parentElement;
  }
  const head = h.closest(".dp-head");
  const scrim = head && head.querySelector(".dp-scrim");
  const img = head && head.querySelector("img.dp-hero-img");
  const r = (n) => { const b = n.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
  return { text: h.textContent.trim().slice(0,40), chain: chain.slice(0, 3),
    scrim: scrim ? { ...r(scrim), bg: getComputedStyle(scrim).backgroundImage.slice(0,70) } : "NONE",
    heroImg: img ? { ...r(img), src: (img.currentSrc||img.src||"").slice(-40), complete: img.complete, natural: img.naturalWidth } : "NONE",
    headBox: head ? r(head) : "NONE" };
})), null, 1);
await page.screenshot({ path: "/private/tmp/claude-501/-Users-nicholassinn/4f8daa4b-bfd9-40b2-bff6-82de91454c48/scratchpad/area-business.png", clip: { x: 0, y: 60, width: 1280, height: 420 } });
await b.close();
