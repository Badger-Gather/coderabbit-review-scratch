/* SEC-008 — walk every address with the report-only CSP on, and count what it would have broken.
 *
 * A Content-Security-Policy is the one header where writing it and shipping it are two different
 * risks. Written from a template it is wrong in ways nobody sees until a member's page is blank;
 * written from a measurement it is only as good as the measurement. So this measures.
 *
 * TWO SURFACES, because they load different things and neither alone is the site:
 *
 *   rig      the REAL built bundle (public/) served by ops/dev.mjs, which parses netlify.toml
 *            and sends its headers — so the policy under test is the one in the file, arriving
 *            the way Netlify will send it. Nothing is injected here at all.
 *   preview  the folded single-file preview, served over HTTP by this script with the SAME
 *            header taken from netlify.toml. It runs the Mock, so screens that need data paint
 *            with data — the rig's throwaway database is nearly empty.
 *
 * WHAT IS COUNTED: every console message a browser emits about the policy, per address, with the
 * directive and the blocked source. Report-only means nothing is blocked; the console line is
 * the whole point.
 *
 *   node docs/audit/2026-08-28/wave0/csp-walk.mjs            both surfaces
 *   node docs/audit/2026-08-28/wave0/csp-walk.mjs --preview  just the preview
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import url from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const args = new Set(process.argv.slice(2));

/* THE POLICY IS READ OUT OF netlify.toml, never restated here. A walk that measured a copy of
   the policy would go green while the deployed one was different — the exact class of defect
   this repo keeps paying for. */
const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
const m = /Content-Security-Policy-Report-Only\s*=\s*"([^"]*)"/.exec(toml);
if (!m) { console.log("netlify.toml carries no Content-Security-Policy-Report-Only — nothing to walk."); process.exit(1); }
const POLICY = m[1];

console.log("SEC-008 — the report-only policy, walked");
console.log("=".repeat(78));
console.log("\nthe policy, as netlify.toml declares it:\n");
for (const d of POLICY.split(";").map((s) => s.trim()).filter(Boolean)) console.log("    " + d);

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "gates", "routes.json"), "utf8"));
const ROUTES = manifest.routes.slice();
console.log(`\n${ROUTES.length} addresses in gates/routes.json\n`);

const ADMIN = "director@wisc.edu";
const RIG_PW = "local-demo-1";
const DEMO_PW = "654321";

/* A console line a browser writes about this policy, and nothing else. Chromium's wording for a
   report-only violation is stable enough to match on, and the raw text is kept either way so a
   changed wording shows up as an unclassified line rather than as silence. */
const CSP_RE = /Content Security Policy|Content-Security-Policy|Refused to (load|execute|apply|connect|frame)/i;

/* W01-8, 29 August 2026 — THE ORIGINS THIS SURFACE ACTUALLY ASKED FOR.
 *
 * The 16:30 run reported `rig: 0` while `www.instagram.com` was still missing from connect-src,
 * and 0 again after it was added. Both numbers were true and neither meant anything: the rig
 * never asked for those origins, so a policy that forbade them could not be violated. A count
 * of violations is only evidence if the loads it is counting actually happened.
 *
 * So every request is recorded by origin, and the third-party origins the policy exists to
 * permit are ASSERTED to have been observed. A zero that means "nothing was loaded" and a zero
 * that means "everything fitted" now read differently. */
const THIRD_PARTY_EXPECTED = ["https://www.instagram.com", "https://lh3.googleusercontent.com"];

