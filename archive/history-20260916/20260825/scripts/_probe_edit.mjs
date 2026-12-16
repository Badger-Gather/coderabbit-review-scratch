/* Can a director actually arm edit mode, and does the notice really become editable?
   The whole notice-document reclassification rests on this being yes. Ask the page, not the code. */
import { chromium } from "playwright";
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const browser = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await browser.newPage();
const errs = []; page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 140)); });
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

const state = await page.evaluate(() => {
  const b = document.getElementById("btn-edit");
  return {
    button: !!b,
    hidden: b ? b.classList.contains("hide") : null,
    offsetParentNull: b ? b.offsetParent === null : null,
    editLayer: !!window.EDIT_LAYER,
    hasRescan: !!(window.EDIT_LAYER && window.EDIT_LAYER.rescan),
    hasEnter: !!(window.EDIT_LAYER && window.EDIT_LAYER.enter),
    cfgWorker: (window.CFG && window.CFG.workerUrl) || "(none)",
  };
});
console.log("on #/home, signed in as the seeded super admin:");
for (const [k, v] of Object.entries(state)) console.log(`  ${k.padEnd(20)} ${v}`);

await page.goto(`${SITE}/#/module/legal`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const before = await page.evaluate(() => ({
  contenteditable: document.querySelectorAll('[contenteditable="true"]').length,
  anotEdit: !!document.getElementById("anot-edit"),
  legalDocs: document.querySelectorAll(".legal-doc").length,
  btnHidden: (() => { const b = document.getElementById("btn-edit"); return b ? b.classList.contains("hide") : null; })(),
}));
console.log("\n#/module/legal BEFORE arming:", JSON.stringify(before));

const armed = await page.evaluate(() => {
  const b = document.getElementById("btn-edit");
  if (!b) return "no button";
  b.classList.remove("hide");            // the sweep must not do this; this probe may, to learn why
  b.click();
  return "clicked";
});
await page.waitForTimeout(2500);
const after = await page.evaluate(() => ({
  editing: (() => { try { return !!(window.EDIT_LAYER && EDIT_LAYER.editing && EDIT_LAYER.editing()); } catch (e) { return "threw"; } })(),
  contenteditable: document.querySelectorAll('[contenteditable="true"]').length,
  anotEdit: !!document.getElementById("anot-edit"),
  elUi: document.querySelectorAll(".el-ui").length,
}));
console.log(`#/module/legal AFTER  arming (${armed}):`, JSON.stringify(after));
if (errs.length) console.log("\nconsole errors:\n  " + [...new Set(errs)].slice(0, 6).join("\n  "));
await browser.close();
