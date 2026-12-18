#!/usr/bin/env node
/* npm run screens — walk a fictional SPILL through the running dev server and save screenshots of
 * the public homepage, a supporter's assignment, and the SPILLer's private response page.
 *
 *   npm run dev            (in another terminal; fresh data is best: npm run dev -- --fresh)
 *   npm run screens        → previews/screens/{home,supporter,response}-*.png
 *
 * Everything is fictional and goes only to the local mail sink. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const OUT = path.join(ROOT, "previews", "screens");
const MAILBOX = path.join(ROOT, ".local", "mailbox");
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const errors = [];
async function pageFor(email, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route((u) => !u.href.startsWith(BASE), (r) => r.abort());   // never touch outside sites
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${email || "public"}: ${e}`));
  if (email) { await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(email)}&next=/portal/`); await p.waitForLoadState("networkidle"); }
  else await p.goto(`${BASE}/`);
  return p;
}
const api = (p, action, body = {}) => p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
async function shot(p, name, opts = {}) { await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true, ...opts }); }

// 1. Homepage, desktop and phone
for (const [n, vp] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await shot(p, `home-${n}`);
  for (let i = 0; i < 6 && (await p.$("dialog.ann-dialog[open]")); i++) { await p.keyboard.press("Escape"); await sleep(400); }   // announcement pop-ups
  if (n === "phone") { await p.click("#nav-menu-btn"); await sleep(200); await shot(p, "home-phone-menu", { fullPage: false }); }
  for (const page of ["how-it-works", "confidentiality", "get-involved"]) {
    await p.goto(`${BASE}/${page}/`, { waitUntil: "networkidle" });
    await shot(p, `page-${page}-${n}`);
  }
  await ctx.close();
}
// On a break (vacation mode): switched on by the technical administrator, then off again.
{
  const ta = await pageFor("taylor.brooks@example.org");
  await api(ta, "ops.setting.save", { key: "intake.break", value: true, reason: "screenshots" });
  await api(ta, "ops.setting.save", { key: "intake.break_until", value: "2027-01-19", reason: "screenshots" });
  for (const [n, vp] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.route((u) => !u.href.startsWith(BASE), (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await sleep(600);
    await shot(p, `home-break-${n}`);
    await p.click("#break-support"); await p.waitForSelector("#panel[open]"); await sleep(700);
    await shot(p, `home-break-support-${n}`, { fullPage: false });
    await ctx.close();
  }
  await api(ta, "ops.setting.save", { key: "intake.break", value: false, reason: "screenshots" });
  await ta.context().close();
}

// 2. A fictional SPILL through to a sent package
const pub = await pageFor(null);
const intake = await api(pub, "intake.submit", { email: "fictional.screens@wisc.edu", captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: `screens-${Date.now()}`,
  message: `Fictional SPILL for screenshots (${new Date().toISOString()}): I moved into a new apartment and I feel lonely in the evenings, and I am not sure how to make new friends this late in the semester.` });
const rc = await pageFor("jordan.rivera@example.org");
const q = await api(rc, "coord.queue", { tab: "screening" });
const caseId = q.cases.find((c) => c.spill_id === intake.receipt.reference).id;
await api(rc, "coord.claim", { caseId, version: (await api(rc, "coord.case", { caseId })).case.version });   // a SPILL changes only for whoever is working on it
const caseStep = async (name, then) => {
  await rc.goto(`${BASE}/portal/#/cases/${caseId}?r=${Date.now()}`);
  await rc.waitForSelector(".stepper");
  await sleep(500);
  if (then) await then();
  await shot(rc, name);
};
await caseStep("coord-case-screening-desktop");
let d = await api(rc, "coord.case", { caseId });
let s = await api(rc, "coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true });
s = await api(rc, "coord.clear", { caseId, version: s.version });
await caseStep("coord-case-recommend-desktop", async () => { await rc.click(".step-panel:not([hidden]) button:has-text('Recommend supporters')"); await sleep(900); });
const rec = await api(rc, "coord.recommend", { caseId });
await api(rc, "coord.propose", { caseId, version: s.version, personIds: rec.candidates.slice(0, 5).map((c) => c.personId) });
d = await api(rc, "coord.case", { caseId });
await api(rc, "coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: d.assignments.map((a) => a.id) });
await sleep(5000);
d = await api(rc, "coord.case", { caseId });
const people = rec.candidates.slice(0, 5);
await caseStep("coord-case-track-desktop");
const body = (i) => `Fictional response ${i + 1}. Moving somewhere new can make evenings feel long. One small step could be a regular low-pressure activity, like a weekly club meeting or a study group.`;
const next = (p) => p.click(".step-panel:not([hidden]) .step-foot .btn-primary");
for (const [i, a] of d.assignments.slice(0, 3).entries()) {
  const sp = await pageFor(people.find((x) => x.personId === a.personId).email);
  if (i === 0) {
    // One supporter's assignment, step by step.
    await sp.goto(`${BASE}/portal/#/assignments/${a.id}`);
    await sp.waitForSelector(".stepper");
    await shot(sp, "supporter-offer-desktop");
    await next(sp); await sleep(300);
    await shot(sp, "supporter-decide-desktop");
    await api(sp, "supporter.accept", { id: a.id });
    await sp.reload(); await sp.waitForSelector("#response-body");
    await sp.fill("#response-body", body(i));
    await shot(sp, "supporter-write-desktop");
    await next(sp); await sleep(300); await next(sp); await sleep(300);
    await shot(sp, "supporter-check-desktop");
    await sp.click(".stepper-toggle"); await sleep(300);
    await shot(sp, "supporter-fullform-desktop");
    await sp.click(".stepper-toggle"); await sleep(200);
    await sp.setViewportSize({ width: 390, height: 844 }); await sleep(300);
    await shot(sp, "supporter-check-phone", { fullPage: false });
    await sp.setViewportSize({ width: 1280, height: 900 });
  } else {
    await api(sp, "supporter.accept", { id: a.id });
  }
  await api(sp, "supporter.submit", { id: a.id, body: body(i) });
  await api(sp, "supporter.recommend", { id: a.id, items: [{ resourceId: "wisconsin-union-involvement", note: "ways to meet people" }] });
  if (i === 0) {
    await sp.goto(`${BASE}/portal/#/assignments/${a.id}?r=1`);
    await sp.waitForSelector(".stepper"); await sleep(500);
    await shot(sp, "supporter-submitted-desktop");
    await sp.setViewportSize({ width: 390, height: 844 });
    await shot(sp, "supporter-submitted-phone");
  }
  await sp.context().close();
}
await caseStep("coord-case-responses-desktop");
d = await api(rc, "coord.case", { caseId });
for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) await api(rc, "coord.review.approve", { responseId: r.id });
d = await api(rc, "coord.case", { caseId });
const comp = await api(rc, "coord.package.compose", { caseId, version: d.case.version, responseIds: d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3),
  resources: [{ resourceId: "wisconsin-union-involvement", note: "Student organizations meet weekly." }, { resourceId: "mhs-let-s-talk" }], note: "A fictional note from your coordinator." });
await caseStep("coord-package-preview-desktop", async () => { await rc.click(".step-panel:not([hidden]) button:has-text('Preview')"); await sleep(1500); });
const pv = await api(rc, "coord.package.preview", { packageId: comp.packageId });
d = await api(rc, "coord.case", { caseId });
await api(rc, "coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, version: d.case.version });
await caseStep("coord-package-approved-desktop");
d = await api(rc, "coord.case", { caseId });
await api(rc, "coord.package.send", { packageId: comp.packageId, version: d.case.version });
await sleep(5000);
await caseStep("coord-case-sent-desktop");
await caseStep("coord-case-messages-desktop", async () => { await rc.click(".stepper-item:has-text('Messages and history')"); await sleep(300); });
/* The case page's Expand sits in the steps bar's settings menu: open it, then press the toggle. */
const flipFull = async () => { await rc.click(".stepper-menu-btn"); await rc.click(".stepper-toggle"); };
await caseStep("coord-case-fullform-desktop", async () => { await flipFull(); await sleep(400); });
await flipFull();
await rc.setViewportSize({ width: 390, height: 844 });
await caseStep("coord-case-phone");
await rc.context().close();

