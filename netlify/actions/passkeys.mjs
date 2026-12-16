/* passkeys.mjs — PASSKEYS BUILT NATIVELY IN CONNECT: the WebAuthn ceremonies and their actions.
 * 13 November 2026 (QUEUE.md PASSKEYS).
 *
 * Nicholas's decision of 13 November 2026 REVERSES his 12 November 2026 redirect to the Netlify
 * Auth0 extension. He met Auth0's hosted sign-up page — a member asked to invent an Auth0 password
 * under a dev-….auth0.com tenant domain — and rejected the route. The ceremonies now run on
 * Connect's own pages and domain (RP id home.badgersupports.org), and the verification is
 * netlify/lib/webauthn.mjs on Node's built-in crypto: no third party holds any part of a member's
 * sign-in, and nothing here reads an AUTH0_* variable or the `auth0_signin` setting ever again.
 * Migration 052's two Auth0 tables stand dormant, deliberately (053's header says why).
 *
 *   passkeyRegisterOptions   tier user     My Account, Add a Passkey: a challenge for this member
 *   passkeyRegisterFinish    tier user     the browser's answer: verify, store the credential
 *   passkeyAuthOptions       tier public   the sign-in form, for an address the lookup offered a
 *                                          passkey for: a challenge bound to that account
 *   passkeyAuthFinish        tier public   the browser's answer: verify, open the session; the
 *                                          client then calls signinFinish for its payload, as a
 *                                          Google return does (the `pfin:` note carries Remember)
 *   myPasskeys               tier user     what My Account's Passkeys card shows: the member's
 *                                          passkeys, with labels and last-used
 *   passkeyRemove            tier user     remove one of the member's own passkeys
 *   reauthMethods            tier user     the re-authentication pop-up's menu: which proofs
 *                                          THIS session's account can offer (below)
 *   reauthPassword           tier user     the pop-up's password proof, under sign-in's own
 *                                          counter, lockout and CAPTCHA gate (below)
 *   passkeyReauthOptions     tier user     the pop-up's passkey proof: a challenge bound to
 *                                          this session's account, purpose 'reauth'
 *   passkeyReauthFinish      tier user     the pop-up's passkey answer: verify, stamp
 *   adminPasskeyClear        tier admin    in netlify/actions/people.mjs, beside the password
 *                                          reset it is modelled on (the lost-device case)
 *
 * NO SWITCH. The Auth0 route needed one because it depended on outside configuration that could
 * vanish; a native ceremony depends on nothing outside this codebase, and passkeys only ever ADD
 * a door — Google and the password are untouched by everything in this file, so a defect here
 * cannot lock anybody out, and there is nothing for a switch to protect.
 *
 * THE RULES THAT CARRY OVER, unchanged from the design both routes share:
 *   · A passkey attempt never counts as a password failure. Refusals from these actions are
 *     written to the sign-in log with method 'passkey', which lockoutCounts skips by name, and
 *     a cancelled ceremony never reaches the server at all — the browser simply makes no finish
 *     call — so it writes nothing and counts nothing.
 *   · The ceremonies prove everything themselves. The lookup's offer is only where the form
 *     lands; an authentication completes only against a stored credential, a live challenge
 *     bound to that account, and a signature that verifies.
 *   · A challenge is spent in the statement that reads it (DELETE … RETURNING), so a finish
 *     replayed or raced is refused; it lives five minutes.
 *   · The signature counter must advance. An authentication whose counter does not pass the
 *     stored one is refused — a cloned authenticator is the attack that check exists for.
 *
 * THE NOTE. Adding or removing a passkey emails the member (kind `passkey_note`, registered in
 * netlify/lib/mailkinds.mjs): what changed, when, and what to do if it was not them. That email
 * is the detection control for the attack this feature otherwise invites — a hijacked session
 * silently binding an attacker's passkey, which would survive a password reset. It is queued
 * here and in people.mjs's admin clear, rendered at queue time, and a failure to queue it never
 * fails the change itself.
 *
 * THE FIX PASS, 13 November 2026 — the best-practice check's two fix-before-publish items:
 *   · THE ORIGIN IS PINNED (V-4). Outside loopback the expected origin is PROD_ORIGIN below —
 *     the instance's own member domain, from its organisation config — never read off
 *     the request. Deriving it from the request's own Origin header made the verification's
 *     allowlist step a tautology: any host
 *     this function was ever reachable under became a valid ceremony origin and RP id.
 *     Phishing resistance survived that (the authenticator binds the real RP id into what it
 *     signs), but the check now holds as written. Loopback keeps request derivation — the rig
 *     runs real ceremonies there, and localhost is the only RP id WebAuthn allows it.
 *   · BIND AND REMOVE NEED A FRESH SIGN-IN (V-22). passkeyRegisterOptions,
 *     passkeyRegisterFinish and passkeyRemove first ask sessionFresh() (netlify/lib/auth.mjs):
 *     the session's own authentication (sessions.auth_at, migration 054) must be within
 *     STEP_UP_FRESH_MIN. A stale session — one opened hours ago, or resumed from a remembered
 *     device, which is never fresh — is refused with the sign-in-again sentence and
 *     `reauthRequired: true`. The refusal changes nothing and counts nothing.
 *     The step-up is the server's alone — the Mock has no session age to judge, as sign-in's
 *     server half is the server's alone (api.mjs's `forget`). adminPasskeyClear is NOT gated:
 *     it is a director's action, tier-gated and logged, and out of this item's scope.
 *
 * THE RE-AUTHENTICATION POP-UP, 13 November 2026 — Nicholas's ruling on the fix pass's
 * screenshots: the card must not carry the sign-in-again sentence or a Sign In Again button.
 * A stale press on Add or Remove now opens a pop-up on the card, and the member proves who
 * they are IN PLACE — with a passkey they already hold, or with their password — and the
 * change that was refused proceeds on the same session. The freshness refusals above are
 * unchanged; only the surface moved, from a banner to the pop-up these actions serve:
 *   · Every re-auth action is bound to the SESSION's account (session.u). None of them takes
 *     an address from the request, so none of them can be aimed at another account's
 *     credential: the password action verifies the session account's password, and the
 *     passkey actions name only that account's stored credentials, under a challenge bound
 *     to that account with purpose 'reauth' — a challenge minted for signing in ('auth') or
 *     for registering ('register') cannot be spent here, nor this one there.
 *   · A proof that verifies stamps the session's auth_at (auth.mjs's stampSessionAuth), so
 *     the retried change passes sessionFresh() on the same session — no sign-out, no new
 *     session, and the member never leaves My Account.
 *   · THE PASSWORD PROOF IS NOT A SECOND, SOFTER DOOR. It runs sign-in's own defences in
 *     sign-in's order (api.mjs's `login`): the network flood ceiling first, then the lockout
 *     counted on the account, then — from the third failure — the CAPTCHA gate, verified
 *     BEFORE the password, its refusal writing nothing and moving no counter. A wrong
 *     password is logged with method 'password', so it counts toward the very lockout it
 *     rides, and hears the password-check sentence ("Current password is incorrect."), the
 *     words the site's other in-session password checks answer with. A passkey proof is
 *     logged with method 'passkey', which the lockout never counts — the standing rule.
 *   · GOOGLE CANNOT BE CONTAINED IN A POP-UP. A member whose account holds neither a
 *     passkey nor a live password credential is offered the ordinary Google door from the
 *     pop-up: googleStart with the intended change remembered client-side, so the return
 *     lands back on My Account with a fresh session (the callback's own createSession
 *     stamps auth_at) and the change starts there. That path LEAVES the page for Google
 *     and comes back — it is the site's real door, not an embedded copy of it.
 *   · A failed or cancelled proof changes nothing: no stamp, no ceremony, no change. The
 *     pop-up simply stays, or closes.
 *
 * THE LATER PASS, 13 November 2026 — the best-practice check's nine GAP rows, built after
 * passkeys were already live (each item's row number is the check's):
 *   · THE RECORD KEEPS WHAT THE CEREMONY REPORTED (V-10, V-14, V-15; migration 056). A
 *     registration now stores the UV bit, the backup flags and the AAGUID its attestation
 *     carried — all three were verified or parsed and then dropped — and an authentication
 *     refreshes the UV bit and the backup state beside the counter. None of it gates
 *     anything: UV stays a record, never a rule (the ceremonies still ask "preferred"),
 *     and the two backup bits are shown read-only on the member's card, because "is this
 *     passkey synced, or does it live only on the lost phone" is the first question a
 *     lost-device conversation asks. The AAGUID is stored and shown nowhere yet.
 *   · THE HANDLE IS OPAQUE NOW, AND A RETURNED ONE IS CHECKED (V-16, V-19; migration
 *     056). Registration options hand out the account's stored handle, or mint a random
 *     one when the account holds none — never a derivation of the address, which anyone
 *     could recompute for any address they chose. The challenge row carries the handle
 *     to the finish, which stores it on the credential. A credential registered before
 *     handles were stored holds none and signs in exactly as before; when an assertion
 *     RETURNS a user handle, it must equal the credential's stored handle — or, for
 *     those legacy rows, the retired derivation their options issued — and a mismatch
 *     is refused with the same generic sentence as every failed ceremony. This is one
 *     of two places this pass tightens acceptance (the other is V-8, below), and it
 *     can only bite an assertion presenting a handle that is not the account's own.
 *   · ACCEPTANCE EQUALS THE OFFER (V-8). A registration whose attested key declares an
 *     algorithm the options never offered — ES384/ES512 (-35/-36), which the library
 *     can verify — is refused and stores nothing. The second of this pass's acceptance
 *   · A RESET SAYS THE PASSKEYS SURVIVED (V-25). A password reset never touches a
 *     passkey, and that silence was the gap: a member whose password was reset could
 *     reasonably believe their passkeys died with it. The reset now says so at both of
 *     its ends — adminResetPassword's reply names how many passkeys the account holds,
 *     beside the code the director hands over; and when the member completes the reset
 *     by setting a new password, this family queues a "reset" variant (the SAME kind —
 *     no registry change) saying the passkeys still work and where to review them. An
 *     ordinary password change, with no reset in flight, sends none.
 *   · ENROLMENT HAS A CEILING AND A LOG (V-34). The trio that changes the passkey set
 *     runs under the network flood ceiling, like the pop-up's password proof; its
 *     refused finishes and removals write one content-free row each to the sign-in
 *     log — method 'passkey', so the password lockout never counts them — and ten
 *     counted refusals inside fifteen minutes pause the trio for the account until
 *     the window slides past. The stale refusals are logged too, under their own
 *     note, and never counted: the re-authentication detour is the designed path,
 *     not an attack shape, and pressing Add on an old session must not be able to
 *     pause a member's enrolment.
 */

