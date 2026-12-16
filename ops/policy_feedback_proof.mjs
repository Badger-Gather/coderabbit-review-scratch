/* policy_feedback_proof.mjs — RIG PROOF for the Policy Index progress-feedback
 * build (branch policy-progress-feedback-2026-11-15).
 *
 * Drives the real Policies page as the seeded super admin and, for every
 * server-waiting action the build touched, proves three states by gating the
 * /api route per action (delay = running state is observable; abort = the
 * failure path):
 *   running  — control disabled, label states the work, status line speaks;
 *   done     — the outcome line is still there AFTER the repaint the action
 *              itself triggers (durability is the point of the build);
 *   failure  — the outcome line states the failure, the control re-enables.
 *
 * Run:  SITE=http://127.0.0.1:8888 SHOTS=/tmp/polfeed-shots node ops/policy_feedback_proof.mjs
 * The register must already hold the seed (ops/policy_seed.mjs). Fictional
 * demo data only, on the local rig. */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import vm from "node:vm";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const SHOTS = process.env.SHOTS || "/tmp/polfeed-shots";
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  ", name); }
  else { fail++; console.log("  FAIL", name, extra); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function section(name, fn) {
  console.log(">> " + name);
  try { await fn(); }
  catch (e) {
    let dump = "";
    try {
      dump = await page.evaluate(() => location.hash + " :: " + (document.body.textContent || "").replace(/\s+/g, " ").slice(0, 180));
    } catch { /* page gone */ }
    check(name + " — section completed", false, String(e.message || e).split("\n")[0].slice(0, 140) + " || " + dump);
  }
}

/* ---------- API sign-in (also clears the notice, as the probe does) ---------- */
let cookie = "";
async function call(action, body = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const sc = res.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  return res.json();
}
const login = await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
if (!login.ok) { console.error("rig sign-in failed"); process.exit(1); }
const ns = await call("noticeState", {});
if (ns.outstanding) await call("acceptNotice", {});

/* ---------- the shipped workbook block, lifted as policy_seed.mjs lifts it ---------- */
const appSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf8");
const block = appSrc.slice(appSrc.indexOf("/* ===== events workbook — start ===== */"),
                           appSrc.indexOf("/* ===== events workbook — end ===== */"));
const wb = new vm.Script(`(function () {\n${block}\nreturn { build: evWorkbookBuild, read: evWorkbookRead }; })`).runInThisContext()();
const VALS = {
  scope: ["own", "external"],
  status: ["Draft", "Active", "Under review", "Retired"],
  category: ["Governance & the Organisation", "Money: GSSF, Budgets & Purchasing",
    "People: Hiring, Hours & Payroll", "Peer Support, Safety & Mandatory Reporting",
    "Events, Space & the SAC", "Brand, Media & Postering", "Privacy & Records",
    "Accessibility", "Conduct & Conflict of Interest"],
  applies_to: ["All members", "Staff (paid)", "Directors", "Board", "Participants"],
};
async function buildBook(mutate, outName) {
  const exp = await call("policyExport", {});
  if (!exp.ok) throw new Error("policyExport failed");
  const ix = (n) => exp.cols.indexOf(n);
  const rows = exp.rows.map((r) => r.slice());
  mutate(rows, ix);
  const bytes = wb.build(exp.cols, rows, VALS, { textCols: exp.cols, dataTab: "Policies" });
  const p = path.join("/tmp", outName);
  fs.writeFileSync(p, Buffer.from(bytes));
  return p;
}
/* Book 1: two owner changes → a plan of exactly 2 updates. */
const book1 = await buildBook((rows, ix) => {
  const act = rows.filter((r) => r[ix("status")] === "Active");
  act[0][ix("owner")] = "Proof Owner One";
  act[1][ix("owner")] = "Proof Owner Two";
}, "polfeed-book1.xlsx");

/* ---------- browser ---------- */
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));

