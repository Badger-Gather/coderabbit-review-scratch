#!/usr/bin/env node
/* npm run click-through — a clickable preview of every screen, built from the running dev server.
 *
 * Walks a fictional SPILL through each role (as ops/screenshots.mjs does), photographs every screen on
 * a desktop and a phone, records where its buttons and links are, and writes previews/click-through/:
 * index.html (open it in a browser and click) and shots/. With --artifact it also writes page.html, the
 * same viewer without the document wrapper, for publishing as a claude.ai artifact.
 *
 *   npm run dev              (in another terminal)
 *   npm run click-through
 *
 * ONLY="case-screen,mail" photographs only the screens whose id contains one of those words (ops/only.mjs), skips the
 * setup only the others need, and writes only.html, so the full index.html stays as it was.
 *
 * Everything is fictional and goes only to the local mail sink. The output is generated, so git ignores it. */

import { trainingLayout } from "./training-layout-check.mjs";
import { recruitmentWizard } from "./recruitment-wizard-check.mjs";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";
import { INFO_PAGES } from "../site/shared/pages.mjs";
import { only } from "./only.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const OUT = path.join(ROOT, "previews", "click-through");
const SHOTS = path.join(OUT, "shots");
const MAILBOX = path.join(ROOT, ".local", "mailbox");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const L = (key) => FIELD_BY_KEY[key].default;   // a button's original wording, to find it on the page
const STAMP = Date.now();
const SPILLER = "fictional.clickthrough@wisc.edu";
const ONLY = only();

const DEVICES = {
  desktop: { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const JOURNEYS = [
  ["spiller", "Writing in"],
  ["break", "On a break"],
  ["supporter", "Student Supporter"],
  ["coordinator", "Response Coordinator"],
  ["admin", "Running SPILL"],
];

const browser = await chromium.launch();
const errors = [];
const pages = new Map();
async function pageFor(who, device) {
  const key = `${who || "public"}:${device}`;
  if (pages.has(key)) return pages.get(key);
  const ctx = await browser.newContext(DEVICES[device]);
  await ctx.route((u) => !u.href.startsWith(BASE), (r) => r.abort());   // never touch outside sites
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${key}: ${e}`));
  if (who) await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`);
  pages.set(key, p);
  return p;
}
async function closeAll(who) {
  for (const d of Object.keys(DEVICES)) {
    const key = `${who || "public"}:${d}`;
    if (pages.has(key)) { await pages.get(key).context().close(); pages.delete(key); }
  }
}
const api = (p, action, body = {}) => p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
async function settle(p) { await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {}); await sleep(350); }
/* The announcement pop-ups a fresh page opens a moment after arriving (lib/announcements.js) cover the page's own
 * controls: close them, one after another, before a screen is photographed or clicked. */
async function closeAnnouncements(p) {
  await sleep(500);
  for (let i = 0; i < 6 && (await p.$("dialog.ann-dialog[open]")); i++) { await p.keyboard.press("Escape"); await sleep(400); }
}

