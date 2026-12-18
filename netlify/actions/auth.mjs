/* Intranet sign-in round trip (docs/contracts/INTRANET-API.md §2) and the development shortcut.
 * The intranet is the authority: SPILL never sees a password, never creates an account the intranet
 * did not assert, and refuses sign-in outright when the intranet cannot be reached.
 *
 * The same round trip links a Connect account to an Admin (master) account (?link=1, the owner's ruling of
 * 9 October 2026, migration 013): begun from an Admin session opened with the password, finished only in
 * the same browser with that session still signed in. A Connect sign-in with a linked account then opens
 * the Admin account instead of the person's own. */

import { viaPool, tx } from "../lib/db.mjs";
import { config } from "../lib/config.mjs";
import { randomToken, sha256Hex, sha256B64u } from "../lib/crypto.mjs";
import { ssoRedirectUrl, exchangeCode, signinMissing } from "../lib/providers/identity.mjs";
import { ssoRedirectUrl as backupSsoRedirectUrl, exchangeBackupCode, backupMissing } from "../lib/providers/standalone-identity.mjs";
import { usesConnect } from "../lib/providers/index.mjs";
import { applyIntranetPerson, loadPrincipal, applyConnectProfileToAdmins } from "../lib/people.mjs";
import { createStaffSession, readStaffSession } from "../lib/sessions.mjs";
import { redirect, cookie, clearCookie, readCookie, readBody, json, STAFF_COOKIE, AUTH_COOKIE, clientIp } from "../lib/http.mjs";
import { hit, networkKey } from "../lib/ratelimit.mjs";
import { markFailure, markSuccess } from "../lib/health.mjs";
import { audit } from "../lib/audit.mjs";
import { siteOrigin } from "../lib/testing-flag.mjs";
import { masterAccount } from "../lib/master.mjs";
import { recordSignin } from "../lib/signins.mjs";
import { safeNext } from "../../site/shared/return-path.mjs";
import { referenceFor } from "../lib/refcode.mjs";
import { errorNumberFor } from "../../site/shared/error-registry.mjs";
import { queueFormSummaries } from "../lib/domain/form-summary.mjs";

/* A failed sign-in lands on the sign-in page naming the error; the error's reference
 * rides along (the error-reference scheme, 4 December 2026) so the page can show it under
 * the error, and the router records the failure from it (lib/router.mjs ›
 * dispatchAuthRoute). No rid (a caller outside a request): the plain URL, as before. */
const errorTo = (code, rid) => `/portal/#/signin?error=${encodeURIComponent(code)}${rid ? `&ref=${encodeURIComponent(referenceFor(code, 200, rid))}` : ""}`;

/* The code a failed round trip names. The exchange can throw more than SpillErrors: a database
 * error carries its SQLSTATE as the code, which has no registry row, and an unregistered code
 * would mint the can't-be-done anchor as its reference number — so a code with no row names
 * the same refusal as no code at all. */
export const callbackErrorCode = (e) => (e && e.code && errorNumberFor(e.code) ? e.code : "auth.intranet_unavailable");

const ACCOUNT = "/portal/#/account";
const linkTo = (code) => `${ACCOUNT}?connect=${encodeURIComponent(code)}`;

/* The Admin session this browser holds, if it was opened with the password: { session, principal } or null.
 * A session from the backup door never counts (the owner's ruling of 23 November 2026: backup
 * sessions are barred from Admin account linking), and neither does one opened through Connect. */
async function passwordAdminSession(token) {
  if (!token) return null;
  try {
    const out = await tx((db) => readStaffSession(db, token, { revalidate: false }));
    return out.principal.master && !out.session.via_connect_subject && !out.session.via_backup ? out : null;
  } catch { return null; }
}
const hostOf = (origin) => { try { return new URL(origin).host; } catch { return ""; } };

/* One sign-in runs on one address: its state cookie is set where it starts and read where the intranet sends
 * the browser back. That address is siteOrigin(): SPILL_TESTING_ORIGIN while testing mode is on (the site's own
 * address unless set), the site's own address otherwise. The callback names it by its own host, so a switch of testing mode mid-sign-in can't
 * split the pair. */
function originServing(url) {
  const c = config();
  return [c.siteOrigin, c.testingOrigin].find((o) => hostOf(o) === url.host) || "";
}

