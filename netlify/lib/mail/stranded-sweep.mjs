/* THE STRANDED-MAIL SWEEP (Nicholas, 13 December 2026: "Allow one timed sweep for
 * stranded mail only").
 *
 * The one timed exception to the no-timers rule, granted for this door alone. The mail
 * wake (mail/wake.mjs) batches queue events and checks the batch's age only when a later
 * queue event arrives, so a lone message on an idle site — SPILL on an intake break, a
 * Friday-evening submission — could wait without bound: nothing was left that would ever
 * look. This sweep is that look, and nothing more:
 *
 *   - It runs every thirty minutes (functions/mail-sweep.mjs) and reads ONLY the wake's
 *     batch note in Blobs (lib/quiet.mjs state notes). The quiet path — no batch, or a
 *     batch still inside its wait — runs zero database statements and fires no wake;
 *     test/mail-stranded-sweep.test.mjs proves it with a counting database handle that
 *     is never even created.
 *   - A batch is STRANDED when its oldest due message has waited STRANDED_AFTER_MS —
 *     thirty minutes: the wake's fifteen-minute window plus the same margin the re-based
 *     mail.transport alert (domain/alerts.mjs, SILENT_MINUTES) already waits before it
 *     calls mail late. Only then does the sweep fire the normal wake,
 *     wakeMailTransportNow, which drains per the drain build; the sweep hands it a
 *     database handle — created only on this path — so the drain can open the send
 *     pace's window before each wake, exactly as a Send Now press's drain does.
 *   - The batch note carries { openedAt, count } (mail/wake.mjs); openedAt is when the
 *     oldest counted message queued. A due stamp (oldestDueAt / dueAt), if a later wake
 *     build writes one, is read in preference, so future-dated mail counted early can
 *     never make the sweep fire before the message is due.
 *
 * THE GUARD. The sweep is a non-interactive caller (SWEEP_CALLER_ID, registered in
 * lib/caller-log.mjs › KNOWN_CALLERS) and the database-awake guard's budget applies to
 * it: before a firing touches the database, sweepGuardEpisode counts the firing as an
 * episode in Blobs — the guard's own shape (lib/db-awake-guard.mjs, on its own branch:
 * at most 6 episodes per rolling hour, a call at least 5 minutes after the last one
 * starts a new episode) — and a firing that would start an episode over the budget is
 * refused: no wake, no database, the refusal beaten below and counted in the guard
 * state. A stranded queue retried every thirty minutes is two episodes an hour and
 * never refused; the budget bites only if this door's cadence were ever set wrong.
 * When the guard branch lands in the same set, its DB_AWAKE_GUARD.callers list gains
 * this caller ID and the doors guard the wake's claims as mail-transport regardless;
 * this counter is the sweep's own budget until then, and stays as its second line.
 *
 * UNCONFIGURED (adversarial review finding S7): when the wake cannot fire at all — no
 * SPILL_MAIL_WAKE_URL, a transport that is not the Apps Script one, or no live key —
 * the wake itself keeps no state and says nothing, so mail could strand in total
 * silence. The sweep instead records an owner-visible "unconfigured" beat on every run
 * (the hb/ note Health reads), so the state is named until the address is set.
 *
 * A sweep never throws and never fails anything: every outcome is beaten to
 * SWEEP_COMPONENT and answered as a small result. A wake fired for mail a hand run of
 * the transport already sent is harmless — the run it starts claims only what is due —
 * and it closes the stale batch note, which is the note healed. */

import { config } from "../config.mjs";
import { beat, stateNote, setStateNote } from "../quiet.mjs";
import { errTag } from "../errors.mjs";
import { liveTransportKey, wakeMailTransportNow } from "./wake.mjs";

/* The caller this door states in the Caller Log (lib/caller-log.mjs › KNOWN_CALLERS). */
export const SWEEP_CALLER_ID = "mailStrandedSweep";
/* The beat Health reads for this door (hb/<component> in the quiet store). */
export const SWEEP_COMPONENT = "apps-script.mail-transport.stranded-sweep";
/* A batch is stranded once its oldest due message has waited this long: the wake's
 * fifteen-minute window plus the mail.transport alert's thirty-minute margin. */
export const STRANDED_AFTER_MS = 30 * 60 * 1000;
/* The wake's batch note key (mail/wake.mjs keeps its state under the same key; it is
 * not exported there, so the key is named here as the wire constant it is). */
const BATCH_KEY = "mail-wake-batch";
const GUARD_KEY = "mail-stranded-sweep-guard";

