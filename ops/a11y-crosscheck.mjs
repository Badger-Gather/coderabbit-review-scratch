#!/usr/bin/env node
/* npm run a11y:crosscheck — the second-engine cross-check, beside the axe scan.

   axe-core (ops/a11y.mjs) is the gate: its serious and critical findings fail
   the run. This script runs a different engine — pa11y, whose default runner
   is HTML_CodeSniffer — over the same scoped member journeys the axe scan
   covers (sign-in, home, events, resources, people, training, hiring and both
   application forms), at desktop width, pages at rest, plus the two pages a
   signed-out visitor can reach: the sign-in door and the public Accessibility
   Statement page (accessibility.html). Two engines disagree by design: each
   catches things the other does not, and the differences are the point.

   REPORT ONLY. The run prints every finding and writes
   previews/a11y-crosscheck-report.json beside the axe report, then exits 0
   whenever the run completed, whatever it found. It exits 1 only when the
   cross-check itself could not run (the rig would not start, sign-in failed,
   no page could be reached). Findings are triaged from the report; anything
   real is fixed under the ordinary rules and re-checked by axe, which stays
   the gate. The weekly run (ops/scheduled.mjs) runs this beside the browser
   set.

   The rig is expected at SITE; run alone, this boots ops/dev.mjs --seed
   itself on the port SITE names (default 8888) and puts it away again, the
   way ops/a11y.mjs does. Sign-in reuses the axe scan's route exactly: the
   fixture build account (director@wisc.edu) re-seeded through the bootstrap
   action, then the real sign-in form. The browser is the Playwright Chromium
   the rig already downloads, driven through puppeteer-core — pa11y's own
   browser download is not used (PUPPETEER_SKIP_DOWNLOAD=1 when installing). */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import pa11y from "pa11y";
import puppeteer from "puppeteer-core";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const BASE = String(process.env.SITE || "http://127.0.0.1:8888").replace(/\/$/, "");

const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

/* ---- the rig: use the one we are handed, or boot our own ---- */
const reachable = async () => {
  try { const r = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(3000) }); return r.status < 500; }
  catch { return false; }
};
let booted = null;
if (!(await reachable())) {
  const port = new URL(BASE).port || "8888";
  booted = spawn("node", [path.join(HERE, "dev.mjs"), "--seed"], {
    env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  booted.stdout.on("data", (d) => { log += d; });
  booted.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline && !(await reachable())) {
    if (booted.exitCode !== null) { console.error(`a11y-crosscheck: the local rig stopped:\n${log.slice(-600)}`); process.exit(1); }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!(await reachable())) { console.error("a11y-crosscheck: the local rig did not start"); process.exit(1); }
}
const putRigAway = () => { if (booted) booted.kill(); };
process.on("exit", putRigAway);

const AUTH_PAGES = [
  ["home", "#/"],
  ["events", "#/events"],
  ["resources", "#/resources"],
  ["people", "#/module/people"],
  ["training", "#/module/training"],
  ["hiring", "#/admin/hiring"],
  ["hiring-staff-application", "#/admin/hiring/staff-application"],
  ["hiring-volunteer-application", "#/admin/hiring/volunteer-application"],
  ["legal", "#/module/legal"],
];
const PUBLIC_PAGES = [
  ["sign-in door", "/"],
  ["accessibility statement (public)", "/accessibility.html"],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickButton(page, pattern) {
  return page.evaluate((src) => {
    const re = new RegExp(src, "i");
    const b = [...document.querySelectorAll("button")].find((x) => re.test((x.textContent || "").trim()));
    if (b) { b.click(); return true; }
    return false;
  }, pattern);
}

async function closeDialogs(p) {
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch { /* already closed */ } }));
  await sleep(400);
}

/* The sign-in, the way ops/a11y.mjs does it: re-seed the build account, fill
 * the real form, accept the Privacy Notice if it is held up, and close the
 * must-change dialog rather than answer it. */
async function signIn(p) {
  const seed = await fetch(`${BASE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "bootstrap", secret: fx.BOOTSTRAP_SECRET, username: "director@wisc.edu", password: fx.DEMO_PASSWORD, replace: true }),
  }).then((r) => r.json());
  if (!seed.ok) throw new Error(`could not re-seed the build account: ${JSON.stringify(seed)}`);
  await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await p.type('input[placeholder="you@wisc.edu"]', "director@wisc.edu");
  await p.click("#btn-signin");
  await sleep(2500);
  await p.type('input[type="password"]', fx.DEMO_PASSWORD);
  if (!(await clickButton(p, "^Sign ?In$"))) throw new Error("the sign-in button was not offered");
  await sleep(2500);
  if (await clickButton(p, "^I agree$")) {
    await p.evaluate(() => { const c = document.querySelector('input[type="checkbox"]'); if (c && !c.checked) c.click(); });
    await clickButton(p, "^I agree$");
    await sleep(2500);
  }
  await closeDialogs(p);
  await sleep(800);
  const signedIn = await p.evaluate(() => !!document.querySelector("header, .shell, #view"));
  if (!signedIn) throw new Error("sign-in did not reach the application");
}

let browser;
try {
  browser = await puppeteer.launch({ executablePath: chromium.executablePath(), args: ["--no-sandbox"] });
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
async function scan(page, name, target) {
  try {
    await page.setViewport({ width: 1280, height: 900 });
    const res = await pa11y(`${BASE}${target}`, {
      browser, page, standard: "WCAG2AA", runners: ["htmlcs"], timeout: 90000, wait: 1200,
    });
    const issues = res.issues.map((i) => ({ code: i.code, type: i.type, message: i.message, selector: i.selector, context: i.context }));
    const findings = issues.filter((i) => !(i.code.endsWith('.NoSuchID') && isRouteLink(i)));
    const routeLinks = issues.length - findings.length;
    report.push({ page: name, target, issues: findings, routeLinks });
    console.log(`${name.padEnd(36)} ${(findings.length ? findings.map((i) => `${i.code}(${i.type})`).join(", ") : "no findings") + (routeLinks ? " [" + routeLinks + " route links classified - see report]" : "")}`);
  } catch (e) {
    unreachable += 1;
    report.push({ page: name, target, issues: [], error: String((e && e.message) || e).split("\n")[0] });
    console.log(`${name.padEnd(36)} COULD NOT SCAN — ${String((e && e.message) || e).split("\n")[0]}`);
  }
}

try {
  const pub = await browser.newPage();
  pub.setDefaultNavigationTimeout(90000);
  for (const [name, target] of PUBLIC_PAGES) await scan(pub, name, target);
  await pub.close().catch(() => {});

  const page = await browser.newPage();
    page.setDefaultNavigationTimeout(90000);
  await signIn(page);
  for (const [name, hash] of AUTH_PAGES) await scan(page, name, `/${hash}`);
  await page.close().catch(() => {});
} catch (e) {
  console.error(`a11y-crosscheck: the run could not complete — ${e.message}`);
  await browser.close().catch(() => {});
  process.exit(1);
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
