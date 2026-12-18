/* The delivery-problem step (the owner, 25 November 2026): the coordinator holding a SPILL whose final
 * email could not be delivered retries the SAME message from the SPILL itself — the Mail Queue's own
 * retry (mail/queue.mjs › retryFailed), never a second copy — and can email Operations about it, once
 * per person per failed message per day. Operations' door (ops.mail.retry, ops.queue) is not widened:
 * the new actions are case.send work, claim-checked like every other change to a SPILL. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, mailTo } from "./helpers.mjs";
import { caseDetail, caseReadyToSend, claim, RC } from "./flow.mjs";
import { applyBounce } from "../netlify/lib/domain/inbound.mjs";

const SAM = "sam.okafor@example.org";       // a second Response Coordinator: case.send, but not the holder
const TECH = "casey.kim@example.org";       // Technical Coordinator: ops.health and ops.queue, no case work
const FINAL = "Your Badger SPILL responses";
let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

});
after(async () => { await db.close(); await closeAdmin(); });

/* Claim through the transport; the final response for `caseId` fails every time, everything else is sent. */
async function failFinal(caseId, times = 5) {
  const id = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [caseId]))[0].id;
  for (let i = 0; i < times; i++) {
    await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [id]);
    // The send pace (lib/mail/cadence.mjs) batches claims; each pass here is a later batch.
    await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);
    const cl = await service("mail.claim", { max: 50 }, SERVICE.mail);
    for (const m of cl.messages) {
      if (m.id === id) { await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "failed", error: "fictional hard failure" }, SERVICE.mail); continue; }
      outbox.push(m);
      await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `t-${m.id}`, gmailThreadId: `th-${m.id}` }, SERVICE.mail);
    }
  }
  return id;
}

async function failedCase(email) {
  const c = await caseReadyToSend({ email });
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  const msgId = await failFinal(c.caseId);
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "delivery_problem");
  return { ...c, rc, msgId, version: d.case.version, spillId: d.case.spillId };
}

