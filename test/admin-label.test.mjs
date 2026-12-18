/* Migration 016 (the owner, 10 October 2026: "Master admin needs to be Admin, change in database"): a
 * published or drafted "Master Admin" in the site's text becomes "Admin", once, and nothing else changes. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

const MIGRATION = fs.readFileSync(new URL("../netlify/database/migrations/016_admin_label/migration.sql", import.meta.url), "utf8");
const head = async () => (await sql(`SELECT v.version, v.data, v.source, v.based_on FROM content_heads h JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'site'`))[0];

test("a published Master Admin reads Admin in a new version; the draft too; running it again changes nothing", async () => {
  const before = await head();
  const data = { ...before.data, "portal.role.master": "Master Admin", "portal.home.body": "Ask a Master admin or the Coordinator.", "home.title": "Badger SPILL" };
  await sql(`INSERT INTO content_versions (scope, version, data, source, based_on, note) VALUES ('site', $1, $2, 'publish', $3, 'fictional')`, [before.version + 1, JSON.stringify(data), before.version]);
  await sql(`UPDATE content_heads SET version = $1 WHERE scope = 'site'`, [before.version + 1]);
  await sql(`INSERT INTO content_drafts (scope, data) VALUES ('site', $1) ON CONFLICT (scope) DO UPDATE SET data = $1`, [JSON.stringify({ "portal.role.master": "Master Admin" })]);

  await sql(MIGRATION);
  const after1 = await head();
  assert.equal(after1.version, before.version + 2);
  assert.equal(after1.source, "publish");
  assert.equal(after1.based_on, before.version + 1);
  assert.equal(after1.data["portal.role.master"], "Admin");
  assert.equal(after1.data["portal.home.body"], "Ask an Admin or the Coordinator.");
  assert.equal(after1.data["home.title"], "Badger SPILL", "nothing else changes");
  assert.equal((await sql(`SELECT data FROM content_drafts WHERE scope = 'site'`))[0].data["portal.role.master"], "Admin");

  await sql(MIGRATION);
  assert.equal((await head()).version, after1.version, "safe to run again");
});
