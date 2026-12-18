/* SCHEDULED WORK — run by netlify/functions/worker.mjs every few minutes (when
 * SPILL_SCHEDULER_ENABLED is on) and on demand from Operations; the intranet sync alone also runs every half hour
 * from 09:00 to 21:00 Madison while the portal is in use, from netlify/functions/sync.mjs (hourlySync, below; the name is
 * older than the pace), scheduler or not. Each task is its own
 * transaction (the account feed, one a page) and records its own health, so one failing integration never stops the others.
 *
 * Reminders are queued with not_before = deadline − offset and a dedupe key that includes the
 * deadline, so a changed deadline gets a fresh reminder and the old one is suppressed at send time.
 * A decision reminder whose plain time falls inside the deadline policy's overnight window is
 * moved out of the small hours (time.mjs › decisionReminderAt); the deadline itself never moves.
 */

import { tx } from "../db.mjs";
import { expireLeases, enqueue, claim, recordResult } from "../mail/queue.mjs";
import { getSetting, currentPolicy } from "../settings.mjs";
import { markSuccess, markFailure, markAttempt, statusOf } from "../health.mjs";
import { readinessUpdate, policyAcceptance, policyDocument, appointmentUpdate } from "../intranet.mjs";
import { accountFeed, accountStatus, suspendAccounts } from "../providers/roster.mjs";
import { pushToIntranet } from "./ai-policy.mjs";
import { pushAppointments } from "./advancement-sync.mjs";
import { advanceAppointments } from "./advancement-onboarding.mjs";
import { notifyAdvancementOpenings } from "./advancement-openings.mjs";
import { usesConnect } from "../providers/index.mjs";
import { refreshPolicyDocument } from "../policy-documents.mjs";
import { applyIntranetPerson, applyConnectProfileToAdmins, loadPrincipal } from "../people.mjs";
import { syncCatalog } from "./resources.mjs";
import { processRecruitment } from "./recruitment.mjs";
import { syncTraining } from "./training.mjs";
import { enforceTombstones } from "../identity.mjs";
import { processRightsJobs } from "./rights-jobs.mjs";
import { firstName, expireAssignment, autoResendDue } from "./assignments.mjs";
import { expireAttempt } from "./practice.mjs";
import { stageFor } from "./readiness.mjs";
import { REFUSAL_DAYS, holdersOf } from "../access.mjs";
import { dailyDigest, sweep as sweepApplications, processConnect, markMissedTraining, inviteUnregisteredApplicants } from "./applicants.mjs";
import { expireDeclinePauses } from "./pauses.mjs";
import { claimReminders } from "./claim-reminders.mjs";
import { heldMailReminders } from "./held-mail.mjs";
import { alertEmails } from "./alerts.mjs";
import { errorDigest } from "../error-reports.mjs";
import { pushSuspensions } from "./suspension.mjs";
import { sweepCentralDisables } from "./central-disable.mjs";
import { config, missingFor } from "../config.mjs";
import { formatLocal, formatLocalShort, addHours, decisionReminderAt } from "../../../site/shared/time.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { syncTouch } from "../outbox.mjs";
import { photoSync, photoCatchUp, photoRecopy, photosHeld, pushUploads } from "./photos.mjs";
import { LABEL_FOR_ROLE } from "../roles.mjs";
import { formSummaryFor, summaryShadow, queueFormSummaries, FORMS_HEARTBEAT_MS } from "./form-summary.mjs";
import { sweepSignins } from "../signins.mjs";
import { sweepExpiredSessions, sweepAcknowledgedOutbox, sweepDanglingTopicComfort } from "../housekeeping-sweeps.mjs";
import { sweepOpens } from "../mail/opens.mjs";
import { sweepBugs } from "../bugs.mjs";
import { note, noteOf, activity, markActivity } from "../quiet.mjs";

