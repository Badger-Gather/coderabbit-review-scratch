/* STUDENT SUPPORTER APPLICATIONS — apply on /apply/, come to training, fill in the onboarding forms.
 *
 *   apply       the public application (site/shared/forms.mjs "application"), with the training
 *               session as one of its questions. CAPTCHA and rate limits in front (actions). One
 *               application per address per program year: applying again re-sends the private link to
 *               the address on file and the page answers exactly the same, so the form can't be used to
 *               learn who applied.
 *   review      "auto" invites everyone to the session they chose; "manual" holds each application for
 *               Membership to invite or decline (applications.review).
 *   the link    like the SPILLer's private link: a random token in the URL fragment, stored only as a
 *               hash, exchanged for a short session cookie. It opens /join/, the applicant's own page:
 *               their session (which they can change), their onboarding forms and what comes next.
 *   training    Membership records attendance in the portal. Attending is the training requirement's
 *               evidence (readiness.mjs) and opens the onboarding forms. Missing it emails them to choose
 *               another session on /join/, which puts them back on the list for that one. Anyone still not
 *               checked in `applications.missed_after_days` after their session ended is marked as having
 *               missed it by SPILL itself (markMissedTraining), once per session.
 *   reminders   each step that waits on the applicant (a missed session, the forms, the Connect account)
 *               has a few reminders queued at once, `applications.nudge_days` apart, at most
 *               `applications.nudge_max`; each checks when it falls due that the step is still unfinished.
 *   Connect     once the forms are in, the worker asks the intranet to make their Badger Supports Connect
 *               account (applications.connect_accounts: auto, or Membership presses the button). The
 *               intranet makes a password-less SPILL Student Supporter (a trainee until activated), or
 *               finds the account the address already has; SPILL takes the person it sends back
 *               (people.mjs links the two by address) and emails them. "Set up my account" on /join/
 *               asks the intranet for a one-time link to choose a password. Then the portal (readiness,
 *               practice, activation) takes over.
 *
 * Every email goes through enqueue() with a dedupe key; every one is an editable template; a reminder
 * whose reason has gone (a changed session, a withdrawn application) is suppressed when it falls due.
 */

import { SpillError } from "../errors.mjs";
import { fill } from "../../../site/shared/markup.mjs";
import { randomToken, sha256Hex, randomCode } from "../crypto.mjs";
import { newApplicantDisplayId } from "../ids.mjs";
import { getSetting, currentYear } from "../settings.mjs";
import { enqueue, hooks, suppressWhere } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { audit } from "../audit.mjs";
import { personByEmail, applyIntranetPerson } from "../people.mjs";
import { applicantAccount, accountSetupLink } from "../providers/roster.mjs";
import { config as cfg, missingFor } from "../config.mjs";
import { markSuccess, markFailure, markAttempt } from "../health.mjs";
import { testingOn, siteOrigin } from "../testing-flag.mjs";
import { holdsRoleSql, holdsAnyRoleSql } from "../roles.mjs";
import { upcomingTraining } from "./training.mjs";
import { stageFor, readinessFor, stagesFor, KIND_FOR_REQ, REQUIREMENT_KINDS } from "./readiness.mjs";
import { createApplicantSession } from "../sessions.mjs";
import { formsContent, recordEvidence, requirementsFor, formsChecklist, applicantOwner, personOwner, profileAnswers } from "./forms.mjs";
import { effectiveForm, validateAnswers, questionByBind, sessionWhen, sessionStart, sessionEnd, sessionText, allQuestions } from "../../../site/shared/forms.mjs";
import { addHours, PROGRAM_TZ } from "../../../site/shared/time.mjs";
import { CAMPUS } from "../../../site/shared/campus.generated.mjs";
import { morning } from "../morning.mjs";
import { afterCommit } from "../after-commit.mjs";
import { tx } from "../db.mjs";
import { MAX_IMPORT_ROWS, parseRsvp, importColumns, importRows } from "../../../site/shared/application-import.mjs";
import { EMAIL_RE } from "../../../site/shared/forms.mjs";
import crypto from "node:crypto";
import { APPLICANT_LAST_EVENT, applicantLastAction } from "../last-action.mjs";

export const STAGES = ["review", "invited", "no_show", "forms", "connect", "practice", "active", "declined", "withdrawn"];
const LINK_REQUESTS_PER_DAY = 3;

const first = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

/* ---------- what the apply page needs ---------- */

/* Someone's own training, for their journey (the owner, 10 October 2026: "You should be able to see what
 * training sessions you are in, if you can't see it, you should be able to register for one"): the session
 * their application chose, while it is still ahead, and otherwise the open sessions they could sign up for. */
export async function myTraining(db, personId, now = new Date()) {
  const a = (await db.query(
    `SELECT training_event FROM applicants WHERE person_id = $1 AND training_event IS NOT NULL AND attendance = 'rsvp'
      ORDER BY updated_at DESC LIMIT 1`, [personId])).rows[0];
  const pick = (e) => ({ id: e.id, name: e.name, date: e.date, endDate: e.endDate, start: e.start, end: e.end, location: e.location, signupUrl: e.signupUrl || "" });
  const ahead = (e) => { const s = sessionStart(e); return !s || s > now; };
  const mine = a && a.training_event && ahead(a.training_event) ? pick(a.training_event) : null;
  const options = mine ? [] : (await openSessions(db, now)).slice(0, 4).map(pick);
  return { mine, options };
}

/* Sessions an applicant may choose: the intranet's upcoming Student Supporter Trainings that are not
 * full and have not started. */
export async function openSessions(db, now = new Date()) {
  const out = await upcomingTraining(db, now);
  return (out.events || []).filter((e) => !e.full && (() => { const s = sessionStart(e); return !s || s > now; })());
}

export async function applicationState(db) {
  const testing = await testingOn(db);
  const open = testing || (await getSetting(db, "applications.open", false)) === true;
  const c = cfg();
  return {
    open, testing,
    review: (await getSetting(db, "applications.review", "auto")) === "manual" ? "manual" : "auto",
    emailDomains: (await getSetting(db, "applications.email_domains", [...CAMPUS.applications.domains])) || [],
    captchaSiteKey: c.turnstile.siteKey || "",
  };
}

/* ---------- private onboarding links ---------- */

export async function createLink(db, applicantId, reason = "") {
  const token = randomToken(32);
  const days = Number(await getSetting(db, "applications.link_days", 120));
  await db.query(`INSERT INTO applicant_tokens (token_hash, applicant_id, kind, reason, expires_at) VALUES ($1, $2, 'link', $3, NOW() + ($4 * INTERVAL '1 day'))`,
    [sha256Hex(token), applicantId, String(reason).slice(0, 60), days]);
  return { token, days, url: `${(await siteOrigin(db))}/join/#t=${token}` };
}

function sessionVars(e) {
  return { session_name: (e && e.name) || "", session_when: sessionWhen(e), session_where: (e && e.location) || "" };
}

/* One email to an applicant. `link` adds a fresh private link (sealed until sent). */
async function mailApplicant(db, a, kind, { dedupeKey, link = true, notBefore = null, data = {}, vars = {}, createdBy = null } = {}) {
  let sealedVars = null;
  const extra = {};
  if (link) {
    const l = await createLink(db, a.id, kind);
    sealedVars = { join_link: l.url };
    extra.link_expiry_days = String(l.days);
  }
  return enqueue(db, {
    kind, dedupeKey: dedupeKey || `${kind}:${a.id}`, isTest: !!a.is_test, notBefore, createdBy,
    recipient: { kind: "applicant", ref: a.id },
    vars: { first_name: first(a.name), ...sessionVars(a.training_event), ...extra, ...vars },
    sealedVars, data,
  });
}

/* Up to `applications.nudge_max` reminders of one kind, `applications.nudge_days` apart, counted from
 * `from` (the first goes at `from` itself when `now` is true). Each has its own dedupe key, so queueing
 * the same step again changes nothing; each one's preSend hook stands it down if the step is done. */
export async function queueNudges(db, a, kind, { from = new Date(), now = false, stamp = "", data = {}, vars = {}, nudge = null } = {}) {
  const days = nudge ? nudge.days : Number(await getSetting(db, "applications.nudge_days", 7));
  const max = nudge ? nudge.max : Number(await getSetting(db, "applications.nudge_max", 3));
  const at = [];
  if (now) at.push(from);
  if (days > 0) for (let k = 1; k <= max; k++) at.push(addHours(from, k * days * 24));
  const key = stamp || new Date(from).toISOString();
  for (let k = 0; k < at.length; k++) {
    await mailApplicant(db, a, kind, { dedupeKey: `${kind}:${a.id}:${key}:${k}`, notBefore: at[k] > new Date() ? at[k] : null, data, vars });
  }
  return at.length;
}

/* The training reminder, queued for `reminder_hours` before the session starts. A changed session
 * gets its own (the old one is suppressed when it falls due). */
async function queueTrainingReminder(db, a, now = new Date()) {
  const hours = Number(await getSetting(db, "applications.reminder_hours", 24));
  const start = sessionStart(a.training_event);
  if (!hours || !start) return null;
  const at = addHours(start, -hours);
  if (at <= now) return null;
  return mailApplicant(db, a, "training_reminder", { dedupeKey: `training_reminder:${a.id}:${a.training_event_id}:${start.toISOString()}`, notBefore: at,
    data: { sessionId: a.training_event_id } });
}

/* The invitation to choose a training session, for an applicant who has none. Keyed by the
 * applicant and the session that leads the open list, so it goes once per applicant for each
 * session that leads: while that session stands, no second copy; when it has gone and another
 * leads, that one is a new invitation. */
async function inviteToChoose(db, a, { createdBy = null } = {}) {
  const open = await openSessions(db);
  if (!open.length) return null;
  const lead = [...open].sort((x, y) => (sessionStart(x)?.getTime() ?? Infinity) - (sessionStart(y)?.getTime() ?? Infinity))[0];
  const r = await mailApplicant(db, a, "training_available", { dedupeKey: `training_available:${a.id}:${lead.id}`, createdBy, data: { sessionId: lead.id } });
  if (r && r.created) await event(db, a.id, "training_available_sent", createdBy, { session: lead.id });
  return r;
}

async function linksToday(db, applicantId) {
  return Number((await db.query(
    `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = 'applicant_link' AND created_at > NOW() - INTERVAL '1 day'`,
    [String(applicantId)])).rows[0].n);
}

async function sendFreshLink(db, a, why) {
  if (!a || a.status === "withdrawn") return false;
  if ((await linksToday(db, a.id)) >= LINK_REQUESTS_PER_DAY) return false;
  await mailApplicant(db, a, "applicant_link", { dedupeKey: `applicant_link:${a.id}:${randomCode(8)}` });
  await event(db, a.id, "link_sent", null, { why });
  return true;
}

/* Ends this application's private links (and, with "session", its open pages). A corrected address ends both, so whoever
 * read the old address keeps nothing and the new one has to be proved again; a withdrawn application's links end, so
 * applying again opens it only through the new link. */
async function revokeAccess(db, applicantId, kinds = ["link", "session"]) {
  await db.query(`UPDATE applicant_tokens SET revoked_at = NOW() WHERE applicant_id = $1 AND kind = ANY($2::text[]) AND revoked_at IS NULL`, [applicantId, kinds]);
}

async function event(db, applicantId, kind, actorId = null, details = {}) {
  await db.query(`INSERT INTO applicant_events (applicant_id, kind, actor_id, details) VALUES ($1, $2, $3, $4)`, [applicantId, kind, actorId, JSON.stringify(details)]);
}

async function touch(db, a) {
  await db.query(`UPDATE applicants SET updated_at = NOW() WHERE id = $1`, [a.id]);
  if (!a.is_test) await syncTouch(db, "applicant_report", a.id);
}

export async function exchangeLink(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  const t = (await db.query(`SELECT t.*, a.is_test, a.status FROM applicant_tokens t JOIN applicants a ON a.id = t.applicant_id
                              WHERE t.token_hash = $1 AND t.kind = 'link'`, [sha256Hex(token)])).rows[0];
  if (!t || (t.is_test && !(await testingOn(db)))) throw new SpillError("link.invalid", "invalid link", { status: 400 });
  if (t.revoked_at || t.status === "withdrawn") throw new SpillError("link.revoked", "link revoked", { status: 410 });
  if (new Date(t.expires_at) <= new Date()) throw new SpillError("link.expired", "link expired", { status: 410 });
  await db.query(`UPDATE applicants SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()) WHERE id = $1`, [t.applicant_id]);
  return createApplicantSession(db, t.applicant_id);
}

/* From an expired link: a new one to the address on file. Always the same answer. */
export async function renewFromExpired(db, token) {
  if (!token || typeof token !== "string" || token.length > 200) return;
  const t = (await db.query(`SELECT applicant_id FROM applicant_tokens WHERE token_hash = $1 AND kind = 'link'`, [sha256Hex(token)])).rows[0];
  if (!t) return;
  const a = (await db.query(`SELECT * FROM applicants WHERE id = $1 FOR UPDATE`, [t.applicant_id])).rows[0];
  if (a && a.is_test && !(await testingOn(db))) return;
  await sendFreshLink(db, a, "renewed_expired_link");
}

/* "Lost your link?": this year's application from that address, if any, gets a new link. */
export async function renewByAddress(db, email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e || e.length > 254) return;
  const testing = await testingOn(db);
  const year = (await currentYear(db)).label;
  const a = (await db.query(`SELECT * FROM applicants WHERE program_year = $1 AND lower(email) = $2 AND (NOT is_test OR $3) FOR UPDATE`, [year, e, testing])).rows[0];
  await sendFreshLink(db, a, "lost_link_request");
}

/* ---------- applying ---------- */

/* The person with SPILL access (a Student Supporter, a coordinator) this address, or an alias of it, belongs to, if any.
 * Such an address is never taken as a new application, typed on the form or imported from the old one. */
async function spillHolder(db, email) {
  const holder = email ? await personByEmail(db, email) : null;
  return holder && ["intranet", "fixture"].includes(holder.account_kind) && holder.intranet_active && !holder.removed_from_spill && (holder.intranet_roles || []).length ? holder : null;
}

