/* Disable issuance (multi-campus Phase 5, W4; the authorisation changed
 * 21 November 2026), end to end through the composed console: a loopback
 * server stands in as the campus instance and verifies what it receives —
 * the payload signed with the CENTRE's key, in the disable kind's field
 * order. The issuing admin holds no key: they enrol a passkey (a synthetic
 * authenticator stands in for theirs) and each issuance carries a fresh
 * assertion bound to the act and its parameters. Only safety and abuse
 * exist as reasons; UW–Madison refuses before anything is signed; a
 * refusal by the instance stays visible in the console's record. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildConsoleApp } from "../lib/server-app.mjs";
import { registerInstance, UW_ID } from "../lib/registry.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const CENTRE_JWK = centre.privateKey.export({ format: "jwk" });
const DISABLE_ORDER = ["v", "kind", "id", "campus", "email", "reason", "admin", "issuedAt", "expiresAt"];

/* A synthetic authenticator for the ceremonies: a real ES256 keypair signing
 * real WebAuthn shapes (attestation "none", assertions over the real
 * authenticator data), the way Connect's passkey suite builds its own. The
 * rpId and origin are the loopback console's, which the tests address. */
function cborHead(major, n) {
  const m = major << 5;
  if (n < 24) return Buffer.from([m | n]);
  if (n < 256) return Buffer.from([m | 24, n]);
  if (n < 65536) { const b = Buffer.alloc(3); b[0] = m | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = m | 26; b.writeUInt32BE(n, 1); return b;
}
function cborEnc(v) {
  if (typeof v === "number") return v >= 0 ? cborHead(0, v) : cborHead(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([cborHead(2, v.length), v]);
  if (typeof v === "string") { const b = Buffer.from(v, "utf8"); return Buffer.concat([cborHead(3, b.length), b]); }
  if (Array.isArray(v)) return Buffer.concat([cborHead(4, v.length), ...v.map(cborEnc)]);
  if (v instanceof Map) { const parts = [cborHead(5, v.size)]; for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val)); return Buffer.concat(parts); }
  throw new Error("cborEnc: unsupported value");
}
const TEST_RP = "localhost";
const TEST_ORIGIN = "http://localhost:8920";
class TestAuthenticator {
  constructor() {
    const pair = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.priv = pair.privateKey;
    const jwk = pair.publicKey.export({ format: "jwk" });
    this.credId = crypto.randomBytes(32);
    this.id = this.credId.toString("base64url");
    this.cose = cborEnc(new Map([[1, 2], [3, -7], [-1, 1],
      [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]));
    this.counter = 0;
  }
  authData(flags, counter, attested) {
    const count = Buffer.alloc(4); count.writeUInt32BE(counter, 0);
    const parts = [crypto.createHash("sha256").update(TEST_RP).digest(), Buffer.from([flags]), count];
    if (attested) {
      const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length, 0);
      parts.push(Buffer.alloc(16), len, this.credId, this.cose);
    }
    return Buffer.concat(parts);
  }
  register(challenge) {
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin: TEST_ORIGIN, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", this.authData(0x45, 0, true)], ["attStmt", new Map()]]));
    return { id: this.id, rawId: this.id, type: "public-key",
      response: { attestationObject: attestationObject.toString("base64url"), clientDataJSON: clientDataJSON.toString("base64url"), transports: ["internal"] } };
  }
  assert(challenge, { counter, userHandle = "" } = {}) {
    this.counter = counter !== undefined ? counter : this.counter + 1;
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin: TEST_ORIGIN, crossOrigin: false }));
    const authData = this.authData(0x05, this.counter, false);
    const signature = crypto.sign("sha256", Buffer.concat([authData, crypto.createHash("sha256").update(clientDataJSON).digest()]),
      { key: this.priv, dsaEncoding: "ieee-p1363" });
    return { id: this.id, rawId: this.id, type: "public-key",
      response: { authenticatorData: authData.toString("base64url"), clientDataJSON: clientDataJSON.toString("base64url"), signature: signature.toString("base64url"), userHandle } };
  }
}
/* The headers the loopback console is addressed with in these tests: the
 * ceremony origin is derived from them, as the local server derives it. */
const HOST_HEADERS = { host: "localhost:8920" };

