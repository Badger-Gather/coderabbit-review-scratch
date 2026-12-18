#!/usr/bin/env node
/* Console admin accounts, the operator's side (multi-campus Phase 5, W1).
 *
 *   node ops/console-admin.mjs add --name "Pat Platform" --email pat@example.org [--home <dir>]
 *   node ops/console-admin.mjs list [--home <dir>]
 *   node ops/console-admin.mjs revoke --email pat@example.org [--home <dir>]
 *
 * Creating an admin generates their starting password here, once. It goes
 * only into the admin's own credential file — mode 0600, in the console
 * home, outside the repository — which the operator hands to the admin
 * directly. This command prints the file's path; it never prints a
 * password, and the console's database never holds one. The admin replaces
 * the starting password at first sign-in (the console refuses everything
 * else until they do) and enrols their own passkey from inside the console.
 *
 * There are no admin signing keys any more (Nicholas's ruling, 21 November
 * 2026): until then this command also generated each admin's Ed25519
 * keypair and wrote the private half into the credential file. Credential
 * files written before the ruling still hold one — those keys are simply
 * no longer used, by the console or by any campus. The centre signs with
 * its own key now (console/lib/centre-key.mjs); the operator pins the
 * CENTRE's public key into a campus config (centralDisable.centreKey)
 * when a campus is set up. */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { openConsoleDb } from "../console/lib/db.mjs";
import { hashPassword } from "../console/lib/crypto.mjs";
import { createAdmin, listAdmins, adminByEmail, revokeAdmin } from "../console/lib/auth.mjs";
import { audit } from "../console/lib/audit.mjs";

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const home = path.resolve(opt("--home") || process.env.CONSOLE_HOME || path.join(os.homedir(), ".spill-centre"));
fs.mkdirSync(home, { recursive: true });
const db = await openConsoleDb({ ...process.env, CONSOLE_DB_DIR: process.env.CONSOLE_DB_DIR || path.join(home, "db") });

const WORDS = ["maple", "harbor", "cedar", "meadow", "cobalt", "willow", "summit", "lantern", "orchard", "velvet", "juniper", "marble", "saffron", "tundra", "walnut", "zephyr"];
const startingPassword = () => {
  const pick = () => WORDS[crypto.randomInt(WORDS.length)];
  return `${pick()}-${pick()}-${pick()}-${pick()}-${crypto.randomInt(100, 1000)}`;
};

try {
  if (cmd === "add") {
    const name = opt("--name"), email = (opt("--email") || "").toLowerCase();
    if (!name || !email) { console.error("usage: console-admin.mjs add --name <name> --email <email>"); process.exit(2); }
    if (await adminByEmail(db, email)) { console.error(`an admin with ${email} already exists`); process.exit(1); }
    const password = startingPassword();
    const admin = await createAdmin(db, { name, email, passwordHash: hashPassword(password) });
    const credDir = path.join(home, "credentials");
    fs.mkdirSync(credDir, { recursive: true });
    const credFile = path.join(credDir, `${email.replace(/[^a-z0-9]+/g, "-")}.txt`);
    const text = [
      `SPILL centre console — credential file for ${name} <${email}>`,
      `Keep this file private. It holds your starting password — nothing else.`,
      `There is no signing key: the console signs with the centre's own key, and`,
      `you verify acts with a passkey you enrol after signing in.`,
      ``,
      `Starting password: ${password}`,
      ``,
    ].join("\n");
    fs.writeFileSync(credFile, text, { mode: 0o600 });
    fs.chmodSync(credFile, 0o600);
    console.log(`admin created: ${admin.name} <${admin.email}>`);
    console.log(`credential file: ${credFile} (mode 0600) — hand it to ${name} directly; it holds the starting password only`);
  } else if (cmd === "list") {
    const { admins } = await listAdmins(db);
    for (const a of admins) console.log(`${a.status.padEnd(8)} ${a.name} <${a.email}>`);
    if (!admins.length) console.log("no console admins yet");
  } else if (cmd === "revoke") {
    const email = (opt("--email") || "").toLowerCase();
    const row = await adminByEmail(db, email);
    if (!row) { console.error(`no admin with ${email}`); process.exit(1); }
    await db.tx(async (t) => {
      await t.query(`UPDATE console_admins SET status = 'revoked', revoked_at = NOW(), revoked_by = 'operator-cli' WHERE id = $1`, [row.id]);
      await t.query(`UPDATE console_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`, [row.id]);
    });
    await audit(db, { adminName: "operator-cli", action: "console.admin_revoked", target: email, details: { name: row.name } });
    console.log(`revoked: ${row.name} <${email}> — their sessions are ended and the name can no longer sign in`);
  } else {
    console.error("usage: console-admin.mjs add|list|revoke ...");
    process.exit(2);
  }
} finally {
  await db.close();
}
