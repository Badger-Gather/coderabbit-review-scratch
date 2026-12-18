/* WAKING THE MAIL TRANSPORT, IN BATCHES (on demand, Nicholas, 13 December 2026).
 *
 * The Mail Transport (apps-script/mail-transport, live 13.6.0) has no clock triggers: it runs
 * only when this backend wakes it. Queueing mail one message at a time would wake it once per
 * message, so queue events are batched (Nicholas, 13 December 2026): the first event opens a
 * batch, later events join it, and one wake sends the whole burst. The batch state lives in
 * Blobs (lib/quiet.mjs state notes) — no database statement, no timer.
 *
 *   - queue.mjs calls noteMailQueued() at every point mail becomes sendable: a message
 *     queued, held mail released, a failed or bounced message retried, an uncertain message
 *     settled as unsent. Each call says how many of its messages are DUE now (the `add`
 *     count): a message made for later does not count towards the trigger, so a batch can
 *     never fire — and close — on mail that is not due yet while due mail waits behind it
 *     (adversarial review finding S5). (The Send Now presses call wakeMailTransportNow()
 *     instead — below.)
 *   - The first due event opens the batch ({ openedAt, count }) and does not wake. Later
 *     events add to the count. The wake fires when the batch reaches BATCH_MAX due messages
 *     (the transport's claim max per run) or when BATCH_WINDOW_MS has passed since the batch
 *     opened — the window is checked on each queue event, there being no timer to check it.
 *   - Worst case, stated plainly: a lone message queued on an idle site waits until the next
 *     queue event (or other wake) after its window passes. Nothing is lost — the mail is
 *     queued server-side, a hand run of the transport sends it, and the re-based
 *     mail.transport alert (domain/alerts.mjs) notices mail that waits too long with no
 *     transport run.
 *
 * DISPATCH, NOT ANSWERS (adversarial review finding W1). The transport answers a wake only
 * AFTER it has done the run's work, and a run that sends mail outlasts this fetch's timeout —
 * so the HTTP answer cannot judge the wake: nearly every working wake used to read as
 * failed, the batch stayed open, and every later queue event refired a whole transport run.
 * A wake is therefore judged DISPATCHED: the POST went out and was not refused. The batch
 * closes, and a drain advances, on dispatch. Whether the run then claimed the mail is the
 * transport's own fact, recorded when its claim checks in (actions/service.mjs › mail.claim
 * calls noteTransportClaim() below); that check-in — the same record the mail.transport
 * alert reads — is the run's outcome, not this fetch. One fast answer IS definitive
 * (finding SEC4): an unauthorised or disabled transport replies at once with { ok: false },
 * so a body that says ok:false is a refusal — the wake counts as failed and the batch stays
 * open. A fetch that times out means the request reached the transport and the run
 * outlasted the wait: dispatched. Any other fetch error means the wake never went out:
 * failed, and the batch stays open so the next queue event tries again.
 *
 * DRAINING A BURST (Nicholas, 13 December 2026: "If there are 50 messages in 5 minutes
 * being queued to send, I want those sent"). One transport run claims at most BATCH_MAX
 * messages, so a wake fired for more due mail than that must be followed by more wakes
 * until the due queue is drained — but no single request may wait on the whole drain
 * (finding W3: twenty sequential wakes would hold one request for a minute, past the
 * function limit). The drain is therefore chained by the transport's own claims:
 *   - The firing request dispatches ONE wake and records what the drain still owes (the
 *     note's `owed`) — never more than one wake per request, from any path.
 *   - Each claim that checks in while a drain owes messages settles what it handed out
 *     against `owed` and dispatches the next wake (noteTransportClaim). The transport's
 *     script lock serialises the runs, and its claim hands each message out once, so
 *     chained wakes cannot double-send. Continuation wakes cannot ask the transport to
 *     skip its inbox scan and reconcile pass — the wake endpoint takes only the key pair
 *     (finding DB2, recorded as skipped in this build's handoff).
 *   - A drain dispatches at most DRAIN_MAX_WAKES wakes (200 messages). At the ceiling the
 *     uncovered remainder returns to the open batch — the next queue event starts a new
 *     drain — and the ceiling is recorded in the wake's beat.
 *   - A claim that hands out nothing ends the drain the same way: the owed mail is not
 *     claimable right now (the pace gate, the sending mode, or another claim took it), so
 *     it returns to the open batch and rides the count and the window from there.
 *   - A lost wake stalls the chain: a queue event that finds a drain owed but quiet for
 *     DRAIN_RESUME_MS — no dispatch, no claim check-in since — dispatches a replacement.
 *
 * Firing a wake also opens the send pace's batch window (mail/cadence.mjs › openWindowNow,
 * the stamp the Send Now presses write): the transport's claim hands out no ordinary mail
 * while that window stands shut, and a claim that hands mail out shuts it again, so each
 * dispatch re-opens it first. Nicholas ruled on this directly (13 December 2026, finding
 * P1): "Wakes may open the send window when mail is due" — the stamp is authorised
 * behaviour on this path, not a change to his locked cadence setting. The stamp is one
 * integration_status write per dispatched wake — not per queue event — and it is a no-op
 * while the window already stands open.
 *
 * SEND NOW (Nicholas, 13 December 2026): the Mail Queue's Send Now presses — one email, a
 * chosen set, or the whole queue (queue.mjs › sendNow / sendNowMany / flushQueue, which
 * open the send window themselves) — call wakeMailTransportNow(): one wake fires at once
 * and the claim chain drains the due queue from there. The due count is the larger of the
 * open batch's count and the count the press itself made due (queue.mjs passes the count
 * its update already returned; no new database statement). A press with nothing counted
 * due still fires one wake — the press is the staff member's word for it.
 *
 * The wake itself POSTs { keyId, keySecret } to the transport's web-app address. The address
 * lives only in the SPILL_MAIL_WAKE_URL environment variable (config().mailWakeUrl); when it
 * is unset — or the transport here is not the Apps Script one, or no live key is configured —
 * no batch state is kept and nothing changes. The key pair is the live transport's own entry
 * in the service-key store (SPILL_SERVICE_KEYS, scope mail:transport): the same SPILL_KEY_ID /
 * SPILL_KEY_SECRET the transport authenticates with. The secret is never logged and never
 * appears in the beat details. If Blobs cannot be read, no batch can be kept, so the wake
 * fires at once rather than not at all.
 *
 * A wake never fails the action that queued the mail: a short timeout, every error
 * swallowed. The outcome is recorded as a caller beat (lib/quiet.mjs, Blobs — no database
 * statement). Concurrent queue events can race the batch note; the worst outcome is a count
 * that drifts or one wake too many, and a wake is harmless — the run it starts claims only
 * what is due.
 */

