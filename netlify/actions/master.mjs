/* Master admin sign-in (netlify/lib/master.mjs): an account name and a password at /portal/a, no
 * intranet. One answer for every failure. Every attempt is audited; the rate limits are per network
 * (router), per account and overall; and after two failures against an account, an attempt must
 * first pass the verification check (the CAPTCHA gate, in the sign-in below).
 *
 * The two code doors share this file and its protections (owner's ruling, 28 November 2026;
 * lib/master-codes.mjs): auth.master.activate is an account's first sign-in — a one-time
 * activation code from the operator, spent for a password of the holder's own choosing, which
 * creates the account's row and opens its first session. auth.master.recover is the forgotten-
 * password route — a saved recovery code of the admin's own, or a one-time recovery code from
 * the operator, spent for a new password; it opens no session, and the account signs in with
 * the new password. Both replaced the starting password, which was the only row-creating route
 * and the only recovery, and stood as a shared secret for as long as it was set. */

import { tx, viaPool } from "../lib/db.mjs";
import { missingFor, config } from "../lib/config.mjs";
import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { hit, countHits, bumpHit, clearHits } from "../lib/ratelimit.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { sha256Hex } from "../lib/crypto.mjs";
import { masterAccount, verifyPassword, hashPassword, decoyHash, masterAddress, MIN_PASSWORD } from "../lib/master.mjs";
import { spendMasterCode, endMasterCodes, mintSavedCodeSet, savedCodeCount } from "../lib/master-codes.mjs";
import { createStaffSession } from "../lib/sessions.mjs";
import { resetAdminProfile } from "../lib/people.mjs";
import { cookie, readCookie, STAFF_COOKIE } from "../lib/http.mjs";
import { recordSignin } from "../lib/signins.mjs";
import { testAccountFor, testSignin } from "../lib/test-accounts.mjs";

import { queueFormSummaries } from "../lib/domain/form-summary.mjs";

/* One refusal for every failure. When the CAPTCHA gate is in play the refusal also names the
 * challenge — machine-readable only, so the page can show the verification check; the words a
 * person reads are the same words as any other failure. */
const FAILED = (siteKey = null) => new SpillError("auth.master_failed", "master sign-in refused",
  { status: 401, ...(siteKey !== null ? { extra: { captchaRequired: true, captchaSiteKey: siteKey } } : {}) });

/* The gate's tally: failures against one account, kept in the bucket table (lib/ratelimit.mjs) over
 * the account bucket's own hour. From the third attempt — after the second failure — the check is
 * required. A success clears the tally; a refused check never moves it. The tally is one per
 * account across all three doors in this file, so failures at the code doors count at sign-in
 * and the other way round. */
const FAIL_BUCKET = "auth.master.failed";
const FAIL_WINDOW_SEC = 3600;
const CAPTCHA_AFTER = 2;

const accountSubject = (user) => sha256Hex(`master:${user}`).slice(0, 24);

/* The CAPTCHA gate (the owner's direction, 13 November 2026): once this account has two
 * failures in the tally, an attempt must first pass the verification check the public forms
 * already use — SPILL's own Turnstile widget and secret, lib/captcha.mjs unchanged. It
 * protects the standing decision that this door stays a single password (docs/DECISIONS.md,
 * C-33); it is not a second factor and changes nothing about the password itself. */
async function passGate({ body, ip, subject }) {
  const siteKey = config().turnstile.siteKey || "";
  const challenged = (await countHits(viaPool(), FAIL_BUCKET, subject, FAIL_WINDOW_SEC)) >= CAPTCHA_AFTER;
  if (challenged) {
    try {
      await verifyCaptcha(body.captchaToken, ip);
    } catch (e) {
      // The gate fails closed: the credential is not looked at until the check passes. A missing
      // or rejected check is folded into this door's one refusal, with the challenge named for
      // the page; the checker's own 503s (no secret set, the secret refused, the service
      // unreachable) keep their status — an operator's problem, said plainly — with the
      // challenge named too, so the page can still show the check.
      if (e instanceof SpillError && e.status !== 503) throw FAILED(siteKey);
      if (e instanceof SpillError) e.extra = { ...(e.extra || {}), captchaRequired: true, captchaSiteKey: siteKey };
      throw e;
    }
  }
  return { siteKey, challenged };
}

