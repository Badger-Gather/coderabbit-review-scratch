/* LEADERSHIP APPLICATIONS — THE CONNECT SYNC (stream 4, 22 November 2026).
 *
 * The worker half of the appointment sync: it drains leadership_sync_queue, the outbox
 * stream 3's Confirm Appointment & Promote writes to. Each row carries one Connect
 * spillAppointmentUpdate request (contract: docs/contracts/INTRANET-API.md), keyed by
 * the person's Connect subject alone. The send is signed by the intranet client, which
 * signs every call afresh, so a retry never reuses a nonce.
 *
 * Two phases to every pass, because "sent" is not "synchronized":
 *
 *   SEND — due pending rows go in one batched call. Connect answers each update with
 *   applied | existing | unknown | refused | stale. applied and existing mean Connect
 *   holds the appointment: the row and the appointment read sent. refused, unknown and
 *   stale are final — the row fails at once with Connect's words, for an admin to
 *   reconcile; nothing is created and nothing is retried. A call that never lands
 *   (unreachable, a timeout, a Connect that does not know the action yet) spends one
 *   attempt and backs off; after SYNC_MAX_ATTEMPTS attempts the row fails.
 *
 *   CONFIRM — a sent row is read back through the roster provider's accountStatus
 *   (Connect's spillAccountStatus, whose projection now carries the appointment).
 *   Only an echo whose appointment matches the one sent — status, effective date,
 *   position, authority — marks the row and the appointment confirmed, with the
 *   confirmation time. An echo holding a different appointment fails the row as
 *   superseded. No echo yet waits: the appointment keeps reading sent, never
 *   confirmed, and a send Connect accepted but never confirms within a day fails.
 *
 * The appointment's own sync block mirrors the latest row throughout, so the review
 * page (domain/advancement.mjs › syncStateFor) always reads the same state the worker
 * holds. Every transition is audited under the system actor; a manual retry is audited
 * under the admin who pressed it. */

import { audit } from "../audit.mjs";
import { SpillError } from "../errors.mjs";

export const SYNC_BATCH = 50;
export const SYNC_MAX_ATTEMPTS = 8;
/* How long a sent row waits between read-backs, and how long Connect has to confirm
 * a send it accepted before the row is failed for a person to look at. */
const VERIFY_AFTER_MS = 15 * 60 * 1000;
const CONFIRM_WITHIN_MS = 24 * 60 * 60 * 1000;

/* The wait before the next send attempt: five minutes, doubling, capped at six hours. */
export function syncBackoffMs(attempts) {
  return Math.min(5 * 60 * 1000 * 2 ** Math.max(0, attempts - 1), 6 * 60 * 60 * 1000);
}

const errText = (e) => `Connect could not be reached (${String((e && (e.code || e.message)) || "error").slice(0, 200)})`;

/* Mark a row and its appointment failed, with the words an admin will read. */
async function markFailed(db, row, text) {
  await db.query(
    `UPDATE leadership_sync_queue SET status = 'failed', last_error = $2, updated_at = NOW() WHERE id = $1`,
    [row.id, text]);
  await db.query(
    `UPDATE leadership_appointments SET sync_status = 'failed', sync_last_error = $2, updated_at = NOW() WHERE id = $1`,
    [row.appointment_id, text]);
}

async function auditFailed(db, row, details) {
  await audit(db, { actorKind: "system", action: "advancement.sync_failed",
    targetType: "person", targetId: row.person_id,
    details: { appointment: row.appointment_id, ...details } });
}

/* A send that did not land, or an answer that cannot be read: the attempt is spent,
 * the next one is booked, and the words are kept where an admin reads them. The last
 * attempt fails the row instead of booking another. */
async function failOrWait(db, row, text, now, out) {
  if (row.attempts >= SYNC_MAX_ATTEMPTS) {
    await markFailed(db, row, text);
    await auditFailed(db, row, { connectResult: "unreachable", error: text });
    out.failed++;
    return;
  }
  await db.query(
    `UPDATE leadership_sync_queue SET last_error = $2, next_attempt_at = $3, updated_at = NOW() WHERE id = $1`,
    [row.id, text, new Date(now.getTime() + syncBackoffMs(row.attempts))]);
  await db.query(
    `UPDATE leadership_appointments SET sync_last_error = $2, updated_at = NOW() WHERE id = $1`,
    [row.appointment_id, text]);
  out.waiting++;
}

