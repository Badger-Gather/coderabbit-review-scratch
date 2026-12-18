/* MATCHING AND ASSIGNMENTS.
 *
 * Matching rules carried over from the legacy script (candidateSupporters_): an eligible supporter
 * is activated, Active for the current program year, Available and not away on a day the offer
 * could fall due (away.mjs), linked to an active intranet
 * account holding the Student Supporter role, has no history on this SPILL, and has a primary-topic
 * comfort score at or above the minimum. Ranking: primary score ↓, secondary score ↓, responses
 * this program year ↑, days since last response ↓ (capped at 31), then address. Resource-experience
 * scores are NOT used — they never were. A supporter also needs both forms' information on file
 * to be offered a SPILL at all: Coverage & Comfort answers (topic_comfort rows) and a filed
 * Resource Experience response. A readiness tick alone — a roster grandfather row, or a workbook
 * row held as evidence only — carries no answers and does not count (readiness.mjs ›
 * matchingFormsState). A form under a redo request (form-redo.mjs) counts as not filed until the
 * supporter refills it. Test accounts (account_kind 'test') are the one exception: exempt from the
 * forms requirement only, by the owner's ruling of 18 November 2026.
 *
 * Choosing candidates is a PROPOSAL. Nothing is sent until a Response Coordinator approves the
 * dispatch, and each supporter gets an individual email. The decision clock starts when the mail
 * service accepts the offer; the response window (24 / 36 overnight / 48 Finals) is chosen at that
 * dispatch, frozen, and starts running when the supporter accepts.
 *
 * A DECLINE does three more things (owner ruling, 18 November 2026): the freed slot is pre-filled with
 * the next ranked candidate as a proposal (still nothing sent until a coordinator approves); the
 * supporter may pause their offers until a date they pick, recorded as an Away range; and enough
 * declines in a row pause their offers automatically and email them (pauses.mjs). An offer that simply
 * runs out of time is never a decline and never counts toward the pause.
 */

/* Two monthly caps sit beside the open-assignment cap (the draft policies' workload aims,
 * built 2 December 2026): matching.max_assignments_per_month (seeded 1 — the drafts' about
 * one assignment per month) and matching.max_sensitive_per_month (seeded 0, no limit — the
 * drafts name no number). Both count the assignments a supporter accepted in the current
 * calendar month, on the campus's calendar; a sensitive assignment is one whose SPILL's
 * primary or secondary topic is on the cases.sensitive_topics list. At a cap, matching and
 * offers stop reaching the supporter until the month turns. The numbers are settings,
 * changed under Operations › Settings › How offers go out — never constants here. */

import { requireAgreed } from "./ai-policy.mjs";
import { SpillError, errTag } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { lockCase, bumpCase } from "./cases.mjs";
import { newAssignmentId, newReplyToken } from "../ids.mjs";
import { enqueue, hooks, retryFailed, suppressWhere } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { awayBetween, offerHorizon, addAway, assertAwayRange, MAX_RANGES } from "./away.mjs";
import { maybeAutoPause } from "./pauses.mjs";
import { maybeRecordStrike } from "./strikes.mjs";
import { OUTSTANDING } from "../../../site/shared/assignments.mjs";
import { getSetting, getSettings, currentPolicy, currentYear, policyById, breakActive, windowMode } from "../settings.mjs";
import { head, effectiveSite } from "../content.mjs";
import { fill } from "../../../site/shared/markup.mjs";
import { rolesFromLabels } from "../roles.mjs";
import { selectWindow, addHours, decisionDueAt, formatLocal, formatLocalShort, localDay, PROGRAM_TZ } from "../../../site/shared/time.mjs";
import { siteOrigin, testingOn } from "../testing-flag.mjs";
import { formsVisible } from "./forms.mjs";
import { resourceFiled } from "./readiness.mjs";
import { outstandingRedo } from "./form-redo.mjs";

const TERMINAL = ["declined", "returned", "not_usable", "cancelled", "withdrawn_proposal", "held_flagged", "dispatch_failed", "expired"];
export const OPEN = ["proposed", "approved", "offered", "accepted", "submitted", "revision_requested", "approved_response", "included"];

/* The sensitive topics and the recent window behind the matching screen's sensitive-load mark
 * (Wellbeing Procedure, Wellbeing article: a Coordinator should not keep handing high-sensitivity
 * SPILLs to the same Supporter without a check-in). The list lives in the cases.sensitive_topics
 * setting; where no list is stored, these five stand — the topics the SPILL form names as
 * sensitive. The check-in prompt build reads the same setting with the same predicate, so the
 * two agree once the branches assemble. A SPILL counts as sensitive when its primary topic is on
 * the list, or its secondary topic is on the list and is a real topic — the literal "none"
 * secondary never counts. Display only: the load never changes who is eligible or how anyone
 * ranks, and nothing new is recorded — it reads assignments already on file. */
export const DEFAULT_SENSITIVE_TOPICS = ["suicide", "self-harm", "violence", "abuse", "sexual-assault"];
export const SENSITIVE_LOAD_DAYS = 30;

export async function sensitiveTopics(db) {
  const raw = await getSetting(db, "cases.sensitive_topics", DEFAULT_SENSITIVE_TOPICS);
  return Array.isArray(raw) ? raw : DEFAULT_SENSITIVE_TOPICS;
}

export async function lockAssignment(db, assignmentId) {
  const a = (await db.query(`SELECT * FROM assignments WHERE id = $1 FOR UPDATE`, [assignmentId])).rows[0];
  if (!a) throw new SpillError("assignment.not_found", "assignment not found", { status: 404 });
  return a;
}

async function touch(db, a) {
  await syncTouch(db, "assignment_report", a.id);
  await syncTouch(db, "case_report", a.case_id);
}

/* ---------- eligibility and ranking ---------- */

/* Why someone can't be offered a SPILL now, or null when they can: the matching rules above, written
 * once. The list of candidates keeps the people this returns null for, and a refusal names the reason
 * (errors.ineligible.* in the portal), so the coordinator is told who, why and what puts it right.
 * In the order a coordinator would put things right. A fictional person (testing mode) can be offered
 * only a test SPILL. */
function ineligibility(r, { testCase, minimum, maxOpen, maxMonthly, maxSensitive, caseSensitive, ignoreTopicMinimum, ignoreForms = false }) {
  if (r.account_kind === "fixture" && !testCase) return "fictional";
  // A test account (lib/test-accounts.mjs) may take a real SPILL: the owner's ruling, 11 October 2026.
  if (!["intranet", "fixture", "test"].includes(r.account_kind) || !r.intranet_active || r.removed_from_spill) return "access";
  if (!rolesFromLabels(r.intranet_roles).includes("supporter")) return "role";
  if (r.record_status !== "Active") return "activation";
  if (r.annual_status !== "Active") return "year";
  if (r.availability !== "Available") return "unavailable";
  if (r.away) return "away";
  if (r.has_history) return "history";
  // Test accounts (account_kind 'test', lib/test-accounts.mjs) are exempt from the two forms
  // requirements only — the owner's ruling, 18 November 2026. They hold no forms; every other
  // rule in this list applies to them exactly as it does to a real supporter.
  const formsApply = r.account_kind !== "test";
  if (!ignoreForms && formsApply && !r.has_coverage) return "forms_coverage";
  if (!ignoreForms && formsApply && !r.has_resource) return "forms_resource";
  if (!ignoreTopicMinimum && Number(r.primary_score) < minimum) return "topic";
  if (maxOpen > 0 && r.open_count >= maxOpen) return "cap";
  if (maxMonthly > 0 && r.month_count >= maxMonthly) return "cap_month";
  if (caseSensitive && maxSensitive > 0 && r.sensitive_month_count >= maxSensitive) return "cap_sensitive";
  return null;
}

