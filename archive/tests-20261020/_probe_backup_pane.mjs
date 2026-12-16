/* THE BACKUP SCREEN, DRIVEN THE WAY A PERSON DRIVES IT
 * =============================================================================
 * 4 September 2026, with the F1 batch. `ops/suite_backup.mjs` proves the server and the Mock:
 * it calls the actions, seeds a realistic database and asserts what comes back. It cannot press
 * a button. The three loops this feature added are all in the browser — bkFullFetch pulls the
 * copy down a part at a time, bkFullSend pushes it back up, and carryOn keeps asking the restore
 * to continue until it says it is done — and a bug in any of them is a screen where nothing
 * happens and nothing says why. This drives them.
 *
 * IT IS NOT IN ops/check.mjs, AND THAT IS THE POINT RATHER THAN AN OMISSION. That runner gives
 * every suite a FRESH database, and on a fresh database this site's whole backup is about 30 KB:
 * one part each way, no resumption, no progress messages — a green run that proves the buttons
 * work on a file no operator will ever have. That is the exact false pass this batch exists to
 * remove, and adding it there would reintroduce it under a new name. So it is hand-run, after
 * ops/suite_backup.mjs has filled a rig, and its output is quoted in the batch's report.
 *
 *   node ops/dev.mjs --seed                                     (PORT=8901)
 *   SITE=http://127.0.0.1:8901 node ops/suite_backup.mjs        fills the database
 *   SITE=http://127.0.0.1:8901 node ops/_probe_backup_pane.mjs  drives the screen
 *
 * Prints "N passed, M failed" and exits non-zero only on a failure — the stdout is the result.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const SITE = process.env.SITE || "http://127.0.0.1:8901";
const OUT = process.env.OUT || "/tmp/probe";
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; };

const CHROMIUM = process.env.BSI_CHROMIUM || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
const ctx = await browser.newContext({ acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
/* The sandbox has no outbound network, so a remote asset logs an error that is the sandbox and
   not the site — the same exclusion-by-shape gates/render.mjs makes. */
const NOISE = [/fonts\.googleapis|fonts\.gstatic|https?:\/\//i,
               /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|BLOCKED_BY_CLIENT|CONNECTION_RESET)/i];
page.on("requestfailed", (r) => console.log("  request failed:", r.url().slice(0, 120)));
page.on("response", (r) => { if (r.status() >= 400) console.log("  http " + r.status() + ":", r.url().slice(0, 160)); });
/* THE ONE THING THIS PAGE FETCHES FROM OFF THIS MACHINE, answered locally. app.js:1697 asks
   ipapi.co where the visitor is; the sandbox has no outbound network and the agent proxy
   answers 404, and Chromium logs that as a console error with no URL in the text — which is
   indistinguishable, in a console log, from something the site got wrong. Answering it here
   removes the ambiguity instead of widening a filter until the noise disappears. */
await page.route("**/ipapi.co/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));

await page.goto(`${SITE}/`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 });
await page.evaluate(() => { location.hash = "#/signin"; });
await page.waitForSelector("#in-user", { timeout: 20000 });
await page.fill("#in-user", "director@wisc.edu");
await page.fill("#in-pass", "local-demo-1");
await page.click("#btn-signin");
await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 40000 }).catch(() => {});
await page.waitForTimeout(1200);
if (await page.$("#spot-ov:not(.hide)")) {
  await page.click("#spot-skip").catch(() => {});
  await page.waitForTimeout(1200);
}
for (const sel of ["#notice-accept", "#btn-accept", "[data-accept]"]) {
  const el = await page.$(sel);
  if (el) { await el.click().catch(() => {}); await page.waitForTimeout(1500); break; }
}
/* The demo director arrives with must_change set, so the change-password dialog is up and it
   eats every click behind it. "Later" is the button a person would press. */
const later = await page.$("#pw-dlg-later");
if (later) { await later.click().catch(() => {}); await page.waitForTimeout(800); }
console.log("  signed in:", await page.evaluate(() => !document.getElementById("in-user")));
await page.evaluate(() => { location.hash = "#/admin/backup"; });
await page.waitForTimeout(3000);
await page.waitForSelector("#bk-full-dl", { timeout: 40000 }).catch(() => {});
if (!(await page.$("#bk-full-dl"))) {
  console.log("  page text:", ((await page.textContent("#view")) || "").slice(0, 400));
}
check("the backup pane paints its download button", !!(await page.$("#bk-full-dl")));

/* ---- DOWNLOAD ---- */
const dl = page.waitForEvent("download", { timeout: 180000 });
await page.click("#bk-full-dl");
let file = "";
try {
  const d = await dl;
  file = path.join(OUT, "copy.json");
  await d.saveAs(file);
} catch (e) { check("the copy downloads", false, String(e.message).slice(0, 200)); }
if (file) {
  const bytes = fs.statSync(file).size;
  let parsed = null;
  try { parsed = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { parsed = null; }
  check("PRESSING DOWNLOAD A COPY GIVES A WHOLE, READABLE FILE",
        !!parsed && Number(parsed.format) === 1 && bytes > 1024 * 1024,
        `${(bytes / 1024).toFixed(0)} KB`);
  check("  and the screen says what is in it",
        /Downloaded\./.test(await page.textContent("#bk-full-msg")),
        await page.textContent("#bk-full-msg"));

  /* ---- RESTORE ---- */
  await page.setInputFiles("#bk-full-file", file);
  await page.waitForSelector("#bk-full-go", { timeout: 180000 }).catch(() => {});
  check("choosing the file uploads it and paints the preview", !!(await page.$("#bk-full-go")),
        await page.textContent("#bk-full-msg"));
  const preview = (await page.textContent("#bk-full-preview")) || "";
  check("  the preview names the parts of the site and what happens to them",
        /added,/.test(preview) && !/not written by a restore/.test(preview), preview.slice(0, 220));
  check("  and it says remembered devices are not restored",
        /Remembered devices are not part of a backup/.test(preview), preview.slice(0, 400));

  const dl2 = page.waitForEvent("download", { timeout: 180000 });
  await page.click("#bk-full-go");
  let before = "";
  try { const d2 = await dl2; before = path.join(OUT, "before.json"); await d2.saveAs(before); }
  catch (e) { check("the copy from before the restore is downloaded", false, String(e.message).slice(0, 200)); }
  if (before) {
    check("  the copy from before the restore lands in the downloads",
          fs.statSync(before).size > 1024 * 1024, `${(fs.statSync(before).size / 1024).toFixed(0)} KB`);
  }
  for (let i = 0; i < 240; i++) {
    const t = (await page.textContent("#bk-full-msg")) || "";
    if (/Restore Complete/.test(t)) break;
    await page.waitForTimeout(1000);
  }
  const done = (await page.textContent("#bk-full-msg")) || "";
  check("PRESSING RESTORE THE INTRANET RUNS IT TO THE END", /Restore Complete/.test(done), done.slice(0, 300));
  check("  and it says how many rows it wrote and removed", /row\(s\) written/.test(done), done.slice(0, 300));
}
const real = errors.filter((t) => !NOISE.some((re) => re.test(t)));
check("nothing threw in the browser while all that happened", real.length === 0,
      real.join(" | ").slice(0, 400) + (errors.length !== real.length ? `  (${errors.length - real.length} sandbox-network line(s) excluded)` : ""));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exitCode = fail ? 1 : 0;
