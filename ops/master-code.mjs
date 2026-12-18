#!/usr/bin/env node
/* Mint or revoke a master admin one-time code against an instance's database — the operator's
 * half of the route that replaced SPILL_MASTER_PASSWORD (owner's ruling, 28 November 2026;
 * netlify/lib/master-codes.mjs, migration 079).
 *
 *   node ops/master-code.mjs <account> activation   first sign-in: the account has no row yet;
 *                                                   the holder chooses their own password as
 *                                                   they spend the code. Good for 7 days.
 *   node ops/master-code.mjs <account> recovery     a forgotten password: spending the code
 *                                                   sets a new one. Good for 24 hours.
 *   node ops/master-code.mjs <account> revoke       end every unspent code for the account.
 *
 * The database is SPILL_DATABASE_URL (or DATABASE_URL / NETLIFY_DB_URL), as in ops/migrate.mjs;
 * the migrations run first, as there, so the code table exists. The code itself is printed
 * once, here, and never stored anywhere but as a hash in the instance's database: hand it to
 * the account's holder directly, never by email in clear — the provisioning runbook's rule for
 * the credential it replaces. Issuing and revoking are written to the instance's audit log
 * (actor "system", via "ops/master-code"), and spending is audited by the door itself.
 *
 * Whoever can run this holds the instance's recovery authority — the same hands that used to
 * set a new starting password and redeploy. Nothing here widens that: no network door is
 * opened, and the code travels out of band, from the operator to the holder.
 */

import pg from "pg";
import { migrationFiles, migrate, makePgAdapter } from "../netlify/lib/db.mjs";
import { seedCampusSettings } from "../netlify/lib/campus-seed.mjs";
import { mintMasterCode, endMasterCodes, ACTIVATION_TTL_HOURS, RECOVERY_TTL_HOURS } from "../netlify/lib/master-codes.mjs";
import { audit } from "../netlify/lib/audit.mjs";
import { sha256Hex } from "../netlify/lib/crypto.mjs";

const [accountRaw, purpose] = process.argv.slice(2);
const account = String(accountRaw || "").trim().toLowerCase();
if (!account || !["activation", "recovery", "revoke"].includes(purpose || "")) {
  console.error("usage: node ops/master-code.mjs <account> activation|recovery|revoke");
  process.exit(2);
}
/* The audit log is non-identifying by construction: the target is the account's subject
 * hash (the rate-limit subject), never the account name. */
const subject = sha256Hex(`master:${account}`).slice(0, 24);
const url = process.env.SPILL_DATABASE_URL || process.env.DATABASE_URL || process.env.NETLIFY_DB_URL;
if (!url) { console.error("No SPILL_DATABASE_URL / DATABASE_URL / NETLIFY_DB_URL set — nowhere to mint the code."); process.exit(2); }

const pool = new pg.Pool({ connectionString: url, max: 1, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: true } });
try {
  const db = makePgAdapter(pool);
  await migrate(db);
  await seedCampusSettings(db);
  if (purpose === "revoke") {
    const n = await endMasterCodes(db, { account, purposes: ["activation", "recovery", "saved"] });
    await audit(db, { actorKind: "system", action: "auth.master_code_revoked", targetType: "master_account", targetId: subject, details: { via: "ops/master-code", ended: n } });
    console.log(`${n} unspent code(s) for ${account} ended.`);
  } else {
    const row = (await db.query(`SELECT 1 FROM master_accounts WHERE account = $1`, [account])).rows[0];
    if (purpose === "activation" && row) { console.error(`${account} already has an Admin account — an activation code has nothing to do. Use "recovery" for a forgotten password.`); process.exit(1); }
    if (purpose === "recovery" && !row) { console.error(`${account} has no Admin account yet — use "activation" for the first sign-in.`); process.exit(1); }
    const ttlHours = purpose === "activation" ? ACTIVATION_TTL_HOURS : RECOVERY_TTL_HOURS;
    const code = await mintMasterCode(db, { account, purpose, issuedBy: "operator", ttlHours });
    await audit(db, { actorKind: "system", action: "auth.master_code_issued", targetType: "master_account", targetId: subject, details: { via: "ops/master-code", purpose, ttlHours } });
    console.log("");
    console.log(`  ${purpose} code for ${account}:  ${code}`);
    console.log(`  Good for ${ttlHours >= 48 ? `${ttlHours / 24} days` : `${ttlHours} hours`}, works once. Hand it to the account's holder directly, never by email in clear.`);
    console.log(purpose === "activation"
      ? "  They enter it at /portal/a under \"First sign-in with an activation code\", with a password of their own choosing."
      : "  They enter it at /portal/a under \"Forgot your password\", with a new password. It does not sign them in; they sign in with the new password.");
    console.log("");
  }
} finally {
  await pool.end();
}
