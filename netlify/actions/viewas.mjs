/* View as: an Admin sees the portal exactly as one member account sees it, read-only.
 *
 * The view rides on the Admin's own staff session (lib/sessions.mjs): starting one never ends or
 * replaces that session, and exiting only ends the view. While a view is live the router refuses
 * every state-changing action, so nothing can be written as the member. Start and stop are written
 * to the audit log with the Admin and the viewed account — never anything the account contains. */

import { SpillError } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { loadPrincipal } from "../lib/people.mjs";
import { startViewAs, endViewAs } from "../lib/sessions.mjs";
import { cookie, clearCookie, readCookie, VIEWAS_COOKIE } from "../lib/http.mjs";
import { testingAllowed } from "../lib/testing.mjs";
import { testingOn } from "../lib/testing-flag.mjs";

/* A view lasts at most two hours, and never past the Admin's own session. */
const VIEW_AS_HOURS = 2;

export const viewAsActions = {
  "admin.viewas.start": {
    auth: "staff", perm: "admin.viewas",
    async run({ db, principal, session, body, setCookie }) {
      if (!principal.admin) throw new SpillError("perm.denied", "only an Admin can view as someone else", { status: 403 });
      if (session.view_as) throw new SpillError("viewas.active", "already viewing as someone", { status: 409 });
      const targetId = String(body.personId || "");
      if (!targetId || targetId === principal.personId) {
        throw new SpillError("viewas.self", "an Admin cannot view as their own account", { status: 400 });
      }
      const row = (await db.query(`SELECT id, name, account_kind FROM people WHERE id = $1`, [targetId])).rows[0];
      if (!row) throw new SpillError("not_found", "no such person", { status: 404 });
      // A master account would hand over master powers, and another Admin's account is not a
      // member's view. A fictional account can be viewed only while Development Mode is on —
      // the one state where it is live, fictional and segregated; while the mode is off it is a
      // switched-off account and stays refused, exactly as requireTesting gates the testing tools.
      if (row.account_kind === "master") {
        throw new SpillError("viewas.target", "that account cannot be viewed as", { status: 400 });
      }
      if (row.account_kind === "fixture" && !(testingAllowed() && (await testingOn(db)))) {
        throw new SpillError("viewas.target", "that account cannot be viewed as", { status: 400 });
      }
      const target = await loadPrincipal(db, targetId);
      if (!target || !target.has("portal.access") || target.admin) {
        throw new SpillError("viewas.target", "that account cannot be viewed as", { status: 400 });
      }
      const expiresAt = new Date(Math.min(Date.now() + VIEW_AS_HOURS * 3600 * 1000, new Date(session.expires_at).getTime()));
      const { token, maxAge } = await startViewAs(db, { sessionHash: session.token_hash, adminId: principal.personId, targetId, expiresAt });
      setCookie(cookie(VIEWAS_COOKIE, token, { maxAge }));
      await audit(db, { actorId: principal.personId, action: "viewas.start", targetType: "person", targetId });
      return { viewAs: { name: row.name } };
    },
  },

  /* Ending is the one state change allowed from inside a view: the router lets this action through,
   * and it is the viewed account's own session that ends nothing — only the view record closes. The
   * audit row names the Admin from the record, because in a view the caller is the viewed account. */
  "admin.viewas.end": {
    auth: "staff", perm: "portal.access",
    async run({ db, req, setCookie }) {
      const ended = await endViewAs(db, readCookie(req, VIEWAS_COOKIE));
      setCookie(clearCookie(VIEWAS_COOKIE));
      if (!ended) throw new SpillError("viewas.none", "not viewing as anyone", { status: 400 });
      await audit(db, { actorId: ended.admin_id, action: "viewas.stop", targetType: "person", targetId: ended.target_id });
      return {};
    },
  },
};
