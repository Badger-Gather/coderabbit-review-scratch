/* The standalone identity provider (multi-campus Phase 2, W2): sign-in served by this
 * instance, for a campus with no Badger Supports Connect.
 *
 * Two doors, both ending in the same assertion shape the Connect provider returns, so the
 * person is applied the same way whichever door they came through (people.mjs):
 *
 *   · Campus single sign-on over OpenID Connect — Google Workspace or Microsoft 365, or
 *     another OIDC provider a campus names in its config. Authorization code flow with
 *     PKCE (S256), state and nonce (RFC 9700); the ID token's signature is verified
 *     against the provider's JWKS and its issuer, audience, expiry and nonce are checked
 *     before anything in it is believed (OIDC Core). The account must belong to the
 *     campus: for Google the token's hosted-domain claim must name one of the campus's
 *     domains (the address's own domain is not proof — Google's guidance), for Microsoft
 *     the token's tenant claim must be the tenant the config names (Microsoft's signing
 *     keys are shared across tenants, so the tenant is pinned, never widened), and for
 *     every provider the address's domain must be one of the campus's.
 *   · Local accounts — an email address and a password held by this instance
 *     (lib/providers/standalone-accounts.mjs), for campuses or people the IdP does not
 *     cover.
 *
 * Nobody is onboarded by signing in: the assertion is built from the campus's own roster
 * (people rows the campus's admins manage, account_kind 'local'), and a sign-in the
 * roster doesn't know is refused. The provider's subject is linked to the person at the
 * first sign-in that matches by address (standalone_identities, migration 047) and is
 * the identity from then on.
 *
 * The same OIDC client also serves the BACKUP sign-in door on a campus whose primary
 * identity provider is Connect (the owner, 23 November 2026): the campus config carries
 * identity.backup, and exchangeBackupCode below matches the verified address against
 * the roster Connect syncs in (account_kind 'intranet' as well as 'local'), so a person
 * can still sign in while Connect is unreachable. Sessions that door grants are marked
 * (staff_sessions.via_backup, migration 073) and stay limited until Connect checks
 * them again (lib/sessions.mjs).
 */

import crypto from "node:crypto";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { config } from "../config.mjs";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";

/* ---------- configuration ---------- */

/* The identity block of the campus config (campus/<id>.json › identity), as normalised
 * into the generated campus module. The test seam mirrors lib/intranet.mjs's
 * setIntranetFetch: a test names the campus it is standing in for. */
let testIdentityConfig;
export function setIdentityConfigForTest(cfg) { testIdentityConfig = cfg; }
export function identityConfig() {
  if (testIdentityConfig !== undefined) return testIdentityConfig || {};
  return CAMPUS.identity || {};
}
/* The client id a campus config carries before its own provider client exists: the
 * build ships this placeholder so the real id is a one-line config change. A
 * placeholder is not a configuration — every door reads the client as absent while
 * one stands, so nothing can be sent to a provider with it. */
const PLACEHOLDER_CLIENT_ID = /^REPLACE-WITH-/i;

export function oidcConfig() {
  const o = identityConfig().oidc;
  return o && o.clientId && o.issuer && !PLACEHOLDER_CLIENT_ID.test(o.clientId) ? o : null;
}
export const localAccountsEnabled = () => identityConfig().localAccounts === true;

/* The domains an account's address may use on this campus (Phase 1 config). */
export function campusDomains() {
  const named = identityConfig().domains || CAMPUS.intake.domains || [];
  return named.map((d) => String(d).toLowerCase());
}

/* What the redirect door still needs before it can run, by name (the login route refuses
 * with config.missing while the list is non-empty, as the Connect door does). */
export function signinMissing() {
  if (!oidcConfig()) return ["identity.oidc"];
  if (!config().oidc.clientSecret) return ["SPILL_OIDC_CLIENT_SECRET"];
  return [];
}

/* ---------- the OIDC client ---------- */

let fetchImpl = (...args) => fetch(...args);
export function setOidcFetch(fn) { fetchImpl = fn || ((...args) => fetch(...args)); }

const CACHE_MS = 60 * 60 * 1000;
const cache = new Map();   // issuer -> { doc, jwks, at }

async function fetchJson(url) {
  let res;
  try { res = await fetchImpl(url); } catch { throw new SpillError("auth.idp_unavailable", "the campus identity provider isn't reachable", { status: 503 }); }
  if (!res || !res.ok) throw new SpillError("auth.idp_unavailable", "the campus identity provider isn't reachable", { status: 503 });
  try { return await res.json(); } catch { throw new SpillError("auth.idp_unavailable", "the campus identity provider answered unreadably", { status: 503 }); }
}

