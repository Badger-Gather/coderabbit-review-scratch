/* The Student Supporter application (/apply/), the applicant's own page (/join/), and "My forms" for
 * signed-in trainees and supporters. The server decides everything: whether applications are open,
 * which sessions can be chosen, whether a form is open yet, what an answer may be. */

import { tx } from "../lib/db.mjs";
import { config, missingFor } from "../lib/config.mjs";
import { SpillError } from "../lib/errors.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { hit } from "../lib/ratelimit.mjs";
import { testingOn } from "../lib/testing-flag.mjs";
import { endApplicantSession } from "../lib/sessions.mjs";
import { cookie, clearCookie, readCookie, JOIN_COOKIE } from "../lib/http.mjs";
import * as apps from "../lib/domain/applicants.mjs";
import * as forms from "../lib/domain/forms.mjs";
import * as alumni from "../lib/domain/alumni.mjs";
import { formsContent } from "../lib/domain/forms.mjs";
import { readinessFor, matchingFormsState } from "../lib/domain/readiness.mjs";
import { outstandingRedo } from "../lib/domain/form-redo.mjs";
import { getSetting } from "../lib/settings.mjs";
import { effectiveForm, validateAnswers, ONBOARDING_FORM_KEYS } from "../../site/shared/forms.mjs";

const formKey = (k) => { const s = String(k || ""); if (!ONBOARDING_FORM_KEYS.includes(s)) throw new SpillError("not_found", "unknown form", { status: 404 }); return s; };

/* An onboarding form opens once the applicant is invited, and (for most forms) once they attended. */
async function openFormFor(db, applicant, key) {
  const view = await apps.joinView(db, applicant);
  const f = view.forms.find((x) => x.key === key);
  if (!f) throw new SpillError("not_found", "unknown form", { status: 404 });
  if (f.locked) throw new SpillError("forms.locked", "this form opens after your training session");
  if (f.where !== "spill") throw new SpillError("form.elsewhere", "this form is filled in elsewhere");
  return f;
}

async function myRequirements(db, principal) {
  return (await readinessFor(db, principal.personId)).requirements;
}

/* The opens lock /join/ applies, for the signed-in path (WF-16): a form that opens at training
 * stays shut until training is done, whichever door the person came through. It never applied
 * here, so anyone who already held a portal account could submit the training-gated forms
 * before attending. An active supporter's refills and anyone whose training is not required
 * this year are not the lock's business. */
async function myFormLock(db, principal, key) {
  const { data } = await formsContent(db);
  if (effectiveForm(key, data).opens !== "training") return;
  const rd = await readinessFor(db, principal.personId);
  const training = rd.requirements && rd.requirements.training;
  if (rd.annualStatus === "Active" || !training || !training.required || training.done) return;
  throw new SpillError("forms.locked", "this form opens after your training session");
}

