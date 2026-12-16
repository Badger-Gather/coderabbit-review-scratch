/* Console W1 (multi-campus Phase 5): named admins, sessions, lockout,
 * revocation, and the audit every act lands in. Runs against a throwaway
 * PGlite console database; keys and passwords are generated per run, never
 * embedded. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { openCentreDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildCentreApp } from "../lib/server-app.mjs";
import { TestAuthenticator, HOST_HEADERS, enrol, verified } from "./authenticator.mjs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "console-w1-"));
const db = await openCentreDb({ CENTRE_DB_DIR: path.join(home, "db") });
const app = buildCentreApp(db);

await createAdmin(db, { name: "Pat Platform", email: "pat@example.org", passwordHash: hashPassword("pat-starting-password-1") });
await createAdmin(db, { name: "Sam Second", email: "sam@example.org", passwordHash: hashPassword("sam-starting-password-1") });

async function call(body, cookie = "") {
  const out = await app.handle({ method: "POST", path: "/api", headers: { ...HOST_HEADERS, ...(cookie ? { cookie } : {}) }, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
const pat = new TestAuthenticator();
const cookieOf = (r) => r.setCookie.split(";")[0];

test("an unknown address and a wrong password answer the same words", async () => {
  const a = await call({ action: "centre.signin", email: "nobody@example.org", password: "whatever-123456" });
  const b = await call({ action: "centre.signin", email: "pat@example.org", password: "not-the-password-1" });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.json.code, "centre.auth_failed");
  assert.equal(a.json.error, b.json.error);
});

test("the starting password signs in but opens nothing until it is changed", async () => {
  const r = await call({ action: "centre.signin", email: "pat@example.org", password: "pat-starting-password-1" });
  assert.equal(r.status, 200);
  assert.equal(r.json.admin.mustChange, true);
  assert.equal("signingPublicKey" in r.json.admin, false, "no admin carries a signing key any more (21 November 2026)");
  const cookie = cookieOf(r);
  const blocked = await call({ action: "centre.audit.list" }, cookie);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, "centre.password_change_required");
  const weak = await call({ action: "centre.password", current: "pat-starting-password-1", next: "short" }, cookie);
  assert.equal(weak.status, 400);
  assert.equal(weak.json.code, "centre.password_weak");
  const changed = await call({ action: "centre.password", current: "pat-starting-password-1", next: "pat's own long password 42" }, cookie);
  assert.equal(changed.status, 200);
  const dead = await call({ action: "centre.me" }, cookie);
  assert.equal(dead.status, 401, "the password change ended every session, this one included");
  const again = await call({ action: "centre.signin", email: "pat@example.org", password: "pat's own long password 42" });
  assert.equal(again.status, 200);
  assert.equal(again.json.admin.mustChange, false);
  globalThis.__patCookie = cookieOf(again);
});

test("the audit records the sign-ins, the failure and the password change, under names", async () => {
  const r = await call({ action: "centre.audit.list", limit: 50 }, globalThis.__patCookie);
  assert.equal(r.status, 200);
  const actions = r.json.entries.map((e) => e.action);
  for (const a of ["centre.admin_created", "centre.signin", "centre.signin_failed", "centre.password_changed"]) {
    assert.ok(actions.includes(a), `audit holds ${a}`);
  }
  const created = r.json.entries.filter((e) => e.action === "centre.admin_created");
  assert.deepEqual(created.map((e) => e.target).sort(), ["pat@example.org", "sam@example.org"], "both operator creations are on the record");
  assert.ok(r.json.entries.every((e) => typeof e.admin_name === "string" && e.admin_name.length > 0), "every entry is under a name");
});

test("five failed sign-ins lock the account until the window passes", async () => {
  for (let i = 0; i < 5; i++) await call({ action: "centre.signin", email: "sam@example.org", password: "wrong-again-12345" });
  const locked = await call({ action: "centre.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(locked.status, 429);
  assert.equal(locked.json.code, "centre.locked");
});

test("revoking an admin ends their sessions at once and is itself audited", async () => {
  const samSignin = await call({ action: "centre.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(samSignin.status, 429, "sam is still inside the lockout window from the previous test");
  // Clear the lockout by rewinding the attempts, as the window passing would.
  await db.query(`UPDATE centre_signin_attempts SET at = NOW() - INTERVAL '20 minutes' WHERE email = 'sam@example.org'`);
  const in2 = await call({ action: "centre.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(in2.status, 200);
  const samCookie = cookieOf(in2);
  /* Revoking an admin is a verified act (fix round): Pat enrols a passkey
   * and the revocations below run the step-up ceremony. */
  await enrol(call, globalThis.__patCookie, pat);
  const admins = await call({ action: "centre.admins.list" }, globalThis.__patCookie);
  const samRow = admins.json.admins.find((a) => a.email === "sam@example.org");
  const unverified = await call({ action: "centre.admins.revoke", adminId: samRow.id }, globalThis.__patCookie);
  assert.equal(unverified.json.code, "centre.verification_required", "a revoke without step-up is refused");
  const revoked = await verified(call, globalThis.__patCookie, pat, "centre.admins.revoke", { adminId: samRow.id });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.json.admin.status, "revoked");
  const me = await call({ action: "centre.me" }, samCookie);
  assert.equal(me.status, 401, "the revoked admin's session is dead");
  const back = await call({ action: "centre.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(back.status, 401, "a revoked admin cannot sign in");
  const audit = await call({ action: "centre.audit.list", limit: 10 }, globalThis.__patCookie);
  assert.ok(audit.json.entries.some((e) => e.action === "centre.admin_revoked" && e.admin_name === "Pat Platform"));
});

test("an admin cannot revoke themselves, and the public page set is only the console's own", async () => {
  const admins = await call({ action: "centre.admins.list" }, globalThis.__patCookie);
  const patRow = admins.json.admins.find((a) => a.email === "pat@example.org");
  const self = await verified(call, globalThis.__patCookie, pat, "centre.admins.revoke", { adminId: patRow.id });
  assert.equal(self.status, 400);
  assert.equal(self.json.code, "centre.revoke_self");
  const page = await app.handle({ method: "GET", path: "/", headers: {}, bodyText: "" });
  assert.equal(page.status, 200);
  assert.match(page.bodyText, /Centre Console/);
  const stray = await app.handle({ method: "GET", path: "/cases", headers: {}, bodyText: "" });
  assert.equal(stray.status, 404, "there is no campus-facing or case surface on the console");
});

test.after(async () => { await db.close(); fs.rmSync(home, { recursive: true, force: true }); });