export async function scheduleReminders(db, now = new Date()) {
  const rem = (await getSetting(db, "reminders", null)) || { decision_before_hours: 4, response_before_hours: 6 };
  // The deadline policy's overnight window moves a decision reminder out of the small hours
  // (time.mjs › decisionReminderAt); the deadline itself is never moved. A policy that cannot be
  // read leaves the plain times standing — reminders must not stop because of it.
  let policy = null;
  try { policy = await currentPolicy(db); } catch { policy = null; }
  const origin = await siteOrigin(db);
  let n = 0;
  const live = (await db.query(
    `SELECT a.*, c.is_test, c.status AS case_status, p.preferred_name, p.name FROM assignments a JOIN cases c ON c.id = a.case_id JOIN people p ON p.id = a.person_id
      WHERE c.status = 'cleared' AND ((a.status = 'offered' AND a.decision_due_at > $1) OR (a.status IN ('accepted','revision_requested') AND a.response_due_at > $1))`, [now])).rows;
  for (const a of live) {
    const decision = a.status === "offered";
    const due = new Date(decision ? a.decision_due_at : a.response_due_at);
    let sendAt = addHours(due, -(decision ? rem.decision_before_hours : rem.response_before_hours));
    const start = new Date(decision ? a.offer_sent_at : a.accepted_at);
    if (decision && policy) sendAt = decisionReminderAt(sendAt, due, start, policy);
    if (sendAt <= start) continue;   // window shorter than the reminder offset: no reminder
    const kind = decision ? "decision_reminder" : "response_reminder";
    const r = await enqueue(db, {
      kind, dedupeKey: `${kind}:${a.id}:${due.toISOString()}`, caseId: a.case_id, assignmentId: a.id, isTest: a.is_test, notBefore: sendAt,
      recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
      vars: { first_name: firstName(a), assignment_id: a.assignment_id, decision_due_local: formatLocal(a.decision_due_at),
        response_due_local: formatLocal(a.response_due_at), response_due_local_short: formatLocalShort(a.response_due_at),
        assignment_link: `${origin}/portal/#/assignments/${a.id}` },
      data: { dueIso: due.toISOString() },
    });
    if (r.created) n++;
  }
  const prac = (await db.query(
    `SELECT a.*, p.preferred_name, p.name FROM practice_attempts a JOIN people p ON p.id = a.person_id
      WHERE (a.status = 'offered' AND a.decision_due_at > $1) OR (a.status IN ('accepted','revision_requested') AND a.response_due_at > $1)`, [now])).rows;
  const practiceAccess = new Map();
  for (const a of prac) {
    // Practice SPILL is Admin-only (the owner's ruling of 24 November 2026): no reminder goes to
    // someone who can no longer open Practice, however long their attempt has been waiting.
    if (!practiceAccess.has(a.person_id)) practiceAccess.set(a.person_id, (await loadPrincipal(db, a.person_id)).has("practice.own"));
    if (!practiceAccess.get(a.person_id)) continue;
    const decision = a.status === "offered";
    const due = new Date(decision ? a.decision_due_at : a.response_due_at);
    let sendAt = addHours(due, -(decision ? rem.decision_before_hours : rem.response_before_hours));
    const start = new Date(decision ? a.offer_sent_at : a.accepted_at);
    if (decision && policy) sendAt = decisionReminderAt(sendAt, due, start, policy);
    if (sendAt <= start) continue;
    const kind = decision ? "practice_decision_reminder" : "practice_response_reminder";
    const r = await enqueue(db, {
      kind, dedupeKey: `${kind}:${a.id}:${due.toISOString()}`, practiceAttemptId: a.id, notBefore: sendAt,
      recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
      vars: { first_name: firstName(a), practice_id: a.practice_id, decision_due_local: formatLocal(a.decision_due_at),
        response_due_local: formatLocal(a.response_due_at), response_due_local_short: formatLocalShort(a.response_due_at),
        practice_link: `${origin}/portal/#/practice/${a.id}` },
      data: { dueIso: due.toISOString() },
    });
    if (r.created) n++;
  }
  return n;
}

/* Tell coordinators when a SPILL has no approved response and nothing in flight that could become one. */
export async function coordinatorNotices(db, now = new Date()) {
  const rows = (await db.query(
    `SELECT c.id, c.spill_id, c.is_test,
            COUNT(a.*) FILTER (WHERE a.status IN ('approved_response','included')) AS approved,
            COUNT(a.*) FILTER (WHERE a.status IN ('proposed','approved','offered','accepted','submitted','revision_requested')) AS open,
            COUNT(a.*) FILTER (WHERE a.status = 'dispatch_failed') AS failed
       FROM cases c LEFT JOIN assignments a ON a.case_id = c.id
      WHERE c.status = 'cleared' GROUP BY c.id HAVING COUNT(a.*) > 0`)).rows;
  // Whoever can choose supporters for a SPILL now (confirmed in their role).
  const rcs = await holdersOf(db, "case.match");
  const day = now.toISOString().slice(0, 10);
  let n = 0;
  // The portal's address is read once for the run, not once per coordinator per case
  // (second speed audit, 2 December 2026, finding 8); scheduleReminders reads it the same way.
  const origin = await siteOrigin(db);
  for (const c of rows) {
    let text = "";
    if (Number(c.approved) === 0 && Number(c.open) === 0) text = `${c.spill_id} has no approved responses and nothing in progress. Recommend more supporters.`;
    else if (Number(c.failed) > 0) text = `${c.spill_id} has ${c.failed} offer(s) that could not be sent. Review the assignments and the mail queue.`;
    if (!text) continue;
    for (const r of rcs) {
      const out = await enqueue(db, { kind: "coordinator_notice", dedupeKey: `coordinator_notice:${c.id}:${r.id}:${day}`, caseId: c.id, isTest: c.is_test,
        recipient: { kind: "person", ref: r.id }, vars: { spill_id: c.spill_id, notice_text: text, portal_link: `${origin}/portal/#/cases/${c.id}` } });
      if (out.created) n++;
    }
  }
  return n;
}

