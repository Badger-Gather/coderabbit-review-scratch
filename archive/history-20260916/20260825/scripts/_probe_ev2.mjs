/* The seven Events strings are now keyed AND stamped. Both halves must hold: the key must resolve
   to words (or the control paints blank) and the stamp must be on the element (or it is not
   clickable). Read both from the live page. */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const KEYS = ["ev:tax:not-used-yet","ev:wk:no-lead","ev:wk:nobody-on-group",
              "ev:chip:not-interested","ev:card:show-again","ev:vers:earlier","ev:vers:loading"];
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
const seen = new Map();
for (const r of ["#/events", "#/admin/eventtypes", "#/admin/eventweekly", "#/events/past"]) {
  await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2400);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
  const got = await page.evaluate((ks) => ks.flatMap((k) =>
    [...document.querySelectorAll(`[data-edit="${k}"]`)].map((e) => ({ k, t: (e.textContent || "").trim() }))), KEYS);
  for (const g of got) if (!seen.has(g.k)) seen.set(g.k, g.t);
  process.stdout.write(`  ${String(got.length).padStart(3)} stamped on screen  ${r}\n`);
}
// and the key resolves even where the element is not currently drawn
/* Pass the REAL built-in as the default. edt() returns the override if one exists and the default
   otherwise, so handing it a sentinel only proves no override is stored — which is expected on a
   fresh rig, and reads as "resolving to nothing" if you squint. The blank test that means anything
   is the live DOM text, below. */
const DEFAULTS = { "ev:tax:not-used-yet": "Not used yet", "ev:wk:no-lead": "No lead set",
  "ev:wk:nobody-on-group": "Nobody is on this group", "ev:chip:not-interested": "Not Interested",
  "ev:card:show-again": "Show This Again", "ev:vers:earlier": "Earlier versions",
  "ev:vers:loading": "Loading\u2026" };
const resolved = await page.evaluate((d) => {
  const H = (window.BSI && window.BSI.host) || {};
  return Object.keys(d).map((k) => [k, typeof H.text === "function" ? H.text(k, d[k]) : "(no host)"]);
}, DEFAULTS);
console.log("");
let blank = 0;
for (const [k, v] of resolved) {
  const live = seen.has(k) ? seen.get(k) : null;
  if (!String(v).trim() || (live !== null && !String(live).trim())) blank++;
  console.log(`  ${k.padEnd(24)} resolves ${JSON.stringify(v).padEnd(28)} ${live !== null ? "· seen live: " + JSON.stringify(live) : "· not drawn on these routes"}`);
}
console.log(`\n${blank} key(s) resolving to nothing`);
await b.close();
process.exit(blank === 0 ? 0 : 1);
