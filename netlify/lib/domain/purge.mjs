/* PURGE IDENTITY MAPPING — a separately permissioned, irreversible, manual action.
 *
 * Preview first: the exact SPILLs, which ones are blocked and why, which stores will change, and how
 * many private links/sessions will stop. Execute only the displayed selection, with a typed
 * confirmation, and only if nothing changed since the preview (the preview hash must match).
 *
 * Default selection: completed, non-escalated SPILLs. Blocked: anything open, any flagged SPILL whose
 * leadership review is still open, any unsent or failed final delivery. No age threshold or schedule
 * is applied unless someone deliberately enters one.
 *
 * What a purge cannot do is stated on the screen and in docs/CONFIDENTIALITY.md: it does not erase
 * addresses from mailboxes, from the SPILL's own words, from spreadsheet history, exports or backups.
 */

import { SpillError } from "../errors.mjs";
import { sha256Hex, canonicalJson } from "../crypto.mjs";
import { purgeIdentity } from "../identity.mjs";
import { suppressWhere } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { caseEvent, audit } from "../audit.mjs";

function normalizeSelection(sel = {}) {
  return {
    completedOnly: sel.completedOnly !== false,
    includeClosedFlagged: !!sel.includeClosedFlagged,
    olderThanDays: sel.olderThanDays ? Math.max(0, Math.min(3650, Number(sel.olderThanDays) || 0)) : null,
    caseIds: Array.isArray(sel.caseIds) ? [...new Set(sel.caseIds.map(String))].sort().slice(0, 1000) : null,
  };
}

export const BLOCKER_TEXT = {
  workflow_open: "workflow still open",
  sent_not_closed: "final response sent but the SPILL is not closed",
  leadership_open: "leadership review still open",
  mail_pending: "an email to the writer is still queued or unresolved",
  escalated_excluded: "escalated SPILL (include explicitly to purge)",
};

export async function preview(db, selection) {
  const sel = normalizeSelection(selection);
  const params = [];
  const where = ["si.purged_at IS NULL"];
  if (sel.caseIds) { params.push(sel.caseIds); where.push(`c.id::text = ANY($${params.length})`); }
  const rows = (await db.query(
    `SELECT c.id, c.spill_id, c.status, c.received_at, c.closed_at, c.flagged_at, c.is_test, lr.closed_at AS review_closed_at,
            (SELECT COUNT(*) FROM outbound_messages m WHERE m.case_id = c.id AND m.recipient_kind = 'submitter' AND m.status IN ('queued','claimed','failed','uncertain','held'))::int AS pending_mail,
            (SELECT COUNT(*) FROM recipient_invitations i WHERE i.case_id = c.id AND i.revoked_at IS NULL AND i.expires_at > NOW())::int AS live_links,
            (SELECT COUNT(*) FROM recipient_sessions s WHERE s.case_id = c.id AND s.revoked_at IS NULL AND s.expires_at > NOW())::int AS live_sessions
       FROM identity.submitter_identities si JOIN cases c ON c.id = si.case_id
       LEFT JOIN leadership_reviews lr ON lr.case_id = c.id
      WHERE ${where.join(" AND ")} ORDER BY c.received_at`, params)).rows;
  const now = Date.now();
  const items = [];
  for (const r of rows) {
    // Codes for screens (editable labels), with an English phrase for logs and API callers.
    const codes = [];
    const escalated = !!r.flagged_at;
    if (["awaiting_screening", "cleared", "package_approved", "sending", "delivery_problem"].includes(r.status)) codes.push("workflow_open");
    if (r.status === "sent") codes.push("sent_not_closed");
    if (r.status === "flagged") codes.push("leadership_open");
    if (r.pending_mail) codes.push("mail_pending");
    // Under "Completed", a junk SPILL does not count: it was discarded, never completed. It used
    // to be selected here and counted toward the purgeable total under that label.
    const selectedByFilter =
      (!sel.completedOnly || r.status === "closed" || (sel.includeClosedFlagged && r.status === "closed_flagged")) &&
      (sel.includeClosedFlagged || !escalated) &&
      (!sel.olderThanDays || (r.closed_at && now - new Date(r.closed_at).getTime() >= sel.olderThanDays * 86400000));
    if (!selectedByFilter && !sel.caseIds) continue;
    if (escalated && !sel.includeClosedFlagged && !codes.length) codes.push("escalated_excluded");
    items.push({ caseId: r.id, spillId: r.spill_id, status: r.status, closedAt: r.closed_at, escalated, test: r.is_test,
      liveLinks: r.live_links, liveSessions: r.live_sessions, blockerCodes: codes, blockers: codes.map((c) => BLOCKER_TEXT[c]) });
  }
  const purgeable = items.filter((i) => !i.blockers.length);
  const hash = sha256Hex(canonicalJson({ sel, ids: purgeable.map((i) => i.caseId) }));
  return {
    selection: sel, items, purgeable: purgeable.length, blocked: items.length - purgeable.length,
    linksAndSessions: purgeable.reduce((n, i) => n + i.liveLinks + i.liveSessions, 0),
    stores: ["encrypted identity store (SPILL database)", "restricted identity workbook (cleared on its next sync)", "case lookup used for replies and lost-link requests"],
    confirmPhrase: `PURGE ${purgeable.length}`, previewHash: hash,
  };
}

export async function execute(db, actor, { selection, previewHash, confirm, note = "" }) {
  const p = await preview(db, selection);
  if (p.previewHash !== previewHash) throw new SpillError("purge.preview_stale", "selection changed since preview", { status: 409 });
  if (String(confirm || "").trim() !== p.confirmPhrase) throw new SpillError("purge.confirm_mismatch", "confirmation mismatch");
  const targets = p.items.filter((i) => !i.blockers.length);
  if (!targets.length) throw new SpillError("purge.blocked", "nothing purgeable");
  const rec = (await db.query(
    `INSERT INTO identity_purges (performed_by, selection, case_count, preview_hash, note) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [actor.personId, JSON.stringify(p.selection), targets.length, previewHash, String(note).slice(0, 300)])).rows[0];
  for (const t of targets) {
    await db.query(`SELECT id FROM cases WHERE id = $1 FOR UPDATE`, [t.caseId]);
    await purgeIdentity(db, t.caseId, rec.id, t.spillId);
    await db.query(`UPDATE recipient_invitations SET revoked_at = NOW() WHERE case_id = $1 AND revoked_at IS NULL`, [t.caseId]);
    await db.query(`UPDATE recipient_sessions SET revoked_at = NOW() WHERE case_id = $1 AND revoked_at IS NULL`, [t.caseId]);
    await suppressWhere(db, `case_id = $1 AND recipient_kind = 'submitter'`, [t.caseId], "identity mapping purged");
    await caseEvent(db, t.caseId, "identity_purged", { actorId: actor.personId, details: { purge: rec.id } });
    await syncTouch(db, "identity", t.caseId);
    await syncTouch(db, "case_report", t.caseId);
  }
  await audit(db, { actorId: actor.personId, action: "identity.purge", targetType: "purge", targetId: rec.id, details: { count: targets.length } });
  return { purgeId: rec.id, count: targets.length };
}
