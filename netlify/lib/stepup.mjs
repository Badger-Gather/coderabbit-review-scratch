/* Step-up passkeys: the fresh proof a bulk email send asks for (migration 072; the owner's
 * split ruling, 23 November 2026 — bulk sends get the proof, Publish does not).
 *
 * Modelled on Connect's passkey fresh-proof: the proof happens in a pop-up, in place, inside
 * the flow — no banner text, no separate button. A bulk send (router flag `bulkSend`) runs
 * only while the session is FRESH: its holder genuinely authenticated within the last
 * STEP_UP_FRESH_MIN minutes (Connect's window). staff_sessions.auth_at carries the stamp:
 * createStaffSession sets it at every genuine sign-in (the Connect SSO return, a local
 * sign-in, the master password, a test account's own password). Stepping into a test or
 * fictional account and coming back is not a sign-in, so those sessions carry the stamp
 * of the session they replace (createStaffSession's authAt) — the round trip can never
 * refresh anyone. A step-up proof moves the stamp. Connect's 15-minute revalidation is
 * not an authentication and never moves it.
 *
 * The passkeys are this portal's own (passkey_credentials), enrolled from Your Account and
 * used for nothing else — they never sign anyone in. A campus's Connect passkeys cannot
 * serve here: a WebAuthn ceremony is bound to the relying party of the origin it runs on,
 * and this portal is a different origin from Connect. Enrolment and removal ask for a fresh
 * session too (Connect's rule): a session opened before migration 072 carries no stamp and
 * is never fresh, so its holder signs in again, once, enrols, and is never asked again
 * outside the window.
 *
 * Ceremonies follow Connect's discipline: the challenge itself is never stored, only its
 * SHA-256 (passkey_challenges), keyed also to the person, the session and the purpose, and
 * spent by the finish that answers it; the expected origin is a configured origin
 * (SPILL_SITE_ORIGIN / SPILL_TESTING_ORIGIN) — a loopback origin is taken from the request,
 * as development and the test rig run there — and the RP id is that origin's hostname.
 * Verification is lib/webauthn.mjs, ported from Connect's.
 */

import crypto from "node:crypto";
import { config } from "./config.mjs";
import { SpillError } from "./errors.mjs";
import { audit } from "./audit.mjs";
import { hit } from "./ratelimit.mjs";
import { b64urlEncode, b64urlDecode, sha256, makeChallenge, verifyRegistration, verifyAuthentication, COSE_ALG } from "./webauthn.mjs";

export const STEP_UP_FRESH_MIN = 15;
export const CHALLENGE_MINUTES = 5;
const RP_NAME = "Badger SPILL";
const PK_OFFERED_ALGS = [COSE_ALG.ES256, COSE_ALG.RS256, COSE_ALG.EdDSA];

/* ---------- freshness ---------- */

export function sessionFresh(session, now = new Date()) {
  if (!session || !session.auth_at) return false;
  return now - new Date(session.auth_at) < STEP_UP_FRESH_MIN * 60 * 1000;
}

async function stampSessionAuth(db, sessionHash) {
  await db.query(`UPDATE staff_sessions SET auth_at = NOW() WHERE token_hash = $1`, [sessionHash]);
}

/* The refusal the portal's send flow answers with the proof pop-up: the client reads
   `reauthRequired` off the error body (router's errorBody spreads a SpillError's extra). */
export function stepupRequired(message) {
  return new SpillError("auth.stepup_required", message, { status: 403, extra: { reauthRequired: true } });
}
function requireFresh(session, message) {
  if (!sessionFresh(session)) throw stepupRequired(message);
}
const proveFailed = () => new SpillError("auth.stepup_failed", "That did not verify your identity. Try again.", { status: 403 });

/* ---------- the ceremony's origin ----------
   Pinned to the configured origins; a loopback request origin is accepted as it stands,
   because development and the test rig serve there. Anything else is refused. */
export function ceremonyOrigin(req) {
  const c = config();
  const pinned = [c.siteOrigin, c.testingOrigin].filter(Boolean);
  const sent = req && req.headers ? String(req.headers.get("origin") || "") : "";
  if (sent && pinned.includes(sent)) return sent;
  if (sent) {
    try {
      const h = new URL(sent).hostname;
      if (h === "localhost" || h === "127.0.0.1" || h === "::1") return sent;
    } catch { /* not a URL: fall through to the pinned origin */ }
  }
  return pinned[0] || "";
}
function rpIdOf(origin) {
  try { return new URL(origin).hostname || ""; } catch { return ""; }
}
function ceremonyPlace(req) {
  const origin = ceremonyOrigin(req);
  const rpId = rpIdOf(origin);
  if (!origin || !rpId) throw new SpillError("request.invalid", "Passkeys are not available here.", { status: 400 });
  return { origin, rpId };
}