/* The database-awake guard's budget, mirrored (see THE GUARD above): the numbers live
 * in lib/db-awake-guard.mjs › DB_AWAKE_GUARD on the guard branch; if they ever change
 * there, they change here in the same set. */
export const SWEEP_GUARD = {
  maxEpisodesPerHour: 6,
  episodeGapMs: 5 * 60 * 1000,
  windowMs: 60 * 60 * 1000,
};

const emptyGuard = () => ({ episodes: [], lastDbAt: 0, breaches: 0, lastBreachAt: 0 });

/* Count one firing against the guard budget, before it touches the database.
 * { allowed, episodes } — allowed is true whenever the guard cannot tell (no Blobs),
 * exactly as the guard itself fails open. A refused firing is counted as a breach in
 * the guard state; an allowed one records the episode (a firing inside the gap joins
 * the open episode and refreshes it, so a burst counts once). Blobs only. */
export async function sweepGuardEpisode(now) {
  const state = await stateNote(GUARD_KEY);
  if (state === undefined) return { allowed: true, episodes: 0, unknown: true };
  const s = state && Array.isArray(state.episodes) ? { ...emptyGuard(), ...state } : emptyGuard();
  const episodes = s.episodes.filter((at) => Number(at) > now - SWEEP_GUARD.windowMs);
  const startsEpisode = !s.lastDbAt || now - s.lastDbAt >= SWEEP_GUARD.episodeGapMs;
  if (startsEpisode && episodes.length >= SWEEP_GUARD.maxEpisodesPerHour) {
    await setStateNote(GUARD_KEY, { episodes, lastDbAt: s.lastDbAt, breaches: s.breaches + 1, lastBreachAt: now });
    return { allowed: false, episodes: episodes.length, unknown: false };
  }
  await setStateNote(GUARD_KEY, {
    episodes: startsEpisode ? [...episodes, now] : episodes,
    lastDbAt: now,
    breaches: s.breaches,
    lastBreachAt: s.lastBreachAt,
  });
  return { allowed: true, episodes: episodes.length + (startsEpisode ? 1 : 0), unknown: false };
}

/* Could the wake fire at all? The wake's own readiness (mail/wake.mjs › wakeReady,
 * not exported): the address set, the Apps Script transport, a live key. */
function wakeConfigured() {
  const cfg = config();
  return !!(cfg.mailWakeUrl && cfg.mailTransport === "apps_script" && liveTransportKey(cfg));
}

/* One sweep. `makeDb` is called only on the stranded path, after the guard allows the
 * firing, to create the database handle the drain opens the send window with; tests
 * pass a counting handle (or none) and a fetch stand-in. Never throws. */
export async function runStrandedMailSweep({ fetchImpl = fetch, now = Date.now(), sleepImpl, db = null, makeDb = null } = {}) {
  try {
    if (!wakeConfigured()) {
      await beat(SWEEP_COMPONENT, { ok: false, unconfigured: true });
      return { fired: false, reason: "unconfigured" };
    }
    const batch = await stateNote(BATCH_KEY);
    if (batch === undefined) {
      await beat(SWEEP_COMPONENT, { ok: true, stranded: false, unknown: true });
      return { fired: false, reason: "unknown" };
    }
    const open = !!batch && Number(batch.count) > 0 && Number(batch.openedAt) > 0;
    const dueSince = open ? Number(batch.oldestDueAt ?? batch.dueAt ?? batch.openedAt) : 0;
    const waitedMs = open && dueSince > 0 ? now - dueSince : 0;
    if (!open || !(dueSince > 0) || waitedMs < STRANDED_AFTER_MS) {
      await beat(SWEEP_COMPONENT, { ok: true, stranded: false, waitingMs: open ? waitedMs : 0 });
      return { fired: false, reason: open ? "waiting" : "no-batch" };
    }
    const guard = await sweepGuardEpisode(now);
    if (!guard.allowed) {
      await beat(SWEEP_COMPONENT, { ok: false, stranded: true, guardRefused: true, episodes: guard.episodes });
      return { fired: false, reason: "guard" };
    }
    let dbh = db;
    if (!dbh && makeDb) { try { dbh = await makeDb(); } catch { dbh = null; } }
    const drained = await wakeMailTransportNow({ fetchImpl, sleepImpl, ...(dbh ? { db: dbh } : {}) });
    await beat(SWEEP_COMPONENT, { ok: drained, stranded: true, fired: true, count: Number(batch.count), waitedMs });
    return { fired: true, drained };
  } catch (e) {
    try { await beat(SWEEP_COMPONENT, { ok: false, error: errTag(e) }); } catch { /* the answer below still stands */ }
    return { fired: false, reason: "error" };
  }
}
