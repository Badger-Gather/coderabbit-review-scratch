#!/usr/bin/env node
/* npm run editable — EVERY WORD A PERSON READS MUST BE EDITABLE (the intranet's rule, and its gate).
 *
 * Walks the homepage, every information page, the private response page, and every portal screen for every
 * role, through a fictional SPILL from screening to delivery, on a running dev server. Each visible
 * run of words (and each aria-label, placeholder, title and alt) is classed as
 *   editable  drawn from a registry key (content.js traces which key drew which words)
 *   data      a value from the server: a name, a SPILL's text, a topic, a resource from the catalog
 *   computed  a date, a number, an ID, punctuation
 *   UNOWNED   none of these — hard-coded words nobody can change                      <- the defect
 * Prints every UNOWNED string with its page; exits 1 if there are any. Read the output, not only the
 * exit code. Words inside [data-data] are declared data. Words inside [data-tooling] (the editors' own
 * containers) get no blanket pass (S1 amendment, 5 November 2026): each string is proofed on its own —
 * traced to a key like any other word, or equal to a name or help field's current value (the meta.*
 * keys), or to the key of the field whose row holds it, or to that field's own stored value. A string
 * that is none of these is UNOWNED, and a self-check below plants a hard-coded string inside an editor
 * container and fails the run if the gate does not catch it.
 * ONLY="editor,case: review" checks only the screens whose name contains one of those words (ops/only.mjs; EDITABLE_ONLY,
 * its older name, still works), skipping the setup only the others need. */

import { trainingLayout } from "./training-layout-check.mjs";
import { recruitmentWizard } from "./recruitment-wizard-check.mjs";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";
import { INFO_PAGES } from "../site/shared/pages.mjs";
import { only } from "./only.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
const MAILBOX = path.join(ROOT, ".local", "mailbox");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ONLY = only(process.env.ONLY || process.env.EDITABLE_ONLY);

const browser = await chromium.launch();
const findings = [];

/* A fictional application (the apply form, the applicant's page), checked in at training by Membership, so the applicant's own page and an open
 * onboarding form are covered too. Returns { token, id } or null when the apply form has no sessions. */
async function fictionalApplicant(newPage, label) {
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
  await call(p, "applicants.attendance", { ids: [id], value: "attended" });
  await p.context().close();
  return { token, id };
}
/* The per-slot proof for editor containers: every field key, every name/help value as published
 * (the meta.* fields resolved over the bundle's overrides), and every stored value's words. */
const { FIELDS: PROOF_FIELDS, resolveContent: proofResolve } = await import("../site/shared/registry.mjs");
const { TOKENS: PROOF_TOKENS } = await import("../site/shared/theme.mjs");
let proofBundle = {};
try { proofBundle = (await (await fetch(`${BASE}/api/public/bundle`)).json()).content || {}; } catch { /* defaults only */ }
const PROOF_RESOLVED = proofResolve(proofBundle);
const PROOF = { keys: PROOF_FIELDS.map((f) => f.key), meta: [], values: [], fieldVals: {} };
{
  const stringsOf = (set, v) => {
    // A value's own lines are proof strings too (as collect() splits them for page data): an
    // editor row showing one line of a stored paragraph is showing that field's value.
    if (typeof v === "string") { if (v) { const whole = v.replace(/\s+/g, " ").trim(); if (whole) set.add(whole); for (const line of v.split(/\n+/)) { const l = line.replace(/\s+/g, " ").trim(); if (l) set.add(l); } } }
    else if (v && typeof v === "object") Object.values(v).forEach((x) => stringsOf(set, x));
  };
  const metaSet = new Set(); const valSet = new Set();
  for (const f of PROOF_FIELDS) {
    const own = new Set();
    stringsOf(own, f.default); stringsOf(own, PROOF_RESOLVED[f.key]);
    for (const v of [f.default, PROOF_RESOLVED[f.key]]) {
      if (v && typeof v === "object") { own.add(JSON.stringify(v)); own.add(JSON.stringify(v, null, 2)); }
    }
    PROOF.fieldVals[f.key] = [...own];
    for (const x of own) valSet.add(x);
    if (f.key.startsWith("meta.")) { const v = PROOF_RESOLVED[f.key]; if (typeof v === "string" && v) metaSet.add(v); }
  }
  // A theme token's stored values (a colour, a font's name) shown in its own editor row are
  // values in the same sense: the theme document's data, not words fixed in code.
  for (const tok of PROOF_TOKENS) {
    if (typeof tok.default === "string" && tok.default) valSet.add(tok.default);
    for (const o of tok.options || []) if (typeof o === "string" && o) valSet.add(o);
  }
  PROOF.meta = [...metaSet];
  PROOF.values = [...valSet];
}

const checked = [];
const tooling = [];
const slow = [];

