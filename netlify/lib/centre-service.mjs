/* The centre channel, instance side (Connect multi-organisation Phase 5).
 *
 * The centre console's one signed channel into an instance, built in the
 * shape Badger SPILL's central channel settled (its central-disable.mjs and
 * central-channel.mjs): a payload whose fields sign in a fixed order, an
 * Ed25519 signature by the CENTRE, verification against the centre's public
 * key pinned in this instance's own config (centre.publicKey in
 * org/<id>.json, carried into INSTANCE by ops/gen-org-config.mjs), and
 * refusals that name the failed check. Nothing here trusts the network, an
 * address, or a shared secret.
 *
 * THE PIN RULE. No pin, no channel: when INSTANCE.centre.publicKey is
 * empty, centrePinnedKey() is empty, the three centre actions answer
 * exactly like an action that does not exist (netlify/actions/centre.mjs),
 * and centreDisabled() answers false without touching the database — so
 * the home instance, which pins nothing, is unchanged by construction.
 *
 * THE THREE KINDS, AND ONLY THESE:
 *   connect-central-status     a read: this instance's identity, live
 *                              state, centre-disabled state, build and
 *                              migration state, the Health registry's
 *                              connection states, and aggregate counts.
 *                              Operations data only — never member content,
 *                              never a name. Its id is not spent.
 *   connect-central-disable    disable the whole instance, for safety or
 *                              abuse only: member sign-ins and member
 *                              actions refuse with the setup gate's closed
 *                              answer (netlify/functions/api.mjs), the
 *                              config-named operator still signs in and
 *                              reads the disable state, and the centre
 *                              door keeps answering. The disable is a kv
 *                              record (centre_disable); it never touches
 *                              setup.live, the instance's own go-live
 *                              record.
 *   connect-central-reinstate  the disable's counterpart: clears the kv
 *                              record. Only a verified reinstate clears
 *                              it — no instance-side action may.
 *
 * REPLAY AND REFUSALS. An instruction's id is spent in centre_instructions
 * (migration 080) by the SAME STATEMENT that applies it — one CTE statement
 * inserts the applied record and makes the change, and the caller checks
 * that both halves landed, so a spend can never be recorded without its
 * application, nor an application without its spend. Refusals are recorded
 * durably in a SEPARATE table, centre_instruction_refusals (migration 081):
 * a refusal row never occupies an instruction's applied slot, so a refused
 * envelope can never block or shadow the genuine instruction that later
 * carries the same id. The refusals table's key is the instruction id
 * itself (one refusal row per id, ever — the first refusal is the record);
 * a payload with no usable id is keyed by the hash of what was sent, so an
 * identical repeat collapses onto the same row. Chosen over the edit log
 * because the edit log is a record of a person's changes and a refused
 * instruction is a system fact. */

import crypto from "node:crypto";
import { sql } from "./db.mjs";
import { kvGet } from "./store.mjs";
import { INSTANCE } from "./instance.generated.mjs";
import { BUILD_INFO } from "./build-info.mjs";
import { instanceLive } from "./setup.mjs";

export const CENTRE_DISABLE_KV = "centre_disable";
export const CENTRE_REASONS = ["safety", "abuse"];

const FIELDS = {
  "connect-central-status": ["v", "kind", "id", "instance", "admin", "issuedAt"],
  "connect-central-disable": ["v", "kind", "id", "instance", "reason", "admin", "issuedAt", "expiresAt"],
  "connect-central-reinstate": ["v", "kind", "id", "instance", "disable", "admin", "issuedAt", "expiresAt"],
};
const MAX_LIFETIME_MS = 48 * 60 * 60 * 1000;   // an instruction lives at most two days
const SKEW_MS = 5 * 60 * 1000;                  // issued-at may lead this clock by five minutes

/* The centre's public key this instance pins, as the raw base64url x — or
 * "" when the config pins none and the channel is closed. */
export function centrePinnedKey() {
  const k = INSTANCE.centre && INSTANCE.centre.publicKey;
  return typeof k === "string" ? k : "";
}

