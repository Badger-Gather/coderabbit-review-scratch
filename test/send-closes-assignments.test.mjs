/* The final send closes the SPILL for everyone, not only for the offers the send step ticked: an
 * unticked offer, a proposal never dispatched, and a submitted or approved response that was not
 * chosen all close with the send. A supporter the offer reached is told it is no longer needed; one
 * it never reached is not. The package's own three are kept and marked included. After the send, no
 * supporter can accept, submit, or read the screened text on the finished SPILL — including on rows
 * finished before this closure existed, which the guards refuse on the case's state alone.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, caseReadyToSend, acceptAndRespond, approveAllPending, composeApprove, RC } from "./flow.mjs";

let db, rc;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  // Not this suite's subject: the monthly assignment cap, seeded at 1 (migration 085),
  // would stop the repeat offers below, so the suite turns it off.
  await setSettingRaw("matching.max_assignments_per_month", 0);

  rc = await sessionFor(RC);
});
after(async () => { await db.close(); await closeAdmin(); });

const status = async (id) => (await sql(`SELECT status FROM assignments WHERE id = $1`, [id]))[0].status;
const cancelMail = async (id) => (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'assignment_cancelled' AND assignment_id = $1`, [id]))[0].n;

async function sendCase(caseId, packageId, cancel = []) {
  const d = await caseDetail(caseId, rc);
  const r = await api("coord.package.send", { packageId, version: d.case.version, cancel }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
}

test("unticked offers close with the send, and the supporters they reached are told", async () => {
  const c = await caseReadyToSend({ email: "fictional.wf1close@wisc.edu" });
  const [one, two, three, fourth, fifth] = c.assignments;
  // One of the two still out has accepted and is writing; neither is ticked at the send.
  assert.equal((await api("supporter.accept", { id: fifth.id }, { cookie: await sessionFor(fifth.email) })).ok, true);
  await sendCase(c.caseId, c.packageId, []);
  for (const a of [one, two, three]) assert.equal(await status(a.id), "included", "the package's own assignments are marked included, not cancelled");
  assert.equal(await status(fourth.id), "cancelled", "the unticked offer still out closes with the send");
  assert.equal(await cancelMail(fourth.id), 1, "the offer reached them, so they are told");
  assert.equal(await status(fifth.id), "cancelled", "the unticked offer already accepted closes too");
  assert.equal(await cancelMail(fifth.id), 1, "and its supporter is told");
});

test("a proposal never dispatched and a response that was not chosen close with the send too", async () => {
  const c0 = await newCase({ email: "fictional.wf1close2@wisc.edu" });
  await screenAndClear(c0.caseId);
  const rec = await api("coord.recommend", { caseId: c0.caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(c0.caseId, rc);
  const ids = rec.candidates.slice(0, Math.min(5, rec.openSlots.length)).map((x) => x.personId);
  const p = await api("coord.propose", { caseId: c0.caseId, version: d.case.version, personIds: ids }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(c0.caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed");
  assert.equal(proposed.length, 5);
  const held = proposed[4];
  const dispatch = proposed.slice(0, 4).map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId: c0.caseId, version: d.case.version, assignmentIds: dispatch }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  const rows = (await sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1`, [c0.caseId]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  // Four respond; a package holds exactly three, so one approved response is not chosen.
  for (const id of dispatch) await acceptAndRespond(byId.get(id));
  await approveAllPending(c0.caseId);
  const packageId = await composeApprove(c0.caseId);
  await sendCase(c0.caseId, packageId, []);
  assert.equal(await status(held.id), "withdrawn_proposal", "a proposal never dispatched is withdrawn by the send");
  assert.equal(await cancelMail(held.id), 0, "and its supporter is not told — the offer never reached them");
  const after = (await sql(`SELECT id, status FROM assignments WHERE case_id = $1`, [c0.caseId]));
  assert.equal(after.filter((a) => a.status === "included").length, 3, "the chosen three are included");
  const unchosen = after.find((a) => dispatch.includes(a.id) && a.status === "cancelled");
  assert.ok(unchosen, "the approved response that was not chosen is cancelled, not left submitted");
  assert.equal(await cancelMail(unchosen.id), 1, "and its writer is told");
});

test("a sender without case.dispatch must acknowledge the offers still out before the send closes them (WF-8)", async () => {
  const c = await caseReadyToSend({ email: "fictional.wf1close4@wisc.edu" });
  const [, , , fourth, fifth] = c.assignments;
  const { tx } = await import("../netlify/lib/db.mjs");
  const pkg = await import("../netlify/lib/domain/packages.mjs");
  const rcId = (await sql(`SELECT id FROM people WHERE lower(email) = $1`, [RC]))[0].id;
  const sendOnly = { personId: rcId, has: (cap) => cap !== "case.dispatch" };
  const d = await caseDetail(c.caseId, rc);
  // Unacknowledged, the send refuses and closes nothing: the offers were never this sender's
  // to cancel unseen (they are shown read-only with an acknowledgement on the send step).
  const before4 = await status(fourth.id);
  await assert.rejects(
    tx((t) => pkg.send(t, sendOnly, { packageId: c.packageId, caseVersion: d.case.version, cancel: [] })),
    (e) => e.code === "package.outstanding_offers");
  assert.equal(await status(fourth.id), before4, "the refused send closed nothing");
  await tx((t) => pkg.send(t, sendOnly, { packageId: c.packageId, caseVersion: d.case.version, cancel: [], acknowledgeOutstanding: true }));
  await drain();
  assert.equal(await status(fourth.id), "cancelled", "acknowledged, the offer closes with the send");
  assert.equal(await cancelMail(fourth.id), 1);
  assert.equal(await status(fifth.id), "cancelled");
  assert.equal(await cancelMail(fifth.id), 1);
});

test("after the send, a supporter cannot accept, submit, or read the screened text on the finished SPILL", async () => {
  const c = await caseReadyToSend({ email: "fictional.wf1close3@wisc.edu" });
  const [one, , , fourth] = c.assignments;
  await sendCase(c.caseId, c.packageId, []);

  // A chosen supporter keeps their own submitted response, but not the SPILL's screened text.
  const ck1 = await sessionFor(one.email);
  const own = await api("supporter.assignment", { id: one.id }, { cookie: ck1 });
  assert.equal(own.ok, true, JSON.stringify(own).slice(0, 300));
  assert.equal(own.message, undefined, "the screened text is no longer served once the SPILL is finished");
  assert.ok((own.versions || []).length >= 1, "their own submitted response stays visible");

  // Rows a send left open before this closure existed are refused on the case's state alone.
  await sql(`UPDATE assignments SET status = 'offered' WHERE id = $1`, [fourth.id]);
  const ck4 = await sessionFor(fourth.email);
  const acc = await api("supporter.accept", { id: fourth.id }, { cookie: ck4 });
  assert.equal(acc.ok, false, "accepting after the send is refused");
  assert.equal(acc.code, "case.wrong_state");
  assert.equal(await status(fourth.id), "offered", "the refused acceptance changed nothing and started no clock");
  const read = await api("supporter.assignment", { id: fourth.id }, { cookie: ck4 });
  assert.equal(read.ok, true, JSON.stringify(read).slice(0, 300));
  assert.equal(read.message, undefined, "the screened text is not served on a finished SPILL");
  assert.equal(read.assignment.status, "cancelled", "the closed offer is presented as the cancellation it is");

  await sql(`UPDATE assignments SET status = 'accepted' WHERE id = $1`, [one.id]);
  const sub = await api("supporter.submit", { id: one.id, body: "A late response that can never be reviewed." }, { cookie: ck1 });
  assert.equal(sub.ok, false, "submitting after the send is refused");
  assert.equal(sub.code, "case.wrong_state");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM responses WHERE assignment_id = $1`, [one.id]))[0].n, 1, "no unreviewable response was filed");
});
