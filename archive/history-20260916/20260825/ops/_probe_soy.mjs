/* _probe_soy.mjs — SOY-2's done-when criteria, driven in a real browser.
 *
 *   node ops/_probe_soy.mjs        (starts its own local rig; needs no arguments)
 *
 * SOY-2's queue item says the slice is done when: no text under 14px · no horizontal overflow
 * at 320px · no console error on the new address · the page view holds no element of more than
 * six words · and #/admin/yearsetup renders character-for-character identically to a pristine
 * tree. SOY2-VERIFY.mjs proves the fourth and the fifth by slicing the shipped source; the
 * first three are about pixels and only a browser can answer them.
 *
 * It is NOT in ops/check.mjs's list. The new pane is hidden, so gates/routes.json does not
 * carry its address and gates/render.mjs cannot walk it — which is correct until SOY-6, and is
 * exactly why this exists as a probe run by hand rather than as a gate that would need the
 * pane exposed to pass. Prints findings and exits 0: read stdout, never the exit code.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import url from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const PUBLIC = path.join(ROOT, "public");
const SHOTS = path.join(ROOT, "shots");
const PORT = 8901, WEB = 8902;
const KEY = "local-build-key", PW = "local-demo-1";
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
const line = (ok, label, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? `  — ${detail}` : ""}`);
};

/* The published bundle is what a browser is actually sent, so drive that and not repo/. */
execFileSync("node", [path.join(ROOT, "ops", "build_public.mjs")], { stdio: "ignore" });

const rig = spawn("node", [path.join(HERE, "dev.mjs"), "--seed"],
  { env: { ...process.env, PORT: String(PORT), BOOTSTRAP_SECRET: KEY }, stdio: ["ignore", "pipe", "pipe"] });
let log = "";
rig.stdout.on("data", (d) => { log += d; });
rig.stderr.on("data", (d) => { log += d; });
const deadline = Date.now() + 60000;
while (Date.now() < deadline && !/the site is at/.test(log)) {
  await new Promise((r) => setTimeout(r, 400));
  if (rig.exitCode !== null) { console.log("the local rig stopped:", log.slice(-400)); process.exit(0); }
}
if (!/the site is at/.test(log)) { rig.kill(); console.log("the local rig did not start:", log.slice(-400)); process.exit(0); }

const LIVE = `http://127.0.0.1:${PORT}`;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };
let jar = "";
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://127.0.0.1");
  if (u.pathname === "/api") {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await fetch(`${LIVE}/api`, { method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: Buffer.concat(chunks).toString("utf8") });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    if (sc.length) jar = sc.map((c) => c.split(";")[0]).join("; ");
    const text = await r.text();
    res.writeHead(r.status, { "content-type": "application/json", ...(sc.length ? { "set-cookie": sc } : {}) });
    res.end(text); return;
  }
  const rel = u.pathname === "/" ? "index.html" : u.pathname.slice(1);
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(WEB, "127.0.0.1", r));
const SITE = `http://127.0.0.1:${WEB}`;

const seed = await fetch(`${LIVE}/api`, { method: "POST",
  headers: { "Content-Type": "text/plain;charset=utf-8" },
  body: JSON.stringify({ action: "bootstrap", secret: KEY, username: "director@wisc.edu",
    password: PW, name: "Demo Director", tier: "super", replace: true }) }).then((r) => r.json());
if (!seed.ok) { console.log("could not seed the super admin:", JSON.stringify(seed)); process.exit(0); }

console.log(`\nSOY-2 — the screen, in a real browser\n${"=".repeat(64)}\n`);

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 950 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(`pageerror: ${String(e.message).slice(0, 200)}`));

await page.goto(SITE, { waitUntil: "networkidle" });
await page.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
await page.locator('input[type="password"]').first().fill(PW);
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);

/* THE BLOCKING NOTICE. A signed-in account that has not agreed to the Privacy Notice and Terms
   is held on that screen and NO address renders behind it — which is why this must be cleared
   before anything below is measured. ops/browser_check.mjs does not clear it. */
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}

/* THE MUST-CHANGE-PASSWORD DIALOG. bootstrap seeds the account with must_change, so a modal
   sits over every screen and intercepts every click. Closed rather than answered: this probe is
   about the Start of Year screen, and changing the build account's password would make the run
   non-repeatable, which is the reason browser_check re-seeds it on every run. */
await page.evaluate(() => {
  document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} });
});
await page.waitForTimeout(600);

