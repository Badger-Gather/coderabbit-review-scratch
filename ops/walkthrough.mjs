#!/usr/bin/env node
/* npm run walkthrough — screen-by-screen walkthroughs of four journeys, from the website to the emails.
 *
 *   1. Sending a SPILL and receiving the responses
 *   2. A Student Supporter's application and onboarding, to the "registered Student Supporter" email
 *   3. What a Response Coordinator (and, for a flagged SPILL, an Associate Director) does
 *   4. A Student Supporter responding to a SPILL
 *
 * Needs a FRESH development copy (the captions name SPILL-0001 and PRAC-0001):
 *   npm run dev -- --fresh     (in another terminal)
 *   npm run walkthrough
 * SPILL_BASE and FAKE_INTRANET_PORT point it at another development copy, as they point the dev server.
 * Writes a new folder, walkthrough-<YYYY-MM-DD>, in _work/badger-spill/ beside the repositories and outside all of them,
 * so nothing it makes can be committed or published: shots/*.jpg and index.html (open it in a browser, or publish it
 * with its shots/ folder as a private claude.ai page). WALKTHROUGH_OUT names another folder. It never deletes: a second
 * run on the same day writes walkthrough-<date>-2. Everything is fictional and every email goes only to the local mail
 * sink. Set PW_CHROMIUM to a Chromium binary if Playwright's own browser isn't installed. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const INTRANET = `http://127.0.0.1:${process.env.FAKE_INTRANET_PORT || 8899}`;   // the dev server's stand-in Connect
/* Generated output goes in the nearest _work folder above the repository, in a folder named for the repository; with
 * none, the run stops rather than write inside the repository. An existing folder is never reused or emptied. */
function outDir() {
  if (process.env.WALKTHROUGH_OUT) return path.resolve(process.env.WALKTHROUGH_OUT);
  let dir = path.dirname(ROOT);
  while (!fs.existsSync(path.join(dir, "_work"))) {
    if (path.dirname(dir) === dir) { console.error("No _work folder above the repository: set WALKTHROUGH_OUT to the folder to write into."); process.exit(1); }
    dir = path.dirname(dir);
  }
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());   // YYYY-MM-DD
  const first = path.join(dir, "_work", path.basename(ROOT), `walkthrough-${day}`);
  let out = first;
  for (let n = 2; fs.existsSync(out); n++) out = `${first}-${n}`;
  return out;
}
const OUT = outDir();
const SHOTS = path.join(OUT, "shots");
const MAILBOX = path.join(ROOT, ".local", "mailbox");
const T0 = Date.now();   // --fresh keeps .local/mailbox, so only mail sent during this run counts
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const L = (key) => FIELD_BY_KEY[key].default;
const inStep = (sel) => `.step-panel:not([hidden]) ${sel}`;
const stepItem = (key) => `.stepper-item:has-text("${L(key)}")`;

