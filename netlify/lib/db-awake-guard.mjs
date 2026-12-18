/* THE DATABASE-AWAKE GUARD — prevention, not detection (Nicholas, 13 December 2026:
 * "can we build a hard guard that prevents excessive calls?").
 *
 * The fault it stops: a non-interactive caller (a timer, a service script, a wake) that
 * reaches the database on a steady cadence resets the database's five-minute suspend
 * clock on every call, so the database never sleeps — the November–December burn was
 * one read every five minutes, about a GB-hour an hour. The Caller Log
 * (lib/caller-log.mjs) only records that; the quiet doors (lib/quiet.mjs) only answer
 * the calls that happen to find nothing. This guard stops the episodes themselves.
 *
 * Every non-interactive door passes here BEFORE any database statement:
 *   - the signed service door (lib/router.mjs › handleService), once the caller's
 *     signature has checked out locally and its quiet answer has missed, just before
 *     the schema check that is that door's first database statement;
 *   - the scheduled worker (functions/worker.mjs), after its due gate answers the
 *     ticks that have nothing to do, just before the run;
 *   - the intranet sync (functions/sync.mjs), after its gate, just before the run.
 * A signed-in person's request never passes here: handleAction has no guard call,
 * and no door in this file is reachable from one.
 *
 * The guard's own path is Blobs only — it reads and writes one small counter
 * document per caller in its own store and runs zero database statements. Without
 * Blobs, or when Blobs fails, the guard cannot count, so it lets the call through
 * exactly as the quiet doors do: a Blobs outage must not stop mail or syncs, and
 * the failure is logged, never answered to the caller.
 *
 * AN EPISODE is one stretch of database work: a call that proceeds to the database
 * when the caller's last database call was at least EPISODE_GAP_MS ago starts a new
 * episode; calls inside the gap join the open episode and refresh it, so a burst —
 * fifty queued messages waking the transport five times inside a few minutes —
 * counts once, while a caller returning every five minutes starts a new episode
 * every time and trips the budget inside its first hour.
 *
 * ON BREACH the door answers quiet — the same no-work answer a quiet door gives
 * (for a service op, its calm empty shape where one is known) — the refusal is
 * recorded in the Caller Log under the action "db-awake-guard.refused" with the
 * caller's episode count in the guard state below, and guardStatus() carries the
 * breach to the owner's Who Is Calling view (actions/admin.mjs › ops.callers):
 * SPILL's existing owner-visible alert path for callers, reached without a database
 * statement of the guard's own.
 *
 * MAIL WAKE: the wake caller ("mail-wake", netlify/lib/mail/wake.mjs on branch
 * spill-mail-wake-2026-12-13, built but not yet in production) is in the caller
 * list below from the start. Wake-driven claims already pass this guard as
 * "mail-transport" at the service door. When the wake build lands, its fireWake
 * must call guardDbEpisode("mail-wake") before openWindowNow — its one database
 * write per wake — and skip the wake when the answer is blocked; a wake is fired
 * only by a genuine queue event or a Send Now press, so in legitimate use its
 * episodes follow real queue events and stay far under the budget, and a Send Now
 * press is never blocked by this guard at the portal door (only the wake's own
 * episode is counted, at the wake).
 *
 * CONFIGURATION lives in DB_AWAKE_GUARD below — the one named place for the budget
 * and the guarded caller list (Nicholas's ruling, 13 December 2026). It is a named
 * constant, not an editor setting, on purpose: SPILL's editor settings are read
 * from the database (lib/settings.mjs › getSetting), and this guard must decide
 * before any database statement runs. The doors guard every caller ID they
 * resolve, known or not; the list names the callers known today, so a new
 * non-interactive caller is added here when it is registered in
 * lib/caller-log.mjs › KNOWN_CALLERS. */

import { getStore } from "@netlify/blobs";
import { cleanCallerId } from "./caller-log.mjs";
import { errTag } from "./errors.mjs";

export const DB_AWAKE_GUARD = {
  /* At most this many database episodes per caller per rolling hour. */
  maxEpisodesPerHour: 6,
  /* A call at least this long after the caller's last database call starts a new episode. */
  episodeGapMs: 5 * 60 * 1000,
  /* The rolling window episodes are counted over. */
  windowMs: 60 * 60 * 1000,
  /* The non-interactive callers known today (see the header: doors guard every
   * caller ID they resolve; this list is the registry, kept beside the budget). */
  callers: ["netlify-worker", "netlify-sync", "mail-transport", "mail-wake", "mailStrandedSweep", "workbook-sync", "identity-sync", "unknown"],
};

const STORE = "spill-db-awake-guard";
const keyFor = (callerId) => `guard/${encodeURIComponent(callerId)}`;

/* Tests: useDbAwakeGuard({ store, now }) puts an in-memory store and a clock in place. */
let seam = null;
export function useDbAwakeGuard(s) { seam = s || null; }
const now = () => (seam && seam.now ? seam.now() : Date.now());

function store() {
  if (seam) return seam.store || null;
  try { return getStore({ name: STORE, consistency: "strong" }); } catch { return null; }
}

const empty = () => ({ episodes: [], lastDbAt: 0, breaches: 0, lastBreachAt: 0 });

async function readState(s, callerId) {
  try {
    const v = await s.get(keyFor(callerId), { type: "json" });
    if (v == null) return empty(); // no counter yet: a first call, not a failure
    if (v && Array.isArray(v.episodes)) return { ...empty(), ...v };
  } catch (e) { console.error("db-awake-guard read:", errTag(e)); }
  return null; // cannot tell: Blobs failed, or the stored value is unusable
}

