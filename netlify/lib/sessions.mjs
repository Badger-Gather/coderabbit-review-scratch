/* Sessions.
 *
 * STAFF sessions belong to intranet-authenticated people (supporters, trainees, coordinators…).
 * The cookie value is random; only its SHA-256 is stored. A session is revalidated with the
 * intranet every SPILL_SESSION_REVALIDATE_MIN minutes. If the intranet cannot be reached, a session
 * validated within SPILL_OUTAGE_GRACE_MIN keeps its existing roles (never wider); after that every
 * protected request is refused until revalidation succeeds.
 *
 * BACKUP sessions (via_backup, migration 073) were granted by the backup sign-in door
 * while Connect was unreachable. They revalidate like any session — Connect first, and
 * the moment Connect answers they return to the normal checks and lose the mark; only
 * while Connect stays unreachable are they re-checked against the local roster row
 * instead, and they are barred from a short list of acts (refuseIfBackup below).
 *
 * MASTER sessions (netlify/lib/master.mjs) last while the account is still listed in SPILL_MASTER_ADMINS.
 * One opened with the password never touches the intranet; one opened through the Connect account linked
 * to it (via_connect_subject) also needs that link to stand, and is revalidated with the intranet like any
 * Connect session. FIXTURE sessions (fictional people, testing mode) last only
 * while testing mode is on, and remember the master admin who opened them (acting_for).
 *
 * RECIPIENT sessions belong to a SPILLer who opened their private link. They are bound to one
 * case and one approved package, last a couple of hours, and grant read access to nothing else.
 */

import { config } from "./config.mjs";
import { randomToken, sha256Hex } from "./crypto.mjs";
import { SpillError } from "./errors.mjs";
import { accountStatus } from "./providers/roster.mjs";
import { applyIntranetPerson, loadPrincipal } from "./people.mjs";
import { markFailure, markSuccess } from "./health.mjs";
import { masterAccount } from "./master.mjs";
import { testingOn } from "./testing-flag.mjs";

/* authAt: a session minted by a genuine sign-in leaves this unset and is stamped NOW().
 * A session minted by stepping into a test or fictional account, or by coming back from
 * one (actAs / testing.return), is NOT a sign-in — nobody proved anything on the way — so
 * the caller passes the stamp of the session it replaces (the fixture session in turn
 * carries the opener's), and the round trip can never make anyone fresher, or less
 * marked, than the sign-in that started it. */
export async function createStaffSession(db, personId, { actingFor = null, hours = config().staffSessionHours, viaConnectSubject = null, viaBackup = false, authAt } = {}) {
  const token = randomToken(32);
  await db.query(
    `INSERT INTO staff_sessions (token_hash, person_id, expires_at, validated_at, auth_at, acting_for, via_connect_subject, via_backup)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 hour'), NOW(), CASE WHEN $8 THEN $7::timestamptz ELSE NOW() END, $4, $5, $6)`,
    [sha256Hex(token), personId, hours, actingFor, viaConnectSubject, viaBackup === true, authAt ?? null, authAt !== undefined]);
  return { token, maxAge: hours * 3600 };
}

/* A backup session (via_backup, migration 073) is barred from a short list of acts —
 * bulk email sends, role confirmations, the identity purge, settings changes and
 * Admin account linking (the owner's ruling of 23 November 2026) — because while
 * Connect is unreachable SPILL cannot re-check the person behind it. The bar is
 * enforced here, at the action, not by hiding the button: each barred action calls
 * this first. Linking needs no call: the backup door never opens a master account
 * and a backup session is never a password session (actions/auth.mjs). */
export function refuseIfBackup(session) {
  if (session && session.via_backup) {
    throw new SpillError("auth.backup_limited", "a backup sign-in can't do this; sign in through Badger Supports Connect", { status: 403 });
  }
}

export async function endStaffSession(db, token) {
  if (!token) return;
  await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'signed out' WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256Hex(token)]);
}

/* ---------- view as ----------
 * An Admin viewing the portal as a member (actions/viewas.mjs). The view token is bound to the
 * Admin's own staff-session hash, so the view dies with that session and can never be replayed
 * under another one; starting or ending a view never touches the Admin's session itself. */

export async function startViewAs(db, { sessionHash, adminId, targetId, expiresAt }) {
  const token = randomToken(32);
  // One live view per Admin session: a new start replaces any view that session still holds.
  await db.query(`UPDATE view_as_sessions SET ended_at = NOW() WHERE admin_session_hash = $1 AND ended_at IS NULL`, [sessionHash]);
  await db.query(
    `INSERT INTO view_as_sessions (token_hash, admin_session_hash, admin_id, target_id, expires_at) VALUES ($1, $2, $3, $4, $5)`,
    [sha256Hex(token), sessionHash, adminId, targetId, expiresAt]);
  return { token, maxAge: Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000)) };
}