/* ---- one screen: photograph it on each device and record where its links go ---- */
const screens = [];
const byId = new Map();
async function capture(id, o) {
  if (!ONLY.wanted(id)) return;
  let s = byId.get(id);
  if (!s) { s = { id, journey: o.journey, title: o.title, note: o.note, path: (o.path || "").replace(/[?&]r=\d+/, "").replace(/#t=[A-Za-z0-9_-]+/, "#t=…"), shots: {} }; byId.set(id, s); screens.push(s); }   // the path keeps no link token
  for (const device of o.devices || ["desktop", "phone"]) {
    const p = await pageFor(o.who, device);
    if (o.path) { await p.goto(`${BASE}${o.path}`); await settle(p); if (!o.keepPopups) await closeAnnouncements(p); }
    if (o.prep) await o.prep(p, device);
    await sleep(300);
    await p.evaluate(() => window.scrollTo(0, 0));
    const full = o.full !== false;
    const file = `${id}-${device}.jpg`;
    await p.screenshot({ path: path.join(SHOTS, file), type: "jpeg", quality: device === "phone" ? 68 : 80, fullPage: full });
    const size = await p.evaluate((f) => (f ? { w: document.documentElement.scrollWidth, h: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) } : { w: innerWidth, h: innerHeight }), full);
    const links = [];
    for (const [selector, to] of o.links || []) {
      const loc = p.locator(selector);
      const n = await loc.count();
      for (let i = 0; i < n; i++) {
        const el = loc.nth(i);
        if (!(await el.isVisible())) continue;
        const b = await el.boundingBox();
        if (!b || b.width < 2 || b.height < 2) continue;
        const label = await el.evaluate((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 48));
        links.push({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), to, label });
        break;
      }
    }
    s.shots[device] = { file: `shots/${file}`, w: size.w, h: size.h, links };
    if (o.after) await o.after(p, device);
  }
  console.log("captured", id);
}
const fresh = (hash) => `${hash}${hash.includes("?") ? "&" : "?"}r=${STAMP}`;

/* ---- writing in ---- */
// The top bar's pages: not a policy, and not one reached from another page (Alumni, from About: `nav: false`).
const NAV_PAGES = INFO_PAGES.filter((x) => !x.policy && x.nav !== false);
const navLinks = NAV_PAGES.map((x) => [`#nav-links a[href='${x.path}']`, `page-${x.id}`]);
const homeLinks = [["#spill-submit", "sent"], ...navLinks, ["a[href='/confidentiality/']", "page-confidential"], [".login-icon", "signin"], ["#nav-menu-btn", "home-menu"]];
await capture("home", { journey: "spiller", title: "Homepage", note: "Where someone writes their SPILL. The message box reads like a text: Badger SPILL asks, you answer.", path: "/", links: homeLinks });
await capture("home-menu", { journey: "spiller", title: "Menu on a phone", note: "On a phone the links fold into the Menu button.", path: "/", devices: ["phone"], full: false,
  prep: async (p) => { await p.click("#nav-menu-btn"); await sleep(200); }, links: [...navLinks, ["#nav-menu-btn", "home"], [".login-icon", "signin"]] });
for (const x of NAV_PAGES) {
  await capture(`page-${x.id}`, { journey: "spiller", title: L(`home.nav.${x.id}.label`), note: "Each top link is a page of its own, short on purpose: a few cards, then the way back to writing a SPILL.", path: x.path,
    links: [...navLinks, [".site-brand", "home"], [".info-cta-btn", "home"]] });
}
for(const id of ["history","alumni"]) await capture(`page-${id}`,{journey:"spiller",title:L(`panel.${id}.title`),note:"Linked from About.",path:`/${id}/`});
for(const kind of ["question","group"]) await capture(`recruitment-public-${kind}`,{journey:"spiller",title:kind==="group"?"Group training request":"Questions and recruitment updates",note:"Fictional preview; submitting is not part of this capture.",path:"/get-involved/",prep:async(p)=>{
  await p.route("**/api/public/recruitment",r=>r.fulfill({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,captchaSiteKey:"1x00000000000000000000AA"}}));
  await p.reload();await p.waitForSelector(".recruit-options button");await sleep(1000);await closeAnnouncements(p);
  await p.click(kind==="group"?".recruit-group button":".recruit-options section:not(.recruit-group) button");
}});
await capture("training-joined", {journey:"spiller",title:"Training and recruitment",note:"Selected native joined panel, quiet more-dates action and one session application action. Fictional data.",path:"/get-involved/",prep:trainingLayout});
await capture("errors", { journey: "spiller", title: "Something missing", note: "SPILL pressed with nothing filled in: each problem is named next to its field.", path: "/",
  prep: async (p) => { await p.click("#spill-submit"); await sleep(300); }, links: [["#spill-submit", "sent"]] });
await capture("sent", { journey: "spiller", title: "Sent", note: "After sending: your message as a sent text, and the reply with your reference.", path: "/",
  prep: async (p, device) => {
    await p.fill("#spill-email", SPILLER);
    await p.fill("#spill-message", `Fictional SPILL for the click-through (${device}, ${STAMP}): this week has been a lot, and the evenings feel long since I moved. I keep meaning to reach out to someone.`);
    await p.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await p.click("#spill-submit");
    await p.waitForSelector("#success");
  }, links: [[".success-again button", "home"]] });

/* ---- on a break ---- */
if (ONLY.any(["break-home", "break-support"])) {
  const ta = await pageFor("taylor.brooks@example.org", "desktop");
  await api(ta, "ops.setting.save", { key: "intake.break", value: true, reason: "click-through preview" });
  await api(ta, "ops.setting.save", { key: "intake.break_until", value: "2027-01-19", reason: "click-through preview" });
  try {
    await capture("break-home", { journey: "break", title: "On a break", note: "Turned on in Operations › Settings. No message box: nothing can be sent.", path: "/",
      links: [["#break-support", "break-support"]] });
    await capture("break-support", { journey: "break", title: "Support you can reach now", note: "The crisis line and a few open services, in a pop-up rather than a long list on the page.", path: "/", full: false,
      prep: async (p) => { await p.click("#break-support"); await p.waitForSelector("#panel[open]"); await sleep(800); },
      links: [["#panel-close", "break-home"], [`#panel a:has-text("${L("home.break.more")}")`, "page-resources"]] });
  } finally {
    await api(ta, "ops.setting.save", { key: "intake.break", value: false, reason: "click-through preview" });
    // The public page keeps the on-break words in its tab (lib/api.js cachedBundle), so the next visit there would
    // reload itself mid-step when it sees SPILL open again: later public screens start from a fresh page instead.
    await closeAll(null);
  }
}

/* ---- a fictional SPILL from the coordinator's queue to the final email ---- */
const WALK = ["coord-home", "coord-queue", "case-screen", "case-offer", "case-offer-emails", "case-track", "signin", "sup-home", "sup-list", "sup-read",
  "sup-decide", "sup-write", "sup-resources", "sup-check", "sup-full", "sup-done", "case-review", "case-package", "case-preview", "case-approved",
  "case-sent", "case-messages", "coord-triage", "email", "response"];