function pinnedKeyObject() {
  const x = centrePinnedKey();
  if (!x) return null;
  try { return crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" }); }
  catch { return null; }
}

/* The standing disable, or null. With no pin the channel is closed and no
 * disable can stand, so this answers without a database read — the home
 * instance's hot path gains no query and no behaviour. */
export async function centreDisableState() {
  if (!centrePinnedKey()) return null;
  const rec = await kvGet(CENTRE_DISABLE_KV, null);
  return rec && typeof rec === "object" && !Array.isArray(rec) ? rec : null;
}
export async function centreDisabled() { return !!(await centreDisableState()); }

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isStr = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const parseTime = (v) => (typeof v === "string" ? Date.parse(v) : NaN);
const shaOf = (canonical) => crypto.createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");

async function recordRefusal(payload, why) {
  try {
    const p = isObj(payload) ? payload : {};
    const fields = FIELDS[p.kind] || [];
    const canonical = {}; for (const f of fields) canonical[f] = p[f];
    /* The refusal's key: the instruction's own id when it carries one, so a
     * flood of copies of one envelope lands on one row; otherwise the hash
     * of what was sent, so an identical repeat collapses the same way. A
     * refusal row lives in its own table and can never spend, block or
     * shadow the applied record for the same id. */
    const key = isStr(p.id, 200) ? p.id : `sha256:${shaOf({ payload: p, why })}`;
    await sql`
      INSERT INTO centre_instruction_refusals (instruction_id, kind, admin_name, reason, issued_at, expires_at, payload_sha256)
      VALUES (${key}, ${isStr(p.kind, 120) ? p.kind : "unknown"},
              ${isStr(p.admin, 200) ? p.admin : ""}, ${`refused:${why}`.slice(0, 120)},
              ${Number.isFinite(parseTime(p.issuedAt)) ? new Date(parseTime(p.issuedAt)) : new Date()},
              ${Number.isFinite(parseTime(p.expiresAt)) ? new Date(parseTime(p.expiresAt)) : null},
              ${fields.length ? shaOf(canonical) : ""})
      ON CONFLICT (instruction_id) DO NOTHING`;
  } catch { /* a refusal is answered whether or not its record lands */ }
}

async function refuse(kind, payload, why) {
  await recordRefusal(payload, why);
  return { ok: false, refused: `centre.${why}` };
}

/* The checks every kind shares, mirroring SPILL's central channel. Returns
 * { payload } in canonical field order, or { refusal }. */
function verify(kind, payload, signature, now) {
  const fields = FIELDS[kind];
  if (!isObj(payload) || payload.kind !== kind || payload.v !== 1) return { refusal: "malformed" };
  const keys = Object.keys(payload);
  if (keys.length !== fields.length || !fields.every((f) => keys.includes(f))) return { refusal: "malformed" };
  if (!isStr(payload.id, 200) || !isStr(payload.admin, 200) || !isStr(payload.instance, 200)) return { refusal: "malformed" };
  if (typeof signature !== "string" || !signature) return { refusal: "malformed" };
  if (payload.instance !== INSTANCE.org.id) return { refusal: "instance" };
  const issued = parseTime(payload.issuedAt);
  if (!Number.isFinite(issued)) return { refusal: "expired" };
  if (fields.includes("expiresAt")) {
    const expires = parseTime(payload.expiresAt);
    if (!Number.isFinite(expires) || expires <= issued || expires - issued > MAX_LIFETIME_MS ||
        issued - now > SKEW_MS || expires <= now) return { refusal: "expired" };
  } else if (Math.abs(now - issued) > SKEW_MS) {
    return { refusal: "expired" };
  }
  const key = pinnedKeyObject();
  if (!key) return { refusal: "admin" };
  const canonical = {};
  for (const f of fields) canonical[f] = payload[f];
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(JSON.stringify(canonical), "utf8"), key, Buffer.from(signature, "base64url")); } catch { ok = false; }
  if (!ok) return { refusal: "signature" };
  return { payload: canonical };
}

async function spent(id) {
  const rows = await sql`SELECT instruction_id FROM centre_instructions WHERE instruction_id = ${id} AND applied_at IS NOT NULL`;
  return rows.length > 0;
}

/* SPEND AND APPLY, ONE STATEMENT. The applied record's insert and the
 * change itself are two CTEs of a single statement, so the database makes
 * both or neither, and the counts come back with the statement: the caller
 * refuses (as a replay) unless the spend is proven inserted — a row that
 * was already there spends nothing and applies nothing. The applied table
 * holds only applications; refusals live apart (migration 081), so a
 * conflict here can only mean this id was genuinely applied before. */
