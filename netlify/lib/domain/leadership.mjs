/* LEADERSHIP REVIEW OF FLAGGED SPILLs — the owner's procedure (OVERNIGHT-PROMPT §6):
 *   1. consult the program's UHS advisors (configurable contacts; consultation recorded);
 *   2. optionally reveal the submitter's address (separate action, individually audited);
 *   3. optionally open the Student of Concern form — a link only; nothing is transmitted, and an
 *      outcome is recorded only from a reviewer's explicit confirmation;
 *   4. record a disposition and close. A flagged SPILL never returns to Student Supporters.
 * Nothing here contacts UHS, files a report, or uses software to judge safety.
 */

import { SpillError } from "../errors.mjs";
import { caseEvent, audit } from "../audit.mjs";
import { lockCase, bumpCase } from "./cases.mjs";
import { addressForCase, identityStatus } from "../identity.mjs";
import { getSettings } from "../settings.mjs";
import { canUse } from "../access.mjs";
import { caseLastActions } from "../last-action.mjs";
import { localDay } from "../../../site/shared/time.mjs";
import { raiseCheckins } from "./checkins.mjs";

async function lockReview(db, caseId, version) {
  const r = (await db.query(`SELECT * FROM leadership_reviews WHERE case_id = $1 FOR UPDATE`, [caseId])).rows[0];
  if (!r) throw new SpillError("case.not_found", "no leadership review for this SPILL", { status: 404 });
  if (version !== undefined && version !== null && Number(version) !== r.version) throw new SpillError("version.conflict", "review changed", { status: 409 });
  if (r.closed_at) throw new SpillError("case.wrong_state", "review closed");
  return r;
}

async function bumpReview(db, caseId, fields) {
  const sets = ["version = version + 1"];
  const vals = [caseId];
  for (const [k, v] of Object.entries(fields)) { vals.push(v); sets.push(`${k} = $${vals.length}`); }
  return (await db.query(`UPDATE leadership_reviews SET ${sets.join(", ")} WHERE case_id = $1 RETURNING *`, vals)).rows[0];
}

export async function list(db) {
  const rows = (await db.query(
    `SELECT c.id, c.spill_id, c.received_at, c.status, c.urgency, c.is_test, lr.flagged_at, lr.consult_status, lr.soc_status, lr.disposition, lr.closed_at,
            fp.name AS flagged_by_name, rp.name AS reviewer_name
       FROM leadership_reviews lr JOIN cases c ON c.id = lr.case_id
       LEFT JOIN people fp ON fp.id = lr.flagged_by LEFT JOIN people rp ON rp.id = lr.assigned_reviewer
      ORDER BY (lr.closed_at IS NULL) DESC, lr.flagged_at DESC LIMIT 200`)).rows;
  const last = await caseLastActions(db, rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, last_action_at: last.get(r.id) || null }));
}

/* THE DE-IDENTIFIED ESCALATION LOG (gap G13): one row per flagged SPILL, for advisor review and the
 * monthly review rhythm. The query names only structured, non-identifying columns — the days things
 * happened, the urgency level, the topic key, the consultation and Student of Concern statuses,
 * whether a disposition was recorded, and the two spans between those days. It never reads the SPILL
 * text, the screened text, the flag reason, the consultation contact or outcome, the SoC note, the
 * disposition text or note, or any person's name or id, and it returns no case id or SPILL id.
 * Three fields deserve their reasoning:
 *   - Days, not instants. The other leadership screens show a case beside its exact flagged time, so
 *     an exact time in this payload would be a join key back to a case. The log carries program-zone
 *     calendar days and minute spans computed here; the instants never leave the server.
 *   - Topic travels as its key, not its label. Labels are staff free text (a coordinator writes them
 *     when adding a topic); keys are the taxonomy's own slugs, the same identifiers matching and the
 *     Coverage & Comfort form already use.
 *   - The disposition is leadership's free text (it can name people), so the log carries the fact of
 *     it, never its words; the outcome a reviewer counts is the structured statuses beside it. */