/* Which topics are sensitive: the cases.sensitive_topics setting (topic keys), shared with
 * the check-in prompts a sensitive SPILL's close raises; the fallback is the procedure's list.
 * A SPILL is sensitive when its primary topic is on the list, or its secondary topic is and
 * is not "none" — the check-in prompts' rule, so the two features mean the same thing. */
function topicsSensitive(topics, primaryTopic, secondaryTopic) {
  return topics.includes(primaryTopic)
    || (!!secondaryTopic && secondaryTopic !== "none" && topics.includes(secondaryTopic));
}

/* What ineligibility() and the ranking read, for everyone who could be a candidate (activated, Active
 * and Available this year, with SPILL access), or for one person whatever their state. A proposal being
 * re-checked before approval (`exceptAssignmentId`) is not history on its own SPILL. */
async function supporterFacts(db, { caseId = null, primaryTopic, secondaryTopic, personId = null, exceptAssignmentId = null }) {
  const year = await currentYear(db);
  const minimum = Number(await getSetting(db, "matching.minimum_topic_score", 1));
  const caps = await getSettings(db, ["matching.max_open_assignments", "matching.max_assignments_per_month", "matching.max_sensitive_per_month"]);
  const maxOpen = Number(caps["matching.max_open_assignments"] ?? 0);
  const maxMonthly = Number(caps["matching.max_assignments_per_month"] ?? 1);
  const maxSensitive = Number(caps["matching.max_sensitive_per_month"] ?? 0);
  const sensitive = await sensitiveTopics(db);
  const caseRow = caseId ? (await db.query(`SELECT is_test, primary_topic, secondary_topic FROM cases WHERE id = $1`, [caseId])).rows[0] || {} : {};
  const testCase = !!caseRow.is_test;
  const caseSensitive = topicsSensitive(sensitive, caseRow.primary_topic, caseRow.secondary_topic);
  const sensitiveSince = new Date(Date.now() - SENSITIVE_LOAD_DAYS * 86400000);
  const rows = (await db.query(
    `SELECT p.id, p.email, p.name, p.preferred_name, p.intranet_roles, p.intranet_active, p.removed_from_spill, p.account_kind,
            s.ssid, s.record_status, sy.annual_status, sy.availability,
            COALESCE(tp.score, 0) AS primary_score, tp.response AS primary_response,
            COALESCE(ts.score, 0) AS secondary_score, ts.response AS secondary_response,
            ((SELECT COUNT(*) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND c.program_year = $2 AND NOT c.is_test
                AND EXISTS (SELECT 1 FROM responses r WHERE r.assignment_id = a.id)) + COALESCE(sy.legacy_responses, 0))::int AS responses_this_year,
            GREATEST((SELECT MAX(r.submitted_at) FROM responses r JOIN assignments a ON a.id = r.assignment_id JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test), sy.legacy_last_response_at) AS last_response_at,
            (SELECT COUNT(*) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test AND a.status IN ('approved','offered','accepted','revision_requested'))::int AS open_count,
            (SELECT COUNT(*) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test AND a.accepted_at IS NOT NULL
                AND (a.accepted_at AT TIME ZONE $7) >= date_trunc('month', NOW() AT TIME ZONE $7)
                AND (a.accepted_at AT TIME ZONE $7) < date_trunc('month', NOW() AT TIME ZONE $7) + INTERVAL '1 month')::int AS month_count,
            (SELECT COUNT(*) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test AND a.accepted_at IS NOT NULL
                AND (a.accepted_at AT TIME ZONE $7) >= date_trunc('month', NOW() AT TIME ZONE $7)
                AND (a.accepted_at AT TIME ZONE $7) < date_trunc('month', NOW() AT TIME ZONE $7) + INTERVAL '1 month'
                AND (c.primary_topic = ANY($8) OR (c.secondary_topic IS NOT NULL AND c.secondary_topic <> 'none' AND c.secondary_topic = ANY($8))))::int AS sensitive_month_count,
            (SELECT COUNT(*) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test AND a.accepted_at IS NOT NULL
                AND a.accepted_at >= $9 AND a.case_id IS DISTINCT FROM $1
                AND (c.primary_topic = ANY($8) OR (c.secondary_topic IS NOT NULL AND c.secondary_topic <> 'none' AND c.secondary_topic = ANY($8))))::int AS sensitive_count,
            (SELECT MAX(a.accepted_at) FROM assignments a JOIN cases c ON c.id = a.case_id
              WHERE a.person_id = p.id AND NOT c.is_test AND a.accepted_at IS NOT NULL
                AND a.accepted_at >= $9 AND a.case_id IS DISTINCT FROM $1
                AND (c.primary_topic = ANY($8) OR (c.secondary_topic IS NOT NULL AND c.secondary_topic <> 'none' AND c.secondary_topic = ANY($8)))) AS sensitive_last_at,
            EXISTS (SELECT 1 FROM assignments a WHERE a.person_id = p.id AND a.case_id = $1 AND a.status <> 'withdrawn_proposal'
                      AND a.status <> 'dispatch_failed'
                      AND NOT (a.status = 'cancelled' AND a.offer_sent_at IS NULL)
                      AND a.id IS DISTINCT FROM $6::uuid) AS has_history,
            (EXISTS (SELECT 1 FROM topic_comfort tc WHERE tc.person_id = p.id)
             AND NOT EXISTS (SELECT 1 FROM form_redo_requests rr WHERE rr.person_id = p.id AND rr.form_key = 'topic_form' AND rr.cleared_at IS NULL)) AS has_coverage
       FROM people p
       LEFT JOIN supporters s ON s.person_id = p.id
       LEFT JOIN supporter_years sy ON sy.person_id = p.id AND sy.program_year = $2
       LEFT JOIN topic_comfort tp ON tp.person_id = p.id AND tp.topic_key = $3
       LEFT JOIN topic_comfort ts ON ts.person_id = p.id AND ts.topic_key = $4
      WHERE CASE WHEN $5::uuid IS NULL
                 THEN s.record_status = 'Active' AND sy.annual_status = 'Active' AND sy.availability = 'Available'
                      AND p.intranet_active AND NOT p.removed_from_spill
                 ELSE p.id = $5::uuid END`,
    [caseId, year.label, primaryTopic || "", secondaryTopic || "", personId, exceptAssignmentId, PROGRAM_TZ, sensitive, sensitiveSince])).rows;
  // Away on any day an offer made now could fall due (away.mjs): their earliest such range.
  const away = await awayBetween(db, rows.map((r) => r.id), await offerHorizon(db));
  for (const r of rows) r.away = away.get(r.id) || null;
  // Resource Experience is on file only when a filed response carries an answer
  // (readiness.mjs › resourceFiled): the workbook import files responses whose cells matched
  // no question, and their mere existence must not pass the forms gate.
  const resFiled = await resourceFiled(db, rows.map((r) => r.id));
  // A standing redo request (form-redo.mjs) reads as not filed until the supporter refills it.
  const redo = await outstandingRedo(db, rows.map((r) => r.id));
  for (const r of rows) r.has_resource = resFiled.has(r.id) && !(redo.get(r.id) || []).some((x) => x.formKey === "resource_form");
  return { rows, year: year.label, minimum, maxOpen, maxMonthly, maxSensitive, caseSensitive, testCase };
}

/* Why one person can't be offered this SPILL now — { reason, name, year, minimum, max } for the
 * portal's message — or null when they can. */
