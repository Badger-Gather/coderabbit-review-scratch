/* The de-identified escalation log (gap G13): one row per flagged SPILL carrying dates, urgency,
 * topic, statuses and timing — and nothing else. This test plants a marker in every free-text and
 * identity field a flagged case accumulates (the SPILL text, the screened text, the flag reason, the
 * consultation contact and outcome, the SoC note, the disposition and its note, the submitter's
 * address, and the names of everyone who touched the case) and proves none of them reaches the log,
 * while the structured record does. The row's key set is asserted exactly, so a future field cannot
 * be added to the payload without this test objecting. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, drain, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, claim, caseDetail, offer, RC } from "./flow.mjs";

const LEAD = "priya.natarajan@example.org";
const MARK = {
  body: "ZQX-body-secret-7311",
  screened: "ZQX-screened-secret-7312",
  reason: "ZQX-reason-secret-7313",
  contact: "ZQX-contact-secret-7314",
  outcome: "ZQX-outcome-secret-7315",
  socNote: "ZQX-socnote-secret-7316",
  disposition: "ZQX-disposition-secret-7317",
  dispNote: "ZQX-dispnote-secret-7318",
  email: "zqx.submitter@wisc.edu",
};

let db; const S = {};
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "paused");
  S.c1 = await newCase({ email: MARK.email, message: `Fictional SPILL. ${MARK.body} — I feel unsafe and far from home.` });
  // Screen by hand so the screened text can carry its own marker (screenAndClear reuses the original).
  const rc = await sessionFor(RC);
  await claim(S.c1.caseId, rc);
  const d = await caseDetail(S.c1.caseId, rc);
  const s = await api("coord.screen", { caseId: S.c1.caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: `Screened version. ${MARK.screened}`, reviewed: true }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const c = await api("coord.clear", { caseId: S.c1.caseId, version: s.version }, { cookie: rc });
  assert.equal(c.ok, true, JSON.stringify(c));
  await setSettingRaw("mail.mode", "live");
  S.asg = await offer(S.c1.caseId, 3);
  await drain();
  const fresh = await caseDetail(S.c1.caseId, rc);
  const f = await api("coord.flag", { caseId: S.c1.caseId, version: fresh.case.version, reason: `Fictional flag reason. ${MARK.reason}`, urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
});
after(async () => { await db.close(); await closeAdmin(); });

const reviewVersion = async (caseId, cookie) => (await api("lead.case", { caseId }, { cookie })).review.version;

test("the log carries the structured record of a closed review, with exactly the allowed fields", async () => {
  const pr = await sessionFor(LEAD);
  assert.equal((await api("lead.assign", { caseId: S.c1.caseId, version: await reviewVersion(S.c1.caseId, pr) }, { cookie: pr })).ok, true);
  assert.equal((await api("lead.consult", { caseId: S.c1.caseId, version: await reviewVersion(S.c1.caseId, pr), status: "completed", contact: MARK.contact, outcome: MARK.outcome }, { cookie: pr })).ok, true);
  assert.equal((await api("lead.soc", { caseId: S.c1.caseId, version: await reviewVersion(S.c1.caseId, pr), status: "submitted_confirmed", note: MARK.socNote }, { cookie: pr })).ok, true);
  assert.equal((await api("lead.close", { caseId: S.c1.caseId, version: await reviewVersion(S.c1.caseId, pr), disposition: MARK.disposition, note: MARK.dispNote }, { cookie: pr })).ok, true);

  const log = await api("lead.log", {}, { cookie: pr });
  assert.equal(log.ok, true, JSON.stringify(log));
  assert.equal(log.entries.length, 1);
  const e = log.entries[0];
  assert.deepEqual(Object.keys(e).sort(), ["closedDay", "consultDay", "consultStatus", "dispositionRecorded", "flaggedDay", "isTest", "receivedDay", "socStatus", "timeToCloseMinutes", "timeToFlagMinutes", "topicKey", "urgency"]);
  assert.equal(e.urgency, "Urgent");
  assert.equal(e.topicKey, "adjusting-to-college", "the topic travels as its key, never its staff-written label");
  assert.equal(e.consultStatus, "completed");
  assert.ok(e.consultDay, "the consultation day is part of the record");
  assert.equal(e.socStatus, "submitted_confirmed");
  for (const d of [e.receivedDay, e.flaggedDay, e.closedDay]) assert.match(d, /^\d{4}-\d{2}-\d{2}$/, "days only — an exact time would join a row back to a case");
  assert.ok(Number.isInteger(e.timeToFlagMinutes) && e.timeToFlagMinutes >= 0, "the flag span is computed on the server");
  assert.ok(Number.isInteger(e.timeToCloseMinutes) && e.timeToCloseMinutes >= 0, "the close span is computed on the server");
  assert.equal(e.isTest, false);
  assert.equal(e.dispositionRecorded, true, "the fact of a disposition is recorded, never its words");
  S.entries = log.entries;
});

test("no planted text, address, name, or case reference reaches the log", async () => {
  const text = JSON.stringify(S.entries);
  for (const [k, v] of Object.entries(MARK)) assert.equal(text.includes(v), false, `marker ${k} leaked into the log`);
  assert.equal(text.includes(S.c1.spillId), false, "no SPILL id in the log");
  assert.equal(text.includes(S.c1.caseId), false, "no case id in the log");
  const people = await sql(`SELECT name FROM people WHERE email IN ($1, $2) OR id = ANY($3)`, [LEAD, RC, S.asg.map((a) => a.person_id)]);
  assert.ok(people.length >= 3, "the flagger, the reviewer, and the offered supporters are all named here");
  for (const p of people) assert.equal(text.includes(p.name), false, `a person's name leaked into the log: ${p.name}`);
});

test("an open review logs as open, and a supporter cannot read the log", async () => {
  const c2 = await newCase({ email: "fictional.second@wisc.edu" });
  await screenAndClear(c2.caseId);
  const rc = await sessionFor(RC);
  const d = await caseDetail(c2.caseId, rc);
  const f = await api("coord.flag", { caseId: c2.caseId, version: d.case.version, reason: "Fictional second flag.", urgency: "Uncertain" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));

  const pr = await sessionFor(LEAD);
  const log = await api("lead.log", {}, { cookie: pr });
  assert.equal(log.entries.length, 2);
  const open = log.entries.find((e) => e.closedDay === null);
  assert.ok(open, "the open review is in the log");
  assert.equal(open.dispositionRecorded, false);
  assert.equal(open.urgency, "Uncertain");
  assert.equal(open.timeToCloseMinutes, null, "an open review has no close span");

  const sup = await sessionFor(S.asg[0].email);
  const denied = await api("lead.log", {}, { cookie: sup });
  assert.equal(denied.ok, false, "a supporter holds no leadership.read");
  assert.equal(denied.code, "perm.denied");
  const rcDenied = await api("lead.log", {}, { cookie: rc });
  assert.equal(rcDenied.ok, false, "a Response Coordinator holds no leadership.read either");
  assert.equal(rcDenied.code, "perm.denied");
});

test("a marker planted in a topic label never reaches the log", async () => {
  const rc = await sessionFor(RC);
  const added = await api("coord.topic.add", { label: "ZQX topic secret 7319" }, { cookie: rc });
  assert.equal(added.ok, true, JSON.stringify(added));
  assert.equal(added.key, "zqx-topic-secret-7319");
  const c3 = await newCase({ email: "fictional.third@wisc.edu" });
  await screenAndClear(c3.caseId, { primary: added.key });
  const d = await caseDetail(c3.caseId, rc);
  const f = await api("coord.flag", { caseId: c3.caseId, version: d.case.version, reason: "Fictional third flag.", urgency: "Non-Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));

  const pr = await sessionFor(LEAD);
  const log = await api("lead.log", {}, { cookie: pr });
  assert.equal(log.entries.length, 3);
  const row = log.entries.find((e) => e.topicKey === "zqx-topic-secret-7319");
  assert.ok(row, "the case is in the log under its topic key");
  assert.equal(JSON.stringify(log.entries).includes("ZQX topic secret 7319"), false, "the staff-written label itself stays out of the log");
});
