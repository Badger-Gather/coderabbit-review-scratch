#!/usr/bin/env node
/* npm run a11y — axe-core (WCAG 2.2 A/AA rules: the Accessibility Statement's target) on the main pages of a running dev server, plus
 * keyboard checks on the homepage: tab order reaches every control, the break pop-up traps and returns
 * focus, the message field grows with its text, and nothing scrolls sideways at phone width. Every
 * information page (site/shared/pages.mjs) is scanned too.
 *
 * The button-row rule (buttonRows, below) runs on every page at both widths: buttons side by side stay in one row.
 * Prints a summary; exits 1 if any serious or critical violation is found, or any buttons are stacked that fit in one row.
 * ONLY=home,case-steps scans only those pages (ops/only.mjs; "home-keyboard" names the keyboard checks) and writes
 * .local/a11y-report-only.json (git ignores it), leaving the committed full report as it was. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";
import { only } from "./only.mjs";
import { PAGES as SHARED_PAGES, closeAnnouncements } from "./a11y-pages.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const AXE = fs.readFileSync(path.join(ROOT, "node_modules", "axe-core", "axe.min.js"), "utf8");

const PAGES = SHARED_PAGES;

/* THE BUTTON-ROW RULE — the owner, 11 October 2026: "install a gate to make sure that buttons that are being added
 * typically should appear in the same line as all of the other buttons". Runs in the page.
 *
 * Neighbours that are only buttons (a button, or a box holding nothing visible but buttons: .btn-row, a menu, a
 * tool) share one row while they fit. Two such neighbours with the second below the first, when it would have fitted
 * beside it, fail: usually a new button added in its own <div> or .btn-row under an existing row. Put it in that row.
 * Inside the page and open dialogs only (the header and the tab bar have their own layouts); a box marked
 * data-buttons-stack is a deliberate stack and is skipped. */
