/* WORKBOOK REPORTS — the rows the Workbook Sync script writes into the three workbooks (and the
 * identity rows the Identity Sync script writes into the restricted identity workbook). Column sets
 * are fixed in docs/contracts/SERVICE-API.md §4. No report outside the identity topic carries a
 * SPILLer's address, and Membership & Roster rows carry no SPILL IDs. */

import { caseStage, caseStages } from "./cases.mjs";
import { readinessFor, stageFor, stagesFor } from "./readiness.mjs";
import { addressForCase, addressesForCases } from "../identity.mjs";
import { SpillError } from "../errors.mjs";
import { currentYear } from "../settings.mjs";
import { head, effectiveSite } from "../content.mjs";
import { holdsRoleSql } from "../roles.mjs";
import { progressRows, reportRow, applicantWords } from "./applicants.mjs";
import { formAt, sessionNames } from "./forms.mjs";
import { answerColumns, cellText, FORM_KEYS } from "../../../site/shared/forms.mjs";
import { fill } from "../../../site/shared/markup.mjs";

const iso = (d) => (d ? new Date(d).toISOString() : "");

/* The reports' words: every column header and status word below is website text — the copy
 * registry's ops.reports.* keys — resolved from the published content once per pull, snapshot
 * or row (3 December 2026; before that the headers were literals in this file, so renaming a
 * column took a code change). `h` holds the headers by slug, `word` the status words, and
 * `stage` / `connect` the applicant row's stage and Connect-account words. */
const HEADER_SLUGS = ["spillId", "programYear", "receivedAt", "status", "stage", "urgency", "primaryTopic", "secondaryTopic",
  "flagged", "initialOffers", "totalOffers", "awaitingDecision", "accepted", "declined", "expired", "returned",
  "responsesReceived", "awaitingReview", "approved", "notUsable", "included", "finalApprovedAt", "finalSentAt",
  "delivery", "closedAt", "currentCoordinator", "identityMapping", "test", "updatedAt", "assignmentId", "ssid",
  "supporter", "type", "slot", "replaces", "approvedBy", "offerSentAt", "decisionDue", "responseWindowHours",
  "window", "responseDue", "responseReceivedAt", "source", "reviewStatus", "policyVersion", "personKey", "name",
  "acceptedAt", "approvedAt",
  "email", "intranetStatus", "annualStatus", "availability", "training", "agreement", "rrr", "topicForm",
  "resourceForm", "onboardingForm", "practice", "matchingEligible", "activatedAt", "lifetimeResponses",
  "responsesThisYear", "lastResponse", "practiceId", "scenario", "scenarioVersion", "requestedBy", "reviewer",
  "sentAt", "submittedAt", "feedbackSentAt", "trainingSession", "attendance", "onboardingStatus", "practiceComplete",
  "currentStage", "inboundId", "kind", "reason", "resolvedAt", "responseId", "formVersion", "applicantId",
  "pronouns", "phone", "forms", "connectAccount", "appliedAt", "decidedAt"];
export function reportWords(copy) {
  const h = {};
  for (const s of HEADER_SLUGS) h[s] = copy[`ops.reports.${s}`];
  const word = {};
  for (const s of ["yes", "done", "needed", "notRequired", "attended", "pending", "complete", "inProgress",
    "active", "inactive", "purged", "noShow", "rsvp", "linked", "inPortal"]) word[s] = copy[`ops.reports.word.${s}`];
  word.formsCount = (done, needed) => fill(copy["ops.reports.word.formsCount"], { done: String(done), needed: String(needed) });
  const stage = {};
  for (const s of ["review", "invited", "no_show", "forms", "connect", "practice", "active", "declined", "withdrawn"]) stage[s] = copy[`ops.reports.stage.${s}`];
  const connect = {};
  for (const s of ["queued", "created", "existing", "inactive", "failed", "test"]) connect[s] = copy[`ops.reports.connect.${s}`];
  return { copy, h, word, stage, connect };
}
async function wordsFor(db) { return reportWords(effectiveSite((await head(db, "site")).data)); }

export function topicKeys(w) {
  return {
    case_report: w.h.spillId, assignment_report: w.h.assignmentId, supporter_report: w.h.personKey,
    practice_report: w.h.practiceId, membership_report: w.h.personKey, inbound_report: w.h.inboundId,
    applicant_report: w.h.applicantId, ...Object.fromEntries(FORM_KEYS.map((k) => [`form_${k}`, w.h.responseId])),
  };
}