export async function submitApplication(db, raw, { isTest = false, now = new Date() } = {}) {
  const state = await applicationState(db);
  if (!state.open) throw new SpillError("applications.closed", "applications are closed");
  const { version, data } = await formsContent(db);
  const def = effectiveForm("application", data);
  const sessions = await openSessions(db, now);
  const { answers, errors } = validateAnswers(def, raw, { sessions: sessions.map((e) => e.id), emailDomains: state.emailDomains });
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors } });
  const val = (bind) => { const q = questionByBind(def, bind); return q ? answers[q.id] : undefined; };
  const email = String(val("email") || "").toLowerCase();
  const session = sessions.find((e) => e.id === val("session")) || null;
  const year = (await currentYear(db)).label;

  /* An address that already belongs to someone with SPILL access (a Student Supporter, a coordinator) is not taken as a
   * new application (the owner, 11 October 2026: "check to see if the email someone is trying to apply with is already
   * being used, and prevent them from applying"). The page answers as it does to everyone, so the form can't be used to
   * learn who has an account; that inbox is told instead, at most once a day. */
  if (!isTest) {
    const holder = await spillHolder(db, email);
    if (holder) {
      await enqueue(db, {
        kind: "application_account_exists", templateKey: "application_account_exists", recipient: { kind: "person", ref: holder.id },
        dedupeKey: `application_account_exists:${holder.id}:${now.toISOString().slice(0, 10)}`,
        vars: { first_name: first(holder.preferred_name || holder.name), ...(await portalVars(db)) },
      });
      await audit(db, { actorKind: "system", action: "applications.account_exists", targetType: "person", targetId: holder.id });
      return { duplicate: true };
    }
  }

  const existing = (await db.query(`SELECT * FROM applicants WHERE program_year = $1 AND lower(email) = $2 FOR UPDATE`, [year, email])).rows[0];
  if (existing && existing.status !== "withdrawn") {
    // Applied already this year: the private link goes again to the address on file (and the page
    // says exactly what it says to a new applicant). Nothing about the application changes.
    if (!existing.is_test || isTest) await sendFreshLink(db, existing, "applied_again");
    return { duplicate: true };
  }

  const status = state.review === "auto" ? "invited" : "applied";
  const fields = [String(val("name") || "").slice(0, 120), String(val("pronouns") || "").slice(0, 40), String(val("phone") || "").slice(0, 30),
    status, session ? session.id : null, session ? JSON.stringify(session) : null];
  let a;
  if (existing) {
    a = (await db.query(
      `UPDATE applicants SET name = $2, pronouns = $3, phone = $4, status = $5, training_event_id = $6, training_event = $7, attendance = 'rsvp',
              attended_at = NULL, decided_by = NULL, decided_at = CASE WHEN $5 = 'invited' THEN NOW() ELSE NULL END, decision_note = '', updated_at = NOW()
        WHERE id = $1 RETURNING *`, [existing.id, ...fields])).rows[0];
  } else {
    a = (await db.query(
      `INSERT INTO applicants (ref, program_year, email, name, pronouns, phone, status, training_event_id, training_event, decided_at, is_test, display_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $7 = 'invited' THEN NOW() ELSE NULL END, $10, $11) RETURNING *`,
      [`AP-${randomCode(8)}`, year, email, ...fields, !!isTest, await newApplicantDisplayId(db)])).rows[0];
  }
  // Someone who already has a Connect account in SPILL is linked at once (never a test application).
  if (!isTest) {
    const p = await personByEmail(db, email);
    if (p && p.account_kind === "intranet") a = (await db.query(`UPDATE applicants SET person_id = $2 WHERE id = $1 RETURNING *`, [a.id, p.id])).rows[0];
  }
  const ref = `F-${randomCode(10)}`;
  const resp = await db.query(
    `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
     VALUES ($1,'application',$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [ref, version, year, a.id, a.person_id, email, JSON.stringify(answers), !!isTest, now]);
  await event(db, a.id, existing ? "reapplied" : "applied", null, { session: session ? session.id : null, review: state.review, response: ref });
  await recordEvidence(db, applicantOwner(a), [{ sourceEventId: `form:${ref}`, kind: "application", email, occurredAt: now.toISOString(), detail: { form: "application", response: ref } }]);
  if (!session) {
    // No session was open to choose: the application stands without one, the email says so, and the
    // invitation to choose follows when a session opens (inviteUnregisteredApplicants, below).
    await mailApplicant(db, a, "application_no_session", { dedupeKey: `application_no_session:${a.id}:${a.updated_at.toISOString()}` });
  } else if (status === "invited") {
    await mailApplicant(db, a, "application_invited", { dedupeKey: `application_invited:${a.id}:${a.updated_at.toISOString()}` });
    await queueTrainingReminder(db, a, now);
  } else {
    await mailApplicant(db, a, "application_received", { dedupeKey: `application_received:${a.id}:${a.updated_at.toISOString()}` });
  }
  if (!isTest) {
    await syncTouch(db, "applicant_report", a.id);
    await syncTouch(db, "form_application", resp.rows[0].id);
  }
  return { duplicate: false, applicantId: a.id, ref: a.ref, status };
}

/* ---------- the applicant's own page ---------- */

async function locked(db, a, id) {
  const r = (await db.query(`SELECT * FROM applicants WHERE id = $1 FOR UPDATE`, [id || a.id])).rows[0];
  if (!r) throw new SpillError("applicant.session_expired", "application not found", { status: 401 });
  return r;
}

export async function joinView(db, applicant) {
  const a = (await db.query(`SELECT * FROM applicants WHERE id = $1`, [applicant.id])).rows[0];
  const owner = applicantOwner(a);
  let requirements;
  let stage = null;
  if (a.person_id && !a.is_test) {
    const st = await stageFor(db, a.person_id);
    stage = st.stage;
    requirements = st.readiness.requirements;
  } else {
    requirements = await requirementsFor(db, owner, { newcomer: true });
  }
  const forms = (await formsChecklist(db, requirements)).map((f) => ({
    ...f, locked: a.status !== "invited" || (f.opens === "training" && a.attendance !== "attended" && !(requirements.training && requirements.training.done)),
  }));
  const canChange = ["applied", "invited"].includes(a.status) && ["rsvp", "no_show"].includes(a.attendance);
  return {
    applicant: { ref: a.ref, name: a.name, firstName: first(a.name), email: a.email, status: a.status, attendance: a.attendance,
      appliedAt: a.created_at, session: a.training_event || null, sessionId: a.training_event_id, connected: !!a.person_id, stage,
      connect: a.connect_status, signedIn: a.person_id ? await signedInToSpill(db, a.person_id) : false },
    trainingDone: !!(requirements.training && requirements.training.done) || a.attendance === "attended",
    sessions: canChange ? (await openSessions(db)).map((e) => ({ ...e, chosen: e.id === a.training_event_id })) : [],
    canChangeSession: canChange,
    forms,
    formsDone: forms.filter((f) => f.required).every((f) => f.done),
    intranetOrigin: cfg().intranet.origin,
  };
}

export async function changeSession(db, applicant, eventId, { actorId = null, notify = true, now = new Date() } = {}) {
  const a = await locked(db, applicant);
  if (!["applied", "invited"].includes(a.status) || !["rsvp", "no_show"].includes(a.attendance)) throw new SpillError("applicant.session_locked", "the session can no longer be changed");
  const e = (await openSessions(db, now)).find((x) => x.id === String(eventId || ""));
  if (!e) throw new SpillError("form.session", "that session isn’t open");
  // A missed session has started, so it is never offered again: whatever someone who missed one picks is new.
  if (e.id === a.training_event_id) return { unchanged: true };
  const next = (await db.query(`UPDATE applicants SET training_event_id = $2, training_event = $3, attendance = 'rsvp', updated_at = NOW() WHERE id = $1 RETURNING *`,
    [a.id, e.id, JSON.stringify(e)])).rows[0];
  await event(db, a.id, a.attendance === "no_show" ? "session_rebooked" : "session_changed", actorId, { from: a.training_event_id, to: e.id, by: actorId ? "staff" : "applicant" });
  if (a.attendance === "no_show") await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = 'training_missed'`, [String(a.id)], "chose another session");
  if (next.status === "invited") {
    if (notify) await mailApplicant(db, next, "training_changed", { dedupeKey: `training_changed:${a.id}:${e.id}:${randomCode(6)}`, createdBy: actorId });
    await queueTrainingReminder(db, next, now);
  }
  await touch(db, next);
  return { session: e };
}

export async function withdraw(db, applicant, { actorId = null } = {}) {
  const a = await locked(db, applicant);
  if (a.status === "withdrawn") return {};
  await db.query(`UPDATE applicants SET status = 'withdrawn', updated_at = NOW() WHERE id = $1`, [a.id]);
  // Both kinds (WF-33): a session already exchanged from a link ends with the withdrawal too,
  // as the address-correction path already does — links alone left the open page working.
  await revokeAccess(db, a.id);
  await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1`, [String(a.id)], "application withdrawn");
  await event(db, a.id, "withdrawn", actorId, { by: actorId ? "staff" : "applicant" });
  await touch(db, a);
  return {};
}

/* ---------- Membership ---------- */

export async function decide(db, actor, id, { decision, notify = true }) {
  const a = await locked(db, null, id);
  if (!["invite", "decline"].includes(decision)) throw new SpillError("request.invalid", "invite or decline");
  if (a.status === "withdrawn") throw new SpillError("applicant.withdrawn", "this application was withdrawn");
  const status = decision === "invite" ? "invited" : "declined";
  if (a.status === status) return { status };
  let next = (await db.query(
    `UPDATE applicants SET status = $2, decided_by = $3, decided_at = NOW(), decision_note = '', updated_at = NOW() WHERE id = $1 RETURNING *`,
    [a.id, status, actor.personId])).rows[0];
  await event(db, a.id, decision === "invite" ? "invited" : "declined", actor.personId, { notify: !!notify });
  let trained = false;
  if (status === "invited" && (trained = await trainingOnRecord(db, next))) {
    // Training is already on record (a roster upload, the workbook's check-in, or attendance marked here; the owner,
    // 11 October 2026: they "shouldn't then also get another email to attend training"). No invitation to training
    // and no training reminder: they're marked as having come, and their forms open if any are still to do.
    next = (await db.query(`UPDATE applicants SET attendance = 'attended', attended_at = COALESCE(attended_at, NOW()), updated_at = NOW() WHERE id = $1 RETURNING *`, [a.id])).rows[0];
    await event(db, a.id, "training_on_record", actor.personId, {});
    if (notify && !(await formsAllDone(db, next))) {
      await mailApplicant(db, next, "forms_open", { dedupeKey: `forms_open:${a.id}:${next.decided_at.toISOString()}`, createdBy: actor.personId });
      await queueNudges(db, next, "forms_reminder", { from: new Date() });
    }
  } else if (status === "invited") {
    if (notify) {
      if (next.training_event_id) {
        await mailApplicant(db, next, "application_invited", { dedupeKey: `application_invited:${a.id}:${next.decided_at.toISOString()}`, createdBy: actor.personId });
      } else if ((await openSessions(db)).length) {
        // Invited while sessions are open, but they haven't chosen one: the invitation to choose,
        // keyed as the scheduled sweep keys it, so the sweep doesn't send it a second time.
        await inviteToChoose(db, next, { createdBy: actor.personId });
      } else {
        await mailApplicant(db, next, "application_no_session", { dedupeKey: `application_no_session:${a.id}:${next.decided_at.toISOString()}`, createdBy: actor.personId });
      }
    }
    await queueTrainingReminder(db, next);
  } else {
    await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1 AND kind IN ('training_reminder','forms_reminder','forms_open','training_missed','training_available','connect_reminder','connect_setup','connect_existing')`, [String(a.id)], "application declined");
    if (notify) await mailApplicant(db, next, "application_declined", { link: false, dedupeKey: `application_declined:${a.id}:${next.decided_at.toISOString()}`, createdBy: actor.personId });
  }
  await audit(db, { actorId: actor.personId, action: `applicant.${decision}`, targetType: "applicant", targetId: a.ref, details: { notify: !!notify, trained } });
  await touch(db, next);
  if (trained) await maybeRequestConnect(db, a.id);
  return { status, trainingOnRecord: trained };
}

/* Whether this applicant's training is already on record this program year: attendance marked here, or
 * evidence from the workbook's check-in, a roster upload or an override. */
export async function trainingOnRecord(db, a) {
  if (a.attendance === "attended") return true;
  const rd = a.person_id && !a.is_test ? (await readinessFor(db, a.person_id)).requirements : await requirementsFor(db, applicantOwner(a));
  return !!(rd.training && rd.training.done);
}

/* Attendance at the chosen session. Attending is the training requirement's evidence; undoing it
 * records that too (the newest event counts), so the history stays whole. `via: "workbook"` is the workbook's Training
 * Check-In (workbookTraining below): its own event is the evidence already (`evidence: false`), `at` is when it was
 * ticked, and `mail: false` leaves out the forms email for someone whose forms are all in. */
export async function setAttendance(db, actor, ids, value, { now = new Date(), auto = null, via = null, at = now, evidence = true, mail = true } = {}) {
  if (!["attended", "no_show", "rsvp"].includes(value)) throw new SpillError("request.invalid", "attended, no_show or rsvp");
  const actorId = actor ? actor.personId : null;
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).map(String))].slice(0, 200);
  // The rows are locked and read in one trip, and the attendance write is one trip for
  // everyone it changes (second speed audit, 2 December 2026, finding 5); the per-person
  // steps below — evidence, mail, nudges, the event, the touch — keep their per-person
  // order and meaning exactly, and the two nudge settings are read once for the call.
  const before = new Map(list.length ? (await db.query(`SELECT * FROM applicants WHERE id = ANY($1::uuid[]) FOR UPDATE`, [list])).rows.map((a) => [String(a.id), a]) : []);
  const changedRows = list.map((id) => before.get(id.toLowerCase())).filter((a) => a && a.status === "invited" && a.attendance !== value);
  const after = new Map();
  if (changedRows.length) {
    const rows = (await db.query(`UPDATE applicants SET attendance = $2, attended_at = CASE WHEN $2 = 'attended' THEN $3::timestamptz ELSE NULL END, updated_at = NOW()
                                   WHERE id = ANY($1::uuid[]) RETURNING *`, [changedRows.map((a) => a.id), value, at])).rows;
    for (const r of rows) after.set(String(r.id), r);
  }
  let nudge = null;
  const nudgeSettings = async () => nudge || (nudge = {
    days: Number(await getSetting(db, "applications.nudge_days", 7)),
    max: Number(await getSetting(db, "applications.nudge_max", 3)),
  });
  let changed = 0;
  for (const a of changedRows) {
    const next = after.get(String(a.id));
    const was = a.attendance === "attended", is = value === "attended";
    if (was !== is && evidence) {
      await recordEvidence(db, applicantOwner(next), [{ sourceEventId: `attendance:${a.id}:${now.getTime()}`, kind: "training_attendance", value: is,
        email: a.email, occurredAt: now.toISOString(), detail: { session: sessionText(a.training_event), applicant: a.ref } }]);
    }
    if (is && mail) {
      // The attendance event's own timestamp is in the key (WF-37): undoing attendance
      // suppresses the first send, and a fixed key would make the redo enqueue nothing.
      await mailApplicant(db, next, "forms_open", { dedupeKey: `forms_open:${a.id}:${at.toISOString()}` });
      await queueNudges(db, next, "forms_reminder", { from: now, nudge: await nudgeSettings() });
    } else if (was && !is) {
      await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1 AND kind IN ('forms_reminder','forms_open')`, [String(a.id)], "attendance changed");
    }
    if (value === "no_show") {
      // "We missed you": choose another session on /join/. Then a few reminders while they haven't.
      await queueNudges(db, next, "training_missed", { from: now, now: true, data: { sessionId: a.training_event_id }, nudge: await nudgeSettings() });
    } else if (a.attendance === "no_show") {
      await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = 'training_missed'`, [String(a.id)], "attendance changed");
    }
    // Marked by SPILL itself: the session it was for is kept, so it is never marked again for that session.
    await event(db, a.id, auto ? `attendance_${value}_auto` : via ? `attendance_${value}_${via}` : `attendance_${value}`, actorId,
      auto ? { session: a.training_event_id, days: auto.days } : {});
    await touch(db, next);
    if (is) await maybeRequestConnect(db, a.id);
    changed++;
  }
  if (changed || !(auto || via)) {
    await audit(db, { actorId, ...(actorId ? {} : { actorKind: "system" }), action: auto ? "applicant.attendance_auto" : via ? `applicant.attendance_${via}` : "applicant.attendance",
      details: { value, count: changed } });
  }
  return { changed };
}

