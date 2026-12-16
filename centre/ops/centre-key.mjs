#!/usr/bin/env node
/* The centre's signing key, the operator's side (Connect multi-organisation
 * Phase 5).
 *
 *   node centre/ops/centre-key.mjs [--home <dir>] [--force]
 *
 * An existing key file is refused, never overwritten, unless --force says
 * the rotation is deliberate.
 *
 * Generates the centre's one Ed25519 keypair. The private JWK is written
 * ONLY to the centre home (default ~/.connect-centre, or CENTRE_HOME),
 * mode 0600, outside the repository — the operator copies its value into
 * the console site's CENTRE_SIGNING_KEY environment setting by hand. This
 * command prints ONLY the public half, in the raw base64url form an
 * instance's config pins (centre.publicKey). The private key never enters
 * the repository, the database, a page, or a log. */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import url from "node:url";
import { publicKeyXFromPrivateJwk } from "../lib/crypto.mjs";

export function centreHome(optHome) {
  return path.resolve(optHome || process.env.CENTRE_HOME || path.join(os.homedir(), ".connect-centre"));
}

export function generateCentreKeypair() {
  const pair = crypto.generateKeyPairSync("ed25519");
  const privateJwk = pair.privateKey.export({ format: "jwk" });
  return { privateJwk, publicX: publicKeyXFromPrivateJwk(privateJwk) };
}

export function writeCentrePrivateKey(home, privateJwk, { force = false } = {}) {
  /* The centre home is the operator's alone: created mode 0700, and the
   * mode is set again so a home that already existed loosely is tightened. */
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.chmodSync(home, 0o700);
  const file = path.join(home, "centre-signing-key.json");
  /* An existing centre private key is never overwritten in passing (fix
   * round): replacing it silently would unpin every instance that trusts
   * the old key and strand the disables it signed. Rotation is a named
   * act — the explicit force flag — never a side effect of a re-run. */
  if (!force && fs.existsSync(file)) {
    throw new Error(`a centre private key already exists at ${file}; refusing to overwrite it (pass --force to rotate the centre key deliberately)`);
  }
  fs.writeFileSync(file, JSON.stringify(privateJwk), { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return file;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--home");
  const home = centreHome(i >= 0 ? args[i + 1] : null);
  const { privateJwk, publicX } = generateCentreKeypair();
  const file = writeCentrePrivateKey(home, privateJwk, { force: args.includes("--force") });
  console.log(`centre private key written to ${file} (mode 0600) — set it as CENTRE_SIGNING_KEY on the console site; it is not printed here`);
  console.log(`centre public key (pin this in an instance config's centre.publicKey): ${publicX}`);
}