/* The callback of a link round trip. The browser is the one that began it (its state cookie matched); the
 * Admin session that began it must still be signed in, opened with the password, its account still listed.
 * That session is found by the hash kept when linking began: the session cookie itself is SameSite=Strict, so
 * a browser coming back from Connect (another site) doesn't send it. The Connect account must be active and
 * linked to no other Admin account. Returns where to send the browser. */
async function linkConnect(req, row, assertion) {
  const sub = String(assertion.sub || "");
  if (!sub || assertion.active === false || assertion.gone) return linkTo("auth.inactive");
  return tx(async (db) => {
    const s = (await db.query(
      `SELECT s.person_id, p.master_user FROM staff_sessions s JOIN people p ON p.id = s.person_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND s.via_connect_subject IS NULL
          AND p.account_kind = 'master' FOR UPDATE OF s`, [row.link_session_hash])).rows[0];
    if (!s || !masterAccount(s.master_user)) return linkTo("auth.link_session");
    const admin = { principal: { personId: s.person_id } };
    const user = s.master_user;
    const taken = (await db.query(`SELECT account FROM master_accounts WHERE connect_subject = $1 AND account <> $2`, [sub, user])).rows[0];
    if (taken) {
      await audit(db, { actorId: admin.principal.personId, action: "auth.master_connect_link", outcome: "refused", details: { reason: "linked to another admin account" } });
      return linkTo("auth.link_taken");
    }
    const r = await db.query(`UPDATE master_accounts SET connect_subject = $2, connect_label = $3, connect_linked_at = NOW() WHERE account = $1 RETURNING account`,
      [user, sub, String(assertion.email || "").trim().toLowerCase().slice(0, 200)]);
    if (!r.rows.length) return linkTo("auth.link_session");
    await applyIntranetPerson(db, assertion, { source: "master-link" });
    await applyConnectProfileToAdmins(db, assertion, { personId: s.person_id });
    await queueFormSummaries(db);
    await audit(db, { actorId: admin.principal.personId, action: "auth.master_connect_link", details: { account: user } });
    return linkTo("linked");
  });
}

