/* Supporter check-ins after sensitive SPILLs: when a SPILL on a sensitive topic closes
 * — by the final send, by a manual close, or by a leadership review closing it — the
 * Coordinator who held it is prompted, on Today and on the SPILL's page, to check in
 * with each Supporter who accepted it. Recording stores who and when, and only once.
 * The prompt never holds the SPILL: every close here completes with prompts waiting. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, offer, acceptAndRespond, approveAllPending, composeApprove, caseDetail, RC } from "./flow.mjs";

const PRIYA = "priya.natarajan@example.org";
let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  // The procedure's sensitive topics are not fixture topics; topics are rows a
  // Coordinator maintains, so the test adds them the same way, in the table.
  await sql(`INSERT INTO topics (key, label) VALUES ('suicide','Suicide'), ('self-harm','Self-Harm'), ('violence','Violence'), ('abuse','Abuse'), ('sexual-assault','Sexual Assault') ON CONFLICT (key) DO NOTHING`);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // lifted so the offers this file makes can go out.
  await setSettingRaw("matching.max_assignments_per_month", 0);
  await setSettingRaw("matching.max_sensitive_per_month", 0);
});
after(async () => { await db.close(); await closeAdmin(); });

const checkinsOf = async (caseId) => await sql(
  `SELECT k.*, p.email AS supporter_email FROM case_checkins k JOIN people p ON p.id = k.supporter_id WHERE k.case_id = $1 ORDER BY k.created_at`, [caseId]);
const personId = async (email) => (await sql(`SELECT id FROM people WHERE email = $1`, [email]))[0].id;

/* A cleared SPILL with offers out; returns the case and its assignment rows. */
async function readyCase(email, topics) {
  const c = await newCase({ email });
  await screenAndClear(c.caseId, topics);
  const asg = await offer(c.caseId, 5);
  assert.ok(asg.length >= 3, "enough offers out to tell accepters from the rest");
  return { c, asg };
}

async function sendCase(c) {
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  const sent = await api("coord.package.send", { packageId: c.packageId, version: d.case.version }, { cookie: rc });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  await drain();
}

test("closing on send: one prompt per Supporter who accepted, held by the Coordinator who had the SPILL", async () => {
  const { c, asg } = await readyCase("fictional.checkin.send@wisc.edu", { primary: "adjusting-to-college", secondary: "suicide" });
  await acceptAndRespond(asg[0]);
  await acceptAndRespond(asg[1]);
  // A third Supporter accepted and is still writing when the SPILL closes: they handled it too.
  const ck3 = await sessionFor(asg[2].email);
  assert.equal((await api("supporter.accept", { id: asg[2].id }, { cookie: ck3 })).ok, true);
  await approveAllPending(c.caseId);
  c.packageId = await composeApprove(c.caseId);
  await sendCase(c);
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "closed", "the close completed with the prompts waiting — the prompt never holds the SPILL");
  const rows = await checkinsOf(c.caseId);
  assert.equal(rows.length, 3, "one prompt per Supporter who accepted; the two who never answered get none");
  assert.deepEqual(rows.map((r) => r.supporter_email).sort(), [asg[0].email, asg[1].email, asg[2].email].sort());
  const me = await personId(RC);
  for (const r of rows) {
    assert.equal(r.coordinator_id, me, "held by the Coordinator who had the SPILL");
    assert.equal(r.done_at, null);
    assert.equal(r.done_by, null);
  }
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.equal(d.checkins.length, 3, "the SPILL's page carries the prompts");
  assert.ok(d.checkins.every((k) => !k.doneAt && k.supporter));
  const t = await api("work.today", {}, { cookie: rc });
  const items = t.items.filter((x) => x.kind === "case.checkin" && x.href === `#/cases/${c.caseId}`);
  assert.equal(items.length, 3, "Today carries one item per Supporter");
  assert.ok(items.every((x) => x.state === "action" && x.vars.name && x.ref === c.spillId));
  S.first = rows[0];
});

test("recording a check-in stores who and when, only once; a Supporter cannot record one", async () => {
  const rc = await sessionFor(RC);
  const r = await api("coord.checkin.record", { checkinId: S.first.id }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = (await sql(`SELECT done_at, done_by FROM case_checkins WHERE id = $1`, [S.first.id]))[0];
  assert.ok(row.done_at, "when is recorded");
  assert.equal(row.done_by, await personId(RC), "who is recorded — and nothing else is stored");
  const ev = await sql(`SELECT event FROM case_events WHERE case_id = $1 AND event = 'supporter_checkin_recorded'`, [S.first.case_id]);
  assert.equal(ev.length, 1, "the recording is in the SPILL's history");
  assert.equal((await api("coord.checkin.record", { checkinId: S.first.id }, { cookie: rc })).code, "checkin.already_recorded");
  const open = (await checkinsOf(S.first.case_id)).find((k) => !k.done_at);
  const sup = await sessionFor(open.supporter_email);
  assert.equal((await api("coord.checkin.record", { checkinId: open.id }, { cookie: sup })).code, "perm.denied");
  const t = await api("work.today", {}, { cookie: rc });
  assert.equal(t.items.filter((x) => x.key === `checkin:${S.first.id}`).length, 0, "a recorded prompt leaves Today");
});

test("a SPILL on other topics closes with no prompts", async () => {
  const { c, asg } = await readyCase("fictional.checkin.plain@wisc.edu", {});
  await acceptAndRespond(asg[0]);
  await approveAllPending(c.caseId);
  c.packageId = await composeApprove(c.caseId);
  await sendCase(c);
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "closed");
  assert.equal((await checkinsOf(c.caseId)).length, 0);
});

