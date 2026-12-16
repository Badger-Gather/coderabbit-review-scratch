#!/usr/bin/env node
/* npm run a11y — WCAG 2.1 AA accessibility scan for Connect (UW–Madison policy UW-519, strictest
 * reading, applied without exception — ruling by Nicholas, 28 November 2026).
 *
 * axe-core (WCAG 2.0/2.1 A and AA rules only — no 2.2 rules, because UW-519's standard is
 * WCAG 2.1 AA) is injected into the real pages of the seeded local rig (ops/dev.mjs), at a
 * desktop width (1280) and a phone width (390), over the scoped member journeys:
 * sign-in, home, events, resources, people, training, and hiring (the pipeline page and
 * both application forms). Signing in reuses ops/browser_check.mjs's route exactly: the
 * fixture build account (director@wisc.edu) re-seeded through the bootstrap action, then
 * the real sign-in form.
 *
 * EXTENDED 30 November 2026 (accessibility audit of the same day, §11 / decision 11 —
 * the surfaces the scan never exercised are where CON-03…CON-06 sat):
 *   - a second axe pass per page with the `wcag22aa` tag set, REPORTED alongside the 2.1
 *     set and never failing the run (UW-519's standard is 2.1 AA; 2.2 is the audit's
 *     voluntarily adopted target, so its violations are recorded, not gated);
 *   - error states: a failed password sign-in must mark the failing field
 *     (`aria-invalid="true"` and an `aria-describedby` that resolves to the error text) —
 *     CON-03 — and the same assertion on one wizard refusal (the Training setup wizard's
 *     name step), whose `wizard().fail()` path is the shared one;
 *   - the Turnstile gate (CON-04): the rig carries Cloudflare's published always-pass
 *     test site key (ops/dev.mjs), so after two failed sign-ins the widget really renders;
 *     the check asserts it is labelled and announced, and a second pass with the
 *     Cloudflare script blocked asserts the error text is honest about the widget
 *     failure (it must name the check or the director-reset route, not read as a wrong
 *     password);
 *   - one game (CON-05): Find That Building! in its Pin Drop mode, at its own address
 *     (the same engine the game dialog carries), axe-scanned, with assertions that
 *     crosshair movement, pin placement and the placement result are written to a
 *     live region;
 *   - the standalone exit-survey page (CON-06): axe-scanned on a fictional member's real
 *     survey link, with assertions that a refused Next names the unanswered question and
 *     that arriving on the last step does not drop focus to <body>.
 * The CON-03…CON-06 assertions are expected to FAIL on the code as audited — each failure
 * is the finding, recorded in the report, not a defect in this file. They count as failed
 * units exactly as a serious axe violation does, so the run's tally says so.
 *
 * Plus the manual checks a machine scan cannot finish on its own, in the same run:
 *   - keyboard: the first Tab targets on the sign-in page and on home, whether the focused
 *     control shows a visible focus style, and whether the dialog that follows sign-in
 *     (the must-change-password dialog) holds focus while it is open;
 *   - dialog naming (28 November 2026 follow-up): the two dialogs that can be open at
 *     once after sign-in (#acct-pop-sec under #pw-dlg) must each carry an
 *     aria-labelledby that resolves to their visible heading and an aria-describedby
 *     that resolves to visible description text, the must-change prompt must carry
 *     role="alertdialog", and there must be exactly one skip link in the document;
 *   - heading order and form controls with no label, read out of the rendered page;
 *   - the document's lang and title.
 *   - the role inventory cross-check (SK3OCT-4, adopted 3 October 2026, built 3 December 2026): the heading
 *     outline and the form-control counts are also read from locator.ariaSnapshot() on the same page; where
 *     the two heading lists agree the reported outline is the snapshot's, and every difference between the
 *     walker and the snapshot is recorded in the report and printed (see snapshotInventory below).
 * The full record is written to previews/a11y-report.json. Prints a tally in the runner's
 * "N passed, M failed" shape; exits 1 if any serious or critical axe violation is found on
 * any page at any width, or a keyboard check fails. Moderate/minor violations are reported
 * but do not fail the run.
 *
 * The rig is expected at SITE (ops/check.mjs --browser hands its own rig over that way).
 * Run alone, this boots ops/dev.mjs --seed itself on the port SITE names (default 8888)
 * and puts it away again at the end. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const BASE = String(process.env.SITE || "http://127.0.0.1:8888").replace(/\/$/, "");
const AXE = fs.readFileSync(path.join(ROOT, "node_modules", "axe-core", "axe.min.js"), "utf8");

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
    if (booted.exitCode !== null) { console.error(`a11y: the local rig stopped:\n${log.slice(-600)}`); process.exit(1); }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!(await reachable())) { console.error("a11y: the local rig did not start"); process.exit(1); }
}
const putRigAway = () => { if (booted) booted.kill(); };
process.on("exit", putRigAway);

/* ---- helpers ---- */
const describeEl = () => {
  const e = document.activeElement;
  if (!e || e === document.body) return "(body — nothing focused)";
  const label = (e.getAttribute("aria-label") || e.textContent || e.value || "").replace(/\s+/g, " ").trim().slice(0, 40);
  return `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${label ? ` "${label}"` : ""}`;
};
async function closeDialogs(p) {
  await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch { /* already closed */ } }));
  await p.waitForTimeout(400);
}
/* The sign-in, the way ops/browser_check.mjs does it: re-seed the build account, fill the
 * real form, accept the Privacy Notice if it is held up, and close the must-change dialog
 * rather than answer it (answering would change the account's password). Returns what the
 * dialog did with focus while it was open. */
