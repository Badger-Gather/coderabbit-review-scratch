/* Local accounts for the standalone identity provider (multi-campus Phase 2, W2): a campus
 * email address and a password held by this instance, for campuses or people the campus
 * IdP does not cover.
 *
 * The discipline mirrors the master Admin's (lib/master.mjs), with the password rules of
 * NIST SP 800-63B-4 for a password used on its own: at least 15 characters, no
 * composition rules, no scheduled expiry, and a check against common and
 * context-specific values. Passwords are stored only as scrypt hashes (master.mjs's
 * hashPassword — one storage discipline for every password in SPILL).
 *
 * Recovery is the master Admin's discipline in per-account form: there is no emailed
 * self-service reset. A campus admin issues a set-password link (issueSetPasswordToken);
 * the link is one-time, lives a day, and only its SHA-256 hash is stored. Setting a
 * password — first or again — ends the person's other sessions.
 */

import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { SpillError } from "../errors.mjs";
import { randomToken, sha256Hex } from "../crypto.mjs";
import { hashPassword, verifyPassword, decoyHash } from "../master.mjs";
import { audit } from "../audit.mjs";

export { verifyPassword, decoyHash };

export const LOCAL_MIN_PASSWORD = 15;
export const LOCAL_MAX_PASSWORD = 256;

/* Common values a new password may not be (SP 800-63B-4's blocklist, in the small: the
 * most-guessed passwords, plus this program's own words, checked in passwordProblem). */
const COMMON = new Set([
  "password", "password1", "password123", "123456", "12345678", "123456789", "12345", "qwerty",
  "qwerty123", "letmein", "admin", "administrator", "welcome", "welcome1", "changeme", "default",
  "iloveyou", "football", "baseball", "sunshine", "monkey", "dragon", "master", "shadow",
  "superman", "trustno1", "passw0rd", "p@ssw0rd", "abc123", "111111", "123123", "654321",
  "charlie", "aa123456", "donald", "login", "princess", "solo", "starwars", "whatever",
  "freedom", "hello123", "world123", "test1234", "spill", "spill123", "badger", "badgers",
]);

/* Why a proposed password is refused, or null when it passes: "short" | "long" | "common"
 * | "personal" (it contains the account's own address name or the program's name). The
 * refusal a person sees is one message whatever the cause (copy: errors.auth.password_weak). */
export function passwordProblem(password, { email = "", programName = "" } = {}) {
  const pw = String(password || "");
  if (pw.length < LOCAL_MIN_PASSWORD) return "short";
  if (pw.length > LOCAL_MAX_PASSWORD) return "long";
  const low = pw.toLowerCase();
  if (COMMON.has(low)) return "common";
  if (/^(.)\1+$/.test(pw)) return "common";
  const local = String(email).split("@")[0].toLowerCase();
  if (local && local.length >= 3 && low.includes(local)) return "personal";
  const program = String(programName || "").toLowerCase();
  if (program && low.includes(program)) return "personal";
  return null;
}

/* The local account row for a person, or null. */
export async function localAccountFor(db, personId) {
  return (await db.query(`SELECT * FROM local_accounts WHERE person_id = $1`, [personId])).rows[0] || null;
}

/* The roster person a local sign-in names: this campus's own rows only. */
export async function localPersonByEmail(db, email) {
  return (await db.query(`SELECT * FROM people WHERE account_kind = 'local' AND lower(email) = $1 ORDER BY created_at LIMIT 1`,
    [String(email || "").trim().toLowerCase()])).rows[0] || null;
}

/* Issue a set-password link for a person (a campus admin's act — W3's roster surface, and
 * the recovery path). Returns the raw token once; only its hash is stored. A new link
 * retires the person's earlier unused ones, as a new master starting password does. */
export async function issueSetPasswordToken(db, { personId, issuedBy = null, hours = 24 } = {}) {
  const token = randomToken(32);
  await db.query(`DELETE FROM local_password_tokens WHERE person_id = $1 AND used_at IS NULL`, [personId]);
  await db.query(`INSERT INTO local_password_tokens (token_hash, person_id, issued_by, expires_at)
                  VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 hour'))`,
    [sha256Hex(token), personId, issuedBy, hours]);
  await audit(db, { actorId: issuedBy || undefined, actorKind: issuedBy ? "person" : "system",
    action: "auth.local_password_link", targetType: "person", targetId: personId, details: {} });
  return token;
}

/* Set (or reset) a person's password from a set-password link. One use, then the link is
 * spent whatever happens next; a weak password refuses and the link stays usable, so a
 * typo doesn't burn the only link a person was given. Setting the password ends the
 * person's other sessions. Returns the person. */
export async function setPasswordWithToken(db, { token, password } = {}) {
  const row = (await db.query(`SELECT * FROM local_password_tokens WHERE token_hash = $1 FOR UPDATE`,
    [sha256Hex(String(token || ""))])).rows[0];
  if (!row || row.used_at || new Date(row.expires_at) <= new Date())
    throw new SpillError("auth.set_token", "that set-password link has expired or already been used", { status: 400 });
  const person = (await db.query(`SELECT * FROM people WHERE id = $1`, [row.person_id])).rows[0];
  if (!person) throw new SpillError("auth.set_token", "that set-password link has expired or already been used", { status: 400 });
  const problem = passwordProblem(password, { email: person.email, programName: CAMPUS.campus.programName });
  if (problem) throw new SpillError("auth.password_weak", "that password isn't strong enough", { status: 400, extra: { problem } });
  await db.query(`UPDATE local_password_tokens SET used_at = NOW() WHERE token_hash = $1`, [row.token_hash]);
  await db.query(`INSERT INTO local_accounts (person_id, password_hash, password_changed_at) VALUES ($1, $2, NOW())
                  ON CONFLICT (person_id) DO UPDATE SET password_hash = EXCLUDED.password_hash,
                    password_changed_at = NOW(), updated_at = NOW()`,
    [person.id, hashPassword(String(password))]);
  await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'password set'
                   WHERE person_id = $1 AND revoked_at IS NULL`, [person.id]);
  await audit(db, { actorId: person.id, action: "auth.local_password_set", targetType: "person", targetId: person.id, details: {} });
  return person;
}