async function walk(label, base, password, extraHeaders) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const hits = [];
  const origins = new Set();
  let current = "(boot)";
  page.on("request", (req) => {
    try { origins.add(new URL(req.url()).origin); } catch { /* data: and blob: have none */ }
  });
  page.on("console", (msg) => {
    const t = msg.text();
    if (CSP_RE.test(t)) hits.push({ route: current, text: t.replace(/\s+/g, " ").slice(0, 300) });
  });
  page.on("pageerror", (e) => {
    const t = String(e && e.message);
    if (CSP_RE.test(t)) hits.push({ route: current, text: t.replace(/\s+/g, " ").slice(0, 300) });
  });

  let signedIn = false;
  try {
    await page.goto(base, { timeout: 60000, waitUntil: "domcontentloaded" });
    await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 });
    /* THE HEADER HAS TO BE ARRIVING, or every count below is a count of nothing. Asked of the
       response rather than assumed from the file. */
    const res = await page.request.get(base);
    const got = res.headers()["content-security-policy-report-only"] || "";
    console.log(`  ${label}: the header arrives — ${got ? "yes" : "NO"}`);
    if (got && got.replace(/\s+/g, " ") !== POLICY.replace(/\s+/g, " ")) {
      console.log(`  ${label}: WARNING — the header that arrived is not the one in netlify.toml`);
      console.log(`     arrived: ${got.slice(0, 160)}`);
    }

    if (await page.$("#in-user")) {
      await page.fill("#in-user", ADMIN);
      await page.fill("#in-pass", password);
      await page.click("#btn-signin");
      await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(500);
      if (await page.$("#spot-ov:not(.hide)")) {
        await page.click("#spot-skip").catch(() => {});
        await page.waitForTimeout(300);
      }
    }
    signedIn = await page.evaluate(() => !document.getElementById("in-user")).catch(() => false);
    console.log(`  ${label}: signed in as a director — ${signedIn ? "yes" : "NO — the authenticated addresses below are walked signed out"}`);

    for (const r of ROUTES) {
      current = r;
      try {
        await page.evaluate((h) => { location.hash = h; }, r);
        await page.waitForTimeout(220);
      } catch { /* an address that will not load is the render gate's finding, not this one's */ }
    }
    /* Home last and lingering: the Instagram embed is lazy and only loads when its slot is near
       the viewport, and frame-src is the directive most likely to be wrong. */
    current = "#/home (scrolled, for the embed)";
    await page.evaluate(() => { location.hash = "#/home"; });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)).catch(() => {});
    await page.waitForTimeout(2500);
  } catch (e) {
    console.log(`  ${label}: the walk stopped — ${String(e.message).slice(0, 200)}`);
  }
  await browser.close();
  void extraHeaders;
  return { hits, signedIn, origins: [...origins].sort() };
}

const results = {};

/* ---------- the preview, served over HTTP with the same header ---------- */
if (!args.has("--rig-only")) {
  const PREVIEW = path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
  if (!fs.existsSync(PREVIEW)) {
    console.log("\nthe folded preview is not on disk — run repo/scripts/fold_preview.py first");
  } else {
    const html = fs.readFileSync(PREVIEW);
    const srv = http.createServer((req, res) => {
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy-report-only": POLICY,
      });
      res.end(html);
    });
    await new Promise((r) => srv.listen(8901, "127.0.0.1", r));
    console.log("\n--- the folded preview (the Mock, with data) ---");
    results.preview = await walk("preview", "http://127.0.0.1:8901/", DEMO_PW);
    srv.close();
  }
}

