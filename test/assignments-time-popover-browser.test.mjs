/* The assignments table's time lines (Nicholas, 25 November 2026): each short time in the Track
 * Decisions table is a button, and a press opens the site's popover with that moment's exact time
 * in the long form. One case carries both rows the table shows: a supporter still deciding
 * (Sent + Decide by) and one who accepted (Sent + Decide by + Accepted + Due). The four moments
 * are pinned to fixed local times, so the popover's words can be checked to the minute. Escape
 * closes the popover and gives the focus back to the line that opened it, as the site's other
 * popovers behave. Fictional data only. Skipped for a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";
import { formatLocal, localDay, zonedInstant } from "../site/shared/time.mjs";

const RC = "jordan.rivera@example.org";          // Response Coordinator, works the case below
const ALEX = "alex.moreno@example.org";          // accepts
const BLAKE = "blake.oneill@example.org";        // still deciding
const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me.`;
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);

/* The pinned moments, as the test writes them and as the popover must read them back. */
const today = localDay(new Date());
const tomorrow = localDay(new Date(Date.now() + 24 * 3600000));
const PIN = {
  alexSent: zonedInstant(today, "08:12"), alexDecide: zonedInstant(tomorrow, "08:12"),
  blakeSent: zonedInstant(today, "09:12"), blakeDecide: zonedInstant(tomorrow, "09:12"),
  accepted: zonedInstant(today, "11:12"), due: zonedInstant(tomorrow, "11:12"),
};

let db, site, caseId, ids;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "time-popover-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("time-popover test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    const r = await recordIntake(db, { address: "fictional.spiller.tp@wisc.edu", message: MSG, isTest: true, now: hoursAgo(30) });
    const id = r.caseId;
    let k = await fresh(id);
    const s = await saveScreening(db, rc, { caseId: id, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
    await clearCase(db, rc, { caseId: id, version: s.version });
    k = await fresh(id);
    await setCoordinator(db, rc, { caseId: id, version: k.version, personId: rc.personId });
    const alex = await person(ALEX), blake = await person(BLAKE);
    k = await fresh(id);
    const p = await propose(db, rc, { caseId: id, version: k.version, personIds: [alex.personId, blake.personId] });
    k = await fresh(id);
    await approveDispatch(db, rc, { caseId: id, version: k.version, assignmentIds: p.created.map((a) => a.id) });
    await flushMail(db);
    const byPerson = {};
    for (const a of (await db.query(`SELECT * FROM assignments WHERE case_id = $1`, [id])).rows) byPerson[a.person_id] = a;
    await accept(db, alex, { assignmentId: byPerson[alex.personId].id, at: hoursAgo(10) });
    /* Pin the four moments to fixed local times, so the popover's words are exact. */
    await db.query(`UPDATE assignments SET offer_sent_at = $2, decision_due_at = $3 WHERE id = $1`,
      [byPerson[alex.personId].id, PIN.alexSent, PIN.alexDecide]);
    await db.query(`UPDATE assignments SET offer_sent_at = $2, decision_due_at = $3 WHERE id = $1`,
      [byPerson[blake.personId].id, PIN.blakeSent, PIN.blakeDecide]);
    await db.query(`UPDATE assignments SET accepted_at = $2, response_due_at = $3 WHERE id = $1`,
      [byPerson[alex.personId].id, PIN.accepted, PIN.due]);
    const rows = (await db.query(`SELECT assignment_id, person_id FROM assignments WHERE case_id = $1`, [id])).rows;
    const label = {};
    for (const row of rows) label[row.person_id === alex.personId ? "alex" : "blake"] = row.assignment_id;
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

  test(`each time line opens its popover with that moment's exact time (${name})`, opts, async () => {
    const browser = await playwright[name].launch();
    const s = await signedInPage(browser, await sessionFor(RC), { width: 1280, height: 1200 });
    const page = s.page;
    try {
      await page.goto(`${site.origin}/portal/#/cases/${caseId}`);
      await page.waitForSelector(".stepper", { timeout: 20000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      // The Development Mode announcement is a modal pop-up that can open after a one-shot
      // dismiss pass (in WebKit it opened between the pass and the first click and
      // intercepted it): settle, then close announcements until none stands, as the
      // a11y gate does.
      await page.waitForTimeout(900);
      for (let i = 0; i < 6 && (await page.$("dialog.ann-dialog[open]")); i++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }
      for (const d of await page.$$("dialog[open]")) await d.press("Escape").catch(() => {});
      await page.locator(".stepper-item", { hasText: "Track Decisions" }).first().click();
      await page.waitForFunction(() => { const p = document.querySelector("#step-track"); return p && !p.hidden; }, null, { timeout: 15000 });
      const tbl = page.locator("#step-track table");

      /* [row, line text, moment name, the pinned instant] */
      const moments = [
        [ids.blake, "Sent", "Offer Sent", PIN.blakeSent],
        [ids.blake, "Decide by", "Decide By", PIN.blakeDecide],
        [ids.alex, "Sent", "Offer Sent", PIN.alexSent],
        [ids.alex, "Decide by", "Decide By", PIN.alexDecide],
        [ids.alex, "Accepted", "Accepted", PIN.accepted],
        [ids.alex, "Due", "Respond By", PIN.due],
      ];
      for (const [rowId, lineText, moment, pin] of moments) {
        const row = tbl.locator("tr", { hasText: rowId });
        const btn = row.locator("button.time-line", { hasText: lineText }).first();
        assert.ok(await btn.count(), `${rowId}: the ${lineText} line is a button`);
        assert.match(await btn.getAttribute("aria-label"), new RegExp(`^${moment}:`), `${rowId}: the button's name names the moment`);
        await btn.click();
        const pop = page.locator(".time-pop:not([hidden])");
        assert.equal(await pop.count(), 1, `${rowId} ${lineText}: one popover open`);
        assert.equal(await pop.getAttribute("aria-label"), moment, `${rowId} ${lineText}: the popover is named for the moment`);
        assert.ok((await pop.innerText()).includes(formatLocal(pin)),
          `${rowId} ${lineText}: the popover shows ${formatLocal(pin)}`);
        assert.equal(await btn.getAttribute("aria-expanded"), "true", `${rowId} ${lineText}: the button reports itself open`);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector(".time-pop:not([hidden])"), null, { timeout: 5000 });
        assert.equal(await btn.evaluate((el) => document.activeElement === el), true,
          `${rowId} ${lineText}: Escape gives the focus back to the line`);
      }

      /* The status pills lead with a glyph: the accepted row's pill carries an svg, and its
       * words are unchanged. */
      const alexRow = tbl.locator("tr", { hasText: ids.alex });
      assert.equal(await alexRow.locator(".badge svg").count(), 1, "the accepted pill leads with an icon");
      assert.match(await alexRow.locator(".badge").first().innerText(), /Accepted/);
      const blakeRow = tbl.locator("tr", { hasText: ids.blake });
      assert.equal(await blakeRow.locator(".badge svg").count(), 1, "the awaiting-decision pill leads with an icon");
      assert.match(await blakeRow.locator(".badge").first().innerText(), /Awaiting Decision/);
    } finally { await browser.close(); }
  });
}