if (ONLY.any(WALK)) {
  const pub = await pageFor(null, "desktop");
  await pub.goto(`${BASE}/`);
  const intake = await api(pub, "intake.submit", { email: SPILLER, captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: `click-${STAMP}`,
    message: `Fictional SPILL for the click-through (${new Date(STAMP).toISOString()}): I moved into a new apartment and I feel lonely in the evenings, and I am not sure how to make new friends this late in the semester.` });
  const RC = "jordan.rivera@example.org";
  const rc = await pageFor(RC, "desktop");
  const caseId = (await api(rc, "coord.queue", { tab: "screening" })).cases.find((c) => c.spill_id === intake.receipt.reference).id;
  await api(rc, "coord.claim", { caseId, version: (await api(rc, "coord.case", { caseId })).case.version });   // a SPILL changes only for whoever is working on it
  const casePath = () => `/portal/?r=${Date.now()}#/cases/${caseId}`;   // a full load: the steps start fresh
  const inStep = (sel) => `.step-panel:not([hidden]) ${sel}`;
  const stepItem = (key) => `.stepper-item:has-text("${L(key)}")`;

  await capture("coord-home", { journey: "coordinator", title: "Coordinator home", note: "What needs doing, counted by stage.", who: RC, path: fresh("/portal/#/"),
    links: [["a[href^='#/queue']", "coord-queue"], ["a[href='#/triage']", "coord-triage"]] });
  await capture("coord-queue", { journey: "coordinator", title: "Case queue", note: "New SPILLs wait here for screening.", who: RC, path: fresh("/portal/#/queue?tab=screening"),
    links: [[`a[href='#/cases/${caseId}']`, "case-screen"]] });
  await capture("case-screen", { journey: "coordinator", title: "1 · Screen", note: "Read the original, choose urgency and topics, take out identifying details, then clear it for supporters.", who: RC, path: casePath(),
    links: [[inStep(`button:has-text("${L("coord.screen.clear")}")`), "case-offer"]] });
  let d = await api(rc, "coord.case", { caseId });
  let s = await api(rc, "coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true });
  s = await api(rc, "coord.clear", { caseId, version: s.version });
  const rec = await api(rc, "coord.recommend", { caseId });   // before any offer exists: the top five are the ones ticked on the page
  const sendOffers = inStep(".recommend-out .btn-row .btn-primary");
  const sendSaved = inStep(`button:has-text("${L("coord.match.approve")}")`);
  await capture("case-offer", { journey: "coordinator", title: "2 · Offer to supporters", note: "Eligible supporters are listed straight away, in matching order, with the top ones ticked and the reasons beside each.", who: RC, path: casePath(),
    prep: async (p) => { await p.waitForSelector(inStep(".recommend-out table"), { timeout: 10000 }); },
    links: [[sendOffers, "case-offer-emails"]] });
  // Its first visit presses Send (which saves the ticked offers) and then Cancel, so later visits show them saved, not sent.
  await capture("case-offer-emails", { journey: "coordinator", title: "The offer emails", note: "Each supporter’s email exactly as it will arrive, before anything goes. Send, or Cancel to keep the offers saved but unsent.", who: RC, path: casePath(), full: false,
    prep: async (p) => { await p.waitForSelector(`${sendOffers}, ${sendSaved}`, { timeout: 10000 }); await p.click((await p.$(sendSaved)) ? sendSaved : sendOffers); await p.waitForSelector("dialog.mail-preview[open]", { timeout: 10000 }); await sleep(800); },
    after: async (p) => { await p.click('dialog.mail-preview button[value="no"]'); await sleep(1500); },
    links: [['dialog.mail-preview button[value="yes"]', "case-track"], ['dialog.mail-preview button[value="no"]', "case-offer"]] });
  d = await api(rc, "coord.case", { caseId });
  if (!d.assignments.some((a) => a.status === "proposed")) {
    await api(rc, "coord.propose", { caseId, version: d.case.version, personIds: rec.candidates.slice(0, 5).map((c) => c.personId) });
    d = await api(rc, "coord.case", { caseId });
  }
  await api(rc, "coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) });
  await sleep(5000);
  d = await api(rc, "coord.case", { caseId });
  await capture("case-track", { journey: "coordinator", title: "3 · Track decisions", note: "Nothing to do while supporters decide and write: where things stand in one line, then who has accepted, declined or not answered yet, with their deadlines.", who: RC, path: casePath(),
    links: [[stepItem("coord.step.review"), "case-review"]] });

  /* ---- one supporter's assignment, step by step ---- */
  const people = rec.candidates.slice(0, 5);
  const a0 = d.assignments[0];
  const SUP = people.find((x) => x.personId === a0.personId).email;
  const aPath = () => `/portal/?r=${Date.now()}#/assignments/${a0.id}`;
  const body = (i) => `Fictional response ${i + 1}. Moving somewhere new can make evenings feel long. One small step could be a regular low-pressure activity, like a weekly club meeting or a study group.`;
  const nextStep = (p) => p.click(inStep(".step-foot .btn-primary"));
  await capture("signin", { journey: "supporter", title: "Sign in", note: "Staff sign in with their Badger Supports account (this development copy also lists fictional people).", path: "/portal/#/signin",
    links: [[".signin-card .btn-primary", "sup-home"]] });
  await capture("sup-home", { journey: "supporter", title: "Supporter home", note: "New offers and responses due, at a glance.", who: SUP, path: fresh("/portal/#/"),
    links: [["a[href='#/assignments']", "sup-list"]] });
  await capture("sup-list", { journey: "supporter", title: "My assignments", note: "Every offer and response, with its deadline.", who: SUP, path: fresh("/portal/#/assignments"),
    links: [[`a[href='#/assignments/${a0.id}']`, "sup-read"]] });
  await capture("sup-read", { journey: "supporter", title: "1 · Read the SPILL", note: "The screened message only: no name, no address.", who: SUP, path: aPath(),
    links: [[inStep(".step-foot .btn-primary"), "sup-decide"], [".stepper-list li:nth-child(2) .stepper-item", "sup-decide"]] });
  await capture("sup-decide", { journey: "supporter", title: "2 · Accept or decline", note: "Decide by the deadline. Accepting starts the time to respond.", who: SUP, path: aPath(),
    prep: async (p) => { await nextStep(p); await sleep(300); },
    links: [[inStep(`button:has-text("${L("supporter.decision.accept")}")`), "sup-write"], [".stepper-list li:nth-child(1) .stepper-item", "sup-read"], [inStep(".step-foot .btn-secondary"), "sup-read"]] });
  await api(await pageFor(SUP, "desktop"), "supporter.accept", { id: a0.id });
  const supTracker = [[".stepper-list li:nth-child(3) .stepper-item", "sup-write"], [".stepper-list li:nth-child(4) .stepper-item", "sup-resources"], [".stepper-list li:nth-child(5) .stepper-item", "sup-check"], [".stepper-toggle", "sup-full"]];
  const writeIt = async (p) => { await p.waitForSelector("#response-body"); await p.fill("#response-body", body(0)); };
  await capture("sup-write", { journey: "supporter", title: "3 · Write your response", note: "Save a draft as often as you like; nothing is sent until you submit.", who: SUP, path: aPath(),
    prep: writeIt, links: [[inStep(".step-foot .btn-primary"), "sup-resources"], ...supTracker] });
  await capture("sup-resources", { journey: "supporter", title: "4 · Suggest resources", note: "Optional: point the coordinator to resources that might help.", who: SUP, path: aPath(),
    prep: async (p) => { await writeIt(p); await nextStep(p); await sleep(300); },
    links: [[inStep(".step-foot .btn-primary"), "sup-check"], [inStep(".step-foot .btn-secondary"), "sup-write"], ...supTracker] });
  await capture("sup-check", { journey: "supporter", title: "5 · Check and submit", note: "Read it through once more, then submit.", who: SUP, path: aPath(),
    prep: async (p) => { await writeIt(p); await nextStep(p); await sleep(300); await nextStep(p); await sleep(300); },
    links: [[inStep(`button:has-text("${L("supporter.response.submit")}")`), "sup-done"], [inStep(".step-foot .btn-secondary"), "sup-resources"], ...supTracker] });
  await capture("sup-full", { journey: "supporter", title: "The full form", note: "Everything on one page, for anyone who prefers it.", who: SUP, path: aPath(),
    prep: async (p) => { await writeIt(p); await p.click(".stepper-toggle"); await sleep(400); },
    after: async (p) => { await p.click(".stepper-toggle"); await sleep(200); },
    links: [[".stepper-toggle", "sup-write"]] });
  for (const [i, a] of d.assignments.slice(0, 3).entries()) {
    const sp = await pageFor(people.find((x) => x.personId === a.personId).email, "desktop");
    if (i) await api(sp, "supporter.accept", { id: a.id });
    await api(sp, "supporter.submit", { id: a.id, body: body(i) });
    await api(sp, "supporter.recommend", { id: a.id, items: [{ resourceId: "wisconsin-union-involvement", note: "ways to meet people" }] });
  }
  await capture("sup-done", { journey: "supporter", title: "Submitted", note: "The coordinator reviews it before anything reaches the SPILLer.", who: SUP, path: aPath(),
    links: [["a[href='#/assignments']", "sup-list"]] });

  /* ---- back to the coordinator: review, package, send ---- */
  await capture("case-review", { journey: "coordinator", title: "4 · Review responses", note: "Approve each response, or ask for a change.", who: RC, path: casePath(),
    links: [[inStep(`button:has-text("${L("coord.review.approve")}")`), "case-package"]] });
  d = await api(rc, "coord.case", { caseId });
  for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) await api(rc, "coord.review.approve", { responseId: r.id });
  d = await api(rc, "coord.case", { caseId });
  await capture("case-package", { journey: "coordinator", title: "5 · Build the package", note: "Tick the approved responses to include, add any resources, then save the package for one email.", who: RC, path: casePath(),
    links: [[inStep(`button:has-text("${L("coord.package.saveDraft")}")`), "case-preview"]] });
  const comp = await api(rc, "coord.package.compose", { caseId, version: d.case.version, responseIds: d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3),
    resources: [{ resourceId: "wisconsin-union-involvement", note: "Student organizations meet weekly." }, { resourceId: "mhs-let-s-talk" }] });
  await capture("case-preview", { journey: "coordinator", title: "6 · Preview, then approve", note: "Preview first: exactly what the email and the private web page will show. Then approve that exact version.", who: RC, path: casePath(),
    prep: async (p) => { await p.click(inStep(`button:has-text("${L("coord.package.preview")}")`)); await sleep(1500); },
    links: [[inStep(`button:has-text("${L("coord.package.approve")}")`), "case-approved"]] });
  const pv = await api(rc, "coord.package.preview", { packageId: comp.packageId });
  d = await api(rc, "coord.case", { caseId });
  await api(rc, "coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, version: d.case.version });
  await capture("case-approved", { journey: "coordinator", title: "Approved: now send", note: "Approved exactly as previewed. Sending is the one thing left, and it happens once.", who: RC, path: casePath(),
    links: [[inStep(`button:has-text("${L("coord.package.send")}")`), "case-sent"]] });
  d = await api(rc, "coord.case", { caseId });
  await api(rc, "coord.package.send", { packageId: comp.packageId, version: d.case.version });
  await sleep(5000);
  await capture("case-sent", { journey: "coordinator", title: "Sent", note: "Delivered, with the record of what went out.", who: RC, path: casePath(),
    links: [[stepItem("coord.step.messages"), "case-messages"]] });
  await capture("case-messages", { journey: "coordinator", title: "7 · Messages and history", note: "Replies from the SPILLer and every step taken, in order.", who: RC, path: casePath(),
    prep: async (p) => { await p.click(stepItem("coord.step.messages")); await sleep(400); } });
  await capture("coord-triage", { journey: "coordinator", title: "Replies and exceptions", note: "Replies to emails and anything that needs a person's decision.", who: RC, path: fresh("/portal/#/triage") });

  /* ---- the SPILLer's email and private page ---- */
  const finals = fs.readdirSync(MAILBOX).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(MAILBOX, f), "utf8")))
    .filter((m) => m.to === SPILLER && /responses/i.test(m.subject));
  const mail = finals[finals.length - 1];
  const link = mail ? /\/response\/#t=[A-Za-z0-9_-]+/.exec(mail.text) : null;
  if (mail && link) {
    await capture("email", { journey: "spiller", title: "The email with your responses", note: `Subject: “${mail.subject}”. The button opens the private page.`,
      prep: async (p) => { await p.goto(`${BASE}/`); await settle(p); await p.setContent(mail.html); await sleep(500); },
      links: [["a[href*='/response/']", "response"]] });
    await capture("response", { journey: "spiller", title: "Your responses", note: "The private page: the three replies like a text thread, then the resources.", path: link[0],
      prep: async (p) => { await p.waitForSelector(".reply", { timeout: 10000 }); },
      links: [["a[href='/']", "home"]] });
  } else {
    console.log("no final email in .local/mailbox — is the dev server running with its sink?");
  }
}

