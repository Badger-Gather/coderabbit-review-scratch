/* Backup records (multi-campus Phase 5, W6): a backup on this machine is
 * verified by its hash; a wrong hash fails in the open; a drill is recorded
 * with its outcome. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { registerInstance } from "../lib/registry.mjs";
import { recordBackup, verifyBackup, recordDrill, listBackups } from "../lib/backups.mjs";

let db, dir, example, backupFile;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-backups-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  example = await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", kind: "local" }, { actor: "Pat Platform" });
  backupFile = path.join(dir, "example-backup.dump");
  fs.writeFileSync(backupFile, "fictional backup bytes");
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("a local backup verifies against its own hash; a wrong hash fails in the open", async () => {
  const bytes = fs.readFileSync(backupFile);
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  const good = await recordBackup(db, { instance: example, location: backupFile, sizeBytes: bytes.length, sha, actor: "Pat Platform" });
  const v1 = await verifyBackup(db, { backupId: good.id, actor: "Pat Platform" });
  assert.equal(v1.ok, true);
  assert.match(v1.detail, /hashed the file/);
  const bad = await recordBackup(db, { instance: example, location: backupFile, sizeBytes: bytes.length, sha: "0".repeat(64), actor: "Pat Platform" });
  const v2 = await verifyBackup(db, { backupId: bad.id, actor: "Pat Platform" });
  assert.equal(v2.ok, false);
});

test("a remote backup records an attestation, labelled as one; drills record outcomes", async () => {
  const remote = await recordBackup(db, { instance: example, location: "https://backups.example.edu/example.dump", actor: "Pat Platform" });
  const v = await verifyBackup(db, { backupId: remote.id, actor: "Pat Platform" });
  assert.equal(v.ok, true);
  assert.match(v.detail, /attested/);
  await recordDrill(db, { instance: example, ok: true, detail: "restored into a scratch database", actor: "Pat Platform" });
  const { backups, drills } = await listBackups(db);
  assert.equal(backups.length, 3);
  assert.equal(drills.length, 1);
  assert.equal(drills[0].ok, true);
});

test("a local backup whose file is not there fails verification (audit stage 04, F3)", async () => {
  const missing = await recordBackup(db, { instance: example, location: path.join(dir, "no-such-backup.dump"), actor: "Pat Platform" });
  const v = await verifyBackup(db, { backupId: missing.id, actor: "Pat Platform" });
  assert.equal(v.ok, false);
  assert.match(v.detail, /not at its recorded location/);
});

test("a local backup with nothing recorded to check against fails verification (audit stage 04, F3)", async () => {
  const bare = await recordBackup(db, { instance: example, location: backupFile, actor: "Pat Platform" });
  const v = await verifyBackup(db, { backupId: bare.id, actor: "Pat Platform" });
  assert.equal(v.ok, false);
  assert.match(v.detail, /nothing was recorded/);
});

test("a local backup recorded with only a hash, or only a size, verifies against what was recorded", async () => {
  const bytes = fs.readFileSync(backupFile);
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  const hashOnly = await recordBackup(db, { instance: example, location: backupFile, sha, actor: "Pat Platform" });
  const v1 = await verifyBackup(db, { backupId: hashOnly.id, actor: "Pat Platform" });
  assert.equal(v1.ok, true);
  assert.match(v1.detail, /no size was recorded/);
  const sizeOnly = await recordBackup(db, { instance: example, location: backupFile, sizeBytes: bytes.length, actor: "Pat Platform" });
  const v2 = await verifyBackup(db, { backupId: sizeOnly.id, actor: "Pat Platform" });
  assert.equal(v2.ok, true);
  assert.match(v2.detail, /no hash was recorded/);
});