async function signIn(p) {
  const seed = await fetch(`${BASE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "bootstrap", secret: fx.BOOTSTRAP_SECRET, username: "director@wisc.edu", password: fx.DEMO_PASSWORD, replace: true }),
  }).then((r) => r.json());
  if (!seed.ok) throw new Error(`a11y: could not re-seed the build account: ${JSON.stringify(seed)}`);
  await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await p.getByPlaceholder("you@wisc.edu").fill("director@wisc.edu");
  /* Two steps, the way the page offers them: email and Continue first (the seamless door),
     then the password step it reveals — the password is the quiet fallback. */
  await p.click("#btn-signin");
  await p.waitForTimeout(2500);
  const pw = p.locator('input[type="password"]').first();
  await pw.fill(fx.DEMO_PASSWORD);
  await p.getByRole("button", { name: /^Sign ?In$/i }).click();
  let dialogFocus = { dialogSeen: false, focusInside: null, active: "", openDialogs: [], focusDialog: "" };
  for (let i = 0; i < 14; i++) {
    await p.waitForTimeout(500);
    dialogFocus = await p.evaluate(() => {
      const ds = [...document.querySelectorAll("dialog[open]")];
      if (!ds.length) return { dialogSeen: false, focusInside: null, active: "", openDialogs: [], focusDialog: "" };
      const a = document.activeElement;
      /* Containment is tested against EVERY open dialog, not the first in DOM order: after
         sign-in two modals can be open at once (the must-change prompt, #pw-dlg, over the
         Sign-In & Security pop, #acct-pop-sec) and focus sits in the top one, which is not
         the first in the document. Testing only the first dialog reported a failure where
         focus was in fact inside a modal — measured by hand 28 November 2026. */
      const holder = a ? ds.find((d) => d.contains(a)) : null;
      return { dialogSeen: true, focusInside: !!holder, focusDialog: holder ? holder.id : "",
               openDialogs: ds.map((d) => d.id),
               active: a ? `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ""}` : "" };
    });
    if (dialogFocus.dialogSeen && dialogFocus.focusInside) break;
  }
  /* Dialog naming, read while the post-sign-in stack is still open (follow-up,
     28 November 2026): for each open dialog, whether its aria-labelledby and
     aria-describedby resolve to visible text, and its role. The seeded build
     account is not on a starting password, so on this rig the stack may not
     appear; an absent stack is recorded, not failed — the assertion below runs
     on whatever dialogs the sign-in actually raised. */
  const dialogA11y = await p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => {
    const resolve = (attr) => {
      const ids = (d.getAttribute(attr) || "").split(/\s+/).filter(Boolean);
      if (!ids.length) return null;
      const texts = ids.map((id) => { const el = document.getElementById(id); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; });
      return texts.every((t) => t) ? texts.join(" ") : "";
    };
    return { id: d.id, role: d.getAttribute("role") || "(dialog)", labelledby: resolve("aria-labelledby"), describedby: resolve("aria-describedby") };
  })).catch(() => []);
  if (await p.getByRole("button", { name: /^I agree$/i }).count()) {
    /* The box is found by its own label, the way a person finds it. The first checkbox in
       the document is the accessibility panel's switch input (.a11y-switch, hidden behind
       its styled track), so a document-wide .first() resolves to that instead and .check()
       waits out its 30 s for a control that never becomes visible — the crash this fixes. */
    await p.getByRole("checkbox", { name: /I have read and agree to the Privacy Notice/i }).check();
    await p.getByRole("button", { name: /^I agree$/i }).click();
    await p.waitForTimeout(2500);
    dialogFocus = await p.evaluate(() => {
      const ds = [...document.querySelectorAll("dialog[open]")];
      if (!ds.length) return { dialogSeen: false, focusInside: null, active: "", openDialogs: [], focusDialog: "" };
      const a = document.activeElement;
      /* Containment is tested against EVERY open dialog, not the first in DOM order: after
         sign-in two modals can be open at once (the must-change prompt, #pw-dlg, over the
         Sign-In & Security pop, #acct-pop-sec) and focus sits in the top one, which is not
         the first in the document. Testing only the first dialog reported a failure where
         focus was in fact inside a modal — measured by hand 28 November 2026. */
      const holder = a ? ds.find((d) => d.contains(a)) : null;
      return { dialogSeen: true, focusInside: !!holder, focusDialog: holder ? holder.id : "",
               openDialogs: ds.map((d) => d.id),
               active: a ? `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ""}` : "" };
    }).catch(() => dialogFocus);
  }
  await closeDialogs(p);
  await p.waitForTimeout(800);
  return { ...dialogFocus, dialogA11y };
}
const criterionOf = (tags) => {
  const t = (tags || []).find((x) => /^wcag\d{3}$/.test(x));
  return t ? `${t[4]}.${t[5]}.${t[6]}` : "";
};
async function axeScan(p, tags) {
  await p.addScriptTag({ content: AXE });
  return p.evaluate(async (t) => window.axe.run(document, {
    runOnly: { type: "tag", values: t },
  }), tags || ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
}
const manualOf = () => {
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")]
    .map((e) => ({ level: Number(e.tagName[1]), text: e.textContent.replace(/\s+/g, " ").trim().slice(0, 50) }))
    .filter((h) => h.text);
  const skips = [];
  for (let i = 1; i < heads.length; i++)
    if (heads[i].level > heads[i - 1].level + 1) skips.push(`h${heads[i - 1].level} -> h${heads[i].level} at "${heads[i].text}"`);
  const unlabelled = [];
  let controlCount = 0;
  for (const el of document.querySelectorAll("input, select, textarea")) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === "hidden" || el.type === "hidden") continue;
    controlCount++;
    const labelled = !!((el.labels && el.labels.length) || el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") || el.getAttribute("title"));
    if (!labelled) unlabelled.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}[type=${el.type || ""}]${el.placeholder ? ` placeholder="${el.placeholder.slice(0, 30)}"` : ""}`);
  }
  return { lang: document.documentElement.lang || "", title: document.title || "",
           h1Count: heads.filter((h) => h.level === 1).length, headings: heads, headingSkips: skips, controls: controlCount, unlabelledControls: unlabelled };
};