/* ---- THE SWAP. #/admin/yearsetup is the new screen now, with no redirect: the pane took the
   old id, which is why the address in every bookmark and in gates/routes.json still lands. ---- */
await page.goto(`${SITE}/#/admin/yearsetup`);
await page.waitForTimeout(2500);
line(await page.locator("#soy-body").count() === 1,
  "#/admin/yearsetup now reaches Start of Year, with no redirect");
line(await page.locator(".ys-step").count() === 0,
  "the fourteen-step checklist is gone from that address");
await page.screenshot({ path: path.join(SHOTS, "soy-00-swapped.png"), fullPage: true });
const errsAfterOld = errors.length;

/* ---- and the address the screen was BUILT behind redirects rather than falling through ---- */
await page.goto(`${SITE}/#/admin/yearsetup-new`);
await page.waitForTimeout(2500);
line(/#\/admin\/yearsetup$/.test(page.url()),
  "#/admin/yearsetup-new redirects to the real address", page.url().split("#")[1] || page.url());
line(await page.locator("#soy-body").count() === 1,
  "and it lands on the screen rather than the section page");
await page.screenshot({ path: path.join(SHOTS, "soy-01-page-1280.png"), fullPage: true });

line(await page.locator("#soy-body").count() === 1, "the new address paints the Start of Year screen");
const rows = await page.locator(".soy-sheet").count();
line(rows === 6, "step 1 draws the six areas", `${rows} rows`);
const stepHeads = await page.locator(".soy-st > h2").allTextContents();
line(stepHeads.length === 3, "three numbered steps", stepHeads.join(" · "));
const locked = await page.locator(".soy-st.is-locked").count();
line(locked === 2, "steps 2 and 3 are locked until the one before is done", `${locked} locked`);
const dlLabel = (await page.locator("#soy-dl").textContent()) || "";
line(/Download 6 Sheets/.test(dlLabel), "the download button counts", JSON.stringify(dlLabel.trim()));

/* Untick two and the count must follow. */
await page.locator('[data-soy-pick="people"]').uncheck();
await page.locator('[data-soy-pick="events"]').uncheck();
await page.waitForTimeout(300);
line(/Download 4 Sheets/.test((await page.locator("#soy-dl").textContent()) || ""),
  "unticking two areas re-counts the button",
  JSON.stringify(((await page.locator("#soy-dl").textContent()) || "").trim()));
await page.locator('[data-soy-pick="people"]').check();
await page.locator('[data-soy-pick="events"]').check();
await page.waitForTimeout(300);

/* "Download Only" marks an area whose importer does not exist yet. SOY-4 built the last three,
   so the count is now zero — asserting a hardcoded three would make this probe fail for being
   out of date. The invariant is that the mark appears exactly on the areas that carry it. */
const dlOnly = await page.locator(".soy-sheet .st.dl").allTextContents();
const notYet = await page.locator(".soy-sheet .st").allTextContents();
line(dlOnly.every((t) => /Download Only/.test(t)) &&
  dlOnly.length === notYet.filter((t) => /Download Only/.test(t)).length,
  `Download Only marks exactly the areas with no importer — ${dlOnly.length} of them`,
  notYet.join(" · "));

line(await page.locator("#soy-body .spark").count() === 1, "the sparkle is in the bottom toolbar");

/* ---- the wizard ---- */
await page.locator("#soy-body .spark").click();
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(SHOTS, "soy-02-wizard.png") });
const railTabs = await page.locator(".wiz-rail > button").allTextContents();
line(railTabs.length === 3, "the wizard draws a rail with three steps", railTabs.join(" · "));
const wizPicks = await page.locator("dialog [data-soy-pick]").count();
line(wizPicks === 6, "the wizard's step 1 is the page's own picker", `${wizPicks} ticks`);
line(await page.getByRole("button", { name: /Use The Full Form/ }).count() === 1,
  "Use The Full Form is offered — startNodes was not passed");

/* Next must refuse, because there genuinely is no file yet. */
await page.getByRole("button", { name: /^Next$/ }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /^Next$/ }).click();
await page.waitForTimeout(500);
const wizErr = ((await page.locator(".msg-error").first().textContent().catch(() => "")) || "").trim();
line(/^Unable to Continue\. A completed spreadsheet is needed/.test(wizErr),
  "step 2 refuses with the approved sentence, failed action first", JSON.stringify(wizErr));
