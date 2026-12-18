/* WF-52 — the automatic resend of a failed offer (the owner, 21 November 2026: "have the
 * resent try once automatically in 12 hours"). When an offer send gives up and the assignment
 * lands in dispatch_failed, one automatic resend is booked for 12 hours after the failure.
 * The worker spends it through the same resend as the coordinator's Resend Offer button
 * (WF-5) — same message, same pre-send checks — exactly once: a resend by hand cancels the
 * booked try, and a failed automatic try books nothing further. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

const row = async (id) => (await sql(`SELECT * FROM assignments WHERE id = $1`, [id]))[0];
const events = async (caseId) => (await sql(`SELECT event FROM case_events WHERE case_id = $1 ORDER BY id`, [caseId])).map((r) => r.event);
const msgRow = async (id) => (await sql(`SELECT * FROM outbound_messages WHERE id = $1`, [id]))[0];

async function runAuto(now) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { autoResendDue } = await import("../netlify/lib/domain/assignments.mjs");
  return tx((t) => autoResendDue(t, now));
}

/* One offer, proposed and approved for dispatch, its email still in the queue. */
async function proposeOne(caseId) {
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [rec.candidates[0].personId] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(caseId, rc);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: [d.assignments[0].id] }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  return row(d.assignments[0].id);
}

/* The transport claims the offer and reports a hard failure, again and again (the queue's own
 * backoff retries come first), until the message is given up as failed — the moment the
 * assignment lands in dispatch_failed. Other mail claimed alongside is reported sent. */
async function failOfferUntilFailed(assignmentId) {
  const msg = (await sql(`SELECT id FROM outbound_messages WHERE assignment_id = $1 AND kind = 'assignment_offer'`, [assignmentId]))[0];
  assert.ok(msg, "the offer email exists");
  for (let i = 0; i < 10; i++) {
    if ((await msgRow(msg.id)).status === "failed") return msg.id;
    await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [msg.id]);
    // The send pace (lib/mail/cadence.mjs) batches claims; each pass here is a later batch.
    await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);
    const cl = await service("mail.claim", { max: 50 }, SERVICE.mail);
    const m = cl.messages.find((x) => x.id === msg.id);
    assert.ok(m, "the transport claimed the offer");
    for (const other of cl.messages.filter((x) => x.id !== msg.id))
      await service("mail.result", { id: other.id, attempt: other.attempt, outcome: "sent", gmailMessageId: `t-${other.id}` }, SERVICE.mail);
    await service("mail.result", { id: msg.id, attempt: m.attempt, outcome: "failed", error: "fictional hard failure" }, SERVICE.mail);
  }
  throw new Error("the offer never reached failed");
}

test("a failed offer books one automatic resend 12 hours later; it fires at the due time, once", async () => {
  const c = await newCase({ email: "fictional.wf52-book@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);

  const booked = await row(a.id);
  assert.equal(booked.status, "dispatch_failed");
  assert.ok(booked.auto_resend_due_at, "the automatic resend is booked");
  assert.equal(booked.auto_resend_used_at, null);
  const due = new Date(booked.auto_resend_due_at);
  const hoursAhead = (due - Date.now()) / 3600e3;
  assert.ok(hoursAhead > 11.8 && hoursAhead < 12.05, `booked ~12 hours after the failure (${hoursAhead.toFixed(2)}h)`);

  // Not early: an hour before the due time nothing moves.
  assert.equal(await runAuto(new Date(due.getTime() - 3600e3)), 0);
  const early = await row(a.id);
  assert.equal(early.status, "dispatch_failed");
  assert.equal(early.auto_resend_used_at, null);
  assert.equal((await msgRow(msgId)).status, "failed");

  // At the due time it fires: the same offer email goes out again and is delivered.
  assert.equal(await runAuto(new Date(due.getTime() + 60e3)), 1);
  const spent = await row(a.id);
  assert.ok(spent.auto_resend_used_at, "the try is marked spent");
  assert.equal(spent.auto_resend_due_at, null);
  assert.equal(spent.status, "approved", "back in the send state for the transport");
  await drain();
  assert.equal((await row(a.id)).status, "offered");
  assert.equal(outbox.filter((m) => m.id === msgId).length, 1, "exactly one offer email was delivered");
  assert.ok((await events(c.caseId)).includes("offer_resent_auto"), "the case history names it automatic");

  // Never again: later runs find nothing to do.
  assert.equal(await runAuto(new Date(due.getTime() + 24 * 3600e3)), 0);
});

test("a case flagged before the due time: the try is spent and the send itself is suppressed", async () => {
  const c = await newCase({ email: "fictional.wf52-flag@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);

  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  const f = await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional concern for the WF-52 test" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.equal((await row(a.id)).status, "dispatch_failed", "flagging leaves a failed offer where it was");

  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 60e3)), 1, "the worker spends the try");
  await drain();
  const msg = await msgRow(msgId);
  assert.equal(msg.status, "suppressed");
  assert.match(msg.suppressed_reason, /flagged/);
  assert.equal(outbox.filter((m) => m.id === msgId).length, 0, "the supporter never received it");
  assert.ok((await row(a.id)).auto_resend_used_at, "spent, not left pending");
});

test("a supporter deactivated before the due time: the resend is suppressed at sending", async () => {
  const c = await newCase({ email: "fictional.wf52-inactive@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);

  await sql(`UPDATE people SET intranet_active = false WHERE id = $1`, [a.person_id]);
  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 60e3)), 1);
  await drain();
  const msg = await msgRow(msgId);
  assert.equal(msg.status, "suppressed");
  assert.equal(outbox.filter((m) => m.id === msgId).length, 0, "no offer reached the deactivated supporter");
  assert.ok((await row(a.id)).auto_resend_used_at);
});

