/* Share approvals (multi-campus Phase 5, W3). A campus proposes a resource
 * from its own portal (Phase 2 built the proposal and its package); the
 * package reaches the centre as the campus's submission, and the console
 * holds it whole. Approving distributes the approved set — every approved,
 * unretired proposal's resources, merged — to every campus over the W2
 * channel; declining records the decision and distributes nothing; retiring
 * takes a resource out of the set and redistributes, which is what retires
 * it on every campus (an import retires what the package no longer lists).
 *
 * The merge is careful in two places. A resource id offered by two campuses
 * with different content is a conflict the console refuses to distribute
 * past — never a silent shadow. And each campus's own package excludes the
 * resources that originated there: it already holds them as its own, and its
 * local rows are its own to edit. UW–Madison receives no distributions, by
 * the registry's rule, enforced by the same gate as every console act. */

import crypto from "node:crypto";
import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { getInstance, assertActionable } from "./registry.mjs";
import { sendInstruction } from "./instance-client.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const shaOf = (text) => crypto.createHash("sha256").update(text, "utf8").digest("base64url");

export function parseSharePackage(text) {
  let pkg;
  try { pkg = JSON.parse(String(text || "")); } catch { throw fail("console.package_invalid", txt("sharesrv.packageNotJson")); }
  if (!pkg || pkg.schema !== 1 || pkg.kind !== "spill-resource-share" || typeof pkg.campus !== "string" || !pkg.campus || !Array.isArray(pkg.resources)) {
    throw fail("console.package_invalid", txt("sharesrv.packageWrongKind"));
  }
  for (const r of pkg.resources) {
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id) throw fail("console.package_invalid", txt("sharesrv.packageNoId"));
  }
  return pkg;
}

export async function importShareRequest(db, { instance, pkgText, actor }) {
  const pkg = parseSharePackage(pkgText);
  const id = `share-${crypto.randomUUID()}`;
  await db.query(
    `INSERT INTO console_share_requests (id, instance_id, campus, pkg, pkg_sha, requested_by) VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, instance.id, pkg.campus, JSON.stringify(pkg), shaOf(pkgText), actor]);
  await audit(db, { adminName: actor, action: "console.share_imported", target: instance.id, details: { request: id, campus: pkg.campus, resources: pkg.resources.length } });
  return getShareRequest(db, id);
}

export async function getShareRequest(db, id) {
  const r = await db.query(`SELECT * FROM console_share_requests WHERE id = $1`, [id]);
  if (!r.rows[0]) throw fail("console.share_unknown", txt("sharesrv.unknown"), 404);
  return shape(r.rows[0]);
}

export async function listShareRequests(db) {
  const r = await db.query(`SELECT * FROM console_share_requests ORDER BY (status = 'pending') DESC, requested_at DESC`);
  return { requests: r.rows.map(shape) };
}

const shape = (row) => ({
  id: row.id, instanceId: row.instance_id, campus: row.campus, pkg: row.pkg, pkgSha: row.pkg_sha,
  status: row.status, requestedBy: row.requested_by, requestedAt: row.requested_at,
  decidedBy: row.decided_by, decidedAt: row.decided_at, note: row.note,
  resources: Array.isArray(row.pkg?.resources) ? row.pkg.resources : [],
});

/* The approved set: every approved proposal's resources, keyed by id, with
 * the campus each came from. Same id + different content from two campuses
 * is a conflict; same id + same content is one resource offered twice. */
export function approvedSet(requests) {
  const byId = new Map();
  for (const req of requests) {
    if (req.status !== "approved") continue;
    for (const res of req.resources) {
      const prev = byId.get(res.id);
      if (prev && JSON.stringify(prev.resource) !== JSON.stringify(res)) {
        throw fail("console.share_id_conflict", txt("sharesrv.idConflict", { id: res.id, originA: prev.origin, originB: req.campus }));
      }
      if (!prev) byId.set(res.id, { resource: res, origin: req.campus });
    }
  }
  return [...byId.values()];
}

/* Distribute the approved set to every actionable instance. Each campus's
 * package excludes its own-origin resources. A campus that refuses or does
 * not answer is reported, never hidden; the distribution continues. */
export async function distributeApprovedSet(db, { admin, instances, fetchImpl } = {}) {
  const { requests } = await listShareRequests(db);
  const set = approvedSet(requests);
  const results = [];
  for (const instance of instances) {
    if (instance.readOnly || instance.id === "uw-madison") { results.push({ instance: instance.id, skipped: "read-only" }); continue; }
    const resources = set.filter((e) => e.origin !== instance.id).map((e) => e.resource);
    const pkg = JSON.stringify({ schema: 1, kind: "spill-resource-share", campus: "centre", exportedAt: new Date().toISOString(), resources });
    try {
      const { data } = await sendInstruction(db, instance, {
        kind: "spill-central-distribution", action: "central.distribution",
        fields: { issuedAt: new Date().toISOString(), pkgSha: shaOf(pkg), pkg },
        admin, fetchImpl,
      });
      results.push({ instance: instance.id, ok: !!data.ok, refused: data.refused || null, applied: data.applied ?? null, retired: data.retired ?? null });
    } catch (e) {
      results.push({ instance: instance.id, ok: false, error: e.code || "unreachable" });
    }
  }
  return { resources: set.length, results };
}

export async function decideShareRequest(db, { id, approve, note = "", admin, instances, fetchImpl }) {
  const req = await getShareRequest(db, id);
  if (req.status !== "pending") throw fail("console.share_decided", txt("sharesrv.alreadyDecided"));
  const status = approve ? "approved" : "declined";
  await db.query(`UPDATE console_share_requests SET status = $2, decided_by = $3, decided_at = NOW(), note = $4 WHERE id = $1`,
    [id, status, admin.name, String(note).slice(0, 500)]);
  await audit(db, { adminName: admin.name, action: approve ? "console.share_approved" : "console.share_declined", target: req.instanceId, details: { request: id, campus: req.campus, resources: req.resources.length } });
  let distribution = null;
  if (approve) distribution = await distributeApprovedSet(db, { admin, instances, fetchImpl });
  return { request: await getShareRequest(db, id), distribution };
}

export async function retireShareRequest(db, { id, admin, instances, fetchImpl }) {
  const req = await getShareRequest(db, id);
  if (req.status !== "approved") throw fail("console.share_not_approved", txt("sharesrv.notApproved"));
  await db.query(`UPDATE console_share_requests SET status = 'retired', decided_by = $2, decided_at = NOW() WHERE id = $1`, [id, admin.name]);
  await audit(db, { adminName: admin.name, action: "console.share_retired", target: req.instanceId, details: { request: id, campus: req.campus } });
  const distribution = await distributeApprovedSet(db, { admin, instances, fetchImpl });
  return { request: await getShareRequest(db, id), distribution };
}

export { getInstance, assertActionable };