/* Does the appointment Connect echoes match the one that was sent? The echo carries
 * the five stored facts; the four the appointment itself states must all agree (the
 * fifth, `at`, is Connect's record of when SPILL recorded it and rides along). */
function echoMatches(echo, want) {
  const norm = (v) => String(v ?? "");
  return norm(echo.status) === norm(want.status)
    && norm(echo.effectiveDate) === norm(want.effectiveDate)
    && norm(echo.position) === norm(want.position)
    && norm(echo.authority) === norm(want.authority);
}

/* One pass over the outbox. `send` is the intranet client's appointmentUpdate and
 * `status` the roster provider's accountStatus — both injected, the way the other
 * pushes take their send (domain/suspension.mjs, domain/ai-policy.mjs), so the suites
 * drive this with fakes. Returns what the pass did, for the worker's health line. */
export async function pushAppointments(db, { send, status, now = new Date(), limit = SYNC_BATCH } = {}) {
  const out = { sent: 0, confirmed: 0, failed: 0, waiting: 0, more: false };

  /* ---- send: the due pending rows, in one call ---- */
  const due = (await db.query(
    `SELECT * FROM leadership_sync_queue
      WHERE status = 'pending' AND next_attempt_at <= $1
      ORDER BY created_at LIMIT $2`, [now, limit])).rows;
  out.more = due.length === limit;
  if (due.length) {
    /* Attempts are counted before the call, as the policy agreements count theirs:
     * a send that dies mid-flight still spent the attempt. */
    await db.query(
      `UPDATE leadership_sync_queue SET attempts = attempts + 1, updated_at = NOW() WHERE id = ANY($1)`,
      [due.map((r) => r.id)]);
    await db.query(
      `UPDATE leadership_appointments SET sync_attempts = sync_attempts + 1, updated_at = NOW() WHERE id = ANY($1)`,
      [due.map((r) => r.appointment_id)]);
    let results = null, sendError = null;
    try {
      const updates = due.map((r) => (r.payload && Array.isArray(r.payload.updates) ? r.payload.updates[0] : null)).filter(Boolean);
      const reply = await send(updates);
      results = new Map((reply && Array.isArray(reply.results) ? reply.results : []).map((x) => [String(x.ref), x]));
    } catch (e) { sendError = e; }
    for (const row of due) {
      const spent = { ...row, attempts: row.attempts + 1 };
      if (sendError) { await failOrWait(db, spent, errText(sendError), now, out); continue; }
      const res = results.get(String(row.appointment_id));
      if (!res) { await failOrWait(db, spent, "Connect answered without a result for this appointment", now, out); continue; }
      if (res.outcome === "applied" || res.outcome === "existing") {
        /* Connect holds it. The row reads sent — not confirmed: the read-back below
         * is what confirms, in this pass or a later one. */
        await db.query(
          `UPDATE leadership_sync_queue SET status = 'sent', last_error = '', next_attempt_at = $2, updated_at = NOW() WHERE id = $1`,
          [row.id, now]);
        await db.query(
          `UPDATE leadership_appointments SET sync_status = 'sent', sync_last_error = '', updated_at = NOW() WHERE id = $1`,
          [row.appointment_id]);
        await audit(db, { actorKind: "system", action: "advancement.sync_sent",
          targetType: "person", targetId: row.person_id,
          details: { appointment: row.appointment_id, connectResult: res.outcome, attempt: spent.attempts } });
        out.sent++;
      } else if (["refused", "unknown", "stale"].includes(res.outcome)) {
        const text = `Connect answered ${res.outcome}${res.reason ? `: ${String(res.reason).slice(0, 200)}` : ""}`;
        await markFailed(db, row, text);
        await auditFailed(db, row, { connectResult: res.outcome,
          ...(res.reason ? { reason: String(res.reason).slice(0, 200) } : {}) });
        out.failed++;
      } else {
        await failOrWait(db, spent, `Connect answered an outcome that cannot be read (${String(res.outcome || "none").slice(0, 60)})`, now, out);
      }
    }
  }

  /* ---- confirm: the sent rows, read back through Connect's own echo ---- */
  const sentRows = (await db.query(
    `SELECT * FROM leadership_sync_queue
      WHERE status = 'sent' AND next_attempt_at <= $1
      ORDER BY created_at LIMIT $2`, [now, limit])).rows;
  if (sentRows.length) {
    let people = null, statusError = null;
    try { people = await status([...new Set(sentRows.map((r) => r.subject))]); }
    catch (e) { statusError = e; }
    if (statusError) {
      /* The read-back itself failed: the rows wait untouched for the next pass. */
      out.waiting += sentRows.length;
    } else {
      const bySub = new Map((people || []).map((p) => [String(p.sub || ""), p]));
      for (const row of sentRows) {
        const want = row.payload && Array.isArray(row.payload.updates) ? row.payload.updates[0] : null;
        const held = bySub.get(String(row.subject));
        const echo = held && held.appointment && typeof held.appointment === "object" ? held.appointment : null;
        if (echo && want && echoMatches(echo, want.appointment || {})) {
          await db.query(
            `UPDATE leadership_sync_queue SET status = 'confirmed', confirmed_at = $2, last_error = '', updated_at = NOW() WHERE id = $1`,
            [row.id, now]);
          await db.query(
            `UPDATE leadership_appointments SET sync_status = 'confirmed', sync_confirmed_at = $2, sync_last_error = '', updated_at = NOW() WHERE id = $1`,
            [row.appointment_id, now]);
          await audit(db, { actorKind: "system", action: "advancement.sync_confirmed",
            targetType: "person", targetId: row.person_id, details: { appointment: row.appointment_id } });
          out.confirmed++;
        } else if (echo) {
          const text = "Connect holds a different appointment for this person — this update was not applied over it";
          await markFailed(db, row, text);
          await auditFailed(db, row, { connectResult: "superseded" });
          out.failed++;
        } else if (now.getTime() - new Date(row.updated_at).getTime() > CONFIRM_WITHIN_MS) {
          const text = "Connect accepted the update but has not confirmed it within a day";
          await markFailed(db, row, text);
          await auditFailed(db, row, { connectResult: "unconfirmed" });
          out.failed++;
        } else {
          /* Not echoed yet: wait, and look again shortly. updated_at is left alone —
           * it carries the moment Connect accepted, which the day above is counted from. */
          await db.query(
            `UPDATE leadership_sync_queue SET last_error = $2, next_attempt_at = $3 WHERE id = $1`,
            [row.id, "Connect has not confirmed this appointment yet", new Date(now.getTime() + VERIFY_AFTER_MS)]);
          await db.query(
            `UPDATE leadership_appointments SET sync_last_error = $2, updated_at = NOW() WHERE id = $1`,
            [row.appointment_id, "Connect has not confirmed this appointment yet"]);
          out.waiting++;
        }
      }
    }
  }
  return out;
}