import crypto from "node:crypto";
import { SETUP_NOT_OPEN, operatorAccount } from "../lib/setup.mjs";
import { centreDisabled } from "../lib/centre-service.mjs";
import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { shortId } from "../lib/store.mjs";
import { INSTANCE } from "../lib/instance.generated.mjs";
import { createSession, sessionCookie, logSignin, geoGate, geoFrom, isLockedOut, personFor, sessionFresh,
  sessionFreshWithin, SENSITIVE_FRESH_MIN,
  verifyPassword, pickCredential, lockoutCounts, stampSessionAuth,
  CAPTCHA_FAILURES, LOCKOUT_FAILURES, LOCKOUT_IP_FAILURES } from "../lib/auth.mjs";
import { checkLoginFlood } from "../lib/ratelimit.mjs";
import { verifyCaptcha, turnstileSiteKey } from "../lib/captcha.mjs";
import { readGoogleSetting, googleAvailableWith, allowedGoogleEmail } from "../lib/google-auth.mjs";
import {
  b64urlEncode, b64urlDecode, sha256, makeChallenge, userHandleFor,
  verifyRegistration, verifyAuthentication,
} from "../lib/webauthn.mjs";
import { MAIL_SITE, MAIL_COLOR, MAIL_FONT, mailEsc, mailOneLine, mailShellBand } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME, volLocal, volDateWords, volTimeWords } from "../lib/volcore.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* the runtime path for server messages: netlify/lib/srvtext.mjs */

export const PASSKEY_MAIL_KIND = "passkey_note";
const CHALLENGE_MINUTES = 5;
/* The relying party's displayed name is the instance's programme name, from the
 * organisation config (generated into instance.generated.mjs). The relying-party id
 * is the pinned ceremony origin's host (ceremonyOrigin below) — the instance's own
 * member domain, from the same config. Multi-organisation Phases 1 and 2. */
const RP_NAME = INSTANCE.org.programName;
const TRANSPORTS = ["internal", "hybrid", "usb", "nfc", "ble", "smart-card"];
/* The algorithms the ceremonies offer (V-8): ES256 first — the platform-authenticator
   algorithm — then RS256 and EdDSA. The list stands in one place because the registration
   finish holds an attested key to exactly it: the library verifies a packed signature
   under -35/-36 too, and until this pass a key declaring one of those was stored even
   though no options ever offered it. Acceptance now equals the offer. Nothing already
   stored can declare another algorithm — authenticators choose from pubKeyCredParams —
   so no live credential is affected. */
const PK_OFFERED_ALGS = [-7, -257, -8];

export const PASSKEY_MSG = {
  failed: () => fmt("srv:passkey:failed", "Passkey sign-in did not finish. Try again, or sign in another way."),
  badRequest: () => fmt("srv:passkey:bad-request", "That request is not complete. Go back and start again."),
  already: () => fmt("srv:passkey:already", "That passkey is already on your account."),
  notYours: () => fmt("srv:passkey:not-yours", "That passkey is not on your account."),
  added: () => fmt("srv:passkey:added", "Passkey added. You can now sign in with it."),
  removed: () => fmt("srv:passkey:removed", "Passkey removed. It no longer signs you in to Connect."),
  cleared: () => fmt("srv:passkey:cleared", "Passkeys removed. This member has no passkeys left on Connect."),
  none: () => fmt("srv:passkey:none", "This member has no passkeys on Connect."),
  signInAgain: () => fmt("srv:passkey:signin-again", "Sign in again to add or remove a passkey. For safety, adding or removing a passkey needs a sign-in from the last few minutes."),
  wrongPassword: () => fmt("srv:passkey:wrong-password", "Current password is incorrect."),
  enrolPaused: () => fmt("srv:passkey:enrol-paused", "Too many passkey changes were tried just now. Wait a few minutes, then try again."),
};

