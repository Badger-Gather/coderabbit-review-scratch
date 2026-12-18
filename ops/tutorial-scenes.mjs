#!/usr/bin/env node
/* npm run tutorial-scenes — the practice copy the portal's tutorials run in (site/assets/js/portal/tutorial.js).
 *
 * Walks fictional SPILLs, applicants and practice SPILLs through the running dev server as each role (the way
 * ops/click-through.mjs does), opens every screen a tutorial shows, and records each question the portal asked
 * the server with its answer. Writes site/assets/tutorial/scenes.json. A tutorial replays those answers in the
 * browser, so it can show any screen to anyone and nothing it shows is real, saved or sent.
 *
 *   SPILL_TESTING_ALLOWED=1 npm run dev -- --memory      (in another terminal: a fresh, fictional copy)
 *   npm run tutorial-scenes
 *
 * It runs against a dev server on this machine only, and refuses any other address. Every person, SPILL and message
 * in the recording comes from ops/fixtures.mjs or is written below; addresses that aren't example.org are replaced.
 * Only answers to actions that change nothing (write: false in the action table) are kept, so the recording can never
 * answer something that saves or sends. Pass --outline <file> to also write what each screen holds (headings, buttons,
 * marked parts), for choosing what a tutorial points at (site/assets/js/portal/tutorials.js).
 *
 * THE GATES, as the site changes:
 *   - after recording, every tutorial is walked in a browser (also alone: --verify): each stop must find what it
 *     points at, the pages must not ask anything the recording can't answer, nothing may reach the server while a
 *     tutorial runs, and no page may throw. Any of these fails the run.
 *   - npm run check refuses a tutorial whose screen, words or recorded actions are gone (an action renamed, removed,
 *     or now one that writes), and warns, naming the files, when the portal's code has changed since the recording:
 *     record again then. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { chromium } from "playwright";
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";
import { codeFingerprint, fictionalAddress, SPILLER } from "./tutorial-gates.mjs";

process.env.SPILL_ENV = process.env.SPILL_ENV || "test";   // only to read the action table
const { ACTIONS } = await import("../netlify/lib/router.mjs");
const reads = (a) => !!ACTIONS[a] && ACTIONS[a].write === false;

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BASE = process.env.SPILL_BASE || "http://localhost:8888";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) { console.error(`refusing to record from ${BASE}: only a dev server on this machine`); process.exit(1); }
const OUT = path.join(ROOT, "site", "assets", "tutorial", "scenes.json");
const outlineAt = process.argv.indexOf("--outline");
const OUTLINE = outlineAt > 0 ? process.argv[outlineAt + 1] : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const L = (key) => FIELD_BY_KEY[key].default;
const STAMP = Date.now();

/* The fictional people a tutorial is seen as (ops/fixtures.mjs). */
const AS = {
  rc: "jordan.rivera@example.org",
  ad: "priya.natarajan@example.org",
  member: "morgan.lee@example.org",
  tech: "casey.kim@example.org",
  ops: "taylor.brooks@example.org",
};

/* Production's stored words the fictional store is seeded with before recording, so the
 * recording carries them (the tutorial audit's finding 15, 5 December 2026): the People
 * heading is a stored value in production — "To Do: {{count}}", set 4 December 2026 —
 * over the code default "People Work for You: {{count}}". portal.content is a session
 * answer and no scene keeps it, so without this the recording holds nothing for the
 * heading, and a tutorial walked against a store that never stored it shows the default
 * where members see the stored heading. The recorder publishes the value into its own
 * fictional store the way an editor's Save does, captures the portal.content answer it
 * is then served, and keeps these keys at the top of the recording; the practice copy
 * reads them while a tutorial runs (portal/tutorial.js). If production's stored value
 * changes, change it here and record again. */
const STORED_WORDS = { "portal.people.yours": "To Do: {{count}}" };