/* ---------- the workbook's Training Check-In ----------
 * Investigated 23 October 2026 (the owner: "pouliot2@wisc.edu was recognized but no account was made"): a tick in the
 * Membership workbook's Training Check-In reached SPILL only as training evidence. It never marked the application as
 * having come, so no forms email went and Connect was never asked for an account, as check-in here does. Now each new
 * check-in moves on this program year's invited application under that address (or under the Connect account the
 * address belongs to), exactly as Came does here; taking the tick back undoes only what the workbook did. A check-in
 * with no application at all stays as evidence (whoever applies with that address has training on record) and is
 * flagged in Training on Record, where Membership can link it to the application it belongs to (linkCheckIn). */
async function applicationsFor(db, email, at) {
  const p = await personByEmail(db, email);
  const addrs = [...new Set([email, ...(p ? [p.email, ...(p.aliases || [])] : [])].map((x) => String(x || "").toLowerCase()).filter(Boolean))];
  return (await db.query(
    `SELECT a.* FROM applicants a
      WHERE NOT a.is_test AND a.status = 'invited'
        AND a.program_year = (SELECT y.label FROM program_years y WHERE y.starts_at <= $3 ORDER BY y.starts_at DESC LIMIT 1)
        AND (lower(a.email) = ANY($1) OR ($2::uuid IS NOT NULL AND a.person_id = $2))
      ORDER BY a.created_at`, [addrs, p ? p.id : null, at])).rows;
}

/* Whether the workbook marked this application as having come and nothing here has changed it since. */
async function workbookMarked(db, applicantId) {
  const e = (await db.query(
    `SELECT kind FROM applicant_events WHERE applicant_id = $1 AND kind LIKE 'attendance\\_%' ORDER BY at DESC LIMIT 1`, [applicantId])).rows[0];
  return !!e && e.kind === "attendance_attended_workbook";
}

/* `events` and `results` are readiness.events' (ingestEvents keeps their order). Only events SPILL took in just now. */
export async function workbookTraining(db, events, results) {
  let changed = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i], res = results[i];
    if (!res || !["applied", "held_unlinked"].includes(res.status) || ev.kind !== "training_attendance") continue;
    const email = String(ev.email || "").trim().toLowerCase();
    const at = new Date(ev.occurredAt);
    for (const a of await applicationsFor(db, email, at)) {
      if (ev.value !== false) {
        if (a.attendance === "attended") continue;
        changed += (await setAttendance(db, null, [a.id], "attended", { via: "workbook", at, evidence: false })).changed;
      } else if (a.attendance === "attended" && (!a.attended_at || new Date(a.attended_at) <= at) && (await workbookMarked(db, a.id))) {
        changed += (await setAttendance(db, null, [a.id], "rsvp", { via: "workbook", evidence: false })).changed;
      }
    }
  }
  return { changed };
}

/* Check-ins the workbook sent before it moved applications on: each invited application this program year whose newest
 * training evidence is a workbook tick, unless Membership has set their attendance here since. The forms email goes as it would have then, unless their forms are all in.
 * Run whenever Applicants or Training Check-In opens. */
export async function workbookBackfill(db) {
  const rows = (await db.query(
    `SELECT a.id, ev.occurred_at FROM applicants a
       JOIN program_years y ON y.label = a.program_year AND y.is_current
       JOIN LATERAL (SELECT r.value, r.source, r.occurred_at FROM readiness_events r
                      WHERE r.kind = 'training_attendance' AND r.source_event_id NOT LIKE 'spill:test:%' AND r.occurred_at >= y.starts_at
                        AND (lower(r.email) = lower(a.email) OR (a.person_id IS NOT NULL AND r.person_id = a.person_id))
                      ORDER BY r.occurred_at DESC, r.id DESC LIMIT 1) ev ON ev.source = 'workbook' AND ev.value
      WHERE a.status = 'invited' AND NOT a.is_test AND a.attendance <> 'attended'
        AND NOT EXISTS (SELECT 1 FROM applicant_events e WHERE e.applicant_id = a.id AND e.kind LIKE 'attendance\\_%' AND e.at >= ev.occurred_at)`)).rows;
  let changed = 0;
  for (const r of rows) {
    const mail = !(await joinView(db, { id: r.id })).formsDone;
    changed += (await setAttendance(db, null, [r.id], "attended", { via: "workbook", at: new Date(r.occurred_at), evidence: false, mail })).changed;
  }
  return { changed };
}

/* A workbook check-in that matched no application and no Connect account (Training on Record marks it), for linking to
 * the application it belongs to: someone who applied under another address (netid@wisc.edu and first.last@wisc.edu are
 * the same person). Only a tick (a check-in taken back has nothing to link). Its program year's applications, waiting for
 * review or invited. */
async function unmatchedCheckIn(db, eventId, { lock = false } = {}) {
  const r = (await db.query(
    `SELECT r.*, (SELECT y.label FROM program_years y WHERE y.starts_at <= r.occurred_at ORDER BY y.starts_at DESC LIMIT 1) AS year
       FROM readiness_events r WHERE r.id = $1 AND r.kind = 'training_attendance' AND r.source = 'workbook' AND r.value${lock ? " FOR UPDATE" : ""}`, [eventId])).rows[0];
  if (!r) throw new SpillError("not_found", "check-in not found", { status: 404 });
  if (r.person_id || (r.detail && r.detail.linkedTo)) throw new SpillError("applicant.checkin_linked", "this check-in already belongs to someone", { status: 409 });
  return r;
}

export async function checkInCandidates(db, eventId) {
  const r = await unmatchedCheckIn(db, eventId);
  const rows = (await db.query(
    `SELECT id, ref, display_id, name, email, status, attendance FROM applicants
      WHERE NOT is_test AND program_year = $1 AND status IN ('applied','invited') ORDER BY lower(name), created_at`, [r.year])).rows;
  return { checkIn: { id: r.id, at: r.occurred_at, email: r.email, year: r.year || "", session: typeof (r.detail || {}).session === "string" ? r.detail.session.slice(0, 200) : "" },
    applicants: rows.map((a) => ({ id: a.id, ref: a.ref, displayId: a.display_id || "", name: a.name, email: a.email, status: a.status, attendance: a.attendance })) };
}

/* The check-in becomes this application's training evidence, timed as it was ticked. An invited application is marked as
 * having come (as a workbook tick under its own address would); one still waiting for review has training on record when
 * Membership invites it. The check-in's row in Training on Record now shows the application. */
export async function linkCheckIn(db, actor, eventId, applicantId) {
  const r = await unmatchedCheckIn(db, eventId, { lock: true });
  const a = (await db.query(`SELECT * FROM applicants WHERE id = $1 AND NOT is_test FOR UPDATE`, [applicantId])).rows[0];
  if (!a || !["applied", "invited"].includes(a.status)) throw new SpillError("not_found", "application not found", { status: 404 });
  if (a.program_year !== r.year) throw new SpillError("applicant.checkin_year", "that application is for another program year", { status: 409 });
  const detail = r.detail || {};
  await recordEvidence(db, applicantOwner(a), [{ sourceEventId: `checkin:${r.id}`, kind: "training_attendance", value: r.value, email: a.email,
    occurredAt: new Date(r.occurred_at).toISOString(), detail: { session: typeof detail.session === "string" ? detail.session.slice(0, 200) : "", applicant: a.ref, checkin: r.id } }]);
  await db.query(`UPDATE readiness_events SET detail = detail || jsonb_build_object('linkedTo', $2::text) WHERE id = $1`, [r.id, a.id]);
  await event(db, a.id, "checkin_linked", actor.personId, { checkin: r.id, at: r.occurred_at });
  let attended = false;
  if (r.value && a.status === "invited" && a.attendance !== "attended") {
    attended = (await setAttendance(db, actor, [a.id], "attended", { via: "workbook", at: new Date(r.occurred_at), evidence: false })).changed > 0;
  } else {
    await touch(db, a);
    await maybeRequestConnect(db, a.id);
  }
  await audit(db, { actorId: actor.personId, action: "applicant.checkin_link", details: { applicant: a.ref, attended } });
  return { linked: true, attended, applicantId: a.id };
}

/* ---------- missed training, marked by SPILL ----------
 * The owner, 11 October 2026: "once 5 days has passed from a training, the system should automatically mark them as
 * having missed the training if they weren't check in, be sure to provide an override for this." Anyone invited to a
 * session that ended `applications.missed_after_days` ago (0: never) and still not checked in is marked as having
 * missed it, exactly as Membership's "Didn't come" does, the "We missed you" email and its reminders included. Not
 * anyone whose training or any onboarding form is already on record (they were there; the check-in was missed).
 * The override: the setting (0 switches it off), and Came or Reset on their page. Whatever Membership sets after
 * that stands: SPILL marks each person at most once for each session. Run by the worker and whenever Applicants or
 * Training Check-In opens (the scheduler may be off). */
export async function markMissedTraining(db, { now = new Date() } = {}) {
  const days = Number(await getSetting(db, "applications.missed_after_days", 5));
  if (!(days > 0)) return { skipped: "off" };
  const testing = await testingOn(db);
  const rows = (await db.query(
    `SELECT a.* FROM applicants a
      WHERE a.status = 'invited' AND a.attendance = 'rsvp' AND a.training_event_id IS NOT NULL AND ($1 OR NOT a.is_test)
        AND NOT EXISTS (SELECT 1 FROM applicant_events e WHERE e.applicant_id = a.id AND e.kind = 'attendance_no_show_auto' AND e.details->>'session' = a.training_event_id)
        AND NOT EXISTS (SELECT 1 FROM form_responses r WHERE r.applicant_id = a.id AND r.form_key <> 'application')`, [testing])).rows;
  const due = [];
  for (const a of rows) {
    const end = sessionEnd(a.training_event);
    if (!end || end.getTime() + days * 86400000 > now.getTime()) continue;
    const rd = a.person_id && !a.is_test ? (await readinessFor(db, a.person_id)).requirements : await requirementsFor(db, applicantOwner(a));
    if (Object.values(rd).some((x) => x && x.done)) continue;
    due.push(a.id);
  }
  if (!due.length) return { marked: 0 };
  const r = await setAttendance(db, null, due, "no_show", { now, auto: { days } });
  return { marked: r.changed };
}

/* A reminder sent by hand (reminders.mjs): the same email the scheduled one is, sent now. */
export async function remindApplicant(db, a, kind, { dedupeKey, createdBy = null } = {}) {
  const data = ["training_reminder", "training_missed"].includes(kind) ? { sessionId: a.training_event_id } : {};
  const r = await mailApplicant(db, a, kind, { dedupeKey, createdBy, data });
  if (r && r.created) await event(db, a.id, "reminder_sent", createdBy, { kind });
  return r;
}

export async function resendLink(db, actor, id) {
  const a = await locked(db, null, id);
  if (a.status === "withdrawn") throw new SpillError("applicant.withdrawn", "this application was withdrawn");
  await mailApplicant(db, a, "applicant_link", { dedupeKey: `applicant_link:${a.id}:${randomCode(8)}`, createdBy: actor.personId });
  await event(db, a.id, "link_sent", actor.personId, { why: "staff" });
  return {};
}

/* ---------- corrections and overrides ----------
 * The owner, 11 October 2026: "I also need the ability to be able to manually edit or override anything, in case
 * somebody spelled their name wrong on their own application". Membership can correct an applicant's details and
 * override their status, attendance, session (any session SPILL knows, past ones too) and each onboarding
 * requirement. Each change is kept with who made it and when. It emails no one: mail already
 * waiting stands down by itself when it no longer fits (the pre-send checks below), and a decline or withdrawal
 * stands it down at once, as those actions do. A corrected name is corrected in their application's answers too
 * (what they first sent is kept). Their Connect name and address belong to Connect and are changed there. */
const OVERRIDE_STATUS = ["applied", "invited", "declined", "withdrawn"];
const OVERRIDE_REQS = REQUIREMENT_KINDS.filter((r) => r !== "practice");
const oneLine = (v) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();

