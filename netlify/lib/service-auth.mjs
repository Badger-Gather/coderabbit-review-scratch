/* Signed server-to-server requests (docs/contracts/SERVICE-API.md §1).
 *
 *   signature = base64url(HMAC-SHA256(secret, ts \n nonce \n METHOD \n path \n hex(sha256(body))))
 *
 * Used in both directions: Apps Script → SPILL (verifyServiceRequest) and SPILL → intranet
 * (signHeaders). Timestamps must be within five minutes; a nonce is accepted once.
 */

import { hmacB64u, sha256Hex, safeEqual, randomToken } from "./crypto.mjs";

export const SKEW_SECONDS = 300;

export function signatureBase(ts, nonce, method, path, body) {
  return `${ts}\n${nonce}\n${String(method).toUpperCase()}\n${path}\n${sha256Hex(body || "")}`;
}

export function signHeaders({ keyId, secret, method = "POST", path, body, now = Date.now() }) {
  const ts = String(Math.floor(now / 1000));
  const nonce = randomToken(16);
  return {
    "x-spill-key-id": keyId,
    "x-spill-timestamp": ts,
    "x-spill-nonce": nonce,
    "x-spill-signature": hmacB64u(secret, signatureBase(ts, nonce, method, path, body)),
  };
}

/* Returns { keyId, scopes, nonce, ts } when the signature, key and clock check out, or null. Touches nothing. */
export function signedBy({ headers, method, path, body, keys, now = Date.now() }) {
  const get = (k) => (headers.get ? headers.get(k) : headers[k]) || "";
  const keyId = get("x-spill-key-id");
  const ts = get("x-spill-timestamp");
  const nonce = get("x-spill-nonce");
  const sig = get("x-spill-signature");
  const key = keys[keyId];
  if (!key || !/^\d{9,11}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !sig) return null;
  if (Math.abs(now / 1000 - Number(ts)) > SKEW_SECONDS) return null;
  const expected = hmacB64u(key.secret, signatureBase(ts, nonce, method, path, body));
  if (!safeEqual(expected, sig)) return null;
  return { keyId, scopes: key.scopes, nonce, ts };
}

/* Returns { keyId, scopes } or null. `keys` = { id: {secret, scopes} }. Records the nonce. */
export async function verifyServiceRequest(db, request) {
  const who = signedBy(request);
  if (!who) return null;
  const r = await db.query(`INSERT INTO service_nonces (key_id, nonce) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING nonce`, [who.keyId, who.nonce]);
  if (!r.rows.length) return null;
  return { keyId: who.keyId, scopes: who.scopes };
}
