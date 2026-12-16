/* awakeguard.mjs — THE DATABASE-AWAKE GUARD. 13 December 2026.
 *
 * Nicholas's direction (13 December 2026): "can we build a hard guard that
 * prevents excessive calls?" The fault it prevents is the November–December
 * Connect burn: a non-interactive caller touching the database on a steady
 * cadence resets the database's five-minute suspend clock, so it never sleeps
 * (then: one read every five minutes, about a GB-hour an hour). The quiet
 * doors (netlify/lib/quiet.mjs) are discipline — a door that forgets, or a
 * caller whose every call genuinely proceeds, still holds the database awake.
 * The caller log (netlify/lib/callerlog.mjs) and the credit log are
 * detection. This is prevention: a guarded caller's call that is about to
 * proceed to the database passes here FIRST, and a caller over its budget is
 * answered the door's quiet/no-work answer instead, at no statement.
 *
 * WHO IS GUARDED: the non-interactive callers in AWAKE_GUARD.doors below —
 * the timer, script and sync doors of the caller registry
 * (netlify/lib/callerlog.mjs › KNOWN_CALLERS). A signed-in member's request
 * never reaches this file: those requests carry a session, not a service
 * proof, and no session action is in the list. The two signed servers'
 * sign-in quote draws are NOT guarded: they serve a person signing in on
 * another site at that moment, they are event-driven rather than a cadence,
 * and blocking one would block a sign-in. The mail sender's door
 * (mailTransport) IS guarded — which is also the integration point for the
 * on-demand mail wake (Q-1302, not yet in production): when the wake lands,
 * the sender it wakes calls this same door, so its episodes are counted
 * here like any other service caller's, and they follow real queue events
 * because the sender then runs only when woken. The mail claim path is
 * never blocked inside an open episode, and a wake fired by a genuine queue
 * event or Send Now opens one — see EPISODES.
 *
 * THE STRANDED-MAIL SWEEP (caller mailStrandedSweep, registered in
 * callerlog.mjs › KNOWN_CALLERS beside the doors above): the sweep itself
 * reads Blobs only and never reaches this guard — it fires the wake, and
 * the claims that wake causes pass the guarded mailTransport door and are
 * counted here under the sender identity, like any other wake. The sweep's
 * own firings are budget-counted in its own module with this same budget
 * shape; the registry entry is the guard's caller list naming it.
 *
 * EPISODES: the budget counts database episodes, not calls. An episode is a
 * run of calls that proceed to the database with no gap longer than
 * AWAKE_GUARD.episodeGapMs between one proceeding call and the next — a
 * burst or a drain (fifty messages claimed and reported inside a few
 * minutes) is ONE episode however many calls it takes, while a steady
 * five-minute cadence starts a new episode on every call and trips the
 * budget inside the first hour. Calls answered from a quiet note never
 * proceed, so they are never counted and never refused: the guard is
 * consulted only on the way past the quiet answer.
 *
 * THE GUARD ITSELF RUNS NO SQL. Its counter is a note in the quiet handlers'
 * own Blobs store (key awake/<hash of caller identity + door>), read and
 * written through netlify/lib/quiet.mjs's store, exactly as the caller log
 * is kept. Without Blobs (the local database, the suites without a seam,
 * Blobs failing) the guard cannot tell and lets the call proceed exactly as
 * before — a guard that cannot read its counter must not become an outage,
 * the spending ceiling's own rule. Two instances racing can each read the
 * note before either writes, so a budget can be overshot by the calls in
 * flight at once; it cannot be overshot by a cadence, which is the fault
 * this exists to stop.
 *
 * ON BREACH: the router answers the door's quiet/no-work answer
 * (guardAnswer below), records
 * the refusal in the Caller Log with the caller ID and the episode count
 * (netlify/lib/callerlog.mjs › recordGuardRefusal — the owner-visible alert
 * for caller events; the mail-queue alert paths write to the database, so
 * using one here would wake the very thing the refusal exists to let
 * sleep), and records the firing in the credit log as a firing that cost
 * no database wake. Nothing about the quiet doors' own behaviour changes.
 */

import crypto from "node:crypto";
import { quietStore, quietNow } from "./quiet.mjs";
import { identityOf } from "./callerlog.mjs";

/* THE ONE NAMED PLACE for the guard's budget and caller list (Nicholas's
   ruling, 13 December 2026, this build's brief). Connect has no editor
   surface for door budgets — the caller registry beside it in
   netlify/lib/callerlog.mjs is likewise a named constant changed in a
   deploy — so the budget lives here, as a constant, pointed at by that
   ruling: change the numbers here and nowhere else.
     maxEpisodesPerHour  database episodes per caller per rolling hour.
     episodeGapMs        a longer gap between proceeding calls starts a
                         new episode; five minutes, the database's own
                         suspend window, so a caller on that cadence can
                         never hide inside one episode.
     doors               the guarded non-interactive callers, by action. */
