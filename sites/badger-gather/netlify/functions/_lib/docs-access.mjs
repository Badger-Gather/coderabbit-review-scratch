// Document-center access tokens (MOCK authentication — see BACKEND.md).
// Sign-in verifies a customer ID + billing email pair against the
// customer registry, the same shape as the invoice lookup, and issues a
// short-lived signed token naming that one customer. List and download
// requests present the token; the functions check the signature and the
// expiry, and then resolve everything against that customer's registry
// entry only.
//
// The signing secret is the mock pipeline's published demonstration
// value unless DOCS_SIGNING_SECRET is set — this token is a rigging
// device for the mock, not a production credential. Production sign-in
// (a real customer account) replaces the sign-in step at wiring time;
// the token check is the seam it plugs into.
import crypto from "node:crypto";
import { hmacHex, MOCK_SIGNING_SECRET } from "./sign.mjs";

const TOKEN_TTL_SECONDS = 2 * 60 * 60;

function secret(env) {
  return env.DOCS_SIGNING_SECRET || env.MOCK_SIGNING_SECRET || MOCK_SIGNING_SECRET;
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a), "utf8");
  const bb = Buffer.from(String(b), "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function issueToken(env, customerId, nowSeconds = Math.floor(Date.now() / 1000)) {
  const payload = Buffer.from(
    JSON.stringify({ sub: customerId, exp: nowSeconds + TOKEN_TTL_SECONDS }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${hmacHex(secret(env), `docs:${payload}`)}`;
}

// Returns the customer id the token names, or null for a missing,
// malformed, forged, or expired token.
export function verifyToken(env, token, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!token || typeof token !== "string") return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  if (!safeEqual(hmacHex(secret(env), `docs:${payload}`), signature)) return null;
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!claims.sub || !claims.exp || claims.exp < nowSeconds) return null;
  return claims.sub;
}
