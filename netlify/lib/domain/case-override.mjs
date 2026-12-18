/* GOING BACK, AND JUNK, AFTER SCREENING (the owner, 10 October 2026: "at any point you should be able to go back
 * to a previous step in the screening process, or move something into junk … Make sure there are proper
 * override steps as necessary, and warning messages when trying to override").
 *
 * A SPILL that has been cleared (or whose final package is approved) can go back to screening, or into junk.
 * Before any supporter is involved, that is one click. Once offers are out, supporters are writing, responses
 * have come in or a final package exists, it is an override: the request must say `override: true`,
 * and the person must also be able to manage offers (case.dispatch). An override cancels every open
 * offer and assignment (each supporter who had one is told it was cancelled, and their access ends), withdraws
 * proposals, and sets aside draft or approved final packages. Responses already written are kept on record.
 *
 * Never: a flagged SPILL (it stays with leadership), or one whose final response is sending or sent. */

import { SpillError } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { lockCase, bumpCase, markJunk } from "./cases.mjs";
import { cancel as cancelAssignment } from "./assignments.mjs";

const LIVE = ["approved", "offered", "accepted", "revision_requested", "dispatch_failed"];
export const LATER = ["cleared", "package_approved"];

/* What an override would undo: counts only. */
export async function overrideImpact(db, caseId) {
  const a = (await db.query(`SELECT status FROM assignments WHERE case_id = $1`, [caseId])).rows;
  const n = (...s) => a.filter((x) => s.includes(x.status)).length;
  const packages = Number((await db.query(`SELECT COUNT(*) AS n FROM final_packages WHERE case_id = $1 AND status IN ('draft','approved')`, [caseId])).rows[0].n);
  return { offers: n("approved", "offered", "dispatch_failed"), writing: n("accepted", "revision_requested"), responses: n("submitted", "approved_response", "included"), proposed: n("proposed"), packages };
}

const needsOverride = (i) => i.offers + i.writing + i.responses + i.packages > 0;

/* What Mark as Junk (or Back to Screening) would do to this SPILL now, for the dialog to say before anyone
 * confirms: whether it is allowed, the counts it would undo, and whether that makes it an override. */
export async function plan(db, caseId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(caseId))) throw new SpillError("not_found", "no such SPILL", { status: 404 });
  const c = (await db.query(`SELECT status FROM cases WHERE id = $1`, [caseId])).rows[0];
  if (!c) throw new SpillError("not_found", "no such SPILL", { status: 404 });
  const impact = await overrideImpact(db, caseId);
  return { status: c.status, junk: c.status === "awaiting_screening" || LATER.includes(c.status), reopen: LATER.includes(c.status), impact, override: needsOverride(impact) };
}

function refuseState(c) {
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged SPILLs stay with leadership");
  if (["sending", "sent", "closed", "delivery_problem"].includes(c.status)) throw new SpillError("case.wrong_state", "the final response has already gone out");
  if (!LATER.includes(c.status)) throw new SpillError("case.wrong_state", "this SPILL can't go back from where it is");
}

/* The override gate: the flag, and the right to manage offers. Returns the impact. */
async function gate(db, actor, c, { override }) {
  const impact = await overrideImpact(db, c.id);
  if (!needsOverride(impact)) return { impact, overridden: false };
  if (override !== true) throw new SpillError("case.override_required", "supporters are involved: confirm the override", { status: 409, extra: { impact } });
  if (!actor.has || !actor.has("case.dispatch")) throw new SpillError("perm.denied", "an override cancels offers, which needs case.dispatch", { status: 403 });
  return { impact, overridden: true };
}

async function unwind(db, actor, caseId) {
  const rows = (await db.query(`SELECT id FROM assignments WHERE case_id = $1 AND status = ANY($2) ORDER BY slot`, [caseId, ["proposed", ...LIVE]])).rows;
  for (const r of rows) await cancelAssignment(db, actor, { assignmentId: r.id, notify: true });
  await db.query(`UPDATE final_packages SET status = 'superseded' WHERE case_id = $1 AND status IN ('draft','approved')`, [caseId]);
}

export async function reopenScreening(db, actor, { caseId, version, override }) {
  const c = await lockCase(db, caseId, version);
  refuseState(c);
  const { impact, overridden } = await gate(db, actor, c, { override });
  await unwind(db, actor, caseId);
  const next = await bumpCase(db, caseId, { status: "awaiting_screening", screened_at: null, screened_by: null });
  await caseEvent(db, caseId, "screening_reopened", { actorId: actor.personId,
    details: { from: c.status, override: overridden, impact } });
  return { version: next.version, impact, overridden };
}

export async function junk(db, actor, { caseId, version, reason, note, override }) {
  const c = await lockCase(db, caseId, version);
  if (c.status === "awaiting_screening") return { version: (await markJunk(db, actor, { caseId, reason, note })).version, overridden: false };
  refuseState(c);
  const { impact, overridden } = await gate(db, actor, c, { override });
  await unwind(db, actor, caseId);
  const next = await markJunk(db, actor, { caseId, reason, note, later: true });
  if (overridden) await caseEvent(db, caseId, "override", { actorId: actor.personId, details: { to: "junk", from: c.status, impact } });
  return { version: next.version, impact, overridden };
}