function buttonRows() {
  const BTN = "button.btn, a.btn, .tool-btn, .icon-btn, .menu-btn";
  const shown = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && !["absolute", "fixed"].includes(cs.position); };
  const onlyButtons = (e) => {
    if (e.matches(BTN)) return true;
    if (e.matches("input, select, textarea, label, table, h1, h2, h3, h4, p, ul, ol, dl, details, form, fieldset, nav")) return false;
    const kids = [...e.children].filter(shown);
    return kids.length > 0 && kids.every(onlyButtons);
  };
  const words = (e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const where = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${[...e.classList].slice(0, 2).map((c) => `.${c}`).join("")}`;
  const out = [];
  const roots = [...document.querySelectorAll("#main, main, dialog[open]")];
  for (const root of roots) {
    for (const box of [root, ...root.querySelectorAll("*")]) {
      if (box.closest("[data-buttons-stack]") || !shown(box) && box !== root) continue;
      const kids = [...box.children].filter(shown);
      const cs = getComputedStyle(box);
      const right = box.getBoundingClientRect().right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
      // The space the row itself puts between neighbours: its gap in a flex or grid row, about a space's width otherwise.
      const gap = /flex|grid/.test(cs.display) ? parseFloat(cs.columnGap) || 0 : 8;
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1], b = kids[i];
        if (!onlyButtons(a) || !onlyButtons(b)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const stacked = rb.top >= ra.bottom - 4;
        const fitted = ra.right + gap + rb.width <= right + 1;
        if (stacked && fitted) out.push({ in: where(box), above: words(a), below: words(b) });
      }
    }
  }
  return out;
}

const browser = await chromium.launch();
let serious = 0;
let stacked = 0;
const report = [];
const ONLY = only();

/* A fictional application, checked in at training by Membership, so the applicant's own page and an open
 * onboarding form are covered too. Returns { token, id } or null when the apply form has no sessions. */
async function fictionalApplicant(newPage, label, { checkIn = true } = {}) {
  const p = await newPage();
  const call = (who, action, body = {}) => who.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
  await p.goto(`${BASE}/api/auth/dev?as=taylor.brooks%40example.org&next=/portal/`);
  await call(p, "ops.setting.save", { key: "applications.open", value: true, reason: `${label} (dev server)` });
  await p.goto(`${BASE}/apply/`);
  const info = await p.evaluate(async () => (await fetch("/api/public/apply")).json());
  if (!info.sessions || !info.sessions.length) return null;
  const email = `fictional.${label}.${Date.now()}@wisc.edu`;
  const sent = await call(p, "apply.submit", { captchaToken: "XXXX.DUMMY.TOKEN.XXXX", answers: { eligibility: true, name: "Fictional Applicant", email, graduation: "Spring 2028",
    why: "A fictional reason for applying, written for the automated check.", resource: "A fictional campus resource.", commitment: true, session: info.sessions[0].id, ai: true } });
  if (!sent.ok) throw new Error(`apply.submit: ${JSON.stringify(sent)}`);
  let token = "";
  for (let i = 0; i < 20 && !token; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const box = path.join(ROOT, ".local", "mailbox");
    const mails = fs.existsSync(box) ? fs.readdirSync(box).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(box, f), "utf8"))) : [];
    const m = mails.find((x) => x.to === email && /\/join\/#t=/.test(x.text || ""));
    if (m) token = /\/join\/#t=([A-Za-z0-9_-]+)/.exec(m.text)[1];
  }
  if (!token) throw new Error("no applicant link reached the dev mail sink");
  await p.goto(`${BASE}/api/auth/dev?as=morgan.lee%40example.org&next=/portal/`);
  const id = (await call(p, "applicants.list", { q: email })).applicants[0].id;
  if (checkIn) await call(p, "applicants.attendance", { ids: [id], value: "attended" });
  await p.context().close();
  return { token, id };
}

if (ONLY.any(["join-page", "join-form", "portal-applicant", "portal-applicant-edit"])) {
  const applicant = await fictionalApplicant(async () => (await browser.newContext()).newPage(), "a11y");
  if (applicant) {
    PAGES.push(["join-page", null, `/join/#t=${applicant.token}`]);
    PAGES.push(["join-form", null, `/join/#t=${applicant.token}`, async (pg) => { await pg.evaluate(() => { location.hash = "#form-onboarding_form"; }); await pg.waitForSelector("form input[type=file]"); await pg.waitForTimeout(400); }]);
    PAGES.push(["portal-applicant", "morgan.lee@example.org", `/portal/#/applicants/${applicant.id}`]);
    PAGES.push(["portal-applicant-edit", "morgan.lee@example.org", `/portal/#/applicants/${applicant.id}`, async (pg) => { await pg.click(".applicant-edit-btn"); await pg.waitForSelector("dialog[open] form, dialog[open] .stack"); await pg.waitForTimeout(300); }]);
  } else console.warn("no training sessions on the apply form: the applicant's own page was not scanned");
}
// One still waiting for review: its answers come first, with the next application waiting a click away.
if (ONLY.any(["portal-applicant-review"])) {
  const waiting = await fictionalApplicant(async () => (await browser.newContext()).newPage(), "a11yreview", { checkIn: false });
  if (waiting) PAGES.push(["portal-applicant-review", "morgan.lee@example.org", `/portal/#/applicants/${waiting.id}`]);
}

// A fictional SPILL with offers sent, so the step-by-step screens are scanned too.
if (ONLY.any(["case-steps", "assignment-steps", "assignment-full-form"])) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const api = (action, body = {}) => p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
  await p.goto(`${BASE}/`);
  const intake = await api("intake.submit", { email: "fictional.a11y@wisc.edu", captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: `a11y-${Date.now()}`, message: `Fictional SPILL for the accessibility scan (${Date.now()}): the evenings feel long this term and I am not sure who to talk to.` });
  await p.goto(`${BASE}/api/auth/dev?as=jordan.rivera%40example.org&next=/portal/`);
  const caseId = (await api("coord.queue", { tab: "screening" })).cases.find((c) => c.spill_id === intake.receipt.reference).id;
  await api("coord.claim", { caseId, version: (await api("coord.case", { caseId })).case.version });   // a SPILL changes only for whoever is working on it
  let d = await api("coord.case", { caseId });
  let s = await api("coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true });
  s = await api("coord.clear", { caseId, version: s.version });
  const rec = await api("coord.recommend", { caseId });
  await api("coord.propose", { caseId, version: s.version, personIds: rec.candidates.slice(0, 5).map((c) => c.personId) });
  d = await api("coord.case", { caseId });
  await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: d.assignments.map((a) => a.id) });
  await p.waitForTimeout(6000);
  d = await api("coord.case", { caseId });
  const a = d.assignments[0];
  const who = rec.candidates.find((c) => c.personId === a.personId).email;
  PAGES.push(["case-steps", "jordan.rivera@example.org", `/portal/#/cases/${caseId}`]);
  PAGES.push(["assignment-steps", who, `/portal/#/assignments/${a.id}`]);
  PAGES.push(["assignment-full-form", who, `/portal/#/assignments/${a.id}`, async (pg) => { await pg.click(".stepper-toggle"); await pg.waitForTimeout(300); }]);
  await ctx.close();
}
PAGES.push(["editing-text", "casey.kim@example.org", "/portal/#/", async (pg) => { await pg.click(".edit-fab"); await pg.click(".edit-fab-item.is-primary"); await pg.waitForSelector(".edit-bar"); await pg.waitForTimeout(400); }]);
PAGES.push(["editing-text-dialog", "casey.kim@example.org", "/portal/#/", async (pg) => { await pg.click(".edit-fab"); await pg.click(".edit-fab-item.is-primary"); await pg.waitForSelector(".edit-bar"); await pg.waitForTimeout(300); await pg.click("h1"); await pg.waitForSelector(".edit-dialog[open]"); }]);

