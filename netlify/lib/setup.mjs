/* SETUP — a new instance starts closed, and opens only on its own evidence.
 *
 * Multi-organisation Phase 3, 30 November 2026. The settled rule, from the assessment and
 * SPILL's own Phase 3: an instance created from the `empty` content profile stays CLOSED
 * until its own locally entered safety content and legal notices exist. No shipped defaults
 * for safety content, ever — the structure travels, the words do not. Go-live is a separate
 * act by the organisation's own operator, recorded here.
 *
 * WHAT "CLOSED" MEANS, mechanically. The router (netlify/functions/api.mjs) asks this file
 * two questions and acts on the answers in exactly one place each:
 *   · on the public side, while closed, the sign-in family is the operator's alone:
 *     SETUP_PUBLIC_NAMED actions proceed only for the account the config names as operator,
 *     and SETUP_PUBLIC_REFUSED actions are refused outright. The signed doors that create
 *     accounts or carry the instance's own content to the paired sites (spillApplicantAccount,
 *     spillResourceExport, publicTeam, publicEvents, publicResourceExport) are refused too,
 *     but INSIDE their handlers, after their signature check (netlify/actions/spill.mjs,
 *     netlify/actions/public.mjs): a verified caller gets the not-open refusal, an
 *     unverified one gets exactly what it got before, so the doorless parity stands.
 *     Everything else public (signinConfig, bootstrap, the keyed operational doors setup
 *     itself runs on — the mail sender's check-in among them) is untouched.
 *   · on the session side, while closed, a non-operator session is refused everything, and
 *     the operator's session reaches only SETUP_OK — the setup work itself — and is excused
 *     the notice gate for those actions, because the notice it would be asked to accept is
 *     the very thing being set up.
 *
 * INSTANCE #1 IS UNTOUCHED BY CONSTRUCTION. instanceLive() answers true for any instance
 * whose content profile is not "empty" WITHOUT reading the database, so the home instance's
 * hot path gains no query and no behaviour. The whole gate exists only inside a fresh
 * instance's own database, which is where its record lives (kv `setup:state`).
 *
 * THE STEPS. Two kinds. A CONFIRM step is finished by the operator's recorded confirmation
 * that the config-derived facts on it are right (organisation, sign-in, taxonomy, the
 * sign-in page's quotes) — a wrong value there is a provisioning correction, not something
 * the portal can edit, and the step says so. An EVIDENCE step is finished by the work
 * itself, read back from where the work lives: the notices' current rows, the stored
 * resource catalogue, the mail transport's check-in, the roster. A confirmation can never
 * substitute for evidence, and setupConfirmStep refuses an evidence step by name — with one
 * hybrid: the safety step is evidence AND the operator's recorded attestation that the
 * content is the organisation's own, given only once the evidence is present. Presence alone
 * never opens the site whose rule is that its safety content is its own.
 *
 * SAFETY CONTENT, DEFINED (recorded in docs/DECISIONS.md with this build): the organisation's
 * OWN stored resource catalogue (kv `resources` — never the shipped fallback) holding at
 * least one visible item under the crisis category `mental_emotional_health` and one under
 * `safety_survivor_support`; and, when the instance is paired with a SPILL instance, at
 * least one saved SPILL desk link. The Safety Exit destination is not part of it: its coded
 * default is a neutral public page, the one exception SPILL settled.
 */
import { INSTANCE } from "./instance.generated.mjs";
import { kvGet, kvSet, AREAS } from "./store.mjs";
import { sql } from "./db.mjs";
import { googleAvailableWith, readGoogleSetting, quotesSettingOf, QUOTES_KEY } from "./google-auth.mjs";
import { noticeCurrentRow, SHIPPED_NOTICE_NOTE } from "./notice.mjs";
import { fmtSrv } from "./srvtext.mjs";

export const SETUP_KV_KEY = "setup:state";
export const SETUP_NOT_OPEN = "This site is not open yet. Its operator is still setting it up.";