/* ---------- the rig, with the header from netlify.toml as dev.mjs sends it ---------- */
if (!args.has("--preview")) {
  console.log("\n--- the local rig (the real built bundle, the real header) ---");
  const child = spawn("node", [path.join(ROOT, "ops", "dev.mjs"), "--seed"], {
    cwd: ROOT, env: { ...process.env, PORT: "8902", BOOTSTRAP_SECRET: "local-build-key" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => { log += d; });
  child.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 300));
    if (/the site is at/.test(log)) break;
    if (child.exitCode !== null) break;
  }
  if (!/the site is at/.test(log)) {
    console.log("  the rig did not start:\n" + log.slice(-600));
  } else {
    /* W01-8 — GIVE THE RIG SOMETHING THIRD-PARTY TO LOAD, or its count measures nothing.
       ops/dev.mjs --seed creates one super admin and no content, so the rig's database has no
       picture on any allowed host and the img-src sources could never be exercised. An
       announcement carries an image, and adminPostAnnouncement normalises a Drive share link
       into an lh3.googleusercontent.com address — which is the host the policy names and the
       host a member's Home page really loads from. Posted through the site's own action, so
       what the walk then sees is what the site would really render. */
    const call = async (jar, action, payload) => {
      const r = await fetch("http://127.0.0.1:8902/api", {
        method: "POST",
        headers: { "content-type": "application/json", ...(jar.c ? { cookie: jar.c } : {}) },
        body: JSON.stringify({ action, ...payload }),
      });
      const set = r.headers.get("set-cookie");
      if (set) jar.c = set.split(";")[0];
      return r.json();
    };
    const jar = { c: "" };
    const li = await call(jar, "login", { username: ADMIN, password: RIG_PW });
    if (li && li.ok && (await call(jar, "noticeState")).outstanding) await call(jar, "acceptNotice");
    const posted = await call(jar, "adminPostAnnouncement", {
      title: "A picture from an allowed host",
      html: "<p>Seeded by the CSP walk so img-src has something to permit.</p>",
      img: "https://drive.google.com/file/d/1cspWALKseed0000000000000000/view",
    });
    console.log(`  rig seed: announcement with a Drive picture — ${posted && posted.ok ? "posted" : JSON.stringify(posted).slice(0, 160)}`);

    results.rig = await walk("rig", "http://127.0.0.1:8902/", RIG_PW);
  }
  child.kill();
  await new Promise((r) => setTimeout(r, 300));
}

/* ---------- what it found ---------- */
console.log("\n" + "=".repeat(78));
let total = 0;
for (const [label, r] of Object.entries(results)) {
  const byText = new Map();
  for (const h of r.hits) {
    const k = h.text;
    if (!byText.has(k)) byText.set(k, new Set());
    byText.get(k).add(h.route);
  }
  total += r.hits.length;
  console.log(`\n${label}: ${r.hits.length} console line(s) about the policy across ${ROUTES.length} addresses`
    + (r.signedIn ? ", signed in as a director" : ", SIGNED OUT"));
  for (const [text, routes] of byText) {
    console.log(`  · ${text}`);
    console.log(`      on: ${[...routes].slice(0, 8).join("  ")}${routes.size > 8 ? `  (+${routes.size - 8} more)` : ""}`);
  }
}
/* W01-8 · WAS THE COUNT ABOVE SENSITIVE TO ANYTHING? A surface that never asked a third-party
   origin for anything cannot report a violation about it, and that is what "rig: 0" meant on
   28 August. Named per surface, and a missing one is a FAILURE of the walk rather than a
   footnote — the number it would otherwise report is not evidence. */
console.log("\n" + "-".repeat(78));
console.log("what each surface actually requested, and whether the policy's third-party sources were exercised");
let blind = 0;
for (const [label, r] of Object.entries(results)) {
  const third = (r.origins || []).filter((o) => !o.includes("127.0.0.1") && !o.startsWith("file:"));
  console.log(`\n${label}: ${third.length ? third.join("  ") : "(no third-party origin was requested at all)"}`);
  for (const want of THIRD_PARTY_EXPECTED) {
    const seen = (r.origins || []).includes(want);
    if (!seen) blind++;
    console.log(`  ${seen ? "observed " : "NOT SEEN "} ${want}${seen ? "" : "  — this surface's count says nothing about that source"}`);
  }
}

console.log(`\nTOTAL: ${total} violation line(s). ${total === 0
  ? "The policy did not object to anything the site does on either surface."
  : "Every one is named above with the address it happened on."}`);
if (blind) {
  console.log(`\n${blind} surface/source pair(s) were NEVER REQUESTED. A zero over a source that was`);
  console.log("never asked for is not a measurement. Fix the seed or the walk before believing the count.");
}
console.log("\nThis is report-only. Nothing was blocked on either surface, and nothing about this");
console.log("walk says what a member's browser extensions will do. It says the site's own");
console.log("resources fit the policy.");
void execFileSync;