export async function whyIneligible(db, { caseId, personId, primaryTopic, ignoreTopicMinimum = false, exceptAssignmentId = null }) {
  // An id that isn't a person's (the browser sends them) names nobody: refused, never sent to the database.
  if (typeof personId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(personId)) return { reason: "access", name: "" };
  const f = await supporterFacts(db, { caseId, primaryTopic, personId, exceptAssignmentId });
  const r = f.rows[0];
  if (!r) return { reason: "access", name: "" };
  const reason = ineligibility(r, { ...f, ignoreTopicMinimum });
  return reason && { reason, name: r.preferred_name || r.name || "", year: f.year, minimum: f.minimum,
    max: reason === "cap_month" ? f.maxMonthly : reason === "cap_sensitive" ? f.maxSensitive : f.maxOpen,
    ...(reason === "away" ? { from: r.away.startsOn, until: r.away.endsOn } : {}) };
}

/* Everyone matching could offer a SPILL to on some day, away dates set aside (coverage.mjs counts those day by day):
 * ineligibility() with no SPILL, no topic minimum and no cap. A fictional or test person counts, as for a test SPILL. */
export async function offerPool(db) {
  const f = await supporterFacts(db, {});
  return f.rows.filter((r) => !ineligibility({ ...r, away: null }, { testCase: true, minimum: 0, maxOpen: 0, maxMonthly: 0, maxSensitive: 0, ignoreTopicMinimum: true }))
    .map((r) => ({ personId: r.id, name: r.name || r.preferred_name || "", isTest: r.account_kind === "fixture" }));
}

export async function eligibleSupporters(db, { caseId = null, primaryTopic, secondaryTopic, ignoreTopicMinimum = false, includeFormsMissing = false }) {
  const f = await supporterFacts(db, { caseId, primaryTopic, secondaryTopic });
  const now = Date.now();
  const out = [];
  for (const r of f.rows) {
    if (ineligibility(r, { ...f, ignoreTopicMinimum, ignoreForms: includeFormsMissing })) continue;
    const days = r.last_response_at ? Math.min(31, Math.max(0, Math.floor((now - new Date(r.last_response_at)) / 86400000))) : 31;
    out.push({ personId: r.id, email: r.email, name: r.preferred_name || r.name, ssid: r.ssid,
      primaryScore: Number(r.primary_score), primaryResponse: r.primary_response || "Not answered",
      secondaryScore: secondaryTopic ? Number(r.secondary_score) : 0, secondaryResponse: secondaryTopic ? (r.secondary_response || "Not answered") : null,
      responsesThisYear: r.responses_this_year, daysSinceResponse: days, openAssignments: r.open_count,
      sensitiveCount: r.sensitive_count, sensitiveLastAt: r.sensitive_last_at ? new Date(r.sensitive_last_at).toISOString() : null,
      isTest: r.account_kind === "test",
      formsMissing: r.account_kind === "test" ? [] : [...(!r.has_coverage ? ["topic_form"] : []), ...(!r.has_resource ? ["resource_form"] : [])] });
  }
  // Test accounts come after every real Student Supporter, whatever their scores.
  out.sort((a, b) => Number(a.isTest) - Number(b.isTest) || b.primaryScore - a.primaryScore || b.secondaryScore - a.secondaryScore ||
    a.responsesThisYear - b.responsesThisYear || b.daysSinceResponse - a.daysSinceResponse || a.email.localeCompare(b.email));
  out.forEach((c, i) => { c.rank = i + 1; });
  // Whether the View Form link on the Offer list has anything to open for this person:
  // formsVisible, the pop-up's own rules (coord.personForms), worked out for the whole list.
  if (out.length) {
    const visible = await formsVisible(db, out.map((c) => c.personId), { includeTest: await testingOn(db) });
    for (const c of out) c.formsOnFile = visible.has(c.personId);
  }
  return out;
}

/* 1st, 2nd, 3rd, 4th for the rank sentence in the summary below. */
function ordinal(n) {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
}

/* The stored summary reads exactly as the portal whyText (coordinator.js) builds it from these
 * same facts: one plain sentence per fact, in the sentences of the editable wording. Both are
 * built from the same registry keys (coord.match.why*), filled from the published content the
 * caller resolved, so editing a sentence in the editor changes the screen and every summary
 * stored from then on alike. (Before 3 December 2026 this function carried its own literal
 * copies of the sentences; the editability audit's crawl could not see them, because a stored
 * summary is data by the time it renders.) Summaries stored on offers made before an edit
 * keep the words they were stored with — they are saved records, not live text. */
function reasonsFor(c, primaryTopic, secondaryTopic, copy) {
  const w = (key, vars) => fill(copy[key], vars);
  const primary = c.primaryResponse === "Not answered" ? w("coord.match.whyPrimaryNone") : w("coord.match.whyPrimary", { response: c.primaryResponse });
  const secondary = !secondaryTopic ? w("coord.match.whyNoSecondary")
    : c.secondaryResponse === "Not answered" ? w("coord.match.whySecondaryNone") : w("coord.match.whySecondary", { response: c.secondaryResponse });
  const responses = c.responsesThisYear === 0 ? w("coord.match.whyResponsesNone")
    : c.responsesThisYear === 1 ? w("coord.match.whyResponsesOne") : w("coord.match.whyResponses", { count: String(c.responsesThisYear) });
  const days = c.daysSinceResponse >= 31 ? w("coord.match.whyDaysCap")
    : c.daysSinceResponse === 0 ? w("coord.match.whyDaysToday")
    : c.daysSinceResponse === 1 ? w("coord.match.whyDaysOne") : w("coord.match.whyDays", { days: String(c.daysSinceResponse) });
  const rank = w("coord.match.whyRank", { rank: ordinal(c.rank) });
  return {
    primary: { topic: primaryTopic, response: c.primaryResponse, score: c.primaryScore },
    secondary: secondaryTopic ? { topic: secondaryTopic, response: c.secondaryResponse, score: c.secondaryScore } : null,
    responsesThisYear: c.responsesThisYear, daysSinceResponse: c.daysSinceResponse, rank: c.rank,
    summary: w("coord.match.why", { primary, secondary, responses, days, rank }),
  };
}

/* Open slots: the places a new offer can go. The initial-offer setting sizes a batch of places;
 * when every place is taken, another batch of the same size opens — the setting is where offers
 * start, not where they stop. A place whose offers all ended reopens for the next supporter:
 * an Alternate after a decline, a Replacement after anything else. */
async function slotPlan(db, caseId) {
  const initial = Number(await getSetting(db, "matching.initial_offers", 5)) || 5;
  const rows = (await db.query(`SELECT * FROM assignments WHERE case_id = $1 ORDER BY slot, created_at`, [caseId])).rows;
  const bySlot = new Map();
  for (const r of rows) { if (!bySlot.has(r.slot)) bySlot.set(r.slot, []); bySlot.get(r.slot).push(r); }
  const place = (slot) => {
    const hist = (bySlot.get(slot) || []).filter((r) => r.status !== "withdrawn_proposal");
    if (hist.some((r) => !TERMINAL.includes(r.status))) return null;
    const prev = hist[hist.length - 1] || null;
    return { slot, type: !prev ? "Initial" : prev.status === "declined" ? "Alternate" : "Replacement", replaces: prev ? prev.id : null };
  };
  const highest = rows.reduce((m, r) => Math.max(m, r.slot || 0), 0);
  let ceiling = initial;
  while (ceiling < highest) ceiling += initial;
  const open = [];
  for (let slot = 1; slot <= ceiling; slot++) { const p = place(slot); if (p) open.push(p); }
  while (!open.length) {
    ceiling += initial;
    for (let slot = ceiling - initial + 1; slot <= ceiling; slot++) { const p = place(slot); if (p) open.push(p); }
  }
  return { initial, open, rows };
}

