/* Passkeys for the centre console (Nicholas's ruling, 21 November 2026),
 * modelled on Badger Supports Connect's native passkeys (netlify/actions/
 * passkeys.mjs, 13 November 2026) and keeping its rules by name:
 *
 *   · Password sign-in authorises the console. A passkey is an additional
 *     door in, and — the point of this module — the proof a consequential
 *     act is verified with: issuing or reinstating a disable, reading an
 *     instance's status, distributing or retiring a share, checking a
 *     release. Those acts used to present the admin's own signing key;
 *     the key is gone, and in its place the act runs only inside a request
 *     carrying a fresh passkey assertion bound to that act and its own
 *     parameters (see requireVerification). The console then signs with
 *     the CENTRE's key (centre-key.mjs), and the signed instruction still
 *     names the admin who authorised it.
 *   · A challenge is spent in the statement that reads it (DELETE …
 *     RETURNING), so a finish replayed or raced completes at most once;
 *     it lives five minutes; the challenge itself is never stored — its
 *     SHA-256 keys the row — and the row binds the admin and the purpose,
 *     so a challenge minted for one purpose (or, for 'verify', one act
 *     with one set of parameters) cannot be spent for another.
 *   · The signature counter must advance, in the specification's form: a
 *     clone is suspected only when both counts are non-zero and the new
 *     one does not exceed the stored one; the stored count never moves
 *     backwards.
 *   · A returned user handle is checked against the credential's stored
 *     handle when one is returned; handles are opaque random values
 *     minted at enrolment, never derived from the address.
 *   · Acceptance equals the offer: a registration whose attested key
 *     declares an algorithm the options never offered is refused.
 *   · Enrolment and removal need a FRESH session — its last proof (a
 *     sign-in, or an in-place re-proof) within STEP_UP_FRESH_MIN — the
 *     console's form of Connect's V-22. A stale session is refused with
 *     `reauthRequired`, and the proof happens in a pop-up, in place: a
 *     passkey the admin already holds, or their password. A proof stamps
 *     the session's auth_at; the retried change then passes on the same
 *     session. A failed or cancelled proof changes nothing.
 *   · A passkey attempt never counts toward the password lockout:
 *     attempts are recorded with their method, and auth.mjs's locked()
 *     counts the 'password' method only. Enrolment refusals have their
 *     own counted ceiling, as Connect's V-34 gives enrolment.
 *   · The origin is pinned outside loopback (PROD_ORIGIN), never read off
 *     the request — Connect's V-4. Loopback keeps request derivation: the
 *     local server and the proof rigs run real ceremonies there.
 *
 * One Connect control has no console analogue and is recorded as accepted
 * difference: Connect emails the member when a passkey is added or removed
 * (its detection control for a hijacked session). The console has no mail
 * transport and sends no mail at all; the change stands in the console's
 * append-only audit under the admin's name instead, and enrolment's
 * freshness gate is the preventive control. */

import crypto from "node:crypto";
import { CentreError, adminByEmail, isLocked, recordSigninAttempt, stampSessionAuth, openSession } from "./auth.mjs";
import { audit } from "./audit.mjs";
import { sha256Hex, verifyPassword } from "./crypto.mjs";
import { txt } from "./text.mjs";
import {
  b64urlEncode, b64urlDecode, sha256, makeChallenge,
  verifyRegistration, verifyAuthentication,
} from "./webauthn.mjs";

const fail = (code, message, status = 400, extra = undefined) => new CentreError(code, message, status, extra);

export const RP_NAME = "Connect Centre Console";
export const CHALLENGE_MINUTES = 5;
export const STEP_UP_FRESH_MIN = 15;
const PK_OFFERED_ALGS = [-7, -257, -8];
const TRANSPORTS = ["internal", "hybrid", "usb", "nfc", "ble", "smart-card"];
const ENROL_FAIL_LIMIT = 10;
const ENROL_FAIL_WINDOW_MIN = 15;

/* ------------------------------------------------------------ origin
 * Where a ceremony must be answered for. Outside loopback the expected
 * origin is the console's own production origin, full stop; the RP id is
 * its host. On a loopback host the origin is read off the request, as
 * Connect's loopback does. An answer of null refuses the ceremony. */
