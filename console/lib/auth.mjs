/* Console admins and their sessions (multi-campus Phase 5, W1; control
 * decisions 1–2). Access is named people only: each Support Badgers, Inc.
 * platform admin has their own account and their own password. There is no
 * sign-up and no shared account — an operator creates an admin with
 * ops/console-admin.mjs, which generates the starting password and writes
 * it to the admin's own credential file (mode 0600, outside the
 * repository); the console records only the password's hash. Since
 * 21 November 2026 (Nicholas's ruling) an admin may also enrol a passkey
 * from inside the console (passkeys.mjs): an additional sign-in door, and
 * the proof consequential acts are verified with. The per-admin signing
 * keys this file once recorded are retired — the centre signs with its
 * own key (centre-key.mjs), and migration 009 dropped the column.
 *
 * Password discipline follows NIST SP 800-63B as the instance's local accounts
 * apply it: 15-character minimum, no composition rules, a blocklist screen, and
 * throttling — five failures in fifteen minutes locks the account until the
 * window passes, and twenty from one address locks the address. Every failure
 * answers the same words, and an unknown address costs a decoy hash, so the
 * door does not say which part failed. A session is a 256-bit token kept only
 * as its hash, twelve hours, ended by sign-out, a password change, or the
 * admin's revocation. */

import { hashPassword, verifyPassword, decoyHash, newToken, sha256Hex, newId } from "./crypto.mjs";
import { audit } from "./audit.mjs";
import { txt } from "./text.mjs";

export class ConsoleError extends Error {
  /* `extra` carries machine flags beside the words — the passkey refusals'
   * reauthRequired / enrolRequired, in Connect's shape — which app.mjs
   * merges into the error's JSON for the page to key on. */
  constructor(code, message, status = 400, extra = undefined) {
    super(message); this.code = code; this.status = status; this.extra = extra;
  }
}
const fail = (code, message, status) => new ConsoleError(code, message, status);

const SESSION_HOURS = 12;
const LOCK_FAILURES = 5;
const LOCK_WINDOW_MIN = 15;
const IP_FAILURES = 20;

const BLOCKLIST = ["password", "console", "spill", "badger", "supportbadgers", "administrator",
  "123456789012345", "qwertyuiop123", "letmeinletmein", "changeme123456"];

export function passwordProblem(password, { name = "", email = "" } = {}) {
  const p = String(password || "");
  if (p.length < 15) return txt("password.tooShort");
  if (p.length > 128) return txt("password.tooLong");
  const low = p.toLowerCase();
  /* The blocklist matches the password as a whole (letters and digits only),
   * not as a substring: a passphrase that merely contains a common word is a
   * good password, and refusing it would teach people to choose worse ones. */
  const squeezed = low.replace(/[^a-z0-9]/g, "");
  if (BLOCKLIST.some((w) => squeezed === w.replace(/[^a-z0-9]/g, ""))) return txt("password.blocklisted");
  const local = String(email).split("@")[0].toLowerCase();
  if (local && local.length >= 4 && low.includes(local)) return txt("password.containsEmail");
  const first = String(name).trim().split(/\s+/)[0].toLowerCase();
  if (first && first.length >= 4 && low.includes(first)) return txt("password.containsName");
  return null;
}

export async function createAdmin(db, { name, email, passwordHash }, { actor = "operator-cli" } = {}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!name || !cleanEmail) throw fail("console.admin_incomplete", txt("auth.adminIncomplete"));
  const id = newId();
  await db.query(
    `INSERT INTO console_admins (id, name, email, password_hash, must_change) VALUES ($1, $2, $3, $4, TRUE)`,
    [id, String(name).slice(0, 200), cleanEmail, passwordHash]);
  await audit(db, { adminName: actor, action: "console.admin_created", target: cleanEmail, details: { name } });
  return { id, name, email: cleanEmail };
}

export async function adminByEmail(db, email) {
  const r = await db.query(`SELECT * FROM console_admins WHERE email = $1`, [String(email || "").trim().toLowerCase()]);
  return r.rows[0] || null;
}

/* The lockout counts PASSWORD attempts only (migration 009's method
 * column): a passkey attempt never counts as a password failure — Connect's
 * standing rule, kept by name. Passkey and enrolment attempts are recorded
 * in the same table under their own methods and lock nothing. */
async function locked(db, email, ip) {
  const acct = await db.query(
    `SELECT COUNT(*)::int AS n FROM console_signin_attempts WHERE email = $1 AND ok = FALSE AND method = 'password' AND at > NOW() - ($2 * INTERVAL '1 minute')`,
    [email, LOCK_WINDOW_MIN]);
  if (acct.rows[0].n >= LOCK_FAILURES) return true;
  if (ip) {
    const byIp = await db.query(
      `SELECT COUNT(*)::int AS n FROM console_signin_attempts WHERE ip = $1 AND ok = FALSE AND method = 'password' AND at > NOW() - ($2 * INTERVAL '1 minute')`,
      [ip, LOCK_WINDOW_MIN]);
    if (byIp.rows[0].n >= IP_FAILURES) return true;
  }
  return false;
}
export const isLocked = locked;

/* One sign-in attempt, under its method. The password door and the
 * in-session password proof record 'password'; the passkey door and its
 * proofs record 'passkey'; enrolment refusals and stale-session refusals
 * record their own methods (passkeys.mjs). */
