/* Backup verification (multi-campus Phase 5, W6). The record is the
 * deliverable: per instance, the last backup and the last verification,
 * side by side in the registry view. Verification is honest about its own
 * strength — where the backup file sits on the console's own machine (a
 * local instance), the console hashes it and compares; anywhere else, the
 * recording admin attests they checked it where it lives, and the record
 * says that is what happened. A restore drill is recorded the same way:
 * the outcome and who ran it, never a claim the console cannot back. */

import crypto from "node:crypto";
import fs from "node:fs";
import { audit } from "./audit.mjs";
import { ConsoleError } from "./auth.mjs";
import { txt } from "./text.mjs";

const fail = (code, message, status = 400) => new ConsoleError(code, message, status);
const newId = () => `bkp-${crypto.randomUUID()}`;

export async function recordBackup(db, { instance, location, sizeBytes = null, sha = "", actor }) {
  const id = newId();
  await db.query(
    `INSERT INTO console_backups (id, instance_id, location, size_bytes, sha, recorded_by) VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, instance.id, String(location || "").slice(0, 500), sizeBytes == null ? null : Number(sizeBytes), String(sha || "").slice(0, 128), actor]);
  await audit(db, { adminName: actor, action: "console.backup_recorded", target: instance.id, details: { backup: id, location: String(location || "").slice(0, 200) } });
  return { id };
}

export async function verifyBackup(db, { backupId, actor }) {
  const r = await db.query(`SELECT * FROM console_backups WHERE id = $1`, [backupId]);
  const row = r.rows[0];
  if (!row) throw fail("console.backup_unknown", txt("backupsrv.unknown"), 404);
  let ok = null, detail = "", how = "attested";
  const local = !!row.location && !/^https?:\/\//i.test(row.location);
  if (local && fs.existsSync(row.location)) {
    how = "hash";
    const buf = fs.readFileSync(row.location);
    const digest = crypto.createHash("sha256").update(buf).digest("hex");
    const sizeRecorded = row.size_bytes != null;
    const shaRecorded = !!row.sha;
    const sizeOk = !sizeRecorded || Number(row.size_bytes) === buf.length;
    const shaOk = !shaRecorded || row.sha.toLowerCase() === digest || row.sha.toLowerCase() === crypto.createHash("sha256").update(buf).digest("base64url").toLowerCase();
    if (!sizeRecorded && !shaRecorded) {
      // Nothing stands on the record to check the file against (audit stage 04, F3):
      // a check that compares nothing cannot pass, and its detail must not claim a match.
      ok = false;
      detail = txt("detail.backupNothingRecorded");
    } else {
      ok = sizeOk && shaOk;
      detail = ok
        ? (sizeRecorded && shaRecorded ? txt("detail.backupHashMatch") : txt(shaRecorded ? "detail.backupHashOnlyMatch" : "detail.backupSizeOnlyMatch"))
        : txt("detail.backupHashMismatch");
    }
  } else if (local) {
    // A location on this machine was recorded but the file is not there (audit stage 04,
    // F3): that is a failed verification, not an attestation.
    how = "missing";
    ok = false;
    detail = txt("detail.backupMissing");
  } else {
    ok = true;
    detail = txt("detail.backupAttested");
  }
  await db.query(`UPDATE console_backups SET verified_at = NOW(), verified_by = $2, verify_ok = $3, detail = $4 WHERE id = $1`, [backupId, actor, ok, detail]);
  await audit(db, { adminName: actor, action: "console.backup_verified", target: row.instance_id, details: { backup: backupId, ok, how } });
  return { ok, detail };
}

export async function recordDrill(db, { instance, ok, detail = "", actor }) {
  const id = `drill-${crypto.randomUUID()}`;
  await db.query(`INSERT INTO console_restore_drills (id, instance_id, ok, detail, recorded_by) VALUES ($1, $2, $3, $4, $5)`,
    [id, instance.id, !!ok, String(detail).slice(0, 500), actor]);
  await audit(db, { adminName: actor, action: "console.restore_drill_recorded", target: instance.id, details: { drill: id, ok: !!ok } });
  return { id };
}

export async function listBackups(db) {
  const b = await db.query(`SELECT * FROM console_backups ORDER BY at DESC LIMIT 200`);
  const d = await db.query(`SELECT * FROM console_restore_drills ORDER BY at DESC LIMIT 100`);
  const shapeB = (row) => ({ id: row.id, instanceId: row.instance_id, at: row.at, location: row.location, sizeBytes: row.size_bytes, sha: row.sha, recordedBy: row.recorded_by, verifiedAt: row.verified_at, verifiedBy: row.verified_by, verifyOk: row.verify_ok, detail: row.detail });
  const shapeD = (row) => ({ id: row.id, instanceId: row.instance_id, at: row.at, ok: row.ok, detail: row.detail, recordedBy: row.recorded_by });
  return { backups: b.rows.map(shapeB), drills: d.rows.map(shapeD) };
}