export async function editApplicant(db, actor, id, changes = {}, { now = new Date() } = {}) {
  const c = changes && typeof changes === "object" ? changes : {};
  const a = await locked(db, null, id);
  const set = {};
  const errors = [];
  const bad = (field, code) => errors.push({ question: field, code });
  if (c.name !== undefined) { const v = oneLine(c.name); if (!v) bad("name", "form.required"); else if (v.length > 120) bad("name", "form.too_long"); else if (v !== a.name) set.name = v; }
  if (c.pronouns !== undefined) { const v = oneLine(c.pronouns); if (v.length > 40) bad("pronouns", "form.too_long"); else if (v !== a.pronouns) set.pronouns = v; }
  if (c.phone !== undefined) { const v = oneLine(c.phone); if (v && !/^[0-9+().\-\s]{7,30}$/.test(v)) bad("phone", "form.phone"); else if (v !== a.phone) set.phone = v; }
  if (c.email !== undefined) {
    const v = oneLine(c.email).toLowerCase();
    if (v !== a.email) {
      if (a.person_id) throw new SpillError("applicant.email_linked", "their address belongs to their Connect account");
      if (!EMAIL_RE.test(v)) bad("email", "email.invalid");
      else if ((await db.query(`SELECT 1 FROM applicants WHERE program_year = $1 AND lower(email) = $2 AND id <> $3 AND is_test = $4`, [a.program_year, v, a.id, a.is_test])).rows.length) {
        throw new SpillError("applicant.email_taken", "another application this year has that address");
      } else { set.email = v; set.email_confirmed_at = null; }
    }
  }
  if (errors.length) throw new SpillError("form.invalid", "some answers need attention", { extra: { errors } });
  if (c.status !== undefined && c.status !== a.status) {
    if (!OVERRIDE_STATUS.includes(c.status)) throw new SpillError("request.invalid", "status");
    set.status = c.status;
    if (c.status === "invited" || c.status === "declined") { set.decided_by = actor.personId; set.decided_at = now; }
  }
  if (c.attendance !== undefined && c.attendance !== a.attendance) {
    if (!["rsvp", "attended", "no_show"].includes(c.attendance)) throw new SpillError("request.invalid", "attendance");
    set.attendance = c.attendance;
    set.attended_at = c.attendance === "attended" ? now : null;
  }
  if (c.sessionId !== undefined && String(c.sessionId || "") !== String(a.training_event_id || "")) {
    if (!c.sessionId) { set.training_event_id = null; set.training_event = null; }
    else {
      const e = (await knownSessions(db)).find((x) => x.id === String(c.sessionId));
      if (!e) throw new SpillError("form.session", "SPILL doesn't know that session");
      set.training_event_id = e.id;
      set.training_event = JSON.stringify(e);
    }
  }
  const reqs = c.requirements && typeof c.requirements === "object" ? c.requirements : {};
  for (const k of Object.keys(reqs)) if (!OVERRIDE_REQS.includes(k) || typeof reqs[k] !== "boolean") throw new SpillError("request.invalid", "requirement");

  const fields = Object.keys(set).filter((k) => !["decided_by", "decided_at", "attended_at", "training_event", "email_confirmed_at"].includes(k));
  let next = a;
  if (Object.keys(set).length) {
    const cols = Object.keys(set);
    next = (await db.query(`UPDATE applicants SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(", ")}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [a.id, ...cols.map((k) => set[k])])).rows[0];
  }
  if (set.email) await revokeAccess(db, a.id);
  if (set.status === "withdrawn") await revokeAccess(db, a.id);
  const owner = applicantOwner(next);
  const stamp = now.getTime();
  // Attendance is training evidence, as when it's marked at check-in (setAttendance).
  if (set.attendance !== undefined && (a.attendance === "attended") !== (set.attendance === "attended")) {
    await recordEvidence(db, owner, [{ sourceEventId: `override:${a.id}:training:${stamp}`, kind: "training_attendance", value: set.attendance === "attended",
      email: next.email, occurredAt: now.toISOString(), detail: { session: sessionText(next.training_event), applicant: a.ref, override: true } }]);
  }
  for (const [k, v] of Object.entries(reqs)) {
    if (k === "training" && set.attendance !== undefined) continue;
    await recordEvidence(db, owner, [{ sourceEventId: `override:${a.id}:${k}:${stamp}`, kind: KIND_FOR_REQ[k], value: v,
      email: next.email, occurredAt: now.toISOString(), detail: { applicant: a.ref, override: true } }]);
    fields.push(`requirement.${k}`);
  }
  if (!fields.length) return { changed: [] };
  if (set.status === "declined" || set.status === "withdrawn") {
    await suppressWhere(db, `recipient_kind = 'applicant' AND recipient_ref = $1`, [String(a.id)], `application ${set.status} by Membership`);
  }
  if (set.status === "invited") {
    // The invitation pipeline, minus the invitation email (WF-36): an override into invited
    // used to skip it entirely, leaving the applicant in the Invited fold with no training
    // reminder queued and no training-on-record handling. decide()'s two branches run here too.
    if (await trainingOnRecord(db, next)) {
      if (next.attendance !== "attended") {
        next = (await db.query(`UPDATE applicants SET attendance = 'attended', attended_at = COALESCE(attended_at, NOW()), updated_at = NOW() WHERE id = $1 RETURNING *`, [a.id])).rows[0];
      }
      await event(db, a.id, "training_on_record", actor.personId, {});
      if (!(await formsAllDone(db, next))) {
        await mailApplicant(db, next, "forms_open", { dedupeKey: `forms_open:${a.id}:${now.toISOString()}`, createdBy: actor.personId });
        await queueNudges(db, next, "forms_reminder", { from: now });
      }
    } else {
      await queueTrainingReminder(db, next);
    }
  }
  // Their application's answers say the same as the corrected name (what they first sent is kept).
  if (set.name || set.pronouns !== undefined || set.phone !== undefined) {
    const resp = (await db.query(`SELECT id, answers FROM form_responses WHERE applicant_id = $1 AND form_key = 'application' ORDER BY submitted_at DESC LIMIT 1`, [a.id])).rows[0];
    if (resp) {
      const def = effectiveForm("application", (await formsContent(db)).data);
      const answers = { ...resp.answers };
      for (const bind of ["name", "pronouns", "phone"]) {
        const q = questionByBind(def, bind);
        if (q && set[bind] !== undefined) { if (set[bind]) answers[q.id] = set[bind]; else delete answers[q.id]; }
      }
      await db.query(`UPDATE form_responses SET original_answers = COALESCE(original_answers, answers), answers = $2, edited_at = NOW(), edited_by = $3 WHERE id = $1`,
        [resp.id, JSON.stringify(answers), actor.personId]);
      if (!next.is_test) await syncTouch(db, "form_application", resp.id);
    }
  }
  await event(db, a.id, "edited", actor.personId, { fields });
  await audit(db, { actorId: actor.personId, action: "applicant.edit", targetType: "applicant", targetId: a.ref, details: { fields } });
  await touch(db, next);
  if (next.status === "invited") await maybeRequestConnect(db, a.id);
  return { changed: fields };
}

/* ---------- Training Check-In: every session, and every training ever recorded ----------
 * The owner, 11 October 2026: "make changes where I can see all of the historical training information, in training
 * check in". Every session SPILL knows (upcoming first, then past ones), with who signed up for each in any program
 * year, and the training record itself: each attendance SPILL holds, from check-in here, the workbook's Training
 * Check-In, a roster upload or an override, newest first. */
const programDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export async function trainingView(db, { includeTest = false, session = "", now = new Date() } = {}) {
  await backfillImportedSessions(db);
  await workbookBackfill(db);
  await markMissedTraining(db, { now });
  const rows = await progressRows(db, { includeTest, allYears: true });
  const today = programDay(now);
  const ended = (e) => !e || (e.endUtc ? new Date(e.endUtc) <= now : (e.endDate || e.date || "") < today);
  const byId = new Map((await knownSessions(db)).map((e) => [e.id, { id: e.id, session: e, rsvp: 0, attended: 0, no_show: 0, review: 0 }]));
  for (const r of rows) {
    if (!r.training_event_id || ["withdrawn", "declined"].includes(r.status)) continue;
    if (!byId.has(r.training_event_id)) byId.set(r.training_event_id, { id: r.training_event_id, session: r.training_event, rsvp: 0, attended: 0, no_show: 0, review: 0 });
    const s = byId.get(r.training_event_id);
    if (r.status === "applied") s.review++;
    else if (r.attended) s.attended++;
    else s[r.attendance]++;
  }
  const key = (s) => `${(s.session && s.session.date) || ""} ${(s.session && s.session.start) || ""}`;
  const all = [...byId.values()].map((s) => ({ ...s, past: ended(s.session) }));
  const upcoming = all.filter((s) => !s.past).sort((x, y) => key(x).localeCompare(key(y)));
  const past = all.filter((s) => s.past).sort((x, y) => key(y).localeCompare(key(x)));
  /* "all" is the check-in page's All Sessions choice (the owner, 21 November 2026): every session's sign-ups at
   * once, each row carrying its sessionId so the page can group them; the per-session flow is unchanged. */
  const wantAll = session === "all";
  const chosen = wantAll ? null : all.find((s) => s.id === session) || upcoming[0] || past[0] || null;
  const listed = (r) => ["invited", "applied"].includes(r.status);
  const people = wantAll ? rows.filter((r) => r.training_event_id && listed(r)).map(publicRow)
    : chosen ? rows.filter((r) => r.training_event_id === chosen.id && listed(r)).map(publicRow) : [];
  return { sessions: [...upcoming, ...past], chosen: wantAll ? "all" : chosen ? chosen.id : null, people, members: await checkinMembers(db, { includeTest }),
    history: await trainingHistory(db, { includeTest }) };
}

/* ---------- Training Check-In for Membership's own people ----------
 * A trainee with no application this year (roster-added, returning, or sent by Connect) is not on any
 * session's sign-up list above, because there is no application to hold the booking — yet activation
 * blocks on their training attendance all the same (the WF-2 finding, 18 November 2026). Membership's own
 * people are the ones Membership › Onboarding lists (membership.mjs › pipeline's universe, mirrored here),
 * less anyone already active this year and anyone with an application of their own, who is checked in by
 * their session above. They hold no booking, so they stand under whichever session is chosen: the person
 * Membership is looking at came to that one. Their attendance state is their training evidence itself
 * (readiness.mjs), the newest of this program year counting: attended when it says so, a no-show when
 * check-in here marked it, otherwise still to come. */
export async function checkinMembers(db, { includeTest = false } = {}) {
  const year = (await currentYear(db)).label;
  const people = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.email, p.account_kind FROM people p LEFT JOIN supporters s ON s.person_id = p.id
      WHERE NOT p.removed_from_spill AND p.account_kind IS DISTINCT FROM 'test' AND p.account_kind IS DISTINCT FROM 'master'
        AND ($1 OR p.account_kind IS DISTINCT FROM 'fixture')
        AND (s.person_id IS NOT NULL OR EXISTS (SELECT 1 FROM readiness_events e WHERE e.person_id = p.id)
             OR EXISTS (SELECT 1 FROM practice_attempts a WHERE a.person_id = p.id)
             OR EXISTS (SELECT 1 FROM supporter_years y WHERE y.person_id = p.id)
             OR ${holdsAnyRoleSql("p.intranet_roles")})
        AND NOT EXISTS (SELECT 1 FROM applicants a WHERE (a.person_id = p.id OR lower(a.email) = lower(p.email)) AND a.program_year = $2 AND NOT a.is_test AND a.status <> 'withdrawn')
      ORDER BY p.name`, [!!includeTest, year])).rows;
  if (!people.length) return [];
  const stages = await stagesFor(db, people.map((p) => p.id));
  const start = (await db.query(`SELECT starts_at FROM program_years WHERE is_current`)).rows[0]?.starts_at || new Date(0);
  const latest = new Map((await db.query(
    `SELECT DISTINCT ON (person_id) person_id, value, detail FROM readiness_events
      WHERE person_id = ANY($1) AND kind = 'training_attendance' AND occurred_at >= $2 AND ($3 OR source_event_id NOT LIKE 'spill:test:%')
      ORDER BY person_id, occurred_at DESC, id DESC`, [people.map((p) => p.id), start, !!includeTest])).rows
    .map((e) => [e.person_id, e]));
  const out = [];
  for (const p of people) {
    const st = stages.get(p.id);
    if (!st || st.stage === "active") continue;
    const e = latest.get(p.id);
    const attendance = e && e.value ? "attended" : e && e.detail && e.detail.memberCheckin === "missed" ? "no_show" : "rsvp";
    out.push({ id: p.id, personId: p.id, member: true, name: p.preferred_name || p.name, email: p.email,
      attendance, stage: st.stage, isTest: p.account_kind === "fixture" });
  }
  return out;
}

/* Marking one of Membership's own people at check-in: the person-keyed twin of setAttendance. There is no
 * application to update and no email to send (their forms wait in their own portal, not behind an email);
 * the attendance itself is the record, written the way an override writes it (forms.mjs › recordEvidence
 * under the person's own owner), so activation reads it exactly as it reads an applicant's — readinessFor
 * takes the newest training_attendance event of the program year. A no-show and a reset write the event
 * that says so, as setAttendance's undoing does, and the newest event counts. Only the people
 * checkinMembers lists can be marked: someone with an application is checked in by their session, and
 * someone already active is not a trainee. */
export async function setMemberAttendance(db, actor, personIds, value, { sessionId = "", now = new Date() } = {}) {
  if (!["attended", "no_show", "rsvp"].includes(value)) throw new SpillError("request.invalid", "attended, no_show or rsvp");
  const session = sessionId ? (await knownSessions(db)).find((e) => e.id === String(sessionId)) : null;
  if (sessionId && !session) throw new SpillError("form.session", "SPILL doesn't know that session");
  const testing = await testingOn(db);
  const listed = new Map((await checkinMembers(db, { includeTest: testing })).map((m) => [m.personId, m]));
  const list = [...new Set((Array.isArray(personIds) ? personIds : [personIds]).map(String))].slice(0, 200);
  let changed = 0;
  for (const id of list) {
    const row = listed.get(id);
    if (!row || row.attendance === value) continue;
    const owner = await personOwner(db, id);
    await recordEvidence(db, owner, [{ sourceEventId: `attendance:member:${id}:${now.getTime()}`, kind: "training_attendance", value: value === "attended",
      email: owner.email, occurredAt: now.toISOString(),
      detail: { session: session ? sessionText(session) : "", memberCheckin: value === "attended" ? "came" : value === "no_show" ? "missed" : "reset" } }]);
    changed++;
  }
  if (changed) {
    await audit(db, { actorId: actor ? actor.personId : null, ...(actor ? {} : { actorKind: "system" }), action: "member.attendance",
      details: { value, count: changed, session: sessionId || null } });
  }
  return { changed };
}

/* A check-in linked to an application by hand (linkCheckIn) keeps its own row, now under that application; the copy of the
 * evidence made for the application is not shown again. A check-in the workbook sent twice shows once (ingestEvents takes
 * in only one now). One whose address matches no application and no Connect account is marked `unmatched`. */
async function trainingHistory(db, { includeTest = false } = {}) {
  const rows = (await db.query(
    `SELECT r.id, r.occurred_at, r.value, r.source, r.detail, r.email, r.person_id,
            COALESCE(NULLIF(p.preferred_name, ''), NULLIF(p.name, ''), la.name, ap.name, '') AS name, COALESCE(la.id, ap.id) AS applicant_id,
            COALESCE(la.ref, ap.ref) AS ref, COALESCE(la.display_id, ap.display_id) AS display_id,
            la.id IS NOT NULL AS linked,
            (SELECT y.label FROM program_years y WHERE y.starts_at <= r.occurred_at ORDER BY y.starts_at DESC LIMIT 1) AS year
       FROM readiness_events r
       LEFT JOIN people p ON p.id = r.person_id
       LEFT JOIN applicants la ON la.id::text = r.detail->>'linkedTo'
       LEFT JOIN LATERAL (SELECT id, name, ref, display_id FROM applicants x WHERE x.is_test = (r.source_event_id LIKE 'spill:test:%')
                             AND (lower(x.email) = lower(r.email) OR (r.person_id IS NOT NULL AND x.person_id = r.person_id))
                             AND x.program_year = (SELECT y.label FROM program_years y WHERE y.starts_at <= r.occurred_at ORDER BY y.starts_at DESC LIMIT 1)
                           ORDER BY x.created_at DESC LIMIT 1) ap ON TRUE
      WHERE r.kind = 'training_attendance' AND ($1 OR r.source_event_id NOT LIKE 'spill:test:%') AND NOT (r.detail ? 'checkin')
      ORDER BY r.occurred_at DESC, r.id DESC LIMIT 2000`, [!!includeTest])).rows;
  const last = new Map();
  const out = [];
  for (const r of rows) {
    const d = r.detail || {};
    const via = d.override ? "override" : d.grandfathered || d.roster ? "roster" : r.source === "workbook" ? "workbook" : "portal";
    const key = String(r.email).toLowerCase();
    const prev = last.get(key);
    last.set(key, { at: new Date(r.occurred_at).getTime(), attended: !!r.value, via });
    if (prev && via === "workbook" && prev.via === "workbook" && prev.attended === !!r.value && prev.at - new Date(r.occurred_at).getTime() <= 10 * 60000) continue;
    out.push({ id: String(r.id), at: r.occurred_at, attended: !!r.value, name: r.name || "", email: r.email, ref: r.ref || "", displayId: r.display_id || "", year: r.year || "", via,
      session: typeof d.session === "string" ? d.session.slice(0, 200) : "", applicantId: r.applicant_id || null, personId: r.person_id || null,
      linked: !!r.linked, unmatched: !r.applicant_id && !r.person_id });
  }
  return out;
}

/* ---------- where each application is ---------- */

/* Readiness evidence for many applicants at once: email → kind → done. */
async function evidenceByEmail(db, rows) {
  const y = (await db.query(`SELECT starts_at FROM program_years WHERE is_current`)).rows[0];
  const emails = [...new Set(rows.map((r) => r.email.toLowerCase()))];
  if (!emails.length) return {};
  const ev = (await db.query(
    `SELECT DISTINCT ON (lower(email), kind, source_event_id LIKE 'spill:test:%') lower(email) AS email, kind, value, source_event_id LIKE 'spill:test:%' AS test
       FROM readiness_events WHERE lower(email) = ANY($1) AND occurred_at >= $2
      ORDER BY lower(email), kind, source_event_id LIKE 'spill:test:%', occurred_at DESC`, [emails, y ? y.starts_at : new Date(0)])).rows;
  const out = {};
  for (const e of ev) {
    const k = `${e.test ? "t" : "r"}:${e.email}`;
    (out[k] = out[k] || {})[e.kind] = !!e.value;
  }
  return out;
}

/* Exported for work.mjs, which reads the same needed-requirements set to tell a Forms stage
 * held back by an unchecked file from one waiting on the applicant. */
export const FORM_KINDS = ["topic_form", "resource_form", "onboarding_form", "rrr", "agreement"];

export async function progressRows(db, { year = null, includeTest = false, id = null, allYears = false } = {}) {
  const label = year || (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT a.*, (SELECT MAX(submitted_at) FROM form_responses r WHERE r.applicant_id = a.id AND r.form_key <> 'application') AS last_form_at,
            ${APPLICANT_LAST_EVENT} AS last_event_at
       FROM applicants a WHERE ($3::uuid IS NOT NULL AND a.id = $3) OR ($3::uuid IS NULL AND ($4 OR a.program_year = $1) AND ($2 OR NOT a.is_test))
      ORDER BY a.created_at DESC`, [label, !!includeTest, id, !!allYears])).rows;
  const reqs = (await getSetting(db, "membership.new_requirements", {})) || {};
  const needed = FORM_KINDS.filter((k) => reqs[k]);
  const ev = await evidenceByEmail(db, rows);
  // Everyone's stage at once (readiness.mjs › stagesFor reads what stageFor reads, a handful of queries in all),
  // not one stageFor per linked applicant: the Applicants pages were slow with a few hundred of them.
  const stages = await stagesFor(db, [...new Set(rows.filter((a) => a.person_id && !a.is_test).map((a) => a.person_id))]);
  return rows.map((a) => {
    const st = a.person_id && !a.is_test ? stages.get(a.person_id) : null;
    const done = st ? Object.fromEntries(Object.entries(st.readiness.requirements).map(([k, v]) => [k, v.done])) : (() => {
      const e = ev[`${a.is_test ? "t" : "r"}:${a.email.toLowerCase()}`] || {};
      return { ...Object.fromEntries(FORM_KINDS.map((k) => [k, !!e[k]])), training: !!e.training_attendance };
    })();
    const formsDone = needed.filter((k) => done[k]).length;
    const attended = a.attendance === "attended" || !!done.training;
    let stage;
    if (a.status === "withdrawn") stage = "withdrawn";
    else if (a.status === "declined") stage = "declined";
    else if (a.status === "applied") stage = "review";
    else if (st && st.stage === "active") stage = "active";
    else if (!attended) stage = a.attendance === "no_show" ? "no_show" : "invited";
    else if (formsDone < needed.length) stage = "forms";
    else if (!a.person_id) stage = "connect";
    else stage = "practice";
    return { ...a, stage, attended, formsDone, formsNeeded: needed.length, done, practiceStage: st ? st.stage : null, lastActionAt: applicantLastAction(a) };
  });
}

/* Applications onboarding before Connect has made their account (the owner, 17 October 2026: "why is Maya not showing in the
 * onboarding dashboard if she is still missing items"). This year's, with no account yet —
 * everyone still on their way, an application still waiting for its decision included: it used to be kept out until the
 * decision or the first evidence arrived, so the newest applicants were missing from the dashboard altogether. Membership ›
 * Onboarding lists them beside the accounts, each leading to the application's page; their requirements are read from the
 * evidence held under their address. Since the combine (3 December 2026) the declined and withdrawn ride along too:
 * Applicants › All folded them at its bottom, and the merged list does the same rather than lose them. */
export async function onboardingApplicants(db, rows = null) {
  const reqs = (await getSetting(db, "membership.new_requirements", {})) || {};
  return (rows || (await progressRows(db)))
    .filter((a) => !a.person_id && a.stage !== "active")
    // appStage, connect, attendance and session: where the application is, so the list can say whether Connect can make
    // their account yet (N/A until training and the forms are done) and offer the step that moves them on. appliedAt,
    // sessionId and the forms count ride along for the Applied column and the stage/session filters the list took
    // over from Applicants › All (the combine, 3 December 2026).
    .map((a) => ({ applicantId: a.id, name: a.name, email: a.email, stage: a.stage, appStage: a.stage, connect: a.connect_status || "",
      emailConfirmed: !!a.email_confirmed_at,
      attendance: a.attendance, session: a.training_event || null, sessionId: a.training_event_id || null,
      appliedAt: a.created_at, formsDone: a.formsDone, formsNeeded: a.formsNeeded, isTest: !!a.is_test, lastActionAt: a.lastActionAt,
      readiness: { requirements: Object.fromEntries(REQUIREMENT_KINDS.map((k) => [k, { required: !!reqs[k], done: k !== "practice" && !!a.done[k] }])) } }));
}

/* Each application's stage, applied date and booked session by its id, read off progress rows
 * already fetched: member.pipeline attaches them to the accounts, so Onboarding's stage and
 * session filters cover the accounts as well as the applications with no account yet (the
 * combine, 3 December 2026). */
export function applicantProgress(rows) {
  return new Map((rows || []).map((a) => [a.id, { stage: a.stage, appliedAt: a.created_at, sessionId: a.training_event_id || null }]));
}

export function publicRow(r) {
  return {
    id: r.id, ref: r.ref, displayId: r.display_id || "", name: r.name, pronouns: r.pronouns, email: r.email, phone: r.phone, status: r.status, attendance: r.attendance,
    stage: r.stage, session: r.training_event || null, sessionId: r.training_event_id, appliedAt: r.created_at, updatedAt: r.updated_at,
    formsDone: r.formsDone, formsNeeded: r.formsNeeded, connected: !!r.person_id, practiceStage: r.practiceStage, isTest: r.is_test,
    emailConfirmed: !!r.email_confirmed_at, lastFormAt: r.last_form_at || null, connect: r.connect_status, connectError: r.connect_error || "",
    lastActionAt: r.lastActionAt || null,
  };
}

/* The applicant row's words — its column headers and its stage, attendance and
 * Connect-account words — are website text (the copy registry's ops.reports.* keys),
 * resolved from the published content by the caller (reports.mjs for the workbook,
 * actions/applicants.mjs for the CSV) and passed in, so an edited word reaches both. */
export function applicantWords(copy) {
  const h = {};
  for (const s of ["applicantId", "name", "pronouns", "email", "phone", "programYear", "status", "stage",
    "trainingSession", "attendance", "forms", "connectAccount", "appliedAt", "decidedAt", "updatedAt"]) h[s] = copy[`ops.reports.${s}`];
  const stage = {};
  for (const s of ["review", "invited", "no_show", "forms", "connect", "practice", "active", "declined", "withdrawn"]) stage[s] = copy[`ops.reports.stage.${s}`];
  const connect = {};
  for (const s of ["queued", "created", "existing", "inactive", "failed", "test"]) connect[s] = copy[`ops.reports.connect.${s}`];
  const word = {};
  for (const s of ["attended", "noShow", "rsvp", "linked"]) word[s] = copy[`ops.reports.word.${s}`];
  word.formsCount = (done, needed) => fill(copy["ops.reports.word.formsCount"], { done: String(done), needed: String(needed) });
  return { h, stage, connect, word };
}
export function reportRow(r, w) {
  const iso = (d) => (d ? new Date(d).toISOString() : "");
  return {
    [w.h.applicantId]: r.ref, [w.h.name]: r.name, [w.h.pronouns]: r.pronouns, [w.h.email]: r.email, [w.h.phone]: r.phone, [w.h.programYear]: r.program_year,
    [w.h.status]: r.status, [w.h.stage]: w.stage[r.stage] || r.stage, [w.h.trainingSession]: sessionText(r.training_event),
    [w.h.attendance]: r.attendance === "attended" ? w.word.attended : r.attendance === "no_show" ? w.word.noShow : w.word.rsvp,
    [w.h.forms]: w.word.formsCount(r.formsDone, r.formsNeeded), [w.h.connectAccount]: r.person_id ? w.word.linked : w.connect[r.connect_status] || "", [w.h.appliedAt]: iso(r.created_at),
    [w.h.decidedAt]: iso(r.decided_at), [w.h.updatedAt]: iso(r.updated_at),
  };
}

export async function overview(db, { includeTest = false } = {}) {
  await backfillImportedSessions(db);
  await rosterBackfill(db);
  await workbookBackfill(db);
  await markMissedTraining(db);
  let rows = await progressRows(db, { includeTest });
  if ((await autoInvite(db, rows)).invited) rows = await progressRows(db, { includeTest });
  const counts = Object.fromEntries(STAGES.map((s) => [s, 0]));
  for (const r of rows) counts[r.stage]++;
  const bySession = {};
  for (const r of rows) {
    if (!r.training_event_id || ["withdrawn", "declined"].includes(r.status)) continue;
    const s = (bySession[r.training_event_id] = bySession[r.training_event_id] || { id: r.training_event_id, session: r.training_event, rsvp: 0, attended: 0, no_show: 0, review: 0 });
    if (r.status === "applied") s.review++;
    else if (r.attended) s.attended++;
    else s[r.attendance]++;
  }
  const sessions = Object.values(bySession).sort((x, y) => String((x.session && x.session.date) || "").localeCompare(String((y.session && y.session.date) || "")));
  const state = await applicationState(db);
  return { year: (await currentYear(db)).label, counts, total: rows.length, sessions, open: state.open, review: state.review, testing: state.testing,
    newThisWeek: rows.filter((r) => Date.now() - new Date(r.created_at).getTime() < 7 * 86400000).length };
}

export async function detail(db, id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ""))) throw new SpillError("not_found", "application not found", { status: 404 });
  const [r] = await progressRows(db, { id });
  if (!r) throw new SpillError("not_found", "application not found", { status: 404 });
  const events = (await db.query(
    `SELECT e.at, e.kind, e.details, p.name AS actor FROM applicant_events e LEFT JOIN people p ON p.id = e.actor_id WHERE e.applicant_id = $1 ORDER BY e.at`, [id])).rows;
  const responses = (await db.query(
    `SELECT id, response_ref, form_key, forms_version, submitted_at FROM form_responses WHERE applicant_id = $1 OR ($2::uuid IS NOT NULL AND person_id = $2) ORDER BY submitted_at DESC`,
    [id, r.person_id])).rows;
  const decidedBy = r.decided_by ? (await db.query(`SELECT name FROM people WHERE id = $1`, [r.decided_by])).rows[0] : null;
  return { applicant: { ...publicRow(r), decisionNote: r.decision_note, decidedAt: r.decided_at, decidedBy: decidedBy ? decidedBy.name : "", done: r.done },
    events: events.map((e) => ({ at: e.at, kind: e.kind, actor: e.actor || "", details: e.details || {} })), responses,
    sessions: await openSessions(db), allSessions: await knownSessions(db), emails: await applicantEmails(db, id) };
}

/* Every email to this applicant, newest first, for Membership's receipts (never the address). */
export async function applicantEmails(db, id) {
  return (await db.query(
    `SELECT id, display_id, kind, status, recipient_kind, created_at, not_before, sent_at, attempts, last_error, suppressed_reason, delivery_status, delivery_detail, is_test
       FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 ORDER BY created_at DESC LIMIT 100`, [String(id)])).rows;
}

/* ---------- Connect accounts ---------- */

/* Called by people.mjs when a Connect account arrives with an address an applicant used. */
export async function linkApplicants(db, personId, addresses) {
  const r = await db.query(`UPDATE applicants SET person_id = $1, updated_at = NOW() WHERE person_id IS NULL AND NOT is_test AND lower(email) = ANY($2) RETURNING id, ref`, [personId, addresses]);
  if (!r.rows.length) return 0;
  const ids = r.rows.map((x) => x.id);
  await db.query(`UPDATE form_responses SET person_id = $1 WHERE applicant_id = ANY($2) AND person_id IS NULL`, [personId, ids]);
  await db.query(`UPDATE form_files SET person_id = $1 WHERE applicant_id = ANY($2) AND person_id IS NULL`, [personId, ids]);
  for (const id of ids) {
    await event(db, id, "connect_linked", null, {});
    await syncTouch(db, "applicant_report", id);
  }
  return ids.length;
}

/* ---------- making the Connect account ---------- */

async function signedInToSpill(db, personId) {
  return (await db.query(`SELECT 1 FROM staff_sessions WHERE person_id = $1 LIMIT 1`, [personId])).rows.length > 0;
}

async function formsAllDone(db, a) {
  const view = await joinView(db, a);
  return view.trainingDone && view.formsDone;
}

const CONNECT_ATTEMPTS = 5;
const portalVars = async (db) => ({ portal_link: `${await siteOrigin(db)}/portal/` });

/* Ask for the account: Membership's button, or (auto) once the forms are in. A test applicant never
 * reaches the intranet: the emails go to the test mailbox and the page shows what would happen. */
export async function requestConnect(db, id, { actorId = null, reason = "forms complete" } = {}) {
  const a = await locked(db, null, id);
  if (a.status !== "invited") throw new SpillError("applicant.not_invited", "only an invited applicant gets a Connect account");
  if (a.person_id) return { status: "linked" };
  if (["queued", "created", "existing", "test"].includes(a.connect_status)) return { status: a.connect_status };
  // The account is made for, or joined to, whoever holds this address, so the address must be proved first: its holder
  // opened a private link sent there (exchangeLink). An address someone typed, or Membership corrected, is not enough.
  if (!a.email_confirmed_at) throw new SpillError("applicant.unconfirmed", "their address isn't proved: they haven't opened their private link");
  if (a.is_test) {
    const next = (await db.query(`UPDATE applicants SET connect_status = 'test', connect_requested_at = NOW(), connect_done_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`, [a.id])).rows[0];
    await event(db, a.id, "connect_requested", actorId, { reason, test: true });
    await mailApplicant(db, next, "connect_setup", { dedupeKey: `connect_setup:${a.id}`, vars: await portalVars(db) });
    await queueNudges(db, next, "connect_reminder", { from: new Date(), vars: await portalVars(db) });
    return { status: "test" };
  }
  await db.query(`UPDATE applicants SET connect_status = 'queued', connect_requested_at = NOW(), connect_attempts = 0, connect_error = '', updated_at = NOW() WHERE id = $1`, [a.id]);
  await event(db, a.id, "connect_requested", actorId, { reason });
  if (actorId) await audit(db, { actorId, action: "applicant.connect", targetType: "applicant", targetId: a.ref, details: {} });
  await touch(db, a);
  // Asked of the intranet as soon as this commits, not at the next worker run; the worker remains the fallback.
  afterCommit("applicants.connect", () => tx((t) => processConnect(t, { max: 5 })));
  return { status: "queued" };
}

/* Membership confirms an address by hand (the Connect step's Confirm Their Address Myself) for someone who never opened
 * a private link, as an applicant from the old Google Forms hasn't. It counts as proof only with "I understand" ticked,
 * is kept with who did it and when, and then asks for the account as Make Connect Account does, from what their
 * application says. Correcting the address clears it again (editApplicant). */
export async function confirmAddressByHand(db, actor, id, { understood = false } = {}) {
  if (understood !== true) throw new SpillError("applicant.confirm_unticked", "tick I understand first");
  const a = await locked(db, null, id);
  if (a.status !== "invited") throw new SpillError("applicant.not_invited", "only an invited applicant gets a Connect account");
  if (!a.email_confirmed_at) {
    await db.query(`UPDATE applicants SET email_confirmed_at = NOW(), updated_at = NOW() WHERE id = $1`, [a.id]);
    await event(db, a.id, "address_confirmed", actor.personId, {});
    await audit(db, { actorId: actor.personId, action: "applicant.address_confirmed", targetType: "applicant", targetId: a.ref, details: {} });
  }
  return requestConnect(db, a.id, { actorId: actor.personId, reason: "membership" });
}

/* After a form is sent or training is recorded: everything in, so (auto) ask for the account. */
export async function maybeRequestConnect(db, id) {
  if ((await getSetting(db, "applications.connect_accounts", "auto")) !== "auto") return null;
  const a = (await db.query(`SELECT * FROM applicants WHERE id = $1`, [id])).rows[0];
  if (!a || a.status !== "invited" || a.person_id || a.connect_status !== "" || !a.email_confirmed_at) return null;
  if (!(await formsAllDone(db, a))) return null;
  return requestConnect(db, a.id);
}

/* The worker: ask the intranet for each queued account. Nothing is asked without the intranet
 * credential (fail closed: the request waits). A refusal or an outage is tried again next run, up to
 * CONNECT_ATTEMPTS times; then Membership sees "couldn't be made" and can press the button again. */
export async function processConnect(db, { max = 20 } = {}) {
  if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
  const rows = (await db.query(`SELECT * FROM applicants WHERE connect_status = 'queued' ORDER BY connect_requested_at LIMIT $1 FOR UPDATE SKIP LOCKED`, [max])).rows;
  if (!rows.length) return { made: 0 };
  await markAttempt(db, "intranet.connect");
  const out = { created: 0, existing: 0, inactive: 0, failed: 0 };
  let lastError = null;
  for (const a of rows) {
    if (a.status !== "invited" || a.person_id || !a.email_confirmed_at) {
      await db.query(`UPDATE applicants SET connect_status = '', updated_at = NOW() WHERE id = $1`, [a.id]);
      continue;
    }
    let r;
    try {
      // Their own answers start the account's profile, where it is still blank (contract §8).
      const profile = { ...(a.phone ? { phone: a.phone } : {}), ...(await profileAnswers(db, applicantOwner(a))) };
      r = await applicantAccount(db, { email: a.email, name: a.name, pronouns: a.pronouns, applicant: a.ref, profile });
    } catch (e) {
      lastError = e;
      const tries = a.connect_attempts + 1;
      await db.query(`UPDATE applicants SET connect_attempts = $2::int, connect_error = $3, connect_status = CASE WHEN $2::int >= $4::int THEN 'failed' ELSE 'queued' END, updated_at = NOW() WHERE id = $1`,
        [a.id, tries, String(e.code || "error").slice(0, 80), CONNECT_ATTEMPTS]);
      if (tries >= CONNECT_ATTEMPTS) { out.failed++; await event(db, a.id, "connect_failed", null, { error: String(e.code || "error") }); await touch(db, a); }
      continue;
    }
    if (r.outcome === "inactive") {
      await db.query(`UPDATE applicants SET connect_status = 'inactive', connect_done_at = NOW(), connect_error = '', updated_at = NOW() WHERE id = $1`, [a.id]);
      await event(db, a.id, "connect_inactive", null, {});
      await touch(db, a);
      out.inactive++;
      continue;
    }
    // The person the intranet sent back: linked to this application by address (linkApplicants).
    try { await applyIntranetPerson(db, r.person, { source: "connect" }); }
    catch (e) {
      await db.query(`UPDATE applicants SET connect_status = 'failed', connect_error = $2, updated_at = NOW() WHERE id = $1`, [a.id, String(e.code || "error").slice(0, 80)]);
      out.failed++;
      continue;
    }
    const next = (await db.query(`UPDATE applicants SET connect_status = $2, connect_done_at = NOW(), connect_error = '', updated_at = NOW() WHERE id = $1 RETURNING *`, [a.id, r.outcome])).rows[0];
    await event(db, a.id, `connect_${r.outcome}`, null, {});
    /* The onboarding sync (23 November 2026): the account now exists, so anything filed before it
       was made crosses too — the profile answers under the re-send rule (the newer answer replaces
       the older), and the Volunteer Agreement to be recorded as a dated acceptance. A failure here
       leaves the account made and the creation-time answers standing; the next form the person
       finishes sends both again. connect-sync.mjs is imported here, not at the top: it reads
       forms.mjs, which this module also reads. */
    try {
      const { syncConnectProfile, syncConnectAgreement } = await import("./connect-sync.mjs");
      const owner = applicantOwner(next);
      await syncConnectProfile(db, owner);
      await syncConnectAgreement(db, owner);
    } catch { /* the account is made; the sends are idempotent and ride the next form */ }
    await mailApplicant(db, next, r.outcome === "created" ? "connect_setup" : "connect_existing", { dedupeKey: `connect_setup:${a.id}`, vars: await portalVars(db) });
    await queueNudges(db, next, "connect_reminder", { from: new Date(), vars: await portalVars(db) });
    await touch(db, next);
    out[r.outcome]++;
  }
  if (lastError && !out.created && !out.existing && !out.inactive) await markFailure(db, "intranet.connect", lastError);
  else await markSuccess(db, "intranet.connect", { details: out });
  return out;
}

/* "Set up my account" on /join/: a one-time link to the intranet's set-up page, minted now. */
export async function connectSetup(db, applicant) {
  const a = (await db.query(`SELECT * FROM applicants WHERE id = $1`, [applicant.id])).rows[0];
  if (!a || a.status !== "invited") throw new SpillError("applicant.not_invited", "not available");
  if (a.is_test && a.connect_status === "test") return { test: true };
  if (!a.person_id || !["created", "existing"].includes(a.connect_status)) throw new SpillError("connect.not_ready", "the account isn't made yet");
  if (a.connect_status === "existing") return { existing: true };
  const p = (await db.query(`SELECT intranet_subject FROM people WHERE id = $1`, [a.person_id])).rows[0];
  if (!p || !p.intranet_subject) throw new SpillError("connect.not_ready", "the account isn't made yet");
  const r = await accountSetupLink(db, p.intranet_subject, `${(await siteOrigin(db))}/portal/`);
  if (r.ready) return { ready: true };
  if (r.notOurs) return { existing: true };
  const url = String(r.url || "");
  if (!url.startsWith(`${cfg().intranet.origin}/`)) throw new SpillError("auth.intranet_unavailable", "unexpected set-up address", { status: 503 });
  await event(db, a.id, "connect_setup_link", null, {});
  return { url };
}

/* ---------- scheduled ---------- */

/* Membership Coordinators' morning email: how many applications arrived since yesterday. Once a day,
 * from `mail.morning_hour` in Madison (lib/morning.mjs), only when something arrived. */
export async function dailyDigest(db, now = new Date()) {
  if ((await getSetting(db, "applications.digest", true)) !== true) return { skipped: "off" };
  const { day, at, due } = await morning(db, now);
  if (!due) return { skipped: `before ${at}` };
  const n = Number((await db.query(`SELECT COUNT(*)::int AS n FROM applicants WHERE NOT is_test AND created_at > $1::timestamptz - INTERVAL '1 day'`, [now])).rows[0].n);
  if (!n) return { sent: 0 };
  const waiting = Number((await db.query(`SELECT COUNT(*)::int AS n FROM applicants WHERE NOT is_test AND status = 'applied'`)).rows[0].n);
  const people = (await db.query(
    `SELECT id FROM people WHERE account_kind = 'intranet' AND intranet_active AND NOT removed_from_spill
        AND ${holdsRoleSql("intranet_roles", "membership_coordinator")}`)).rows;
  let sent = 0;
  for (const p of people) {
    const r = await enqueue(db, { kind: "applications_digest", dedupeKey: `applications_digest:${p.id}:${day}`, recipient: { kind: "person", ref: p.id },
      vars: { new_count: String(n), waiting_count: String(waiting), applicants_link: `${(await siteOrigin(db))}/portal/#/applicants` } });
    if (r.created) sent++;
  }
  return { sent };
}

/* Sessions are open and someone who applied without one is still waiting to choose: invite them
 * (inviteToChoose keys it, so a person is invited once per session that leads the open list).
 * Runs with the other scheduled application work (the worker's applications task), never in the
 * intranet sync, which queues no mail. Someone whose training is already on record is not
 * invited to choose a session. */
export async function inviteUnregisteredApplicants(db, { now = new Date() } = {}) {
  if (!(await openSessions(db, now)).length) return { invited: 0 };
  const testing = await testingOn(db);
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT * FROM applicants WHERE program_year = $1 AND status IN ('applied','invited') AND training_event_id IS NULL AND ($2 OR NOT is_test)
       ORDER BY created_at`, [year, testing])).rows;
  let invited = 0;
  for (const a of rows) {
    if (await trainingOnRecord(db, a)) continue;
    const r = await inviteToChoose(db, a);
    if (r && r.created) invited++;
  }
  return { invited };
}

export async function sweep(db) {
  await db.query(`DELETE FROM form_files WHERE response_id IS NULL AND created_at < NOW() - INTERVAL '1 day'`);
  await db.query(`DELETE FROM applicant_tokens WHERE kind = 'session' AND expires_at < NOW() - INTERVAL '1 day'`);
}

/* ---------- pre-send checks ---------- */

async function applicantOf(db, msg) {
  return (await db.query(`SELECT * FROM applicants WHERE id = $1`, [msg.recipient_ref])).rows[0] || null;
}
/* Nobody whose training is already on record is asked to come to training (the owner, 11 October 2026). */
const TRAINED = { suppress: "training already recorded" };
hooks.preSend.training_reminder = async (db, msg) => {
  const a = await applicantOf(db, msg);
  const want = (msg.render_spec && msg.render_spec.data && msg.render_spec.data.sessionId) || null;
  if (!a || a.status !== "invited" || a.attendance !== "rsvp") return { suppress: "no longer expected at training" };
  if (want !== a.training_event_id) return { suppress: "session changed" };
  if (await trainingOnRecord(db, a)) return TRAINED;
  return null;
};
hooks.preSend.forms_reminder = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || a.status !== "invited" || a.attendance !== "attended") return { suppress: "no longer applies" };
  const rd = a.person_id && !a.is_test ? (await readinessFor(db, a.person_id)).requirements : await requirementsFor(db, applicantOwner(a));
  const list = await formsChecklist(db, rd);
  if (list.filter((f) => f.required).every((f) => f.done)) return { suppress: "forms complete" };
  return null;
};
hooks.preSend.training_missed = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || a.status !== "invited" || a.attendance !== "no_show") return { suppress: "no longer missing a session" };
  return (await trainingOnRecord(db, a)) ? TRAINED : null;
};
/* Connect: stands down once the person has signed in to SPILL (which needs a password of their own). */
hooks.preSend.connect_reminder = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || a.status !== "invited" || !["created", "existing", "test"].includes(a.connect_status)) return { suppress: "no longer applies" };
  if (a.person_id && (await signedInToSpill(db, a.person_id))) return { suppress: "signed in" };
  return null;
};
hooks.preSend.connect_setup = async (db, msg) => {
  const a = await applicantOf(db, msg);
  return !a || a.status !== "invited" ? { suppress: "no longer applies" } : null;
};
hooks.preSend.connect_existing = hooks.preSend.connect_setup;
hooks.preSend.forms_open = async (db, msg) => {
  const a = await applicantOf(db, msg);
  return !a || a.attendance !== "attended" || a.status !== "invited" ? { suppress: "attendance changed" } : null;
};
hooks.preSend.application_invited = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || a.status !== "invited") return { suppress: "no longer invited" };
  return (await trainingOnRecord(db, a)) ? TRAINED : null;
};
hooks.preSend.training_changed = hooks.preSend.application_invited;
hooks.preSend.training_available = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || !["applied", "invited"].includes(a.status) || a.training_event_id) return { suppress: "no longer waiting for a session" };
  if (await trainingOnRecord(db, a)) return TRAINED;
  if (!(await openSessions(db)).length) return { suppress: "no sessions open" };
  return null;
};

/* ---------- applications brought in from the old Google Form (site/shared/application-import.mjs) ----------
 * Each row becomes an applicant waiting for review, with their answers kept as a response to this year's
 * application form, and no training session (they choose one on their onboarding page). Importing emails no
 * one: Membership sends the transition email, or a reminder, separately (emailImported). An address that has
 * already applied this year is left as it is. */

const cut = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const yes = (v) => !!String(v ?? "").trim();
export const importHash = (rows) => crypto.createHash("sha256").update(JSON.stringify(rows.map((r) => [r.email, r.name, r.at]))).digest("hex");

function when(v, now) {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) && d <= now ? d : now;
}

export async function importPreview(db, rawRows, { testing = false, now = new Date() } = {}) {
  if (!Array.isArray(rawRows) || !rawRows.length) throw new SpillError("import.empty", "no rows");
  if (rawRows.length > MAX_IMPORT_ROWS) throw new SpillError("import.too_many", "too many rows", { extra: { max: MAX_IMPORT_ROWS } });
  const year = (await currentYear(db)).label;
  const domains = ((await getSetting(db, "applications.email_domains", [...CAMPUS.applications.domains])) || []).map((d) => String(d).toLowerCase());
  const have = new Set((await db.query(`SELECT lower(email) AS e FROM applicants WHERE program_year = $1 AND is_test = $2`, [year, !!testing])).rows.map((r) => r.e));
  const known = await knownSessions(db);
  const seen = new Set();
  const rows = [];
  for (const [i, x] of rawRows.entries()) {
    const email = cut(x && x.email, 254).toLowerCase();
    const name = cut(x && x.name, 121);
    const problems = [];
    if (!name) problems.push("name_missing");
    else if (name.length > 120) problems.push("name_long");
    if (!email) problems.push("email_missing");
    else if (!EMAIL_RE.test(email)) problems.push("email_invalid");
    else if (domains.length && !domains.some((d) => email.endsWith(`@${d}`))) problems.push("email_domain");
    if (email && seen.has(email)) problems.push("duplicate_row");
    if (email) seen.add(email);
    // An imported row's address was typed by whoever filled in the form, so one that already belongs to someone with
    // SPILL access is never made into an application linked to them (submitApplication refuses it the same way).
    if (!problems.length && !testing && !have.has(email) && (await spillHolder(db, email))) problems.push("account_exists");
    const action = problems.length ? "skip" : have.has(email) ? "same" : "add";
    const session = sessionForRsvp(x && x.rsvp, known);
    rows.push({ line: Number(x && x.line) || i + 2, name, email, at: when(x && x.timestamp, now).toISOString(), action, problems, session: session ? sessionText(session) : "" });
  }
  const counts = { add: 0, same: 0, skip: 0 };
  for (const r of rows) counts[r.action] += 1;
  return { rows, counts, year, hash: importHash(rows.filter((r) => r.action === "add")) };
}

export async function importApplications(db, actor, { rows: rawRows, hash, testing = false, now = new Date() }) {
  const p = await importPreview(db, rawRows, { testing, now });
  const doing = p.rows.filter((r) => r.action === "add");
  if (importHash(doing) !== String(hash || "")) throw new SpillError("import.preview_stale", "the applications changed since the preview", { status: 409 });
  const byLine = new Map(rawRows.map((x, i) => [Number(x && x.line) || i + 2, x]));
  // How many applications got a session from their RSVP: new ones, and earlier imports filled in below.
  let { sessions, known } = await addImported(db, actor.personId, p.year, doing, byLine, { testing });
  // Someone imported before without a session gets the one this file names.
  for (const r of p.rows.filter((x) => x.action === "same")) {
    const session = sessionForRsvp((byLine.get(r.line) || {}).rsvp, known);
    if (!session) continue;
    const a = (await db.query(
      `UPDATE applicants SET training_event_id = $4, training_event = $5, updated_at = NOW()
        WHERE program_year = $1 AND lower(email) = $2 AND is_test = $3 AND training_event_id IS NULL AND status IN ('applied','invited') AND attendance = 'rsvp'
          AND EXISTS (SELECT 1 FROM applicant_events e WHERE e.applicant_id = applicants.id AND e.kind = 'imported') RETURNING *`,
      [p.year, r.email, !!testing, session.id, JSON.stringify(session)])).rows[0];
    if (!a) continue;
    await event(db, a.id, "session_from_rsvp", actor.personId, { session: session.id });
    await touch(db, a);
    sessions++;
  }
  await audit(db, { actorId: actor.personId, action: "applicants.import",
    details: { testing: !!testing, rows: p.rows.length, added: p.counts.add, same: p.counts.same, skipped: p.counts.skip, sessions } });
  const auto = await autoInvite(db, await progressRows(db, { includeTest: !!testing }));
  return { added: p.counts.add, same: p.counts.same, skipped: p.counts.skip, sessions, invited: auto.invited, results: p.rows };
}

/* Each application Import or Workbook Sync adds (importPreview's "add" rows; `byLine` holds what each line sent): waiting for
 * review, its answers kept as this year's application form response, the session its RSVP named, and the Connect account
 * its address already has. Emails no one. */
async function addImported(db, actorId, year, rows, byLine, { testing = false, via = null } = {}) {
  const { version } = await formsContent(db);
  const known = await knownSessions(db);
  let sessions = 0;
  for (const r of rows) {
    const x = byLine.get(r.line) || {};
    // The session their RSVP named, so it shows in Training Check-In and on their onboarding page.
    const session = sessionForRsvp(x.rsvp, known);
    if (session && !known.some((e) => e.id === session.id)) known.push(session);
    if (session) sessions++;
    const answers = {
      name: r.name, email: r.email, pronouns: cut(x.pronouns, 40), phone: cut(x.phone, 30), graduation: cut(x.graduation, 40),
      why: String(x.why || "").trim().slice(0, 4000), resource: String(x.resource || "").trim().slice(0, 4000), comments: String(x.comments || "").trim().slice(0, 2000),
      eligibility: yes(x.eligibility), commitment: yes(x.commitment), ai: yes(x.ai),
    };
    const a = (await db.query(
      `INSERT INTO applicants (ref, program_year, email, name, pronouns, phone, status, is_test, created_at, training_event_id, training_event, display_id)
       VALUES ($1,$2,$3,$4,$5,$6,'applied',$7,$8,$9,$10,$11) RETURNING *`,
      [`AP-${randomCode(8)}`, year, r.email, r.name, answers.pronouns, answers.phone, !!testing, r.at,
        session ? session.id : null, session ? JSON.stringify(session) : null, await newApplicantDisplayId(db)])).rows[0];
    let linked = a;
    if (!testing) {
      const person = await personByEmail(db, r.email);
      if (person && person.account_kind === "intranet") linked = (await db.query(`UPDATE applicants SET person_id = $2 WHERE id = $1 RETURNING *`, [a.id, person.id])).rows[0];
    }
    const ref = `F-${randomCode(10)}`;
    const resp = await db.query(
      `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
       VALUES ($1,'application',$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [ref, version, year, a.id, linked.person_id, r.email, JSON.stringify(answers), !!testing, r.at]);
    await event(db, a.id, "imported", actorId, { response: ref, rsvp: cut(x.rsvp, 200), session: session ? session.id : null, ...(via ? { via } : {}) });
    await recordEvidence(db, applicantOwner(linked), [{ sourceEventId: `form:${ref}`, kind: "application", email: r.email, occurredAt: r.at, detail: { form: "application", response: ref, imported: true } }]);
    if (!testing) { await syncTouch(db, "applicant_report", a.id); await syncTouch(db, "form_application", resp.rows[0].id); }
  }
  return { sessions, known };
}

