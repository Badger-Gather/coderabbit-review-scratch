/* DAILY MAIL VOLUME (DEC-13, approved by Nicholas, 13 December 2026): a daily count of the
 * messages that entered the sendable queue and of the messages the transport reported
 * sent, one bucket per program-zone day, kept in a Blobs state note (state/mail-volume).
 * The series exists so the wake's 10-message batch threshold (mail/wake.mjs › BATCH_MAX)
 * can later be judged on real volume rather than anecdote.
 *
 * Counting only: nothing here changes what sends, when it sends, or what the wake does.
 * The writes are Blobs only — no database statement, no timer — and they happen on paths
 * that already write (a message queued, a result reported), never on a quiet path. A
 * counting failure never fails the action that queued or reported the mail: every error
 * is swallowed. Concurrent bumps race the read-modify-write and can lose an increment;
 * for a volume series that is immaterial. Buckets are kept for KEEP_DAYS days.
 *
 * What counts (mail/queue.mjs is the only caller):
 *   queued — a row entering the sendable queue: a message newly queued at enqueue (held
 *     mail counts when it is released, not when it is created), held mail released, a
 *     failed or bounced message retried, an uncertain message settled as unsent. A retry
 *     counts again: the series measures queue entries per day, the demand the wake and
 *     the transport actually see, not unique messages.
 *   sent — a send the queue recorded: a result reported sent (recordResult), or an
 *     uncertain message reconciled as sent. A late or duplicate report does not count
 *     twice: only the report that moves the message to sent counts.
 */

import { stateNote, setStateNote } from "../quiet.mjs";
import { localDay } from "../../../site/shared/time.mjs";

export const VOLUME_KEY = "mail-volume";
const KEEP_DAYS = 35;

export async function noteMailVolume({ queued = 0, sent = 0 } = {}, now = new Date()) {
  try {
    if (!(queued > 0) && !(sent > 0)) return;
    const raw = await stateNote(VOLUME_KEY);
    if (raw === undefined) return; /* no Blobs store: nowhere to keep the series */
    const days = raw && typeof raw === "object" && raw.days && typeof raw.days === "object" ? { ...raw.days } : {};
    const day = localDay(now);
    const bucket = days[day] && typeof days[day] === "object" ? days[day] : { queued: 0, sent: 0 };
    days[day] = {
      queued: (Number(bucket.queued) || 0) + (queued > 0 ? queued : 0),
      sent: (Number(bucket.sent) || 0) + (sent > 0 ? sent : 0),
    };
    const keys = Object.keys(days).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete days[k];
    await setStateNote(VOLUME_KEY, { days });
  } catch {
    /* counting never fails the mail */
  }
}
