/* The review gate (the owner, 25 November 2026): a submitted response with no decision yet
 * holds the case at Review Responses. Build Response renders disabled, a line under it names
 * how many submitted responses still need a decision, and the Build Response and Approve and
 * Send steps show that line instead of their editors — whichever way they are reached.
 * Deciding the last undecided response frees the button on the spot. A response still out
 * with a supporter (nothing submitted) never holds the case. Approving one of two undecided
 * responses also keeps the case on the Review Responses step itself — the stepper does not
 * mark the step done or move on while a decision is still owed. Fictional data only.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";
import { submitResponse, approveResponse, requestRevision } from "../netlify/lib/domain/responses.mjs";

const RC = "jordan.rivera@example.org";          // Response Coordinator, works every case below
const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const HOLD = "1 submitted responses still need a decision";
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);

const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me. I don't think he's doing it on purpose but I'm honestly tired of correcting him. Part of me wants to send another email and part of me just wants to stop going to lecture.`;
const BODY_ALEX = `Thank you for writing this out so clearly. I want to reflect back what I hear, because you have already done most of the analysis yourself: it is probably carelessness, and the carelessness is exactly the problem, because you are the one spending attention on a calculation nobody else in the room has to make. You should not have to keep proving a basic fact about yourself before you can learn. One thing that helped someone I know was a short, specific email after class: here is the name to use, and here is what happens for me when the other one is used. Specific gave him something to act on.`;
const BODY_BLAKE = `Hey, thanks for sharing, that sounds really tough. I'm sure he doesn't mean anything by it and the semester will be over soon. You got this!`;
const BODY_CHARLIE = `That sounds exhausting, having to correct him in front of the whole lecture every time. It makes sense that part of you wants to write again and part of you is just done. For what it's worth, wanting to be called by your name in class is a pretty small ask, and you have already asked more than once.`;

let db, site, cases;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "review-gate-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("review-gate test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    async function makeCase(n, writers) {
      const r = await recordIntake(db, { address: `fictional.spiller.rg${n}@wisc.edu`, message: MSG, isTest: true, now: hoursAgo(30) });
      const caseId = r.caseId;
      let k = await fresh(caseId);
      const s = await saveScreening(db, rc, { caseId, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
      await clearCase(db, rc, { caseId, version: s.version });
      k = await fresh(caseId);
      await setCoordinator(db, rc, { caseId, version: k.version, personId: rc.personId });
      const ids = [];
      for (const w of writers) ids.push((await person(w.email)).personId);
      k = await fresh(caseId);
      const p = await propose(db, rc, { caseId, version: k.version, personIds: ids });
      k = await fresh(caseId);
      await approveDispatch(db, rc, { caseId, version: k.version, assignmentIds: p.created.map((a) => a.id) });
      await flushMail(db);
      for (const w of writers) {
        const sup = await person(w.email);
        const a = (await db.query(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [caseId, sup.personId])).rows[0];
        await accept(db, sup, { assignmentId: a.id, at: hoursAgo(10) });
        if (w.body) {
          const resp = await submitResponse(db, { assignmentId: a.id, actorId: a.person_id, body: w.body, source: "portal", at: hoursAgo(9) });
          if (w.decision === "approve") await approveResponse(db, rc, { responseId: resp.id });
          if (w.decision === "revise") await requestRevision(db, rc, { responseId: resp.id, feedback: "Please say more about what the SPILLer could do next." });
        }
      }
      return caseId;
    }
    return {
      // A: one approved, one submitted and undecided — the reported state, four times over:
      // the deciding test settles its case, so the hold test and the deciding test each need
      // an untouched copy per browser (AH = hold test, AD = deciding test).
      AH1: await makeCase(1, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }]),
      AH2: await makeCase(4, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }]),
      AD1: await makeCase(5, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }]),
      AD2: await makeCase(6, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }]),
      // E: one approved, TWO submitted and undecided — approving one of the two must leave
      // the case on Review Responses (the step-advance fix, 25 November 2026). One copy per
      // browser, because the test's approval is a real decision.
      AE1: await makeCase(7, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }, { email: CHARLIE, body: BODY_CHARLIE, decision: "none" }]),
      AE2: await makeCase(8, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "none" }, { email: CHARLIE, body: BODY_CHARLIE, decision: "none" }]),
      // B: every submitted response decided, one of them by a revision request.
      B: await makeCase(2, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: BLAKE, body: BODY_BLAKE, decision: "revise" }]),
      // C: one approved; the other supporter has accepted and is still writing.
      C: await makeCase(3, [{ email: ALEX, body: BODY_ALEX, decision: "approve" }, { email: CHARLIE, body: null }]),
    };
  });
}

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  const { handle } = await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  const testing = await import("../netlify/lib/testing.mjs");
  const rcId = await personId(RC);
  await tx((t) => testing.setTesting(t, { personId: rcId }, true));
  cases = await buildWorld();
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };
  const visit = async (caseId) => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC), { width: 1280, height: 1200 });
    await s.page.goto(`${site.origin}/portal/#/cases/${caseId}`);
    await s.page.waitForSelector(".stepper", { timeout: 20000 });
    await s.page.waitForLoadState("networkidle").catch(() => {});
    // The Development Mode announcement is a modal pop-up that can open after a one-shot
    // dismiss pass (in WebKit it opened between the pass and the step clicks and
    // intercepted them): settle, then close announcements until none stands, as the
    // a11y gate does.
    await s.page.waitForTimeout(900);
    for (let i = 0; i < 6 && (await s.page.$("dialog.ann-dialog[open]")); i++) {
      await s.page.keyboard.press("Escape");
      await s.page.waitForTimeout(300);
    }
    for (const d of await s.page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
    await s.page.locator(".stepper-item", { hasText: "Review Responses" }).first().click();
    await s.page.waitForFunction(() => { const p = document.querySelector("#step-review"); return p && !p.hidden; }, null, { timeout: 15000 });
    return { browser, ...s };
  };
  const forward = (page) => page.locator("#step-review .step-foot button", { hasText: "Build Response" }).first();

  test(`an undecided response holds Build Response, on the button and on the step list (${name})`, opts, async () => {
    const { browser, page } = await visit(name === "chromium" ? cases.AH1 : cases.AH2);
    try {
      assert.equal(await forward(page).isDisabled(), true, "Build Response is disabled while a submitted response has no decision");
      const hold = page.locator("#step-review .step-foot .step-hold");
      assert.equal(await hold.count(), 1, "the hold line sits by the button");
      assert.equal((await hold.innerText()).trim(), HOLD, "the line names what is left");
      if (name === "chromium") await page.locator("#step-review").screenshot({ path: "/tmp/review-gate-after-review.png" });
      // The step list is another way forward: the package step shows the hold, not its editor.
      await page.locator(".stepper-item", { hasText: "Build Response" }).first().click();
      await page.waitForFunction(() => { const p = document.querySelector("#step-package"); return p && !p.hidden; }, null, { timeout: 15000 });
      const pkgText = await page.locator("#step-package").innerText();
      assert.match(pkgText, /submitted responses still need a decision/, "the package step shows the hold line");
      assert.doesNotMatch(pkgText, /Choose Approved Responses/i, "the package editor is not offered while held");
    } finally { await browser.close(); }
  });

  test(`deciding the last undecided response frees Build Response and completes the step (${name})`, opts, async () => {
    const { browser, page } = await visit(name === "chromium" ? cases.AD1 : cases.AD2);
    try {
      assert.equal(await forward(page).isDisabled(), true, "held before the decision");
      await page.locator("#step-review").getByRole("button", { name: "Approve", exact: true }).first().click();
      // With every submitted response decided, the step is done: the case moves on to
      // Build Response on its own and the package editor is there (the step-advance fix,
      // 25 November 2026 — before it, the stage already read ready_to_compile from the
      // first approval, so nothing visibly moved and the button simply un-held).
      await page.waitForFunction(() => { const p = document.querySelector("#step-package"); return p && !p.hidden && /Choose Approved Responses/i.test(p.innerText); }, null, { timeout: 20000 });
      assert.equal(await page.locator("#step-review .step-foot .step-hold").count(), 0, "the hold line is gone");
      const reviewItem = page.locator(".stepper-item", { hasText: "Review Responses" }).first();
      assert.equal(await reviewItem.locator(".step-mark-done").count(), 1, "Review Responses is marked done once every response is decided");
      const packageItem = page.locator(".stepper-item", { hasText: "Build Response" }).first();
      assert.equal(await packageItem.getAttribute("aria-current"), "step", "Build Response is the current step");
    } finally { await browser.close(); }
  });

  test(`approving one of two undecided responses keeps the case on Review Responses (${name})`, opts, async () => {
    const { browser, page } = await visit(name === "chromium" ? cases.AE1 : cases.AE2);
    try {
      const holdText = async () => {
        const el = page.locator("#step-review .step-foot .step-hold");
        return (await el.count()) ? (await el.first().innerText()).trim() : "";
      };
      assert.equal(await holdText(), "2 submitted responses still need a decision", "two undecided before the approval");
      await page.locator("#step-review").getByRole("button", { name: "Approve", exact: true }).first().click();
      await page.waitForFunction(() => {
        const el = document.querySelector("#step-review .step-foot .step-hold");
        return el && el.textContent.includes("1 submitted responses still need a decision");
      }, null, { timeout: 20000 });
      assert.equal(await forward(page).isDisabled(), true, "Build Response is still held with one response undecided");
      const reviewItem = page.locator(".stepper-item", { hasText: "Review Responses" }).first();
      assert.equal(await reviewItem.getAttribute("aria-current"), "step", "Review Responses is still the current step");
      assert.equal(await reviewItem.locator(".step-mark-done").count(), 0, "Review Responses is not marked done");
      const packageItem = page.locator(".stepper-item", { hasText: "Build Response" }).first();
      assert.equal(await packageItem.getAttribute("aria-current"), null, "Build Response has not taken over as the current step");
      const reviewPanel = await page.evaluate(() => { const p = document.querySelector("#step-review"); return p && !p.hidden; });
      assert.equal(reviewPanel, true, "the view stays on the review step");
      if (name === "chromium") await page.screenshot({ path: "/tmp/review-step-advance-fixed.png" });
    } finally { await browser.close(); }
  });

  test(`all decided, one by a revision request: no hold (${name})`, opts, async () => {
    const { browser, page } = await visit(cases.B);
    try {
      assert.equal(await forward(page).isEnabled(), true, "Build Response is usable when every submitted response is decided");
      assert.equal(await page.locator("#step-review .step-foot .step-hold").count(), 0, "no hold line");
    } finally { await browser.close(); }
  });

  test(`a response still out with a supporter does not hold the case (${name})`, opts, async () => {
    const { browser, page } = await visit(cases.C);
    try {
      assert.equal(await forward(page).isEnabled(), true, "Build Response is usable while a supporter is still writing");
      assert.equal(await page.locator("#step-review .step-foot .step-hold").count(), 0, "no hold line");
    } finally { await browser.close(); }
  });
}