export async function recordSigninAttempt(db, { email, ip = "", ok, method = "password" }) {
  await db.query(`INSERT INTO console_signin_attempts (email, ip, ok, method) VALUES ($1, $2, $3, $4)`,
    [String(email || "").trim().toLowerCase(), String(ip).slice(0, 80), !!ok, method]);
}

/* Open a session for an admin row: the token is returned to the caller to
 * set as the cookie, and only its hash is stored. The session is stamped
 * with its proof (auth_at, migration 009) — a sign-in is fresh proof, and
 * the passkey-set changes are gated on that freshness. */
export async function openSession(db, adminRow, { method = "password" } = {}) {
  const token = newToken();
  await db.query(
    `INSERT INTO console_sessions (token_hash, admin_id, expires_at, auth_at) VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 hour'), NOW())`,
    [sha256Hex(token), adminRow.id, SESSION_HOURS]);
  await audit(db, { adminName: adminRow.name, action: "console.signin", target: adminRow.email, details: { method } });
  return { token, admin: publicAdmin(adminRow) };
}

/* Stamp the session behind a token with a fresh proof (an in-place
 * re-proof in passkeys.mjs): the change that was refused for staleness
 * then passes on this same session. */
export async function stampSessionAuth(db, token) {
  if (typeof token !== "string" || !token) return;
  await db.query(`UPDATE console_sessions SET auth_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256Hex(token)]);
}

/* Sign in. On success returns { token, admin } and the caller sets the cookie;
 * the audit records both outcomes under the account's name when it is known. */
export async function signIn(db, { email, password, ip = "" }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const admin = await adminByEmail(db, cleanEmail);
  const attempt = async (ok) => recordSigninAttempt(db, { email: cleanEmail, ip, ok, method: "password" });
  if (await locked(db, cleanEmail, ip)) {
    await attempt(false);
    throw fail("console.locked", txt("auth.locked"), 429);
  }
  const hash = admin && admin.status === "active" ? admin.password_hash : decoyHash();
  const ok = !!admin && admin.status === "active" && verifyPassword(password || "", hash);
  await attempt(ok);
  if (!ok) {
    await audit(db, { adminName: admin ? admin.name : "unknown", action: "console.signin_failed", target: cleanEmail, details: { method: "password" } });
    throw fail("console.auth_failed", txt("auth.failed"), 401);
  }
  return openSession(db, admin, { method: "password" });
}

export const publicAdmin = (a) => ({ id: a.id, name: a.name, email: a.email, mustChange: !!a.must_change, status: a.status });

/* The admin behind a session token, or null. A revoked admin's sessions are
 * dead even before their rows are swept: status is checked on every read. */
export async function readSession(db, token) {
  if (typeof token !== "string" || !token) return null;
  const r = await db.query(
    `SELECT a.*, s.auth_at AS session_auth_at FROM console_sessions s JOIN console_admins a ON a.id = s.admin_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`, [sha256Hex(token)]);
  const admin = r.rows[0];
  if (!admin || admin.status !== "active") return null;
  /* authAt rides along for the passkey freshness gate (passkeys.mjs); it is
   * the session's last proof, not a fact about the admin. */
  return { ...publicAdmin(admin), authAt: admin.session_auth_at || null };
}

export async function endSession(db, token, { adminName } = {}) {
  if (typeof token !== "string" || !token) return;
  const r = await db.query(`UPDATE console_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256Hex(token)]);
  if (r.rowCount && adminName) await audit(db, { adminName, action: "console.signout", details: {} });
}

export async function changePassword(db, admin, { current, next }) {
  const row = (await db.query(`SELECT * FROM console_admins WHERE id = $1`, [admin.id])).rows[0];
  if (!row || !verifyPassword(current || "", row.password_hash)) throw fail("console.auth_failed", txt("auth.currentMismatch"), 401);
  const problem = passwordProblem(next, row);
  if (problem) throw fail("console.password_weak", problem);
  if (verifyPassword(next || "", row.password_hash)) throw fail("console.password_reused", txt("auth.passwordReused"));
  await db.tx(async (t) => {
    await t.query(`UPDATE console_admins SET password_hash = $2, must_change = FALSE WHERE id = $1`, [admin.id, hashPassword(next)]);
    await t.query(`UPDATE console_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`, [admin.id]);
  });
  await audit(db, { adminName: row.name, action: "console.password_changed", target: row.email, details: {} });
  return { changed: true };
}

/* Revoke an admin: sessions end at once and the name can no longer sign in.
 * The record stays — the audit trail names them — with status revoked. */
export async function revokeAdmin(db, actor, adminId) {
  if (actor.id === adminId) throw fail("console.revoke_self", txt("auth.revokeSelf"), 400);
  const row = (await db.query(`SELECT * FROM console_admins WHERE id = $1`, [adminId])).rows[0];
  if (!row) throw fail("console.admin_unknown", txt("auth.adminUnknown"), 404);
  if (row.status === "revoked") return { admin: publicAdmin(row), already: true };
  await db.tx(async (t) => {
    await t.query(`UPDATE console_admins SET status = 'revoked', revoked_at = NOW(), revoked_by = $2 WHERE id = $1`, [adminId, actor.name]);
    await t.query(`UPDATE console_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`, [adminId]);
  });
  await audit(db, { adminName: actor.name, action: "console.admin_revoked", target: row.email, details: { name: row.name } });
  return { admin: publicAdmin({ ...row, status: "revoked" }) };
}

export async function listAdmins(db) {
  const r = await db.query(`SELECT * FROM console_admins ORDER BY name`);
  return { admins: r.rows.map(publicAdmin) };
}
