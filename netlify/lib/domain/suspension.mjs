/* SUSPENDING A STUDENT SUPPORTER — the owner, 11 October 2026: "I also should be able to suspend someone's student
 * supporter account, which will suspend their intranet account, or suspend their intranet account which suspends their
 * spill account".
 *
 *   SPILL → Connect  Membership (membership.suspend) suspends a Student Supporter on their page. At once: every session
 *                    ends, sign-in is refused, nothing is offered to them, no mail reaches them, and whatever they were
 *                    working on is let go, each open SPILL saying so for a Response Coordinator to replace
 *                    (people.mjs › endAccess, the same as an account switched off on Connect). Then the sync asks Connect
 *                    to suspend the account too (contract §13, spillSuspendAccount). Until the intranet answers for that
 *                    action the request waits and Health shows intranet.suspend. Restore lifts SPILL's suspension and
 *                    asks Connect to lift the one SPILL asked for.
 *   Connect → SPILL  an account suspended on Connect arrives as active:false (the feed every half hour, the session
 *                    check every fifteen, or at sign-in) and ends SPILL access the same way, until Connect switches it on.
 *
 * people.connect_active is Connect's own on/off; people.intranet_active, which every access check reads, is that unless
 * SPILL suspended them. So sign-in, offers, mail, Today and the rest honour a suspension without knowing about it.
 *
 * Only someone whose one SPILL role is Student Supporter can be suspended here: a coordinator or a SPILL Admin is a
 * director's decision on Connect.
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { syncTouch } from "../outbox.mjs";
import { endAccess } from "../people.mjs";
import { rolesFromLabels, holdsAdminLabel } from "../roles.mjs";
import { invalidateSharedState } from "../shared-state.mjs";

async function locked(db, personId) {
  const p = (await db.query(`SELECT * FROM people WHERE id = $1 FOR UPDATE`, [String(personId || "")])).rows[0];
  if (!p) throw new SpillError("not_found", "no such person");
  return p;
}

/* Who may be suspended here: a Student Supporter with no other SPILL role, on a Connect (or fictional)
 * account. A local account (a standalone campus's own roster, Phase 2 W3) answers to the campus's admins
 * alone, so there any role short of an Admin label can be suspended here. */
export function suspendable(p) {
  const roles = rolesFromLabels(p.intranet_roles);
  if (holdsAdminLabel(p.intranet_roles)) return false;
  if (p.account_kind === "local") return roles.length >= 1;
  return ["intranet", "fixture"].includes(p.account_kind) && roles.length === 1 && roles[0] === "supporter";
}

export async function suspend(db, actor, personId) {
  const p = await locked(db, personId);
  if (p.id === actor.personId) throw new SpillError("member.suspend_self", "you can't suspend yourself");
  if (!suspendable(p)) throw new SpillError("member.suspend_not_supporter", "only a Student Supporter with no other role can be suspended here");
  if (p.suspended_at) return { already: true, suspendedAt: p.suspended_at };
  const wasOpen = p.intranet_active && !p.removed_from_spill;
  const next = (await db.query(
    `UPDATE people SET suspended_at = NOW(), suspended_by = $2, intranet_active = FALSE,
            suspension_changed_at = NOW(), updated_at = NOW()
      WHERE id = $1 RETURNING suspended_at`, [p.id, actor.personId])).rows[0];
  if (wasOpen) await endAccess(db, p.id, { reason: "suspended on SPILL", audit: { actorId: actor.personId, details: { source: "suspension" } } });
  await audit(db, { actorId: actor.personId, action: "member.suspended", targetType: "person", targetId: p.id });
  await syncTouch(db, "supporter_report", p.id);
  await syncTouch(db, "membership_report", p.id);
  // A suspension takes the person out of the Directory (shared-state.mjs): empty the note.
  await invalidateSharedState();
  return { suspendedAt: next.suspended_at };
}

