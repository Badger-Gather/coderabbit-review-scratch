/* The two markup-valued keys are split into stamped spans. Three things must hold, and the third
   is the one that would ship broken: each span carries its key, each paints its own words, and the
   TWO CONTACT SPANS ARE STILL TWO — a split that collapses them changes the layout. */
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
const KEYS = ["app:contactWho:span-class-contact-person-ask","area:contact:none-assigned","app:rowHTML:span-class-muted-pinned-at"];
const seen = new Map(); let pairs = 0, cards = 0;
for (const r of ["#/area/business","#/area/engagement","#/module/people","#/admin/links","#/module/report"]) {
  await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2400);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
  const got = await page.evaluate((ks) => {
    const out = { hits: [], pairs: 0, cards: 0 };
    ks.forEach((k) => document.querySelectorAll(`[data-edit="${k}"]`).forEach((e) =>
      out.hits.push({ k, t: (e.textContent || "").trim() })));
    /* the unassigned contact card must still draw a person span AND a role span */
    document.querySelectorAll(".contact-person").forEach((p) => {
      out.cards++;
      const sib = p.nextElementSibling;
      if (sib && sib.classList.contains("contact-role")) out.pairs++;
    });
    return out;
  }, KEYS);
  for (const g of got.hits) if (!seen.has(g.k)) seen.set(g.k, g.t);
  pairs += got.pairs; cards += got.cards;
  process.stdout.write(`  ${String(got.hits.length).padStart(3)} stamped · ${got.cards} contact card(s)  ${r}\n`);
}
console.log("");
let blank = 0;
for (const k of KEYS) {
  const v = seen.has(k) ? seen.get(k) : null;
  if (v !== null && !v) blank++;
  console.log(`  ${k.padEnd(46)} ${v === null ? "not drawn on these routes" : JSON.stringify(v)}`);
}
console.log(`\n  contact-person spans seen: ${cards} · still followed by a contact-role span: ${pairs}`);
console.log(`  ${blank} stamped span(s) painting nothing`);
await b.close();
process.exit(blank === 0 && pairs === cards ? 0 : 1);
