/* Local account sign-in (multi-campus Phase 2, W2): an email address and a password at the
 * member sign-in, on an instance whose identity provider is standalone and whose campus
 * config allows local accounts (providers/standalone-accounts.mjs). On a Connect instance
 * — UW–Madison's — the door is not offered and these actions refuse as not set up.
 *
 * The discipline is the master Admin's (actions/master.mjs): one answer for every failure,
 * every attempt audited and in the sign-in log, rate limits per network, per account and
 * overall, and the same CAPTCHA gate after two failures against an account. The internal
 * audit and log name the real reason; the answer a person gets never does. */

import { tx, viaPool } from "../lib/db.mjs";
import { config } from "../lib/config.mjs";
import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { hit, countHits, bumpHit, clearHits } from "../lib/ratelimit.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { sha256Hex } from "../lib/crypto.mjs";
import { providerKind } from "../lib/providers/index.mjs";
import { localAccountsEnabled } from "../lib/providers/standalone-identity.mjs";
import { localPersonByEmail, localAccountFor, verifyPassword, decoyHash, setPasswordWithToken } from "../lib/providers/standalone-accounts.mjs";
import { applyIntranetPerson, loadPrincipal } from "../lib/people.mjs";
import { createStaffSession } from "../lib/sessions.mjs";
import { cookie, STAFF_COOKIE } from "../lib/http.mjs";
import { recordSignin } from "../lib/signins.mjs";

const FAILED = (siteKey = null) => new SpillError("auth.local_failed", "local sign-in refused",
  { status: 401, ...(siteKey !== null ? { extra: { captchaRequired: true, captchaSiteKey: siteKey } } : {}) });

const FAIL_BUCKET = "auth.local.failed";
const FAIL_WINDOW_SEC = 3600;
const CAPTCHA_AFTER = 2;

function doorOpen() {
  return providerKind("identity") === "standalone" && localAccountsEnabled();
}
const doorClosed = () => new SpillError("config.missing", "local sign-in is not available on this instance", { status: 503 });

/* Finish a proven local sign-in: the person is applied from their own roster row (the same
 * apply every sign-in runs), SPILL's own suspension and the portal-access check run, and a
 * session opens. Used by the password door and by a set-password link, which has already
 * proven the person another way. */
async function finishLocalSignin(db, person, { ip, req }) {
  if (person.removed_from_spill || !person.intranet_active) throw new SpillError("auth.inactive", "that account is inactive", { status: 403 });
  const assertion = {
    sub: person.intranet_subject || `local:${String(person.email || "").toLowerCase()}`,
    email: person.email, name: person.name, preferredName: person.preferred_name, pronouns: person.pronouns,
    active: true, spillRoles: Array.isArray(person.intranet_roles) ? person.intranet_roles : [],
    profileVersion: person.profile_version || "", method: "password",
  };
  const { person: applied } = await applyIntranetPerson(db, assertion, { source: "local" });
  if (applied.suspended_at) throw new SpillError("auth.suspended", "that account is suspended", { status: 403 });
  const principal = await loadPrincipal(db, applied.id);
  if (!principal || !principal.has("portal.access")) throw new SpillError("auth.no_spill_access", "that account has no SPILL access", { status: 403 });
  const s = await createStaffSession(db, applied.id);
  await audit(db, { actorId: applied.id, action: "auth.signin", details: { method: "local" } });
  await recordSignin(db, { personId: applied.id, method: "local", ip, req });
  return s;
}

export const localAuthActions = {
  "auth.local": {
    auth: "public", tx: false, rate: ["auth.local.ip", "auth.local.global"],
    async run({ body, setCookie, ip, req }) {
      if (!doorOpen()) throw doorClosed();
      const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
      const password = String(body.password || "").slice(0, 256);
      const subject = sha256Hex(`local:${email}`).slice(0, 24);
      await hit(viaPool(), "auth.local.account", subject);
      /* The CAPTCHA gate, as the master door's: after two failures against an account, an
       * attempt must first pass the verification check. */
      const siteKey = config().turnstile.siteKey || "";
      const challenged = (await countHits(viaPool(), FAIL_BUCKET, subject, FAIL_WINDOW_SEC)) >= CAPTCHA_AFTER;
      if (challenged) {
        try {
          await verifyCaptcha(body.captchaToken, ip);
        } catch (e) {
          if (e instanceof SpillError && e.status !== 503) throw FAILED(siteKey);
          if (e instanceof SpillError) e.extra = { ...(e.extra || {}), captchaRequired: true, captchaSiteKey: siteKey };
          throw e;
        }
      }
      const out = await tx(async (db) => {
        const person = await localPersonByEmail(db, email);
        const account = person ? await localAccountFor(db, person.id) : null;
        // The password is always checked — against a decoy hash when there is nothing to
        // check it against — so the time taken says nothing about which part failed.
        const ok = verifyPassword(password, account && account.password_hash ? account.password_hash : decoyHash());
        const reason = !person ? "unknown account"
          : !account || !account.password_hash ? "no password set"
          : !ok ? "password"
          : person.removed_from_spill || !person.intranet_active ? "inactive"
          : person.suspended_at ? "suspended" : null;
        if (reason) {
          await audit(db, { actorKind: "system", action: "auth.local_refused", outcome: "refused",
            details: { account: person ? email : "unknown", reason } });
          await recordSignin(db, { personId: person ? person.id : null, method: "local", outcome: "refused",
            reason: reason === "password" ? "wrong password" : reason, ip, req });
          return { refused: true };
        }
        // The portal-access check is part of the one answer too: a roster person with no
        // SPILL role gets the same refusal as a wrong password.
        const principal = await loadPrincipal(db, person.id);
        if (!principal || !principal.has("portal.access")) {
          await audit(db, { actorKind: "system", action: "auth.local_refused", outcome: "refused", details: { account: email, reason: "no SPILL role" } });
          await recordSignin(db, { personId: person.id, method: "local", outcome: "refused", reason: "no SPILL role", ip, req });
          return { refused: true };
        }
        return { session: await finishLocalSignin(db, person, { ip, req }) };
      });
      if (out.refused) {
        const fails = await bumpHit(viaPool(), FAIL_BUCKET, subject, FAIL_WINDOW_SEC);
        throw FAILED(challenged || fails >= CAPTCHA_AFTER ? siteKey : null);
      }
      await clearHits(viaPool(), FAIL_BUCKET, subject);
      setCookie(cookie(STAFF_COOKIE, out.session.token, { maxAge: out.session.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* Set a password from an admin-issued set-password link, and sign in with it: the link
   * itself is the proof, as the master starting password is. Its failures are specific —
   * an expired link and a weak password are the person's to fix, and saying so leaks
   * nothing about anyone else. */
  "auth.local.set": {
    auth: "public", tx: false, rate: ["auth.local.set.ip", "auth.local.global"],
    async run({ body, setCookie, ip, req }) {
      if (!doorOpen()) throw doorClosed();
      const out = await tx(async (db) => {
        const person = await setPasswordWithToken(db, { token: String(body.token || ""), password: String(body.password || "") });
        return { session: await finishLocalSignin(db, person, { ip, req }) };
      });
      setCookie(cookie(STAFF_COOKIE, out.session.token, { maxAge: out.session.maxAge, sameSite: "Strict" }));
      return {};
    },
  },
};
