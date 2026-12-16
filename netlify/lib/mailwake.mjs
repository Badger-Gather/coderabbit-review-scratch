/* mailwake.mjs — WAKING THE MAIL SENDER, ON DEMAND. 12 December 2026.
 *
 * Nicholas's direction (12 December 2026): the mail senders run only on demand
 * instead of constantly checking. Connect's sender (the Intranet Auto Email Apps
 * Script, script version 4) holds no schedule at all: it waits at its web-app
 * address for this site to POST { key } the moment an email becomes ready, and
 * one wake runs sendIntranetMail once, straight away. This file is that call.
 * Its only callers are the mail flow's queue points — a Send press, a Try Again,
 * a volunteer email queued, and every family that queues its mail already
 * approved (netlify/actions/mail.mjs carries the map).
 *
 * THE ADDRESS IS CONFIGURATION: MAIL_SENDER_WAKE_URL in the environment, set
 * from the sender's web-app deployment address. The key is the one the sender
 * already proves itself with, MAIL_TRANSPORT_KEY, read from the same
 * configuration — never logged, never written anywhere. With either unset this
 * file does nothing, and the sender sends on its hand runs only, exactly as it
 * did before this build; nothing is lost either way, because the outbox rows
 * stand and every send is claimed once, under a lease.
 *
 * A WAKE NEVER BLOCKS AND NEVER FAILS ITS CALLER. It is awaited only so its
 * dispatch can be recorded, under a short timeout; a refusal, a timeout or an
 * unreachable address is swallowed whole and the caller's action stands. The
 * outcome is left as a beat in the quiet store (hb/mailwake — Blobs, no
 * database statement, so a wake never becomes the thing that wakes the
 * database), and mail.mjs lays the last failure over the transport facts the
 * Email pane and Health already show.
 *
 * NOTHING HERE RUNS ON A CLOCK: no timer, no poll — a wake leaves only from a
 * queue point, inside the action that queued the mail. The families whose mail
 * is queued by the sender's own claim-time beats (reminders, policy freshness,
 * knowledge-base alerts, the roster and project sweeps) do not call this file:
 * the run that queues their rows is the run already there to send them.
 *
 * BATCHING (13 December 2026, Nicholas's direction): a burst of queue events —
 * ten messages inside seventeen minutes was his example — no longer wakes the
 * sender once per event. Queue events group into a batch whose state lives in
 * the same Blobs store (mailwake/batch: when the batch opened and how many
 * MESSAGES it stands for — no database statement, no timer). A queue point
 * that knows how many rows it queued says so (wakeMailSender(n)); the rest
 * count as one message each. The first event opens the batch and does NOT
 * wake; later events join it. The wake fires — once, for the whole batch —
 * when a later queue event finds the batch fifteen minutes old, or the batch
 * reaches twenty-five messages, whichever comes first. A batch closes only
 * when its wake was dispatched (THE DRAIN, below): a wake that never left, or
 * that the sender refused, leaves the batch standing with its count intact,
 * so the next queue event fires it again instead of the record being erased
 * with the mail still waiting. The worst case is the honest one: a lone
 * message on an idle site opens a batch and waits — nothing checks the
 * batch's age until the next queue event (or another call down a path this
 * file is already wired into) arrives, so it can wait past fifteen minutes;
 * its outbox row stands the whole while, and the sender's hand runs still
 * send it. With the wake address or the key unset, no batch state is kept at
 * all; with no Blobs store to hold the state (the local database, the
 * suites), the wake fires at once, exactly as it did before batching.
 *
 * THE DRAIN (13 December 2026, Nicholas's direction: "If there are 50 messages
 * in 5 minutes being queued to send, I want those sent"; shaped by the same
 * day's adversarial review, findings S3, S2 and W1). One sender run does NOT
 * send everything queued: sendIntranetMail claims at most SENDER_CLAIM_MAX
 * emails per run (MS.CLAIM_MAX in the sender; MAIL_CLAIM_MAX in
 * netlify/lib/mailtpl.mjs says the same on this side). So a fired wake
 * repeats — run after run, each run claiming its ten — until the queue the
 * wake fired for is drained:
 *
 *   · The count the batch kept sets the first target: ceil(messages /
 *     SENDER_CLAIM_MAX) runs.
 *   · The sender's own check-in corrects it. Every run opens with a check
 *     that leaves a Blobs beat (hb/mail) carrying how much was due; when a
 *     check-in fresher than the last one read reports a SHORT claim coming —
 *     due no more than one claim's worth — the run that checked in takes the
 *     rest and the loop stops. A fuller report extends the target (the check
 *     counts every due row, including rows queued by paths that never call
 *     this file), never past the ceiling.
 *   · THE SAFETY CEILING: never more than WAKE_DRAIN_MAX_RUNS runs for one
 *     fired wake — past it, the rest wait for the next queue event or a Send
 *     Now press, and their rows stand.
 *
 * A wake is judged by DISPATCH and CHECK-IN, never by its HTTP response
 * (finding W1): the sender answers only after it has done the work, which
 * takes longer than the wake's timeout whenever there is mail — so a timeout
 * means the POST went out and the sender is working, not that the wake
 * failed, and no failure is recorded for it. A failure is recorded only when
 * the POST could not be sent at all, or the sender answered and refused
 * ({ ok: false } — a wrong key, sending switched off). And in transportStatus
 * (netlify/actions/mail.mjs) even a recorded failure is laid over the facts
 * only while it is newer than the sender's latest check-in: a sender that
 * has checked in since is a working sender, whatever an earlier wake saw.
 *
 * Two honest limits: the loop's count starts from the messages its own queue
 * points reported (the check-in's due count then corrects it, as above); and
 * Send Now with no batch open fires a single run, because with no batch there
 * is no count on this side of the wake that did not come from the database,
 * and this file runs none.
 */

