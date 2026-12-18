/* Reusable fictional workflow steps for the scenario tests. Each goes through the real HTTP router. */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { api, sessionFor, drain, sql } from "./helpers.mjs";

export const RC = "jordan.rivera@example.org";
let counter = 0;

export async function newCase({ email = "fictional.flow@wisc.edu", message } = {}) {
  counter++;
  const text = message || `Fictional flow SPILL number ${counter} ${crypto.randomBytes(4).toString("hex")}: I have been feeling far from home this term and I am not sure who to talk to about it.`;
  const r = await api("intake.submit", { email, message: text, captchaToken: "ok", nonce: `flow-${crypto.randomBytes(9).toString("hex")}` });
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = (await sql(`SELECT id FROM cases WHERE spill_id = $1`, [r.receipt.reference]))[0];
  return { caseId: c.id, spillId: r.receipt.reference, email, message: text };
}

export async function caseDetail(caseId, cookie) {
  const d = await api("coord.case", { caseId }, { cookie: cookie || (await sessionFor(RC)) });
  assert.equal(d.ok, true, JSON.stringify(d));
  return d;
}

/* Take the SPILL (I'm Working on This): every step after this needs it to be yours (claims.mjs). */
export async function claim(caseId, cookie) {
  const ck = cookie || (await sessionFor(RC));
  const d = await caseDetail(caseId, ck);
  const r = await api("coord.claim", { caseId, version: d.case.version }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.version;
}

export async function screenAndClear(caseId, { primary = "adjusting-to-college", secondary = "loneliness-and-isolation" } = {}) {
  const rc = await sessionFor(RC);
  await claim(caseId, rc);
  const d = await caseDetail(caseId, rc);
  const s = await api("coord.screen", { caseId, version: d.case.version, urgency: "Non-Urgent", primaryTopic: primary, secondaryTopic: secondary, screenedText: d.original, reviewed: true }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const c = await api("coord.clear", { caseId, version: s.version }, { cookie: rc });
  assert.equal(c.ok, true, JSON.stringify(c));
  return c.version;
}

/* Propose and approve offers to the top `n` candidates; drain the sink so they are "sent". */
export async function offer(caseId, n = 5) {
  const rc = await sessionFor(RC);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(caseId, rc);
  const ids = rec.candidates.slice(0, Math.min(n, rec.openSlots.length)).map((c) => c.personId);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: ids }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  d = await caseDetail(caseId, rc);
  const proposed = d.assignments.filter((a) => a.status === "proposed").map((a) => a.id);
  const ap = await api("coord.approveDispatch", { caseId, version: d.case.version, assignmentIds: proposed }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  await drain();
  return (await sql(`SELECT a.*, p.email FROM assignments a JOIN people p ON p.id = a.person_id WHERE a.case_id = $1 ORDER BY a.slot`, [caseId]));
}

export async function acceptAndRespond(assignment, text) {
  const ck = await sessionFor(assignment.email);
  const a = await api("supporter.accept", { id: assignment.id }, { cookie: ck });
  assert.equal(a.ok, true, JSON.stringify(a));
  const s = await api("supporter.submit", { id: assignment.id, body: text || `Fictional response from ${assignment.email.split("@")[0]}.` }, { cookie: ck });
  assert.equal(s.ok, true, JSON.stringify(s));
}

export async function approveAllPending(caseId) {
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  for (const r of d.responses.filter((x) => x.reviewStatus === "pending")) {
    const x = await api("coord.review.approve", { responseId: r.id }, { cookie: rc });
    assert.equal(x.ok, true, JSON.stringify(x));
  }
}

export async function composeApprove(caseId, { resources = [{ resourceId: "mhs-let-s-talk" }] } = {}) {
  const rc = await sessionFor(RC);
  let d = await caseDetail(caseId, rc);
  const approved = d.responses.filter((r) => r.reviewStatus === "approved").map((r) => r.id).slice(0, 3);
  const comp = await api("coord.package.compose", { caseId, version: d.case.version, responseIds: approved, resources }, { cookie: rc });
  assert.equal(comp.ok, true, JSON.stringify(comp));
  const pv = await api("coord.package.preview", { packageId: comp.packageId }, { cookie: rc });
  d = await caseDetail(caseId, rc);
  const ap = await api("coord.package.approve", { packageId: comp.packageId, contentHash: pv.contentHash, previewToken: pv.previewToken, version: d.case.version }, { cookie: rc });
  assert.equal(ap.ok, true, JSON.stringify(ap));
  return comp.packageId;
}

/* A case all the way to an approved package (not sent). */
export async function caseReadyToSend(opts = {}) {
  const c = await newCase(opts);
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  for (const a of asg.slice(0, 3)) await acceptAndRespond(a);
  await approveAllPending(c.caseId);
  c.packageId = await composeApprove(c.caseId);
  c.assignments = asg;
  return c;
}