export async function escalationLog(db) {
  const rows = (await db.query(
    `SELECT c.received_at, c.urgency, c.primary_topic AS topic_key, c.is_test,
            lr.flagged_at, lr.consult_status, lr.consult_at, lr.soc_status, lr.closed_at,
            (lr.disposition IS NOT NULL AND lr.disposition <> '') AS disposition_recorded
       FROM leadership_reviews lr JOIN cases c ON c.id = lr.case_id
      ORDER BY lr.flagged_at DESC LIMIT 500`)).rows;
  const mins = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);
  return rows.map((r) => ({
    receivedDay: r.received_at ? localDay(r.received_at) : null,
    flaggedDay: r.flagged_at ? localDay(r.flagged_at) : null,
    urgency: r.urgency || null,
    topicKey: r.topic_key || null,
    consultStatus: r.consult_status,
    consultDay: r.consult_at ? localDay(r.consult_at) : null,
    socStatus: r.soc_status,
    closedDay: r.closed_at ? localDay(r.closed_at) : null,
    dispositionRecorded: r.disposition_recorded === true,
    isTest: r.is_test === true,
    timeToFlagMinutes: mins(r.received_at, r.flagged_at),
    timeToCloseMinutes: mins(r.flagged_at, r.closed_at),
  }));
}

export async function detail(db, caseId) {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [caseId])).rows[0];
  const r = (await db.query(
    `SELECT lr.*, fp.name AS flagged_by_name, rp.name AS reviewer_name, sp.name AS soc_recorded_by_name, cp.name AS closed_by_name
       FROM leadership_reviews lr LEFT JOIN people fp ON fp.id = lr.flagged_by LEFT JOIN people rp ON rp.id = lr.assigned_reviewer
       LEFT JOIN people sp ON sp.id = lr.soc_recorded_by LEFT JOIN people cp ON cp.id = lr.closed_by WHERE lr.case_id = $1`, [caseId])).rows[0];
  if (!c || !r) throw new SpillError("case.not_found", "not a flagged SPILL", { status: 404 });
  const original = (await db.query(`SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'original' ORDER BY version LIMIT 1`, [caseId])).rows[0];
  const history = (await db.query(
    `SELECT e.event, e.at, e.details, p.name AS actor FROM case_events e LEFT JOIN people p ON p.id = e.actor_id WHERE e.case_id = $1 ORDER BY e.id`, [caseId])).rows;
  const triage = (await db.query(`SELECT id, kind, body, status, created_at FROM triage_items WHERE case_id = $1 ORDER BY created_at`, [caseId])).rows;
  const responses = (await db.query(
    `SELECT a.assignment_id, r.version, r.body, r.submitted_at, r.source, sp.name AS submitted_by_name FROM responses r
       LEFT JOIN assignments a ON a.id = r.assignment_id LEFT JOIN people sp ON sp.id = r.submitted_by
      WHERE r.case_id = $1 ORDER BY r.submitted_at`, [caseId])).rows;
  const s = await getSettings(db, ["leadership.uhs_advisors", "leadership.soc_form_url", "leadership.soc_guidance_url", "leadership.uhs_consult_url", "leadership.urgent_help_url"]);
  return {
    case: { id: c.id, spillId: c.spill_id, status: c.status, receivedAt: c.received_at, urgency: c.urgency, primaryTopic: c.primary_topic, secondaryTopic: c.secondary_topic, isTest: !!c.is_test },
    review: r, message: original ? original.body : "", history, triage, responses,
    identity: await identityStatus(db, caseId),
    links: { socForm: s["leadership.soc_form_url"], socGuidance: s["leadership.soc_guidance_url"], uhsConsult: s["leadership.uhs_consult_url"], urgentHelp: s["leadership.urgent_help_url"] },
    advisors: s["leadership.uhs_advisors"] || [],
  };
}

export async function assignReviewer(db, actor, { caseId, version, personId }) {
  await lockReview(db, caseId, version);
  if (!(await canUse(db, personId, "leadership.act"))) throw new SpillError("request.invalid", "that person cannot act on leadership reviews");
  const r = await bumpReview(db, caseId, { assigned_reviewer: personId });
  await caseEvent(db, caseId, "leadership_reviewer_assigned", { actorId: actor.personId, details: { reviewer: personId } });
  return r;
}

