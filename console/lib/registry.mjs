/* The instance registry (multi-campus Phase 5, W2). One record per instance,
 * created from its Phase 1 campus config or by the provisioning run that
 * created it, and the latest health read beside it. A record is a fact about
 * an instance — its identity, where the console reaches it, which release and
 * pack version it runs — never a copy of its data. UW–Madison's record is
 * read-only by rule (Phase 5 spec, W9): the centre records UW, and its health
 * is read at its own publish gate; the console sends UW no instructions. */

import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

export const UW_ID = "uw-madison";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);

/* The fields a Phase 1 campus config carries that the registry records, read
 * from the config's real shape (campus/<id>.json: campus{id, institutionName,
 * programName}, site{origin}, timeZone). The console reads them with its own
 * small reader — validation of a config as a whole stays the instance's own
 * job (its validator runs at provisioning and at every boot); the registry
 * needs the identity fields and refuses a config that does not carry them. */
export function registryFieldsFromConfig(config) {
  if (!config || typeof config !== "object") throw fail("console.config_invalid", txt("registry.configInvalid"));
  const campus = config.campus && typeof config.campus === "object" ? config.campus : {};
  let domain = "";
  try { domain = new URL(String(config.site?.origin || "")).hostname; } catch { domain = ""; }
  const fields = {
    id: campus.id,
    name: campus.institutionName,
    programName: campus.programName,
    domain,
    timezone: config.timeZone,
  };
  for (const [k, v] of [["id", fields.id], ["institution name", fields.name], ["program name", fields.programName], ["domain", fields.domain], ["time zone", fields.timezone]]) {
    if (typeof v !== "string" || !v) throw fail("console.config_invalid", txt("registry.configMissingField", { field: k }));
  }
  return fields;
}

export async function registerInstance(db, fields, { actor, source = "config" } = {}) {
  const readOnly = fields.id === UW_ID;
  await db.query(
    `INSERT INTO console_instances (id, name, program_name, domain, timezone, base_url, kind, local_dir, env_file, release_tag, source, read_only)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, program_name = EXCLUDED.program_name,
       domain = EXCLUDED.domain, timezone = EXCLUDED.timezone,
       base_url = CASE WHEN EXCLUDED.base_url <> '' THEN EXCLUDED.base_url ELSE console_instances.base_url END,
       kind = EXCLUDED.kind,
       local_dir = CASE WHEN EXCLUDED.local_dir <> '' THEN EXCLUDED.local_dir ELSE console_instances.local_dir END,
       env_file = CASE WHEN EXCLUDED.env_file <> '' THEN EXCLUDED.env_file ELSE console_instances.env_file END,
       release_tag = CASE WHEN EXCLUDED.release_tag <> '' THEN EXCLUDED.release_tag ELSE console_instances.release_tag END,
       updated_at = NOW()`,
    [fields.id, fields.name, fields.programName, fields.domain, fields.timezone,
     fields.baseUrl || "", fields.kind || "netlify", fields.localDir || "", fields.envFile || "",
     fields.releaseTag || "", source, readOnly]);
  await audit(db, { adminName: actor, action: "console.instance_registered", target: fields.id, details: { source, program: fields.programName } });
  return getInstance(db, fields.id);
}

export async function getInstance(db, id) {
  const r = await db.query(
    `SELECT i.*, h.at AS health_at, h.ok AS health_ok, h.checks AS health_checks, h.counts AS health_counts, h.detail AS health_detail
       FROM console_instances i LEFT JOIN console_health h ON h.instance_id = i.id WHERE i.id = $1`, [id]);
  if (!r.rows[0]) throw fail("console.instance_unknown", txt("registry.instanceUnknown"), 404);
  return shape(r.rows[0]);
}

export async function listInstances(db) {
  const r = await db.query(
    `SELECT i.*, h.at AS health_at, h.ok AS health_ok, h.checks AS health_checks, h.counts AS health_counts, h.detail AS health_detail
       FROM console_instances i LEFT JOIN console_health h ON h.instance_id = i.id
      ORDER BY i.name`);
  return { instances: r.rows.map(shape) };
}

const shape = (row) => ({
  id: row.id, name: row.name, programName: row.program_name, domain: row.domain, timezone: row.timezone,
  baseUrl: row.base_url, kind: row.kind, localDir: row.local_dir, envFile: row.env_file,
  releaseTag: row.release_tag, packVersion: row.pack_version, source: row.source, readOnly: row.read_only,
  createdAt: row.created_at, updatedAt: row.updated_at,
  health: row.health_at ? { at: row.health_at, ok: row.health_ok, checks: row.health_checks, counts: row.health_counts, detail: row.health_detail } : null,
});

export async function recordHealth(db, instanceId, { ok, checks = [], counts = {}, detail = "" }) {
  await db.query(
    `INSERT INTO console_health (instance_id, at, ok, checks, counts, detail) VALUES ($1, NOW(), $2, $3, $4, $5)
     ON CONFLICT (instance_id) DO UPDATE SET at = NOW(), ok = EXCLUDED.ok, checks = EXCLUDED.checks, counts = EXCLUDED.counts, detail = EXCLUDED.detail`,
    [instanceId, !!ok, JSON.stringify(checks), JSON.stringify(counts), String(detail).slice(0, 500)]);
}

export async function recordDelivery(db, { id, instanceId, kind, adminName, payloadSha: sha, result }) {
  await db.query(
    `INSERT INTO console_deliveries (id, instance_id, kind, admin_name, payload_sha, result) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    [id, instanceId, kind, adminName, sha, JSON.stringify(result || {})]);
}

export async function listDeliveries(db, instanceId, { limit = 50 } = {}) {
  const r = await db.query(
    `SELECT * FROM console_deliveries WHERE instance_id = $1 ORDER BY at DESC LIMIT $2`,
    [instanceId, Math.min(Math.max(Number(limit) || 50, 1), 200)]);
  return { deliveries: r.rows };
}

/* Console acts on an instance go through this gate, so the UW rule holds in
 * one place whatever the act is. */
export function assertActionable(instance) {
  if (instance.readOnly || instance.id === UW_ID) {
    throw fail("console.instance_read_only", txt("registry.readOnly"), 403);
  }
}