/* ---- SK3OCT-4 · the role inventory from ariaSnapshot ----
 * manualOf above walks the DOM by hand for two inventories: the heading outline, and the form controls with
 * the ones carrying no name. On the same page, locator.ariaSnapshot() states the same two inventories from
 * the accessibility tree. scan() compares them on every page:
 *   · headings — where the lists agree exactly (level and text, in order), the report's outline is the
 *     snapshot's. The skip findings are computed from the walker's list inside manualOf, which on an agreed
 *     page is the same list, so the findings cannot change under the replacement.
 *   · controls — the counts (how many, how many unnamed) are compared, and a difference is recorded on the
 *     page's report entry and printed. The walker stays the source for WHICH elements are unnamed: it names
 *     the element (tag, id, type, placeholder), while the snapshot states roles and names only, so it cannot
 *     say which element an unnamed control is — and a finding that cannot name its element is not one a
 *     director can act on. That is the standing difference between the two methods, recorded here once
 *     rather than rediscovered per page.
 * Differences the comparison can honestly surface: a control inside an aria-hidden subtree is walked but is
 * not in the tree; a submit or button input is walked as a control but is a button in the tree; headings
 * inside a closed dialog are walked (the walker reads text, not visibility) but are not in the tree. */
async function snapshotInventory(p) {
  let text = "";
  try { text = await p.locator("body").ariaSnapshot(); } catch { return null; }
  const headings = [];
  let controls = 0, unlabelled = 0;
  for (const line of String(text).split("\n")) {
    const m = /^\s*- (heading|textbox|searchbox|combobox|checkbox|radio|spinbutton|slider|switch)(?:\s+"((?:[^"\\]|\\.)*)")?(?:\s+\[level=(\d+)\])?/.exec(line);
    if (!m) continue;
    const name = (m[2] || "").replace(/\\(.)/g, "$1").replace(/\s+/g, " ").trim();
    if (m[1] === "heading") { if (name) headings.push({ level: Number(m[3] || 0), text: name.slice(0, 50) }); continue; }
    controls++;
    if (!name) unlabelled++;
  }
  return { headings, controls, unlabelled };
}
function compareInventories(manual, snap) {
  if (!snap) return { headingsAgree: false, controlsAgree: false, differences: ["ariaSnapshot could not be taken"] };
  const differences = [];
  const headingsAgree = manual.headings.length === snap.headings.length &&
    manual.headings.every((h, i) => h.level === snap.headings[i].level && h.text === snap.headings[i].text);
  if (!headingsAgree) differences.push(`headings: the walker lists ${manual.headings.length}, ariaSnapshot lists ${snap.headings.length}`);
  const controlsAgree = manual.controls === snap.controls && manual.unlabelledControls.length === snap.unlabelled;
  if (!controlsAgree) differences.push(`controls: the walker counts ${manual.controls} (${manual.unlabelledControls.length} unnamed), ariaSnapshot counts ${snap.controls} (${snap.unlabelled} unnamed)`);
  return { headingsAgree, controlsAgree, differences };
}

/* ---- the journeys ---- */
const AUTH_PAGES = [
  ["home", "#/"],
  ["events", "#/events"],
  ["resources", "#/resources"],
  ["people", "#/module/people"],
  ["training", "#/module/training"],
  ["hiring", "#/admin/hiring"],
  ["hiring-staff-application", "#/admin/hiring/staff-application"],
  ["hiring-volunteer-application", "#/admin/hiring/volunteer-application"],
];
const WIDTHS = [1280, 390];
const report = { when: new Date().toISOString(), base: BASE, standard: "WCAG 2.1 AA (UW-519)", pages: [], keyboard: {},
                 extended: { note: "30 November 2026 extension (audit §11): wcag22aa is report-only; the CON-03…CON-06 assertions below are the findings of the audit, expected to fail until the product fixes land." } };
let units = 0, failedUnits = 0, seriousTotal = 0;

const browser = await chromium.launch();
async function scan(name, page, width) {
  const res = await axeScan(page);
  const manual = await page.evaluate(manualOf);
  /* SK3OCT-4: the same inventories from the accessibility tree, compared on every scan. Where the heading
     lists agree, the outline the report carries is the snapshot's; every difference is recorded and printed. */
  const snap = await snapshotInventory(page);
  const cmp = compareInventories(manual, snap);
  if (cmp.headingsAgree) manual.headings = snap.headings;
  manual.snapshot = { controls: snap ? snap.controls : null, unlabelled: snap ? snap.unlabelled : null,
                      headingsAgree: cmp.headingsAgree, controlsAgree: cmp.controlsAgree, differences: cmp.differences };
  const violations = res.violations.map((v) => ({
    id: v.id, impact: v.impact, criterion: criterionOf(v.tags), help: v.help,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
    sample: (v.nodes[0] && v.nodes[0].html || "").slice(0, 160),
  }));
  const serious = violations.filter((v) => ["serious", "critical"].includes(v.impact));
  seriousTotal += serious.length;
  units++; if (serious.length) failedUnits++;
  /* The WCAG 2.2 AA tag set, alongside the 2.1 set (audit §11, 30 November 2026):
     REPORT ONLY, in the same spirit as the moderate/minor rule below — 2.2 is not
     UW-519's standard, so its violations are written to the report and printed, and
     never counted as a failed unit. */
  const res22 = await axeScan(page, ["wcag22aa"]).catch(() => null);
  const violations22 = res22 ? res22.violations.map((v) => ({
    id: v.id, impact: v.impact, criterion: criterionOf(v.tags), help: v.help,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
    sample: (v.nodes[0] && v.nodes[0].html || "").slice(0, 160),
  })) : [];
  report.pages.push({ page: name, width, violations, violations22, manual });
  console.log(`${name.padEnd(30)} ${String(width).padStart(4)}px  ${violations.length ? violations.map((v) => `${v.id}(${v.impact}x${v.nodes}${v.criterion ? `, WCAG ${v.criterion}` : ""})`).join(", ") : "no violations"}`);
  if (violations22.length) console.log(`${"".padEnd(36)}wcag22aa (report only): ${violations22.map((v) => `${v.id}(${v.impact}x${v.nodes}${v.criterion ? `, WCAG ${v.criterion}` : ""})`).join(", ")}`);
  if (manual.headingSkips.length) console.log(`${"".padEnd(36)}heading skips: ${manual.headingSkips.join(" · ")}`);
  if (manual.unlabelledControls.length) console.log(`${"".padEnd(36)}unlabelled controls: ${manual.unlabelledControls.join(" · ")}`);
  if (cmp.differences.length) console.log(`${"".padEnd(36)}ariaSnapshot differences: ${cmp.differences.join(" · ")}`);
}