test("an offer dealt with before the due time (cancelled) is never resent", async () => {
  const c = await newCase({ email: "fictional.wf52-cancel@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);

  const rc = await sessionFor(RC);
  const x = await api("coord.cancelAssignment", { assignmentId: a.id }, { cookie: rc });
  assert.equal(x.ok, true, JSON.stringify(x));
  assert.equal((await row(a.id)).status, "cancelled");

  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 3600e3)), 0);
  await drain();
  assert.equal((await msgRow(msgId)).status, "failed", "the failed email was never retried");
  assert.equal(outbox.filter((m) => m.id === msgId).length, 0);
});

test("a resend by hand before the 12 hours cancels the booked automatic try", async () => {
  const c = await newCase({ email: "fictional.wf52-manual@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);
  assert.ok(booked.auto_resend_due_at);

  const rc = await sessionFor(RC);
  const r = await api("coord.resendOffer", { assignmentId: a.id }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const after = await row(a.id);
  assert.equal(after.auto_resend_due_at, null, "the booked try is cancelled");
  assert.equal(after.auto_resend_used_at, null, "and was never spent");
  await drain();
  assert.equal((await row(a.id)).status, "offered");
  assert.equal(outbox.filter((m) => m.id === msgId).length, 1, "the hand-sent resend delivered once");

  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 3600e3)), 0, "nothing fires later");
  assert.ok((await events(c.caseId)).includes("offer_resent"), "the history shows the manual resend");
  assert.ok(!(await events(c.caseId)).includes("offer_resent_auto"), "and no automatic one");
});

test("a failed automatic try books nothing further; the Resend Offer button still works", async () => {
  const c = await newCase({ email: "fictional.wf52-twice@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);

  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 60e3)), 1);
  await failOfferUntilFailed(a.id);

  const again = await row(a.id);
  assert.equal(again.status, "dispatch_failed");
  assert.ok(again.auto_resend_used_at, "the automatic try was spent");
  assert.equal(again.auto_resend_due_at, null, "no second automatic try is booked");
  assert.equal(await runAuto(new Date(Date.now() + 48 * 3600e3)), 0);

  // The button remains: a coordinator can still resend by hand, and that failure books nothing either.
  const rc = await sessionFor(RC);
  const r = await api("coord.resendOffer", { assignmentId: a.id }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
  assert.equal((await row(a.id)).status, "offered");
  assert.equal(outbox.filter((m) => m.id === msgId).length, 1);
});

test("the booked try is spent, not forced, when the failed email itself is gone (cancelled in the queue)", async () => {
  const c = await newCase({ email: "fictional.wf52-gone@wisc.edu" });
  await screenAndClear(c.caseId);
  const a = await proposeOne(c.caseId);
  const msgId = await failOfferUntilFailed(a.id);
  const booked = await row(a.id);

  // What the mail queue's Cancel leaves behind (ops.mail.cancel sets exactly this state).
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE id = $1`, [msgId]);
  assert.equal(await runAuto(new Date(new Date(booked.auto_resend_due_at).getTime() + 60e3)), 1, "the try is spent");
  const after = await row(a.id);
  assert.equal(after.status, "dispatch_failed", "the offer is back exactly as it was, for a person to deal with");
  assert.ok(after.auto_resend_used_at);
  assert.equal(after.auto_resend_due_at, null);
  assert.ok((await events(c.caseId)).includes("offer_auto_resend_skipped"), "the miss is on the case history");
  await drain();
  assert.equal(outbox.filter((m) => m.id === msgId).length, 0);
});

test("the worker runs the automatic resend as one of its scheduled tasks", async () => {
  const { TASKS } = await import("../netlify/lib/domain/worker.mjs");
  assert.equal(typeof TASKS.autoResend, "function");
});