export const PROD_ORIGIN = "https://connect-centre-console.netlify.app";
export function ceremonyOrigin(headers = {}) {
  const host = String(headers.host || "").split(",")[0].trim();
  if (!host) return null;
  const hostname = host.split(":")[0].replace(/^\[|\]$/g, "");
  const loopback = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".localhost");
  if (!loopback) return PROD_ORIGIN;
  const proto = String(headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  return `${proto}://${host}`;
}
export const rpIdOf = (origin) => { try { return new URL(origin).hostname; } catch { return ""; } };

/* ------------------------------------------------------------ credentials */
export async function credentialsOf(db, adminId) {
  const r = await db.query(
    `SELECT credential_id, public_key, sign_count, transports, label, created_at, last_used_at,
            user_verified_registered, user_verified_last, backup_eligible, backup_state, aaguid, user_handle
       FROM centre_passkey_credentials WHERE admin_id = $1 ORDER BY created_at, credential_id`, [adminId]);
  return r.rows;
}
const iso = (v) => (v ? new Date(v).toISOString() : null);
export const credShape = (r) => ({
  id: r.credential_id, label: r.label || "",
  transports: String(r.transports || "").split(",").filter(Boolean),
  createdAt: iso(r.created_at), lastUsedAt: iso(r.last_used_at),
  backupEligible: r.backup_eligible == null ? null : !!r.backup_eligible,
  backupState: r.backup_state == null ? null : !!r.backup_state,
});

/* ------------------------------------------------------------ challenges
 * A ceremony begun: the challenge's SHA-256 is the row's key, bound to the
 * admin and the purpose — and, for the step-up purpose, to the act and the
 * hash of the act's parameters. Five minutes to live. */
async function beginChallenge(db, adminId, purpose, { act = null, paramsHash = null, handle = null } = {}) {
  const c = makeChallenge();
  await db.query(`DELETE FROM centre_passkey_challenges WHERE expires_at < NOW() - INTERVAL '1 day'`);
  await db.query(
    `INSERT INTO centre_passkey_challenges (challenge_hash, admin_id, purpose, act, params_hash, user_handle, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 * INTERVAL '1 minute'))`,
    [c.hash, adminId, purpose, act, paramsHash, handle, CHALLENGE_MINUTES]);
  return c.challenge;
}
/* A ceremony answered: the row is spent in the statement that reads it, so
 * the same finish sent twice completes at most once. Answers the row only
 * when it is live and matches every binding it was minted under. */
async function spendChallenge(db, challengeB64, { purpose, adminId = null, act = null, paramsHash = null }) {
  let raw;
  try { raw = b64urlDecode(challengeB64); } catch { return null; }
  if (raw.length !== 32) return null;
  const hash = sha256(raw).toString("hex");
  const where = [`challenge_hash = $1`, `purpose = $2`, `expires_at > NOW()`];
  const params = [hash, purpose];
  if (adminId) { params.push(adminId); where.push(`admin_id = $${params.length}`); }
  if (act) { params.push(act); where.push(`act = $${params.length}`); }
  if (paramsHash) { params.push(paramsHash); where.push(`params_hash = $${params.length}`); }
  const r = await db.query(
    `DELETE FROM centre_passkey_challenges WHERE ${where.join(" AND ")} RETURNING admin_id, user_handle`, params);
  return r.rows[0] || null;
}
/* The challenge a finish carries is inside its client data — the JSON the
 * authenticator signed over. Read it only to find which row to spend; the
 * full checks (type, challenge, origin) run inside the verification. */
function challengeOf(cred) {
  try {
    const cd = JSON.parse(b64urlDecode(cred && cred.response && cred.response.clientDataJSON).toString("utf8"));
    return typeof cd.challenge === "string" ? cd.challenge : "";
  } catch { return ""; }
}
const mintHandle = () => b64urlEncode(crypto.randomBytes(32));
/* A returned user handle is checked when one is returned (Connect's V-19):
 * absent is not a refusal; a present one must be the credential's own. */
