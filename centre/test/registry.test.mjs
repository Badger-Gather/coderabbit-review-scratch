/* The instance registry (Connect multi-organisation Phase 5): records read
 * from organisation configs, the pin state carried from the config's
 * centre block, and the closed-instance gate every act passes first. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openCentreDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";
import { registryFieldsFromConfig, registeredFieldsHash, assertActionable } from "../lib/registry.mjs";
import { TestAuthenticator, HOST_HEADERS, enrol, verified } from "./authenticator.mjs";

const UW = { org: { id: "badger-supports", name: "Badger Supports", programName: "Badger Supports Connect" }, web: { memberDomain: "home.badgersupports.org" }, year: { timezone: "America/Chicago" } };
const LAKE = { org: { id: "lakeshore", name: "Lakeshore Peer Support Alliance", programName: "Lakeshore Connect" }, web: { memberDomain: "connect.lakeshore.edu" }, year: { timezone: "America/Denver" }, centre: { publicKey: "A".repeat(43) } };

let db, dir, app, cookie;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "centre-registry-"));
  db = await openCentreDb({ CENTRE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.org", passwordHash: hashPassword("pat-starting-password-1") });
  app = buildCentreApp(db);
  const call = async (body, c = "") => { const out = await app.handle({ method: "POST", path: "/api", headers: { ...HOST_HEADERS, ...(c ? { cookie: c } : {}) }, bodyText: JSON.stringify(body), ip: "127.0.0.1" }); return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" }; };
  const s = await call({ action: "centre.signin", email: "pat@example.org", password: "pat-starting-password-1" });
  const c1 = s.setCookie.split(";")[0];
  await call({ action: "centre.password", current: "pat-starting-password-1", next: "pat's own long password 42" }, c1);
  const s2 = await call({ action: "centre.signin", email: "pat@example.org", password: "pat's own long password 42" });
  cookie = s2.setCookie.split(";")[0];
  globalThis.__call = call;
  /* Registration is a verified act (fix round): Pat enrols a passkey, and
   * the register calls below run the step-up ceremony. */
  const pat = new TestAuthenticator();
  await enrol(call, cookie, pat);
  globalThis.__pat = pat;
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const call = (...a) => globalThis.__call(...a);

test("registry fields come from the config's real shape, with the pin state", () => {
  const uw = registryFieldsFromConfig(UW);
  assert.equal(uw.id, "badger-supports"); assert.equal(uw.domain, "home.badgersupports.org");
  assert.equal(uw.pinState, "closed");
  const lake = registryFieldsFromConfig(LAKE);
  assert.equal(lake.pinState, "pinned");
  assert.throws(() => registryFieldsFromConfig({ org: { id: "x" } }), /missing/);
});

async function registerVerified(config, baseUrl, kind, hashOverride) {
  const pat = globalThis.__pat;
  const fields = registryFieldsFromConfig(config);
  const configHash = hashOverride || registeredFieldsHash({ ...fields, baseUrl, kind: kind || "netlify" });
  const params = { instanceId: config.org.id, baseUrl, kind: kind || "netlify", configHash };
  const opts = await call({ action: "centre.verify.options", act: "centre.instances.register", params }, cookie);
  assert.equal(opts.status, 200, JSON.stringify(opts.json));
  const assertion = pat.assert(opts.json.publicKey.challenge);
  return call({ action: "centre.instances.register", config, ...params, assertion }, cookie);
}

test("registering without step-up is refused, and nothing is registered", async () => {
  const r = await call({ action: "centre.instances.register", config: UW, baseUrl: "https://home.badgersupports.org" }, cookie);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.code, "centre.verification_required");
  const list = await call({ action: "centre.instances.list" }, cookie);
  assert.equal(list.json.instances.length, 0);
});

test("registering UW records a closed channel; Lakeshore records pinned", async () => {
  const a = await registerVerified(UW, "https://home.badgersupports.org");
  assert.equal(a.json.ok, true, JSON.stringify(a.json));
  assert.equal(a.json.instance.pinState, "closed");
  const b = await registerVerified(LAKE, "https://connect.lakeshore.edu");
  assert.equal(b.json.instance.pinState, "pinned");
  const list = await call({ action: "centre.instances.list" }, cookie);
  assert.equal(list.json.instances.length, 2);
});

test("an assertion minted for different registered fields spends for nothing (fix round 2)", async () => {
  /* The hash bound into the ceremony is computed over a field set whose
   * name differs from the config actually carried: same organisation id,
   * same address, same kind — the server computes the hash of the fields
   * it will store, the two hashes differ, and the verification fails. */
  const fields = registryFieldsFromConfig(LAKE);
  const wrongHash = registeredFieldsHash({ ...fields, name: "A Different Alliance", baseUrl: "https://connect.lakeshore.edu", kind: "netlify" });
  const r = await registerVerified(LAKE, "https://connect.lakeshore.edu", "netlify", wrongHash);
  assert.equal(r.json.ok, false, JSON.stringify(r.json));
  assert.equal(r.json.code, "centre.verification_failed");
  const list = await call({ action: "centre.instances.list" }, cookie);
  const lake = list.json.instances.find((i) => i.id === "lakeshore");
  assert.equal(lake.name, "Lakeshore Peer Support Alliance", "the refused registration stored nothing");
});

test("assertActionable refuses a closed instance and passes a pinned one", async () => {
  const list = await call({ action: "centre.instances.list" }, cookie);
  const uw = list.json.instances.find((i) => i.id === "badger-supports");
  const lake = list.json.instances.find((i) => i.id === "lakeshore");
  assert.throws(() => assertActionable(uw), (e) => e.code === "centre.instance_closed");
  assert.doesNotThrow(() => assertActionable(lake));
});

test("a status read on a closed instance is refused before anything is signed", async () => {
  const r = await call({ action: "centre.instances.refresh", instanceId: "badger-supports" }, cookie);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.code, "centre.instance_closed");
  const got = await call({ action: "centre.instances.get", instanceId: "badger-supports" }, cookie);
  assert.equal(got.json.deliveries.length, 0, "no delivery was recorded — nothing was signed or sent");
});
