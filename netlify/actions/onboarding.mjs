/* onboarding.mjs — THE LEADERSHIP ONBOARDING FORM'S DOORS.
 *
 * The form itself — its questions, where its answers go, who has filed — lives in
 * netlify/lib/onboarding.mjs. This file is only the doors:
 *
 *   applicantOnboardingForm / applicantOnboardingSubmit — tier `public`, on the
 *     applicant's own cookie session (the same hashed session the status page
 *     reads), filing against the account that session's application is bound to and
 *     no other. Until the account is ready the form answers `pending` and files
 *     nothing: the form is met at the account stage.
 *   onboardingForm / onboardingSubmit — tier `user`, the returning leader's door: a
 *     signed-in member filing this year's form, or filling the gaps the
 *     missing-information email named.
 *   adminOnboardingForm — tier `admin`: the form in force, its versions, and who
 *     has not filed.
 *   adminOnboardingSaveForm — tier `super`: save a new version of the form.
 *   adminOnboardingRemind — tier `super`: queue the missing-information email
 *     (kind onb_missing) for everyone who still owes answers.
 *
 * The two person doors share one implementation and one page (repo/onboarding.html);
 * which door answered is the caller's own session's business, never a body field —
 * no action here takes a username, a ref or an email from the request.
 */

import { fmtSrv } from "../lib/srvtext.mjs";
import { isSuperTier } from "../lib/store.mjs";
import { currentOnboardingForm, onboardingFormVersions, saveOnboardingForm, formStateFor,
         submitOnboarding, onboardingMissingList, queueOnboardingMissing } from "../lib/onboarding.mjs";
import { applicantBoundUsername } from "./hiring.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv;

const MSG = {
  access: () => fmt("srv:onb:access", "This page is not available. Open the form from your application status page or by signing in to Connect."),
  save: () => fmt("srv:onb:save", "Unable to Save. Check the questions and try again."),
  superOnly: () => fmt("srv:onb:super", "Only a super admin can do that."),
};

async function formFor(username) {
  const state = await formStateFor(username);
  if (!state) return no(MSG.access());
  return ok({ form: state });
}

async function submitFor(username, body, req) {
  const out = await submitOnboarding(username, (body && body.answers) || {}, {
    ip: (req && req.headers && req.headers.get("x-nf-client-connection-ip")) || "",
    userAgent: (req && req.headers && req.headers.get("user-agent")) || "",
  });
  if (!out.ok) return no(out.error || MSG.access());
  return ok({ filed: out });
}

export const onboardingRoutes = {
  /* ---------------- the applicant's door (the status page's cookie session) ---------------- */
  applicantOnboardingForm: {
    tier: "public",
    shape(body, req) {
      return /__Host-bss_hiring=[A-Za-z0-9_-]{43}/.test(String(req.headers.get("cookie") || ""))
        ? null : ok({ pending: true });
    },
    async run({ req }) {
      const username = await applicantBoundUsername(req);
      if (!username) return ok({ pending: true });
      return formFor(username);
    },
  },
  applicantOnboardingSubmit: {
    tier: "public",
    shape(body, req) {
      return /__Host-bss_hiring=[A-Za-z0-9_-]{43}/.test(String(req.headers.get("cookie") || ""))
        ? null : no(MSG.access());
    },
    async run({ body, req }) {
      const username = await applicantBoundUsername(req);
      if (!username) return no(MSG.access());
      return submitFor(username, body, req);
    },
  },

  /* ---------------- the member's door (a signed-in session) ---------------- */
  onboardingForm: {
    tier: "user",
    async run({ session }) {
      return formFor(session.u);
    },
  },
  onboardingSubmit: {
    tier: "user",
    async run({ body, req, session }) {
      return submitFor(session.u, body, req);
    },
  },

  /* ---------------- the directors' side ---------------- */
  adminOnboardingForm: {
    tier: "admin",
    async run() {
      const form = await currentOnboardingForm();
      const missing = await onboardingMissingList();
      return ok({ form, versions: await onboardingFormVersions(), missing });
    },
  },
  adminOnboardingSaveForm: {
    tier: "super",
    async run({ body, session }) {
      if (!isSuperTier(session && session.t)) return no(MSG.superOnly());
      const saved = await saveOnboardingForm({ year: body && body.year, questions: body && body.questions, actor: session.u });
      if (!saved) return no(MSG.save());
      return ok({ form: saved, versions: await onboardingFormVersions(),
        _log: { target: "onboarding-form", summary: fmt("srv:onb:form-saved", "Onboarding form saved as a new version"), next: { version: saved.version, year: saved.year } } });
    },
  },
  adminOnboardingRemind: {
    tier: "super",
    async run({ req, session }) {
      if (!isSuperTier(session && session.t)) return no(MSG.superOnly());
      let origin = "https://home.badgersupports.org";
      try { origin = (req && req.headers && req.headers.get("origin")) || origin; } catch { /* keep the site's own address */ }
      const out = await queueOnboardingMissing({ actor: session.u, origin });
      return ok({ ...out,
        _log: { target: "onboarding-form", summary: fmt("srv:onb:remind-queued", "Missing-information emails queued from the onboarding form"), next: out } });
    },
  },
};
