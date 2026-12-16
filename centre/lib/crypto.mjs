/* The console's own small crypto helpers (multi-campus Phase 5, W1). The console
 * is a separate application from an instance, so it keeps its own copies rather
 * than importing instance code; the shapes deliberately match the instance's
 * (netlify/lib/master.mjs) so the discipline is the same: scrypt password hashes
 * in a self-describing string, session tokens kept only as SHA-256 hashes. */

import crypto from "node:crypto";

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keylen: 32, maxmem: 96 * 1024 * 1024 };

export function hashPassword(password, salt = crypto.randomBytes(16)) {
  const key = crypto.scryptSync(String(password).normalize("NFKC"), salt, SCRYPT.keylen, SCRYPT);
  return `scrypt$15$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, nLog2, r, p, saltB64, keyB64] = parts;
    const want = Buffer.from(keyB64, "base64url");
    const got = crypto.scryptSync(String(password).normalize("NFKC"), Buffer.from(saltB64, "base64url"), want.length,
      { N: 2 ** Number(nLog2), r: Number(r), p: Number(p), maxmem: 256 * (2 ** Number(nLog2)) * Number(r) + 1024 * 1024 });
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch { return false; }
}

let decoy = null;
/* A real hash of nothing, so a sign-in for an unknown address costs the same
 * work as one for a known admin and the timing does not say which failed. */
export function decoyHash() { return decoy || (decoy = hashPassword(crypto.randomBytes(18).toString("base64url"))); }

export const newToken = () => crypto.randomBytes(32).toString("base64url");
export const sha256Hex = (text) => crypto.createHash("sha256").update(String(text)).digest("hex");
export const newId = () => crypto.randomUUID();

/* The public half of an Ed25519 private key held as a JWK, in the raw base64url
 * form (43 characters) organisation configs pin. Returns null when the key is not an
 * Ed25519 private JWK. */
export function publicKeyXFromPrivateJwk(jwk) {
  try {
    if (!jwk || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || typeof jwk.d !== "string") return null;
    const priv = crypto.createPrivateKey({ key: jwk, format: "jwk" });
    const pub = crypto.createPublicKey(priv).export({ format: "jwk" });
    return typeof pub.x === "string" && /^[A-Za-z0-9_-]{43}$/.test(pub.x) ? pub.x : null;
  } catch { return null; }
}

export function signEd25519(privateJwk, bytes) {
  const priv = crypto.createPrivateKey({ key: privateJwk, format: "jwk" });
  return crypto.sign(null, Buffer.from(bytes), priv).toString("base64url");
}
