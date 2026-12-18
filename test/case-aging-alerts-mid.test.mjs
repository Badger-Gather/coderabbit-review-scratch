/* The middle waits (gap N2 from the 2 December 2026 gap-analysis supplement): the alert system
 * timed a SPILL before screening (screening.aging) and after flagging (flagged.aging), but not
 * in between. alertsNow now also derives:
 *   cleared.aging   a screened SPILL (cleared, or package approved) still unsent
 *                   alerts.cleared_days (2) after it was screened;
 *   delivery.aging  a SPILL parked in delivery_problem for alerts.delivery_days (1), timed from
 *                   when it last entered the state;
 *   question.aging  a supporter's question on a SPILL still with supporters, unanswered for
 *                   alerts.question_days (1).
 * Each threshold is a setting, 0 never warns, and the alerts ride the same channels as the two
 * older ones. Fictional people, addresses and SPILLs only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, get, setSettingRaw, sessionFor, drain } from "./helpers.mjs";
import { newCase, screenAndClear, offer, RC } from "./flow.mjs";

let db;
let ops;
let rc;
let supporter;
const TECH = "taylor.brooks@example.org";
const OTHER_RC = "sam.okafor@example.org";

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  ops = await sessionFor(TECH);
  rc = await sessionFor(RC);
  supporter = await sessionFor("alex.moreno@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = async (fn) => (await import("../netlify/lib/db.mjs")).tx(fn);
const alerts = async () => (await import("../netlify/lib/domain/alerts.mjs")).alertsNow((await import("../netlify/lib/db.mjs")).viaPool());
const aging = async (kind) => (await alerts()).find((a) => a.kind === kind);
const alertEmails = async () => inTx(async (t) => (await import("../netlify/lib/domain/alerts.mjs")).alertEmails(t));
const backdate = async (column, caseId, days) =>
  sql(`UPDATE cases SET ${column} = NOW() - make_interval(days => $2) WHERE id = $1`, [caseId, days]);
const setStatus = async (caseId, status) => sql(`UPDATE cases SET status = $2 WHERE id = $1`, [caseId, status]);

test("cleared.aging: a screened SPILL past the threshold warns, a fresh one does not, and finishing it clears the warning", async () => {
  const a = await newCase({ email: "fictional.mid-a@wisc.edu" });
  await screenAndClear(a.caseId);
  await drain();
  assert.equal(await aging("cleared.aging"), undefined, "freshly screened is not yet a wait");

  await backdate("screened_at", a.caseId, 3);
  const one = await aging("cleared.aging");
  assert.ok(one, "past the 2-day threshold, it warns");
  assert.deepEqual(one.vars, { n: 1, days: 2 }, "only the old one counts, against the default threshold");
  assert.ok(one.since, "since is when the oldest was screened");

  // A package approved and never sent is the same stall, one step later.
  const b = await newCase({ email: "fictional.mid-b@wisc.edu" });
  await screenAndClear(b.caseId);
  await setStatus(b.caseId, "package_approved");
  await backdate("screened_at", b.caseId, 4);
  assert.deepEqual((await aging("cleared.aging")).vars, { n: 2, days: 2 }, "the approved-but-unsent SPILL counts too");

  const res = await get("/api/health/alerts");
  assert.equal(res.status, 503);
  assert.ok((await res.json()).alerts.includes("cleared.aging"), "the uptime monitor's address names it");

  // Who hears: the Response Coordinators and Operations, under the portal's own copy key; a supporter never.
  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "cleared.aging").key, "portal.alert.cleared.aging");
  assert.ok((await api("notify.summary", {}, { cookie: ops })).alerts.some((x) => x.kind === "cleared.aging"));
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  // The email: once a day to the same people; it stands down if the wait ends before it goes.
  const first = await alertEmails();
  assert.ok(first.sent >= 2, JSON.stringify(first));
  assert.equal((await alertEmails()).sent, 0, "not twice in a day");
  const to = (await sql(`SELECT p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'ops_alert' AND m.dedupe_key LIKE 'ops_alert:cleared.aging:%'`)).map((r) => r.email);
  assert.ok(to.includes(TECH) && to.includes(RC), to.join(", "));
  assert.ok(!to.includes("alex.moreno@example.org"));

  await setStatus(a.caseId, "sending");
  await setStatus(b.caseId, "closed");
  assert.equal(await aging("cleared.aging"), undefined, "sent or closed, the warning is over");
  await drain();
  const after2 = await sql(`SELECT status, suppressed_reason FROM outbound_messages
    WHERE kind = 'ops_alert' AND dedupe_key LIKE 'ops_alert:cleared.aging:%'`);
  assert.ok(after2.length && after2.every((m) => m.status === "suppressed" && m.suppressed_reason === "alert cleared"),
    JSON.stringify(after2));
});

test("the cleared threshold is the setting: 0 never warns, and raising it past a wait ends the warning", async () => {
  const c = await newCase({ email: "fictional.mid-c@wisc.edu" });
  await screenAndClear(c.caseId);
  await drain();
  await backdate("screened_at", c.caseId, 3);
  assert.ok(await aging("cleared.aging"), "3 days against the default 2 warns");
  await setSettingRaw("alerts.cleared_days", 5);
  assert.equal(await aging("cleared.aging"), undefined, "under a 5-day setting, a 3-day wait is not yet a warning");
  await setSettingRaw("alerts.cleared_days", 0);
  assert.equal(await aging("cleared.aging"), undefined, "0 never warns");
  await setSettingRaw("alerts.cleared_days", 2);
  assert.ok(await aging("cleared.aging"), "back at the default, it warns again");
  await setStatus(c.caseId, "closed");
  assert.equal(await aging("cleared.aging"), undefined);
});

test("delivery.aging: a SPILL parked in delivery_problem past the threshold warns; a fresh failure does not", async () => {
  const a = await newCase({ email: "fictional.mid-d@wisc.edu" });
  await screenAndClear(a.caseId);
  await drain();
  await setStatus(a.caseId, "delivery_problem");
  await sql(`INSERT INTO case_events (case_id, event, actor_kind) VALUES ($1, 'final_send_failed', 'system')`, [a.caseId]);
  assert.equal(await aging("delivery.aging"), undefined, "a failure that just happened is not yet a wait");

  await sql(`UPDATE case_events SET at = NOW() - make_interval(days => 2) WHERE case_id = $1 AND event = 'final_send_failed'`, [a.caseId]);
  const one = await aging("delivery.aging");
  assert.ok(one, "past the 1-day threshold, it warns");
  assert.deepEqual(one.vars, { n: 1, days: 1 }, "only the parked one counts, against the default threshold");
  assert.ok(one.since, "since is when the oldest entered delivery_problem");

  // A legacy-shaped record: in the state with no entry event, its last change times the wait.
  const b = await newCase({ email: "fictional.mid-e@wisc.edu" });
  await screenAndClear(b.caseId);
  await setStatus(b.caseId, "delivery_problem");
  await backdate("updated_at", b.caseId, 3);
  assert.deepEqual((await aging("delivery.aging")).vars, { n: 2, days: 1 }, "no entry event: the case's last change times it");

  // Re-entering the state restarts the wait: a bounce today is not an old park.
  await sql(`INSERT INTO case_events (case_id, event, actor_kind) VALUES ($1, 'final_bounced', 'system')`, [b.caseId]);
  assert.deepEqual((await aging("delivery.aging")).vars, { n: 1, days: 1 }, "the newest entry into the state is the clock");

  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "delivery.aging").key, "portal.alert.delivery.aging");
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  // The email goes to the same people as the other waits.
  const mailed = await alertEmails();
  assert.ok(mailed.sent >= 2, JSON.stringify(mailed));
  const to = (await sql(`SELECT p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'ops_alert' AND m.dedupe_key LIKE 'ops_alert:delivery.aging:%'`)).map((r) => r.email);
  assert.ok(to.includes(TECH) && to.includes(RC), to.join(", "));

  await setSettingRaw("alerts.delivery_days", 5);
  assert.equal(await aging("delivery.aging"), undefined, "under a 5-day setting, a 2-day park is not yet a warning");
  await setSettingRaw("alerts.delivery_days", 0);
  assert.equal(await aging("delivery.aging"), undefined, "0 never warns");
  await setSettingRaw("alerts.delivery_days", 1);
  assert.ok(await aging("delivery.aging"), "back at the default, it warns again");

  await setStatus(a.caseId, "closed");
  await setStatus(b.caseId, "cleared");
  assert.equal(await aging("delivery.aging"), undefined, "closed or back with supporters, the warning is over");
});

test("question.aging: a supporter's question unanswered past the threshold warns; answering or withdrawing clears it", async () => {
  const c = await newCase({ email: "fictional.mid-f@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = (await offer(c.caseId, 3)).filter((a) => a.email !== OTHER_RC);
  const ck = await sessionFor(asg[0].email);
  assert.equal((await api("supporter.accept", { id: asg[0].id }, { cookie: ck })).ok, true);
  const asked = await api("supporter.question.ask", { id: asg[0].id, question: "Fictional question for the aging test." }, { cookie: ck });
  assert.equal(asked.ok, true, JSON.stringify(asked));
  await drain();
  assert.equal(await aging("question.aging"), undefined, "a question just asked is not yet a wait");

  await sql(`UPDATE case_questions SET asked_at = NOW() - make_interval(days => 2) WHERE id = $1`, [asked.id]);
  const one = await aging("question.aging");
  assert.ok(one, "past the 1-day threshold, it warns");
  assert.deepEqual(one.vars, { n: 1, days: 1 }, "only the old question counts, against the default threshold");
  assert.ok(one.since, "since is when the oldest question was asked");

  const meRc = await api("me", {}, { cookie: rc });
  assert.equal(meRc.alerts.find((x) => x.kind === "question.aging").key, "portal.alert.question.aging");
  assert.deepEqual((await api("me", {}, { cookie: supporter })).alerts, [], "a Student Supporter isn't told");

  // The email goes to the same people as the other waits.
  const first = await alertEmails();
  assert.ok(first.sent >= 2, JSON.stringify(first));
  const to = (await sql(`SELECT p.email FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'ops_alert' AND m.dedupe_key LIKE 'ops_alert:question.aging:%'`)).map((r) => r.email);
  assert.ok(to.includes(TECH) && to.includes(RC), to.join(", "));

  await setSettingRaw("alerts.question_days", 0);
  assert.equal(await aging("question.aging"), undefined, "0 never warns");
  await setSettingRaw("alerts.question_days", 1);
  assert.ok(await aging("question.aging"), "back at the default, it warns again");

  // Answered, it stops counting.
  const ans = await api("coord.question.answer", { questionId: asked.id, answer: "Fictional answer for the aging test." }, { cookie: rc });
  assert.equal(ans.ok, true, JSON.stringify(ans));
  assert.equal(await aging("question.aging"), undefined, "answered, the warning is over");

  // Withdrawing clears it too, and a question on a flagged SPILL is not timed here — the
  // flagged.aging alert times that wait.
  const asked2 = await api("supporter.question.ask", { id: asg[0].id, question: "Fictional second question." }, { cookie: ck });
  assert.equal(asked2.ok, true, JSON.stringify(asked2));
  await sql(`UPDATE case_questions SET asked_at = NOW() - make_interval(days => 2) WHERE id = $1`, [asked2.id]);
  assert.ok(await aging("question.aging"), "the second old question warns");
  await setStatus(c.caseId, "flagged");
  assert.equal(await aging("question.aging"), undefined, "flagged: the flag's own alert times this wait");
  await setStatus(c.caseId, "cleared");
  assert.ok(await aging("question.aging"), "back with supporters, it warns again");
  assert.equal((await api("supporter.question.withdraw", { questionId: asked2.id }, { cookie: ck })).ok, true);
  assert.equal(await aging("question.aging"), undefined, "withdrawn, the warning is over");

  // A question asked while cleared stays timed after the package is approved: it is still
  // open, still answerable, and still the supporter's wait.
  const asked3 = await api("supporter.question.ask", { id: asg[0].id, question: "Fictional third question." }, { cookie: ck });
  assert.equal(asked3.ok, true, JSON.stringify(asked3));
  await sql(`UPDATE case_questions SET asked_at = NOW() - make_interval(days => 2) WHERE id = $1`, [asked3.id]);
  await setStatus(c.caseId, "package_approved");
  assert.ok(await aging("question.aging"), "approved and unanswered, it still warns");
  await sql(`UPDATE case_questions SET status = 'withdrawn', withdrawn_at = NOW() WHERE id = $1`, [asked3.id]);
  assert.equal(await aging("question.aging"), undefined);
});

test("a test SPILL never counts toward any of the three", async () => {
  const t = await newCase({ email: "fictional.mid-test@wisc.edu" });
  await screenAndClear(t.caseId);
  await drain();
  await sql(`UPDATE cases SET is_test = true WHERE id = $1`, [t.caseId]);
  await backdate("screened_at", t.caseId, 5);
  assert.equal(await aging("cleared.aging"), undefined, "a screened test SPILL is not a wait");

  await setStatus(t.caseId, "delivery_problem");
  await sql(`INSERT INTO case_events (case_id, event, at, actor_kind) VALUES ($1, 'final_bounced', NOW() - make_interval(days => 3), 'system')`, [t.caseId]);
  assert.equal(await aging("delivery.aging"), undefined, "a parked test SPILL is not a wait");

  await setStatus(t.caseId, "cleared");
  const asg = (await offer(t.caseId, 3)).filter((a) => a.email !== OTHER_RC);
  const ck = await sessionFor(asg[0].email);
  assert.equal((await api("supporter.accept", { id: asg[0].id }, { cookie: ck })).ok, true);
  const asked = await api("supporter.question.ask", { id: asg[0].id, question: "Fictional question on a test SPILL." }, { cookie: ck });
  assert.equal(asked.ok, true, JSON.stringify(asked));
  await sql(`UPDATE case_questions SET asked_at = NOW() - make_interval(days => 3) WHERE id = $1`, [asked.id]);
  assert.equal(await aging("question.aging"), undefined, "a question on a test SPILL is not a wait");
});
