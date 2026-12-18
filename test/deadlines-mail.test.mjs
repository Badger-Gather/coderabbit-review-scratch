/* Deadline rules (window selection, DST, freezing, policy versions), reminders, and the mail queue's
 * hard cases: pause/test modes, failure retries, uncertain sends and reconciliation. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, offer, RC } from "./flow.mjs";
import { selectWindow, addHours, localHour, formatLocal, decisionDueAt, decisionReminderAt } from "../site/shared/time.mjs";

const POLICY = { decision_hours: 12, standard_hours: 24, overnight_hours: 36, finals_hours: 48, overnight_start: 0, overnight_end: 8, time_zone: "America/Chicago" };

test("window selection: overnight is local midnight up to 8:00; Finals takes precedence", () => {
  // 2026-10-07 is CDT (UTC-5).
  assert.deepEqual(selectWindow(POLICY, new Date("2026-10-07T04:59:00Z")), { kind: "standard", hours: 24 });   // 23:59 local
  assert.deepEqual(selectWindow(POLICY, new Date("2026-10-07T05:00:00Z")), { kind: "overnight", hours: 36 });  // 00:00
  assert.deepEqual(selectWindow(POLICY, new Date("2026-10-07T12:59:59Z")), { kind: "overnight", hours: 36 });  // 07:59:59
  assert.deepEqual(selectWindow(POLICY, new Date("2026-10-07T13:00:00Z")), { kind: "standard", hours: 24 });   // 08:00
  assert.deepEqual(selectWindow(POLICY, new Date("2026-10-07T07:00:00Z"), "finals"), { kind: "finals", hours: 48 });
  // January is CST (UTC-6): the same local boundary is a different UTC instant.
  assert.equal(selectWindow(POLICY, new Date("2027-01-15T13:30:00Z")).kind, "overnight");  // 07:30 CST
  assert.equal(selectWindow(POLICY, new Date("2027-01-15T14:00:00Z")).kind, "standard");   // 08:00 CST
});

test("deadlines are elapsed hours across daylight-saving changes, displayed in local time with the zone", () => {
  // Fall back: 2026-11-01 02:00 CDT → 01:00 CST. 24 elapsed hours from 2026-10-31 12:00 CDT.
  const start = new Date("2026-10-31T17:00:00Z");
  const due = addHours(start, 24);
  assert.equal(due.toISOString(), "2026-11-01T17:00:00.000Z");
  assert.equal(localHour(due), 11, "11:00 CST — the wall clock shows one hour earlier than the start");
  assert.match(formatLocal(due), /November 1, 2026 at 11:00 AM CST/);
  // Spring forward: 2027-03-14. 36 hours from 2027-03-13 22:00 CST.
  const s2 = new Date("2027-03-14T04:00:00Z");
  const d2 = addHours(s2, 36);
  assert.equal(d2.toISOString(), "2027-03-15T16:00:00.000Z");
  assert.match(formatLocal(d2), /March 15, 2027 at 11:00 AM CDT/);
});

test("decision deadlines move out of the overnight window (G7); the plain window is the floor", () => {
  // The quality-of-life audit's case, one level up from the reminder rule below: an offer sent
  // Monday 5:35 PM CST plainly falls due Tuesday 5:35 AM — inside the window — so the deadline
  // itself now moves to the window's end, Tuesday 8:00 AM CST.
  const sent1 = new Date("2026-11-16T23:35:00Z");           // Mon 5:35 PM CST
  assert.equal(decisionDueAt(sent1, 12, POLICY).toISOString(), "2026-11-17T14:00:00.000Z"); // Tue 8:00 AM CST
  // A deadline in the daytime is untouched: sent Wednesday 5:00 AM CST, due 5:00 PM CST.
  const sent2 = new Date("2026-11-18T11:00:00Z");
  assert.equal(decisionDueAt(sent2, 12, POLICY).toISOString(), "2026-11-18T23:00:00.000Z");
  // A deadline exactly at the window's end is not inside it: sent Sunday 8:00 PM CST, due
  // Monday 8:00 AM CST, unchanged.
  const sent3 = new Date("2026-11-16T02:00:00Z");
  assert.equal(decisionDueAt(sent3, 12, POLICY).toISOString(), "2026-11-16T14:00:00.000Z");
  // A deadline exactly at the window's start is inside it: sent Monday noon CST, due Tuesday
  // midnight, moved to Tuesday 8:00 AM CST.
  const sent4 = new Date("2026-11-16T18:00:00Z");
  assert.equal(decisionDueAt(sent4, 12, POLICY).toISOString(), "2026-11-17T14:00:00.000Z");
  // An offer sent in the small hours whose deadline lands in the afternoon is untouched: the
  // rule looks at where the deadline falls, not at when the offer went out.
  const sent5 = new Date("2026-11-17T08:00:00Z");           // Tue 2:00 AM CST
  assert.equal(decisionDueAt(sent5, 12, POLICY).toISOString(), "2026-11-17T20:00:00.000Z"); // Tue 2:00 PM CST
  // Across the fall-back change the window's end is still the wall-clock 8:00 AM: sent Saturday
  // 5:35 PM CDT, the plain deadline is Sunday 4:35 AM CST (elapsed hours), moved to 8:00 AM CST.
  const sent6 = new Date("2026-10-31T22:35:00Z");
  assert.equal(decisionDueAt(sent6, 12, POLICY).toISOString(), "2026-11-01T14:00:00.000Z");
  assert.match(formatLocal(decisionDueAt(sent6, 12, POLICY)), /8:00 AM CST/);
  // A wrapping window (22:00–06:00): a deadline at 11:30 PM moves to the next morning's end,
  // and one at 3:00 AM to the same morning's end.
  const WRAP = { ...POLICY, overnight_start: 22, overnight_end: 6 };
  assert.equal(decisionDueAt(new Date("2026-11-16T17:30:00Z"), 12, WRAP).toISOString(), "2026-11-17T12:00:00.000Z"); // due Mon 11:30 PM CST → Tue 6:00 AM CST
  assert.equal(decisionDueAt(new Date("2026-11-16T21:00:00Z"), 12, WRAP).toISOString(), "2026-11-17T12:00:00.000Z"); // due Tue 3:00 AM CST → Tue 6:00 AM CST
  // No policy (a caller that could not read one): the plain deadline stands.
  assert.equal(decisionDueAt(sent1, 12, null).toISOString(), addHours(sent1, 12).toISOString());
});

test("decision reminders move out of the overnight window", () => {
  // The case from the quality-of-life audit: an offer sent Monday 5:35 PM CST has its deadline
  // Tuesday 5:35 AM, so the plain reminder time (4 hours before) is Tuesday 1:35 AM — inside the
  // window. 8:00 AM Tuesday is already past the deadline, so the reminder goes to the evening
  // before instead: Monday 8:00 PM CST.
  const due1 = new Date("2026-11-17T11:35:00Z");            // Tue 5:35 AM CST
  const raw1 = addHours(due1, -4);                          // Tue 1:35 AM CST
  const start1 = new Date("2026-11-16T23:35:00Z");          // Mon 5:35 PM CST
  assert.equal(decisionReminderAt(raw1, due1, start1, POLICY).toISOString(), "2026-11-17T02:00:00.000Z"); // Mon 8:00 PM CST
  // When the window's end is still before the deadline, the reminder waits for it: deadline Monday
  // 11:00 AM CST, plain reminder Monday 7:00 AM → Monday 8:00 AM CST.
  const due2 = new Date("2026-11-16T17:00:00Z");
  const raw2 = addHours(due2, -4);
  const start2 = new Date("2026-11-16T05:00:00Z");          // Sun 11:00 PM CST
  assert.equal(decisionReminderAt(raw2, due2, start2, POLICY).toISOString(), "2026-11-16T14:00:00.000Z"); // Mon 8:00 AM CST
  // A plain time outside the window is untouched: deadline Wednesday 5:00 PM CST, reminder 1:00 PM.
  const due3 = new Date("2026-11-18T23:00:00Z");
  const raw3 = addHours(due3, -4);
  const start3 = new Date("2026-11-18T11:00:00Z");
  assert.equal(decisionReminderAt(raw3, due3, start3, POLICY).toISOString(), raw3.toISOString());
  // A very short decision window: the evening before would precede the offer itself, so the plain
  // time stands rather than losing the reminder. Offer Monday 9:00 PM CST, deadline Tuesday 5:00 AM.
  const due4 = new Date("2026-11-17T11:00:00Z");
  const raw4 = addHours(due4, -4);                          // Tue 1:00 AM CST
  const start4 = new Date("2026-11-17T03:00:00Z");          // Mon 9:00 PM CST
  assert.equal(decisionReminderAt(raw4, due4, start4, POLICY).toISOString(), raw4.toISOString());
  // No policy (the worker could not read one): the plain time stands.
  assert.equal(decisionReminderAt(raw1, due1, start1, null).toISOString(), raw1.toISOString());
});

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await db.close(); await closeAdmin(); });

/* The send pace (lib/mail/cadence.mjs, 3 December 2026) batches the transport's claims: a claim
 * that handed mail out starts the pace, and the next batch waits for the window. The tests below
 * walk a transport through a send's whole life in moments, so they clear the pace's release stamp
 * where the next batch's window would have opened — the same move as setting not_before to now. */