/* A refused attempt joins the tally; the refusal names the challenge from the failure that
 * reaches it. */
async function refuseAttempt(subject, gate) {
  const fails = await bumpHit(viaPool(), FAIL_BUCKET, subject, FAIL_WINDOW_SEC);
  throw FAILED(gate.challenged || fails >= CAPTCHA_AFTER ? gate.siteKey : null);
}

/* The tail of a successful password sign-in, shared with activation: the people row (created
 * on first arrival), the session, and the records both doors keep. */
async function openMasterSession(db, { user, account, ip, req }) {
  await db.query(`UPDATE master_accounts SET last_signin_at = NOW() WHERE account = $1`, [user]);
  const row = (await db.query(`SELECT * FROM master_accounts WHERE account = $1`, [user])).rows[0];
  let person = (await db.query(`SELECT * FROM people WHERE master_user = $1 FOR UPDATE`, [user])).rows[0];
  if (!person) {
    person = (await db.query(
      `INSERT INTO people (email, name, preferred_name, account_kind, master_user, intranet_active, profile_version)
       VALUES ($1, $2, $2, 'master', $3, FALSE, 'master') RETURNING *`, [masterAddress(user), account.name, user])).rows[0];
  } else if (person.name !== account.name && !(row && row.connect_subject)) {
    // Linked to Connect, the account shows the Connect name (people.mjs › applyConnectProfileToAdmins).
    await db.query(`UPDATE people SET name = $2, preferred_name = $2, updated_at = NOW() WHERE id = $1`, [person.id, account.name]);
  }
  const s = await createStaffSession(db, person.id, { hours: config().masterSessionHours });
  await audit(db, { actorId: person.id, action: "auth.signin", details: { method: "master" } });
  await recordSignin(db, { personId: person.id, method: "admin", ip, req });
  return s;
}

const newPasswordProblem = (password) =>
  password.length < MIN_PASSWORD || password.length > 200
    ? new SpillError("master.password_short", "the new password is too short", { extra: { min: MIN_PASSWORD } })
    : null;