/* Sign-in page, signed out, both widths — with the keyboard checks on the desktop pass. */
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, bypassCSP: true });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2500);
  if (width === 1280) {
    /* Start from the top of the document, the way a keyboard user arriving at the
       page does: the router puts focus on #view when it draws the sign-in screen,
       so an unreset Tab sequence would start mid-page and could never show the
       first Tab stop. Blurring back to <body> and returning to the first element
       restarts sequential navigation at the document's start. */
    await p.evaluate(() => {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      document.body.setAttribute("tabindex", "-1");
      document.body.focus({ preventScroll: true });
      document.body.removeAttribute("tabindex");
      window.scrollTo(0, 0);
    });
    await p.waitForTimeout(300);
    const tabSeq = [];
    for (let i = 0; i < 8; i++) { await p.keyboard.press("Tab"); tabSeq.push(await p.evaluate(describeEl)); }
    const first = tabSeq[0], second = tabSeq[1];
    const skipCount = await p.evaluate(() => document.querySelectorAll(".skip-link").length);
    const emailStyle = await p.evaluate(() => {
      const e = document.querySelector('input[placeholder="you@wisc.edu"]') || document.querySelector('input[type="email"]');
      if (!e) return { visible: false, why: "no email field" };
      e.focus(); const cs = getComputedStyle(e);
      const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
      return { visible: outline || (cs.boxShadow !== "none" && cs.boxShadow !== ""), outline: `${cs.outlineStyle} ${cs.outlineWidth}`, boxShadow: cs.boxShadow !== "none" ? "set" : "none" };
    });
    report.keyboard.signin = { firstTab: first, secondTab: second, tabSequence: tabSeq, skipLinkTabPosition: tabSeq.findIndex((t) => /Skip To Content/.test(t)) + 1 || null, skipLinkCount: skipCount, emailFocusStyle: emailStyle };
    units++; if (!emailStyle.visible) failedUnits++;
    /* WCAG 2.4.1 (follow-up, 28 November 2026): the skip link must be the FIRST Tab
       stop on the sign-in page too — it was 7th, because the shell carrying it is
       appended after the static sign-in markup — and there must be exactly one
       of it in the document. */
    units++; if (!/Skip To Content/.test(first || "") || skipCount !== 1) failedUnits++;
    console.log(`keyboard sign-in: first Tab -> ${first}; second Tab -> ${second}; skip links in document: ${skipCount}; email focus visible: ${emailStyle.visible} (${emailStyle.outline}, shadow ${emailStyle.boxShadow})`);
  }
  await scan("signin", p, width);
  await ctx.close();
}

/* ---- error states and the CAPTCHA gate (CON-03 / CON-04, 30 November 2026) ----
 * A fictional member account (bootstrapped like the build account, tier "member") takes
 * the failed attempts, so the build account's own failure count — and its clean sign-in
 * below — is never touched. Challenged attempts without a token are refused uncounted
 * (suite_captcha §2), so these failures cannot lock the account out. */
