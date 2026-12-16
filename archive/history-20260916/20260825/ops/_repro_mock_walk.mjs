/* THE MOCK HALF, proved in a browser on the folded preview — the environment every browser gate
   in this repo renders, so a change to the Mock is proved here or it is not proved at all.
   Signs in, puts the Canva Skills Guide on this member's list, writes the same progress keys the
   guide writes, and reads the row and the nav badge the member actually looks at. */
import { chromium } from "playwright";
import path from "node:path";
import url from "node:url";
import fs from "node:fs";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const FILE = "file://" + path.join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html");
const ITEMS = (JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/skills-guide.json"), "utf8")).items || []).map((i) => i.id);
const KEY = "bsi_mock_v5", USER = "director@wisc.edu";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); };

console.log(`\nThe Mock half, in a browser — ${ITEMS.length} skills\n` + "=".repeat(62));
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
await page.goto(FILE, { waitUntil: "load" });
await page.waitForTimeout(2200);
await page.fill("#in-user", USER);
await page.fill("#in-pass", "654321");
await page.evaluate(() => document.querySelector("#f-signin").requestSubmit());
await page.waitForFunction(() => location.hash !== "#/signin", { timeout: 60000 });
await page.waitForTimeout(1200);

/* put it on this member's list, the way adminAssignTraining does */
await page.evaluate(([KEY, USER]) => {
  const s = JSON.parse(localStorage.getItem(KEY));
  s.plan = s.plan || {}; const e = s.plan["skills-guide"] || {};
  e.add = (e.add || []).filter((x) => x !== USER); e.add.push(USER);
  s.plan["skills-guide"] = e;
  localStorage.setItem(KEY, JSON.stringify(s));
}, [KEY, USER]);

const readRows = async () => {
  await page.evaluate(() => { const t = document.getElementById("tour-ov"); if (t) t.remove(); location.hash = "#/module/training"; });
  await page.waitForTimeout(1400);
  return page.evaluate(() => ({
    rows: [...document.querySelectorAll("[data-req]")].map((e) => e.getAttribute("data-req") + ":" + ((e.className.match(/row-(\w+)/) || [])[1] || "?")),
    badge: (document.querySelector('a[href="#/module/training"] .count-badge, nav .count-badge, [class*=count-badge]') || {}).textContent || null,
  }));
};
await page.reload({ waitUntil: "load" }); await page.waitForTimeout(2000);
const before = await readRows();
console.log("  before:", before.rows.join(" · "), "| nav badge:", JSON.stringify(before.badge));
check("the Canva Skills Guide is on this member's list and NOT done",
      before.rows.includes("skills-guide:todo") || before.rows.includes("skills-guide:overdue"), before.rows.join(" · "));

/* WALK IT — the same keys the guide writes */
await page.evaluate(([KEY, USER, items]) => {
  const s = JSON.parse(localStorage.getItem(KEY));
  const n = new Date(), y = String(n.getMonth() + 1 >= 7 ? n.getFullYear() : n.getFullYear() - 1);
  s.progress = s.progress || {}; s.progress[y] = s.progress[y] || {}; s.progress[y][USER] = s.progress[y][USER] || {};
  items.forEach((it) => { s.progress[y][USER]["skills-guide:" + it] = true; });
  localStorage.setItem(KEY, JSON.stringify(s));
}, [KEY, USER, ITEMS]);
await page.reload({ waitUntil: "load" }); await page.waitForTimeout(2000);
const dbg = await page.evaluate(([KEY, USER]) => {
  const s = JSON.parse(localStorage.getItem(KEY));
  const n = new Date(), y = String(n.getMonth() + 1 >= 7 ? n.getFullYear() : n.getFullYear() - 1);
  const bag = ((s.progress || {})[y] || {})[USER] || {};
  return { year: y, sg: Object.keys(bag).filter((k) => k.startsWith("skills-guide:")).length,
           plan: JSON.stringify(s.plan || {}).slice(0, 160),
           inline: !!(window.__INLINE_DATA__ && window.__INLINE_DATA__["modules/skills-guide.json"]) };
}, [KEY, USER]);
console.log("  store after walk:", JSON.stringify(dbg));
/* NOT visiting the module page first — the Training list must answer on its own, from a page
   that has never loaded the gated module's file. That is the case that was failing. */
const after = await readRows();
console.log("  after: ", after.rows.join(" · "), "| nav badge:", JSON.stringify(after.badge));
check("MOCK — the Canva Skills Guide row reads done once every skill is walked",
      after.rows.includes("skills-guide:done"), after.rows.join(" · "));
check("MOCK — brand did NOT come along for free (the vacuous-walk trap)",
      !after.rows.includes("brand:done"), after.rows.join(" · "));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await page.screenshot({ path: path.join(ROOT, "shot-training-after.png") });
await browser.close();
console.log(`\n${pass} passed, ${fail} failed\n`);
