/* Passkeys in the centre console (Nicholas's ruling, 21 November 2026),
 * modelled on Connect's ceremonies and held to its rules: enrolment from
 * inside the signed-in console, gated on a fresh session proof given in
 * place; a passkey as a second sign-in door whose failures never touch the
 * password lockout; and the step-up that verifies the consequential acts —
 * a challenge bound to the admin, the act, and the act's own parameters,
 * spent in the statement that reads it. The synthetic authenticator signs
 * real WebAuthn shapes; the loopback server stands in as a campus instance
 * so the verified act can be watched end to end. */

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
import { registerInstance } from "../lib/registry.mjs";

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

let db, dir, app, server, seen = [];
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-passkeys-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  const centre = crypto.generateKeyPairSync("ed25519");
  process.env.CONSOLE_CENTRE_KEY = JSON.stringify(centre.privateKey.export({ format: "jwk" }));
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  await createAdmin(db, { name: "Sam Second", email: "sam@example.edu", passwordHash: hashPassword("sam-starting-password-1") });
  server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (c) => { text += c; });
    req.on("end", () => { seen.push(JSON.parse(text)); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ ok: true, disabled: true })); });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", baseUrl: `http://127.0.0.1:${server.address().port}`, kind: "local" }, { actor: "Pat Platform" });
  app = buildConsoleApp(db);
});
after(async () => { server.close(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); delete process.env.CONSOLE_CENTRE_KEY; });