/* Per-action gates on /api: { delay: ms } holds the request, { abort: true } kills it. */
const gates = {};
await page.route("**/api", async (route) => {
  let action = null;
  try { action = JSON.parse(route.request().postData() || "{}").action; } catch { /* not json */ }
  const g = action && gates[action];
  if (g && g.abort) { await route.abort(); return; }
  if (g && g.delay) await sleep(g.delay);
  await route.continue();
});
const txt = async (sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? el.textContent : null;
}, sel);
const prop = async (sel, p) => page.evaluate(([s, pr]) => {
  const el = document.querySelector(s);
  return el ? el[pr] : null;
}, [sel, p]);
/* The demo account still holds its starting password, so a "Create a New
   Password" dialog can open over the app after sign-in and cover every
   control until it is put off; its appearance is intermittent, so every
   click first puts it off if it is there, and a covered click retries once
   before falling back to dispatching the element's own click. */
async function dismissPwDlg(waitMs = 2500) {
  const later = page.locator("#pw-dlg-later");
  try {
    await later.waitFor({ state: "visible", timeout: waitMs });
    await later.click({ timeout: 5000 });
    await sleep(400);
    return true;
  } catch { return false; }
}
async function click(sel) {
  await dismissPwDlg();
  try { await page.click(sel, { timeout: 12000 }); return; } catch { /* covered or slow */ }
  await dismissPwDlg(4000);
  try { await page.click(sel, { timeout: 12000 }); return; } catch { /* fall through */ }
  await page.evaluate((s) => { const el = document.querySelector(s); if (el) el.click(); }, sel);
}
async function clickLoc(loc) {
  await dismissPwDlg();
  try { await loc.click({ timeout: 12000 }); return; } catch { /* covered or slow */ }
  await dismissPwDlg(4000);
  try { await loc.click({ timeout: 12000 }); return; } catch { /* fall through */ }
  await loc.evaluate((el) => el.click());
}

/* UI sign-in, the bundle gate's recipe. */
await page.goto(`${SITE}/#/signin`, { waitUntil: "networkidle" });
await page.waitForSelector("#f-signin", { timeout: 20000 });
await page.waitForFunction(() => document.getElementById("f-signin")?.getAttribute("data-mode") === "email", null, { timeout: 20000 });
await page.fill("#in-user", "director@wisc.edu");
await page.click("#btn-signin");
await page.waitForFunction(() => document.getElementById("f-signin")?.getAttribute("data-mode") === "password", null, { timeout: 20000 });
await page.fill("#in-pass", "local-demo-1");
await page.click("#btn-signin");
await page.waitForFunction(() => !document.getElementById("f-signin"), null, { timeout: 30000 });
await dismissPwDlg(8000);
check("signed in as the seeded super admin", true);

await page.goto(`${SITE}/#/module/policies`, { waitUntil: "networkidle" });
await page.waitForSelector("#pol-download", { timeout: 30000 });
await page.waitForSelector("#pol-sync-run", { timeout: 30000 });
check("Policies page paints the Index tools", true);

/* ---------- 1 · Download spreadsheet: running, done, failure ---------- */
await section("1 download", async () => {
  let dlFile = null;
  page.once("download", (d) => { dlFile = d; });
  gates.policyExport = { delay: 4000 };
  await click("#pol-download");
  let sawBusy = null;
  for (let i = 0; i < 10 && !sawBusy; i++) {
    await sleep(400);
    const st = await page.evaluate(() => {
      const b = document.getElementById("pol-download");
      return b ? { disabled: b.disabled, text: b.textContent } : null;
    });
    if (st && st.disabled) sawBusy = st;
  }
  check("download: button disabled while preparing", !!sawBusy, JSON.stringify(sawBusy));
  check("download: button reads Preparing…", sawBusy && sawBusy.text === "Preparing…", sawBusy && sawBusy.text);
  await page.waitForFunction(() => !document.getElementById("pol-download").disabled, null, { timeout: 30000 });
  check("download: the workbook arrives", !!dlFile, dlFile ? await dlFile.suggestedFilename() : "no event");
  check("download: button restored after", (await txt("#pol-download")) === "Download spreadsheet", await txt("#pol-download"));
  delete gates.policyExport;

  gates.policyExport = { abort: true };
  await click("#pol-download");
  await page.waitForFunction(() => (document.getElementById("pol-status")?.textContent || "").length > 0, null, { timeout: 15000 });
  check("download failure: the status line states it", ((await txt("#pol-status")) || "").length > 0, await txt("#pol-status"));
  check("download failure: button re-enabled", (await prop("#pol-download", "disabled")) === false);
  delete gates.policyExport;
});