const A11Y_MEMBER = "a11y.fictional@wisc.edu";
{
  const seed = await fetch(`${BASE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "bootstrap", secret: fx.BOOTSTRAP_SECRET, username: A11Y_MEMBER, password: fx.DEMO_PASSWORD, name: "A11y Fictional", tier: "member", replace: true }),
  }).then((r) => r.json());
  if (!seed.ok) throw new Error(`a11y: could not seed the fictional member: ${JSON.stringify(seed)}`);
}
const fieldErrorState = (fieldId) => {
  const f = document.getElementById(fieldId);
  const err = document.getElementById("signin-err");
  if (!f) return { field: fieldId, present: false };
  const ids = (f.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  const describedText = ids.map((id) => { const el = document.getElementById(id); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }).join(" ");
  return { field: fieldId, present: true, ariaInvalid: f.getAttribute("aria-invalid"),
           describedby: f.getAttribute("aria-describedby"), describedText,
           errorText: err ? err.textContent.replace(/\s+/g, " ").trim() : "" };
};
async function failedAttempt(p, password) {
  const passVisible = await p.locator("#in-pass").isVisible().catch(() => false);
  if (!passVisible) {
    await p.locator("#in-user").fill(A11Y_MEMBER);
    await p.click("#btn-signin");
    await p.locator("#in-pass").waitFor({ state: "visible", timeout: 15000 });
  }
  await p.locator("#in-pass").fill(password);
  await p.click("#btn-signin");
  await p.waitForFunction(() => { const e = document.getElementById("signin-err"); return e && e.textContent.trim().length > 0; }, null, { timeout: 15000 });
  await p.waitForTimeout(400);
}
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2500);
  await failedAttempt(p, "wrong-password-one");
  /* CON-03, sign-in half: the failing field must carry the failure — aria-invalid, and an
     aria-describedby that resolves to the error sentence. On the audited code neither is
     set (the error lives only in #signin-err), so this unit is the finding. */
  const fes = await p.evaluate(fieldErrorState, "in-pass");
  report.extended.signinError = fes;
  units++; if (!(fes.ariaInvalid === "true" && fes.describedText && fes.describedText === fes.errorText)) failedUnits++;
  console.log(`error state sign-in (CON-03): #in-pass aria-invalid=${JSON.stringify(fes.ariaInvalid)} aria-describedby=${JSON.stringify(fes.describedby)} resolves=${JSON.stringify(fes.describedText)} error=${JSON.stringify(fes.errorText)}`);
  /* Second failure: the server flags the NEXT attempt as challenged and the page draws
     the Turnstile widget (the rig's site key is Cloudflare's published always-pass test
     key, ops/dev.mjs). CON-04: the widget's home must be labelled and its arrival
     announced in a live region. */
  await failedAttempt(p, "wrong-password-two");
  let captcha = null;
  for (let i = 0; i < 24 && !captcha; i++) {
    await p.waitForTimeout(500);
    captcha = await p.evaluate(() => {
      const row = document.getElementById("signin-captcha-row");
      const box = document.getElementById("signin-captcha");
      if (!row || row.hidden) return null;
      /* The widget has rendered when its home holds anything of Turnstile's: the
         challenge iframe, or — the shape the always-pass test key takes in a headless
         browser — the hidden cf-turnstile-response input the widget answers into. */
      const frame = box ? box.querySelector("iframe") : null;
      const response = box ? box.querySelector("input[name='cf-turnstile-response']") : null;
      if (!frame && !response) return null;
      const nameOf = (el) => el ? (el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean)
        .map((id) => { const t = document.getElementById(id); return t ? t.textContent.replace(/\s+/g, " ").trim() : ""; }).join(" ")) : "";
      const liveTexts = [...document.querySelectorAll("[aria-live], [role='status'], [role='alert']")]
        .map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
      return { rowText: row.textContent.replace(/\s+/g, " ").trim(),
               rowName: nameOf(row), boxName: nameOf(box),
               boxDescribedby: box ? box.getAttribute("aria-describedby") : null,
               frameTitle: frame ? frame.getAttribute("title") || "" : "",
               liveTexts };
    }).catch(() => null);
  }
  const announced = !!captcha && captcha.liveTexts.some((t) => /captcha|turnstile|human|verify|one more check|security check/i.test(t));
  const labelled = !!captcha && !!(captcha.rowName || captcha.boxName || captcha.boxDescribedby || /captcha|turnstile|human|verify|check/i.test(captcha.rowText));
  report.extended.captcha = { ...(captcha || { rendered: false }), labelled, announced };
  units++; if (!(captcha && labelled && announced)) failedUnits++;
  console.log(`captcha gate (CON-04): widget rendered=${!!captcha} labelled=${labelled} announced=${announced}${captcha ? ` live=[${captcha.liveTexts.join(" | ")}] rowText=${JSON.stringify(captcha.rowText)}` : " — the widget did not render on the rig in 12s"}`);
  await ctx.close();
  /* The blocked-script case, in a fresh context that cannot load Cloudflare at all: one
     more attempt (refused uncounted once challenged, so the count stays at two), then
     the error text is read. Honest text names the failed check or the director-reset
     route; the audited code answers the generic wrong-password sentence instead. */
  const bctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
  await bctx.route("**://challenges.cloudflare.com/**", (r) => r.abort());
  const bp = await bctx.newPage();
  await bp.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await bp.waitForTimeout(2500);
  await failedAttempt(bp, "wrong-password-three");
  const blockedErr = await bp.evaluate(() => { const e = document.getElementById("signin-err"); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; });
  const honest = /captcha|turnstile|human|verify|check could not|did not load|director|reset/i.test(blockedErr);
  report.extended.captchaBlockedScript = { errorText: blockedErr, honest };
  units++; if (!honest) failedUnits++;
  console.log(`captcha blocked script (CON-04): error=${JSON.stringify(blockedErr)} honest=${honest}`);
  await bctx.close();
}

