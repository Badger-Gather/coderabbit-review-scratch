/* The instance registry (Connect multi-organisation Phase 5). One record per
 * instance, created from its organisation config (org/<id>.json), and the
 * latest health read beside it. A record is a fact about an instance — its
 * identity, where the console reaches it, and whether its channel is open —
 * never a copy of its data: the registry holds operations data only, never
 * member content.
 *
 * THE PIN RULE. An instance's channel opens only when its own config pins
 * the centre's public key (centre.publicKey). The record carries that pin
 * state — pinned or closed — read from the config at registration, and
 * assertActionable refuses any act on a closed instance before anything is
 * signed or sent. */

import crypto from "node:crypto";
import { audit } from "./audit.mjs";
import { CentreError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new CentreError(code, message, status);

/* The fields an organisation config carries that the registry records, read
 * from the config's real shape (org{id, name, programName},
 * web{memberDomain}, year{timezone}, centre{publicKey}). Validation of a
 * config as a whole stays the instance's own job (ops/check-org-config.mjs);
 * the registry needs the identity fields and refuses a config that does not
 * carry them. The public key itself is a public fact, safe in config; the
 * registry records only whether one is pinned, never the key. */
export function registryFieldsFromConfig(config) {
  if (!config || typeof config !== "object") throw fail("centre.config_invalid", txt("registry.configInvalid"));
  const org = config.org && typeof config.org === "object" ? config.org : {};
  const centre = config.centre && typeof config.centre === "object" ? config.centre : {};
  const fields = {
    id: org.id,
    name: org.name,
    programName: org.programName,
    domain: config.web && config.web.memberDomain,
    timezone: config.year && config.year.timezone,
    pinState: typeof centre.publicKey === "string" && centre.publicKey ? "pinned" : "closed",
  };
  for (const [k, v] of [["id", fields.id], ["organisation name", fields.name], ["program name", fields.programName], ["member domain", fields.domain], ["time zone", fields.timezone]]) {
    if (typeof v !== "string" || !v) throw fail("centre.config_invalid", txt("registry.configMissingField", { field: k }));
  }
  return fields;
}

/* The canonical hash of the full field set a registration will store —
 * the identity fields from the config, the pin state read from it, and the
 * address and kind the console adds. Registration is a verified act, and
 * this hash is one of its bound parameters (passkeys.mjs), so an assertion
 * minted for one registration validates for no other: a request carrying a
 * different name, program name, domain, time zone, pin state, address or
 * kind under the same organisation id computes a different hash and its
 * verification spends for nothing. Computed here, from the same values
 * registerInstance stores, so the bound set and the stored set cannot
 * drift apart. */
export function registeredFieldsHash(fields) {
  const canonical = {
    id: String(fields.id || ""),
    name: String(fields.name || ""),
    programName: String(fields.programName || ""),
    domain: String(fields.domain || ""),
    timezone: String(fields.timezone || ""),
    pinState: String(fields.pinState || ""),
    baseUrl: String(fields.baseUrl || ""),
    kind: fields.kind === "local" ? "local" : "netlify",
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}

export async function registerInstance(db, fields, { actor, source = "config" } = {}) {
  await db.query(
    `INSERT INTO centre_instances (id, name, program_name, domain, timezone, base_url, kind, pin_state, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, program_name = EXCLUDED.program_name,
       domain = EXCLUDED.domain, timezone = EXCLUDED.timezone,
       base_url = CASE WHEN EXCLUDED.base_url <> '' THEN EXCLUDED.base_url ELSE centre_instances.base_url END,
       kind = EXCLUDED.kind, pin_state = EXCLUDED.pin_state, updated_at = NOW()`,
    [fields.id, fields.name, fields.programName, fields.domain, fields.timezone,
     fields.baseUrl || "", fields.kind || "netlify", fields.pinState || "closed", source]);
  await audit(db, { adminName: actor, action: "centre.instance_registered", target: fields.id, details: { source, program: fields.programName, pinState: fields.pinState || "closed" } });
  return getInstance(db, fields.id);
}

export async function getInstance(db, id) {
  const r = await db.query(
    `SELECT i.*, h.at AS health_at, h.ok AS health_ok, h.checks AS health_checks, h.counts AS health_counts, h.detail AS health_detail
       FROM centre_instances i LEFT JOIN centre_health h ON h.instance_id = i.id WHERE i.id = $1`, [id]);
  if (!r.rows[0]) throw fail("centre.instance_unknown", txt("registry.instanceUnknown"), 404);
  return shape(r.rows[0]);
}

export async function listInstances(db) {
  const r = await db.query(
    `SELECT i.*, h.at AS health_at, h.ok AS health_ok, h.checks AS health_checks, h.counts AS health_counts, h.detail AS health_detail
       FROM centre_instances i LEFT JOIN centre_health h ON h.instance_id = i.id
      ORDER BY i.name`);
  return { instances: r.rows.map(shape) };
}

const shape = (row) => ({
  id: row.id, name: row.name, programName: row.program_name, domain: row.domain, timezone: row.timezone,
  baseUrl: row.base_url, kind: row.kind, pinState: row.pin_state, source: row.source,
  createdAt: row.created_at, updatedAt: row.updated_at,
  health: row.health_at ? { at: row.health_at, ok: row.health_ok, checks: row.health_checks, counts: row.health_counts, detail: row.health_detail } : null,
});

export async function recordHealth(db, instanceId, { ok, checks = [], counts = {}, detail = "" }) {
  await db.query(
    `INSERT INTO centre_health (instance_id, at, ok, checks, counts, detail) VALUES ($1, NOW(), $2, $3, $4, $5)
     ON CONFLICT (instance_id) DO UPDATE SET at = NOW(), ok = EXCLUDED.ok, checks = EXCLUDED.checks, counts = EXCLUDED.counts, detail = EXCLUDED.detail`,
    [instanceId, !!ok, JSON.stringify(checks), JSON.stringify(counts), String(detail).slice(0, 500)]);
}

export async function recordDelivery(db, { id, instanceId, kind, adminName, payloadSha: sha, result }) {
  await db.query(
    `INSERT INTO centre_deliveries (id, instance_id, kind, admin_name, payload_sha, result) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    [id, instanceId, kind, adminName, sha, JSON.stringify(result || {})]);
}

export async function listDeliveries(db, instanceId, { limit = 50 } = {}) {
  const r = await db.query(
    `SELECT * FROM centre_deliveries WHERE instance_id = $1 ORDER BY at DESC LIMIT $2`,
    [instanceId, Math.min(Math.max(Number(limit) || 50, 1), 200)]);
  return { deliveries: r.rows };
}

/* Console acts on an instance go through this gate, so the pin rule holds in
 * one place whatever the act is: a closed instance is refused before
 * anything is signed or sent. */
export function assertActionable(instance) {
  if (!instance || instance.pinState !== "pinned") {
    throw fail("centre.instance_closed", txt("registry.closed"), 403);
  }
}
