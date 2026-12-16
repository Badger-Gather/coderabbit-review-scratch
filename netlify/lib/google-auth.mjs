/* google-auth.mjs — GOOGLE-FIRST SIGN-IN: the rules, in one place. 30 October 2026 (QUEUE.md GOOGLE-SIGNIN).
 *
 * WHAT GOOGLE IS ALLOWED TO PROVE, AND NOTHING MORE: that the person pressing Sign In controls a Google account whose
 * verified address Connect ALREADY holds for an active person. Connect stays the identity authority. Nothing here
 * makes an account, an alias, a merge, a role or a grant, and an address typed into the form is never evidence of
 * anything: it is a hint to Google, and the attempt is bound to it.
 *
 * THE ROUND TRIP (netlify/actions/signin.mjs carries it out):
 *   1. googleStart — a POST from one of the three sign-in forms (Connect's own, and the credential-entry state of
 *      repo/public-sso.html and repo/spill-sso.html). Refused unless the setting is on AND the client is configured.
 *      Mints a state, a nonce and a PKCE verifier, keeps their hashes (the verifier as it is) for ten minutes in
 *      google_signin_attempts, sets a short HttpOnly cookie that binds the attempt to this browser, and answers with
 *      Google's address, carrying the typed address as `login_hint` and its domain as `hd`.
 *   2. Google — may ask the person to choose an account, consent, or sign in (NetID and Duo, for a wisc.edu account),
 *      or may reuse a session it already has. Hints cannot force any of that either way.
 *   3. GET /api/google/callback — the attempt is spent in the statement that reads it; the cookie must match; the
 *      setting and the configuration are read again (switching Google off refuses an attempt already in flight); the
 *      code is exchanged server to server with the client secret and the verifier; the ID token is verified HERE —
 *      signature against Google's published keys, issuer, this client as audience, expiry, the one-use nonce,
 *      email_verified, a signed `hd` and a returned address both in the allowed domains — and then both the typed
 *      address and the returned address must resolve to the SAME active person. They may differ only that way: a
 *      person with a UW and a Badger Supports address can use either Google account, and each is bound to them.
 *
 * WHAT IS NEVER DONE: no Gmail, Drive or Calendar scope (only `openid email`); no raw token or claim in an address or a
 * log line; nothing about Badger SPILL's cases sent anywhere; the Analytics OAuth client is not this client and must not
 * be (a separate External Web client, GOOGLE_SIGNIN_CLIENT_ID).
 *
 * CONFIGURATION, re-read on every call so a rotated variable needs no code change:
 *   GOOGLE_SIGNIN_CLIENT_ID      the Web client's id (….apps.googleusercontent.com)
 *   GOOGLE_SIGNIN_CLIENT_SECRET  its secret (server only, never sent to a browser)
 *   GOOGLE_SIGNIN_REDIRECT_URI   exactly https://<this site>/api/google/callback — registered on the client as-is
 * Any of the three missing or malformed is "not configured", which is the same as switched off: the ordinary password
 * route, never a dead end. A local rig may add GOOGLE_SIGNIN_DEV_ISSUER (a stand-in provider on 127.0.0.1); it is read
 * ONLY when the redirect address itself is a loopback http address, which a live Google Web client cannot have.
 */

import crypto from "node:crypto";
import { sql } from "./db.mjs";
import { kvGet } from "./store.mjs";
import { INSTANCE } from "./instance.generated.mjs";

/* The domains a Google account may prove, from the organisation config (org/badger-supports.json,
 * generated into instance.generated.mjs). This list decides whose Google accounts can ever sign
 * in, so it is a deploy-time fact of the instance, not a constant of the code.
 * Multi-organisation Phase 1, 29 November 2026. */