const VERIFY_ONLY = process.argv.includes("--verify");
const browser = await chromium.launch();
const pages = new Map();
async function pageFor(who) {
  if (pages.has(who)) return pages.get(who);
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await c.route((u) => !u.href.startsWith(BASE), (r) => r.abort());   // never touch outside sites
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log(`page error (${who}): ${e}`));
  if (who === "public") {
    // signed out: the homepage, for writing in
  } else if (who === "master") {
    await p.goto(`${BASE}/portal/a`);
    await p.fill("#master-user", process.env.SPILL_MASTER_ADMINS || "dev.master@example.org");
    await p.fill("#master-password", process.env.SPILL_DEV_MASTER_PASSWORD || "dev-master-password");
    await p.click(".master-form button[type=submit]");
    await p.waitForURL(/#\//);
  } else {
    await p.goto(`${BASE}/api/auth/dev?as=${encodeURIComponent(who)}&next=/portal/`);
  }
  pages.set(who, p);
  return p;
}
const api = async (who, action, body = {}) => {
  const p = await pageFor(who);
  const r = await p.evaluate(async ([a, b]) => (await fetch("/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: a, ...b }) })).json(), [action, body]);
  if (!r.ok) throw new Error(`${action}: ${r.code} ${r.message || ""}`);
  return r;
};

/* Addresses: the fictional ones stay (tutorial-gates.mjs › fictionalAddress); any other becomes the one fictional
 * SPILLer. Private-page tokens become a placeholder. */
const scrub = (v) => {
  if (typeof v === "string") return v.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (a) => (fictionalAddress(a) ? a : SPILLER)).replace(/#t=[A-Za-z0-9_-]+/g, "#t=tutorial");
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)]));
  return v;
};

/* ---- one scene: open the screen afresh as `who`, and keep every question and answer ---- */
const scenes = {};
const roles = {};
const shared = [];
const outline = [];
async function scene(id, who, hash, { ready = null, prep = null, patch = null } = {}) {
  const p = await pageFor(AS[who] || who);
  const seen = [];
  const listen = async (res) => {
    const req = res.request();
    if (req.method() !== "POST" || !req.url().endsWith("/api")) return;
    let body = null;
    try { body = await res.json(); } catch { return; }
    const sent = req.postDataJSON() || {};
    const { action, ...payload } = sent;
    if (action && body && body.ok) seen.push([action, payload, body]);
  };
  p.on("response", listen);
  // Scene readiness is its rendered target and settled API reads; decorative assets need not finish loading first.
  await p.goto(`${BASE}/portal/?r=${Date.now()}${hash}`,{waitUntil:"domcontentloaded"});
  await p.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  if (ready) await p.waitForSelector(ready, { timeout: 12000 });
  if (prep) await prep(p);
  await p.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await sleep(600);
  p.off("response", listen);
  let answers = seen.filter(([a]) => reads(a));
  if (patch) answers = patch(answers);
  const me = answers.find(([a]) => a === "me");
  if (me) roles[who] = me[2];
  // Session-level answers are not scene data: `me` (the sandbox takes it from roles, above) and
  // portal.content (the portal loads its internal words as it signs in, before any tutorial can
  // start, so a tutorial's screens already hold them) are never kept per scene. The one
  // exception rides at the top of the recording, not in any scene: the stored words the
  // fictional store is seeded with (STORED_WORDS, above) are captured from the
  // portal.content answer and kept as the recording's `content`, so the practice copy
  // shows the stored heading production serves. editor.definitions is
  // kept in `shared`: the definitions are code-level data, the same for every scene, and
  // a tutorial that reaches the editor may be walking as any role when it asks. Since the
  // definitions travel in sets (26 November 2026), each distinct ask — action and payload —
  // is kept, not just the first: a scene that asked for one screen's set has not answered
  // another scene's ask for a different one.
  // portal.emailContent rides the same way (26 November 2026): the template definitions are
  // asked for when a mail or editor screen opens, so a scene that opens one needs the answer;
  // the one ask is kept once, as before.
  const SESSION_LEVEL = ["me", "portal.content"];
  for (const a of answers) if (a[0] === "portal.emailContent" && !shared.some((s) => s[0] === a[0])) shared.push(a);
  for (const a of answers) if (a[0] === "editor.definitions" && !shared.some((s) => s[0] === a[0] && JSON.stringify(s[1] || {}) === JSON.stringify(a[1] || {}))) shared.push(a);
  scenes[id] = { role: who, hash, answers: scrub(answers.filter(([a]) => !SESSION_LEVEL.includes(a) && a !== "editor.definitions" && a !== "portal.emailContent")) };
  if (OUTLINE) outline.push(`\n## ${id} (${who}) ${hash}\n${await p.evaluate(describe)}`);
  console.log(`scene ${id}: ${answers.length} answers`);
}

