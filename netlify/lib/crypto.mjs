/* Tokens, digests, keyed hashes and authenticated encryption. Node's crypto only. */

import crypto from "node:crypto";

export const sha256Hex = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const sha256B64u = (s) => crypto.createHash("sha256").update(s).digest("base64url");
export const hmacHex = (key, s) => crypto.createHmac("sha256", key).update(s).digest("hex");
export const hmacB64u = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");

/* URL-safe random token. 32 bytes = 256 bits unless a caller asks for less. */
export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

/* Short human-quotable ids: Crockford base32 without I, L, O, U. */
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function randomCode(len = 10) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += B32[bytes[i] % 32];
  return out;
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ""), "utf8");
  const y = Buffer.from(String(b ?? ""), "utf8");
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

/* Canonical JSON: keys sorted recursively, no whitespace. Used wherever two parties must hash or
 * sign the same object (intranet assertions, package content hashes). */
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

/* AES-256-GCM with a versioned key. Output: "v1.<iv>.<ciphertext>.<tag>" (base64url parts). */
export function encrypt(keyring, activeId, plaintext) {
  const key = keyring[activeId];
  if (!key) throw Object.assign(new Error("encryption key unavailable"), { code: "config.identity" });
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(String(plaintext), "utf8"), c.final()]);
  const tag = c.getAuthTag();
  return [activeId, iv.toString("base64url"), ct.toString("base64url"), tag.toString("base64url")].join(".");
}

export function decrypt(keyring, packed) {
  const [id, iv, ct, tag] = String(packed || "").split(".");
  const key = keyring[id];
  if (!key || !iv || !ct || !tag) throw Object.assign(new Error("cannot decrypt"), { code: "identity.unavailable" });
  const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}

export function keyIdOf(packed) {
  return String(packed || "").split(".")[0] || "";
}

/* Render a sequence number into a display format such as "SPILL-{0000}" or "#{0000}". */
export function renderSequence(format, n) {
  const m = String(format).match(/\{(0+)\}/);
  if (!m) throw new Error("ID format must contain a zero placeholder such as {0000}");
  return String(format).replace(m[0], String(n).padStart(m[1].length, "0"));
}

export const uuid = () => crypto.randomUUID();
