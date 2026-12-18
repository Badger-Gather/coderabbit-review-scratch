/* GET /api/health tells the truth about the database (audit stage 04, F2): a healthy
 * database answers ok; a database missing a migration's column answers not-ok, with the
 * migration named; a database that cannot be read at all answers not-ok, never ok —
 * the publish smoke check reads this answer, so it inherits the truth. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, get } from "./helpers.mjs";

let db, realAdapter;

before(async () => {
  db = await freshDatabase();
  realAdapter = db.adapter;
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

async function health() {
  const { resetSchemaCheck } = await import("../netlify/lib/schema-check.mjs");
  resetSchemaCheck();
  const res = await get("/api/health");
  return { status: res.status, body: await res.json() };
}

test("a healthy database answers ok", async () => {
  const { status, body } = await health();
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.schema, body.expected);
  assert.deepEqual(body.behind, []);
});

test("a database missing a migration's column answers not-ok and names the migration", async () => {
  await sql(`ALTER TABLE responses DROP COLUMN case_id`);
  const { status, body } = await health();
  assert.equal(status, 503);
  assert.equal(body.ok, false);
  assert.deepEqual(body.behind, ["088_coordinator_responses"]);
});

test("a database that cannot be read answers not-ok, never ok", async () => {
  const { useAdapter } = await import("../netlify/lib/db.mjs");
  useAdapter({
    kind: "pg",
    query: async () => { throw new Error("database unreachable (test stub)"); },
    transaction: async () => { throw new Error("database unreachable (test stub)"); },
    end: async () => {},
  });
  try {
    const { status, body } = await health();
    assert.equal(status, 503);
    assert.equal(body.ok, false);
  } finally {
    useAdapter(realAdapter);
  }
});
