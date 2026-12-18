/* The centre channel beyond the disable (multi-campus Phase 5, W2–W4).
 *
 * Phase 2 (W7) built one signed instruction: the central disable, in
 * central-disable.mjs, deliberately left untouched by this phase. Phase 5's
 * console needs three more, and they follow the disable's discipline exactly:
 * a payload whose fields sign in a fixed order, an Ed25519 signature by the
 * centre, verification against the centre's public key pinned in this
 * campus's own config (centralDisable.centreKey — one pin for the whole
 * channel), and refusals that name the failed check and land in this
 * instance's audit log. Nothing here trusts the network, an address, or a
 * shared secret. Where the disable throws its refusals (its door answers
 * errors), this channel returns them as values — { ok: false, refused } —
 * because its callers are the console's records, which keep a refusal as a
 * fact beside the deliveries that applied.
 *
 * The pin was per-admin when this channel was built (centralDisable.keys,
 * one entry per named admin, verified against the named admin's key). Since
 * 21 November 2026 the pin is the centre's single key: the console signs
 * only inside a request that passed the authorising admin's passkey
 * step-up, and the payload's admin field — still carried, still audited —
 * names who authorised the act. See central-disable.mjs's header.
 *
 *   spill-central-status        a read: this instance's schema state, its own
 *                               setup checks, and headline counts. Changes
 *                               nothing; its id is not spent, so the centre
 *                               may ask again. The answer carries operations
 *                               facts only — never a case, a message, or a
 *                               person's record beyond counts.
 *   spill-central-distribution  the centre's complete approved share set
 *                               (Phase 2 W4's package format), applied
 *                               through importShared: the package replaces
 *                               the shared set whole — a resource it no
 *                               longer lists is retired here, from whatever
 *                               campus it came — and a campus's own Hidden
 *                               flags survive. The instruction id is spent
 *                               in central_deliveries in the same
 *                               transaction, so a replay applies nothing
 *                               twice.
 *   spill-central-reinstate     the disable's counterpart: clears the four
 *                               central-disable columns on the named account,
 *                               restoring exactly the state the campus itself
 *                               had set (a campus suspension still stands).
 *                               There is no other code path that clears a
 *                               central disable — a campus cannot lift one,
 *                               and neither can this instance's own admins.
 *
 * Reconciled against central-disable.mjs on the Mac, 20 November 2026: the
 * audit helper is lib/audit.mjs's audit() with its real shape; the campus id
 * resolves as the disable's does; refusals are logged through the pool so
 * they survive any rollback, as the disable's are. */

import crypto from "node:crypto";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { audit } from "../audit.mjs";
import { viaPool, tx } from "../db.mjs";
import { centralKey } from "./central-disable.mjs";
import { runSetupChecks } from "../setup-checks.mjs";
import { importShared } from "../providers/standalone-resources.mjs";
import { invalidateSharedState } from "../shared-state.mjs";

export const STATUS_KIND = "spill-central-status";
export const DISTRIBUTION_KIND = "spill-central-distribution";
export const REINSTATE_KIND = "spill-central-reinstate";

/* Field order per kind: the signature covers JSON.stringify of the payload
 * rebuilt in exactly this order, as the disable's does. The console's
 * signing module (console/lib/signing.mjs) holds the same table. */
const FIELDS = {
  [STATUS_KIND]: ["v", "kind", "id", "campus", "admin", "issuedAt"],
  [DISTRIBUTION_KIND]: ["v", "kind", "id", "campus", "admin", "issuedAt", "pkgSha", "pkg"],
  [REINSTATE_KIND]: ["v", "kind", "id", "campus", "email", "admin", "issuedAt", "expiresAt"],
};

const SKEW_MS = 5 * 60 * 1000;                  // issued-at may lead or lag this clock by five minutes
const MAX_LIFETIME_MS = 48 * 60 * 60 * 1000;    // an instruction with an expiry lives at most two days
const MAX_PKG_CHARS = 512 * 1024;

let keyOverride = undefined;
/* Tests stand in for the centre: their own keypair, never a real one — the
 * disable's own seam, in its shape. Pass null for a campus pinning no key. */
export function setChannelKeyForTest(x) { keyOverride = x; }

function centreKeyObject(cfg) {
  const x = keyOverride !== undefined ? keyOverride : centralKey(cfg);
  if (!x) return null;
  try {
    return crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" });
  } catch { return null; }
}

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const parseTime = (v) => (typeof v === "string" ? Date.parse(v) : NaN);

/* The checks every kind shares, mirroring the disable's. Returns { payload }
 * in canonical field order, or { refusal } naming the failed check in the
 * channel's vocabulary (central.* codes, as the disable's refusals carry). */