/* THE ACCOUNT FEED, a page at a time: each page is applied in the transaction that keeps the cursor it reached, and
 * runAll asks for the next page in a fresh transaction while the run has time (moreAccounts, below). A backlog bigger
 * than one run (a first sync, a change to everyone on Connect) goes on from where the last run stopped. It was twenty
 * pages in one transaction, which kept nothing until the last: a backlog one run couldn't finish was fetched, applied
 * and lost again every run while deactivations waited behind it (security audit run 1). */
const ACCOUNT_PAGE = 100, ACCOUNT_PAGES = 20, ACCOUNT_BUDGET_MS = 10000;

export async function accountSync(db) {
  if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
  await markAttempt(db, "intranet.accounts");
  const st = await statusOf(db, "intranet.accounts");
  const cursor = st ? st.cursor : null;
  let applied = 0, deactivated = 0, errors = 0;
  const out = await accountFeed(cursor, ACCOUNT_PAGE, ["policy-revisions-v1"]);
  for (const rec of out.people || []) {
    try { const r = await applyIntranetPerson(db, rec, { source: "feed" }); applied++; if (r.deactivated) deactivated++; }
    catch (e) { errors++; if (e.code !== "people.address_clash") throw e; }
    // An Admin account linked to this Connect account shows its name and photo too.
    await applyConnectProfileToAdmins(db, rec);
  }
  // A page that throws rolls back with its cursor, and runAll records the failure in a fresh transaction.
  const more = !!out.more;
  await markSuccess(db, "intranet.accounts", { cursor: out.cursor || cursor, details: { applied, deactivated, errors, more } });
  return { applied, deactivated, errors, more };
}

/* The feed's next pages, each in its own transaction, until it says there are no more, twenty pages in all, or ten
 * seconds since the first began: what's left waits for the next run, from the cursor the last page kept. */
async function moreAccounts(r, started) {
  for (let page = 1; r && r.more && page < ACCOUNT_PAGES && Date.now() - started < ACCOUNT_BUDGET_MS; page++) {
    const next = await tx((db) => accountSync(db));
    for (const k of ["applied", "deactivated", "errors"]) r[k] += next[k] || 0;
    r.more = !!next.more;
  }
}

/* Push SPILL-owned readiness status back to the intranet (display only). */
export async function readinessWriteBack(db) {
  if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
  const st = await statusOf(db, "intranet.readiness");
  const after = Number((st && st.cursor) || 0);
  let formsRefreshedAt = st?.details?.formsRefreshedAt || null;
  if (!formsRefreshedAt || Date.now() - Date.parse(formsRefreshedAt) >= FORMS_HEARTBEAT_MS) {
    await queueFormSummaries(db);
    formsRefreshedAt = new Date().toISOString();
  }
  const rows = (await db.query(`SELECT record_key, MAX(seq) AS seq FROM sync_outbox WHERE topic = 'membership_report' AND seq > $1 GROUP BY record_key ORDER BY MAX(seq) LIMIT 200`, [after])).rows;
  if (!rows.length) return { pushed: 0, more: false };
  const updates = [];
  for (const r of rows) {
    const p = await summaryShadow(db, r.record_key);
    if (!p) continue; // Fixtures and test accounts never cross this seam.
    const s = await stageFor(db, p.id);
    const updatedAt = new Date().toISOString();
    const formsSummary = await formSummaryFor(db, p, { revision: r.seq, checkedAt: updatedAt });
    const own = formsSummary ? { formsSummary } : {};
    // Someone SPILL holds no Student Supporter record for (a coordinator who isn't also a supporter): nothing to show.
    const supporter = !!s.readiness.ssid || (p.intranet_roles || []).includes(LABEL_FOR_ROLE.supporter) ||
      (await db.query(`SELECT 1 FROM supporter_years WHERE person_id = $1 LIMIT 1`, [r.record_key])).rows.length > 0;
    if (!supporter) { updates.push({ sub: p.intranet_subject, status: "none", label: "", programYear: s.readiness.year, ssid: null, updatedAt, ...own }); continue; }
    const label = s.stage === "active" ? `Student Supporter · active ${s.readiness.year}` : s.stage === "awaiting_activation" ? "Practice approved · awaiting activation" : `SPILL onboarding · ${s.stage.replace(/_/g, " ")}`;
    // The SSID goes back for display on the intranet (contract §5); null until SPILL activates them.
    updates.push({ sub: p.intranet_subject, status: s.stage, label, programYear: s.readiness.year, ssid: s.readiness.ssid || null, updatedAt, ...own });
  }
  await markAttempt(db, "intranet.readiness");
  try {
    if (updates.length) await readinessUpdate(updates);
    await markSuccess(db, "intranet.readiness", { cursor: String(Math.max(...rows.map((r) => Number(r.seq)))), details: { pushed: updates.length, formsRefreshedAt } });
    return { pushed: updates.length, more: rows.length === 200 };
  } catch (e) { await markFailure(db, "intranet.readiness", e); throw e; }
}