const paceReset = () => sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);

test("paused holds everything; test mode releases only test messages; live releases the rest", async () => {
  await setSettingRaw("mail.mode", "paused");
  const c = await newCase({ email: "fictional.modes@wisc.edu" });
  assert.equal(await drain(), 0);
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
  await setSettingRaw("mail.mode", "test");
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
  assert.deepEqual(outbox.map((m) => m.to), ["fictional.tester@badgersupports.org"], "only the test message left");
  assert.ok(outbox[0].isTest);
  await setSettingRaw("mail.mode", "live");
  await drain();
  assert.ok(outbox.some((m) => m.to === "fictional.modes@wisc.edu"));
  // The environment gate overrides the setting.
  process.env.SPILL_SENDING_ENABLED = "";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await newCase({ email: "fictional.envoff@wisc.edu" });
  assert.equal(await drain(), 0);
  process.env.SPILL_SENDING_ENABLED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await drain();
});

test("offers: failed send does not start the clock; the window is frozen at first dispatch; a policy change does not move it", async () => {
  await setSettingRaw("mail.mode", "live");
  const c = await newCase();
  await screenAndClear(c.caseId);
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: rc });
  let d = await caseDetail(c.caseId, rc);
  await api("coord.propose", { caseId: c.caseId, version: d.case.version, personIds: [rec.candidates[0].personId] }, { cookie: rc });
  d = await caseDetail(c.caseId, rc);
  await api("coord.approveDispatch", { caseId: c.caseId, version: d.case.version, assignmentIds: [d.assignments[0].id] }, { cookie: rc });
  const asgId = d.assignments[0].id;
  // The transport claims it and reports a failure.
  await paceReset();
  const cl = await service("mail.claim", { max: 5 }, SERVICE.mail);
  const m = cl.messages.find((x) => x.subject.startsWith("SPILL offer"));
  assert.ok(m, "offer claimed");
  assert.ok(!/@/.test(m.reference));
  await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "failed", error: "fictional transient failure" }, SERVICE.mail);
  let a = (await sql(`SELECT * FROM assignments WHERE id = $1`, [asgId]))[0];
  assert.equal(a.status, "approved");
  assert.equal(a.offer_sent_at, null, "failed send does not start the decision clock");
  const frozen = a.response_hours;
  assert.ok([24, 36, 48].includes(frozen));
  // A new current policy with different hours does not change this offer.
  const tech = await sessionFor("taylor.brooks@example.org");
  const pol = await api("ops.policy.create", { decision_hours: 6, standard_hours: 12, overnight_hours: 18, finals_hours: 30, overnight_start: 0, overnight_end: 8, makeCurrent: true, note: "fictional test policy" }, { cookie: tech });
  assert.equal(pol.ok, true, JSON.stringify(pol));
  await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE id = $1`, [m.id]);
  await paceReset();
  const cl2 = await service("mail.claim", { max: 5 }, SERVICE.mail);
  const m2 = cl2.messages.find((x) => x.id === m.id);
  assert.equal(m2.attempt, 2);
  await service("mail.result", { id: m2.id, attempt: m2.attempt, outcome: "sent", gmailMessageId: "g1", gmailThreadId: "t1", rfcMessageId: "<r1@x>" }, SERVICE.mail);
  a = (await sql(`SELECT * FROM assignments WHERE id = $1`, [asgId]))[0];
  assert.equal(a.status, "offered");
  assert.equal(a.response_hours, frozen, "window frozen from the first dispatch");
  // The offer keeps the policy it was approved under (version 1, read back here): its deadline is
  // that policy's decision window from the send, with the G7 overnight move applied — the form the
  // reminders test below pins — so the new policy's 6 hours never reach it, at any hour of the day.
  const polV1 = (await sql(`SELECT * FROM deadline_policies WHERE version = 1`))[0];
  assert.equal(new Date(a.decision_due_at).toISOString(),
    decisionDueAt(new Date(a.offer_sent_at), polV1.decision_hours, polV1).toISOString(), "the offer keeps the policy it was approved under");
  // Reporting the same result again changes nothing.
  const dup = await service("mail.result", { id: m2.id, attempt: m2.attempt, outcome: "sent" }, SERVICE.mail);
  assert.equal(dup.duplicate, true);
  // Restore policy 1 for the rest of the file.
  await api("ops.setting.save", { key: "deadlines.policy_version", value: 1, reason: "restore" }, { cookie: tech });
});

test("uncertain sends are never retried blindly; reconciliation settles them", async () => {
  await setSettingRaw("mail.mode", "live");
  const c = await newCase({ email: "fictional.uncertain@wisc.edu" });
  await paceReset();
  const cl = await service("mail.claim", { max: 10, leaseSeconds: 30 }, SERVICE.mail);
  const m = cl.messages.find((x) => x.to === "fictional.uncertain@wisc.edu");
  await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "uncertain", error: "timeout after send began" }, SERVICE.mail);
  const again = await service("mail.claim", { max: 10 }, SERVICE.mail);
  assert.equal(again.messages.some((x) => x.id === m.id), false, "uncertain is not reclaimed");
  const list = await service("mail.uncertainList", {}, SERVICE.mail);
  assert.ok(list.messages.some((x) => x.id === m.id));
  const rec = await service("mail.reconcile", { id: m.id, found: true, gmailMessageId: "g-found" }, SERVICE.mail);
  assert.equal(rec.status, "sent");
  // A lease that expires with no result also becomes uncertain, and "not found" requeues it.
  await newCase({ email: "fictional.lease@wisc.edu" });
  await paceReset();
  const cl2 = await service("mail.claim", { max: 10, leaseSeconds: 30 }, SERVICE.mail);
  const m2 = cl2.messages.find((x) => x.to === "fictional.lease@wisc.edu");
  await sql(`UPDATE outbound_messages SET lease_until = NOW() - INTERVAL '1 minute' WHERE id = $1`, [m2.id]);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { expireLeases } = await import("../netlify/lib/mail/queue.mjs");
  assert.equal(await tx((t) => expireLeases(t)), 1);
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [m2.id]))[0].status, "uncertain");
  const nf = await service("mail.reconcile", { id: m2.id, found: false }, SERVICE.mail);
  assert.equal(nf.status, "queued");
  await drain();
  assert.equal(outbox.filter((x) => x.to === "fictional.lease@wisc.edu").length, 1, "sent once after reconciliation");
});

test("a message that keeps failing gives up after five attempts and tells the workflow", async () => {
  await drain();   // start from an empty queue so only this message is claimable
  const c = await newCase({ email: "fictional.failing@wisc.edu" });
  for (let i = 1; i <= 5; i++) {
    await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE case_id = $1`, [c.caseId]);
    await paceReset();
    const cl = await service("mail.claim", { max: 10 }, SERVICE.mail);
    const m = cl.messages.find((x) => x.to === "fictional.failing@wisc.edu");
    assert.ok(m, `attempt ${i} claimed`);
    await service("mail.result", { id: m.id, attempt: m.attempt, outcome: "failed", error: "fictional hard failure" }, SERVICE.mail);
  }
  const row = (await sql(`SELECT status, attempts FROM outbound_messages WHERE case_id = $1`, [c.caseId]))[0];
  assert.equal(row.status, "failed");
  assert.equal(row.attempts, 5);
  const tech = await sessionFor("taylor.brooks@example.org");
  const id = (await sql(`SELECT id FROM outbound_messages WHERE case_id = $1`, [c.caseId]))[0].id;
  assert.equal((await api("ops.mail.retry", { id }, { cookie: tech })).ok, true, "an operator can retry the same message");
});

