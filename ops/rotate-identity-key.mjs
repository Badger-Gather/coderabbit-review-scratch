#!/usr/bin/env node
/* Re-encrypt every active identity mapping under the ACTIVE encryption key, so an old key can be
 * retired. Needs SPILL_DATABASE_URL and SPILL_IDENTITY_ENC_KEYS containing BOTH the old and the new
 * key, with SPILL_IDENTITY_ENC_ACTIVE naming the new one. Dry run unless --apply. Addresses are never
 * printed. Sealed private links waiting in the mail queue are re-sealed the same way. */
import pg from "pg";
import { config } from "../netlify/lib/config.mjs";
import { encrypt, decrypt, keyIdOf } from "../netlify/lib/crypto.mjs";

const apply = process.argv.includes("--apply");
const url = process.env.SPILL_DATABASE_URL || process.env.DATABASE_URL;
const c = config();
if (!url || !c.identityEncKeys[c.identityEncActive]) { console.error("set SPILL_DATABASE_URL, SPILL_IDENTITY_ENC_KEYS (old + new) and SPILL_IDENTITY_ENC_ACTIVE (new)"); process.exit(2); }
const pool = new pg.Pool({ connectionString: url, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const rows = (await client.query(`SELECT case_id, email_enc FROM identity.submitter_identities WHERE purged_at IS NULL AND email_enc IS NOT NULL FOR UPDATE`)).rows;
  let moved = 0, unreadable = 0;
  for (const r of rows) {
    if (keyIdOf(r.email_enc) === c.identityEncActive) continue;
    let plain;
    try { plain = decrypt(c.identityEncKeys, r.email_enc); } catch { unreadable++; continue; }
    moved++;
    if (apply) await client.query(`UPDATE identity.submitter_identities SET email_enc = $2, enc_key_version = $3 WHERE case_id = $1`, [r.case_id, encrypt(c.identityEncKeys, c.identityEncActive, plain), c.identityEncActive]);
  }
  const queued = (await client.query(`SELECT id, render_spec->>'sealed' AS sealed FROM outbound_messages WHERE render_spec ? 'sealed' FOR UPDATE`)).rows;
  let resealed = 0;
  for (const m of queued) {
    if (keyIdOf(m.sealed) === c.identityEncActive) continue;
    let plain;
    try { plain = decrypt(c.identityEncKeys, m.sealed); } catch { unreadable++; continue; }
    resealed++;
    if (apply) await client.query(`UPDATE outbound_messages SET render_spec = jsonb_set(render_spec, '{sealed}', to_jsonb($2::text)) WHERE id = $1`, [m.id, encrypt(c.identityEncKeys, c.identityEncActive, plain)]);
  }
  await client.query(apply ? "COMMIT" : "ROLLBACK");
  console.log(JSON.stringify({ active: c.identityEncActive, checked: rows.length, reencrypted: moved, resealedQueuedLinks: resealed, unreadableWithGivenKeys: unreadable, applied: apply }));
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
  await pool.end();
}
