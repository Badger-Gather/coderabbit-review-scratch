/* MASTER ADMIN ONE-TIME CODES — the single mechanism that replaces the starting password and
 * the bootstrap secret (owner's ruling, 28 November 2026; migration 079).
 *
 * Three purposes, one table (master_codes), one shape — the shape the platform sign-in links
 * and the standalone set-password tokens already use: a code is generated from the CSPRNG,
 * only its SHA-256 hash is stored, it is spent in one atomic update, and it carries an expiry
 * when it travels.
 *
 *   activation — minted by the operator (ops/master-code.mjs) for an account named in
 *     SPILL_MASTER_ADMINS that has no master_accounts row yet. The holder types it at
 *     /portal/a with a password of their own choosing; spending it creates the row with that
 *     password. Per instance (minted against one instance's database), per account, one use,
 *     7 days to spend — the provisioning run and the owner's deploy command sit between the
 *     minting and the first sign-in, and the code is handed over directly, never by email.
 *   recovery — minted by the operator for an account that has a row, when the Admin has
 *     forgotten their password. Spending it at /portal/a sets a new password; it does not
 *     sign anyone in. 24 hours (NIST SP 800-63B-4 §4.2.1.2 caps an issued recovery code sent
 *     by email at 24 hours; this code is handed over directly, and the cap is kept anyway).
 *     The recovery authority is the operator — whoever holds the instance's database — which
 *     is exactly who held it before: the hands that could set a new SPILL_MASTER_PASSWORD and
 *     redeploy. Issuing and spending are both in the audit log.
 *   saved — recovery codes an Admin makes for themselves while signed in (auth.master
 *     .recoverycodes.generate), NIST SP 800-63B-4 §4.2.1.1: each at least 64 bits (these carry
 *     128), stored hashed, used once, no expiry; making a new set replaces the old one.
 *
 * A code is 128 bits from the CSPRNG, written as 26 base32 characters in groups of four so a
 * person can read it over the phone and type it (OWASP Forgot Password Cheat Sheet: tokens
 * randomly generated with a cryptographically safe algorithm, long enough against brute
 * force, stored securely, single use, expiring after an appropriate period). Guessing is
 * bounded by the sign-in door's own rate limits and CAPTCHA gate — the code doors share them.
 */

import crypto from "node:crypto";
import { sha256Hex } from "./crypto.mjs";
import { SpillError } from "./errors.mjs";

export const ACTIVATION_TTL_HOURS = 24 * 7;
export const RECOVERY_TTL_HOURS = 24;
export const SAVED_CODE_COUNT = 8;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/* 16 random bytes as 26 base32 characters (128 bits), grouped in fours for reading aloud. */
export function newMasterCode() {
  const bytes = crypto.randomBytes(16);
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out.replace(/(.{4})/g, "$1-").replace(/-$/, "");
}

/* What a person types is matched loosely — case, spaces and dashes don't matter — and hashed
 * the same way at minting and at spending, so the hash is the lookup key. */
export const masterCodeHash = (code) => sha256Hex(String(code || "").toUpperCase().replace(/[^A-Z2-7]/g, ""));

async function insertCode(db, { account, purpose, issuedBy, ttlHours }) {
  const code = newMasterCode();
  await db.query(
    `INSERT INTO master_codes (account, purpose, code_hash, issued_by, expires_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $5::int IS NULL THEN NULL ELSE NOW() + ($5 * INTERVAL '1 hour') END)`,
    [account, purpose, masterCodeHash(code), issuedBy || "", ttlHours]);
  return code;
}

/* Mint one operator code (activation or recovery). A fresh code replaces any unspent one of
 * the same purpose for the account — the standalone tokens' rule — so at most one travels at
 * a time. Returns the code itself, once; only its hash is kept. */
export async function mintMasterCode(db, { account, purpose, issuedBy = "", ttlHours = null }) {
  await db.query(`DELETE FROM master_codes WHERE account = $1 AND purpose = $2 AND used_at IS NULL`, [account, purpose]);
  return insertCode(db, { account, purpose, issuedBy, ttlHours });
}

/* A fresh saved set replaces the old one whole (NIST: a saved code is invalidated after use;
 * a replacement set may be requested at any time). Returns the codes, once. */
export async function mintSavedCodeSet(db, { account, count = SAVED_CODE_COUNT }) {
  await db.query(`DELETE FROM master_codes WHERE account = $1 AND purpose = 'saved' AND used_at IS NULL`, [account]);
  const codes = [];
  for (let i = 0; i < count; i++) codes.push(await insertCode(db, { account, purpose: "saved", issuedBy: "self", ttlHours: null }));
  return codes;
}

export async function savedCodeCount(db, account) {
  const r = await db.query(
    `SELECT COUNT(*)::int AS n FROM master_codes WHERE account = $1 AND purpose = 'saved' AND used_at IS NULL`, [account]);
  return r.rows[0].n;
}

/* Spend a code: find it by hash among the purposes allowed, refuse a spent or expired one,
 * and spend it in one atomic update so two spends racing cannot both succeed. Returns the
 * code's row (its purpose says which route was taken), or null for every failure — the doors
 * answer all failures the same way. Call inside the door's transaction. */
export async function spendMasterCode(db, { account, purposes, code }) {
  const hash = masterCodeHash(code);
  if (!hash) return null;
  const row = (await db.query(
    `SELECT * FROM master_codes WHERE code_hash = $1 AND account = $2 AND purpose = ANY($3) FOR UPDATE`,
    [hash, account, purposes])).rows[0];
  if (!row || row.used_at || (row.expires_at && new Date(row.expires_at) <= new Date())) return null;
  const spent = await db.query(`UPDATE master_codes SET used_at = NOW() WHERE id = $1 AND used_at IS NULL`, [row.id]);
  if (!spent.rowCount) return null;
  return row;
}

/* End every unspent code of the given purposes for an account (a completed recovery ends the
 * other outstanding recovery codes; the operator's revoke does all three). */
export async function endMasterCodes(db, { account, purposes }) {
  const r = await db.query(
    `UPDATE master_codes SET used_at = NOW() WHERE account = $1 AND purpose = ANY($2) AND used_at IS NULL`,
    [account, purposes]);
  return r.rowCount;
}

export const masterCodeRefused = () => new SpillError("auth.master_failed", "master sign-in refused", { status: 401 });