import { beat, beatOf, quietStore } from "./quiet.mjs";

/* Long enough for a cold Apps Script to answer, short enough that a dead
   address never holds a member's press hostage. A wake cut off by the timeout
   may still have been received; the sender's claim discipline makes a second
   wake harmless. */
const WAKE_TIMEOUT_MS = 3000;

/* The batch's state in the quiet store: { firstQueuedAt, count }, where count
   is MESSAGES (rows queued), not queue events. */
const BATCH_KEY = "mailwake/batch";
/* A batch fires when a later queue event finds it this old… */
const BATCH_MAX_AGE_MS = 15 * 60 * 1000;
/* …or when it grows to this many messages, whichever comes first. */
const BATCH_MAX_COUNT = 25;

/* How many emails one sender run claims at most. This mirrors MS.CLAIM_MAX in
   the sender (mail-sender.gs) and MAIL_CLAIM_MAX in netlify/lib/mailtpl.mjs;
   if either of those rises, this must rise with it, or a fired wake will
   under-repeat and leave the tail of a burst waiting. */
const SENDER_CLAIM_MAX = 10;
/* THE SAFETY CEILING: one fired wake runs the sender at most this many times,
   draining at most WAKE_DRAIN_MAX_RUNS × SENDER_CLAIM_MAX (300) messages.
   Past it, the rest ride the next queue event or a Send Now press. */
const WAKE_DRAIN_MAX_RUNS = 30;

/* POST one wake and judge the DISPATCH, not the run (finding W1):
   · "answered"   — the sender answered and did not refuse: the run happened.
   · "dispatched" — the timeout cut the wait: the POST went out and the sender
                    is working; its check-in beat is the outcome's evidence.
   · "refused"    — the sender answered { ok: false } or an error status: a
                    real refusal (a wrong key, sending switched off).
   · "failed"     — the POST could not be sent at all (no route to the host).
   Never throws, and leaves no beat — the drain beats once, for the whole
   fired wake. */
async function dispatchWake(url, key) {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
      redirect: "follow",
      signal: AbortSignal.timeout(WAKE_TIMEOUT_MS),
    });
    let refused = null;
    try {
      const j = await r.json();
      if (j && j.ok === false) refused = String(j.error || "the sender refused the wake").slice(0, 200);
    } catch { /* no parseable body: the status alone judges */ }
    if (refused !== null) return { kind: "refused", error: refused };
    if (!r.ok) return { kind: "refused", error: "the sender answered " + r.status };
    return { kind: "answered" };
  } catch (e) {
    if (e && (e.name === "TimeoutError" || e.name === "AbortError")) return { kind: "dispatched" };
    return { kind: "failed", error: String((e && e.message) || e).slice(0, 200) };
  }
}

/* The sender's latest check-in (hb/mail, left by every check the transport
   door answers) reporting how much was due, when it is fresher than
   `afterMs` — else null. Blobs only; a store that cannot be read answers
   null, and the drain falls back to its count. */
async function freshCheckDue(afterMs) {
  try {
    const b = await beatOf("mail");
    if (!b || !(Date.parse(b.at) > afterMs)) return null;
    const due = b.details && Number(b.details.due);
    return Number.isFinite(due) ? { at: Date.parse(b.at), due } : null;
  } catch {
    return null;
  }
}

/* A fired wake: run the sender until the `rows` messages it fired for are
   drained — one claim of SENDER_CLAIM_MAX per run — looping until a check-in
   reports a short claim (see THE DRAIN above), capped at WAKE_DRAIN_MAX_RUNS
   runs, stopping at the first dispatch the sender refuses or that cannot be
   sent. True when every run was dispatched or answered; false only on a
   refusal or a dispatch that never left. Never throws. */