export async function recommend(db, caseId, { manual = false } = {}) {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [caseId])).rows[0];
  if (!c) throw new SpillError("case.not_found", "case not found", { status: 404 });
  if (c.status === "flagged" || c.status === "closed_flagged") throw new SpillError("case.flagged", "flagged");
  if (c.status !== "cleared") throw new SpillError("case.not_cleared", "case not cleared");
  // `manual` lists every matching-eligible supporter, including those below the topic minimum
  // (recorded as Manual Override when proposed below it). The portal always asks for the full
  // list and separates the two groups on screen, so each candidate is marked with whether they
  // fall below the minimum; the mark changes nothing about who is listed or offered. The topic
  // minimum is the only relaxation `manual` offers: supporters missing a form's information are
  // never listed (propose() refuses them by name — its own pool still reads them, so the refusal
  // can name the form).
  const candidates = await eligibleSupporters(db, { caseId, primaryTopic: c.primary_topic, secondaryTopic: c.secondary_topic, ignoreTopicMinimum: manual, includeFormsMissing: false });
  const minimum = Number(await getSetting(db, "matching.minimum_topic_score", 1));
  const plan = await slotPlan(db, caseId);
  const copy = effectiveSite((await head(db, "site")).data);
  return {
    openSlots: plan.open,
    candidates: candidates.map((x) => ({ ...x, belowMinimum: Number(x.primaryScore) < minimum, reasons: reasonsFor(x, c.primary_topic, c.secondary_topic, copy) })),
    shortage: candidates.length < plan.open.length ? { needed: plan.open.length, available: candidates.length } : null,
  };
}

/* Create proposed assignments. personIds in rank order fill the open slots. `manual` allows any
 * matching-eligible supporter (topic minimum ignored); only a pick below the topic minimum is
 * recorded as a Manual Override — the rest keep their slot's type, so the dispatch waiver in
 * approveDispatch reaches only the picks that needed it (WF-27). */
export async function propose(db, actor, { caseId, version, personIds, manual = false }) {
  const c = await lockCase(db, caseId, version);
  if (c.status === "flagged" || c.status === "closed_flagged") throw new SpillError("case.flagged", "flagged");
  if (c.status !== "cleared") throw new SpillError("case.not_cleared", "not cleared");
  const plan = await slotPlan(db, caseId);
  const pool = await eligibleSupporters(db, { caseId, primaryTopic: c.primary_topic, secondaryTopic: c.secondary_topic, ignoreTopicMinimum: manual, includeFormsMissing: manual });
  const byId = new Map(pool.map((p) => [p.personId, p]));
  const created = [];
  const ids = [...new Set(personIds || [])];
  const blocked = [];
  for (const id of ids.filter((x) => !byId.has(x))) {
    blocked.push(await whyIneligible(db, { caseId, personId: id, primaryTopic: c.primary_topic, ignoreTopicMinimum: manual }) || { reason: "access", name: "" });
  }
  // The manual list shows a supporter missing a form's information and lets them be ticked; the
  // refusal here is what stops the offer, naming each form they are missing.
  for (const id of ids) {
    const cand = byId.get(id);
    if (!cand) continue;
    for (const key of cand.formsMissing || []) blocked.push({ reason: key === "topic_form" ? "forms_coverage" : "forms_resource", name: cand.name });
  }
  if (blocked.length) refuseIneligible(blocked, "propose");
  // More supporters ticked than places open: further places are made, numbered after the
  // highest place this SPILL already has or holds open. Offers do not stop at the first batch.
  const fills = [...plan.open];
  let nextSlot = Math.max(0, ...plan.rows.map((r) => r.slot || 0), ...plan.open.map((s) => s.slot));
  while (fills.length < ids.length) fills.push({ slot: ++nextSlot, type: "Initial", replaces: null });
  const minimum = Number(await getSetting(db, "matching.minimum_topic_score", 1));
  const copy = effectiveSite((await head(db, "site")).data);
  for (let i = 0; i < ids.length; i++) {
    const cand = byId.get(ids[i]);
    const slot = fills[i];
    const belowMinimum = manual && Number(cand.primaryScore) < minimum;
    const type = belowMinimum ? "Manual Override" : slot.type;
    const assignmentId = await newAssignmentId(db, c.spill_id, type, slot.slot);
    const reasons = reasonsFor(cand, c.primary_topic, c.secondary_topic, copy);
    if (belowMinimum) { reasons.manual = true; reasons.summary = `${copy["coord.match.whyManual"]} ${reasons.summary}`; }
    const row = (await db.query(
      `INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, replaces_id, status, rank, match_reasons, proposed_by, reply_token)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'proposed',$8,$9,$10,$11) RETURNING *`,
      [assignmentId, caseId, cand.personId, cand.ssid, slot.slot, type, slot.replaces, cand.rank, JSON.stringify(reasons), actor.personId, newReplyToken()])).rows[0];
    created.push(row);
    await syncTouch(db, "assignment_report", row.id);
  }
  const next = await bumpCase(db, caseId, {});
  await caseEvent(db, caseId, "offers_proposed", { actorId: actor.personId, details: { count: created.length, manual } });
  return { created, version: next.version, shortage: pool.length < plan.open.length ? { needed: plan.open.length, available: pool.length } : null };
}

