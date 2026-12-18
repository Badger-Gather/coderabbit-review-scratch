/* Share approvals (multi-campus Phase 5, W3): a proposal is held whole, an
 * approval distributes the approved set over the channel — each campus
 * receiving every approved resource except its own — a decline distributes
 * nothing, a retirement redistributes the smaller set, and two campuses
 * offering the same resource id with different content is a conflict the
 * console refuses to distribute past. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { registerInstance, UW_ID } from "../lib/registry.mjs";
import { importShareRequest, decideShareRequest, retireShareRequest, listShareRequests } from "../lib/shares.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const JWK = centre.privateKey.export({ format: "jwk" });
const X = centre.publicKey.export({ format: "jwk" }).x;
const admin = { name: "Pat Platform", email: "pat@example.edu" };

let db, dir, instances;
const pkg = (campus, resources) => JSON.stringify({ schema: 1, kind: "spill-resource-share", campus, exportedAt: new Date().toISOString(), resources });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-shares-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  process.env.CONSOLE_CENTRE_KEY = JSON.stringify(JWK);
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  const ex = await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", baseUrl: "http://127.0.0.1:9101", kind: "local" }, { actor: "Pat Platform" });
  const lk = await registerInstance(db, { id: "lakeshore", name: "Lakeshore College", programName: "Lakeshore SPILL", domain: "spill.lakeshore.edu", timezone: "America/Detroit", baseUrl: "http://127.0.0.1:9102", kind: "local" }, { actor: "Pat Platform" });
  const uw = await registerInstance(db, { id: UW_ID, name: "University of Wisconsin–Madison", programName: "Badger SPILL", domain: "badgerspill.org", timezone: "America/Chicago" }, { actor: "Pat Platform" });
  instances = [ex, lk, uw];
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

/* A fake instance door: records what it was sent, answers ok. */
function door(calls) {
  return async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, body });
    return { json: async () => ({ ok: true, applied: body.payload.pkg ? JSON.parse(body.payload.pkg).resources.length : 0, retired: 0 }) };
  };
}

test("approval distributes the approved set: other campuses get it, the origin is not sent its own, UW is skipped", async () => {
  const calls = [];
  const req = await importShareRequest(db, { instance: instances[1], pkgText: pkg("lakeshore", [{ id: "res-1", name: "Counselling Centre" }]), actor: "Pat Platform" });
  const { distribution } = await decideShareRequest(db, { id: req.id, approve: true, admin, instances, fetchImpl: door(calls) });
  assert.equal(distribution.resources, 1);
  const anyCall = calls[0];
  const sigOk = crypto.verify(null, Buffer.from(JSON.stringify(anyCall.body.payload), "utf8"), centre.publicKey, Buffer.from(anyCall.body.signature, "base64url"));
  assert.equal(sigOk, true, "the distribution is signed with the CENTRE's key (21 November 2026)");
  assert.equal(anyCall.body.payload.admin, "Pat Platform", "and still names the authorising admin");
  const toExample = calls.find((c) => c.url.includes("9101"));
  const toLakeshore = calls.find((c) => c.url.includes("9102"));
  assert.ok(toExample, "example was sent a distribution");
  assert.equal(JSON.parse(toExample.body.payload.pkg).resources.length, 1);
  assert.ok(toLakeshore, "lakeshore was sent a distribution too");
  assert.equal(JSON.parse(toLakeshore.body.payload.pkg).resources.length, 0, "but not its own resource back");
  assert.equal(calls.some((c) => c.url.includes("badgerspill")), false, "UW was sent nothing");
  const skipped = distribution.results.find((r) => r.instance === UW_ID);
  assert.equal(skipped.skipped, "read-only");
});

test("a decline distributes nothing, and the decision stands", async () => {
  const calls = [];
  const req = await importShareRequest(db, { instance: instances[0], pkgText: pkg("example", [{ id: "res-2", name: "Food Pantry" }]), actor: "Pat Platform" });
  const { request, distribution } = await decideShareRequest(db, { id: req.id, approve: false, note: "not ready", admin, instances, fetchImpl: door(calls) });
  assert.equal(request.status, "declined");
  assert.equal(distribution, null);
  assert.equal(calls.length, 0);
  await assert.rejects(() => decideShareRequest(db, { id: req.id, approve: true, admin, instances, fetchImpl: door(calls) }), (e) => e.code === "console.share_decided");
});

test("retiring an approved share redistributes the smaller set", async () => {
  const calls = [];
  const { requests } = await listShareRequests(db);
  const approved = requests.find((r) => r.status === "approved");
  const { distribution } = await retireShareRequest(db, { id: approved.id, admin, instances, fetchImpl: door(calls) });
  assert.equal(distribution.resources, 0);
  const toExample = calls.find((c) => c.url.includes("9101"));
  assert.equal(JSON.parse(toExample.body.payload.pkg).resources.length, 0, "an empty set is what retires the resource everywhere");
});

test("the same resource id with different content from two campuses is a conflict, never a silent shadow", async () => {
  const a = await importShareRequest(db, { instance: instances[0], pkgText: pkg("example", [{ id: "res-x", name: "Version A" }]), actor: "Pat Platform" });
  await decideShareRequest(db, { id: a.id, approve: true, admin, instances, fetchImpl: door([]) });
  const b = await importShareRequest(db, { instance: instances[1], pkgText: pkg("lakeshore", [{ id: "res-x", name: "Version B" }]), actor: "Pat Platform" });
  await assert.rejects(
    () => decideShareRequest(db, { id: b.id, approve: true, admin, instances, fetchImpl: door([]) }),
    (e) => e.code === "console.share_id_conflict");
});