/* Lifting it: SPILL access comes back as Connect has it (switched off there, it stays off until Connect switches it on). */
export async function restore(db, actor, personId) {
  const p = await locked(db, personId);
  // A central safety disable is not the campus's to lift (Phase 2, W7).
  if (p.central_disabled_at) throw new SpillError("central.holds", "a central safety disable stands on this account", { status: 409 });
  if (!p.suspended_at) return { already: true };
  // Connect switched the account off because SPILL asked it to (it recorded this suspension): the sync asks it to lift that.
  const lifting = p.account_kind === "intranet" && p.connect_active === false && !!p.suspension_sent_at && !!p.suspension_changed_at &&
    new Date(p.suspension_sent_at) >= new Date(p.suspension_changed_at);
  const next = (await db.query(
    `UPDATE people SET suspended_at = NULL, suspended_by = NULL,
            intranet_active = COALESCE(connect_active, account_kind = 'fixture'), suspension_changed_at = NOW(), updated_at = NOW()
      WHERE id = $1 RETURNING intranet_active`, [p.id])).rows[0];
  await audit(db, { actorId: actor.personId, action: "member.restored", targetType: "person", targetId: p.id, details: { connectActive: next.intranet_active } });
  await syncTouch(db, "supporter_report", p.id);
  await syncTouch(db, "membership_report", p.id);
  // A restore puts the person back in the Directory (shared-state.mjs): empty the note.
  await invalidateSharedState();
  return { restored: true, connectActive: next.intranet_active, connectLifting: lifting };
}

/* What a person page shows: suspended here (since, by whom), or switched off on Connect. */
export async function suspensionOf(db, personId) {
  const r = (await db.query(
    `SELECT p.suspended_at, p.central_disabled_at, p.central_disabled_reason, p.central_disabled_by, p.connect_active, p.account_kind, p.intranet_roles, s.name AS by_name,
            p.suspension_changed_at IS NOT NULL AND (p.suspension_sent_at IS NULL OR p.suspension_sent_at < p.suspension_changed_at) AS connect_waiting
       FROM people p LEFT JOIN people s ON s.id = p.suspended_by WHERE p.id = $1`, [personId])).rows[0];
  if (!r) return null;
  return {
    central: r.central_disabled_at ? { at: r.central_disabled_at, reason: r.central_disabled_reason, by: r.central_disabled_by } : null,
    suspended: !!r.suspended_at, at: r.suspended_at, by: r.by_name || null,
    connectOff: r.connect_active === false, connectWaiting: !!r.connect_waiting && r.account_kind === "intranet",
    // Restored here, and Connect hasn't yet lifted the suspension it holds for SPILL.
    lifting: !r.suspended_at && r.connect_active === false && !!r.connect_waiting && r.account_kind === "intranet",
    suspendable: suspendable(r),
  };
}

/* The sync: suspensions and restores Connect hasn't recorded yet. Fictional people never reach the intranet. */
export async function pushSuspensions(db, send, { limit = 100 } = {}) {
  const rows = (await db.query(
    `SELECT id, intranet_subject, suspended_at IS NOT NULL AS suspended, suspension_changed_at, suspension_changed_at::text AS changed_exact
       FROM people
      WHERE account_kind = 'intranet' AND intranet_subject IS NOT NULL AND suspension_changed_at IS NOT NULL
        AND (suspension_sent_at IS NULL OR suspension_sent_at < suspension_changed_at)
      ORDER BY suspension_changed_at LIMIT $1`, [limit])).rows;
  if (!rows.length) return { pushed: 0 };
  const out = await send(rows.map((r) => ({ ref: r.id, sub: r.intranet_subject, suspended: r.suspended, at: new Date(r.suspension_changed_at).toISOString() })));
  // Recorded marks it sent as of the change it carried; a newer change made meanwhile still waits. The stamp goes back as
  // the database wrote it (a JavaScript date drops the microseconds, and the change would look unsent for ever).
  const done = new Map(rows.map((r) => [r.id, r.changed_exact]));
  let recorded = 0;
  for (const x of (out && Array.isArray(out.results) ? out.results : [])) {
    if (!["recorded", "existing"].includes(x.outcome) || !done.has(x.ref)) continue;
    await db.query(`UPDATE people SET suspension_sent_at = $2::timestamptz WHERE id = $1`, [x.ref, done.get(x.ref)]);
    recorded++;
  }
  return { pushed: rows.length, recorded, more: rows.length === limit };
}