// 2b. Editing text on the page (a content editor)
{
  const ed = await pageFor("casey.kim@example.org");
  await ed.click(".edit-fab"); await ed.click(".edit-fab-item.is-primary"); await ed.waitForSelector(".edit-bar"); await sleep(600);
  await shot(ed, "editor-onpage-portal-desktop", { fullPage: false });
  await ed.click("h1"); await ed.waitForSelector(".edit-dialog[open]"); await sleep(300);
  await shot(ed, "editor-onpage-dialog-desktop", { fullPage: false });
  await ed.keyboard.press("Escape");
  await ed.click(".edit-bar .btn-primary"); await ed.waitForSelector(".edit-dialog[open]"); await sleep(300);
  await shot(ed, "editor-onpage-list-desktop", { fullPage: false });
  await ed.keyboard.press("Escape");
  await ed.click(".edit-bar button:has-text('Stop editing')"); await sleep(300);
  await ed.goto(`${BASE}/?edit=1`); await ed.waitForSelector(".edit-bar"); await sleep(600);
  await shot(ed, "editor-onpage-home-desktop", { fullPage: false });
  await ed.selectOption("#edit-state", "errors"); await sleep(400);
  await shot(ed, "editor-onpage-home-errors-desktop");
  await ed.goto(`${BASE}/response/?edit=1`); await ed.waitForSelector(".edit-bar"); await sleep(600);
  await shot(ed, "editor-onpage-response-desktop", { fullPage: false });
  await ed.context().close();
}

