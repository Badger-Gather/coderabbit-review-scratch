/* The standalone resources provider (multi-campus Phase 2, W4): the catalogue is this
 * instance's own — built from the local resource store (lib/domain/local-resources.mjs
 * keeps it; migration 048) in the same export shape Connect sends, so
 * domain/resources.mjs applies it unchanged. A row leaves the export when it is hidden
 * here or retired; the catalogue then withdraws it, and packages already sent keep the
 * revision they were approved with.
 *
 * The share catalogue's other direction lives here too: importShared applies a
 * distribution package (the same defined format a campus submits — spill-resource-share,
 * schema 1) as origin 'shared' rows, honouring Shared and Retired: a resource the
 * distribution no longer lists is retired here, and a campus's Hidden-here flags survive
 * every import, because hiding is the receiving campus's own say. Phase 5's centre is
 * what will call it; Phase 2 proves it directly.
 */

import { SpillError } from "../errors.mjs";
import { sha256Hex, canonicalJson } from "../crypto.mjs";
import { audit } from "../audit.mjs";

const visible = (r) => !r.hidden && r.state !== "retired";

export async function resourceExport(db, sinceVersion) {
  const rows = (await db.query(`SELECT * FROM local_resources ORDER BY resource_id`)).rows.filter(visible);
  const list = rows.map((r) => ({ ...(r.data || {}), id: r.resource_id }));
  const version = `local-${sha256Hex(canonicalJson(list.map((r) => [r.id, r]))).slice(0, 24)}`;
  if (sinceVersion && sinceVersion === version) return { unchanged: true, catalogVersion: version };
  const updatedMs = rows.reduce((max, r) => Math.max(max, r.updated_at ? new Date(r.updated_at).getTime() : 0), 0);
  return { schema: 1, catalogVersion: version, sourceUpdatedAt: updatedMs ? new Date(updatedMs).toISOString() : null,
    resources: list, publication: { count: list.length } };
}

/* The defined share format (Phase 2 spec, W4): one package, one campus, schema 1. A
 * campus's submission carries the resources it asks the centre to share; the centre's
 * distribution carries the resources it has approved for everyone. Same shape both ways,
 * so what a campus inspects before submitting is what it later receives. */
export function sharePackage({ campus, exportedAt, resources }) {
  return { schema: 1, kind: "spill-resource-share", campus: String(campus || ""), exportedAt: exportedAt || new Date().toISOString(),
    resources: (resources || []).map((r) => ({ ...(r.data || r), id: r.resource_id || r.id, state: r.state || "shared" })) };
}

export async function importShared(db, pkg) {
  if (!pkg || pkg.schema !== 1 || pkg.kind !== "spill-resource-share" || !Array.isArray(pkg.resources)) {
    throw new SpillError("resources.unavailable", "unrecognised share package", { status: 400 });
  }
  const seen = new Set();
  let applied = 0;
  for (const raw of pkg.resources) {
    const id = String(raw.id || "");
    if (!id || !raw.name) continue;
    seen.add(id);
    const { id: _drop, state: _state, ...data } = raw;
    await db.query(
      `INSERT INTO local_resources (resource_id, origin, state, hidden, data) VALUES ($1, 'shared', 'shared', FALSE, $2)
       ON CONFLICT (resource_id) DO UPDATE SET state = 'shared', data = EXCLUDED.data, updated_at = NOW()
       WHERE local_resources.origin = 'shared'`,
      [id, JSON.stringify(data)]);
    applied++;
  }
  const retired = await db.query(
    `UPDATE local_resources SET state = 'retired', updated_at = NOW()
      WHERE origin = 'shared' AND state <> 'retired' AND NOT (resource_id = ANY($1)) RETURNING resource_id`, [[...seen]]);
  if (retired.rows.length) await audit(db, { actorKind: "system", action: "resources.shared_retired", details: { ids: retired.rows.map((r) => r.resource_id) } });
  return { applied, retired: retired.rows.length };
}