async function call(body, cookie = "") {
  const headers = { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) };
  const out = await app.handle({ method: "POST", path: "/api", headers, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
async function readyCookieFor(email, startPw, ownPw) {
  const s = await call({ action: "console.signin", email, password: startPw });
  const c1 = s.setCookie.split(";")[0];
  await call({ action: "console.password", current: startPw, next: ownPw }, c1);
  const s2 = await call({ action: "console.signin", email, password: ownPw });
  return s2.setCookie.split(";")[0];
}
const pat = new TestAuthenticator();
let patCookie, patHandle;
async function enrolPat() {
  const opts = await call({ action: "console.passkeys.registerOptions" }, patCookie);
  assert.equal(opts.status, 200, JSON.stringify(opts.json).slice(0, 200));
  patHandle = opts.json.publicKey.user.id;
  const fin = await call({ action: "console.passkeys.registerFinish", credential: pat.register(patChallenge(opts)) }, patCookie);
  assert.equal(fin.status, 200, JSON.stringify(fin.json).slice(0, 200));
  return fin;
}
const patChallenge = (opts) => opts.json.publicKey.challenge;

test("enrolment: a fresh session enrols, the credential is listed, and the audit names it", async () => {
  patCookie = await readyCookieFor("pat@example.edu", "pat-starting-password-1", "pat-own-password-15");
  const fin = await enrolPat();
  assert.equal(fin.json.added, true);
  assert.equal(fin.json.passkeys.length, 1);
  assert.equal(fin.json.passkeys[0].label, "Passkey 1");
  const again = await call({ action: "console.passkeys.registerOptions" }, patCookie);
  const dup = await call({ action: "console.passkeys.registerFinish", credential: pat.register(again.json.publicKey.challenge) }, patCookie);
  assert.equal(dup.json.code, "console.passkey_exists", "the same credential cannot be enrolled twice");
  const audit = await call({ action: "console.audit.list", limit: 50 }, patCookie);
  assert.ok(audit.json.entries.some((e) => e.action === "console.passkey_added" && e.admin_name === "Pat Platform"));
});

test("freshness: a stale session is refused for enrolment until it proves itself in place", async () => {
  await db.query(`UPDATE console_sessions SET auth_at = NOW() - INTERVAL '30 minutes'`);
  const stale = await call({ action: "console.passkeys.registerOptions" }, patCookie);
  assert.equal(stale.status, 403);
  assert.equal(stale.json.code, "console.reauth_required");
  assert.equal(stale.json.reauthRequired, true);
  const wrong = await call({ action: "console.verify.password", password: "not-pats-password-1" }, patCookie);
  assert.equal(wrong.status, 401, "a wrong proof changes nothing");
  const stillStale = await call({ action: "console.passkeys.registerOptions" }, patCookie);
  assert.equal(stillStale.json.code, "console.reauth_required");
  const proof = await call({ action: "console.verify.password", password: "pat-own-password-15" }, patCookie);
  assert.equal(proof.status, 200);
  const fresh = await call({ action: "console.passkeys.registerOptions" }, patCookie);
  assert.equal(fresh.status, 200, "the same session now passes — no sign-out happened");
});

test("the passkey is a second door in — and its failures never lock the password door", async () => {
  for (let i = 0; i < 5; i++) {
    const opts = await call({ action: "console.passkey.signinOptions", email: "pat@example.edu" });
    assert.equal(opts.status, 200);
    const bad = pat.assert(opts.json.publicKey.challenge);
    bad.response.signature = Buffer.alloc(64, 3).toString("base64url");
    const fin = await call({ action: "console.passkey.signinFinish", credential: bad });
    assert.equal(fin.status, 401);
    assert.equal(fin.json.code, "console.auth_failed");
  }
  const pw = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-own-password-15" });
  assert.equal(pw.status, 200, "five failed passkey attempts did not lock the password door");
  const opts = await call({ action: "console.passkey.signinOptions", email: "pat@example.edu" });
  const fin = await call({ action: "console.passkey.signinFinish", credential: pat.assert(opts.json.publicKey.challenge) });
  assert.equal(fin.status, 200, JSON.stringify(fin.json).slice(0, 160));
  assert.equal(fin.json.admin.email, "pat@example.edu");
  const me = await call({ action: "console.me" }, fin.setCookie.split(";")[0]);
  assert.equal(me.status, 200, "the passkey-opened session is a real session");
  const noKey = await call({ action: "console.passkey.signinOptions", email: "sam@example.edu" });
  assert.equal(noKey.status, 401, "an admin with no passkey gets the same generic refusal");
});

test("the step-up binds the act and its parameters: cross-act, expired and counter-stale proofs all fail", async () => {
  const issue = { instanceId: "example", email: "ada@example.edu", reason: "safety" };
  const spend = async (act, params, actBody) => {
    const opts = await call({ action: "console.verify.options", act, params }, patCookie);
    assert.equal(opts.status, 200, JSON.stringify(opts.json).slice(0, 160));
    return call({ action: actBody.action, ...actBody.fields, assertion: pat.assert(opts.json.publicKey.challenge, actBody.assertOpts || {}) }, patCookie);
  };
  /* A proof minted for a status read spends for no disable. */
  const cross = await spend("console.instances.refresh", { instanceId: "example" }, { action: "console.disable.issue", fields: issue });
  assert.equal(cross.json.code, "console.verification_failed");
  /* A proof whose counter does not advance is refused (a clone's shape):
   * the sign-in test's good assertion was accepted at count 6, so a proof
   * signing at 6 again is stale against the stored count. */
  const stale = await spend("console.disable.issue", issue, { action: "console.disable.issue", fields: issue, assertOpts: { counter: 6 } });
  assert.equal(stale.json.code, "console.verification_failed", "counter 6 was already accepted once — the count must advance");
  /* A proof naming the wrong user handle is refused. */
  const handle = await spend("console.disable.issue", issue, { action: "console.disable.issue", fields: issue, assertOpts: { userHandle: Buffer.from("someone-else").toString("base64url") } });
  assert.equal(handle.json.code, "console.verification_failed");
  /* An expired challenge is refused. */
  const opts = await call({ action: "console.verify.options", act: "console.disable.issue", params: issue }, patCookie);
  await db.query(`UPDATE console_passkey_challenges SET expires_at = NOW() - INTERVAL '1 minute'`);
  const expired = await call({ action: "console.disable.issue", ...issue, assertion: pat.assert(opts.json.publicKey.challenge) }, patCookie);
  assert.equal(expired.json.code, "console.verification_failed");
  assert.equal(seen.length, 0, "through every refusal, the instance was sent nothing");
  /* The genuine proof — right act, right parameters, the credential's own
   * handle — goes through, and the verification is in the audit. */
  const good = await spend("console.disable.issue", issue, { action: "console.disable.issue", fields: issue, assertOpts: { userHandle: patHandle } });
  assert.equal(good.status, 200, JSON.stringify(good.json).slice(0, 160));
  assert.equal(good.json.outcome, "applied");
  assert.equal(seen.length, 1);
  const audit = await call({ action: "console.audit.list", limit: 100 }, patCookie);
  assert.ok(audit.json.entries.some((e) => e.action === "console.action_verified" && e.details.act === "console.disable.issue"));
  assert.ok(audit.json.entries.some((e) => e.action === "console.action_verification_failed"), "the failures are on the record too");
});

test("removal: the passkey goes, verified acts wait for enrolment again, and the audit names it", async () => {
  const { json } = await call({ action: "console.passkeys.list" }, patCookie);
  const id = json.passkeys[0].id;
  const out = await call({ action: "console.passkeys.remove", id }, patCookie);
  assert.equal(out.status, 200, JSON.stringify(out.json).slice(0, 160));
  assert.equal(out.json.passkeys.length, 0);
  const opts = await call({ action: "console.verify.options", act: "console.disable.issue", params: { instanceId: "example", email: "ada@example.edu", reason: "safety" } }, patCookie);
  assert.equal(opts.json.enrolRequired, true);
  const audit = await call({ action: "console.audit.list", limit: 50 }, patCookie);
  assert.ok(audit.json.entries.some((e) => e.action === "console.passkey_removed" && e.admin_name === "Pat Platform"));
});

test("enrolment's own ceiling: ten counted refusals pause the set changes for the account", async () => {
  const samCookie = await readyCookieFor("sam@example.edu", "sam-starting-password-1", "sam-own-password-15");
  for (let i = 0; i < 10; i++) {
    await db.query(`INSERT INTO console_signin_attempts (email, ip, ok, method) VALUES ('sam@example.edu', '127.0.0.1', FALSE, 'passkey-enrol')`);
  }
  const opts = await call({ action: "console.passkeys.registerOptions" }, samCookie);
  assert.equal(opts.status, 429);
  assert.equal(opts.json.code, "console.enrol_paused");
  const pw = await call({ action: "console.signin", email: "sam@example.edu", password: "sam-own-password-15" });
  assert.equal(pw.status, 200, "the enrolment pause is not a sign-in lockout");
});