/* ---- running SPILL ---- */
const TA = "taylor.brooks@example.org", CE = "casey.kim@example.org";
await capture("ops-health", { journey: "admin", title: "Health", note: "Whether mail, the scheduler and intake are healthy (Operations › ⋯ › Health).", who: TA, path: fresh("/portal/#/ops/health"),
  links: [["a[href='#/ops/settings']", "ops-settings"], ["a[href='#/ops/roles']", "ops-roles"]] });
await capture("ops-settings", { journey: "admin", title: "Settings", note: "Where Operations opens, and where the break (vacation mode) is switched on, with its back-on date.", who: TA, path: fresh("/portal/#/ops"),
  links: [["a[href='#/ops/roles']", "ops-roles"]] });
await capture("mail", { journey: "admin", title: "Mail", note: "Tools › Mail: the mail queue, queued open and sent and cancelled folded, beside Held Mail and Reminders.", who: TA, path: fresh("/portal/#/mail") });
await capture("ops-roles", { journey: "admin", title: "Roles & Permissions", note: "Find a permission problem: check a person to see what they can and can’t do, why, and what fixes it; see who can do one thing; or see what SPILL turned away lately. Role confirmations and what each role can do follow.", who: TA, path: fresh("/portal/#/ops/roles"),
  prep: async (p) => { await p.fill("#find-q", "Rowan"); await p.press("#find-q", "Enter"); await p.waitForSelector(".find-name"); await settle(p); },
  links: [["a[href='#/ops/settings']", "ops-settings"]] });
