/* RESPONSES AND REVIEW — portal submissions and imported email replies share one version history
 * per assignment and one coordinator review queue. A reply is never forwarded to the SPILLer. */

import { requireAgreed } from "./ai-policy.mjs";
import { SpillError } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { lockAssignment, firstName } from "./assignments.mjs";
import { bumpCase, lockCase } from "./cases.mjs";
import { enqueue, suppressWhere } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { formatLocal } from "../../../site/shared/time.mjs";
import { publishedResource } from "./resources.mjs";
import { loadPrincipal } from "../people.mjs";
import { siteOrigin } from "../testing-flag.mjs";

export const MAX_RESPONSE = 8000;

function cleanBody(body) {
  const t = String(body ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (!t) throw new SpillError("response.empty", "empty response");
  if (t.length > MAX_RESPONSE) throw new SpillError("response.too_long", "response too long");
  return t;
}

export async function saveDraft(db, actor, { assignmentId, body, revision }) {
  const a = await lockAssignment(db, assignmentId);
  if (a.person_id !== actor.personId) throw new SpillError("assignment.not_yours", "not yours", { status: 403 });
  const c = await lockCase(db, a.case_id);
  if (["flagged", "closed_flagged"].includes(c.status) || a.status === "held_flagged") throw new SpillError("case.flagged", "flagged");
  if (!["accepted", "revision_requested"].includes(a.status)) throw new SpillError("response.wrong_state", "not accepting drafts");
  const text = String(body ?? "").slice(0, MAX_RESPONSE);
  const cur = (await db.query(`SELECT revision FROM response_drafts WHERE assignment_id = $1 FOR UPDATE`, [a.id])).rows[0];
  if (cur && revision !== undefined && Number(revision) !== cur.revision) throw new SpillError("version.conflict", "draft changed elsewhere", { status: 409 });
  const r = await db.query(
    `INSERT INTO response_drafts (assignment_id, body, revision, updated_by, updated_at) VALUES ($1,$2,1,$3,NOW())
     ON CONFLICT (assignment_id) DO UPDATE SET body = EXCLUDED.body, revision = response_drafts.revision + 1, updated_by = EXCLUDED.updated_by, updated_at = NOW()
     RETURNING revision, updated_at`, [a.id, text, actor.personId]);
  return r.rows[0];
}

/* One entry point for both channels. `actorId` is the supporter for portal submissions and the
 * matched, authorised sender for email imports. */
export async function submitResponse(db, { assignmentId, actorId, body, source, inboundId = null, at = new Date() }) {
  const a = await lockAssignment(db, assignmentId);
  if (a.person_id !== actorId) throw new SpillError("assignment.not_yours", "not yours", { status: 403 });
  if (source === "portal") { await requireAgreed(db, a.person_id); }   // the Badger SPILL AI Policy
  // The same live-supporter gate as the portal, so an emailed or coordinator-filed reply from someone
  // whose SPILL access has ended is refused (it stays in the exception queue).
  const principal = await loadPrincipal(db, actorId);
  if (!principal || !principal.has("assignment.own")) throw new SpillError("assignment.supporter_inactive", "supporter access has ended", { status: 403 });
  const c = await lockCase(db, a.case_id);
  if (["flagged", "closed_flagged"].includes(c.status) || a.status === "held_flagged") throw new SpillError("case.flagged", "flagged");
  // A response to a SPILL whose final response has already gone out can never be reviewed: refuse it
  // here, on both channels, rather than filing work nobody will see.
  if (["sending", "sent", "closed"].includes(c.status)) throw new SpillError("case.wrong_state", "the final response has already gone out");
  if (!["accepted", "revision_requested"].includes(a.status)) throw new SpillError("response.wrong_state", "not accepting a response");
  // The response window binds (WF-4): a first response after its deadline is refused and the
  // assignment expires, instead of the response being filed late. A revision resubmission is
  // different — its deadline is the original one by decision — so it is still filed below and
  // recorded late.
  if (a.status === "accepted" && a.response_due_at && at > new Date(a.response_due_at)) {
    throw new SpillError("assignment.response_expired", "the response deadline has passed");
  }
  const text = cleanBody(body);
  const v = Number((await db.query(`SELECT COALESCE(MAX(version), 0) AS v FROM responses WHERE assignment_id = $1`, [a.id])).rows[0].v) + 1;
  await db.query(`UPDATE responses SET review_status = 'superseded' WHERE assignment_id = $1 AND review_status IN ('pending','revision_requested')`, [a.id]);
  const late = !!(a.response_due_at && at > new Date(a.response_due_at));
  const row = (await db.query(
    `INSERT INTO responses (assignment_id, case_id, version, body, source, inbound_id, submitted_by, submitted_at, late)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [a.id, a.case_id, v, text, source, inboundId, actorId, at, late])).rows[0];
  await db.query(`UPDATE assignments SET status = 'submitted', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await db.query(`DELETE FROM response_drafts WHERE assignment_id = $1`, [a.id]);
  await suppressWhere(db, `assignment_id = $1 AND kind IN ('response_reminder','revision_request')`, [a.id], "response submitted");
  await caseEvent(db, a.case_id, "response_submitted", { actorId, details: { assignment: a.assignment_id, version: v, source, late } });
  await syncTouch(db, "assignment_report", a.id);
  await bumpCase(db, a.case_id, {});
  return row;
}

/* Supporter resource recommendations, versioned as a set. Only approved, published resources. */
export async function recommend(db, actor, { assignmentId = null, practiceAttemptId = null, items }) {
  if (!!assignmentId === !!practiceAttemptId) throw new SpillError("request.invalid", "one target");
  if (assignmentId) {
    const a = await lockAssignment(db, assignmentId);
    if (a.person_id !== actor.personId) throw new SpillError("assignment.not_yours", "not yours", { status: 403 });
    const c = await lockCase(db, a.case_id);
    if (["flagged", "closed_flagged"].includes(c.status) || a.status === "held_flagged") throw new SpillError("case.flagged", "flagged");
    if (!["accepted", "submitted", "revision_requested", "approved_response"].includes(a.status)) throw new SpillError("assignment.wrong_state", "recommendations closed");
  } else {
    const p = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [practiceAttemptId])).rows[0];
    if (!p || p.person_id !== actor.personId) throw new SpillError("practice.not_yours", "not yours", { status: 403 });
    if (!["accepted", "submitted", "revision_requested"].includes(p.status)) throw new SpillError("practice.wrong_state", "recommendations closed");
  }
  const list = [];
  const seen = new Set();
  for (const it of (items || []).slice(0, 10)) {
    const id = String(it.resourceId || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const r = await publishedResource(db, id, { requireFresh: true });
    list.push({ resourceId: id, revision: r.revision, note: String(it.note || "").slice(0, 400) });
  }
  const col = assignmentId ? "assignment_id" : "practice_attempt_id";
  const target = assignmentId || practiceAttemptId;
  const v = Number((await db.query(`SELECT COALESCE(MAX(version), 0) AS v FROM recommendation_sets WHERE ${col} = $1`, [target])).rows[0].v) + 1;
  const row = (await db.query(`INSERT INTO recommendation_sets (${col}, version, items, created_by) VALUES ($1,$2,$3,$4) RETURNING *`,
    [target, v, JSON.stringify(list), actor.personId])).rows[0];
  return row;
}

/* ---------- coordinator review ---------- */

async function lockResponse(db, responseId) {
  const r = (await db.query(`SELECT * FROM responses WHERE id = $1 FOR UPDATE`, [responseId])).rows[0];
  if (!r) throw new SpillError("not_found", "response not found", { status: 404 });
  const latest = (await db.query(`SELECT MAX(version) AS v FROM responses WHERE case_id = $1 AND assignment_id IS NOT DISTINCT FROM $2`, [r.case_id, r.assignment_id])).rows[0].v;
  if (Number(latest) !== r.version) throw new SpillError("version.conflict", "a newer version of this response exists", { status: 409 });
  const a = r.assignment_id ? await lockAssignment(db, r.assignment_id) : null;
  const c = await lockCase(db, r.case_id);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged");
  // Review changes only while the package can still be recomposed; after a failed send, abandon first.
  if (!["cleared", "package_approved"].includes(c.status)) throw new SpillError("case.wrong_state", "responses can't be reviewed at this stage");
  return { r, a, c };
}

async function invalidatePackages(db, caseId, actorId, why) {
  const r = await db.query(`UPDATE final_packages SET status = 'superseded' WHERE case_id = $1 AND status IN ('draft','approved') RETURNING id, status`, [caseId]);
  const c = (await db.query(`SELECT status FROM cases WHERE id = $1`, [caseId])).rows[0];
  if (c.status === "package_approved") await bumpCase(db, caseId, { status: "cleared", final_approved_at: null });
  if (r.rows.length) await caseEvent(db, caseId, "package_invalidated", { actorId, details: { why } });
}

export async function requestRevision(db, actor, { responseId, feedback }) {
  const { r, a, c } = await lockResponse(db, responseId);
  const text = String(feedback || "").trim();
  if (!text) throw new SpillError("request.invalid", "feedback needed");
  if (!["pending", "approved"].includes(r.review_status)) throw new SpillError("assignment.wrong_state", "response not under review");
  await db.query(`UPDATE responses SET review_status = 'revision_requested', reviewed_by = $2, reviewed_at = NOW(), review_note = $3 WHERE id = $1`, [r.id, actor.personId, text.slice(0, 4000)]);
  if (!a) {
    // A coordinator response has no supporter to write to: the feedback stays on the
    // response, where the coordinator who wrote it reads it in this list.
    await invalidatePackages(db, r.case_id, actor.personId, "response sent back for revision");
    await caseEvent(db, r.case_id, "revision_requested", { actorId: actor.personId, details: { coordinator: true, version: r.version } });
    await bumpCase(db, r.case_id, {});
    return;
  }
  await db.query(`UPDATE assignments SET status = 'revision_requested', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await invalidatePackages(db, a.case_id, actor.personId, "response sent back for revision");
  const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
  await enqueue(db, {
    kind: "revision_request", dedupeKey: `revision_request:${r.id}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test,
    recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token, createdBy: actor.personId,
    vars: { first_name: firstName(person), assignment_id: a.assignment_id, response_due_local: a.response_due_at ? formatLocal(a.response_due_at) : "",
      assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${a.id}` },
    data: { feedback: text.slice(0, 4000) },
  });
  await caseEvent(db, a.case_id, "revision_requested", { actorId: actor.personId, details: { assignment: a.assignment_id, version: r.version } });
  await syncTouch(db, "assignment_report", a.id);
  await bumpCase(db, a.case_id, {});
}

export async function approveResponse(db, actor, { responseId }) {
  const { r, a } = await lockResponse(db, responseId);
  if (r.review_status === "approved") return;
  if (r.review_status !== "pending") throw new SpillError("assignment.wrong_state", "response not awaiting review");
  await db.query(`UPDATE responses SET review_status = 'approved', reviewed_by = $2, reviewed_at = NOW() WHERE id = $1`, [r.id, actor.personId]);
  if (a) {
    await db.query(`UPDATE assignments SET status = 'approved_response', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
    await syncTouch(db, "assignment_report", a.id);
  }
  await caseEvent(db, r.case_id, "response_approved", { actorId: actor.personId, details: a ? { assignment: a.assignment_id, version: r.version } : { coordinator: true, version: r.version } });
  await bumpCase(db, r.case_id, {});
}

export async function markNotUsable(db, actor, { responseId }) {
  const { r, a } = await lockResponse(db, responseId);
  /* A coordinator response sent back for revision can be marked not usable from that
   * state too: no supporter resubmits it, and addCoordinatorResponse names correcting
   * it or marking it not usable as the ways on. A supporter's response in
   * revision_requested is mid-revision with its supporter, so it stays refused here. */
  const sentBackCoordinator = r.review_status === "revision_requested" && !a;
  if (!["pending", "approved"].includes(r.review_status) && !sentBackCoordinator) throw new SpillError("assignment.wrong_state", "response not under review");
  await db.query(`UPDATE responses SET review_status = 'not_usable', reviewed_by = $2, reviewed_at = NOW(), review_note = '' WHERE id = $1`,
    [r.id, actor.personId]);
  if (a) {
    await db.query(`UPDATE assignments SET status = 'not_usable', closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
    await syncTouch(db, "assignment_report", a.id);
  }
  await invalidatePackages(db, r.case_id, actor.personId, "response marked not usable");
  await caseEvent(db, r.case_id, "response_not_usable", { actorId: actor.personId, details: a ? { assignment: a.assignment_id, version: r.version } : { coordinator: true, version: r.version } });
  await bumpCase(db, r.case_id, {});
}

/* A coordinator correction creates a new version that needs approval again. */
export async function coordinatorEdit(db, actor, { responseId, body }) {
  const { r, a } = await lockResponse(db, responseId);
  const text = cleanBody(body);
  await db.query(`UPDATE responses SET review_status = 'superseded' WHERE id = $1`, [r.id]);
  const row = (await db.query(`INSERT INTO responses (assignment_id, case_id, version, body, source, submitted_by, late) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [r.assignment_id, r.case_id, r.version + 1, text, a ? "coordinator_edit" : "coordinator", actor.personId, r.late])).rows[0];
  if (a) {
    await db.query(`UPDATE assignments SET status = 'submitted', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
    await syncTouch(db, "assignment_report", a.id);
  }
  await invalidatePackages(db, r.case_id, actor.personId, "response edited");
  await caseEvent(db, r.case_id, "response_edited_by_coordinator", { actorId: actor.personId, details: a ? { assignment: a.assignment_id, version: row.version } : { coordinator: true, version: row.version } });
  return row;
}

/* A coordinator holding the SPILL writes a response themselves, for when too few arrive.
 * It carries no assignment, no offer and no deadline, and joins the same review and
 * package path as a supporter's response. One live coordinator response per SPILL: while
 * one is awaiting review, approved, or sent back for revision, the way on is to correct
 * it or mark it not usable, not to add another. */
export async function addCoordinatorResponse(db, actor, { caseId, body }) {
  const c = await lockCase(db, caseId);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged");
  if (!["cleared", "package_approved"].includes(c.status)) throw new SpillError("case.wrong_state", "responses can't be added at this stage");
  const text = cleanBody(body);
  const latest = (await db.query(
    `SELECT review_status FROM responses WHERE case_id = $1 AND assignment_id IS NULL ORDER BY version DESC LIMIT 1`, [c.id])).rows[0];
  if (latest && ["pending", "approved", "revision_requested"].includes(latest.review_status)) {
    throw new SpillError("response.coordinator_exists", "a coordinator response is already on this SPILL");
  }
  const v = Number((await db.query(`SELECT COALESCE(MAX(version), 0) AS v FROM responses WHERE case_id = $1 AND assignment_id IS NULL`, [c.id])).rows[0].v) + 1;
  const row = (await db.query(
    `INSERT INTO responses (assignment_id, case_id, version, body, source, submitted_by, submitted_at, late)
     VALUES (NULL,$1,$2,$3,'coordinator',$4,NOW(),FALSE) RETURNING *`, [c.id, v, text, actor.personId])).rows[0];
  await invalidatePackages(db, c.id, actor.personId, "coordinator response added");
  await caseEvent(db, c.id, "coordinator_response_added", { actorId: actor.personId, details: { version: v } });
  await bumpCase(db, c.id, {});
  return row;
}

export { invalidatePackages };
