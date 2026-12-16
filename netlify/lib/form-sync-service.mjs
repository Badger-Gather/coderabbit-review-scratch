/* THE FORM SYNC SCRIPT — the lock on its server-to-server door. 15 November 2026.
 *
 * The Apps Script bound to the EXEC: Administration workbook (apps-script/form-sync/) pushes
 * onboarding and application form responses here. It is a third caller at a signed door, so it
 * gets a third keyring, exactly as the public website got its own beside Badger SPILL's
 * (netlify/lib/public-service.mjs, whose header tells the whole story): the signature scheme
 * is SPILL's, byte for byte — base64url(HMAC-SHA256(secret, ts \n nonce \n POST \n /api \n
 * hex(sha256(raw body)))) — carried in the same x-public-* headers, but the keys live in
 * FORM_SYNC_SERVICE_KEYS and the nonces are spent under the `form-sync:` prefix, so a key
 * for one door opens nothing at another.
 *
 * Unset keyring means the door does not exist: formSyncPush answers exactly like an unknown
 * action. A key whose secret is shorter than 32 characters is ignored rather than trusted.
 */

import crypto from "node:crypto";
import { SKEW_SECONDS, safeEqual, signatureBase, spendNonce } from "./spill-service.mjs";

const hmacB64u = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");

/* Re-read on every call, so a rotated variable needs no code change. */
export function formSyncKeys() {
  let parsed = {};
  try { parsed = JSON.parse(process.env.FORM_SYNC_SERVICE_KEYS || "{}") || {}; } catch { parsed = {}; }
  const out = {};
  for (const [id, v] of Object.entries(parsed)) {
    if (v && typeof v.secret === "string" && v.secret.length >= 32) out[id] = v.secret;
  }
  return out;
}

/* Is this a genuine, fresh signature from the form sync script? Returns {keyId, nonce}, or
 * null for every kind of failure, without the database — the same contract publicSigned
 * keeps. It does not spend the nonce. */
export function formSyncSigned(req, rawBody, now = Date.now()) {
  const keys = formSyncKeys();
  if (!Object.keys(keys).length) return null;
  const h = (k) => String((req && req.headers && req.headers.get(k)) || "");
  const keyId = h("x-public-key-id");
  const ts = h("x-public-timestamp");
  const nonce = h("x-public-nonce");
  const sig = h("x-public-signature");
  const secret = Object.prototype.hasOwnProperty.call(keys, keyId) ? keys[keyId] : "";
  if (!secret || !/^\d{9,11}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !sig) return null;
  if (Math.abs(now / 1000 - Number(ts)) > SKEW_SECONDS) return null;
  let path = "/api";
  try { path = new URL(req.url).pathname; } catch { path = "/api"; }
  const expected = hmacB64u(secret, signatureBase(ts, nonce, "POST", path, rawBody));
  if (!safeEqual(expected, sig)) return null;
  return { keyId, nonce };
}

/* Is this a genuine, fresh, never-seen request from the form sync script? Returns the key
 * id, or "" for every kind of failure. The nonce is spent only after the signature checks
 * out, under this door's own prefix in the shared nonce table. */
export async function verifyFormSyncCall(req, rawBody, now = Date.now()) {
  const ok = formSyncSigned(req, rawBody, now);
  if (!ok) return "";
  return (await spendNonce("form-sync:" + ok.keyId, ok.nonce)) ? ok.keyId : "";
}
