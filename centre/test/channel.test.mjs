/* The signed channel, console side (Connect multi-organisation Phase 5):
 * issuance against a stub instance that verifies what it receives — the
 * payload signed with the CENTRE's key, in the kind's fixed field order.
 * The issuing admin holds no key: they enrol a passkey and each issuance
 * carries a fresh assertion bound to the act and its parameters. Only
 * safety and abuse exist as reasons; a closed instance refuses before
 * anything is signed; a refusal by the instance stays visible in the
 * console's record. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { openCentreDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";
import { registerInstance } from "../lib/registry.mjs";
import { TestAuthenticator, HOST_HEADERS, readyCookie, enrol, verified } from "./authenticator.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const CENTRE_JWK = centre.privateKey.export({ format: "jwk" });
const CENTRE_X = centre.publicKey.export({ format: "jwk" }).x;
const ORDERS = {
  "connect-central-status": ["v", "kind", "id", "instance", "admin", "issuedAt"],
  "connect-central-disable": ["v", "kind", "id", "instance", "reason", "admin", "issuedAt", "expiresAt"],
  "connect-central-reinstate": ["v", "kind", "id", "instance", "disable", "admin", "issuedAt", "expiresAt"],
};

let db, dir, app, server, seen = [], refuseNext = null;
const pat = new TestAuthenticator();
let patCookie;
async function call(body, cookie = "") {
  const headers = { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) };
  const out = await app.handle({ method: "POST", path: "/api", headers, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "centre-channel-"));
  db = await openCentreDb({ CENTRE_DB_DIR: path.join(dir, "db") });
  process.env.CENTRE_SIGNING_KEY = JSON.stringify(CENTRE_JWK);
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.org", passwordHash: hashPassword("pat-starting-password-1") });
  server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (c) => { text += c; });
    req.on("end", () => {
      const body = JSON.parse(text);
      seen.push(body);
      res.setHeader("content-type", "application/json");
      if (refuseNext) { const r = refuseNext; refuseNext = null; res.end(JSON.stringify({ ok: false, refused: r })); return; }
      /* The stub verifies exactly as an instance does: fixed field order,
       * the centre's pinned public key, Ed25519 over the ordered JSON. */
      const order = ORDERS[body.payload && body.payload.kind] || [];
      const keys = Object.keys(body.payload || {});
      const ordered = {}; for (const f of order) ordered[f] = body.payload[f];
      let ok = keys.length === order.length && order.every((f) => keys.includes(f));
      try {
        const key = crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: CENTRE_X }, format: "jwk" });
        ok = ok && crypto.verify(null, Buffer.from(JSON.stringify(ordered), "utf8"), key, Buffer.from(body.signature, "base64url"));
      } catch { ok = false; }
      if (!ok) { res.end(JSON.stringify({ ok: false, refused: "centre.signature" })); return; }
      if (body.action === "centreStatus") {
        res.end(JSON.stringify({ ok: true, checks: [{ id: "database", ok: true }], counts: { accounts: 3, admins: 1 } }));
        return;
      }
      res.end(JSON.stringify({ ok: true, applied: true }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  await registerInstance(db, { id: "lakeshore", name: "Lakeshore Peer Support Alliance", programName: "Lakeshore Connect", domain: "connect.lakeshore.edu", timezone: "America/Denver", pinState: "pinned", baseUrl, kind: "local" }, { actor: "Pat Platform" });
  await registerInstance(db, { id: "badger-supports", name: "Badger Supports", programName: "Badger Supports Connect", domain: "home.badgersupports.org", timezone: "America/Chicago", pinState: "closed", baseUrl, kind: "local" }, { actor: "Pat Platform" });
  app = buildCentreApp(db);
  patCookie = await readyCookie(call, "pat@example.org", "pat-starting-password-1", "pat's own long password 42");
  await enrol(call, patCookie, pat);
});
after(async () => { server.close(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); delete process.env.CENTRE_SIGNING_KEY; });