function verify(kind, payload, signature, cfg, now) {
  const fields = FIELDS[kind];
  if (!isObj(payload) || payload.kind !== kind) return { refusal: "central.malformed" };
  if (payload.v !== 1) return { refusal: "central.malformed" };
  const keys = Object.keys(payload);
  if (keys.length !== fields.length || !fields.every((f) => keys.includes(f))) return { refusal: "central.malformed" };
  if (!isStr(payload.id, 200) || !isStr(payload.admin, 200) || !isStr(payload.campus, 200)) return { refusal: "central.malformed" };
  if (typeof signature !== "string" || !signature) return { refusal: "central.malformed" };
  const campusId = (cfg && cfg.campus && cfg.campus.id) || (cfg && cfg.id);
  if (payload.campus !== campusId) return { refusal: "central.campus" };
  const issued = parseTime(payload.issuedAt);
  if (!Number.isFinite(issued)) return { refusal: "central.expired" };
  if (fields.includes("expiresAt")) {
    const expires = parseTime(payload.expiresAt);
    if (!Number.isFinite(expires) || expires <= issued || expires - issued > MAX_LIFETIME_MS ||
        issued - now > SKEW_MS || expires <= now) return { refusal: "central.expired" };
  } else if (Math.abs(now - issued) > SKEW_MS) {
    return { refusal: "central.expired" };
  }
  const key = centreKeyObject(cfg);
  if (!key) return { refusal: "central.admin" };
  const canonical = {};
  for (const f of fields) canonical[f] = payload[f];
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(JSON.stringify(canonical), "utf8"), key, Buffer.from(signature, "base64url")); } catch { ok = false; }
  if (!ok) return { refusal: "central.signature" };
  return { payload: canonical };
}

/* A refusal is logged through the pool, not the caller's handle, so the log
 * survives whatever the caller's work does next — the disable's pattern. */
async function refuse(kind, payload, refusal) {
  await audit(viaPool(), {
    actorKind: "system", action: "central.channel_refused",
    details: { why: refusal, kind,
               id: isObj(payload) && typeof payload.id === "string" ? payload.id.slice(0, 100) : null,
               admin: isObj(payload) && typeof payload.admin === "string" ? payload.admin.slice(0, 100) : null },
  }).catch(() => {});
  return { ok: false, refused: refusal };
}

const envelopeParts = (envelope) => ({
  payload: envelope && envelope.payload,
  signature: envelope && envelope.signature,
});

/* ---------- status (W2) ---------- */

export async function applyStatus(db, envelope, { cfg = CAMPUS, now = new Date() } = {}) {
  const { payload, signature } = envelopeParts(envelope);
  const v = verify(STATUS_KIND, payload, signature, cfg, now.getTime());
  if (v.refusal) return refuse(STATUS_KIND, payload, v.refusal);
  const p = v.payload;
  const [schema, checks, people, casesOpen, resources] = await Promise.all([
    db.query(`SELECT
      (SELECT COUNT(*)::int FROM spill_migrations) AS applied,
      (SELECT name FROM spill_migrations ORDER BY name DESC LIMIT 1) AS latest`),
    runSetupChecks(db),
    db.query(`SELECT COUNT(*)::int AS n FROM people WHERE account_kind NOT IN ('fixture', 'test')`),
    db.query(`SELECT COUNT(*)::int AS n FROM cases WHERE status NOT IN ('closed', 'sent') AND NOT is_test`),
    db.query(`SELECT
      COUNT(*) FILTER (WHERE origin = 'local')::int AS local,
      COUNT(*) FILTER (WHERE origin = 'shared')::int AS shared
      FROM local_resources WHERE state <> 'retired'`),
  ]);
  await audit(db, {
    actorKind: "system", action: "central.status_read",
    details: { admin: p.admin, instruction: p.id },
  }).catch(() => {});
  return {
    ok: true, campus: p.campus, at: now.toISOString(),
    schema: { applied: schema.rows[0].applied, latest: schema.rows[0].latest },
    /* The release this instance runs, as provisioning recorded it in the
     * instance's environment (Phase 5, W5): the console verifies release
     * offers against the instance's own word, so the word comes from here. */
    release: process.env.SPILL_RELEASE || null,
    checks,
    counts: {
      people: people.rows[0].n,
      casesOpen: casesOpen.rows[0].n,
      resourcesLocal: resources.rows[0].local,
      resourcesShared: resources.rows[0].shared,
    },
  };
}

/* ---------- distribution (W3) ---------- */