/* Everyone the intranet knows, queued for the write-back again (Operations › Health): once the intranet
 * keeps a field it used to drop, such as the SSID, each person's is sent without waiting for a change. */
export async function resendReadiness(db) {
  return { queued: await queueFormSummaries(db) };
}

/* Returns how many old rows it cleared, so Sync Now can say (run-summary.js). */
export async function housekeeping(db) {
  let n = 0;
  const run = async (q, args) => { n += (await db.query(q, args)).rowCount || 0; };
  await run(`DELETE FROM rate_buckets WHERE window_start < NOW() - INTERVAL '2 days'`);
  await run(`DELETE FROM service_nonces WHERE seen_at < NOW() - INTERVAL '1 hour'`);
  await run(`DELETE FROM intake_dedupe WHERE created_at < NOW() - INTERVAL '2 days'`);
  await run(`DELETE FROM intake_failures WHERE at < NOW() - INTERVAL '7 days'`);
  await run(`DELETE FROM permission_refusals WHERE day < CURRENT_DATE - $1::int`, [REFUSAL_DAYS]);
  /* Live-data cleanup (Q-1208, live-data audit sections 6, 9, 10): expired session
   * rows in all three stores are deleted, outbox rows every consumer of their
   * topic has acknowledged are deleted, and topic-comfort rows whose source
   * event no longer exists are deleted - the standing forms of migration 101's
   * one-time pass, in housekeeping-sweeps.mjs, where each class states its
   * own bounds. */
  const sessions = await sweepExpiredSessions(db);
  n += sessions.staffSessions + sessions.viewAsSessions + sessions.authRequests;
  n += await sweepAcknowledgedOutbox(db);
  n += await sweepDanglingTopicComfort(db);
  for (const sweep of [sweepSignins, sweepOpens, sweepBugs]) { const r = await sweep(db); if (typeof r === "number") n += r; }
  return n;
}

/* Local development and tests only: a transport that "sends" into an in-memory or file sink. */
export async function drainSink(sink, { max = 50, now = new Date() } = {}) {
  if (config().isProduction) throw new Error("the sink transport is refused in production");
  const claimed = await tx((db) => claim(db, { max, worker: "sink", now }));
  for (const m of claimed.messages) {
    await sink.deliver(m);
    await tx((db) => recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `sink-${m.id}`, gmailThreadId: `thread-${m.id}`, rfcMessageId: `<${m.id}@sink.local>` }));
  }
  return claimed.messages.length;
}

/* Resources and training sessions are fetched again once the last fetch is this old. Under an hour, so a
 * run each hour refreshes them every time, and a refresh pressed in Operations a few minutes ago counts. Sync Now
 * (`manual`) fetches them whatever their age: an unchanged list costs Connect one short answer. */
const REFRESH_MS = 55 * 60 * 1000;
const CATCH_UP_MS = 24 * 60 * 60 * 1000;
const fresh = (st) => !!(st && st.last_attempt_at && Date.now() - new Date(st.last_attempt_at).getTime() < REFRESH_MS);

/* The account feed sits under the same gate (NC-3, ruled 21 November 2026): a feed that drained less than
 * REFRESH_MS ago is not fetched again, so the five-minute worker no longer wakes Connect's database
 * between hourly fetches. Its freshness is read from the last success rather than the last attempt, and
 * a run that ended with pages still waiting (details.more) never counts as fresh: a backlog, or a page
 * that failed after earlier pages were kept, goes on at the next run instead of waiting out the hour
 * (security audit run 1). Sync Now (`manual`) fetches whatever its age, as resources and training do. */
