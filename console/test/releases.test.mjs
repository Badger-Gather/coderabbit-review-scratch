/* Release updates (multi-campus Phase 5, W5): a release is cut, offered,
 * held against, and verified from the instance's own status read. UW is
 * never offered one — it is where releases come from. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { registerInstance, getInstance, UW_ID } from "../lib/registry.mjs";
import { createRelease, offerRelease, setHold, checkInstanceRelease, listReleases } from "../lib/releases.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const JWK = centre.privateKey.export({ format: "jwk" });
const X = centre.publicKey.export({ format: "jwk" }).x;
const admin = { name: "Pat Platform", email: "pat@example.edu" };

let db, dir, example, uw;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-releases-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  process.env.CONSOLE_CENTRE_KEY = JSON.stringify(JWK);
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  example = await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", baseUrl: "http://127.0.0.1:9101", kind: "local" }, { actor: "Pat Platform" });
  uw = await registerInstance(db, { id: UW_ID, name: "University of Wisconsin–Madison", programName: "Badger SPILL", domain: "badgerspill.org", timezone: "America/Chicago" }, { actor: "Pat Platform" });
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("cut, offer, verify: the instance's own status read is the proof", async () => {
  await createRelease(db, { tag: "1.4.0", notes: "phase 5 set", actor: "Pat Platform" });
  await offerRelease(db, { instance: example, tag: "1.4.0", actor: "Pat Platform" });
  const fetchImpl = async () => ({ json: async () => ({ ok: true, campus: "example", release: "1.4.0", checks: [], counts: {}, schema: { applied: 53, latest: "053" } }) });
  const { reported } = await checkInstanceRelease(db, { instance: example, admin, fetchImpl });
  assert.equal(reported, "1.4.0");
  const { releases } = await listReleases(db);
  const rel = releases.find((r) => r.tag === "1.4.0");
  assert.equal(rel.instances[0].status, "verified");
  const inst = await getInstance(db, "example");
  assert.equal(inst.releaseTag, "1.4.0");
});

test("a hold blocks the next offer until it is lifted, and UW refuses offers outright", async () => {
  await createRelease(db, { tag: "1.5.0", actor: "Pat Platform" });
  await setHold(db, { instance: example, held: true, reason: "mid-incident", actor: "Pat Platform" });
  await assert.rejects(() => offerRelease(db, { instance: example, tag: "1.5.0", actor: "Pat Platform" }), (e) => e.code === "console.instance_held");
  await setHold(db, { instance: example, held: false, actor: "Pat Platform" });
  await offerRelease(db, { instance: example, tag: "1.5.0", actor: "Pat Platform" });
  await assert.rejects(() => offerRelease(db, { instance: uw, tag: "1.5.0", actor: "Pat Platform" }), (e) => e.code === "console.instance_read_only");
  await assert.rejects(() => createRelease(db, { tag: "not-a-tag", actor: "Pat Platform" }), (e) => e.code === "console.release_tag");
});