export const GOOGLE_DOMAINS = Object.freeze([...INSTANCE.identity.googleDomains]);
export const GOOGLE_SETTING_KEY = "google_signin";
export const QUOTES_KEY = "signin_quotes";
export const LAYOUT_KEY = "signin_layout";
export const CALLBACK_PATH = "/api/google/callback";
export const BINDER_COOKIE = "bsi_gsa";
export const ATTEMPT_SECONDS = 600;
export const GOOGLE_SCOPE = "openid email";
const GOOGLE = Object.freeze({
  auth: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  certs: "https://www.googleapis.com/oauth2/v3/certs",
  issuers: ["https://accounts.google.com", "accounts.google.com"],
});
/* Two minutes either way for clocks that disagree; Google's own libraries allow five. */
const SKEW_SECONDS = 120;
const FETCH_MS = 8000;
const CERTS_MAX_AGE_MS = 3600 * 1000;

/* ---------------- configuration ---------------- */

const LOOPBACK = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d{1,5})?\//;

export function googleConfig(env = process.env) {
  const clientId = String(env.GOOGLE_SIGNIN_CLIENT_ID || "").trim();
  const secret = String(env.GOOGLE_SIGNIN_CLIENT_SECRET || "").trim();
  const redirect = String(env.GOOGLE_SIGNIN_REDIRECT_URI || "").trim();
  if (!/^[0-9]{6,30}-[a-z0-9]{8,64}\.apps\.googleusercontent\.com$/.test(clientId)) return null;
  if (secret.length < 16 || secret.length > 200 || /\s/.test(secret)) return null;
  let u;
  try { u = new URL(redirect); } catch { return null; }
  if (u.pathname !== CALLBACK_PATH || u.search || u.hash || u.username || u.password) return null;
  const loopback = LOOPBACK.test(redirect);
  if (u.protocol !== "https:" && !loopback) return null;
  let endpoints = GOOGLE;
  const dev = String(env.GOOGLE_SIGNIN_DEV_ISSUER || "").trim().replace(/\/+$/, "");
  if (loopback && dev && LOOPBACK.test(dev + "/")) {
    endpoints = { auth: dev + "/auth", token: dev + "/token", certs: dev + "/certs", issuers: [dev] };
  }
  return { clientId, secret, redirect, endpoints, dev: endpoints !== GOOGLE };
}

/* ---------------- addresses ---------------- */

/* An address in one of the config's exact domains, lower-cased; "" for anything else. A subdomain of wisc.edu, or a domain
   that only starts with "wisc.edu", is not wisc.edu. */
export function allowedGoogleEmail(raw) {
  const e = String(raw || "").trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@<>"'`,;:()\\[\]]{1,64}@[a-z0-9.-]+$/.test(e)) return "";
  return GOOGLE_DOMAINS.includes(e.slice(e.indexOf("@") + 1)) ? e : "";
}
export const emailDomain = (e) => String(e || "").slice(String(e || "").indexOf("@") + 1);

/* The Connect person an address ALREADY belongs to — the account's own address or an alias a director attached — and
   "" when none. Stricter than resolveUsername() in auth.mjs, which hands back the typed address when nothing matches:
   here a miss must stay a miss. A real account always beats somebody else's alias, as everywhere else. */
export async function personFor(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e) return "";
  const own = await sql`SELECT username FROM people WHERE username = ${e}`;
  if (own.length) return own[0].username;
  const alias = await sql`SELECT username FROM person_alias WHERE alias = ${e}`;
  return alias.length ? alias[0].username : "";
}

/* ---------------- the setting ---------------- */

