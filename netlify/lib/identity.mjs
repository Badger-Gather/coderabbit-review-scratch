/* THE SUBMITTER IDENTITY STORE.
 *
 * What is kept, per case, in identity.submitter_identities:
 *   salt           32 random bytes, generated for this case only
 *   submitter_ref  HMAC-SHA256(hmacKey[v], salt ‖ address) — the only identity value a case row holds
 *   email_enc      AES-256-GCM(encKey[v], address)
 * The two keys live only in the environment, never in the database, and both are versioned.
 *
 * What this buys, stated plainly:
 *   · A case row, an export of case tables, a report, a queue row or a log line carries no address.
 *   · submitter_ref is not a reusable fingerprint: the same address in two cases yields two
 *     unrelated refs, because each case has its own salt. No repeat-submitter profiling exists.
 *   · A database copy without the encryption key does not reveal addresses.
 * What it does not buy (docs/CONFIDENTIALITY.md): anyone holding the database AND the keys can
 * decrypt active mappings; a SPILL's own text can identify its writer; addresses persist in mail
 * threads, spreadsheet version history, exports and backups.
 *
 * After a purge the salt and ciphertext are gone, so nothing — not the keys, not the ref — can
 * reconstruct the address from this store, and a tombstone stops anything recreating it.
 */

import crypto from "node:crypto";
import { config, missingFor } from "./config.mjs";
import { encrypt, decrypt, hmacHex } from "./crypto.mjs";
import { SpillError } from "./errors.mjs";
import { normalizeAddress } from "../../site/shared/address.mjs";

function keys() {
  const c = config();
  const missing = missingFor("identity");
  if (missing.length) throw new SpillError("config.missing", `identity keys missing: ${missing.join(", ")}`, { status: 503 });
  return { enc: c.identityEncKeys, encActive: c.identityEncActive, mac: c.submitterHmacKeys, macActive: c.submitterHmacActive };
}

export function computeRef(macKey, salt, address) {
  return hmacHex(macKey, `${salt}\u0000${address}`);
}

/* Create the mapping for a new case. Returns submitter_ref. Call inside the intake transaction. */
export function prepareIdentity(address) {
  const k = keys();
  const salt = crypto.randomBytes(32).toString("base64url");
  const ref = computeRef(k.mac[k.macActive], salt, address);
  return { salt, ref, emailEnc: encrypt(k.enc, k.encActive, address), encVersion: k.encActive, macVersion: k.macActive };
}

