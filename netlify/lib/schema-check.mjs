/* WHAT THE MIGRATIONS PROMISE — every table and column netlify/database/migrations/* makes (CREATE TABLE …, ALTER TABLE …
 * ADD COLUMN …), checked against the database. Netlify applies the migrations a deploy carries, just before it
 * publishes; a deploy carries only what its build packed. On 16 October 2026 three Git builds packed none (Netlify's
 * copy step didn't run), 023–025 never ran, and every portal sign-in failed on the missing person_photos table until
 * 842b521. The migrations guard (netlify/plugins/migrations-guard) now stops such a deploy before it publishes; this is
 * the check after it, should one get through. It names any migration whose tables or columns aren't there, for the Health alert
 * (domain/alerts.mjs › database.behind) and GET /api/health. Read from the files the function carries (netlify.toml ›
 * included_files); the database is asked at most once a minute. Names of migrations, tables and columns only. */

import { readFileSync } from "node:fs";
import { migrationFiles } from "./db.mjs";

const NAME = "([a-z_][a-z0-9_]*(?:\\.[a-z_][a-z0-9_]*)?)";   // a table may name its schema (identity.submitter_identities)
let promisedCache = null;

/* [{ migration, table, column }] — column null for a table; table "schema.name" when the migration names one. */
export function promised() {
  if (promisedCache) return promisedCache;
  const out = [];
  const dropped = new Set();
  for (const m of migrationFiles()) {
    const sql = readFileSync(m.file, "utf8").replace(/--.*$/gm, "");
    for (const x of sql.matchAll(new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${NAME}`, "gi"))) {
      out.push({ migration: m.name, table: x[1].toLowerCase(), column: null });
    }
    for (const x of sql.matchAll(new RegExp(`ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:ONLY\\s+)?${NAME}([^;]*)`, "gi"))) {
      for (const c of x[2].matchAll(new RegExp(`ADD\\s+COLUMN\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${NAME}`, "gi"))) {
        out.push({ migration: m.name, table: x[1].toLowerCase(), column: c[1].toLowerCase() });
      }
      // A column a later migration drops is no longer promised (055 dropped the first one,
      // staff_sessions.connect_method, WF-38): without this, every database that ran the drop
      // would read as "behind" on the dropped column forever.
      for (const c of x[2].matchAll(new RegExp(`DROP\\s+COLUMN\\s+(?:IF\\s+EXISTS\\s+)?${NAME}`, "gi"))) {
        dropped.add(`${x[1].toLowerCase()}.${c[1].toLowerCase()}`);
      }
    }
  }
  return (promisedCache = out.filter((w) => !w.column || !dropped.has(`${w.table}.${w.column}`)));
}

let last = { at: 0, value: null };
export function resetSchemaCheck() { last = { at: 0, value: null }; }

/* The migrations the database is behind on: [{ migration, missing: ["table" | "table.column", …] }], [] when none. */
export async function migrationsBehind(db, now = Date.now()) {
  if (last.value && now - last.at < 60000) return last.value;
  // Each table by its own name (in the schemas a plain name finds) and by schema.name.
  const tables = new Set((await db.query(
    `SELECT table_name AS k FROM information_schema.tables WHERE table_schema = ANY (current_schemas(false))
     UNION ALL SELECT table_schema || '.' || table_name FROM information_schema.tables`)).rows.map((r) => r.k));
  const columns = new Set((await db.query(
    `SELECT table_name || '.' || column_name AS k FROM information_schema.columns WHERE table_schema = ANY (current_schemas(false))
     UNION ALL SELECT table_schema || '.' || table_name || '.' || column_name FROM information_schema.columns`)).rows.map((r) => r.k));
  const by = new Map();
  for (const w of promised()) {
    const part = w.column ? `${w.table}.${w.column}` : w.table;
    if (w.column ? columns.has(part) : tables.has(part)) continue;
    by.set(w.migration, [...new Set([...(by.get(w.migration) || []), part])]);
  }
  const value = [...by].map(([migration, missing]) => ({ migration, missing }));
  last = { at: now, value };
  return value;
}