export function googleSettingOf(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
export const googleOn = (value) => { const s = googleSettingOf(value); return s ? s.enabled === true : true; };
/* Available = switched on AND configured. On is the coded default: only a stored row that switches it off, or missing configuration, restores passwords. */
export const googleAvailableWith = (value, env = process.env) => googleOn(value) && !!googleConfig(env);
export async function readGoogleSetting() { return googleSettingOf(await kvGet(GOOGLE_SETTING_KEY, null)); }
export async function googleAvailable() { return googleAvailableWith(await readGoogleSetting()); }

/* ---------------- the quotes ---------------- */

export const QUOTE_MAX = 300;
export const QUOTES_MAX = 500;
/* One quote: plain text on one line, control characters out, inner whitespace folded, at most QUOTE_MAX characters.
   Nothing here is HTML — every reader writes it with textContent or esc() — so nothing needs escaping to be stored. */
export function cleanQuote(raw) {
  return String(raw == null ? "" : raw).replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
}
/* Many quotes from pasted text, one per line; blank lines ignored; a duplicate of one already in the list dropped. */
export function quotesFromText(text) {
  return String(text == null ? "" : text).split(/\r\n|\r|\n/).map(cleanQuote).filter(Boolean);
}
export function quotesSettingOf(value) {
  const v = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const quotes = (Array.isArray(v.quotes) ? v.quotes : []).map(cleanQuote).filter((q) => q && q.length <= QUOTE_MAX).slice(0, QUOTES_MAX);
  return { show: v.show === true, quotes };
}
/* What a sign-in page receives: the list when the switch is on, an empty list otherwise. Off, empty and unreadable
   all mean the same thing to a reader — no quote, and nothing in its place. */
export function quotesForPage(value) {
  const q = quotesSettingOf(value);
  return q.show ? q.quotes : [];
}

/* ---------------- the sign-in layout ----------------
   SIGN-IN LAYOUT, 15 November 2026 — which of the two sign-in pages Connect's own form draws: the current page, or
   the split page (Round 7b, approved 15 November 2026). A plain switch in the same shape as the Google setting —
   {enabled, version, history} — read by signinConfig so the page is decided before the form paints. Absent or
   unreadable is OFF: the current page, exactly as it stands. The two SSO doors do not read it; their pages are
   their own. */
export function layoutSettingOf(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
export const layoutOn = (value) => !!(layoutSettingOf(value) && value.enabled === true);
export async function readLayoutSetting() { return layoutSettingOf(await kvGet(LAYOUT_KEY, null)); }

/* ---------------- Google's side, injectable so the suite can stand in for it ---------------- */

let transport = { fetch: (...a) => fetch(...a), now: () => Date.now() };
let certCache = { at: 0, url: "", keys: [] };
/* Tests only: ops/suite_google_signin.mjs passes a fetch that answers as Google would, and a clock. */
export function setGoogleTransport(t) {
  transport = { fetch: (t && t.fetch) || ((...a) => fetch(...a)), now: (t && t.now) || (() => Date.now()) };
  certCache = { at: 0, url: "", keys: [] };
}
export const googleNow = () => transport.now();

function fail(reason) { return Object.assign(new Error(reason), { googleReason: reason }); }

export function authUrl(cfg, { state, nonce, challenge, email }) {
  const q = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirect, response_type: "code", scope: GOOGLE_SCOPE,
    state, nonce, code_challenge: challenge, code_challenge_method: "S256",
    login_hint: email, hd: emailDomain(email),
  });
  return `${cfg.endpoints.auth}?${q.toString()}`;
}

/* Server to server, with the secret and the verifier: the code is worth nothing without both. */
export async function exchangeCode(cfg, { code, verifier }) {
  let res;
  try {
    res = await transport.fetch(cfg.endpoints.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: cfg.clientId, client_secret: cfg.secret, redirect_uri: cfg.redirect,
        grant_type: "authorization_code", code_verifier: verifier,
      }).toString(),
      signal: AbortSignal.timeout(FETCH_MS),
    });
  } catch { throw fail("unavailable"); }
  let out = null;
  try { out = await res.json(); } catch { out = null; }
  if (!res.ok || !out || typeof out.id_token !== "string") throw fail(res.status >= 500 ? "unavailable" : "exchange");
  return out.id_token;
}

async function certs(cfg, fresh) {
  if (!fresh && certCache.url === cfg.endpoints.certs && certCache.keys.length &&
      transport.now() - certCache.at < CERTS_MAX_AGE_MS) return certCache.keys;
  let res;
  try { res = await transport.fetch(cfg.endpoints.certs, { signal: AbortSignal.timeout(FETCH_MS) }); }
  catch { throw fail("unavailable"); }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok || !body || !Array.isArray(body.keys)) throw fail("unavailable");
  certCache = { at: transport.now(), url: cfg.endpoints.certs, keys: body.keys.filter((k) => k && k.kty === "RSA" && k.kid) };
  return certCache.keys;
}