/* The provider's discovery document, checked against the configured issuer: a document
 * naming another issuer is refused, so a redirected discovery can never re-point the
 * instance at a different provider. Cached for an hour; JWKS rides along and is
 * refetched once when a token names a key the cache doesn't hold (a key rotation). */
async function providerMeta(issuer, { freshKeys = false } = {}) {
  const hit = cache.get(issuer);
  if (hit && !freshKeys && Date.now() - hit.at < CACHE_MS) return hit;
  const doc = await fetchJson(`${issuer}/.well-known/openid-configuration`);
  if (!doc || doc.issuer !== issuer || !doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri)
    throw new SpillError("auth.idp_unavailable", "the campus identity provider's discovery document doesn't match its issuer", { status: 503 });
  const jwks = await fetchJson(doc.jwks_uri);
  if (!jwks || !Array.isArray(jwks.keys)) throw new SpillError("auth.idp_unavailable", "the campus identity provider published no signing keys", { status: 503 });
  const meta = { doc, jwks, at: Date.now() };
  cache.set(issuer, meta);
  return meta;
}

const b64uJson = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
const tokenRefused = () => new SpillError("auth.idp_token", "the campus sign-in didn't verify", { status: 403 });

/* Verify an ID token end to end (OIDC Core §3.1.3.7): RS256 only (an HS256 or unsigned
 * token is refused outright, so the client secret can never be tried as a signing key),
 * the signature against the provider's published keys, then issuer, audience, expiry
 * and the nonce this sign-in began with. Any failure is the one refusal. */
async function verifyIdToken(token, { issuer, clientId, nonce }) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw tokenRefused();
  let header, claims;
  try { header = b64uJson(parts[0]); claims = b64uJson(parts[1]); } catch { throw tokenRefused(); }
  if (header.alg !== "RS256" || !header.kid) throw tokenRefused();
  let meta = await providerMeta(issuer);
  let jwk = meta.jwks.keys.find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!jwk) { meta = await providerMeta(issuer, { freshKeys: true }); jwk = meta.jwks.keys.find((k) => k.kid === header.kid && k.kty === "RSA"); }
  if (!jwk) throw tokenRefused();
  let key;
  try { key = crypto.createPublicKey({ key: jwk, format: "jwk" }); } catch { throw tokenRefused(); }
  const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
  const signature = Buffer.from(parts[2], "base64url");
  if (!crypto.verify("RSA-SHA256", signed, key, signature)) throw tokenRefused();
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== issuer) throw tokenRefused();
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw tokenRefused();
  if (!(Number(claims.exp) > now - 60)) throw tokenRefused();
  if (claims.iat && Number(claims.iat) > now + 300) throw tokenRefused();
  if (!nonce || claims.nonce !== nonce) throw tokenRefused();
  if (!claims.sub) throw tokenRefused();
  return claims;
}

/* The campus-membership checks on verified claims, per provider (see the header): each
 * returns the person's address and the provider's subject for them, or throws the one
 * not-a-member refusal. */
function memberClaims(oidc, claims) {
  const domains = campusDomains();
  const email = String(claims.email || claims.preferred_username || "").trim().toLowerCase();
  const domain = email.split("@")[1] || "";
  const refuse = () => { throw new SpillError("auth.not_member", "that account isn't on this campus's roster", { status: 403 }); };
  if (oidc.provider === "google") {
    if (claims.email_verified !== true) refuse();
    if (!claims.hd || !domains.includes(String(claims.hd).toLowerCase())) refuse();
    if (!domains.includes(domain)) refuse();
    return { email, subject: String(claims.sub) };
  }
  if (oidc.provider === "microsoft") {
    if (!oidc.tenantId || claims.tid !== oidc.tenantId) refuse();
    if (!domains.includes(domain)) refuse();
    return { email, subject: String(claims.oid || claims.sub) };
  }
  if (claims.email_verified === false) refuse();
  if (!domains.includes(domain)) refuse();
  return { email, subject: String(claims.sub) };
}

/* The roster person an IdP subject or address belongs to: by the recorded link first,
 * then by address on the campus's own roster, recording the link. Null when the roster
 * doesn't know them. */
