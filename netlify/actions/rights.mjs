/* Submitter rights requests (lib/domain/rights.mjs): the public doors of the unadvertised
 * §5 page, and leadership's two staff doors. The public side copies the lost-link doors
 * (actions/recipient.mjs) exactly: the CAPTCHA is the deployment's own check, the
 * link request answers the same whatever the address's history and does its matching work
 * after the answer, and the exchange sets a short session cookie. The staff doors are
 * rights.read / rights.act — fixed to leadership in permissions.mjs, as concerns' are. */

import { tx } from "../lib/db.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { endRightsSession } from "../lib/sessions.mjs";
import { cookie, clearCookie, readCookie, RIGHTS_COOKIE } from "../lib/http.mjs";
import * as rights from "../lib/domain/rights.mjs";
import * as jobs from "../lib/domain/rights-jobs.mjs";

export const rightsActions = {
  /* Ask for the verification link: always the same answer, whatever happened. */
  "rights.requestLink": {
    auth: "public", tx: false, rate: ["rights.request.ip"],
    async run({ body, db, ip, defer }) {
      await verifyCaptcha(body.captchaToken, ip);
      // After the answer: an address with records costs a verification email, and the time
      // that took must not tell it from one with none (recipient.lost's rule).
      const email = String(body.email || "");
      await defer("rights link", () => rights.requestLink(db, email));
      return {};
    },
  },

  "rights.exchange": {
    auth: "public", rate: ["rights.exchange.ip"],
    async run({ body, db, setCookie }) {
      const s = await rights.exchange(db, String(body.token || ""));
      setCookie(cookie(RIGHTS_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  /* File the request the verified session was opened for. The session names the address;
   * the body names only the kind, the words, and — for a correction — the new address the
   * person asks to move their records to. */
  "rights.file": {
    auth: "rights", rate: ["rights.file.ip"],
    async run({ db, rights: session, body, setCookie }) {
      const out = await tx((t) => rights.file(t, session, { kind: body.kind, body: body.body, newAddress: body.newAddress }));
      setCookie(clearCookie(RIGHTS_COOKIE));
      return out;
    },
  },

  /* The access copy's doors: a delivery link exchanges for the access session, the
   * session reads the document (assembled at that moment, never stored), and the page
   * may ask for one new link. The proof door is the correction's second mailbox: opening
   * the link proves the new address and re-keys the records to it. */
  "rights.accessExchange": {
    auth: "public", rate: ["rights.exchange.ip"],
    async run({ body, db, setCookie }) {
      const s = await tx((t) => jobs.exchangeDelivery(t, String(body.token || "")));
      setCookie(cookie(RIGHTS_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return {};
    },
  },

  "rights.accessDocument": {
    auth: "rights", rate: ["rights.file.ip"],
    async run({ db, rights: session }) {
      return { document: await tx((t) => jobs.accessDocument(t, session)) };
    },
  },

  "rights.accessReissue": {
    auth: "rights", rate: ["rights.file.ip"],
    async run({ db, rights: session }) {
      return await tx((t) => jobs.reissueDelivery(t, session));
    },
  },

  "rights.proveAddress": {
    auth: "public", rate: ["rights.exchange.ip"],
    async run({ body, db }) {
      return await tx((t) => jobs.proveAddress(t, String(body.token || "")));
    },
  },

  "rights.close": {
    auth: "public", rate: ["session.close.ip"],
    async run({ db, req, setCookie }) {
      await endRightsSession(db, readCookie(req, RIGHTS_COOKIE));
      setCookie(clearCookie(RIGHTS_COOKIE));
      return {};
    },
  },

  /* Leadership's doors: the list (each read audited in domain/rights.mjs) and the handling. */
  "rights.list": { auth: "staff", perm: "rights.read", write: false, async run({ db, principal }) { return { requests: await rights.list(db, principal) }; } },
  "rights.handle": { auth: "staff", perm: "rights.act", async run({ db, principal, body }) { return await rights.markHandled(db, principal, { requestId: body.requestId, version: body.version }); } },

  /* The customised notice's doors and the failed job's way back (domain/rights-jobs.mjs):
   * a draft is saved, then sent — both under rights.act, both audited, the words never. */
  "rights.noticeDraft": { auth: "staff", perm: "rights.act", async run({ db, principal, body }) { return await tx((t) => jobs.saveNoticeDraft(t, principal, { requestId: body.requestId, words: body.words })); } },
  "rights.noticeSend": { auth: "staff", perm: "rights.act", async run({ db, principal, body }) { return await tx((t) => jobs.sendNotice(t, principal, { requestId: body.requestId })); } },
  "rights.rerun": { auth: "staff", perm: "rights.act", async run({ db, principal, body }) { return await tx((t) => jobs.rerunJob(t, principal, { requestId: body.requestId })); } },
};