const JOURNEYS = {
 "spill": {
  "title": "Sending a SPILL",
  "intro": "A student writes in on the homepage and, a few days later, gets three written responses and resources by email.",
  "steps": [
   {
    "f": "1-01-home-phone",
    "who": "Student",
    "h": "The homepage on a phone",
    "c": "The message box is the page. Only wisc.edu and badgersupports.org addresses are accepted, and the server checks that."
   },
   {
    "f": "1-02-home-filled",
    "who": "Student",
    "h": "Writing the SPILL",
    "c": "They enter their wisc.edu address and message, tick the CAPTCHA, and press SPILL. No attachments."
   },
   {
    "f": "1-03-sent",
    "who": "Student",
    "h": "Sent",
    "c": "The page shows their message as a sent text and gives them their reference, SPILL-0001."
   },
   {
    "f": "1-04-email-confirmation",
    "who": "Email",
    "h": "Confirmation email",
    "c": "Goes out right away. It says a coordinator will read it first and that a private link will follow."
   },
   {
    "f": "3-11-final-email-preview",
    "who": "Response Coordinator",
    "h": "Behind the scenes: the final send",
    "c": "After screening, offers, three supporter responses and review (all in the next tabs), the coordinator sees the exact email before pressing Send. It can only go once."
   },
   {
    "f": "1-05-email-final",
    "who": "Email",
    "h": "The responses email",
    "c": "All three approved responses and the chosen resources arrive in one email, with a button to read them on the site."
   },
   {
    "f": "1-06-response-page",
    "who": "Student",
    "h": "The private response page",
    "c": "The same three responses and resources. The link works for 30 days and only for the inbox it was sent to."
   },
   {
    "f": "1-07-response-phone",
    "who": "Student",
    "h": "The private page on a phone",
    "c": "Replies read like a text thread."
   },
   {
    "f": "3-16-triage",
    "who": "Response Coordinator",
    "h": "If the student replies",
    "c": "A reply to the final email lands in Replies & Exceptions for a coordinator. Nothing goes back to supporters and no new round starts. (This screen is empty because no reply was sent in the test.)"
   }
  ]
 },
 "apply": {
  "title": "Applying and onboarding",
  "intro": "One applicant, Riley, from the Get Involved page to the “registered Student Supporter” email. Six stages: application, training, forms, Connect account, practice SPILL, activation.",
  "steps": [
   {
    "f": "2-01-get-involved",
    "who": "Applicant",
    "h": "Get Involved",
    "c": "The public page lists the training sessions and links to the application."
   },
   {
    "f": "2-02-apply-start",
    "who": "Applicant",
    "h": "Application, step 1 of 5",
    "c": "Eligibility confirmation. Answers stay in that browser tab until sent."
   },
   {
    "f": "2-03-apply-about",
    "who": "Applicant",
    "h": "Step 2: About you",
    "c": "Name, pronouns, wisc.edu email, phone, graduation term."
   },
   {
    "f": "2-04-apply-application",
    "who": "Applicant",
    "h": "Step 3: Your application",
    "c": "Two written answers."
   },
   {
    "f": "2-05-apply-commitment",
    "who": "Applicant",
    "h": "Step 4: Commitment and training",
    "c": "They confirm the commitment and RSVP for one training session."
   },
   {
    "f": "2-06-apply-finish",
    "who": "Applicant",
    "h": "Step 5: All finished",
    "c": "AI-use confirmation, optional comments, CAPTCHA, Send."
   },
   {
    "f": "2-07-apply-done",
    "who": "Applicant",
    "h": "Application sent",
    "c": "The page says a private onboarding link is on its way."
   },
   {
    "f": "2-08-email-0",
    "who": "Email",
    "h": "Invited to training",
    "c": "With “New applications” set to auto, everyone is invited to the session they chose at once. On manual, this waits for Membership to press Invite."
   },
   {
    "f": "2-09-join-invited",
    "who": "Applicant",
    "h": "Their private onboarding page",
    "c": "The six-step path, their session (changeable), forms that open after training, and a withdraw button."
   },
   {
    "f": "2-10-membership-applicant-before",
    "who": "Membership Coordinator",
    "h": "Membership sees the applicant",
    "c": "One page per applicant: the journey, the next step and who acts, details, checklist, every email sent and its ID."
   },
   {
    "f": "2-11-training-checkin",
    "who": "Membership Coordinator",
    "h": "Training check-in",
    "c": "At the session, Membership ticks who came and presses Came (or Missed)."
   },
   {
    "f": "2-12-checkin-email-preview",
    "who": "Membership Coordinator",
    "h": "Check the email before it goes",
    "c": "Every action that emails someone shows the email first. Send, Hold in Mail Queue, or Cancel."
   },
   {
    "f": "2-14-email-forms-open",
    "who": "Email",
    "h": "Forms are open",
    "c": "Sent when they are marked as came."
   },
   {
    "f": "2-15-join-forms-open",
    "who": "Applicant",
    "h": "Onboarding page after training",
    "c": "Training done; three forms to fill in."
   },
   {
    "f": "2-16-form-0",
    "who": "Applicant",
    "h": "Form 1: Coverage & Comfort",
    "c": "Comfort with each SPILL topic. Matching uses these answers. (Top of the form shown.)"
   },
   {
    "f": "2-16-form-1",
    "who": "Applicant",
    "h": "Form 2: Resource Experience",
    "c": "Which campus resources they know. (Top of the form shown.)"
   },
   {
    "f": "2-16-form-2",
    "who": "Applicant",
    "h": "Form 3: Onboarding Form",
    "c": "Signed agreement upload, WIN group, Wiscard digits, and the profile Connect starts with. (Top of the form shown.)"
   },
   {
    "f": "2-17-join-forms-done",
    "who": "Applicant",
    "h": "Forms in",
    "c": "The last form triggers the Connect account request. The Set Up My Account button glows."
   },
   {
    "f": "2-18-email-connect",
    "who": "Email",
    "h": "Connect account is ready",
    "c": "They choose a password, then sign in to the SPILL portal with it."
   },
   {
    "f": "2-19-ai-policy",
    "who": "Trainee",
    "h": "AI Policy",
    "c": "Before they can accept a practice SPILL or a real one, they agree to the AI Policy in the portal."
   },
   {
    "f": "2-23-riley-today-practice",
    "who": "Trainee",
    "h": "Their portal Today",
    "c": "Their path shows Practice SPILL as the current step."
   },
   {
    "f": "2-20-practice-send-preview",
    "who": "Membership Coordinator",
    "h": "Send a practice SPILL",
    "c": "Membership ticks ready trainees, picks the scenario, reviewing coordinator and deadline policy, previews, then sends."
   },
   {
    "f": "2-22-email-practice",
    "who": "Email",
    "h": "Your Practice SPILL",
    "c": "A practice ID (PRAC-0001), separate from real SPILL numbers. 12 hours to accept, then 24 hours to respond."
   },
   {
    "f": "2-24-practice-read",
    "who": "Trainee",
    "h": "Practice SPILL in the portal",
    "c": "The same five steps as a real assignment: read, accept, write, suggest resources, submit."
   },
   {
    "f": "2-25b-email-practice-accepted",
    "who": "Email",
    "h": "Practice accepted",
    "c": "Confirms the response deadline."
   },
   {
    "f": "2-25-practice-submitted",
    "who": "Trainee",
    "h": "Practice response submitted",
    "c": "It now waits for the reviewing coordinator."
   },
   {
    "f": "2-26-practice-review-list",
    "who": "Response Coordinator",
    "h": "Practice review queue",
    "c": "Submitted practice responses are listed first."
   },
   {
    "f": "2-27-practice-review-approve",
    "who": "Response Coordinator",
    "h": "Review the practice response",
    "c": "Approve or ask for a revision, write feedback, preview the email, then send. Nothing goes until it is approved."
   },
   {
    "f": "2-28-email-practice-approved",
    "who": "Email",
    "h": "Practice approved",
    "c": "It says Membership still has to approve activation. It does not say “registered”."
   },
   {
    "f": "2-29-ready-to-activate",
    "who": "Membership Coordinator",
    "h": "Ready to activate",
    "c": "Every checklist item is met, so Approve Activation is enabled."
   },
   {
    "f": "2-30-activation-confirm",
    "who": "Membership Coordinator",
    "h": "Approve activation",
    "c": "Activation is Membership’s decision. It issues the supporter ID."
   },
   {
    "f": "2-32-email-registered",
    "who": "Email",
    "h": "You’re a registered Student Supporter!",
    "c": "Sent only after Membership activates them."
   },
   {
    "f": "2-33-new-supporter-today",
    "who": "Student Supporter",
    "h": "Their first Today as a supporter",
    "c": "Real SPILL offers will now arrive here and by email."
   }
  ]
 },
 "coord": {
  "title": "What a coordinator does",
  "intro": "The Response Coordinator’s screens, plus the leadership review an Associate Director handles when a SPILL is flagged. Membership tasks are in the Applying tab.",
  "steps": [
   {
    "f": "3-01-today",
    "who": "Response Coordinator",
    "h": "Today",
    "c": "Everything that needs them, as one list, with one button per item. Urgent work sits on top."
   },
   {
    "f": "3-02-queue",
    "who": "Response Coordinator",
    "h": "Case Queue",
    "c": "Tabs: Screening, In Progress, Final Packages, Overdue, Sent & Closed, Flagged."
   },
   {
    "f": "3-03-screen",
    "who": "Response Coordinator",
    "h": "Step 1 of 7: Screen",
    "c": "Read the original, set urgency and topics, remove identifying details from the version supporters see, tick reviewed, then Clear for Student Supporters, or Flag for Leadership Review."
   },
   {
    "f": "3-04-offer-recommend",
    "who": "Response Coordinator",
    "h": "Step 2: Offer to supporters",
    "c": "Eligible supporters ranked by the matching rules, with the reason for each. The top five are ticked."
   },
   {
    "f": "3-05-offer-email-preview",
    "who": "Response Coordinator",
    "h": "Approve and send offers",
    "c": "Each supporter’s offer email shown first. Nothing is sent before this approval."
   },
   {
    "f": "3-06-track",
    "who": "Response Coordinator",
    "h": "Step 3: Track decisions",
    "c": "Who accepted, declined or has not answered, with deadlines. Cancel, change a deadline, or send a reminder per supporter."
   },
   {
    "f": "3-07-review",
    "who": "Response Coordinator",
    "h": "Step 4: Review responses",
    "c": "Approve each response, request a revision with feedback, or mark it not usable."
   },
   {
    "f": "3-08-package",
    "who": "Response Coordinator",
    "h": "Step 5: Build the package",
    "c": "Tick exactly three approved responses and add resources. Supporters’ suggestions are offered, never added automatically."
   },
   {
    "f": "3-09-preview",
    "who": "Response Coordinator",
    "h": "Step 6: Preview, then approve",
    "c": "Approve that exact version. Any change afterwards needs a new approval."
   },
   {
    "f": "3-10-approved",
    "who": "Response Coordinator",
    "h": "Approved: ready to send",
    "c": "Sending is the one step left."
   },
   {
    "f": "3-12-sent",
    "who": "Response Coordinator",
    "h": "Sent and closed",
    "c": "The SPILL closes when the final email goes."
   },
   {
    "f": "3-13-messages",
    "who": "Response Coordinator",
    "h": "Step 7: Messages and history",
    "c": "Every email for this SPILL with its ID and whether the mail service accepted it."
   },
   {
    "f": "3-16-triage",
    "who": "Response Coordinator",
    "h": "Replies & Exceptions",
    "c": "Student replies after delivery and supporter emails that could not be filed."
   },
   {
    "f": "3-15-queue-flagged",
    "who": "Response Coordinator",
    "h": "Flagging a SPILL",
    "c": "Flagging is immediate and final: offers are held, supporters lose access, queued mail stops."
   },
   {
    "f": "3-20-email-leadership-alert",
    "who": "Email",
    "h": "Leadership alert",
    "c": "Both Associate Directors get the SPILL ID, time and a link only. No message text."
   },
   {
    "f": "3-21-leadership-list",
    "who": "Associate Director",
    "h": "Leadership Review",
    "c": "Flagged SPILLs, with UHS consultation and Student of Concern status."
   },
   {
    "f": "3-22-leadership-case",
    "who": "Associate Director",
    "h": "One flagged SPILL",
    "c": "Assign yourself, record the UHS advisor consultation, show the submitter email only if needed (recorded), open the Student of Concern form, record a disposition and close. It never returns to supporters."
   },
   {
    "f": "3-19-settings",
    "who": "Coordinator",
    "h": "Operations › Settings",
    "c": "Guided changes such as pausing new SPILLs (on a break), Finals mode, offer counts and reminder timing."
   }
  ]
 },
 "support": {
  "title": "Responding to a SPILL",
  "intro": "A Student Supporter, Alex, from the offer email to a submitted response and a revision request.",
  "steps": [
   {
    "f": "4-01-email-offer",
    "who": "Email",
    "h": "You’ve been offered a SPILL",
    "c": "The screened message, the decision deadline (12 hours), and the response window once accepted. They can reply ACCEPT or DECLINE, or use the portal."
   },
   {
    "f": "4-02-today",
    "who": "Student Supporter",
    "h": "Today",
    "c": "The offer, with its deadline."
   },
   {
    "f": "4-03-assignments",
    "who": "Student Supporter",
    "h": "My Assignments",
    "c": "Every offer and response with its deadline."
   },
   {
    "f": "4-04-read",
    "who": "Student Supporter",
    "h": "Step 1 of 5: Read the SPILL",
    "c": "The screened version only: no name, no address."
   },
   {
    "f": "4-05-decide",
    "who": "Student Supporter",
    "h": "Step 2: Accept or decline",
    "c": "Accepting starts the response clock: 24 hours, 36 if offered between midnight and 8 a.m., 48 in Finals mode."
   },
   {
    "f": "4-10-email-after-0",
    "who": "Email",
    "h": "Accepted",
    "c": "Confirms the response deadline. They can write in the portal or reply to this email."
   },
   {
    "f": "4-06-write",
    "who": "Student Supporter",
    "h": "Step 3: Write your response",
    "c": "Drafts save to SPILL, not the device."
   },
   {
    "f": "4-07-resources",
    "who": "Student Supporter",
    "h": "Step 4: Suggest resources (optional)",
    "c": "Recommendations go to the coordinator, who makes the final choice."
   },
   {
    "f": "4-08-check",
    "who": "Student Supporter",
    "h": "Step 5: Check and submit",
    "c": "Read it once more, then submit."
   },
   {
    "f": "4-09-submitted",
    "who": "Student Supporter",
    "h": "Submitted",
    "c": "The coordinator reviews it before anything reaches the student."
   },
   {
    "f": "4-11-email-revision",
    "who": "Email",
    "h": "Revision requested",
    "c": "Sent when the coordinator asks for a change, with their feedback."
   },
   {
    "f": "4-12-revision-requested",
    "who": "Student Supporter",
    "h": "Revising",
    "c": "The feedback is shown above the response. Both versions are kept."
   }
  ]
 }
};

