/* Passwords, sessions, and the lockout.

   Three things this file exists to get right, each of which the Apps Script backend got
   wrong or could not do at all:

   1. A real slow hash. Apps Script hashed with a single SHA-256 round because that is what
      it had. PBKDF2-SHA256 at 210,000 iterations is the OWASP figure for this algorithm and
      costs about a tenth of a second here — which Netlify Functions allow and Apps Script
      did not. The iteration count is stored per row, so raising it later does not invalidate
      anyone's password.
   2. A session the page's own scripts cannot read. The session is an httpOnly cookie; the
      database stores only its SHA-256, so a copy of the database yields no live sessions.
   3. A lockout that is computed, not remembered. Five failures in fifteen minutes locks the
      address for fifteen minutes and then stops on its own, because the window slides.

   THE HONEST LIMIT, stated here so nobody has to infer it (A502). PBKDF2-SHA256 at 210,000
   iterations protects against someone who can READ the database — a stolen backup, a leaked
   query result, a support ticket with a row pasted into it. It would not hold up long against
   someone who took a copy and attacked it OFFLINE with purpose-built hardware: PBKDF2 is
   memory-cheap, which is exactly what GPUs are good at, and the passwords protected here are
   the ones people choose for a student intranet. If that threat ever becomes real the answer
   is a memory-hard hash (scrypt or Argon2id), not a bigger iteration count — and the per-row
   iteration column exists so the change can be made one sign-in at a time.

   What follows from that: this file is not a reason to store anything here that would be
   damaging if read. It holds passwords because a site needs sign-in, and nothing else. */

import crypto from "node:crypto";
import { sql, asMaintenance } from "./db.mjs";
/* Only the document id, and only so readSession's subquery names the same document the
   acceptance rows were filed under. netlify/lib/notice.mjs imports nothing from here, so this
   is a one-way edge and not a cycle. */
import { NOTICE_DOC_ID } from "./notice.mjs";
/* Only the sweep interval, and only so the housekeeping below trims the rows that file makes.
   netlify/lib/idem.mjs imports nothing from here, so this is a one-way edge and not a cycle. */
import { IDEM_SWEEP_HOURS } from "./idem.mjs";
/* Only the availability rule, so a Google session stops the moment Google sign-in is switched off or its
   configuration is removed. netlify/lib/google-auth.mjs imports db.mjs and store.mjs and nothing from here, so this
   is a one-way edge and not a cycle. GOOGLE-SIGNIN, 30 October 2026. */
import { googleAvailableWith, GOOGLE_SETTING_KEY } from "./google-auth.mjs";
import { INSTANCE } from "./instance.generated.mjs";
/* PASSKEYS, 13 November 2026 — the Auth0 import that stood here is gone with the route it served.
   A native passkey session (netlify/actions/passkeys.mjs) is an ordinary session: it ends by
   sign-out, a password change or deactivation, like a password session, so no availability rule
   rides the session read for it. personFor lives below now, moved from the retired
   netlify/lib/auth0-auth.mjs: the sign-in lookup and the passkey ceremonies resolve an address
   through it, and it reads people and person_alias and nothing else. */

/* ONE ACCOUNT, MORE THAN ONE ADDRESS TO SIGN IN WITH.
 *
 * Nicholas, 1 August 2026: "I want to have one account where I can sign in with either
 * nicholas or sinn @badgersupports.org."
 *
 * Everything the site holds about a person is keyed on `people.username`. An alias is
 * resolved to that username HERE, before anything else runs, so there is exactly one record,
 * one password and one training history whichever address was typed. A second account that
 * merely looks the same would be two of each, and the second one is always the one holding
 * the training somebody actually did.
 *
 * A username that IS a people row always wins over an alias pointing elsewhere: a real
 * account can never be shadowed by somebody else's alias, whatever order they were created in.
 */
export async function resolveUsername(typed) {
  const u = String(typed || "").trim().toLowerCase();
  if (!u) return "";
  const own = await sql`SELECT username FROM people WHERE username = ${u}`;
  if (own.length) return own[0].username;
  const alias = await sql`SELECT username FROM person_alias WHERE alias = ${u}`;
  return alias.length ? alias[0].username : u;
}

export async function aliasesFor(username) {
  const rows = await sql`SELECT alias FROM person_alias WHERE username = ${username} ORDER BY alias`;
  return rows.map((r) => r.alias);
}

export const PBKDF2_ITERATIONS = 210000;
export const PBKDF2_ALGO = "pbkdf2-sha256";
const PBKDF2_KEYLEN = 32;

export const SESSION_COOKIE = "__Host-bsi_sess";
/* The name this cookie carried before the __Host- prefix (H-C5, 21 November 2026). The router
   still READS it as a fallback so a cookie set before this change — and the suites that send
   the old name — keep working until those rows expire (twelve hours at most); only the new
   name is ever SET. A sign-out deletes the session row itself, so a lingering old-name cookie
   names a row that no longer exists and opens nothing. */
export const LEGACY_SESSION_COOKIE = "bsi_sess";
/* Twelve rather than six, decided by Nicholas on 1 August 2026 as part of Q21.
 *
 * Every re-authentication is a fresh wake of a database billed by the time it stays awake, and
 * six hours puts one in the middle of an ordinary working day: somebody who signs in at nine is
 * asked again mid-afternoon. Twelve covers a day without covering a second one.
 *
 * The honest cost, stated because it is a security trade and not a free win: a session that has
 * been taken stays usable for up to twelve hours instead of six. What bounds the damage is not
 * this number — it is that sign-out ends the session server-side, a password change invalidates
 * the row, and anything that WRITES still re-checks the database on every request. */
