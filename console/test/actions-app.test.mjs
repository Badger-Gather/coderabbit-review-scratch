/* The composed console, through its own door (multi-campus Phase 5): every
 * workstream's actions answer through buildConsoleApp behind a real sign-in —
 * the guard that a registration written against the wrong action convention
 * fails here rather than in the operator's hands. Lib-level tests bypass the
 * app; this one does not. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openConsoleDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin } from "../lib/auth.mjs";
import { buildConsoleApp } from "../lib/server-app.mjs";

let db, dir, app;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-actions-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  app = buildConsoleApp(db);
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(body, cookie = "") {
  const out = await app.handle({ method: "POST", path: "/api", headers: cookie ? { cookie } : {}, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
const cookieOf = (r) => r.setCookie.split(";")[0];

test("every workstream's list action answers through the app, behind a ready session only", async () => {
  const signin = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-starting-password-1" });
  assert.equal(signin.status, 200);
  const c1 = cookieOf(signin);
  const tooEarly = await call({ action: "console.shares.list" }, c1);
  assert.equal(tooEarly.status, 403, "a starting-password session is not ready");
  assert.equal(tooEarly.json.code, "console.password_change_required");
  await call({ action: "console.password", current: "pat-starting-password-1", next: "pat-own-password-15" }, c1);
  const again = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-own-password-15" });
  const cookie = cookieOf(again);
  for (const action of ["console.instances.list", "console.shares.list", "console.releases.list", "console.backups.list", "console.audit.list", "console.admins.list"]) {
    const r = await call({ action }, cookie);
    assert.equal(r.status, 200, `${action}: ${JSON.stringify(r.json).slice(0, 160)}`);
    assert.equal(r.json.ok, true, action);
  }
  const anon = await call({ action: "console.shares.list" });
  assert.equal(anon.status, 401, "no session, no shares");
});
