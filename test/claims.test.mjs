/* Claim first (lib/domain/claims.mjs): a SPILL changes only for the person working on it, an open leadership
 * review only for its reviewer. Flagging never waits for a claim, taking over is allowed, and finished SPILLs
 * let go of their claim. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, claim, RC } from "./flow.mjs";

const OTHER_RC = "sam.okafor@example.org";
const LEAD_A = "priya.natarajan@example.org";
const LEAD_B = "avery.chen@example.org";

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

test("every action that changes a SPILL or a review is either claim-first or exempt on purpose", async () => {
  const { coordinatorActions, CASE_WORK, REVIEW_WORK, CLAIM_EXEMPT } = await import("../netlify/actions/coordinator.mjs");
  const writes = Object.entries(coordinatorActions)
    .filter(([n, a]) => /^(coord|lead)\./.test(n) && a.write !== false).map(([n]) => n);
  for (const n of writes) {
    assert.ok(CASE_WORK.includes(n) || REVIEW_WORK.includes(n) || CLAIM_EXEMPT.includes(n), `${n} must be claim-first or listed as exempt`);
  }
  for (const n of CASE_WORK) assert.equal(coordinatorActions[n].holds, "case", n);
  for (const n of REVIEW_WORK) assert.equal(coordinatorActions[n].holds, "review", n);
  assert.ok(CLAIM_EXEMPT.includes("coord.flag"), "a safety concern is never blocked");
});

test("nobody changes a SPILL until it is theirs; someone else's can be taken over, and then the first is refused", async () => {
  const rc = await sessionFor(RC);
  const other = await sessionFor(OTHER_RC);
  const c = await newCase({ email: "fictional.claims.one@wisc.edu" });
  let d = await caseDetail(c.caseId, rc);
  const before = await api("coord.screen", { caseId: c.caseId, version: d.case.version, urgency: "Non-Urgent" }, { cookie: rc });
  assert.equal(before.code, "claim.required");
  assert.equal(before.holder, null, "nobody has it yet");

  await claim(c.caseId, rc);
  d = await caseDetail(c.caseId, rc);
  const theirs = await api("coord.screen", { caseId: c.caseId, version: d.case.version, urgency: "Non-Urgent" }, { cookie: other });
  assert.equal(theirs.code, "claim.required");
  assert.equal(theirs.holder, "Jordan Rivera", "the refusal names who is working on it");
  assert.equal((await api("coord.identity", { caseId: c.caseId }, { cookie: other })).code, "claim.required", "not even the address");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM identity_reveals WHERE case_id = $1`, [c.caseId]))[0].n, 0);

  // Taking it over is one press; then it's the first coordinator who is refused.
  const took = await api("coord.claim", { caseId: c.caseId, version: d.case.version }, { cookie: other });
  assert.equal(took.ok, true, JSON.stringify(took));
  d = await caseDetail(c.caseId, other);
  assert.equal(d.case.coordinator.name, "Sam Okafor");
  assert.equal((await api("coord.screen", { caseId: c.caseId, version: d.case.version, urgency: "Non-Urgent" }, { cookie: rc })).code, "claim.required");
  const mine = await api("coord.screen", { caseId: c.caseId, version: d.case.version, urgency: "Non-Urgent" }, { cookie: other });
  assert.equal(mine.ok, true, JSON.stringify(mine));
});

test("flagging never waits for a claim, and a flagged SPILL is nobody's to work on", async () => {
  const rc = await sessionFor(RC);
  const other = await sessionFor(OTHER_RC);
  const c = await newCase({ email: "fictional.claims.flag@wisc.edu" });
  await screenAndClear(c.caseId);   // Jordan has it
  let d = await caseDetail(c.caseId, other);
  const f = await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional concern raised by someone not working on it" }, { cookie: other });
  assert.equal(f.ok, true, JSON.stringify(f));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "flagged");
  assert.equal(d.case.coordinator, null, "leadership has it now");
  assert.equal((await api("coord.claim", { caseId: c.caseId, version: d.case.version }, { cookie: rc })).code, "case.wrong_state");
});

test("a junked SPILL lets go of its claim and can't be claimed until it is back in screening", async () => {
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.claims.junk@wisc.edu" });
  const v = await claim(c.caseId, rc);
  assert.equal((await api("coord.junk", { caseId: c.caseId, version: v, reason: "spam" }, { cookie: rc })).ok, true);
  let d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.coordinator, null);
  assert.equal((await api("coord.claim", { caseId: c.caseId, version: d.case.version }, { cookie: rc })).code, "case.wrong_state");
  assert.equal((await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "spam" }, { cookie: rc })).code, "case.wrong_state",
    "a junked SPILL says it is junked, not that someone should claim it");
  assert.equal((await api("coord.unjunk", { caseId: c.caseId, version: d.case.version }, { cookie: rc })).ok, true, "restoring needs no claim");
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "awaiting_screening");
  assert.equal((await api("coord.claim", { caseId: c.caseId, version: d.case.version }, { cookie: rc })).ok, true);
});

test("a leadership review's steps are recorded only by its reviewer; taking it over moves that", async () => {
  const rc = await sessionFor(RC);
  const a = await sessionFor(LEAD_A);
  const b = await sessionFor(LEAD_B);
  const c = await newCase({ email: "fictional.claims.lead@wisc.edu" });
  await screenAndClear(c.caseId);
  let d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional concern for the claims test" }, { cookie: rc })).ok, true);
  let r = (await api("lead.case", { caseId: c.caseId }, { cookie: a })).review;
  const consult = (cookie, version) => api("lead.consult", { caseId: c.caseId, version, status: "in_progress", contact: "Fictional advisor" }, { cookie });
  const unassigned = await consult(a, r.version);
  assert.equal(unassigned.code, "claim.review_required");
  assert.equal((await api("lead.reveal", { caseId: c.caseId }, { cookie: a })).code, "claim.review_required", "no address before the review is yours");
  assert.equal((await api("lead.assign", { caseId: c.caseId, version: r.version }, { cookie: a })).ok, true);
  r = (await api("lead.case", { caseId: c.caseId }, { cookie: a })).review;
  assert.equal((await consult(b, r.version)).code, "claim.review_required");
  assert.equal((await consult(a, r.version)).ok, true);
  r = (await api("lead.case", { caseId: c.caseId }, { cookie: b })).review;
  assert.equal((await api("lead.assign", { caseId: c.caseId, version: r.version }, { cookie: b })).ok, true, "taking it over");
  r = (await api("lead.case", { caseId: c.caseId }, { cookie: b })).review;
  assert.equal((await consult(a, r.version)).code, "claim.review_required");
  assert.equal((await consult(b, r.version)).ok, true);
});

test("each morning, whoever is working on something that waits for them gets one email listing it by reference", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { claimReminders } = await import("../netlify/lib/domain/claim-reminders.mjs");
  const { hooks } = await import("../netlify/lib/mail/queue.mjs");
  // Five days on, so every deadline the other fixtures were given when they were made (a day or two at most) has passed
  // by both runs below: run on today's date, one could fall between 16:00 and 17:00 UTC and make "once a day" fail
  // only when the suite runs in the small hours (it did, at 04:31 UTC on 17 October 2026).
  const at = (h) => { const d = new Date(Date.now() + 5 * 86400000); d.setUTCHours(h, 0, 0, 0); return d; };
  const rc = await sessionFor(RC);
  const c = await newCase({ email: "fictional.claims.remind@wisc.edu",
    message: "Fictional reminder SPILL: this sentence must never appear in a staff email about what someone is working on." });
  await claim(c.caseId, rc);
  // Nothing has happened on it for a day.
  const old = new Date(at(16).getTime() - 24 * 3600000);
  await sql(`UPDATE cases SET received_at = $2 WHERE id = $1`, [c.caseId, old]);
  await sql(`UPDATE case_events SET at = $2 WHERE case_id = $1`, [c.caseId, old]);

  assert.deepEqual(await tx((t) => claimReminders(t, at(12))), { skipped: "before 9" }, "7 a.m. in Madison: not yet");
  // The hour is a setting (mail.morning_hour, Settings › Workflow): at 10, 9 a.m. is still too early. Back to 9 for the rest.
  await setSettingRaw("mail.morning_hour", 10);
  assert.deepEqual(await tx((t) => claimReminders(t, at(14))), { skipped: "before 10" }, "9 a.m. in Madison, the hour set to 10");
  await setSettingRaw("mail.morning_hour", 9);
  assert.ok((await tx((t) => claimReminders(t, at(16)))).sent >= 1);
  const jordan = String(await personId(RC));
  const sent = await sql(`SELECT * FROM outbound_messages WHERE kind = 'claim_reminder' AND recipient_ref = $1`, [jordan]);
  assert.equal(sent.length, 1);
  const { vars, data } = sent[0].render_spec;
  assert.match(vars.claimed_list, new RegExp(`\\*\\*${c.spillId}\\*\\*: New SPILL to Screen`), "by reference, in Today's words");
  assert.ok(data.keys.includes(`case:${c.caseId}`));
  assert.equal(JSON.stringify(sent[0]).includes("must never appear"), false, "never the SPILL's text");
  assert.equal(JSON.stringify(sent[0]).includes("fictional.claims.remind"), false, "never the SPILLer's address");
  assert.equal((await tx((t) => claimReminders(t, at(17)))).sent, 0, "once a day");

  // Someone who isn't holding anything gets nothing; once Jordan lets this one go, a waiting copy stands down.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'claim_reminder' AND recipient_ref = $1`,
    [String(await personId(LEAD_A))]))[0].n, 0);
  const d = await caseDetail(c.caseId, rc);
  assert.equal((await api("coord.claim", { caseId: c.caseId, version: d.case.version, personId: null }, { cookie: rc })).ok, true);
  const verdict = await tx((t) => hooks.preSend.claim_reminder(t, { recipient_ref: jordan, render_spec: { data: { keys: [`case:${c.caseId}`] } } }));
  assert.ok(verdict && verdict.suppress, JSON.stringify(verdict));
});

test("someone the intranet takes out of SPILL lets go of every SPILL, review and Today task they were working on", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const remove = async (email) => {
    const p = (await sql(`SELECT * FROM people WHERE email = $1`, [email]))[0];
    // As a start-of-year upload's "None" arrives by the feed: still an intranet account, no SPILL roles, removed.
    return tx((t) => applyIntranetPerson(t, { sub: p.intranet_subject, email: p.email, name: p.name, spillRoles: [], active: true, removedFromSpill: true }));
  };
  const rc = await sessionFor(RC);
  const b = await sessionFor(LEAD_B);
  const sam = await personId(OTHER_RC);

  const one = await newCase({ email: "fictional.claims.gone@wisc.edu" });
  await claim(one.caseId, await sessionFor(OTHER_RC));
  await sql(`INSERT INTO work_claims (task_key, kind, person_id) VALUES ('fictional:claims:task', 'applications', $1)`, [sam]);
  const two = await newCase({ email: "fictional.claims.gone.lead@wisc.edu" });
  await screenAndClear(two.caseId);
  let d = await caseDetail(two.caseId, rc);
  assert.equal((await api("coord.flag", { caseId: two.caseId, version: d.case.version, reason: "Fictional concern for the removal test" }, { cookie: rc })).ok, true);
  const a = await sessionFor(LEAD_A);
  let r = (await api("lead.case", { caseId: two.caseId }, { cookie: a })).review;
  assert.equal((await api("lead.assign", { caseId: two.caseId, version: r.version }, { cookie: a })).ok, true);

  assert.equal((await api("lead.case", { caseId: two.caseId }, { cookie: b })).review.assigned_reviewer, String(await personId(LEAD_A)));
  assert.equal((await remove(OTHER_RC)).deactivated, true);
  assert.equal((await remove(LEAD_A)).deactivated, true);

  d = await caseDetail(one.caseId, rc);
  assert.equal(d.case.coordinator, null, "nobody is working on it now");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'coordinator_access_ended'`, [one.caseId]))[0].n, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM work_claims WHERE person_id = $1`, [sam]))[0].n, 0, "their Today task is free again");
  assert.equal((await api("coord.claim", { caseId: one.caseId, version: d.case.version }, { cookie: rc })).ok, true, "anyone may take it, no take-over needed");

  r = (await api("lead.case", { caseId: two.caseId }, { cookie: b })).review;
  assert.equal(r.assigned_reviewer, null, "the review has no reviewer");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'leadership_reviewer_access_ended'`, [two.caseId]))[0].n, 1);
  assert.equal((await api("lead.assign", { caseId: two.caseId, version: r.version }, { cookie: b })).ok, true);
});