async function liveViewAs(db, token, sessionHash) {
  if (!token) return null;
  const r = await db.query(
    `SELECT v.*, a.name AS admin_name FROM view_as_sessions v JOIN people a ON a.id = v.admin_id
      WHERE v.token_hash = $1 AND v.admin_session_hash = $2 AND v.ended_at IS NULL AND v.expires_at > NOW()`,
    [sha256Hex(token), sessionHash]);
  return r.rows[0] || null;
}

/* Ends the view a token names, returning its row (the audit names the Admin from it), or null. */
export async function endViewAs(db, token) {
  if (!token) return null;
  const r = await db.query(
    `UPDATE view_as_sessions SET ended_at = NOW() WHERE token_hash = $1 AND ended_at IS NULL RETURNING *`,
    [sha256Hex(token)]);
  return r.rows[0] || null;
}

/* Returns { session, principal } or throws auth.* */
/* A session cookie is randomToken(32): 43 base64url characters. Anything else
 * is refused before the database is asked, so a made-up cookie costs no
 * statement (burn hunt round 3, 11 December 2026). */
const SESSION_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export async function readStaffSession(db, token, { now = new Date(), revalidate = true, viewAsToken = "" } = {}) {
  if (!token || !SESSION_TOKEN.test(token)) throw new SpillError("auth.required", "no session", { status: 401 });
  const r = await db.query(`SELECT * FROM staff_sessions WHERE token_hash = $1`, [sha256Hex(token)]);
  const s = r.rows[0];
  if (!s || s.revoked_at || new Date(s.expires_at) <= now) throw new SpillError("auth.expired", "session ended", { status: 401 });
  const c = config();
  /* H-S4: the idle limit, beside the absolute one in expires_at. A staff session nobody has used
   * for SPILL_STAFF_SESSION_IDLE_MIN minutes (30 by default, the value Connect chose in H-C5) is
   * ended here — revoked, so it stays ended — and the person signs in again through Connect.
   * last_seen_at (migration 071) is the last use; it is written at most every five minutes, so the
   * provable bound is the limit plus up to five minutes of lag, the same bound Connect states.
   * Sessions minted before the column existed carry its default (the moment it was added), so
   * nobody is idled out by the publish itself. Applicant and recipient sessions are other tables
   * and out of this limit's scope. */
  if (s.last_seen_at) {
    const idleMin = (now - new Date(s.last_seen_at)) / 60000;
    if (idleMin > c.staffSessionIdleMinutes) {
      await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'idle' WHERE token_hash = $1 AND revoked_at IS NULL`, [s.token_hash]);
      throw new SpillError("auth.expired", "session idle too long", { status: 401 });
    }
    if (idleMin > 5) await db.query(`UPDATE staff_sessions SET last_seen_at = NOW() WHERE token_hash = $1`, [s.token_hash]);
  }
  const ageMin = (now - new Date(s.validated_at)) / 60000;
  const kind = (await db.query(`SELECT account_kind, master_user FROM people WHERE id = $1`, [s.person_id])).rows[0] || {};
  if (kind.account_kind === "master") {
    if (!masterAccount(kind.master_user)) {
      await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'master account removed' WHERE token_hash = $1`, [s.token_hash]);
      throw new SpillError("auth.inactive", "master account no longer configured", { status: 401 });
    }
    if (s.via_connect_subject) await revalidateAdminConnect(db, s, kind.master_user, { ageMin, revalidate });
  } else if (kind.account_kind === "fixture") {
    if (!(await testingOn(db))) throw new SpillError("auth.inactive", "development mode is off", { status: 401 });
  } else if (kind.account_kind === "test") {
    // A test account (lib/test-accounts.mjs) has no intranet record: it lasts while Operations keeps it switched on.
    const on = (await db.query(`SELECT 1 FROM test_accounts WHERE person_id = $1 AND enabled AND password_hash IS NOT NULL`, [s.person_id])).rows.length;
    if (!on) {
      await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'test account switched off' WHERE token_hash = $1 AND revoked_at IS NULL`, [s.token_hash]);
      throw new SpillError("auth.inactive", "test account switched off", { status: 401 });
    }
  } else if (revalidate && ageMin > c.intranet.revalidateMinutes && !c.devLogin) {
    const person = (await db.query(`SELECT intranet_subject FROM people WHERE id = $1`, [s.person_id])).rows[0];
    try {
      if (!person || !person.intranet_subject) throw new SpillError("auth.revalidate_failed", "person not linked");
      const [rec] = await accountStatus(db, [person.intranet_subject]);
      if (!rec) throw new SpillError("auth.revalidate_failed", "intranet returned nothing");
      await applyIntranetPerson(db, rec, { source: "revalidate" });
      if (rec.active === false || rec.gone || rec.removedFromSpill) {
        throw new SpillError("auth.inactive", "account inactive", { status: 401 });
      }
      // Connect answered: a backup session returns to the normal Connect checks from
      // here, so its backup mark is cleared with the validation.
      await db.query(`UPDATE staff_sessions SET validated_at = NOW(), via_backup = FALSE WHERE token_hash = $1`, [s.token_hash]);
      s.via_backup = false;
      await markSuccess(db, "intranet.revalidate");
    } catch (e) {
      if (e.code === "auth.inactive") throw e;
      await markFailure(db, "intranet.revalidate", e);
      if (s.via_backup) {
        /* A backup session while Connect is still unreachable: re-check the local row
         * Connect last synced in instead. The row's own bars end the session; anything
         * else keeps it, still marked, for the session's own 8 hours at most. A person
         * with no Connect subject (a campus's own local account) has nothing to ask
         * Connect about, so their row is the only check there is. */
        const row = (await db.query(
          `SELECT intranet_active, removed_from_spill, central_disabled_at, suspended_at FROM people WHERE id = $1`, [s.person_id])).rows[0];
        if (!row || !row.intranet_active || row.removed_from_spill || row.central_disabled_at || row.suspended_at) {
          throw new SpillError("auth.inactive", "account inactive", { status: 401 });
        }
        await db.query(`UPDATE staff_sessions SET validated_at = NOW() WHERE token_hash = $1`, [s.token_hash]);
      } else if (ageMin > c.intranet.revalidateMinutes + c.intranet.outageGraceMinutes) {
        throw new SpillError("auth.revalidate_failed", "intranet unavailable beyond grace", { status: 401 });
      }
    }
  }
  const principal = await loadPrincipal(db, s.person_id);
  if (!principal || !principal.has("portal.access")) {
    throw new SpillError("auth.no_spill_access", "no SPILL access", { status: 403 });
  }
  if (viewAsToken) {
    const view = await liveViewAs(db, viewAsToken, s.token_hash);
    if (view) {
      // The layer stands only while every check does: the caller is still an Admin, the view is
      // theirs, and the viewed account is still a member account with portal access. Any failure
      // ends the view and the Admin simply sees their own portal — never the member's by accident.
      const target = principal.admin && view.admin_id === s.person_id && view.target_id !== s.person_id
        ? await loadPrincipal(db, view.target_id) : null;
      if (target && target.has("portal.access") && !target.admin) {
        return { session: { ...s, view_as: view }, principal: target };
      }
      await endViewAs(db, viewAsToken);
    }
  }
  return { session: s, principal };
}

/* An Admin session opened through Connect: the link must still stand (checked on every request, so
 * unlinking ends it at once), and the Connect account is revalidated like any Connect session. */
async function revalidateAdminConnect(db, s, user, { ageMin, revalidate }) {
  const c = config();
  const end = async (reason) => {
    await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = $2 WHERE token_hash = $1`, [s.token_hash, reason]);
    throw new SpillError("auth.inactive", reason, { status: 401 });
  };
  const linked = (await db.query(`SELECT 1 FROM master_accounts WHERE account = $1 AND connect_subject = $2`, [user, s.via_connect_subject])).rows[0];
  if (!linked) await end("connect link removed");
  if (!revalidate || ageMin <= c.intranet.revalidateMinutes || c.devLogin) return;
  try {
    const [rec] = await accountStatus(db, [s.via_connect_subject]);
    if (!rec) throw new SpillError("auth.revalidate_failed", "intranet returned nothing");
    if (rec.active === false || rec.gone) await end("connect account inactive");
    await db.query(`UPDATE staff_sessions SET validated_at = NOW() WHERE token_hash = $1`, [s.token_hash]);
    await markSuccess(db, "intranet.revalidate");
  } catch (e) {
    if (e.code === "auth.inactive") throw e;
    await markFailure(db, "intranet.revalidate", e);
    if (ageMin > c.intranet.revalidateMinutes + c.intranet.outageGraceMinutes) {
      throw new SpillError("auth.revalidate_failed", "intranet unavailable beyond grace", { status: 401 });
    }
  }
}

