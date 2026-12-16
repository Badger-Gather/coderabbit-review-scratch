/* VIEW AS — the two actions: start a view of a member, and end it.
 *
 * The record, the swap and the guard live in netlify/lib/viewas.mjs and
 * netlify/functions/api.mjs; this file is only the two doors.
 *
 * STARTING IS AN ADMIN'S ACT, GATED TWICE. The tier is `admin`, and the handler asks
 * `session.a` again for itself — the router's tier check can be widened by a grant, and a
 * grant must never be able to hand this to a member, so the act names its own gate the way
 * SPILL's names its permission. Then the strengthening Nicholas ruled on 23 November 2026:
 * a start needs a FRESH proof. The refusal carries `reauthRequired: true`, which is the
 * flag the re-authentication pop-up already answers (netlify/actions/passkeys.mjs) — the
 * admin proves it is them in place, the session is stamped, and the same press runs again.
 * SPILL starts a view on the permission alone; Connect does not, by his decision.
 * THE PROOF IS A PASSKEY (24 November 2026). The ruling was a passkey proof; the first
 * build asked sessionFresh() — any proof inside the window — so a start three minutes
 * after a password or Google sign-in passed a gate that was supposed to ask for a
 * passkey ceremony. The gate now asks sessionFreshPasskey() (netlify/lib/auth.mjs),
 * which reads the stamp's recorded method: the pop-up's passkey proof, or a session the
 * passkey door itself opened, and nothing else.
 *
 * WHO CAN BE VIEWED is lib/viewas.mjs's viewRefusal(), asked here so the admin hears the
 * reason, and asked again by the router on every request so a view cannot outlive its
 * target's standing: never yourself, never another admin-tier account (the master account
 * is one), never a test account, never a suspended one.
 *
 * ENDING IS THE ONE WRITE A VIEW ALLOWS. Its tier is `user` because inside a view the
 * caller is the member — the router exempts this one action from the write guard, reads
 * the notice gate against the ADMIN's acceptance for it, and writes its Change History
 * row under the admin's name. The handler itself needs nothing but the token: the record
 * it deletes names both people.
 *
 * BOTH ROWS IN CHANGE HISTORY are the router's, not written here: starting writes the kv
 * record and ending deletes it, and a real write is what the router logs. The `_log`
 * each handler returns only says how the row should read.
 */

import { sessionFreshPasskey } from "../lib/auth.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { shownName } from "../lib/store.mjs";
import { personRow, viewRefusal, sessionExpiresAt, startView, endView } from "../lib/viewas.mjs";

const fmt = fmtSrv;

const MSG = {
  adminsOnly: () => fmt("srv:viewas:admins-only", "This page is for directors."),
  signInAgain: () => fmt("srv:viewas:signin-again", "Sign in again to view as someone else. For safety, starting a view needs a passkey proof from the last few minutes."),
  noAccount: () => fmt("srv:viewas:no-account", "No matching account."),
  self: () => fmt("srv:viewas:self", "You cannot view as your own account."),
  inactive: () => fmt("srv:viewas:inactive", "That account is not active, so there is nothing to view."),
  admin: () => fmt("srv:viewas:admin-target", "You cannot view as another admin's account."),
  test: () => fmt("srv:viewas:test-target", "You cannot view as a test account."),
  none: () => fmt("srv:viewas:none", "You are not viewing as anyone."),
};

export const viewAsRoutes = {
  adminViewAsStart: {
    tier: "admin",
    async run({ body, session, token }) {
      /* The handler's own gate, above the router's: a grant widens the tier check, and
         nothing may widen this. A member who somehow reaches here is refused as a member. */
      if (!session.a) return { ok: false, error: MSG.adminsOnly() };
      /* THE FRESH PASSKEY PROOF, before anything is looked up: the same order the passkey
         doors keep (netlify/actions/passkeys.mjs), where the step-up is asked before the
         change is considered at all. A fresh password or Google proof stamps the session
         as well and does not pass — the gate reads the stamp's method, not only its age.
         The refusal changes nothing and counts nothing. */
      if (!sessionFreshPasskey(session)) return { ok: false, error: MSG.signInAgain(), reauthRequired: true };
      const target = String(body.username || "").trim().toLowerCase();
      const row = target ? await personRow(target) : null;
      const refusal = viewRefusal(session.u, target, row);
      if (refusal) {
        const say = { missing: MSG.noAccount, self: MSG.self, inactive: MSG.inactive, admin: MSG.admin, test: MSG.test }[refusal];
        return { ok: false, error: say() };
      }
      const name = shownName(row.name || target);
      await startView(token, { admin: session.u, target, name, sessionEnd: await sessionExpiresAt(token) });
      return { ok: true, viewAs: { name, username: target },
               _log: { summary: fmt("srv:viewas:log-start", "Started viewing as {who}", { who: target }), target } };
    },
  },

  viewAsEnd: {
    tier: "user",
    async run({ token }) {
      const ended = await endView(token);
      if (!ended) return { ok: false, error: MSG.none() };
      return { ok: true, ended: true, name: ended.name,
               _log: { summary: fmt("srv:viewas:log-stop", "Stopped viewing as {who}", { who: ended.target }), target: ended.target } };
    },
  },
};
