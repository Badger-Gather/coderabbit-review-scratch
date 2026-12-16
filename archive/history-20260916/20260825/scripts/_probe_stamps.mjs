/* Did tonight's stamps actually land, and does any of them paint NOTHING?
 *
 * The route walk cannot answer this: six of the keys render only inside the resource detail
 * DIALOG, and the training badges need a person's plan on screen. So this drives to the place
 * each one actually draws and asks the DOM two questions, not one:
 *   1. is there an element carrying data-edit="<key>"      (is there anything to click)
 *   2. does that element paint any text                    (is it a blank control)
 * Question 2 is the one that matters. `stamped-empty` reports as a WIN if you only ask the first.
 */
import { chromium } from "playwright";

const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const KEYS = {
  "#/resources": ["find:lbl:phone","find:lbl:who","find:lbl:hours","find:lbl:where","find:lbl:email","find:lbl:cost"],
  "#/module/training": ["app:trn:optional","app:trn:why-role","app:trn:why-area","app:trn:why-org","app:trn:why-added-2","app:trn:why-exempt-2","app:trn:finished","app:trn:none-past-due","app:train:ring-left"],
  "#/admin/trainingrecords": ["app:trn:why-role","app:trn:why-area","app:trn:why-org","app:trn:finished"],
  "#/admin/import": ["app:import:blank","app:tidy:blank"],
  "#/admin/signin": ["app:adminSignin:unknown-member"],
  "#/announcements": ["app:paintAnns:no-title"],
  "#/home": ["app:area:open","app:paint:untitled-card"],
};

const browser = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await browser.newPage();
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 120)); });

await page.goto(SITE, { waitUntil: "domcontentloaded" });
await page.getByPlaceholder("you@wisc.edu").fill(process.env.BSI_DEMO_USER || "director@wisc.edu");
await page.locator('input[type="password"]').first().fill(process.env.BSI_DEMO_PASSWORD || "");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
if (!(await page.evaluate(() => !!document.getElementById("view") && !document.querySelector("#in-pass")))) {
  console.log("probe: sign-in did not complete — DID NOT RUN"); await browser.close(); process.exit(1);
}

const seen = new Map();          // key -> {found, empty, where}
const note = (k, found, empty, where) => {
  const p = seen.get(k) || { found: false, empty: false, where: "" };
  if (found && !p.found) seen.set(k, { found: true, empty, where });
  else if (!p.found) seen.set(k, { found: false, empty: false, where: p.where || where });
};

for (const [route, keys] of Object.entries(KEYS)) {
  await page.goto(`${SITE}/${route}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));

  /* The resource detail panel is behind a click, which is exactly why the route walk never sees
     these six. Open the first card that has one, and read the dialog. */
  if (route === "#/resources") {
    const card = page.locator(".rs-card, .res-card, [data-rsopen], .rs-open").first();
    if (await card.count()) { try { await card.click({ timeout: 4000 }); await page.waitForTimeout(1200); } catch {} }
  }
  const got = await page.evaluate((ks) => ks.map((k) => {
    const el = document.querySelector('[data-edit="' + k.replace(/"/g, '\\"') + '"]');
    return { k, found: !!el, empty: el ? String(el.textContent || "").replace(/\s| /g, "").length === 0 : false };
  }), keys);
  for (const g of got) note(g.k, g.found, g.empty, route);
  const f = got.filter((g) => g.found).length;
  process.stdout.write(`  ${String(f).padStart(2)}/${String(keys.length).padStart(2)} found  ${route}\n`);
}

console.log("\nkey                                        stamp   paints");
let missing = 0, blank = 0;
for (const [k, v] of [...seen.entries()].sort()) {
  if (!v.found) missing++;
  if (v.found && v.empty) blank++;
  console.log(`  ${k.padEnd(40)} ${v.found ? "yes" : "NO "}     ${v.found ? (v.empty ? "NOTHING — blank control" : "text") : "-"}`);
}
console.log(`\n${seen.size} keys probed · ${missing} with nothing to click · ${blank} stamped and BLANK`);
if (errs.length) console.log(`console errors: ${errs.length}\n  ` + [...new Set(errs)].slice(0, 4).join("\n  "));
await browser.close();
process.exit(blank === 0 ? 0 : 1);
