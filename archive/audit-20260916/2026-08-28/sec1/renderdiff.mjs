/* SEC1 scratch — DOES ANY ORDINARY SCREEN RENDER DIFFERENTLY?
 *
 * The fix touches a helper with 1,322 call sites. ops/p17_storedtext.mjs proves every literal
 * default comes back byte-identical, which is a proof about the HELPER. This is the proof about
 * the PAGES: the same browser, the same data, every address in gates/routes.json, and the
 * painted #view compared character for character between the tree as published and the tree as
 * fixed.
 *
 * HOW THE "BEFORE" BUILD IS MADE. A throwaway copy of repo/ with one file replaced by
 * `git show HEAD:repo/assets/js/app.js`, folded by the same fold_preview.py. Same images, same
 * JSON, same CSS, same fold — so a difference in the painted page can only have come from
 * app.js. (Swapping the inlined text inside the finished preview does NOT work: the fold
 * rewrites app.js on the way in — it strips `loading="lazy"`, among other things — so the
 * inlined copy is not byte-for-byte the file on disk.)
 *
 *   node docs/audit/2026-08-28/sec1/renderdiff.mjs
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const ROOT = process.cwd();
const APP = path.join(ROOT, "repo/assets/js/app.js");
const PREVIEW = path.join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html");
const ROUTES = JSON.parse(fs.readFileSync(path.join(ROOT, "gates/routes.json"), "utf8")).routes;

const headApp = execFileSync("git", ["show", "HEAD:repo/assets/js/app.js"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sec1-render-"));
const beforeRepo = path.join(dir, "repo");
const beforeFile = path.join(dir, "before.html");
fs.cpSync(path.join(ROOT, "repo"), beforeRepo, { recursive: true });
/* The fold shells out to repo/scripts/scan_app_strings.mjs, which imports acorn. Node resolves
   node_modules upward, so one link beside the copied repo/ is the whole of what it needs. */
fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "dir");
fs.writeFileSync(path.join(beforeRepo, "assets/js/app.js"), headApp);
console.log(execFileSync("python3", [path.join(ROOT, "repo/scripts/fold_preview.py"), beforeRepo, beforeFile],
                         { cwd: ROOT, encoding: "utf8" }).trim());
/* The after side is refolded here too, so both halves are built by the same command in the same
   run and neither is whatever happened to be on disk. */
console.log(execFileSync("python3", [path.join(ROOT, "repo/scripts/fold_preview.py"), path.join(ROOT, "repo"), PREVIEW],
                         { cwd: ROOT, encoding: "utf8" }).trim());
console.log(`\nbefore: ${beforeFile}\nafter:  ${PREVIEW}\nroutes: ${ROUTES.length}\n${"=".repeat(72)}`);

const CHROMIUM = fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const browser = await chromium.launch({ executablePath: CHROMIUM });

async function walk(file) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  await page.goto("file://" + file, { timeout: 60000 });
  await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 });
  await page.evaluate(() => { location.hash = "#/signin"; });
  await page.waitForSelector("#in-user", { timeout: 15000 });
  await page.fill("#in-user", "director@wisc.edu");
  await page.fill("#in-pass", "654321");
  await page.click("#btn-signin");
  await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 });
  await page.waitForTimeout(400);
  if (await page.$("#spot-ov:not(.hide)")) {
    await page.click("#spot-skip");
    await page.waitForFunction(() => !document.body.hasAttribute("data-tour"), { timeout: 10000 });
  }
  const out = {};
  for (const r of ROUTES) {
    await page.evaluate((h) => { location.hash = h; }, r);
    await page.waitForTimeout(300);
    out[r] = await page.evaluate(() => {
      const v = document.getElementById("view");
      return v ? v.innerHTML : "(no #view)";
    });
  }
  await ctx.close();
  return out;
}

const A = await walk(beforeFile);
const B = await walk(PREVIEW);
/* THE CONTROL, and it is three more walks of the SAME build rather than one. Some admin screens
   list demo rows in an order that is redrawn per load; a route that differs from ITSELF says
   nothing about the fix, and one control walk is not enough to catch a list that only sometimes
   reshuffles — the first run of this script called #/admin/notice a difference twice and an
   instability once. */
const CONTROL = [await walk(PREVIEW), await walk(PREVIEW), await walk(PREVIEW)];
await browser.close();

const skeleton = (h) => h.replace(/>[^<]*</g, "><");
const unstable = ROUTES.filter((r) => CONTROL.some((c) => c[r] !== B[r]));
if (unstable.length) {
  console.log("unstable across four walks of the SAME build, so excluded from the byte comparison:");
  /* Not simply dropped. What varies is the seeded rows and their order; what the fix could have
     changed is the MARKUP. Stripping every text node leaves the tag skeleton — every element,
     every attribute, every value — and that is comparable even when the rows are not. */
  for (const r of unstable) {
    console.log(`  ${r} — tag skeleton (every element and attribute, text removed) ` +
                `${skeleton(A[r]) === skeleton(B[r]) ? "IDENTICAL" : "DIFFERS"}`);
  }
  console.log("");
}

let same = 0;
const diffs = [];
for (const r of ROUTES) {
  if (unstable.includes(r)) continue;
  if (A[r] === B[r]) { same++; continue; }
  /* Name the first character that moved, with a window either side — a route that "differs" is
     useless without the bytes. */
  let i = 0;
  while (i < A[r].length && i < B[r].length && A[r][i] === B[r][i]) i++;
  diffs.push({ r, i, a: A[r].slice(Math.max(0, i - 80), i + 120), b: B[r].slice(Math.max(0, i - 80), i + 120),
               lenA: A[r].length, lenB: B[r].length });
}
console.log(`${same} of ${ROUTES.length - unstable.length} stable addresses paint byte-identical HTML (${unstable.length} excluded as unstable).`);
for (const d of diffs) {
  console.log(`\nDIFFERS  ${d.r}   (${d.lenA} chars before, ${d.lenB} after; first change at ${d.i}; ` +
              `tag skeleton ${skeleton(A[d.r]) === skeleton(B[d.r]) ? "identical" : "also differs"})`);
  console.log(`  before …${d.a}…`);
  console.log(`  after  …${d.b}…`);
}
if (!diffs.length) console.log("\nno address renders differently.");
