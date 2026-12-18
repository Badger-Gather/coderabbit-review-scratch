/* Migrations run once per database (owner's ruling, 22 November 2026, Option A).
 *
 * This test used to pin the opposite rule (multi-campus Phase 2, finding W9): migrate()
 * re-ran every migration on every boot, so earlier migrations that re-add a check had to
 * carry the widest list — 019 and 035 were widened in place for exactly that reason.
 * Netlify's rule is the opposite: an applied migration's file may never change, and the
 * deploy of 22 November 2026 was refused because 019 no longer matched the content
 * production recorded when it applied. The two rules cannot both hold; the owner ruled
 * for Netlify's model. migrate() now skips any migration already recorded in
 * spill_migrations, so each migration runs once per database — the way Netlify itself
 * applies them. W9 is superseded. The widened lists stand in the later migrations
 * (061, 065, 067); the applied files keep their recorded content.
 *
 * What this test holds now:
 *   1. A fresh database ends with every migration recorded exactly once, in file order.
 *   2. A second boot over standalone data ('local' people, 'platform' mail) applies
 *      nothing twice and leaves the data intact. If 019 ever re-ran here, its narrower
 *      re-add of people_account_kind_ck would fail validation over the 'local' row —
 *      that failure is the signal this test watches for. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, loadApp, setTestEnv, seed } from "./helpers.mjs";

let db1, migrate, getAdapter, migrationFiles;
before(async () => {
  db1 = await freshDatabase();
  ({ migrate, getAdapter, migrationFiles } = await import("../netlify/lib/db.mjs"));
  await loadApp();
  setTestEnv();
  await seed();
});
after(async () => { await db1.close(); await closeAdmin(); });

async function checkDef(constraint) {
  const rows = await sql(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1`, [constraint]);
  return rows[0] ? rows[0].def : "";
}

async function ledger() {
  return sql(`SELECT name, applied_at FROM spill_migrations`);
}

test("a fresh database records every migration exactly once, in file order", async () => {
  const files = migrationFiles().map((m) => m.name);
  const rows = await ledger();
  assert.equal(rows.length, files.length, "one ledger row per migration file");
  assert.deepEqual(new Set(rows.map((r) => r.name)), new Set(files), "the ledger names exactly the migration files");
  const byName = new Map(rows.map((r) => [r.name, new Date(r.applied_at).getTime()]));
  let prev = -Infinity;
  for (const name of files) {
    const t = byName.get(name);
    assert.ok(t >= prev, `${name} was recorded out of file order`);
    prev = t;
  }
});

test("a second boot applies nothing twice and leaves standalone data intact", async () => {
  await sql(`INSERT INTO people (email, name, account_kind) VALUES ('rerun@example.edu', 'Re Run', 'local')`);
  await sql(`INSERT INTO outbound_messages (id, kind, template_key, recipient_kind, recipient_ref, render_spec, status, dedupe_key, reply_token)
             VALUES (gen_random_uuid(), 'platform_signin', 'platform_signin', 'platform', 'rerun@example.edu', $1, 'queued', 'rerun-1', 'rerun-tok')`, [JSON.stringify({})]);
  const beforeRows = await ledger();
  // The second boot — what every boot after the first does. Under the old re-run rule
  // this threw: 019's narrower re-add of the account-kind check fails over the
  // 'local' row above, and 035's would fail next over the 'platform' row.
  await migrate(await getAdapter());
  const afterRows = await ledger();
  assert.equal(afterRows.length, beforeRows.length, "the second boot recorded nothing new");
  assert.match(await checkDef("people_account_kind_ck"), /'local'/, "the final account-kind check is the wide one");
  assert.match(await checkDef("outbound_messages_recipient_kind_ck"), /'platform'/, "the final recipient-kind check is the wide one");
  const people = await sql(`SELECT count(*)::int AS n FROM people WHERE account_kind = 'local'`);
  assert.equal(people[0].n, 1, "the local person survived the second boot");
});