export const applicationActions = {
  /* ---------------- applying ---------------- */

  /* Check the answers first (so a wrong answer never costs the person their CAPTCHA), then the CAPTCHA,
   * then one transaction. Whatever happened — a new application or an address that already applied —
   * the answer is the same. */
  "apply.submit": {
    auth: "public", tx: false, captcha: true, rate: ["apply.ip", "apply.ip.day", "apply.global"],
    async run({ body, db, ip, passedCheck }) {
      const testing = await testingOn(db);
      const missing = testing ? missingFor("applications").filter((k) => k === "SPILL_RATE_KEY") : missingFor("applications");
      if (missing.length && config().isProduction) throw new SpillError("config.missing", `applications not configured: ${missing.join(", ")}`, { status: 503 });
      const state = await apps.applicationState(db);
      if (!state.open) throw new SpillError("applications.closed", "applications are closed");
      const { data } = await formsContent(db);
      const sessions = (await apps.openSessions(db)).map((e) => e.id);
      const pre = validateAnswers(effectiveForm("application", data), body.answers, { sessions, emailDomains: state.emailDomains });
      if (pre.errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors: pre.errors } });
      await verifyCaptcha(body.captchaToken, ip);
      await passedCheck();
      await tx((t) => apps.submitApplication(t, body.answers, { isTest: testing }));
      return { received: true };
    },
  },

  /* ---------------- the Alumni page's form ----------------
   * An alumnus shares their address for updates (netlify/lib/domain/alumni.mjs). The answers first, then the
   * check that a person is there, then one write. The answer is the same for a new address and a known one. */
  "alumni.signup": {
    auth: "public", tx: false, captcha: true, rate: ["alumni.ip", "alumni.ip.day", "alumni.global"],
    async run({ body, db, ip, passedCheck }) {
      const testing = await testingOn(db);
      if ((await getSetting(db, "alumni.signups_open", true)) !== true) throw new SpillError("alumni.closed", "alumni update sign-ups are closed");
      const c = alumni.checkSignup(body);
      if (c.errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors: c.errors } });
      await verifyCaptcha(body.captchaToken, ip);
      await passedCheck();
      await tx((t) => alumni.signup(t, c, { testing }));
      return { received: true };
    },
  },

  /* ---------------- the private onboarding link ---------------- */

  "join.exchange": {
    auth: "public", rate: ["join.exchange.ip"],
    async run({ body, db, setCookie }) {
      const s = await apps.exchangeLink(db, String(body.token || ""));
      setCookie(cookie(JOIN_COOKIE, s.token, { maxAge: s.maxAge, sameSite: "Strict" }));
      return {};
    },
  },
  "join.renew": {
    auth: "public", rate: ["join.exchange.ip"],
    async run({ body, db }) { await apps.renewFromExpired(db, String(body.token || "")); return {}; },
  },
  "join.lost": {
    auth: "public", tx: false, rate: ["join.lost.ip"],
    async run({ body, db, ip, defer }) {
      await verifyCaptcha(body.captchaToken, ip);
      // After the answer, as recipient.lost: the time a new link takes would tell an address that applied from one that didn't.
      const email = String(body.email || "");
      await defer("lost link", () => tx((t) => apps.renewByAddress(t, email)));
      return {};
    },
  },
  "join.close": {
    auth: "public", rate: ["session.close.ip"],
    async run({ db, req, setCookie }) {
      await endApplicantSession(db, readCookie(req, JOIN_COOKIE));
      setCookie(clearCookie(JOIN_COOKIE));
      return {};
    },
  },

  /* ---------------- the applicant's own page ---------------- */

  "join.view": {
    auth: "applicant", rate: ["join.read.ip"], write: false,
    async run({ db, applicant }) { return { view: await apps.joinView(db, applicant) }; },
  },
  "join.session": {
    auth: "applicant", rate: ["join.write.ip"],
    async run({ db, applicant, body }) { return apps.changeSession(db, applicant, String(body.eventId || "")); },
  },
  "join.withdraw": {
    auth: "applicant", rate: ["join.write.ip"],
    async run({ db, applicant, body }) {
      if (body.confirm !== true) throw new SpillError("request.invalid", "confirm first");
      return apps.withdraw(db, applicant);
    },
  },
  "join.form": {
    auth: "applicant", rate: ["join.read.ip"], write: false,
    async run({ db, applicant, body }) {
      const key = formKey(body.form);
      await openFormFor(db, applicant, key);
      return { form: await forms.formForOwner(db, forms.applicantOwner(applicant), key) };
    },
  },
  "join.upload": {
    auth: "applicant", upload: true, rate: ["join.write.ip"],
    async run({ db, applicant, body }) {
      const key = formKey(body.form);
      await openFormFor(db, applicant, key);
      await hit(db, "forms.upload", `a:${applicant.id}`);
      return { file: await forms.saveUpload(db, forms.applicantOwner(applicant), { formKey: key, questionId: String(body.question || ""), name: body.name, dataBase64: body.dataBase64 }) };
    },
  },
  "join.submit": {
    auth: "applicant", rate: ["join.write.ip"],
    async run({ db, applicant, body }) {
      const key = formKey(body.form);
      await openFormFor(db, applicant, key);
      const fresh = (await db.query(`SELECT * FROM applicants WHERE id = $1 FOR UPDATE`, [applicant.id])).rows[0];
      const out = await forms.submitForm(db, forms.applicantOwner(fresh), key, body.answers, { commandId: body.commandId });
      // The last form in: ask for the Connect account (applications.connect_accounts = auto).
      await apps.maybeRequestConnect(db, applicant.id);
      return out;
    },
  },
  /* "Set up my account": a one-time link to the intranet page where they choose a password. */
  "join.connect_setup": {
    auth: "applicant", rate: ["join.write.ip"],
    async run({ db, applicant }) { return apps.connectSetup(db, applicant); },
  },

  /* ---------------- My forms (signed-in trainees and supporters) ---------------- */

  "myforms.list": {
    auth: "staff", perm: "forms.own", write: false,
    async run({ db, principal }) {
      const rd = await readinessFor(db, principal.personId);
      const out = { forms: await forms.formsChecklist(db, rd.requirements) };
      // A form under a redo request (form-redo.mjs) shows as to-do again on this list, whatever
      // the evidence says, until the supporter fills it in again; matchingFormsState below names
      // it in the matching prompt too.
      const redoKeys = new Set(((await outstandingRedo(db, [principal.personId])).get(principal.personId) || []).map((r) => r.formKey));
      if (redoKeys.size) out.forms = out.forms.map((f) => (redoKeys.has(f.key) ? { ...f, done: false } : f));
      // An activated supporter is told here what matching still needs from them — both forms'
      // information on file — and the page names what is missing (matchingFormsState).
      if (rd.annualStatus === "Active") out.matching = await matchingFormsState(db, principal.personId);
      return out;
    },
  },
  "myforms.form": {
    auth: "staff", perm: "forms.own", write: false,
    async run({ db, principal, body }) {
      const key = formKey(body.form);
      await myFormLock(db, principal, key);
      const owner = await forms.personOwner(db, principal.personId);
      return { form: await forms.formForOwner(db, owner, key, { notRequired: forms.optionalUploads(await myRequirements(db, principal)) }) };
    },
  },
  "myforms.upload": {
    auth: "staff", perm: "forms.own", upload: true,
    async run({ db, principal, body }) {
      const key = formKey(body.form);
      await myFormLock(db, principal, key);
      await hit(db, "forms.upload", `p:${principal.personId}`);
      const owner = await forms.personOwner(db, principal.personId);
      return { file: await forms.saveUpload(db, owner, { formKey: key, questionId: String(body.question || ""), name: body.name, dataBase64: body.dataBase64 }) };
    },
  },
  "myforms.submit": {
    auth: "staff", perm: "forms.own",
    async run({ db, principal, body }) {
      const key = formKey(body.form);
      await myFormLock(db, principal, key);
      const owner = await forms.personOwner(db, principal.personId);
      return forms.submitForm(db, owner, key, body.answers, { notRequired: forms.optionalUploads(await myRequirements(db, principal)), commandId: body.commandId });
    },
  },
};
