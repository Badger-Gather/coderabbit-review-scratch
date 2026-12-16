/* VIEW AS — an admin sees Connect exactly as one member sees it, and can change nothing.
 *
 * The port of Badger SPILL's view-as (netlify/actions/viewas.mjs there), settled by Nicholas
 * on 23 November 2026 with one strengthening: starting a view in Connect requires the
 * fresh-proof passkey pop-up first (netlify/actions/viewas.mjs here).
 *
 * THE RECORD. One kv row per admin session, keyed by the hash of the session token itself —
 * `viewas:<sha256(token)>`. That binding is the whole lifetime rule: the view rides on the
 * admin's own session and can never be replayed under another one, because a new sign-in is a
 * new token and a new hash. Sign-out, a password change or a suspension deletes the session
 * row, and a request with no session never reaches the code that reads this row, so the view
 * dies with the session without anything having to remember to end it. The row's own expiry
 * is the earlier of two hours from the start and the session's own expiry, and readSession's
 * twelve hours means the two-hour cap is the one that bites.
 *
 * THE SWAP. netlify/functions/api.mjs reads this row after readSession() and, when it stands,
 * dispatches with the TARGET's session-shaped object instead of the admin's — the member's
 * username, the member's tier, the member's notice acceptance. Every handler therefore renders
 * the member's Connect with no handler knowing a view exists. The admin's own session object
 * is kept beside it for the two places that are the admin's acts rather than the member's:
 * the notice gate on the end action, and the end row in Change History.
 *
 * THE GUARD is not here — it is in netlify/lib/db.mjs, where every statement passes, because
 * that is the one place a write cannot slip past. While a view is live the router marks the
 * request's write-tracking span, and a statement that would count as a real write is refused
 * before it runs. This file only keeps the record the guard and the swap read.
 *
 * REVALIDATED ON EVERY REQUEST, as SPILL's is. A view stands only while the caller is still
 * an admin, the record is theirs, and the target is still an active member account that is
 * not a test account. Any of those failing ends the view quietly and the admin simply sees
 * their own Connect — never the member's by accident, and never a stuck banner over a view
 * that no longer exists.
 */

import crypto from "node:crypto";
import { sql } from "./db.mjs";
import { kvGet, kvSet, kvDel, isTestProfile } from "./store.mjs";
import { NOTICE_DOC_ID } from "./notice.mjs";

/* A view lasts at most two hours, and never past the Admin's own session. */
export const VIEW_AS_HOURS = 2;

/* The sentence the router answers when a write is attempted inside a view. The name is the
   viewed member's, filled in by the router, which is the half that holds the record. */
export const VIEW_AS_READ_ONLY = "You're viewing as {name}. Viewing is read-only, so nothing was changed.";

const keyFor = (token) =>
  "viewas:" + crypto.createHash("sha256").update(String(token || "")).digest("hex");

/* The person a view would be of, in the columns every decision below reads. */
export async function personRow(username) {
  const rows = await sql`
    SELECT username, name, tier, active, must_change, profile FROM people WHERE username = ${username}`;
  return rows[0] || null;
}

/* Why this account cannot be viewed, or "" when it can. One function because two callers ask
   the same question — the start action, which answers the refusal to the admin, and the
   per-request revalidation, which ends a view whose target has stopped qualifying — and a
   second copy of the list is how the two would come to disagree. The master account needs no
   line of its own: in Connect it is a super-tier account, and the tier line refuses it. */
export function viewRefusal(adminUsername, target, row) {
  if (!row) return "missing";
  if (target === adminUsername) return "self";
  if (!row.active) return "inactive";
  if (row.tier !== "member") return "admin";
  if (isTestProfile(row.profile)) return "test";
  return "";
}

/* When the session behind this token ends, from the row readSession() authorises from. Null
   when there is no such row — the caller treats that as the session's own length, because a
   session that cannot be found is refused by readSession() before a view is ever read. */
export async function sessionExpiresAt(token) {
  const hash = crypto.createHash("sha256").update(String(token || "")).digest("hex");
  const rows = await sql`SELECT expires_at FROM sessions WHERE token_hash = ${hash}`;
  return rows.length ? new Date(rows[0].expires_at).getTime() : null;
}

/* Start a view. One live view per admin session: a start replaces any record the session
   still holds, as SPILL's does — in practice the router's swap makes a second start
   unreachable (inside a view the caller is the member, and the start is an admin action),
   so the replace is a backstop, not a flow. Returns the stored record. */
export async function startView(token, { admin, target, name, sessionEnd }) {
  const cap = Date.now() + VIEW_AS_HOURS * 3600 * 1000;
  const expiresAt = new Date(sessionEnd ? Math.min(cap, sessionEnd) : cap).toISOString();
  const record = { admin, target, name, startedAt: new Date().toISOString(), expiresAt };
  await kvSet(keyFor(token), record);
  return record;
}

/* The live view on this session, or null. An expired record is deleted where it is found —
   the two-hour cap has to hold even if nobody ever presses Back to My Account. */
export async function liveView(token) {
  if (!token) return null;
  const rec = await kvGet(keyFor(token), null);
  if (!rec || typeof rec !== "object" || !rec.admin || !rec.target) return null;
  if (!rec.expiresAt || new Date(rec.expiresAt).getTime() <= Date.now()) {
    await kvDel(keyFor(token));
    return null;
  }
  return rec;
}

/* End the view this token holds, returning its record — the Change History row names the
   admin and the member from it, because inside a view the caller IS the member and the
   record is the only place both names stand together. Null when there was nothing to end. */
export async function endView(token) {
  if (!token) return null;
  const rec = await kvGet(keyFor(token), null);
  if (!rec || typeof rec !== "object" || !rec.admin) return null;
  await kvDel(keyFor(token));
  return rec;
}

/* The session-shaped object a view dispatches with: the target's own standing, read the way
   readSession() reads it — the tier as it is NOW, and the notice version this account has
   agreed to, in the same subquery's shape, so a view of a member who has not agreed shows
   the agreement screen exactly as that member meets it. Null when the account no longer
   qualifies to be viewed (gone, suspended, promoted, marked as a test account), which the
   router reads as "the view is over". `authAt` is 0 and `am` empty on purpose: a view is
   never a fresh proof of anybody, so anything gated on freshness refuses inside a view
   before the write guard is even reached. */
export async function sessionForPerson(username, method) {
  const rows = await sql`
    SELECT p.tier, p.active, p.profile,
           (SELECT a.version FROM acceptances a
             WHERE a.username = p.username AND a.doc_id = ${NOTICE_DOC_ID}
             ORDER BY a.accepted_at DESC, a.id DESC
             LIMIT 1) AS accepted_version
      FROM people p WHERE p.username = ${username}`;
  const row = rows[0];
  if (!row || !row.active || row.tier !== "member" || isTestProfile(row.profile)) return null;
  return { u: username, t: row.tier, a: false, c: row.accepted_version || "",
           m: method || "password", authAt: 0, am: "" };
}