export async function withdrawProposal(db, actor, { assignmentId }) {
  const a = await lockAssignment(db, assignmentId);
  if (a.status !== "proposed") throw new SpillError("assignment.wrong_state", "only a proposal can be withdrawn");
  await db.query(`UPDATE assignments SET status = 'withdrawn_proposal', closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await caseEvent(db, a.case_id, "proposal_withdrawn", { actorId: actor.personId, details: { assignment: a.assignment_id } });
  await touch(db, a);
}

/* APPROVE DISPATCH — the Response Coordinator's gate before any offer leaves. */
export async function approveDispatch(db, actor, { caseId, version, assignmentIds }) {
  const c = await lockCase(db, caseId, version);
  if (c.status === "flagged" || c.status === "closed_flagged") throw new SpillError("case.flagged", "flagged");
  if (c.status !== "cleared") throw new SpillError("case.not_cleared", "not cleared");
  // Break Mode: no new offers go out while a break runs (the response window follows the mode below).
  if (await breakActive(db)) throw new SpillError("offers.on_break", "new offers are paused while Break Mode is on");
  const policy = await currentPolicy(db);
  const includeMessage = (await getSetting(db, "offers.include_message_in_email", true)) !== false;
  const screened = (await db.query(`SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'screened' ORDER BY version DESC LIMIT 1`, [caseId])).rows[0];
  const sender = (await getSetting(db, "mail.sender", {})) || {};
  const approved = [];
  const rows = [];
  for (const id of [...new Set(assignmentIds || [])]) {
    const a = await lockAssignment(db, id);
    if (a.case_id !== caseId) throw new SpillError("request.invalid", "assignment belongs to another case");
    if (a.status !== "proposed") throw new SpillError("assignment.wrong_state", `${a.assignment_id} is not awaiting approval`);
    rows.push(a);
  }
  // Each supporter is checked again as of now, on this SPILL (so a fictional supporter stays eligible
  // for a test SPILL), leaving their own proposal out of their history. Every one who can't be offered
  // it is named in one refusal, so nothing is approved until each is put right or withdrawn.
  const blocked = [];
  for (const a of rows) {
    const why = await whyIneligible(db, { caseId, personId: a.person_id, primaryTopic: c.primary_topic,
      ignoreTopicMinimum: a.type === "Manual Override", exceptAssignmentId: a.id });
    if (why) blocked.push({ ...why, assignment: a.assignment_id });
  }
  if (blocked.length) refuseIneligible(blocked, "approve");
  for (const a of rows) {
    const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
    await db.query(`UPDATE assignments SET status = 'approved', approved_by = $2, approved_at = NOW(), policy_id = $3, decision_hours = $4,
                      version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id, actor.personId, policy.id, policy.decision_hours]);
    await enqueue(db, {
      kind: "assignment_offer", dedupeKey: `assignment_offer:${a.id}`, caseId, assignmentId: a.id, isTest: c.is_test,
      recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token, createdBy: actor.personId,
      vars: { first_name: firstName(person), spill_id: c.spill_id, assignment_id: a.assignment_id,
        assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${a.id}`, coordinator_contact: sender.address || "spill@badgersupports.org" },
      data: { message: includeMessage && screened ? screened.body : "" },
    });
    approved.push(a.assignment_id);
    await touch(db, a);
  }
  await bumpCase(db, caseId, {});
  await caseEvent(db, caseId, "dispatch_approved", { actorId: actor.personId, details: { assignments: approved } });
  return { approved };
}

/* The refusal for supporters who can't be offered a SPILL: each one's name and reason travel with it
 * (`ineligible`), and `step` says what to do next — untick them before saving, or withdraw the saved
 * proposal before approving. Never an address. */
function refuseIneligible(blocked, step) {
  throw new SpillError("assignment.supporter_ineligible", blocked.map((b) => `${b.assignment || b.name}: ${b.reason}`).join("; "),
    { extra: { ineligible: blocked, step } });
}

export function firstName(p) {
  const n = String((p && (p.preferred_name || p.name)) || "").trim();
  return n ? n.split(/\s+/)[0] : "there";
}

/* ---------- supporter decisions ---------- */

async function requireOwnLive(db, actor, assignmentId) {
  const a = await lockAssignment(db, assignmentId);
  if (a.person_id !== actor.personId) throw new SpillError("assignment.not_yours", "not your assignment", { status: 403 });
  if (!actor.has("assignment.own")) throw new SpillError("perm.denied", "not an active supporter", { status: 403 });
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1 FOR UPDATE`, [a.case_id])).rows[0];
  if (["flagged", "closed_flagged"].includes(c.status) || a.status === "held_flagged") throw new SpillError("case.flagged", "flagged");
  // Once the final response is on its way or out, the offer is over: no decision on it can start
  // or change work on a finished SPILL.
  if (["sending", "sent", "closed"].includes(c.status)) throw new SpillError("case.wrong_state", "the final response has already gone out");
  return { a, c };
}

export async function accept(db, actor, { assignmentId, via = "portal", at = new Date() }) {
  const { a, c } = await requireOwnLive(db, actor, assignmentId);
  if (["accepted", "submitted", "revision_requested", "approved_response", "included"].includes(a.status)) {
    return { assignment: a, alreadyAccepted: true };   // a duplicate acceptance never restarts the clock
  }
  if (a.status === "expired") throw new SpillError("assignment.expired", "this offer has expired");
  if (a.status !== "offered") throw new SpillError("assignment.wrong_state", "this offer cannot be accepted now");
  // The decision deadline binds (WF-4): an accept after it is refused as expired instead of
  // starting the response clock late. (The refusal rolls this transaction back, so the
  // worker's next run is what closes the offer — minutes at most.)
  if (a.decision_due_at && at > new Date(a.decision_due_at)) {
    throw new SpillError("assignment.expired", "this offer has expired");
  }
  await requireAgreed(db, a.person_id);   // the Badger SPILL AI Policy, however the offer is accepted
  if (!a.response_hours) throw new SpillError("assignment.wrong_state", "offer has no response window");
  const due = addHours(at, a.response_hours);
  const row = (await db.query(`UPDATE assignments SET status = 'accepted', accepted_at = $2, response_due_at = $3, version = version + 1, updated_at = NOW()
                                WHERE id = $1 RETURNING *`, [a.id, at, due])).rows[0];
  const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
  await enqueue(db, {
    kind: "assignment_accepted", dedupeKey: `assignment_accepted:${a.id}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test,
    recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
    vars: { first_name: firstName(person), spill_id: c.spill_id, assignment_id: a.assignment_id, response_due_local: formatLocal(due),
      response_window_hours: String(a.response_hours), assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${a.id}` },
  });
  await caseEvent(db, a.case_id, "offer_accepted", { actorId: actor.personId, details: { assignment: a.assignment_id, via } });
  await touch(db, a);
  return { assignment: row };
}

export async function decline(db, actor, { assignmentId, via = "portal", pauseUntil = null }) {
  const { a, c } = await requireOwnLive(db, actor, assignmentId);
  if (a.status === "declined") return { assignment: a, already: true };
  if (a.status !== "offered") throw new SpillError("assignment.wrong_state", "this offer cannot be declined now");
  // The optional pause ("pause my offers until …") is fully validated before anything changes, so a bad date
  // never leaves a half-done decline behind.
  const pauseTo = pauseUntil ? String(pauseUntil).trim() : null;
  if (pauseTo) {
    const today = localDay(new Date());
    // A pause ending in the past is "those days have already passed" (away.past), not an ordering error.
    if (/^\d{4}-\d{2}-\d{2}$/.test(pauseTo) && pauseTo < today) throw new SpillError("away.past", "every day of the range has passed", { status: 400 });
    assertAwayRange(today, pauseTo, new Date());
    const kept = (await db.query(`SELECT COUNT(*)::int AS n FROM away_dates WHERE person_id = $1 AND ends_on >= $2::date`, [actor.personId, today])).rows[0].n;
    if (kept >= MAX_RANGES) throw new SpillError("away.too_many", `at most ${MAX_RANGES} ranges`, { status: 400 });
  }
  await db.query(`UPDATE assignments SET status = 'declined', declined_at = NOW(), closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await suppressWhere(db, `assignment_id = $1 AND kind IN ('decision_reminder')`, [a.id], "offer declined");
  await caseEvent(db, a.case_id, "offer_declined", { actorId: actor.personId, details: { assignment: a.assignment_id, via } });
  // The pause rides the Away system, recorded exactly as a range the supporter adds under Your Account.
  if (pauseTo) await addAway(db, actor, { startsOn: localDay(new Date()), endsOn: pauseTo });
  // The freed slot is pre-filled with the next ranked candidate as a proposal (nothing is sent by this).
  await prefillReplacement(db, a, c);
  // Enough declines in a row pause the supporter's offers and email them (pauses.mjs).
  await maybeAutoPause(db, { personId: actor.personId, isTestCase: !!c.is_test });
  await touch(db, a);
  await bumpCase(db, a.case_id, {});
  return { assignment: { ...a, status: "declined" } };
}

/* When a decline frees a slot, the next ranked candidate is saved into it as a proposal, ready for a Response
 * Coordinator to approve — nothing is dispatched or emailed by this; approveDispatch stays the only way an
 * offer leaves. The candidate comes from the same ranked pool the coordinator's list uses, so every
 * eligibility rule applies, the history exclusion included. No candidate left: the slot stays empty and the
 * recommend view's shortage signal stands. */
async function prefillReplacement(db, declined, c, freedBy = "declined") {
  if (!c || c.status !== "cleared") return null;
  const plan = await slotPlan(db, declined.case_id);
  const slot = plan.open.find((s) => s.replaces === declined.id);
  if (!slot) return null;
  const pool = await eligibleSupporters(db, { caseId: c.id, primaryTopic: c.primary_topic, secondaryTopic: c.secondary_topic });
  const cand = pool[0];
  if (!cand) return null;
  const assignmentId = await newAssignmentId(db, c.spill_id, slot.type, slot.slot);
  const copy = effectiveSite((await head(db, "site")).data);
  const reasons = reasonsFor(cand, c.primary_topic, c.secondary_topic, copy);
  reasons.prefilled = true;
  // The summary names the event that freed the slot: a decline and a silent expiry are different
  // facts on the record a coordinator acts on (fresh-context review, 2 December 2026).
  reasons.summary = `${copy[freedBy === "expired" ? "coord.match.whyPrefilledExpired" : "coord.match.whyPrefilled"]} ${reasons.summary}`;
  const row = (await db.query(
    `INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, replaces_id, status, rank, match_reasons, proposed_by, reply_token)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'proposed',$8,$9,NULL,$10) RETURNING *`,
    [assignmentId, c.id, cand.personId, cand.ssid, slot.slot, slot.type, slot.replaces, cand.rank, JSON.stringify(reasons), newReplyToken()])).rows[0];
  await caseEvent(db, c.id, "offer_prefilled", { actorKind: "system", details: { assignment: assignmentId, replaces: declined.assignment_id } });
  await syncTouch(db, "assignment_report", row.id);
  return row;
}

export async function returnAssignment(db, actor, { assignmentId }) {
  const { a } = await requireOwnLive(db, actor, assignmentId);
  if (!["accepted", "revision_requested"].includes(a.status)) throw new SpillError("assignment.wrong_state", "only an accepted assignment can be returned");
  await db.query(`UPDATE assignments SET status = 'returned', returned_at = NOW(), closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await suppressWhere(db, `assignment_id = $1 AND kind IN ('response_reminder')`, [a.id], "assignment returned");
  await caseEvent(db, a.case_id, "assignment_returned", { actorId: actor.personId, details: { assignment: a.assignment_id } });
  await touch(db, a);
  await bumpCase(db, a.case_id, {});
}

