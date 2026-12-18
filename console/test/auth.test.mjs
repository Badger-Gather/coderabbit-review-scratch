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
import { openConsoleDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildConsoleApp } from "../lib/server-app.mjs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "console-w1-"));
const db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(home, "db") });
const app = buildConsoleApp(db);

await createAdmin(db, { name: "Pat Platform", email: "pat@example.org", passwordHash: hashPassword("pat-starting-password-1") });
await createAdmin(db, { name: "Sam Second", email: "sam@example.org", passwordHash: hashPassword("sam-starting-password-1") });

async function call(body, cookie = "") {
  const out = await app.handle({ method: "POST", path: "/api", headers: cookie ? { cookie } : {}, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
const cookieOf = (r) => r.setCookie.split(";")[0];

test("an unknown address and a wrong password answer the same words", async () => {
  const a = await call({ action: "console.signin", email: "nobody@example.org", password: "whatever-123456" });
  const b = await call({ action: "console.signin", email: "pat@example.org", password: "not-the-password-1" });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.json.code, "console.auth_failed");
  assert.equal(a.json.error, b.json.error);
});

test("the starting password signs in but opens nothing until it is changed", async () => {
  const r = await call({ action: "console.signin", email: "pat@example.org", password: "pat-starting-password-1" });
  assert.equal(r.status, 200);
  assert.equal(r.json.admin.mustChange, true);
  assert.equal("signingPublicKey" in r.json.admin, false, "no admin carries a signing key any more (21 November 2026)");
  const cookie = cookieOf(r);
  const blocked = await call({ action: "console.audit.list" }, cookie);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, "console.password_change_required");
  const weak = await call({ action: "console.password", current: "pat-starting-password-1", next: "short" }, cookie);
  assert.equal(weak.status, 400);
  assert.equal(weak.json.code, "console.password_weak");
  const changed = await call({ action: "console.password", current: "pat-starting-password-1", next: "pat's own long password 42" }, cookie);
  assert.equal(changed.status, 200);
  const dead = await call({ action: "console.me" }, cookie);
  assert.equal(dead.status, 401, "the password change ended every session, this one included");
  const again = await call({ action: "console.signin", email: "pat@example.org", password: "pat's own long password 42" });
  assert.equal(again.status, 200);
  assert.equal(again.json.admin.mustChange, false);
  globalThis.__patCookie = cookieOf(again);
});

test("the audit records the sign-ins, the failure and the password change, under names", async () => {
  const r = await call({ action: "console.audit.list", limit: 50 }, globalThis.__patCookie);
  assert.equal(r.status, 200);
  const actions = r.json.entries.map((e) => e.action);
  for (const a of ["console.admin_created", "console.signin", "console.signin_failed", "console.password_changed"]) {
    assert.ok(actions.includes(a), `audit holds ${a}`);
  }
  const created = r.json.entries.filter((e) => e.action === "console.admin_created");
  assert.deepEqual(created.map((e) => e.target).sort(), ["pat@example.org", "sam@example.org"], "both operator creations are on the record");
  assert.ok(r.json.entries.every((e) => typeof e.admin_name === "string" && e.admin_name.length > 0), "every entry is under a name");
});

test("five failed sign-ins lock the account until the window passes", async () => {
  for (let i = 0; i < 5; i++) await call({ action: "console.signin", email: "sam@example.org", password: "wrong-again-12345" });
  const locked = await call({ action: "console.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(locked.status, 429);
  assert.equal(locked.json.code, "console.locked");
});

test("revoking an admin ends their sessions at once and is itself audited", async () => {
  const samSignin = await call({ action: "console.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(samSignin.status, 429, "sam is still inside the lockout window from the previous test");
  // Clear the lockout by rewinding the attempts, as the window passing would.
  await db.query(`UPDATE console_signin_attempts SET at = NOW() - INTERVAL '20 minutes' WHERE email = 'sam@example.org'`);
  const in2 = await call({ action: "console.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(in2.status, 200);
  const samCookie = cookieOf(in2);
  const admins = await call({ action: "console.admins.list" }, globalThis.__patCookie);
  const samRow = admins.json.admins.find((a) => a.email === "sam@example.org");
  const revoked = await call({ action: "console.admins.revoke", adminId: samRow.id }, globalThis.__patCookie);
  assert.equal(revoked.status, 200);
  assert.equal(revoked.json.admin.status, "revoked");
  const me = await call({ action: "console.me" }, samCookie);
  assert.equal(me.status, 401, "the revoked admin's session is dead");
  const back = await call({ action: "console.signin", email: "sam@example.org", password: "sam-starting-password-1" });
  assert.equal(back.status, 401, "a revoked admin cannot sign in");
  const audit = await call({ action: "console.audit.list", limit: 10 }, globalThis.__patCookie);
  assert.ok(audit.json.entries.some((e) => e.action === "console.admin_revoked" && e.admin_name === "Pat Platform"));
});

test("an admin cannot revoke themselves, and the public page set is only the console's own", async () => {
  const admins = await call({ action: "console.admins.list" }, globalThis.__patCookie);
  const patRow = admins.json.admins.find((a) => a.email === "pat@example.org");
  const self = await call({ action: "console.admins.revoke", adminId: patRow.id }, globalThis.__patCookie);
  assert.equal(self.status, 400);
  assert.equal(self.json.code, "console.revoke_self");
  const page = await app.handle({ method: "GET", path: "/", headers: {}, bodyText: "" });
  assert.equal(page.status, 200);
  assert.match(page.bodyText, /Centre Console/);
  const stray = await app.handle({ method: "GET", path: "/cases", headers: {}, bodyText: "" });
  assert.equal(stray.status, 404, "there is no campus-facing or case surface on the console");
});

test.after(async () => { await db.close(); fs.rmSync(home, { recursive: true, force: true }); });
