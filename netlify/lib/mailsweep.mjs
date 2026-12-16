/* mailsweep.mjs — THE STRANDED-MAIL SWEEP. 13 December 2026.
 *
 * Nicholas's ruling (13 December 2026): "Allow one timed sweep for stranded mail
 * only" — the one timed exception to the no-timers rule, granted for this door
 * alone. The mail wake (netlify/lib/mailwake.mjs) batches queue events and checks
 * the batch's age only when a later queue event arrives, so a lone message on an
 * idle site could wait without bound: nothing was left that would ever look.
 * This sweep is that look, and nothing more:
 *
 *   - It runs every thirty minutes (netlify/functions/mail-stranded-sweep.mjs)
 *     and reads ONLY the wake's batch note in the quiet store (mailwake/batch).
 *     The quiet path — no batch, or a batch still inside its wait — runs no
 *     database statement and fires no wake: this file imports no database module
 *     at all, and ops/mail-stranded-sweep.test.mjs scans this source to keep it
 *     that way.
 *   - A batch is STRANDED when its oldest due message has waited
 *     STRANDED_AFTER_MS — thirty minutes: the wake's fifteen-minute window plus
 *     a like margin. Only then does the sweep fire the normal wake,
 *     wakeMailSenderNow, which closes the batch and drains it run after run per
 *     the drain build. (Connect's sender claims directly; there is no send-pace
 *     window on this side, so no database handle is needed here — SPILL's twin
 *     sweep passes one for its pace window, under Nicholas's ruling of
 *     13 December 2026: "Wakes may open the send window when mail is due".)
 *   - The batch note carries { firstQueuedAt, count } (netlify/lib/mailwake.mjs),
 *     firstQueuedAt being when the oldest counted message queued. A due stamp
 *     (oldestDueAt / dueAt), if a later wake build writes one, is read in
 *     preference, so mail counted before its time can never make the sweep fire
 *     early.
 *
 * THE GUARD. The sweep is a non-interactive caller (SWEEP_CALLER_ID, registered
 * as a door in netlify/lib/callerlog.mjs › KNOWN_CALLERS, everyMin 30) and the
 * database-awake guard's budget applies to it: before a firing,
 * guardEpisode below counts it as an episode in the quiet store — the guard's
 * own shape (at most 6 episodes per rolling hour; a call at least 5 minutes
 * after the last one starts a new episode) — and a firing that would start an
 * episode over the budget is refused: no wake, the refusal beaten below and
 * counted in the guard state. A stranded queue retried every thirty minutes is
 * two episodes an hour and never refused; the budget bites only if this door's
 * cadence were ever set wrong. The numbers mirror the SPILL guard's
 * (netlify/lib/db-awake-guard.mjs there, on its own branch; the Connect guard
 * branch, connect-db-awake-guard-2026-12-13, carries the same budget): when it
 * lands in the same set, its caller list gains this caller ID, and this counter
 * stays as the sweep's second line.
 *
 * UNCONFIGURED (adversarial review finding S7): when the wake cannot fire at
 * all — MAIL_SENDER_WAKE_URL or MAIL_TRANSPORT_KEY unset — the wake itself
 * keeps no state and says nothing, so mail could strand in total silence. The
 * sweep instead records an owner-visible "unconfigured" beat on every run (the
 * hb/mailsweep note the Email pane and Health read the wake's beats from), so
 * the state is named until the address is set at publish.
 *
 * A sweep never throws: every outcome is beaten and answered as a small
 * result. A wake fired for mail a hand run of the sender already sent is
 * harmless — the sender claims only what is due — and it closes the stale
 * batch note, which is the note healed. */

import { beat, quietStore } from "./quiet.mjs";
import { wakeMailSenderNow } from "./mailwake.mjs";

/* The caller this door states in the Caller Log (callerlog.mjs › KNOWN_CALLERS). */
export const SWEEP_CALLER_ID = "mailStrandedSweep";
/* A batch is stranded once its oldest due message has waited this long: the
   wake's fifteen-minute window plus a like margin. */
export const STRANDED_AFTER_MS = 30 * 60 * 1000;
/* The wake's batch note key (mailwake.mjs keeps its state under the same key;
   it is not exported there, so the key is named here as the wire constant it is). */
const BATCH_KEY = "mailwake/batch";
const GUARD_KEY = "mailsweep/guard";
const BEAT_COMPONENT = "mailsweep";

