/* WHO IS WORKING ON IT — the owner, 10 October 2026: "force people to claim something before they work on
 * anything, or add anything", for SPILLs and leadership reviews.
 *
 *   · A SPILL changes only for the person working on it (cases.current_coordinator, "I'm Working on This").
 *   · An open leadership review changes only for its reviewer (leadership_reviews.assigned_reviewer, "Assign
 *     to Me"). A closed review has nobody working on it; its actions decide for themselves.
 *
 * Taking either is one press, and anyone who may take it may take it over. Flagging a SPILL never waits for
 * this: a safety concern is never blocked. Only people are asked: Apps Script and the worker act through
 * their own doors, not these actions. The row is locked here, so a take-over can't slip in between the check
 * and the change. Which actions are covered: netlify/actions/coordinator.mjs (CASE_WORK, REVIEW_WORK). */

import { SpillError } from "../errors.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v) => (UUID.test(String(v || "")) ? String(v) : null);
const named = (r) => (r ? r.name || r.preferred_name || "" : null);   // as the SPILL page names them

/* The SPILL an action is about, from whichever id it carries. */
async function caseOf(db, body) {
  const one = async (q, v) => ((await db.query(q, [v])).rows[0] || {}).case_id || null;
  if (uuid(body.caseId)) return uuid(body.caseId);
  if (uuid(body.assignmentId)) return one(`SELECT case_id FROM assignments WHERE id = $1`, uuid(body.assignmentId));
  if (uuid(body.responseId)) return one(`SELECT case_id FROM responses WHERE id = $1`, uuid(body.responseId));
  if (uuid(body.packageId)) return one(`SELECT case_id FROM final_packages WHERE id = $1`, uuid(body.packageId));
  return null;
}

/* Where someone can be working on a SPILL. Junked, flagged and closed SPILLs have nobody working on them (their
 * claims are let go), so the action's own state check answers there: asking someone to claim a SPILL they can't
 * claim would be the wrong refusal. */
export const HOLDABLE = ["awaiting_screening", "cleared", "package_approved", "sending", "delivery_problem", "sent"];

export async function mustHoldCase(db, principal, body) {
  const caseId = await caseOf(db, body || {});
  const c = caseId ? (await db.query(
    `SELECT c.status, c.current_coordinator, p.name, p.preferred_name FROM cases c LEFT JOIN people p ON p.id = c.current_coordinator
      WHERE c.id = $1 FOR UPDATE OF c`, [caseId])).rows[0] : null;
  if (!c) throw new SpillError("case.not_found", "no such SPILL", { status: 404 });
  if (!HOLDABLE.includes(c.status)) return;
  if (c.current_coordinator !== principal.personId) {
    throw new SpillError("claim.required", "only the person working on this SPILL can change it",
      { status: 409, extra: { holder: c.current_coordinator ? named(c) : null } });
  }
}

export async function mustHoldReview(db, principal, body) {
  const caseId = uuid((body || {}).caseId);
  if (!caseId) throw new SpillError("case.not_found", "no such SPILL", { status: 404 });
  const r = (await db.query(
    `SELECT l.assigned_reviewer, p.name, p.preferred_name FROM leadership_reviews l LEFT JOIN people p ON p.id = l.assigned_reviewer
      WHERE l.case_id = $1 AND l.closed_at IS NULL FOR UPDATE OF l`, [caseId])).rows[0];
  if (!r) return;
  if (r.assigned_reviewer !== principal.personId) {
    throw new SpillError("claim.review_required", "only this review's reviewer can record its steps",
      { status: 409, extra: { holder: r.assigned_reviewer ? named(r) : null } });
  }
}

/* An action that needs the item to be the caller's: the check runs first, in the action's own transaction
 * (and in its email preview, which is a step of the same action). */
export const holding = (check, action) => ({ ...action, holds: check === mustHoldReview ? "review" : "case",
  async run(ctx) { await check(ctx.db, ctx.principal, ctx.body); return action.run(ctx); } });
