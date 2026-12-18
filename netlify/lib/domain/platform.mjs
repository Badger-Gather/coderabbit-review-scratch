/* Platform-admin access, instance side (multi-campus Phase 2, W8; control decisions
 * 2–4; narrowed by Nicholas's ruling of 7 December 2026 on confidentiality finding
 * F-1). The named Support Badgers, Inc. platform admins — names and emails in the
 * campus config (platformAdmins), never a shared account — can read this instance's
 * aggregate information only: the counts, totals and service figures named in
 * PLATFORM_AGGREGATE_ACTIONS below, never a record about a person or a case, and
 * they can change nothing: they hold no campus role, and the router lets a platform
 * session run only the read-only actions that list names. Their one act beyond
 * seeing is the centre's: issuing the W7 disable, which travels by its own signed
 * channel.
 *
 * Sign-in is by a one-time emailed link (30 minutes, one use, only its hash kept),
 * mailed only to an address the config names; the request door answers the same
 * whether or not the address is listed, so it cannot be used to probe the list. A
 * session lasts 12 hours, and every session read checks the config again — an admin
 * removed from the config is out at once, sessions and unused links alike. Every
 * session start is audited under the admin's own name, and every aggregate read a
 * session runs leaves a per-read record in the same log (recordPlatformRead below;
 * Nicholas's amendment of 7 December 2026, the auditability half of F-1). */

import crypto from "node:crypto";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { enqueue } from "../mail/queue.mjs";
import { sha256Hex } from "../crypto.mjs";

const LINK_MINUTES = 30;
const SESSION_HOURS = 12;

let adminsOverride = null;
/* Tests name their own fictional admins; no real list is ever injected. */
export function setPlatformAdminsForTest(admins) { adminsOverride = admins; }

export function platformAdmins(cfg = CAMPUS) {
  if (adminsOverride) return adminsOverride;
  return cfg && Array.isArray(cfg.platformAdmins) ? cfg.platformAdmins : [];
}

export function platformAdminFor(email, cfg = CAMPUS) {
  const wanted = String(email || "").trim().toLowerCase();
  if (!wanted) return null;
  return platformAdmins(cfg).find((a) => a && String(a.email || "").toLowerCase() === wanted) || null;
}

const newToken = () => crypto.randomBytes(32).toString("base64url");

/* Ask for a sign-in link. Always answers { sent: true }: a listed admin gets the
 * email; anyone else gets the same words and nothing else happens they can see. The
 * audit records which, under no name but the address asked about. */
export async function requestPlatformLink(db, email, { cfg = CAMPUS } = {}) {
  const admin = platformAdminFor(email, cfg);
  await audit(db, {
    actorKind: "platform", action: "platform.link_requested",
    details: { email: String(email || "").slice(0, 200), listed: !!admin },
  });
  if (!admin) return { sent: true };
  const token = newToken();
  await db.query(`DELETE FROM platform_tokens WHERE admin_email = $1 AND used_at IS NULL`, [admin.email]);
  await db.query(
    `INSERT INTO platform_tokens (token_hash, admin_name, admin_email, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute'))`,
    [sha256Hex(token), admin.name, admin.email, LINK_MINUTES]);
  const origin = (cfg.site && cfg.site.origin) || "";
  await enqueue(db, {
    kind: "platform_signin", dedupeKey: `platform_signin:${admin.email}:${sha256Hex(token).slice(0, 16)}`,
    recipient: { kind: "platform", ref: admin.email },
    vars: { name: admin.name, signin_link: `${origin}/platform/?token=${token}`, link_minutes: String(LINK_MINUTES) },
  });
  return { sent: true };
}

/* Trade a link for a session. One use: the link is spent in the same breath, and an
 * admin the config no longer names gets no session from a link issued earlier. */