/* DEADLINE ENFORCEMENT (WF-4): the deadline policy's windows bind. When a decision deadline
 * passes with the offer still unanswered, or a response deadline passes with nothing submitted,
 * the assignment expires: it closes, its slot frees (slotPlan counts `expired` as terminal, and
 * the freed slot is a Replacement — the previous holder did not decline), queued reminders are
 * suppressed, and the expiry is on the case's history. An expired offer is never a decline, so
 * it cannot count toward a decline streak. The worker runs this on its normal cadence; accept
 * and submit refuse on the same comparison, so nothing slips through between runs.
 *
 * A revision_requested assignment is NOT expired at its response deadline: a revision request
 * leaves the deadline alone (docs/DECISIONS.md), so that deadline is the coordinator's to
 * extend or cancel, and a resubmission after it is still filed and recorded late.
 *
 * An accepted response expiring is also the accepted-then-silent moment (G10; owner ruling,
 * 2 December 2026): the freed slot is pre-filled with the next ranked candidate exactly as a
 * decline pre-fills it (nothing is sent until a coordinator approves the dispatch), the case
 * surfaces on Today as the named re-offer task (work.mjs › caseItems), and — only while the
 * strike switch is on — the silence is recorded as a strike (strikes.mjs). An offer expiring
 * unanswered does none of this: it was never accepted, so nobody went silent on work they took. */