export async function storeIdentity(db, caseId, prepared) {
  const tomb = await db.query(`SELECT 1 FROM identity_tombstones WHERE case_id = $1`, [caseId]);
  if (tomb.rows.length) throw new SpillError("identity.purged", "refusing to recreate a purged mapping");
  await db.query(
    `INSERT INTO identity.submitter_identities (case_id, submitter_ref, salt, email_enc, enc_key_version, hmac_key_version)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [caseId, prepared.ref, prepared.salt, prepared.emailEnc, prepared.encVersion, prepared.macVersion]);
}

/* The address for a case, for an authorised purpose only. Never logged by this function. */
export async function addressForCase(db, caseId) {
  const r = await db.query(`SELECT email_enc, purged_at FROM identity.submitter_identities WHERE case_id = $1`, [caseId]);
  const row = r.rows[0];
  if (!row || row.purged_at || !row.email_enc) throw new SpillError("identity.purged", "Identity mapping purged");
  const k = keys();
  return decrypt(k.enc, row.email_enc);
}

/* The same answers for a page of cases at once (the speed fixes, 2 December 2026): one read for
 * the page, decrypted here, answering a Map of case id → address. A case whose row is missing or
 * purged is simply absent — that absence is a recorded state, and the caller reads it as one.
 * Anything else that keeps a live mapping from being read — the key ring missing, or a row that
 * will not decrypt — stops the whole read with an error instead (fail closed, 4 December 2026):
 * the batch caller passes absence on as "purged", so guessing here would write a wipe into the
 * identity workbook for a mapping that was never purged. */
export async function addressesForCases(db, caseIds) {
  const out = new Map();
  if (!caseIds.length) return out;
  const rows = (await db.query(`SELECT case_id, email_enc, purged_at FROM identity.submitter_identities WHERE case_id = ANY($1)`, [caseIds])).rows;
  const live = rows.filter((r) => !r.purged_at && r.email_enc);
  if (!live.length) return out;
  const k = keys();   // a missing key ring is an error the caller must see, never an empty page
  for (const r of live) {
    try { out.set(r.case_id, decrypt(k.enc, r.email_enc)); }
    catch { throw new SpillError("identity.unavailable", "an identity mapping could not be decrypted; the read stops rather than guess", { status: 503 }); }
  }
  return out;
}

/* A small secret that must wait in a queue row until it is sent (a private-link token) is sealed with
 * the identity encryption key, so a database copy alone cannot open the link. */
export function sealSecret(plaintext) {
  const k = keys();
  return encrypt(k.enc, k.encActive, plaintext);
}

export function openSecret(packed) {
  const k = keys();
  return decrypt(k.enc, packed);
}

export async function identityStatus(db, caseId) {
  const r = await db.query(`SELECT purged_at FROM identity.submitter_identities WHERE case_id = $1`, [caseId]);
  if (!r.rows.length) return "missing";
  return r.rows[0].purged_at ? "purged" : "active";
}

/* Does `address` belong to this case? Used to recognise a SPILLer's reply and the lost-link form,
 * without storing or comparing the raw address anywhere else. */
export async function matchesCase(db, caseId, address) {
  const norm = normalizeAddress(address);
  if (!norm.ok) return false;
  const r = await db.query(`SELECT submitter_ref, salt, hmac_key_version, purged_at FROM identity.submitter_identities WHERE case_id = $1`, [caseId]);
  const row = r.rows[0];
  if (!row || row.purged_at || !row.salt) return false;
  const k = keys();
  const mac = k.mac[row.hmac_key_version];
  if (!mac) return false;
  return crypto.timingSafeEqual(Buffer.from(computeRef(mac, row.salt, norm.address)), Buffer.from(row.submitter_ref));
}

/* Cases whose active mapping matches `address` (bounded scan; per-case salts make an index
 * impossible by design). Optionally restricted to a set of case statuses. */
export async function casesForAddress(db, address, { statuses = null, limit = 2000 } = {}) {
  const norm = normalizeAddress(address);
  if (!norm.ok) return [];
  const k = keys();
  const rows = (await db.query(
    `SELECT si.case_id, si.submitter_ref, si.salt, si.hmac_key_version
       FROM identity.submitter_identities si JOIN cases c ON c.id = si.case_id
      WHERE si.purged_at IS NULL ${statuses ? "AND c.status = ANY($1)" : ""}
      ORDER BY c.received_at DESC LIMIT ${Number(limit)}`, statuses ? [statuses] : [])).rows;
  const out = [];
  for (const row of rows) {
    const mac = k.mac[row.hmac_key_version];
    if (!mac) continue;
    if (computeRef(mac, row.salt, norm.address) === row.submitter_ref) out.push(row.case_id);
  }
  return out;
}

/* Remove the mapping. Leaves submitter_ref (now unrecomputable) so the case keeps its shape. */
export async function purgeIdentity(db, caseId, purgeId, spillId) {
  await db.query(
    `UPDATE identity.submitter_identities SET salt = NULL, email_enc = NULL, enc_key_version = NULL, purged_at = NOW()
      WHERE case_id = $1 AND purged_at IS NULL`, [caseId]);
  await db.query(`INSERT INTO identity_tombstones (case_id, purge_id, spill_id) VALUES ($1, $2, $3) ON CONFLICT (case_id) DO NOTHING`,
    [caseId, purgeId, spillId]);
  await db.query(`UPDATE cases SET identity_purged = TRUE, updated_at = NOW() WHERE id = $1`, [caseId]);
}

/* Reapply every tombstone (after a restore). Idempotent. */
export async function enforceTombstones(db) {
  const r = await db.query(
    `UPDATE identity.submitter_identities si SET salt = NULL, email_enc = NULL, enc_key_version = NULL, purged_at = COALESCE(si.purged_at, NOW())
       FROM identity_tombstones t WHERE t.case_id = si.case_id AND si.email_enc IS NOT NULL RETURNING si.case_id`);
  if (r.rows.length) await db.query(`UPDATE cases SET identity_purged = TRUE WHERE id = ANY($1)`, [r.rows.map((x) => x.case_id)]);
  return r.rows.length;
}