const editorTabs = [["a[href='#/content?tab=site']", "editor-site"], ["a[href='#/content?tab=theme']", "editor-theme"], ["a[href='#/content?tab=email']", "editor-email"]];
await capture("editor-site", { journey: "admin", title: "Website text", note: "Every word on every page, screen by screen, as drafts until published.", who: CE, path: fresh("/portal/#/content?tab=site"), links: editorTabs });
await capture("editor-theme", { journey: "admin", title: "Colours and type", note: "The palette, fonts and sizes, checked for contrast.", who: CE, path: fresh("/portal/#/content?tab=theme"), links: editorTabs });
await capture("editor-email", { journey: "admin", title: "Email templates", note: "Each email, with a live preview.", who: CE, path: fresh("/portal/#/content?tab=email"), links: editorTabs });
await capture("edit-on-page", { journey: "admin", title: "Edit text on the page", note: "Click any word on the homepage to change it.", who: CE, path: "/?edit=1",
  prep: async (p) => { await p.waitForSelector(".edit-bar"); await sleep(500); }, full: false });
await capture("membership", { journey: "admin", title: "Membership", note: "Who holds which SPILL role this year.", who: "morgan.lee@example.org", path: fresh("/portal/#/membership") });
await capture("recruitment-membership", { journey:"admin",title:"Recruitment",note:"Questions, group requests, subscribers and drafts.",who:"morgan.lee@example.org",path:fresh("/portal/#/membership?tab=recruitment") });
await capture("recruitment-director", { journey:"admin",title:"Recruitment approval",note:"Standing automatic approval and custom message review.",who:"priya.natarajan@example.org",path:fresh("/portal/#/membership?tab=recruitment") });
await capture("ops-recruitment", {journey:"admin",title:"Recruitment settings",note:"Configuration in Operations; records stay in Membership.",who:"morgan.lee@example.org",path:fresh("/portal/#/ops/recruitment")});
for(const [flow,stage] of [["contact","cadence"],["contact","review"],["availability","review"],["approval","templates"]])await capture(`recruitment-${flow}-${stage}`,{journey:"admin",title:`Recruitment ${flow}: ${stage}`,note:"Fictional read-only wizard preview; no final save or approval.",who:"priya.natarajan@example.org",path:fresh("/portal/#/ops/recruitment"),prep:p=>recruitmentWizard(p,flow,stage)});
await capture("leadership", { journey: "admin", title: "Leadership review", note: "Flagged SPILLs, which never go back to supporters.", who: "priya.natarajan@example.org", path: fresh("/portal/#/leadership") });

