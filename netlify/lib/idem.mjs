/* ONE PRESS, ONE ROW — the request key that makes a create safe to repeat.
 *
 * DATA-006, 3 September 2026. The 28 August audit reproduced it against the deployed
 * function: saving a NEW event twice produced two events. Nothing was wrong with the handler.
 * A create has no id to collide on and no `baseRev` to refuse against — `adminSaveEvent`'s
 * concurrency guard only fires when the body NAMES a record — so a second press, a retried
 * submit, or a connection that dropped after the write and before the reply is, to the
 * server, a second create. `postShoutout`, `adminPostAnnouncement` and `adminAddRequirement`
 * are the same shape: mint an id, write, answer ok — and, from 7 October 2026, `sendReport`
 * (REPORTS-7OCT).
 *
 * THE MECHANISM IS ONE MECHANISM, HERE, NOT FOUR GUARDS IN FOUR HANDLERS. The client mints a
 * random key when the form opens and sends it as `body.requestKey`; the router asks this file
 * whether that key has already been answered, and if it has, sends the FIRST reply back
 * again. No handler is edited, so a create written next year joins by adding one line to
 * IDEMPOTENT_CREATES rather than by remembering a pattern.
 *
 * A `kv` ROW, NOT A TABLE, AND HERE IS WHY. A migration is the honest shape for something with
 * a schema, a lifetime and readers — `signins`, `acceptances`, `edits` all earned one. This has
 * none of that: one blob, read once, dead in minutes, and swept by the same housekeeping that
 * already sweeps `rate:` counters and expired sessions (netlify/lib/auth.mjs's logSignin).
 * `kv` already holds exactly this kind of row — `rem:` remember tokens carry their own expiry
 * in the value, which is the pattern copied below. A table would add a migration, an index and
 * a second sweep for a row whose whole life is measured in seconds.
 *
 * THE KEY IS SCOPED TO THE ACCOUNT. `idem:<action>:<username>:<key>` — a reply built for one
 * member is never handed to another, whatever key arrives. The keys are random and unguessable
 * anyway; this makes that irrelevant rather than load-bearing.
 *
 * ONLY `ok` REPLIES ARE REMEMBERED. A refusal wrote nothing, so repeating it costs nothing and
 * a member who fixes what was wrong and presses again must reach the handler.
 *
 * THE HONEST LIMIT, stated rather than discovered. The reply is remembered when the handler
 * FINISHES, so this closes a repeat that arrives after the first one was answered — a retry, a
 * reload, a resubmit after a stall, a connection that dropped between the write and the reply.
 * Two presses close enough together that both requests are in flight at once are both misses,
 * and that half is closed on the other side: every one of the five forms disables its own
 * control while its request is out, and the two wizards close their dialog before they call.
 * Measured, not assumed — out/batch3/probes/item01_doublesubmit.mjs posts two shoutouts with a
 * single press of the disable removed and gets two rows through one key.
 *
 * Claiming the key BEFORE the handler runs would close that too, and was rejected: the second
 * request would then find a claim with no reply behind it yet and would have to either wait on
 * it or answer something no action's shape allows. A guard that has to invent a new reply shape
 * to cover a case a disabled button already covers is the wrong trade.
 */

import { kvGet, kvSet } from "./store.mjs";

/* HOW LONG A KEY IS HONOURED. Ten minutes: long enough to cover a double press, a submit
   retried after a stall, and a member who wanders off mid-form and comes back; short enough
   that the row is gone long before anything else could reuse the key. The client mints a fresh
   key after every successful create, so a second genuine post from a form that was never
   reloaded is a different key and is never swallowed by this. */
export const IDEM_WINDOW_MIN = 10;

/* HOW LONG A ROW SURVIVES BEFORE THE SWEEP TAKES IT. Deliberately longer than the window
   above: the window decides what is honoured, the sweep decides what is stored, and a sweep
   that ran at exactly the window would make "is this expired" depend on which of two clocks
   answered first. netlify/lib/auth.mjs's housekeeping is what runs it. */
export const IDEM_SWEEP_HOURS = 1;

/* THE CREATES, AND THE PREDICATE THAT SAYS WHETHER THIS PARTICULAR CALL IS ONE.
 *
 * `adminSaveEvent` is both a create and an edit. An EDIT must never be replayed: `baseRev`
 * already refuses a save against a record that has moved, and a director's second correction
 * to the same event, sent from a form that was never reloaded, has to apply. So the predicate
 * asks the body — no `event.id` means a create, which is the same test `adminSaveEvent` itself
 * makes to decide whether it is minting or updating. The other four can only create. */
export const IDEMPOTENT_CREATES = {
  adminSaveEvent: (body) => !String(((body || {}).event || {}).id || "").trim(),
  postShoutout: () => true,
  adminPostAnnouncement: () => true,
  adminAddRequirement: () => true,
  /* REPORTS-7OCT, 7 October 2026 — Report an Issue: a second press of Send Report is one report, not two. */
  sendReport: () => true,
  /* SUGGEST-20OCT, 20 October 2026 — Suggest an Update: a second press of Send Suggestion is one suggestion. */
  sendResourceSuggestion: () => true,
  /* WF265-6 — Food rounds: a double press of Create or Duplicate minted two identical
     rounds, because both actions mint a fresh id on every call. */
  foodCreateRound: () => true,
  foodDuplicateRound: () => true,
};

/* A key a caller sent. Bounded and character-checked because it becomes part of a stored key:
   `isSafeKey`'s three reserved names are not reachable here (the prefix and the account are
   always in front of it), but an unbounded string from a request body must never decide how
   long a row's key is. A key that fails this is treated as no key at all — the call goes
   through to the handler exactly as every existing client's does. */
const KEY_OK = /^[A-Za-z0-9_.:#-]{1,80}$/;

/** The kv key this call should be remembered under, or "" when the mechanism does not apply. */
export function idemKeyFor(action, body, username) {
  const isCreate = Object.prototype.hasOwnProperty.call(IDEMPOTENT_CREATES, String(action))
    ? IDEMPOTENT_CREATES[String(action)]
    : null;
  if (!isCreate || !isCreate(body || {})) return "";
  const who = String(username || "").trim().toLowerCase();
  if (!who) return "";
  const sent = String((body || {}).requestKey || "").trim();
  if (!KEY_OK.test(sent)) return "";
  return `idem:${action}:${who}:${sent}`;
}

/** The reply this key was already answered with, or null. */
export async function firstReply(key) {
  if (!key) return null;
  const row = await kvGet(key, null);
  if (!row || typeof row !== "object") return null;
  const at = Number(row.at || 0);
  if (!at || Date.now() - at > IDEM_WINDOW_MIN * 60 * 1000) return null;
  if (typeof row.res !== "string") return null;
  try { return JSON.parse(row.res); } catch { return null; }
}

/** Remember the reply this key was answered with. `_log` is stripped: it is the router's
 *  instruction for the edit log, never part of any action's shape, and a replay writes no log
 *  row because the handler never runs.
 *
 *  STORED AS THE ENCODED STRING, NOT AS AN OBJECT. `kv.value` is jsonb, and jsonb is a decoded
 *  value rather than the bytes it arrived as: it sorts object keys and normalises numbers, so
 *  an object stored and read back is equal in content and different in text. "Returns the FIRST
 *  result again" is worth being literal about, so the reply is kept as the string the first
 *  caller was sent and handed back unchanged. */
export async function rememberReply(key, res) {
  if (!key || !res || typeof res !== "object") return;
  const stored = { ...res };
  delete stored._log;
  await kvSet(key, { at: Date.now(), res: JSON.stringify(stored) });
}