async function open(who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  /* Off-site requests are aborted so the sweep stays on the dev copy — except the human
   * check's own hosts (the forms load Cloudflare Turnstile, and its test key passes on
   * its own): with those aborted the check can never pass and the home form's later
   * screens are never reached (found 3 December 2026, wiring this crawl into the check). */
  await ctx.route((u) => !u.href.startsWith(BASE) && u.hostname !== "challenges.cloudflare.com", (r) => r.abort());
  await ctx.addInitScript(() => { window.__SPILL_TRACE__ = true; });
  const p = await ctx.newPage();
  p.apiStrings = new Set();
  p.pending = [];
  p.on("response", (res) => {
    // The tutorials' recording (assets/tutorial/scenes.json) is the server's answers too: its people and SPILLs are data.
    if (!res.url().includes("/api") && !res.url().includes("/assets/tutorial/")) return;
    // Redirects, styles and decorative images supply no JSON data to the ownership lookup.
    if (!(res.headers()["content-type"] || "").includes("application/json")) return;
    p.pending.push(res.json().then((j) => collect(j, p.apiStrings)).catch(() => {}));
  });
  if (who) { await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`); await p.waitForLoadState("networkidle"); }
  return p;
}
function collect(v, set) {
  if (v === null || v === undefined) return;
  if (typeof v === "string" || typeof v === "number") { const s = String(v).replace(/\s+/g, " ").trim(); if (s) { set.add(s); for (const line of String(v).split(/\n+/)) { const l = line.replace(/\s+/g, " ").trim(); if (l) set.add(l); } } return; }
  if (Array.isArray(v)) { for (const x of v) collect(x, set); return; }
  if (typeof v === "object") for (const x of Object.values(v)) collect(x, set);
}
const api = (p, action, body = {}) => p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);

/* Runs in the page. Classifies every visible string; strings inside [data-tooling] containers are
 * proofed slot by slot against window.__SPILL_PROOF__ (installed by the first classify on a page). */
async function CLASSIFY_PAGE({ data: dataList, proof }) {
  if (proof) {
    window.__SPILL_PROOF__ = { keys: new Set(proof.keys), meta: new Set(proof.meta), values: new Set(proof.values),
      fieldVals: proof.fieldVals, long: proof.values.filter((v) => v.length >= 8) };
  }
  const P = window.__SPILL_PROOF__ || null;
  const tooling = { n: 0 };
  const lookup = window.__SPILL_TRACE_LOOKUP__;
  if (!lookup) return ["(tracing did not start on this page)"];
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const data = new Set(dataList);
  const dataArr = dataList.filter((s) => s.length >= 4);
  /* A string is data when it IS a data value, or when it is plainly a piece of one: a whole-word
   * part that makes up at least half of the value (a first name drawn from a full name), or a long
   * literal opening of one (a value the page shows cut short). A short word that merely occurs
   * somewhere inside a long value is NOT data — until 4 December 2026 (audit S06 HIGH-1) any string
   * of 4+ characters occurring anywhere in any data string counted, so hard-coded words like
   * Cancel, Save and Settings were waved through wherever a SPILL's text or a recorded tutorial
   * happened to contain them. */
  const wordPart = (d, s) => {
    let i = d.indexOf(s);
    while (i !== -1) {
      const before = i === 0 ? "" : d[i - 1];
      const after = i + s.length >= d.length ? "" : d[i + s.length];
      if (!/[\p{L}\p{N}_]/u.test(before) && !/[\p{L}\p{N}_]/u.test(after)) return true;
      i = d.indexOf(s, i + 1);
    }
    return false;
  };
  const isData = (s) => data.has(s) || (s.length >= 4 && dataArr.some((d) =>
    (s.length * 2 >= d.length && wordPart(d, s)) || (s.length >= 24 && d.startsWith(s))));
  const computed = (s) => /^[\d\s.,:;/#%+\-–—()·|→←↑↓…*?!"'“”‘’×✓✗○•◷Ⅱ]*$/.test(s) || /^#[0-9a-f]{3,8}$/i.test(s)
    || /^(SPILL|PRAC|OM)-[0-9A-Z-]+$/.test(s) || /^#\d+$/.test(s) || /^v?\d+(\.\d+)*$/.test(s)
    || /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b[\w ,:]*(AM|PM)?( C[DS]T)?$/.test(s)
    || /\b(AM|PM) C[DS]T\b/.test(s) || /^\d{4}-\d{2}(-\d{2})?$/.test(s)
    || /^\{\{[a-z0-9_]+\}\}$/.test(s);
  const owned = (node, s) => {
    if (lookup(s)) return true;
    let el = node.parentElement;
    for (let i = 0; el && i < 4; i++, el = el.parentElement) { if (lookup(el.textContent)) return true; if (el.matches("[data-data]")) return true; }
    return false;
  };
  /* One slot's own proof, inside an editor container: the string is a name or help value (meta.*),
   * a field's key, the stored value of the field whose row holds it, any stored value's words, or
   * a piece of one (a snippet, one line of a paragraph). Anything else there is unowned. */
  const toolingOwned = (node, s) => {
    if (!P) return false;
    const host = node.parentElement || node;
    if (!host.closest || !host.closest("[data-tooling]")) return false;
    if (P.meta.has(s) || P.keys.has(s) || P.values.has(s)) return true;
    const row = host.closest("[data-key]");
    if (row && (P.fieldVals[row.dataset.key] || []).includes(s)) return true;
    if (s.length >= 8 && P.long.some((v) => (s.length * 2 >= v.length && wordPart(v, s)) || (s.length >= 24 && v.startsWith(s)))) return true;
    return false;
  };
  // A run of words may be several texts joined by punctuation ("Label · value", "Sentence. Sentence.").
  const SPLITS = [/\s+[·|]\s+/, /(?<=[.!?])\s+/, /\s+[—–]\s+/, /\s*:\s+/, /,\s+/, /\s*[()→←]\s*/];
  const piecesOk = (node, s, depth = 0) => {
    if (lookup(s) || isData(s) || computed(s) || owned(node, s) || toolingOwned(node, s)) return true;
    const trimmed = s.replace(/^[\s:;,·—–-]+|[\s:;,·—–-]+$/g, "");
    if (trimmed && trimmed !== s) return piecesOk(node, trimmed, depth);
    if (depth >= SPLITS.length) return false;
    for (let i = depth; i < SPLITS.length; i++) {
      const parts = s.split(SPLITS[i]).map(norm).filter(Boolean);
      if (parts.length > 1 && parts.every((x) => piecesOk(node, x, i + 1))) return true;
    }
    return false;
  };
  const out = new Set();
  const SKIP = "script, style, noscript, template, option, select, textarea, [data-data], .edit-bar";
  tooling.n = document.querySelectorAll("[data-tooling]").length;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = norm(n.nodeValue);
    if (!s) continue;
    const el = n.parentElement;
    if (!el || el.closest(SKIP)) continue;
    if (!el.getClientRects().length) continue;
    if (owned(n, s) || isData(s) || computed(s) || piecesOk(n, s)) continue;
    out.add(s.slice(0, 120));
  }
  for (const el of document.querySelectorAll("[aria-label], [placeholder], [title], img[alt]")) {
    if (el.closest(SKIP)) continue;
    for (const a of ["aria-label", "placeholder", "title", "alt"]) {
      const v = norm(el.getAttribute(a));
      if (!v || lookup(v) || isData(v) || computed(v) || piecesOk(el, v)) continue;
      out.add(`[${a}] ${v.slice(0, 100)}`);
    }
  }
  if (document.title && !piecesOk(document.body, norm(document.title))) out.add(`[title tag] ${document.title}`);
  return [[...out], tooling.n];
}

/* The tutorial recording's own strings are data (the header comment says so): the sandbox
 * replays them inside the page, where the response collector cannot see them, so they are read
 * from the file here. They are merged into a classification's data set ONLY for the tutorial
 * walk's own screens — the screens where the recording is actually on show. Merging them into
 * every screen (as this did until 4 December 2026, audit S06 HIGH-1) put 5,495 recorded strings
 * behind every page, and any hard-coded word occurring inside one of them was waved through as
 * "data" on pages that have nothing to do with the tutorials. */
const TUTORIAL_DATA = (() => {
  const set = new Set();
  try { collect(JSON.parse(fs.readFileSync(path.join(ROOT, "site", "assets", "tutorial", "scenes.json"), "utf8")), set); } catch { /* no recording */ }
  return [...set];
})();

async function classify(p, tutorial = false) {
  // A reload (the tutorial walk reloads between tutorials) wipes the page's proof store;
  // the proof is sent again whenever the page no longer holds it.
  const held = await p.evaluate(() => !!window.__SPILL_PROOF__).catch(() => false);
  const proof = held ? null : PROOF;
  return p.evaluate(CLASSIFY_PAGE, { data: tutorial ? [...p.apiStrings, ...TUTORIAL_DATA] : [...p.apiStrings], proof });
}

async function inspect(p, name) {
  if (!ONLY.wanted(name)) return;
  // Playwright's "network idle" can fail to arrive on a page holding a sandboxed email preview even
  // with nothing in flight; the page is checked as it stands either way.
  try { await p.waitForLoadState("networkidle", { timeout: 8000 }); }
  catch { slow.push(name); }
  if (process.env.EDITABLE_VERBOSE) console.log("checking", name, p.url());
  await sleep(500);
  let pendingTimer;
  try {
    await Promise.race([Promise.all(p.pending), new Promise((_, reject) => {
      pendingTimer = setTimeout(() => reject(new Error(`response data did not settle while checking ${name}`)), 30000);
    })]);
  } finally { clearTimeout(pendingTimer); }
  const [unowned, toolingCount] = await classify(p, name.startsWith("tutorial "));
  checked.push(name);
  if (toolingCount) tooling.push(`${name}: ${toolingCount}`);
  for (const u of unowned) findings.push({ page: name, text: u });
}

/* One screen on its own: skipped, page load and all, when ONLY leaves it out. A screen that later steps build on is
 * load() then inspect(), so the steps still find the page. */
async function visit(p, name, target, then) {
  if (!ONLY.wanted(name)) return;
  await load(p, target, then);
  await inspect(p, name);
}
async function load(p, target, then) {
  await p.goto(`${BASE}${target}`);
  await p.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await sleep(300);
  // Step-by-step screens: check every step, not only the one in view.
  const toggle = await p.$(".stepper-toggle[aria-pressed='false']");
  if (toggle) {
    // On the case page the toggle sits in the steps bar's settings menu: open the menu first.
    if (await toggle.evaluate((el) => !el.offsetParent) && await p.$(".stepper-menu-btn")) { await p.click(".stepper-menu-btn"); await sleep(200); }
    await toggle.click();
  }
  if (then) {
    if (!new URL(p.url()).pathname.startsWith("/portal/")) await dismissAnnouncements(p);
    await then(p);
  }
}

async function dismissAnnouncements(p) {
  // Queue entries open after the prior dialog closes; wait through that gap before continuing.
  for (let attempt = 0; attempt < 6; attempt++) {
    const close = p.locator("dialog.ann-dialog[open] .ann-close").last();
    if (await close.count()) await close.click();
    await sleep(800);
    if (!await p.$("dialog.ann-dialog[open]")) return;
  }
  throw new Error("announcement queue did not settle before opening the checked control");
}

async function openRecruitmentForm(p, kind) {
  const selector = kind === "group" ? ".recruit-group button" : ".recruit-options section:not(.recruit-group) button";
  await dismissAnnouncements(p);
  // An announcement can arrive after the form: dismiss it through its real control, then retry.
  for (let attempt = 0; attempt < 6; attempt++) {
    const close = p.locator("dialog.ann-dialog[open] .ann-close").last();
    if (await close.count()) await close.click();
    try { await p.click(selector, { timeout: 3000 }); return; }
    catch (error) { if (attempt === 5 || !await p.$("dialog.ann-dialog[open]")) throw error; }
  }
}

// ---- public pages
{
  const p = await open(null);
  // Every information page, then a testimonial opened (its "Show less" button).
  for (const page of INFO_PAGES) await visit(p, `page ${page.path}`, page.path);
  for(const kind of ["question","group"]) await visit(p,`recruitment public ${kind} form`,"/get-involved/",async(pg)=>{
    await pg.route("**/api/public/recruitment",r=>r.fulfill({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,captchaSiteKey:"1x00000000000000000000AA"}}));
    await pg.reload();await pg.waitForSelector(".recruit-options button");await sleep(1000);
    await openRecruitmentForm(pg, kind);
  });
  await visit(p, "page /testimonials/ with the stories turned to the next page", "/testimonials/", async (pg) => { const b = await pg.$("#stories-next"); if (b) { await b.click(); await sleep(200); } });
  if (ONLY.any(["home", "home with Learn more open", "home form errors", "home after sending"])) {
    await load(p, "/");
    await inspect(p, "home");
    // The accessibility settings dialog, opened: its words are the panel.a11y.* texts
    // (3 December 2026 — before that the dialog was the crawl's blind spot, because
    // nothing in the sweep opened it).
    await p.click(".a11y-fab");
    await p.waitForSelector("dialog.a11y-dialog[open]");
    await sleep(300);
    await inspect(p, "home with accessibility settings open");
    await p.keyboard.press("Escape");
    await p.click("#learn-toggle");
    await inspect(p, "home with Learn more open");
    await p.click("#spill-submit");
    await inspect(p, "home form errors");
    await p.fill("#spill-email", "fictional.editable@wisc.edu");
    await p.fill("#spill-message", `Fictional SPILL for the editability check (${Date.now()}): a long week, and nobody to tell about it.`);
    await p.waitForSelector('[data-captcha-passed="true"]', { state: "attached", timeout: 30000 });
    await p.click("#spill-submit");
    await p.waitForSelector("#success");
    await inspect(p, "home after sending");
  }
  // On a break (vacation mode), switched on and off by the technical administrator.
  if (ONLY.any(["home on a break", "home on a break, support pop-up"])) {
    const ta = await open("taylor.brooks@example.org");
    await api(ta, "ops.setting.save", { key: "intake.break", value: true, reason: "editability check" });
    await load(p, "/");
    await inspect(p, "home on a break");   // its pop-up (announcements.mjs › on-break) checked open, then closed
    for (let i = 0; i < 6 && (await p.$("dialog.ann-dialog[open]")); i++) { await p.keyboard.press("Escape"); await sleep(500); }
    await p.click("#break-support");
    await p.waitForSelector("#panel[open]");
    await sleep(700);
    await inspect(p, "home on a break, support pop-up");
    await p.keyboard.press("Escape");
    await api(ta, "ops.setting.save", { key: "intake.break", value: false, reason: "editability check" });
    await ta.context().close();
  }
  await visit(p, "response invalid link", "/response/#t=not-a-real-token-for-the-editability-check-0000");
  await p.context().close();
}

// ---- applying, and the applicant's own page
{
  const JOINED = ["join page", "join form topic_form", "join form resource_form", "join form onboarding_form", "applicant", "applicant: correct or override (⚙)"];
  const applicant = ONLY.any(JOINED) ? await fictionalApplicant(async () => (await browser.newContext()).newPage(), "editable") : null;
  let p = await open(null);
  await visit(p, "apply", "/apply/");
  for (const step of [1, 2, 3, 4]) {
    await visit(p, `apply step ${step + 1}`, "/apply/", async (pg) => { await pg.evaluate((s) => sessionStorage.setItem("spill.apply.draft", JSON.stringify({ answers: {}, step: s })), step); await pg.reload(); await sleep(500); });
  }
  await visit(p, "join invalid link", "/join/#t=not-a-real-token-for-the-editability-check-0000");
  await p.context().close();
  if (applicant) {
    p = await open(null);
    await visit(p, "join page", `/join/#t=${applicant.token}`);
    for (const key of ["topic_form", "resource_form", "onboarding_form"]) {
      await visit(p, `join form ${key}`, "/join/", async (pg) => { await pg.evaluate((k) => { location.hash = `#form-${k}`; }, key); await pg.waitForSelector("form"); await sleep(400); });
    }
    await p.context().close();
    p = await open("morgan.lee@example.org");
    await visit(p, "applicant", `/portal/#/applicants/${applicant.id}`);
    await visit(p, "applicant: correct or override (⚙)", `/portal/#/applicants/${applicant.id}`, async (pg) => { await pg.click(".applicant-edit-btn"); await pg.waitForSelector("dialog[open]"); await sleep(300); });
    await p.context().close();
  } else if (ONLY.any(JOINED)) findings.push({ page: "join page", text: "(no training sessions on the apply form, so the applicant's page was not checked)" });
}