/* ---------- applications in the workbook's Applications tab ----------
 * The owner, 23 October 2026 ("Why is it still saying no application"): an application in the Administration workbook's
 * Applications tab reached SPILL only as evidence that someone had applied. The application itself came over only when
 * Membership imported the tab, so someone who applied and came to training could still have none. Workbook Sync 13.5.0
 * sends each row's answers with that evidence (detail.row, heading → cell), and SPILL makes the application from them
 * exactly as Import does: a row from this program year, with a name and an address Import would take, whose address (or
 * whose Connect account) has no application this year yet. Emails no one. Membership reviews it as any other; its forms
 * all in, it is invited as Import's are (autoInvite). `events` are readiness.events' as sent; the evidence they leave
 * keeps none of the answers (actions/service.mjs). */
export async function workbookApplications(db, events) {
  const year = await currentYear(db);
  const rows = [];
  for (const ev of events || []) {
    const row = ev && ev.kind === "application" && ev.detail && ev.detail.row;
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const at = new Date(ev.occurredAt);
    if (Number.isNaN(at.getTime()) || at < new Date(year.starts_at)) continue;
    const headings = Object.keys(row).slice(0, 80);
    const cols = importColumns(headings);
    if (!cols) continue;
    const [r] = importRows({ rows: [{ line: rows.length + 2, cells: headings.map((h) => row[h]) }] }, cols);
    rows.push({ ...r, timestamp: at.toISOString(), email: String(ev.email || r.email || "") });
  }
  if (!rows.length) return { added: 0 };
  const p = await importPreview(db, rows);
  const doing = [];
  for (const r of p.rows.filter((x) => x.action === "add")) {
    // Applied here under another address their Connect account holds (netid@ and first.last@wisc.edu are one person).
    const person = await personByEmail(db, r.email);
    if (person && (await db.query(`SELECT 1 FROM applicants WHERE program_year = $1 AND NOT is_test AND person_id = $2`, [p.year, person.id])).rows.length) continue;
    doing.push(r);
  }
  if (!doing.length) return { added: 0 };
  const { sessions } = await addImported(db, null, p.year, doing, new Map(rows.map((x) => [x.line, x])), { via: "workbook" });
  await audit(db, { actorKind: "system", action: "applicants.import_workbook", details: { added: doing.length, sessions } });
  const auto = await autoInvite(db, await progressRows(db, { includeTest: false }));
  return { added: doing.length, invited: auto.invited };
}

