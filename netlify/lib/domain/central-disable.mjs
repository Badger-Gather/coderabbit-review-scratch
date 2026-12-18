/* The central disable, instance side (multi-campus Phase 2, W7; control decision 1).
 * The centre's one direct power over an account: a named Support Badgers, Inc.
 * platform admin disables one account at once, for safety or abuse only. The
 * instruction is a signed object; the instance verifies it against the CENTRE's
 * public key pinned in the campus config (campus/<id>.json ›
 * centralDisable.centreKey — one public key for the whole channel) and honours
 * nothing else.
 *
 * The trust root moved on 21 November 2026 (Nicholas's ruling): the config used
 * to pin each named admin's own key, and the instruction verified against the
 * key of the admin it named. Admins hold no keys now — a console admin
 * authorises an act by verifying it with their passkey, and the CONSOLE signs
 * with the centre's single key, held server-side. The payload still names the
 * authorising admin, and the record still shows who authorised the disable
 * (central_disabled_by, the audit's details): what changed is only which key
 * the signature is checked against. An instruction signed by anything but the
 * centre's key is refused as a bad signature; no centre key pinned means the
 * channel is closed and every instruction is refused (central.admin — the
 * refusal this door has always given a caller it is not set up to hear).
 *
 * The signed payload binds its purpose and audience: { v, kind, id, campus, email,
 * reason, admin, issuedAt, expiresAt } serialised in exactly that key order, signed
 * with Ed25519. Verification refuses, and logs, anything malformed, unsigned or
 * wrongly signed, for another campus, expired or not yet valid, on a ground other
 * than safety or abuse, or already applied — the instruction id is spent in the
 * same transaction that applies the disable, so a replay can never apply twice.
 * Applying ends the person's access at once (every sign-in path reads the flag:
 * people.mjs derives intranet_active with it, the local and OIDC doors included),
 * and the campus's own admins see a central safety disable they cannot lift —
 * suspension restore and roster reactivation both refuse while the flag stands.
 * Reinstatement is a central act; no instance code path clears it.
 *
 * The cadence check is the worker's sweep (worker.mjs › TASKS.centralDisable): it
 * re-ends access for anyone centrally disabled, so a session created by any path
 * that missed the flag does not survive the cadence. */

import crypto from "node:crypto";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { viaPool } from "../db.mjs";
import { endAccess } from "../people.mjs";
import { invalidateSharedState } from "../shared-state.mjs";

export const CENTRAL_REASONS = ["safety", "abuse"];
const MAX_LIFETIME_MS = 48 * 60 * 60 * 1000;   // an instruction lives at most two days
const SKEW_MS = 5 * 60 * 1000;                  // issued-at may lead this clock by five minutes
const FIELDS = ["v", "kind", "id", "campus", "email", "reason", "admin", "issuedAt", "expiresAt"];

let keyOverride = undefined;
/* Tests stand in for the centre: their own keypair, never a real one. Pass
 * null to stand in for a campus that pins no centre key. */
export function setCentralKeyForTest(x) { keyOverride = x; }

/* The centre's public key this instance pins, as the raw base64url x — or
 * null when the config pins none and the channel is closed. */
export function centralKey(cfg = CAMPUS) {
  if (keyOverride !== undefined) return keyOverride;
  const block = cfg && cfg.centralDisable;
  return block && typeof block.centreKey === "string" && block.centreKey ? block.centreKey : null;
}

const fail = (code, message) => new SpillError(code, message, { status: 403 });

/* The exact bytes a signature covers: the payload's fields, in the fixed order,
 * nothing else. An envelope carrying extra fields is malformed, not trimmed. */
function canonical(payload) {
  const out = {};
  for (const f of FIELDS) out[f] = payload[f];
  return JSON.stringify(out);
}

function shape(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const keys = Object.keys(payload);
  if (keys.length !== FIELDS.length || !FIELDS.every((f) => keys.includes(f))) return false;
  if (payload.v !== 1 || payload.kind !== "spill-central-disable") return false;
  for (const f of ["id", "campus", "email", "admin"]) if (typeof payload[f] !== "string" || !payload[f] || payload[f].length > 200) return false;
  if (!/^[^@\s]+@[^@\s]+$/.test(payload.email)) return false;
  return true;
}

function centreKeyObject(cfg) {
  const x = centralKey(cfg);
  if (!x) return null;
  try {
    return crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  } catch { return null; }
}

/* A refusal is logged through the pool, not the caller's handle: the caller's
 * transaction rolls back when the instruction is refused, and the log must survive it. */