test("reminders are queued for the deadline and suppressed once the action is done or the deadline moves", async () => {
  await setSettingRaw("mail.mode", "live");
  const c = await newCase();
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 2);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { scheduleReminders } = await import("../netlify/lib/domain/worker.mjs");
  assert.ok((await tx((t) => scheduleReminders(t))) >= 2);
  const rem = await sql(`SELECT * FROM outbound_messages WHERE kind = 'decision_reminder' AND case_id = $1`, [c.caseId]);
  assert.equal(rem.length, 2);
  const pol = (await sql(`SELECT * FROM deadline_policies WHERE version = 1`))[0];
  for (const r of rem) {
    const a = asg.find((x) => x.id === r.assignment_id);
    const offerRow = (await sql(`SELECT decision_due_at, offer_sent_at FROM assignments WHERE id = $1`, [a.id]))[0];
    // The deadline stands exactly where the offer put it: the policy's decision window from the
    // send, moved to the overnight window's end when it would land inside the window (G7).
    assert.equal(new Date(offerRow.decision_due_at).toISOString(),
      decisionDueAt(new Date(offerRow.offer_sent_at), pol.decision_hours, pol).toISOString(), "the decision deadline follows the G7 rule");
    // The reminder is queued for 4 hours before the deadline, moved out of the overnight window
    // when the plain time would land inside it (the rule is pinned by the unit tests above).
    const expected = decisionReminderAt(addHours(new Date(offerRow.decision_due_at), -4),
      new Date(offerRow.decision_due_at), new Date(offerRow.offer_sent_at), pol);
    assert.equal(new Date(r.not_before).toISOString(), expected.toISOString(), "the reminder is 4 hours before the deadline, moved out of the small hours when needed");
  }
  assert.equal(await tx((t) => scheduleReminders(t)), 0, "idempotent");
  // One supporter decides; their reminder is suppressed at send time.
  assert.equal((await api("supporter.accept", { id: asg[0].id }, { cookie: await sessionFor(asg[0].email) })).ok, true);
  await sql(`UPDATE outbound_messages SET not_before = NOW() WHERE kind = 'decision_reminder' AND case_id = $1`, [c.caseId]);
  await drain();
  const after = await sql(`SELECT assignment_id, status, suppressed_reason FROM outbound_messages WHERE kind = 'decision_reminder' AND case_id = $1`, [c.caseId]);
  assert.equal(after.find((r) => r.assignment_id === asg[0].id).status, "suppressed");
  assert.equal(after.find((r) => r.assignment_id === asg[1].id).status, "sent");
  // An accepted assignment gets a response reminder; an elapsed decision deadline is NOT a decline.
  assert.ok((await tx((t) => scheduleReminders(t))) >= 1);
  await sql(`UPDATE assignments SET decision_due_at = NOW() - INTERVAL '1 hour' WHERE id = $1`, [asg[1].id]);
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [asg[1].id]))[0].status, "offered");
});