test("a status read with step-up files health in the registry", async () => {
  const r = await verified(call, patCookie, pat, "centre.instances.refresh", { instanceId: "lakeshore" });
  assert.equal(r.json.ok, true, JSON.stringify(r.json));
  assert.equal(r.json.instance.health.ok, true);
  assert.equal(r.json.instance.health.counts.accounts, 3);
  const sent = seen.at(-1);
  assert.equal(sent.action, "centreStatus");
  assert.equal(sent.payload.kind, "connect-central-status");
  assert.equal(sent.payload.admin, "Pat Platform");
});

test("a disable without step-up is refused by the console and nothing is sent", async () => {
  const n = seen.length;
  const r = await call({ action: "centre.disable.issue", instanceId: "lakeshore", reason: "safety" }, patCookie);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.code, "centre.verification_required");
  assert.equal(seen.length, n);
});

test("a disable with step-up is signed, sent, and recorded as applied", async () => {
  const r = await verified(call, patCookie, pat, "centre.disable.issue", { instanceId: "lakeshore", reason: "safety" });
  assert.equal(r.json.ok, true, JSON.stringify(r.json));
  assert.equal(r.json.outcome, "applied");
  const sent = seen.at(-1);
  assert.equal(sent.action, "centreDisable");
  assert.deepEqual(Object.keys(sent.payload), ORDERS["connect-central-disable"]);
  const list = await call({ action: "centre.disable.list", instanceId: "lakeshore" }, patCookie);
  assert.equal(list.json.disables[0].outcome, "applied");
  assert.equal(list.json.disables[0].admin_name, "Pat Platform");
});

test("a reason other than safety or abuse is refused by the console before verification", async () => {
  const n = seen.length;
  const r = await call({ action: "centre.disable.issue", instanceId: "lakeshore", reason: "policy" }, patCookie);
  assert.equal(r.json.code, "centre.disable_reason");
  assert.equal(seen.length, n);
});

test("an instance refusal stays visible in the console's record", async () => {
  refuseNext = "centre.replay";
  const r = await verified(call, patCookie, pat, "centre.disable.issue", { instanceId: "lakeshore", reason: "abuse" });
  assert.equal(r.json.outcome, "refused");
  assert.equal(r.json.refusal, "centre.replay");
  const list = await call({ action: "centre.disable.list", instanceId: "lakeshore" }, patCookie);
  assert.equal(list.json.disables[0].outcome, "refused");
  assert.equal(list.json.disables[0].refusal, "centre.replay");
});

test("reinstate with step-up clears the applied disable in the record", async () => {
  /* The verification binds the specific disable (fix round): the test
   * reads the record first and names its instruction, as the page does. */
  const list = await call({ action: "centre.disable.list", instanceId: "lakeshore" }, patCookie);
  const standing = list.json.disables.find((d) => d.outcome === "applied");
  assert.ok(standing, "a disable stands to be reinstated");
  const wrongBinding = await verified(call, patCookie, pat, "centre.disable.reinstate", { instanceId: "lakeshore", disableInstructionId: "not-the-standing-disable" });
  assert.equal(wrongBinding.json.ok, false, "an assertion bound to another disable spends for nothing");
  const r = await verified(call, patCookie, pat, "centre.disable.reinstate", { instanceId: "lakeshore", disableInstructionId: standing.instruction_id });
  assert.equal(r.json.ok, true, JSON.stringify(r.json));
  assert.equal(r.json.outcome, "reinstated");
  const sent = seen.at(-1);
  assert.equal(sent.action, "centreReinstate");
  assert.deepEqual(Object.keys(sent.payload), ORDERS["connect-central-reinstate"]);
  assert.equal(sent.payload.disable, standing.instruction_id, "the payload names the disable it lifts (fix round 2)");
});

test("every act on a closed instance is refused before anything is signed", async () => {
  const n = seen.length;
  for (const [act, params] of [
    ["centre.instances.refresh", { instanceId: "badger-supports" }],
    ["centre.disable.issue", { instanceId: "badger-supports", reason: "safety" }],
    ["centre.disable.reinstate", { instanceId: "badger-supports" }],
  ]) {
    const r = await call({ action: act, ...params }, patCookie);
    assert.equal(r.json.code, "centre.instance_closed", act);
  }
  assert.equal(seen.length, n, "nothing was sent to the closed instance");
});