async function refused(db, why, payload) {
  await audit(viaPool(), {
    actorKind: "system", action: "central.disable_refused", targetType: "person",
    details: { why, id: payload && typeof payload.id === "string" ? payload.id.slice(0, 100) : null,
               admin: payload && typeof payload.admin === "string" ? payload.admin.slice(0, 100) : null },
  }).catch(() => {});
}

/* Verify one envelope { payload, signature } and apply it. Returns { disabled, email,
 * admin, reason } on success; throws a SpillError (and logs the refusal) otherwise. */
export async function applyCentralDisable(db, envelope, { cfg = CAMPUS, now = new Date() } = {}) {
  const payload = envelope && envelope.payload;
  const signature = envelope && envelope.signature;
  const bad = async (code, message) => { await refused(db, code, payload); throw fail(code, message); };
  if (!shape(payload) || typeof signature !== "string" || !signature) {
    return bad("central.malformed", "the instruction is not in the form the channel accepts");
  }
  const campusId = (cfg.campus && cfg.campus.id) || cfg.id;
  if (payload.campus !== campusId) return bad("central.campus", "the instruction names another campus");
  if (!CENTRAL_REASONS.includes(payload.reason)) return bad("central.reason", "a central disable is for safety or abuse only");
  const issued = Date.parse(payload.issuedAt), expires = Date.parse(payload.expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || expires <= issued || expires - issued > MAX_LIFETIME_MS ||
      issued - now.getTime() > SKEW_MS || expires <= now.getTime()) {
    return bad("central.expired", "the instruction is expired, not yet valid, or lives too long");
  }
  const key = centreKeyObject(cfg);
  if (!key) return bad("central.admin", "this instance pins no centre key, so the central channel is closed");
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(canonical(payload), "utf8"), key, Buffer.from(signature, "base64url")); } catch { ok = false; }
  if (!ok) return bad("central.signature", "the instruction's signature does not verify");
  const person = (await db.query(`SELECT id, central_disabled_at FROM people WHERE lower(email) = lower($1) ORDER BY created_at LIMIT 1`, [payload.email])).rows[0];
  if (!person) return bad("central.no_account", "no account on this instance holds that address");
  const spent = (await db.query(`SELECT 1 FROM central_instructions WHERE instruction_id = $1`, [payload.id])).rows[0];
  if (spent) return bad("central.replay", "that instruction was already applied");
  const hash = crypto.createHash("sha256").update(canonical(payload)).digest("hex");
  await db.query(
    `INSERT INTO central_instructions (instruction_id, admin_name, email, reason, issued_at, expires_at, payload_sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [payload.id, payload.admin, payload.email, payload.reason, new Date(issued), new Date(expires), hash]);
  await db.query(
    `UPDATE people SET central_disabled_at = NOW(), central_disabled_reason = $2, central_disabled_by = $3,
            central_instruction_id = $4, intranet_active = FALSE, updated_at = NOW() WHERE id = $1`,
    [person.id, payload.reason, payload.admin, payload.id]);
  await endAccess(db, person.id, { reason: "central_disable" });
  await audit(db, {
    actorKind: "system", action: "central.disabled", targetType: "person", targetId: person.id,
    details: { admin: payload.admin, reason: payload.reason, instruction: payload.id },
  });
  // The disable switches the person off, which takes them out of the Directory (shared-state.mjs).
  await invalidateSharedState();
  return { disabled: true, email: payload.email, admin: payload.admin, reason: payload.reason };
}

/* What a person's page and the roster show about a central disable: null when none. */
export async function centralDisableOf(db, personId) {
  const r = (await db.query(
    `SELECT central_disabled_at, central_disabled_reason, central_disabled_by FROM people WHERE id = $1`, [personId])).rows[0];
  if (!r || !r.central_disabled_at) return null;
  return { at: r.central_disabled_at, reason: r.central_disabled_reason, by: r.central_disabled_by };
}

/* The cadence sweep: access ends again for everyone centrally disabled, so nothing
 * that slipped a session past the flag keeps it. */
export async function sweepCentralDisables(db) {
  const rows = (await db.query(
    `SELECT p.id FROM people p WHERE p.central_disabled_at IS NOT NULL
       AND EXISTS (SELECT 1 FROM staff_sessions s WHERE s.person_id = p.id AND s.revoked_at IS NULL)`)).rows;
  for (const r of rows) await endAccess(db, r.id, { reason: "central_disable" });
  return { held: rows.length };
}