/* ---------- recipients ---------- */

export async function createRecipientSession(db, { caseId, packageId }) {
  const minutes = Number((await db.query(`SELECT value FROM settings WHERE key = 'recipient.session_minutes'`)).rows[0]?.value || 120);
  const token = randomToken(32);
  await db.query(
    `INSERT INTO recipient_sessions (token_hash, case_id, package_id, expires_at) VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 minute'))`,
    [sha256Hex(token), caseId, packageId, minutes]);
  return { token, maxAge: minutes * 60 };
}

export async function readRecipientSession(db, token) {
  if (!token || !SESSION_TOKEN.test(token)) throw new SpillError("recipient.session_expired", "no recipient session", { status: 401 });
  const r = await db.query(`SELECT * FROM recipient_sessions WHERE token_hash = $1`, [sha256Hex(token)]);
  const s = r.rows[0];
  if (!s || s.revoked_at || new Date(s.expires_at) <= new Date()) {
    throw new SpillError("recipient.session_expired", "recipient session ended", { status: 401 });
  }
  return s;
}

export async function endRecipientSession(db, token) {
  if (!token) return;
  await db.query(`UPDATE recipient_sessions SET revoked_at = NOW() WHERE token_hash = $1`, [sha256Hex(token)]);
}

/* ---------- applicants ----------
 * Someone who applied on /apply/ opens their private onboarding link; the page exchanges it for a
 * short session bound to that one application (applicant_tokens kind 'session'). It grants their own
 * application, training session and onboarding forms, nothing else. */

