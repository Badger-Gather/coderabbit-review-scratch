/* THE PUBLIC WEBSITE — the lock on its server-to-server door. 20 October 2026.
 *
 * badgersupports.org is a separate site, built by its own server, and it reads two narrow lists
 * from here at build time: the public events and the resources a director approved for it
 * (netlify/actions/public.mjs). The public website session asked for them in
 * Admin/Handoffs/Exchange (PUBLIC-EVENTS-EXPORT-2026-10-20, PUBLIC-RESOURCES-AND-WALL-2026-10-20).
 *
 * ONE SECRET, NEVER IN A BROWSER.
 *   PUBLIC_SITE_SERVICE_KEYS  JSON {"<key id>": {"secret": "<≥32 chars>"}} — the public site's
 *                             build signs every request with one of these. Unset means the public
 *                             actions do not exist: they answer exactly like an unknown action.
 *
 * THE SIGNATURE IS BADGER SPILL'S, BYTE FOR BYTE (netlify/lib/spill-service.mjs, which this file
 * reads and never changes): base64url(HMAC-SHA256(secret, ts \n nonce \n POST \n /api \n
 * hex(sha256(raw body)))), carried in x-public-key-id / x-public-timestamp / x-public-nonce /
 * x-public-signature. Its own headers and its own keys, so a SPILL key opens nothing here and a
 * public-site key opens nothing of SPILL's. A timestamp more than five minutes off, a nonce seen
 * before, a wrong key or a wrong signature all fail the same way, and the failure is never described.
 *
 * The nonces share SPILL's table (migration 027) under a `public-site:` key id, so the two doors
 * can never spend each other's nonce and no new table is needed, and they are spent by SPILL's own
 * spendNonce, which keeps them an hour. The row is a random string, and names nobody (iron rule 5).
 */

import crypto from "node:crypto";
import { SKEW_SECONDS, safeEqual, signatureBase, spendNonce } from "./spill-service.mjs";

const hmacB64u = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");

/* Re-read on every call, so a rotated variable needs no code change. A key whose secret is
   shorter than 32 characters is ignored rather than trusted. */
export function publicKeys() {
  let parsed = {};
  try { parsed = JSON.parse(process.env.PUBLIC_SITE_SERVICE_KEYS || "{}") || {}; } catch { parsed = {}; }
  const out = {};
  for (const [id, v] of Object.entries(parsed)) {
    if (v && typeof v.secret === "string" && v.secret.length >= 32) out[id] = v.secret;
  }
  return out;
}

/* Is this a genuine, fresh signature from the public site's server? Returns {keyId, nonce}, or null for every kind of
   failure, without the database — the router asks it first (XSEC-3, 25 October 2026; spill-service.mjs › spillSigned
   says why). It does not spend the nonce. `rawBody` is the exact text the router read. */
export function publicSigned(req, rawBody, now = Date.now()) {
  const keys = publicKeys();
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

/* Is this a genuine, fresh, never-seen request from the public site's build? Returns the key id,
   or "" for every kind of failure. `rawBody` is the exact text the router read. */
export async function verifyPublicCall(req, rawBody, now = Date.now()) {
  const ok = publicSigned(req, rawBody, now);
  if (!ok) return "";
  /* Spent only after the signature checks out, so nobody can fill the table with junk — and spent as a check-in, so
     the build's read of the events leaves every quiet note good (spill-service.mjs › spendNonce). */
  return (await spendNonce("public-site:" + ok.keyId, ok.nonce)) ? ok.keyId : "";
}
