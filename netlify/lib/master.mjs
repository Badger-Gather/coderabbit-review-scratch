/* MASTER ADMIN ACCOUNTS — at most two accounts that sign in at /portal/a with a password, without the
 * intranet.
 *
 * Why they exist: so the owner can run and test Badger SPILL (on badgerspill.org) when the intranet is unreachable, not yet connected, or the thing being tested.
 *
 * How they are set up:
 *   · SPILL_MASTER_ADMINS lists the account names (an email address works), at most two. Removing a
 *     name there ends its sessions at their next request.
 *   · There is no starting password (retired 28 November 2026, with the bootstrap secret; the
 *     owner's ruling). An account's row is created at its first sign-in, which is an ACTIVATION:
 *     the operator mints a one-time activation code against the instance's database
 *     (ops/master-code.mjs) and hands it to the account's holder directly; the holder enters it
 *     at /portal/a with a password of their own choosing, and that password — stored as an
 *     scrypt hash (N=2^15, r=8, p=1) in master_accounts — is the account's from then on.
 *   · Forgot it? Two ways back, neither of them a standing secret (lib/master-codes.mjs): a
 *     saved recovery code the admin made for themselves while signed in, or a one-time
 *     recovery code the operator mints the same way as an activation code. Either sets a new
 *     password; the account then signs in with it.
 *
 * What protects them: the sign-in page is not linked from anywhere; rate limits per network, per
 * account and overall; every attempt is in the audit log; one answer for every failure.
 *
 * What a master admin may do: every capability any SPILL role has, plus testing mode. A master
 * account holds no supporter record, so it is never matched to a SPILL and never mailed — one
 * exception, at the owner's direction (25 November 2026): in testing mode, a copy of an email the
 * master admin pressed send on is delivered to the address they sign in with, when that name is an
 * address on a campus domain (mail/queue.mjs, resolvePresser). No password is ever written to this
 * repository.
 */

import crypto from "node:crypto";
import { config } from "./config.mjs";

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keylen: 32, maxmem: 96 * 1024 * 1024 };
export const MIN_PASSWORD = 8;

export function hashPassword(password, salt = crypto.randomBytes(16)) {
  const key = crypto.scryptSync(String(password).normalize("NFKC"), salt, SCRYPT.keylen, SCRYPT);
  return `scrypt$15$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, logN, r, p, saltB64, keyB64] = parts;
  const N = 2 ** Number(logN);
  if (!(Number(logN) >= 14 && Number(logN) <= 20)) return false;
  const want = Buffer.from(keyB64, "base64url");
  let got;
  try {
    got = crypto.scryptSync(String(password).normalize("NFKC"), Buffer.from(saltB64, "base64url"), want.length,
      { N, r: Number(r), p: Number(p), maxmem: 256 * N * Number(r) + 1024 * 1024 });
  } catch { return false; }
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/* A fixed hash, checked when the account name is unknown, so an unknown name costs the same time. */
let decoy = null;
export function decoyHash() { return decoy || (decoy = hashPassword(crypto.randomBytes(18).toString("base64url"))); }

/* ---------- the account list ---------- */

export function masterAccounts() { return config().master.accounts; }
export function masterAccount(user) {
  const a = masterAccounts();
  return Object.prototype.hasOwnProperty.call(a, String(user || "")) ? a[String(user)] : null;
}
export function masterSigninAvailable() { return Object.keys(masterAccounts()).length > 0 && config().rateKey.length >= 32; }

/* The address on a master account's people row: reserved, undeliverable, unique per account, and never
 * the account name itself (the owner may also have a Connect account with that address). */
export const masterAddress = (user) => `master-${crypto.createHash("sha256").update(String(user)).digest("hex").slice(0, 16)}@master-admin.invalid`;