await page.screenshot({ path: path.join(SHOTS, "soy-03-wizard-refuses.png") });
await page.getByRole("button", { name: /Use The Full Form/ }).click();
await page.waitForTimeout(600);

/* ---- the Admin side card counts areas, not steps ---- */
await page.goto(`${SITE}/#/admin`);
await page.waitForTimeout(2500);
/* FIX 1, 26 August 2026 - the muted side card was REMOVED. Start of Year's only presence on
   this page is its own card in Maintenance, with the shield and the sparkle. This used to assert
   the card's wording; it now asserts that the card is not there and that the real one is. */
line(await page.locator("#adm-yearcard").count() === 0,
  "the muted Start of Year side card is gone from #/admin");
const sectionCards = await page.locator(".adm-sidecard").count();
line(sectionCards === 5, "the five section cards are untouched", `${sectionCards} side cards`);
await page.goto(`${SITE}/#/admin/section/system`);
await page.waitForTimeout(2000);
const maint = ((await page.locator(".adm-toolcard-title").allTextContents()) || []).join(" | ");
line(/Start of Year/.test(maint), "and Start of Year still has its own card in Maintenance", maint);
line(await page.locator(".adm-spark-card").count() >= 1,
  "with the sparkle on it, because the pane declares a wizard");
await page.goto(`${SITE}/#/admin/yearsetup`);
await page.waitForTimeout(2000);

/* ---- the two pixel criteria ---- */
const measure = async () => page.evaluate(() => {
  const host = document.getElementById("soy-body");
  const small = [];
  host.querySelectorAll("*").forEach((el) => {
    if (!el.textContent.trim() || el.children.length) return;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 14) small.push(`${el.className || el.tagName} ${fs}px "${el.textContent.trim().slice(0, 24)}"`);
  });
  return { small, docW: document.documentElement.scrollWidth, winW: window.innerWidth };
});

const at1280 = await measure();
line(at1280.small.length === 0, "no text under 14px at 1280", at1280.small.slice(0, 4).join(" | "));

await page.setViewportSize({ width: 320, height: 900 });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(SHOTS, "soy-04-page-320.png"), fullPage: true });
const at320 = await measure();
line(at320.docW <= at320.winW, "no horizontal overflow at 320px",
  `document ${at320.docW}px in a ${at320.winW}px window`);
line(at320.small.length === 0, "no text under 14px at 320", at320.small.slice(0, 4).join(" | "));

await page.setViewportSize({ width: 390, height: 900 });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(SHOTS, "soy-05-page-390.png"), fullPage: true });

/* ==========================================================================
   SOY-3 - THE FILE. The round trip, driven end to end: download the real .xlsx
   this screen builds, look inside it, upload it back, and read the review the
   importers themselves answered. Nothing below is a fixture.
   ========================================================================== */
await page.setViewportSize({ width: 1280, height: 950 });
await page.goto(`${SITE}/#/admin/yearsetup-new`);
await page.waitForTimeout(2500);

const dlBtn = page.locator("#soy-dl");
line(!(await dlBtn.isDisabled()), "the download button is live now, not drawn and disabled");

const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 60000 }).catch(() => null),
  dlBtn.click(),
]);
line(!!download, "clicking Download produces a file");

let xlsxPath = "";
if (download) {
  xlsxPath = path.join(SHOTS, "soy-download.xlsx");
  await download.saveAs(xlsxPath);
  line(/^badger-supports-\d{4}-\d{2}\.xlsx$/.test(download.suggestedFilename()),
    "it is named for the academic year", download.suggestedFilename());
}

