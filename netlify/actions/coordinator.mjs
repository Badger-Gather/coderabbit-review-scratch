/* Response Coordinator, leadership, practice-review and membership actions. Each names the one
 * capability it needs; the domain functions re-check state under row locks. */

import * as override from "../lib/domain/case-override.mjs";
import { holding, mustHoldCase, mustHoldReview } from "../lib/domain/claims.mjs";
import { SpillError } from "../lib/errors.mjs";
import { caseEvent, audit, caseViewed } from "../lib/audit.mjs";
import { getSettings } from "../lib/settings.mjs";
import { addressForCase, identityStatus } from "../lib/identity.mjs";
import { tx, unlessMissing } from "../lib/db.mjs";
import { renderMessage } from "../lib/mail/queue.mjs";
import { viewMessage } from "../lib/mail/preview.mjs";
import { previewLogoSrc, showInPortal } from "../lib/mail/logo.mjs";
import { captureMail } from "../lib/testing.mjs";
import { head } from "../lib/content.mjs";
import { renderEmail } from "../../site/shared/render-email.mjs";
import * as cases from "../lib/domain/cases.mjs";
import * as asg from "../lib/domain/assignments.mjs";
import * as forms from "../lib/domain/forms.mjs";
import * as resp from "../lib/domain/responses.mjs";
import * as pkg from "../lib/domain/packages.mjs";
import * as questions from "../lib/domain/questions.mjs";
import * as lead from "../lib/domain/leadership.mjs";
import * as checkins from "../lib/domain/checkins.mjs";
import * as concerns from "../lib/domain/concerns.mjs";
import * as practice from "../lib/domain/practice.mjs";
import * as membership from "../lib/domain/membership.mjs";
import * as pauses from "../lib/domain/pauses.mjs";
import * as roster from "../lib/domain/roster.mjs";
import * as formUpload from "../lib/domain/form-upload.mjs";
import * as alumni from "../lib/domain/alumni.mjs";
import * as suspension from "../lib/domain/suspension.mjs";
import { coverage } from "../lib/domain/coverage.mjs";
import { testingOn, siteOrigin } from "../lib/testing-flag.mjs";
import { refuseIfBackup } from "../lib/sessions.mjs";
import * as inbound from "../lib/domain/inbound.mjs";
import { suggestionsForTopics, withRevisionData } from "../lib/domain/resources.mjs";
import { readinessFor } from "../lib/domain/readiness.mjs";
import { holdersOf } from "../lib/access.mjs";
import { reminderFor } from "../lib/domain/reminders.mjs";
import { requestFormsRedo, outstandingRedo, REDO_FORM_KEYS } from "../lib/domain/form-redo.mjs";
import { onboardingApplicants, knownSessions, progressRows, applicantProgress } from "../lib/domain/applicants.mjs";
import { listCases, queueRows, queueCounts } from "../lib/domain/case-list.mjs";
import { caseLastActions } from "../lib/last-action.mjs";
import { config } from "../lib/config.mjs";

const uuid = (v) => { const s = String(v || ""); if (!/^[0-9a-f-]{36}$/.test(s)) throw new SpillError("not_found", "not found", { status: 404 }); return s; };
import { statusOf } from "../lib/health.mjs";
import { TRANSPORT, SILENT_MINUTES } from "../lib/domain/alerts.mjs";

/* One page of a case's history in the coord.case reply (speed audit finding 5): the reply
 * used to carry every case_events row for the life of the case, re-bought on every reload.
 * The rest is one coord.caseHistory call away, and historyTotal says how many there are. */
const HISTORY_PAGE = 100;