/* ---------- the other forms in the workbook's tabs ----------
 * The owner, 17 November 2026: "Some of the accounts I am missing the forms for like resource
 * experience and coverage and comfort, they should have been imported for the workbook." A
 * Coverage & Comfort, Resource Experience or Data Onboarding row reached SPILL only as evidence:
 * the checklist ticked, but no response ever appeared under Forms, because neither Workbook Sync
 * nor SPILL carried the answers. Workbook Sync 13.6.0 sends each of those rows' answers by
 * heading too (detail.row), and SPILL files the response from them beside the ones filled in on
 * SPILL itself (forms.mjs › submitForm): the form's questions matched by their labels, the form's
 * own timestamp as the submission time, in the program year that timestamp falls in.
 *
 * The response's ref is made from the event's source id, so the daily rescan sending the same
 * row again files nothing twice. A row for an address SPILL has neither an applicant nor a
 * person for is left as evidence only — a response has to belong to one of them — and a later
 * scan files it once the address is known, as held evidence is linked then. An upload question
 * gets no answer: a workbook cell holds the upload's Drive link, not the file (the rrr and
 * agreement evidence the script sends for a filled cell is what counts as those). A cell no
 * question matches is kept under its own heading, prefixed so it can never be read as a
 * question's answer, so a reworded Google heading loses nothing while the mapping catches up.
 * Emails no one. */