/* The V-22 gate, shared by the three member actions that change the passkey set: answers the
   refusal when the session's authentication is not fresh, null when it is. The flag beside
   the sentence is what the card keys its re-authentication pop-up on — the CAPTCHA refusal's
   `captchaRequired` is the shape this follows. */
function staleRefusal(session) {
  /* H-C5, 21 November 2026 — the sensitive set sessionFresh already gated (bind / remove)
     now asks for SENSITIVE_FRESH_MIN (ten minutes) rather than the general fifteen. */
  return sessionFreshWithin(session, SENSITIVE_FRESH_MIN) ? null : no(PASSKEY_MSG.signInAgain(), { reauthRequired: true });
}

/* CF-7, 21 November 2026 — a passkey note that could not be queued is retried once, and a
   second failure is recorded where a director can see it (Admin > Problem Reports, via
   recordProblem) instead of living only in this function's log. recordProblem is loaded
   dynamically: netlify/actions/problems.mjs reaches this file's neighbours through
   invites.mjs, so a static import would close a cycle. The change that prompted the note
   stands either way — this helper never throws and never changes a caller's answer. */
export async function queuePasskeyNoteOrRecord(a) {
  let r = await queuePasskeyNote(a);
  if (!r || !r.failed) return r;
  r = await queuePasskeyNote(a);
  if (!r || !r.failed) return r;
  try {
    const { recordProblem } = await import("./problems.mjs");
    await recordProblem({
      ref: crypto.randomBytes(3).toString("hex"), source: "server",
      username: String((a && a.username) || ""), action: "queuePasskeyNote",
      detail: `The passkey notification email could not be queued after a retry (change: ${String((a && a.change) || "added")}). The passkey change itself stands; the member has not been emailed about it.`,
    });
  } catch (e) { console.error("passkey note failure could not be recorded", (e && e.message) || e); }
  return r;
}

/* ------------------------------------------------------------ the enrolment guard (V-34)
   Enrolment's own ceiling, counted the way the lockout is counted — from the sign-in log,
   so it expires by itself and there is no second place for the state to go stale. A
   refused registration finish or removal writes one content-free row — method 'passkey',
   kind 'account-setup', the note 'passkey: enrol': no label, no credential id, nothing
   from the request body — and ENROL_FAIL_LIMIT of them inside the window pause the trio
   for the account. A refusal BY the ceiling writes nothing, on the CAPTCHA gate's
   precedent, so it cannot feed the count it enforces. The stale refusals are logged
   under 'passkey: stale' and never counted (see the header). Method 'passkey' keeps
   every row here out of the password lockout, which skips that method by name. */