export const SESSION_HOURS = 12;
/* H-C5, 21 November 2026 — TWO FURTHER LIMITS ON THE SAME ROW, enforced in readSession.
   IDLE: a session unused for thirty minutes ends, however much of its twelve hours remains.
   `last_seen` is refreshed once it is five minutes stale (ACTIVITY_REFRESH_MIN below), so the
   idle bound readSession can prove is thirty minutes plus at most that five-minute lag.
   ABSOLUTE: twelve hours from issue — the same span expires_at already carries, restated in
   readSession so the limit is enforced where sessions are read and not only where they are
   minted. */
export const SESSION_IDLE_MIN = 30;
export const ACTIVITY_REFRESH_MIN = 5;

/* Two thresholds, not one, and the second one is much higher on purpose.
 *
 * Five failures against one ADDRESS in fifteen minutes locks that address. That is the
 * protection that matters: it stops someone guessing at a person's password, and it cannot
 * inconvenience anybody else.
 *
 * The per-network count exists to stop enumeration — a script trying four guesses each
 * against a hundred addresses never trips a per-address lock. But it cannot be five, and
 * this was found the hard way: the first acceptance run locked itself out of its own site,
 * and everybody on campus wifi shares a handful of addresses. Five failures across the whole
 * organisation in a quarter of an hour is an ordinary Monday, not an attack. Fifty from one
 * address in fifteen minutes is one every eighteen seconds, which is a script.
 *
 * Fifty is a starting figure, not a measurement. The sign-in log holds what actually happens;
 * check it against this number after the first week live and move it on evidence. */
export const LOCKOUT_FAILURES = 5;
export const LOCKOUT_IP_FAILURES = 50;
export const LOCKOUT_WINDOW_MIN = 15;

/* WHEN A SIGN-IN ATTEMPT MUST FIRST PROVE IT IS A PERSON. CAPTCHA-GATE, 13 November 2026 —
 * Nicholas's words: "if it fails more than once they should be served a captcha." More than
 * once is two, so the challenge is required from the third attempt: attempts one and two
 * never involve Cloudflare at all. The count is the lockout's own — `lockoutCounts` above,
 * the address as typed, the same window — read by netlify/functions/api.mjs's `login` beside
 * the lockout check, so the gate and the lockout can never disagree about how many failures
 * an address has. The gate refuses WITHOUT writing to the sign-in log (the flood refusal in
 * `login` is the precedent), so a refused challenge does not move this count: an attacker
 * cannot use the gate to push a member toward the lockout faster. What the check itself is
 * lives in netlify/lib/captcha.mjs. */
export const CAPTCHA_FAILURES = 2;

/* HOW LONG A RESET CODE LIVES. AUTH-001, 28 August 2026 — until then it lived for ever.
 *
 * `adminResetPassword` retires every password on an account, mints a six-digit code, and hands
 * it back IN CLEAR so a director can read it out. That is the most dangerous thing this backend
 * produces: not a proof that somebody signed in, but the means to. It had no expiry at all, so a
 * code glimpsed over a shoulder in August still opened the account in March.
 *
 * TWELVE HOURS, and the number is taken from what this build already decided rather than picked.
 * SESSION_HOURS above is twelve — this site's own statement of "as long as one person's day".
 * A reset code may not outlive a session, because it is strictly worse than one: a session is
 * bound to a browser and ends when the password changes, and a code is a string that travels
 * through a reply and then through a conversation. The other anchor in the record is the
 * remember token's thirty days, which is plainly the wrong order of magnitude for something read
 * aloud at a desk. Twelve is the longest of the defensible numbers, chosen because the failure
 * mode of too-short is a member who cannot get in and has to find a director again.
 *
 * TO CHANGE IT: this constant and the INTERVAL in
 * netlify/database/migrations/012_reset_expiry/migration.sql, which only dates rows that existed
 * before that migration ran. ops/p15_resetexpiry.mjs is what fails if the two stop agreeing.
 *
 * THAT LAST SENTENCE WAS NOT TRUE UNTIL 31 AUGUST 2026 (RIG-DEAD-3). p15 asserted only that this
 * was a positive number, so the window could be — and, on the rig, was — widened to ten years
 * with the check still green. It now compares this constant against the migration's INTERVAL,
 * against SESSION_HOURS as a CEILING (a code may not outlive a session, which is the reasoning
 * above turned into an assertion, so widening both copies together still fails), against what
 * resetCodeExpiry() actually returns, and against the real reader at the edge of the window. */
export const RESET_CODE_TTL_HOURS = 12;

/** When a reset code minted now should stop working. */
export function resetCodeExpiry(now = Date.now()) {
  return new Date(now + RESET_CODE_TTL_HOURS * 3600 * 1000).toISOString();
}

/* ---------- hashing ---------- */

export function newSalt() {
  return crypto.randomBytes(16).toString("hex");
}

export function hashPassword(password, salt, iterations = PBKDF2_ITERATIONS) {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(String(password), String(salt), iterations, PBKDF2_KEYLEN, "sha256",
      (err, key) => (err ? reject(err) : resolve(key.toString("hex"))));
  });
}

