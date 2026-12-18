/* WF-4 — deadline enforcement. The deadline policy's windows bind: an offer unanswered at its
 * decision deadline expires (the slot reopens as a Replacement, and the expiry is never a
 * decline), an accept after the deadline is refused as expired rather than starting the clock
 * late, an accepted assignment with no response at its response deadline expires the same way,
 * and nothing expires at or before its deadline. A revision keeps the original deadline by
 * decision, so a revision resubmission after it is still filed — and is the one response that
 * can still honestly be recorded late. Practice attempts expire by the same rule. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, sessionFor, drain, service, SERVICE, setSettingRaw, personId, cookieValue } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, offer, acceptAndRespond, RC } from "./flow.mjs";

const MASTER_ACCOUNT = "fictional.deadline.master@example.org";
const MASTER_START = "fictional-start-deadline";

let db;
before(async () => {
  process.env.SPILL_MASTER_ADMINS = MASTER_ACCOUNT;
  db = await freshDatabase(); await loadApp(); await seed();
  // The master account is seeded the current way (helpers › seedMasterAccount): the starting
  // password this file once set by env was retired by the master-codes change.
  await seedMasterAccount(MASTER_ACCOUNT, MASTER_START);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  // A practice send names a reviewer who can review practice; since 24 November 2026 that is the
  // Admin tier alone, so Jordan Rivera holds SPILL Admin standing (the confirmed label) in this file.
  const jordanId = await personId("jordan.rivera@example.org");
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [jordanId]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [jordanId]);
});
after(async () => { await db.close(); await closeAdmin(); });

async function runExpiry(now) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { expireDeadlines } = await import("../netlify/lib/domain/worker.mjs");
  return tx((t) => expireDeadlines(t, now));
}
const row = async (id) => (await sql(`SELECT * FROM assignments WHERE id = $1`, [id]))[0];
const events = async (caseId) => (await sql(`SELECT event FROM case_events WHERE case_id = $1 ORDER BY id`, [caseId])).map((r) => r.event);

test("an offer expires at its decision deadline: slot freed as a Replacement, never a decline", async () => {
  const c = await newCase({ email: "fictional.expire-offer@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal(a.status, "offered");
  const due = new Date(a.decision_due_at);

  // Nothing expires early — not an hour before, and not at the deadline itself.
  assert.equal(await runExpiry(new Date(due.getTime() - 3600e3)), 0);
  assert.equal(await runExpiry(due), 0);
  assert.equal((await row(a.id)).status, "offered");

  // Past the deadline, the job expires it.
  assert.ok((await runExpiry(new Date(due.getTime() + 60e3))) >= 1);
  const after1 = await row(a.id);
  assert.equal(after1.status, "expired");
  assert.ok(after1.closed_at, "closed when it expired");
  assert.equal(after1.declined_at, null, "an expiry is not a decline");
  assert.ok((await events(c.caseId)).includes("offer_expired"), "the case history shows the expiry");

  // The coordinator sees it as expired, and the slot is open again — as a Replacement,
  // because the previous holder did not decline.
  const d = await caseDetail(c.caseId);
  assert.equal(d.assignments.find((x) => x.id === a.id).status, "expired");
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: await sessionFor(RC) });
  const slot = rec.openSlots.find((s) => s.slot === a.slot);
  assert.ok(slot, "the slot reopened");
  assert.equal(slot.type, "Replacement");

  // An accept now is refused as expired.
  const late = await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) });
  assert.equal(late.ok, false);
  assert.equal(late.code, "assignment.expired");
});

test("an accept after the deadline is refused as expired even before the job runs — no late clock starts", async () => {
  const c = await newCase({ email: "fictional.expire-inline@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  await sql(`UPDATE assignments SET decision_due_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [a.id]);
  const r = await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) });
  assert.equal(r.ok, false);
  assert.equal(r.code, "assignment.expired");
  const after1 = await row(a.id);
  assert.equal(after1.status, "offered", "the refusal itself changes nothing — the worker closes the offer");
  assert.equal(after1.accepted_at, null);
  assert.equal(after1.response_due_at, null, "no fresh response clock was started");
  assert.ok(!(await events(c.caseId)).includes("offer_accepted"), "no acceptance was recorded");
  await runExpiry(new Date());
  assert.equal((await row(a.id)).status, "expired", "the worker's next run expired it");
});

test("a response window expiring closes the assignment and frees the slot; a late first response is refused", async () => {
  const c = await newCase({ email: "fictional.expire-response@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal((await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) })).ok, true);
  await drain();
  const accepted = await row(a.id);
  assert.equal(accepted.status, "accepted");
  const due = new Date(accepted.response_due_at);

  await runExpiry(due);
  assert.equal((await row(a.id)).status, "accepted", "not expired at the deadline itself");
  await runExpiry(new Date(due.getTime() + 60e3));
  assert.equal((await row(a.id)).status, "expired");
  assert.ok((await events(c.caseId)).includes("response_expired"));
  // Since G10 (owner ruling, 2 December 2026) the freed slot does not sit open: it is pre-filled
  // with the next ranked candidate as a Replacement proposal, exactly as a decline pre-fills it,
  // so recommend no longer lists the slot as open.
  const rec = await api("coord.recommend", { caseId: c.caseId }, { cookie: await sessionFor(RC) });
  assert.equal(rec.openSlots.find((s) => s.slot === a.slot), undefined, "the slot is filled by the pre-fill, not open");
  const d2 = await caseDetail(c.caseId);
  const successor = d2.assignments.find((x) => x.replacesId === a.id || x.replaces_id === a.id);
  assert.ok(successor, "the freed slot was pre-filled at the expiry");
  assert.equal(successor.status, "proposed");
  assert.equal(successor.type, "Replacement", "the pre-fill is a Replacement for the expired holder");

  const lateSubmit = await api("supporter.submit", { id: a.id, body: "A response that arrives after the window closed." }, { cookie: await sessionFor(a.email) });
  assert.equal(lateSubmit.ok, false, "no response is filed against an expired assignment");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [a.id]))[0].n, 0);
});

test("a first response submitted after its deadline is refused as expired, even before the job runs", async () => {
  const c = await newCase({ email: "fictional.expire-submit@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  assert.equal((await api("supporter.accept", { id: a.id }, { cookie: await sessionFor(a.email) })).ok, true);
  await sql(`UPDATE assignments SET response_due_at = NOW() - INTERVAL '1 minute' WHERE id = $1`, [a.id]);
  const r = await api("supporter.submit", { id: a.id, body: "Written after the deadline had passed." }, { cookie: await sessionFor(a.email) });
  assert.equal(r.ok, false);
  assert.equal(r.code, "assignment.response_expired");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [a.id]))[0].n, 0, "the late response was not filed");
  await runExpiry(new Date());
  assert.equal((await row(a.id)).status, "expired", "the worker's next run expired it");
});

test("a revision resubmission after the original deadline is still filed, and recorded late", async () => {
  const c = await newCase({ email: "fictional.expire-revision@wisc.edu" });
  await screenAndClear(c.caseId);
  const [a] = await offer(c.caseId, 1);
  await acceptAndRespond(a, "A first response, in on time.");
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  const rv = await api("coord.review.revise", { responseId: d.responses[0].id, feedback: "Please add one gentle next step." }, { cookie: rc });
  assert.equal(rv.ok, true, JSON.stringify(rv));
  assert.equal((await row(a.id)).status, "revision_requested");

  // The original response deadline passes. A revision keeps that deadline by decision, so the
  // job does not expire the assignment — and the resubmission is filed, marked late.
  await sql(`UPDATE assignments SET response_due_at = NOW() - INTERVAL '1 hour' WHERE id = $1`, [a.id]);
  await runExpiry(new Date());
  assert.equal((await row(a.id)).status, "revision_requested", "a revision is not expired at the original deadline");
  const s = await api("supporter.submit", { id: a.id, body: "The revised response, after the original deadline." }, { cookie: await sessionFor(a.email) });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal(s.late, true, "the one honest late left: a revision past the deadline it kept");
});

async function masterCookie() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: MASTER_ACCOUNT, password: MASTER_START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

test("a practice offer expires at its decision deadline and the trainee is ready again", async () => {
  const o = await service("practice.options", {}, SERVICE.sync);
  assert.equal(o.ok, true);
  const harper = await personId("harper.quinn@example.org");
  const jordan = await personId("jordan.rivera@example.org");
  // Practice SPILL is Admin-only (24 November 2026): the send is a master admin's now.
  const send = await api("practice.send", { commandId: "wf4-practice-0001", personRefs: [harper], scenarioVersionId: o.scenarios[0].versionId, reviewerRef: jordan, policyVersionId: o.currentPolicyVersionId }, { cookie: await masterCookie() });
  assert.equal(send.status, "executed", JSON.stringify(send));
  await drain();
  const attempt = (await sql(`SELECT * FROM practice_attempts WHERE person_id = $1`, [harper]))[0];
  assert.equal(attempt.status, "offered");
  const due = new Date(attempt.decision_due_at);
  await runExpiry(due);
  assert.equal((await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [attempt.id]))[0].status, "offered", "not expired at the deadline itself");
  await runExpiry(new Date(due.getTime() + 60e3));
  assert.equal((await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [attempt.id]))[0].status, "expired");

  // The portal refuses Harper outright now (Practice is Admin-only), so the deadline rule itself is
  // checked where it lives, in the domain: an accept of an expired attempt is refused as expired.
  const { loadPrincipal } = await import("../netlify/lib/people.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const practice = await import("../netlify/lib/domain/practice.mjs");
  const harperPrincipal = await loadPrincipal(viaPool(), harper);
  await assert.rejects(() => practice.accept(viaPool(), harperPrincipal, { attemptId: attempt.id }),
    (e) => e.code === "practice.expired");
  const portal = await api("practice.accept", { id: attempt.id }, { cookie: await sessionFor("harper.quinn@example.org") });
  assert.equal(portal.code, "perm.denied", "and the portal itself refuses her: Practice is Admin-only");

  const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const stage = await tx((t) => stageFor(t, harper));
  assert.equal(stage.stage, "ready", "an expired practice SPILL leaves the trainee ready for a fresh one");
});