import { config } from "../config.mjs";
import { beat, stateNote, setStateNote } from "../quiet.mjs";
import { LIVE_SCOPE } from "./transports.mjs";
import { openWindowNow } from "./cadence.mjs";

export const WAKE_TIMEOUT_MS = 3000;
export const BATCH_WINDOW_MS = 15 * 60 * 1000;
export const BATCH_MAX = 10;
export const DRAIN_MAX_WAKES = 20;
export const DRAIN_RESUME_MS = 60 * 1000;
export const WAKE_COMPONENT = "apps-script.mail-transport.wake";
const BATCH_KEY = "mail-wake-batch";

/* The batch note: `count` due messages accumulated towards the next fire; `owed` due
 * messages an active drain still has to cover; `wakes` dispatches in the active drain;
 * the two stamps are the drain's last dispatch and last claim check-in. A note written by
 * the earlier build carries only { openedAt, count } — the rest reads as zero. */
const blankNote = () => ({ openedAt: 0, count: 0, owed: 0, wakes: 0, lastDispatchAt: 0, lastClaimAt: 0 });
function asNote(raw) {
  if (!raw || typeof raw !== "object") return blankNote();
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  return { openedAt: n(raw.openedAt), count: n(raw.count), owed: n(raw.owed), wakes: n(raw.wakes), lastDispatchAt: n(raw.lastDispatchAt), lastClaimAt: n(raw.lastClaimAt) };
}