const freshFeed = (st) => !!(st && st.last_success_at && Date.now() - new Date(st.last_success_at).getTime() < REFRESH_MS && !(st.details && st.details.more));

/* Deadline enforcement (WF-4): an offer still unanswered at its decision deadline, and an
 * accepted assignment with no response at its response deadline, expire — the assignment
 * closes, its slot reopens, and the case returns to the coordinator's work. Practice attempts
 * expire the same way. Nothing here sends mail: the deadline and what follows from missing
 * it were stated in the offer itself. */
export async function expireDeadlines(db, now = new Date()) {
  let n = 0;
  const offers = (await db.query(`SELECT id FROM assignments WHERE status = 'offered' AND decision_due_at < $1 ORDER BY decision_due_at LIMIT 500`, [now])).rows;
  for (const r of offers) if (await expireAssignment(db, r.id, now)) n++;
  const responses = (await db.query(`SELECT id FROM assignments WHERE status = 'accepted' AND response_due_at < $1 ORDER BY response_due_at LIMIT 500`, [now])).rows;
  for (const r of responses) if (await expireAssignment(db, r.id, now)) n++;
  const pOffers = (await db.query(`SELECT id FROM practice_attempts WHERE status = 'offered' AND decision_due_at < $1 ORDER BY decision_due_at LIMIT 500`, [now])).rows;
  for (const r of pOffers) if (await expireAttempt(db, r.id, now)) n++;
  const pResponses = (await db.query(`SELECT id FROM practice_attempts WHERE status = 'accepted' AND response_due_at < $1 ORDER BY response_due_at LIMIT 500`, [now])).rows;
  for (const r of pResponses) if (await expireAttempt(db, r.id, now)) n++;
  return n;
}

