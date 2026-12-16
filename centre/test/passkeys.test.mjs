/* Passkeys in the centre console (Connect multi-organisation Phase 5),
 * modelled on Connect's ceremonies and held to its rules: enrolment from
 * inside the signed-in console, gated on a fresh session proof; a passkey
 * as a second sign-in door whose failures never touch the password
 * lockout; and the step-up that verifies the consequential acts — a
 * challenge bound to the admin, the act, and the act's own parameters,
 * spent in the statement that reads it. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openCentreDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";
import { registerInstance } from "../lib/registry.mjs";
import { TestAuthenticator, HOST_HEADERS, readyCookie, enrol, verified } from "./authenticator.mjs";

let db, dir, app;
const pat = new TestAuthenticator();
let patCookie;
async function call(body, cookie = "") {
  const headers = { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) };
  const out = await app.handle({ method: "POST", path: "/api", headers, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "centre-passkeys-"));
  db = await openCentreDb({ CENTRE_DB_DIR: path.join(dir, "db") });
  const centre = crypto.generateKeyPairSync("ed25519");
  process.env.CENTRE_SIGNING_KEY = JSON.stringify(centre.privateKey.export({ format: "jwk" }));
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.org", passwordHash: hashPassword("pat-starting-password-1") });
  await registerInstance(db, { id: "lakeshore", name: "Lakeshore Peer Support Alliance", programName: "Lakeshore Connect", domain: "connect.lakeshore.edu", timezone: "America/Denver", pinState: "pinned", baseUrl: "http://127.0.0.1:9", kind: "local" }, { actor: "Pat Platform" });
  app = buildCentreApp(db);
  patCookie = await readyCookie(call, "pat@example.org", "pat-starting-password-1", "pat's own long password 42");
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); delete process.env.CENTRE_SIGNING_KEY; });

test("a verified act with no passkey enrolled refuses, naming enrolment", async () => {
  const r = await call({ action: "centre.instances.refresh", instanceId: "lakeshore" }, patCookie);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.code, "centre.verification_required");
  assert.equal(r.json.enrolRequired, true);
});

test("enrolment works from inside the signed-in console", async () => {
  await enrol(call, patCookie, pat);
  const list = await call({ action: "centre.passkeys.list" }, patCookie);
  assert.equal(list.json.passkeys.length, 1);
});

test("a step-up assertion bound to other parameters spends for nothing", async () => {
  const opts = await call({ action: "centre.verify.options", act: "centre.disable.issue", params: { instanceId: "lakeshore", reason: "safety" } }, patCookie);
  assert.equal(opts.status, 200, JSON.stringify(opts.json));
  const assertion = pat.assert(opts.json.publicKey.challenge);
  const wrong = await call({ action: "centre.disable.issue", instanceId: "lakeshore", reason: "abuse", assertion }, patCookie);
  assert.equal(wrong.json.ok, false);
  assert.equal(wrong.json.code, "centre.verification_failed");
});

test("a verified act reaches its work (here, an unreachable instance is the answer)", async () => {
  const r = await verified(call, patCookie, pat, "centre.instances.refresh", { instanceId: "lakeshore" });
  /* The instance at 127.0.0.1:9 does not answer: the act was verified, the
   * send was attempted, and the registry files the instance as not
   * answering — the verification is what this test proves. */
  assert.equal(r.json.code, "centre.instance_unreachable");
  const got = await call({ action: "centre.instances.get", instanceId: "lakeshore" }, patCookie);
  assert.equal(got.json.instance.health.ok, false);
});

test("the passkey is a second sign-in door, and its failures never lock the password door", async () => {
  const opts = await call({ action: "centre.passkey.signinOptions", email: "pat@example.org" });
  assert.equal(opts.status, 200, JSON.stringify(opts.json));
  const fin = await call({ action: "centre.passkey.signinFinish", credential: pat.assert(opts.json.publicKey.challenge) });
  assert.equal(fin.status, 200, JSON.stringify(fin.json));
  assert.ok(fin.setCookie.includes("centre="));
  for (let i = 0; i < 6; i++) {
    const bad = await call({ action: "centre.passkey.signinFinish", credential: pat.assert("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA") });
    assert.equal(bad.json.ok, false);
  }
  const pw = await call({ action: "centre.signin", email: "pat@example.org", password: "pat's own long password 42" });
  assert.equal(pw.status, 200, "passkey failures never count toward the password lockout");
});