// ---- static portal screens, one role each
const SCREENS = [
  ["training joined", null, "/get-involved/", trainingLayout],
  ["portal sign-in", null, "/portal/#/signin"],
  ["portal local resources", "jordan.rivera@example.org", "/portal/#/local-resources"],
  ["portal training sessions", "morgan.lee@example.org", "/portal/#/training-sessions"],
  ["portal set password", null, "/portal/#/set-password"],
  ["supporter home", "alex.moreno@example.org", "/portal/#/"],
  ["portal accessibility settings", "alex.moreno@example.org", "/portal/#/", async (pg) => { await dismissAnnouncements(pg); await pg.click(".a11y-fab"); await pg.waitForSelector("dialog.a11y-dialog[open]"); await sleep(300); }],
  ["supporter assignments", "alex.moreno@example.org", "/portal/#/assignments"],
  ["trainee practice", "harper.quinn@example.org", "/portal/#/practice"],
  ["coordinator queue", "jordan.rivera@example.org", "/portal/#/queue?tab=active"],
  ["coordinator triage", "jordan.rivera@example.org", "/portal/#/triage"],
  ["coordinator coverage", "jordan.rivera@example.org", "/portal/#/coverage"],
  ["practice review", "jordan.rivera@example.org", "/portal/#/practice-review"],
  ["practice send", "morgan.lee@example.org", "/portal/#/practice-send"],
  ["membership", "morgan.lee@example.org", "/portal/#/membership"],
  ["recruitment membership", "morgan.lee@example.org", "/portal/#/membership?tab=recruitment"],
  ["recruitment director", "priya.natarajan@example.org", "/portal/#/membership?tab=recruitment"],
  ["ops-recruitment", "morgan.lee@example.org", "/portal/#/ops/recruitment"],
  ["recruitment-contact-options", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","options")],
  ["recruitment-contact-cadence", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","cadence")],
  ["recruitment-contact-review", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","review")],
  ["recruitment-contact-reason", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","reason")],
  ["recruitment-availability-review", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"availability","review")],
  ["recruitment-approval-templates", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"approval","templates")],
  ["recruitment-approval-reason", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"approval","reason")],
  ["leadership", "priya.natarajan@example.org", "/portal/#/leadership"],
  ["purge", "avery.chen@example.org", "/portal/#/purge"],
  ["editor site", "casey.kim@example.org", "/portal/#/content?tab=site"],
  ["editor theme", "casey.kim@example.org", "/portal/#/content?tab=theme"],
  ["editor email", "casey.kim@example.org", "/portal/#/content?tab=email"],
  ["editor history", "casey.kim@example.org", "/portal/#/content?tab=history"],
  ["ops", "taylor.brooks@example.org", "/portal/#/ops"],
  ["ops health", "taylor.brooks@example.org", "/portal/#/ops/health"],
  ["mail queue", "taylor.brooks@example.org", "/portal/#/mail"],
  ["announcements", "taylor.brooks@example.org", "/portal/#/ops/announcements"],
  ["roles and permissions", "taylor.brooks@example.org", "/portal/#/ops/roles"],
  ["find: who can do this", "taylor.brooks@example.org", "/portal/#/ops/roles?find=who&cap=case.queue"],
  ["find: refused recently", "taylor.brooks@example.org", "/portal/#/ops/roles?find=refused"],
  ["find: check a person", "taylor.brooks@example.org", "/portal/#/ops/roles", async (pg) => { await pg.fill("#find-q", "Rowan"); await pg.press("#find-q", "Enter"); await pg.waitForSelector(".find-name"); await sleep(300); }],
  ["ops settings", "taylor.brooks@example.org", "/portal/#/ops/settings"],
  ["setup wizard", "taylor.brooks@example.org", "/portal/#/setup"],
  ["ops settings wizard", "taylor.brooks@example.org", "/portal/#/ops/settings", async (pg) => { await pg.click(".wizard-card button"); await pg.waitForSelector("dialog.wizard[open]"); await sleep(300); }],
  ["roster wizard", "morgan.lee@example.org", "/portal/#/membership", async (pg) => { await pg.click(".view-tabs-tools .menu-btn:has-text('Upload')"); await pg.click(".page-menu .menu-item:has-text('Roster')"); await pg.waitForSelector("dialog.wizard[open]"); await sleep(300); }],
  // 11 October 2026: Reminders, Held Mail, the pages' ⋯ and Upload ▾ menus open.
  ["reminders", "morgan.lee@example.org", "/portal/#/reminders"],
  ["held mail", "morgan.lee@example.org", "/portal/#/held"],
  ["membership upload menu", "morgan.lee@example.org", "/portal/#/membership", async (pg) => { await pg.click(".view-tabs-tools .menu-btn:has-text('Upload')"); await sleep(300); }],
  ["queue more menu", "jordan.rivera@example.org", "/portal/#/queue", async (pg) => { await pg.click(".tabs-row > .page-menu-wrap .menu-btn"); await sleep(300); }],
  // The bare #/applicants address lands on Membership › Onboarding since the combine
  // (3 December 2026), which the "membership" visit above already covers; the Applicants
  // section's own first screen is its Overview.
  ["applicants", "morgan.lee@example.org", "/portal/#/applicants?tab=overview"],
  ["applicants check-in", "morgan.lee@example.org", "/portal/#/applicants?tab=checkin"],
  ["applicants form answers", "morgan.lee@example.org", "/portal/#/applicants?tab=responses"],
  ["my forms", "jules.bennett@example.org", "/portal/#/myforms"],
  ["my form", "jules.bennett@example.org", "/portal/#/myforms/topic_form"],
  ["editor forms", "casey.kim@example.org", "/portal/#/content?tab=forms"],
  ["editor forms preview", "casey.kim@example.org", "/portal/#/content?tab=forms", async (pg) => { await pg.click("#fold-preview > summary"); await pg.waitForSelector(".forms-preview .form-steps"); await pg.click(".forms-preview .form-sheet-foot .btn-primary"); await sleep(300); }],
  ["editor forms preview sent", "casey.kim@example.org", "/portal/#/content?tab=forms", async (pg) => { await pg.click("#fold-preview > summary"); await pg.waitForSelector(".forms-preview .form-steps"); await pg.click(".forms-preview .form-steps li:last-child button"); await pg.click(".forms-preview .form-sheet-foot .btn-accent"); await pg.waitForSelector(".forms-preview .is-done"); }],
  ["editor onboarding form preview", "casey.kim@example.org", "/portal/#/content?tab=forms&form=onboarding_form", async (pg) => { await pg.click("#fold-preview > summary"); await pg.waitForSelector(".forms-preview .form-sheet"); await sleep(300); }],
];
for (const [name, who, target, then] of SCREENS) {
  if (!ONLY.any([name])) continue;
  const p = await open(who);
  await visit(p, name, target, then);
  await p.context().close();
}

// ---- the gate proves itself: a hard-coded string planted inside an editor container must be caught
if (ONLY.any(["editor site", "gate self-check"])) {
  const p = await open("casey.kim@example.org");
  await load(p, "/portal/#/content?tab=site");
  try { await p.waitForLoadState("networkidle", { timeout: 8000 }); } catch { /* checked as it stands */ }
  await sleep(500);
  await Promise.all(p.pending).catch(() => {});
  const PLANTED = "Zqxwv planted words nobody can edit";
  await p.evaluate((text) => {
    const host = document.querySelector(".edit-field[data-tooling]") || document.querySelector("[data-tooling]");
    const span = document.createElement("span");
    span.textContent = text;
    span.id = "gate-plant";
    host.appendChild(span);
  }, PLANTED);
  /* A second plant, an ordinary word this time (S06 HIGH-1, 4 December 2026): the nonsense string
   * above can never collide with a real data value, so it cannot catch a gate that waves real
   * words through as "data". The word is picked from this page's own data: a common interface
   * word that occurs inside a longer data value — precisely what the old substring rule waved
   * through — but is not itself a value here and stands in no whole-word relation to one, so the
   * tightened rule must catch a hard-coded button carrying it. (No fixed word can serve:
   * "Cancel", say, is the stored text of real fields, so on this page it IS data.) */
  const UI_WORDS = ["Cancel", "Save", "Settings", "Close", "Send", "Back", "Next", "Search", "Help", "Delete", "Edit", "Done", "Remove", "Add"];
  const dataHere = [...(p.apiStrings || [])];
  const wordPart = (d, s) => {
    let i = d.indexOf(s);
    while (i !== -1) {
      const before = i === 0 ? "" : d[i - 1];
      const after = i + s.length >= d.length ? "" : d[i + s.length];
      if (!/[\p{L}\p{N}_]/u.test(before) && !/[\p{L}\p{N}_]/u.test(after)) return true;
      i = d.indexOf(s, i + 1);
    }
    return false;
  };
  const exemptNow = (w) => dataHere.some((d) => d === w || (w.length >= 4 && d.length >= 4 && ((w.length * 2 >= d.length && wordPart(d, w)) || (w.length >= 24 && d.startsWith(w)))));
  const plantWord = UI_WORDS.find((w) => !exemptNow(w) && dataHere.some((d) => d.includes(w))) || UI_WORDS.find((w) => !exemptNow(w));
  if (plantWord) {
    await p.evaluate((word) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = word;
      b.id = "gate-plant-word";
      document.body.appendChild(b);
    }, plantWord);
  }
  const [plantFindings] = await classify(p);
  await p.evaluate(() => { for (const id of ["gate-plant", "gate-plant-word"]) { const el = document.getElementById(id); if (el) el.remove(); } });
  checked.push("gate self-check");
  if (!plantFindings.some((u) => u.includes("Zqxwv planted words"))) {
    findings.push({ page: "gate self-check", text: "a hard-coded string planted inside an editor container was not caught" });
  }
  if (plantWord && !plantFindings.some((u) => u === plantWord)) {
    findings.push({ page: "gate self-check", text: `a hard-coded "${plantWord}" button planted on the page was not caught — a real word waved through as data is the gate failing at its one job` });
  }
  await p.context().close();
}

