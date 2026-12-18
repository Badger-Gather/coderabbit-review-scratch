/* Verify a Google-signed OpenID Connect ID token (ScriptApp.getIdentityToken() from the
 * Administration workbook dialog). This is how a workbook action proves WHICH HUMAN pressed the
 * button: the token is minted for the user running the dialog, not for the trigger's owner. */

import crypto from "node:crypto";
import { config } from "./config.mjs";

let cache = { at: 0, keys: [] };
let fetchImpl = (...a) => fetch(...a);
export function setGoogleFetch(fn) { fetchImpl = fn; cache = { at: 0, keys: [] }; }

async function certs() {
  if (Date.now() - cache.at < 3600 * 1000 && cache.keys.length) return cache.keys;
  const res = await fetchImpl(config().googleCertsUrl, { signal: AbortSignal.timeout(8000) });
  const body = await res.json();
  cache = { at: Date.now(), keys: Array.isArray(body.keys) ? body.keys : [] };
  return cache.keys;
}

const b64json = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

/* Returns the verified email, or null. Never throws for a bad token. */
export async function verifyGoogleIdToken(token, { now = Date.now() } = {}) {
  try {
    const allowed = config().appsScriptClientIds;
    if (!allowed.length || typeof token !== "string") return null;
    const [h, p, sig] = token.split(".");
    if (!h || !p || !sig) return null;
    const header = b64json(h);
    const payload = b64json(p);
    if (header.alg !== "RS256") return null;
    const jwk = (await certs()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const ok = crypto.verify("RSA-SHA256", Buffer.from(`${h}.${p}`), crypto.createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(sig, "base64url"));
    if (!ok) return null;
    if (!["accounts.google.com", "https://accounts.google.com"].includes(payload.iss)) return null;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.some((a) => allowed.includes(a))) return null;
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 < now - 60000) return null;
    if (payload.email_verified !== true && payload.email_verified !== "true") return null;
    return String(payload.email || "").toLowerCase() || null;
  } catch {
    return null;
  }
}