/* The session actions the operator may use while the instance is closed: the setup work
 * itself, and nothing else. Deliberately absent: acceptNotice (there is no notice of the
 * organisation's to accept yet), adminAdoptShippedNotice (adopting the shipped words is
 * exactly what the hard rule forbids for the required notices), invitation creation (nobody
 * is invited before go-live; the first roster is imported by the operator, inside), and the
 * mail-admin surface (mail wording is edited over the coded defaults once live; the mail
 * STEP needs only the transport's check-in, which is a public keyed call, not a session). */
export const SETUP_OK = new Set([
  "setupState", "setupConfirmStep", "setupGoLive",
  "boot", "changePassword", "signinFinish", "noticeState", "viewAsEnd",
  "passkeyRegisterOptions", "passkeyRegisterFinish", "myPasskeys", "passkeyRemove",
  "reauthMethods", "reauthPassword", "passkeyReauthOptions", "passkeyReauthFinish",
  "adminSaveNotice", "adminPublishNoticeVersion", "adminNoticeVersions", "adminNoticeVersion", "adminNoticeStatus",
  "adminSaveResources", "adminSaveResource", "adminImportResources", "adminResourcesCsv", "resourceVersions", "adminRollbackResources",
  "spillDesk", "adminSaveSpillDesk",
  "adminSigninSettings", "adminSetGoogleSignin", "adminSetSigninQuotes", "adminSetSigninLayout",
  "adminHealth", "adminImportPeople", "adminRoster", "emailCheck",
]);

/* The operator's admitted set WHILE A CENTRE DISABLE STANDS (Phase 5 fix round,
 * after the fresh-context security review). A centre disable is an emergency
 * state, not a second setup: the operator keeps sign-in and reads — the
 * disable state itself (setupState), the instance state reads, and their own
 * sign-in machinery (password change, passkey enrolment and removal, the
 * re-authentication proofs, signinFinish) — and every mutating setup action
 * refuses: the confirmations and go-live (setupConfirmStep, setupGoLive),
 * the notice writes (adminSaveNotice, adminPublishNoticeVersion), the
 * resource writes (adminSaveResources, adminSaveResource, adminImportResources,
 * adminRollbackResources), the SPILL desk write (adminSaveSpillDesk), the
 * whole sign-in settings surface (adminSigninSettings and the adminSet*
 * writes), and the roster write (adminImportPeople). Mail and roster writes
 * beyond those were never in SETUP_OK, so the session gate already refuses
 * them. The router's centre-disable session gate admits the operator for
 * exactly this set; everybody else's session is refused everything. */
export const CENTRE_DISABLED_OPERATOR_OK = new Set([
  "setupState",
  "boot", "changePassword", "signinFinish", "noticeState", "viewAsEnd",
  "passkeyRegisterOptions", "passkeyRegisterFinish", "myPasskeys", "passkeyRemove",
  "reauthMethods", "reauthPassword", "passkeyReauthOptions", "passkeyReauthFinish",
  "adminNoticeVersions", "adminNoticeVersion", "adminNoticeStatus",
  "adminResourcesCsv", "resourceVersions",
  "spillDesk",
  "adminHealth", "adminRoster", "emailCheck",
]);

/* Public member actions that are not sign-ins, refused while a centre
 * disable stands (Phase 5 fix round): the exit survey's submission, the
 * applicant onboarding submission, the applicant hiring family, the public
 * website's form ingest, the problem report, and the newsletter ingest.
 * Each is a member of the public writing into the instance; while the
 * centre has disabled the instance, none of them lands. (publicFormIngest
 * and ingestNewsletter are also signed doors, refused on that ground too;
 * they are named here so this set is the whole public-submission surface.) */
export const CENTRE_DISABLED_PUBLIC_REFUSED = new Set([
  "exitSurveySubmit", "applicantOnboardingSubmit",
  "applicantHiringRequestAccess", "applicantHiringRedeem", "applicantHiringProgress", "applicantHiringEndSession",
  "publicFormIngest", "reportProblem", "ingestNewsletter",
]);

/* Public actions that name an account: while closed, only the operator's own account may
 * proceed. passkeyAuthFinish is not here and is not in SETUP_PUBLIC_REFUSED either: a finish
 * is bound to the challenge its options call minted, and while closed an options call can
 * only have been minted for the operator — so the finish needs no second gate, and adding
 * one would lock the operator out of the passkey they enrolled during setup. */