async function caseDetail(db, caseId) {
  const c = (await db.query(`SELECT c.*, p.name AS coordinator_name FROM cases c LEFT JOIN people p ON p.id = c.current_coordinator WHERE c.id = $1`, [caseId])).rows[0];
  if (!c) throw new SpillError("case.not_found", "not found", { status: 404 });
  const messages = (await db.query(`SELECT kind, version, body, reviewed_for_identifiers, created_at FROM case_messages WHERE case_id = $1 ORDER BY kind, version`, [caseId])).rows;
  const assignments = (await db.query(
    `SELECT a.*, p.name AS supporter_name, p.preferred_name AS supporter_preferred, ap.name AS approved_by_name
       FROM assignments a JOIN people p ON p.id = a.person_id LEFT JOIN people ap ON ap.id = a.approved_by
      WHERE a.case_id = $1 ORDER BY a.slot, a.created_at`, [caseId])).rows;
  const responses = (await db.query(
    `SELECT r.*, rp.name AS reviewed_by_name, sp.name AS submitted_by_name FROM responses r
       LEFT JOIN people rp ON rp.id = r.reviewed_by LEFT JOIN people sp ON sp.id = r.submitted_by
      WHERE r.case_id = $1 ORDER BY r.assignment_id NULLS LAST, r.version`, [caseId])).rows;
  const recs = (await db.query(
    `SELECT DISTINCT ON (s.assignment_id) s.assignment_id, s.items, s.version FROM recommendation_sets s JOIN assignments a ON a.id = s.assignment_id
      WHERE a.case_id = $1 ORDER BY s.assignment_id, s.version DESC`, [caseId])).rows;
  for (const r of recs) r.items = await withRevisionData(db, r.items);
  const packages = (await db.query(`SELECT fp.*, p.name AS approved_by_name FROM final_packages fp LEFT JOIN people p ON p.id = fp.approved_by WHERE fp.case_id = $1 ORDER BY version DESC LIMIT 5`, [caseId])).rows;
  const current = packages.find((p) => ["draft", "approved", "queued", "sent"].includes(p.status));
  const outbound = (await db.query(
    `SELECT id, display_id, kind, status, recipient_kind, created_at, not_before, sent_at, attempts, last_error, suppressed_reason, delivery_status, delivery_detail, is_test, assignment_id
       FROM outbound_messages WHERE case_id = $1 ORDER BY created_at`, [caseId])).rows;
  const historyRows = (await db.query(`SELECT e.id, e.event, e.at, e.details, e.actor_kind, p.name AS actor FROM case_events e LEFT JOIN people p ON p.id = e.actor_id WHERE e.case_id = $1 ORDER BY e.id LIMIT ${HISTORY_PAGE + 1}`, [caseId])).rows;
  const historyHasMore = historyRows.length > HISTORY_PAGE;
  const history = historyHasMore ? historyRows.slice(0, HISTORY_PAGE) : historyRows;
  const historyTotal = historyHasMore ? (await db.query(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1`, [caseId])).rows[0].n : history.length;
  // The topics list rides in this reply (speed audit finding 5): the case screen used to fetch
  // coord.topics separately, and a second time on a screened case.
  const topics = (await db.query(`SELECT key, label, active FROM topics ORDER BY sort_order, label`)).rows;
  const triage = (await db.query(`SELECT t.id, t.kind, t.body, t.status, t.restricted, t.created_at, t.resolution, COALESCE(c.is_test, FALSE) AS is_test FROM triage_items t LEFT JOIN cases c ON c.id = t.case_id WHERE t.case_id = $1 ORDER BY t.created_at`, [caseId])).rows;
  const exceptions = (await db.query(`SELECT id, classification, status, reason, body_text, received_at, assignment_id, is_test FROM inbound_messages WHERE case_id = $1 AND status = 'exception' ORDER BY received_at`, [caseId])).rows;
  const s = await getSettings(db, ["leadership.urgent_help_url", "matching.initial_offers"]);
  // A scenario case carries its scenario on a case_events marker (ops/scenarios.mjs › mark,
  // event "scenario_seeded"); the case page names it in a pill beside the SPILL ID. A test case
  // without the marker — the two base fictional SPILLs, a hand-made test case — has no scenario
  // name to show, so it gets none.
  let scenario = null;
  if (c.is_test && await testingOn(db)) {
    // The marker is looked up on its own now that history arrives a page at a time: a long
    // case's marker can sit beyond the first page.
    const mark = (await db.query(`SELECT details FROM case_events WHERE case_id = $1 AND event = 'scenario_seeded' ORDER BY id LIMIT 1`, [caseId])).rows[0];
    const det = mark && (typeof mark.details === "string" ? JSON.parse(mark.details) : mark.details);
    if (det && det.scenario) {
      const { scenarioById } = await import("../../ops/scenarios.mjs");
      const def = scenarioById(det.scenario);
      scenario = { id: det.scenario, name: def ? def.name : null, verifies: def ? def.verifies || null : null, workflow: def ? def.workflow || null : null, guide: def ? def.guide || null : null, viewAs: def ? def.viewAs || null : null };
    }
  }
  return {
    case: { id: c.id, spillId: c.spill_id, status: c.status, stage: await cases.caseStage(db, c), version: c.version, receivedAt: c.received_at,
      urgency: c.urgency, primaryTopic: c.primary_topic, secondaryTopic: c.secondary_topic, screenedAt: c.screened_at, flaggedAt: c.flagged_at,
      coordinator: c.current_coordinator ? { id: c.current_coordinator, name: c.coordinator_name, since: c.coordinator_since } : null,
      finalSentAt: c.final_sent_at, closedAt: c.closed_at, isTest: c.is_test,
      junk: c.status === "junk" ? { reason: c.junk_reason, note: c.junk_note || "", at: c.junked_at } : null, identity: await identityStatus(db, caseId) },
    scenario,
    original: (messages.find((m) => m.kind === "original") || {}).body || "",
    screened: messages.filter((m) => m.kind === "screened").pop() || null,
    assignments: assignments.map((a) => ({ id: a.id, assignmentId: a.assignment_id, personId: a.person_id, supporter: a.supporter_preferred || a.supporter_name,
      ssid: a.ssid, slot: a.slot, type: a.type, status: a.status, rank: a.rank, reasons: a.match_reasons, approvedBy: a.approved_by_name,
      offerSentAt: a.offer_sent_at, decisionDueAt: a.decision_due_at, responseHours: a.response_hours, windowKind: a.window_kind,
      acceptedAt: a.accepted_at, responseDueAt: a.response_due_at, deadlineChanges: a.deadline_changes, replacesId: a.replaces_id, version: a.version,
      lastActionAt: a.updated_at })),
    responses: responses.map((r) => ({ id: r.id, assignmentId: r.assignment_id, version: r.version, body: r.body, source: r.source, submittedAt: r.submitted_at,
      late: r.late, reviewStatus: r.review_status, reviewNote: r.review_note, reviewedBy: r.reviewed_by_name, submittedBy: r.submitted_by_name })),
    recommendations: recs,
    package: current ? await pkg.packageView(db, current.id).then((v) => ({ ...v, approvedBy: current.approved_by_name })) : null,
    previousApproval: (() => {
      const prev = packages.find((p) => p.status === "superseded" && p.approved_at);
      return prev && (!current || !current.approved_at || new Date(prev.approved_at) > new Date(current.approved_at || 0))
        ? { version: prev.version, approvedBy: prev.approved_by_name, approvedAt: prev.approved_at } : null;
    })(),
    outbound, history, historyTotal, historyHasMore, topics, triage, exceptions,
    questions: await unlessMissing(db, () => questions.forCase(db, caseId), [], "case_questions"),
    checkins: await unlessMissing(db, () => checkins.forCase(db, caseId), [], "case_checkins"),
    suggestions: await suggestionsForTopics(db, [c.primary_topic, c.secondary_topic]),
    settings: { initialOffers: s["matching.initial_offers"] },
  };
}

/* One of a case's emails, opened from its Messages and History list (coord.email): what the
 * pop-up shows. A Development Mode email was caught whole in the test mailbox — that copy is
 * the email exactly as it was rendered. An email still waiting (queued or held) has not gone
 * out; it is drawn from what is stored, the way Held Mail is looked at (mail/preview.mjs ›
 * viewMessage, private links as placeholders). An email that has been claimed has no body to
 * show: at claim the body went to the mail service alone and only the subject was kept
 * (mail/queue.mjs › claim), so the answer carries the subject and no body, and the pop-up
 * says the body was not kept. No address is ever returned: the screen names the recipient
 * from the case, as the list does. */
async function caseEmail(db, caseId, messageId) {
  const testing = await testingOn(db);
  // While Development Mode is on, anything queued is caught first, so the mailbox is current.
  if (testing) await captureMail();
  const msg = (await db.query(`SELECT * FROM outbound_messages WHERE id = $1 AND case_id = $2`, [String(messageId || ""), caseId])).rows[0];
  if (!msg) throw new SpillError("email.not_found", "not found", { status: 404 });
  const base = { id: msg.display_id || msg.id, kind: msg.kind, status: msg.status, sentAt: msg.sent_at };
  if (testing) {
    const box = (await db.query(`SELECT subject, html FROM test_mailbox WHERE message_id = $1`, [msg.id])).rows[0];
    if (box) return { ...base, subject: box.subject, html: showInPortal(box.html) };
  }
  if (msg.status === "queued" || msg.status === "held") {
    // The drawing runs in a transaction of its own (it renders inside a savepoint it rolls
    // back); the action itself runs outside one, below, so the catch above could open its.
    const drawn = await tx((d) => viewMessage(d, msg));
    return { ...base, subject: drawn.subject, html: drawn.html };
  }
  return { ...base, subject: msg.subject || null, html: null };
}

/* Whether replies are being filed at all, from the Mail Transport's check-ins — the same source
 * the alerts reason from (lib/domain/alerts.mjs): the transport reads the SPILL mailbox on the
 * same runs it claims mail, so a claim check-in inside SILENT_MINUTES means the channel is live.
 * The transport's own `.inbound` mark cannot say this: it advances only when a reply is actually
 * filed, so a quiet-but-connected mailbox and a dead one look the same there. Where the mail
 * transport is the local sink there are no check-ins by design, and no inbox is read: not live.
 * The Replies & Exceptions empty states say which, in words, instead of "n/a". */
async function replyChannelLive(db) {
  if (config().mailTransport !== "apps_script") return false;
  const st = await statusOf(db, TRANSPORT);
  const last = st && st.last_success_at;
  return !!last && (Date.now() - new Date(last).getTime()) < SILENT_MINUTES * 60000;
}

export const coordinatorActions = {
  /* ---------------- queue and case ---------------- */
  "coord.queue": {
    auth: "staff", perm: "case.queue", write: false,
    async run({ db, body }) {
      const tab = String(body.tab || "active");
      /* The rows are projected from the one canonical case list (case-list.mjs › listCases,
       * queueRows) — the same read Today's case items and counts come from, so the queue
       * and Today cannot disagree about a SPILL's stage, coordinator, clocks or lateness.
       * The overdue value behind the Late marker and the Overdue tab, the wait deadlines
       * filled from the aging alerts' thresholds, and the Final Responses / Overdue
       * narrowings all live with that list now; this action keeps only the tab choice.
       * Every tab's count rides along from the same read (queueCounts), so the rail's
       * badges are the lists' own sizes, not a second read that could drift. */
      const all = await listCases(db);
      return { cases: queueRows(all, tab), counts: queueCounts(all) };
    },
  },
  "coord.case": { auth: "staff", perm: "case.read", write: false, async run({ db, principal, session, body }) {
    const out = await caseDetail(db, body.caseId);
    /* Each assignment's reminder state, decided in the one place (domain/reminders.mjs > reminderFor):
     * the case page nudges into Mail > Reminders, or shows why a reminder is held back - it never
     * sends one itself (the reminders combine, 3 December 2026). */
    if (principal.has("case.dispatch")) {
      for (const a of out.assignments) {
        if (["offered", "accepted", "revision_requested"].includes(a.status)) a.reminder = await reminderFor(db, principal, "assignment", a.id);
      }
    }
    await caseViewed(db, body.caseId, { principal, session, via: "coordinator" });
    return out;
  } },
  /* One email from a case's Messages and History list, opened to read: caseEmail above. The
   * same capability as the case itself; the message must belong to the case named. tx: false
   * for the reason testing.mailbox is: the catch-up (captureMail) opens a transaction of its
   * own, which cannot start inside this request's — on a single-connection database it would
   * wait for ever. */
  "coord.email": { auth: "staff", perm: "case.read", write: false, tx: false, async run({ db, body }) {
    return { email: await caseEmail(db, body.caseId, body.messageId) };
  } },
  "coord.topics": { auth: "staff", perm: "case.read", write: false, async run({ db }) { return { topics: (await db.query(`SELECT key, label, active FROM topics ORDER BY sort_order, label`)).rows }; } },
  /* The rest of a case's history, a page at a time, after the page coord.case already sent
   * (speed audit finding 5). Same capability as the case itself; viewing was already recorded
   * by coord.case, so this records nothing. */
  "coord.caseHistory": { auth: "staff", perm: "case.read", write: false, async run({ db, body }) {
    const after = Number(body.afterId) || 0;
    const rows = (await db.query(`SELECT e.id, e.event, e.at, e.details, e.actor_kind, p.name AS actor FROM case_events e LEFT JOIN people p ON p.id = e.actor_id WHERE e.case_id = $1 AND e.id > $2 ORDER BY e.id LIMIT ${HISTORY_PAGE + 1}`, [body.caseId, after])).rows;
    return { history: rows.slice(0, HISTORY_PAGE), historyHasMore: rows.length > HISTORY_PAGE };
  } },

  /* Routine coordinator access to the submitter's address — shown only on request, and recorded. */
  "coord.identity": {
    auth: "staff", perm: "case.identity",
    async run({ db, principal, body }) {
      let address = null, outcome = "shown";
      try { address = await addressForCase(db, body.caseId); } catch (e) { if (e.code === "identity.purged") outcome = "purged"; else throw e; }
      await db.query(`INSERT INTO identity_reveals (case_id, revealed_by, role, outcome) VALUES ($1,$2,'response_coordinator',$3)`, [body.caseId, principal.personId, outcome]);
      await caseEvent(db, body.caseId, "submitter_email_viewed", { actorId: principal.personId, details: { outcome } });
      if (outcome === "purged") throw new SpillError("identity.purged", "Identity mapping purged");
      return { address };
    },
  },

  "coord.screen": { auth: "staff", perm: "case.screen", async run({ db, principal, body }) { const c = await cases.saveScreening(db, principal, { caseId: body.caseId, version: body.version, urgency: body.urgency, primaryTopic: body.primaryTopic, secondaryTopic: body.secondaryTopic, screenedText: body.screenedText, reviewed: body.reviewed, autofill: body.autofill }); return { version: c.version }; } },
  "coord.clear": { auth: "staff", perm: "case.screen", async run({ db, principal, body }) { const c = await cases.clearCase(db, principal, { caseId: body.caseId, version: body.version }); return { version: c.version }; } },
  "coord.flag": { auth: "staff", perm: "case.flag", async run({ db, principal, body }) { return await cases.flagCase(db, principal, { caseId: body.caseId, version: body.version, reason: body.reason, urgency: body.urgency }); } },
  "coord.junk": { auth: "staff", perm: "case.screen", previewMail: true, async run({ db, principal, body }) { return await override.junk(db, principal, { caseId: body.caseId, version: body.version, reason: body.reason, note: body.note, override: body.override }); } },
  "coord.junkPlan": { auth: "staff", perm: "case.screen", write: false, async run({ db, body }) { return await override.plan(db, body.caseId); } },
  "coord.reopen": { auth: "staff", perm: "case.screen", previewMail: true, async run({ db, principal, body }) { return await override.reopenScreening(db, principal, { caseId: body.caseId, version: body.version, override: body.override }); } },
  "coord.unjunk": { auth: "staff", perm: "case.screen", async run({ db, principal, body }) { const c = await cases.restoreJunk(db, principal, { caseId: body.caseId, version: body.version }); return { version: c.version }; } },
  "coord.claim": { auth: "staff", perm: "case.claim", async run({ db, principal, body }) { const c = await cases.setCoordinator(db, principal, { caseId: body.caseId, version: body.version, personId: body.personId === undefined ? principal.personId : body.personId }); return { version: c.version }; } },
  // Whoever can take SPILLs as coordinator now (access.mjs › holdersOf), so a master admin's changes to the roles apply.
  "coord.coordinators": { auth: "staff", perm: "case.claim", write: false, async run({ db }) { return { people: (await holdersOf(db, "case.claim")).map((p) => ({ id: p.id, name: p.name, title: p.title })) }; } },

  // Supporters › Coverage: who can take an offer each day for four weeks, from the away dates (domain/coverage.mjs).
  // Whoever sends offers (case.match) and the Associate Directors (roles.confirm); names only, never an address.
  "coord.coverage": { auth: "staff", perm: ["case.match", "roles.confirm"], write: false, async run({ db }) { return await coverage(db); } },
  "coord.recommend": { auth: "staff", perm: "case.match", write: false, async run({ db, body }) { return await asg.recommend(db, body.caseId, { manual: !!body.manual }); } },
  /* One candidate's filed forms, for the View Form link on the Offer to Supporters list: the
   * same permission as the list itself, read-only, and scoped to that list — the person must
   * be a candidate on the case named, so the permission alone cannot pull up the forms of
   * anyone the screen never showed. Test responses follow the site's testing rule, as they do
   * in the Form Answers view. */
  "coord.personForms": { auth: "staff", perm: "case.match", write: false, async run({ db, body }) {
    const personId = uuid(body.personId);
    const rec = await asg.recommend(db, uuid(body.caseId), { manual: true });
    if (!rec.candidates.some((c) => c.personId === personId)) throw new SpillError("not_found", "not found", { status: 404 });
    const found = await forms.personForms(db, personId, { includeTest: await testingOn(db) });
    return { forms: found.map((f) => ({ key: f.key, title: f.def ? f.def.title : null, submittedAt: f.response ? f.response.submitted_at : null,
      answers: f.response ? f.response.answers : null, def: f.def, currentDef: f.currentDef || null, redo: f.redo ? { by: f.redo.by, at: f.redo.at } : null,
      files: (f.files || []).map((x) => ({ id: x.id, name: x.name })) })) };
  } },
  /* Ask a supporter to fill in a matching form again (domain/form-redo.mjs): the pop-up's own
   * permission, case.match. It emails the supporter, so the send is previewed first like every
   * coordinator send; a form already under a request is a no-op and sends nothing. */
  "coord.formsRedo": {
    auth: "staff", perm: "case.match", previewMail: true,
    async run({ db, principal, body }) {
      const formKey = String(body.formKey || "");
      if (!REDO_FORM_KEYS.includes(formKey)) throw new SpillError("request.invalid", "unknown form", { status: 400 });
      return await requestFormsRedo(db, principal, { personIds: [uuid(body.personId)], formKeys: [formKey] });
    },
  },
  /* The same ask for a picked list of supporters, both forms at once (the Membership list's bulk
   * action): one email per supporter naming the forms that action newly asked for. */
  "coord.formsRedoBulk": {
    auth: "staff", perm: "case.match", previewMail: true,
    async run({ db, principal, body }) {
      const ids = [...new Set((Array.isArray(body.personIds) ? body.personIds : []).map((x) => uuid(x)))].slice(0, 200);
      if (!ids.length) throw new SpillError("request.invalid", "nobody picked", { status: 400 });
      return await requestFormsRedo(db, principal, { personIds: ids, formKeys: REDO_FORM_KEYS });
    },
  },
  "coord.propose": { auth: "staff", perm: "case.match", async run({ db, principal, body }) { const r = await asg.propose(db, principal, { caseId: body.caseId, version: body.version, personIds: body.personIds, manual: !!body.manual }); return { created: r.created.map((a) => a.assignment_id), createdIds: r.created.map((a) => a.id), version: r.version, shortage: r.shortage }; } },
  "coord.withdraw": { auth: "staff", perm: "case.match", async run({ db, principal, body }) { await asg.withdrawProposal(db, principal, { assignmentId: body.assignmentId }); return {}; } },
  "coord.approveDispatch": { auth: "staff", perm: "case.dispatch", previewMail: true, async run({ db, principal, body }) { return await asg.approveDispatch(db, principal, { caseId: body.caseId, version: body.version, assignmentIds: body.assignmentIds }); } },
  "coord.cancelAssignment": { auth: "staff", perm: "case.dispatch", previewMail: true, async run({ db, principal, body }) { await asg.cancel(db, principal, { assignmentId: body.assignmentId, notify: !!body.notify }); return {}; } },
  "coord.resendOffer": { auth: "staff", perm: "case.dispatch", async run({ db, principal, body }) { await asg.resendFailed(db, principal, { assignmentId: body.assignmentId }); return {}; } },
  "coord.changeDeadline": { auth: "staff", perm: "case.dispatch", previewMail: true, async run({ db, principal, body }) { await asg.changeDeadline(db, principal, { assignmentId: body.assignmentId, which: body.which, newDue: body.newDue }); return {}; } },

  // A Student Supporter's question about this SPILL (lib/domain/questions.mjs): whoever manages its offers answers, claimed or not.
  "coord.question.answer": { auth: "staff", perm: "case.dispatch", previewMail: true, async run({ db, principal, body }) { return await questions.answer(db, principal, { questionId: body.questionId, answer: body.answer }); } },

  "coord.review.approve": { auth: "staff", perm: "case.review", async run({ db, principal, body }) { await resp.approveResponse(db, principal, { responseId: body.responseId }); return {}; } },
  "coord.review.revise": { auth: "staff", perm: "case.review", previewMail: true, async run({ db, principal, body }) { await resp.requestRevision(db, principal, { responseId: body.responseId, feedback: body.feedback }); return {}; } },
  "coord.review.notUsable": { auth: "staff", perm: "case.review", async run({ db, principal, body }) { await resp.markNotUsable(db, principal, { responseId: body.responseId }); return {}; } },
  "coord.review.edit": { auth: "staff", perm: "case.review", async run({ db, principal, body }) { const r = await resp.coordinatorEdit(db, principal, { responseId: body.responseId, body: body.body }); return { responseId: r.id }; } },
  "coord.response.add": { auth: "staff", perm: "case.review", async run({ db, principal, body }) { const r = await resp.addCoordinatorResponse(db, principal, { caseId: body.caseId, body: body.body }); return { responseId: r.id }; } },

  "coord.package.compose": { auth: "staff", perm: "case.package", async run({ db, principal, body }) { const p = await pkg.compose(db, principal, { caseId: body.caseId, version: body.version, responseIds: body.responseIds, resources: body.resources }); return { packageId: p.id, contentHash: p.content_hash, version: p.version }; } },
  "coord.package.preview": {
    auth: "staff", perm: "case.package", write: false,
    async run({ db, principal, body }) {
      const v = await pkg.packageView(db, body.packageId);
      const c = (await db.query(`SELECT spill_id FROM cases WHERE id = $1`, [v.pkg.case_id])).rows[0];
      const emailData = (await db.query(`SELECT data FROM content_versions WHERE scope = 'email' AND version = $1`, [v.pkg.email_version])).rows[0].data;
      const themeData = (await db.query(`SELECT data FROM content_versions WHERE scope = 'theme' AND version = $1`, [v.pkg.theme_version])).rows[0].data;
      const origin = await siteOrigin(db);
      const email = renderEmail({ templateKey: "final_response", emailData, themeData, origin, logoSrc: previewLogoSrc(),
        vars: { reference: "(assigned when sent)", spill_id: c.spill_id, private_link: `${origin}/response/#t=preview-only`, feedback_link: `${origin}/response/#t=preview-only&s=feedback`, link_expiry_days: "30",
          new_spill_link: `${origin}/`, sent_date: "(the day it is sent)" },
        data: { responses: v.responses.map((r) => ({ body: r.body })), resources: v.resources } });
      return { contentHash: v.pkg.content_hash, previewToken: pkg.previewProof(principal, v.pkg), status: v.pkg.status, email: { subject: email.subject, html: email.html, text: email.text }, web: { responses: v.responses, resources: v.resources } };
    },
  },
  "coord.package.approve": { auth: "staff", perm: "case.package", async run({ db, principal, body }) { await pkg.approve(db, principal, { packageId: body.packageId, contentHash: body.contentHash, caseVersion: body.version, previewToken: body.previewToken }); return {}; } },
  "coord.package.send": { auth: "staff", perm: "case.send", previewMail: true, async run({ db, principal, body }) { await pkg.send(db, principal, { packageId: body.packageId, caseVersion: body.version, cancel: body.cancel, acknowledgeOutstanding: !!body.acknowledgeOutstanding }); return {}; } },
  "coord.package.abandon": { auth: "staff", perm: "case.send", async run({ db, principal, body }) { await pkg.abandonFailedSend(db, principal, { caseId: body.caseId, version: body.version }); return {}; } },
  "coord.package.retry": { auth: "staff", perm: "case.send", async run({ db, principal, body }) { await pkg.retryFailedSend(db, principal, { caseId: body.caseId, version: body.version }); return {}; } },
  "coord.package.alertOps": { auth: "staff", perm: "case.send", async run({ db, principal, body }) { return await pkg.alertOperations(db, principal, { caseId: body.caseId, version: body.version }); } },
  "coord.close": { auth: "staff", perm: "case.send", async run({ db, principal, body }) { await pkg.closeCase(db, principal, { caseId: body.caseId, version: body.version }); return {}; } },
  /* Recording a Supporter check-in is deliberately not case work: the SPILL is closed, so
   * there is nothing to hold, and any Coordinator or leadership reviewer may record it —
   * cover is the point of a prompt that outlives the close. Listed in CLAIM_EXEMPT. */
  "coord.checkin.record": { auth: "staff", perm: ["case.claim", "leadership.act"], async run({ db, principal, body }) { return await checkins.recordCheckin(db, principal, { checkinId: body.checkinId }); } },

  "coord.triage": {
    auth: "staff", perm: "case.triage", write: false,
    async run({ db, principal }) {
      // Restricted items (mail about a flagged SPILL) are leadership's: anyone without
      // leadership.read neither reads nor resolves them (WF-6), as Today already separates them.
      const canRestricted = principal.has("leadership.read");
      const triage = (await db.query(`SELECT t.id, t.kind, t.body, t.status, t.restricted, t.created_at, c.spill_id, c.id AS case_id, COALESCE(c.is_test, FALSE) AS is_test FROM triage_items t LEFT JOIN cases c ON c.id = t.case_id WHERE t.status <> 'resolved' ORDER BY t.created_at`)).rows
        .filter((t) => canRestricted || !t.restricted);
      const exceptions = (await db.query(
        `SELECT i.id, i.classification, i.reason, i.body_text, i.received_at, i.subject, c.spill_id, c.id AS case_id, a.assignment_id, a.id AS assignment_uuid, pa.practice_id,
                (i.is_test OR COALESCE(c.is_test, FALSE)) AS is_test
           FROM inbound_messages i LEFT JOIN cases c ON c.id = i.case_id LEFT JOIN assignments a ON a.id = i.assignment_id LEFT JOIN practice_attempts pa ON pa.id = i.practice_attempt_id
          WHERE i.status = 'exception' ORDER BY i.received_at`)).rows;
      return { triage, exceptions, replyChannelLive: await replyChannelLive(db) };
    },
  },
  "coord.triage.resolve": {
    auth: "staff", perm: "case.triage",
    async run({ db, principal, body }) {
      const item = (await db.query(`SELECT restricted FROM triage_items WHERE id = $1`, [body.id])).rows[0];
      if (item && item.restricted && !principal.has("leadership.read")) {
        throw new SpillError("perm.denied", "restricted items are resolved by leadership", { status: 403 });
      }
      const r = await db.query(`UPDATE triage_items SET status = 'resolved', resolved_by = $2, resolved_at = NOW(), resolution = $3 WHERE id = $1 AND status <> 'resolved' RETURNING case_id`, [body.id, principal.personId, String(body.resolution || "").slice(0, 500)]);
      if (!r.rows.length) throw new SpillError("request.invalid", "not open");
      if (r.rows[0].case_id) await caseEvent(db, r.rows[0].case_id, "triage_resolved", { actorId: principal.personId });
      return {};
    },
  },
  "coord.inbound.resolve": { auth: "staff", perm: "inbound.resolve", async run({ db, principal, body }) { await inbound.resolveException(db, principal, { inboundId: body.id, action: body.resolution, assignmentId: body.assignmentId }); return {}; } },

  /* Explicit topic → catalog category mapping (no inferred taxonomy). */
  "coord.topicMap": { auth: "staff", perm: "resources.map", write: false, async run({ db }) { return { map: (await db.query(`SELECT topic_key, category, checked_by_default FROM topic_resource_map ORDER BY topic_key, category`)).rows }; } },
  "coord.topicMap.save": {
    auth: "staff", perm: "resources.map",
    async run({ db, principal, body }) {
      const topic = String(body.topic || "");
      const cats = [...new Set((body.categories || []).map((c) => String(c).slice(0, 60)).filter(Boolean))].slice(0, 12);
      // Which of the saved categories start out selected in a review. A save that names no
      // defaults (a screen from before the flag existed) keeps every category checked by
      // default, the behaviour those rows have always had.
      const named = Array.isArray(body.defaultChecked) ? new Set(body.defaultChecked.map((c) => String(c).slice(0, 60))) : null;
      const isDefault = (c) => (named ? named.has(c) : true);
      if (!(await db.query(`SELECT 1 FROM topics WHERE key = $1`, [topic])).rows.length) throw new SpillError("request.invalid", "unknown topic");
      await db.query(`DELETE FROM topic_resource_map WHERE topic_key = $1`, [topic]);
      for (const c of cats) await db.query(`INSERT INTO topic_resource_map (topic_key, category, checked_by_default, updated_by) VALUES ($1,$2,$3,$4)`, [topic, c, isDefault(c), principal.personId]);
      await audit(db, { actorId: principal.personId, action: "resources.topic_map", targetType: "topic", targetId: topic, details: { categories: cats, defaultChecked: cats.filter(isDefault) } });
      return {};
    },
  },
  "coord.topic.add": {
    auth: "staff", perm: "case.screen",
    async run({ db, principal, body }) {
      const label = String(body.label || "").trim().slice(0, 120);
      const key = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      if (!key) throw new SpillError("request.invalid", "label required");
      await db.query(`INSERT INTO topics (key, label) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET active = TRUE`, [key, label]);
      await audit(db, { actorId: principal.personId, action: "topics.add", targetType: "topic", targetId: key });
      return { key };
    },
  },

  /* A fictional test SPILL for end-to-end checks with designated test addresses. */
  "coord.testCase": {
    auth: "staff", perm: "settings.workflow", tx: false,
    async run({ body, principal }) {
      const list = (await import("../lib/settings.mjs")).getSetting;
      return await tx(async (db) => {
        const recips = (await list(db, "mail.test_recipients", [])) || [];
        const pick = recips.find((r) => r.key === body.recipientKey) || recips[0];
        if (!pick) throw new SpillError("mail.no_test_recipients", "no test recipients");
        const message = String(body.message || "This is a fictional test SPILL created by an operator to check the workflow end to end. It is not a real message.").slice(0, 4000);
        const r = await cases.recordIntake(db, { address: pick.email, message, nonce: null, isTest: true });
        await audit(db, { actorId: principal.personId, action: "case.test_created", targetType: "case", targetId: r.caseId });
        return { spillId: r.spillId, caseId: r.caseId };
      });
    },
  },

  /* ---------------- leadership ---------------- */
  "lead.list": { auth: "staff", perm: "leadership.read", write: false, async run({ db }) { return { reviews: await lead.list(db) }; } },
  "lead.log": { auth: "staff", perm: "leadership.read", write: false, async run({ db }) { return { entries: await lead.escalationLog(db) }; } },
  /* Confidential concerns (lib/domain/concerns.mjs): leadership's alone. concern.read and
   * concern.act are fixed to the Associate Director's set in permissions.mjs, so no permission
   * change can widen this door to a Coordinator role. */
  "concern.list": { auth: "staff", perm: "concern.read", write: false, async run({ db }) { return { concerns: await concerns.list(db) }; } },
  "concern.handle": { auth: "staff", perm: "concern.act", async run({ db, principal, body }) { return await concerns.markHandled(db, principal, { concernId: body.concernId, version: body.version }); } },
  "lead.case": { auth: "staff", perm: "leadership.read", write: false, async run({ db, principal, session, body }) {
    const out = await lead.detail(db, body.caseId);
    out.checkins = await unlessMissing(db, () => checkins.forCase(db, body.caseId), [], "case_checkins");
    await caseViewed(db, body.caseId, { principal, session, via: "leadership" });
    return out;
  } },
  "lead.reviewers": { auth: "staff", perm: "leadership.read", write: false, async run({ db }) { return { people: (await holdersOf(db, "leadership.act")).map((p) => ({ id: p.id, name: p.name })) }; } },
  "lead.assign": { auth: "staff", perm: "leadership.act", async run({ db, principal, body }) { await lead.assignReviewer(db, principal, { caseId: body.caseId, version: body.version, personId: body.personId || principal.personId }); return {}; } },
  "lead.consult": { auth: "staff", perm: "leadership.act", async run({ db, principal, body }) { await lead.recordConsult(db, principal, { caseId: body.caseId, version: body.version, status: body.status, at: body.at, contact: body.contact, outcome: body.outcome }); return {}; } },
  "lead.socOpened": { auth: "staff", perm: "leadership.act", async run({ db, principal, body }) { await lead.socLinkOpened(db, principal, { caseId: body.caseId }); return {}; } },
  "lead.soc": { auth: "staff", perm: "leadership.act", async run({ db, principal, body }) { await lead.recordSoc(db, principal, { caseId: body.caseId, version: body.version, status: body.status, note: body.note }); return {}; } },
  "lead.reveal": { auth: "staff", perm: "leadership.reveal", async run({ db, principal, body }) { return { address: await lead.revealEmail(db, principal, { caseId: body.caseId }) }; } },
  "lead.close": { auth: "staff", perm: "leadership.act", async run({ db, principal, body }) { await lead.close(db, principal, { caseId: body.caseId, version: body.version, disposition: body.disposition, note: body.note }); return {}; } },

  /* ---------------- practice: sending and review ---------------- */
  "practice.options": { auth: "staff", perm: "practice.send", write: false, async run({ db }) { return await practice.options(db); } },
  "practice.preview": { auth: "staff", perm: "practice.send", write: false, async run({ db, body }) { return await practice.preview(db, body); } },
  "practice.send": { auth: "staff", perm: "practice.send", async run({ db, principal, body }) { return await practice.sendCommand(db, { ...body, actorId: principal.personId, source: "portal" }); } },
  "practice.pending": {
    auth: "staff", perm: "practice.send", write: false,
    async run({ db, body }) {
      const p = (await db.query(`SELECT * FROM pending_commands WHERE command_id = $1`, [body.commandId])).rows[0];
      if (!p) throw new SpillError("not_found", "no such request", { status: 404 });
      const preview = p.kind === "practice.send" && !p.confirmed_at ? await practice.preview(db, p.payload) : null;
      return { command: { id: p.command_id, kind: p.kind, createdAt: p.created_at, expiresAt: p.expires_at, confirmedAt: p.confirmed_at, result: p.result }, preview };
    },
  },
  "practice.confirmPending": {
    auth: "staff", perm: "practice.send",
    async run({ db, principal, body }) {
      const p = (await db.query(`SELECT * FROM pending_commands WHERE command_id = $1 FOR UPDATE`, [body.commandId])).rows[0];
      if (!p || p.kind !== "practice.send") throw new SpillError("not_found", "no such request", { status: 404 });
      if (p.confirmed_at) return { ...(p.result || {}), status: "duplicate" };
      if (new Date(p.expires_at) < new Date()) throw new SpillError("request.invalid", "this request has expired; start again from the workbook");
      const result = await practice.sendCommand(db, { ...p.payload, commandId: p.command_id, actorId: principal.personId, source: "workbook+portal" });
      await db.query(`UPDATE pending_commands SET confirmed_by = $2, confirmed_at = NOW(), result = $3 WHERE command_id = $1`, [p.command_id, principal.personId, JSON.stringify(result)]);
      return result;
    },
  },
  "practice.reviewQueue": {
    auth: "staff", perm: "practice.review", write: false,
    async run({ db }) {
      return { attempts: (await db.query(
        `SELECT a.id, a.practice_id, a.status, a.response_due_at, a.updated_at, p.name, (p.account_kind = 'fixture') AS is_test, v.title, r.name AS reviewer_name
           FROM practice_attempts a JOIN people p ON p.id = a.person_id JOIN practice_scenario_versions v ON v.id = a.scenario_version_id LEFT JOIN people r ON r.id = a.reviewer_id
          WHERE a.status IN ('submitted','revision_requested','offered','accepted','queued','dispatch_failed') ORDER BY (a.status = 'submitted') DESC, a.updated_at`)).rows };
    },
  },
  "practice.attempt": {
    auth: "staff", perm: "practice.review", write: false,
    async run({ db, body }) {
      const a = (await db.query(`SELECT a.*, p.name, p.account_kind, v.title, v.body AS scenario, r.name AS reviewer_name FROM practice_attempts a JOIN people p ON p.id = a.person_id
        JOIN practice_scenario_versions v ON v.id = a.scenario_version_id LEFT JOIN people r ON r.id = a.reviewer_id WHERE a.id = $1`, [body.id])).rows[0];
      if (!a) throw new SpillError("not_found", "not found", { status: 404 });
      const recs = (await db.query(`SELECT items FROM recommendation_sets WHERE practice_attempt_id = $1 ORDER BY version DESC LIMIT 1`, [a.id])).rows[0];
      return {
        attempt: { id: a.id, practiceId: a.practice_id, status: a.status, name: a.name, title: a.title, reviewerName: a.reviewer_name, reviewerId: a.reviewer_id, responseDueAt: a.response_due_at, decisionDueAt: a.decision_due_at, isTest: a.account_kind === "fixture" },
        scenario: a.scenario,
        versions: (await db.query(`SELECT id, version, body, source, submitted_at FROM practice_responses WHERE attempt_id = $1 ORDER BY version`, [a.id])).rows,
        feedback: (await db.query(`SELECT f.id, f.decision, f.feedback, f.status, f.created_at, f.approved_at, w.name AS written_by FROM practice_feedback f JOIN people w ON w.id = f.written_by WHERE f.attempt_id = $1 ORDER BY f.created_at`, [a.id])).rows,
        recommendations: recs ? await withRevisionData(db, recs.items) : [],
        outbound: (await db.query(`SELECT id, display_id, kind, status, recipient_kind, created_at, not_before, sent_at, attempts, last_error, suppressed_reason, delivery_status, delivery_detail, is_test FROM outbound_messages WHERE practice_attempt_id = $1 ORDER BY created_at`, [a.id])).rows,
      };
    },
  },
  /* A sender who cannot review (WF-13) still recovers their own failed sends: this view carries
   * only what the delivery section needs — no scenario, responses or feedback. */
  "practice.attemptDelivery": {
    auth: "staff", perm: "practice.send", write: false,
    async run({ db, body }) {
      const a = (await db.query(`SELECT a.id, a.practice_id, a.status, p.name, v.title FROM practice_attempts a JOIN people p ON p.id = a.person_id
        JOIN practice_scenario_versions v ON v.id = a.scenario_version_id WHERE a.id = $1`, [body.id])).rows[0];
      if (!a) throw new SpillError("not_found", "not found", { status: 404 });
      return {
        attempt: { id: a.id, practiceId: a.practice_id, status: a.status, name: a.name, title: a.title },
        outbound: (await db.query(`SELECT id, display_id, kind, status, recipient_kind, created_at, not_before, sent_at, attempts, last_error, suppressed_reason, delivery_status, delivery_detail, is_test FROM outbound_messages WHERE practice_attempt_id = $1 ORDER BY created_at`, [a.id])).rows,
      };
    },
  },
  "practice.feedback.draft": { auth: "staff", perm: "practice.review", async run({ db, principal, body }) { const f = await practice.draftFeedback(db, principal, { attemptId: body.attemptId, decision: body.decision, feedback: body.feedback }); return { feedbackId: f.id }; } },
  "practice.feedback.takeover": { auth: "staff", perm: "practice.review", async run({ db, principal, body }) { await practice.takeOverReview(db, principal, { attemptId: body.attemptId }); return {}; } },
  "practice.feedback.preview": { auth: "staff", perm: "practice.review", write: false, async run({ db, body }) { const e = await practice.previewFeedback(db, { feedbackId: body.feedbackId }); return { email: { subject: e.subject, html: e.html, text: e.text } }; } },
  "practice.feedback.approve": { auth: "staff", perm: "practice.review", async run({ db, principal, body }) { await practice.approveFeedback(db, principal, { feedbackId: body.feedbackId }); return {}; } },
  "practice.resend": { auth: "staff", perm: "practice.send", async run({ db, principal, body }) { await practice.resendFailed(db, principal, { attemptId: body.attemptId }); return {}; } },
  "practice.reassign": { auth: "staff", perm: "practice.send", async run({ db, principal, body }) { return await practice.reassign(db, principal, body); } },

  /* ---------------- membership ---------------- */
  // The accounts onboarding, and the applications onboarding before Connect has made theirs (for whoever may open those).
  // The applications ride along only for a caller who may see them (applicants.read), as before; since the combine
  // (3 December 2026) those callers also get each account's application stage, applied date and booked session, and
  // the session list, so Onboarding's stage and session filters — Applicants › All's — cover the whole list. A
  // caller without applicants.read gets none of it: their reply is byte-for-byte what it was.
  "member.pipeline": {
    auth: "staff", perm: "membership.read", write: false,
    async run({ db, principal }) {
      const showApplicants = principal.has("applicants.read");
      const people = await membership.pipeline(db);
      if (!showApplicants) return { people, applicants: [], applicantsVisible: false };
      const rows = await progressRows(db);
      const progress = applicantProgress(rows);
      return {
        people: people.map((p) => {
          const g = p.applicantId ? progress.get(p.applicantId) : null;
          return g ? { ...p, appStage: g.stage, appliedAt: g.appliedAt, sessionId: g.sessionId } : p;
        }),
        applicants: await onboardingApplicants(db, rows),
        applicantsVisible: true,
        sessions: (await knownSessions(db)).map((e) => ({ id: e.id, session: e }))
          .sort((x, y) => `${x.session.date} ${x.session.start}`.localeCompare(`${y.session.date} ${y.session.start}`)),
      };
    },
  },
  "member.person": {
    auth: "staff", perm: "membership.read", write: false,
    async run({ db, principal, body }) {
      const v = /^[0-9a-f-]{36}$/.test(String(body.personId || "")) ? await membership.memberView(db, body.personId, { practice: principal.has("practice.review") }) : null;
      if (!v) throw new SpillError("not_found", "not found", { status: 404 });
      // The reminder this Student Supporter needs now, for the button on their page (reminders.mjs), and
      // every session SPILL knows, for the record's Correct or Override (editMemberRequirements).
      return { ...v, formsRedo: (await outstandingRedo(db, [v.person.id])).get(v.person.id) || [],
        reminder: await reminderFor(db, principal, "supporter", v.person.id), sessions: await knownSessions(db) };
    },
  },
  /* Correct or Override on the membership record itself (domain/membership.mjs › editMemberRequirements):
   * the applicant override's own permission, applicants.manage — the same act on the other onboarding
   * surface, for someone with no application this year. */
  "member.edit": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const personId = String(body.personId || "");
      if (!/^[0-9a-f-]{36}$/.test(personId)) throw new SpillError("not_found", "not found", { status: 404 });
      return membership.editMemberRequirements(db, principal, personId, body.changes);
    },
  },
  /* Clearing a supporter's offer pause from their record (domain/pauses.mjs): the record-management
   * permission, applicants.manage — the same one Correct or Override uses on this page. Audit-logged
   * who/when inside; no reason is asked or kept. */
  "member.clearPause": {
    auth: "staff", perm: "applicants.manage",
    async run({ db, principal, body }) {
      const personId = String(body.personId || "");
      if (!/^[0-9a-f-]{36}$/.test(personId)) throw new SpillError("not_found", "not found", { status: 404 });
      return { pause: await pauses.clearPauseByCoordinator(db, principal, { personId }) };
    },
  },
  // Suspending a Student Supporter on SPILL, and lifting it; Connect hears with the next sync (domain/suspension.mjs).
  "member.suspend": { auth: "staff", perm: "membership.suspend", async run({ db, principal, body }) { return suspension.suspend(db, principal, body.personId); } },
  "member.restore": { auth: "staff", perm: "membership.suspend", async run({ db, principal, body }) { return suspension.restore(db, principal, body.personId); } },
  "member.activate": { auth: "staff", perm: "membership.activate", async run({ db, principal, body }) { return await membership.activate(db, principal, { personId: body.personId, commandId: body.commandId || null }); } },
  /* A workbook activation request that could not prove who pressed the button waits for the
   * Membership Coordinator to confirm it here, signed in through the intranet. */
  "member.pending": {
    auth: "staff", perm: "membership.activate", write: false,
    async run({ db, body }) {
      const p = (await db.query(`SELECT * FROM pending_commands WHERE command_id = $1 AND kind = 'membership.activate'`, [body.commandId])).rows[0];
      if (!p) throw new SpillError("not_found", "no such request", { status: 404 });
      const person = (await db.query(`SELECT id, name, email FROM people WHERE id = $1`, [p.payload.personRef])).rows[0] || null;
      return { command: { id: p.command_id, createdAt: p.created_at, expiresAt: p.expires_at, confirmedAt: p.confirmed_at, result: p.result }, person,
        readiness: person ? await readinessFor(db, person.id) : null };
    },
  },
  "member.confirmPending": {
    auth: "staff", perm: "membership.activate",
    async run({ db, principal, body }) {
      const p = (await db.query(`SELECT * FROM pending_commands WHERE command_id = $1 AND kind = 'membership.activate' FOR UPDATE`, [body.commandId])).rows[0];
      if (!p) throw new SpillError("not_found", "no such request", { status: 404 });
      if (p.confirmed_at) return { ...(p.result || {}), status: "duplicate" };
      if (new Date(p.expires_at) < new Date()) throw new SpillError("request.invalid", "this request has expired; start again from the workbook");
      const result = await membership.activate(db, principal, { personId: p.payload.personRef, commandId: p.command_id });
      await db.query(`UPDATE pending_commands SET confirmed_by = $2, confirmed_at = NOW(), result = $3 WHERE command_id = $1`, [p.command_id, principal.personId, JSON.stringify(result)]);
      return result;
    },
  },
  "member.year": {
    auth: "staff", perm: "membership.read", write: false,
    async run({ db }) {
      const years = (await db.query(`SELECT label, starts_at, is_current FROM program_years ORDER BY starts_at`)).rows;
      const open = (await db.query(`SELECT COUNT(*)::int AS n FROM cases WHERE status = ANY($1) AND NOT is_test`, [cases.OPEN_STATUSES])).rows[0].n;
      return { years, openCases: open, leaving: await alumni.leavingThisYear(db, { testing: await testingOn(db) }) };
    },
  },
  "member.startYear": { auth: "staff", perm: "membership.year", async run({ db, principal, body }) { return await membership.startYear(db, principal, { label: body.label }); } },
  /* The transition email to this year's active Student Supporters (Membership › Active Supporters): how many there are and
   * how many have had it, then the email itself, shown first and holdable like the applicants' one. */
  "member.transition": { auth: "staff", perm: "membership.read", write: false, async run({ db }) { return membership.transitionSummary(db, { testing: await testingOn(db) }); } },
  "member.emailTransition": {
    auth: "staff", perm: "membership.year", previewMail: true, holdMail: true, bulkSend: true,
    async run({ db, principal, session }) { refuseIfBackup(session); return membership.emailTransition(db, principal, { testing: await testingOn(db) }); },
  },
  /* The portal-changes announcement to this year's active Student Supporters (the owner,
   * 23 November 2026): a one-time email, beside the transition one, on the same terms —
   * shown first, holdable, once each. */
  "member.portalUpdate": { auth: "staff", perm: "membership.read", write: false, async run({ db }) { return membership.portalUpdateSummary(db, { testing: await testingOn(db) }); } },
  "member.emailPortalUpdate": {
    auth: "staff", perm: "membership.year", previewMail: true, holdMail: true, bulkSend: true,
    async run({ db, principal, session }) { refuseIfBackup(session); return membership.emailPortalUpdate(db, principal, { testing: await testingOn(db) }); },
  },
  /* Student Supporters from a spreadsheet (netlify/lib/domain/roster.mjs): what each row would do, then
   * the same rows for real, with a confirmation and a reason. */
  "member.roster.preview": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db, body }) { return await roster.preview(db, body.rows, { testing: await testingOn(db) }); },
  },
  "member.roster.import": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) {
      return await roster.importRoster(db, principal, { rows: body.rows, hash: body.hash, confirmed: body.confirmed === true, testing: await testingOn(db) });
    },
  },
  /* The old Google Forms' responses, recorded as Workbook Sync would have recorded them
   * (netlify/lib/domain/form-upload.mjs): a preview, then the same rows for real, with a confirmation. */
  "member.forms.preview": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db, body }) { return await formUpload.preview(db, { kind: body.kind, topics: body.topics, rows: body.rows }, { testing: await testingOn(db) }); },
  },
  "member.forms.import": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) {
      return await formUpload.importAnswers(db, principal, { body: { kind: body.kind, topics: body.topics, rows: body.rows }, hash: body.hash,
        confirmed: body.confirmed === true, testing: await testingOn(db) });
    },
  },
  /* Membership › Alumni (netlify/lib/domain/alumni.mjs): who the public Alumni page shows, uploads of earlier
   * cohorts, leaving someone off the page, and the alumni who signed up for updates. */
  "member.alumni": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db }) { return await alumni.staffView(db, { testing: await testingOn(db) }); },
  },
  "member.alumni.preview": {
    auth: "staff", perm: "membership.roster", write: false,
    async run({ db, body }) { return await alumni.preview(db, body.rows, { testing: await testingOn(db) }); },
  },
  "member.alumni.import": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) {
      return await alumni.importAlumni(db, principal, { rows: body.rows, hash: body.hash, testing: await testingOn(db) });
    },
  },
  "member.alumni.hide": {
    auth: "staff", perm: "membership.roster",
    async run({ db, principal, body }) {
      return await alumni.setHidden(db, principal, { kind: String(body.kind || ""), id: String(body.id || ""), hidden: body.hidden === true });
    },
  },
};