// ---- the frame around every page: Today and its filters, Updates, search, More, the tour, People
const FRAME = [
  ["today", "jordan.rivera@example.org", "/portal/#/"],
  ["today waiting", "jordan.rivera@example.org", "/portal/#/?show=waiting"],
  ["today completed", "jordan.rivera@example.org", "/portal/#/?show=done"],
  ["today updates", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click("#bell-btn"); await sleep(600); }],
  ["today search", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.fill("#portal-search", "Harper"); await sleep(900); }],
  ["today search, nothing found", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.fill("#portal-search", "zzzz-nothing"); await sleep(900); }],
  ["today more", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click("#more-btn"); await sleep(300); }],
  ["today account", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click(".account-btn"); await sleep(300); }],
  ["today tour", "sam.okafor@example.org", "/portal/#/", async (pg) => { await pg.click(".tour-prompt .tour-go"); await sleep(400); }],
  ["today trainee journey", "harper.quinn@example.org", "/portal/#/"],
  ["today leadership", "priya.natarajan@example.org", "/portal/#/"],
  ["people", "morgan.lee@example.org", "/portal/#/people"],
  ["today pencil menu", "casey.kim@example.org", "/portal/#/", async (pg) => { await pg.click(".edit-fab"); await sleep(300); }],
  ["help", "jordan.rivera@example.org", "/portal/#/help"],
  ["help, every role's (associate director)", "priya.natarajan@example.org", "/portal/#/help"],
  ["help, for a content editor", "casey.kim@example.org", "/portal/#/help"],
];
for (const [name, who, target, then] of FRAME) {
  if (!ONLY.any([name])) continue;
  const p = await open(who);
  await visit(p, name, target, then);
  await p.context().close();
}

