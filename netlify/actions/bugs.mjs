/* Report a Bug (netlify/lib/bugs.mjs says what is kept and why): the website's form, anonymous whoever sends it; the
 * portal's, which keeps the staff member's name; and Operations › Bug Reports, for admins only. */

import { audit } from "../lib/audit.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { recordBug, listBugs, setBugStatus } from "../lib/bugs.mjs";

export const bugActions = {
  /* Any page of the website. Never reads a session: the report names nobody, even when a staff member sends it. */
  "bug.report": {
    auth: "public", tx: false, captcha: true, rate: ["bug.ip", "bug.ip.day", "bug.global"],
    async run({ db, body, ip, passedCheck }) {
      await verifyCaptcha(body.captchaToken, ip);
      await passedCheck();
      await recordBug(db, { source: "site", page: body.page, words: body.words });
      return {};
    },
  },
  "portal.bug.report": {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      await recordBug(db, { source: "portal", personId: principal.personId, page: body.page, words: body.words });
      return {};
    },
  },
  "ops.bugs": {
    auth: "staff", perm: "ops.bugs", write: false,
    async run({ db }) { return await listBugs(db); },
  },
  "ops.bugs.status": {
    auth: "staff", perm: "ops.bugs",
    async run({ db, principal, body }) {
      await setBugStatus(db, { id: body.id, status: String(body.status || ""), actorId: principal.personId });
      await audit(db, { actorId: principal.personId, action: "bug.status", targetType: "bug_report", targetId: String(Number(body.id) || 0), details: { status: body.status } });
      return {};
    },
  },
};