export const AWAKE_GUARD = Object.freeze({
  maxEpisodesPerHour: 6,
  windowMs: 60 * 60 * 1000,
  episodeGapMs: 5 * 60 * 1000,
  doors: Object.freeze([
    "mailTransport", "ingestNewsletter", "registerEmailSend", "markEmailSent",
    "volBackup", "formSyncPush", "policySyncMappings", "policySyncFromDoc",
    "spillAccountFeed", "spillResourceExport", "spillTrainingEvents",
  ]),
});

export const guardedDoor = (action) => AWAKE_GUARD.doors.includes(String(action || ""));

/* The counter note's key: the caller's identity (callerlog.mjs ›
   identityOf — the stated ID, else door and proof fingerprint) and its
   door, hashed, so no caller ID or key material is a Blobs key. */
const noteKey = (id) =>
  "awake/" + crypto.createHash("sha256").update(identityOf(id) + "|" + id.action).digest("hex").slice(0, 32);

async function readNote(id) {
  const s = quietStore();
  if (!s) return undefined;
  try { return (await s.get(noteKey(id), { type: "json" })) || null; }
  catch { return undefined; }
}

async function writeNote(id, note) {
  const s = quietStore();
  if (!s) return false;
  try { await s.setJSON(noteKey(id), note); return true; } catch { return false; }
}

/* The episodes still inside the rolling window, oldest first. */
const liveEpisodes = (note, t) =>
  ((note && Array.isArray(note.episodes)) ? note.episodes : []).filter((e) => Number.isFinite(e) && t - e < AWAKE_GUARD.windowMs);

/* The owner's/test read of one caller's guard note: its live episode count
   and refusal count. Blobs only, like everything in this file. */
export async function guardState(id, atMs) {
  const t = Number.isFinite(atMs) ? atMs : quietNow();
  const note = await readNote(id);
  if (note === undefined) return { episodes: 0, refusals: 0, unknown: true };
  return {
    episodes: liveEpisodes(note, t).length,
    refusals: (note && Number(note.refusals)) || 0,
    lastEpisodeAt: (note && note.lastEpisodeAt) || null,
    lastRefusalAt: (note && note.lastRefusalAt) || null,
  };
}

/* A guarded call is about to proceed to the database: may it, and does it
   open a new episode? Answers { allowed, episodes } — episodes is the
   caller's live episode count after this call is counted (on a refusal,
   the count that refused it). Blobs only; never throws; an unreadable
   counter allows the call (see the header). */
export async function guardProceed(id, atMs) {
  try {
    const t = Number.isFinite(atMs) ? atMs : quietNow();
    const note = await readNote(id);
    if (note === undefined) return { allowed: true, episodes: 0, unknown: true };
    const episodes = liveEpisodes(note, t);
    const last = episodes.length ? episodes[episodes.length - 1] : null;
    const inside = last !== null && t - last <= AWAKE_GUARD.episodeGapMs;
    if (inside) {
      /* The same episode: the call proceeds, the count does not move. The
         note is rewritten with the episode's latest call time, so the
         episode stays open while the burst or drain continues. */
      episodes[episodes.length - 1] = t;
      await writeNote(id, { ...note, episodes, lastEpisodeAt: new Date(t).toISOString() });
      return { allowed: true, episodes: episodes.length, episode: "open" };
    }
    if (episodes.length >= AWAKE_GUARD.maxEpisodesPerHour) {
      await writeNote(id, {
        ...note, episodes,
        refusals: ((note && Number(note.refusals)) || 0) + 1,
        lastRefusalAt: new Date(t).toISOString(),
      });
      return { allowed: false, episodes: episodes.length };
    }
    episodes.push(t);
    await writeNote(id, { ...note, episodes, lastEpisodeAt: new Date(t).toISOString() });
    return { allowed: true, episodes: episodes.length, episode: "new" };
  } catch {
    return { allowed: true, episodes: 0, unknown: true };
  }
}

/* THE BREACH ANSWER: the door's quiet/no-work answer, given by the router
   instead of the run. For the mail door it is the run's own nothing-to-do
   shapes — a check that finds nothing due, a claim handed no emails, an
   acknowledgement for the reporting operations (a claim left unreported is
   recovered by the sender's own unsettled sweep, exactly as a claim whose
   sender died is). For the other guarded doors it is the refusal those
   doors already give when they are off or the caller is unverified
   ("Unknown action.": volBackup's off answer, the SPILL doors' UNKNOWN,
   the form sync's and policy doors' refusals in their own words) — a
   caller told no learns nothing it could use, and does no work. */
export function guardAnswer(action, body) {
  const op = String((body && body.op) || "");
  if (String(action || "") === "mailTransport") {
    if (op === "claim") return { ok: true, lease: "", emails: [] };
    if (op === "check") {
      return { ok: true, paused: { welcome: false, announce: false }, due: 0, unsettled: 0,
               held: false, volunteer: { on: false, sending: false, problem: "" } };
    }
    return { ok: true };
  }
  return { ok: false, error: "Unknown action." };
}