const part = (s) => { try { return JSON.parse(Buffer.from(s, "base64url").toString("utf8")); } catch { return null; } };
export const sha256Hex = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

/* Returns the claims this site uses, or throws with a `googleReason`. Every check is here, none is optional:
   a token that came straight from Google's token endpoint is still verified as though it had not. */
export async function verifyIdToken(cfg, token, { nonceHash }) {
  const bits = String(token || "").split(".");
  if (bits.length !== 3 || !bits.every((b) => /^[A-Za-z0-9_-]+$/.test(b))) throw fail("token");
  const header = part(bits[0]), claims = part(bits[1]);
  if (!header || !claims || typeof claims !== "object") throw fail("token");
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) throw fail("signature");
  let jwk = (await certs(cfg, false)).find((k) => k.kid === header.kid);
  /* Google rotates its keys; one fresh read when the kid is new, never a loop. */
  if (!jwk) jwk = (await certs(cfg, true)).find((k) => k.kid === header.kid);
  if (!jwk) throw fail("signature");
  let good = false;
  try {
    good = crypto.verify("RSA-SHA256", Buffer.from(`${bits[0]}.${bits[1]}`),
      crypto.createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: "jwk" }), Buffer.from(bits[2], "base64url"));
  } catch { good = false; }
  if (!good) throw fail("signature");
  if (!cfg.endpoints.issuers.includes(claims.iss)) throw fail("issuer");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(cfg.clientId) || (aud.length > 1 && claims.azp !== cfg.clientId)) throw fail("audience");
  const now = Math.floor(transport.now() / 1000);
  if (!Number.isFinite(claims.exp) || claims.exp + SKEW_SECONDS < now) throw fail("expired");
  if (!Number.isFinite(claims.iat) || claims.iat - SKEW_SECONDS > now) throw fail("expired");
  if (typeof claims.nonce !== "string" || !claims.nonce || sha256Hex(claims.nonce) !== nonceHash) throw fail("nonce");
  if (claims.email_verified !== true) throw fail("unverified");
  if (typeof claims.hd !== "string" || !GOOGLE_DOMAINS.includes(claims.hd)) throw fail("domain");
  const email = allowedGoogleEmail(claims.email);
  if (!email) throw fail("domain");
  if (typeof claims.sub !== "string" || !/^[A-Za-z0-9_-]{1,255}$/.test(claims.sub)) throw fail("token");
  return { iss: claims.iss, sub: claims.sub, email, hd: claims.hd };
}

/* ---------------- who this is ----------------
   Both addresses must belong to the same active person already. Returns { ok, username } or { ok:false, reason }:
   "nomatch" for an address Connect does not hold or two addresses of two different people (one answer for both, so
   the reply cannot be used to learn which), "taken" for a Google account already bound to somebody else. */
export async function matchPerson(enteredEmail, claims) {
  const entered = await personFor(enteredEmail);
  const returned = await personFor(claims.email);
  if (!entered || !returned || entered !== returned) return { ok: false, reason: "nomatch" };
  const bound = await sql`SELECT username FROM google_identities WHERE issuer = ${claims.iss} AND subject = ${claims.sub}`;
  if (bound.length && bound[0].username !== entered) return { ok: false, reason: "taken" };
  return { ok: true, username: entered };
}

/* Bind (or refresh) the Google account to the person, after every other check has passed. A race between two first
   sign-ins with one Google account is settled by the primary key; the loser is told "taken". */
export async function bindIdentity(username, claims) {
  const rows = await sql`
    INSERT INTO google_identities (issuer, subject, username, email, hd)
    VALUES (${claims.iss}, ${claims.sub}, ${username}, ${claims.email}, ${claims.hd})
    ON CONFLICT (issuer, subject) DO UPDATE SET email = EXCLUDED.email, hd = EXCLUDED.hd, last_used_at = NOW()
     WHERE google_identities.username = EXCLUDED.username
    RETURNING username`;
  return rows.length === 1 && rows[0].username === username;
}