/* ---- look inside the file, without a library ---- */
let sheetNames = [], headerCells = [], textStyled = 0;
if (xlsxPath && fs.existsSync(xlsxPath)) {
  const buf = fs.readFileSync(xlsxPath);
  line(buf.length > 3000, "the file has real content", `${buf.length} bytes`);
  /* Every entry is STORED (method 0), which is what evxZip writes, so the parts can be read
     straight out of the archive with no inflate at all. */
  const txt = buf.toString("latin1");
  sheetNames = [...txt.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
  const first = txt.indexOf("<row r=\"1\"");
  const firstRow = first > -1 ? txt.slice(first, txt.indexOf("</row>", first)) : "";
  headerCells = [...firstRow.matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map((m) => m[1]);
  textStyled = (txt.match(/ s="2"/g) || []).length;
}

line(sheetNames.length >= 2, "the file carries a tab per area plus the help sheet",
  sheetNames.join(" | "));
line(sheetNames[sheetNames.length - 1] === "How to Fill This In",
  "How to Fill This In is in the file", sheetNames.join(" | "));
line(headerCells.length > 0, "row 1 is a header row", headerCells.slice(0, 6).join(", "));
line(textStyled > 0,
  "columns Excel would mangle are written as text - this is the one shared-code edit, seen in the file",
  `${textStyled} cells carry the text style`);

/* ---- a file this screen did not write is refused, by name ---- */
const junk = path.join(SHOTS, "soy-not-ours.xlsx");
fs.writeFileSync(junk, Buffer.from("not a spreadsheet at all"));
await page.setInputFiles("#soy-file", junk);
await page.waitForTimeout(2500);
const badMsg = ((await page.locator("#soy-st2 .msg-error").first().textContent().catch(() => "")) || "").trim();
line(/^Unable to Read This File\./.test(badMsg),
  "a file that is not the spreadsheet is refused, failed action first", JSON.stringify(badMsg));
await page.screenshot({ path: path.join(SHOTS, "soy-06-bad-file.png"), fullPage: true });

/* ---- the real file goes back in ---- */
if (xlsxPath && fs.existsSync(xlsxPath)) {
  await page.setInputFiles("#soy-file", xlsxPath);
  await page.waitForTimeout(6000);
}
await page.screenshot({ path: path.join(SHOTS, "soy-07-review.png"), fullPage: true });

const revRows = await page.locator("#soy-rev > li").count();
line(revRows === 6, "uploading the file unlocks step 3 and reviews every area in it", `${revRows} rows`);
const st3Locked = await page.locator("#soy-st3.is-locked").count();
line(st3Locked === 0, "step 3 is no longer locked");
const chips = await page.locator("#soy-rev .soy-cnt").allTextContents();
line(chips.length > 0, "the review shows what the importers said they would do",
  chips.slice(0, 6).join(" | "));
const stillErr = ((await page.locator("#soy-st2 .msg-error").first().textContent().catch(() => "")) || "").trim();
line(!stillErr, "the refusal is cleared once a good file is read", JSON.stringify(stillErr));

/* ---- A CHANGED FILE MUST REPORT CHANGES ----
   The round trip above uploads the file unmodified, so every area truthfully says nothing
   changed - and a review that ALWAYS says that would pass exactly the same way. This edits one
   cell on the People sheet and requires the numbers to move. It is the check that caught the
   real defect: the three importers return three different shapes, two of them arrays under
   `preview`, and reading only the flat names made a file full of changes report no changes. */
if (xlsxPath && fs.existsSync(xlsxPath)) {
  const edited = path.join(SHOTS, "soy-edited.xlsx");
  const raw = fs.readFileSync(xlsxPath);
  /* Every entry evxZip writes is STORED, so a same-length swap inside a part needs no re-zip
     and no CRC: "Demo Director" and "Demo Directrr" are the same number of bytes. */
  const lat = raw.toString("latin1");
  const at = lat.indexOf("Demo Director");
  if (at > -1) {
    const buf = Buffer.from(raw);
    buf.write("Demo Directrr", at, "latin1");
    fs.writeFileSync(edited, buf);
    await page.setInputFiles("#soy-file", edited);
    await page.waitForTimeout(6000);
    const chips2 = await page.locator("#soy-rev .soy-cnt").allTextContents();
    line(chips2.some((c) => /\d+\s+updated/.test(c)),
      "a file with one edited cell reports it as updated, not as no changes",
      chips2.slice(0, 6).join(" | "));
    line(!chips2.every((c) => /No Changes Detected/.test(c)),
      "not every area answers No Changes Detected", chips2.slice(0, 8).join(" | "));
    await page.screenshot({ path: path.join(SHOTS, "soy-08-changed.png"), fullPage: true });
  } else {
    line(false, "a file with one edited cell reports it as updated, not as no changes",
      "could not find a cell to edit in the downloaded file");
  }
}

/* ---- the console ---- */
line(errors.length === 0, "no console error anywhere in this walk",
  errors.slice(0, 4).join(" | ") || `${errsAfterOld} before the new address`);

await browser.close();
server.close();
rig.kill();

console.log(`\n${"=".repeat(64)}\n  ${pass} passed, ${fail} failed`);
console.log(`  screenshots in shots/soy-*.png\n`);
process.exit(0);