/* Sign in once on the desktop; the session carries to every later context. */
const seedCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
const seedPage = await seedCtx.newPage();
report.keyboard.dialogAfterSignIn = await signIn(seedPage);
console.log(`dialog after sign-in: seen=${report.keyboard.dialogAfterSignIn.dialogSeen} focusInside=${report.keyboard.dialogAfterSignIn.focusInside} active=${report.keyboard.dialogAfterSignIn.active || "-"}`);
units++; if (report.keyboard.dialogAfterSignIn.dialogSeen && report.keyboard.dialogAfterSignIn.focusInside === false) failedUnits++;
/* Dialog naming assertions (follow-up, 28 November 2026), in the same style as the
   focus unit above: every open dialog must be NAMED by visible text (an
   aria-labelledby that resolves); the two dialogs of the post-sign-in stack —
   #acct-pop-sec and #pw-dlg, the pair this follow-up changed — must also be
   DESCRIBED by visible text, and the must-change prompt must be an alertdialog.
   (The Privacy Notice dialog, #notice-ask, can be the one this sign-in raises
   instead; it is named, and it carries no description element — describing it
   was not part of this follow-up.) When the rig's sign-in raised no dialog
   there is nothing to assert, and the unit passes on the recorded absence. */
{
  const da = report.keyboard.dialogAfterSignIn.dialogA11y || [];
  const badDialogs = da.filter((d) => !d.labelledby
    || ((d.id === "pw-dlg" || d.id === "acct-pop-sec") && !d.describedby)
    || (d.id === "pw-dlg" && d.role !== "alertdialog"));
  units++; if (badDialogs.length) failedUnits++;
  console.log(`dialog naming after sign-in: ${da.length ? da.map((d) => `${d.id}[role=${d.role}, labelledby=${JSON.stringify(d.labelledby)}, describedby=${JSON.stringify(d.describedby)}]`).join("; ") : "no dialog raised by this sign-in"}`);
}
/* CON-03, wizard half: the Training setup wizard's first step refuses to advance with
   no name ("Give the training a name." through wizard().fail()). The refusal must mark
   the failing field the same way the sign-in check above demands. On the audited code
   fail() only inserts role="alert" text, so this unit is the finding. */
{
  const p = seedPage;
  await p.goto(`${BASE}/#/admin/training`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2800);
  await closeDialogs(p);
  let wiz = { opened: false };
  try {
    await p.getByRole("button", { name: /Set up a training step by step/i }).first().click({ timeout: 10000 });
    await p.locator("#trn-f-title").waitFor({ state: "visible", timeout: 15000 });
    wiz.opened = true;
    const dlg = p.locator("dialog[open]").last();
    await dlg.getByRole("button", { name: /^Next$/ }).click({ timeout: 10000 });
    await p.waitForFunction(() => { const m = document.querySelector("dialog[open] .msg-error"); return m && m.textContent.trim().length > 0; }, null, { timeout: 10000 });
    wiz = { opened: true, ...(await p.evaluate(() => {
      const f = document.getElementById("trn-f-title");
      const msg = document.querySelector("dialog[open] .msg-error");
      const ids = f ? (f.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean) : [];
      const describedText = ids.map((id) => { const el = document.getElementById(id); return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }).join(" ");
      return { ariaInvalid: f ? f.getAttribute("aria-invalid") : null,
               describedby: f ? f.getAttribute("aria-describedby") : null, describedText,
               errorText: msg ? msg.textContent.replace(/\s+/g, " ").trim() : "",
               focusOnField: document.activeElement === f };
    })) };
  } catch (e) { wiz.detail = String(e && e.message || e).slice(0, 200); }
  report.extended.wizardError = wiz;
  units++; if (!(wiz.opened && wiz.ariaInvalid === "true" && wiz.describedText && wiz.describedText === wiz.errorText)) failedUnits++;
  console.log(`error state wizard (CON-03): opened=${wiz.opened} #trn-f-title aria-invalid=${JSON.stringify(wiz.ariaInvalid)} aria-describedby=${JSON.stringify(wiz.describedby)} resolves=${JSON.stringify(wiz.describedText)} error=${JSON.stringify(wiz.errorText)}${wiz.detail ? ` detail=${wiz.detail}` : ""}`);
  await closeDialogs(p);
}
const state = await seedCtx.storageState();

/* Home keyboard pass: first Tab targets (a skip link, if the page offers one, comes first)
 * and the focus style on the first control they reach. */
{
  const p = seedPage;
  await p.goto(`${BASE}/#/`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(2500);
  await closeDialogs(p);
  await p.evaluate(() => window.scrollTo(0, 0));
  const tabs = [];
  for (let i = 0; i < 10; i++) { await p.keyboard.press("Tab"); tabs.push(await p.evaluate(describeEl)); }
  const style = await p.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return { visible: false, why: "nothing focused" };
    const cs = getComputedStyle(e);
    const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
    return { visible: outline || (cs.boxShadow !== "none" && cs.boxShadow !== ""), on: `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}`, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, boxShadow: cs.boxShadow !== "none" ? "set" : "none" };
  });
  report.keyboard.home = { firstTabs: tabs, skipLinkTabPosition: tabs.findIndex((t) => /Skip To Content/.test(t)) + 1 || null, focusStyle: style };
  units++; if (!style.visible) failedUnits++;
  console.log(`keyboard home: tabs -> ${tabs.join(" | ")}; focus visible: ${style.visible} (${style.outline}, shadow ${style.boxShadow})`);
}
await seedCtx.close();

