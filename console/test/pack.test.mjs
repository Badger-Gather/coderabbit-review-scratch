/* The onboarding pack (multi-campus Phase 5, W7), through the composed
 * console: the pack opens against the current version on the instance's
 * record, checking an item records the named admin and nothing else (no
 * reason is asked), the licence and fee items are placeholders for documents
 * held outside the console, and a checked item stays checked. */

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
import { registerInstance, getInstance } from "../lib/registry.mjs";

let db, dir, app;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-pack-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  await registerInstance(db, { id: "example", name: "Example University", programName: "Example SPILL", domain: "spill.example.edu", timezone: "America/New_York", kind: "local" }, { actor: "Pat Platform" });
  app = buildConsoleApp(db);
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(body, cookie = "") {
  const out = await app.handle({ method: "POST", path: "/api", headers: cookie ? { cookie } : {}, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
let cookie;
async function readyCookie() {
  if (cookie) return cookie;
  const s = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-starting-password-1" });
  const c1 = s.setCookie.split(";")[0];
  await call({ action: "console.password", current: "pat-starting-password-1", next: "pat-own-password-15" }, c1);
  const s2 = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-own-password-15" });
  cookie = s2.setCookie.split(";")[0];
  return cookie;
}

test("the pack opens at the current version, carries the two placeholders, and records checks by name", async () => {
  const c = await readyCookie();
  const opened = await call({ action: "console.pack.get", instanceId: "example" }, c);
  assert.equal(opened.json.version, "1");
  assert.equal(opened.json.items.length, 13);
  assert.equal(opened.json.complete, false);
  const kinds = Object.fromEntries(opened.json.items.map((i) => [i.id, i.kind]));
  assert.equal(kinds.licence, "placeholder");
  assert.equal(kinds.fees, "placeholder");
  const inst = await getInstance(db, "example");
  assert.equal(inst.packVersion, "1", "the registry record carries the pack version from the first open");

  const checked = await call({ action: "console.pack.check", instanceId: "example", itemId: "config", done: true }, c);
  const item = checked.json.items.find((i) => i.id === "config");
  assert.equal(item.done, true);
  assert.equal(item.by, "Pat Platform");
  const reopened = await call({ action: "console.pack.get", instanceId: "example" }, c);
  assert.equal(reopened.json.items.find((i) => i.id === "config").done, true, "a checked item stays checked");

  const bad = await call({ action: "console.pack.check", instanceId: "example", itemId: "nope", done: true }, c);
  assert.equal(bad.json.code, "console.pack_item_unknown");
});