/* Constant-time compare. A length-varying compare leaks the prefix a byte at a time. */
export function sameHash(a, b) {
  const x = Buffer.from(String(a || ""), "utf8");
  const y = Buffer.from(String(b || ""), "utf8");
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

export async function makeCredential(password) {
  const salt = newSalt();
  const hash = await hashPassword(password, salt, PBKDF2_ITERATIONS);
  return { algo: PBKDF2_ALGO, hash, salt, iterations: PBKDF2_ITERATIONS };
}

/* ---------- the password order ----------
   own -> reset -> starter, and only the first one PRESENT is tried. Someone who has set
   their own password cannot be signed in with their starting password afterwards. This is
   the behaviour the retired Apps Script backend described in an if/else-if chain; here the order is data. */

export const KIND_ORDER = ["own", "reset", "starter"];

/* Pulled out as a pure function so the order can be tested without a database. The order is
   the whole security property: if a starter could still open an account after the person set
   their own password, changing a password would not close the old door. */
/* AUTH-001 — AN EXPIRED RESET CODE IS NOT A CREDENTIAL, so it is dropped before the order is
   read rather than refused after it. Dropping it means the order FALLS THROUGH: if a starting
   password is somehow still present it is tried next, exactly as it would have been if the reset
   had never been issued. Refusing after picking would have jammed the account instead.

   `own` and `starter` are never dated and are never dropped. A member's own password does not
   stop working because time passed, and a guard written as "keep only what is in date" would
   have signed nobody in at all on the day it shipped, while passing every test that only checks
   an expired code is refused.

   A `reset` row with NO expiry is treated as expired, and that is the fail-closed reading:
   migration 012 dated every row it found, and its one writer dates every row it makes (since 10 October
   2026 that is adminResetPassword alone: a merge no longer makes a code), so an
   undated reset code is a row this build did not produce and its age cannot be established. */
function credentialLive(row, now) {
  if (!row || row.kind !== "reset") return true;
  if (row.expires_at == null) return false;
  const at = new Date(row.expires_at).getTime();
  return Number.isFinite(at) && at > now;
}

export function pickCredential(rows, now = Date.now()) {
  const live = (rows || []).filter((r) => credentialLive(r, now));
  const byKind = new Map(live.map((r) => [r.kind, r]));
  const kind = KIND_ORDER.find((k) => byKind.has(k));
  return kind ? byKind.get(kind) : null;
}

export async function verifyPassword(username, password) {
  const rows = await sql`
    SELECT kind, algo, hash, salt, iterations, expires_at
      FROM credentials
     WHERE username = ${username}`;
  const c = pickCredential(rows);
  if (!c) return { ok: false, how: "no credential" };
  const attempt = await hashPassword(password, c.salt, c.iterations);
  return { ok: sameHash(attempt, c.hash), how: c.kind };
}

export async function setOwnPassword(username, password) {
  const c = await makeCredential(password);
  await sql`
    INSERT INTO credentials (username, kind, algo, hash, salt, iterations, updated_at)
    VALUES (${username}, 'own', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, NOW())
    ON CONFLICT (username, kind) DO UPDATE
      SET algo = EXCLUDED.algo, hash = EXCLUDED.hash, salt = EXCLUDED.salt,
          iterations = EXCLUDED.iterations, updated_at = NOW()`;
  /* Setting an own password retires the reset code and the starter. Leaving them behind
     would mean a password change did not actually close the old door. */
  await sql`DELETE FROM credentials WHERE username = ${username} AND kind IN ('reset','starter')`;
  await sql`UPDATE people SET must_change = FALSE, updated_at = NOW() WHERE username = ${username}`;
  /* A new password ends every session on every device. That is the point of changing one. */
  await sql`DELETE FROM sessions WHERE username = ${username}`;
  /* SEC-AUDIT F1, 13 November 2026 — AND THE REMEMBERED DEVICES. A `rem:` row in kv is a
     thirty-day door back in that `resume` opens with no password at all, and it is not a
     session, so the sweep above never reached it: change your password because a device is
     lost and the device kept its way in. Reproduced on the rig by the security audit of
     12 November 2026. Swept by the account named INSIDE the row, as the account merge
     sweeps it (netlify/actions/people.mjs), because the key is a hash of the token and
     nothing about the key can be matched on. */
  await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${username}`;
}

/* GOOGLE-RETIRE, 15 November 2026 — A GOOGLE SIGN-IN RETIRES THE STARTING PASSWORD.
 *
 * Nicholas's ruling of 15 November 2026: when a member signs in with Google and their
 * account still carries its starting password — `must_change` standing — that sign-in
 * retires it. Google is the normal door and the password a quiet fallback (his ruling of
 * 12 November 2026), and a Google sign-in proves the institution's own identity check, so
 * the member is not sent on the detour the flag exists to demand. Called from exactly one
 * place, googleCallback (netlify/actions/signin.mjs), after the person is matched, active
 * and bound and before their session is made: every Google sign-in at every door passes
 * through it, and no other route does. A passkey sign-in does not come here — a passkey is
 * a credential the member chose, and its ceremonies are a separate design — and neither
 * does `resume`, which spends a stored token and is not an authentication (the same
 * reasoning createSession's auth_at note gives).
 *
 * BOTH HALVES, IN THIS ORDER. The flag is a gate, not the credential: clearing it while a
 * starter still stood would leave a password somebody else chose able to open the account,
 * and the two doors read the flag itself, so able to open Badger SPILL on a password
 * session. So the issued credentials are deleted FIRST and the flag cleared SECOND — the
 * same pair setOwnPassword performs when a member chooses a password, and for the same
 * reason. A `reset` code goes with the starter: it is the other credential somebody else
 * issued, it stands second in the order above, and leaving it would leave the doors' own
 * sentence — "a starting or reset password was typed by somebody else; it does not open
 * Badger SPILL" — untrue of an account this function had cleared. A member's OWN password
 * is never touched. A failure between the delete and the clear leaves the flag standing
 * and the credential gone, so the member is asked to choose a password: the safe
 * direction to be wrong in, and the next Google sign-in finishes the job.
 *
 * THE SWEEP. Sessions and remembered devices end, as they end for setOwnPassword and for
 * adminResetPassword (SEC-AUDIT F1 is the lesson): a session or a remembered device
 * opened by the starting password must not outlive the credential that opened it, because
 * the doors read the flag this function has just cleared. The caller's own sign-in is
 * spared by construction — it has not made its session yet — and the "keep me signed in"
 * intent is re-issued by signinFinish afterwards, as it is for any Google return.
 *
 * Returns true when the flag stood and the retirement ran, false when there was nothing
 * to retire. The caller writes the outcome into the sign-in log's note: sign-in-time
 * events are that log's job, not the edit log's (record() in netlify/lib/editlog.mjs
 * says so itself), and the row already carries who, when and the method. No reason is
 * recorded, because none is asked. */
export async function retireStartingPassword(username) {
  const rows = await sql`SELECT must_change FROM people WHERE username = ${username}`;
  if (!rows.length || !rows[0].must_change) return false;
  await sql`DELETE FROM credentials WHERE username = ${username} AND kind IN ('starter', 'reset')`;
  await sql`UPDATE people SET must_change = FALSE, updated_at = NOW() WHERE username = ${username}`;
  await sql`DELETE FROM sessions WHERE username = ${username}`;
  await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${username}`;
  return true;
}

/* The person an address belongs to: their own address, or an alias of it (person_alias). An
   address that resolves to nobody answers "" — strict, because a caller that guessed here would
   hand one person's door to another. Moved from netlify/lib/auth0-auth.mjs on its retirement,
   13 November 2026; signinLookup's discipline (the same reads in the same order for every
   address) is written where it is used. */
export async function personFor(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e) return "";
  const own = await sql`SELECT username FROM people WHERE username = ${e}`;
  if (own.length) return own[0].username;
  const alias = await sql`SELECT username FROM person_alias WHERE alias = ${e}`;
  return alias.length ? alias[0].username : "";
}

