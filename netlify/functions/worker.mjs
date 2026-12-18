/* Scheduled work (reminders, lease expiry, intranet account and resource sync, readiness write-back,
 * tombstone enforcement, housekeeping). Does nothing unless SPILL_SCHEDULER_ENABLED is on, so a
 * fresh deploy never starts reminders or other mail before the owner enables it. Until then the
 * intranet sync alone runs (sync.mjs: every half hour, 09:00–21:00 Madison, while the portal is in use), which
 * queues no mail. Sending is not done here: the Mail Transport Apps Script claims messages through /api/service.
 * Every run marks activity (lib/quiet.mjs), so a check-in answered without the database never hides its work.
 *
 * The tick itself stays at five minutes, but most ticks now end before the database is touched
 * (NC-1, ruled 21 November 2026): each finished run leaves a due note in Blobs (lib/domain/worker.mjs
 * › refreshDueNote) naming when its next piece of work comes due — with no event due, the note
 * carries no moment at all (the worker fully on-demand, Nicholas, 8 December 2026) — and a tick
 * that finds that moment still ahead, or no moment at all, with no
 * write anywhere in the portal since (the activity token unchanged), answers at once. The run's
 * own activity mark is settled with the note (lib/domain/worker.mjs › finishRunNote), so the mark
 * does not spoil it; a write by anyone else still does. Any doubt — no Blobs, no note, a token
 * that moved or was never stamped — runs exactly as before, so the note can only ever skip a
 * wake that had nothing to do. */

import "../lib/domain/assignments.mjs";
import "../lib/domain/packages.mjs";
import "../lib/domain/practice.mjs";
import "../lib/domain/applicants.mjs";
import "../lib/domain/claim-reminders.mjs";
import { config as spillConfig } from "../lib/config.mjs";
import { runAll, finishRunNote } from "../lib/domain/worker.mjs";
import { noteOf, activity } from "../lib/quiet.mjs";
import { recordCaller } from "../lib/caller-log.mjs";
import { guardDbEpisode } from "../lib/db-awake-guard.mjs";

export default async () => {
  await recordCaller({ action: "worker.tick", callerId: "netlify-worker", token: "", userAgent: "" });
  if (!spillConfig().schedulerEnabled || spillConfig().maintenance) return new Response("scheduler disabled", { status: 200 });
  /* The due gate (NC-1): skip only on positive evidence there is nothing to do — a due note whose
   * moment is still ahead, or which carries no moment at all, AND an activity token that has not
   * moved since the note was written. */
  try {
    const due = await noteOf("worker-due");
    if (due && (due.nextDue == null || Number(due.nextDue) > Date.now())) {
      const token = await activity();
      if (token !== undefined && due.token !== undefined && String(token) === String(due.token)) {
        return new Response("nothing due yet", { status: 200 });
      }
    }
  } catch { /* no Blobs, no note: run, as before */ }
  /* The database-awake guard (lib/db-awake-guard.mjs): a tick the due gate let
   * through is about to run database work, so its episode is counted here, Blobs
   * only, before any statement. Over budget, the tick answers quiet — the same
   * no-work answer as the due gate's — and the refusal is recorded in the
   * Caller Log. A tick the due gate already answered counted no episode. */
  const guard = await guardDbEpisode("netlify-worker");
  if (!guard.allowed) {
    await recordCaller({ action: "db-awake-guard.refused", callerId: "netlify-worker", token: "", userAgent: "" });
    return new Response("nothing due yet", { status: 200 });
  }
  let results, ran = false;
  try {
    results = await runAll();
    ran = true;
  } finally {
    /* The run's activity mark and its due note are settled together (finishRunNote): the mark's
     * fresh token must not spoil the note the run just left. A run that threw does not seal. */
    await finishRunNote({ seal: ran });
  }
  return new Response(JSON.stringify({ ok: true, results }), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "*/5 * * * *" };