const inWindow = (state, t) => state.episodes.filter((at) => at > t - DB_AWAKE_GUARD.windowMs);

/* Would a database call by this caller, now, start an episode over the budget?
 * Read-only: { blocked, episodes } — episodes is the count in the rolling window.
 * blocked is false whenever the guard cannot tell (no Blobs, or Blobs failed). */
export async function guardCheck(callerId) {
  const s = store();
  if (!s) return { blocked: false, episodes: 0, unknown: true };
  const id = cleanCallerId(callerId) || "unknown";
  const state = await readState(s, id);
  if (!state) return { blocked: false, episodes: 0, unknown: true };
  const t = now();
  const episodes = inWindow(state, t);
  const startsEpisode = !state.lastDbAt || t - state.lastDbAt >= DB_AWAKE_GUARD.episodeGapMs;
  return { blocked: startsEpisode && episodes.length >= DB_AWAKE_GUARD.maxEpisodesPerHour, episodes: episodes.length, unknown: false };
}

/* A call is about to proceed to the database: count it, or refuse it.
 * { allowed: true, episode } — episode says whether this call opened a new one.
 * { allowed: false, episodes, breaches } — the budget is spent; the caller must be
 * answered quiet and must not touch the database. A refusal is written to the
 * guard state here; the door records it in the Caller Log and answers. */
export async function guardDbEpisode(callerId) {
  const s = store();
  if (!s) return { allowed: true, episode: false, unknown: true };
  const id = cleanCallerId(callerId) || "unknown";
  const state = await readState(s, id);
  if (!state) return { allowed: true, episode: false, unknown: true };
  const t = now();
  const episodes = inWindow(state, t);
  const startsEpisode = !state.lastDbAt || t - state.lastDbAt >= DB_AWAKE_GUARD.episodeGapMs;
  if (startsEpisode && episodes.length >= DB_AWAKE_GUARD.maxEpisodesPerHour) {
    const next = { episodes, lastDbAt: state.lastDbAt, breaches: (state.breaches || 0) + 1, lastBreachAt: t };
    try { await s.setJSON(keyFor(id), next); } catch (e) { console.error("db-awake-guard write:", errTag(e)); }
    console.error(JSON.stringify({ event: "db-awake-guard.refused", callerId: id, episodes: episodes.length, breaches: next.breaches, at: new Date(t).toISOString() }));
    return { allowed: false, episodes: episodes.length, breaches: next.breaches };
  }
  const next = { episodes: startsEpisode ? [...episodes, t] : episodes, lastDbAt: t, breaches: state.breaches || 0, lastBreachAt: state.lastBreachAt || 0 };
  try { await s.setJSON(keyFor(id), next); } catch (e) { console.error("db-awake-guard write:", errTag(e)); }
  return { allowed: true, episode: startsEpisode, episodes: next.episodes.length };
}

/* Every guarded caller's standing, for the owner's view (ops.callers). Blobs only. */
export async function guardStatus() {
  const s = store();
  if (!s) return [];
  let keys = [];
  try { keys = (await s.list({ prefix: "guard/" })).blobs.map((b) => b.key); } catch { return []; }
  const t = now();
  const out = [];
  for (const key of keys.slice(0, 50)) {
    const state = await readState(s, decodeURIComponent(key.slice("guard/".length)));
    if (!state) continue;
    out.push({
      callerId: decodeURIComponent(key.slice("guard/".length)),
      episodesLastHour: inWindow(state, t).length,
      maxEpisodesPerHour: DB_AWAKE_GUARD.maxEpisodesPerHour,
      breaches: state.breaches || 0,
      lastBreachAt: state.lastBreachAt ? new Date(state.lastBreachAt).toISOString() : null,
      lastDbAt: state.lastDbAt ? new Date(state.lastDbAt).toISOString() : null,
    });
  }
  return out.sort((a, b) => (b.breaches - a.breaches) || (b.episodesLastHour - a.episodesLastHour));
}

/* The quiet (no-work) answer for a service op whose caller is over budget: the
 * calm empty shape the op's own quiet answer gives where one is known, so the
 * caller reads it exactly as it reads a nothing-to-do answer; any other op gets
 * the bare quiet marker. Breach answers never claim work was done. */
const QUIET_REPLIES = {
  "mail.claim": () => ({ messages: [] }),
  "mail.uncertainList": () => ({ messages: [] }),
  "sync.pull": (body) => ({ cursor: String(Number(body && body.cursor) || 0), more: false, changes: [] }),
  "files.pending": () => ({ files: [], more: false }),
  "identity.pull": (body) => ({ cursor: String(Number(body && body.cursor) || 0), more: false, changes: [] }),
  "identity.tombstones": (body) => ({ purged: [], cursor: String(Number(body && body.cursor) || 0), more: false }),
  "identity.ledger": (body) => ({ purges: [], cursor: String(Number(body && body.cursor) || 0), more: false }),
  "sync.heartbeat": () => ({}),
  "sync.ack": () => ({}),
  "identity.ack": () => ({}),
  ping: () => ({}),
};
export function guardedQuietReply(op, body) {
  const make = QUIET_REPLIES[String(op || "")];
  return { quiet: true, guarded: true, ...(make ? make(body || {}) : {}) };
}