export const TASKS = {
  recruitment: (db) => processRecruitment(db),
  expireLeases: (db) => expireLeases(db),
  reminders: (db) => scheduleReminders(db),
  // Deadline enforcement (WF-4): offers and response windows expire at their deadlines.
  expiry: (db) => expireDeadlines(db),
  // Automatic decline pauses end by themselves once their set length has passed (pauses.mjs).
  // Deliberately not in SYNC_TASKS — the five-minute sync changes no member state of its own.
  pauses: (db) => expireDeclinePauses(db),
  // Automatic resend of a failed offer, once, 12 hours after the failure (WF-52).
  autoResend: (db) => autoResendDue(db),
  notices: (db) => coordinatorNotices(db),
  // Each morning, what people are working on that waits for them (claim-reminders.mjs).
  claims: (db) => claimReminders(db),
  // Each morning, mail held in the queue that still waits for someone to release it (held-mail.mjs).
  held: (db) => heldMailReminders(db),
  // An email when the SPILL form starts failing or falls quiet, once a day while it lasts (alerts.mjs).
  alerts: (db) => alertEmails(db),
  // Each morning, the server errors since the last summary, as one email to Operations (lib/error-reports.mjs).
  errorReports: (db) => errorDigest(db),
  tombstones: (db) => enforceTombstones(db),
  // Rights-request jobs (rights-jobs.mjs): the automation that works a filed request —
  // deletions with their verification pass, access deliveries, corrections. Deliberately
  // not in SYNC_TASKS — this pass queues mail.
  rightsJobs: (db) => processRightsJobs(db),
  housekeeping: (db) => housekeeping(db),
  // Suspensions made on SPILL, and their lifting, go to Connect (contract §13). Until the intranet answers for the action
  // it refuses and they wait, as policy agreements do; SPILL's own suspension took effect when it was made. Before the feed,
  // so the account Connect switches off or on comes back in the same run.
  suspensions: async (db) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    await markAttempt(db, "intranet.suspend");
    const r = await pushSuspensions(db, suspendAccounts);
    await markSuccess(db, "intranet.suspend", { details: r });
    return r;
  },
  accounts: async (db, { manual = false } = {}) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    const st = await statusOf(db, "intranet.accounts");
    if (!manual && freshFeed(st)) return { skipped: "fresh enough" };
    return accountSync(db);
  },
  // The central disable cadence check (Phase 2, W7): access ends again for anyone
  // centrally disabled, so a session any path let through does not survive the sweep.
  centralDisable: (db) => sweepCentralDisables(db),
  // Photos people uploaded on SPILL, offered to Connect (contract §14, photos.mjs › pushUploads), before Connect's own
  // photos are fetched, so one Connect has just taken isn't fetched back. A Connect that can't take them yet leaves
  // them waiting on SPILL; the part never fails for it, so nothing else waits on photos.
  photoUploads: async (db) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    return pushUploads(db);
  },
  // Connect profile photos whose version the feed (or a sign-in) just moved (contract §14, domain/photos.mjs). Nothing
  // is asked until Connect sends versions, so a Connect without the action is never called. Once a day first, everyone's
  // version (photos.mjs › photoCatchUp), for the photos the feed never carried; Sync Now (`manual`) asks every time, so
  // what it reports is what Connect says now. Copy All Photos (`recopy`) then copies every one of them again (photoRecopy).
  photos: async (db, { manual = false, recopy = false } = {}) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    const st = await statusOf(db, "intranet.photos");
    const last = st && st.details && st.details.caughtUpAt;
    await markAttempt(db, "intranet.photos");
    const due = manual || recopy || !last || !(Date.now() - Date.parse(last) < CATCH_UP_MS);
    const caughtUp = due ? await photoCatchUp(db) : null;
    const queued = recopy ? await photoRecopy(db) : null;
    const r = { ...(queued === null ? {} : { queued }), ...(await photoSync(db)), ...(caughtUp ? { caughtUp, held: await photosHeld(db) } : {}) };
    await markSuccess(db, "intranet.photos", { details: { ...r, caughtUpAt: caughtUp ? new Date().toISOString() : last } });
    return r;
  },
  // Connect accounts for applicants whose forms are in (after the feed, so an account made elsewhere is seen first).
  connect: (db) => processConnect(db),
  resources: async (db, { manual = false } = {}) => {
    const st = await statusOf(db, "intranet.resources");
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    if (!manual && fresh(st)) return { skipped: "fresh enough" };
    return syncCatalog(db);
  },
  readiness: (db) => readinessWriteBack(db),
  // Agreements to the Badger SPILL AI Policy go to the intranet (contract §12). Until the intranet answers for
  // the action, it refuses and the agreements wait; nothing here blocks the rest of the sync.
  policy: async (db) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    await markAttempt(db, "intranet.policy");
    const r = await pushToIntranet(db, policyAcceptance);   // a refusal throws; runAll records it in its own transaction
    await markSuccess(db, "intranet.policy", { details: r });
    return r;
  },
  // Leadership appointments SPILL confirmed go to Connect (contract §16, domain/advancement-sync.mjs):
  // the outbox drains, each answer is recorded on the appointment, and a send reads as confirmed
  // only once Connect's own status echo carries the appointment. A campus whose roster is its own
  // has no Connect to send to, so the part stands aside there.
  appointments: async (db) => {
    if (missingFor("intranetSync").length || !usesConnect("roster")) return { skipped: "intranet not configured" };
    await markAttempt(db, "intranet.appointments");
    const r = await pushAppointments(db, { send: appointmentUpdate, status: (subjects) => accountStatus(db, subjects) });
    await markSuccess(db, "intranet.appointments", { details: r });
    return r;
  },
  // Leadership appointments, after the sync (domain/advancement-onboarding.mjs): the appointee is
  // told of the appointment, the onboarding requirements are assigned once Connect holds it, and
  // the appointment activates once its role has landed and been confirmed. Deliberately not in
  // SYNC_TASKS — the five-minute sync queues no mail, and this pass sends two notifications.
  advancement: (db) => advanceAppointments(db),
  // Leadership positions opening (domain/advancement-openings.mjs): when a position's
  // applications open, the people who recorded interest while it was closed are emailed
  // once per opening. Their Today prompt is computed from state and needs no pass.
  // Deliberately not in SYNC_TASKS — this pass queues mail.
  advancementOpenings: (db) => notifyAdvancementOpenings(db),
  // The AI Policy document itself (contract §12, policy-revisions-v1): kept word for word as Connect
  // publishes it, so a stale policy page is known and refused. A failed or refused fetch keeps the
  // last valid words and is recorded as not fresh; it never blocks the rest of the sync.
  policyDocument: async (db) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    await markAttempt(db, "intranet.policy_document");
    const r = await refreshPolicyDocument(db, () => policyDocument());
    await markSuccess(db, "intranet.policy_document", { details: r });
    return r;
  },
  // Membership's morning summary of new applications, unsubmitted uploads and old applicant sessions swept, anyone
  // not checked in some days after their training session marked as having missed it (applicants.mjs › markMissedTraining),
  // and anyone who applied while no training session was open invited to choose one now that sessions are
  // (applicants.mjs › inviteUnregisteredApplicants).
  // The digest not being due yet doesn't hide the missed sessions just marked: `skipped` only when neither did anything.
  applications: async (db) => {
    const digest = await dailyDigest(db);
    await sweepApplications(db);
    const missed = await markMissedTraining(db);
    const invites = await inviteUnregisteredApplicants(db);
    return digest.skipped && missed && missed.marked ? { digest: digest.skipped, missed, invites } : { ...digest, missed, invites };
  },
  training: async (db, { manual = false } = {}) => {
    if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
    const st = await statusOf(db, "intranet.training");
    if (!manual && fresh(st)) return { skipped: "fresh enough" };
    return syncTraining(db);
  },
};