test("under the manual completion rule the prompt waits for the close, then fires", async () => {
  await setSettingRaw("completion.rule", "manual");
  try {
    const { c, asg } = await readyCase("fictional.checkin.manual@wisc.edu", { primary: "adjusting-to-college", secondary: "abuse" });
    await acceptAndRespond(asg[0]);
    await approveAllPending(c.caseId);
    c.packageId = await composeApprove(c.caseId);
    await sendCase(c);
    assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "sent");
    assert.equal((await checkinsOf(c.caseId)).length, 0, "sent is not closed — no prompt yet");
    const rc = await sessionFor(RC);
    const d = await caseDetail(c.caseId, rc);
    assert.equal((await api("coord.close", { caseId: c.caseId, version: d.case.version }, { cookie: rc })).ok, true);
    const rows = await checkinsOf(c.caseId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].supporter_email, asg[0].email);
    assert.equal(rows[0].coordinator_id, await personId(RC));
  } finally { await setSettingRaw("completion.rule", "on_provider_acceptance"); }
});

test("a leadership review closing a sensitive SPILL prompts for the Supporters who accepted before the flag", async () => {
  const c = await newCase({ email: "fictional.checkin.flagged@wisc.edu" });
  await screenAndClear(c.caseId, { primary: "adjusting-to-college", secondary: "suicide" });
  const asg = await offer(c.caseId, 5);
  const ck = await sessionFor(asg[0].email);
  assert.equal((await api("supporter.accept", { id: asg[0].id }, { cookie: ck })).ok, true);
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  const f = await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  assert.equal((await checkinsOf(c.caseId)).length, 0, "flagging is not closing — no prompt yet");
  const pr = await sessionFor(PRIYA);
  let ld = await api("lead.case", { caseId: c.caseId }, { cookie: pr });
  assert.equal((await api("lead.assign", { caseId: c.caseId, version: ld.review.version }, { cookie: pr })).ok, true);
  ld = await api("lead.case", { caseId: c.caseId }, { cookie: pr });
  assert.equal((await api("lead.consult", { caseId: c.caseId, version: ld.review.version, status: "completed", contact: "Fictional advisor", outcome: "Fictional outcome" }, { cookie: pr })).ok, true);
  ld = await api("lead.case", { caseId: c.caseId }, { cookie: pr });
  assert.equal((await api("lead.close", { caseId: c.caseId, version: ld.review.version, disposition: "Consulted; no further action (fictional)" }, { cookie: pr })).ok, true);
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "closed_flagged");
  const rows = await checkinsOf(c.caseId);
  assert.equal(rows.length, 1, "only the Supporter who accepted — the held offers were never answered");
  assert.equal(rows[0].supporter_email, asg[0].email);
  assert.equal(rows[0].coordinator_id, await personId(PRIYA), "held by the reviewer the SPILL was assigned to");
  ld = await api("lead.case", { caseId: c.caseId }, { cookie: pr });
  assert.equal(ld.checkins.length, 1, "the review page carries the prompt");
  assert.equal((await api("coord.checkin.record", { checkinId: rows[0].id }, { cookie: pr })).ok, true, "the reviewer can record it");
  const t = await api("work.today", {}, { cookie: pr });
  assert.equal(t.items.filter((x) => x.kind === "case.checkin" && x.href === `#/leadership/${c.caseId}`).length, 0);
});

test("the sensitive list is the setting: a topic leadership stores there prompts, the seeded five no longer do", async () => {
  await setSettingRaw("cases.sensitive_topics", ["loneliness-and-isolation"]);
  try {
    const { c, asg } = await readyCase("fictional.checkin.setting@wisc.edu", {});
    await acceptAndRespond(asg[0]);
    await approveAllPending(c.caseId);
    c.packageId = await composeApprove(c.caseId);
    await sendCase(c);
    const rows = await checkinsOf(c.caseId);
    assert.equal(rows.length, 1, "loneliness-and-isolation is on the stored list, so it prompts");
    assert.equal(rows[0].supporter_email, asg[0].email);
  } finally { await sql(`DELETE FROM settings WHERE key = 'cases.sensitive_topics'`); }
});

test("a close is never undone by the prompt: with the check-ins table missing, a sensitive SPILL still closes", async () => {
  // A publish can land before its migrations run (the changelog's own warning). The
  // prompt is advisory: losing it must not roll back the close — or, on the send path,
  // un-mark a final email that already went out and have it sent twice. Runs last:
  // it drops the table and does not put it back.
  await sql(`DROP TABLE case_checkins`);
  const { c, asg } = await readyCase("fictional.checkin.schema@wisc.edu", { primary: "adjusting-to-college", secondary: "suicide" });
  await acceptAndRespond(asg[0]);
  await approveAllPending(c.caseId);
  c.packageId = await composeApprove(c.caseId);
  await sendCase(c);
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [c.caseId]))[0].status, "closed", "the close stands with the prompts unraised");
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  assert.deepEqual(d.checkins, [], "the SPILL's page loads, with no prompts to show");
  const t = await api("work.today", {}, { cookie: rc });
  assert.equal(t.ok, true, "Today loads too");
});