export async function recordConsult(db, actor, { caseId, version, status, at, contact, outcome }) {
  await lockReview(db, caseId, version);
  if (!["in_progress", "completed", "not_needed"].includes(status)) throw new SpillError("request.invalid", "unknown consultation status");
  const when = at ? new Date(at) : new Date();
  if (Number.isNaN(when.getTime())) throw new SpillError("request.invalid", "invalid time");
  const r = await bumpReview(db, caseId, { consult_status: status, consult_at: when, consult_contact: String(contact || "").slice(0, 200), consult_outcome: String(outcome || "").slice(0, 4000) });
  await caseEvent(db, caseId, "uhs_consultation_recorded", { actorId: actor.personId, details: { status } });
  return r;
}

/* Opening the form link is informational only; it is not evidence of a report. */
export async function socLinkOpened(db, actor, { caseId }) {
  const r = (await db.query(`SELECT soc_status FROM leadership_reviews WHERE case_id = $1 FOR UPDATE`, [caseId])).rows[0];
  if (!r) throw new SpillError("case.not_found", "not flagged");
  // Informational only: it does not bump the review version, so an open review screen stays current.
  if (r.soc_status === "not_started") await db.query(`UPDATE leadership_reviews SET soc_status = 'link_opened' WHERE case_id = $1`, [caseId]);
  await caseEvent(db, caseId, "soc_form_opened", { actorId: actor.personId });
}

export async function recordSoc(db, actor, { caseId, version, status, note }) {
  await lockReview(db, caseId, version);
  if (!["submitted_confirmed", "not_needed"].includes(status)) throw new SpillError("request.invalid", "unknown report status");
  const r = await bumpReview(db, caseId, { soc_status: status, soc_recorded_by: actor.personId, soc_recorded_at: new Date(), soc_note: String(note || "").slice(0, 2000) });
  await caseEvent(db, caseId, "soc_outcome_recorded", { actorId: actor.personId, details: { status } });
  return r;
}

/* Show submitter email — the address is returned in this one response and nowhere else. The
 * reveal is recorded (who, which SPILL, when) without the address. */
export async function revealEmail(db, actor, { caseId }) {
  const c = (await db.query(`SELECT status FROM cases WHERE id = $1`, [caseId])).rows[0];
  if (!c || !["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.not_found", "not a flagged SPILL", { status: 404 });
  let address = null;
  let outcome = "shown";
  try { address = await addressForCase(db, caseId); }
  catch (e) { if (e.code === "identity.purged") outcome = "purged"; else throw e; }
  await db.query(`INSERT INTO identity_reveals (case_id, revealed_by, role, outcome) VALUES ($1,$2,'leadership_reviewer',$3)`, [caseId, actor.personId, outcome]);
  await caseEvent(db, caseId, "submitter_email_revealed", { actorId: actor.personId, details: { outcome } });
  await audit(db, { actorId: actor.personId, action: "identity.reveal", targetType: "case", targetId: caseId, details: { outcome } });
  if (outcome === "purged") throw new SpillError("identity.purged", "Identity mapping purged");
  return address;
}

export async function close(db, actor, { caseId, version, disposition, note }) {
  const review = await lockReview(db, caseId, version);
  if (!String(disposition || "").trim()) throw new SpillError("request.invalid", "a disposition is required");
  // The procedure's first step is the UHS consultation: a review cannot close while its
  // consultation status is still the untouched starting value (WF-7). Recording in_progress,
  // completed or not_needed — any deliberate answer — is what unblocks the close.
  if (!review.consult_status || review.consult_status === "not_started") {
    throw new SpillError("leadership.consult_required", "record the UHS consultation status before closing this review");
  }
  await bumpReview(db, caseId, { disposition: String(disposition).slice(0, 200), disposition_note: String(note || "").slice(0, 4000), closed_by: actor.personId, closed_at: new Date() });
  const c = await lockCase(db, caseId);
  await bumpCase(db, caseId, { status: "closed_flagged", closed_at: new Date() });
  await caseEvent(db, caseId, "leadership_review_closed", { actorId: actor.personId, details: { disposition: String(disposition).slice(0, 80) } });
  // A sensitive SPILL closed by review raises its Supporter check-ins (domain/checkins.mjs),
  // held by the reviewer the SPILL was assigned to; the reviewer closing it stands in if it had none.
  await raiseCheckins(db, c, { coordinatorId: review.assigned_reviewer || actor.personId });
}