// 2c. Staff list screens: only looked at, nothing changed
for (const [email, hash, names] of [
  ["jordan.rivera@example.org", "/queue", { desktop: "coord-queue-desktop", phone: "coord-queue-phone" }],
  ["jordan.rivera@example.org", "/triage", { desktop: "coord-triage-desktop" }],
  ["priya.natarajan@example.org", "/leadership", { desktop: "coord-leadership-list-desktop", phone: "coord-leadership-phone" }],
  ["morgan.lee@example.org", "/membership", { desktop: "admin-membership-desktop", phone: "admin-membership-phone" }],
  ["taylor.brooks@example.org", "/ops", { desktop: "admin-ops-health-desktop", phone: "admin-ops-health-phone" }],
  ["taylor.brooks@example.org", "/ops/settings", { desktop: "admin-ops-settings-desktop" }],
  ["casey.kim@example.org", "/content?tab=site", { desktop: "admin-editor-site-desktop", phone: "admin-editor-site-phone" }],
  ["casey.kim@example.org", "/content?tab=theme", { desktop: "admin-editor-theme-desktop", phone: "admin-editor-theme-phone" }],
  ["casey.kim@example.org", "/content?tab=email", { desktop: "admin-editor-email-desktop", phone: "admin-editor-email-phone" }],
]) {
  for (const [n, vp] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    if (!names[n]) continue;
    const p = await pageFor(email, vp);
    await p.goto(`${BASE}/portal/#${hash}`);
    await p.waitForSelector("#page-title"); await sleep(1200);   // the email editor's preview frame never goes network-idle
    await shot(p, names[n], { fullPage: n === "desktop" });
    await p.context().close();
  }
}

// 3. The private response page, from the link in the sink
const finals = fs.readdirSync(MAILBOX).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(MAILBOX, f), "utf8")))
  .filter((m) => m.to === "fictional.screens@wisc.edu" && /responses/i.test(m.subject));
const link = finals.length ? /\/response\/#t=[A-Za-z0-9_-]+/.exec(finals[finals.length - 1].text) : null;
if (link) {
  for (const [n, vp] of [["desktop", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: vp });
    const p = await ctx.newPage();
    await p.goto(`${BASE}${link[0]}`);
    await p.waitForSelector(".reply", { timeout: 10000 });
    if (n === "desktop") console.log("address bar after opening:", p.url());
    await shot(p, `response-${n}`);
    await ctx.close();
  }
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${BASE}/response/#t=expired-or-invalid-link-for-screenshot-0000`);
  await p.waitForTimeout(1500);
  await shot(p, "response-invalid-desktop");
  await ctx.close();
} else {
  console.log("no final email found in .local/mailbox — is the dev server running with its sink?");
}
await browser.close();
console.log(errors.length ? `page errors:\n${errors.join("\n")}` : "no page errors");
console.log(`screenshots in ${path.relative(ROOT, OUT)}/`);