await browser.close();

/* ---- the viewer ---- */
const order = JOURNEYS.map(([id]) => id);
if (ONLY.partial) for (const x of screens) for (const shot of Object.values(x.shots)) shot.links = shot.links.filter((l) => byId.has(l.to));   // only to screens this run has
screens.sort((a, b) => order.indexOf(a.journey) - order.indexOf(b.journey));
const data = JSON.stringify({ journeys: JOURNEYS.map(([id, title]) => ({ id, title })), screens, made: new Date().toISOString().slice(0, 10) }).replace(/</g, "\\u003c");
const { head, body: bodyHtml } = viewer(data);
fs.writeFileSync(path.join(OUT, ONLY.partial ? "only.html" : "index.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n${head}\n</head>\n<body>\n${bodyHtml}\n</body>\n</html>\n`);
if (process.argv.includes("--artifact") && !ONLY.partial) fs.writeFileSync(path.join(OUT, "page.html"), `${head}\n${bodyHtml}\n`);
console.log(errors.length ? `page errors:\n${errors.join("\n")}` : "no page errors");
console.log(`${screens.length} screens → ${path.relative(ROOT, OUT)}/${ONLY.partial ? "only" : "index"}.html`);
if (ONLY.partial) console.log(ONLY.summary());

function viewer(json) {
  const head = `<title>Badger SPILL Click-Through</title>
<style>
:root { --bg: #f3efe8; --panel: #ffffff; --fg: #1f2633; --muted: #5a6273; --line: #d8d1c5; --accent: #1f5a80; --accent-soft: #dce9f2;
  --hot: rgba(214, 51, 132, 0.16); --hot-line: #c2185b; --frame: #1f2633; --chip: #f7f4ef; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #14171d; --panel: #1d2129; --fg: #e8e6e1; --muted: #a3a9b5; --line: #343a46;
  --accent: #8cc4e8; --accent-soft: #23384a; --hot: rgba(240, 120, 180, 0.22); --hot-line: #f48fc0; --frame: #050608; --chip: #252a33; color-scheme: dark; } }
:root[data-theme="dark"] { --bg: #14171d; --panel: #1d2129; --fg: #e8e6e1; --muted: #a3a9b5; --line: #343a46;
  --accent: #8cc4e8; --accent-soft: #23384a; --hot: rgba(240, 120, 180, 0.22); --hot-line: #f48fc0; --frame: #050608; --chip: #252a33; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding-inline: 16px; padding-block: 0 48px; }
.wrap { max-width: 1440px; margin: 0 auto; }
header.top { padding-block: 20px 12px; }
header.top h1 { margin: 0 0 2px; font-size: 1.35rem; }
header.top p { margin: 0; color: var(--muted); }
.bar { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 5; display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center;
  padding-block: 10px; background: var(--bg); border-bottom: 1px solid var(--line); }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.tabs button, .seg button, .nav button, .chip { font: inherit; color: var(--fg); background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; cursor: pointer; min-height: 36px; }
.tabs button[aria-selected="true"], .seg button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--panel); font-weight: 600; }
.seg { display: inline-flex; gap: 4px; margin-left: auto; }
.toggle { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); cursor: pointer; }
.layout { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 20px; padding-top: 16px; align-items: start; }
.side { position: sticky; top: 72px; max-height: calc(100vh - 90px); overflow: auto; }
.side ol { list-style: none; margin: 0; padding: 0; counter-reset: s; }
.side li button { display: flex; gap: 8px; width: 100%; text-align: left; font: inherit; color: var(--fg); background: none; border: 0; border-radius: 10px; padding: 7px 10px; cursor: pointer; }
.side li button::before { counter-increment: s; content: counter(s); color: var(--muted); min-width: 1.4em; }
.side li button:hover { background: var(--chip); }
.side li button[aria-current="true"] { background: var(--accent-soft); font-weight: 600; }
.picker { display: none; width: 100%; font: inherit; color: var(--fg); background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 8px; min-height: 40px; }
.stage { min-width: 0; }
.stage-head { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: flex-start; margin-bottom: 12px; }
.stage-head .what { flex: 1 1 320px; min-width: 0; }
.stage-head h2 { margin: 0 0 2px; font-size: 1.2rem; }
.stage-head p { margin: 0; color: var(--muted); }
.nav { display: flex; gap: 6px; align-items: center; }
.nav .count { color: var(--muted); font-size: 0.9rem; min-width: 4.5em; text-align: center; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 14px; padding: 0; list-style: none; }
.chip { font-size: 0.88rem; padding: 4px 12px; min-height: 32px; background: var(--chip); }
.chip:hover { border-color: var(--hot-line); }
.frame-browser { border: 1px solid var(--line); border-radius: 14px; overflow: hidden; background: var(--panel); box-shadow: 0 18px 44px -24px rgba(0, 0, 0, 0.45); }
.chrome { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid var(--line); background: var(--chip); }
.dots { display: inline-flex; gap: 6px; } .dots i { width: 11px; height: 11px; border-radius: 50%; background: var(--line); display: block; }
.url { flex: 1; min-width: 0; font-size: 0.85rem; color: var(--muted); background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 3px 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.frame-phone { width: min(390px, 100%); margin: 0 auto; border: 12px solid var(--frame); border-radius: 46px; overflow: hidden; background: var(--frame);
  box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.55); }
.frame-phone .viewport { height: min(780px, 72vh); overflow-y: auto; border-radius: 34px; background: #fff; overscroll-behavior: contain; }
.shot { position: relative; line-height: 0; }
.shot img { width: 100%; height: auto; display: block; }
.hot { position: absolute; border: 2px solid transparent; border-radius: 10px; background: transparent; cursor: pointer; padding: 0; }
.hot:hover, .hot:focus-visible, .show-hot .hot, .flash .hot { background: var(--hot); border-color: var(--hot-line); }
.hot:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.flash .hot { animation: pulse 0.9s ease-out; }
@keyframes pulse { from { box-shadow: 0 0 0 0 var(--hot-line); } to { box-shadow: 0 0 0 10px transparent; } }
.foot { color: var(--muted); font-size: 0.85rem; margin-top: 14px; }
kbd { font: inherit; font-size: 0.8rem; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 5px; padding: 0 5px; background: var(--panel); }
@media (max-width: 900px) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .side { display: none; }
  .picker { display: block; margin-bottom: 12px; }
  .seg { margin-left: 0; }
  .bar { position: static; }
  .tabs { flex-wrap: nowrap; overflow-x: auto; width: 100%; padding-bottom: 2px; }
  .tabs button { flex: none; }
}
@media (prefers-reduced-motion: reduce) { .flash .hot { animation: none; } }
</style>`;
  const body = `<div class="wrap">
<header class="top">
  <h1>Badger SPILL click-through</h1>
  <p>Every screen of the site with fictional data. Click the buttons and links in a screen, or use Next. Clicking anywhere else shows what can be clicked.</p>
</header>
<div class="bar">
  <div class="tabs" role="tablist" aria-label="Who is using it" id="tabs"></div>
  <div class="seg" role="group" aria-label="Device">
    <button type="button" data-device="desktop" aria-pressed="true">Desktop</button>
    <button type="button" data-device="phone" aria-pressed="false">Phone</button>
  </div>
  <label class="toggle"><input type="checkbox" id="showhot"> Show clickable spots</label>
</div>
<div class="layout">
  <nav class="side" aria-label="Screens"><ol id="list"></ol></nav>
  <main class="stage">
    <select class="picker" id="picker" aria-label="Screen"></select>
    <div class="stage-head">
      <div class="what"><h2 id="title"></h2><p id="note"></p></div>
      <div class="nav"><button type="button" id="prev" aria-label="Previous screen">← Back</button><span class="count" id="count"></span><button type="button" id="next" aria-label="Next screen">Next →</button></div>
    </div>
    <ul class="chips" id="chips" aria-label="Where you can go from here"></ul>
    <div id="frame"></div>
    <p class="foot"><kbd>←</kbd> <kbd>→</kbd> move between screens. Screens made <span id="made"></span> from the development copy; nothing here is real.</p>
  </main>
</div>
</div>
<script type="application/json" id="data">${json}</script>
<script>
(() => {
  const DATA = JSON.parse(document.getElementById("data").textContent);
  const S = new Map(DATA.screens.map((s) => [s.id, s]));
  const $ = (id) => document.getElementById(id);
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  let device = store.get("ct.device") === "phone" ? "phone" : "desktop";
  let current = null;
  $("made").textContent = DATA.made;
  $("showhot").checked = store.get("ct.hot") === "1";

  const has = (s) => !!s.shots[device];
  const inJourney = (j) => DATA.screens.filter((s) => s.journey === j && has(s));
  const sequence = () => DATA.journeys.flatMap((j) => inJourney(j.id));
  const shotOf = (s) => s.shots[device] || s.shots.desktop || s.shots.phone;

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v === null || v === undefined || v === false) continue; if (k === "onclick") e.addEventListener("click", v); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); }
    for (const k of kids.flat()) if (k) e.append(k);
    return e;
  }

  function drawTabs() {
    const box = $("tabs"); box.replaceChildren();
    for (const j of DATA.journeys) {
      const first = inJourney(j.id)[0];
      if (!first) continue;
      box.append(el("button", { type: "button", role: "tab", "aria-selected": String(current && current.journey === j.id), onclick: () => go(first.id), text: j.title }));
    }
    const on = box.querySelector('[aria-selected="true"]');   // on a phone the tabs scroll sideways
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - 16;
  }
  function drawList() {
    const list = $("list"); list.replaceChildren();
    const picker = $("picker"); picker.replaceChildren();
    for (const j of DATA.journeys) {
      const items = inJourney(j.id);
      if (!items.length) continue;
      const group = el("optgroup", { label: j.title });
      for (const s of items) group.append(el("option", { value: s.id, text: s.title, selected: s === current }));
      picker.append(group);
    }
    for (const s of inJourney(current.journey)) {
      list.append(el("li", {}, el("button", { type: "button", "aria-current": s === current ? "true" : null, onclick: () => go(s.id), text: s.title })));
    }
  }
  function drawFrame() {
    const s = current, shot = shotOf(s);
    const img = el("img", { src: shot.file, alt: s.title + " (" + device + ")", width: shot.w, height: shot.h, loading: "eager" });
    const box = el("div", { class: "shot" + ($("showhot").checked ? " show-hot" : "") }, img);
    for (const l of shot.links) {
      const target = S.get(l.to);
      if (!target || !(target.shots[device] || target.shots.desktop)) continue;
      box.append(el("button", { type: "button", class: "hot", title: (l.label ? l.label + " → " : "") + target.title, "aria-label": "Go to " + target.title + (l.label ? " (" + l.label + ")" : ""),
        style: "left:" + (l.x / shot.w * 100) + "%;top:" + (l.y / shot.h * 100) + "%;width:" + (l.w / shot.w * 100) + "%;height:" + (l.h / shot.h * 100) + "%", onclick: (e) => { e.stopPropagation(); go(l.to); } }));
    }
    box.addEventListener("click", () => { box.classList.remove("flash"); void box.offsetWidth; box.classList.add("flash"); setTimeout(() => box.classList.remove("flash"), 900); });
    const urlText = "badgerspill.org" + (s.path || "/");
    const frame = device === "phone" || !s.shots[device]
      ? el("div", { class: "frame-phone" }, el("div", { class: "viewport", id: "vp" }, box))
      : el("div", { class: "frame-browser" }, el("div", { class: "chrome" }, el("span", { class: "dots", "aria-hidden": "true" }, el("i"), el("i"), el("i")), el("span", { class: "url", text: s.id === "email" ? "Your inbox" : urlText })), box);
    $("frame").replaceChildren(frame);
    const chips = $("chips"); chips.replaceChildren();
    const seen = new Set();
    for (const l of shot.links) {
      const target = S.get(l.to);
      if (!target || seen.has(l.to) || !(target.shots[device] || target.shots.desktop)) continue;
      seen.add(l.to);
      const text = !l.label || l.label === target.title ? target.title : l.label + " → " + target.title;
      chips.append(el("li", {}, el("button", { type: "button", class: "chip", onclick: () => go(l.to), text })));
    }
  }
  function go(id, { push = true } = {}) {
    let s = S.get(id);
    if (!s) return;
    if (!has(s)) { const alt = inJourney(s.journey)[0]; if (alt) s = alt; }
    current = s;
    $("title").textContent = s.title;
    $("note").textContent = s.note || "";
    const seq = sequence(), i = seq.indexOf(s);
    $("count").textContent = (i + 1) + " / " + seq.length;
    $("prev").disabled = i <= 0; $("next").disabled = i >= seq.length - 1;
    drawTabs(); drawList(); drawFrame();
    if (push && location.hash.slice(1) !== s.id) history.replaceState(null, "", "#" + s.id);
    const vp = $("vp"); if (vp) vp.scrollTop = 0;
    const top = $("frame").getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + $("title").getBoundingClientRect().top - 90 });
  }
  const step = (d) => { const seq = sequence(), i = seq.indexOf(current); const n = seq[i + d]; if (n) go(n.id); };
  $("prev").addEventListener("click", () => step(-1));
  $("next").addEventListener("click", () => step(1));
  $("picker").addEventListener("change", (e) => go(e.target.value));
  $("showhot").addEventListener("change", (e) => { store.set("ct.hot", e.target.checked ? "1" : "0"); drawFrame(); });
  for (const b of document.querySelectorAll("[data-device]")) {
    b.addEventListener("click", () => {
      device = b.dataset.device; store.set("ct.device", device);
      for (const x of document.querySelectorAll("[data-device]")) x.setAttribute("aria-pressed", String(x === b));
      go(current.id);
    });
    b.setAttribute("aria-pressed", String(b.dataset.device === device));
  }
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  });
  window.addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id && id !== current.id) go(id, { push: false }); });
  const start = S.get(location.hash.slice(1)) || sequence()[0];
  go(start.id, { push: false });
})();
</script>`;
  return { head, body };
}