/* Send a failed update again, at an admin's press: the row goes back to pending with
 * a fresh set of attempts and its next attempt now, and the appointment reads pending
 * with it. Only a failed update can be sent again — one already on its way, or already
 * confirmed, has nothing to retry. The press is audited under the admin. */
export async function retryAppointmentSync(db, actorId, appointmentId) {
  const { rows: [appointment] } = await db.query(
    `SELECT * FROM leadership_appointments WHERE id = $1`, [appointmentId]);
  if (!appointment) throw new SpillError("not_found", "appointment not found", { status: 404 });
  if (appointment.sync_status !== "failed") {
    throw new SpillError("advancement.sync_state", "only a failed Connect update can be sent again");
  }
  const { rows: [row] } = await db.query(
    `SELECT * FROM leadership_sync_queue WHERE appointment_id = $1 ORDER BY created_at DESC LIMIT 1`, [appointmentId]);
  if (!row) throw new SpillError("not_found", "appointment not found", { status: 404 });
  await db.query(
    `UPDATE leadership_sync_queue SET status = 'pending', attempts = 0, last_error = '', next_attempt_at = NOW(), updated_at = NOW()
      WHERE id = $1`, [row.id]);
  await db.query(
    `UPDATE leadership_appointments SET sync_status = 'pending', sync_attempts = 0, sync_last_error = '', updated_at = NOW()
      WHERE id = $1`, [appointmentId]);
  await audit(db, { actorId, action: "advancement.sync_retry",
    targetType: "person", targetId: appointment.person_id, details: { appointment: appointmentId } });
  return row;
}