export async function applyDistribution(db, envelope, { cfg = CAMPUS, now = new Date() } = {}) {
  const { payload, signature } = envelopeParts(envelope);
  const v = verify(DISTRIBUTION_KIND, payload, signature, cfg, now.getTime());
  if (v.refusal) return refuse(DISTRIBUTION_KIND, payload, v.refusal);
  const p = v.payload;
  if (typeof p.pkg !== "string" || !p.pkg.length || p.pkg.length > MAX_PKG_CHARS) return refuse(DISTRIBUTION_KIND, p, "central.bad_package");
  const sha = crypto.createHash("sha256").update(p.pkg, "utf8").digest("base64url");
  if (sha !== p.pkgSha) return refuse(DISTRIBUTION_KIND, p, "central.bad_package_hash");
  let pkg;
  try { pkg = JSON.parse(p.pkg); } catch { return refuse(DISTRIBUTION_KIND, p, "central.bad_package"); }
  if (!isObj(pkg) || pkg.kind !== "spill-resource-share" || pkg.schema !== 1 || !Array.isArray(pkg.resources) ||
      typeof pkg.campus !== "string" || !pkg.campus) {
    return refuse(DISTRIBUTION_KIND, p, "central.bad_package");
  }
  const out = await tx(async (t) => {
    const spent = await t.query(
      `INSERT INTO central_deliveries (id, kind, admin, detail) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [p.id, p.kind, p.admin, JSON.stringify({ from: pkg.campus, resources: pkg.resources.length })]);
    if (!spent.rows.length) return { refusal: "central.replay" };
    const applied = await importShared(t, pkg);
    await audit(t, {
      actorKind: "system", action: "central.distribution_applied",
      details: { admin: p.admin, instruction: p.id, from: pkg.campus, resources: pkg.resources.length, retired: applied.retired },
    });
    return { done: { ok: true, applied: applied.applied, retired: applied.retired, from: pkg.campus } };
  });
  /* A refusal found inside the transaction is logged only after it closes:
   * the refusal log goes through the pool, and a pool write awaited from
   * inside an open transaction can deadlock against the transaction's own
   * connection (proven in the Phase 5 W2 tests) — the disable's discipline
   * is the same: log after the fact, through the pool, so it survives. */
  if (out.refusal) return refuse(DISTRIBUTION_KIND, p, out.refusal);
  return out.done;
}

/* ---------- reinstate (W4) ---------- */

export async function applyReinstate(db, envelope, { cfg = CAMPUS, now = new Date() } = {}) {
  const { payload, signature } = envelopeParts(envelope);
  const v = verify(REINSTATE_KIND, payload, signature, cfg, now.getTime());
  if (v.refusal) return refuse(REINSTATE_KIND, payload, v.refusal);
  const p = v.payload;
  if (!isStr(p.email, 200) || !/^[^@\s]+@[^@\s]+$/.test(p.email)) return refuse(REINSTATE_KIND, p, "central.malformed");
  const out = await tx(async (t) => {
    const person = (await t.query(
      `SELECT id, central_disabled_at FROM people WHERE lower(email) = lower($1) ORDER BY created_at LIMIT 1`, [p.email])).rows[0];
    if (!person) return { refusal: "central.no_account" };
    if (!person.central_disabled_at) return { refusal: "central.not_disabled" };
    const spent = await t.query(
      `INSERT INTO central_deliveries (id, kind, admin, detail) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [p.id, p.kind, p.admin, JSON.stringify({ person: person.id })]);
    if (!spent.rows.length) return { refusal: "central.replay" };
    /* Clearing the four central columns restores exactly the campus's own
     * state: access derives from connect_active, the campus's suspension and
     * this flag (people.mjs), and intranet_active is recomputed from the
     * same derivation rather than assumed. Sessions ended by the disable
     * stay ended; the person signs in fresh. */
    await t.query(
      `UPDATE people SET central_disabled_at = NULL, central_disabled_reason = NULL,
              central_disabled_by = NULL, central_instruction_id = NULL,
              intranet_active = (connect_active AND suspended_at IS NULL), updated_at = NOW()
        WHERE id = $1`, [person.id]);
    await audit(t, {
      actorKind: "system", action: "central.reinstated", targetType: "person", targetId: person.id,
      details: { admin: p.admin, instruction: p.id },
    });
    return { done: { ok: true, reinstated: true } };
  });
  if (out.refusal) return refuse(REINSTATE_KIND, p, out.refusal);
  // The reinstate recomputes the person's access, which the Directory lists by (shared-state.mjs).
  await invalidateSharedState();
  return out.done;
}