// ---- every tutorial at every stop: the card's words, the line above the page, and the practice copy's screens
{
  const p = await open("priya.natarajan@example.org");
  await p.goto(`${BASE}/portal/#/help`);
  await p.waitForSelector(".help-card");
  const list = await p.evaluate(async () => (await import("/assets/js/portal/tutorials.js")).TUTORIALS.filter((x) => !x.live).map((x) => ({ id: x.id, stops: x.stops.length })));
  const ready = () => p.waitForFunction(() => { const d = document.querySelector("dialog.tutorial-walk"); return d && d.open && !d.classList.contains("is-moving"); }, null, { timeout: 12000 });
  for (const tut of list) {
    const stops = Array.from({ length: tut.stops }, (_, n) => `tutorial ${tut.id}, stop ${n + 1}`);
    if (!ONLY.any(tut === list[0] ? [...stops, "help, after a tutorial (its line saying so)"] : stops)) continue;
    await p.goto(`${BASE}/portal/?r=${Date.now()}#/help`);
    await p.waitForSelector(`button[aria-describedby="tut-${tut.id}-s"]`);
    await p.click(`button[aria-describedby="tut-${tut.id}-s"]`);
    for (let n = 0; n < tut.stops; n++) {
      await ready();
      await sleep(150);
      await inspect(p, stops[n]);
      await p.click("dialog.tutorial-walk .coach-buttons .btn-primary");
    }
    await p.waitForFunction(() => !document.body.classList.contains("in-tutorial"), null, { timeout: 8000 });
    await sleep(200);
    if (tut === list[0]) await inspect(p, "help, after a tutorial (its line saying so)");
  }
  await p.context().close();
}

