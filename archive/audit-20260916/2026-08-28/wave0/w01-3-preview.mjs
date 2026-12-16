/* W01-3, the Mock half — the four demo exports, driven in the folded preview.
 *
 * `ops/p16_csvformula.mjs` proves there are exactly two quoter bodies left in app.js and that
 * each builder reaches the right one. That is a proof about the source. This is the other kind:
 * it serves the folded preview, signs in, calls the four Mock export actions through
 * `window.BSI.host.api` — the same door every screen uses — and reads the bytes that come back.
 *
 * The preview runs the Mock, which is the half these four live in; the rig's own database never
 * reaches them. Same surface and same sign-in as csp-walk.mjs, which is where the shape of this
 * came from. Scaffolding for the Wave-0.1 session, untracked.
 *
 *   node docs/audit/2026-08-28/wave0/w01-3-preview.mjs
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const PREVIEW = path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
if (!fs.existsSync(PREVIEW)) {
  console.log("the folded preview is not on disk — run repo/scripts/fold_preview.py first");
  process.exit(1);
}

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

const html = fs.readFileSync(PREVIEW);
const srv = http.createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}/`;
console.log(`\nThe demo's four spreadsheet downloads — ${base}\n${"=".repeat(64)}`);

const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.goto(base, { timeout: 60000, waitUntil: "domcontentloaded" });
  await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 });
  if (await page.$("#in-user")) {
    await page.fill("#in-user", "director@wisc.edu");
    await page.fill("#in-pass", "654321");
    await page.click("#btn-signin");
    await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(600);
    if (await page.$("#spot-ov:not(.hide)")) { await page.click("#spot-skip").catch(() => {}); await page.waitForTimeout(300); }
  }
  const signedIn = await page.evaluate(() => !document.getElementById("in-user"));
  check("signed in to the demo", signedIn);
  const ready = await page.evaluate(() => !!(window.BSI && window.BSI.host && window.BSI.host.api));
  check("the demo answers on the same door every screen uses", ready);

  /* A value a member or a director really can type, planted through the Mock's own actions so
     the export has something formula-shaped to write. Each export is then asked for its file. */
  const out = await page.evaluate(async () => {
    const api = window.BSI.host.api;
    const results = {};
    /* A resource whose title begins `=`, planted through the demo's own save so the exports
       below have something formula-shaped to write. Without it, "no cell begins a formula" is
       satisfied by a file that never contained one — which is what the demo data is. */
    const cur = await api("resources", {});
    const items = ((cur && cur.resources && cur.resources.items) || []).slice();
    const model = items[0] || {};
    items.push({ ...model, id: "w01-3-probe", name: '=HYPERLINK("http://evil","click")',
                 url: "https://example.org/x", what: "@SUM(A1)" });
    results.planted = await api("adminSaveResources", { resources: { ...(cur.resources || {}), items } });
    for (const action of ["adminNoticeCsv", "adminNoticeDocCsv", "adminResourcesCsv", "adminEditsCsv"]) {
      try {
        const r = await api(action, action === "adminNoticeDocCsv" ? { doc: "legal" } : {});
        results[action] = { ok: !!(r && r.ok), csv: String((r && (r.csv || r.text)) || "").slice(0, 4000),
                            keys: r ? Object.keys(r).join(",") : "" };
      } catch (e) { results[action] = { ok: false, err: String(e && e.message).slice(0, 120) }; }
    }
    return results;
  });

  /* THE ASSERTION. Every one of the four is asked the same question of its own bytes: no cell
     may begin a formula character. A cell begins one when, after the opening quote if the cell
     is quoted, the first character is `= + - @` or a tab — and the apostrophe is what must be
     there instead. */
  const startsFormula = (cell) => {
    const inner = cell.startsWith('"') ? cell.slice(1) : cell;
    return /^[=+\-@\t\r]/.test(inner);
  };
  const cellsOf = (csv) => {
    /* Good enough for an assertion about first characters: split on commas outside quotes. */
    const cells = [];
    let cur = "", q = false;
    for (const ch of csv) {
      if (ch === '"') { q = !q; cur += ch; continue; }
      if (!q && (ch === "," || ch === "\n")) { cells.push(cur); cur = ""; continue; }
      cur += ch;
    }
    cells.push(cur);
    return cells;
  };

  check("a resource whose title begins `=` could be planted through the demo's own save",
        !!(out.planted && out.planted.ok), JSON.stringify(out.planted).slice(0, 220));
  delete out.planted;

  for (const [action, r] of Object.entries(out)) {
    check(`${action} answers`, r.ok, JSON.stringify(r).slice(0, 200));
    if (!r.ok || !r.csv) continue;
    const bad = cellsOf(r.csv).filter(startsFormula);
    check(`…and no cell in ${action}'s file begins a formula`, bad.length === 0,
          bad.slice(0, 3).map((c) => JSON.stringify(c.slice(0, 60))).join(" · "));
  }

  /* AND THE VALUE IS STILL THERE, as text. An export that dropped the cell would pass every
     assertion above. */
  const res = out.adminResourcesCsv || {};
  check("the resources download still carries the title that looks like a formula, as text",
        /'=HYPERLINK/.test(res.csv || ""),
        String(res.csv || "").split("\n").find((l) => /HYPERLINK/.test(l)) || "(not found)");
} catch (e) {
  check("the preview walk finished", false, String(e && e.message).slice(0, 300));
} finally {
  await browser.close();
  srv.close();
}

console.log(`\n${pass} passed, ${fail} failed\n`);