async function sendWakeDrain(url, key, rows) {
  const want = Math.max(1, Math.trunc(Number(rows) || 1));
  let target = Math.min(WAKE_DRAIN_MAX_RUNS, Math.ceil(want / SENDER_CLAIM_MAX));
  let fired = 0;
  let failure = null;
  let seenCheckAt = 0;
  const startedAt = Date.now();
  while (fired < target) {
    const r = await dispatchWake(url, key);
    if (r.kind === "refused" || r.kind === "failed") { failure = r.error; break; }
    fired++;
    if (fired < target) {
      const seen = await freshCheckDue(Math.max(startedAt, seenCheckAt));
      if (seen) {
        seenCheckAt = seen.at;
        const remaining = Math.max(0, seen.due - SENDER_CLAIM_MAX);
        if (remaining === 0) break;
        target = Math.min(WAKE_DRAIN_MAX_RUNS, fired + Math.ceil(remaining / SENDER_CLAIM_MAX));
      }
    }
  }
  if (failure !== null) {
    await beat("mailwake", { ok: false, error: failure, runs: fired, rows: want });
    return false;
  }
  await beat("mailwake", { ok: true, runs: fired, rows: want });
  return true;
}

/* Close a batch whose wake was dispatched (finding S2: after dispatch, never
   before firing — a wake that never left leaves the batch standing, count
   intact, for the next queue event to fire again). An event that joined
   while the wake was in flight is inside the count being closed over; its
   rows stand either way, and the next event opens a fresh batch. */
async function closeBatch(s) {
  try { await s.delete(BATCH_KEY); } catch { /* the fire was the point */ }
}

/* A queue point's call. `rows` is how many messages this event queued (the
   callers that know pass it; the rest count as one). True only when this call
   fired the wake and every drain run was dispatched or answered; joining or
   opening a batch answers false, as do a refusal and a dispatch that never
   left. Never throws. */
export async function wakeMailSender(rows) {
  const url = String(process.env.MAIL_SENDER_WAKE_URL || "").trim();
  const key = process.env.MAIL_TRANSPORT_KEY || "";
  if (!url || !key) return false;
  const n = Math.max(1, Math.trunc(Number(rows) || 1));
  const s = quietStore();
  /* No store, no batching: fire at once, as before. */
  if (!s) return sendWakeDrain(url, key, n);
  let batch = null;
  try {
    batch = await s.get(BATCH_KEY, { type: "json" });
  } catch {
    return sendWakeDrain(url, key, n);
  }
  const t = Date.now();
  const open = !!batch && Number.isFinite(batch.firstQueuedAt) && Number.isFinite(batch.count);
  if (open) {
    const count = batch.count + n;
    if (count >= BATCH_MAX_COUNT || t - batch.firstQueuedAt >= BATCH_MAX_AGE_MS) {
      /* The firing event's messages join the record before the wake leaves,
         so a wake that never lands leaves the batch standing at its full
         count, not the count it had before this event arrived. */
      try { await s.setJSON(BATCH_KEY, { firstQueuedAt: batch.firstQueuedAt, count }); } catch { /* the fire below is the point */ }
      const fired = await sendWakeDrain(url, key, count);
      if (fired) await closeBatch(s);
      return fired;
    }
    try {
      await s.setJSON(BATCH_KEY, { firstQueuedAt: batch.firstQueuedAt, count });
    } catch {
      /* The join could not be recorded; fire now rather than hold a wake
         nobody has counted. */
      const fired = await sendWakeDrain(url, key, count);
      if (fired) await closeBatch(s);
      return fired;
    }
    return false;
  }
  try {
    await s.setJSON(BATCH_KEY, { firstQueuedAt: t, count: n });
  } catch {
    return sendWakeDrain(url, key, n);
  }
  return false;
}

/* SEND NOW (13 December 2026, Nicholas's direction): the Email pane's own
   press, for staff who should not wait out the batching window. It fires at
   once, draining the open batch's messages run after run like any fired wake
   (see THE DRAIN above), and closes the batch only once the wake is
   dispatched — a refused or unsent wake leaves the batch standing for the
   next press or queue event. With no batch open it fires a single run, for
   the reason stated in THE DRAIN. Same manners as the wake itself: true only
   when every run was dispatched or answered, never a throw, and with the
   address or the key unset it does nothing and keeps no state. */
export async function wakeMailSenderNow() {
  const url = String(process.env.MAIL_SENDER_WAKE_URL || "").trim();
  const key = process.env.MAIL_TRANSPORT_KEY || "";
  if (!url || !key) return false;
  const s = quietStore();
  let rows = 1;
  let batchOpen = false;
  if (s) {
    try {
      const batch = await s.get(BATCH_KEY, { type: "json" });
      if (batch && Number.isFinite(batch.count) && batch.count > 0) { rows = batch.count; batchOpen = true; }
    } catch { /* the fire below is the point */ }
  }
  const fired = await sendWakeDrain(url, key, rows);
  if (fired && batchOpen) await closeBatch(s);
  return fired;
}