function assertionHandleOk(cred, credRow) {
  const sent = String((cred && cred.response && cred.response.userHandle) || "");
  if (!sent) return true;
  const expected = String((credRow && credRow.user_handle) || "");
  if (!expected) return false;
  try {
    const a = b64urlDecode(sent), b = b64urlDecode(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}
const transportsOf = (v) => (Array.isArray(v) ? v : [])
  .map((t) => String(t || "")).filter((t) => TRANSPORTS.includes(t)).slice(0, 8).join(",");

/* Verify one assertion against one stored credential: the counter rule and
 * the handle rule included; the credential's record is refreshed beside
 * the count. Throws on any failure — the caller answers generically. */
async function verifyAssertion(db, cred, credRow, { challenge, origin, rpId }) {
  const auth = verifyAuthentication({
    authenticatorData: b64urlDecode(cred.response.authenticatorData),
    clientDataJSON: b64urlDecode(cred.response.clientDataJSON),
    signature: b64urlDecode(cred.response.signature),
    challenge, origin, rpId,
    publicKeyCose: b64urlDecode(credRow.public_key),
  });
  /* User verification is required, not preferred (fix round): an assertion
   * whose authenticator did not verify the user — a touch with no PIN or
   * biometric behind it — proves possession only, and no assertion this
   * module verifies, for a verified act or any other ceremony, stands
   * without it. The ceremonies for verified acts offer it as "required"
   * (verifyOptions below); this refusal is what makes the offer a rule. */
  if (!auth.userVerified) throw new Error("passkey user verification required");
  const storedCount = Number(credRow.sign_count || 0);
  if (storedCount > 0 && auth.signCount > 0 && !(auth.signCount > storedCount)) {
    throw new Error("passkey counter did not advance");
  }
  if (!assertionHandleOk(cred, credRow)) throw new Error("passkey handle mismatch");
  await db.query(
    `UPDATE centre_passkey_credentials SET sign_count = GREATEST(sign_count, $2), last_used_at = NOW(),
            user_verified_last = $3, backup_state = $4 WHERE credential_id = $1`,
    [credRow.credential_id, auth.signCount, auth.userVerified, auth.backupState]);
  return auth;
}

/* ------------------------------------------------------------ freshness
 * Enrolling or removing a passkey changes what can prove this admin, so it
 * needs the session's own proof to be fresh — a sign-in, or an in-place
 * re-proof, within STEP_UP_FRESH_MIN. */
export function sessionFresh(admin) {
  if (!admin || !admin.authAt) return false;
  return Date.now() - new Date(admin.authAt).getTime() <= STEP_UP_FRESH_MIN * 60 * 1000;
}
function requireFresh(admin) {
  if (!sessionFresh(admin)) {
    throw fail("centre.reauth_required", txt("passkey.signInAgain"), 403, { reauthRequired: true });
  }
}

/* Enrolment's own ceiling (Connect's V-34): refused enrolment finishes and
 * removals are recorded as attempts under their own method, and ten inside
 * the window pause the set changes for the account. Stale refusals are
 * recorded under a different method and never counted — the re-proof
 * detour is the designed path, not an attack shape. */
async function enrolFailCount(db, email) {
  const r = await db.query(
    `SELECT COUNT(*)::int AS n FROM centre_signin_attempts
      WHERE email = $1 AND method = 'passkey-enrol' AND ok = FALSE AND at > NOW() - ($2 * INTERVAL '1 minute')`,
    [email, ENROL_FAIL_WINDOW_MIN]);
  return r.rows[0].n;
}
async function enrolGuard(db, admin, ip) {
  if (await enrolFailCount(db, admin.email) >= ENROL_FAIL_LIMIT) {
    throw fail("centre.enrol_paused", txt("passkey.enrolPaused"), 429);
  }
}
const logEnrolRefusal = (db, admin, ip) =>
  recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "passkey-enrol" });

/* ------------------------------------------------------------ the acts a
 * passkey verifies, and the parameters each verification binds. The field
 * list per act is fixed, in the signing module's spirit: a verification
 * minted for one act — or for the same act with different parameters —
 * spends for nothing else. */
export const VERIFIED_ACTS = {
  "centre.disable.issue": (f) => ({ instanceId: String(f.instanceId || ""), reason: String(f.reason || "") }),
  /* A reinstate binds the specific disable it lifts (fix round, after the
   * security review): the console chooses the standing applied disable
   * first, and its instruction id is one of the verified parameters, so an
   * assertion minted for one disable spends for no other. */
  "centre.disable.reinstate": (f) => ({ instanceId: String(f.instanceId || ""), disableInstructionId: String(f.disableInstructionId || "") }),
  "centre.instances.refresh": (f) => ({ instanceId: String(f.instanceId || "") }),
  /* Revoking an admin and registering an instance are verified acts too
   * (fix round): each binds the parameters that name its target — the
   * admin's id; the instance the config names, its address and its kind.
   * Fix round 2 binds registration's full stored field set as well, as
   * the canonical hash registry.mjs computes from the values that will
   * be registered (configHash), so the config's own fields — name,
   * program name, domain, time zone, pin state — are bound too, not
   * just the id, address and kind around them. */
  "centre.admins.revoke": (f) => ({ adminId: String(f.adminId || "") }),
  "centre.instances.register": (f) => ({ instanceId: String(f.instanceId || ""), baseUrl: String(f.baseUrl || ""), kind: f.kind === "local" ? "local" : "netlify", configHash: String(f.configHash || "") }),
};
export function actParams(act, fields) {
  const pick = VERIFIED_ACTS[act];
  return pick ? pick(fields || {}) : null;
}
export function paramsHashFor(act, fields) {
  const params = actParams(act, fields);
  return params ? sha256Hex(JSON.stringify({ act, params })) : null;
}

