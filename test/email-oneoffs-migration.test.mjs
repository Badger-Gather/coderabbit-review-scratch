/* Migration 091: the stored one-offs move from the email_oneoffs table into the email
 * content, under oneoffs.<templateKey> (the combine, 3 December 2026). The migration runs
 * once as part of every fresh database build — against an empty table, a no-op — so this
 * suite stages the state it exists for: rows in the old table, then the migration run by
 * hand, twice. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";

let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

const headEmail = async () => {
  const h = (await sql(`SELECT version FROM content_heads WHERE scope = 'email'`))[0];
  if (!h) return { version: 0, data: {} };
  const v = (await sql(`SELECT data FROM content_versions WHERE scope = 'email' AND version = $1`, [h.version]))[0];
  return { version: h.version, data: v.data };
};

/* The migration file is two statements (a DO block, then a comment on the retired table);
 * run each on its own, the way the migration runner hands them to the database. */
async function runMigration() {
  const text = await readFile(new URL("../netlify/database/migrations/100_oneoffs_into_email_content/migration.sql", import.meta.url), "utf8");
  const cut = text.indexOf("END $$;") + "END $$;".length;
  await sql(text.slice(0, cut));
  await sql(text.slice(cut).trim());
}

test("stored one-offs move into the email content, ids and order kept, and a second run changes nothing", async () => {
  const beforeRun = await headEmail();
  assert.ok(!(beforeRun.data.oneoffs), "nothing has been moved yet");
  await sql(`INSERT INTO email_oneoffs (id, name, template_key, kind, subject, body, created_at, updated_at) VALUES
    ('11111111-1111-4111-8111-111111111111', 'B warmer', 'assignment_offer', 'assignment_offer', 'Subject B', 'Body B', '2026-11-20T10:00:00Z', '2026-11-21T10:00:00Z'),
    ('22222222-2222-4222-8222-222222222222', 'A warmer', 'assignment_offer', 'assignment_offer', 'Subject A', 'Body A', '2026-11-19T10:00:00Z', '2026-11-19T11:00:00Z'),
    ('33333333-3333-4333-8333-333333333333', 'Retired home', 'retired_template', '', 'Old subject', 'Old body', '2026-11-18T10:00:00Z', '2026-11-18T10:00:00Z')`);

  await runMigration();
  const afterRun = await headEmail();
  assert.equal(afterRun.version, beforeRun.version + 1, "the move is one new published version");
  const list = (afterRun.data.oneoffs || {}).assignment_offer || [];
  assert.deepEqual(list.map((o) => o.id),
    ["22222222-2222-4222-8222-222222222222", "11111111-1111-4111-8111-111111111111"],
    "ordered by name, as the old list was");
  assert.equal(list[0].subject, "Subject A");
  assert.equal(list[0].createdAt, "2026-11-19T10:00:00.000Z");
  assert.ok(!(afterRun.data.oneoffs || {}).retired_template,
    "a one-off under a retired template key does not move — it would refuse every later publish");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM email_oneoffs`))[0].n, 3,
    "the old table keeps its rows, retired");

  await runMigration();
  const afterSecond = await headEmail();
  assert.equal(afterSecond.version, afterRun.version, "safe to run again: no second move, no new version");
});