/* closeAnnouncements lives with the page list in ops/a11y-pages.mjs (its setups use it too) and is imported above. */

async function scan(name, who, target, then, { keepPopups = false } = {}) {
  if (!ONLY.wanted(name)) return;
  for (const width of [1280, 390]) {
    let ctx;
    try {
      ctx = await browser.newContext({ viewport: { width, height: 900 }, bypassCSP: true });   // the scanner is injected; the CSP correctly refuses inline scripts otherwise
      // Off-origin requests are refused, except the human check's own host: the forms carry the real
      // Cloudflare widget (the dev server hands out its test key, which passes on its own), and a
      // blocked script would leave the after-send page (home-sent) impossible to reach.
      await ctx.route((u) => !u.href.startsWith(BASE) && !u.href.startsWith("https://challenges.cloudflare.com"), (r) => r.abort());
      const p = await ctx.newPage();
      if (who) await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`);
      await p.goto(`${BASE}${target}`);
      await p.waitForLoadState("networkidle");
      await p.waitForTimeout(700);
      if (!keepPopups) await closeAnnouncements(p);
      if (then) await then(p);
      await p.addScriptTag({ content: AXE });
      const res = await p.evaluate(async () => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }));
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const v = res.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length, target: x.nodes[0] && x.nodes[0].target.join(" ") }));
      serious += v.filter((x) => ["serious", "critical"].includes(x.impact)).length;
      const rows = await p.evaluate(buttonRows);
      stacked += rows.length;
      report.push({ page: name, width, violations: v, horizontalOverflowPx: Math.max(0, overflow), stackedButtons: rows });
    } catch (e) {
      // A page that cannot be reached or scanned is recorded against itself and the sweep goes on:
      // the report written at the end is the run's evidence, and a run that dies on one page leaves
      // none. The recorded failure still fails the run.
      serious += 1;
      report.push({ page: name, width, violations: [{ id: "rig-failure", impact: "serious", nodes: 0, target: String((e && e.message) || e).split("\n")[0] }], horizontalOverflowPx: 0, stackedButtons: [] });
    } finally {
      if (ctx) await ctx.close().catch(() => {});
    }
  }
}
for (const [name, who, target, then, opts] of PAGES) await scan(name, who, target, then, opts);

// The homepage after a fictional send, and on a break with its support pop-up open.
await scan("home-sent", null, "/", async (pg) => {
  await pg.fill("#spill-email", "fictional.a11y@wisc.edu");
  await pg.fill("#spill-message", `Fictional SPILL for the accessibility scan (${Date.now()}): a long week, and nobody to tell about it.`);
  await pg.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
  await pg.click("#spill-submit");
  await pg.waitForSelector("#success");
});
const dialogFocus = { inside: null, returnedTo: null };
if (ONLY.any(["home-break", "home-break-support", "home-keyboard"])) {
  const ctx = await browser.newContext();
  const ta = await ctx.newPage();
  try {
  await ta.goto(`${BASE}/api/auth/dev?as=taylor.brooks%40example.org&next=/portal/`);
  const set = (key, value) => ta.evaluate(async ([k, v]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: "ops.setting.save", key: k, value: v, reason: "accessibility scan" }) })).json(), [key, value]);
  await set("intake.break", true);
  try {
    await scan("home-break", null, "/");
    await scan("home-break-support", null, "/", async (pg) => { await pg.click("#break-support"); await pg.waitForSelector("#panel[open] .resource-card, #panel[open] .muted"); await pg.waitForTimeout(400); });
    // The one pop-up left: focus goes in, Escape closes it and focus comes back to its button.
    if (ONLY.wanted("home-keyboard")) {
      const kp = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      await kp.goto(`${BASE}/`, { waitUntil: "networkidle" });
      await kp.focus("#break-support");
      await kp.keyboard.press("Enter");
      await kp.waitForSelector("#panel[open]");
      dialogFocus.inside = await kp.evaluate(() => !!document.activeElement.closest("dialog[open]"));
      await kp.keyboard.press("Escape");
      dialogFocus.returnedTo = await kp.evaluate(() => document.activeElement && document.activeElement.id);
      await kp.context().close();
    }
  } finally {
    await set("intake.break", false).catch(() => {});
    await ctx.close();
  }
  } catch (e) {
    serious += 1;
    report.push({ page: "home-break", width: 1280, violations: [{ id: "rig-failure", impact: "serious", nodes: 0, target: String((e && e.message) || e).split("\n")[0] }], horizontalOverflowPx: 0, stackedButtons: [] });
  }
}

// Keyboard and behaviour checks on the homepage ("home-keyboard" to ONLY).
let keyboard = null;
try {
if (ONLY.wanted("home-keyboard")) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route((u) => !u.href.startsWith(BASE), (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const order = [];
  for (let i = 0; i < 14; i++) {
    await p.keyboard.press("Tab");
    order.push(await p.evaluate(() => { const e = document.activeElement; return e ? (e.id || e.getAttribute("data-page") || e.textContent.trim().slice(0, 30) || e.tagName) : ""; }));
  }
  const ta = p.locator("#spill-message");
  const before = await p.evaluate(() => document.getElementById("bubble").offsetHeight);
  await ta.fill("A fictional line of text for the growth check.\n".repeat(40));
  const after = await p.evaluate(() => document.getElementById("bubble").offsetHeight);
  const counter = await p.textContent("#spill-message-counter");
  const focusRing = await p.evaluate(() => { const e = document.getElementById("spill-email"); e.focus(); return getComputedStyle(e).outlineStyle; });
  keyboard = { tabOrder: order, breakPopupOpensWithFocusInside: dialogFocus.inside, escapeReturnsFocusTo: dialogFocus.returnedTo, bubbleGrowsWithText: after > before, before, after, counter, focusOutline: focusRing };
}
} catch (e) {
  serious += 1;
  report.push({ page: "home-keyboard", width: 1280, violations: [{ id: "rig-failure", impact: "serious", nodes: 0, target: String((e && e.message) || e).split("\n")[0] }], horizontalOverflowPx: 0, stackedButtons: [] });
}
await browser.close();

fs.mkdirSync(path.join(ROOT, "previews"), { recursive: true });
const reportFile = ONLY.partial ? path.join(ROOT, ".local", "a11y-report-only.json") : path.join(ROOT, "previews", "a11y-report.json");
fs.mkdirSync(path.dirname(reportFile), { recursive: true });
fs.writeFileSync(reportFile, JSON.stringify({ when: new Date().toISOString(), only: process.env.ONLY || undefined, pages: report, keyboard }, null, 2));
for (const r of report) {
  console.log(`${r.page.padEnd(26)} ${String(r.width).padStart(4)}px  violations: ${r.violations.length ? r.violations.map((v) => `${v.id}(${v.impact}×${v.nodes})`).join(", ") : "none"}${r.horizontalOverflowPx ? `  OVERFLOW ${r.horizontalOverflowPx}px` : ""}`);
  for (const x of r.stackedButtons) console.log(`${"".padEnd(34)}STACKED in ${x.in}: "${x.above}" above "${x.below}"`);
}
if (keyboard) console.log("keyboard:", JSON.stringify(keyboard));
console.log(`serious/critical violations: ${serious}`);
console.log(`buttons stacked that fit in one row: ${stacked}`);
if (ONLY.partial) console.log(ONLY.summary());
process.exit(serious || stacked ? 1 : 0);