async function caseRow(db, id, w) {
  const c = (await db.query(`SELECT c.*, p.name AS coordinator FROM cases c LEFT JOIN people p ON p.id = c.current_coordinator WHERE c.id = $1`, [id])).rows[0];
  if (!c || c.is_test) return null;   // test SPILLs never reach a workbook
  const a = (await db.query(`SELECT status, type FROM assignments WHERE case_id = $1 AND status <> 'withdrawn_proposal'`, [id])).rows;
  const fin = (await db.query(`SELECT delivery_status, status FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [id])).rows[0];
  const stage = await caseStage(db, c);
  return caseRowOf(c, a, fin, stage, w);
}

function caseRowOf(c, a, fin, stage, w) {
  const n = (...s) => a.filter((x) => s.includes(x.status)).length;
  const yes = (b) => (b ? w.word.yes : "");
  return {
    [w.h.spillId]: c.spill_id, [w.h.programYear]: c.program_year, [w.h.receivedAt]: iso(c.received_at), [w.h.status]: c.status, [w.h.stage]: stage,
    [w.h.urgency]: c.urgency || "", [w.h.primaryTopic]: c.primary_topic || "", [w.h.secondaryTopic]: c.secondary_topic || "",
    [w.h.flagged]: yes(!!c.flagged_at), [w.h.initialOffers]: a.filter((x) => x.type === "Initial").length, [w.h.totalOffers]: a.length,
    [w.h.awaitingDecision]: n("offered"), [w.h.accepted]: n("accepted", "submitted", "revision_requested", "approved_response", "included"),
    [w.h.declined]: n("declined"), [w.h.expired]: n("expired"), [w.h.returned]: n("returned"), [w.h.responsesReceived]: n("submitted", "revision_requested", "approved_response", "included", "not_usable"),
    [w.h.awaitingReview]: n("submitted"), [w.h.approved]: n("approved_response", "included"), [w.h.notUsable]: n("not_usable"), [w.h.included]: n("included"),
    [w.h.finalApprovedAt]: iso(c.final_approved_at), [w.h.finalSentAt]: iso(c.final_sent_at),
    [w.h.delivery]: fin ? (fin.delivery_status !== "unknown" ? fin.delivery_status : fin.status) : "", [w.h.closedAt]: iso(c.closed_at),
    [w.h.currentCoordinator]: c.coordinator || "", [w.h.identityMapping]: c.identity_purged ? w.word.purged : w.word.active, [w.h.test]: yes(c.is_test), [w.h.updatedAt]: iso(c.updated_at),
  };
}

async function assignmentRow(db, id, w) {
  const a = (await db.query(
    `SELECT a.*, c.spill_id, c.is_test AS case_is_test, p.name AS supporter, ap.name AS approver, r2.assignment_id AS replaces_display,
            (SELECT MIN(submitted_at) FROM responses r WHERE r.assignment_id = a.id) AS first_response_at,
            (SELECT source FROM responses r WHERE r.assignment_id = a.id ORDER BY version DESC LIMIT 1) AS last_source,
            (SELECT review_status FROM responses r WHERE r.assignment_id = a.id ORDER BY version DESC LIMIT 1) AS review_status,
            dp.version AS policy_version
       FROM assignments a JOIN cases c ON c.id = a.case_id JOIN people p ON p.id = a.person_id
       LEFT JOIN people ap ON ap.id = a.approved_by LEFT JOIN assignments r2 ON r2.id = a.replaces_id
       LEFT JOIN deadline_policies dp ON dp.id = a.policy_id WHERE a.id = $1`, [id])).rows[0];
  if (!a || a.case_is_test) return null;   // assignments on a test SPILL never reach a workbook
  return assignmentRowOf(a, w);
}

function assignmentRowOf(a, w) {
  const yes = (b) => (b ? w.word.yes : "");
  return {
    [w.h.assignmentId]: a.assignment_id, [w.h.spillId]: a.spill_id, [w.h.ssid]: a.ssid, [w.h.supporter]: a.supporter, [w.h.type]: a.type, [w.h.slot]: a.slot,
    [w.h.replaces]: a.replaces_display || "", [w.h.status]: a.status, [w.h.approvedBy]: a.approver || "", [w.h.offerSentAt]: iso(a.offer_sent_at),
    [w.h.decisionDue]: iso(a.decision_due_at), [w.h.responseWindowHours]: a.response_hours || "", [w.h.window]: a.window_kind || "",
    [w.h.acceptedAt]: iso(a.accepted_at), [w.h.responseDue]: iso(a.response_due_at), [w.h.responseReceivedAt]: iso(a.first_response_at),
    [w.h.source]: a.last_source || "", [w.h.reviewStatus]: a.review_status || "", [w.h.included]: yes(a.status === "included"),
    [w.h.policyVersion]: a.policy_version || "", [w.h.updatedAt]: iso(a.updated_at),
  };
}

async function supporterRow(db, personId, w) {
  const p = (await db.query(`SELECT p.*, s.ssid, s.activated_at FROM people p LEFT JOIN supporters s ON s.person_id = p.id WHERE p.id = $1`, [personId])).rows[0];
  if (!p || p.account_kind !== "intranet") return null;   // fictional (testing) and master accounts never reach a workbook
  const rd = await readinessFor(db, personId);
  const counts = (await db.query(
    `SELECT COUNT(*)::int AS lifetime,
            COUNT(*) FILTER (WHERE c.program_year = $2)::int AS this_year, MAX(r.submitted_at) AS last
       FROM responses r JOIN assignments a ON a.id = r.assignment_id JOIN cases c ON c.id = a.case_id
      WHERE a.person_id = $1 AND r.version = 1 AND NOT c.is_test`, [personId, rd.year])).rows[0];
  return supporterRowOf(p, rd, counts, w);
}

function supporterRowOf(p, rd, counts, w) {
  const req = rd.requirements;
  const mark = (k) => (req[k].done ? w.word.done : req[k].required ? w.word.needed : w.word.notRequired);
  const yes = (b) => (b ? w.word.yes : "");
  return {
    [w.h.personKey]: p.id, [w.h.ssid]: p.ssid || "", [w.h.name]: p.name, [w.h.email]: p.email, [w.h.intranetStatus]: p.intranet_active ? w.word.active : w.word.inactive,
    [w.h.programYear]: rd.year, [w.h.annualStatus]: rd.annualStatus, [w.h.availability]: rd.availability,
    [w.h.training]: mark("training"), [w.h.agreement]: mark("agreement"), [w.h.rrr]: mark("rrr"), [w.h.topicForm]: mark("topic_form"),
    [w.h.resourceForm]: mark("resource_form"), [w.h.onboardingForm]: mark("onboarding_form"), [w.h.practice]: mark("practice"),
    [w.h.matchingEligible]: yes(rd.annualStatus === "Active" && rd.availability === "Available"), [w.h.activatedAt]: iso(p.activated_at),
    [w.h.lifetimeResponses]: counts.lifetime, [w.h.responsesThisYear]: counts.this_year, [w.h.lastResponse]: iso(counts.last), [w.h.updatedAt]: iso(new Date()),
  };
}

async function practiceRow(db, id, w) {
  const a = (await db.query(
    `SELECT a.*, p.name, p.email, p.account_kind AS person_account_kind, v.title, v.version AS scenario_version, rq.name AS requested_by_name, rv.name AS reviewer_name,
            (SELECT MAX(submitted_at) FROM practice_responses r WHERE r.attempt_id = a.id) AS submitted_at,
            (SELECT MAX(approved_at) FROM practice_feedback f WHERE f.attempt_id = a.id AND f.decision = 'revise' AND f.status = 'approved_sent') AS feedback_at,
            (SELECT CASE WHEN m.delivery_status <> 'unknown' THEN m.delivery_status ELSE m.status END FROM outbound_messages m
              WHERE m.practice_attempt_id = a.id AND m.kind = 'practice_assignment' LIMIT 1) AS delivery
       FROM practice_attempts a JOIN people p ON p.id = a.person_id JOIN practice_scenario_versions v ON v.id = a.scenario_version_id
       LEFT JOIN people rq ON rq.id = a.requested_by LEFT JOIN people rv ON rv.id = a.reviewer_id WHERE a.id = $1`, [id])).rows[0];
  if (!a || a.person_account_kind !== "intranet") return null;   // fictional (testing) and master accounts never reach a workbook
  return practiceRowOf(a, w);
}

function practiceRowOf(a, w) {
  return {
    [w.h.practiceId]: a.practice_id, [w.h.name]: a.name, [w.h.email]: a.email, [w.h.scenario]: a.title, [w.h.scenarioVersion]: a.scenario_version, [w.h.status]: a.status,
    [w.h.requestedBy]: a.requested_by_name || "", [w.h.reviewer]: a.reviewer_name || "", [w.h.sentAt]: iso(a.offer_sent_at), [w.h.decisionDue]: iso(a.decision_due_at),
    [w.h.acceptedAt]: iso(a.accepted_at), [w.h.responseDue]: iso(a.response_due_at), [w.h.submittedAt]: iso(a.submitted_at), [w.h.feedbackSentAt]: iso(a.feedback_at),
    [w.h.approvedAt]: iso(a.approved_at), [w.h.delivery]: a.delivery || "", [w.h.updatedAt]: iso(a.updated_at),
  };
}

async function membershipRow(db, personId, w) {
  const p = (await db.query(`SELECT p.*, s.ssid FROM people p LEFT JOIN supporters s ON s.person_id = p.id WHERE p.id = $1`, [personId])).rows[0];
  if (!p || p.account_kind !== "intranet") return null;
  const st = await stageFor(db, personId);
  const training = (await db.query(`SELECT detail FROM readiness_events WHERE person_id = $1 AND kind = 'training_attendance' ORDER BY occurred_at DESC LIMIT 1`, [personId])).rows[0];
  return membershipRowOf(p, st, training, w);
}

function membershipRowOf(p, st, training, w) {
  const rd = st.readiness;
  const formsDone = ["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"].every((k) => !rd.requirements[k].required || rd.requirements[k].done);
  const yes = (b) => (b ? w.word.yes : "");
  return {
    [w.h.personKey]: p.id, [w.h.ssid]: p.ssid || "", [w.h.name]: p.preferred_name || p.name, [w.h.email]: p.email, [w.h.programYear]: rd.year,
    [w.h.annualStatus]: rd.annualStatus, [w.h.trainingSession]: (training && training.detail && training.detail.session) || "",
    [w.h.attendance]: rd.requirements.training.done ? w.word.attended : w.word.pending, [w.h.onboardingStatus]: formsDone && rd.requirements.training.done ? w.word.complete : w.word.inProgress,
    [w.h.practiceComplete]: yes(rd.requirements.practice.done), [w.h.currentStage]: st.stage, [w.h.updatedAt]: iso(new Date()),
  };
}

async function inboundRow(db, id, w) {
  const m = (await db.query(
    `SELECT i.*, c.spill_id, c.is_test AS case_is_test, a.assignment_id AS asg FROM inbound_messages i LEFT JOIN cases c ON c.id = i.case_id LEFT JOIN assignments a ON a.id = i.assignment_id WHERE i.id = $1`, [id])).rows[0];
  if (!m || m.case_is_test || m.is_test) return null;   // mail linked to a test SPILL, and test mail itself (migration 080), never reaches a workbook
  return inboundRowOf(m, w);
}

function inboundRowOf(m, w) {
  return { [w.h.inboundId]: m.id, [w.h.receivedAt]: iso(m.received_at), [w.h.kind]: m.classification, [w.h.status]: m.status, [w.h.spillId]: m.spill_id || "",
    [w.h.assignmentId]: m.asg || "", [w.h.reason]: m.reason, [w.h.resolvedAt]: iso(m.resolved_at) };
}

/* A Student Supporter application (Membership & Roster › Applicants (Portal)). Test applications
 * never reach a workbook. */
async function applicantRow(db, id, w) {
  const [r] = await progressRows(db, { id });
  return r && !r.is_test ? reportRow(r, applicantWords(w.copy)) : null;
}

/* One response to a form filled in on SPILL (Administration › "<form> (Portal)"): who and when, then
 * one column per question as the form was when it was answered (a grid: one per row). An upload is
 * named, never copied: the file stays in the portal. */
async function formRow(db, id, w) {
  const r = (await db.query(`SELECT r.*, COALESCE(a.name, p.preferred_name, p.name, '') AS name FROM form_responses r
                               LEFT JOIN applicants a ON a.id = r.applicant_id LEFT JOIN people p ON p.id = r.person_id WHERE r.id = $1`, [id])).rows[0];
  if (!r || r.is_test) return null;
  const def = await formAt(db, r.form_key, r.forms_version);
  const cols = answerColumns(def);
  const fileIds = cols.filter((c) => c.q.type === "file" && r.answers[c.q.id]).map((c) => r.answers[c.q.id]);
  const names = fileIds.length ? Object.fromEntries((await db.query(`SELECT id, name FROM form_files WHERE id = ANY($1)`, [fileIds])).rows.map((f) => [f.id, f.name])) : {};
  const sessions = cols.some((c) => c.q.type === "session") ? await sessionNames(db) : {};
  return formRowOf(r, def, names, sessions, w);
}

function formRowOf(r, def, names, sessions, w) {
  const cols = answerColumns(def);
  const row = { [w.h.responseId]: r.response_ref, [w.h.submittedAt]: iso(r.submitted_at), [w.h.name]: r.name, [w.h.email]: r.email, [w.h.programYear]: r.program_year, [w.h.formVersion]: r.forms_version };
  for (const c of cols) {
    let label = c.label;
    while (Object.prototype.hasOwnProperty.call(row, label)) label = `${label} `;
    row[label] = cellText(c, r.answers, { sessionLabel: (v) => sessions[v] || v, fileLabel: (v) => (names[v] ? `${names[v]} ${w.word.inPortal}` : "") });
  }
  return row;
}
const BUILDERS = { case_report: caseRow, assignment_report: assignmentRow, supporter_report: supporterRow,
  practice_report: practiceRow, membership_report: membershipRow, inbound_report: inboundRow, applicant_report: applicantRow,
  ...Object.fromEntries(FORM_KEYS.map((k) => [`form_${k}`, formRow])) };

export async function buildRow(db, topic, key, w = null) {
  const b = BUILDERS[topic];
  return b ? b(db, key, w || (await wordsFor(db))) : null;
}

/* The same rows for a page of keys at once (the speed fixes, 2 December 2026). The builders above
 * read per record — the audit measured some six queries a record, so a full snapshot page of
 * 2,000 records was some 12,000 queries, and the hourly sync paid it on every run. Each batch
 * below reads the page's records with a query per table instead (the stagesFor / caseStages
 * pattern: the same rows, read once for everyone), and shapes each row with the very function
 * the single builder uses, so what the sync produces is unchanged — a row is a row, however it
 * was read. Every batch answers a Map of key → row (or null, where the single builder would
 * answer null: a test record, a fictional account, a record that is not there). */
async function caseRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const cases = (await db.query(`SELECT c.*, p.name AS coordinator FROM cases c LEFT JOIN people p ON p.id = c.current_coordinator WHERE c.id = ANY($1)`, [ids])).rows;
  const live = cases.filter((c) => !c.is_test);
  if (!live.length) return out;
  const liveIds = live.map((c) => c.id);
  const byCase = new Map(liveIds.map((id) => [id, []]));
  for (const a of (await db.query(`SELECT case_id, status, type FROM assignments WHERE case_id = ANY($1) AND status <> 'withdrawn_proposal'`, [liveIds])).rows) {
    if (byCase.has(a.case_id)) byCase.get(a.case_id).push(a);
  }
  const finals = new Map((await db.query(
    `SELECT DISTINCT ON (case_id) case_id, delivery_status, status FROM outbound_messages WHERE case_id = ANY($1) AND kind = 'final_response' ORDER BY case_id, created_at DESC`, [liveIds])).rows.map((r) => [r.case_id, r]));
  const stages = await caseStages(db, live);
  for (const c of live) out.set(c.id, caseRowOf(c, byCase.get(c.id), finals.get(c.id), stages.get(c.id), w));
  return out;
}

async function assignmentRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const rows = (await db.query(
    `SELECT a.*, c.spill_id, c.is_test AS case_is_test, p.name AS supporter, ap.name AS approver, r2.assignment_id AS replaces_display,
            (SELECT MIN(submitted_at) FROM responses r WHERE r.assignment_id = a.id) AS first_response_at,
            (SELECT source FROM responses r WHERE r.assignment_id = a.id ORDER BY version DESC LIMIT 1) AS last_source,
            (SELECT review_status FROM responses r WHERE r.assignment_id = a.id ORDER BY version DESC LIMIT 1) AS review_status,
            dp.version AS policy_version
       FROM assignments a JOIN cases c ON c.id = a.case_id JOIN people p ON p.id = a.person_id
       LEFT JOIN people ap ON ap.id = a.approved_by LEFT JOIN assignments r2 ON r2.id = a.replaces_id
       LEFT JOIN deadline_policies dp ON dp.id = a.policy_id WHERE a.id = ANY($1)`, [ids])).rows;
  for (const a of rows) if (!a.case_is_test) out.set(a.id, assignmentRowOf(a, w));
  return out;
}

async function supporterRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const people = (await db.query(`SELECT p.*, s.ssid, s.activated_at FROM people p LEFT JOIN supporters s ON s.person_id = p.id WHERE p.id = ANY($1)`, [ids])).rows;
  const live = people.filter((p) => p.account_kind === "intranet");
  if (!live.length) return out;
  const liveIds = live.map((p) => p.id);
  const stages = await stagesFor(db, liveIds);
  const counts = new Map((await db.query(
    `SELECT a.person_id AS person_id, COUNT(*)::int AS lifetime,
            COUNT(*) FILTER (WHERE c.program_year = $2)::int AS this_year, MAX(r.submitted_at) AS last
       FROM responses r JOIN assignments a ON a.id = r.assignment_id JOIN cases c ON c.id = a.case_id
      WHERE a.person_id = ANY($1) AND r.version = 1 AND NOT c.is_test GROUP BY a.person_id`,
    [liveIds, stages.get(liveIds[0]).readiness.year])).rows.map((r) => [r.person_id, r]));
  for (const p of live) out.set(p.id, supporterRowOf(p, stages.get(p.id).readiness, counts.get(p.id) || { lifetime: 0, this_year: 0, last: null }, w));
  return out;
}

async function practiceRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const rows = (await db.query(
    `SELECT a.*, p.name, p.email, p.account_kind AS person_account_kind, v.title, v.version AS scenario_version, rq.name AS requested_by_name, rv.name AS reviewer_name,
            (SELECT MAX(submitted_at) FROM practice_responses r WHERE r.attempt_id = a.id) AS submitted_at,
            (SELECT MAX(approved_at) FROM practice_feedback f WHERE f.attempt_id = a.id AND f.decision = 'revise' AND f.status = 'approved_sent') AS feedback_at,
            (SELECT CASE WHEN m.delivery_status <> 'unknown' THEN m.delivery_status ELSE m.status END FROM outbound_messages m
              WHERE m.practice_attempt_id = a.id AND m.kind = 'practice_assignment' LIMIT 1) AS delivery
       FROM practice_attempts a JOIN people p ON p.id = a.person_id JOIN practice_scenario_versions v ON v.id = a.scenario_version_id
       LEFT JOIN people rq ON rq.id = a.requested_by LEFT JOIN people rv ON rv.id = a.reviewer_id WHERE a.id = ANY($1)`, [ids])).rows;
  for (const a of rows) if (a.person_account_kind === "intranet") out.set(a.id, practiceRowOf(a, w));
  return out;
}

async function membershipRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const people = (await db.query(`SELECT p.*, s.ssid FROM people p LEFT JOIN supporters s ON s.person_id = p.id WHERE p.id = ANY($1)`, [ids])).rows;
  const live = people.filter((p) => p.account_kind === "intranet");
  if (!live.length) return out;
  const liveIds = live.map((p) => p.id);
  const stages = await stagesFor(db, liveIds);
  const training = new Map((await db.query(
    `SELECT DISTINCT ON (person_id) person_id, detail FROM readiness_events WHERE person_id = ANY($1) AND kind = 'training_attendance' ORDER BY person_id, occurred_at DESC`, [liveIds])).rows.map((r) => [r.person_id, r]));
  for (const p of live) out.set(p.id, membershipRowOf(p, stages.get(p.id), training.get(p.id), w));
  return out;
}

async function inboundRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const rows = (await db.query(
    `SELECT i.*, c.spill_id, c.is_test AS case_is_test, a.assignment_id AS asg FROM inbound_messages i LEFT JOIN cases c ON c.id = i.case_id LEFT JOIN assignments a ON a.id = i.assignment_id WHERE i.id = ANY($1)`, [ids])).rows;
  for (const m of rows) if (!m.case_is_test && !m.is_test) out.set(m.id, inboundRowOf(m, w));
  return out;
}

async function applicantRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  // progressRows already reads a page of applicants the batched way (stagesFor inside); a short
  // list is read one by one, as applicantRow does, and a long one in a single pass over everyone.
  const byId = new Map();
  if (ids.length > 4) {
    for (const r of await progressRows(db, { allYears: true, includeTest: true })) byId.set(r.id, r);
  } else {
    for (const id of ids) { const [r] = await progressRows(db, { id }); if (r) byId.set(id, r); }
  }
  for (const id of ids) { const r = byId.get(id); out.set(id, r && !r.is_test ? reportRow(r, applicantWords(w.copy)) : null); }
  return out;
}

async function formRows(db, ids, w) {
  const out = new Map(ids.map((id) => [id, null]));
  if (!ids.length) return out;
  const rs = (await db.query(`SELECT r.*, COALESCE(a.name, p.preferred_name, p.name, '') AS name FROM form_responses r
                               LEFT JOIN applicants a ON a.id = r.applicant_id LEFT JOIN people p ON p.id = r.person_id WHERE r.id = ANY($1)`, [ids])).rows;
  const live = rs.filter((r) => !r.is_test);
  if (!live.length) return out;
  const defs = new Map();
  for (const r of live) {
    const k = `${r.form_key}@${r.forms_version}`;
    if (!defs.has(k)) defs.set(k, await formAt(db, r.form_key, r.forms_version));
  }
  const fileIds = new Set();
  let needSessions = false;
  for (const r of live) {
    for (const c of answerColumns(defs.get(`${r.form_key}@${r.forms_version}`))) {
      if (c.q.type === "file" && r.answers[c.q.id]) fileIds.add(r.answers[c.q.id]);
      if (c.q.type === "session") needSessions = true;
    }
  }
  const names = fileIds.size ? Object.fromEntries((await db.query(`SELECT id, name FROM form_files WHERE id = ANY($1)`, [[...fileIds]])).rows.map((f) => [f.id, f.name])) : {};
  const sessions = needSessions ? await sessionNames(db) : {};
  for (const r of live) out.set(r.id, formRowOf(r, defs.get(`${r.form_key}@${r.forms_version}`), names, sessions, w));
  return out;
}

const BATCH = { case_report: caseRows, assignment_report: assignmentRows, supporter_report: supporterRows,
  practice_report: practiceRows, membership_report: membershipRows, inbound_report: inboundRows, applicant_report: applicantRows,
  ...Object.fromEntries(FORM_KEYS.map((k) => [`form_${k}`, formRows])) };

export async function buildRows(db, topic, keys, w = null) {
  const batch = BATCH[topic];
  const words = w || (await wordsFor(db));
  if (batch) return batch(db, keys, words);
  const out = new Map();
  for (const k of keys) out.set(k, await buildRow(db, topic, k, words));
  return out;
}

/* Latest change per record after the cursor, compacted. A request may carry one floor per
 * topic (`cursors`, Workbook Sync 13.7.0): a topic whose rows failed to apply keeps its own
 * floor, so the next pull serves those rows again while the topics that applied move on.
 * Without `cursors` every topic shares the one `cursor`, exactly as before. The reply's
 * `cursor` is the highest sequence served (or the highest floor, when nothing was served);
 * `cursors` carries each topic's own floor for the next pull. */
export async function pull(db, { consumer, cursor, cursors = null, topics, limit = 500 }) {
  const allowed = topics && topics.length ? topics.filter((t) => BUILDERS[t]) : Object.keys(BUILDERS);
  const floorOf = (t) => { const raw = cursors && cursors[t] != null ? Number(cursors[t]) : NaN; const v = Number.isFinite(raw) ? raw : Number(cursor || 0); return Number.isFinite(v) && v > 0 ? v : 0; };
  const floors = allowed.map(floorOf);
  const rows = (await db.query(
    `SELECT o.topic, o.record_key, MAX(o.seq) AS seq FROM sync_outbox o
       JOIN (SELECT unnest($1::text[]) AS topic, unnest($2::bigint[]) AS floor) f ON f.topic = o.topic
      WHERE o.seq > f.floor
      GROUP BY o.topic, o.record_key ORDER BY MAX(o.seq) LIMIT $3`, [allowed, floors, Math.min(2000, limit)])).rows;
  // Rows are built a topic at a time, each topic's records read together (buildRows, the
  // speed fixes), then the changes are answered in the order the outbox gave them, as before.
  const w = await wordsFor(db);
  const keys = topicKeys(w);
  const byTopic = new Map();
  for (const r of rows) { if (!byTopic.has(r.topic)) byTopic.set(r.topic, []); byTopic.get(r.topic).push(r.record_key); }
  const built = new Map();
  for (const [topic, keys] of byTopic) {
    for (const [k, v] of await buildRows(db, topic, keys, w)) built.set(`${topic}:${k}`, v);
  }
  const changes = [];
  const next = {};
  allowed.forEach((t, i) => { next[t] = floors[i]; });
  for (const r of rows) {
    const row = built.get(`${r.topic}:${r.record_key}`);
    changes.push({ topic: r.topic, key: row ? row[keys[r.topic]] : r.record_key, seq: Number(r.seq), deleted: !row, row });
    if (Number(r.seq) > next[r.topic]) next[r.topic] = Number(r.seq);
  }
  for (const t of allowed) {
    await db.query(`INSERT INTO sync_cursors (consumer, topic, last_pull_at) VALUES ($1,$2,NOW()) ON CONFLICT (consumer, topic) DO UPDATE SET last_pull_at = NOW()`, [consumer, t]);
  }
  const top = rows.length ? Math.max(...rows.map((r) => Number(r.seq))) : Math.max(0, ...floors);
  const out = {};
  for (const t of allowed) out[t] = String(next[t]);
  return { cursor: String(top), cursors: out, more: rows.length >= Math.min(2000, limit), changes };
}

export async function ack(db, { consumer, cursor, cursors = null, topics, errors = [] }) {
  const seq = Number(cursor || 0) || 0;
  for (const t of topics && topics.length ? topics : Object.keys(BUILDERS)) {
    /* A topic named in `cursors` acks at its own sequence (13.7.0), so a topic whose rows
     * failed to apply stays where it was; any other topic acks at the shared `cursor`. */
    const at = cursors && cursors[t] != null ? (Number(cursors[t]) || 0) : seq;
    await db.query(
      `INSERT INTO sync_cursors (consumer, topic, acked_seq, acked_at, last_errors) VALUES ($1,$2,$3,NOW(),$4)
       ON CONFLICT (consumer, topic) DO UPDATE SET acked_seq = GREATEST(sync_cursors.acked_seq, $3), acked_at = NOW(), last_errors = $4`,
      [consumer, t, at, JSON.stringify((errors || []).filter((e) => !e.topic || e.topic === t).slice(0, 20))]);
  }
}

export async function snapshot(db, { topic, offset = 0, limit = 1000 }) {
  if (!BUILDERS[topic]) return { rows: [], total: 0, nextOffset: null, asOf: new Date().toISOString() };
  // The key queries carry the record's own id as a final sort key, so a page boundary never
  // falls inside a tie (received times and names repeat); the page is then taken in the query
  // itself rather than by reading every key and slicing in memory.
  const sql = {
    case_report: `SELECT id AS k FROM cases WHERE NOT is_test ORDER BY received_at, id`,
    assignment_report: `SELECT a.id AS k FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.status <> 'withdrawn_proposal' AND NOT c.is_test ORDER BY a.created_at, a.id`,
    // Activated supporters, and Student Supporters not yet activated (the trainees).
    supporter_report: `SELECT p.id AS k FROM people p WHERE p.account_kind = 'intranet' AND (EXISTS (SELECT 1 FROM supporters s WHERE s.person_id = p.id) OR ${holdsRoleSql("p.intranet_roles", "supporter")}) ORDER BY p.name, p.id`,
    practice_report: `SELECT a.id AS k FROM practice_attempts a JOIN people p ON p.id = a.person_id WHERE p.account_kind = 'intranet' ORDER BY a.created_at, a.id`,
    membership_report: `SELECT p.id AS k FROM people p WHERE p.account_kind = 'intranet' AND (EXISTS (SELECT 1 FROM supporters s WHERE s.person_id = p.id) OR EXISTS (SELECT 1 FROM readiness_events e WHERE e.person_id = p.id)) ORDER BY p.name, p.id`,
    inbound_report: `SELECT i.id AS k FROM inbound_messages i LEFT JOIN cases c ON c.id = i.case_id WHERE NOT COALESCE(c.is_test, false) AND NOT i.is_test ORDER BY i.received_at, i.id`,
    applicant_report: `SELECT id AS k FROM applicants WHERE NOT is_test ORDER BY created_at, id`,
    ...Object.fromEntries(FORM_KEYS.map((k) => [`form_${k}`, `SELECT id AS k FROM form_responses WHERE form_key = '${k}' AND NOT is_test ORDER BY submitted_at, id`])),
  }[topic];
  const off = Math.max(0, Number(offset) || 0);
  const lim = Math.min(2000, limit);
  const total = (await db.query(`SELECT COUNT(*)::int AS n FROM (${sql}) AS snapshot_keys`)).rows[0].n;
  const keys = (await db.query(`${sql} LIMIT ${lim} OFFSET ${off}`)).rows.map((r) => r.k);
  const built = await buildRows(db, topic, keys);
  const rows = keys.map((k) => built.get(k)).filter(Boolean);
  const nextOffset = off + keys.length < total ? off + keys.length : null;
  return { rows, total, nextOffset, asOf: new Date().toISOString() };
}

/* Identity rows (identity:sync scope only). */
export async function identityPull(db, { cursor, limit = 200 }) {
  const after = Number(cursor || 0) || 0;
  const rows = (await db.query(
    `SELECT record_key, MAX(seq) AS seq FROM sync_outbox WHERE seq > $1 AND topic = 'identity' GROUP BY record_key ORDER BY MAX(seq) LIMIT $2`,
    [after, Math.min(500, limit)])).rows;
  // The page's cases, their tombstones and their addresses are read together (three queries for
  // the page, not three per case); the answers are the same as reading them one by one.
  const ids = rows.map((r) => r.record_key);
  const cases = new Map((await db.query(
    `SELECT c.id, c.spill_id, c.received_at, c.is_test, si.purged_at FROM cases c LEFT JOIN identity.submitter_identities si ON si.case_id = c.id WHERE c.id = ANY($1)`, [ids])).rows.map((c) => [c.id, c]));
  const tombs = new Set((await db.query(`SELECT case_id FROM identity_tombstones WHERE case_id = ANY($1)`, [ids])).rows.map((r) => r.case_id));
  const addresses = await addressesForCases(db, ids);
  const changes = [];
  for (const r of rows) {
    const c = cases.get(r.record_key);
    if (!c || c.is_test) continue;   // a test SPILL's address stays out of the workbook (recordIntake)
    /* "Purged" is a recorded state — the row's purged_at or a tombstone — never an inference
     * from a missing address. A case with no recorded purge and no address to give has hit a
     * fault (an undecryptable or absent mapping), so the pull stops with an error and the
     * batch is never served as read (fail closed, 4 December 2026). */
    const purged = Boolean(c.purged_at) || tombs.has(c.id);
    const email = purged ? null : addresses.get(c.id) || null;
    if (!purged && !email) throw new SpillError("identity.unavailable", "an identity mapping could not be read; the pull stops rather than report it purged", { status: 503 });
    changes.push({ caseKey: c.id, spillId: c.spill_id, receivedAt: iso(c.received_at), email, status: email ? "active" : "purged" });
  }
  const next = rows.length ? Math.max(...rows.map((r) => Number(r.seq))) : after;
  await db.query(`INSERT INTO sync_cursors (consumer, topic, last_pull_at) VALUES ('identity-sync','identity',NOW()) ON CONFLICT (consumer, topic) DO UPDATE SET last_pull_at = NOW()`);
  return { cursor: String(next), more: rows.length >= Math.min(500, limit), changes };
}

/* Tombstones past a cursor (NC-2, ruled 21 November 2026): the same outbox sequence identityPull
 * reads, a case's latest touch. purgeIdentity writes the tombstone and touches the case in the one
 * transaction (lib/identity.mjs, via purge.execute), so every tombstone stands behind some sequence
 * and none can sit past the cursor unseen. A call with no cursor — the Identity Sync script as first
 * installed — gets the whole table in the shape it has always had: a partial answer there would be
 * read as the complete purge list, and a tombstone missed is an address written back. */
export async function identityTombstones(db, { cursor, limit = 500 }) {
  if (cursor === undefined || cursor === null) {
    return { purged: (await db.query(`SELECT spill_id AS "spillId", purge_id AS "purgeId", purged_at AS "purgedAt" FROM identity_tombstones ORDER BY purged_at`)).rows };
  }
  const after = Number(cursor || 0) || 0;
  const cap = Math.min(1000, Math.max(1, Number(limit) || 500));
  const rows = (await db.query(
    `SELECT t.spill_id AS "spillId", t.purge_id AS "purgeId", t.purged_at AS "purgedAt", o.seq AS seq
       FROM identity_tombstones t
       JOIN (SELECT record_key, MAX(seq) AS seq FROM sync_outbox WHERE topic = 'identity' GROUP BY record_key) o
         ON o.record_key = t.case_id::text
      WHERE o.seq > $1 ORDER BY o.seq LIMIT $2`, [after, cap])).rows;
  const next = rows.length ? Number(rows[rows.length - 1].seq) : after;
  return { purged: rows.map(({ seq, ...r }) => r), cursor: String(next), more: rows.length >= cap };
}

/* The purge ledger past a cursor (NC-2): a purge is served whole — every tombstone it wrote, not
 * just the ones past the cursor — once any of its cases was touched after the cursor, so the script
 * merges by purge and never holds half a purge. No cursor: the whole ledger, as before. */
export async function identityLedger(db, { cursor, limit = 100 }) {
  if (cursor === undefined || cursor === null) {
    const rows = (await db.query(`SELECT ip.id, ip.performed_at, ip.case_count, array_agg(t.spill_id ORDER BY t.spill_id) AS spill_ids FROM identity_purges ip JOIN identity_tombstones t ON t.purge_id = ip.id GROUP BY ip.id ORDER BY ip.performed_at`)).rows;
    return { purges: rows.map((r) => ({ purgeId: r.id, performedAt: r.performed_at, caseCount: r.case_count, spillIds: r.spill_ids })) };
  }
  const after = Number(cursor || 0) || 0;
  const cap = Math.min(500, Math.max(1, Number(limit) || 100));
  const rows = (await db.query(
    `SELECT ip.id, ip.performed_at, ip.case_count, array_agg(t.spill_id ORDER BY t.spill_id) AS spill_ids, MAX(o.seq) AS seq
       FROM identity_purges ip
       JOIN identity_tombstones t ON t.purge_id = ip.id
       JOIN (SELECT record_key, MAX(seq) AS seq FROM sync_outbox WHERE topic = 'identity' GROUP BY record_key) o
         ON o.record_key = t.case_id::text
      GROUP BY ip.id HAVING MAX(o.seq) > $1 ORDER BY MAX(o.seq) LIMIT $2`, [after, cap])).rows;
  const next = rows.length ? Number(rows[rows.length - 1].seq) : after;
  return { purges: rows.map((r) => ({ purgeId: r.id, performedAt: r.performed_at, caseCount: r.case_count, spillIds: r.spill_ids })), cursor: String(next), more: rows.length >= cap };
}

export async function currentYearLabel(db) {
  return (await currentYear(db)).label;
}
