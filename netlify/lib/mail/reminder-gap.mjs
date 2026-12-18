/* ONE REMINDER AT A TIME — the owner, 16 October 2026: reminders "should be smart, and not send more than one reminder
 * than necessary".
 *
 * However a reminder comes about (automatic or by hand, for one person or everyone at once), a second one of the same
 * kind about the same thing waits until `reminders.gap_hours` (setting, default 12) have passed since the last one went.
 * "The same thing" is the same recipient and, for a SPILL or a practice SPILL, the same assignment. The queue stands a
 * second one down when it comes to send it (queue.mjs › claim); Reminders leaves such people out of a send and says why
 * (domain/reminders.mjs). */

import { getSetting } from "../settings.mjs";

export const REMINDER_KINDS = new Set(["application_reminder", "training_reminder", "training_missed", "forms_reminder", "connect_reminder",
  "requirements_reminder", "decision_reminder", "response_reminder", "practice_decision_reminder", "practice_response_reminder"]);

const DEFAULT_GAP = 12;

export async function gapHours(db) {
  const v = Number(await getSetting(db, "reminders.gap_hours", DEFAULT_GAP));
  return Number.isFinite(v) && v >= 0 ? Math.min(v, 168) : DEFAULT_GAP;
}

const SAME = `kind = $1 AND recipient_kind = $2 AND recipient_ref = $3
  AND assignment_id IS NOT DISTINCT FROM $4::uuid AND practice_attempt_id IS NOT DISTINCT FROM $5::uuid`;
const about = (a) => [a.kind, a.recipientKind, String(a.recipientRef), a.assignmentId || null, a.practiceAttemptId || null];

/* When a reminder like this last went (accepted by the mail service, or possibly), or null. */
export async function lastSentAbout(db, a, { exceptId = "" } = {}) {
  const r = (await db.query(`SELECT MAX(COALESCE(sent_at, updated_at)) AS at FROM outbound_messages
      WHERE ${SAME} AND status IN ('sent','uncertain') AND id <> $6`, [...about(a), exceptId])).rows[0];
  return r && r.at ? new Date(r.at) : null;
}

/* When the next one already waiting in the queue goes (an automatic reminder scheduled for later), or null. */
export async function nextQueuedAbout(db, a) {
  const r = (await db.query(`SELECT MIN(not_before) AS at FROM outbound_messages
      WHERE ${SAME} AND status IN ('queued','claimed','held')`, about(a))).rows[0];
  return r && r.at ? new Date(r.at) : null;
}

/* The queue's check, for a reminder it is about to send: { suppress } when one like it went within the gap. One sent
 * again on purpose from a person's page (its dedupe key carries ":again:"; domain/reminders.mjs) goes through. */
export async function tooSoon(db, msg, now = new Date()) {
  if (!REMINDER_KINDS.has(msg.kind)) return null;
  if (String(msg.dedupe_key || "").includes(":again:")) return null;
  const gap = await gapHours(db);
  if (!gap) return null;
  const last = await lastSentAbout(db, { kind: msg.kind, recipientKind: msg.recipient_kind, recipientRef: msg.recipient_ref,
    assignmentId: msg.assignment_id, practiceAttemptId: msg.practice_attempt_id }, { exceptId: msg.id });
  return last && now.getTime() - last.getTime() < gap * 3600 * 1000 ? { suppress: `a reminder like this went within ${gap} hours` } : null;
}