let db, dir, app, server, baseUrl, seen = [], refuseNext = false;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-disable-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  process.env.CONSOLE_CENTRE_KEY = JSON.stringify(CENTRE_JWK);
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (c) => { text += c; });
    req.on("end", () => {
      const body = JSON.parse(text);
      seen.push(body);
      res.setHeader("content-type", "application/json");
      if (refuseNext) { refuseNext = false; res.end(JSON.stringify({ ok: false, code: "central.no_account" })); return; }
      res.end(JSON.stringify({ ok: true, disabled: body.action === "central.disable", reinstated: body.action === "central.reinstate" }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", baseUrl, kind: "local" }, { actor: "Pat Platform" });
  await registerInstance(db, { id: UW_ID, name: "University of Wisconsin–Madison", programName: "Badger SPILL", domain: "badgerspill.org", timezone: "America/Chicago" }, { actor: "Pat Platform" });
  app = buildConsoleApp(db);
});
after(async () => { server.close(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); delete process.env.CONSOLE_CENTRE_KEY; });

async function call(body, cookie = "") {
  const headers = { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) };
  const out = await app.handle({ method: "POST", path: "/api", headers, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
let cookie;
async function readyCookie() {
  if (cookie) return cookie;
  const s = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-starting-password-1" });
  const c1 = s.setCookie.split(";")[0];
  await call({ action: "console.password", current: "pat-starting-password-1", next: "pat-own-password-15" }, c1);
  const s2 = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-own-password-15" });
  cookie = s2.setCookie.split(";")[0];
  return cookie;
}
const auth = new TestAuthenticator();
let enrolled = false;
async function enrol() {
  if (enrolled) return;
  const c = await readyCookie();
  const opts = await call({ action: "console.passkeys.registerOptions" }, c);
  assert.equal(opts.status, 200, JSON.stringify(opts.json).slice(0, 200));
  const fin = await call({ action: "console.passkeys.registerFinish", credential: auth.register(opts.json.publicKey.challenge) }, c);
  assert.equal(fin.status, 200, JSON.stringify(fin.json).slice(0, 200));
  enrolled = true;
}
/* One verified issuance: the step-up challenge for these exact parameters,
 * the authenticator's answer, then the act with the assertion riding on it. */
async function verifiedIssue(fields, c) {
  const opts = await call({ action: "console.verify.options", act: "console.disable.issue", params: fields }, c);
  assert.equal(opts.status, 200, JSON.stringify(opts.json).slice(0, 200));
  const assertion = auth.assert(opts.json.publicKey.challenge);
  return call({ action: "console.disable.issue", ...fields, assertion }, c);
}

test("with no passkey enrolled, the act waits: verification is required and nothing is sent", async () => {
  const c = await readyCookie();
  const opts = await call({ action: "console.verify.options", act: "console.disable.issue", params: { instanceId: "example", email: "ada@example.edu", reason: "safety" } }, c);
  assert.equal(opts.json.enrolRequired, true, "the console names enrolment as what stands in the way");
  const r = await call({ action: "console.disable.issue", instanceId: "example", email: "ada@example.edu", reason: "safety" }, c);
  assert.equal(r.status, 403);
  assert.equal(r.json.code, "console.verification_required");
  assert.equal(r.json.enrolRequired, true);
  assert.equal(seen.length, 0, "the instance was sent nothing");
});

test("issuing a safety disable signs the Phase 2 payload with the CENTRE key and records the answer", async () => {
  const c = await readyCookie();
  await enrol();
  const r = await verifiedIssue({ instanceId: "example", email: "ada@example.edu", reason: "safety" }, c);
  assert.equal(r.status, 200, JSON.stringify(r.json).slice(0, 200));
  assert.equal(r.json.outcome, "applied");
  const sent = seen.find((b) => b.action === "central.disable");
  assert.ok(sent, "the instance received the instruction");
  assert.equal(sent.payload.kind, "spill-central-disable");
  assert.deepEqual(Object.keys(sent.payload), DISABLE_ORDER);
  assert.equal(sent.payload.admin, "Pat Platform", "the payload names the authorising admin");
  const ok = crypto.verify(null, Buffer.from(JSON.stringify(sent.payload), "utf8"), centre.publicKey, Buffer.from(sent.signature, "base64url"));
  assert.equal(ok, true, "the signature verifies against the CENTRE's key — no admin holds one");
  const list = await call({ action: "console.disable.list", instanceId: "example" }, c);
  assert.equal(list.json.disables.length, 1);
  assert.equal(list.json.disables[0].outcome, "applied");
  assert.equal(list.json.disables[0].admin_name, "Pat Platform");
  const audit = await call({ action: "console.audit.list", limit: 50 }, c);
  assert.ok(audit.json.entries.some((e) => e.action === "console.action_verified" && e.details.act === "console.disable.issue"),
    "the verification itself is in the audit, under the admin's name");
});

test("a verification minted for other parameters — or spent once — spends for nothing", async () => {
  const c = await readyCookie();
  const before = seen.length;
  const opts = await call({ action: "console.verify.options", act: "console.disable.issue", params: { instanceId: "example", email: "ada@example.edu", reason: "abuse" } }, c);
  const wrongParams = await call({ action: "console.disable.issue", instanceId: "example", email: "ada@example.edu", reason: "safety", assertion: auth.assert(opts.json.publicKey.challenge) }, c);
  assert.equal(wrongParams.status, 403);
  assert.equal(wrongParams.json.code, "console.verification_failed");
  assert.equal(seen.length, before, "nothing was sent on a mismatched verification");
  const good = await verifiedIssue({ instanceId: "example", email: "ada@example.edu", reason: "abuse" }, c);
  assert.equal(good.json.outcome, "applied");
  /* verifiedIssue minted a fresh challenge; replay needs the same assertion
   * twice, so mint one, spend it, and spend it again. */
  const o2 = await call({ action: "console.verify.options", act: "console.disable.issue", params: { instanceId: "example", email: "ada@example.edu", reason: "safety" } }, c);
  const assertion = auth.assert(o2.json.publicKey.challenge);
  const first = await call({ action: "console.disable.issue", instanceId: "example", email: "ada@example.edu", reason: "safety", assertion }, c);
  assert.equal(first.json.outcome, "applied");
  const replay = await call({ action: "console.disable.issue", instanceId: "example", email: "ada@example.edu", reason: "safety", assertion }, c);
  assert.equal(replay.status, 403);
  assert.equal(replay.json.code, "console.verification_failed");
});

test("only safety and abuse exist; UW refuses before any verification; an instance refusal stays visible", async () => {
  const c = await readyCookie();
  const bad = await call({ action: "console.disable.issue", instanceId: "example", email: "ada@example.edu", reason: "performance" }, c);
  assert.equal(bad.json.code, "console.disable_reason");
  const uw = await call({ action: "console.disable.issue", instanceId: UW_ID, email: "ada@example.edu", reason: "safety" }, c);
  assert.equal(uw.json.code, "console.instance_read_only", "UW refuses at its own gate, before the ceremony");
  refuseNext = true;
  const refused = await verifiedIssue({ instanceId: "example", email: "ghost@example.edu", reason: "abuse" }, c);
  assert.equal(refused.json.outcome, "refused");
  assert.equal(refused.json.refusal, "central.no_account", "the door's error code is normalised to the refusal");
  const list = await call({ action: "console.disable.list", instanceId: "example" }, c);
  const ghost = list.json.disables.find((d) => d.email === "ghost@example.edu");
  assert.equal(ghost.outcome, "refused");
  assert.equal(ghost.refusal, "central.no_account");
});

test("reinstatement follows the console's own record and is verified the same way", async () => {
  const c = await readyCookie();
  const list = await call({ action: "console.disable.list", instanceId: "example" }, c);
  const applied = list.json.disables.find((d) => d.outcome === "applied");
  const bare = await call({ action: "console.disable.reinstate", instanceId: "example", instructionId: applied.instruction_id }, c);
  assert.equal(bare.status, 403);
  assert.equal(bare.json.code, "console.verification_required");
  const opts = await call({ action: "console.verify.options", act: "console.disable.reinstate", params: { instanceId: "example", instructionId: applied.instruction_id } }, c);
  const r = await call({ action: "console.disable.reinstate", instanceId: "example", instructionId: applied.instruction_id, assertion: auth.assert(opts.json.publicKey.challenge) }, c);
  assert.equal(r.json.outcome, "reinstated");
  const sent = seen.find((b) => b.action === "central.reinstate");
  assert.equal(sent.payload.kind, "spill-central-reinstate");
  const again = await call({ action: "console.disable.reinstate", instanceId: "example", instructionId: applied.instruction_id }, c);
  assert.equal(again.json.code, "console.disable_already_reinstated");
});