const WORKBOOK_FORM_KINDS = ["topic_form", "resource_form", "onboarding_form"];

/* Headings and labels, compared the way people reword them: case, punctuation and spacing aside.
 * The looser form also sets "&" and "and" aside: the workbook's topics say "Grief and Loss"
 * where the form's rows say "Grief & Loss", and both mean the same row. */
const normHeading = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const looseHeading = (s) => normHeading(s).replace(/ and /g, " ");

/* The option a cell means, when the form's wording for it has drifted a little. */
function workbookOption(q, value) {
  const opts = q.options || [];
  return opts.find((o) => o === value)
    || opts.find((o) => o.toLowerCase() === value.toLowerCase())
    || opts.find((o) => normHeading(o) === normHeading(value))
    || null;
}

/* A Coverage & Comfort cell, read the way readiness.mjs reads one (its canonicalComfort). */
function workbookComfort(value) {
  const t = String(value || "").toLowerCase();
  if (t.includes("very comfortable")) return "Very Comfortable";
  if (t.includes("somewhat comfortable")) return "Somewhat Comfortable";
  if (t.includes("not comfortable")) return "Not Comfortable";
  return null;
}

/* One workbook row's answers, mapped onto the form's questions by label. `topics` is the
 * Coverage & Comfort map the script reads from the row's own headings (detail.topics), its keys
 * matched to the form's rows by label, "&" and "and" aside. */
function workbookAnswers(key, def, row, topics) {
  const cells = [];
  for (const [heading, v] of Object.entries(row || {})) {
    const value = String(v == null ? "" : v).trim();
    if (value) cells.push({ heading, norm: normHeading(heading), loose: looseHeading(heading), value, used: false });
  }
  // The columns the script itself reads structurally (the timestamp, the address) are not answers.
  for (const c of cells) if (["timestamp", "wisc email", "email", "email address"].includes(c.norm)) c.used = true;
  const findCell = (label) => {
    const want = normHeading(label);
    if (!want) return null;
    const loose = looseHeading(label);
    return cells.find((c) => !c.used && c.norm === want)
      || cells.find((c) => !c.used && want.length >= 8 && c.norm.includes(want))
      || cells.find((c) => !c.used && c.norm.length >= 8 && want.includes(c.norm))
      || cells.find((c) => !c.used && c.loose === loose)
      || cells.find((c) => !c.used && loose.length >= 8 && c.loose.includes(loose))
      || cells.find((c) => !c.used && c.loose.length >= 8 && loose.includes(c.loose))
      || null;
  };
  const answers = {};
  for (const q of allQuestions(def)) {
    if (q.type === "file" || q.type === "session") continue;
    if (q.type === "matrix") {
      const ans = {};
      for (const r of q.rows || []) {
        let value = null;
        if (key === "topic_form" && topics) {
          const label = Object.keys(topics).find((t) => looseHeading(t) === looseHeading(r.label));
          if (label) value = workbookOption(q, String(topics[label]).trim()) || workbookComfort(topics[label]);
        }
        if (value === null) {
          const c = findCell(r.label);
          if (c) {
            value = workbookOption(q, c.value) || (key === "topic_form" ? workbookComfort(c.value) : null);
            if (value !== null) c.used = true;
          }
        }
        if (value !== null) ans[r.id] = value;
      }
      if (Object.keys(ans).length) answers[q.id] = ans;
      continue;
    }
    const c = findCell(q.label);
    if (!c) continue;
    if (q.type === "confirm") {
      if (!/^(no|false)$/i.test(c.value)) { answers[q.id] = true; c.used = true; }
      continue;
    }
    if (q.type === "choice" || q.type === "select") {
      const v = workbookOption(q, c.value);
      if (v !== null) { answers[q.id] = v; c.used = true; }
      continue;
    }
    if (q.type === "checkboxes") {
      const picked = c.value.split(/[;\n]+/).map((x) => workbookOption(q, x.trim())).filter(Boolean);
      if (picked.length) { answers[q.id] = [...new Set(picked)]; c.used = true; }
      continue;
    }
    answers[q.id] = c.value.slice(0, q.max || (q.type === "short" ? 200 : 3000));
    c.used = true;
  }
  for (const c of cells) if (!c.used) answers[`workbook:${c.heading.slice(0, 200)}`] = c.value.slice(0, 4000);
  return answers;
}

/* The program year a moment falls in: the latest whose start is at or before it (readiness.mjs
 * counts a form's evidence toward the same year). Null before the first year SPILL knows. */
async function programYearAt(db, at) {
  const y = (await db.query(`SELECT label FROM program_years WHERE starts_at <= $1 ORDER BY starts_at DESC LIMIT 1`, [at])).rows[0];
  return y ? y.label : null;
}

