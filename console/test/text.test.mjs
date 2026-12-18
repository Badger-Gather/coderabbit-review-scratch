/* Editable console text (multi-campus Phase 5, editable-text addendum,
 * 20 November 2026). Every word the console shows is a text line: defaults
 * in console/lib/text.mjs, overrides in the console's own database, edited
 * by a named platform admin under their own name. These tests walk the
 * whole path through the composed app: the defaults stand with no
 * overrides, an edit renders, a reset restores, the audit names the edit,
 * and no save is ever refused over placeholders. */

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
import { TEXT_DEFAULTS, txt } from "../lib/text.mjs";


let db, dir, app, cookie;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "console-text-"));
  db = await openConsoleDb({ CONSOLE_DB_DIR: path.join(dir, "db") });
  await createAdmin(db, { name: "Pat Platform", email: "pat@example.edu", passwordHash: hashPassword("pat-starting-password-1") });
  app = buildConsoleApp(db);
  const first = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-starting-password-1" });
  const c1 = cookieOf(first);
  await call({ action: "console.password", current: "pat-starting-password-1", next: "pat-own-password-15" }, c1);
  const again = await call({ action: "console.signin", email: "pat@example.edu", password: "pat-own-password-15" });
  cookie = cookieOf(again);
});
after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(body, ck = "") {
  const out = await app.handle({ method: "POST", path: "/api", headers: ck ? { cookie: ck } : {}, bodyText: JSON.stringify(body), ip: "127.0.0.1" });
  return { status: out.status, json: JSON.parse(out.bodyText), setCookie: out.headers["set-cookie"] || "" };
}
const cookieOf = (r) => r.setCookie.split(";")[0];

test("with no overrides, every line reads as its default", async () => {
  const r = await call({ action: "console.text.get" });
  assert.equal(r.status, 200);
  for (const [key, value] of Object.entries(TEXT_DEFAULTS)) {
    assert.equal(r.json.texts[key], value, key);
  }
  assert.equal(r.json.texts["instances.heading"], "Instances");
});

test("the editor's list takes a ready session: none is refused, and it names defaults and placeholders", async () => {
  const anon = await call({ action: "console.text.list" });
  assert.equal(anon.status, 401);
  const r = await call({ action: "console.text.list" }, cookie);
  assert.equal(r.status, 200);
  const refused = r.json.lines.find((l) => l.key === "disables.refused");
  assert.equal(refused.edited, false);
  assert.equal(refused.value, refused.default);
  assert.deepEqual(refused.placeholders, ["refusal"]);
});

test("an edit renders where the line is used, and a reset restores the default", async () => {
  const set = await call({ action: "console.text.set", key: "auth.failed", value: "those sign-in details do not match" }, cookie);
  assert.equal(set.status, 200);
  const attempt = await call({ action: "console.signin", email: "pat@example.edu", password: "not-the-password-1" });
  assert.equal(attempt.status, 401);
  assert.equal(attempt.json.error, "those sign-in details do not match");
  const got = await call({ action: "console.text.get" });
  assert.equal(got.json.texts["auth.failed"], "those sign-in details do not match");
  const reset = await call({ action: "console.text.reset", key: "auth.failed" }, cookie);
  assert.equal(reset.status, 200);
  assert.equal(reset.json.value, TEXT_DEFAULTS["auth.failed"]);
  const attempt2 = await call({ action: "console.signin", email: "pat@example.edu", password: "not-the-password-1" });
  assert.equal(attempt2.json.error, TEXT_DEFAULTS["auth.failed"]);
});

test("edits and resets land in the audit under the admin's name", async () => {
  const r = await db.query(`SELECT admin_name, action, target FROM console_audit WHERE action IN ('console.text_edited', 'console.text_reset') ORDER BY id`);
  assert.ok(r.rows.length >= 2);
  assert.ok(r.rows.every((row) => row.admin_name === "Pat Platform" && row.target === "auth.failed"));
  assert.deepEqual(r.rows.map((row) => row.action).slice(-2), ["console.text_edited", "console.text_reset"]);
});

test("a line the console does not have cannot be set or reset", async () => {
  const set = await call({ action: "console.text.set", key: "no.such.line", value: "x" }, cookie);
  assert.equal(set.status, 404);
  assert.equal(set.json.code, "console.text_unknown");
  const reset = await call({ action: "console.text.reset", key: "no.such.line" }, cookie);
  assert.equal(reset.status, 404);
});

test("placeholders are information only: a save without them, or with an unknown one, still saves", async () => {
  const bare = await call({ action: "console.text.set", key: "disables.refused", value: "The instance refused. The refusal is recorded below." }, cookie);
  assert.equal(bare.status, 200);
  const unknown = await call({ action: "console.text.set", key: "disables.refused", value: "Refused ({bogus})." }, cookie);
  assert.equal(unknown.status, 200);
  /* Rendering a line whose placeholder has no value leaves it standing. */
  assert.equal(txt("disables.refused", {}), "Refused ({bogus}).");
  assert.equal(txt("disables.refused", { refusal: "central.no_account" }), "Refused ({bogus}).");
  await call({ action: "console.text.reset", key: "disables.refused" }, cookie);
});

test("a pack step's wording is a text line: the pack shows the edit", async () => {
  const reg = await call({ action: "console.instances.register", config: JSON.stringify({ campus: { id: "example", institutionName: "Example University", programName: "Example SPILL" }, site: { origin: "https://spill.example.edu" }, timeZone: "America/New_York" }), baseUrl: "", kind: "local" }, cookie);
  assert.equal(reg.status, 200);
  const beforeEdit = await call({ action: "console.pack.get", instanceId: "example" }, cookie);
  const item = beforeEdit.json.items.find((i) => i.id === "config");
  assert.equal(item.label, TEXT_DEFAULTS["packitem.config"]);
  await call({ action: "console.text.set", key: "packitem.config", value: "Campus config written and checked" }, cookie);
  const afterEdit = await call({ action: "console.pack.get", instanceId: "example" }, cookie);
  assert.equal(afterEdit.json.items.find((i) => i.id === "config").label, "Campus config written and checked");
  await call({ action: "console.text.reset", key: "packitem.config" }, cookie);
});

test("the page's text script carries the current lines, edited ones included", async () => {
  await call({ action: "console.text.set", key: "signin.heading", value: "Platform admins only — every sign-in is recorded." }, cookie);
  const page = await app.handle({ method: "GET", path: "/", headers: {}, bodyText: "", ip: "127.0.0.1" });
  assert.equal(page.status, 200);
  assert.ok(page.bodyText.includes('src="/texts.js"'), "the page loads its text lines as their own script (the CSP refuses inline script)");
  const out = await app.handle({ method: "GET", path: "/texts.js", headers: {}, bodyText: "", ip: "127.0.0.1" });
  assert.equal(out.status, 200);
  assert.ok(out.bodyText.includes("Platform admins only — every sign-in is recorded."), "the text script is served with the edited line in it");
  await call({ action: "console.text.reset", key: "signin.heading" }, cookie);
});