async function spendDisable(p, state) {
  const rows = await sql`
    WITH spent AS (
      INSERT INTO centre_instructions (instruction_id, kind, admin_name, reason, issued_at, expires_at, payload_sha256, applied_at)
      VALUES (${p.id}, ${"connect-central-disable"}, ${p.admin}, ${p.reason || ""},
              ${new Date(parseTime(p.issuedAt))}, ${new Date(parseTime(p.expiresAt))}, ${shaOf(p)}, NOW())
      ON CONFLICT (instruction_id) DO NOTHING
      RETURNING instruction_id
    ),
    applied AS (
      INSERT INTO kv (key, value, updated_at)
      SELECT ${CENTRE_DISABLE_KV}, ${JSON.stringify(state)}::jsonb, NOW() FROM spent
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      RETURNING key
    )
    SELECT (SELECT COUNT(*)::int FROM spent) AS spent_n, (SELECT COUNT(*)::int FROM applied) AS applied_n`;
  const r = rows[0] || {};
  return r.spent_n === 1 && r.applied_n === 1;
}
async function spendReinstate(p) {
  const rows = await sql`
    WITH spent AS (
      INSERT INTO centre_instructions (instruction_id, kind, admin_name, reason, issued_at, expires_at, payload_sha256, applied_at)
      VALUES (${p.id}, ${"connect-central-reinstate"}, ${p.admin}, ${p.reason || ""},
              ${new Date(parseTime(p.issuedAt))}, ${p.expiresAt ? new Date(parseTime(p.expiresAt)) : null}, ${shaOf(p)}, NOW())
      ON CONFLICT (instruction_id) DO NOTHING
      RETURNING instruction_id
    ),
    cleared AS (
      DELETE FROM kv WHERE key = ${CENTRE_DISABLE_KV} AND EXISTS (SELECT 1 FROM spent)
      RETURNING key
    )
    SELECT (SELECT COUNT(*)::int FROM spent) AS spent_n, (SELECT COUNT(*)::int FROM cleared) AS cleared_n`;
  const r = rows[0] || {};
  /* Both halves or nothing (fix round 2), the same rule spendDisable
   * keeps: a spent id whose clear deleted no row — a racing reinstate
   * already lifted the disable — applied nothing, and the caller records
   * it as a refusal, never as an application. */
  return r.spent_n === 1 && r.cleared_n === 1;
}

/* ---------- status ---------- */
export async function applyCentreStatus(envelope, { now = new Date() } = {}) {
  const v = verify("connect-central-status", envelope && envelope.payload, envelope && envelope.signature, now.getTime());
  if (v.refusal) return refuse("connect-central-status", envelope && envelope.payload, v.refusal);
  const live = await instanceLive();
  const disable = await centreDisableState();
  const accounts = await sql`SELECT COUNT(*)::int AS n FROM people`;
  const admins = await sql`SELECT COUNT(*)::int AS n FROM people WHERE tier <> 'member'`;
  /* The Health registry's connection states, read the way its own pane
   * reads them; a dynamic import keeps this lib out of the actions'
   * import graph. States only — never a setting's value. */
  let connections = [];
  try {
    const { REGISTRY } = await import("../actions/health.mjs");
    connections = REGISTRY.map((e) => ({ id: e.id, mode: e.mode, configured: (e.keys || []).every((k) => !!process.env[k]) }));
  } catch { connections = []; }
  return {
    ok: true,
    org: { id: INSTANCE.org.id, name: INSTANCE.org.name, programName: INSTANCE.org.programName, memberDomain: INSTANCE.web.memberDomain },
    live,
    centreDisabled: disable ? { reason: disable.reason, admin: disable.admin, at: disable.at } : null,
    build: { version: BUILD_INFO.version, commit: BUILD_INFO.commit, builtAt: BUILD_INFO.builtAt },
    migrations: { latest: String(BUILD_INFO.migration || "") },
    connections,
    checks: [
      { id: "database", ok: true },
      { id: "live", ok: live },
      { id: "centreDisabled", ok: !disable },
    ],
    counts: { accounts: accounts[0].n, admins: admins[0].n },
  };
}

/* ---------- disable ---------- */
export async function applyCentreDisable(envelope, { now = new Date() } = {}) {
  const payload = envelope && envelope.payload;
  const v = verify("connect-central-disable", payload, envelope && envelope.signature, now.getTime());
  if (v.refusal) return refuse("connect-central-disable", payload, v.refusal);
  const p = v.payload;
  if (!CENTRE_REASONS.includes(p.reason)) return refuse("connect-central-disable", p, "reason");
  if (await spent(p.id)) return refuse("connect-central-disable", p, "replay");
  const state = { reason: p.reason, admin: p.admin, instructionId: p.id, at: now.toISOString() };
  if (!(await spendDisable(p, state))) return refuse("connect-central-disable", p, "replay");
  return { ok: true, applied: true, disabled: state };
}

/* ---------- reinstate ---------- */
export async function applyCentreReinstate(envelope, { now = new Date() } = {}) {
  const payload = envelope && envelope.payload;
  const v = verify("connect-central-reinstate", payload, envelope && envelope.signature, now.getTime());
  if (v.refusal) return refuse("connect-central-reinstate", payload, v.refusal);
  const p = v.payload;
  if (await spent(p.id)) return refuse("connect-central-reinstate", p, "replay");
  const standing = await centreDisableState();
  if (!standing) return refuse("connect-central-reinstate", p, "not_disabled");
  /* The reinstate names the disable it lifts (fix round 2): the payload's
   * disable field must be the standing record's own instruction id. A
   * reinstate minted against an earlier disable — however well signed —
   * clears nothing that now stands. */
  if (p.disable !== standing.instructionId) return refuse("connect-central-reinstate", p, "disable_mismatch");
  if (!(await spendReinstate(p))) return refuse("connect-central-reinstate", p, "replay");
  return { ok: true, applied: true, reinstated: true };
}