/* ---------- sessions ---------- */

function tokenHash(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

/* GOOGLE-SIGNIN, 30 October 2026 — `method` says how the session was opened: "password" (the default, and every
   session that existed before) or "google". It decides two things and nothing else: a Google session skips the
   password-only gates (choosing your own password), and it ends when Google sign-in is switched off or unconfigured
   (readSession below). It never widens a tier, a grant or anything a person may do.
   PASSKEYS, 13 November 2026 — "passkey" takes the place "auth0" held for a day, for the sessions the
   native ceremonies open (netlify/actions/passkeys.mjs): a passkey session skips the same password-only
   gates, because no Connect password was typed on that route either — and, unlike the Auth0 session it
   replaces, it does not end when a setting changes, because there is no setting and no outside
   configuration for it to depend on. It ends the way a password session ends. Same one decision. */
export const SESSION_METHODS = Object.freeze(["password", "google", "passkey"]);
export async function createSession(username, tier, method = "password", opts = {}) {
  const how = SESSION_METHODS.includes(method) ? method : "password";
  const token = crypto.randomBytes(32).toString("hex");
  /* auth_at (migration 054) stamps WHEN the authentication that opened the session
     happened, and auth_method (migration 068) stamps WHICH proof it was — every caller
     of this function IS one (a password verified, a Google return, a passkey ceremony, the
     change-password re-issue, the invite finish) except one: `resume` in api.mjs, which
     spends a remember token. Spending a stored token is not an authentication, so resume
     passes { resumed: true } and its sessions carry neither stamp, which the step-ups
     below read as never fresh. The stamps are written here, in the insert, so no caller
     can forget them. */
  if (opts && opts.resumed) {
    await sql`
      INSERT INTO sessions (token_hash, username, tier, expires_at, method)
      VALUES (${tokenHash(token)}, ${username}, ${tier},
              NOW() + (${SESSION_HOURS} * INTERVAL '1 hour'), ${how})`;
  } else {
    await sql`
      INSERT INTO sessions (token_hash, username, tier, expires_at, method, auth_at, auth_method)
      VALUES (${tokenHash(token)}, ${username}, ${tier},
              NOW() + (${SESSION_HOURS} * INTERVAL '1 hour'), ${how}, NOW(), ${how})`;
  }
  return token;
}

/* STEP-UP FRESHNESS, 13 November 2026 (the passkey best-practice check, V-22).
 *
 * A short list of changes are worth more than a live session proves: a session lives twelve
 * hours, and one opened by a remembered device may be thirty days removed from the last time
 * anybody proved anything. Binding or removing a PASSKEY is the first change gated this way
 * (netlify/actions/passkeys.mjs): a passkey bound silently from a taken-over session survives
 * a password reset, so the bind — and the remove that could clear a member's own key ahead of
 * mischief — ask for a recent authentication, on top of the note email that reports the change.
 *
 * THE WINDOW IS FIFTEEN MINUTES, the site's own short unit: the sign-in lockout counts over
 * fifteen minutes, and `last_seen` goes stale at fifteen (Q21 below). The honest flow — sign
 * in, open My Account, press Add — takes seconds, and the ceremony's own challenge lives five
 * minutes, so fifteen never turns away a member who has just signed in; and it sits far
 * inside the twelve-hour session, which is the whole point. A session with no stamp — opened
 * by a resume, or opened before migration 054 — is never fresh: its holder is asked to sign
 * in again for this change, once, and for nothing else.
 */
export const STEP_UP_FRESH_MIN = 15;
export function sessionFresh(session, now = Date.now()) {
  return sessionFreshWithin(session, STEP_UP_FRESH_MIN, now);
}
export function sessionFreshWithin(session, minutes, now = Date.now()) {
  const at = session && session.authAt ? Number(session.authAt) : 0;
  return at > 0 && now - at <= minutes * 60 * 1000;
}
/* H-C5, 21 November 2026 — the freshness the SENSITIVE actions require: the set is the one
   sessionFresh already gates (binding or removing a passkey, netlify/actions/passkeys.mjs),
   and those now ask for ten minutes rather than fifteen. No other action gains a gate. */
export const SENSITIVE_FRESH_MIN = 10;

/* A FRESH PASSKEY PROOF, 24 November 2026. One gate asks more than sessionFresh() asks:
 * starting a View As (netlify/actions/viewas.mjs) was ruled by Nicholas to need a passkey
 * proof specifically. The re-authentication pop-up's password and Google proofs stamp the
 * session too, and a freshness-only check cannot tell them apart — which is how the first
 * build of View As came to accept any fresh sign-in for a start its ruling said needed a
 * passkey. So the stamp keeps the proof's method beside its moment (sessions.auth_method,
 * migration 068): createSession() writes the opening proof's, stampSessionAuth() writes
 * the pop-up proof's, and readSession() surfaces it as `am`. A session whose last proof
 * was not a passkey ceremony — or whose method no proof ever recorded — is not fresh for
 * this gate, however recent its stamp. */
export function sessionFreshPasskey(session, now = Date.now()) {
  return sessionFresh(session, now) && !!session && session.am === "passkey";
}

/* Q21 · A173. How stale `last_seen` is allowed to get before a request pays to refresh it.
 *
 * It used to be written on EVERY authenticated request, and a page load makes several, so
 * every read of this site was also a write. Nothing reads the column — grepped 1 August 2026
 * across the backend, the client, the gates and ops, and the only mention outside the schema
 * was the write itself.
 *
 * Deleting it was the other option and was rejected: a column whose only writer is removed
 * does not become absent, it becomes WRONG — frozen at the row's creation time, and the next
 * person to open it reads a confident wrong answer about when somebody was last here. A
 * fifteen-minute granularity is a true statement; "never updated" is a false one. This is the
 * same reasoning as `pruned` being returned rather than trimmed silently.
 */
export const LAST_SEEN_STALE_MIN = 15;

/* L2, 4 August 2026. `c` is the version of the privacy notice and terms this account has
 * agreed to — "" when it has agreed to none — and the router compares it against
 * NOTICE_VERSION before dispatching anything outside PRE_ACCEPTANCE_OK.
 *
 * IT IS A SUBQUERY INSIDE THE SELECT THIS FUNCTION WAS ALREADY MAKING, not a second read. Q21
 * spent a session removing per-request queries — a page load makes several requests and every
 * one of them passes through here, so a second statement here is a second statement on every
 * authenticated request on the site, for ever. The index on (username, doc_id, accepted_at
 * DESC, id DESC) in migration 008_acceptance is what keeps the subquery an index lookup rather
 * than a scan.
 *
 * WHY THE VERSION AND NOT A BOOLEAN. A boolean computed here would bake "is this current" into
 * the session read, and the answer changes when a new notice ships rather than when the session
 * does. Returning the string leaves the comparison in one place — accepts() in
 * netlify/lib/notice.mjs — and lets the payload report the actual version to the client, which
 * is what the screen needs to decide whether it is a first agreement or a re-agreement. */
export async function readSession(token) {
  if (!token) return null;
  const hash = tokenHash(token);
  /* GOOGLE-SIGNIN — the setting rides in the SAME statement, and only for a Google session, so a password session's
     read costs exactly what it did. A Google session whose route has been switched off, or whose configuration is
     gone, is not a session: switching Google off ends every one of them at their next request, whether or not the
     switch's own sweep (netlify/actions/signin.mjs) reached the row first.
     THE TIER AND ACTIVE ARE THE PERSON'S AS THEY ARE NOW, from the `people` row this statement already joins by key, so
     a change to either one bites at the person's next request whichever path made it and whether or not that path also
     wrote their sessions. `sessions.tier` is stamped at sign-in and is not what any request is authorised from. */
  const rows = await sql`
    SELECT s.username, p.name, p.tier, s.last_seen, s.issued_at, s.method, p.active, p.must_change, s.auth_at, s.auth_method,
           (SELECT a.version FROM acceptances a
             WHERE a.username = s.username AND a.doc_id = ${NOTICE_DOC_ID}
             ORDER BY a.accepted_at DESC, a.id DESC
             LIMIT 1) AS accepted_version,
           CASE WHEN s.method = 'google'
                THEN (SELECT k.value FROM kv k WHERE k.key = ${GOOGLE_SETTING_KEY}) END AS google_setting
      FROM sessions s JOIN people p ON p.username = s.username
     WHERE s.token_hash = ${hash} AND s.expires_at > NOW()`;
  if (!rows.length || !rows[0].active) return null;
  /* H-C5 — the idle and absolute limits. An idle or over-age row is DELETED, not merely
     refused, so the cookie that names it can never be revived by a later read. */
  const issuedMs = rows[0].issued_at ? new Date(rows[0].issued_at).getTime() : 0;
  const seenMs0 = rows[0].last_seen ? new Date(rows[0].last_seen).getTime() : 0;
  if ((issuedMs && Date.now() - issuedMs > SESSION_HOURS * 3600 * 1000) ||
      (seenMs0 && Date.now() - seenMs0 > SESSION_IDLE_MIN * 60 * 1000)) {
    await sql`DELETE FROM sessions WHERE token_hash = ${hash}`;
    return null;
  }
  const method = rows[0].method === "google" ? "google" : rows[0].method === "passkey" ? "passkey" : "password";
  if (method === "google" && !googleAvailableWith(rows[0].google_setting)) return null;
  /* Cheap liveness stamp; not a behavioural record — it says the session is in use, not
     what was opened. Refreshed only once it has gone stale, so an ordinary page load costs
     the read alone. H-C5: the refresh interval is ACTIVITY_REFRESH_MIN (five minutes), so
     the idle limit above can prove its thirty minutes. */
  const seen = rows[0].last_seen ? new Date(rows[0].last_seen).getTime() : 0;
  if (!seen || Date.now() - seen > ACTIVITY_REFRESH_MIN * 60 * 1000) {
    await sql`UPDATE sessions SET last_seen = NOW() WHERE token_hash = ${hash}`;
  }
  /* `am` is the method of this session's LAST proof (migration 068): the column when a
     proof has recorded it, and — for a row opened before the column existed, whose only
     proof is the one that opened it — the session's own method. A session with no stamp
     (a resume) has no proof to name: "". It rides in this same statement, like `c` above,
     so the passkey step-up costs no query of its own. */
  /* `mc` (CF-5, 21 November 2026): whether must_change stands on this account, read in the
     statement this function already makes, so the router's must-change gate costs no query.
     `issuedAt` rides along for the same reason: the absolute limit's own evidence. */
  return { u: rows[0].username, name: rows[0].name || "", t: rows[0].tier, a: rows[0].tier !== "member",
           c: rows[0].accepted_version || "", m: method, mc: !!rows[0].must_change,
           issuedAt: issuedMs,
           am: rows[0].auth_method || (rows[0].auth_at ? method : ""),
           authAt: rows[0].auth_at ? new Date(rows[0].auth_at).getTime() : 0 };
}

export async function endSession(token) {
  if (!token) return;
  await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
}

/* RE-AUTHENTICATION INSIDE A SESSION, 13 November 2026 — the stamp the step-up reads, renewed
 * without a new session. The Passkeys card's re-authentication pop-up (netlify/actions/
 * passkeys.mjs) proves the holder again — by password or by passkey — inside the session they
 * already hold; on success this moves that session's auth_at to now, so sessionFresh() passes
 * and the change that was refused proceeds on the same session. Only a proof verified by the
 * caller may call this: it is the write half of the step-up, and stamping on anything less
 * than a verified proof would empty V-22 of its meaning. Since 24 November 2026 the stamp
 * also records WHICH proof it was (the `method` argument), because one gate — starting a
 * View As — asks for the passkey proof specifically, and a stamp that kept only the moment
 * could not answer it. */
export async function stampSessionAuth(token, method) {
  if (!token) return;
  /* The proof's method is part of the stamp (migration 068), and each caller passes its
     own — "password" from reauthPassword, "passkey" from passkeyReauthFinish
     (netlify/actions/passkeys.mjs). A caller that cannot name its proof records none,
     and an unrecorded proof is not a passkey proof to the one gate that asks
     (sessionFreshPasskey, above). */
  const how = SESSION_METHODS.includes(method) ? method : null;
  await sql`UPDATE sessions SET auth_at = NOW(), auth_method = ${how} WHERE token_hash = ${tokenHash(token)}`;
}


export function sessionCookie(token) {
  const age = token ? SESSION_HOURS * 3600 : 0;
  const value = token || "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
}

export function readCookie(headers, name) {
  const raw = headers.get ? headers.get("cookie") : headers.cookie;
  if (!raw) return "";
  for (const part of String(raw).split(";")) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

/* ---------- the lockout ----------
   Counted from the sign-in log rather than kept in its own table, so it expires by itself
   and there is no second place for the state to go stale.

   Attempts refused BY the lockout are logged with note 'locked' and excluded from the count.
   Without that exclusion an attacker who keeps knocking keeps the door shut forever — the
   lock would feed itself. */

/* PASSKEY REFUSALS ARE NEVER COUNTED, 12 November 2026 — the owner's rule for the
   identifier-first ladder: a cancelled or failed passkey attempt must never count as a
   password failure or lock an account. Passkey refusals are written to this same log, with
   method 'passkey' in the row's activity, because a director reading the log should see
   them; both counts below skip that method. A passkey failure proves nothing about a
   password — the ceremony names an account only by the challenge it was bound to — and a
   cancelled ceremony never reaches the server at all, so it writes no row and cannot count
   either. The route's own ceilings are the network flood (checkLoginFlood) and the lockout
   the ladder's lookup checks before offering the prompt. Google's failures keep counting,
   deliberately: googleStart shares this lockout with `login` by design and keys on the
   address the person typed. */

/* Two plain counts rather than one clever query. The clever version — conditional
   aggregates over a combined scan, with the window length passed as a parameter — was wrong
   in a way that took a live diagnostic to find: it refused sign-ins that were nowhere near
   the threshold. Two obvious statements are worth more here than one elegant one. */
export async function lockoutCounts(username, ip) {
  const userRows = await sql`
    SELECT COUNT(*)::int AS n FROM signins
     WHERE ok = FALSE AND note <> 'locked' AND COALESCE(activity->>'kind', '') <> 'handoff' AND COALESCE(activity->>'method', '') <> 'passkey' AND username = ${String(username || "")}
       AND ts > NOW() - INTERVAL '15 minutes'`;

  let ipFails = 0;
  if (String(ip || "") !== "") {
    const ipRows = await sql`
      SELECT COUNT(*)::int AS n FROM signins
       WHERE ok = FALSE AND note <> 'locked' AND COALESCE(activity->>'kind', '') <> 'handoff' AND COALESCE(activity->>'method', '') <> 'passkey' AND ip = ${String(ip)}
         AND ts > NOW() - INTERVAL '15 minutes'`;
    ipFails = Number((ipRows[0] || {}).n || 0);
  }

  return { userFails: Number((userRows[0] || {}).n || 0), ipFails };
}

export async function isLockedOut(username, ip) {
  const c = await lockoutCounts(username, ip);
  return c.userFails >= LOCKOUT_FAILURES || c.ipFails >= LOCKOUT_IP_FAILURES;
}

/* ---------- where the request came from ----------
 *
 * Nicholas, 3 August 2026: "one thing the sign in log location tracking doesn't work."
 *
 * `context.geo` is the second argument Netlify hands a v2 function, resolved at the edge
 * before this code runs. Reading it HERE rather than in the router means there is one place
 * that knows the shape Netlify uses, and one place to change when it changes.
 *
 * WHY THIS AND NOT THE BROWSER'S ANSWER. The client used to ask ipapi.co and send what it
 * got, and that value was the fallback the US-only refusal used, because refusing to sign
 * somebody in when no lookup succeeded would be the worse failure. But it was a value the
 * person signing in controls and an ad blocker can suppress, so it was never what got
 * WRITTEN to an audit row. What is written is what the edge observed.
 *
 * C-15, 13 November 2026: THE CLIENT NO LONGER ASKS. The ipapi.co call disclosed a
 * member's IP address - and the fact of the attempt - to a third party whose free tier's
 * terms say not for production use, and the privacy notice never named it, so the call is
 * removed (resolveGeo in repo/assets/js/app.js) and the CSP allowance with it. geoGate
 * below keeps its second parameter - the request shape still carries the field and the
 * rigs exercise it - but the shipped sign-in form supplies no value, so in production
 * the edge's answer is the only one the gate ever sees.
 *
 * ABSENT IS ABSENT. Every local rig — ops/dev.mjs, the eleven suites, the folded preview —
 * calls the function with no context at all, so all three fields come back "" and the screen
 * reads "Unknown". That is the truth about a request nobody geolocated, and it is deliberately
 * not papered over with a guess.
 *
 * The region prefers the code ("WI") over the name ("Wisconsin"): a two-letter code is what
 * the rest of this file's geo vocabulary uses, and the name is kept only as the fallback for a
 * subdivision Netlify can name but not code. */
/* ---------- WHERE SOMEBODY MAY START A SESSION, SAID ONCE ----------
 *
 * AUTH-002, 28 August 2026. This rule was written out inside `login` and nowhere else, so the
 * OTHER door into a session — `resume`, the remembered device — never applied it: a member could
 * be refused at the sign-in form from abroad and, on the same trip, get a full twelve-hour
 * session and a fresh thirty-day token by coming back to a remembered browser. Confirmed on the
 * rig. The privacy notice's section 10 says the site "refuses sign-in from connections identified as outside the
 * United States" (PT-3, his wording of 16 Oct 2026, which matches what geoGate does: a connection nobody can place is
 * not refused on that basis), so the site was contradicting its own page.
 *
 * It lives here rather than in api.mjs because a rule with two callers and one copy is the whole
 * fix; a second copy beside `resume` would have been the same defect with a longer fuse.
 *
 * THE EDGE'S ANSWER WINS, the browser's is the fallback. The browser's is a value the person
 * signing in controls and an extension can suppress; Netlify's is resolved at the edge.
 * Since C-15 (13 November 2026) the shipped browser sends no answer of its own, so the
 * fallback is a shape the gate accepts, not a value production supplies.
 *
 * AND WHEN NOBODY CAN SAY, IT IS ALLOWED. That is deliberate and is the honest limit that has
 * travelled with this rule since 3 August 2026: locking people out because a lookup was
 * unavailable is the worse failure. */
/* The countries sign-in is allowed from, from the organisation config (generated into
 * instance.generated.mjs): a policy of the instance, not of the code. The validator insists
 * the list is never empty, because an empty set would refuse everybody, silently — the
 * failure this gate's own history warns about. SIGNIN_COUNTRY stays as the first entry for
 * the readers that name one country; the gate asks the set. Multi-organisation Phase 1. */
export const SIGNIN_COUNTRIES = Object.freeze([...INSTANCE.identity.signinCountries]);
export const SIGNIN_COUNTRY = SIGNIN_COUNTRIES[0];

export function geoGate(geo, bodyGeo) {
  const country = String((geo && geo.country) || ((bodyGeo && bodyGeo.country) || "")).toUpperCase();
  return {
    country,
    refused: !!country && !SIGNIN_COUNTRIES.includes(country),
    /* The note both doors write in the sign-in log, so one search finds every refusal
       whichever door it came through. */
    note: `geo-blocked:${country}`,
  };
}

export function geoFrom(context) {
  const g = (context && context.geo) || {};
  const sub = g.subdivision || {};
  return {
    city: String(g.city || ""),
    region: String(sub.code || sub.name || ""),
    country: String((g.country || {}).code || "").toUpperCase(),
  };
}

/* `geo` is optional so every existing caller keeps working unchanged and simply records
   nothing — the same shape a request with no context produces anyway. */
/* Activity vocabulary is server-owned. Historical rows stay empty; notes do not invent missing facts.
   Flow IDs are independent random values, never a code hash, token, URL or provider identifier. */
export function newSigninFlow() { return crypto.randomBytes(16).toString("hex"); }
export function signinActivity(meta, succeeded) {
  const m = meta && typeof meta === "object" && !Array.isArray(meta) ? meta : {};
  const word = (key, values) => values.includes(m[key]) ? m[key] : "";
  const kind = word("kind", ["authentication", "handoff", "password-check", "account-setup"]);
  return { kind,
    destination: kind ? word("destination", ["connect", "spill", "public"]) : "",
    method: kind ? word("method", ["password", "google", "passkey"]) : "",
    sessionUse: kind ? word("sessionUse", ["new", "remembered", "existing"]) : "",
    stage: kind ? word("stage", ["authentication", "prepared", "exchanged", "password-check", "account-setup"]) : "",
    outcome: kind ? (succeeded ? "succeeded" : "refused") : "",
    flow: kind && typeof m.flow === "string" && /^[a-f0-9]{32}$/.test(m.flow) ? m.flow : "" };
}
let sweptOn = "";
/* Suites: the day as a fresh instance holds it, so the trim can be proved on demand. */
export function useSigninSweep() { sweptOn = ""; }
export async function logSignin(username, ok, note, ip, geo, meta) {
  const g = geo || {};
  const a = signinActivity(meta, ok);
  if (a.kind && !a.flow) a.flow = newSigninFlow();
  try {
    /* SSO evidence must never enter the edit/navigation history or multiply authentication housekeeping. */
    const insert = () => sql`
      INSERT INTO signins (username, ok, note, ip, city, region, country, activity)
      VALUES (${String(username || "")}, ${!!ok}, ${String(note || "")}, ${String(ip || "")},
              ${String(g.city || "")}, ${String(g.region || "")}, ${String(g.country || "")}, ${JSON.stringify(a.kind ? a : {})}::jsonb)`;
    if (a.kind === "handoff") { await asMaintenance(insert); return; }
    await insert();
    /* ---- HOUSEKEEPING RIDES A SUCCESSFUL SIGN-IN ONLY. SEC-002, 3 September 2026. ----
     *
     * Everything below used to run on EVERY call to this function, refusals included. That
     * made a refused sign-in the cheapest way to make this site do bulk deletes: an attacker
     * choosing when the housekeeping runs, four bounded DELETEs at a time, for the price of a
     * wrong password. Measured on the local rig with BSI_COUNT_SQL=1: a refused attempt cost
     * ten statements, of which five were the log row and its four trims.
     *
     * A SUCCESSFUL SIGN-IN, NOT ONE ATTEMPT IN N. Both keep the trims running often enough —
     * every member signs in most days, and the tables being swept are counters and expired
     * rows — and one of them can be reasoned about without a probability. "One in N" would
     * also still ride refusals, which is the thing being removed: an attacker generating
     * failures for free would generate the sweeps too, just fewer of them.
     *
     * WHAT IT COSTS, stated: on a day when nobody signs in successfully, nothing is swept.
     * That is a day on which nothing much was written either — the counters these trims exist
     * to remove are written by requests, and requests need sessions.
     *
     * The refusal still writes its log row. That row is the lockout's evidence and the
     * director's record of what was tried; it is the four trims that move, not the INSERT.  */
    if (!ok) return;
    /* THE RECURRING HALF OF THE TWELVE-MONTH TRIM. Migration 007 deletes the backlog once,
       on deploy; this is what keeps the promise true afterwards, because nothing in this
       codebase runs on a schedule for it to hook into (see the migration's own note on why
       not a scheduled job). So the trim rides the one thing that is guaranteed to happen
       often: a sign-in. Every SUCCESSFUL call to this function — the front door, a resumed
       device, the IP reveal — runs it, which is what stops the table from drifting far past
       twelve months without any new infrastructure existing to do it. It used to run on
       refusals too; see the note above for why that stopped.
       ONE statement, no loop, so this can never become a slow query on the sign-in path: the
       cost is a single bounded DELETE, the same one migration 007 runs, not a scan repeated
       per row. Best-effort like the insert above — a failed trim must never block a sign-in
       any more than a failed log write does. */
    /* Once a day per instance (burn hunt round 3, 11 December 2026): the four trims below ran
       on every successful sign-in — four DELETE scans to remove rows that age by the month, the
       day and the week. The first successful sign-in an instance sees each day still runs them,
       so the retention promises keep their daily enforcement. */
    const sweepDay = new Date().toISOString().slice(0, 10);
    if (sweptOn === sweepDay) return;
    sweptOn = sweepDay;
    await sql`DELETE FROM signins WHERE ts < NOW() - INTERVAL '12 months'`;
    /* TWO MORE TRIMS, RIDING THE SAME EVENT, FOR THE SAME REASON — added 27 August 2026 after
       the live database was read for the first time. Nothing in this codebase runs on a
       schedule, so anything that must be swept has to ride something that happens often, and
       a sign-in is the event this file already chose for that.

       WHAT WAS FOUND. `rate:` counters are written by netlify/lib/ratelimit.mjs on every
       request — one row per day and one per MINUTE — and nothing had ever deleted one. On 27
       August there were 1,593 of them going back to 1 August: 92 % of every row in `kv`, for
       77 KB of data that stops being read the minute it is written. rateToday() reads only
       the current day's row, and a minute bucket is dead sixty seconds after it is made, so
       two days is already far more than anything reads.
       `sessions` had 90 rows and 89 of them were expired — dead the moment they aged out,
       since verifySession() refuses an expired token whether or not the row is still there.

       COST, STATED. This puts three bounded DELETEs on the successful sign-in path where there
       was one. All three are single statements over small tables, and they are inside the same
       best-effort try as the insert above, so a failed trim still cannot block a sign-in. If
       the sign-in path ever becomes slow, this is one of the places to look before guessing. */
    await sql`DELETE FROM kv WHERE key LIKE 'rate:%' AND updated_at < NOW() - INTERVAL '2 days'`;
    await sql`DELETE FROM sessions WHERE expires_at < NOW() - INTERVAL '7 days'`;
    /* A FOURTH, ADDED WITH THE REQUEST KEY — DATA-006, 3 September 2026. `idem:` rows remember
       the reply a create was answered with so a double press cannot make a second row; they
       are honoured for ten minutes and dead after that. They ride the same event as the three
       above for the same reason: nothing in this codebase runs on a schedule, so anything that
       must be swept has to ride something that happens often. The window and the sweep are both
       declared in netlify/lib/idem.mjs. */
    await sql`DELETE FROM kv WHERE key LIKE 'idem:%' AND updated_at < NOW() - (${IDEM_SWEEP_HOURS} * INTERVAL '1 hour')`;
    /* A FIFTH, MOVED HERE — Q-1052, 13 December 2026. The public website's one-time
       sign-in codes (public_sso_codes) used to be trimmed inside publicSsoAuthorize
       itself: every director sign-in to the website paid a DELETE before its INSERT.
       The trim rides this sweep now, on the same condition it always had (expired more
       than a day). A code row that lingers a day longer is read by nothing — the
       exchange spends only an unused row and refuses it on its own expiry — and codes
       are minted only when a director signs in to the website, the same event family
       this sweep already rides. */
    await sql`DELETE FROM public_sso_codes WHERE expires_at < NOW() - INTERVAL '1 day'`;
  } catch {
    /* logging is best-effort; a failed write must never block a sign-in */
  }
}
