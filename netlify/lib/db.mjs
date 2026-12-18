/* The only file that knows which database this is.
 *
 *   DEPLOYED  Netlify Database through @netlify/database (its pg-compatible pool), or any Postgres
 *             at SPILL_DATABASE_URL / DATABASE_URL through `pg`.
 *   LOCAL     PGlite (Postgres compiled to WebAssembly, in-process) when SPILL_LOCAL_DB=pglite —
 *             the dev server. Tests use a real Postgres started by ops/test.mjs.
 *
 * Every handler uses q(text, params) or tx(fn). Values are always parameters ($1, $2 …), never
 * interpolated. tx() runs the callback inside one transaction and retries it on a serialization
 * failure or deadlock, so a workflow transition is all-or-nothing.
 */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import url from "node:url";
import { config } from "./config.mjs";
import { errTag } from "./errors.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(HERE, "..", "database", "migrations");
export const SCHEMA_VERSION = 7;

let adapter = null;

/* ---------- adapters ---------- */

function pgAdapter(pool) {
  return {
    kind: "pg",
    async query(text, params = []) {
      const r = await pool.query(text, params);
      return { rows: r.rows || [], rowCount: r.rowCount ?? (r.rows || []).length };
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const scoped = {
          async query(text, params = []) {
            const r = await client.query(text, params);
            return { rows: r.rows || [], rowCount: r.rowCount ?? (r.rows || []).length };
          },
        };
        const out = await fn(scoped);
        await client.query("COMMIT");
        return out;
      } catch (err) {
        try { await client.query("ROLLBACK"); } catch { /* connection may be gone */ }
        throw err;
      } finally {
        client.release();
      }
    },
    async end() { await pool.end(); },
  };
}

function pgliteAdapter(db) {
  // PGlite serialises every statement on one connection; its transaction() gives the same
  // all-or-nothing semantics, and row locks are trivially satisfied because nothing runs alongside.
  return {
    kind: "pglite",
    async query(text, params = []) {
      const r = await db.query(text, params);
      return { rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows || []).length };
    },
    async transaction(fn) {
      return db.transaction(async (t) => fn({
        async query(text, params = []) {
          const r = await t.query(text, params);
          return { rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows || []).length };
        },
      }));
    },
    async exec(sql) { await db.exec(sql); },
    async end() { await db.close(); },
  };
}

async function createAdapter() {
  const c = config();
  if (c.db.local === "pglite") {
    if (c.isProduction) throw new Error("SPILL_LOCAL_DB=pglite is refused in production");
    const { PGlite } = await import("@electric-sql/pglite");
    const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
    const db = c.db.localPath ? new PGlite(c.db.localPath, { extensions: { pg_trgm } }) : new PGlite({ extensions: { pg_trgm } });
    await db.waitReady;
    const a = pgliteAdapter(db);
    await migrate(a);
    /* A fresh local database also gets its campus's starting values (multi-campus Phase 1):
     * the same seed ops/migrate.mjs runs, and a no-op on UW–Madison's values by construction. */
    const { seedCampusSettings } = await import("./campus-seed.mjs");
    await seedCampusSettings(a);
    return a;
  }
  if (c.db.url) {
    const pg = (await import("pg")).default;
    const pool = new pg.Pool({ connectionString: c.db.url, max: Number(process.env.SPILL_DB_POOL_MAX || 10),
      ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(c.db.url) ? undefined : { rejectUnauthorized: true } });
    return pgAdapter(pool);
  }
  if (c.db.netlify) {
    const { getDatabase } = await import("@netlify/database");
    const db = getDatabase();
    return pgAdapter(db.pool);
  }
  throw Object.assign(new Error("No database is configured."), { code: "config.database" });
}

export async function getAdapter() {
  if (!adapter) adapter = createAdapter().catch((e) => { adapter = null; throw e; });
  return adapter;
}

/* Tests and the dev server install their own adapter (a fresh database per test file). */
export function useAdapter(a) {
  adapter = Promise.resolve(a);
}
export function makePgAdapter(pool) { return pgAdapter(pool); }
export function makePgliteAdapter(db) { return pgliteAdapter(db); }

/* ---------- the interface handlers use ---------- */

export async function q(text, params = []) {
  const a = await getAdapter();
  return a.query(text, params);
}
export async function one(text, params = []) {
  const r = await q(text, params);
  return r.rows[0] || null;
}
export async function many(text, params = []) {
  return (await q(text, params)).rows;
}

const RETRYABLE = new Set(["40001", "40P01"]);

/* Run fn(tx) in one transaction. tx has query/one/many bound to the transaction's connection.
 * Retried up to three times when Postgres reports a serialization failure or deadlock; any other
 * error rolls back and propagates. Side effects outside the database must not happen inside fn. */