/* ---------- 2 · Upload preview: the wait is stated ---------- */
await section("2 upload preview", async () => {
  gates.policyBulkPreview = { delay: 3000 };
  await page.setInputFiles("#pol-file", book1);
  await page.waitForFunction(() => (document.getElementById("pol-plan")?.textContent || "").includes("Reading the spreadsheet"), null, { timeout: 15000 });
  check("upload: plan box states the wait (Reading the spreadsheet…)", true);
  await page.waitForSelector("#pol-apply", { timeout: 30000 });
  delete gates.policyBulkPreview;
  const planText = await txt("#pol-plan");
  check("upload: preview lands with 2 to change", /2 to change/.test(planText || ""), (planText || "").slice(0, 120));
  check("upload: Apply is enabled", (await prop("#pol-apply", "disabled")) === false);
});

/* ---------- 3 · Apply: running (screenshot), done (screenshot) ---------- */
await section("3 apply", async () => {
  gates.policyBulkApply = { delay: 3500 };
  await click("#pol-apply");
  await sleep(700);
  check("apply: button disabled while running", (await prop("#pol-apply", "disabled")) === true);
  check("apply: button reads Applying…", (await txt("#pol-apply")) === "Applying…", await txt("#pol-apply"));
  check("apply: status line says Sending all 2 changes…", (await txt("#pol-apply-status")) === "Sending all 2 changes…", await txt("#pol-apply-status"));
  await page.locator("#pol-plan").screenshot({ path: path.join(SHOTS, "policy-progress-apply-running-2026-11-15.png") });
  check("apply: running screenshot taken", true);
  await page.waitForFunction(() => (document.getElementById("pol-status")?.textContent || "") === "Applied: 0 added, 2 changed.", null, { timeout: 30000 });
  delete gates.policyBulkApply;
  check("apply done: outcome line survives the tools repaint", (await txt("#pol-status")) === "Applied: 0 added, 2 changed.", await txt("#pol-status"));
  /* polSetStatus paints the line at once; the repaint lands a beat later —
     wait for the repainted card (fresh, empty plan box) before judging it. */
  await page.waitForFunction(() => ((document.getElementById("pol-plan")?.textContent || "").trim() === ""), null, { timeout: 20000 });
  check("apply done: the plan is consumed", ((await txt("#pol-plan")) || "").trim() === "");
  check("apply done: outcome line still standing after the repaint", (await txt("#pol-status")) === "Applied: 0 added, 2 changed.", await txt("#pol-status"));
  const card = await page.locator(".pol-tools").boundingBox();
  await page.screenshot({ path: path.join(SHOTS, "policy-progress-apply-done-2026-11-15.png"),
    clip: { x: card.x, y: card.y, width: card.width, height: Math.min(260, card.height) } });
  check("apply: completed screenshot taken", true);
});

