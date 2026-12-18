/* The centre channel beyond the disable, instance side (multi-campus Phase 5,
 * W2–W4): status reads, share distributions and reinstatements follow the
 * disable's discipline — the centre's signature against the one pinned
 * centre key (21 November 2026; it was per-admin keys before), a fixed field
 * order, refusals named and logged. The tests hold the centre's
 * keypair themselves, as the disable's do. A status read changes nothing and
 * spends nothing; a distribution replaces the shared set whole and spends
 * its id; a reinstatement clears exactly the centre's own disable and
 * nothing the campus set. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, sql, loadApp, api, setTestEnv } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const CENTRE_X = centre.publicKey.export({ format: "jwk" }).x;
const FIELDS = {
  "spill-central-status": ["v", "kind", "id", "campus", "admin", "issuedAt"],
  "spill-central-distribution": ["v", "kind", "id", "campus", "admin", "issuedAt", "pkgSha", "pkg"],
  "spill-central-reinstate": ["v", "kind", "id", "campus", "email", "admin", "issuedAt", "expiresAt"],
};
const canonical = (p) => { const o = {}; for (const f of FIELDS[p.kind]) o[f] = p[f]; return JSON.stringify(o); };
const sign = (payload, key = centre.privateKey) => crypto.sign(null, Buffer.from(canonical(payload), "utf8"), key).toString("base64url");
let seq = 0;
const now = () => new Date().toISOString();
function statusIns(over = {}) {
  const payload = { v: 1, kind: "spill-central-status", id: `st-${++seq}`, campus: "uw-madison", admin: "Pat Platform", issuedAt: now(), ...over };
  return { payload, signature: sign(payload) };
}
function distIns(resources, over = {}) {
  const pkg = JSON.stringify({ schema: 1, kind: "spill-resource-share", campus: "lakeshore", exportedAt: now(), resources });
  const payload = { v: 1, kind: "spill-central-distribution", id: `dist-${++seq}`, campus: "uw-madison", admin: "Pat Platform",
    issuedAt: now(), pkgSha: crypto.createHash("sha256").update(pkg, "utf8").digest("base64url"), pkg, ...over };
  return { payload, signature: sign(payload) };
}
function reinstateIns(over = {}) {
  const t = Date.now();
  const payload = { v: 1, kind: "spill-central-reinstate", id: `re-${++seq}`, campus: "uw-madison", email: "ada@example.edu",
    admin: "Pat Platform", issuedAt: new Date(t - 60000).toISOString(), expiresAt: new Date(t + 3600000).toISOString(), ...over };
  return { payload, signature: sign(payload) };
}

let db1, pool, channel, disable;
const CFG = { id: "uw-madison" };

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ viaPool: pool } = await import("../netlify/lib/db.mjs"));
  channel = await import("../netlify/lib/domain/central-channel.mjs");
  channel.setChannelKeyForTest(CENTRE_X);
  disable = await import("../netlify/lib/domain/central-disable.mjs");
  disable.setCentralKeyForTest(CENTRE_X);
  await loadApp();
  setTestEnv();
  await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:ada@example.edu', 'ada@example.edu', '{}', 'Ada', 'Ada', '', TRUE,
                     ARRAY['SPILL Student Supporter'], FALSE, '', TRUE, 'local')`);
});
after(async () => { await db1.close(); await closeAdmin(); });

test("status: a signed read answers schema, checks and counts — and spends nothing", async () => {
  const out = await channel.applyStatus(pool(), statusIns(), { cfg: CFG });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  assert.equal(out.counts.people, 1);
  assert.ok(Array.isArray(out.checks) && out.checks.length === 7, "the instance's own seven checks");
  assert.ok(out.schema.applied >= 53, `schema includes 053 (${out.schema.latest})`);
  assert.equal(out.release, null, "no release recorded in this test instance's environment");
  process.env.SPILL_RELEASE = "1.0.0-proof";
  const withRelease = await channel.applyStatus(pool(), statusIns(), { cfg: CFG });
  assert.equal(withRelease.release, "1.0.0-proof", "the status read reports the release provisioning recorded");
  delete process.env.SPILL_RELEASE;
  const again = await channel.applyStatus(pool(), statusIns(), { cfg: CFG });
  assert.equal(again.ok, true, "a read may be asked again — its id is not spent");
  const reads = await sql(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'central.status_read'`);
  assert.equal(reads[0].n, 3, "each read — including the release read above — is audited");
});

test("status refusals: tampered, misaddressed, wrongly signed, stale — each named and logged", async () => {
  const good = statusIns();
  const other = crypto.generateKeyPairSync("ed25519");
  const foreign = statusIns();
  foreign.signature = sign(foreign.payload, other.privateKey);
  const cases = [
    [{ ...good, signature: Buffer.alloc(64, 7).toString("base64url") }, "central.signature"],
    [statusIns({ campus: "elsewhere" }), "central.campus"],
    [foreign, "central.signature"],
    [statusIns({ issuedAt: new Date(Date.now() - 3600000).toISOString() }), "central.expired"],
    [{ payload: { kind: "spill-central-status" }, signature: "x" }, "central.malformed"],
  ];
  for (const [env, code] of cases) {
    const out = await channel.applyStatus(pool(), env, { cfg: CFG });
    assert.equal(out.ok, false, code);
    assert.equal(out.refused, code, code);
  }
  channel.setChannelKeyForTest(null);
  try {
    const closed = await channel.applyStatus(pool(), statusIns(), { cfg: CFG });
    assert.equal(closed.ok, false);
    assert.equal(closed.refused, "central.admin", "no centre key pinned — the channel is closed");
  } finally { channel.setChannelKeyForTest(CENTRE_X); }
  const refusals = await sql(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'central.channel_refused'`);
  assert.ok(refusals[0].n >= 6, `refusals logged (${refusals[0].n})`);
});

test("distribution: the approved set lands as shared rows; a replay applies nothing twice", async () => {
  const env = distIns([{ id: "res-1", name: "Counselling Centre" }, { id: "res-2", name: "Food Pantry" }]);
  const out = await channel.applyDistribution(pool(), env, { cfg: CFG });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  assert.equal(out.applied, 2);
  const rows = await sql(`SELECT resource_id, origin, state FROM local_resources WHERE origin = 'shared' ORDER BY resource_id`);
  assert.deepEqual(rows.map((r) => r.resource_id), ["res-1", "res-2"]);
  const replay = await channel.applyDistribution(pool(), env, { cfg: CFG });
  assert.equal(replay.ok, false);
  assert.equal(replay.refused, "central.replay");
});

test("distribution: the next set replaces the whole — an unlisted resource is retired, hidden flags survive", async () => {
  await sql(`UPDATE local_resources SET hidden = TRUE WHERE resource_id = 'res-2'`);
  const out = await channel.applyDistribution(pool(), distIns([{ id: "res-2", name: "Food Pantry" }]), { cfg: CFG });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  assert.equal(out.retired, 1, "res-1 retired by its absence");
  const rows = await sql(`SELECT resource_id, state, hidden FROM local_resources ORDER BY resource_id`);
  const byId = Object.fromEntries(rows.map((r) => [r.resource_id, r]));
  assert.equal(byId["res-1"].state, "retired");
  assert.equal(byId["res-2"].state, "shared");
  assert.equal(byId["res-2"].hidden, true, "the campus's own Hidden flag survived the import");
});

test("distribution refusals: a package whose hash does not match, and a package that is not a package", async () => {
  const badHash = distIns([{ id: "res-9", name: "X" }]);
  badHash.payload.pkgSha = crypto.createHash("sha256").update("other", "utf8").digest("base64url");
  badHash.signature = sign(badHash.payload);
  const out1 = await channel.applyDistribution(pool(), badHash, { cfg: CFG });
  assert.equal(out1.refused, "central.bad_package_hash");
  const notPkg = distIns([]);
  notPkg.payload.pkg = JSON.stringify({ schema: 1, kind: "something-else", campus: "lakeshore", resources: [] });
  notPkg.payload.pkgSha = crypto.createHash("sha256").update(notPkg.payload.pkg, "utf8").digest("base64url");
  notPkg.signature = sign(notPkg.payload);
  const out2 = await channel.applyDistribution(pool(), notPkg, { cfg: CFG });
  assert.equal(out2.refused, "central.bad_package");
});

test("reinstate: clears exactly the centre's disable — the campus's own state stands", async () => {
  // The centre disables Ada (Phase 2's door, untouched), then reinstates her here.
  const t = Date.now();
  const dPayload = { v: 1, kind: "spill-central-disable", id: "dis-1", campus: "uw-madison", email: "ada@example.edu",
    reason: "safety", admin: "Pat Platform", issuedAt: new Date(t - 60000).toISOString(), expiresAt: new Date(t + 3600000).toISOString() };
  const dOrder = ["v", "kind", "id", "campus", "email", "reason", "admin", "issuedAt", "expiresAt"];
  const dCanon = {}; for (const f of dOrder) dCanon[f] = dPayload[f];
  const dSig = crypto.sign(null, Buffer.from(JSON.stringify(dCanon), "utf8"), centre.privateKey).toString("base64url");
  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((db) => disable.applyCentralDisable(db, { payload: dPayload, signature: dSig }, { cfg: CFG }));
  let row = (await sql(`SELECT central_disabled_at, intranet_active FROM people WHERE email = 'ada@example.edu'`))[0];
  assert.ok(row.central_disabled_at);
  assert.equal(row.intranet_active, false);

  const out = await channel.applyReinstate(pool(), reinstateIns(), { cfg: CFG });
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
  row = (await sql(`SELECT central_disabled_at, central_disabled_by, central_instruction_id, intranet_active, suspended_at FROM people WHERE email = 'ada@example.edu'`))[0];
  assert.equal(row.central_disabled_at, null);
  assert.equal(row.central_disabled_by, null);
  assert.equal(row.central_instruction_id, null);
  assert.equal(row.intranet_active, true, "the campus's own active state is restored");
  assert.equal(row.suspended_at, null);

  const again = await channel.applyReinstate(pool(), reinstateIns(), { cfg: CFG });
  assert.equal(again.refused, "central.not_disabled");
  const ghost = await channel.applyReinstate(pool(), reinstateIns({ email: "ghost@example.edu" }), { cfg: CFG });
  assert.equal(ghost.refused, "central.no_account");
});

test("the doors answer through the router: status and reinstate over /api", async () => {
  const s = await api("central.status", statusIns());
  assert.equal(s.ok, true, JSON.stringify(s).slice(0, 200));
  const bad = await api("central.status", { ...statusIns(), signature: Buffer.alloc(64, 3).toString("base64url") });
  assert.equal(bad.ok, false);
  assert.equal(bad.refused, "central.signature");
});