/* ---------- credentials ---------- */

export async function credentialsOf(db, personId) {
  return (await db.query(
    `SELECT credential_id, public_key, sign_count, user_handle, label, transports, created_at, last_used_at
       FROM passkey_credentials WHERE person_id = $1 AND revoked_at IS NULL ORDER BY created_at`,
    [personId])).rows;
}

export async function stepupStatus(db, { principal, session }) {
  const mine = await credentialsOf(db, principal.personId);
  return {
    fresh: sessionFresh(session),
    passkeys: mine.map((r) => ({ id: r.credential_id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at })),
  };
}

/* ---------- challenges ----------
   One live challenge per person, session and purpose: a new options call replaces the
   last, and the finish spends the row by deleting it, so a replayed or raced finish
   finds nothing. */
async function beginChallenge(db, { personId, sessionHash, purpose, userHandle = "" }) {
  const { challenge, hash } = makeChallenge();
  await db.query(`DELETE FROM passkey_challenges WHERE person_id = $1 AND session_hash = $2 AND purpose = $3`, [personId, sessionHash, purpose]);
  await db.query(
    `INSERT INTO passkey_challenges (challenge_hash, person_id, session_hash, purpose, user_handle, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + ($6 * INTERVAL '1 minute'))`,
    [hash, personId, sessionHash, purpose, userHandle, CHALLENGE_MINUTES]);
  return challenge;
}
async function spendChallenge(db, { challenge, personId, sessionHash, purpose }) {
  let raw;
  try { raw = b64urlDecode(challenge); } catch { return null; }
  if (raw.length !== 32) return null;
  const hash = sha256(raw).toString("hex");
  const r = await db.query(
    `DELETE FROM passkey_challenges
      WHERE challenge_hash = $1 AND person_id = $2 AND session_hash = $3 AND purpose = $4 AND expires_at > NOW()
      RETURNING user_handle`,
    [hash, personId, sessionHash, purpose]);
  return r.rows[0] || null;
}

const credRef = (r) => ({ type: "public-key", id: r.credential_id, transports: String(r.transports || "").split(",").filter(Boolean) });

/* ---------- registration (Your Account) ---------- */

export async function registerOptions(db, { principal, session, req }) {
  requireFresh(session, "Verify your identity before you add a passkey.");
  const { rpId } = ceremonyPlace(req);
  const mine = await credentialsOf(db, principal.personId);
  /* The handle this account enrols under: the one its stored credentials already carry, so
     every credential names the same user; a random one is minted only when the account
     holds none. It is not the person's address, and it never leaves the authenticator. */
  const held = mine.find((r) => r.user_handle);
  const handle = held ? String(held.user_handle) : b64urlEncode(crypto.randomBytes(32));
  const challenge = await beginChallenge(db, { personId: principal.personId, sessionHash: session.token_hash, purpose: "register", userHandle: handle });
  const person = (await db.query(`SELECT name, email FROM people WHERE id = $1`, [principal.personId])).rows[0] || {};
  return { publicKey: {
    challenge,
    rp: { id: rpId, name: RP_NAME },
    user: { id: handle, name: person.email || "", displayName: person.name || person.email || "" },
    pubKeyCredParams: PK_OFFERED_ALGS.map((alg) => ({ type: "public-key", alg })),
    timeout: CHALLENGE_MINUTES * 60 * 1000,
    attestation: "none",
    authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
    excludeCredentials: mine.map(credRef),
  } };
}