export const SETUP_PUBLIC_NAMED = new Set(["login", "signinLookup", "passkeyAuthOptions"]);
/* Public actions refused outright while closed: nobody is invited before go-live, the
 * notice is not served before it is the organisation's own, the Google door opens at
 * go-live (its callback would otherwise mint a session the closed gate never saw), and the
 * SPILL account-setup door stays shut — its token proves a link was issued, and no link is
 * issued into a closed instance. The signed doors are refused inside their handlers
 * instead, for the parity reason in the header. */
export const SETUP_PUBLIC_REFUSED = new Set(["inviteOpen", "inviteFinish", "noticeDoc", "googleStart", "spillAccountSetup"]);

export function instanceBornClosed() {
  return !!(INSTANCE.content && INSTANCE.content.profile === "empty");
}
export function operatorAccount() {
  return String((INSTANCE.operator && INSTANCE.operator.account) || "").toLowerCase();
}
export async function setupRecord() {
  const rec = await kvGet(SETUP_KV_KEY, null);
  return rec && typeof rec === "object" && !Array.isArray(rec) ? rec : {};
}
export async function instanceLive() {
  if (!instanceBornClosed()) return true;
  const rec = await setupRecord();
  return rec.live === true;
}

/* The account a public sign-in call names, per action. `login` names it `username`;
 * the lookup and passkey doors name it `email`. Anything else names nobody. */
export function namedAccount(action, body) {
  const b = body && typeof body === "object" ? body : {};
  if (action === "login") return String(b.username || b.email || "").trim().toLowerCase();
  return String(b.email || "").trim().toLowerCase();
}

const catsOf = (item) => {
  const out = new Set();
  if (item && typeof item === "object") {
    if (Array.isArray(item.cats)) for (const c of item.cats) out.add(String(c || ""));
    if (item.cat) out.add(String(item.cat));
  }
  return out;
};

/* A current notice row was authored in-portal unless it is the shipped seed — the row
 * seedBuiltIn mints, carrying SHIPPED_NOTICE_NOTE (netlify/lib/notice.mjs, where the string
 * lives beside the insert that writes it) and no author. Any other row was written by a
 * person, here, in this instance. */
export function noticeAuthoredInPortal(row) {
  return !!row && !(String(row.mintedBy || "") === "" && String(row.note || "") === SHIPPED_NOTICE_NOTE);
}

const NOTICE_LABELS = {
  "legal": "Privacy notice and terms",
  "ai-use": "AI use notice",
  "spill-ai-use": "SPILL AI use notice",
};

/* The wizard's steps, computed from the facts themselves — setupState shows them and
 * setupGoLive re-reads them, so what the operator sees is what go-live will check. */
