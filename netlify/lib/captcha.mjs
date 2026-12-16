/* captcha.mjs — CAPTCHA verification on the server (Cloudflare Turnstile), for the password
 * sign-in gate. 13 November 2026 (QUEUE.md CAPTCHA-GATE; plan at
 * Admin/Handoffs/active/CAPTCHA-GATE-PLAN-HANDOFF-2026-11-13.md).
 *
 * The browser widget proves nothing by itself; the token is checked here, once, with the
 * secret. The shape is SPILL's (Badger SPILL/badger-spill/netlify/lib/captcha.mjs) — the same
 * env names, the same verify address, the same 8-second patience, the same test seam — because
 * one organisation should not keep two versions of one integration. The differences are this
 * codebase's own: where SPILL's throws its error type, this returns a result object, which is
 * the shape `verifyPassword` (netlify/lib/auth.mjs) already uses on this path; and this checks
 * the hostname and the action as well as the success flag, because a sign-in token is worth
 * more than a form token.
 *
 * FAIL CLOSED, ON THE CHALLENGED ATTEMPTS ONLY. Every refusal below — no token, no secret,
 * the service unreachable, the secret refused, the token rejected — answers { ok: false } and
 * the caller refuses the attempt. Nothing here is ever skipped because the checker could not
 * be reached: a gate that opens when its checker is down is a gate an attacker can switch off
 * with one interfered call. The blast radius is bounded by the caller, not by weakening this:
 * attempts before the threshold never call here at all, and neither do the other doors.
 *
 * THE TEST SECRETS. Cloudflare publishes three dummy secret keys for testing; any token
 * verifies against them and the answer names the hostname "example.com" whatever site the
 * token came from. The hostname check below is therefore not applied when the configured
 * secret is one of those three — with a real secret it always is. The keys themselves are
 * public documentation, not credentials, and naming them here is what lets the rig
 * (ops/suite_captcha.mjs) run the real Siteverify end to end before any real widget exists. */

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/* The action the sign-in widgets name (turnstile.render's `action`), so a token minted for
   some other purpose on some other page of the internet is not a sign-in token here. */
export const CAPTCHA_ACTION = "login";

const TEST_SECRETS = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);

let fetchImpl = (...a) => fetch(...a);
export function setCaptchaFetch(fn) { fetchImpl = fn; }

/* The two keys, read at call time like the Google ones (netlify/lib/google-auth.mjs), so a
   suite — or a key landing in the dashboard — is seen by the next request, not the next boot.
   The site key is public by design and is what signinConfig hands the page; the secret never
   leaves this file's callers with anything but a verdict. */
export function turnstileSiteKey(env = process.env) { return String(env.TURNSTILE_SITE_KEY || ""); }
export function turnstileSecret(env = process.env) { return String(env.TURNSTILE_SECRET_KEY || ""); }
function verifyUrl(env = process.env) { return String(env.TURNSTILE_VERIFY_URL || "") || TURNSTILE_VERIFY_URL; }

/* verifyCaptcha(token, ip, { hostname }) → { ok: true } | { ok: false, reason }.
   `reason` is for the function log only; the person signing in is told nothing but the
   ordinary generic sentence, by the caller. `ip` is the network the attempt came from, sent
   as Cloudflare's `remoteip` when there is one. */
export async function verifyCaptcha(token, ip, { hostname = "" } = {}) {
  if (!token || typeof token !== "string" || token.length > 4096) return { ok: false, reason: "no token" };
  const secret = turnstileSecret();
  if (!secret) return { ok: false, reason: "no secret configured" };
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", String(ip));
  let out;
  try {
    const res = await fetchImpl(verifyUrl(), { method: "POST", body: form, signal: AbortSignal.timeout(8000) });
    out = await res.json();
  } catch {
    return { ok: false, reason: "service unreachable" };
  }
  /* Cloudflare refusing OUR secret is our fault, not the signer's; it is still a refusal —
     fail closed — but the log should say whose door is broken. */
  const codes = (out && Array.isArray(out["error-codes"]) && out["error-codes"]) || [];
  if (codes.some((x) => ["missing-input-secret", "invalid-input-secret"].includes(x))) {
    return { ok: false, reason: "secret refused" };
  }
  if (!out || out.success !== true) return { ok: false, reason: "token rejected", codes };
  if (out.action && out.action !== CAPTCHA_ACTION) return { ok: false, reason: "wrong action" };
  if (hostname && out.hostname && out.hostname !== hostname && !TEST_SECRETS.has(secret)) {
    return { ok: false, reason: "wrong hostname" };
  }
  return { ok: true };
}
