/* The central disable, instance side (multi-campus Phase 2, W7). A signed
 * instruction from the centre disables one account at once, for safety or
 * abuse only. The tests hold the centre's keypair themselves (the harness
 * standing in for the centre): a good instruction applies and ends access on
 * every path; anything unsigned, tampered, misaddressed, expired, replayed,
 * or on another ground is refused and logged; and the campus cannot lift
 * what the centre imposed. Since 21 November 2026 the instance pins the
 * CENTRE's one key: the payload still names the authorising admin — the
 * console signs only inside a request that passed that admin's passkey
 * step-up (proven in the console's own suite) — and the instance records
 * the name without gating on it. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, sql, loadApp, api, setTestEnv } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

const centre = crypto.generateKeyPairSync("ed25519");
const CENTRE_X = centre.publicKey.export({ format: "jwk" }).x;
const FIELDS = ["v", "kind", "id", "campus", "email", "reason", "admin", "issuedAt", "expiresAt"];
const canonical = (p) => { const o = {}; for (const f of FIELDS) o[f] = p[f]; return JSON.stringify(o); };
let seq = 0;
function instruction(over = {}) {
  const now = Date.now();
  const payload = {
    v: 1, kind: "spill-central-disable", id: `ins-${++seq}`, campus: "uw-madison", email: "ada@example.edu",
    reason: "safety", admin: "Pat Platform",
    issuedAt: new Date(now - 60000).toISOString(), expiresAt: new Date(now + 3600000).toISOString(), ...over,
  };
  const signature = crypto.sign(null, Buffer.from(canonical(payload), "utf8"), centre.privateKey).toString("base64url");
  return { payload, signature };
}

let db1, tx, central, accounts, suspension, rosterAdmin;
const adaId = async () => (await sql(`SELECT id FROM people WHERE email = 'ada@example.edu'`))[0].id;
const CFG = { id: "uw-madison" };

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ tx } = await import("../netlify/lib/db.mjs"));
  central = await import("../netlify/lib/domain/central-disable.mjs");
  central.setCentralKeyForTest(CENTRE_X);
  accounts = await import("../netlify/lib/providers/standalone-accounts.mjs");
  suspension = await import("../netlify/lib/domain/suspension.mjs");
  rosterAdmin = await import("../netlify/lib/domain/roster-admin.mjs");
  await loadApp();
  setTestEnv();
  await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:ada@example.edu', 'ada@example.edu', '{}', 'Ada', 'Ada', '', TRUE,
                     ARRAY['SPILL Student Supporter'], FALSE, '', TRUE, 'local')`);
  const id = await adaId();
  const token = await tx((db) => accounts.issueSetPasswordToken(db, { personId: id }));
  await tx((db) => accounts.setPasswordWithToken(db, { token, password: "lantern-giraffe-window-42-plum" }));
});
after(async () => { await db1.close(); await closeAdmin(); });

test("a signed safety instruction disables at once: access ends, sign-in refuses, the campus sees it", async () => {
  const before = await api("auth.local", { email: "ada@example.edu", password: "lantern-giraffe-window-42-plum" });
  assert.equal(before.ok, true, JSON.stringify(before).slice(0, 200));
  const out = await tx((db) => central.applyCentralDisable(db, instruction(), { cfg: CFG }));
  assert.equal(out.disabled, true);
  const row = (await sql(`SELECT central_disabled_reason, central_disabled_by, intranet_active FROM people WHERE email = 'ada@example.edu'`))[0];
  assert.equal(row.central_disabled_reason, "safety");
  assert.equal(row.central_disabled_by, "Pat Platform");
  assert.equal(row.intranet_active, false);
  const sessions = await sql(`SELECT count(*)::int AS n FROM staff_sessions WHERE person_id = $1 AND revoked_at IS NULL`, [await adaId()]);
  assert.equal(sessions[0].n, 0, "every live session ended");
  const after = await api("auth.local", { email: "ada@example.edu", password: "lantern-giraffe-window-42-plum" });
  assert.equal(after.ok, false, "sign-in refused at once");
  const seen = await tx(async (db) => central.centralDisableOf(db, await adaId()));
  assert.equal(seen.by, "Pat Platform");
  const audits = await sql(`SELECT action FROM audit_log WHERE action = 'central.disabled'`);
  assert.ok(audits.length >= 1);
});

test("the campus cannot lift it: restore and reactivation both refuse", async () => {
  const id = await adaId();
  const actor = { personId: id };
  await sql(`UPDATE people SET suspended_at = NOW() WHERE id = $1`, [id]);
  await assert.rejects(() => tx((db) => suspension.restore(db, actor, id)), (e) => e.code === "central.holds");
  await sql(`UPDATE people SET connect_active = FALSE WHERE id = $1`, [id]);
  await assert.rejects(() => tx((db) => rosterAdmin.setActive(db, actor, id, true)), (e) => e.code === "central.holds");
});

test("a centre-signed order naming another admin applies and records that name", async () => {
  await tx((db) => central.applyCentralDisable(db, instruction({ admin: "Sam Second" }), { cfg: CFG }));
  const row = await sql(`SELECT central_disabled_by FROM people WHERE email = 'ada@example.edu'`);
  assert.equal(row[0].central_disabled_by, "Sam Second", "the record names who authorised it — the name is recorded, not gated");
});

test("no centre key pinned: the channel is closed and refuses as it always has", async () => {
  central.setCentralKeyForTest(null);
  try {
    await assert.rejects(() => tx((db) => central.applyCentralDisable(db, instruction(), { cfg: CFG })),
      (e) => e.code === "central.admin");
  } finally { central.setCentralKeyForTest(CENTRE_X); }
});

test("refusals: tampered, misaddressed, expired, wrong ground, foreign-signed, replay — each logged", async () => {
  const good = instruction({ id: "ins-replay" });
  const other = crypto.generateKeyPairSync("ed25519");
  const foreign = instruction();
  foreign.signature = crypto.sign(null, Buffer.from(canonical(foreign.payload), "utf8"), other.privateKey).toString("base64url");
  const cases = [
    [{ ...good, signature: Buffer.alloc(64, 9).toString("base64url") }, "central.signature"],
    [instruction({ campus: "elsewhere" }), "central.campus"],
    [instruction({ expiresAt: new Date(Date.now() - 1000).toISOString(), issuedAt: new Date(Date.now() - 7200000).toISOString() }), "central.expired"],
    [instruction({ reason: "performance" }), "central.reason"],
    [foreign, "central.signature"],
    [{ payload: { kind: "spill-central-disable" }, signature: "x" }, "central.malformed"],
    [instruction({ email: "ghost@example.edu" }), "central.no_account"],
  ];
  for (const [env, code] of cases) {
    await assert.rejects(() => tx((db) => central.applyCentralDisable(db, env, { cfg: CFG })),
      (e) => e.code === code, code);
  }
  // The good instruction applies once (ada is already disabled; a fresh id still records), then never again.
  await tx((db) => central.applyCentralDisable(db, good, { cfg: CFG }));
  await assert.rejects(() => tx((db) => central.applyCentralDisable(db, good, { cfg: CFG })),
    (e) => e.code === "central.replay");
  const refusals = await sql(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'central.disable_refused'`);
  assert.ok(refusals[0].n >= 8, `refusals logged (${refusals[0].n})`);
});

test("the delivery door answers through the router, and the sweep re-ends access", async () => {
  const env = instruction({ id: "ins-door" });
  const res = await api("central.disable", env);
  assert.equal(res.ok, true, JSON.stringify(res).slice(0, 200));
  // A session created after the fact (a path that missed the flag) does not survive the sweep.
  const id = await adaId();
  await sql(`INSERT INTO staff_sessions (person_id, token_hash, expires_at) VALUES ($1, 'sweep-hash', NOW() + interval '1 day')`, [id]);
  const swept = await tx((db) => central.sweepCentralDisables(db));
  assert.equal(swept.held, 1);
  const left = await sql(`SELECT count(*)::int AS n FROM staff_sessions WHERE person_id = $1 AND revoked_at IS NULL`, [id]);
  assert.equal(left[0].n, 0);
});
