/* The combined read-and-decide step (the owner, 22 November 2026, approving the structured
 * preview 01e) and the clickable timeline (his added requirement the same night): while an
 * assignment is offered, reading the SPILL and deciding are ONE step — the message in its own
 * outlined panel, the decision in its own card under it, the deadline stated once, no Next
 * button — and the timeline above the steps can be clicked to move between stages. A stage
 * that has not opened yet (Write, Suggest Resources, Check and Submit while the offer stands)
 * shows its locked line instead of its content; once the supporter accepts, every stage is
 * open and the timeline moves freely, including back to the read step. Fictional data only.
 * Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, sql, personId, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const shots = process.env.SPILL_SHOTS || null;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };

const CHARLIE = "charlie.nguyen@example.org";
const ASG = "SPILL-8302-1";
const MESSAGE = "I have been feeling far from home this term and I am not sure who to talk to about it.";
let db, site, cookie, asgId;

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "paused");
  const pid = await personId(CHARLIE);
  const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ('SPILL-8302', '2026-27', 'cleared', NOW(), 'fixture') RETURNING id`))[0];
  await sql(`INSERT INTO case_messages (case_id, kind, version, body) VALUES ($1, 'screened', 1, $2)`, [c.id, MESSAGE]);
  await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, reply_token, response_hours, decision_due_at)
             VALUES ($1, $2, $3, '#9003', 1, 'Initial', 'offered', NOW(), 'tok-fixture', 48, NOW() + INTERVAL '2 days')`, [ASG, c.id, pid]);
  // Accepting an offer passes the AI Policy gate (assignments.accept › requireAgreed): the
  // fixture supporter has agreed to the current version.
  await sql(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256)
             VALUES ($1, 'spill-ai-use', '1.0', '0000000000000000000000000000000000000000000000000000000000000000')
             ON CONFLICT DO NOTHING`, [pid]);
  asgId = (await sql(`SELECT id FROM assignments WHERE assignment_id = $1`, [ASG]))[0].id;
  site = await serveSite(handle);
  cookie = await sessionFor(CHARLIE);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

const item = (page, label) => page.locator(".stepper-item", { hasText: label });

test("the combined step, and moving between stages by clicking the timeline (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${site.origin}/portal/#/assignments`);
    await page.waitForSelector("#main h1", { timeout: 15000 });
    await page.getByRole("link", { name: ASG }).click();
    await page.waitForSelector(".stepper", { timeout: 15000 });
    await page.waitForLoadState("networkidle");
    for (const d of await page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});

    /* ---- while the offer stands: one combined step, four stages on the timeline ---- */
    const labels = await page.locator(".stepper-item .step-label").allInnerTexts();
    assert.deepEqual(labels, ["Read the SPILL", "Write Your Response", "Suggest Resources (Optional)", "Check and Submit"],
      "the timeline shows the real stages: reading and deciding are one stage, so there are four, not five");
    assert.equal(await page.locator("#step-decide").count(), 0, "there is no separate Decide step");

    const panel = page.locator("#step-read");
    await panel.waitFor({ state: "visible", timeout: 15000 });
    // The message stands in its own outlined panel, headed as the screening step heads it, with
    // the screened note as a small first line inside the panel.
    const msgPanel = panel.locator("section.message-panel");
    assert.equal(await msgPanel.count(), 1, "the message panel is on the combined step");
    assert.match(await msgPanel.innerText(), /Read the Original Message/i);
    assert.match(await msgPanel.innerText(), /A coordinator may have removed identifying details\./);
    assert.match(await msgPanel.innerText(), new RegExp(MESSAGE.slice(0, 40)));
    // The decision stands in its own card under the panel: two choices, nothing else competing.
    const decision = panel.locator("section.decision-block");
    assert.equal(await decision.count(), 1, "the decision block is on the combined step");
    assert.equal(await decision.getByRole("button", { name: "Accept", exact: true }).count(), 1);
    assert.equal(await decision.getByRole("button", { name: "Decline", exact: true }).count(), 1);
    assert.equal(await panel.locator("details.fold-card").count(), 0, "the pause fold is not on the step");
    assert.doesNotMatch(await panel.innerText(), /Read it through before you decide/, "the read hint is cut from the combined step");
    // The deadline is stated once on the page: in the decision block, not in a line above the stepper.
    assert.equal(await page.locator("p.deadline").count(), 0, "the page's own deadline line is not drawn on this step");
    assert.match(await decision.innerText(), /Accept or decline by/);
    // No Next (and, on the first step, no Back): Accept or Decline moves the flow on by itself.
    const foot = panel.locator(".step-foot");
    assert.equal(await foot.getByRole("button", { name: /^Next/ }).count(), 0, "no Next button on the combined step");
    assert.equal(await foot.getByRole("button", { name: "Back" }).count(), 0);
    await shot(page, "01-combined-step.png");

    /* ---- Decline opens the pop-up holding both ways to decline ---- */
    await decision.getByRole("button", { name: "Decline", exact: true }).click();
    const dialog = page.locator("dialog.decline-dialog[open]");
    await dialog.waitFor({ state: "visible", timeout: 15000 });
    assert.match(await dialog.innerText(), /It will be offered to someone else\./);
    assert.equal(await dialog.locator("input[type=date]").count(), 1, "the pause date field is inside the pop-up");
    assert.equal(await dialog.getByRole("button", { name: "Cancel" }).count(), 1);
    assert.equal(await dialog.getByRole("button", { name: "Decline", exact: true }).count(), 1);
    assert.equal(await dialog.getByRole("button", { name: "Decline and Pause My Offers" }).count(), 1);
    await shot(page, "02-decline-popup.png");
    // The pause asks for its date first. (Carried over from the standalone decision-step
    // suite this one supersedes, so the behaviour stays pinned.)
    await dialog.getByRole("button", { name: "Decline and Pause My Offers" }).click();
    assert.match(await dialog.innerText(), /Pick the last day of the pause first\./);
    assert.equal(await dialog.count(), 1, "the pop-up stays open for the date");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await dialog.waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
    let now = await api("supporter.assignment", { id: asgId }, { cookie });
    assert.equal(now.assignment.status, "offered", "cancelling the pop-up leaves the offer standing");

    /* ---- the timeline moves between stages; a stage that has not opened shows its locked line ---- */
    await item(page, "Write Your Response").click();
    const write = page.locator("#step-write");
    await write.waitFor({ state: "visible", timeout: 15000 });
    assert.match(await write.innerText(), /Accept the SPILL first\. Then you can write your response here\./,
      "the write stage cannot be entered before accepting: its locked line stands in place of the editor");
    assert.equal(await write.locator("textarea").count(), 0, "no editor is reachable on the locked stage");
    await shot(page, "03-write-stage-by-timeline.png");

    await item(page, "Read the SPILL").click();
    await panel.waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await decision.getByRole("button", { name: "Accept", exact: true }).count(), 1,
      "clicking back on the timeline returns to the combined step");
    await shot(page, "04-combined-step-by-timeline.png");

    await item(page, "Check and Submit").click();
    const submit = page.locator("#step-submit");
    await submit.waitFor({ state: "visible", timeout: 15000 });
    assert.match(await submit.innerText(), /Accept the SPILL first\./,
      "there is nothing to check before a response exists: the check stage shows its locked line");
    await shot(page, "05-check-stage.png");

    /* ---- accepting moves the flow on by itself; afterwards every stage is open to the timeline ---- */
    await item(page, "Read the SPILL").click();
    await panel.waitFor({ state: "visible", timeout: 15000 });
    await decision.getByRole("button", { name: "Accept", exact: true }).click();
    // Accept acts on the one press (workflow fixes, 3 December 2026): no confirmation pop-up follows.
    assert.equal(await page.locator("dialog[open]").count(), 0, "accepting asks nothing further: no pop-up opens");
    await page.waitForFunction(() => {
      const w = document.querySelector("#step-write");
      return w && !w.hidden && w.querySelector("textarea");
    }, null, { timeout: 15000 });
    now = await api("supporter.assignment", { id: asgId }, { cookie });
    assert.equal(now.assignment.status, "accepted", "accepting moved the assignment on with no Next press");
    const labelsAfter = await page.locator(".stepper-item .step-label").allInnerTexts();
    assert.deepEqual(labelsAfter, ["Read the SPILL", "Accept or Decline", "Write Your Response", "Suggest Resources (Optional)", "Check and Submit"],
      "once the decision is made the two steps stand separate again, as before");
    await item(page, "Read the SPILL").click();
    await page.locator("#step-read").waitFor({ state: "visible", timeout: 15000 });
    await item(page, "Check and Submit").click();
    const submitAfter = page.locator("#step-submit");
    await submitAfter.waitFor({ state: "visible", timeout: 15000 });
    assert.doesNotMatch(await submitAfter.innerText(), /Accept the SPILL first\./,
      "after accepting, the check stage opens from the timeline");
    assert.deepEqual(errors, [], "no script errors");
  } finally { await browser.close(); }
});