export async function expireAssignment(db, assignmentId, at = new Date()) {
  const a = await lockAssignment(db, assignmentId);
  const offerDue = a.status === "offered" && a.decision_due_at && at > new Date(a.decision_due_at);
  const responseDue = a.status === "accepted" && a.response_due_at && at > new Date(a.response_due_at);
  if (!offerDue && !responseDue) return null;
  await db.query(`UPDATE assignments SET status = 'expired', closed_at = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id, at]);
  await suppressWhere(db, `assignment_id = $1 AND kind IN ('decision_reminder','response_reminder')`, [a.id], offerDue ? "offer expired" : "response deadline passed");
  await caseEvent(db, a.case_id, offerDue ? "offer_expired" : "response_expired", { actorKind: "system", details: { assignment: a.assignment_id, supporter: a.person_id } });
  if (responseDue) {
    const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [a.case_id])).rows[0];
    /* Each follow-on is isolated (fresh-context review, 2 December 2026): the expiry itself is
     * already recorded above, so a failure in either must neither abort the worker's deadline
     * pass nor be mistaken for the expiry failing. The failure is logged for an operator; the
     * pre-fill can still be made by hand from the SPILL's page, and the strike switch's record
     * is the only loss, never the deadline. */
    if (c) { try { await prefillReplacement(db, a, c, "expired"); } catch (e) { console.error("expiry pre-fill:", errTag(e)); } }
    try { await maybeRecordStrike(db, a, c); } catch (e) { console.error("expiry strike:", errTag(e)); }
  }
  await touch(db, a);
  await bumpCase(db, a.case_id, {});
  return { ...a, status: "expired" };
}

/* ---------- coordinator controls ---------- */

/* A reminder sent by hand (the owner, 10 October 2026: "an option to send someone a reminder manually during
 * the SPILL process"): the same reminder the scheduler sends before a deadline — to decide on an offer, or to
 * send a response — queued now. Since the reminders combine (3 December 2026) this is reached only from
 * Mail > Reminders (domain/reminders.mjs > sendOne), which has already stood down anyone with a reminder
 * sent or booked; the 6-hour cooldown below is the second lock, so no path can send a supporter two.
 * The usual checks at sending apply (decided, flagged, finished). */
export const MANUAL_REMINDER_HOURS = 6;
export async function remind(db, actor, { assignmentId }) {
  const a = await lockAssignment(db, assignmentId);
  const decision = a.status === "offered";
  if (!decision && !["accepted", "revision_requested"].includes(a.status)) throw new SpillError("assignment.wrong_state", "nothing is waiting on this supporter");
  const kind = decision ? "decision_reminder" : "response_reminder";
  const recent = (await db.query(
    `SELECT 1 FROM outbound_messages WHERE assignment_id = $1 AND dedupe_key LIKE $2 AND created_at > NOW() - make_interval(hours => $3) LIMIT 1`,
    [a.id, `${kind}:${a.id}:manual:%`, MANUAL_REMINDER_HOURS])).rows.length;
  if (recent) throw new SpillError("assignment.reminded_recently", "a reminder was sent by hand in the last few hours", { extra: { hours: MANUAL_REMINDER_HOURS } });
  const c = (await db.query(`SELECT is_test FROM cases WHERE id = $1`, [a.case_id])).rows[0];
  const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
  const due = new Date(decision ? a.decision_due_at : a.response_due_at);
  const q = await enqueue(db, {
    kind, dedupeKey: `${kind}:${a.id}:manual:${Date.now()}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test, createdBy: actor.personId,
    recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
    vars: { first_name: firstName(person), assignment_id: a.assignment_id, decision_due_local: formatLocal(a.decision_due_at),
      response_due_local: formatLocal(a.response_due_at), response_due_local_short: formatLocalShort(a.response_due_at),
      assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${a.id}` },
    data: { dueIso: due.toISOString() },
  });
  await caseEvent(db, a.case_id, "reminder_sent", { actorId: actor.personId, details: { assignment: a.assignment_id, kind } });
  return { queued: q.id, kind };
}

export async function cancel(db, actor, { assignmentId, notify = false }) {
  const a = await lockAssignment(db, assignmentId);
  if (a.status === "proposed") return withdrawProposal(db, actor, { assignmentId });
  if (!OUTSTANDING.includes(a.status)) {
    throw new SpillError("assignment.wrong_state", "this assignment can no longer be cancelled");
  }
  const wasOut = ["offered", "accepted", "revision_requested"].includes(a.status);
  await db.query(`UPDATE assignments SET status = 'cancelled', closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await suppressWhere(db, `assignment_id = $1`, [a.id], "assignment cancelled");
  if (notify && wasOut) {
    const c = (await db.query(`SELECT is_test FROM cases WHERE id = $1`, [a.case_id])).rows[0];
    const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
    await enqueue(db, { kind: "assignment_cancelled", dedupeKey: `assignment_cancelled:${a.id}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test,
      recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token, createdBy: actor.personId,
      vars: { first_name: firstName(person), assignment_id: a.assignment_id } });
  }
  await caseEvent(db, a.case_id, "assignment_cancelled", { actorId: actor.personId, details: { assignment: a.assignment_id, notify: !!notify } });
  await touch(db, a);
}

/* Resend a FAILED offer delivery (WF-5): the live equivalent of practice's resendFailed. The same
 * assignment goes back to `approved` — the state the send hooks read — and the failed message is
 * retried, so the supporter receives the same offer; nothing new is proposed and no second row is
 * created, which is also why a failed offer never blocks re-offering (see has_history).
 * A resend by hand also clears the automatic resend booked from the failure (WF-52, below):
 * the offer has been dealt with, so the booked try must not fire behind the coordinator's back. */
export async function resendFailed(db, actor, { assignmentId }) {
  const a = await lockAssignment(db, assignmentId);
  await resendFailedOffer(db, a, { actorId: actor.personId });
}

/* The resend itself, shared by the coordinator's button (WF-5) and the automatic retry (WF-52):
 * the assignment goes back to `approved` and the failed message is retried, so every check a
 * send makes — the pre-send hook's flagged-case, still-open and active-account suppressions —
 * applies to an automatic resend exactly as it does to one pressed by hand. */
async function resendFailedOffer(db, a, { actorId = null, automatic = false } = {}) {
  if (a.status !== "dispatch_failed") throw new SpillError("assignment.wrong_state", "only an offer whose email failed can be resent");
  const m = (await db.query(`SELECT id FROM outbound_messages WHERE assignment_id = $1 AND kind = 'assignment_offer' AND status = 'failed'`, [a.id])).rows[0];
  if (!m) throw new SpillError("assignment.wrong_state", "no failed offer email to resend");
  await db.query(`UPDATE assignments SET status = 'approved', auto_resend_due_at = NULL, version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await retryFailed(db, m.id, actorId);
  await caseEvent(db, a.case_id, automatic ? "offer_resent_auto" : "offer_resent",
    { actorId, actorKind: automatic ? "system" : "person", details: { assignment: a.assignment_id, ...(automatic ? { automatic: true } : {}) } });
  await touch(db, a);
}

/* AUTOMATIC RESEND (WF-52; the owner, 21 November 2026: "have the resent try once automatically
 * in 12 hours"): a failed offer is resent once on its own, 12 hours after the failure, so a
 * transient mail failure does not wait for a coordinator to notice it. The failure books the
 * try (hooks.onFailed.assignment_offer, below) and the worker spends it here, through the same
 * resend a coordinator presses — same message, same checks at sending. The try is claimed by
 * stamping auto_resend_used_at in the same transaction as the resend, so a crash leaves both
 * or neither and no second automatic send can follow; if the automatic try fails too, nothing
 * further is booked (the failure hook books only while auto_resend_used_at is empty), and the
 * Resend Offer button remains for a person. A fixed ruling, so a named constant like
 * MANUAL_REMINDER_HOURS above, not a setting. */
export const AUTO_RESEND_HOURS = 12;

export async function autoResendDue(db, now = new Date()) {
  let n = 0;
  const due = (await db.query(
    `SELECT id FROM assignments WHERE status = 'dispatch_failed' AND auto_resend_used_at IS NULL
       AND auto_resend_due_at IS NOT NULL AND auto_resend_due_at <= $1 ORDER BY auto_resend_due_at LIMIT 500`, [now])).rows;
  for (const r of due) if (await autoResendOne(db, r.id, now)) n++;
  return n;
}

async function autoResendOne(db, assignmentId, now) {
  const claimed = (await db.query(
    `UPDATE assignments SET auto_resend_used_at = $2, auto_resend_due_at = NULL, updated_at = NOW()
      WHERE id = $1 AND status = 'dispatch_failed' AND auto_resend_used_at IS NULL
        AND auto_resend_due_at IS NOT NULL AND auto_resend_due_at <= $2 RETURNING id`, [assignmentId, now])).rows[0];
  if (!claimed) return false;   // dealt with meanwhile: a resend by hand, a cancel, the final send
  const a = await lockAssignment(db, assignmentId);
  try {
    await resendFailedOffer(db, a, { automatic: true });
  } catch (e) {
    // Spent anyway: the state no longer allows the resend (the failed email was cancelled in
    // the queue, say). The offer is put back exactly as it was, the miss is on the case's
    // history, and nothing is booked again — never forced, never repeated.
    await db.query(`UPDATE assignments SET status = 'dispatch_failed', version = version + 1, updated_at = NOW() WHERE id = $1 AND status = 'approved'`, [a.id]);
    await caseEvent(db, a.case_id, "offer_auto_resend_skipped", { actorKind: "system", details: { assignment: a.assignment_id, error: e.code || "failed" } });
    await touch(db, a);
  }
  return true;
}

/* FINAL SEND — every assignment still open on the SPILL closes with the send, not only the offers
 * the send step ticked: an unticked offer, a proposal never dispatched, and a response that was
 * submitted or approved but not chosen all end here, so no offer outlives the final response.
 * A supporter the offer reached is told it is no longer needed; one it never reached is not.
 * The package's own assignments are kept: the sent hook marks them included. */
export async function closeOpenAssignments(db, actor, { caseId, keepAssignmentIds = [] }) {
  const keep = new Set(keepAssignmentIds);
  const rows = (await db.query(`SELECT id FROM assignments WHERE case_id = $1 ORDER BY created_at`, [caseId])).rows;
  for (const { id } of rows) {
    if (keep.has(id)) continue;
    const a = await lockAssignment(db, id);
    if (TERMINAL.includes(a.status) || a.status === "included") continue;
    if (["submitted", "approved_response"].includes(a.status)) {
      // cancel() refuses these — its OUTSTANDING list is offers still out — but an unchosen response
      // closes with the send too, and its writer is told, the same notice as a cancelled offer.
      await db.query(`UPDATE assignments SET status = 'cancelled', closed_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
      await suppressWhere(db, `assignment_id = $1`, [a.id], "assignment cancelled");
      const c = (await db.query(`SELECT is_test FROM cases WHERE id = $1`, [a.case_id])).rows[0];
      const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
      await enqueue(db, { kind: "assignment_cancelled", dedupeKey: `assignment_cancelled:${a.id}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test,
        recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token, createdBy: actor.personId,
        vars: { first_name: firstName(person), assignment_id: a.assignment_id } });
      await caseEvent(db, a.case_id, "assignment_cancelled", { actorId: actor.personId, details: { assignment: a.assignment_id, notify: true } });
      await touch(db, a);
    } else {
      await cancel(db, actor, { assignmentId: a.id, notify: true });
    }
  }
}

/* An explicit deadline change is recorded — which deadline, from, to, by whom, when — and the
 * supporter is told the new deadline. No reason is asked for or kept with the change. */
export async function changeDeadline(db, actor, { assignmentId, which, newDue }) {
  const a = await lockAssignment(db, assignmentId);
  const due = new Date(newDue);
  if (Number.isNaN(due.getTime()) || due <= new Date()) throw new SpillError("request.invalid", "the new deadline must be in the future");
  const col = which === "decision" ? "decision_due_at" : "response_due_at";
  if (which === "decision" && a.status !== "offered") throw new SpillError("assignment.wrong_state", "decision deadline applies only while awaiting a decision");
  if (which !== "decision" && !["accepted", "revision_requested"].includes(a.status)) throw new SpillError("assignment.wrong_state", "response deadline applies only after acceptance");
  const changes = [...(a.deadline_changes || []), { which, from: a[col], to: due.toISOString(), by: actor.personId, at: new Date().toISOString() }];
  await db.query(`UPDATE assignments SET ${col} = $2, deadline_changes = $3, version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id, due, JSON.stringify(changes)]);
  const c = (await db.query(`SELECT is_test FROM cases WHERE id = $1`, [a.case_id])).rows[0];
  const person = (await db.query(`SELECT preferred_name, name FROM people WHERE id = $1`, [a.person_id])).rows[0];
  await enqueue(db, { kind: "deadline_changed", dedupeKey: `deadline_changed:${a.id}:${which}:${due.toISOString()}`, caseId: a.case_id, assignmentId: a.id, isTest: c.is_test,
    recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token, createdBy: actor.personId,
    vars: { first_name: firstName(person), assignment_id: a.assignment_id, new_due_local: formatLocal(due),
      assignment_link: `${(await siteOrigin(db))}/portal/#/assignments/${a.id}` } });
  await caseEvent(db, a.case_id, "deadline_changed", { actorId: actor.personId, details: { assignment: a.assignment_id, which } });
  await touch(db, a);
}

/* ---------- mail hooks for offers ---------- */

hooks.preSend.assignment_offer = async (db, msg) => {
  const a = (await db.query(`SELECT a.status, c.status AS case_status FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.id = $1`, [msg.assignment_id])).rows[0];
  if (!a) return { suppress: "assignment missing" };
  if (["flagged", "closed_flagged"].includes(a.case_status)) return { suppress: "case flagged for leadership review" };
  if (a.status !== "approved") return { suppress: "this assignment is no longer open" };
  const p = (await db.query(`SELECT intranet_active, removed_from_spill FROM people p JOIN assignments a ON a.person_id = p.id WHERE a.id = $1`, [msg.assignment_id])).rows[0];
  if (!p || !p.intranet_active || p.removed_from_spill) return { suppress: "supporter account no longer active" };
  return null;
};

/* The response window is chosen at the FIRST dispatch and frozen; the decision deadline printed in
 * the email is this attempt's claim time + the decision window, moved out of the overnight window
 * when it would land there (time.mjs › decisionDueAt), which is exactly what onSent records. */
hooks.dispatchVars.assignment_offer = async (db, msg, claimedAt) => {
  const a = (await db.query(`SELECT * FROM assignments WHERE id = $1 FOR UPDATE`, [msg.assignment_id])).rows[0];
  const policy = await policyById(db, a.policy_id);
  let hours = a.response_hours, kind = a.window_kind;
  if (!hours) {
    const mode = await windowMode(db, claimedAt);
    const w = selectWindow(policy, claimedAt, mode);
    hours = w.hours; kind = w.kind;
    await db.query(`UPDATE assignments SET response_hours = $2, window_kind = $3, window_selected_at = $4 WHERE id = $1`, [a.id, hours, kind, claimedAt]);
  }
  return { decision_due_local: formatLocal(decisionDueAt(claimedAt, a.decision_hours, policy)), response_window_hours: String(hours) };
};

hooks.onSent.assignment_offer = async (db, msg, { claimedAt }) => {
  const a = (await db.query(`SELECT * FROM assignments WHERE id = $1 FOR UPDATE`, [msg.assignment_id])).rows[0];
  if (!a || a.status !== "approved") return;   // cancelled or held meanwhile: keep its status, the send is still recorded
  const due = decisionDueAt(claimedAt, a.decision_hours, await policyById(db, a.policy_id));
  await db.query(`UPDATE assignments SET status = 'offered', offer_sent_at = $2, decision_due_at = $3, version = version + 1, updated_at = NOW() WHERE id = $1`,
    [a.id, claimedAt, due]);
  await caseEvent(db, a.case_id, "offer_sent", { actorKind: "system", details: { assignment: a.assignment_id, message: msg.id } });
  await touch(db, a);
};

hooks.onFailed.assignment_offer = async (db, msg, reason) => {
  const a = (await db.query(`SELECT * FROM assignments WHERE id = $1 FOR UPDATE`, [msg.assignment_id])).rows[0];
  if (!a || a.status !== "approved") return;
  // WF-52: this failure books the one automatic resend, AUTO_RESEND_HOURS later — unless the
  // assignment's automatic try has already been spent (a failure OF the automatic try books
  // nothing further) or one is already booked.
  const bookAuto = !a.auto_resend_used_at && !a.auto_resend_due_at;
  await db.query(`UPDATE assignments SET status = 'dispatch_failed', version = version + 1, updated_at = NOW(),
      auto_resend_due_at = CASE WHEN $2 THEN NOW() + make_interval(hours => $3) ELSE auto_resend_due_at END
    WHERE id = $1`, [a.id, bookAuto, AUTO_RESEND_HOURS]);
  await caseEvent(db, a.case_id, "offer_send_failed", { actorKind: "system", details: { assignment: a.assignment_id, reason: String(reason).slice(0, 120), ...(bookAuto ? { autoResendHours: AUTO_RESEND_HOURS } : {}) } });
  await touch(db, a);
};

/* Reminders and notices about one assignment are suppressed once their action is done. */
for (const kind of ["decision_reminder", "response_reminder", "assignment_accepted", "revision_request", "deadline_changed"]) {
  hooks.preSend[kind] = async (db, msg) => {
    const a = (await db.query(`SELECT a.*, c.status AS case_status FROM assignments a JOIN cases c ON c.id = a.case_id WHERE a.id = $1`, [msg.assignment_id])).rows[0];
    if (!a) return { suppress: "assignment missing" };
    if (["flagged", "closed_flagged"].includes(a.case_status)) return { suppress: "case flagged for leadership review" };
    if (["sent", "closed"].includes(a.case_status) && kind !== "assignment_accepted") return { suppress: "SPILL already completed" };
    const due = msg.render_spec && msg.render_spec.data && msg.render_spec.data.dueIso;
    if (kind === "decision_reminder") {
      if (a.status !== "offered") return { suppress: "decision already made" };
      if (due && new Date(a.decision_due_at).toISOString() !== due) return { suppress: "deadline changed since this reminder was queued" };
    }
    if (kind === "response_reminder") {
      if (!["accepted", "revision_requested"].includes(a.status)) return { suppress: "response already submitted" };
      if (due && new Date(a.response_due_at).toISOString() !== due) return { suppress: "deadline changed since this reminder was queued" };
    }
    if (kind === "revision_request" && a.status !== "revision_requested") return { suppress: "no longer awaiting a revision" };
    if (["cancelled", "held_flagged", "withdrawn_proposal"].includes(a.status)) return { suppress: "this assignment is no longer open" };
    return null;
  };
}

export { formatLocalShort };