/* ------------------------------------------------------------ the step-up
 * The gate every verified act passes first, before any of its own work:
 * the request must carry an assertion answering a live 'verify' challenge
 * bound to this admin, this act, and this act's parameters. Success is
 * written to the audit under the admin's name, as the act itself will be;
 * failure is written too, and nothing else happens. Called with no
 * assertion — a caller that did not run the ceremony — it refuses and
 * names whether enrolment is what stands in the way. */
export async function requireVerification(db, admin, act, body, headers) {
  const creds = await credentialsOf(db, admin.id);
  const assertion = body && body.assertion;
  if (!assertion) {
    throw fail("centre.verification_required", txt("passkey.verificationRequired"), 403,
      { verificationRequired: true, enrolRequired: creds.length === 0 });
  }
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  const refuse = async () => {
    await audit(db, { adminName: admin.name, action: "centre.action_verification_failed", details: { act } });
    throw fail("centre.verification_failed", txt("passkey.failed"), 403);
  };
  if (!rpId) return refuse();
  const challenge = challengeOf(assertion);
  if (!challenge) return refuse();
  const spent = await spendChallenge(db, challenge, {
    purpose: "verify", adminId: admin.id, act, paramsHash: paramsHashFor(act, body),
  });
  if (!spent) return refuse();
  const credRow = creds.find((r) => r.credential_id === String(assertion.id || ""));
  if (!credRow) return refuse();
  try {
    await verifyAssertion(db, assertion, credRow, { challenge, origin, rpId });
  } catch { return refuse(); }
  await audit(db, { adminName: admin.name, action: "centre.action_verified", details: { act } });
  return true;
}

/* ------------------------------------------------------------ enrolment */
export async function registerOptions(db, admin, headers, ip) {
  await enrolGuard(db, admin, ip);
  if (!sessionFresh(admin)) {
    await recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "passkey-stale" });
    requireFresh(admin);
  }
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  if (!rpId) throw fail("centre.bad_request", txt("passkey.badRequest"));
  const mine = await credentialsOf(db, admin.id);
  /* The handle this account enrols under: the one its stored credentials
   * already carry, so every credential names the same user; a random one
   * is minted only when the account holds none. */
  const held = mine.find((r) => r.user_handle);
  const handle = held ? String(held.user_handle) : mintHandle();
  const challenge = await beginChallenge(db, admin.id, "register", { handle });
  return { publicKey: {
    challenge,
    rp: { id: rpId, name: RP_NAME },
    user: { id: handle, name: admin.email, displayName: admin.name },
    pubKeyCredParams: PK_OFFERED_ALGS.map((alg) => ({ type: "public-key", alg })),
    timeout: CHALLENGE_MINUTES * 60 * 1000,
    attestation: "none",
    authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
    excludeCredentials: mine.map((r) => ({ type: "public-key", id: r.credential_id,
      transports: String(r.transports || "").split(",").filter(Boolean) })),
  } };
}