export const APPLICANT_SESSION_MINUTES = 180;

export async function createApplicantSession(db, applicantId) {
  const token = randomToken(32);
  await db.query(
    `INSERT INTO applicant_tokens (token_hash, applicant_id, kind, expires_at) VALUES ($1, $2, 'session', NOW() + ($3 * INTERVAL '1 minute'))`,
    [sha256Hex(token), applicantId, APPLICANT_SESSION_MINUTES]);
  return { token, maxAge: APPLICANT_SESSION_MINUTES * 60 };
}

export async function readApplicantSession(db, token) {
  if (!token || !SESSION_TOKEN.test(token)) throw new SpillError("applicant.session_expired", "no applicant session", { status: 401 });
  const s = (await db.query(
    `SELECT a.* FROM applicant_tokens t JOIN applicants a ON a.id = t.applicant_id
      WHERE t.token_hash = $1 AND t.kind = 'session' AND t.revoked_at IS NULL AND t.expires_at > NOW()`, [sha256Hex(token)])).rows[0];
  if (!s) throw new SpillError("applicant.session_expired", "applicant session ended", { status: 401 });
  // A test applicant exists only while testing mode is on.
  if (s.is_test && !(await testingOn(db))) throw new SpillError("applicant.session_expired", "development mode is off", { status: 401 });
  return s;
}

export async function endApplicantSession(db, token) {
  if (!token) return;
  await db.query(`UPDATE applicant_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND kind = 'session'`, [sha256Hex(token)]);
}

/* ---------- submitter rights requests ----------
 * The session a verified rights link exchanges for (domain/rights.mjs): bound to the one
 * verified address, which travels in the row sealed with the identity key — the session
 * names no address in the clear. One hour, one request: filing marks the row and revokes
 * it (domain/rights.mjs › file). */

export const RIGHTS_SESSION_MINUTES = 60;

/* A rights session serves one of two purposes (migration 095): 'file', the session a
 * verified link exchanges for, which files one request; or 'access', the session an access
 * copy's delivery link exchanges for, bound by accessRequestId to the one request whose
 * copy it may show. verificationId keeps the filing session's chain (link → session →
 * request) so a completed deletion can strip its own chain (domain/rights-jobs.mjs). */
export async function createRightsSession(db, { emailEnc, purpose = "file", accessRequestId = null, verificationId = null }) {
  const token = randomToken(32);
  await db.query(
    `INSERT INTO rights_sessions (token_hash, email_enc, expires_at, purpose, access_request_id, verification_id) VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 minute'), $4, $5, $6)`,
    [sha256Hex(token), emailEnc, RIGHTS_SESSION_MINUTES, purpose, accessRequestId, verificationId]);
  return { token, maxAge: RIGHTS_SESSION_MINUTES * 60 };
}

export async function readRightsSession(db, token) {
  if (!token || !SESSION_TOKEN.test(token)) throw new SpillError("rights.session_expired", "no rights session", { status: 401 });
  const r = await db.query(`SELECT * FROM rights_sessions WHERE token_hash = $1`, [sha256Hex(token)]);
  const s = r.rows[0];
  if (!s || s.revoked_at || new Date(s.expires_at) <= new Date()) {
    throw new SpillError("rights.session_expired", "rights session ended", { status: 401 });
  }
  return s;
}

export async function endRightsSession(db, token) {
  if (!token) return;
  await db.query(`UPDATE rights_sessions SET revoked_at = NOW() WHERE token_hash = $1`, [sha256Hex(token)]);
}
