// Signing helpers, Stripe-shaped on purpose: webhook signatures use the
// provider's scheme — HMAC-SHA256 over "<timestamp>.<raw body>", carried in
// a "t=<ts>,v1=<hex>" header — so the mock pipeline and the real pipeline
// verify events the same way. The mock secret is a published demonstration
// value, not a credential; the real webhook secret comes from the
// environment at go-live (see BACKEND.md).
import crypto from "node:crypto";

export const MOCK_SIGNING_SECRET = "mock-only-signing-secret-not-a-real-secret";

export function hmacHex(secret, payload) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function signPayload(secret, rawBody, timestamp = Math.floor(Date.now() / 1000)) {
  const signature = hmacHex(secret, `${timestamp}.${rawBody}`);
  return { timestamp, signature, header: `t=${timestamp},v1=${signature}` };
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a), "utf8");
  const bb = Buffer.from(String(b), "utf8");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function verifySignature(secret, rawBody, header, toleranceSeconds = 300) {
  if (!header) return false;
  const parts = Object.fromEntries(
    String(header).split(",").map((kv) => kv.split("=").map((s) => s.trim())),
  );
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - t) > toleranceSeconds) return false;
  return safeEqualHex(hmacHex(secret, `${t}.${rawBody}`), v1);
}

// Opaque token tying a mock hosted-payment link to one invoice number, so
// the stand-in payment page cannot be pointed at an arbitrary invoice.
export function tokenFor(secret, value) {
  return hmacHex(secret, `pay:${value}`);
}

export function tokenMatches(secret, value, token) {
  return safeEqualHex(tokenFor(secret, value), token || "");
}