export async function registerFinish(db, admin, body, headers, ip) {
  await enrolGuard(db, admin, ip);
  if (!sessionFresh(admin)) {
    await recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "passkey-stale" });
    requireFresh(admin);
  }
  const cred = (body && body.credential) || {};
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  const challenge = challengeOf(cred);
  if (!rpId || !challenge) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_failed", txt("passkey.failed"), 400); }
  const spent = await spendChallenge(db, challenge, { purpose: "register", adminId: admin.id });
  if (!spent) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_failed", txt("passkey.failed"), 400); }
  let reg;
  try {
    reg = verifyRegistration({
      attestationObject: b64urlDecode(cred.response.attestationObject),
      clientDataJSON: b64urlDecode(cred.response.clientDataJSON),
      challenge, origin, rpId,
    });
  } catch { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_failed", txt("passkey.failed"), 400); }
  /* Acceptance equals the offer: a key declaring an algorithm no options
   * offered is refused before anything is stored. */
  if (!PK_OFFERED_ALGS.includes(reg.publicKeyAlg)) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_failed", txt("passkey.failed"), 400); }
  const credId = b64urlEncode(reg.credentialId);
  if (cred.id && String(cred.id) !== credId) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_failed", txt("passkey.failed"), 400); }
  const mine = await credentialsOf(db, admin.id);
  const label = String(typeof body.label === "string" ? body.label : "").replace(/\s+/g, " ").trim().slice(0, 60)
    || txt("passkey.defaultLabel", { n: mine.length + 1 });
  const inserted = await db.query(
    `INSERT INTO centre_passkey_credentials (credential_id, admin_id, public_key, sign_count, transports, label,
                                              user_verified_registered, backup_eligible, backup_state, aaguid, user_handle)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT (credential_id) DO NOTHING RETURNING credential_id`,
    [credId, admin.id, b64urlEncode(reg.publicKeyCose), reg.signCount,
     transportsOf(cred.response.transports), label,
     reg.userVerified, reg.backupEligible, reg.backupState, reg.aaguid,
     spent.user_handle || mintHandle()]);
  if (!inserted.rows.length) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_exists", txt("passkey.already"), 400); }
  await audit(db, { adminName: admin.name, action: "centre.passkey_added", target: admin.email, details: { label } });
  return { added: true, passkeys: (await credentialsOf(db, admin.id)).map(credShape) };
}

export async function removePasskey(db, admin, body, ip) {
  await enrolGuard(db, admin, ip);
  if (!sessionFresh(admin)) {
    await recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "passkey-stale" });
    requireFresh(admin);
  }
  const id = String((body && body.id) || "");
  const gone = id && id.length <= 256
    ? await db.query(`DELETE FROM centre_passkey_credentials WHERE credential_id = $1 AND admin_id = $2 RETURNING label`, [id, admin.id])
    : { rows: [] };
  if (!gone.rows.length) { await logEnrolRefusal(db, admin, ip); throw fail("centre.passkey_unknown", txt("passkey.notYours"), 404); }
  await audit(db, { adminName: admin.name, action: "centre.passkey_removed", target: admin.email, details: { label: gone.rows[0].label || "" } });
  return { removed: 1, passkeys: (await credentialsOf(db, admin.id)).map(credShape) };
}

/* ------------------------------------------------------------ the step-up
 * challenge for one act (the browser asks for this, runs the authenticator,
 * and sends the act with the assertion riding on it). */
export async function verifyOptions(db, admin, body, headers) {
  const act = String((body && body.act) || "");
  const params = actParams(act, (body && body.params) || {});
  if (!params) throw fail("centre.bad_request", txt("passkey.badRequest"));
  const mine = await credentialsOf(db, admin.id);
  if (!mine.length) throw fail("centre.passkey_none", txt("passkey.noneEnrolled"), 400, { enrolRequired: true });
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  if (!rpId) throw fail("centre.bad_request", txt("passkey.badRequest"));
  const challenge = await beginChallenge(db, admin.id, "verify", { act, paramsHash: paramsHashFor(act, body.params) });
  return { publicKey: {
    challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "required",
    allowCredentials: mine.map((r) => ({ type: "public-key", id: r.credential_id,
      transports: String(r.transports || "").split(",").filter(Boolean) })),
  } };
}

/* ------------------------------------------------------------ re-proof
 * The pop-up's two proofs, each bound to the SESSION's admin — neither
 * takes an address from the request, so neither can be aimed at another
 * account. A proof that verifies stamps the session's auth_at, and the
 * change that was refused proceeds on the same session. */
export async function reproofPassword(db, admin, token, body, ip) {
  if (await isLocked(db, admin.email, ip)) {
    await recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "password" });
    throw fail("centre.locked", txt("auth.locked"), 429);
  }
  const row = (await db.query(`SELECT * FROM centre_admins WHERE id = $1`, [admin.id])).rows[0];
  const okPw = !!row && row.status === "active" && verifyPassword(String((body && body.password) || ""), row.password_hash);
  await recordSigninAttempt(db, { email: admin.email, ip, ok: okPw, method: "password" });
  if (!okPw) throw fail("centre.auth_failed", txt("auth.currentMismatch"), 401);
  await stampSessionAuth(db, token);
  await audit(db, { adminName: admin.name, action: "centre.session_reproved", details: { method: "password" } });
  return { reproved: true };
}