/* The database-awake guard's budget, mirrored (see THE GUARD above). */
export const SWEEP_GUARD = Object.freeze({
  maxEpisodesPerHour: 6,
  episodeGapMs: 5 * 60 * 1000,
  windowMs: 60 * 60 * 1000,
});

const emptyGuard = () => ({ episodes: [], lastDbAt: 0, breaches: 0, lastBreachAt: 0 });

/* Count one firing against the guard budget, before it fires. { allowed,
   episodes } — allowed is true whenever the guard cannot tell (the store
   failed), exactly as the guard itself fails open. A refused firing is counted
   as a breach in the guard state; an allowed one records the episode (a firing
   inside the gap joins the open episode, so a burst counts once). Blobs only. */
async function guardEpisode(s, t) {
  let state = null;
  try { state = await s.get(GUARD_KEY, { type: "json" }); } catch { return { allowed: true, episodes: 0, unknown: true }; }
  const st = state && Array.isArray(state.episodes) ? { ...emptyGuard(), ...state } : emptyGuard();
  const episodes = st.episodes.filter((at) => Number(at) > t - SWEEP_GUARD.windowMs);
  const startsEpisode = !st.lastDbAt || t - st.lastDbAt >= SWEEP_GUARD.episodeGapMs;
  if (startsEpisode && episodes.length >= SWEEP_GUARD.maxEpisodesPerHour) {
    try { await s.setJSON(GUARD_KEY, { episodes, lastDbAt: st.lastDbAt, breaches: st.breaches + 1, lastBreachAt: t }); } catch { /* the refusal below still stands */ }
    return { allowed: false, episodes: episodes.length, unknown: false };
  }
  try {
    await s.setJSON(GUARD_KEY, {
      episodes: startsEpisode ? [...episodes, t] : episodes,
      lastDbAt: t,
      breaches: st.breaches,
      lastBreachAt: st.lastBreachAt,
    });
  } catch { /* counting failed; the firing is the point */ }
  return { allowed: true, episodes: episodes.length + (startsEpisode ? 1 : 0), unknown: false };
}

/* One sweep. `now` is injectable for the suites. Never throws. */
export async function runStrandedMailSweep({ now = Date.now() } = {}) {
  try {
    const url = String(process.env.MAIL_SENDER_WAKE_URL || "").trim();
    const key = process.env.MAIL_TRANSPORT_KEY || "";
    if (!url || !key) {
      await beat(BEAT_COMPONENT, { ok: false, unconfigured: true });
      return { fired: false, reason: "unconfigured" };
    }
    const s = quietStore();
    if (!s) {
      /* No store, no batching: queue events fire the wake at once in that
         world, so no batch exists to strand. */
      await beat(BEAT_COMPONENT, { ok: true, stranded: false, unknown: true });
      return { fired: false, reason: "unknown" };
    }
    let batch = null;
    try {
      batch = await s.get(BATCH_KEY, { type: "json" });
    } catch {
      await beat(BEAT_COMPONENT, { ok: true, stranded: false, unknown: true });
      return { fired: false, reason: "unknown" };
    }
    const open = !!batch && Number(batch.count) > 0 && Number.isFinite(batch.firstQueuedAt) && Number(batch.firstQueuedAt) > 0;
    const dueSince = open ? Number(batch.oldestDueAt ?? batch.dueAt ?? batch.firstQueuedAt) : 0;
    const waitedMs = open && dueSince > 0 ? now - dueSince : 0;
    if (!open || !(dueSince > 0) || waitedMs < STRANDED_AFTER_MS) {
      await beat(BEAT_COMPONENT, { ok: true, stranded: false, waitingMs: open ? waitedMs : 0 });
      return { fired: false, reason: open ? "waiting" : "no-batch" };
    }
    const guard = await guardEpisode(s, now);
    if (!guard.allowed) {
      await beat(BEAT_COMPONENT, { ok: false, stranded: true, guardRefused: true, episodes: guard.episodes });
      return { fired: false, reason: "guard" };
    }
    const drained = await wakeMailSenderNow();
    await beat(BEAT_COMPONENT, { ok: drained, stranded: true, fired: true, rows: Number(batch.count), waitedMs });
    return { fired: true, drained };
  } catch (e) {
    try { await beat(BEAT_COMPONENT, { ok: false, error: String((e && e.message) || e).slice(0, 200) }); } catch { /* the answer below still stands */ }
    return { fired: false, reason: "error" };
  }
}