for (const [name, hash] of AUTH_PAGES) {
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, bypassCSP: true, storageState: state });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${hash}`, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2800);
    await closeDialogs(p);
    await scan(name, p, width);
    await ctx.close();
  }
}
/* ---- one game dialog: Find That Building!, Pin Drop mode (CON-05) ----
 * Compass is dark by default, so the director fixture switches it on through the same
 * action the Admin pane calls — rig state only, on the seeded throwaway database. */
let cookieHeader = (state && state.cookies || []).map((c) => `${c.name}=${c.value}`).join("; ");
async function apiAsDirector(action, body = {}) {
  const r = await fetch(`${BASE}/api`, { method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", cookie: cookieHeader },
    body: JSON.stringify({ action, ...body }) }).then((x) => x.json()).catch((e) => ({ ok: false, error: String(e) }));
  return r;
}
const liveSnapshot = () => {
  const live = [...document.querySelectorAll("[aria-live], [role='status'], [role='alert']")]
    .map((e) => ({ live: e.getAttribute("aria-live") || e.getAttribute("role"), text: e.textContent.replace(/\s+/g, " ").trim() })).filter((x) => x.text);
  const chosen = document.querySelector(".cp-chosen");
  const inLive = (el) => { for (let n = el; n; n = n.parentElement) if (n.getAttribute && (n.getAttribute("aria-live") || ["status", "alert"].includes(n.getAttribute("role")))) return true; return false; };
  return { live, chosenText: chosen ? chosen.textContent.replace(/\s+/g, " ").trim() : "", chosenInLive: chosen ? inLive(chosen) : false };
};
{
  const g = { steps: [] };
  try {
    const sw = await apiAsDirector("adminSetRewardFeatures", { on: { resourceQuiz: true, resourceBoard: true } });
    g.featureSwitch = sw && sw.ok === true;
    /* Every bank question starts as a draft and drafts are off by default, so a fresh
       rig has nothing to ask (suite_compass §"drafts off" proves exactly that). The
       staging rehearsal setting — drafts may be shown and scored, set by a super admin
       through the same action suite_compass uses — is what makes a round playable. */
    const dr = await apiAsDirector("adminCompassSave", { settings: { drafts: "scored" } });
    g.draftsScored = !!(dr && dr.ok === true && dr.settings && dr.settings.drafts === "scored");
    /* A fresh context that signs in for itself, rather than one fed the journeys'
       storage state: the sign-in above loads the Compass board while the game is
       still switched off, and a stored state carrying that board (or the stored
       session's own furniture) must not decide what this context sees. signIn()
       re-seeds the build account, which also clears any board the account had. */
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true });
    const p = await ctx.newPage();
    await signIn(p);
    g.steps.push("signed in fresh");
    /* The re-seed inside signIn() replaced the build account and ended its earlier
       sessions, so the exit-survey block below needs this context's fresh cookie. */
    const freshState = await ctx.storageState();
    cookieHeader = (freshState.cookies || []).map((c) => `${c.name}=${c.value}`).join("; ");
    /* The game's own address, in its page presentation — the same engine and the same
       screens the pop-up dialog (#cp-dlg) carries, reached without the Learning Games
       page's card gate (its Find That Building! card also wants the board's building
       types counted, which a fresh fixture has not done). */
    await p.goto(`${BASE}/#/play/buildings`, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(3500);
    await closeDialogs(p);
    /* The mode and difficulty choices sit behind the home's "Choose a Mode" button
       until it is pressed, so the Pin Drop button exists in the text before it is
       ever visible. */
    const chooseMode = p.getByRole("button", { name: /Choose a Mode/i });
    if (await chooseMode.count()) { await chooseMode.first().click().catch(() => {}); await p.waitForTimeout(600); }
    await p.getByRole("button", { name: /Pin Drop/i }).first().waitFor({ state: "visible", timeout: 20000 });
    g.steps.push("game home on screen");
    await scan("game-find-that-building", p, 1280);
    const dlg = p;
    const gotIt = dlg.getByRole("button", { name: /Got It/i });
    if (await gotIt.count()) { await gotIt.first().click().catch(() => {}); await p.waitForTimeout(600); }
    await dlg.getByRole("button", { name: /Pin Drop/i }).first().click({ timeout: 10000 });
    g.steps.push("pin drop mode chosen");
    await p.waitForTimeout(800);
    /* Start the round: the dialog's primary play control (its label varies by state). */
    /* By id, not by a Play/Start name search: the game header carries icon-only
       buttons whose accessible names also begin with those words, and a name search
       reaches one of those first. */
    await dlg.locator("#ftb-play").click({ timeout: 10000 });
    await p.locator("#cp-map").waitFor({ state: "visible", timeout: 20000 });
    g.steps.push("pin round on screen");
    await p.waitForTimeout(800);
    const demo = dlg.getByRole("button", { name: /Got It/i });
    if (await demo.count()) { await demo.first().click().catch(() => {}); await p.waitForTimeout(600); await p.locator("#cp-map").waitFor({ state: "visible", timeout: 10000 }); }
    await p.locator("#cp-map").focus();
    await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowDown");
    await p.waitForTimeout(500);
    const afterMove = await p.evaluate(liveSnapshot);
    const crosshairAnnounced = afterMove.live.some((x) => /crosshair|pin|metres|meters|distance|building/i.test(x.text));
    g.crosshair = { ...afterMove, crosshairAnnounced };
    units++; if (!crosshairAnnounced) failedUnits++;
    console.log(`game crosshair (CON-05): announced=${crosshairAnnounced} live=[${afterMove.live.map((x) => x.text).join(" | ")}]`);
    await p.keyboard.press(" ");
    await p.waitForTimeout(900);
    const afterPin = await p.evaluate(liveSnapshot);
    const pinAnnounced = afterPin.chosenInLive || afterPin.live.some((x) => /pin placed/i.test(x.text));
    g.pin = { ...afterPin, pinAnnounced };
    units++; if (!pinAnnounced) failedUnits++;
    console.log(`game pin placement (CON-05): status text=${JSON.stringify(afterPin.chosenText)} inLiveRegion=${afterPin.chosenInLive} announced=${pinAnnounced}`);
    await dlg.getByRole("button", { name: /^Check$/ }).first().click({ timeout: 10000 });
    await p.locator(".ftb-said").waitFor({ state: "visible", timeout: 15000 });
    await p.waitForTimeout(600);
    const afterCheck = await p.evaluate(() => {
      const said = document.querySelector(".ftb-said");
      const inLive = (el) => { for (let n = el; n; n = n.parentElement) if (n.getAttribute && (n.getAttribute("aria-live") || ["status", "alert"].includes(n.getAttribute("role")))) return true; return false; };
      const live = [...document.querySelectorAll("[aria-live], [role='status'], [role='alert']")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
      return { resultText: said ? said.textContent.replace(/\s+/g, " ").trim() : "", resultInLive: said ? inLive(said) : false, live };
    });
    const resultAnnounced = afterCheck.resultInLive || afterCheck.live.some((x) => x && x === afterCheck.resultText);
    g.result = { ...afterCheck, resultAnnounced };
    units++; if (!resultAnnounced) failedUnits++;
    console.log(`game result (CON-05): result=${JSON.stringify(afterCheck.resultText)} inLiveRegion=${afterCheck.resultInLive} announced=${resultAnnounced}`);
    await ctx.close();
  } catch (e) {
    g.detail = String(e && e.message || e).slice(0, 300);
    /* What the game page was actually showing when it failed, kept in the report so a
       reachability failure can be told apart from a finding without a re-run. */
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      const gp = pages[pages.length - 1];
      if (gp) g.pageSeen = await gp.evaluate(() => ({ hash: location.hash, text: (document.getElementById("view") || document.body).textContent.replace(/\s+/g, " ").slice(0, 300) }));
    } catch { /* the page is gone; the detail above stands */ }
    /* The round could not be reached on the rig: the three CON-05 units above may not
       all have run. Fail the ones that did not, and say why — a reachability failure is
       recorded as such, never dressed as a pass. */
    const ran = ["crosshair", "pin", "result"].filter((k) => g[k]);
    for (const k of ["crosshair", "pin", "result"]) if (!g[k]) { units++; failedUnits++; console.log(`game ${k} (CON-05): NOT REACHED — ${g.detail}`); }
    if (!ran.length) console.log(`game dialog (CON-05): NOT REACHED — ${g.detail}`);
  }
  report.extended.game = g;
}