// ---- one fictional SPILL from screening to delivery
const WALK = ["case: screening", "case: offers proposed", "case: awaiting decisions", "assignment: offered", "assignment: accepted", "assignment: submitted",
  "case: review", "case: package saved", "case: package approved", "case: delivered", "response page"];
if (ONLY.any(WALK)) {
  const pub = await open(null);
  await pub.goto(`${BASE}/`);
  const intake = await api(pub, "intake.submit", { email: "fictional.editable@wisc.edu", captchaToken: "XXXX.DUMMY.TOKEN.XXXX", nonce: `editable-${Date.now()}`,
    message: `Fictional SPILL for the editability check (${new Date().toISOString()}): I feel far from home this term and I am not sure who to talk to about it.` });
  await pub.context().close();
  const rc = await open("jordan.rivera@example.org");
  await rc.goto(`${BASE}/portal/`);
  const q = await api(rc, "coord.queue", { tab: "screening" });
  const caseId = q.cases.find((c) => c.spill_id === intake.receipt.reference).id;
  await api(rc, "coord.claim", { caseId, version: (await api(rc, "coord.case", { caseId })).case.version });   // a SPILL changes only for whoever is working on it
  await visit(rc, "case: screening", `/portal/#/cases/${caseId}`);
  let d = await api(rc, "coord.case", { caseId });
  let s = await api(rc, "coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true });
  s = await api(rc, "coord.clear", { caseId, version: s.version });
  const rec = await api(rc, "coord.recommend", { caseId });
  await api(rc, "coord.propose", { caseId, version: s.version, personIds: rec.candidates.slice(0, 5).map((c) => c.personId) });
  await visit(rc, "case: offers proposed", `/portal/#/cases/${caseId}`);
  d = await api(rc, "coord.case", { caseId });
  await api(rc, "coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: d.assignments.map((a) => a.id) });
  await sleep(6000);
  d = await api(rc, "coord.case", { caseId });
  await visit(rc, "case: awaiting decisions", `/portal/#/cases/${caseId}`);
  const people = rec.candidates.slice(0, 5);
  for (const [i, a] of d.assignments.slice(0, 3).entries()) {
    const sp = await open(people.find((x) => x.personId === a.personId).email);
    if (i === 0) await visit(sp, "assignment: offered", `/portal/#/assignments/${a.id}`);
    await api(sp, "supporter.accept", { id: a.id });
    if (i === 0) await visit(sp, "assignment: accepted", `/portal/#/assignments/${a.id}`);
    await api(sp, "supporter.submit", { id: a.id, body: `Fictional response ${i + 1}. It makes sense that evenings feel long somewhere new; one small step could be a weekly club.` });
    if (i === 0) await visit(sp, "assignment: submitted", `/portal/#/assignments/${a.id}`);
    await sp.context().close();
  }
  await visit(rc, "case: review", `/portal/#/cases/${caseId}`);
  d = await api(rc, "coord.case", { caseId });
  for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) await api(rc, "coord.review.approve", { responseId: r.id });
  d = await api(rc, "coord.case", { caseId });
  const comp = await api(rc, "coord.package.compose", { caseId, version: d.case.version, responseIds: d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3), resources: [{ resourceId: "mhs-let-s-talk" }], note: "A fictional note." });
  await visit(rc, "case: package saved", `/portal/#/cases/${caseId}`);
  const pv = await api(rc, "coord.package.preview", { packageId: comp.packageId });
  d = await api(rc, "coord.case", { caseId });
  await api(rc, "coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, version: d.case.version });
  await visit(rc, "case: package approved", `/portal/#/cases/${caseId}`);
  d = await api(rc, "coord.case", { caseId });
  await api(rc, "coord.package.send", { packageId: comp.packageId, version: d.case.version });
  await sleep(6000);
  await visit(rc, "case: delivered", `/portal/#/cases/${caseId}`);
  await rc.context().close();
  const finals = fs.existsSync(MAILBOX) ? fs.readdirSync(MAILBOX).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(MAILBOX, f), "utf8"))).filter((m) => m.to === "fictional.editable@wisc.edu" && /#t=/.test(m.text || "")) : [];
  if (finals.length) {
    const link = /\/response\/#t=[A-Za-z0-9_-]+/.exec(finals[finals.length - 1].text)[0];
    const p = await open(null);
    await visit(p, "response page", link);
    await p.context().close();
  } else findings.push({ page: "response page", text: "(no final email found in the dev mail sink, so the page was not checked)" });
}

await browser.close();
const byPage = new Map();
for (const f of findings) { if (!byPage.has(f.page)) byPage.set(f.page, []); byPage.get(f.page).push(f.text); }
console.log(`editable: ${checked.length} screens checked`);
if (slow.length) console.log(`note: checked without waiting for network idle: ${slow.join(", ")}`);
if (tooling.length) console.log(`editor containers, every string proofed on its own (name/help value, field key, or the field's stored value): ${tooling.join("; ")}`);
for (const [page, list] of byPage) { console.log(`\n${page}`); for (const x of list) console.log(`  UNOWNED  ${x}`); }
console.log(`\neditable: ${findings.length} unowned string(s)`);
if (ONLY.partial) console.log(ONLY.summary());
process.exit(findings.length ? 1 : 0);