/* What a screen holds, for choosing what to point at. */
function describe() {
  const main = document.getElementById("main");
  const out = [];
  const walkEl = (el, depth) => {
    for (const c of el.children) {
      const tag = c.tagName.toLowerCase();
      const cls = typeof c.className === "string" && c.className ? `.${c.className.trim().split(/\s+/).join(".")}` : "";
      const id = c.id ? `#${c.id}` : "";
      const coach = c.dataset && c.dataset.coach ? `[data-coach=${c.dataset.coach}]` : "";
      const text = /^(h1|h2|h3|button|a|summary|label|legend)$/.test(tag) ? ` "${(c.textContent || "").trim().replace(/\s+/g, " ").slice(0, 70)}"` : "";
      if (id || coach || text || /^(section|form|table|details|ul|ol|nav|fieldset|aside)$/.test(tag)) out.push(`${"  ".repeat(depth)}${tag}${id}${cls}${coach}${text}`);
      if (depth < 9 && !/^(button|a|svg|select|table)$/.test(tag)) walkEl(c, depth + 1);
    }
  };
  walkEl(main, 0);
  return out.slice(0, 260).join("\n");
}

/* ======== the fictional state ======== */
if (!VERIFY_ONLY) {

// Testing mode and the fictional applicants (testing.load), as the Admin. A dev server started without
// SPILL_TESTING_ALLOWED=1 has none, and the applicants screens are recorded empty.
let testing = false;
try { await api("master", "testing.set", { on: true }); await api("master", "testing.load"); testing = true; }
catch (e) { console.log(`no fictional applicants (${e.message}): start the dev server with SPILL_TESTING_ALLOWED=1 for them`); }

// The stored words (STORED_WORDS, above): published into the fictional store as the
// Admin, the way an editor's Save publishes, then the portal.content answer the store
// now serves is captured for the top of the recording. A recording that cannot carry
// the stored heading fails here, loudly, rather than writing one that shows the
// default where members see the stored heading.
const storedSave = await api("master", "editor.save", { scope: "site", changes: Object.fromEntries(Object.entries(STORED_WORDS).map(([k, v]) => [k, { value: v }])) });
if (!storedSave.published) throw new Error(`seeding the stored words was not published: ${JSON.stringify(storedSave.conflicts || storedSave)}`);
const sessionContent = (await api("master", "portal.content", {})).content || {};
const recordedContent = {};
for (const k of Object.keys(STORED_WORDS)) {
  if (typeof sessionContent[k] !== "string") throw new Error(`portal.content did not serve the seeded stored word ${k}: the recording would not carry it`);
  recordedContent[k] = sessionContent[k];
}

// SPILL A: through every step. SPILL B: flagged for leadership review. Both are test cases, made the
// way Development Mode allows — through the portal's own test-SPILL action (coord.testCase) — because
// since 24 November 2026 the public form is on a break while Development Mode is on, so nothing can be
// submitted through the homepage while the fictional world is loaded. A test case is filed from a
// designated test recipient's address, so the fictional SPILLer is designated first, through the
// settings action, exactly as an operator would set it.
await api("master", "ops.setting.save", { key: "mail.test_recipients", value: [{ key: "tutorial", email: SPILLER, label: "Fictional SPILLer (tutorials)" }] });
const a = await api(AS.rc, "coord.testCase", { recipientKey: "tutorial", message: "Fictional SPILL for the tutorials: I moved into a new apartment this semester and the evenings feel long. I want to make friends but I'm not sure where to start this late in the term." });
const bSpill = await api(AS.rc, "coord.testCase", { recipientKey: "tutorial", message: "Fictional SPILL for the tutorials: everything has felt heavy for weeks and I'm not sleeping. I'm not sure who to talk to about it." });
const A = a.caseId;
const B = bSpill.caseId;
const caseOf = (id) => api(AS.rc, "coord.case", { caseId: id });
await api(AS.rc, "coord.claim", { caseId: A, version: (await caseOf(A)).case.version });
await api(AS.rc, "coord.claim", { caseId: B, version: (await caseOf(B)).case.version });
await api(AS.rc, "coord.flag", { caseId: B, version: (await caseOf(B)).case.version, reason: "Fictional: mentions weeks of not sleeping; leadership should decide the next step.", urgency: "Urgent" });
const casePage = `#/cases/${A}`;

await scene("rc-today", "rc", "#/");
await scene("queue", "rc", "#/queue?tab=screening", { ready: "#main table" });
await scene("case-screen", "rc", casePage, { ready: '#main .stepper[data-area="coord"]' });

let d = await caseOf(A);
let s = await api(AS.rc, "coord.screen", { caseId: A, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d.original, reviewed: true });
await api(AS.rc, "coord.clear", { caseId: A, version: s.version });
const rec = await api(AS.rc, "coord.recommend", { caseId: A });
await scene("case-offer", "rc", casePage, { ready: ".step-panel:not([hidden]) .recommend-out table" });

d = await caseOf(A);
await api(AS.rc, "coord.propose", { caseId: A, version: d.case.version, personIds: rec.candidates.slice(0, 5).map((c) => c.personId) });
d = await caseOf(A);
await api(AS.rc, "coord.approveDispatch", { caseId: A, version: d.case.version, assignmentIds: d.assignments.filter((x) => x.status === "proposed").map((x) => x.id) });
await sleep(4000);
d = await caseOf(A);
await scene("case-track", "rc", casePage, { ready: '#main .stepper[data-area="coord"]' });

// A Student Supporter's side of the same SPILL: the offer, then writing.
const people = rec.candidates.slice(0, 5);
const a0 = d.assignments[0];
const SUP = people.find((x) => x.personId === a0.personId).email;
AS.sup = SUP;
await scene("sup-list", "sup", "#/assignments", { ready: "#main table, #main .card" });
await scene("sup-offer", "sup", `#/assignments/${a0.id}`, { ready: "#main .stepper" });
await api(SUP, "supporter.accept", { id: a0.id });
await scene("sup-write", "sup", `#/assignments/${a0.id}`, { ready: "#response-body" });
// Your Account's away dates, with one fictional range far enough off that no offer below is affected by it.
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
await api(SUP, "supporter.away.add", { startsOn: inDays(60), endsOn: inDays(66) });
await scene("sup-account", "sup", "#/account", { ready: "#page-title", prep: async (p) => { await p.evaluate(() => { const d = document.querySelector("[data-away=\"form\"]"); const fold = d && d.closest("details"); if (fold) fold.open = true; }); await sleep(300); } });
// Report a Concern, as the same Student Supporter: the form asks the server nothing until it is sent
// (and sending changes something, so it is never recorded) — the scene holds the screen itself, so a
// tutorial stop can open the form a SPILLer or Coordinator files from.
await scene("concern", "sup", "#/concern", { ready: "#concern-about" });
const reply = (i) => `Fictional response ${i + 1}. Moving somewhere new can make evenings feel long. One small step could be a regular, low-pressure activity, like a weekly club meeting or a study group.`;
for (const [i, x] of d.assignments.slice(0, 3).entries()) {
  const who = people.find((y) => y.personId === x.personId).email;
  if (i) await api(who, "supporter.accept", { id: x.id });
  await api(who, "supporter.submit", { id: x.id, body: reply(i) });
  await api(who, "supporter.recommend", { id: x.id, items: [{ resourceId: "wisconsin-union-involvement", note: "ways to meet people" }] });
}
await scene("case-review", "rc", casePage, { ready: '#main .stepper[data-area="coord"]' });
d = await caseOf(A);
for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) await api(AS.rc, "coord.review.approve", { responseId: r.id });
await scene("case-package", "rc", casePage, { ready: '#main .stepper[data-area="coord"]' });
d = await caseOf(A);
const comp = await api(AS.rc, "coord.package.compose", { caseId: A, version: d.case.version, responseIds: d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3),
  resources: [{ resourceId: "wisconsin-union-involvement", note: "Student organizations meet weekly." }, { resourceId: "mhs-let-s-talk" }] });