/* The owner, 10 October 2026: "an option to immediately send an email, or manually push an email to be sent
 * out in the mail queue". */
test("send now: a queued email scheduled for later becomes due at once; anything not queued is refused", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { enqueue } = await import("../netlify/lib/mail/queue.mjs");
  const later = new Date(Date.now() + 3 * 86400000);
  const morgan = (await sql(`SELECT id FROM people WHERE email = 'morgan.lee@example.org'`))[0].id;
  const q = await tx((t) => enqueue(t, { kind: "applications_digest", dedupeKey: `fictional:send-now:${Date.now()}`, recipient: { kind: "person", ref: morgan }, vars: {}, notBefore: later }));
  const tech = await sessionFor("taylor.brooks@example.org");
  const r = await api("ops.mail.sendNow", { id: q.id }, { cookie: tech });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(typeof r.mode === "string");
  const row = (await sql(`SELECT status, not_before FROM outbound_messages WHERE id = $1`, [q.id]))[0];
  assert.equal(row.status, "queued");
  assert.ok(new Date(row.not_before) <= new Date(), "due now");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'mail.send_now'`))[0].n >= 1, true);
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE id = $1`, [q.id]);
  assert.equal((await api("ops.mail.sendNow", { id: q.id }, { cookie: tech })).code, "mail.not_queued");
  const sup = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("ops.mail.sendNow", { id: q.id }, { cookie: sup })).code, "perm.denied");
});