async function rosterPerson(db, { providerKey, subject, email }) {
  const link = (await db.query(`SELECT person_id FROM standalone_identities WHERE provider = $1 AND subject = $2`, [providerKey, subject])).rows[0];
  let person = link ? (await db.query(`SELECT * FROM people WHERE id = $1`, [link.person_id])).rows[0] : null;
  if (!person && email) {
    person = (await db.query(`SELECT * FROM people WHERE account_kind = 'local' AND lower(email) = $1 ORDER BY created_at LIMIT 1`, [email])).rows[0];
    if (person) {
      await db.query(`INSERT INTO standalone_identities (provider, subject, person_id, email) VALUES ($1, $2, $3, $4)
                      ON CONFLICT (provider, subject) DO NOTHING`, [providerKey, subject, person.id, email]);
      await audit(db, { actorKind: "system", action: "auth.identity_linked", targetType: "person", targetId: person.id,
        details: { provider: providerKey } });
    }
  }
  return person || null;
}

/* The assertion the sign-in finishes with: the roster row's own facts (its name, its
 * role labels, its standing), in the Connect contract's shape. */
function assertionFor(person, method) {
  return {
    sub: person.intranet_subject || `local:${String(person.email || "").toLowerCase()}`,
    email: person.email, name: person.name, preferredName: person.preferred_name, pronouns: person.pronouns,
    active: true, spillRoles: Array.isArray(person.intranet_roles) ? person.intranet_roles : [],
    profileVersion: person.profile_version || "", method,
  };
}

/* ---------- the provider interface ---------- */

export function pkcePair() {
  const verifier = crypto.randomBytes(48).toString("base64url");
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
}

export async function ssoRedirectUrl({ state, challenge, nonce, origin, loginHint = "" }) {
  const oidc = oidcConfig();
  if (!oidc) throw new SpillError("config.missing", "campus single sign-on is not configured on this instance", { status: 503 });
  const { doc } = await providerMeta(oidc.issuer);
  const u = new URL(doc.authorization_endpoint);
  const q = new URLSearchParams({
    client_id: oidc.clientId, redirect_uri: `${origin}/api/auth/callback`, response_type: "code",
    scope: "openid email profile", state, nonce, code_challenge: challenge, code_challenge_method: "S256",
  });
  // A hint for Google's account picker only; the hosted-domain claim in the token is what is checked.
  if (oidc.provider === "google" && campusDomains()[0]) q.set("hd", campusDomains()[0]);
  // The backup door names the account up front: the address the person typed on the
  // sign-in page goes to the provider as the sign-in hint. A hint only — the verified
  // token's address is what the roster is matched against.
  if (loginHint) q.set("login_hint", loginHint);
  u.search = q.toString();
  return u.toString();
}

/* The token-endpoint half of a round trip, shared by the standalone door and the
 * backup door: trade the code for an ID token and verify it end to end. Returns the
 * verified claims; what they may open is each door's own question. */
async function claimsForCode(oidc, { code, verifier, nonce, origin }) {
  const secret = config().oidc.clientSecret;
  if (!secret) throw new SpillError("config.missing", "the campus sign-on client secret is not set", { status: 503 });
  const { doc } = await providerMeta(oidc.issuer);
  let res;
  try {
    res = await fetchImpl(doc.token_endpoint, { method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: String(code || ""),
        redirect_uri: `${origin}/api/auth/callback`, code_verifier: String(verifier || ""),
        client_id: oidc.clientId, client_secret: secret }) });
  } catch { throw new SpillError("auth.idp_unavailable", "the campus identity provider isn't reachable", { status: 503 }); }
  if (!res || !res.ok) throw new SpillError("auth.idp_unavailable", "the campus identity provider refused the sign-in code", { status: 503 });
  let tok;
  try { tok = await res.json(); } catch { throw new SpillError("auth.idp_unavailable", "the campus identity provider answered unreadably", { status: 503 }); }
  if (!tok || !tok.id_token) throw new SpillError("auth.idp_unavailable", "the campus identity provider returned no ID token", { status: 503 });
  return verifyIdToken(tok.id_token, { issuer: oidc.issuer, clientId: oidc.clientId, nonce });
}

export async function exchangeCode(db, { code, verifier, nonce, origin }) {
  const oidc = oidcConfig();
  if (!oidc) throw new SpillError("config.missing", "campus single sign-on is not configured on this instance", { status: 503 });
  const claims = await claimsForCode(oidc, { code, verifier, nonce, origin });
  const { email, subject } = memberClaims(oidc, claims);
  const providerKey = oidc.provider === "custom" ? oidc.issuer : oidc.provider;
  const person = await rosterPerson(db, { providerKey, subject, email });
  if (!person || person.removed_from_spill) throw new SpillError("auth.not_member", "that account isn't on this campus's roster", { status: 403 });
  if (!person.intranet_active) throw new SpillError("auth.inactive", "that account is inactive", { status: 403 });
  const method = oidc.provider === "google" ? "google" : oidc.provider === "microsoft" ? "microsoft" : "oidc";
  return assertionFor(person, method);
}