await scene("case-preview", "rc", casePage, { ready: '#main .stepper[data-area="coord"]',
  prep: async (p) => { await p.click(`.step-panel:not([hidden]) button:has-text("${L("coord.package.preview")}")`); await sleep(1500); } });
const pv = await api(AS.rc, "coord.package.preview", { packageId: comp.packageId });
d = await caseOf(A);
await api(AS.rc, "coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, version: d.case.version, previewToken: pv.previewToken });
await scene("case-approved", "rc", casePage, { ready: '#main .stepper[data-area="coord"]' });

// Replies & Exceptions: the dev server receives no mail, so the recording carries two fictional items.
await scene("triage", "rc", "#/triage", {
  patch: (answers) => answers.map(([act, pay, body]) => (act !== "coord.triage" ? [act, pay, body] : [act, pay, { ...body,
    triage: [{ id: "tutorial-reply", kind: "recipient_reply", spill_id: a.spillId, case_id: A, created_at: new Date(STAMP - 3600e3).toISOString(), restricted: false,
      body: "Fictional reply for the tutorials: thank you, this really helped. Is it okay to write in again later in the semester?" }],
    exceptions: [{ id: "tutorial-exception", classification: "unmatched", received_at: new Date(STAMP - 7200e3).toISOString(), spill_id: null, case_id: null, assignment_id: null, practice_id: null,
      reason: "no_reference", subject: "Question", body_text: "Fictional message for the tutorials, with no reference in it." }] }])),
});

// Leadership review of SPILL B, as the Associate Director.
await scene("lead-list", "ad", "#/leadership", { ready: "#main table" });
const reviews = (await api(AS.ad, "lead.list")).reviews || [];
const leadId = (reviews.find((r) => r.case_id === B || r.caseId === B) || reviews[0] || {}).case_id || B;
await scene("lead-case", "ad", `#/leadership/${leadId}`, { ready: "#page-title" });
await scene("roles", "ad", "#/ops/roles", { ready: "#page-title" });
await scene("purge", "ad", "#/purge", { ready: "#page-title" });

// Practice SPILLs: sent to a fictional trainee, who submits; then the review.
await scene("practice-send", "rc", "#/practice-send", { ready: "#page-title" });
const opts = await api(AS.rc, "practice.options");
// The first ready trainee is not always sendable: the fictional world can leave one holding an open
// attempt from an earlier round — their stage reads ready again (stageFrom reads only the latest
// attempt in the year) while a second open attempt is refused (the practice_one_open index counts
// any open attempt). Walk the list and use the first trainee the send accepts; a refused send is
// transactional and leaves nothing behind, and each try carries its own command id.
let trainee = null, sent = null, lastErr = null;
for (const [i, t] of opts.readyTrainees.entries()) {
  try {
    sent = await api(AS.rc, "practice.send", { commandId: `tutorial-${STAMP}-${i}`, personRefs: [t.personRef], scenarioVersionId: opts.scenarios[0].versionId,
      reviewerRef: opts.reviewers[0].personRef, policyVersionId: opts.currentPolicyVersionId });
    trainee = t; break;
  } catch (e) { lastErr = e; console.log(`practice.send to ${t.email} refused (${e.message}); trying the next ready trainee`); }
}
if (!trainee) throw lastErr || new Error("practice.send: no ready trainee accepted a practice SPILL");
AS.trainee = trainee.email;
await sleep(3000);
const attempt = sent.attempts[0].attemptId;
await scene("trainee-practice", "trainee", `#/practice/${attempt}`, { ready: "#main .stepper, #main .card" });
await api(trainee.email, "practice.accept", { id: attempt });
await api(trainee.email, "practice.submit", { id: attempt, body: "Fictional practice response for the tutorials. Starting somewhere new is hard, and it makes sense the evenings feel long." });
await scene("practice-review", "rc", "#/practice-review", { ready: "#page-title" });
await scene("practice-attempt", "rc", `#/practice-review/${attempt}`, { ready: "#page-title" });

// Membership, as the Membership Coordinator. The applicants scene is the Overview tab by name:
// since the Membership combine (3 December 2026) the bare #/applicants address lands a caller who
// may open Membership on the Membership list instead, while the tutorial's stops point at the
// Overview's funnel — the tab every applicants reader can open.
await scene("applicants", "member", "#/applicants?tab=overview", { ready: "#page-title" });
const apps = (await api(AS.member, "applicants.list", {})).applicants || [];
const reviewing = apps.find(x=>x.status === "applied");
if (reviewing) await scene("applicant", "member", `#/applicants/${reviewing.id}`, { ready: "#page-title" });
await scene("membership", "member", "#/membership", { ready: "#page-title" });
const pipeline = (await api(AS.member, "member.pipeline")).people || [];
const active = pipeline.find((x) => x.stage === "active") || pipeline[0];
await scene("member-person", "member", `#/membership/${active.personId}`, { ready: "#page-title" });
await scene("reminders", "member", "#/reminders", { ready: "#page-title" });
// Held Mail: the onboarding reminders, held instead of sent (as Send Reminders › Hold does).
await api(AS.member, "reminders.send", { processes: ["onboarding"], hold: true });
await scene("held", "member", "#/held", { ready: "#page-title" });
await scene("people", "member", "#/people", { ready: "#page-title" });
// The Directory, as the Membership Coordinator: everyone with SPILL access, as cards.
await scene("directory", "member", "#/directory", { ready: "#main .person-card" });

// Running SPILL, as the Technical Coordinator (website and email too).
await scene("ops", "tech", "#/ops/health", { ready: "#page-title" });
await scene("ops-settings", "tech", "#/ops/settings", { ready: "#page-title" });
await scene("ops-recruitment", "ad", "#/ops/recruitment", { ready: "#main .btn-row button" });
await scene("ops-queue", "tech", "#/mail", { ready: "#page-title" });
await scene("ops-signins", "tech", "#/ops/signins", { ready: "#page-title" });
await scene("content-site", "tech", "#/content?tab=site", { ready: "#page-title" });
await scene("content-email", "tech", "#/content?tab=email", { ready: "#page-title" });

// Supporters › Coverage, as the Response Coordinator: one fictional Student Supporter away for three days next week.
// Recorded after every offer above, so the range changes none of them.
await api(people.at(-1).email, "supporter.away.add", { startsOn: inDays(7), endsOn: inDays(9) });
await scene("rc-coverage", "rc", "#/coverage", { ready: '#main [data-coverage="away"]' });

// Review Applications › an address nobody has proved, as the Membership Coordinator: the fictional applicant who attended
// training has her other forms recorded as People › Membership › Upload form answers records them, so she waits on her
// Connect account, and she never opened a private link. Recorded last, so no scene above sees her moved on.
const waiting = apps.find((x) => x.attendance === "attended" && !x.connected && !x.emailConfirmed);
if (waiting) {
  const at = new Date(Date.now() - 86400000).toISOString();
  // Every form the Forms step requires, Coverage & Comfort (topic_form) among them: until the last
  // one is recorded she stays on the Forms step, and the Connect step — where the unproved call-out
  // sits — never becomes the current one.
  for (const [kind, topics, extra] of [
    ["topic_form", ["Adjusting to College", "Loneliness and Isolation"], { answers: ["Very Comfortable", "Somewhat Comfortable"] }],
    ["resource_form", [], {}],
    ["onboarding_form", [], { uploads: { rrr: true, agreement: true } }],
  ]) {
    const body = { kind, topics, rows: [{ line: 2, email: waiting.email, at, ...extra }] };
    const { hash } = await api(AS.member, "member.forms.preview", body);
    await api(AS.member, "member.forms.import", { ...body, hash, confirmed: true, reason: "Fictional: the tutorials' applicant at the Connect step." });
  }
  await scene("applicant-unproved", "member", `#/applicants/${waiting.id}`, { ready: '#main [data-applicant="unproved"]' });
}

if (testing) await api("master", "testing.set", { on: false, confirm: "END" });

/* What a tutorial needs of `me`: who it is, what it can do, its counts. Nothing about this machine. */
const meOf = (m) => scrub({ ...m, dev: false, testing: false, testingAllowed: false, alerts: [], announcements: [], intranetOrigin: "", master: false, admin: false, actingFor: undefined, connect: undefined });
const out = { capturedAt: new Date(STAMP).toISOString(), code: codeFingerprint(), roles: Object.fromEntries(Object.entries(roles).map(([k, m]) => [k, meOf(m)])), scenes, shared: scrub(shared), content: scrub(recordedContent) };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out)}\n`);
if (OUTLINE) fs.writeFileSync(OUTLINE, outline.join("\n"));
console.log(`${Object.keys(scenes).length} scenes, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KiB → ${path.relative(ROOT, OUT)}`);
}

/* ======== every tutorial, walked in the browser ======== */
const problems = await verify();
await browser.close();
if (problems.length) { console.log(`\n${problems.length} tutorial problem(s):\n${problems.map((x) => `  - ${x}`).join("\n")}`); process.exit(1); }
console.log("every tutorial walked: each stop found what it points at, nothing reached the server");

async function verify() {
  const out = [];
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await c.route((u) => !u.href.startsWith(BASE), (r) => r.abort());
  // Anything sent to the server while a tutorial runs (the body carries in-tutorial from start to end) is a failure.
  await c.addInitScript(() => {
    const send = window.fetch;
    window.__toServer = [];
    window.fetch = function (u, o) {
      if (String(u).startsWith("/api") && document.body && document.body.classList.contains("in-tutorial")) window.__toServer.push(String(u) + " " + String((o && o.body) || "").slice(0, 60));
      return send.apply(this, arguments);
    };
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => out.push(`page error: ${e.message}`));
  await p.goto(`${BASE}/portal/a`);
  await p.fill("#master-user", process.env.SPILL_MASTER_ADMINS || "dev.master@example.org");
  await p.fill("#master-password", process.env.SPILL_DEV_MASTER_PASSWORD || "dev-master-password");
  await p.click(".master-form button[type=submit]");
  await p.waitForURL(/#\//);
  const list = await p.evaluate(async () => (await import("/assets/js/portal/tutorials.js")).TUTORIALS
    .filter((x) => !x.live).map((x) => ({ id: x.id, stops: x.stops.map((s) => ({ key: s.key, points: !!s.find })) })));
  for (const tut of list) {
    await p.goto(`${BASE}/portal/?r=${Date.now()}#/help`);
    await p.waitForSelector(`#tut-${tut.id}-h`, { timeout: 30000 }).catch(() => out.push(`${tut.id}: not on Help & Tutorials`));
    await p.evaluate(async () => { (await import("/assets/js/portal/tutorial.js")).running.missed.length = 0; });
    await p.click(`li.help-card:has(#tut-${tut.id}-h) .help-card-foot button`);
    for (const [n, stop] of tut.stops.entries()) {
      const ok = await p.waitForFunction(() => { const d = document.querySelector("dialog.tutorial-walk"); return d && d.open && !d.classList.contains("is-moving"); }, null, { timeout: 12000 }).then(() => true, () => false);
      if (!ok) { out.push(`${tut.id} › ${stop.key}: the screen didn't open`); break; }
      const centred = await p.evaluate(() => document.querySelector("dialog.tutorial-walk").classList.contains("is-centred"));
      if (stop.points && centred) out.push(`${tut.id} › ${stop.key}: found nothing to point at`);
      const words = await p.evaluate(() => [document.getElementById("coach-title").textContent, document.getElementById("coach-body").textContent]);
      if (!words[0].trim() || !words[1].trim()) out.push(`${tut.id} › ${stop.key}: no words`);
      const errPop = await p.evaluate(() => { const d = document.querySelector("dialog.error-dialog[open]"); if (!d) return ""; const tx = (d.innerText || "").trim().replace(/\s+/g, " ").slice(0, 200); d.close(); return tx; });
      if (errPop) out.push(`${tut.id} › ${stop.key}: an error pop-up is showing: ${errPop}`);
      await p.click("dialog.tutorial-walk .coach-buttons .btn-primary");
      if (n === tut.stops.length - 1) await p.waitForFunction(() => !document.querySelector("dialog.tutorial-walk"), null, { timeout: 8000 }).catch(() => out.push(`${tut.id}: didn't close at the end`));
    }
    const missed = await p.evaluate(async () => [...(await import("/assets/js/portal/tutorial.js")).running.missed]);
    for (const a of new Set(missed)) if (reads(a)) out.push(`${tut.id}: the pages asked for ${a}, which the recording doesn't have`);
    await p.waitForFunction(() => !document.body.classList.contains("in-tutorial"), null, { timeout: 8000 }).catch(() => out.push(`${tut.id}: the practice copy didn't end`));
    for (const x of await p.evaluate(() => window.__toServer.splice(0))) out.push(`${tut.id}: asked the server while it ran: ${x}`);
    await p.waitForTimeout(300);
    console.log(`walked ${tut.id} (${tut.stops.length} stops)`);
  }
  await c.close();
  return out;
}
