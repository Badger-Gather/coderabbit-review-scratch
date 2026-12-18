#!/usr/bin/env node
/* npm run a11y:crosscheck — the second-engine cross-check, beside the axe sweep.

   axe-core (ops/a11y.mjs) is the gate: its serious and critical findings fail
   the run. This script runs a different engine — pa11y, whose default runner
   is HTML_CodeSniffer — over the same page list (ops/a11y-pages.mjs), at
   desktop width, pages at rest (the axe setups that open wizards and menus
   are not replayed here). Two engines disagree by design: each catches
   things the other does not, and the differences are the point.

   REPORT ONLY. The run prints every finding and writes
   previews/a11y-crosscheck-report.json beside the axe report, then exits 0
   whenever the run completed, whatever it found. It exits 1 only when the
   cross-check itself could not run (no server, the browser would not start,
   a page could not be reached at all). Findings are triaged from the report;
   anything real is fixed under the ordinary rules and re-checked by axe,
   which stays the gate. The weekly run (ops/scheduled.mjs) runs this beside
   the axe sweep.

   Needs the dev server the axe sweep uses: SPILL_BASE, default
   http://localhost:8888. The browser is the Playwright Chromium the test rig
   already downloads, driven through puppeteer-core — pa11y's own browser
   download is not used (PUPPETEER_SKIP_DOWNLOAD=1 when installing). */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import pa11y from "pa11y";
import puppeteer from "puppeteer-core";
import { chromium } from "playwright";
import { PAGES } from "./a11y-pages.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";

/* Close the announcement pop-ups a fresh page opens on arrival, as the axe
   sweep does, so the page underneath is what is scanned. */
async function closeAnnouncements(p) {
  for (let i = 0; i < 6; i++) {
    const open = await p.$("dialog.ann-dialog[open]").catch(() => null);
    if (!open) break;
    await p.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 500));
  }
}

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: chromium.executablePath(),
    args: ["--no-sandbox"],
  });
} catch (e) {
  console.error(`a11y-crosscheck: could not start the browser — ${e.message}`);
  process.exit(1);
}


/* One HTML_CodeSniffer finding needs classifying on a hash-routed site: its
 * 2.4.1 NoSuchID check treats every link whose address is a fragment as an
 * in-page anchor, but here a fragment address ("#/queue") is a route, drawn
 * by the router, not an anchor on this page — the check's premise does not
 * hold for those, and they would bury the report (one per route link, per
 * page). They are counted separately in the report, with the reason
 * recorded here, and any NoSuchID whose address is a real in-page fragment
 * stays a finding: a skip link pointing nowhere is exactly what the check
 * exists for. */
const isRouteLink = (i) => /href="#\//.test(i.context || "");

const report = [];
let unreachable = 0;
try {
  for (const [name, who, target] of PAGES) {
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(90000);
    try {
      await page.setViewport({ width: 1280, height: 900 });
      if (who) {
        await page.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`, { waitUntil: "load", timeout: 90000 });
      }
      await page.goto(`${BASE}${target}`, { waitUntil: "load", timeout: 90000 });
      await new Promise((r) => setTimeout(r, 700));
      await closeAnnouncements(page);
      const res = await pa11y(`${BASE}${target}`, {
        browser,
        page,
        standard: "WCAG2AA",
        runners: ["htmlcs"],
        timeout: 90000,
      });
      const issues = res.issues.map((i) => ({ code: i.code, type: i.type, message: i.message, selector: i.selector, context: i.context }));
      const findings = issues.filter((i) => !(i.code.endsWith('.NoSuchID') && isRouteLink(i)));
      const routeLinks = issues.length - findings.length;
      report.push({ page: name, target, issues: findings, routeLinks });
      console.log(`${name.padEnd(34)} ${(findings.length ? findings.map((i) => `${i.code}(${i.type})`).join(", ") : "no findings") + (routeLinks ? " [" + routeLinks + " route links classified - see report]" : "")}`);
    } catch (e) {
      unreachable += 1;
      report.push({ page: name, target, issues: [], error: String((e && e.message) || e).split("\n")[0] });
      console.log(`${name.padEnd(34)} COULD NOT SCAN — ${String((e && e.message) || e).split("\n")[0]}`);
    } finally {
      await page.close().catch(() => {});
    }
  }
} finally {
  await browser.close().catch(() => {});
}

fs.mkdirSync(path.join(ROOT, "previews"), { recursive: true });
const reportFile = path.join(ROOT, "previews", "a11y-crosscheck-report.json");
fs.writeFileSync(reportFile, JSON.stringify({ when: new Date().toISOString(), engine: "pa11y (HTML_CodeSniffer), WCAG2AA", base: BASE, pages: report }, null, 2));
const total = report.reduce((n, r) => n + r.issues.length, 0);
console.log(`\ncross-check complete: ${total} findings on ${report.length} pages; ${unreachable} pages could not be scanned.`);
console.log(`report: ${path.relative(ROOT, reportFile)}`);
console.log("report-only: findings never fail this run; axe (ops/a11y.mjs) stays the gate.");
process.exit(unreachable === report.length && report.length > 0 ? 1 : 0);
