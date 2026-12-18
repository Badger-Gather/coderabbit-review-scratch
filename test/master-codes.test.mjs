/* Master admin one-time codes (netlify/lib/master-codes.mjs, migration 079): the route that
 * replaced the starting password and the bootstrap secret (the owner's ruling, 28 November
 * 2026). First-run activation on a scratch database, both recovery routes end to end, and
 * proof that the retired credentials do nothing. Fictional accounts and data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, cookieValue, sessionFor } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.codes.master@example.org";
const PASSWORD = "fictional-first-password-1";

const clearRates = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
const signIn = async (password) => { await clearRates(); return api("auth.master", { user: ACCOUNT, password }); };

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

test("activation: an operator's code creates the account with a password of the holder's choosing, and signs them in", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { mintMasterCode } = await import("../netlify/lib/master-codes.mjs");
  // Before activation the password door refuses — no row exists to sign in to.
  assert.equal((await signIn(PASSWORD)).code, "auth.master_failed");
  const code = await tx((t) => mintMasterCode(t, { account: ACCOUNT, purpose: "activation", issuedBy: "operator", ttlHours: 24 * 7 }));
  // A wrong code is refused the same way, and does not spend the real one.
  await clearRates();
  assert.equal((await api("auth.master.activate", { user: ACCOUNT, code: "AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GG", password: PASSWORD })).code, "auth.master_failed");
  // A weak new password is refused before the code is looked at, so it never spends the code.
  assert.equal((await api("auth.master.activate", { user: ACCOUNT, code, password: "short" })).code, "master.password_short");
  const r = await api("auth.master.activate", { user: ACCOUNT, code, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  const ck = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("me", {}, { cookie: ck })).master, true, "activation opens the first session");
  const row = (await sql(`SELECT password_hash FROM master_accounts WHERE account = $1`, [ACCOUNT]))[0];
  assert.ok(row.password_hash.startsWith("scrypt$") && !row.password_hash.includes(PASSWORD), "only a hash is stored");
  // The code is spent, and activation is refused once a row exists.
  await clearRates();
  assert.equal((await api("auth.master.activate", { user: ACCOUNT, code, password: "fictional-other-2" })).code, "auth.master_failed");
  assert.equal((await signIn(PASSWORD)).ok, true, "the chosen password signs in");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'auth.master_activated'`))[0].n, 1, "the activation is in the audit log");
});

test("activation: an expired code is refused, and a fresh code replaces an unspent one", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { mintMasterCode } = await import("../netlify/lib/master-codes.mjs");
  const OTHER = "fictional.codes.second@example.org";
  process.env.SPILL_MASTER_ADMINS = `${ACCOUNT}, ${OTHER}`;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  try {
    const stale = await tx((t) => mintMasterCode(t, { account: OTHER, purpose: "activation", issuedBy: "operator", ttlHours: 1 }));
    await sql(`UPDATE master_codes SET expires_at = NOW() - INTERVAL '1 minute' WHERE account = $1`, [OTHER]);
    await clearRates();
    assert.equal((await api("auth.master.activate", { user: OTHER, code: stale, password: PASSWORD })).code, "auth.master_failed", "expired");
    const first = await tx((t) => mintMasterCode(t, { account: OTHER, purpose: "activation", issuedBy: "operator", ttlHours: 24 }));
    const second = await tx((t) => mintMasterCode(t, { account: OTHER, purpose: "activation", issuedBy: "operator", ttlHours: 24 }));
    await clearRates();
    assert.equal((await api("auth.master.activate", { user: OTHER, code: first, password: PASSWORD })).code, "auth.master_failed", "replaced by the newer code");
    assert.equal((await api("auth.master.activate", { user: OTHER, code: second, password: PASSWORD })).ok, true);
  } finally {
    process.env.SPILL_MASTER_ADMINS = ACCOUNT;
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("recovery: an operator's code sets a new password, ends every session, and signs nobody in", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { mintMasterCode } = await import("../netlify/lib/master-codes.mjs");
  const live = await signIn(PASSWORD);
  const ck = cookieValue(live.setCookies, "__Host-spill_staff");
  assert.equal((await api("me", {}, { cookie: ck })).ok, true);
  const code = await tx((t) => mintMasterCode(t, { account: ACCOUNT, purpose: "recovery", issuedBy: "operator", ttlHours: 24 }));
  const r = await api("auth.master.recover", { user: ACCOUNT, code, password: "fictional-recovered-2" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(cookieValue(r.setCookies, "__Host-spill_staff"), "", "recovery opens no session");
  assert.equal((await api("me", {}, { cookie: ck })).code, "auth.expired", "the live session ended");
  assert.equal((await signIn(PASSWORD)).code, "auth.master_failed", "the old password is gone");
  assert.equal((await signIn("fictional-recovered-2")).ok, true, "the new password signs in");
  await clearRates();
  assert.equal((await api("auth.master.recover", { user: ACCOUNT, code, password: "fictional-recovered-3" })).code, "auth.master_failed", "the spent code is dead");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'auth.master_recovered'`))[0].n, 1, "the recovery is in the audit log");
});

test("recovery: saved codes are made while signed in, shown once, spent once; a new set replaces the old", async () => {
  const live = await signIn("fictional-recovered-2");
  const ck = cookieValue(live.setCookies, "__Host-spill_staff");
  assert.equal((await api("auth.master.recoverycodes", {}, { cookie: ck })).saved, 0);
  const gen = await api("auth.master.recoverycodes.generate", {}, { cookie: ck });
  assert.equal(gen.codes.length, 8);
  assert.equal((await api("auth.master.recoverycodes", {}, { cookie: ck })).saved, 8);
  const stored = await sql(`SELECT code_hash FROM master_codes WHERE account = $1 AND purpose = 'saved' AND used_at IS NULL`, [ACCOUNT]);
  assert.equal(stored.length, 8);
  assert.equal(stored.some((x) => gen.codes.includes(x.code_hash)), false, "no code is kept in clear");
  // A signed-in member who is not a master admin cannot use these actions.
  const staff = await sessionFor("casey.kim@example.org");
  assert.equal((await api("auth.master.recoverycodes.generate", {}, { cookie: staff })).code, "perm.denied");
  // One saved code recovers the account; the session that made the set ends with it.
  const r = await api("auth.master.recover", { user: ACCOUNT, code: gen.codes[0], password: "fictional-saved-3" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await api("me", {}, { cookie: ck })).code, "auth.expired");
  assert.equal((await signIn("fictional-saved-3")).ok, true);
  await clearRates();
  assert.equal((await api("auth.master.recover", { user: ACCOUNT, code: gen.codes[0], password: "fictional-saved-4" })).code, "auth.master_failed", "the spent code is dead");
  // A new set replaces the old one whole.
  const live2 = await signIn("fictional-saved-3");
  const ck2 = cookieValue(live2.setCookies, "__Host-spill_staff");
  const gen2 = await api("auth.master.recoverycodes.generate", {}, { cookie: ck2 });
  assert.equal(gen2.codes.length, 8);
  await clearRates();
  assert.equal((await api("auth.master.recover", { user: ACCOUNT, code: gen.codes[1], password: "fictional-saved-5" })).code, "auth.master_failed", "the old set no longer works");
  assert.equal((await api("auth.master.recover", { user: ACCOUNT, code: gen2.codes[0], password: "fictional-saved-5" })).ok, true);
});

test("the retired credentials do nothing: the old environment variables are ignored, and roles.bootstrap is gone", async () => {
  process.env.SPILL_MASTER_PASSWORD = "fictional-retired-start";
  process.env.SPILL_BOOTSTRAP_SECRET = "b".repeat(40);
  (await import("../netlify/lib/config.mjs")).resetConfig();
  try {
    assert.equal((await signIn("fictional-retired-start")).code, "auth.master_failed", "a starting password set in the environment opens nothing");
    const live = await signIn("fictional-saved-5");
    assert.equal(live.ok, true, "the account's own password still works");
    const ck = cookieValue(live.setCookies, "__Host-spill_staff");
    assert.equal((await api("roles.bootstrap", { role: "associate_director", secret: "b".repeat(40) }, { cookie: ck })).code, "not_found");
  } finally {
    delete process.env.SPILL_MASTER_PASSWORD;
    delete process.env.SPILL_BOOTSTRAP_SECRET;
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});