export async function setupSteps() {
  const rec = await setupRecord();
  const confirmations = rec.confirmations && typeof rec.confirmations === "object" ? rec.confirmations : {};
  const confirmed = (id) => !!(confirmations[id] && confirmations[id].at);
  const steps = [];

  steps.push({
    id: "organisation", kind: "confirm", required: true, title: "Organisation",
    done: confirmed("organisation"),
    detail: `${INSTANCE.org.name} — ${INSTANCE.org.programName}. Member domain ${INSTANCE.web.memberDomain}. Operator account ${INSTANCE.operator.account}. These facts come from the instance's configuration; a wrong one is corrected by provisioning, not in the portal.`,
  });

  const googleOn = googleAvailableWith(await readGoogleSetting());
  steps.push({
    id: "signin", kind: "confirm", required: true, title: "Sign-in",
    done: confirmed("signin"),
    detail: `Sign-in domains: ${(INSTANCE.identity.googleDomains || []).join(", ")}. Countries: ${(INSTANCE.identity.signinCountries || []).join(", ")}. Google sign-in is ${googleOn ? "configured and on" : "not configured — members sign in with a password, which is always available"}.`,
  });

  const areas = (AREAS || []).map((a) => a.title).filter(Boolean);
  const spillRoles = INSTANCE.taxonomy && INSTANCE.taxonomy.spill && Array.isArray(INSTANCE.taxonomy.spill.roles)
    ? INSTANCE.taxonomy.spill.roles.length : 0;
  steps.push({
    id: "taxonomy", kind: "confirm", required: true, title: "Units and taxonomy",
    done: confirmed("taxonomy"),
    detail: `Units: ${areas.length ? areas.join(", ") : "(none named)"}.${spillRoles ? ` SPILL roles: ${spillRoles}.` : ""} The taxonomy comes from the instance's configuration; a wrong value is corrected by provisioning, not in the portal.`,
  });

  const quotes = quotesSettingOf(await kvGet(QUOTES_KEY, null));
  steps.push({
    id: "settings", kind: "confirm", required: true, title: "Sign-in page quotes",
    done: confirmed("settings"),
    detail: quotes.quotes.length
      ? `${quotes.quotes.length} quote(s) written for the sign-in page, ${quotes.show ? "shown" : "not shown"}. A fresh instance serves no quotes until its operator writes them — there are no shipped defaults to replace.`
      : "No quotes are written for the sign-in page. A fresh instance serves none — there are no shipped defaults to replace. Confirm to open with none, or write them in Sign-In Settings first.",
  });

  const spillPaired = !!(INSTANCE.doors && INSTANCE.doors.spill && INSTANCE.doors.spill.paired === true);
  const requiredDocs = spillPaired ? ["legal", "spill-ai-use"] : ["legal"];
  const docStates = [];
  let legalDone = true;
  for (const docId of ["legal", "ai-use", "spill-ai-use"]) {
    let row = null;
    try { row = await noticeCurrentRow(docId); } catch { row = null; }
    const authored = noticeAuthoredInPortal(row);
    const required = requiredDocs.includes(docId);
    if (required && !authored) legalDone = false;
    docStates.push(`${NOTICE_LABELS[docId] || docId}: ${authored ? "entered here" : "not entered yet"}${required ? "" : " (your choice — not required to open)"}`);
  }
  steps.push({
    id: "legal", kind: "evidence", required: true, title: "Legal notices",
    done: legalDone,
    detail: docStates.join(". ") + ". The shipped words are another organisation's and are never served as this one's; enter this organisation's own notices in the notice editor.",
  });

  const stored = await kvGet("resources", null);
  const items = stored && Array.isArray(stored.items) ? stored.items : null;
  const visible = items ? items.filter((i) => i && typeof i === "object" && i.hidden !== true) : [];
  const hasCrisis = visible.some((i) => catsOf(i).has("mental_emotional_health"));
  const hasSafety = visible.some((i) => catsOf(i).has("safety_survivor_support"));
  const desk = await kvGet("spill_desk", null);
  const deskCount = Array.isArray(desk) ? desk.length : 0;
  const missing = [];
  if (!items) missing.push("no resource catalogue of this organisation's own has been saved");
  else {
    if (!hasCrisis) missing.push("no visible crisis and referral resource (category mental_emotional_health)");
    if (!hasSafety) missing.push("no visible safety resource (category safety_survivor_support)");
  }
  if (spillPaired && deskCount < 1) missing.push("no SPILL desk link has been saved");
  const safetyEvidenceOk = missing.length === 0;
  const safetyAttested = confirmed("safety");
  steps.push({
    id: "safety", kind: "evidence", required: true, title: "Safety content",
    evidenceOk: safetyEvidenceOk,
    needsAttest: safetyEvidenceOk && !safetyAttested,
    done: safetyEvidenceOk && safetyAttested,
    detail: !safetyEvidenceOk
      ? `Missing: ${missing.join("; ")}. Safety content is entered here, in the Resources editor — it is never shipped.`
      : safetyAttested
        ? "This organisation's own catalogue holds a visible crisis and referral resource and a visible safety resource" + (spillPaired ? ", and its SPILL desk links are saved" : "") + ", and its operator has attested that this content is the organisation's own."
        : "This organisation's own catalogue holds a visible crisis and referral resource and a visible safety resource" + (spillPaired ? ", and its SPILL desk links are saved" : "") + ". One thing remains: press Confirm to attest that this safety content is your organisation's own, entered by you.",
  });

  const transport = await kvGet("mail_transport", null);
  const keySet = !!process.env.MAIL_TRANSPORT_KEY;
  const checkedIn = !!(transport && transport.lastCheckAt);
  steps.push({
    id: "mail", kind: "evidence", required: true, title: "Mail transport",
    done: keySet && checkedIn,
    detail: !keySet
      ? "No mail transport key is set on this instance, so no sender can check in."
      : checkedIn
        ? `The organisation's own mail sender has checked in (last check-in ${transport.lastCheckAt}). Mail runs in the organisation's own Google account.`
        : "A transport key is set, but the organisation's mail sender has not checked in yet. Connect the sender in the organisation's own Google account; its first check-in finishes this step.",
  });

  const op = operatorAccount();
  const rows = await sql`SELECT COUNT(*)::int AS n FROM people WHERE active = TRUE AND username <> ${op}`;
  const rosterCount = rows && rows[0] ? Number(rows[0].n) || 0 : 0;
  steps.push({
    id: "roster", kind: "evidence", required: true, title: "First roster",
    done: rosterCount >= 1,
    detail: rosterCount >= 1
      ? `${rosterCount} member account(s) beyond the operator's are on the roster.`
      : "No member accounts yet. Import the first roster in People; imported members can sign in as soon as the instance opens.",
  });

  return steps;
}