export const authRoutes = {
  "/api/auth/login": async (req, { url, rid }) => {
    if (signinMissing().length) return redirect(errorTo("config.missing", rid));
    // Begun on the testing address (SPILL_TESTING_ORIGIN, when set apart from the site's own): it stays there, testing
    // mode or not (the owner, 10 October 2026). Anywhere else it runs on siteOrigin(), which is the testing address while testing is on.
    const onTesting = hostOf(config().testingOrigin) === url.host;
    const origin = onTesting ? config().testingOrigin : await siteOrigin(viaPool());
    const linking = url.searchParams.get("link") === "1";
    const next = linking ? ACCOUNT : safeNext(url.searchParams.get("next"));
    // Begun on another address: move there first, once (hop=1 stops a second move whatever the host looks like).
    if (url.host !== hostOf(origin) && !url.searchParams.get("hop")) {
      return redirect(`${origin}/api/auth/login?hop=1${linking ? "&link=1" : ""}&next=${encodeURIComponent(next)}`);
    }
    await hit(viaPool(), "auth.login.ip", networkKey(clientIp(req)));
    // Linking a Connect account to an Admin account is a Connect-door act; a standalone instance
    // has no Connect account to link (multi-campus Phase 2, W2).
    if (linking && !usesConnect("identity")) return redirect(errorTo("auth.link_unavailable", rid));
    // Linking: only from an Admin session opened with the password, on this address.
    let linkHash = null;
    if (linking) {
      const token = readCookie(req, STAFF_COOKIE);
      if (!(await passwordAdminSession(token))) return redirect(linkTo("auth.link_signin"));
      linkHash = sha256Hex(token);
    }
    const state = randomToken(24);
    const verifier = randomToken(48);
    const nonce = randomToken(16);
    // Connect selects its sign-in method. Admin account linking deliberately remains password-only.
    const provider = linking ? "password" : usesConnect("identity") ? "connect" : "oidc";
    await viaPool().query(
      `INSERT INTO auth_requests (state_hash, code_verifier, nonce, next_path, expires_at, link_session_hash, provider) VALUES ($1,$2,$3,$4, NOW() + INTERVAL '10 minutes', $5, $6)`,
      [sha256Hex(state), verifier, nonce, next, linkHash, provider]);
    /* SameSite=None (still Secure, still HttpOnly): Connect returns the browser with a cross-site
     * form POST (H-S2), and a Lax state cookie is not reliably sent on that leg — the state check
     * below would refuse the person's own sign-in. The cookie holds only the state value, which is
     * also hashed in auth_requests and spent on first use. */
    return redirect(await ssoRedirectUrl({ state, challenge: sha256B64u(verifier), nonce, origin, provider }), { cookies: [cookie(AUTH_COOKIE, state, { maxAge: 600, sameSite: "None" })] });
  },

  /* The backup sign-in door (the owner, 23 November 2026): on a Connect campus whose config
   * carries identity.backup, a second door beside Connect's. The person types their address
   * on the sign-in page; it goes to the campus's own Google client as the sign-in hint;
   * Google proves the address; the callback below matches it against SPILL's local roster
   * (providers/standalone-identity.mjs › exchangeBackupCode) and marks the session it
   * grants via_backup. The door answers on the same callback address as every other door,
   * so the Google client registers one return address. Until the campus's client id and
   * the SPILL_OIDC_CLIENT_SECRET are both in place the door is closed and says so. */
  "/api/auth/backup": async (req, { url, rid }) => {
    if (!usesConnect("identity") || backupMissing().length) return redirect(errorTo("auth.backup_unavailable", rid));
    const onTesting = hostOf(config().testingOrigin) === url.host;
    const origin = onTesting ? config().testingOrigin : await siteOrigin(viaPool());
    const next = safeNext(url.searchParams.get("next"));
    const email = String(url.searchParams.get("email") || "").trim().toLowerCase().slice(0, 200);
    if (url.host !== hostOf(origin) && !url.searchParams.get("hop")) {
      return redirect(`${origin}/api/auth/backup?hop=1&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`);
    }
    await hit(viaPool(), "auth.login.ip", networkKey(clientIp(req)));
    const state = randomToken(24);
    const verifier = randomToken(48);
    const nonce = randomToken(16);
    await viaPool().query(
      `INSERT INTO auth_requests (state_hash, code_verifier, nonce, next_path, expires_at, link_session_hash, provider) VALUES ($1,$2,$3,$4, NOW() + INTERVAL '10 minutes', NULL, 'backup')`,
      [sha256Hex(state), verifier, nonce, next]);
    return redirect(await backupSsoRedirectUrl({ state, challenge: sha256B64u(verifier), nonce, origin, loginHint: email }), { cookies: [cookie(AUTH_COOKIE, state, { maxAge: 600 })] });
  },

  "/api/auth/callback": async (req, { url, rid }) => {
    await hit(viaPool(), "auth.callback.ip", networkKey(clientIp(req)));
    /* H-S2 (the SPILL half of Connect's H-C3): Connect delivers the code by POST
     * (application/x-www-form-urlencoded, fields code + state), never in the address bar, so the
     * code stays out of URLs, history and logs — nothing here logs it either. A GET return is
     * still read for the standalone provider, whose IdP answers that way. Either way the state is
     * checked against the transaction cookie before anything is redeemed: on a mismatch the code
     * is discarded, never sent to Connect. The answer is the same immediate redirect to a clean
     * address as before, carrying no-store and no-referrer (lib/http.mjs). */
    let state = url.searchParams.get("state") || "";
    let code = url.searchParams.get("code") || "";
    if (req.method === "POST") {
      const form = new URLSearchParams((await readBody(req, 16 * 1024)).text || "");
      state = form.get("state") || "";
      code = form.get("code") || "";
    }
    const cookieState = readCookie(req, AUTH_COOKIE);
    const clear = clearCookie(AUTH_COOKIE);
    // Every attempt that gets this far is in the sign-in log (lib/signins.mjs), with the address it came from.
    // The method names the door the round trip began at; a backup round trip is named once its row is read.
    let doorMethod = usesConnect("identity") ? "connect" : "oidc";
    const log = (db, entry) => recordSignin(db, { method: doorMethod, ip: clientIp(req), req, ...entry });
    if (!state || !code || !cookieState || cookieState !== state) {
      await log(viaPool(), { outcome: "refused", reason: "sign-in expired or began elsewhere" });
      return redirect(errorTo("auth.state_mismatch", rid), { cookies: [clear] });
    }
    const row = (await viaPool().query(
      `UPDATE auth_requests SET used_at = NOW() WHERE state_hash = $1 AND used_at IS NULL AND expires_at > NOW() RETURNING *`, [sha256Hex(state)])).rows[0];
    if (!row) {
      await log(viaPool(), { outcome: "refused", reason: "sign-in expired or began elsewhere" });
      return redirect(errorTo("auth.state_mismatch", rid), { cookies: [clear] });
    }
    const backup = row.provider === "backup";
    if (backup) doorMethod = "backup";
    // The backup door's health is the campus IdP's, not Connect's.
    const ssoComponent = backup || !usesConnect("identity") ? "identity.sso" : "intranet.sso";
    let assertion, backupPerson = null;
    try {
      if (backup) {
        const out = await exchangeBackupCode(viaPool(), { code, verifier: row.code_verifier, nonce: row.nonce, origin: originServing(url) || await siteOrigin(viaPool()) });
        assertion = out.assertion; backupPerson = out.person;
      } else {
        assertion = await exchangeCode(viaPool(), { code, verifier: row.code_verifier, nonce: row.nonce, origin: originServing(url) || await siteOrigin(viaPool()) });
      }
      await tx((db) => markSuccess(db, ssoComponent));
    } catch (e) {
      try { await tx((db) => markFailure(db, ssoComponent, e)); } catch { /* bookkeeping only */ }
      if (!row.link_session_hash) await log(viaPool(), { outcome: "refused", reason: String(e.code || (backup ? "the campus sign-in didn't answer" : "Connect didn't answer")) });
      return redirect((row.link_session_hash ? linkTo : errorTo)(callbackErrorCode(e), rid), { cookies: [clear] });
    }
    const method = assertion.method;
    // A password-only legacy/linking request cannot reuse a Google session. Generic Connect accepts either
    // signed method; Connect checks its own provider availability before issuing the one-time code/assertion.
    const methods = usesConnect("identity") ? ["password", "google", "passkey"] : ["password", "google", "microsoft", "oidc"];
    if (!methods.includes(method) || (row.provider === "password" && method !== "password")) {
      await log(viaPool(), { outcome: "refused", reason: "Connect assertion method did not match the request" });
      return redirect(errorTo("auth.state_mismatch", rid), { cookies: [clear] });
    }
    if (row.link_session_hash) return redirect(await linkConnect(req, row, assertion), { cookies: [clear] });
    if (backup) {
      /* The backup door finishes here, on the local roster row the exchange matched:
       * nothing is applied from the assertion (Connect stays the record's owner), no
       * master_accounts lookup runs — a backup sign-in never opens an Admin account —
       * and the session it grants is marked via_backup, with the bars that carries
       * (lib/sessions.mjs › refuseIfBackup). */
      const out = await tx(async (db) => {
        const person = backupPerson;
        if (person.suspended_at) {
          await audit(db, { actorId: person.id, action: "auth.signin_refused", details: { reason: "suspended", door: "backup" } });
          await log(db, { personId: person.id, outcome: "refused", reason: "suspended on SPILL" });
          return { refused: true, code: "auth.suspended" };
        }
        const principal = await loadPrincipal(db, person.id);
        if (!principal || !principal.has("portal.access")) {
          await audit(db, { actorId: person.id, action: "auth.signin_refused", details: { reason: "no SPILL access", door: "backup" } });
          await log(db, { personId: person.id, outcome: "refused", reason: "no SPILL role" });
          return { refused: true };
        }
        const s = await createStaffSession(db, person.id, { viaBackup: true });
        await audit(db, { actorId: person.id, action: "auth.signin", details: { door: "backup" } });
        await log(db, { personId: person.id, reason: "through the backup sign-in" });
        return s;
      });
      if (out.refused) return redirect(errorTo(out.code || "auth.no_spill_access", rid), { cookies: [clear] });
      return redirect(row.next_path || "/portal/", { cookies: [clear, cookie(STAFF_COOKIE, out.token, { maxAge: out.maxAge })] });
    }
    const out = await tx(async (db) => {
      // A Connect account linked to an Admin account opens the Admin account (fail closed: the Admin account
      // still listed, the Connect account active).
      const admin = (await db.query(`SELECT account FROM master_accounts WHERE connect_subject = $1`, [String(assertion.sub || "")])).rows[0];
      if (admin) {
        const person = (await db.query(`SELECT id FROM people WHERE master_user = $1`, [admin.account])).rows[0];
        if (!masterAccount(admin.account) || !person || assertion.active === false || assertion.gone) {
          const reason = !masterAccount(admin.account) ? "admin account not listed" : !person ? "no admin record" : "connect account inactive";
          await audit(db, { actorKind: "system", action: "auth.signin_refused", outcome: "refused",
            details: { method: "master-connect", account: admin.account, reason } });
          await log(db, { method: "admin-connect", personId: person ? person.id : null, outcome: "refused", reason });
          return { refused: true, code: "auth.inactive" };
        }
        await applyIntranetPerson(db, assertion, { source: "master-connect" });
        await db.query(`UPDATE master_accounts SET last_signin_at = NOW() WHERE account = $1`, [admin.account]);
        await applyConnectProfileToAdmins(db, assertion, { personId: person.id });
        const s = await createStaffSession(db, person.id, { hours: config().masterSessionHours, viaConnectSubject: String(assertion.sub) });
        await audit(db, { actorId: person.id, action: "auth.signin", details: { method: "master-connect" } });
        await log(db, { method: "admin-connect", personId: person.id });
        return s;
      }
      const { person } = await applyIntranetPerson(db, assertion, { source: usesConnect("identity") ? "sso" : "oidc" });
      // Suspended on SPILL (domain/suspension.mjs): Connect may still say active, SPILL says no, and says why.
      if (person.suspended_at) {
        await audit(db, { actorId: person.id, action: "auth.signin_refused", details: { reason: "suspended" } });
        await log(db, { personId: person.id, outcome: "refused", reason: "suspended on SPILL" });
        return { refused: true, code: "auth.suspended" };
      }
      const principal = await loadPrincipal(db, person.id);
      if (!principal || !principal.has("portal.access")) {
        await audit(db, { actorId: person.id, action: "auth.signin_refused", details: { reason: "no SPILL access" } });
        await log(db, { personId: person.id, outcome: "refused", reason: "no SPILL role" });
        return { refused: true };
      }
      const s = await createStaffSession(db, person.id);
      await audit(db, { actorId: person.id, action: "auth.signin", details: method === "google" ? { via: "google" } : method === "passkey" ? { via: "passkey" } : {} });
      await log(db, { personId: person.id, ...(method === "google" ? { reason: "through Google" } : method === "passkey" ? { reason: "through a passkey" } : {}) });
      return s;
    });
    if (out.refused) return redirect(errorTo(out.code || "auth.no_spill_access", rid), { cookies: [clear] });
    return redirect(row.next_path || "/portal/", { cookies: [clear, cookie(STAFF_COOKIE, out.token, { maxAge: out.maxAge })] });
  },

  /* Development only (SPILL_ENV=development AND SPILL_DEV_LOGIN=1): sign in as a fictional fixture. */
  "/api/auth/dev": async (req, { url, rid }) => {
    if (!config().devLogin) return json({ ok: false, code: "not_found" }, { status: 404, rid });
    const email = String(url.searchParams.get("as") || "").toLowerCase();
    if (!email) {
      const people = (await viaPool().query(`SELECT email, name, intranet_roles FROM people WHERE intranet_active ORDER BY name`)).rows;
      return json({ ok: true, people }, { rid });
    }
    const p = (await viaPool().query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0];
    if (!p) return json({ ok: false, code: "not_found" }, { status: 404, rid });
    const s = await tx(async (db) => {
      await recordSignin(db, { personId: p.id, method: "dev", ip: clientIp(req), req });
      return createStaffSession(db, p.id);
    });
    return redirect(safeNext(url.searchParams.get("next")), { cookies: [cookie(STAFF_COOKIE, s.token, { maxAge: s.maxAge })] });
  },
};

// The former SPILL email/provider action is retired; Connect owns credential entry.
export const authActions = {};