export async function workbookFormResponses(db, events) {
  const { version, data } = await formsContent(db);
  let added = 0;
  const byKind = {};
  for (const ev of events || []) {
    const key = String((ev && ev.kind) || "");
    if (!WORKBOOK_FORM_KINDS.includes(key) || ev.value === false) continue;
    const row = ev.detail && ev.detail.row;
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const at = new Date(ev.occurredAt);
    const email = String(ev.email || "").trim().toLowerCase();
    if (Number.isNaN(at.getTime()) || !EMAIL_RE.test(email)) continue;
    // One response per workbook row, however often the row is sent: its ref is the row's own source id, hashed.
    const ref = `F-${sha256Hex(String(ev.sourceEventId || "")).slice(0, 10).toUpperCase()}`;
    if ((await db.query(`SELECT 1 FROM form_responses WHERE response_ref = $1`, [ref])).rows.length) continue;
    const year = await programYearAt(db, at);
    if (!year) continue;
    const person = await personByEmail(db, email);
    let applicant = null;
    if (person) applicant = (await db.query(`SELECT * FROM applicants WHERE program_year = $1 AND NOT is_test AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [year, person.id])).rows[0] || null;
    if (!applicant) applicant = (await db.query(`SELECT * FROM applicants WHERE program_year = $1 AND NOT is_test AND lower(email) = $2 ORDER BY created_at DESC LIMIT 1`, [year, email])).rows[0] || null;
    if (!person && !applicant) continue;   // a later scan files it once SPILL knows the address
    const def = effectiveForm(key, data);
    if (!def) continue;
    const answers = workbookAnswers(key, def, row, ev.detail.topics);
    const r = await db.query(
      `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,$9) ON CONFLICT (response_ref) DO NOTHING RETURNING id`,
      [ref, key, version, year, applicant ? applicant.id : null, person ? person.id : applicant.person_id, email, JSON.stringify(answers), at]);
    if (!r.rows.length) continue;
    added += 1;
    byKind[key] = (byKind[key] || 0) + 1;
    if (applicant) {
      await event(db, applicant.id, "form_submitted", null, { form: key, ref, via: "workbook" });
      await db.query(`UPDATE applicants SET updated_at = NOW() WHERE id = $1`, [applicant.id]);
      await syncTouch(db, "applicant_report", applicant.id);
    }
    await syncTouch(db, `form_${key}`, r.rows[0].id);
  }
  if (added) await audit(db, { actorKind: "system", action: "forms.import_workbook", details: { added, byKind } });
  return { added };
}

/* ---------- sessions an imported RSVP names ---------- */

/* Every session SPILL has seen, past ones included: the intranet's last few exports and the sessions
 * applicants hold, one per id. */
export async function knownSessions(db) {
  const out = new Map();
  for (const snap of (await db.query(`SELECT events FROM training_event_snapshots ORDER BY id DESC`)).rows) {
    for (const e of snap.events || []) if (e && e.id && !out.has(e.id)) out.set(e.id, e);
  }
  for (const r of (await db.query(
    `SELECT DISTINCT ON (training_event_id) training_event FROM applicants WHERE training_event_id IS NOT NULL ORDER BY training_event_id, updated_at DESC`)).rows) {
    const e = r.training_event;
    if (e && e.id && !out.has(e.id)) out.set(e.id, e);
  }
  return [...out.values()].sort((x, y) => `${y.date} ${y.start}`.localeCompare(`${x.date} ${x.start}`));
}

/* The session an old form's RSVP names (site/shared/application-import.mjs › parseRsvp): one SPILL knows on that
 * day at that time, or else one made from the RSVP itself, its id saying where it came from, so its date, time
 * and room show wherever a session does. Null when the RSVP names no date. */
export function sessionForRsvp(text, known = []) {
  const p = parseRsvp(text);
  if (!p) return null;
  const sameDay = known.filter((e) => e.date === p.date);
  const same = sameDay.find((e) => (e.start || "") === p.start) || (sameDay.length === 1 && (!p.start || !sameDay[0].start) ? sameDay[0] : null);
  if (same) return same;
  return { id: `rsvp-${p.date}-${p.start.replace(":", "") || "day"}`, name: "Student Supporter Training", date: p.date, endDate: p.date,
    start: p.start, end: p.end, startUtc: null, endUtc: null, location: p.location, whoFor: "", description: "", signupUrl: "", full: false };
}

/* Applications imported before the RSVP was read (the owner, 11 October 2026: "she signed up for the november session
 * but I don't see that reflected"): each takes the session its imported RSVP named, once. Run whenever Applicants
 * opens; nothing to do costs one query. */
export async function backfillImportedSessions(db) {
  const rows = (await db.query(
    `SELECT a.id, e.details->>'rsvp' AS rsvp FROM applicants a
       JOIN LATERAL (SELECT details FROM applicant_events WHERE applicant_id = a.id AND kind = 'imported' ORDER BY at LIMIT 1) e ON TRUE
      WHERE a.training_event_id IS NULL AND a.status IN ('applied','invited') AND a.attendance = 'rsvp' AND COALESCE(e.details->>'rsvp', '') <> ''
        AND NOT EXISTS (SELECT 1 FROM applicant_events x WHERE x.applicant_id = a.id AND x.kind = 'session_from_rsvp')`)).rows;
  if (!rows.length) return 0;
  const known = await knownSessions(db);
  let n = 0;
  for (const r of rows) {
    const session = sessionForRsvp(r.rsvp, known);
    if (!session) continue;
    if (!known.some((e) => e.id === session.id)) known.push(session);
    const a = (await db.query(`UPDATE applicants SET training_event_id = $2, training_event = $3, updated_at = NOW() WHERE id = $1 AND training_event_id IS NULL RETURNING *`,
      [r.id, session.id, JSON.stringify(session)])).rows[0];
    if (!a) continue;
    await event(db, a.id, "session_from_rsvp", null, { session: session.id });
    await touch(db, a);
    n++;
  }
  if (n) await audit(db, { actorKind: "system", action: "applicants.sessions_from_rsvp", details: { count: n } });
  return n;
}

/* Invited without an email (the owner, 11 October 2026: "some people have completed 5 of 5, and so instead of having
 * to click invite to training to refresh them every time, please just do that for me"): an application still waiting
 * for review whose onboarding forms are all in is invited as if Membership had pressed Invite with the email unticked.
 * Training already on record counts as attended. `rows` are progressRows(). */
export async function autoInvite(db, rows) {
  // Auto-invite is the auto review mode's behaviour (WF-18): under applications.review =
  // manual it must not run at all — it used to fire from the Applicants overview's read path,
  // so merely opening the page invited people past the decision Membership chose to make.
  if ((await getSetting(db, "applications.review", "auto")) !== "auto") return { invited: 0 };
  let invited = 0;
  for (const r of rows.filter((x) => x.status === "applied" && x.formsNeeded > 0 && x.formsDone >= x.formsNeeded)) {
    const a = (await db.query(
      `UPDATE applicants SET status = 'invited', decided_at = NOW(), updated_at = NOW(),
              attendance = CASE WHEN $2 THEN 'attended' ELSE attendance END, attended_at = CASE WHEN $2 THEN COALESCE(attended_at, NOW()) ELSE attended_at END
        WHERE id = $1 AND status = 'applied' RETURNING *`, [r.id, !!r.attended])).rows[0];
    if (!a) continue;
    await event(db, a.id, "auto_invited", null, { forms: r.formsDone, training: !!r.attended });
    await touch(db, a);
    await maybeRequestConnect(db, a.id);
    invited++;
  }
  if (invited) await audit(db, { actorKind: "system", action: "applicants.auto_invite", details: { count: invited } });
  return { invited };
}

/* ---------- past the decision by the roster ----------
 * The owner, 11 October 2026: "the portal should be able to auto update people past the decision point based on the
 * roster upload." An application waiting for review whose person is on this year's roster with any status but
 * Withdrawn is invited, with no email (as Invite with the email unticked). A roster row that shows they got past
 * training (a supporter ID, or the old tracker's Post-Training Requirements, Practice Spill or Ready to Activate) also
 * records training as attended, again with no email. A Withdrawn row leaves the application in review. Run by each
 * roster upload for its rows (roster.mjs), and, for rosters uploaded before this, whenever Applicants opens: that
 * pass reads the year's statuses and supporter IDs SPILL holds, and acts on each application once. */
export const POST_TRAINING_STAGES = ["post-training requirements", "post training requirements", "practice spill", "ready to activate"];

async function advanceApplicant(db, a, { status, trained, actorId = null, via, line = null, now = new Date() }) {
  let next = a;
  const did = {};
  if (a.status === "applied" && status !== "Withdrawn") {
    next = (await db.query(`UPDATE applicants SET status = 'invited', decided_at = NOW(), decided_by = COALESCE($2, decided_by), updated_at = NOW()
                             WHERE id = $1 AND status = 'applied' RETURNING *`, [a.id, actorId])).rows[0] || a;
    did.invited = next.status === "invited";
  }
  if (trained && next.status === "invited" && next.attendance !== "attended") {
    const onRecord = await trainingOnRecord(db, next);
    next = (await db.query(`UPDATE applicants SET attendance = 'attended', attended_at = COALESCE(attended_at, $2::timestamptz), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [a.id, now])).rows[0];
    if (!onRecord) {
      await recordEvidence(db, applicantOwner(next), [{ sourceEventId: `roster:training:${a.program_year}:${a.id}`, kind: "training_attendance", value: true,
        email: a.email, occurredAt: now.toISOString(), detail: { roster: true, applicant: a.ref } }]);
    }
    did.trained = true;
  }
  if (!did.invited && !did.trained) return did;
  await event(db, a.id, "roster_advanced", actorId, { ...did, status: status || "", via, ...(line ? { line } : {}) });
  await touch(db, next);
  if (did.trained || did.invited) await maybeRequestConnect(db, a.id);
  return did;
}

/* One roster upload's rows: [{ email, personId, status, trained, line }]. */
export async function advanceFromRoster(db, actor, entries, { year, testing = false, now = new Date() } = {}) {
  const out = { invited: 0, trained: 0 };
  for (const e of entries) {
    if (!e.email && !e.personId) continue;
    const rows = (await db.query(
      `SELECT * FROM applicants WHERE program_year = $1 AND is_test = $2 AND status IN ('applied','invited')
          AND (lower(email) = $3 OR ($4::uuid IS NOT NULL AND person_id = $4)) ORDER BY created_at FOR UPDATE`,
      [year, !!testing, String(e.email || "").toLowerCase(), e.personId || null])).rows;
    for (const a of rows) {
      const did = await advanceApplicant(db, a, { status: e.status, trained: e.trained, actorId: actor ? actor.personId : null, via: "upload", line: e.line, now });
      if (did.invited) out.invited++;
      if (did.trained) out.trained++;
    }
  }
  return out;
}

/* Rosters uploaded before the upload did this: each application still waiting (or invited and not yet at training,
 * with a supporter ID on record) whose person has a status this program year, once each. */
export async function rosterBackfill(db, { now = new Date() } = {}) {
  const testing = await testingOn(db);
  const year = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT DISTINCT ON (a.id) a.*, sy.annual_status AS roster_status, (s.ssid IS NOT NULL) AS has_ssid
       FROM applicants a
       JOIN people p ON p.account_kind IN ('intranet','fixture') AND a.is_test = (p.account_kind = 'fixture')
                    AND (p.id = a.person_id OR (a.person_id IS NULL AND (lower(p.email) = lower(a.email) OR lower(a.email) = ANY(p.aliases))))
       JOIN supporter_years sy ON sy.person_id = p.id AND sy.program_year = a.program_year
       LEFT JOIN supporters s ON s.person_id = p.id
      WHERE a.program_year = $1 AND ($2 OR NOT a.is_test) AND sy.annual_status <> 'Withdrawn'
        AND (a.status = 'applied' OR (a.status = 'invited' AND a.attendance <> 'attended' AND s.ssid IS NOT NULL))
        AND NOT EXISTS (SELECT 1 FROM applicant_events e WHERE e.applicant_id = a.id AND e.kind = 'roster_advanced')
      ORDER BY a.id, (p.id = a.person_id) DESC`, [year, testing])).rows;
  const out = { invited: 0, trained: 0 };
  for (const r of rows) {
    const a = (await db.query(`SELECT * FROM applicants WHERE id = $1 FOR UPDATE`, [r.id])).rows[0];
    const did = await advanceApplicant(db, a, { status: r.roster_status, trained: r.has_ssid, via: "backfill", now });
    if (did.invited) out.invited++;
    if (did.trained) out.trained++;
  }
  if (out.invited || out.trained) await audit(db, { actorKind: "system", action: "applicants.roster_advance", details: out });
  return out;
}

/* Imported applicants still on their way, and who has had the transition email. "On their way" is
 * the pre-send hook's own test (below), applied here as well: this program year's, not declined,
 * withdrawn or active, and not already through onboarding. It used to read status alone, every
 * year — so someone now Active, or done with onboarding, still counted as on their way, was queued
 * for a transition email the hook then suppressed, and kept the callout up for good; and a prior
 * year's import counted in a number shown over this year's list. The summary, the callout and both
 * email audiences all read this one set. */
export async function importedOpen(db, { testing }) {
  const rows = (await db.query(
    `SELECT a.*, EXISTS (SELECT 1 FROM outbound_messages m WHERE m.recipient_kind = 'applicant' AND m.recipient_ref = a.id::text AND m.kind = 'application_transition') AS told
       FROM applicants a
      WHERE a.is_test = $1 AND a.status IN ('applied','invited')
        AND EXISTS (SELECT 1 FROM applicant_events e WHERE e.applicant_id = a.id AND e.kind = 'imported')
      ORDER BY a.created_at`, [!!testing])).rows;
  if (!rows.length) return rows;
  const progress = new Map((await progressRows(db, { includeTest: !!testing })).map((r) => [r.id, r]));
  return rows.filter((a) => { const r = progress.get(a.id); return !!r && r.stage !== "active" && !(r.attended && r.formsDone >= r.formsNeeded); });
}

export async function importedSummary(db, { testing = false } = {}) {
  const rows = await importedOpen(db, { testing });
  return { open: rows.length, told: rows.filter((r) => r.told).length };
}

/* The transition email ("Badger SPILL has moved to its own site"), once per person; or a reminder, at most
 * once a day each. Through enqueue like every email, so Sending mode decides whether it goes. */
export async function emailImported(db, actor, { kind, testing = false, now = new Date() }) {
  if (!["transition", "reminder"].includes(kind)) throw new SpillError("request.invalid", "unknown email", { status: 400 });
  let rows = await importedOpen(db, { testing });
  if (kind === "transition") rows = rows.filter((r) => !r.told);
  const day = now.toISOString().slice(0, 10);
  let queued = 0;
  for (const a of rows) {
    const mailKind = kind === "transition" ? "application_transition" : "application_reminder";
    const q = await mailApplicant(db, a, mailKind, { dedupeKey: kind === "transition" ? `application_transition:${a.id}` : `application_reminder:${a.id}:${day}`, createdBy: actor.personId });
    if (q && q.created) { queued += 1; await event(db, a.id, `${kind}_sent`, actor.personId, {}); }
  }
  await audit(db, { actorId: actor.personId, action: `applicants.email_${kind}`, details: { testing: !!testing, queued } });
  return { queued };
}

/* Imported applicants' emails stand down once the person has withdrawn or been declined, and once training and
 * every onboarding form are on record (nothing left that the email asks for). */
hooks.preSend.application_transition = hooks.preSend.application_reminder = async (db, msg) => {
  const a = await applicantOf(db, msg);
  if (!a || !["applied", "invited"].includes(a.status)) return { suppress: "no longer applies" };
  const [r] = await progressRows(db, { id: a.id });
  if (r && r.attended && r.formsDone >= r.formsNeeded) return { suppress: "onboarding already done" };
  return null;
};
