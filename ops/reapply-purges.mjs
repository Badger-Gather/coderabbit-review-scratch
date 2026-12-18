#!/usr/bin/env node
/* Reapply identity-mapping purges after a database restore, BEFORE the site is reopened.
 *
 *   SPILL_MAINTENANCE=1 must be set on the site while this runs (no requests are served).
 *   node ops/reapply-purges.mjs --ledger purge-ledger.csv            dry run: what would be purged
 *   node ops/reapply-purges.mjs --ledger purge-ledger.csv --apply    purge and tombstone
 *
 * The ledger is the identity workbook's "Purge Ledger" tab exported as CSV (or the JSON from the
 * identity.ledger op). Only SPILL IDs are read from it. Database: SPILL_DATABASE_URL. Identity keys
 * are not needed — purging removes ciphertext; it never decrypts. */
import fs from "node:fs";
import pg from "pg";
import { makePgAdapter, useAdapter, tx } from "../netlify/lib/db.mjs";
import { purgeIdentity, enforceTombstones } from "../netlify/lib/identity.mjs";

const args = process.argv.slice(2);
const file = args[args.indexOf("--ledger") + 1];
const apply = args.includes("--apply");
const url = process.env.SPILL_DATABASE_URL || process.env.DATABASE_URL;
if (!file || !fs.existsSync(file) || !url) { console.error("usage: SPILL_DATABASE_URL=… node ops/reapply-purges.mjs --ledger <csv|json> [--apply]"); process.exit(2); }
const raw = fs.readFileSync(file, "utf8");
const ids = new Set();
if (/^\s*[[{]/.test(raw)) {
  const j = JSON.parse(raw);
  for (const p of j.purges || j) for (const s of p.spillIds || []) ids.add(String(s));
} else {
  for (const m of raw.matchAll(/[A-Z][A-Z0-9]*-\d{3,}/g)) ids.add(m[0]);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
useAdapter(makePgAdapter(pool));
try {
  const result = await tx(async (db) => {
    const rows = (await db.query(`SELECT c.id, c.spill_id, si.purged_at FROM cases c LEFT JOIN identity.submitter_identities si ON si.case_id = c.id WHERE c.spill_id = ANY($1)`, [[...ids]])).rows;
    const todo = rows.filter((r) => !r.purged_at);
    const missing = [...ids].filter((id) => !rows.some((r) => r.spill_id === id));
    if (apply && todo.length) {
      const rec = (await db.query(`INSERT INTO identity_purges (performed_by, selection, case_count, preview_hash, origin, note) VALUES (NULL, $1, $2, 'restore', 'restore', 'reapplied from the Purge Ledger after a restore') RETURNING id`,
        [JSON.stringify({ restore: true }), todo.length])).rows[0];
      for (const r of todo) {
        await purgeIdentity(db, r.id, rec.id, r.spill_id);
        await db.query(`UPDATE recipient_invitations SET revoked_at = NOW() WHERE case_id = $1 AND revoked_at IS NULL`, [r.id]);
        await db.query(`UPDATE recipient_sessions SET revoked_at = NOW() WHERE case_id = $1 AND revoked_at IS NULL`, [r.id]);
      }
    }
    const reenforced = apply ? await enforceTombstones(db) : 0;
    return { ledgerIds: ids.size, alreadyPurged: rows.length - todo.length, toPurge: todo.map((r) => r.spill_id), notInDatabase: missing, reenforced, applied: apply };
  });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await pool.end();
}
