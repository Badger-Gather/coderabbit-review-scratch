/* The assignments table's Actions column order (audit A4, ruled 25 November 2026): the row's
 * working actions come first and Cancel Assignment is always last -- on a failed-delivery row
 * the remedy, Resend Offer, leads. One case carries the three rows that have more than the
 * Cancel button alone: a supporter still deciding, one who accepted, and one whose offer
 * delivery failed. The controls on each row are read in the order the page builds them and
 * compared in full, so the check pins both the set and the order. Since the reminders combine
 * (3 December 2026) the reminder among them is the nudge link when a reminder is due and the
 * held line when one is held; it is never a send button.
 * Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";

const RC = "jordan.rivera@example.org";          // Response Coordinator, works the case below
const ALEX = "alex.moreno@example.org";          // accepts
const BLAKE = "blake.oneill@example.org";        // still deciding
const CHARLIE = "charlie.nguyen@example.org";    // the offer delivery failed
const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me.`;
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);

let db, site, caseId, ids;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "actions-order-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("actions-order test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    const r = await recordIntake(db, { address: "fictional.spiller.ao@wisc.edu", message: MSG, isTest: true, now: hoursAgo(30) });
    const id = r.caseId;
    let k = await fresh(id);
    const s = await saveScreening(db, rc, { caseId: id, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
    await clearCase(db, rc, { caseId: id, version: s.version });
    k = await fresh(id);
    await setCoordinator(db, rc, { caseId: id, version: k.version, personId: rc.personId });
    const alex = await person(ALEX), blake = await person(BLAKE), charlie = await person(CHARLIE);
    k = await fresh(id);
    const p = await propose(db, rc, { caseId: id, version: k.version, personIds: [alex.personId, blake.personId, charlie.personId] });
    k = await fresh(id);
    await approveDispatch(db, rc, { caseId: id, version: k.version, assignmentIds: p.created.map((a) => a.id) });
    await flushMail(db);
    const byPerson = {};
    for (const a of (await db.query(`SELECT * FROM assignments WHERE case_id = $1`, [id])).rows) byPerson[a.person_id] = a;
    await accept(db, alex, { assignmentId: byPerson[alex.personId].id, at: hoursAgo(10) });
    /* Charlie's offer never arrived: the row stands at dispatch_failed, the state whose remedy
     * is Resend Offer. Set directly, as the time-popover test pins its moments directly --
     * the Actions cell is built from the status alone. */
    await db.query(`UPDATE assignments SET status = 'dispatch_failed' WHERE id = $1`, [byPerson[charlie.personId].id]);
    const label = {};
    for (const [key, who] of [["alex", alex], ["blake", blake], ["charlie", charlie]]) label[key] = byPerson[who.personId].assignment_id;
    return { caseId: id, ids: label };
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
  ({ caseId, ids } = await buildWorld());
  site = await serveSite(handle);
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };

  test(`the Actions column puts the working actions first and Cancel last (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC), { width: 1280, height: 1200 });
    const page = s.page;
    try {
      await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
      await page.waitForSelector(".stepper", { timeout: 20000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      for (const d of await page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
      await page.locator(".stepper-item", { hasText: "Track Decisions" }).first().click();
      await page.waitForFunction(() => { const p = document.querySelector("#step-track"); return p && !p.hidden; }, null, { timeout: 15000 });
      const tbl = page.locator("#step-track table");
      if (process.env.SHOT && name === "chromium") await tbl.screenshot({ path: process.env.SHOT });

      const order = async (rowId) => {
        const row = tbl.locator("tr", { hasText: rowId });
        const texts = await row.locator(".btn-row button, .btn-row a.btn").allInnerTexts();
        return texts.map((x) => x.trim().replace(/\s+/g, " "));
      };
      assert.deepEqual(await order(ids.charlie), ["Resend Offer", "Cancel Assignment"],
        "the failed-delivery row leads with its remedy, Resend Offer, and Cancel is last");
      // Since the reminders combine (d11884c1, 3 December 2026) a row's reminder is a link
      // into Mail > Reminders when one is due and the held line when one is held — never a
      // send button. Blake's offer has just gone out, so his reminder is held: the two
      // buttons stand with the held line between them and no Send a Reminder control.
      assert.deepEqual(await order(ids.blake), ["Change Deadline", "Cancel Assignment"],
        "the deciding row's working actions come first and Cancel is last");
      const blakeRow = tbl.locator("tr", { hasText: ids.blake });
      assert.equal(await blakeRow.locator("a.btn", { hasText: "Send a Reminder" }).count(), 0,
        "a held reminder offers no send control");
      assert.ok((await blakeRow.locator(".small.muted").count()) >= 1, "the held line stands in its place");
      assert.deepEqual(await order(ids.alex), ["Change Deadline", "Send a Reminder", "Cancel Assignment"],
        "the accepted row's working actions come first and Cancel is last — its due reminder the nudge link between them");
    } finally { await browser.close(); }
  });
}