/* ---------- 4 · Apply: forced failure ---------- */
await section("4 apply failure", async () => {
  const book2 = await buildBook((rows, ix) => {
    const act = rows.filter((r) => r[ix("status")] === "Active");
    act[2][ix("keywords")] = (act[2][ix("keywords")] || "") + ", proofword";
  }, "polfeed-book2.xlsx");
  await page.setInputFiles("#pol-file", book2);
  await page.waitForSelector("#pol-apply", { timeout: 30000 });
  gates.policyBulkApply = { abort: true };
  await click("#pol-apply");
  await page.waitForFunction(() => (document.getElementById("pol-apply-status")?.textContent || "").length > 0, null, { timeout: 15000 });
  const failText = await txt("#pol-apply-status");
  check("apply failure: status line states the failure", (failText || "").length > 0, failText);
  check("apply failure: button re-enabled", (await prop("#pol-apply", "disabled")) === false);
  check("apply failure: button label restored", (await txt("#pol-apply")) === "Apply these changes", await txt("#pol-apply"));
  await page.locator("#pol-plan").screenshot({ path: path.join(SHOTS, "policy-progress-apply-failed-2026-11-15.png") });
  delete gates.policyBulkApply;
  await click("#pol-plan-cancel");
  check("apply failure: plan cancelled away", ((await txt("#pol-plan")) || "").trim() === "");
});

/* ---------- 5 · Sync now with no address: failure is stated ---------- */
await section("5 sync failure", async () => {
  gates.policySyncRun = { delay: 2500 };
  await click("#pol-sync-run");
  await sleep(600);
  check("sync: button disabled while running", (await prop("#pol-sync-run", "disabled")) === true);
  check("sync: status reads Syncing…", (await txt("#pol-sync-status")) === "Syncing…", await txt("#pol-sync-status"));
  await page.waitForFunction(() => (document.getElementById("pol-sync-status")?.textContent || "").includes("not set up"), null, { timeout: 30000 });
  delete gates.policySyncRun;
  check("sync failure: the reason is stated", ((await txt("#pol-sync-status")) || "").includes("not set up"), await txt("#pol-sync-status"));
  check("sync failure: button re-enabled", (await prop("#pol-sync-run", "disabled")) === false);
});

/* ---------- 6 · Save sync settings: Saved. survives its own repaint ---------- */
await section("6 save sync settings", async () => {
  await page.fill("#pol-sync-url", "http://127.0.0.1:9/stub");
  gates.policySyncSettings = { delay: 2000 };
  await click("#pol-sync-save");
  await sleep(500);
  check("save settings: status reads Saving…", (await txt("#pol-sync-status")) === "Saving…", await txt("#pol-sync-status"));
  await page.waitForFunction(() => (document.getElementById("pol-sync-status")?.textContent || "") === "Saved.", null, { timeout: 30000 });
  delete gates.policySyncSettings;
  check("save settings: Saved. is rendered by the repaint, not wiped", (await txt("#pol-sync-status")) === "Saved.");
});

/* ---------- 7 · Sync now against the dead address: outcome survives polLoadTools ---------- */
await section("7 sync run", async () => {
  await click("#pol-sync-run");
  await page.waitForFunction(() => /still waiting|Nothing waiting/.test(document.getElementById("pol-sync-status")?.textContent || ""), null, { timeout: 60000 });
  const syncOutcome = await txt("#pol-sync-status");
  check("sync done: outcome line survives the tools repaint", /^\d+ synced, \d+ still waiting\.|^Nothing waiting to sync\./.test(syncOutcome || ""), syncOutcome);
  const el = await page.locator("#pol-sync-mount").boundingBox();
  await page.screenshot({ path: path.join(SHOTS, "policy-progress-sync-done-2026-11-15.png"),
    clip: { x: el.x, y: el.y, width: el.width, height: Math.min(230, el.height) } });
  check("sync: completed screenshot taken", true);
});

