#!/usr/bin/env node
/* How much code each role's first portal load fetches and parses (P S4, 25 October 2026), so a loading change is decided
 * by numbers. For each fictional role it signs in on a running dev server (SPILL_BASE), opens the portal once, and counts
 * the scripts and styles the page fetched: their number, their bytes as served, gzip and brotli sizes of the same bytes
 * (what a CDN sends compressed), and the time from navigation to the first drawn screen. Run it against site/ and against
 * the built dist/ (`node ops/dev-server.mjs --memory --site=dist`) to compare.
 *
 *   SPILL_BASE=http://localhost:8894 node ops/measure-loading.mjs [--json out.json]
 *
 * Fictional example.org accounts only; it reads, and changes nothing. */

import zlib from "node:zlib";
import fs from "node:fs";

const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const ROLES = [
  ["Student Supporter", "alex.moreno@example.org"],
  ["Trainee", "jules.bennett@example.org"],
  ["Response Coordinator", "jordan.rivera@example.org"],
  ["Membership Coordinator", "morgan.lee@example.org"],
  ["Technical Coordinator", "casey.kim@example.org"],
  ["Associate Director", "priya.natarajan@example.org"],
];
const RUNS = Number(process.env.RUNS || 3);

const { chromium } = await import("playwright");
const browser = await chromium.launch();
const rows = [];
for (const [role, email] of ROLES) {
  const times = [];
  let assets;
  for (let run = 0; run < RUNS; run++) {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    // Signed in through the context's own request (it shares the cookies), so the timed load below is the first, uncached.
    await ctx.request.get(`${BASE}/api/auth/dev?as=${encodeURIComponent(email)}&next=/portal/`, { maxRedirects: 0 });
    const page = await ctx.newPage();
    const fetched = new Map();
    page.on("response", async (r) => {
      const type = r.request().resourceType();
      if (type !== "script" && type !== "stylesheet") return;
      try { fetched.set(r.url(), { type, body: await r.body() }); } catch { /* redirected or aborted */ }
    });
    const t0 = Date.now();
    await page.goto(`${BASE}/portal/#/`, { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("#main h1, main h1"), null, { timeout: 30000 });
    times.push(Date.now() - t0);
    await page.waitForLoadState("networkidle");
    assets = [...fetched.values()];
    await ctx.close();
  }
  const sum = (type, f) => assets.filter((a) => a.type === type).reduce((n, a) => n + f(a.body), 0);
  const raw = (b) => b.length;
  const gz = (b) => zlib.gzipSync(b, { level: 9 }).length;
  const br = (b) => zlib.brotliCompressSync(b).length;
  times.sort((a, b) => a - b);
  rows.push({
    role, scripts: assets.filter((a) => a.type === "script").length, styles: assets.filter((a) => a.type === "stylesheet").length,
    jsBytes: sum("script", raw), jsGzip: sum("script", gz), jsBrotli: sum("script", br),
    cssBytes: sum("stylesheet", raw), cssGzip: sum("stylesheet", gz),
    firstScreenMs: times[Math.floor(times.length / 2)],
  });
}
await browser.close();

const kb = (n) => `${(n / 1024).toFixed(1)}`;
console.log(`loading on ${BASE} (median of ${RUNS} cold loads; sizes in KiB)`);
console.log("| Role | Scripts | JS as served | JS gzip | JS brotli | Styles | CSS as served | CSS gzip | First screen ms |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.role} | ${r.scripts} | ${kb(r.jsBytes)} | ${kb(r.jsGzip)} | ${kb(r.jsBrotli)} | ${r.styles} | ${kb(r.cssBytes)} | ${kb(r.cssGzip)} | ${r.firstScreenMs} |`);
const out = process.argv.indexOf("--json");
if (out > 0) fs.writeFileSync(process.argv[out + 1], JSON.stringify({ base: BASE, runs: RUNS, rows }, null, 2));