/* NC-1 (ruled 21 November 2026; audit NETLIFY-DATABASE-COMPUTE-AUDIT-2026-12-03 §5): when the next
 * piece of scheduled work comes due, computed from the state this run just left. The candidates are
 * the moments a task's own work turns on: the assignment and practice decision and response
 * deadlines, those deadlines less the reminder offsets (a reminder is queued ahead of its
 * deadline), and the leases on mail a transport has claimed but not yet reported. There is no
 * floor: the floor was one send pace after the run, then (8 December 2026, idle-site rule) the
 * next 09:00 program-time boundary, and Nicholas's ruling later that day — the worker fully
 * on-demand — removed the scheduled wake entirely. When no event candidate stands, this returns
 * null: the note carries no moment, and the function's tick (netlify/functions/worker.mjs) stays
 * out of the database until a write anywhere in the portal moves the activity token and ends
 * the skip. Time-based work that is not an event candidate (the morning-seam tasks, the digests,
 * the interval sweeps) therefore waits for the next real event — a sign-in, a write, or a
 * request — which is the accepted cost of the ruling. An event candidate still wakes the worker
 * at its moment, exactly as before, and the note can only ever delay a wake, never lose one. */
export async function computeNextDue(db, now = new Date()) {
  const candidates = [];
  const rem = (await getSetting(db, "reminders", null)) || { decision_before_hours: 4, response_before_hours: 6 };
  const r = await db.query(
    `SELECT MIN(t) AS at FROM (
       SELECT decision_due_at AS t FROM assignments WHERE status = 'offered' AND decision_due_at IS NOT NULL
       UNION ALL SELECT response_due_at FROM assignments WHERE status = 'accepted' AND response_due_at IS NOT NULL
       UNION ALL SELECT decision_due_at FROM practice_attempts WHERE status = 'offered' AND decision_due_at IS NOT NULL
       UNION ALL SELECT response_due_at FROM practice_attempts WHERE status = 'accepted' AND response_due_at IS NOT NULL
       UNION ALL SELECT lease_until FROM outbound_messages WHERE status = 'claimed' AND lease_until IS NOT NULL
     ) t`);
  const at = r.rows[0] && r.rows[0].at ? new Date(r.rows[0].at).getTime() : null;
  if (at != null) {
    candidates.push(at);
    /* The reminder moment counts only while it is still ahead. Once it has passed, the run that
     * just finished has already queued that reminder, and the next thing due is the deadline
     * itself; a past moment left among the candidates would sit behind every later note and
     * keep the gate disengaged until the deadline. */
    const reminderAt = at - Math.max(Number(rem.decision_before_hours) || 0, Number(rem.response_before_hours) || 0) * 3600000;
    if (reminderAt > now.getTime()) candidates.push(reminderAt);
  }
  return candidates.length ? Math.min(...candidates) : null;
}

/* Leave the due note for the next tick, in Blobs, with the activity token as this run saw it.
 * Best-effort by design: a note that fails to write only costs the next tick its skip. */
export async function refreshDueNote(db, now = new Date()) {
  try {
    const nextDue = await computeNextDue(db, now);
    await note("worker-due", { nextDue, token: await activity() });
  } catch { /* the note is an optimisation; the run's own work already stands */ }
}

/* The tick's ending, settled together (NC-1): a finished run marks activity (lib/quiet.mjs),
 * and the mark writes a fresh token — which on its own would spoil the due note the run just
 * left, since the gate trusts a note only while its token is the live one. So the mark and the
 * note are settled in one place: when the token has not moved since the note was written
 * (nothing wrote during the run), the note is re-stamped with the token the mark leaves
 * behind, and the next tick can skip. A token that moved during the run keeps the note
 * spoiled, exactly as before. Only a completed run seals (seal: true); a run that threw
 * leaves its predecessor's note alone. Best-effort throughout: an unsealed note costs a wake. */
export async function finishRunNote({ seal = false } = {}) {
  let due = null, live;
  if (seal) {
    try { due = await noteOf("worker-due"); live = await activity(); } catch { due = null; }
  }
  await markActivity("worker");
  if (!due || live === undefined || String(due.token ?? null) !== String(live ?? null)) return;
  try {
    const after = await activity();
    if (after === undefined) return;
    await note("worker-due", { nextDue: due.nextDue, token: after });
  } catch { /* an unsealed note only costs a wake */ }
}