export async function exchangePlatformLink(db, token, { cfg = CAMPUS } = {}) {
  const bad = () => new SpillError("platform.link_invalid", "that sign-in link is not valid", { status: 401 });
  if (typeof token !== "string" || !token) throw bad();
  const row = (await db.query(`SELECT * FROM platform_tokens WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!row || row.used_at || new Date(row.expires_at) <= new Date()) throw bad();
  const admin = platformAdminFor(row.admin_email, cfg);
  if (!admin) throw bad();
  // The spend is one atomic update: two exchanges of the same link racing cannot both succeed.
  const spent = await db.query(`UPDATE platform_tokens SET used_at = NOW() WHERE token_hash = $1 AND used_at IS NULL`, [row.token_hash]);
  if (!spent.rowCount) throw bad();
  const session = newToken();
  await db.query(
    `INSERT INTO platform_sessions (token_hash, admin_name, admin_email, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 hour'))`,
    [sha256Hex(session), admin.name, admin.email, SESSION_HOURS]);
  await audit(db, {
    actorKind: "platform", action: "platform.signin", targetType: "platform_admin",
    details: { name: admin.name, email: admin.email },
  });
  return { token: session, name: admin.name, email: admin.email };
}

/* The session behind a platform cookie: { name, email } or null. The config is
 * checked again on every read — removal from the list ends access at once. */
export async function readPlatformSession(db, token, { cfg = CAMPUS } = {}) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = (await db.query(`SELECT * FROM platform_sessions WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  if (!row || row.revoked_at || new Date(row.expires_at) <= new Date()) return null;
  const admin = platformAdminFor(row.admin_email, cfg);
  if (!admin) return null;
  return { name: admin.name, email: admin.email, sessionHash: row.token_hash };
}

export async function endPlatformSession(db, token) {
  if (typeof token !== "string" || !token) return;
  const row = (await db.query(`SELECT admin_name, admin_email FROM platform_sessions WHERE token_hash = $1`, [sha256Hex(token)])).rows[0];
  await db.query(`UPDATE platform_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256Hex(token)]);
  if (row) await audit(db, {
    actorKind: "platform", action: "platform.signout", targetType: "platform_admin",
    details: { name: row.admin_name, email: row.admin_email },
  });
}

/* The reads a platform session may run (Nicholas's ruling, 7 December 2026, on
 * confidentiality finding F-1: "Provide just aggregate information"). Each action
 * named here answers with counts, totals or service figures at instance level —
 * grouped, never a row per person or per case — and carries no record about a
 * person or a case:
 *   ops.metrics        the Service Metrics view: aggregate service totals
 *   ops.health         instance health: queue counts by status, component states
 *   ops.opens          email-open figures grouped by template and week
 *   feedback.summary   rating counts and averages by month, and a pending count
 *   reminders.summary  counts of due reminders by process, ready and held
 * Every other read is refused to a platform session, including reads added later:
 * a new read joins this list only by a deliberate edit that shows its aggregate
 * shape. Two reads that look aggregate stay off the list on purpose:
 * applicants.overview, whose answer is counts but which runs backfills and
 * auto-invites as it answers — a look-only session must change nothing — and
 * purge.ledger, whose rows name the person who ran a purge. */
export const PLATFORM_AGGREGATE_ACTIONS = new Set([
  "ops.metrics", "ops.health", "ops.opens", "feedback.summary", "reminders.summary",
]);

export function platformMayRead(actionName) {
  return PLATFORM_AGGREGATE_ACTIONS.has(String(actionName));
}

/* The per-read record (Nicholas's amendment, 7 December 2026, closing the
 * auditability half of confidentiality finding F-1): every aggregate read a
 * platform session runs is recorded as the router lets it through — which read,
 * when (the row's own timestamp), and by which session, the session named by the
 * first characters of its stored token hash, never the token itself. Nothing
 * about what the read answered is recorded; the five reads answer aggregate
 * figures only. The records live in the instance's audit log under the action
 * "platform.read". A platform session cannot read them back — ops.audit is not
 * an aggregate read and is refused to it — so they are read on the instance by
 * whoever holds the audit permission there, like any other audit row. */
export async function recordPlatformRead(db, { name, sessionHash }, actionName) {
  await audit(db, {
    actorKind: "platform", action: "platform.read", targetType: "platform_admin",
    details: { name, read: String(actionName), session: String(sessionHash || "").slice(0, 12) },
  });
}

/* The principal the router runs the aggregate reads under for a platform session.
 * has() answers true because the router separately refuses a platform session
 * everything except the reads named in PLATFORM_AGGREGATE_ACTIONS — the capability
 * checks inside those few reads are not the boundary; the router's list is.
 * personId is null: a platform admin is not a campus person, and audit rows name
 * them by name instead. */
export function platformPrincipal({ name, email }) {
  return {
    platform: true, name, email, personId: null, roles: [], labels: [],
    has: () => true,
  };
}