const ENROL_FAIL_LIMIT = 10;
const ENROL_FAIL_WINDOW_MIN = 15;
async function enrolFailCount(username) {
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM signins
     WHERE ok = FALSE AND note = 'passkey: enrol' AND username = ${username}
       AND ts > NOW() - (${ENROL_FAIL_WINDOW_MIN} * INTERVAL '1 minute')`;
  return Number((rows[0] || {}).n || 0);
}
async function logEnrol(username, note, req, context) {
  await logSignin(username, false, note, clientIp(req), geoFrom(context),
    { kind: "account-setup", destination: "connect", method: "passkey", sessionUse: "existing", stage: "account-setup" });
}
/* The trio's shared front door, in sign-in's order: the network flood ceiling first (it
   writes nothing), then the account's enrolment pause. Answers the refusal, or null. */
async function enrolGuard(req, session) {
  const flood = await checkLoginFlood(clientIp(req));
  if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
  if (await enrolFailCount(session.u) >= ENROL_FAIL_LIMIT) return no(PASSKEY_MSG.enrolPaused());
  return null;
}

function clientIp(req) {
  return req.headers.get("x-nf-client-connection-ip")
      || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim()
      || "";
}
/* Where this ceremony must be answered for. PINNED, 13 November 2026 (best-practice check
   V-4): outside loopback the expected origin is the production origin, full stop — it is not
   read off the request. The earlier form derived it from the request's own Origin header,
   which made the verification's origin check a tautology: it compared the ceremony against
   whatever host served it, so any host this function was ever reachable under (a preview, a
   branch alias, a future mirror) became a valid ceremony origin and RP id. A ceremony minted
   for such a host now fails at the finish with the same generic sentence as every refusal —
   the options issued there name the pinned rp.id, and a browser on that host mints client
   data for its own origin, which the verification refuses. The RP id is the pinned origin's
   host.
   LOOPBACK KEEPS DERIVATION: the rig (ops/dev.mjs) serves this same code on localhost, where
   a browser suite runs real ceremonies, and localhost is the only RP id WebAuthn allows
   there — so on a loopback host the origin is still read off the request, exactly as the SSO
   doors read their return. An address that cannot be parsed is not loopback: it pins. */
/* The pinned origin is the instance's own member domain, from the organisation config
 * (generated into instance.generated.mjs). On instance #1 that is exactly the address this
 * line held as a literal until now; as a literal it would have pinned every other instance's
 * ceremonies to the home organisation's origin and refused them all, which is what the
 * standalone probes of multi-organisation Phase 2 (30 November 2026) caught. */
const PROD_ORIGIN = "https://" + INSTANCE.web.memberDomain;
function ceremonyOrigin(req) {
  let host = "";
  try { host = new URL(req.url).hostname; } catch { host = ""; }
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
  if (!loopback) return PROD_ORIGIN;
  const fromHeader = req && req.headers && req.headers.get ? (req.headers.get("origin") || "") : "";
  if (/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(fromHeader)) return fromHeader;
  try { return new URL(req.url).origin; } catch { return ""; }
}
const rpIdOf = (origin) => { try { return new URL(origin).hostname; } catch { return ""; } };

const iso = (v) => (v ? new Date(v).toISOString() : null);
async function credentialsOf(username) {
  const rows = await sql`
    SELECT credential_id, public_key, sign_count, transports, label, created_at, last_used_at,
           user_verified_registered, user_verified_last, backup_eligible, backup_state, aaguid, user_handle
      FROM passkey_credentials WHERE username = ${username} ORDER BY created_at, credential_id`;
  return rows;
}
/* The member's list shape. backupEligible/backupState are the stored bits (migration 056),
   null on a credential registered before they were kept — the card draws a line only for a
   bit it actually holds, so a legacy passkey's row reads exactly as it always did. The UV
   bits and the AAGUID stay off this shape: recorded, not displayed. */
const credShape = (r) => ({
  id: r.credential_id, label: r.label || "",
  transports: String(r.transports || "").split(",").filter(Boolean),
  createdAt: iso(r.created_at), lastUsedAt: iso(r.last_used_at),
  backupEligible: r.backup_eligible == null ? null : !!r.backup_eligible,
  backupState: r.backup_state == null ? null : !!r.backup_state,
});

/* A ceremony begun: the challenge's SHA-256 is the row's key, bound to the account and the
   purpose, five minutes to live. The challenge itself is never stored. A registration
   carries the user handle its options issued (migration 056), so the finish stores the
   handle the authenticator actually enrolled under; every other purpose leaves it null. */
async function beginChallenge(username, purpose, remember, handle = null) {
  const c = makeChallenge();
  await sql`DELETE FROM passkey_challenges WHERE expires_at < NOW() - INTERVAL '1 day'`;
  await sql`
    INSERT INTO passkey_challenges (challenge_hash, username, purpose, remember, expires_at, user_handle)
    VALUES (${c.hash}, ${username}, ${purpose}, ${!!remember},
            NOW() + (${CHALLENGE_MINUTES} * INTERVAL '1 minute'), ${handle})`;
  return c.challenge;
}
/* A ceremony answered: the row is spent in the statement that reads it, so the same finish
   sent twice — replayed, or raced by two requests — completes at most once. Answers the row
   only when it is live, of the expected purpose, and bound to the expected account. */
async function spendChallenge(challengeB64, purpose, username) {
  let raw;
  try { raw = b64urlDecode(challengeB64); } catch { return null; }
  if (raw.length !== 32) return null;
  const hash = sha256(raw).toString("hex");
  const rows = await sql`
    DELETE FROM passkey_challenges
     WHERE challenge_hash = ${hash} AND purpose = ${purpose} AND expires_at > NOW()
     RETURNING username, remember, user_handle`;
  if (!rows.length) return null;
  if (String(rows[0].username) !== String(username)) return null;
  return rows[0];
}
/* The challenge a finish carries is inside its client data — the JSON the authenticator
   signed over. Read it only to find which challenge row to spend; the full checks
   (type, challenge, origin) run inside the verification that follows. */
function challengeOf(body) {
  try {
    const cd = JSON.parse(b64urlDecode(body && body.response && body.response.clientDataJSON).toString("utf8"));
    return typeof cd.challenge === "string" ? cd.challenge : "";
  } catch { return ""; }
}
const plainLabel = (v) => mailOneLine(typeof v === "string" ? v : "").slice(0, 60);

/* A fresh user handle (V-16): 32 random bytes, base64url — opaque, unguessable, and
   carrying nothing about the person. The retired userHandleFor derived the handle FROM
   THE ADDRESS, so anyone could compute any member's handle; it survives in webauthn.mjs
   only as the expectation for credentials registered before handles were stored. */
function mintHandle() {
  return b64urlEncode(crypto.randomBytes(32));
}
/* The assertion's user handle, checked when the authenticator returns one (V-19). The
   client sends response.userHandle as base64url, "" when the authenticator returned
   none — so ABSENT IS NOT A REFUSAL: the check binds only a handle actually presented.
   The expectation is the credential's stored handle, or, for a credential registered
   before handles were stored (its row holds none), the retired derivation its options
   issued. Compared in constant time over the decoded bytes; a value that does not
   decode is a mismatch, not an error path of its own. */
function assertionHandleOk(body, credRow, username) {
  const sent = String((body && body.response && body.response.userHandle) || "");
  if (!sent) return true;
  const expected = (credRow && credRow.user_handle) || userHandleFor(username);
  try {
    const a = b64urlDecode(sent), b = b64urlDecode(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}
const transportsOf = (v) => (Array.isArray(v) ? v : [])
  .map((t) => String(t || "")).filter((t) => TRANSPORTS.includes(t)).slice(0, 8).join(",");

/* ------------------------------------------------------------ the note
   What the member is told, drawn once and stored on the row, like every family that renders at
   queue time. `change` is "added", "removed" or "reset" (V-25: a completed password reset,
   which changed no passkey and says so); an admin's clear says so, because the member
   should know it was not their own press. */
/* "CST" or "CDT" — the zone the note's own clock (volLocal, America/Chicago) is speaking in,
   for the date line of the owner's add-notice wording below. */
function zoneShort(at) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", timeZoneName: "short" }).formatToParts(new Date(at));
    const z = parts.find((x) => x.type === "timeZoneName");
    return z && z.value ? z.value : "";
  } catch { return ""; }
}

function passkeyNoteDraw({ change, label, byAdmin, at }) {
  const loc = volLocal(new Date(at).toISOString());
  const when = volDateWords(loc.date) + " at " + volTimeWords(loc.time);
  const name = mailOneLine(label || "").slice(0, 60);
  /* The removed and director-removed wordings are Nicholas's supplied texts of 13 November 2026
     (EMAIL-TEMPLATES items 27B–27C), each wired to its own copy: the removal has its own act and foot
     (srv:passkey:mail-act-removed / mail-foot-removed) instead of sharing the added notice's, and the
     director's clear has its own foot (mail-foot-admin). The added notice's words are untouched here —
     they are set on branch passkey-note-text-2026-11-13 (a19bf2f); at the merge, these removed/admin
     strings drop into that branch's restructured draw unchanged. */
  const subject = byAdmin
    ? fmt("srv:passkey:mail-subject-admin", "A director removed all of your Connect passkeys")
    : change === "added"
      ? fmt("srv:passkey:mail-subject-added", "A passkey was added to your Connect account")
      : change === "reset"
        ? fmt("srv:passkey:mail-subject-reset", "Your Connect password was reset")
      : fmt("srv:passkey:mail-subject-removed", "A passkey was removed from your Connect account");
  const C = MAIL_COLOR, F = MAIL_FONT;
  const p = (s, extra) => '<p style="margin:0 0 14px 0;font-family:' + F + ';font-size:16px;line-height:26px;color:' + C.ink + ';' + (extra || "") + '">' + s + "</p>";
  const link = MAIL_SITE + "/#/account";
  /* THE FRAME (EMAIL-STYLE, 15 November 2026; DIRECTION 2 by his ruling at 22:02 the same
     evening): the note's own shell, mailShellBand in netlify/lib/mailtpl.mjs — the slim brand
     band of the design research's Direction 2, picked after the notice weight ("the new
     passkey is too tight, it needs more formatting") and the full frame were both rejected
     for this kind. The house card and the footer band stay; the banner picture and the
     Resources band go — a security notice carries one event and nothing unrelated — and the
     action block is set apart in the panel below, the house box tint with the accent-red
     left edge, so the one part a member may have to act on is the one distinct element. The
     note's words — his supplied text included — are unchanged, and the plain-text half
     below is drawn as it was. */
  const shell = (inner, foot) => mailShellBand(subject, inner, foot);
  /* The action block set apart: the box tint with the accent-red left edge, the sign-in
     box's own pattern. The words arrive as the family's; the panel only sets them apart. */
  const panel = (inner) =>
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.box + '" ' +
    'style="background-color:' + C.box + ';"><tr><td style="border-left:3px solid ' + C.accent + ';padding:18px 20px;">' +
    inner + "</td></tr></table>";
  const panelLine = (s, last, bold) =>
    '<p style="margin:0' + (last ? "" : " 0 8px 0") + ';font-family:' + F + ';font-size:16px;line-height:26px;color:' +
    C.ink + ";" + (bold ? "font-weight:700;" : "") + '">' + s + "</p>";
  if (!byAdmin && change === "added") {
    /* THE ADD NOTICE IN THE OWNER'S WORDS, 13 November 2026. Nicholas supplied this text in
       full; it is the built-in wording for the add case, line for line. Its date line is his
       format — "Friday, November 13, 2026, at 7:09 PM CST" — so this branch builds its own
       `when` (comma, zone) rather than the shared one the removed and director sentences
       keep. {label} and {when} are the variables his text names; {link} in the steps is the
       My Account address this draw has always carried. The removed and director notices
       keep their wording below, unchanged. */
    const zone = zoneShort(at);
    const whenFull = volDateWords(loc.date) + ", at " + volTimeWords(loc.time) + (zone ? " " + zone : "");
    const what = fmt("srv:passkey:mail-what-added", "A new passkey ({label}) was added to your Badger Supports Connect account on {when}.", { label: name || fmt("srv:passkey:mail-unnamed", "unnamed"), when: whenFull });
    const nowLine = fmt("srv:passkey:mail-now-added", "This passkey can now be used to sign in to your account.");
    const okLine = fmt("srv:passkey:mail-ok-added", "If you made this change, no action is needed.");
    const act = fmt("srv:passkey:mail-act-added", "If you did not authorize this change:\n1. Visit My Account ({link}) and remove the unrecognized passkey.\n2. Notify a Badger Supports director immediately.\nImportant: Resetting your password will not disable an existing passkey. The passkey must be removed separately.", { link });
    const foot = fmt("srv:passkey:mail-foot-added", "This is an automated security notification from Badger Supports Connect.");
    /* In the HTML the My Account words carry the link, address in brackets as in his text;
       if a saved wording ever writes that segment differently, the plain words still show.
       The lines are drawn as the panel's own paragraphs — the lead bold, the warning's
       "Important:" in bold — where the flat <br> run of before gave the steps no priority
       over the line that asks for nothing. The words are the wording's, line for line. */
    const actHtml = act.split("\n").map((line, i, lines) => {
      let t = mailEsc(line)
        .replace(mailEsc("My Account (" + link + ")"), '<a href="' + mailEsc(link) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc("My Account (" + link + ")") + "</a>");
      if (i > 0 && line.indexOf("Important:") === 0) t = t.replace("Important:", "<strong>Important:</strong>");
      return panelLine(t, i === lines.length - 1, i === 0 && lines.length > 1);
    }).join("");
    const html = shell(
      p(mailEsc(what)) +
      p(mailEsc(nowLine)) +
      '<p style="margin:0 0 20px 0;font-family:' + F + ';font-size:16px;line-height:26px;color:' + C.ink + ';">' + mailEsc(okLine) + "</p>" +
      panel(actHtml), foot);
    const text = [what, "", nowLine, "", okLine, "", act, foot].join("\n");
    return { subject, html, text };
  }
  const what = byAdmin
    ? fmt("srv:passkey:mail-what-admin", "A Badger Supports director removed all passkeys from your Connect account on {when}. Those passkeys can no longer be used to sign in.", { when })
    : change === "reset"
      ? fmt("srv:passkey:mail-what-reset", "Your Connect password was reset on {when}. Your passkeys were not changed — the passkeys on your account still sign you in.", { when })
    : fmt("srv:passkey:mail-what-removed", "The passkey ({label}) was removed from your Badger Supports Connect account on {when}. It can no longer be used to sign in.", { label: name || fmt("srv:passkey:mail-unnamed", "unnamed"), when });
  const act = byAdmin
    ? fmt("srv:passkey:mail-act-admin", "If this was unexpected or you need help signing in, contact a Badger Supports director. Once you sign in, you can add a new passkey in My Account.")
    : change === "reset"
      ? fmt("srv:passkey:mail-act-reset", "You can review or remove your passkeys in My Account. If you did not ask for a password reset, tell a director.")
      : fmt("srv:passkey:mail-act-removed", "If you removed it, no action is needed. If this was unexpected, review your sign-in methods in My Account and notify a Badger Supports director immediately.");
  const foot = byAdmin
    ? fmt("srv:passkey:mail-foot-admin", "This is an automated security notification from Badger Supports Connect.")
    : change === "reset"
      ? fmt("srv:passkey:mail-foot-reset", "Sent because your Connect password was reset. This email is never switched off: it is how you would learn about a change you did not make.")
    : change === "removed"
      ? fmt("srv:passkey:mail-foot-removed", "This is an automated security notification from Badger Supports Connect.")
      : fmt("srv:passkey:mail-foot", "Sent because passkeys on your account changed. This email is never switched off: it is how you would learn about a change you did not make.");
  /* WF265-56: only the My Account words carry the link, as in the added branch above;
     the whole action sentence used to be one link, including words the link does not do
     (notifying a director). A wording with no My Account words draws no link. */
  const actHtml = mailEsc(act).replace(mailEsc("My Account"),
    '<a href="' + mailEsc(link) + '" style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + mailEsc("My Account") + "</a>");
  const html = shell(
    p(mailEsc(what)) +
    panel(panelLine(actHtml, true, false)), foot);
  const text = [subject, "", what, act + ": " + link, "", foot].join("\n");
  return { subject, html, text };
}
export function passkeyNoteSample() {
  return passkeyNoteDraw({ change: "added", label: "This phone", byAdmin: false, at: Date.now() });
}
/* Queue the note for one member. Never throws: the change that prompted it stands either way,
   and a failure is logged the way the report alerts log theirs. Filed under the MEMBER's
   account (the outbox's username is the account a row belongs to), addressed to the member,
   from directors@ like the other automatic families. */
export async function queuePasskeyNote(a) {
  try {
    return await asMaintenance(async () => {
      const username = String((a && a.username) || "");
      if (!username) return { queued: 0 };
      const at = Date.now();
      const change = a.change === "removed" ? "removed" : a.change === "reset" ? "reset" : "added";
      const m = passkeyNoteDraw({ change,
        label: a.label || "", byAdmin: !!a.byAdmin, at });
      const rows = await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                 meta, reply_to, from_name, subject, html, body)
        VALUES (${"m-" + shortId(12)}, ${PASSKEY_MAIL_KIND}, ${username}, ${username}, 'approved',
                ${String(a.actor || username)}, ${String(a.actor || username)}, NOW(), NOW(),
                ${JSON.stringify({ change, byAdmin: !!a.byAdmin })}::jsonb,
                ${VOL_SENDER}, ${VOL_FROM_NAME}, ${m.subject}, ${m.html}, ${m.text})
        RETURNING id`;
      if (rows.length) await wakeMailSender(rows.length);
      return { queued: rows.length };
    });
  } catch (e) {
    console.error("passkey note not queued", (a && a.username) || "", (e && e.message) || e);
    return { queued: 0, failed: true };
  }
}
/* The approved, due notes the sender may take, by id. There is no switch: a security note
   about your own account is not a subscription. mail.mjs asks only for a sender running as
   directors@ (invSenderOk), like the report alerts and the reminders. */