/* ---------- the backup door (a Connect campus's second door) ---------- */

/* What the backup door still needs before it can run, by name — the same shape as
 * signinMissing() above, so the sign-in route and the public bundle read it the same
 * way. The door exists only where the campus config carries identity.backup. */
export function backupMissing() {
  if (identityConfig().backup !== true) return ["identity.backup"];
  const raw = identityConfig().oidc;
  if (raw && PLACEHOLDER_CLIENT_ID.test(String(raw.clientId || ""))) return ["identity.oidc.clientId"];
  if (!oidcConfig()) return ["identity.oidc"];
  if (!config().oidc.clientSecret) return ["SPILL_OIDC_CLIENT_SECRET"];
  return [];
}
export const backupReady = () => backupMissing().length === 0;

/* The roster person a backup sign-in belongs to: by the recorded provider link first,
 * then by the verified address — the roster address itself or one of its aliases —
 * over the rows Connect syncs in as well as the campus's own (account_kind 'intranet'
 * and 'local'). An address that matches more than one row matches nobody: the door
 * never guesses. The link is recorded on a first match, as at the standalone door. */
async function backupRosterPerson(db, { providerKey, subject, email }) {
  const link = (await db.query(`SELECT person_id FROM standalone_identities WHERE provider = $1 AND subject = $2`, [providerKey, subject])).rows[0];
  let person = link ? (await db.query(`SELECT * FROM people WHERE id = $1`, [link.person_id])).rows[0] : null;
  if (!person && email) {
    const rows = (await db.query(
      `SELECT * FROM people WHERE account_kind IN ('intranet', 'local') AND (lower(email) = $1 OR $1 = ANY(aliases)) ORDER BY created_at`, [email])).rows;
    if (rows.length === 1) {
      person = rows[0];
      await db.query(`INSERT INTO standalone_identities (provider, subject, person_id, email) VALUES ($1, $2, $3, $4)
                      ON CONFLICT (provider, subject) DO NOTHING`, [providerKey, subject, person.id, email]);
      await audit(db, { actorKind: "system", action: "auth.identity_linked", targetType: "person", targetId: person.id,
        details: { provider: providerKey, door: "backup" } });
    }
  }
  return person || null;
}

/* The backup door's half of a round trip: the same verified token as the standalone
 * door, matched against the roster Connect last synced in — never applied to the
 * person (nothing is written back from a backup sign-in but the provider link), and
 * refused when the synced record is older than the staleness cap
 * (config().backup.rosterMaxAgeHours, the owner's ruling of 23 November 2026).
 * Returns { assertion, person }: the callback needs the row itself for the
 * suspension check and the session, where the Connect door's person comes from
 * applying the assertion. */
export async function exchangeBackupCode(db, { code, verifier, nonce, origin }) {
  const oidc = oidcConfig();
  if (!oidc) throw new SpillError("config.missing", "campus single sign-on is not configured on this instance", { status: 503 });
  const claims = await claimsForCode(oidc, { code, verifier, nonce, origin });
  const { email, subject } = memberClaims(oidc, claims);
  const providerKey = oidc.provider === "custom" ? oidc.issuer : oidc.provider;
  const person = await backupRosterPerson(db, { providerKey, subject, email });
  if (!person || person.removed_from_spill) throw new SpillError("auth.not_member", "that account isn't on this SPILL's roster", { status: 403 });
  if (!person.intranet_active || person.central_disabled_at) throw new SpillError("auth.inactive", "that account is inactive", { status: 403 });
  const maxAgeMs = config().backup.rosterMaxAgeHours * 3600 * 1000;
  if (!person.synced_at || Date.now() - new Date(person.synced_at).getTime() > maxAgeMs)
    throw new SpillError("auth.backup_stale", "SPILL's copy of this record is too old to sign in with", { status: 403 });
  const method = oidc.provider === "google" ? "google" : oidc.provider === "microsoft" ? "microsoft" : "oidc";
  return { assertion: assertionFor(person, method), person };
}

/* Connect's signed assertions don't exist here: nothing standalone verifies one. */
export const verifyAssertion = () => { throw new SpillError("config.missing", "Connect assertions are not part of standalone sign-in", { status: 503 }); };

/* No shared quotes without Connect: the sign-in page simply shows none. */
export const signinQuotes = async () => ({ quotes: [], google: false });