/* The live transport's key in the store: the entry holding mail:transport. A key holding only
 * mail:test is a test transport and is never woken with real mail's news. */
export function liveTransportKey(cfg = config()) {
  for (const [id, k] of Object.entries(cfg.serviceKeys || {})) {
    if (k && (k.scopes || []).includes(LIVE_SCOPE)) return { keyId: id, keySecret: k.secret };
  }
  return null;
}

function wakeReady() {
  const cfg = config();
  if (!cfg.mailWakeUrl || cfg.mailTransport !== "apps_script") return null;
  const key = liveTransportKey(cfg);
  return key ? { cfg, key } : null;
}

/* One wake POST, judged as a dispatch (see DISPATCH, NOT ANSWERS in the header): true when
 * the POST went out and was not refused — an answer of { ok: false } is a refusal, and a
 * timeout means the run outlasted the wait. Records the beat. Never throws. */
async function fireWake(cfg, key, batched, fetchImpl) {
  let outcome = "failed";
  try {
    const res = await fetchImpl(cfg.mailWakeUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ keyId: key.keyId, keySecret: key.keySecret }),
      signal: AbortSignal.timeout(WAKE_TIMEOUT_MS),
    });
    if (res && res.ok) {
      let body = null;
      try { body = typeof res.json === "function" ? await res.json() : null; } catch { body = null; }
      outcome = body && body.ok === false ? "refused" : "dispatched";
    }
  } catch (err) {
    if (err && (err.name === "TimeoutError" || err.name === "AbortError")) outcome = "dispatched";
  }
  const ok = outcome === "dispatched";
  await beat(WAKE_COMPONENT, { ok, dispatched: ok, ...(outcome === "refused" ? { refused: true } : {}), batched });
  return ok;
}

/* Dispatch the active drain's next wake (the note's `owed` must be positive): opens the
 * send window first when a database handle is given, since a claim that hands mail out
 * shuts it again. At the drain ceiling the uncovered remainder returns to the open batch
 * and the ceiling is recorded in the beat. Saves the note either way. Returns whether the
 * wake was dispatched. Never throws. */
async function dispatchNext(ready, db, note, { fetchImpl, now }) {
  if (note.wakes >= DRAIN_MAX_WAKES) {
    const remainder = note.owed;
    note.count += remainder;
    note.owed = 0;
    note.wakes = 0;
    note.openedAt = now;
    await setStateNote(BATCH_KEY, note);
    await beat(WAKE_COMPONENT, { ok: false, ceiling: true, wakes: DRAIN_MAX_WAKES, batched: remainder });
    return false;
  }
  if (db) { try { await openWindowNow(db, new Date(now)); } catch { /* the wake still fires */ } }
  const ok = await fireWake(ready.cfg, ready.key, Math.min(BATCH_MAX, note.owed), fetchImpl);
  if (ok) {
    note.wakes += 1;
    note.lastDispatchAt = now;
  }
  await setStateNote(BATCH_KEY, note);
  return ok;
}

/* Move the open batch into a fresh drain and dispatch its first wake. The caller has
 * already saved nothing; dispatchNext saves the note. */
async function startDrain(ready, db, note, { fetchImpl, now }) {
  note.owed = note.count;
  note.count = 0;
  note.wakes = 0;
  await setStateNote(BATCH_KEY, note);
  return await dispatchNext(ready, db, note, { fetchImpl, now });
}

/* Note queue events (see the header). `add` is how many of the caller's messages are due
 * now (default 1); a call with none due changes nothing. `db` opens the send window when a
 * wake dispatches. Returns true when this call dispatched a wake. Never throws. */