export async function passkeyClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const rows = await sql`
    SELECT o.id FROM mail_outbox o WHERE o.kind = ${PASSKEY_MAIL_KIND} AND o.state = 'approved'
      AND o.held_at IS NULL AND o.send_after <= NOW()
      AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
     ORDER BY o.send_after, o.id LIMIT ${lim}`;
  return rows.map((r) => r.id);
}

/* After a removal, the devices this member asked to be remembered on THROUGH A PASSKEY stop
   resuming: the remember row does not name which passkey opened it, so any passkey removal
   retires them all — the member signs in once more on that device, with any door they still
   hold. Password- and Google-remembered devices are untouched. */
async function retirePasskeyRemembers(username) {
  await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${username} AND value ->> 'm' = 'passkey'`;
}

export const passkeyRoutes = {
  /* ---------------- registration: the challenge (My Account, signed in) ---------------- */
  passkeyRegisterOptions: {
    tier: "user",
    async run({ req, session, context }) {
      const guard = await enrolGuard(req, session);
      if (guard) return guard;
      const stale = staleRefusal(session);
      if (stale) { await logEnrol(session.u, "passkey: stale", req, context); return stale; }
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      if (!rpId) return no(PASSKEY_MSG.badRequest());
      const mine = await credentialsOf(session.u);
      /* The handle this account enrols under (V-16): the one its stored credentials
         already carry, so every credential an authenticator makes for this account
         names the same user; a random one is minted only when the account holds no
         stored handle — a first passkey, or a set registered before handles were
         stored, whose next registration adopts the account to the opaque form. The
         challenge row carries it to the finish. */
      const held = mine.find((r) => r.user_handle);
      const handle = held ? String(held.user_handle) : mintHandle();
      const challenge = await beginChallenge(session.u, "register", false, handle);
      return ok({ publicKey: {
        challenge,
        rp: { id: rpId, name: RP_NAME },
        user: { id: handle, name: session.u, displayName: session.u },
        pubKeyCredParams: PK_OFFERED_ALGS.map((alg) => ({ type: "public-key", alg })),
        timeout: CHALLENGE_MINUTES * 60 * 1000,
        attestation: "none",
        authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
        excludeCredentials: mine.map((r) => ({ type: "public-key", id: r.credential_id,
          transports: String(r.transports || "").split(",").filter(Boolean) })),
      } });
    },
  },

  /* ---------------- registration: the answer ----------------
     Verifies the attestation against the spent challenge, stores the credential, and queues
     the note. A finish replayed or raced is refused by the spend; a credential already on
     the account is refused by the primary key. */
  passkeyRegisterFinish: {
    tier: "user",
    async run({ body, req, session, context }) {
      const guard = await enrolGuard(req, session);
      if (guard) return guard;
      const stale = staleRefusal(session);
      if (stale) { await logEnrol(session.u, "passkey: stale", req, context); return stale; }
      /* Every refusal from here is a failed enrolment attempt, and is counted (V-34). */
      const enrolFail = () => logEnrol(session.u, "passkey: enrol", req, context);
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      const challenge = challengeOf(body);
      if (!rpId || !challenge) { await enrolFail(); return no(PASSKEY_MSG.failed()); }
      const spent = await spendChallenge(challenge, "register", session.u);
      if (!spent) { await enrolFail(); return no(PASSKEY_MSG.failed()); }
      let reg;
      try {
        reg = verifyRegistration({
          attestationObject: b64urlDecode(body.response.attestationObject),
          clientDataJSON: b64urlDecode(body.response.clientDataJSON),
          challenge, origin, rpId,
        });
      } catch { await enrolFail(); return no(PASSKEY_MSG.failed()); }
      /* The offered list is the accepted list (V-8): a key declaring an algorithm no
         options offered is refused here, before anything is stored — the library's
         ability to verify -35/-36 is not an offer to enrol under them. */
      if (!PK_OFFERED_ALGS.includes(reg.publicKeyAlg)) { await enrolFail(); return no(PASSKEY_MSG.failed()); }
      const credId = b64urlEncode(reg.credentialId);
      /* The client also names the credential it made (body.id); the attested id is the one
         that is stored, and a disagreement between the two is a refusal, not a choice. */
      if (body.id && String(body.id) !== credId) { await enrolFail(); return no(PASSKEY_MSG.failed()); }
      const before = (await credentialsOf(session.u)).length;
      const label = plainLabel(body.label) ||
        fmt("srv:passkey:default-label", "Passkey {n}", { n: before + 1 });
      const inserted = await sql`
        INSERT INTO passkey_credentials (credential_id, username, public_key, sign_count, transports, label,
                                         user_verified_registered, backup_eligible, backup_state, aaguid, user_handle)
        VALUES (${credId}, ${session.u}, ${b64urlEncode(reg.publicKeyCose)}, ${reg.signCount},
                ${transportsOf(body.response.transports)}, ${label},
                ${reg.userVerified}, ${reg.backupEligible}, ${reg.backupState}, ${reg.aaguid},
                ${spent.user_handle || userHandleFor(session.u)})
        ON CONFLICT (credential_id) DO NOTHING RETURNING credential_id`;
      if (!inserted.length) { await enrolFail(); return no(PASSKEY_MSG.already()); }
      await queuePasskeyNoteOrRecord({ username: session.u, change: "added", label, actor: session.u });
      const mine = await credentialsOf(session.u);
      return ok({ added: true, passkeys: mine.map(credShape),
                  _log: { summary: fmt("srv:passkey:log-add", "Passkey added for {who}", { who: session.u }),
                          target: "passkey_credentials", prev: { credentials: before }, next: { credentials: mine.length } } });
    },
  },

  /* ---------------- authentication: the challenge (the sign-in form) ----------------
     The same refusals `login` carries, in the same order — the network ceiling first, then
     the country rule, then the lockout keyed on the address as typed — and the same constant
     generic refusal for an address that resolves to nobody, an inactive person, or a person
     with no passkey: the lookup already decided what the form offers, and this call teaches
     nothing more. */
  passkeyAuthOptions: {
    tier: "public",
    shape(body) {
      const email = String(body.email || "").trim();
      return email && email.length <= 254 && email.includes("@")
        ? null : { ok: false, error: PASSKEY_MSG.failed() };
    },
    async run({ body, req, context }) {
      const ip = clientIp(req);
      const flood = await checkLoginFlood(ip);
      if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
      const geo = geoFrom(context);
      const typed = String(body.email || "").trim().toLowerCase();
      const gate = geoGate(geo, body.geo);
      if (gate.refused) {
        await logSignin(typed, false, gate.note, ip, geo,
          { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
        return no(fmt("srv:auth:sign-in-is-available-only", "Sign-in is available only from within the United States. If you're traveling, contact a director."));
      }
      if (await isLockedOut(typed, ip)) {
        await logSignin(typed, false, "locked", ip, geo,
          { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
        return no(fmt("srv:auth:too-many-sign-in-attempts", "Too many sign-in attempts. Wait 15 minutes and try again."));
      }
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      if (!rpId) return no(PASSKEY_MSG.badRequest());
      const username = (await personFor(typed)) || "";
      const rows = username ? await sql`SELECT active FROM people WHERE username = ${username}` : [];
      const creds = username && rows.length && rows[0].active ? await credentialsOf(username) : [];
      if (!creds.length) return no(PASSKEY_MSG.failed());
      const challenge = await beginChallenge(username, "auth", body.remember === true);
      return ok({ publicKey: {
        challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "preferred",
        allowCredentials: creds.map((r) => ({ type: "public-key", id: r.credential_id,
          transports: String(r.transports || "").split(",").filter(Boolean) })),
      } });
    },
  },

  /* ---------------- authentication: the answer ----------------
     Spends the challenge, verifies the assertion against the stored key, checks the counter
     advanced, and opens the session. The payload is signinFinish's, exactly as a Google
     return takes it: the session cookie is set here and the `pfin:` note carries the
     Remember choice for signinFinish to spend. Every refusal is the one generic sentence,
     logged with method 'passkey' — which the lockout never counts. */
  passkeyAuthFinish: {
    tier: "public",
    shape(body) {
      return challengeOf(body) ? null : { ok: false, error: PASSKEY_MSG.failed() };
    },
    async run({ body, req, context, setCookie }) {
      const ip = clientIp(req);
      const geo = geoFrom(context);
      const refuse = async (username, note) => {
        await logSignin(username || "", false, note, ip, geo,
          { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
        return no(PASSKEY_MSG.failed());
      };
      const flood = await checkLoginFlood(ip);
      if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
      const gate = geoGate(geo, body.geo);
      if (gate.refused) return refuse(String(body.email || "").trim().toLowerCase(), gate.note);
      const challenge = challengeOf(body);
      if (!challenge) return refuse("", "passkey: refused");
      /* The challenge names the account; spend it against the credential the browser answered
         with — the row's account must own that credential, which the read below settles. */
      let rawChallenge;
      try { rawChallenge = b64urlDecode(challenge); } catch { return refuse("", "passkey: refused"); }
      if (rawChallenge.length !== 32) return refuse("", "passkey: refused");
      const hash = sha256(rawChallenge).toString("hex");
      const spentRows = await sql`
        DELETE FROM passkey_challenges
         WHERE challenge_hash = ${hash} AND purpose = 'auth' AND expires_at > NOW()
         RETURNING username, remember`;
      if (!spentRows.length) return refuse("", "passkey: refused");
      const username = String(spentRows[0].username);
      /* CENTRE DISABLE (Phase 5 fix round): while a centre disable stands, a
         passkey sign-in completes only for the config-named operator — the
         router's rule for `resume`, applied here because the account is
         known only once the challenge is spent. The answer is the closed
         answer the router's gates give. */
      if ((await centreDisabled()) && username.toLowerCase() !== operatorAccount()) {
        await logSignin(username, false, "passkey: centre disabled", ip, geo,
          { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
        return { ok: false, error: fmt("srv:setup:not-open", SETUP_NOT_OPEN), setup: true };
      }
      if (await isLockedOut(username, ip)) {
        await logSignin(username, false, "locked", ip, geo,
          { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
        return no(fmt("srv:auth:too-many-sign-in-attempts", "Too many sign-in attempts. Wait 15 minutes and try again."));
      }
      const credId = String(body.id || "");
      const credRows = await sql`
        SELECT credential_id, public_key, sign_count, user_handle FROM passkey_credentials
         WHERE credential_id = ${credId} AND username = ${username}`;
      if (!credRows.length) return refuse(username, "passkey: refused");
      const people = await sql`SELECT tier, active FROM people WHERE username = ${username}`;
      if (!people.length || !people[0].active) return refuse(username, "passkey: refused");
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      let auth;
      try {
        auth = verifyAuthentication({
          authenticatorData: b64urlDecode(body.response.authenticatorData),
          clientDataJSON: b64urlDecode(body.response.clientDataJSON),
          signature: b64urlDecode(body.response.signature),
          challenge, origin, rpId,
          publicKeyCose: b64urlDecode(credRows[0].public_key),
        });
      } catch { return refuse(username, "passkey: refused"); }
      /* The counter rule in its specification form: a clone is suspected only when BOTH
         counts are non-zero and the new one does not exceed the stored one — an
         authenticator that reports no counter (0 at enrolment, 0 at sign-in, or a
         platform pair that mixes the two) is never refused over it, and the stored count
         never moves backwards. */
      const storedCount = Number(credRows[0].sign_count || 0);
      if (storedCount > 0 && auth.signCount > 0 && !(auth.signCount > storedCount)) {
        return refuse(username, "passkey: counter");
      }
      /* The handle the assertion returned, when it returned one (V-19): it must be the
         handle this credential was registered under. Checked last, so the note in the
         log means a genuine assertion from the right key naming the wrong user. */
      if (!assertionHandleOk(body, credRows[0], username)) {
        return refuse(username, "passkey: handle");
      }
      await sql`
        UPDATE passkey_credentials SET sign_count = GREATEST(sign_count, ${auth.signCount}), last_used_at = NOW(),
               user_verified_last = ${auth.userVerified}, backup_state = ${auth.backupState}
         WHERE credential_id = ${credId}`;
      const token = await createSession(username, people[0].tier, "passkey");
      const tokenHash = crypto.createHash("sha256").update(String(token)).digest("hex");
      await sql`
        INSERT INTO kv (key, value, updated_at)
        VALUES (${`pfin:${tokenHash}`},
                ${JSON.stringify({ remember: spentRows[0].remember === true, exp: Date.now() + 10 * 60 * 1000 })}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
      setCookie(sessionCookie(token));
      await logSignin(username, true, "", ip, geo,
        { kind: "authentication", method: "passkey", sessionUse: "new", stage: "authentication" });
      return ok({});
    },
  },

  /* ---------------- My Account: the list ---------------- */
  myPasskeys: {
    tier: "user",
    async run({ session }) {
      const mine = await credentialsOf(session.u);
      return ok({ passkeys: mine.map(credShape) });
    },
  },

  /* ---------------- My Account: remove one ----------------
     Only the member's own: the delete names the account as well as the credential, so an id
     from somebody else's account removes nothing and answers as though it were never there.
     The note goes out, and the member's passkey-remembered devices stop resuming. */
  passkeyRemove: {
    tier: "user",
    async run({ body, req, session, context }) {
      const guard = await enrolGuard(req, session);
      if (guard) return guard;
      const stale = staleRefusal(session);
      if (stale) { await logEnrol(session.u, "passkey: stale", req, context); return stale; }
      const id = String(body.id || "");
      if (!id || id.length > 256) { await logEnrol(session.u, "passkey: enrol", req, context); return no(PASSKEY_MSG.notYours()); }
      const gone = await sql`
        DELETE FROM passkey_credentials
         WHERE credential_id = ${id} AND username = ${session.u}
         RETURNING label`;
      if (!gone.length) { await logEnrol(session.u, "passkey: enrol", req, context); return no(PASSKEY_MSG.notYours()); }
      await retirePasskeyRemembers(session.u);
      await queuePasskeyNoteOrRecord({ username: session.u, change: "removed", label: gone[0].label || "", actor: session.u });
      const mine = await credentialsOf(session.u);
      return ok({ removed: 1, message: PASSKEY_MSG.removed(), passkeys: mine.map(credShape),
                  _log: { summary: fmt("srv:passkey:log-remove", "Passkey removed for {who}", { who: session.u }),
                          target: "passkey_credentials", prev: { credentials: mine.length + 1 }, next: { credentials: mine.length } } });
    },
  },

  /* ---------------- the re-authentication pop-up: the menu ----------------
     Which proofs the pop-up offers, judged on the SESSION's account alone: a passkey when
     the account holds one, a password field when a live credential stands (pickCredential's
     own reading — an expired reset code is not offered as a door that cannot open), the
     Google door when Google is available to this account's address, and the CAPTCHA site
     key the pop-up's widget renders with when the gate engages. Nothing here is a guard —
     each proof is verified by its own action below; this only keeps the pop-up from
     offering a proof the account does not hold. */
  reauthMethods: {
    tier: "user",
    async run({ session }) {
      const creds = await credentialsOf(session.u);
      const rows = await sql`SELECT kind, expires_at FROM credentials WHERE username = ${session.u}`;
      const google = googleAvailableWith(await readGoogleSetting()) && !!allowedGoogleEmail(session.u);
      return ok({ passkey: creds.length > 0, password: pickCredential(rows) != null, google,
                  captchaSiteKey: turnstileSiteKey() });
    },
  },

  /* ---------------- the re-authentication pop-up: the password proof ----------------
     Sign-in's defences, in sign-in's order, against the SESSION's account — the address is
     never read from the request, so this action cannot be pointed at anybody else's
     password. The flood ceiling first (it writes nothing), then the lockout counted on the
     account, then the CAPTCHA gate from the third failure — a token verified BEFORE the
     password, whose refusal writes nothing, moves no counter, and answers the generic
     sentence with the flag, exactly as `login` answers it. A wrong password is logged with
     method 'password' and so counts toward the lockout; the sentence it hears is the
     password-check sentence, not sign-in's generic one, because the holder is already
     signed in and there is no account left to hide. Success stamps the session and is
     logged like the site's other in-session password checks (api.mjs's adminSigninsIps and
     adminConcernUsage, whose shape this follows — with the CAPTCHA gate they predate). */
  reauthPassword: {
    tier: "user",
    async run({ body, req, context, session, token, setCookie }) {
      const ip = clientIp(req);
      const geo = geoFrom(context);
      const record = (succeeded, note) => logSignin(session.u, succeeded, note, ip, geo,
        { kind: "password-check", destination: "connect", method: "password", sessionUse: "existing", stage: "password-check" });
      const flood = await checkLoginFlood(ip);
      if (flood) return no(flood.error, { retryAfter: flood.retryAfter });
      const counts = await lockoutCounts(session.u, ip);
      if (counts.userFails >= LOCKOUT_FAILURES || counts.ipFails >= LOCKOUT_IP_FAILURES) {
        await record(false, "locked");
        return no(fmt("srv:auth:too-many-sign-in-attempts", "Too many sign-in attempts. Wait 15 minutes and try again."));
      }
      if (counts.userFails >= CAPTCHA_FAILURES) {
        let host = "";
        try { host = new URL(req.url).hostname; } catch { host = ""; }
        const verdict = await verifyCaptcha(String(body.captchaToken || ""), ip, { hostname: host });
        if (!verdict.ok) return { ok: false, error: fmt("srv:auth:incorrect-email-or-password", "Incorrect email or password."), captchaRequired: true };
      }
      const nextFlag = counts.userFails + 1 >= CAPTCHA_FAILURES ? { captchaRequired: true } : {};
      const password = String(body.password || "");
      if (!password) return no(PASSKEY_MSG.wrongPassword(), nextFlag);
      const check = await verifyPassword(session.u, password);
      if (!check.ok) {
        await record(false, "bad password");
        return no(PASSKEY_MSG.wrongPassword(), nextFlag);
      }
      await record(true, check.how);
      /* H-C5 — the step-up proof stamps this session in place (stampSessionAuth): the
         settled design of 13 November 2026, which the CF build itself recorded as its
         deviation from the ruling's rotation words, and the one suite_passkeys pins —
         the same session reads fresh after the proof, nobody signs in again. Rotation
         stands at sign-in, where every sign-in mints a fresh session. */
      await stampSessionAuth(token, "password");
      return ok({});
    },
  },

  /* ---------------- the re-authentication pop-up: the passkey proof, the challenge -------
     A challenge bound to the SESSION's account with purpose 'reauth' — spendChallenge's
     purpose binding is what keeps a sign-in or registration challenge from being spent
     here, and this one there. The account holding no passkey is refused with the generic
     sentence; the pop-up never offers this proof to such an account (reauthMethods), so
     the refusal is only ever met by a request made outside the card. */
  passkeyReauthOptions: {
    tier: "user",
    async run({ req, session }) {
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      if (!rpId) return no(PASSKEY_MSG.badRequest());
      const creds = await credentialsOf(session.u);
      if (!creds.length) return no(PASSKEY_MSG.failed());
      const challenge = await beginChallenge(session.u, "reauth", false);
      return ok({ publicKey: {
        challenge, rpId, timeout: CHALLENGE_MINUTES * 60 * 1000, userVerification: "preferred",
        allowCredentials: creds.map((r) => ({ type: "public-key", id: r.credential_id,
          transports: String(r.transports || "").split(",").filter(Boolean) })),
      } });
    },
  },

  /* ---------------- the re-authentication pop-up: the passkey proof, the answer ----------
     The authentication ceremony's own checks, against the session account's stored
     credential: the challenge spent for purpose 'reauth' and this account, the signature
     verified, the counter held to the specification's rule. Success stamps the session;
     every refusal is the generic sentence, logged with method 'passkey' — which the
     lockout never counts, the standing rule for passkey attempts. */
  passkeyReauthFinish: {
    tier: "user",
    async run({ body, req, context, session, token, setCookie }) {
      const ip = clientIp(req);
      const geo = geoFrom(context);
      const refuse = async (note) => {
        await logSignin(session.u, false, note, ip, geo,
          { kind: "password-check", destination: "connect", method: "passkey", sessionUse: "existing", stage: "password-check" });
        return no(PASSKEY_MSG.failed());
      };
      const challenge = challengeOf(body);
      if (!challenge) return refuse("passkey: refused");
      const spent = await spendChallenge(challenge, "reauth", session.u);
      if (!spent) return refuse("passkey: refused");
      const credId = String(body.id || "");
      const credRows = await sql`
        SELECT credential_id, public_key, sign_count, user_handle FROM passkey_credentials
         WHERE credential_id = ${credId} AND username = ${session.u}`;
      if (!credRows.length) return refuse("passkey: refused");
      const origin = ceremonyOrigin(req);
      const rpId = rpIdOf(origin);
      let auth;
      try {
        auth = verifyAuthentication({
          authenticatorData: b64urlDecode(body.response.authenticatorData),
          clientDataJSON: b64urlDecode(body.response.clientDataJSON),
          signature: b64urlDecode(body.response.signature),
          challenge, origin, rpId,
          publicKeyCose: b64urlDecode(credRows[0].public_key),
        });
      } catch { return refuse("passkey: refused"); }
      const storedCount = Number(credRows[0].sign_count || 0);
      if (storedCount > 0 && auth.signCount > 0 && !(auth.signCount > storedCount)) {
        return refuse("passkey: counter");
      }
      /* The handle check, the sign-in finish's own (V-19): a proof naming another
         account's handle is not this account's proof. */
      if (!assertionHandleOk(body, credRows[0], session.u)) {
        return refuse("passkey: handle");
      }
      await sql`
        UPDATE passkey_credentials SET sign_count = GREATEST(sign_count, ${auth.signCount}), last_used_at = NOW(),
               user_verified_last = ${auth.userVerified}, backup_state = ${auth.backupState}
         WHERE credential_id = ${credId}`;
      /* H-C5 — the in-place stamp, as in reauthPassword above. */
      await stampSessionAuth(token, "passkey");
      await logSignin(session.u, true, "", ip, geo,
        { kind: "password-check", destination: "connect", method: "passkey", sessionUse: "existing", stage: "password-check" });
      return ok({});
    },
  },
};
