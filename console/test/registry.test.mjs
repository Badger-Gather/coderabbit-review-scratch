/* The console registry (multi-campus Phase 5, W2): an instance record is
 * created from a real Phase 1 campus config, UW–Madison's record is
 * read-only and refuses every console act, health is filed from the
 * instance's own answer — and a status read goes out as a signed instruction
 * the instance's own verification would accept: the right door, the right
 * header, the payload signed in its kind's field order with the CENTRE's
 * key (21 November 2026; it was the admin's own key before that). */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { registryFieldsFromConfig, registerInstance, getInstance, assertActionable, UW_ID } from "../lib/registry.mjs";
import { readStatus } from "../lib/instance-client.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const CENTRE_JWK = centre.privateKey.export({ format: "jwk" });
const CENTRE_X = centre.publicKey.export({ format: "jwk" }).x;

const EXAMPLE_CONFIG = {
  campus: { id: "example", institutionName: "Example University", institutionShortName: "Example University", programName: "Example SPILL" },
  site: { origin: "https://spill.example.edu", retiredOrigins: [] },
  timeZone: "America/New_York",
};

let db, dir, admin;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-registry-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  admin = { name: "Pat Platform", email: "pat@example.edu" };
  /* The centre's key lives in the console's environment (21 November 2026):
   * the test's own keypair stands in for it, as the instance tests' does. */
  process.env.CONSOLE_CENTRE_KEY = JSON.stringify(CENTRE_JWK);
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test("a record is created from a campus config's real shape", async () => {
  const fields = registryFieldsFromConfig(EXAMPLE_CONFIG);
  assert.deepEqual(fields, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York" });
  const inst = await registerInstance(db, { ...fields, baseUrl: "http://127.0.0.1:9999", kind: "local" }, { actor: "Pat Platform" });
  assert.equal(inst.id, "example");
  assert.equal(inst.readOnly, false);
  assert.throws(() => registryFieldsFromConfig({ campus: { id: "x" } }), (e) => e.code === "console.config_invalid");
});

test("UW–Madison's record is read-only, and every console act on it is refused at the gate", async () => {
  const inst = await registerInstance(db, { id: UW_ID, name: "University of Wisconsin–Madison", programName: "Badger SPILL", domain: "badgerspill.org", timezone: "America/Chicago" }, { actor: "Pat Platform" });
  assert.equal(inst.readOnly, true);
  assert.throws(() => assertActionable(inst), (e) => e.code === "console.instance_read_only");
});

test("a status read is signed in the status kind's field order and files the answer as health", async () => {
  const inst = await getInstance(db, "example");
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = { url, opts };
    return { json: async () => ({ ok: true, campus: "example", checks: [{ id: "config", ok: true, detail: "" }], counts: { people: 3 }, schema: { applied: 53, latest: "053_central_channel" } }) };
  };
  const { health } = await readStatus(db, inst, { admin, fetchImpl });
  assert.equal(health.ok, true);
  assert.equal(seen.url, "http://127.0.0.1:9999/api");
  assert.equal(seen.opts.headers["x-spill-request"], "1", "the instance's door requires the header of every caller");
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.action, "central.status");
  assert.deepEqual(Object.keys(body.payload), ["v", "kind", "id", "campus", "admin", "issuedAt"]);
  const ok = crypto.verify(null, Buffer.from(JSON.stringify(body.payload), "utf8"), centre.publicKey, Buffer.from(body.signature, "base64url"));
  assert.equal(ok, true, "the signature verifies over the payload in field order, against the CENTRE's key");
  assert.equal(body.payload.admin, "Pat Platform", "the payload still names the authorising admin");
  const after = await getInstance(db, "example");
  assert.equal(after.health.ok, true);
  assert.equal(after.health.counts.people, 3);
});

test("a silent instance files as not answering — never as healthy", async () => {
  const inst = await getInstance(db, "example");
  const fetchImpl = async () => { throw new Error("connect ECONNREFUSED"); };
  await assert.rejects(() => readStatus(db, inst, { admin, fetchImpl }), (e) => e.code === "console.instance_unreachable");
  const after = await getInstance(db, "example");
  assert.equal(after.health.ok, false);
  assert.match(after.health.detail, /not answering/);
});

test("with no centre key configured, a signed act refuses before anything is sent", async () => {
  const inst = await getInstance(db, "example");
  const saved = process.env.CONSOLE_CENTRE_KEY;
  delete process.env.CONSOLE_CENTRE_KEY;
  let called = false;
  const fetchImpl = async () => { called = true; return { json: async () => ({ ok: true }) }; };
  try {
    await assert.rejects(() => readStatus(db, inst, { admin, fetchImpl }), (e) => e.code === "console.centre_key_missing");
    assert.equal(called, false, "nothing was sent — the console fails closed without its centre key");
  } finally { process.env.CONSOLE_CENTRE_KEY = saved; }
});