export async function registerFinish(db, { principal, session, req, body }) {
  await hit(db, "auth.stepup", String(principal.personId));
  const { origin, rpId } = ceremonyPlace(req);
  const challenge = String(body.challenge || "");
  const spent = await spendChallenge(db, { challenge, personId: principal.personId, sessionHash: session.token_hash, purpose: "register" });
  if (!spent) throw proveFailed();
  let reg;
  try {
    reg = verifyRegistration({
      attestationObject: b64urlDecode(body.response && body.response.attestationObject),
      clientDataJSON: b64urlDecode(body.response && body.response.clientDataJSON),
      challenge, origin, rpId,
    });
  } catch { throw proveFailed(); }
  /* The key must declare one of the algorithms the options offered; a key that declares
     none, or another, is refused rather than stored on terms the portal did not set. */
  if (!PK_OFFERED_ALGS.includes(reg.publicKeyAlg)) throw proveFailed();
  const credentialId = b64urlEncode(reg.credentialId);
  const label = String(body.label || "").trim().slice(0, 60) || "Passkey";
  const transports = Array.isArray(body.response && body.response.transports)
    ? body.response.transports.map(String).filter((t) => /^[a-z-]+$/.test(t)).join(",") : "";
  const ins = await db.query(
    `INSERT INTO passkey_credentials (credential_id, person_id, public_key, sign_count, user_handle, label, transports)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (credential_id) DO NOTHING RETURNING credential_id`,
    [credentialId, principal.personId, b64urlEncode(reg.publicKeyCose), reg.signCount, spent.user_handle, label, transports]);
  if (!ins.rows.length) throw new SpillError("auth.stepup_failed", "That passkey is already added.", { status: 409 });
  await audit(db, { actorId: principal.personId, action: "auth.passkey_added", targetType: "person", targetId: principal.personId });
  return { added: true, credentialId };
}

/* ---------- the proof ---------- */

export async function proveOptions(db, { principal, session, req }) {
  const { rpId } = ceremonyPlace(req);
  const mine = await credentialsOf(db, principal.personId);
  if (!mine.length) throw new SpillError("auth.stepup_none", "You have no passkey yet. Add one in Your Account, then send.", { status: 403 });
  const challenge = await beginChallenge(db, { personId: principal.personId, sessionHash: session.token_hash, purpose: "stepup" });
  return { publicKey: {
    challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "preferred",
    allowCredentials: mine.map(credRef),
  } };
}

export async function proveFinish(db, { principal, session, req, body }) {
  await hit(db, "auth.stepup", String(principal.personId));
  const { origin, rpId } = ceremonyPlace(req);
  const challenge = String(body.challenge || "");
  const spent = await spendChallenge(db, { challenge, personId: principal.personId, sessionHash: session.token_hash, purpose: "stepup" });
  if (!spent) throw proveFailed();
  const mine = await credentialsOf(db, principal.personId);
  const cred = mine.find((r) => r.credential_id === String(body.id || ""));
  if (!cred) throw proveFailed();
  let auth;
  try {
    auth = verifyAuthentication({
      authenticatorData: b64urlDecode(body.response && body.response.authenticatorData),
      clientDataJSON: b64urlDecode(body.response && body.response.clientDataJSON),
      signature: b64urlDecode(body.response && body.response.signature),
      challenge, origin, rpId,
      publicKeyCose: b64urlDecode(cred.public_key),
    });
  } catch { throw proveFailed(); }
  /* The counter rule in its specification form: a clone is suspected only when BOTH counts
     are non-zero and the new one does not exceed the stored one — an authenticator that
     reports no counter is never refused over it, and the stored count never moves back. */
  const storedCount = Number(cred.sign_count || 0);
  if (storedCount > 0 && auth.signCount > 0 && !(auth.signCount > storedCount)) throw proveFailed();
  /* The handle the assertion returned, when it returned one, must be the handle this
     credential was registered under. */
  const handle = body.response && body.response.userHandle ? String(body.response.userHandle) : "";
  if (handle && handle !== String(cred.user_handle)) throw proveFailed();
  await db.query(
    `UPDATE passkey_credentials SET sign_count = GREATEST(sign_count, $2), last_used_at = NOW() WHERE credential_id = $1`,
    [cred.credential_id, auth.signCount]);
  await stampSessionAuth(db, session.token_hash);
  await audit(db, { actorId: principal.personId, action: "auth.stepup", targetType: "person", targetId: principal.personId });
  return { fresh: true };
}

/* ---------- removal ---------- */

export async function removePasskey(db, { principal, session, body }) {
  requireFresh(session, "Verify your identity before you remove a passkey.");
  const r = await db.query(
    `UPDATE passkey_credentials SET revoked_at = NOW()
      WHERE credential_id = $1 AND person_id = $2 AND revoked_at IS NULL RETURNING credential_id`,
    [String(body.credentialId || ""), principal.personId]);
  if (!r.rows.length) throw new SpillError("request.invalid", "That passkey is not on your account.", { status: 404 });
  await audit(db, { actorId: principal.personId, action: "auth.passkey_removed", targetType: "person", targetId: principal.personId });
  return { removed: true };
}