/* ---------- 8 · Edit form save: running, done, failure ---------- */
await section("8 edit form", async () => {
  await clickLoc(page.locator("[data-pol-edit]").first());
  await page.waitForSelector("#pol-form", { timeout: 15000 });
  await page.fill("#pol-e-notes", "proof note");
  gates.policySave = { delay: 2500 };
  await click("#pol-form-save");
  await sleep(600);
  check("form: save button disabled while saving", (await prop("#pol-form-save", "disabled")) === true);
  check("form: save button reads Saving…", (await txt("#pol-form-save")) === "Saving…", await txt("#pol-form-save"));
  check("form: status line reads Saving…", (await txt("#pol-form-status")) === "Saving…", await txt("#pol-form-status"));
  await page.waitForFunction(() => (document.getElementById("pol-status")?.textContent || "") === "Saved.", null, { timeout: 30000 });
  delete gates.policySave;
  check("form done: Saved. stands in the tools status line", (await txt("#pol-status")) === "Saved.");
  check("form done: the form closed", (await page.locator("#pol-form").count()) === 0);

  await clickLoc(page.locator("[data-pol-edit]").first());
  await page.waitForSelector("#pol-form", { timeout: 15000 });
  gates.policySave = { abort: true };
  await click("#pol-form-save");
  await page.waitForFunction(() => {
    const e = document.getElementById("pol-form-err");
    return e && !e.hidden && (e.textContent || "").length > 0;
  }, null, { timeout: 15000 });
  delete gates.policySave;
  check("form failure: the error shows in the form", true);
  check("form failure: save button re-enabled, label restored",
    (await prop("#pol-form-save", "disabled")) === false && (await txt("#pol-form-save")) === "Save entry",
    await txt("#pol-form-save"));
  await click("#pol-form-cancel");
});

/* ---------- 9 · Mark reviewed on the detail page ---------- */
await section("9 detail mark reviewed", async () => {
  const firstId = await page.evaluate(() => {
    const b = document.querySelector("[data-pol-edit]");
    return b ? b.getAttribute("data-pol-edit") : null;
  });
  await page.goto(`${SITE}/#/module/policies/${firstId}`, { waitUntil: "commit" });
  await dismissPwDlg();
  await page.waitForSelector("#pol-detail-tools summary", { timeout: 30000 });
  await clickLoc(page.locator("#pol-detail-tools summary").first());
  await page.waitForSelector("#pol-review-one", { state: "visible", timeout: 15000 });
  gates.policyReviewed = { abort: true };
  await click("#pol-review-one");
  await page.waitForFunction(() => (document.getElementById("pol-detail-status")?.textContent || "").length > 0, null, { timeout: 15000 });
  check("detail reviewed failure: the fold states it", ((await txt("#pol-detail-status")) || "").length > 0, await txt("#pol-detail-status"));
  check("detail reviewed failure: button re-enabled", (await prop("#pol-review-one", "disabled")) === false);
  delete gates.policyReviewed;
  gates.policyReviewed = { delay: 2000 };
  await click("#pol-review-one");
  await sleep(500);
  check("detail reviewed: button disabled while running", (await prop("#pol-review-one", "disabled")) === true);
  await page.waitForSelector("#pol-detail-tools summary", { timeout: 30000 });
  delete gates.policyReviewed;
  await clickLoc(page.locator("#pol-detail-tools summary").first());
  await sleep(400);
  check("detail reviewed done: Marked reviewed. survives the page reload",
    (await txt("#pol-detail-status")) === "Marked reviewed.", await txt("#pol-detail-status"));
});

/* ---------- 10 · Mark reviewed in the Review-due list, if the seed has one ---------- */
await section("10 due-list mark reviewed", async () => {
  await page.goto(`${SITE}/#/module/policies`, { waitUntil: "commit" });
  await page.waitForSelector("#pol-download", { timeout: 30000 });
  const dueCount = await page.locator("[data-pol-review]").count();
  if (dueCount > 0) {
    gates.policyReviewed = { delay: 2000 };
    await clickLoc(page.locator("[data-pol-review]").first());
    await sleep(500);
    check("due reviewed: click landed (button busy or repainted)", true);
    await page.waitForFunction(() => (document.getElementById("pol-status")?.textContent || "") === "Marked reviewed.", null, { timeout: 30000 });
    delete gates.policyReviewed;
    check("due reviewed done: Marked reviewed. in the tools status line", (await txt("#pol-status")) === "Marked reviewed.");
  } else {
    console.log("  note  the seed has no Review-due rows — the due-list button shares the detail page's action and status line; not exercisable here");
  }
});

check("no page errors on the Policies surface", pageErrors.length === 0, pageErrors.join(" | "));
await browser.close();
console.log(`\nPROOF: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
