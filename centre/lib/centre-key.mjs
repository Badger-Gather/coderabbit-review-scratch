/* The centre's own signing key (Nicholas's ruling, 21 November 2026). Since
 * the passkey change, no admin holds a signing key: the console holds ONE
 * centre key, server-side, in its environment — CENTRE_SIGNING_KEY, the
 * private JWK as JSON — and signs an instruction only inside a request that
 * has just passed the authorising admin's passkey step-up (passkeys.mjs).
 * Instances pin the centre's public half in their organisation config
 * (centralDisable.centreKey) and verify against it; the signed payload
 * still names the authorising admin, and the instance's audit records who
 * authorised the act, exactly as it did when the signature was the admin's
 * own. The private key never enters the repository, the database, a page,
 * or a log: this module reads it from the environment at signing time and
 * hands the JWK to the signer in memory. Absent or malformed, every signed
 * act refuses — the console fails closed rather than improvising a key. */

import { publicKeyXFromPrivateJwk } from "./crypto.mjs";
import { CentreError } from "./auth.mjs";
import { txt } from "./text.mjs";

export function centrePrivateJwk(env = process.env) {
  const raw = String(env.CENTRE_SIGNING_KEY || "").trim();
  let jwk = null;
  if (raw) { try { jwk = JSON.parse(raw); } catch { jwk = null; } }
  if (!publicKeyXFromPrivateJwk(jwk)) {
    throw new CentreError("centre.centre_key_missing", txt("centre.keyMissing"), 500);
  }
  return jwk;
}

/* The centre's public half, in the raw base64url form organisation configs pin —
 * what the operator copies into a organisation config when an instance is set up. */
export function centrePublicX(env = process.env) {
  return publicKeyXFromPrivateJwk(centrePrivateJwk(env));
}
