/* Standalone identity (multi-campus Phase 2, W2): a campus with no Connect signs its own
 * people in — by OIDC against a fake campus IdP (ops/fake-oidc.mjs) and by local accounts
 * through the real router. The roster is the campus's own (people rows, account_kind
 * 'local'); nobody is onboarded by signing in. Password rules are NIST SP 800-63B-4's for
 * a password used alone, and the sign-in door gives one answer for every failure, as the
 * master door does. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, sql, api, loadApp } from "./helpers.mjs";
import { startFakeOidc } from "../ops/fake-oidc.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

const ORIGIN = "http://localhost:8888";
const GOOD = "a long and memorable passphrase";
const CLIENT_PW = ["test", "client", "pw"].join("-");

let db1, fake, identity, accounts, tx;

const USERS = [
  { sub: "g-ada", email: "ada@example.edu", name: "Ada Example", hd: "example.edu" },
  { sub: "g-wrong-domain", email: "ada2@example.edu", name: "Ada Two", hd: "other.edu" },
  { sub: "g-unverified", email: "una@example.edu", name: "Una Example", hd: "example.edu", emailVerified: false },
  { sub: "g-stranger", email: "stranger@example.edu", name: "Stranger", hd: "example.edu" },
  { sub: "g-inactive", email: "inactive@example.edu", name: "Ina Example", hd: "example.edu" },
];

async function addPerson({ email, name = "Ada Example", roles = ["SPILL Student Supporter"], active = true, suspended = false }) {
  const rows = await sql(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, connect_active, account_kind, suspended_at)
     VALUES (NULL, $1, '{}', $2, $2, '', $3, $4, FALSE, '', $3, 'local', ${suspended ? "NOW()" : "NULL"}) RETURNING id`,
    [email, name, active, roles]);
  return rows[0].id;
}

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  process.env[["SPILL_OIDC", "CLIENT", "SECRET"].join("_")] = CLIENT_PW;
  const cfg = await import("../netlify/lib/config.mjs");
  cfg.resetConfig();
  fake = await startFakeOidc({ users: USERS, clientId: "spill-test" });
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ oidc: { provider: "google", clientId: "spill-test", issuer: fake.url }, localAccounts: true, domains: ["example.edu"] });
  identity = await import("../netlify/lib/providers/identity.mjs");
  accounts = await import("../netlify/lib/providers/standalone-accounts.mjs");
  ({ tx } = await import("../netlify/lib/db.mjs"));
  await loadApp();
});
after(async () => { if (fake) await fake.close(); await db1.close(); await closeAdmin(); });

async function oidcSignin(email, { nonce = "nonce-1" } = {}) {
  const { verifier, challenge } = identity.pkcePair();
  const target = await identity.ssoRedirectUrl({ state: "state-1", challenge, nonce, origin: ORIGIN, provider: "oidc" });
  const u = new URL(target);
  u.searchParams.set("login_hint", email);
  const res = await fetch(u, { redirect: "manual" });
  assert.equal(res.status, 302);
  const code = new URL(res.headers.get("location")).searchParams.get("code");
  assert.ok(code);
  return tx((db) => identity.exchangeCode(db, { code, verifier, nonce, origin: ORIGIN }));
}

test("OIDC: the redirect goes to the campus IdP with PKCE, state and nonce", async () => {
  const { challenge } = identity.pkcePair();
  const target = new URL(await identity.ssoRedirectUrl({ state: "s-1", challenge, nonce: "n-1", origin: ORIGIN, provider: "oidc" }));
  assert.equal(target.origin, new URL(fake.url).origin);
  assert.equal(target.searchParams.get("response_type"), "code");
  assert.equal(target.searchParams.get("code_challenge"), challenge);
  assert.equal(target.searchParams.get("code_challenge_method"), "S256");
  assert.equal(target.searchParams.get("client_id"), "spill-test");
  assert.equal(target.searchParams.get("redirect_uri"), `${ORIGIN}/api/auth/callback`);
});

test("OIDC: a roster person signs in, and their IdP subject is linked for next time", async () => {
  const id = await addPerson({ email: "ada@example.edu" });
  const a = await oidcSignin("ada@example.edu");
  assert.equal(a.email, "ada@example.edu");
  assert.equal(a.method, "google");
  assert.deepEqual(a.spillRoles, ["SPILL Student Supporter"]);
  assert.equal(a.sub, "local:ada@example.edu");
  const links = await sql(`SELECT * FROM standalone_identities WHERE person_id = $1`, [id]);
  assert.equal(links.length, 1);
  assert.equal(links[0].provider, "google");
  assert.equal(links[0].subject, "g-ada");
  const again = await oidcSignin("ada@example.edu");
  assert.equal(again.email, "ada@example.edu");
});

test("OIDC: forged, mis-scoped and mis-bound tokens are refused", async () => {
  const ada = USERS[0];
  const forge = async (idToken, nonce = "n-forge") => {
    const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
    standalone.setOidcFetch(async (url, opts) => {
      if (String(url).endsWith("/token")) return { ok: true, json: async () => ({ id_token: idToken }) };
      return fetch(url, opts);
    });
    try {
      await tx((db) => identity.exchangeCode(db, { code: "x", verifier: "y", nonce, origin: ORIGIN }));
      return null;
    } catch (e) { return e.code; }
    finally { standalone.setOidcFetch(null); }
  };
  // A token for a different audience.
  assert.equal(await forge(fake.tokenFor(ada, { nonce: "n-forge", aud: "someone-else" })), "auth.idp_token");
  // A token bound to another sign-in (nonce mismatch).
  assert.equal(await forge(fake.tokenFor(ada, { nonce: "another" })), "auth.idp_token");
  // An expired token.
  assert.equal(await forge(fake.tokenFor(ada, { nonce: "n-forge", exp: 1 })), "auth.idp_token");
  // A token from the wrong hosted domain, though its address is a campus one.
  assert.equal(await forge(fake.tokenFor(USERS[1], { nonce: "n-forge" })), "auth.not_member");
  // An unverified address.
  assert.equal(await forge(fake.tokenFor(USERS[2], { nonce: "n-forge" })), "auth.not_member");
  // A signature from a key the IdP never published.
  const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const head = Buffer.from(JSON.stringify({ alg: "RS256", kid: "fake-oidc-1", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(fake.claimsFor(ada, { nonce: "n-forge" }))).toString("base64url");
  const sig = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${body}`), other.privateKey).toString("base64url");
  assert.equal(await forge(`${head}.${body}.${sig}`), "auth.idp_token");
  // An unsigned (alg=none) token.
  const noneHead = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  assert.equal(await forge(`${noneHead}.${body}.`), "auth.idp_token");
});

test("OIDC: a stranger and an inactive roster person are refused", async () => {
  await assert.rejects(() => oidcSignin("stranger@example.edu"), (e) => e.code === "auth.not_member");
  await addPerson({ email: "inactive@example.edu", active: false });
  await assert.rejects(() => oidcSignin("inactive@example.edu"), (e) => e.code === "auth.inactive");
});

test("password rules: length, common values and the person's own words", () => {
  assert.equal(accounts.passwordProblem("short"), "short");
  assert.equal(accounts.passwordProblem("password123456789"), null); // long enough and not on the list as a whole
  assert.equal(accounts.passwordProblem("aaaaaaaaaaaaaaaaa"), "common");
  assert.equal(accounts.passwordProblem("my ada passphrase!", { email: "ada@example.edu" }), "personal");
  assert.equal(accounts.passwordProblem(GOOD, { email: "ada@example.edu" }), null);
  assert.equal(accounts.passwordProblem("x".repeat(300)), "long");
});

test("local accounts: set-password link, sign-in, and one answer for every failure", async () => {
  const id = await addPerson({ email: "grace@example.edu", name: "Grace Example" });
  const token = await tx((db) => accounts.issueSetPasswordToken(db, { personId: id, issuedBy: null }));
  // A weak password refuses and the link survives.
  const weak = await api("auth.local.set", { token, password: "too short" });
  assert.equal(weak.code, "auth.password_weak");
  // A good one sets it and signs her in.
  const set = await api("auth.local.set", { token, password: GOOD });
  assert.equal(set.ok, true, JSON.stringify(set));
  const cookie = (set.setCookies[0] || "").split(";")[0];
  assert.ok(cookie.startsWith("__Host-spill_staff="), cookie);
  const me = await api("me", {}, { cookie });
  assert.equal(me.ok, true, JSON.stringify(me));
  // The link is spent.
  const reuse = await api("auth.local.set", { token, password: GOOD });
  assert.equal(reuse.code, "auth.set_token");
  // Wrong password and unknown account get the same answer as each other.
  const wrong = await api("auth.local", { email: "grace@example.edu", password: "not the password at all" });
  assert.equal(wrong.code, "auth.local_failed");
  const unknown = await api("auth.local", { email: "nobody@example.edu", password: "not the password at all" });
  assert.equal(unknown.code, "auth.local_failed");
  // The right password signs in.
  const inOk = await api("auth.local", { email: "grace@example.edu", password: GOOD });
  assert.equal(inOk.ok, true, JSON.stringify(inOk));
});

test("local accounts: after two failures the CAPTCHA gate engages", async () => {
  const id = await addPerson({ email: "henry@example.edu", name: "Henry Example" });
  const token = await tx((db) => accounts.issueSetPasswordToken(db, { personId: id, issuedBy: null }));
  const set = await api("auth.local.set", { token, password: GOOD });
  assert.equal(set.ok, true, JSON.stringify(set));
  const f1 = await api("auth.local", { email: "henry@example.edu", password: "wrong wrong wrong 1" });
  assert.equal(f1.code, "auth.local_failed");
  assert.ok(!f1.captchaRequired);
  const f2 = await api("auth.local", { email: "henry@example.edu", password: "wrong wrong wrong 2" });
  assert.equal(f2.code, "auth.local_failed");
  // The third attempt — even with the right password — must pass the check first.
  const f3 = await api("auth.local", { email: "henry@example.edu", password: GOOD });
  assert.equal(f3.code, "auth.local_failed");
  assert.equal(f3.captchaRequired, true);
});

test("local accounts: suspended and inactive people get the same one answer", async () => {
  const sId = await addPerson({ email: "sue@example.edu", name: "Sue Example", suspended: true });
  const sTok = await tx((db) => accounts.issueSetPasswordToken(db, { personId: sId, issuedBy: null }));
  const sSet = await api("auth.local.set", { token: sTok, password: GOOD });
  // Setting a password works, but the finish refuses a suspended person specifically there;
  // the sign-in door itself never distinguishes.
  assert.equal(sSet.code, "auth.suspended", JSON.stringify(sSet));
  const sIn = await api("auth.local", { email: "sue@example.edu", password: GOOD });
  assert.equal(sIn.code, "auth.local_failed");
  const iId = await addPerson({ email: "ivan@example.edu", name: "Ivan Example", active: false });
  const iTok = await tx((db) => accounts.issueSetPasswordToken(db, { personId: iId, issuedBy: null }));
  const iSet = await api("auth.local.set", { token: iTok, password: GOOD });
  assert.equal(iSet.code, "auth.inactive", JSON.stringify(iSet));
  const iIn = await api("auth.local", { email: "ivan@example.edu", password: GOOD });
  assert.equal(iIn.code, "auth.local_failed");
});