export async function setupState() {
  const rec = await setupRecord();
  /* The centre disable, surfaced where the setup state is surfaced
   * (Phase 5): the operator reads here that the centre has disabled this
   * instance, naming the reason, the authorising admin and the time. The
   * record is the centre channel's kv (netlify/lib/centre-service.mjs);
   * with no centre key pinned it cannot stand, and the read is skipped. */
  const centreRec = INSTANCE.centre && INSTANCE.centre.publicKey ? await kvGet("centre_disable", null) : null;
  const centreDisable = centreRec && typeof centreRec === "object" && !Array.isArray(centreRec)
    ? { reason: String(centreRec.reason || ""), admin: String(centreRec.admin || ""), at: String(centreRec.at || "") }
    : null;
  return {
    centreDisable,
    live: rec.live === true,
    bornClosed: instanceBornClosed(),
    steps: await setupSteps(),
    record: {
      confirmations: rec.confirmations || {},
      wentLiveAt: rec.wentLiveAt || "",
      wentLiveBy: rec.wentLiveBy || "",
    },
  };
}

export async function confirmSetupStep(stepId, by) {
  const steps = await setupSteps();
  const step = steps.find((s) => s.id === stepId);
  if (!step) return { ok: false, error: fmtSrv("srv:setup:no-such-step", "That setup step does not exist.") };
  if (step.kind !== "confirm" && !(step.id === "safety" && step.evidenceOk)) {
    /* The safety step is the one hybrid: its confirmation is the operator's attestation,
     * allowed only once the evidence is present. Every other evidence step — and safety
     * before its evidence — is refused with the same sentence. */
    return { ok: false, error: fmtSrv("srv:setup:evidence-step", "That step is finished by doing the work, not by confirming it.") };
  }
  const rec = await setupRecord();
  const confirmations = { ...(rec.confirmations || {}) };
  confirmations[step.id] = { by: String(by || ""), at: new Date().toISOString() };
  await kvSet(SETUP_KV_KEY, { ...rec, confirmations });
  return { ok: true, ...(await setupState()) };
}

export async function goLive(by) {
  const steps = await setupSteps();
  const missing = steps.filter((s) => s.required && !s.done);
  if (missing.length) {
    return { ok: false, error: `Not ready to open. Still missing: ${missing.map((s) => s.title).join(", ")}.`, missing: missing.map((s) => s.id), steps };
  }
  const rec = await setupRecord();
  const next = { ...rec, live: true, wentLiveAt: new Date().toISOString(), wentLiveBy: String(by || "") };
  await kvSet(SETUP_KV_KEY, next);
  return { ok: true, ...(await setupState()) };
}
