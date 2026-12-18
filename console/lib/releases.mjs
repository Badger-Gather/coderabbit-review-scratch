/* Release updates (multi-campus Phase 5, W5). The centre cuts a release as a
 * tag, offers it to instances, and verifies the application from the
 * instance's own status read — the console records the offer and the proof;
 * the deploy between them is the instance owner's action, run with the
 * command the onboarding pack carries. UW–Madison is never offered a release
 * here: UW is where releases come from (trunk moves at UW's speed, and UW's
 * record in this registry is read-only). A hold stops an instance's next
 * offer until the centre lifts it, with the reason recorded. */

import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { getInstance, assertActionable, recordHealth } from "./registry.mjs";
import { readStatus } from "./instance-client.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);

export async function createRelease(db, { tag, notes = "", actor }) {
  const clean = String(tag || "").trim();
  if (!/^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(clean)) throw fail("console.release_tag", txt("releasesrv.tagShape"));
  await db.query(`INSERT INTO console_releases (tag, notes, created_by) VALUES ($1, $2, $3) ON CONFLICT (tag) DO NOTHING`, [clean, String(notes).slice(0, 2000), actor]);
  await audit(db, { adminName: actor, action: "console.release_created", target: clean, details: {} });
  return { tag: clean };
}

export async function listReleases(db) {
  const rel = await db.query(`SELECT * FROM console_releases ORDER BY created_at DESC`);
  const per = await db.query(`SELECT * FROM console_instance_releases ORDER BY offered_at DESC`);
  const holds = await db.query(`SELECT * FROM console_instance_holds WHERE held = TRUE`);
  const byTag = new Map(rel.rows.map((r) => [r.tag, { tag: r.tag, notes: r.notes, createdBy: r.created_by, createdAt: r.created_at, instances: [] }]));
  for (const row of per.rows) byTag.get(row.tag)?.instances.push({
    instanceId: row.instance_id, status: row.status, offeredBy: row.offered_by, offeredAt: row.offered_at,
    appliedAt: row.applied_at, verifiedAt: row.verified_at, detail: row.detail,
  });
  return { releases: [...byTag.values()], holds: holds.rows.map((h) => ({ instanceId: h.instance_id, reason: h.reason, setBy: h.set_by, setAt: h.set_at })) };
}

export async function holdOf(db, instanceId) {
  const r = await db.query(`SELECT * FROM console_instance_holds WHERE instance_id = $1`, [instanceId]);
  return r.rows[0]?.held ? r.rows[0] : null;
}

export async function setHold(db, { instance, held, reason = "", actor }) {
  assertActionable(instance);
  await db.query(
    `INSERT INTO console_instance_holds (instance_id, held, reason, set_by, set_at) VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (instance_id) DO UPDATE SET held = EXCLUDED.held, reason = EXCLUDED.reason, set_by = EXCLUDED.set_by, set_at = NOW()`,
    [instance.id, !!held, String(reason).slice(0, 300), actor]);
  await audit(db, { adminName: actor, action: held ? "console.release_hold_set" : "console.release_hold_lifted", target: instance.id, details: { reason: String(reason).slice(0, 300) } });
  return { held: !!held };
}

export async function offerRelease(db, { instance, tag, actor }) {
  assertActionable(instance);
  const rel = await db.query(`SELECT tag FROM console_releases WHERE tag = $1`, [tag]);
  if (!rel.rows[0]) throw fail("console.release_unknown", txt("releasesrv.unknown"), 404);
  if (await holdOf(db, instance.id)) throw fail("console.instance_held", txt("releasesrv.instanceHeld", { program: instance.programName }));
  await db.query(
    `INSERT INTO console_instance_releases (instance_id, tag, status, offered_by) VALUES ($1, $2, 'offered', $3)
     ON CONFLICT (instance_id, tag) DO UPDATE SET status = 'offered', offered_by = EXCLUDED.offered_by, offered_at = NOW()`,
    [instance.id, tag, actor]);
  await audit(db, { adminName: actor, action: "console.release_offered", target: instance.id, details: { tag } });
  return { offered: tag };
}

/* Verification is the instance's own word: a status read reports the release
 * it runs, and the console files that against the offer. An instance running
 * the offered tag is verified; an instance running something else is recorded
 * as applied-not-verified only when it moved at all — the record says what
 * the instance reported, nothing stronger. */
export async function checkInstanceRelease(db, { instance, admin, fetchImpl }) {
  assertActionable(instance);
  const { data } = await readStatus(db, instance, { admin, fetchImpl });
  if (!data.ok) return { reported: null, refused: data.refused || "unknown" };
  const reported = typeof data.release === "string" ? data.release : null;
  if (reported) {
    await db.query(`UPDATE console_instances SET release_tag = $2, updated_at = NOW() WHERE id = $1`, [instance.id, reported]);
    await db.query(
      `UPDATE console_instance_releases SET status = 'verified', applied_at = COALESCE(applied_at, NOW()), verified_at = NOW(), detail = $3
        WHERE instance_id = $1 AND tag = $2`,
      [instance.id, reported, txt("detail.releaseReported")]);
    await db.query(
      `UPDATE console_instance_releases SET applied_at = COALESCE(applied_at, NOW()), detail = $3
        WHERE instance_id = $1 AND tag <> $2 AND status = 'offered'`,
      [instance.id, reported, txt("detail.releaseOtherTag", { reported })]);
  }
  return { reported };
}

export { getInstance, recordHealth };