/* Claim first (lib/domain/claims.mjs; the owner, 10 October 2026). Every action that changes a SPILL needs it to
 * be yours ("I'm Working on This"); every action that records a step of an open leadership review needs you to be
 * its reviewer ("Assign to Me"). Writes left out on purpose, and why:
 *   coord.flag        a safety concern is never blocked by who has the SPILL;
 *   coord.claim       it is how you take one (or hand it off, or stop);
 *   coord.unjunk      a junked SPILL has nobody working on it, and goes back to screening unclaimed;
 *   coord.triage.resolve, coord.inbound.resolve   Replies & Exceptions, outside this rule;
 *   coord.topicMap.save, coord.topic.add, coord.testCase   shared lists and a new test SPILL, not one SPILL;
 *   lead.assign       it is how a review is taken or handed off;
 *   coord.question.answer   a Student Supporter waiting on an answer is helped by whoever sees it first; it changes
 *                     nothing about the SPILL's steps (domain/questions.mjs);
 *   coord.formsRedo, coord.formsRedoBulk   they change a supporter's forms state, not a SPILL or a
 *                     review — there is no case to hold (domain/form-redo.mjs);
 *   coord.checkin.record   the SPILL is closed, so there is nothing to hold; any Coordinator or reviewer can
 *                     record the check-in, which is how cover works (domain/checkins.mjs). */