export async function reproofOptions(db, admin, headers) {
  const mine = await credentialsOf(db, admin.id);
  if (!mine.length) throw fail("centre.passkey_failed", txt("passkey.failed"), 400);
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  if (!rpId) throw fail("centre.bad_request", txt("passkey.badRequest"));
  const challenge = await beginChallenge(db, admin.id, "reauth");
  return { publicKey: {
    challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "preferred",
    allowCredentials: mine.map((r) => ({ type: "public-key", id: r.credential_id,
      transports: String(r.transports || "").split(",").filter(Boolean) })),
  } };
}

export async function reproofFinish(db, admin, token, body, headers, ip) {
  const cred = (body && body.credential) || {};
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  const challenge = challengeOf(cred);
  const refuse = async () => {
    await recordSigninAttempt(db, { email: admin.email, ip, ok: false, method: "passkey" });
    throw fail("centre.passkey_failed", txt("passkey.failed"), 400);
  };
  if (!rpId || !challenge) return refuse();
  const spent = await spendChallenge(db, challenge, { purpose: "reauth", adminId: admin.id });
  if (!spent) return refuse();
  const credRow = (await credentialsOf(db, admin.id)).find((r) => r.credential_id === String(cred.id || ""));
  if (!credRow) return refuse();
  try { await verifyAssertion(db, cred, credRow, { challenge, origin, rpId }); } catch { return refuse(); }
  await recordSigninAttempt(db, { email: admin.email, ip, ok: true, method: "passkey" });
  await stampSessionAuth(db, token);
  await audit(db, { adminName: admin.name, action: "centre.session_reproved", details: { method: "passkey" } });
  return { reproved: true };
}

/* ------------------------------------------------------------ passkey
 * sign-in: the additional door. The challenge names the account; the
 * finish spends it before it knows anything else, exactly as Connect's
 * does. Refusals are the one generic sentence, recorded under the passkey
 * method — which the password lockout never counts. */
export async function signinOptions(db, body, headers, ip) {
  const email = String((body && body.email) || "").trim().toLowerCase();
  if (await isLocked(db, email, ip)) throw fail("centre.locked", txt("auth.locked"), 429);
  const admin = await adminByEmail(db, email);
  const creds = admin && admin.status === "active" ? await credentialsOf(db, admin.id) : [];
  if (!creds.length) {
    await recordSigninAttempt(db, { email, ip, ok: false, method: "passkey" });
    throw fail("centre.auth_failed", txt("passkey.failed"), 401);
  }
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  if (!rpId) throw fail("centre.bad_request", txt("passkey.badRequest"));
  const challenge = await beginChallenge(db, admin.id, "auth");
  return { publicKey: {
    challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "preferred",
    allowCredentials: creds.map((r) => ({ type: "public-key", id: r.credential_id,
      transports: String(r.transports || "").split(",").filter(Boolean) })),
  } };
}

export async function signinFinish(db, body, headers, ip) {
  const cred = (body && body.credential) || {};
  const origin = ceremonyOrigin(headers);
  const rpId = origin ? rpIdOf(origin) : "";
  const challenge = challengeOf(cred);
  const refuse = async (email = "") => {
    await recordSigninAttempt(db, { email, ip, ok: false, method: "passkey" });
    if (email) await audit(db, { adminName: "unknown", action: "centre.signin_failed", target: email, details: { method: "passkey" } });
    throw fail("centre.auth_failed", txt("passkey.failed"), 401);
  };
  if (!rpId || !challenge) return refuse();
  const spent = await spendChallenge(db, challenge, { purpose: "auth" });
  if (!spent) return refuse();
  const adminRow = (await db.query(`SELECT * FROM centre_admins WHERE id = $1`, [spent.admin_id])).rows[0];
  if (!adminRow || adminRow.status !== "active") return refuse(adminRow ? adminRow.email : "");
  if (await isLocked(db, adminRow.email, ip)) {
    await recordSigninAttempt(db, { email: adminRow.email, ip, ok: false, method: "passkey" });
    throw fail("centre.locked", txt("auth.locked"), 429);
  }
  const credRow = (await credentialsOf(db, adminRow.id)).find((r) => r.credential_id === String(cred.id || ""));
  if (!credRow) return refuse(adminRow.email);
  try { await verifyAssertion(db, cred, credRow, { challenge, origin, rpId }); } catch { return refuse(adminRow.email); }
  await recordSigninAttempt(db, { email: adminRow.email, ip, ok: true, method: "passkey" });
  return openSession(db, adminRow, { method: "passkey" });
}