test("the holder retries the failed send: the same message goes out once, and the SPILL closes", async () => {
  const c = await failedCase("fictional.retry@wisc.edu");
  const r = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const rows = await sql(`SELECT id, status FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response'`, [c.caseId]);
  assert.equal(rows.length, 1, "the retry never creates a second copy of the message");
  assert.deepEqual([rows[0].id, rows[0].status], [c.msgId, "queued"], "the same message is queued again");
  await drain();
  const finals = outbox.filter((m) => m.to === "fictional.retry@wisc.edu" && m.subject.startsWith(FINAL));
  assert.equal(finals.length, 1, "exactly one final email reaches the SPILLer");
  const d = await caseDetail(c.caseId, c.rc);
  assert.equal(d.case.status, "closed");
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'final_send_retried'`, [c.caseId]))[0].n === 1, "the retry is in the SPILL's history");
});

test("retry and alert are the holder's: another coordinator is refused, and ops.queue alone does not open them", async () => {
  const c = await failedCase("fictional.holder@wisc.edu");
  const sam = await sessionFor(SAM);
  const r1 = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: sam });
  assert.equal(r1.ok, false);
  assert.equal(r1.code, "claim.required", "case.send without holding this SPILL is not enough");
  const r2 = await api("coord.package.alertOps", { caseId: c.caseId, version: c.version }, { cookie: sam });
  assert.equal(r2.code, "claim.required");
  const tech = await sessionFor(TECH);
  const r3 = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: tech });
  assert.equal(r3.ok, false, "the Mail Queue's permission does not widen into case work");
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [c.msgId]))[0].status, "failed", "nothing was retried");
});

test("Email Operations: one alert to Operations, and pressing again the same day sends nothing more", async () => {
  const c = await failedCase("fictional.alert@wisc.edu");
  const r = await api("coord.package.alertOps", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.sent >= 1, "at least one Operations person was emailed");
  const again = await api("coord.package.alertOps", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(again.sent, 0, "the dedupe key holds: a second press emails nobody again");
  await drain();
  const alerts = mailTo(TECH).filter((m) => m.subject.includes(c.spillId));
  assert.equal(alerts.length, 1, "exactly one alert about this SPILL reaches Operations");
  assert.match(alerts[0].subject, /could not be delivered/);
});

test("an alert that waited stands down once the SPILL has moved on", async () => {
  const c = await failedCase("fictional.standdown@wisc.edu");
  const r = await api("coord.package.alertOps", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const d = await caseDetail(c.caseId, c.rc);
  assert.equal((await api("coord.package.abandon", { caseId: c.caseId, version: d.case.version }, { cookie: c.rc })).ok, true);
  await drain();
  const alerts = mailTo(TECH).filter((m) => m.subject.includes(c.spillId));
  assert.equal(alerts.length, 0, "the problem cleared before the alert went out, so it never goes");
});

test("after abandon there is nothing to retry", async () => {
  const c = await failedCase("fictional.gone@wisc.edu");
  const d = await caseDetail(c.caseId, c.rc);
  assert.equal((await api("coord.package.abandon", { caseId: c.caseId, version: d.case.version }, { cookie: c.rc })).ok, true);
  const d2 = await caseDetail(c.caseId, c.rc);
  const r = await api("coord.package.retry", { caseId: c.caseId, version: d2.case.version }, { cookie: c.rc });
  assert.equal(r.ok, false);
  assert.equal(r.code, "case.wrong_state");
});

/* ---- the bounce road into the same state (the owner, 25 November 2026: "Where is my retry
 * button?") — the final email was accepted, then a delivery notice came back, so the message row
 * stands at 'sent' with the bounce as delivery evidence and the Mail Queue's retry cannot take it.
 * The SPILL's own retry and abandon work on this state too. */

async function bouncedCase(email) {
  const c = await caseReadyToSend({ email });
  const rc = await sessionFor(RC);
  let d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc })).ok, true);
  await drain();
  const msgId = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [c.caseId]))[0].id;
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [msgId]))[0].status, "sent");
  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((t) => applyBounce(t, { reference: msgId, kind: "bounce", detail: "Delivery failed: the recipient mailbox was unavailable." }));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "delivery_problem");
  // The send closed the SPILL, so nobody holds it: the holder takes it back before acting.
  await claim(c.caseId, rc);
  d = await caseDetail(c.caseId, rc);
  return { ...c, rc, msgId, version: d.case.version, spillId: d.case.spillId };
}

test("a bounced final email: the holder retries it from the SPILL and the same message goes out again", async () => {
  const c = await bouncedCase("fictional.bounced-retry@wisc.edu");
  const r = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const rows = await sql(`SELECT id, status, delivery_status FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response'`, [c.caseId]);
  assert.equal(rows.length, 1, "the retry never creates a second copy of the message");
  assert.deepEqual([rows[0].id, rows[0].status, rows[0].delivery_status], [c.msgId, "queued", "unknown"],
    "the same message is queued again, its bounce evidence cleared");
  assert.equal((await sql(`SELECT status FROM final_packages WHERE id = (SELECT package_id FROM outbound_messages WHERE id = $1)`, [c.msgId]))[0].status, "queued",
    "the package stands at queued again, so the send gate takes the message");
  await drain();
  const finals = outbox.filter((m) => m.to === "fictional.bounced-retry@wisc.edu" && m.subject.startsWith(FINAL));
  assert.equal(finals.length, 2, "the SPILLer is sent the final email twice in total: the bounced attempt and the retry");
  assert.ok(finals.every((m) => m.id === c.msgId), "both sends are the same message");
  const d = await caseDetail(c.caseId, c.rc);
  assert.equal(d.case.status, "closed");
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'final_send_retried'`, [c.caseId]))[0].n === 1, "the retry is in the SPILL's history");
  const again = await api("coord.package.retry", { caseId: c.caseId, version: d.case.version }, { cookie: c.rc });
  assert.equal(again.ok, false);
  assert.equal(again.code, "case.wrong_state", "once it has gone out, there is nothing left to retry");
});

test("a bounced final email: retry stays the holder's, and the Mail Queue's own retry cannot take it", async () => {
  const c = await bouncedCase("fictional.bounced-holder@wisc.edu");
  const sam = await sessionFor(SAM);
  const r1 = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: sam });
  assert.equal(r1.ok, false);
  assert.equal(r1.code, "claim.required", "case.send without holding this SPILL is not enough");
  const tech = await sessionFor(TECH);
  const r2 = await api("coord.package.retry", { caseId: c.caseId, version: c.version }, { cookie: tech });
  assert.equal(r2.ok, false, "the Mail Queue's permission does not widen into case work");
  const r3 = await api("ops.mail.retry", { id: c.msgId }, { cookie: tech });
  assert.equal(r3.ok, false, "the queue's retry takes only a message that stands at failed; a bounced final is retried through its SPILL");
  const row = (await sql(`SELECT status, delivery_status FROM outbound_messages WHERE id = $1`, [c.msgId]))[0];
  assert.deepEqual([row.status, row.delivery_status], ["sent", "bounced"], "nothing was retried");
});

test("a bounced final email: abandon retires it the same way, and then there is nothing to retry", async () => {
  const c = await bouncedCase("fictional.bounced-abandon@wisc.edu");
  const r = await api("coord.package.abandon", { caseId: c.caseId, version: c.version }, { cookie: c.rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const gone = (await sql(`SELECT status, render_spec ? 'data' AS has_data FROM outbound_messages WHERE id = $1`, [c.msgId]))[0];
  assert.deepEqual([gone.status, gone.has_data], ["cancelled", false], "an abandoned bounced send keeps no bodies, like a failed one");
  assert.equal((await sql(`SELECT status FROM final_packages WHERE id = (SELECT package_id FROM outbound_messages WHERE id = $1)`, [c.msgId]))[0].status, "superseded");
  const d = await caseDetail(c.caseId, c.rc);
  assert.equal(d.case.status, "cleared", "the SPILL goes back to composing");
  const r2 = await api("coord.package.retry", { caseId: c.caseId, version: d.case.version }, { cookie: c.rc });
  assert.equal(r2.ok, false);
  assert.equal(r2.code, "case.wrong_state");
});
