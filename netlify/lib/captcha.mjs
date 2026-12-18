/* CAPTCHA verification on the server (Cloudflare Turnstile). The browser widget proves nothing by
 * itself; the token is checked here, once, with the secret. Production with no secret refuses
 * every submission (config.missing) rather than skipping the check.
 *
 * The check always uses the deployment's own configured pair (TURNSTILE_SITE_KEY on the page,
 * TURNSTILE_SECRET_KEY here), in Development Mode exactly as out of it (the owner, 7 December
 * 2026): a person testing the site gets the real widget and the real check, never Cloudflare's
 * test pair with its "For testing only" banner. A deployment that wants the always-pass
 * behaviour configures Cloudflare's published test pair as its own values instead — the local
 * rig does (ops/dev-server.mjs) — which is that deployment's configuration, not a mode the
 * application switches into. */

import { config } from "./config.mjs";
import { SpillError } from "./errors.mjs";

let fetchImpl = (...a) => fetch(...a);
export function setCaptchaFetch(fn) { fetchImpl = fn; }

async function siteverify(secret, token, ip) {
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);
  let out;
  try {
    const res = await fetchImpl(config().turnstile.verifyUrl, { method: "POST", body: form, signal: AbortSignal.timeout(8000) });
    out = await res.json();
  } catch {
    throw new SpillError("captcha.failed", "captcha service unreachable", { status: 503 });
  }
  // Cloudflare refusing SPILL's own key is our fault, not the SPILLer's: 503, counted for the alerts (domain/alerts.mjs).
  const codes = (out && Array.isArray(out["error-codes"]) && out["error-codes"]) || [];
  if (codes.some((x) => ["missing-input-secret", "invalid-input-secret"].includes(x))) throw new SpillError("captcha.failed", "captcha secret refused", { status: 503 });
  if (!out || out.success !== true) throw new SpillError("captcha.failed", "captcha rejected");
  return true;
}

export async function verifyCaptcha(token, ip) {
  const c = config();
  if (!token || typeof token !== "string" || token.length > 4096) throw new SpillError("captcha.required", "captcha token missing");
  if (!c.turnstile.secret) throw new SpillError("config.missing", "captcha secret missing", { status: 503 });
  return siteverify(c.turnstile.secret, token, ip);
}
