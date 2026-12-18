/* BADGER SPILL — the lock on the intranet's server-to-server door. 7 October 2026.
 *
 * Badger SPILL (badgerspill.org) is a separate site with its own server. It signs in its
 * Student Supporters THROUGH this intranet and reads a narrow, approved slice of it: who holds a
 * SPILL role, whether their account is active, and the resources Wellness & Support has approved
 * for SPILL. The wire contract is docs/contracts/INTRANET-API.md in the badger-spill repository.
 *
 * TWO SECRETS, NEITHER IN A BROWSER.
 *   SPILL_SERVICE_KEYS  JSON {"<key id>": {"secret": "<≥32 chars>"}} — SPILL signs every
 *                       server-to-server request with one of these. Unset means the SPILL actions
 *                       do not exist (they answer exactly like an unknown action), the shape
 *                       `ingestNewsletter` and `bootstrap` already use.
 *   SPILL_SSO_SECRET    ≥32 chars — this site signs the identity assertion it hands SPILL.
 *   SPILL_SSO_CLIENTS   JSON {"badger-spill": {"redirect": ["https://badgerspill.org/api/auth/callback"]}}
 *                       — the only places a sign-in code may be sent.
 *
 * THE SIGNATURE (contract §1, identical on both sides so it cannot drift):
 *   base64url(HMAC-SHA256(secret, ts \n nonce \n POST \n /api \n hex(sha256(raw body))))
 * carried in x-spill-key-id / x-spill-timestamp / x-spill-nonce / x-spill-signature. A timestamp
 * more than five minutes off, a nonce seen before, a wrong key or a wrong signature all fail the
 * same way, and the failure is never described to the caller.
 *
 * NOTHING HERE RECORDS WHO DID WHAT (iron rule 5). The nonce table remembers a random string for
 * an hour so a captured request cannot be replayed; it names nobody.
 */

import crypto from "node:crypto";
import { sql } from "./db.mjs";

export const SKEW_SECONDS = 300;
const NONCE_HOURS = 1;

/* Canonical JSON: keys sorted recursively, no whitespace, undefined dropped. The assertion is
   signed over THIS text, and SPILL re-derives the same text to check it. */
export function canonicalJson(value) {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    if (value instanceof Date) return JSON.stringify(value.toISOString());
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}

const sha256Hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const sha256B64u = (s) => crypto.createHash("sha256").update(s).digest("base64url");
const hmacB64u = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ""), "utf8");
  const y = Buffer.from(String(b ?? ""), "utf8");
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

export function signatureBase(ts, nonce, method, path, body) {
  return `${ts}\n${nonce}\n${String(method).toUpperCase()}\n${path}\n${sha256Hex(body || "")}`;
}

/* The configured keys, re-read on every call so a rotated variable needs no code change. A key
   whose secret is shorter than 32 characters is ignored rather than trusted. */
export function serviceKeys() {
  let parsed = {};
  try { parsed = JSON.parse(process.env.SPILL_SERVICE_KEYS || "{}") || {}; } catch { parsed = {}; }
  const out = {};
  for (const [id, v] of Object.entries(parsed)) {
    if (v && typeof v.secret === "string" && v.secret.length >= 32) out[id] = v.secret;
  }
  return out;
}

export function ssoSecret() {
  const s = String(process.env.SPILL_SSO_SECRET || "");
  return s.length >= 32 ? s : "";
}

/* {client: [allowed redirect, …]} — a redirect is accepted only by exact match. */
export function ssoClients() {
  let parsed = {};
  try { parsed = JSON.parse(process.env.SPILL_SSO_CLIENTS || "{}") || {}; } catch { parsed = {}; }
  const out = {};
  for (const [id, v] of Object.entries(parsed)) {
    const list = v && (Array.isArray(v.redirect) ? v.redirect : [v.redirect]);
    const ok = (list || []).map(String).filter((u) => /^https:\/\/[^\s"'<>#]+$/.test(u) || /^http:\/\/localhost(:\d+)?\/[^\s"'<>#]*$/.test(u));
    if (ok.length) out[id] = ok;
  }
  return out;
}

/* Is this a genuine, fresh, never-seen SPILL request? Returns the key id, or "" for every kind of
   failure. `rawBody` is the exact text the router read — the signature covers bytes, not a
   re-serialised object. */
export async function verifySpillCall(req, rawBody, now = Date.now()) {
  const keys = serviceKeys();
  if (!Object.keys(keys).length) return "";
  const h = (k) => String((req && req.headers && req.headers.get(k)) || "");
  const keyId = h("x-spill-key-id");
  const ts = h("x-spill-timestamp");
  const nonce = h("x-spill-nonce");
  const sig = h("x-spill-signature");
  const secret = Object.prototype.hasOwnProperty.call(keys, keyId) ? keys[keyId] : "";
  if (!secret || !/^\d{9,11}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !sig) return "";
  if (Math.abs(now / 1000 - Number(ts)) > SKEW_SECONDS) return "";
  let path = "/api";
  try { path = new URL(req.url).pathname; } catch { path = "/api"; }
  const expected = hmacB64u(secret, signatureBase(ts, nonce, "POST", path, rawBody));
  if (!safeEqual(expected, sig)) return "";
  /* The nonce is spent only AFTER the signature checks out, so nobody can fill this table with
     junk. One bounded sweep rides each genuine call; the table holds an hour of random strings. */
  const fresh = await sql`
    INSERT INTO spill_service_nonces (key_id, nonce) VALUES (${keyId}, ${nonce})
    ON CONFLICT DO NOTHING RETURNING nonce`;
  if (!fresh.length) return "";
  await sql`DELETE FROM spill_service_nonces WHERE seen_at < NOW() - (${NONCE_HOURS} * INTERVAL '1 hour')`;
  return keyId;
}

export function signAssertion(assertion) {
  const secret = ssoSecret();
  if (!secret) return "";
  return hmacB64u(secret, canonicalJson(assertion));
}

export const codeHash = (code) => sha256Hex(`spill-sso:${String(code || "")}`);
export const newCode = () => crypto.randomBytes(32).toString("base64url");