export const masterActions = {
  "auth.master": {
    auth: "public", tx: false, rate: ["auth.master.ip", "auth.master.global"],
    async run({ body, setCookie, ip, req }) {
      const missing = missingFor("master");
      if (missing.length) throw new SpillError("config.missing", "master sign-in is not set up", { status: 503, extra: { missing } });
      const user = String(body.user || "").trim().toLowerCase().slice(0, 80);
      const password = String(body.password || "").slice(0, 200);
      // A test account's address (lib/test-accounts.mjs) signs in here too, with the password an Admin set for it.
      const test = testAccountFor(user);
      // One allowance per account: a test account's two spellings (its address, or the part before the @) share it.
      const subject = test ? sha256Hex(`test:${test.slot}`).slice(0, 24) : accountSubject(user);
      await hit(viaPool(), "auth.master.account", subject);
      const gate = await passGate({ body, ip, subject });
      const out = await tx(async (db) => {
        if (test) return testSignin(db, test, password, { ip, req });
        const account = masterAccount(user);
        const row = account ? (await db.query(`SELECT * FROM master_accounts WHERE account = $1 FOR UPDATE`, [user])).rows[0] : null;
        // The stored hash decides; an unknown name pays for a decoy hash, so the time taken says nothing.
        const stored = verifyPassword(password, row ? row.password_hash : decoyHash());
        if (!account || !row || !stored) {
          await audit(db, { actorKind: "system", action: "auth.master_refused", outcome: "refused",
            details: { account: account ? user : "unknown", reason: !account ? "unknown account" : "password" } });
          // The sign-in log names the Admin account a wrong password was for, never a name nobody holds (it could
          // be a password typed into the wrong box).
          const known = account ? (await db.query(`SELECT id FROM people WHERE master_user = $1`, [user])).rows[0] : null;
          await recordSignin(db, { personId: known ? known.id : null, method: "admin", outcome: "refused", reason: !account ? "unknown account" : "wrong password", ip, req });
          return { refused: true };
        }
        const session = await openMasterSession(db, { user, account, ip, req });
        return { session };
      });
      if (out.refused) await refuseAttempt(subject, gate);
      // A success clears the tally: the next failure starts the count again.
      await clearHits(viaPool(), FAIL_BUCKET, subject);
      setCookie(cookie(STAFF_COOKIE, out.session.token, { maxAge: out.session.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* An account's first sign-in: the operator's one-time activation code, spent for a password
   * of the holder's own choosing. The spend and the row's creation are one transaction, and
   * the door refuses — the same one refusal — for an unknown name, an account that already
   * has a row, and a code that is wrong, spent or expired. A weak new password is refused
   * before the code is looked at, so it never spends the code. */
  "auth.master.activate": {
    auth: "public", tx: false, rate: ["auth.master.ip", "auth.master.global"],
    async run({ body, setCookie, ip, req }) {
      const missing = missingFor("master");
      if (missing.length) throw new SpillError("config.missing", "master sign-in is not set up", { status: 503, extra: { missing } });
      const user = String(body.user || "").trim().toLowerCase().slice(0, 80);
      const code = String(body.code || "").slice(0, 200);
      const password = String(body.password || "");
      const problem = newPasswordProblem(password);
      if (problem) throw problem;
      const subject = accountSubject(user);
      await hit(viaPool(), "auth.master.account", subject);
      const gate = await passGate({ body, ip, subject });
      const out = await tx(async (db) => {
        const account = masterAccount(user);
        const row = account ? (await db.query(`SELECT account FROM master_accounts WHERE account = $1`, [user])).rows[0] : null;
        if (!account || row) {
          await audit(db, { actorKind: "system", action: "auth.master_activation_refused", outcome: "refused",
            details: { account: account ? user : "unknown", reason: !account ? "unknown account" : "already activated" } });
          return { refused: true };
        }
        const spent = await spendMasterCode(db, { account: user, purposes: ["activation"], code });
        if (!spent) {
          await audit(db, { actorKind: "system", action: "auth.master_activation_refused", outcome: "refused",
            details: { account: user, reason: "code" } });
          return { refused: true };
        }
        await db.query(`INSERT INTO master_accounts (account, password_hash) VALUES ($1, $2)`, [user, hashPassword(password)]);
        await audit(db, { actorKind: "system", action: "auth.master_activated", targetType: "master_account", targetId: subject, details: { via: "activation code" } });
        const session = await openMasterSession(db, { user, account, ip, req });
        return { session };
      });
      if (out.refused) await refuseAttempt(subject, gate);
      await clearHits(viaPool(), FAIL_BUCKET, subject);
      setCookie(cookie(STAFF_COOKIE, out.session.token, { maxAge: out.session.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* A forgotten Admin password: a saved recovery code of the admin's own, or a one-time
   * recovery code from the operator, spent for a new password. No session opens here — the
   * account signs in with the new password (OWASP's forgot-password guidance) — every live
   * session of the account ends, and any other outstanding operator recovery code ends with
   * this spend. The recovery does not depend on the thing it recovers: nobody signs in to
   * reach this door. */
  "auth.master.recover": {
    auth: "public", tx: false, rate: ["auth.master.ip", "auth.master.global"],
    async run({ body, ip, req }) {
      const missing = missingFor("master");
      if (missing.length) throw new SpillError("config.missing", "master sign-in is not set up", { status: 503, extra: { missing } });
      const user = String(body.user || "").trim().toLowerCase().slice(0, 80);
      const code = String(body.code || "").slice(0, 200);
      const password = String(body.password || "");
      const problem = newPasswordProblem(password);
      if (problem) throw problem;
      const subject = accountSubject(user);
      await hit(viaPool(), "auth.master.account", subject);
      const gate = await passGate({ body, ip, subject });
      const out = await tx(async (db) => {
        const account = masterAccount(user);
        const row = account ? (await db.query(`SELECT * FROM master_accounts WHERE account = $1 FOR UPDATE`, [user])).rows[0] : null;
        if (!account || !row) {
          await audit(db, { actorKind: "system", action: "auth.master_recovery_refused", outcome: "refused",
            details: { account: account ? user : "unknown", reason: !account ? "unknown account" : "no account" } });
          return { refused: true };
        }
        const spent = await spendMasterCode(db, { account: user, purposes: ["recovery", "saved"], code });
        if (!spent) {
          await audit(db, { actorKind: "system", action: "auth.master_recovery_refused", outcome: "refused",
            details: { account: user, reason: "code" } });
          return { refused: true };
        }
        await db.query(`UPDATE master_accounts SET password_hash = $2, changed_at = NOW() WHERE account = $1`, [user, hashPassword(password)]);
        const person = (await db.query(`SELECT id FROM people WHERE master_user = $1`, [user])).rows[0];
        if (person) {
          await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'password recovered'
                           WHERE person_id = $1 AND revoked_at IS NULL`, [person.id]);
        }
        await endMasterCodes(db, { account: user, purposes: ["recovery"] });
        await audit(db, { actorKind: "system", action: "auth.master_recovered", targetType: "master_account", targetId: subject,
          details: { via: spent.purpose === "saved" ? "saved code" : "operator code" } });
        return { recovered: true };
      });
      if (out.refused) await refuseAttempt(subject, gate);
      await clearHits(viaPool(), FAIL_BUCKET, subject);
      return {};
    },
  },

  /* How many saved recovery codes this Admin holds unused. */
  "auth.master.recoverycodes": {
    auth: "staff", perm: "master.password", write: false,
    async run({ db, principal }) {
      if (!principal.master) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      const user = (await db.query(`SELECT master_user FROM people WHERE id = $1`, [principal.personId])).rows[0]?.master_user;
      return { saved: user ? await savedCodeCount(db, user) : 0 };
    },
  },

  /* A fresh set of saved recovery codes, replacing the old set whole. The codes are returned
   * once and shown once; only their hashes are kept. */
  "auth.master.recoverycodes.generate": {
    auth: "staff", perm: "master.password",
    async run({ db, principal }) {
      if (!principal.master) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      const user = (await db.query(`SELECT master_user FROM people WHERE id = $1`, [principal.personId])).rows[0]?.master_user;
      if (!user) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      const codes = await mintSavedCodeSet(db, { account: user });
      await audit(db, { actorId: principal.personId, action: "auth.master_recoverycodes", details: { count: codes.length } });
      return { codes };
    },
  },

  /* An Admin stops signing in with Connect: the link goes, and every Admin session opened through it ends. */
  "auth.master.connect.unlink": {
    auth: "staff", perm: "master.password",
    async run({ db, principal }) {
      if (!principal.master) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      const user = (await db.query(`SELECT master_user FROM people WHERE id = $1`, [principal.personId])).rows[0]?.master_user;
      await db.query(`UPDATE master_accounts SET connect_subject = NULL, connect_label = '', connect_linked_at = NULL WHERE account = $1`, [user]);
      await queueFormSummaries(db);
      const account = masterAccount(user);
      if (account) await resetAdminProfile(db, principal.personId, account.name);
      await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'connect link removed'
                       WHERE person_id = $1 AND revoked_at IS NULL AND via_connect_subject IS NOT NULL`, [principal.personId]);
      await audit(db, { actorId: principal.personId, action: "auth.master_connect_unlink", details: { account: user } });
      return {};
    },
  },

  /* A master admin changes their own password. It ends the account's other sessions. */
  "auth.master.password": {
    auth: "staff", perm: "master.password",
    async run({ db, principal, body, req }) {
      if (!principal.master) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      const user = (await db.query(`SELECT master_user FROM people WHERE id = $1`, [principal.personId])).rows[0]?.master_user;
      const row = (await db.query(`SELECT * FROM master_accounts WHERE account = $1 FOR UPDATE`, [user])).rows[0];
      const current = String(body.current || "").slice(0, 200);
      const next = String(body.next || "");
      if (!row || !verifyPassword(current, row.password_hash)) {
        await audit(db, { actorId: principal.personId, action: "auth.master_password", outcome: "refused", details: { reason: "current password" } });
        throw new SpillError("master.current_wrong", "the current password didn't match", { status: 400 });
      }
      if (next.length < MIN_PASSWORD || next.length > 200) throw new SpillError("master.password_short", "the new password is too short", { extra: { min: MIN_PASSWORD } });
      if (next === current) throw new SpillError("master.password_same", "the new password is the same as the current one");
      await db.query(`UPDATE master_accounts SET password_hash = $2, changed_at = NOW() WHERE account = $1`,
        [user, hashPassword(next)]);
      const mine = readCookie(req, STAFF_COOKIE);
      await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'password changed'
                       WHERE person_id = $1 AND revoked_at IS NULL AND token_hash <> $2`, [principal.personId, sha256Hex(mine || "")]);
      await audit(db, { actorId: principal.personId, action: "auth.master_password", details: {} });
      return {};
    },
  },
};
