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
import { sql, asCheckIn } from "./db.mjs";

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

/* Is this a genuine, fresh SPILL signature? Returns {keyId, nonce}, or null for every kind of failure, and reads
   nothing but the variable and the request, so the router can ask it before anything wakes the database (XSEC-3,
   25 October 2026: an unsigned call used to be counted in SPILL's own bucket, and sixty of them a minute shut the
   real server out; netlify/lib/ratelimit.mjs › SERVICE_BUCKETS). It does NOT spend the nonce: a replay inside the
   five minutes passes this and is refused by verifySpillCall() below. `rawBody` is the exact text the router read —
   the signature covers bytes, not a re-serialised object. */
export function spillSigned(req, rawBody, now = Date.now()) {
  const keys = serviceKeys();
  if (!Object.keys(keys).length) return null;
  const h = (k) => String((req && req.headers && req.headers.get(k)) || "");
  const keyId = h("x-spill-key-id");
  const ts = h("x-spill-timestamp");
  const nonce = h("x-spill-nonce");
  const sig = h("x-spill-signature");
  const secret = Object.prototype.hasOwnProperty.call(keys, keyId) ? keys[keyId] : "";
  if (!secret || !/^\d{9,11}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !sig) return null;
  if (Math.abs(now / 1000 - Number(ts)) > SKEW_SECONDS) return null;
  let path = "/api";
  try { path = new URL(req.url).pathname; } catch { path = "/api"; }
  const expected = hmacB64u(secret, signatureBase(ts, nonce, "POST", path, rawBody));
  if (!safeEqual(expected, sig)) return null;
  return { keyId, nonce };
}

/* Is this a genuine, fresh, never-seen SPILL request? Returns the key id, or "" for every kind of
   failure. The signature is spillSigned()'s; this adds the one check that needs the database. */
export async function verifySpillCall(req, rawBody, now = Date.now()) {
  const ok = spillSigned(req, rawBody, now);
  if (!ok) return "";
  /* The nonce is spent only AFTER the signature checks out, so nobody can fill this table with
     junk. One bounded sweep rides each genuine call; the table holds an hour of random strings.
     Spent as a check-in (db.mjs › asCheckIn, 24 October 2026): no timer's next call finds anything
     different for it, and counted as a change it spoiled every quiet note, so each signed read —
     SPILL's or the public site's, which spends its nonce here too — woke the database for the next
     three timer calls as well as its own. A signed call that changes something still spoils them. */
  return (await spendNonce(ok.keyId, ok.nonce)) ? ok.keyId : "";
}

/* Shared with public-service.mjs, which keys its nonces "public-site:<id>" in the same table. */
export async function spendNonce(keyId, nonce) {
  return asCheckIn(async () => {
    /* One statement (burn hunt round 3): the sweep rode every genuine call as a second
       statement, deleting rows an hour old that the same statement can clear beside the
       insert that proves the nonce fresh. */
    const fresh = await sql`
      WITH spent AS (
        INSERT INTO spill_service_nonces (key_id, nonce) VALUES (${keyId}, ${nonce})
        ON CONFLICT DO NOTHING RETURNING nonce),
      swept AS (
        DELETE FROM spill_service_nonces
         WHERE seen_at < NOW() - (${NONCE_HOURS} * INTERVAL '1 hour')
           AND EXISTS (SELECT 1 FROM spent))
      SELECT nonce FROM spent`;
    return fresh.length > 0;
  });
}

/* H-C6 (the Connect half of SPILL's H-S3), rebuilt 28 November 2026 — THE ALGORITHM IS
   PINNED, AND IT IS A SHARED-SECRET HMAC TODAY. The assertion is HMAC-SHA256 over
   canonicalJson(assertion) under SPILL_SSO_SECRET (the public door's signPublicAssertion
   is the same construction under PUBLIC_SSO_SECRET). There is no algorithm field and no
   negotiation: this function is the only signer, SPILL's verifier recomputes exactly
   this and refuses any answer claiming another algorithm, and a value naming any other
   algorithm is not a thing either side can produce or accept. Nicholas ruled 23 November
   2026: keep the pin on the method Connect uses now. Moving to a pinned asymmetric
   algorithm (EdDSA/ES256) with kid rotation is a coordinated three-repo change (Connect
   signs; SPILL and the public site verify) and is NOT done here — changing the signer
   alone would break both doors. */
export const SSO_ASSERTION_ALG = "HS256";
export function signAssertion(assertion) {
  const secret = ssoSecret();
  if (!secret) return "";
  return hmacB64u(secret, canonicalJson(assertion));
}

export const codeHash = (code) => sha256Hex(`spill-sso:${String(code || "")}`);
export const newCode = () => crypto.randomBytes(32).toString("base64url");