export const CASE_WORK = ["coord.identity", "coord.screen", "coord.clear", "coord.junk", "coord.reopen",
  "coord.propose", "coord.withdraw", "coord.approveDispatch", "coord.cancelAssignment", "coord.changeDeadline", "coord.resendOffer",
  "coord.review.approve", "coord.review.revise", "coord.review.notUsable", "coord.review.edit", "coord.response.add",
  "coord.package.compose", "coord.package.approve", "coord.package.send", "coord.package.abandon", "coord.package.retry", "coord.package.alertOps", "coord.close"];
export const REVIEW_WORK = ["lead.consult", "lead.socOpened", "lead.soc", "lead.reveal", "lead.close"];
export const CLAIM_EXEMPT = ["coord.flag", "coord.claim", "coord.unjunk", "coord.triage.resolve", "coord.inbound.resolve",
  "coord.topicMap.save", "coord.topic.add", "coord.testCase", "lead.assign", "coord.question.answer", "coord.checkin.record",
  "coord.formsRedo", "coord.formsRedoBulk"];
for (const n of CASE_WORK) coordinatorActions[n] = holding(mustHoldCase, coordinatorActions[n]);
for (const n of REVIEW_WORK) coordinatorActions[n] = holding(mustHoldReview, coordinatorActions[n]);

export { caseDetail, readinessFor };