export async function noteMailQueued(db, { fetchImpl = fetch, now = Date.now(), add = 1 } = {}) {
  try {
    const ready = wakeReady();
    if (!ready) return false;
    const batch = await stateNote(BATCH_KEY);
    if (batch === undefined) {
      /* No Blobs to keep a batch in: the wake fires at once rather than not at all. */
      if (db) { try { await openWindowNow(db, new Date(now)); } catch { /* the wake still fires */ } }
      return await fireWake(ready.cfg, ready.key, Math.max(1, add), fetchImpl);
    }
    const note = asNote(batch);
    let dispatched = false;
    /* A drain that still owes messages but has seen neither a dispatch nor a claim
     * check-in for DRAIN_RESUME_MS has lost its last wake: replace it. */
    if (note.owed > 0 && now - Math.max(note.lastDispatchAt, note.lastClaimAt) >= DRAIN_RESUME_MS) {
      dispatched = await dispatchNext(ready, db, note, { fetchImpl, now });
    }
    if (!(add > 0)) return dispatched;
    if (note.count === 0 && note.owed === 0) note.openedAt = now;
    note.count += add;
    if (note.owed === 0 && (note.count >= BATCH_MAX || now - note.openedAt >= BATCH_WINDOW_MS)) {
      return await startDrain(ready, db, note, { fetchImpl, now });
    }
    await setStateNote(BATCH_KEY, note);
    return dispatched;
  } catch {
    return false;
  }
}

/* A Send Now press: dispatch one wake at once and let the claim chain drain the due queue
 * (see the header). The due count is the larger of the open batch's count and `count`, the
 * messages the press itself made due. A press with nothing counted due still fires one
 * wake. Returns true when the wake was dispatched. Never throws. */
export async function wakeMailTransportNow({ fetchImpl = fetch, count = 0, db = null, now = Date.now() } = {}) {
  try {
    const ready = wakeReady();
    if (!ready) return false;
    const batch = await stateNote(BATCH_KEY);
    if (batch === undefined) {
      if (db) { try { await openWindowNow(db); } catch { /* the wake still fires */ } }
      return await fireWake(ready.cfg, ready.key, Math.max(1, Number(count) || 0), fetchImpl);
    }
    const note = asNote(batch);
    const due = Math.max(note.count, Number(count) || 0);
    if (due === 0 && note.owed === 0) {
      if (db) { try { await openWindowNow(db); } catch { /* the wake still fires */ } }
      return await fireWake(ready.cfg, ready.key, 0, fetchImpl);
    }
    if (note.owed === 0) note.wakes = 0;
    note.owed = Math.max(note.owed, due);
    note.count = 0;
    await setStateNote(BATCH_KEY, note);
    return await dispatchNext(ready, db, note, { fetchImpl, now });
  } catch {
    return false;
  }
}

/* The transport checked in: actions/service.mjs › mail.claim calls this after every live
 * claim, with how many messages the claim handed out. While a drain owes messages, the
 * check-in settles them and dispatches the next wake — the chain that drains a burst
 * without any one request waiting on it. A check-in that handed out nothing ends the
 * drain (the owed mail returns to the open batch). When a drain completes, a batch that
 * accumulated during it fires at once if it is full or its window has passed. Returns
 * true when this call dispatched a wake. Never throws. */
export async function noteTransportClaim(db, { claimed = 0, fetchImpl = fetch, now = Date.now() } = {}) {
  try {
    const ready = wakeReady();
    if (!ready) return false;
    const batch = await stateNote(BATCH_KEY);
    if (batch === undefined || batch === null) return false;
    const note = asNote(batch);
    if (note.owed === 0 && note.count === 0) return false;
    note.lastClaimAt = now;
    const handed = Math.max(0, Number(claimed) || 0);
    if (note.owed === 0) {
      await setStateNote(BATCH_KEY, note);
      return false;
    }
    note.owed = Math.max(0, note.owed - handed);
    if (note.owed === 0) {
      note.wakes = 0;
      if (note.count >= BATCH_MAX || (note.count > 0 && now - note.openedAt >= BATCH_WINDOW_MS)) {
        return await startDrain(ready, db, note, { fetchImpl, now });
      }
      await setStateNote(BATCH_KEY, note);
      return false;
    }
    if (handed === 0) {
      note.count += note.owed;
      note.owed = 0;
      note.wakes = 0;
      note.openedAt = now;
      await setStateNote(BATCH_KEY, note);
      return false;
    }
    await setStateNote(BATCH_KEY, note);
    return await dispatchNext(ready, db, note, { fetchImpl, now });
  } catch {
    return false;
  }
}