/* Reminders by hand are sent only from Mail > Reminders (the reminders combine, 3 December 2026,
 * replacing the case page's own send of 10 October 2026): the case page carries the assignment's
 * reminder state for its nudge, the send is reminders.send under the one set of hold rules, and no
 * path can queue a second one. */
test("a reminder by hand: the case page nudges, Reminders sends once, and no path sends twice", async () => {
  await setSettingRaw("intake.enabled", true);
  const c = await newCase({ email: "fictional.remind@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  const rc = await sessionFor(RC);
  // The case page's old direct send is retired.
  assert.equal((await api("coord.remind", { assignmentId: a.id }, { cookie: rc })).code, "not_found");
  // Offered just now, the nudge state says a reminder is not due yet.
  let d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal(d.assignments.find((x) => x.id === a.id).reminder.hold, "just_asked", JSON.stringify(d.assignments[0].reminder));
  // Three hours on, one is due and nothing holds it back.
  await sql(`UPDATE assignments SET offer_sent_at = NOW() - INTERVAL '3 hours', decision_due_at = NOW() + INTERVAL '6 hours' WHERE id = $1`, [a.id]);
  d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  const state = d.assignments.find((x) => x.id === a.id).reminder;
  assert.equal(state && state.type, "spill_offer", JSON.stringify(state));
  assert.equal(state.hold, null);
  // Previewing the Reminders send queues nothing.
  const preview = await api("reminders.send", { targets: [{ who: "assignment", id: a.id }], preview: true }, { cookie: rc });
  assert.equal(preview.ok, true, JSON.stringify(preview));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE assignment_id = $1 AND kind = 'decision_reminder'`, [a.id]))[0].n, 0, "a preview queues nothing");
  const r = await api("reminders.send", { targets: [{ who: "assignment", id: a.id }] }, { cookie: rc });
  assert.equal(r.queued, 1, JSON.stringify(r));
  const q = (await sql(`SELECT kind, status, not_before FROM outbound_messages WHERE assignment_id = $1 AND kind = 'decision_reminder'`, [a.id]))[0];
  assert.deepEqual([q.kind, q.status], ["decision_reminder", "queued"]);
  assert.ok(new Date(q.not_before) <= new Date());
  // The send is noted on the case, the way the old button's send was.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'reminder_sent'`, [c.caseId]))[0].n, 1);
  // A second send is held back by the one set of rules: nothing more is queued, and the nudge state says why.
  const again = await api("reminders.send", { targets: [{ who: "assignment", id: a.id }] }, { cookie: rc });
  assert.equal(again.queued, 0, JSON.stringify(again));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE assignment_id = $1 AND kind = 'decision_reminder'`, [a.id]))[0].n, 1, "no duplicate reminder");
  d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  assert.equal(d.assignments.find((x) => x.id === a.id).reminder.hold, "scheduled");
  const sup = await sessionFor(a.email);
  assert.equal((await api("reminders.send", { targets: [{ who: "assignment", id: a.id }] }, { cookie: sup })).code, "perm.denied");
});

/* The owner, 14 November 2026: a deadline change asks for no reason, records none, and the email
 * to the supporter gives the new deadline only. */
test("a deadline change needs no reason, records none, and its email gives the new deadline only", async () => {
  await setSettingRaw("mail.mode", "live");
  const c = await newCase({ email: "fictional.deadline@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal((await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) })).ok, true);
  await drain();
  const rc = await sessionFor(RC);
  const newDue = new Date(Date.now() + 40 * 3600e3).toISOString();
  const r = await api("coord.changeDeadline", { assignmentId: a.id, which: "response", newDue }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = (await sql(`SELECT response_due_at, deadline_changes FROM assignments WHERE id = $1`, [a.id]))[0];
  assert.equal(new Date(row.response_due_at).getTime(), new Date(newDue).getTime(), "the deadline moved");
  assert.equal(row.deadline_changes.length, 1, "the change is recorded");
  assert.ok(!("reason" in row.deadline_changes[0]), "no reason is recorded with the change");
  await drain();
  const mail = outbox.find((m) => m.to === a.email && m.subject.startsWith("Deadline updated"));
  assert.ok(mail, "the supporter was emailed the change");
  assert.ok(mail.text.includes(formatLocal(new Date(newDue))), "the email states the new deadline");
  assert.doesNotMatch(mail.text + mail.html, /Reason:/, "no Reason line in the email");
});

test("a response reminder by hand: the same single path, the same no-duplicate rule", async () => {
  await setSettingRaw("intake.enabled", true);
  const c = await newCase({ email: "fictional.respond@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal((await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) })).ok, true);
  await drain();
  // Three hours into the response window, with the response due in six: the response reminder is due.
  await sql(`UPDATE assignments SET accepted_at = NOW() - INTERVAL '3 hours', response_due_at = NOW() + INTERVAL '6 hours' WHERE id = $1`, [a.id]);
  const rc = await sessionFor(RC);
  const d = await api("coord.case", { caseId: c.caseId }, { cookie: rc });
  const mine = d.assignments.find((x) => x.id === a.id).reminder;
  assert.equal(mine && mine.type, "spill_response", JSON.stringify(mine));
  assert.equal(mine.hold, null);
  const sent = await api("reminders.send", { targets: [{ who: "assignment", id: a.id }] }, { cookie: rc });
  assert.equal(sent.queued, 1, JSON.stringify(sent));
  const q = (await sql(`SELECT kind FROM outbound_messages WHERE assignment_id = $1 AND kind = 'response_reminder'`, [a.id]))[0];
  assert.equal(q.kind, "response_reminder");
  // The send is noted on the case, the way the old button's send was.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'reminder_sent'`, [c.caseId]))[0].n, 1);
  const again = await api("reminders.send", { targets: [{ who: "assignment", id: a.id }] }, { cookie: rc });
  assert.equal(again.queued, 0, JSON.stringify(again));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE assignment_id = $1 AND kind = 'response_reminder'`, [a.id]))[0].n, 1, "no duplicate reminder");
});