/* ---------------- browser helpers ---------------- */
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const errors = [];
const ctxs = new Map();
async function page(who, device = "desktop") {
  const key = `${who || "public"}:${device}`;
  if (ctxs.has(key)) return ctxs.get(key);
  const opts = device === "phone" ? { viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };
  const ctx = await browser.newContext(opts);
  await ctx.route((u) => !u.href.startsWith(BASE) && !u.href.startsWith(INTRANET), (r) => r.abort());   // never touch outside sites
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${key}: ${e}`));
  if (who) await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`);
  ctxs.set(key, p);
  return p;
}
async function closePopups(p) {
  for (let i = 0; i < 6; i++) {
    const d = await p.$("dialog[open].ann-dialog, dialog[open][class*='ann']");
    if (!d) break;
    const b = await d.$("button[value='close'], .ann-close, button[aria-label*='lose'], button:has-text('Close'), button:has-text('Got it'), button:has-text('OK')");
    if (b) await b.click().catch(() => {}); else await p.keyboard.press("Escape");
    await sleep(400);
  }
}
async function go(p, where, ms = 1200) { await p.goto(`${BASE}${where}`); await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {}); await sleep(ms); await closePopups(p); }
const sizes = {};
async function shot(p, name, { full = true } = {}) {
  await closePopups(p);
  if (full) { await p.evaluate(() => window.scrollTo(0, 0)); await sleep(250); }
  // A full page is taken by making the window as tall as the page: Chromium's own full-page capture leaves sandboxed
  // email-preview frames blank.
  const vp = p.viewportSize();
  if (full) { const h = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)); await p.setViewportSize({ width: vp.width, height: Math.min(h, 9000) }); await sleep(900); }
  const buf = await p.screenshot({ path: path.join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 74 });
  if (full) await p.setViewportSize(vp);
  sizes[name] = jpegSize(buf);
  console.log("shot", name);
}
const api = (p, action, body = {}) => p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
function mails(to) {
  return fs.readdirSync(MAILBOX).filter((f) => f.endsWith(".json") && parseInt(f, 10) >= T0).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(MAILBOX, f), "utf8"))).filter((m) => !to || m.to === to);
}
async function mailWait(to, test, ms = 15000) {   // the worker sends on its own tick, so a fixed sleep can look too early
  for (const end = Date.now() + ms; ; await sleep(500)) { const m = mails(to).find(test); if (m || Date.now() > end) return m; }
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function mailShot(name, m) {
  if (!m) { console.log("no email for", name); return; }
  const p = await page(null, "desktop");
  await p.goto(`${BASE}/robots.txt`);
  await p.setViewportSize({ width: 760, height: 900 });
  await p.setContent(`<div style="font:14px system-ui;padding:14px 18px;border-bottom:1px solid #ddd;background:#f7f7f7"><div><b>From:</b> ${esc(m.from)}</div><div><b>To:</b> ${esc(m.to)}</div><div><b>Subject:</b> ${esc(m.subject)}</div></div>${m.html || `<pre>${esc(m.text)}</pre>`}`);
  await sleep(500);
  const buf = await p.screenshot({ path: path.join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 74, fullPage: true });
  sizes[name] = jpegSize(buf);
  await p.setViewportSize({ width: 1280, height: 860 });
  console.log("mail", name, "|", m.subject);
}
function jpegSize(b) {   // width and height from the JPEG's frame header
  for (let i = 2; i < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + len; }
  return { w: 1280, h: 860 };
}
const confirmYes = async (p) => { await p.waitForSelector("dialog[open] button[value=yes]", { timeout: 10000 }); await sleep(400); await p.click("dialog[open] button[value=yes]"); await sleep(2000); };
/* Fills every empty field on a form with fictional answers: text, choices, checkboxes, selects and file uploads. */
const PDF = path.join(OUT, "fictional.pdf");
fs.writeFileSync(PDF, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
async function fillAll(p, scope) {
  for (const f of await p.$$(`${scope} input[type=file]`)) await f.setInputFiles(PDF).catch(() => {});
  await sleep(1500);
  await p.evaluate((scope) => {
    const root = document.querySelector(scope) || document;
    const fire = (el) => { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    for (const el of root.querySelectorAll("input[type=text],input:not([type]),input[type=email],input[type=tel],input[type=number],input[type=date],textarea")) {
      if (el.value || el.readOnly || el.disabled || el.offsetParent === null) continue;
      el.value = el.type === "date" ? "2026-10-23" : el.type === "number" ? "3" : el.type === "email" ? "fictional.applicant@wisc.edu" : el.type === "tel" ? "608-555-0100" : el.tagName === "TEXTAREA" ? "Fictional answer for the walkthrough." : "Fictional";
      fire(el);
    }
    const radios = new Set();
    for (const el of root.querySelectorAll("input[type=radio]")) { if (radios.has(el.name)) continue; radios.add(el.name); if (![...root.querySelectorAll(`input[name="${el.name}"]`)].some((x) => x.checked)) el.click(); }
    const boxes = new Set();
    for (const el of root.querySelectorAll("input[type=checkbox]")) { const k = el.name || el.id; if (el.checked) { boxes.add(k); continue; } if (el.name && boxes.has(k)) continue; boxes.add(k); el.click(); }
    for (const el of root.querySelectorAll("select")) if (!el.value && el.options.length > 1) { el.selectedIndex = 1; fire(el); }
  }, scope);
  const w = await p.$("[id$=-wiscard]"); if (w) await w.fill("000000");
  await sleep(300);
}

/* ================= 1. a SPILL is written, and the coordinator offers it ================= */
const SPILLER = "fictional.spiller@wisc.edu";
{
  const ph = await page(null, "phone");
  await go(ph, "/"); await shot(ph, "1-01-home-phone", { full: false });
  const p = await page(null);
  await go(p, "/");
  await p.fill("#spill-email", SPILLER);
  await p.fill("#spill-message", "Fictional SPILL for the walkthrough: I moved into a new apartment this semester and the evenings feel really long. I'm not sure how to make friends this late in the term, and I keep meaning to reach out to someone.");
  await p.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
  await shot(p, "1-02-home-filled");
  await p.click("#spill-submit"); await p.waitForSelector("#success"); await sleep(1000);
  await shot(p, "1-03-sent");
  await sleep(2500);
  await mailShot("1-04-email-confirmation", mails(SPILLER)[0]);
}
const RC = "jordan.rivera@example.org";
const rc = await page(RC);
await go(rc, "/portal/#/"); await shot(rc, "3-01-today");
await go(rc, "/portal/#/queue?tab=screening"); await shot(rc, "3-02-queue");
const queue = await api(rc, "coord.queue", { tab: "screening" });
const caseId = queue.cases[queue.cases.length - 1].id;
await api(rc, "coord.claim", { caseId, version: (await api(rc, "coord.case", { caseId })).case.version });
const casePath = () => `/portal/?r=${Date.now()}#/cases/${caseId}`;
await go(rc, casePath()); await shot(rc, "3-03-screen");
let d = await api(rc, "coord.case", { caseId });
const screened = await api(rc, "coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original.replace("this semester", "recently"), reviewed: true });
await api(rc, "coord.clear", { caseId, version: screened.version });
const rec = await api(rc, "coord.recommend", { caseId });
await go(rc, casePath());
await rc.waitForSelector(inStep(".recommend-out table"), { timeout: 10000 }).catch(() => {});
await shot(rc, "3-04-offer-recommend");
await rc.click(inStep(".recommend-out .btn-row .btn-primary"));
await rc.waitForSelector("dialog.mail-preview[open]", { timeout: 10000 }); await sleep(900);
await shot(rc, "3-05-offer-email-preview", { full: false });
await rc.click('dialog.mail-preview button[value="yes"]'); await sleep(4000);
d = await api(rc, "coord.case", { caseId });
const assignments = d.assignments.map((a) => ({ id: a.id, email: (rec.candidates.find((x) => x.personId === a.personId) || {}).email }));
await go(rc, casePath()); await shot(rc, "3-06-track");

/* ================= 4. a Student Supporter responds ================= */
const A = assignments[0], SUP = A.email;
await mailShot("4-01-email-offer", mails(SUP).at(-1));
{
  const sp = await page(SUP);
  const yes = async () => { if (await sp.$("dialog[open] button[value=yes]")) { await sp.click("dialog[open] button[value=yes]"); await sleep(1500); } };
  const aPath = () => `/portal/?r=${Date.now()}#/assignments/${A.id}`;
  await go(sp, "/portal/#/"); await shot(sp, "4-02-today");
  await go(sp, "/portal/#/assignments"); await shot(sp, "4-03-assignments");
  await go(sp, aPath()); await shot(sp, "4-04-read");
  await sp.click(inStep(".step-foot .btn-primary")); await sleep(500); await shot(sp, "4-05-decide");
  await sp.click(inStep(`button:has-text("${L("supporter.decision.accept")}")`)); await sleep(800); await yes(); await sleep(1500);
  await go(sp, aPath());
  await sp.waitForSelector("#response-body", { timeout: 10000 });
  await sp.fill("#response-body", "Fictional response. Moving somewhere new can make the evenings feel long, and it makes sense that reaching out feels hard right now. One small step could be a weekly club meeting, where you see the same faces each time.");
  await shot(sp, "4-06-write");
  await sp.click(inStep(".step-foot .btn-primary")); await sleep(600); await shot(sp, "4-07-resources");
  await sp.click(inStep(".step-foot .btn-primary")); await sleep(600); await shot(sp, "4-08-check");
  await sp.click(inStep(`button:has-text("${L("supporter.response.submit")}")`)); await sleep(800); await yes(); await sleep(2000);
  await shot(sp, "4-09-submitted");
  await sleep(2000);
  await mailShot("4-10-email-after-0", mails(SUP).find((m) => /^Accepted/.test(m.subject)));
}
// Two more supporters accept and respond; one declines; one doesn't answer.
for (const [i, a] of assignments.slice(1).entries()) {
  const p = await page(a.email);
  await go(p, "/portal/", 300);
  await api(p, "policy.aiAgree", { version: 1, agreed: true }).catch(() => {});
  if (i < 2) {
    await api(p, "supporter.accept", { id: a.id });
    await api(p, "supporter.submit", { id: a.id, body: `Fictional response ${i + 2}. It is really common to feel this way partway through a semester. A study group or a regular volunteer shift can be an easier way to meet people than a big event.` });
    await api(p, "supporter.recommend", { id: a.id, items: [{ resourceId: "wisconsin-union-involvement", note: "ways to meet people" }] });
  }
  if (i === 2) await api(p, "supporter.decline", { id: a.id, reason: "Busy with exams" });
}

/* ================= 3. review, revision, package, send ================= */
await go(rc, casePath()); await shot(rc, "3-07-review");
d = await api(rc, "coord.case", { caseId });
const first = d.responses.find((r) => r.assignmentId === A.id) || d.responses[0];
await api(rc, "coord.review.revise", { responseId: first.id, feedback: "Fictional feedback: lovely start. Could you add one sentence that names the feeling back to them before the suggestion?" });
await sleep(2500);
await mailShot("4-11-email-revision", mails(SUP).at(-1));
{
  const sp = await page(SUP);
  await go(sp, `/portal/?r=${Date.now()}#/assignments/${A.id}`); await shot(sp, "4-12-revision-requested");
  await api(sp, "supporter.submit", { id: A.id, body: "Fictional revised response. It sounds lonely to come home to a quiet apartment after a full day, especially when you've been trying. Moving somewhere new can make the evenings feel long. One small step could be a weekly club meeting, where you see the same faces each time." });
}
d = await api(rc, "coord.case", { caseId });
for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) await api(rc, "coord.review.approve", { responseId: r.id });
d = await api(rc, "coord.case", { caseId });
await go(rc, casePath()); await shot(rc, "3-08-package");
const comp = await api(rc, "coord.package.compose", { caseId, version: d.case.version, responseIds: d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3),
  resources: [{ resourceId: "wisconsin-union-involvement", note: "Student organizations meet weekly." }, { resourceId: "mhs-let-s-talk" }] });
await go(rc, casePath());
await rc.click(inStep(`button:has-text("${L("coord.package.preview")}")`)).catch(() => {}); await sleep(2000);
await shot(rc, "3-09-preview");
const pv = await api(rc, "coord.package.preview", { packageId: comp.packageId });
d = await api(rc, "coord.case", { caseId });
await api(rc, "coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, version: d.case.version });
await go(rc, casePath()); await shot(rc, "3-10-approved");
await rc.click(inStep(`button:has-text("${L("coord.package.send")}")`)); await sleep(1200);
await shot(rc, "3-11-final-email-preview", { full: false });
await rc.click("dialog[open] button[value=yes]"); await sleep(5000);
await go(rc, casePath()); await shot(rc, "3-12-sent");
await rc.click(stepItem("coord.step.messages")).catch(() => {}); await sleep(600); await shot(rc, "3-13-messages");

/* ================= 1. the SPILLer's email and private page ================= */
{
  const fin = mails(SPILLER).at(-1);
  await mailShot("1-05-email-final", fin);
  const link = fin && /\/response\/#t=[A-Za-z0-9_-]+/.exec(fin.text);
  if (link) {
    const pub = await page(null);
    await go(pub, link[0], 2000); await pub.waitForSelector(".reply", { timeout: 10000 }).catch(() => {}); await shot(pub, "1-06-response-page");
    const ph = await page(null, "phone");
    await go(ph, link[0], 2000); await shot(ph, "1-07-response-phone", { full: false });
  }
}

/* ================= 3. a flagged SPILL, leadership review, settings ================= */
{
  const pub = await page(null);
  await go(pub, "/", 300);
  const intake = await api(pub, "intake.submit", { email: "fictional.second@wisc.edu", captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: `wt-${Date.now()}`, message: "Fictional SPILL used to show a flagged case in the walkthrough. Nothing here is real." });
  const id2 = (await api(rc, "coord.queue", { tab: "screening" })).cases.find((c) => c.spill_id === intake.receipt.reference).id;
  const claimed = await api(rc, "coord.claim", { caseId: id2, version: (await api(rc, "coord.case", { caseId: id2 })).case.version });
  await api(rc, "coord.flag", { caseId: id2, version: claimed.version, reason: "Fictional: needs leadership review (walkthrough)." });
  await sleep(2500);
  await go(rc, "/portal/#/queue?tab=flagged"); await shot(rc, "3-15-queue-flagged");
  await go(rc, "/portal/#/triage"); await shot(rc, "3-16-triage");
  await go(rc, "/portal/#/ops/settings"); await shot(rc, "3-19-settings");
  await mailShot("3-20-email-leadership-alert", mails("priya.natarajan@example.org").at(-1));
  const pr = await page("priya.natarajan@example.org");
  await go(pr, "/portal/#/leadership"); await shot(pr, "3-21-leadership-list");
  await go(pr, `/portal/#/leadership/${id2}`); await shot(pr, "3-22-leadership-case");
}

/* ================= 2. applying and onboarding ================= */
const APPLICANT = "fictional.applicant@wisc.edu";
const M = "morgan.lee@example.org";
{
  const p = await page(null);
  await go(p, "/get-involved/"); await shot(p, "2-01-get-involved");
  await go(p, "/apply/"); await shot(p, "2-02-apply-start");
  const next = async () => { await p.click(".apply-step button[type=submit]"); await sleep(600); };
  await p.check("#apply-eligibility"); await next();
  await p.fill("#apply-name", "Riley Fictional"); await p.fill("#apply-pronouns", "they/them"); await p.fill("#apply-email", APPLICANT); await p.fill("#apply-graduation", "Spring 2028");
  await shot(p, "2-03-apply-about"); await next();
  await p.fill("#apply-why", "Fictional answer. I want to be a Student Supporter because I know how much it helps to feel heard, and writing gives me time to think about what someone needs.");
  await p.fill("#apply-resource", "Fictional answer: the Wisconsin Union's student organization fair.");
  await shot(p, "2-04-apply-application"); await next();
  await p.check("#apply-commitment"); await p.check("input[name='apply-session']");
  await shot(p, "2-05-apply-commitment"); await next();
  await p.check("#apply-ai");
  const cap = await p.$("#apply-captcha input"); if (cap) await cap.check();
  await shot(p, "2-06-apply-finish"); await next(); await sleep(1500);
  await shot(p, "2-07-apply-done");
  await sleep(3000);
  await mailShot("2-08-email-0", mails(APPLICANT)[0]);
}
const joinLink = () => /\/join\/#t=[A-Za-z0-9_-]+/.exec(mails(APPLICANT).at(-1).text)[0];
{
  const a = await page(null);
  await go(a, joinLink(), 1500); await shot(a, "2-09-join-invited");
  const m = await page(M);
  await go(m, "/portal/", 500);
  const ap = (await api(m, "applicants.list", {})).applicants.find((x) => x.email === APPLICANT);
  await go(m, `/portal/#/applicants/${ap.id}`, 1500); await shot(m, "2-10-membership-applicant-before");
  await go(m, `/portal/#/applicants?tab=checkin&session=${encodeURIComponent(ap.session.id)}`, 1500);
  await m.locator("li.checkin-item", { hasText: "Riley" }).locator("input[type=checkbox]").check();
  await shot(m, "2-11-training-checkin");
  await m.click(`button:has-text("${L("applicants.checkin.markCame")}")`);
  await m.waitForSelector("dialog.mail-preview[open]", { timeout: 10000 }); await sleep(800);
  await shot(m, "2-12-checkin-email-preview", { full: false });
  await m.click('dialog.mail-preview button[value="yes"]'); await sleep(4000);
  await mailShot("2-14-email-forms-open", mails(APPLICANT).at(-1));
  await go(a, joinLink(), 1500); await shot(a, "2-15-join-forms-open");
  const keys = await a.$$eval("a[href^='#form-']", (xs) => xs.map((x) => x.getAttribute("href")));
  for (const [i, k] of keys.entries()) {
    await go(a, joinLink(), 1200);
    await a.click(`a[href='${k}']`); await sleep(1500);
    await fillAll(a, "main form");
    await shot(a, `2-16-form-${i}`);
    await a.click("main form button[type=submit]"); await sleep(2500);
  }
  await go(a, joinLink(), 1500); await shot(a, "2-17-join-forms-done");
  await sleep(2000);
  await mailShot("2-18-email-connect", mails(APPLICANT).find((x) => /Connect/.test(x.subject)));
}
{
  const r = await page(APPLICANT);
  await go(r, "/portal/#/ai-policy", 1500); await shot(r, "2-19-ai-policy");
  if (await r.$("#ai-agree")) { await r.check("#ai-agree"); await r.click("button.btn-glow"); await sleep(1500); }
  await go(r, "/portal/#/", 1500); await shot(r, "2-23-riley-today-practice");
  const m = await page(M);
  await go(m, "/portal/#/practice-send", 1500);
  await m.locator("label.check", { hasText: "Riley" }).locator("input").check();
  const sel = await m.$$("main select"); if (sel[1]) await sel[1].selectOption({ index: 1 });   // the reviewing coordinator
  await m.click(`button:has-text("${L("coord.practice.send.preview")}")`); await sleep(2000);
  await shot(m, "2-20-practice-send-preview");
  await m.click(`button:has-text("${L("coord.practice.send.send")}")`); await confirmYes(m);
  await sleep(2500);
  await mailShot("2-22-email-practice", mails(APPLICANT).find((x) => /Practice SPILL \(/.test(x.subject)));
  await go(r, "/portal/#/practice", 1500); await shot(r, "2-24-practice-read");
  const mine = await api(r, "practice.mine", {});
  const id = ((mine.attempts || mine.practice || [mine.attempt]).flat().filter(Boolean)[0] || mine).id;
  await api(r, "practice.accept", { id });
  await api(r, "practice.submit", { id, body: "Fictional practice response. It sounds like you have been putting in real effort to find your people, and it is discouraging when it hasn't clicked yet. Many students feel this way in their first semester. One small step could be a weekly club meeting where you see the same faces each time." });
  await mailShot("2-25b-email-practice-accepted", await mailWait(APPLICANT, (x) => /^Practice accepted/.test(x.subject)));
  await go(r, "/portal/#/practice", 1500); await shot(r, "2-25-practice-submitted");
  await go(rc, "/portal/#/practice-review", 1500); await shot(rc, "2-26-practice-review-list");
  await go(rc, `/portal/#/practice-review/${id}`, 1500);
  await rc.selectOption("#pr-decision", "approve");
  await rc.fill("#pr-feedback", "Fictional feedback: warm, specific, and you named one small next step. Approved.");
  await rc.click(`button:has-text("${L("coord.practice.preview")}")`); await sleep(2500);
  await shot(rc, "2-27-practice-review-approve");
  await rc.click(`button:has-text("${L("coord.practice.approve")}")`); await confirmYes(rc); await sleep(1500);
  await mailShot("2-28-email-practice-approved", mails(APPLICANT).at(-1));
  await go(m, "/portal/", 500);
  const ap = (await api(m, "applicants.list", {})).applicants.find((x) => x.email === APPLICANT);
  await go(m, `/portal/#/applicants/${ap.id}`, 2000); await shot(m, "2-29-ready-to-activate");
  await m.locator("button", { hasText: /Approve Activation/i }).first().click(); await sleep(1500);
  await shot(m, "2-30-activation-confirm", { full: false });
  await m.click("dialog[open] button[value=yes]"); await sleep(3000);
  await mailShot("2-32-email-registered", mails(APPLICANT).at(-1));
  await go(r, "/portal/#/", 2000); await shot(r, "2-33-new-supporter-today");
}
await browser.close();

/* ---------------- the page ---------------- */
const data = Object.entries(JOURNEYS).map(([id, j]) => ({ id, title: j.title, intro: j.intro,
  steps: j.steps.filter((s) => sizes[s.f]).map((s) => ({ ...s, f: `shots/${s.f}.jpg`, w: sizes[s.f].w, hh: sizes[s.f].h })) }));
const missing = Object.values(JOURNEYS).flatMap((j) => j.steps).filter((s) => !sizes[s.f]).map((s) => s.f);
const made = new Date().toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Chicago" });
const tpl = fs.readFileSync(path.join(ROOT, "ops", "walkthrough-page.html"), "utf8");
const body = tpl.replace("__DATA__", JSON.stringify(data).replace(/</g, "\\u003c")).replace("__MADE__", made);
fs.writeFileSync(path.join(OUT, "index.html"), body);
console.log(errors.length ? `page errors:\n${errors.join("\n")}` : "no page errors");
console.log(missing.length ? `screens not captured: ${missing.join(", ")}` : "every screen captured");
console.log(`${data.reduce((n, j) => n + j.steps.length, 0)} screens → ${path.join(OUT, "index.html")}`);