export async function tx(fn) {
  const a = await getAdapter();
  for (let attempt = 1; ; attempt++) {
    try {
      return await a.transaction(async (raw) => fn(bind(raw)));
    } catch (err) {
      if (attempt < 3 && err && RETRYABLE.has(err.code)) continue;
      throw err;
    }
  }
}

function bind(raw) {
  return {
    inTx: true,
    query: (t, p) => raw.query(t, p),
    async one(t, p) { return (await raw.query(t, p)).rows[0] || null; },
    async many(t, p) { return (await raw.query(t, p)).rows; },
  };
}

/* A handle that is either a transaction or the pool, so a helper can be called from both. */
export function viaPool() {
  return { query: q, one, many };
}

/* Something a screen can do without (a photo, an announcement, an alert line), run so that a table or column the
 * database doesn't have yet answers `fallback` instead of failing the whole request. That is what a migration that
 * never ran looks like: on 16 October 2026 Netlify published 1409342 without applying 023, and every portal sign-in
 * failed on the missing person_photos table. Inside a transaction it runs in a savepoint, so the transaction carries
 * on. Only "no such table" (42P01), "no such column" (42703) and "no such schema" (3F000 — the same absence, for a
 * schema-qualified name) are forgiven, and each is logged; any other error is
 * thrown as usual. Never for anything that guards access or holds the record of what happened. */
const MISSING = new Set(["42P01", "42703", "3F000"]);
let savepoints = 0;
export async function unlessMissing(db, fn, fallback, label = "") {
  const sp = db && db.inTx ? `spill_optional_${++savepoints}` : null;
  if (sp) await db.query(`SAVEPOINT ${sp}`);
  try {
    const out = await fn();
    if (sp) await db.query(`RELEASE SAVEPOINT ${sp}`);
    return out;
  } catch (err) {
    if (!err || !MISSING.has(err.code)) throw err;
    if (sp) await db.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    console.error("schema behind:", label || "optional", "-", errTag(err));
    return typeof fallback === "function" ? fallback() : fallback;
  }
}

/* ---------- migrations ---------- */

export function migrationFiles() {
  if (!existsSync(MIGRATIONS_DIR)) return [];
  return readdirSync(MIGRATIONS_DIR).sort().map((dir) => ({
    name: dir, file: path.join(MIGRATIONS_DIR, dir, "migration.sql"),
  })).filter((m) => existsSync(m.file));
}

/* Applies each migration once per database, in file order — Netlify's own model, and the
 * owner's ruling of 22 November 2026 (Option A). A migration already recorded in
 * spill_migrations is skipped: an applied migration's file never changes (any change to
 * what it did ships as a new migration), so there is nothing to re-run, and no re-add can
 * fail validation over data written since. This supersedes the Phase 2 W9 rule, under
 * which migrate() re-ran every migration on every boot. The record is written only after
 * the file has run in full, so a migration that fails part-way is not recorded and is
 * tried again on the next boot. */
export async function migrate(a) {
  const runSql = async (sql) => {
    if (a.exec) return a.exec(sql);
    return a.query(sql);
  };
  await runSql(`CREATE TABLE IF NOT EXISTS spill_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const applied = new Set((await a.query(`SELECT name FROM spill_migrations`)).rows.map((r) => r.name));
  for (const m of migrationFiles()) {
    if (applied.has(m.name)) continue;
    await runSql(readFileSync(m.file, "utf8"));
    await a.query(`INSERT INTO spill_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [m.name]);
    applied.add(m.name);
  }
}

/* The numbers of the migrations this database has applied, read from the record the
 * database actually keeps. Production's migrations are applied by Netlify, which records
 * them in its own table (netlify.migrations, by version number); a database the app's
 * migrator applies them to (local PGlite, the test databases) is recorded in
 * spill_migrations, by directory name. A database missing one record answers from the
 * other; a database missing both answers empty — a reader of migration state must not
 * fail on the record's absence (the Operations Health page did, from the day its
 * migration pairing shipped, because production has never had spill_migrations: the
 * migrator above runs only against local databases). Each probe goes through
 * unlessMissing, so a missing record is forgiven the savepoint-safe way and any other
 * error is thrown as usual. */
export async function appliedMigrationNumbers(db) {
  const fromPlatform = await unlessMissing(db, async () => {
    const r = await db.query(`SELECT version_id FROM netlify.migrations WHERE is_applied`);
    return r.rows.map((row) => Number(row.version_id));
  }, null, "applied migrations (platform record)");
  if (fromPlatform) return new Set(fromPlatform);
  const fromApp = await unlessMissing(db, async () => {
    const r = await db.query(`SELECT name FROM spill_migrations`);
    return r.rows.map((row) => parseInt(row.name, 10) || 0);
  }, null, "applied migrations (app record)");
  return new Set(fromApp || []);
}

export async function schemaVersion() {
  try {
    const r = await one(`SELECT version FROM spill_schema WHERE id = 1`);
    return r ? Number(r.version) : 0;
  } catch {
    return 0;
  }
}
