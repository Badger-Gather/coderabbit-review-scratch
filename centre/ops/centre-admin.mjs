#!/usr/bin/env node
/* Centre console admin accounts, the operator's side (Connect
 * multi-organisation Phase 5).
 *
 *   node centre/ops/centre-admin.mjs add --name "Pat Platform" --email pat@example.org [--home <dir>]
 *   node centre/ops/centre-admin.mjs list [--home <dir>]
 *   node centre/ops/centre-admin.mjs revoke --email pat@example.org [--home <dir>]
 *
 * Creating an admin generates their starting password here, once. It goes
 * only into the admin's own credential file — mode 0600, in the centre
 * home, outside the repository — which the operator hands to the admin
 * directly. This command prints the file's path; it never prints a
 * password, and the console's database holds only the password's hash. The
 * admin replaces the starting password at first sign-in (the console
 * refuses everything else until they do) and enrols their own passkey from
 * inside the console. There are no admin signing keys: the centre signs
 * with its own key (lib/centre-key.mjs), and an admin authorises an act by
 * verifying it with their passkey. */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { openCentreDb } from "../lib/db.mjs";
import { hashPassword } from "../lib/crypto.mjs";
import { createAdmin, listAdmins, adminByEmail } from "../lib/auth.mjs";
import { audit } from "../lib/audit.mjs";
import { centreHome } from "./centre-key.mjs";

/* The starting password's strength, counted (fix round, after the security
 * review found the first shape at ~26 bits): eight words drawn from a
 * 64-word list carry 6 bits each (48), and a four-digit number drawn from
 * 1000–9999 carries ~13 more — about 61 bits in all, above the 50-bit floor
 * the review set. Every draw is crypto.randomInt; nothing here is seeded
 * or derived. */
const WORDS = ["maple", "harbor", "cedar", "meadow", "cobalt", "willow", "summit", "lantern",
  "orchard", "velvet", "juniper", "marble", "saffron", "tundra", "walnut", "zephyr",
  "amber", "birch", "clover", "dune", "ember", "fern", "granite", "hazel",
  "iris", "jasper", "kelp", "linden", "mosaic", "nickel", "onyx", "poplar",
  "quartz", "rowan", "sorrel", "thistle", "umber", "violet", "walrus", "yarrow",
  "zinc", "alder", "basalt", "cinder", "damson", "elder", "flint", "garnet",
  "hemlock", "indigo", "kalmia", "kestrel", "laurel", "magnet", "nettle", "obsidian",
  "pepper", "quill", "russet", "sable", "timber", "ursine", "vesper", "wisteria"];
const startingPassword = () => {
  const pick = () => WORDS[crypto.randomInt(WORDS.length)];
  return `${pick()}-${pick()}-${pick()}-${pick()}-${pick()}-${pick()}-${pick()}-${pick()}-${crypto.randomInt(1000, 10000)}`;
};

/* The one code path that creates an admin: the CLI below and the Phase 5
 * end-to-end exercise both call it, so the exercise proves the real path. */
export async function createCentreAdmin(db, home, { name, email }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (await adminByEmail(db, cleanEmail)) throw new Error(`an admin with ${cleanEmail} already exists`);
  const password = startingPassword();
  const admin = await createAdmin(db, { name, email: cleanEmail, passwordHash: hashPassword(password) });
  const credDir = path.join(home, "credentials");
  fs.mkdirSync(credDir, { recursive: true });
  const credFile = path.join(credDir, `${cleanEmail.replace(/[^a-z0-9]+/g, "-")}.txt`);
  const text = [
    `Connect centre console — credential file for ${name} <${cleanEmail}>`,
    `Keep this file private. It holds your starting password — nothing else.`,
    `There is no signing key: the console signs with the centre's own key, and`,
    `you verify acts with a passkey you enrol after signing in.`,
    ``,
    `Starting password: ${password}`,
    ``,
  ].join("\n");
  fs.writeFileSync(credFile, text, { mode: 0o600 });
  fs.chmodSync(credFile, 0o600);
  return { admin, credFile };
}

export function readStartingPassword(credFile) {
  const m = /^Starting password: (.+)$/m.exec(fs.readFileSync(credFile, "utf8"));
  return m ? m[1].trim() : "";
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const home = centreHome(opt("--home"));
  fs.mkdirSync(home, { recursive: true });
  const db = await openCentreDb({ ...process.env, CENTRE_DB_DIR: process.env.CENTRE_DB_DIR || path.join(home, "db") });
  try {
    if (cmd === "add") {
      const name = opt("--name"), email = (opt("--email") || "").toLowerCase();
      if (!name || !email) { console.error("usage: centre-admin.mjs add --name <name> --email <email>"); process.exit(2); }
      const { admin, credFile } = await createCentreAdmin(db, home, { name, email });
      console.log(`admin created: ${admin.name} <${admin.email}>`);
      console.log(`credential file: ${credFile} (mode 0600) — hand it to ${name} directly; it holds the starting password only`);
    } else if (cmd === "list") {
      const { admins } = await listAdmins(db);
      for (const a of admins) console.log(`${a.status.padEnd(8)} ${a.name} <${a.email}>`);
      if (!admins.length) console.log("no centre admins yet");
    } else if (cmd === "revoke") {
      const email = (opt("--email") || "").toLowerCase();
      const row = await adminByEmail(db, email);
      if (!row) { console.error(`no admin with ${email}`); process.exit(1); }
      await db.tx(async (t) => {
        await t.query(`UPDATE centre_admins SET status = 'revoked', revoked_at = NOW(), revoked_by = 'operator-cli' WHERE id = $1`, [row.id]);
        await t.query(`UPDATE centre_sessions SET revoked_at = NOW() WHERE admin_id = $1 AND revoked_at IS NULL`, [row.id]);
      });
      await audit(db, { adminName: "operator-cli", action: "centre.admin_revoked", target: email, details: { name: row.name } });
      console.log(`revoked: ${row.name} <${email}> — their sessions are ended and the name can no longer sign in`);
    } else {
      console.error("usage: centre-admin.mjs add|list|revoke ...");
      process.exit(2);
    }
  } finally {
    await db.close();
  }
}