/* ---- the standalone exit-survey page (CON-06) ----
 * The fictional member is marked graduated by the director fixture and sent a survey
 * link through the real actions; the page itself is then visited signed-out, the way
 * its real readers arrive. */
{
  const x = {};
  try {
    const mark = await apiAsDirector("adminSetExitStatus", { username: A11Y_MEMBER, kind: "graduated" });
    x.marked = mark && mark.ok === true;
    const send = await apiAsDirector("adminExitSurveySend", { username: A11Y_MEMBER, how: "link", confirm: true });
    const token = String((send && send.link) || "").split("#t=")[1] || "";
    x.sent = !!(send && send.ok === true && token);
    if (!x.sent) throw new Error(`no survey link: ${JSON.stringify(send).slice(0, 200)}`);
    const surveyUrl = `${BASE}/exit-survey.html#t=${token}`;
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, bypassCSP: true });
      const p = await ctx.newPage();
      await p.goto(surveyUrl, { waitUntil: "domcontentloaded" });
      await p.locator("#exit-form").waitFor({ state: "visible", timeout: 15000 });
      await p.waitForTimeout(600);
      await scan("exit-survey", p, width);
      if (width === 1280) {
        /* A refused Next: step 1 arrives with only the name filled in, so it must be
           refused — and the error must NAME the unanswered question (CON-06). */
        await p.click("#exit-next");
        await p.waitForFunction(() => { const e = document.getElementById("exit-error"); return e && !e.hidden && e.textContent.trim().length > 0; }, null, { timeout: 10000 });
        const refusal = await p.evaluate(() => {
          const step = document.querySelector(".exit-step:not([hidden])");
          const labels = step ? [...step.querySelectorAll("legend, label")]
            .map((e) => e.textContent.replace(/\s+/g, " ").replace(/\s*\*$/, "").trim()).filter((t) => t.length > 3) : [];
          const err = document.getElementById("exit-error");
          return { errorText: err ? err.textContent.replace(/\s+/g, " ").trim() : "", labels };
        });
        const namesQuestion = refusal.labels.some((l) => refusal.errorText.includes(l.slice(0, 24)));
        x.refusal = { ...refusal, namesQuestion };
        units++; if (!namesQuestion) failedUnits++;
        console.log(`exit survey error (CON-06): error=${JSON.stringify(refusal.errorText)} namesQuestion=${namesQuestion} questions=[${refusal.labels.join(" | ")}]`);
        /* Walk the survey: answer each step's questions generically (first option of
           every choice group, a line of text in every box), Next through to the last
           step, and read where focus landed on arrival there. */
        const answerStep = () => {
          const step = document.querySelector(".exit-step:not([hidden])");
          if (!step) return;
          step.querySelectorAll("fieldset").forEach((fs) => {
            const first = [...fs.querySelectorAll("input[type='radio'], input[type='checkbox']")].find((i) => i.value !== "Other");
            if (first && ![...fs.querySelectorAll("input")].some((i) => i.checked)) first.click();
          });
          step.querySelectorAll("input[type='text'], input[type='email'], textarea").forEach((i) => {
            if (i.hidden || i.classList.contains("opt-other") || i.value.trim()) return;
            i.value = i.type === "email" ? "a11y.fictional@example.org" : "A fictional answer.";
            i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true }));
          });
        };
        let arrived = null;
        for (let s = 0; s < 12 && !arrived; s++) {
          const nowLast = await p.evaluate(() => { const n = document.getElementById("exit-next"); return !!(n && n.hidden); });
          if (nowLast) {
            arrived = await p.evaluate(() => {
              const a = document.activeElement;
              return { tag: a ? a.tagName.toLowerCase() : "", id: a ? a.id || "" : "", isBody: !a || a === document.body,
                       stepLine: (document.getElementById("exit-step-line") || {}).textContent || "" };
            });
            break;
          }
          await p.evaluate(answerStep);
          await p.click("#exit-next");
          await p.waitForTimeout(700);
        }
        x.focusOnLastStep = arrived;
        units++; if (!(arrived && !arrived.isBody)) failedUnits++;
        console.log(`exit survey focus (CON-06): on last step activeElement=${arrived ? `${arrived.tag}${arrived.id ? `#${arrived.id}` : ""}` : "walk did not arrive"} droppedToBody=${arrived ? arrived.isBody : "unknown"} step=${JSON.stringify(arrived ? arrived.stepLine : "")}`);
      }
      await ctx.close();
    }
  } catch (e) {
    x.detail = String(e && e.message || e).slice(0, 300);
    if (!x.refusal) { units++; failedUnits++; console.log(`exit survey error (CON-06): NOT REACHED — ${x.detail}`); }
    if (!x.focusOnLastStep) { units++; failedUnits++; console.log(`exit survey focus (CON-06): NOT REACHED — ${x.detail}`); }
  }
  report.extended.exitSurvey = x;
}

await browser.close();
putRigAway();

fs.mkdirSync(path.join(ROOT, "previews"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "previews", "a11y-report.json"), JSON.stringify(report, null, 2));
console.log(`serious/critical violations: ${seriousTotal}`);
console.log(`${units - failedUnits} passed, ${failedUnits} failed`);
process.exit(failedUnits ? 1 : 0);
