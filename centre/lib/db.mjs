/* The console's database (multi-campus Phase 5, W1). The console is its own
 * application with its own database — registry and operations data only, never
 * case content (case content stays in the instances; Phase 5 spec, W1).
 *
 *   DEPLOYED  any Postgres at CENTRE_DATABASE_URL, through `pg`.
 *   LOCAL     PGlite in a directory (CENTRE_DB_DIR) — the operator's machine
 *             and the tests. The directory lives outside the repository, in the
 *             console home, beside the credential files.
 *
 * Migrations are this folder's ../migrations/NNN_name/migration.sql, applied in
 * order and recorded in centre_migrations. Handlers use query()/tx() in the
 * same shape as the instance's db layer: { rows, rowCount } back, values always
 * parameters. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(HERE, "..", "migrations");

/* SHORT POOL IDLE TIMEOUT, PINNED AT CONSTRUCTION (11 December 2026, Nicholas:
   "Adopt pool timeouts"). The same pin as the instance's pool (netlify/lib/db.mjs,
   pinPoolIdleTimeout): an idle connection closes after ten seconds, well inside the
   database's five-minute suspend window, stated here rather than rested on pg's
   defaults, and allowExitOnIdle -- off by default -- lets an idle pool stop holding
   the process open. Here the
   pool is ours to construct, so the pin goes in at construction; exported so a
   suite can prove it without a live database. Live requests are unchanged. */
export function centrePoolConfig(connectionString) {
  return { connectionString, idleTimeoutMillis: 10000, allowExitOnIdle: true };
}

async function makeAdapter(env) {
  if (env.CENTRE_DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool(centrePoolConfig(env.CENTRE_DATABASE_URL));
    return {
      kind: "pg",
      async query(text, params = []) {
        const r = await pool.query(text, params);
        return { rows: r.rows || [], rowCount: r.rowCount ?? (r.rows || []).length };
      },
      /* Multi-statement SQL with no parameters (migrations only) — the same
       * escape hatch the instance's db layer exposes. */
      async exec(text) { await pool.query(text); },
      async transaction(fn) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const scoped = {
            async query(text, params = []) { const r = await client.query(text, params); return { rows: r.rows || [], rowCount: r.rowCount ?? (r.rows || []).length }; },
            async exec(text) { await client.query(text); },
          };
          const out = await fn(scoped);
          await client.query("COMMIT");
          return out;
        } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; }
        finally { client.release(); }
      },
      async close() { await pool.end(); },
    };
  }
  const dir = env.CENTRE_DB_DIR;
  if (!dir) throw new Error("console database is not configured: set CENTRE_DATABASE_URL or CENTRE_DB_DIR");
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = new PGlite(dir);
  const q = async (text, params = []) => {
    const r = await lite.query(text, params);
    return { rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows || []).length };
  };
  return {
    kind: "pglite",
    query: q,
    exec: (text) => lite.exec(text),
    /* PGlite is one connection, so a transaction is a BEGIN/COMMIT pair around
     * the same query function. */
    async transaction(fn) {
      await lite.query("BEGIN");
      try { const out = await fn({ query: q, exec: (text) => lite.exec(text) }); await lite.query("COMMIT"); return out; }
      catch (e) { await lite.query("ROLLBACK").catch(() => {}); throw e; }
    },
    async close() { await lite.close(); },
  };
}

export async function openCentreDb(env = process.env) {
  const adapter = await makeAdapter(env);
  await adapter.query(`CREATE TABLE IF NOT EXISTS centre_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const applied = new Set((await adapter.query(`SELECT name FROM centre_migrations`)).rows.map((r) => r.name));
  const dirs = fs.readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  for (const name of dirs) {
    if (applied.has(name)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name, "migration.sql"), "utf8");
    await adapter.transaction(async (db) => {
      await db.exec(sql);
      await db.query(`INSERT INTO centre_migrations (name) VALUES ($1)`, [name]);
    });
  }
  return {
    kind: adapter.kind,
    query: (text, params) => adapter.query(text, params),
    exec: (text) => adapter.exec(text),
    tx: (fn) => adapter.transaction(fn),
    close: () => adapter.close(),
  };
}