/* `manual`: Sync Now, pressed by someone (syncNow, below). `mark`: the Health line a finished run updates, none for a press. */
export async function runAll({ only = null, mark = "worker", manual = false } = {}) {
  const results = {};
  for (const [name, fn] of Object.entries(TASKS)) {
    if (only && !only.includes(name)) continue;
    const started = Date.now();
    try {
      results[name] = await tx((db) => fn(db, { manual }));
      if (name === "accounts") await moreAccounts(results[name], started);
    } catch (e) {
      results[name] = { error: e.code || e.message };
      // The task's own transaction rolled back, so the failure is recorded in a fresh one.
      const component = { accounts: "intranet.accounts", resources: "intranet.resources", readiness: "intranet.readiness", policy: "intranet.policy", suspensions: "intranet.suspend", training: "intranet.training", connect: "intranet.connect", photos: "intranet.photos", appointments: "intranet.appointments" }[name] || `worker.${name}`;
      try { await tx((db) => markFailure(db, component, e)); } catch { /* health bookkeeping must not stop the run */ }
    }
  }
  if (mark) await tx((db) => markSuccess(db, mark, { details: { ran: Object.keys(results) } }));
  /* The due note (NC-1, above): every finished run leaves the moment the next run is worth
   * waking for. The tick seals its note against its own activity mark (finishRunNote, below);
   * a Sync Now press cannot — the press is itself a portal action, and every action marks
   * activity after it — so the tick after a press runs in full once and seals its own. */
  await tx((db) => refreshDueNote(db));
  return results;
}

/* THE INTRANET SYNC (netlify/functions/sync.mjs): what SPILL shares with the intranet, kept in step every five
 * minutes whether or not the scheduler is on (accounts, resources and training sessions are fetched again once an hour). Accounts come in (who holds which SPILL role, which addresses),
 * the resource catalog and training sessions come in, each person's status and SSID go back, and the
 * leadership appointments SPILL has confirmed go out, confirmed only by Connect's own echo. Nothing
 * here queues mail: applicants' Connect accounts (which email them), reminders and notices wait for the
 * scheduler. Without the intranet's configuration it does nothing at all. */
export const SYNC_TASKS = ["suspensions", "accounts", "photoUploads", "photos", "resources", "readiness", "policy", "appointments", "training"];   // in the order TASKS runs them

export async function hourlySync({ budgetMs = 20000 } = {}) {
  if (missingFor("intranetSync").length) return { skipped: "intranet not configured" };
  const started = Date.now();
  const results = await runAll({ only: SYNC_TASKS, mark: "sync" });
  return await carryOn(results, started, budgetMs);
}

/* SYNC NOW (actions/admin.mjs › ops.sync.run, Operations › Health): what the next run would do, done now. With the
 * scheduler on, every task, as the five-minute worker runs them. With it off, the sync with Connect alone, as the
 * half-hourly sync runs it: the parts that queue mail (reminders, notices, Connect accounts for applicants, the morning
 * emails) and the scheduler's own upkeep wait for the scheduler, so a press never sends what the scheduler being off holds
 * back. Resources and training are fetched whatever their age, a big change goes back in one press as the half-hourly
 * sync sends it, and Health's lines for the scheduler and the half-hourly sync are left alone: a press is neither. */
export async function syncNow({ only = null, budgetMs = 20000 } = {}) {
  const scheduler = config().schedulerEnabled;
  const wanted = Object.keys(TASKS).filter((name) => !only || only.includes(name));
  const started = Date.now();
  const results = await runAll({ only: wanted.filter((name) => scheduler || SYNC_TASKS.includes(name)), mark: null, manual: true });
  await carryOn(results, started, budgetMs);
  if (!scheduler) for (const name of wanted) if (!SYNC_TASKS.includes(name)) results[name] = { skipped: "scheduler off" };
  return results;
}

/* A big change (a roster upload) can leave more statuses than one pass sends: carry on while there's time. */
async function carryOn(results, started, budgetMs) {
  let r = results.readiness;
  while (r && r.more && !r.error && Date.now() - started < budgetMs) {
    try {
      r = await tx((db) => readinessWriteBack(db));
      results.readiness.pushed += r.pushed || 0;
      results.readiness.more = !!r.more;
    } catch (e) {
      // Its transaction rolled back, so the failure is recorded in a fresh one, as runAll does.
      try { await tx((db) => markFailure(db, "intranet.readiness", e)); } catch { /* bookkeeping only */ }
      results.readiness.error = e.code || e.message;
      break;
    }
  }
  return results;
}
