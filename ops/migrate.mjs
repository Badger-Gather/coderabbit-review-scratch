#!/usr/bin/env node
/* npm run migrate — apply netlify/database/migrations/* to SPILL_DATABASE_URL (or DATABASE_URL).
 * The migrations are idempotent, so running this after Netlify has applied them changes nothing.
 *   node ops/migrate.mjs --list     show what would run */
import pg from "pg";
import { migrationFiles, migrate, makePgAdapter } from "../netlify/lib/db.mjs";
import { seedCampusSettings } from "../netlify/lib/campus-seed.mjs";

const url = process.env.SPILL_DATABASE_URL || process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
const files = migrationFiles();
if (process.argv.includes("--list") || !url) {
  for (const f of files) console.log(f.name);
  if (!url) console.log("No SPILL_DATABASE_URL / DATABASE_URL set — listed only.");
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url, max: 1, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: true } });
try {
  const a = makePgAdapter(pool);
  await migrate(a);
  const seeded = await seedCampusSettings(a);
  console.log(`campus seed (${seeded.campus}): ${seeded.applied.length ? seeded.applied.join(", ") : "nothing new"}`);
  const v = (await a.query("SELECT version FROM spill_schema WHERE id = 1")).rows[0];
  const ran = (await a.query("SELECT name, applied_at FROM spill_migrations ORDER BY name")).rows;
  for (const r of ran) console.log(`${r.name}  ${new Date(r.applied_at).toISOString()}`);
  console.log(`schema version ${v ? v.version : "?"}`);
} finally {
  await pool.end();
}
