/* TODAY — the work one person can act on, read from workflow state that already exists. Nothing here
 * decides anything: each item points at the screen where the work is done, and every action there is
 * authorised again as before. Each source is read only for a capability the person holds.
 *
 * An item never carries SPILL text, a reply, an email address or a phone number: a reference, a name
 * the person can already see on that screen, a deadline, and who has it.
 *
 *   { key, area, kind, state: "action" | "waiting" | "done", urgent, overdue, due, at, ref, vars, labels,
 *     owner: {id, name} | null, waitingOn, blocker, claim: "case" | "lead" | "task" | null, version, href, actor,
 *     lastActionAt }
 *
 * `lastActionAt` is when someone last acted on the item, from its recorded events (last-action.mjs
 * says what counts as an action), or null when nothing is recorded. The card shows it as the
 * portal's standing "last action" line; it is never derived from when the page was loaded.
 *
 * `test` says the work is Development Mode fictional data, read from the record's own marker in
 * each producer below: a test SPILL (cases.is_test — a scenario case included, since its
 * scenario_seeded marker rides on a test case), a fixture person (people.account_kind 'fixture'),
 * mail about either, a feedback row's own marker (testimonial_submissions.is_test,
 * migration 076 — those rows are deliberately unlinkable, so the flag is all they can carry),
 * or a portal bug report's sender (bug_reports keeps person_id so a report can be followed up;
 * a website report names nobody and is never test work). An Operations test account
 * (people.account_kind 'test') is never the marker: those accounts are standing accounts that
 * do real work, so their work rides on the underlying record's own marker, like anyone's.
 * workFor clears it on every item while Development Mode is off, the same
 * gate the case page puts on its scenario pill (actions/coordinator.mjs), so the pill the card
 * draws from it (work-ui.js) is a Development Mode signal, not a property of the record alone.
 *
 * `state` is the viewer's side of it: work someone else has taken is "waiting" for everyone else.
 * `key` names the issue (one SPILL, one application, one session) so later changes to the same issue
 * group together in the notification centre (notifications.mjs). */

import { listCases, CASE_STEP, OPEN_CASE_STATUSES } from "./case-list.mjs";
import { caseLastActions, personLastActions } from "../last-action.mjs";
import { LEADERSHIP_POSITIONS, windowOpen, activeInterests, openApplications, lifecycles, currentTemplates, pinnedDefs } from "./advancement.mjs";
import { zonedInstant } from "../../../site/shared/time.mjs";
import { stageFor, stagesFor } from "./readiness.mjs";
import { pipeline } from "./membership.mjs";
import { progressRows, FORM_KINDS } from "./applicants.mjs";
import { formAt, FILE_CHECK_KINDS } from "./forms.mjs";
import { allQuestions } from "../../../site/shared/forms.mjs";
import { automationReady } from "./recruitment.mjs";
import { preview as purgePreview } from "./purge.mjs";
import { readyTrainees } from "./practice.mjs";
import { testingOn } from "../testing-flag.mjs";
import { confirmableRoles, mayConfirm } from "../roles.mjs";
import { capsByRoleNow } from "../permissions.mjs";
import { openCheckins } from "./checkins.mjs";
import { openWaiting } from "./concerns.mjs";
import { openWaiting as rightsOpenWaiting, noticesWaiting as rightsNoticesWaiting } from "./rights.mjs";
import { unlessMissing } from "../db.mjs";
import { getSetting, getSettings } from "../settings.mjs";
import crypto from "node:crypto";

const DAY = 86400000;
const named = (id, name, preferred) => (id ? { id, name: preferred || name || "" } : null);
const iso = (d) => (d ? new Date(d).toISOString() : null);
const late = (d, now) => !!d && new Date(d).getTime() < now;

export async function workFor(db, principal, { now = Date.now() } = {}) {
  const me = principal.personId;
  const claims = await claimsByKey(db);
  const can = (c) => principal.has(c);
  const testing = await testingOn(db);
  // The viewer's own work is fictional exactly when the viewer is a fictional person (a test
  // account, or a master admin seeing the portal as one): their practice, onboarding and
  // leadership-application items below say so.
  const viewerTest = (await db.query(`SELECT account_kind FROM people WHERE id = $1`, [me])).rows[0]?.account_kind === "fixture";

  /* Each producer group reads into its own list, and the groups run at the same time
   * rather than one after another: a wide-permission Today used to wait for dozens of
   * queries in a line. The lists are joined in the order the groups have always run,
   * so the items — and their order going into the sort — are exactly what the
   * sequential build produced. The database pool bounds how many queries are actually
   * in flight at once (db.mjs: a pool of 3 per function instance). The two groups that
   * read through unlessMissing keep their order relative to each other: inside a
   * transaction it works through savepoints on the one connection, and two of them
   * overlapping could release each other's. */
  const groups = [];
  const withDefaults = (push) => (it) => push({ urgent: false, overdue: false, due: null, at: null, ref: "", vars: {}, labels: {}, owner: null,
    waitingOn: null, blocker: null, claim: null, version: null, actor: null, lastActionAt: null, test: false, ...it });
  const group = (run) => {
    const mine = [];
    groups.push({ mine, run: () => run(withDefaults((it) => mine.push(it))) });
  };
  let optionalLane = Promise.resolve();
  const optional = (fn) => { const p = optionalLane.then(fn); optionalLane = p.catch(() => {}); return p; };

  if (can("case.queue")) group((add) => caseItems(db, { add, can, now }));
  if (can("case.dispatch")) group((add) => optional(() => unlessMissing(db, () => questionItems(db, { add }), null, "case_questions")));
  if (can("case.triage")) group((add) => replyItems(db, { add, restricted: false }));
  if (can("leadership.read")) group((add) => replyItems(db, { add, restricted: true }));
  if (can("inbound.resolve")) group((add) => inboundItems(db, { add }));
  if (can("leadership.read")) group((add) => leadershipItems(db, { add, can }));
  if (can("concern.read") && !principal.platform) group((add) => optional(() => unlessMissing(db, () => concernItems(db, { add, can }), null, "concerns")));
  if (can("rights.read") && !principal.platform) group((add) => optional(() => unlessMissing(db, () => rightsItems(db, { add, can }), null, "rights_requests")));
  if (can("practice.review")) group((add) => practiceReviewItems(db, { add }));
  if (can("membership.activate") || can("practice.send")) group((add) => pipelineItems(db, { add, can }));
  if (can("applicants.read")) group((add) => applicantItems(db, { add, can, now }));
  if (can("recruitment.manage")) group((add) => recruitmentRequestItems(db, { add }));
  if (can("roles.confirm")) group((add) => confirmationItems(db, principal, { add }));
  // Held mail is not a task here any more (workflow review S2, 3 December 2026): the Today
  // page's held-mail card — counted from the caller's own held slice, held.list — serves every
  // slice-holder, so the claimable held-mail task the list used to carry (WF-15) is retired;
  // the card is the one place Today shows held mail. (Assembly, set 17: the safeguards
  // member's held-mail work-list item stays retired with it; its other waits join below.)
  if (can("applicants.manage")) group((add) => pauseItems(db, { add }));
  if (can("recruitment.approve")) group((add) => recruitmentApprovalItems(db, { add }));
  if (can("ops.health")) group((add) => opsItems(db, { add }));
  if (can("ops.bugs")) group((add) => bugItems(db, { add }));
  if (can("purge.preview")) group((add) => purgeItems(db, { add }));
  if (can("content.edit")) group((add) => contentItems(db, { add }));
  if (can("assignment.own")) group((add) => myAssignmentItems(db, me, { add, now }));
  if (can("assignment.own")) group((add) => optional(() => unlessMissing(db, () => myQuestionItems(db, me, { add, now }), null, "case_questions")));
  if (can("practice.own")) group((add) => myPracticeItems(db, me, { add, now, viewerTest }));
  if (can("forms.own") && !principal.master) group((add) => myOnboardingItems(db, me, { add, viewerTest }));
  if (can("advancement.apply")) group((add) => myAdvancementItems(db, me, { add, viewerTest }));
  if (can("advancement.read")) group((add) => advancementReviewItems(db, { add }));
  if (can("advancement.read")) group((add) => advancementActivationItems(db, { add }));
  group((add) => doneItems(db, me, { add, can, now }));

  await Promise.all(groups.map((g) => g.run()));
  const items = groups.flatMap((g) => g.mine);
  /* Supporter check-ins are read after the fan-out, not in it: the read is guarded by
   * unlessMissing (domain/checkins.mjs), whose savepoint protects the one transaction
   * only while no other producer's query is in flight beside it — in the fan-out, a
   * missing table would hand every concurrent producer an aborted transaction. */
  if (can("case.queue") || can("leadership.read")) {
    await unlessMissing(db, () => checkinItems(db, { add: withDefaults((it) => items.push(it)), can }), null, "case_checkins");
  }

  for (const it of items) {
    // The fictional marker shows only while Development Mode is on (the header note above).
    if (!testing) it.test = false;
    // Work someone has taken through a claim (no native owner column for it).
    if (it.claim === "task" && !it.owner && claims[it.key] && claims[it.key].kind === it.kind) it.owner = claims[it.key].owner;
    if (it.state === "action" && it.owner && it.owner.id !== me) { it.state = "waiting"; it.waitingOn = "owner"; }
    it.mine = !!(it.owner && it.owner.id === me);
    it.sig = [it.kind, it.state, it.owner ? it.owner.id : "", it.overdue ? 1 : 0, Number(it.vars.count || 0)].join("|");
  }
  return sortItems(items);
}

/* Needs action first (urgent, overdue, soonest deadline, oldest), then waiting (soonest), then done (newest). */
export function sortItems(items) {
  const rank = { action: 0, waiting: 1, done: 2 };
  const t = (d, fallback) => (d ? new Date(d).getTime() : fallback);
  return items.sort((a, b) => rank[a.state] - rank[b.state]
    || (a.state === "done" ? t(b.at, 0) - t(a.at, 0) : 0)
    || Number(b.urgent) - Number(a.urgent) || Number(b.overdue) - Number(a.overdue)
    || t(a.due, Infinity) - t(b.due, Infinity) || t(a.at, Infinity) - t(b.at, Infinity) || a.key.localeCompare(b.key));
}

export function counts(items) {
  const c = { action: 0, waiting: 0, done: 0, urgent: 0 };
  for (const it of items) { c[it.state]++; if (it.urgent && it.state === "action") c.urgent++; }
  return c;
}

async function claimsByKey(db) {
  const rows = (await db.query(
    `SELECT w.task_key, w.kind, w.person_id, p.name, p.preferred_name FROM work_claims w JOIN people p ON p.id = w.person_id`)).rows;
  return Object.fromEntries(rows.map((r) => [r.task_key, { kind: r.kind, owner: named(r.person_id, r.name, r.preferred_name) }]));
}

/* ---------------------------------------------------------------- SPILLs */

/* Accepted-then-silent expiries (G10): the latest assignment per SPILL that was accepted and then
 * expired at its response deadline, with the supporter's name and whether its freed slot already
 * holds a pre-filled proposal. While the SPILL still waits on that slot, Today names the task
 * case.reoffer instead of the generic offer/dispatch step. */
async function silentExpiries(db, caseIds) {
  const out = new Map();
  if (!caseIds.length) return out;
  const rows = (await db.query(
    `SELECT DISTINCT ON (a.case_id) a.case_id, a.id, a.person_id, p.name, p.preferred_name,
            EXISTS (SELECT 1 FROM assignments s WHERE s.replaces_id = a.id AND s.status = 'proposed') AS proposed_successor
       FROM assignments a JOIN people p ON p.id = a.person_id
      WHERE a.case_id = ANY($1) AND a.status = 'expired' AND a.accepted_at IS NOT NULL
      ORDER BY a.case_id, a.closed_at DESC NULLS LAST, a.id`, [caseIds])).rows;
  for (const r of rows) out.set(r.case_id, { name: r.preferred_name || r.name, proposedSuccessor: !!r.proposed_successor });
  return out;
}

async function caseItems(db, { add, can, now }) {
  /* The cases come from the one canonical list (case-list.mjs › listCases) — the same read
   * the Case Queue projects its rows from, so a SPILL stands at the same stage, with the
   * same coordinator and the same clocks, on both surfaces. Today's own open-case set and
   * its cap are applied here, as its own query applied them. */
  const all = await listCases(db, { now });
  const rows = all.filter((c) => OPEN_CASE_STATUSES.includes(c.status)).slice(0, 300);
  const silents = await silentExpiries(db, rows.map((c) => c.id));
  for (const c of rows) {
    // A SPILL's received time rides along apart from `at` (the last thing that happened on it),
    // so Today can order a list by when its SPILLs arrived (the owner, 25 November 2026).
    const base = { key: `case:${c.id}`, area: "spills", ref: c.spill_id, owner: named(c.current_coordinator, c.coordinator_name, c.coordinator_pref),
      claim: can("case.claim") ? "case" : null, version: c.version, actor: c.actor, href: `#/cases/${c.id}`, test: c.is_test, at: iso(c.last_at || c.received_at), receivedAt: iso(c.received_at),
      lastActionAt: c.last_action_at };
    if (c.status === "awaiting_screening") {
      add({ ...base, kind: "case.screen", state: can("case.screen") ? "action" : "waiting", waitingOn: "coordinator", at: iso(c.received_at) });
      continue;
    }
    if (c.status === "delivery_problem") {
      add({ ...base, kind: "case.delivery", state: can("case.send") ? "action" : "waiting", urgent: true, blocker: "delivery", waitingOn: "coordinator" });
      continue;
    }
    if (c.status === "package_approved" || c.status === "sending") {
      add({ ...base, kind: "case.sending", state: "waiting", waitingOn: "system" });
      continue;
    }
    if (c.pkg === "draft") {
      add({ ...base, kind: "case.approve", state: can("case.package") ? "action" : "waiting", waitingOn: "coordinator" });
      continue;
    }
    const step = CASE_STEP[c.stage] || CASE_STEP.needs_matches;
    const it = { ...base, kind: step.kind, state: step.waitingOn ? "waiting" : (can(step.need) ? "action" : "waiting"), waitingOn: step.waitingOn || "coordinator" };
    if (step.kind === "case.review") it.vars = { count: c.to_review };
    if (step.kind === "case.dispatch") it.vars = { count: c.proposed };
    if (step.kind === "case.decisions") it.due = iso(c.decision_due);
    if (step.kind === "case.responses") it.due = iso(c.response_due);
    if (step.waitingOn && late(it.due, now)) {
      // Past a supporter's deadline, in the minutes before the worker expires it: extending
      // the deadline still saves it; once expired, the slot has reopened instead.
      it.overdue = true;
      it.blocker = step.kind === "case.decisions" ? "decisionLate" : "responseLate";
      if (can("case.dispatch")) { it.state = "action"; it.waitingOn = null; }
    }
    // Accepted-then-silent (G10): while this SPILL still waits on the slot the silent supporter
    // freed, the task is named for what happened, not for the generic step. The slot's next
    // candidate was pre-filled at the expiry (assignments.mjs › expireAssignment), so the action
    // is the one-click approval of that dispatch on the SPILL's page; where the pre-fill found
    // nobody, the same page offers choosing by hand.
    const silent = silents.get(c.id);
    if (silent && (step.kind === "case.offer" || (step.kind === "case.dispatch" && silent.proposedSuccessor))) {
      it.kind = "case.reoffer";
      it.vars = { name: silent.name };
      it.state = (can("case.dispatch") || can("case.match")) ? "action" : "waiting";
      it.waitingOn = it.state === "action" ? null : "coordinator";
      it.overdue = true;
      it.due = null;
    }
    add(it);
  }
  // A sent SPILL under the manual completion rule (WF-9): nothing closes it automatically, so it
  // surfaces here with its close action until someone closes it on the SPILL's own page.
  if ((await getSettings(db, ["completion.rule"]))["completion.rule"] === "manual") {
    const sent = all.filter((c) => c.status === "sent")
      .sort((a, b) => new Date(a.final_sent_at).getTime() - new Date(b.final_sent_at).getTime()).slice(0, 100);
    for (const c of sent) {
      // The send itself is an action on the case: whichever is later, the last recorded event or the send.
      const acted = c.last_action_at;
      const lastActionAt = acted && new Date(acted) > new Date(c.final_sent_at) ? acted : iso(c.final_sent_at);
      add({ key: `case:${c.id}`, area: "spills", kind: "case.close", state: can("case.close") ? "action" : "waiting", waitingOn: "coordinator",
        ref: c.spill_id, owner: named(c.current_coordinator, c.coordinator_name, c.coordinator_pref), claim: can("case.claim") ? "case" : null,
        version: c.version, at: iso(c.final_sent_at), receivedAt: iso(c.received_at), lastActionAt, href: `#/cases/${c.id}`, test: c.is_test });
    }
  }
}

/* A Student Supporter's question about a SPILL still with supporters (questions.mjs): the SPILL's coordinator answers it,
 * else anyone who manages its offers. The SPILL ID, never the question. */
async function questionItems(db, { add }) {
  const rows = (await db.query(
    `SELECT q.id, q.case_id, q.asked_at, c.spill_id, c.is_test, c.current_coordinator, p.name AS owner_name, p.preferred_name AS owner_pref
       FROM case_questions q JOIN cases c ON c.id = q.case_id LEFT JOIN people p ON p.id = c.current_coordinator
      WHERE q.status = 'open' AND c.status NOT IN ('flagged','closed_flagged') ORDER BY q.asked_at LIMIT 200`)).rows;
  for (const r of rows) {
    add({ key: `question:${r.id}`, area: "spills", kind: "case.question", state: "action", ref: r.spill_id,
      owner: named(r.current_coordinator, r.owner_name, r.owner_pref), at: iso(r.asked_at), lastActionAt: iso(r.asked_at), href: `#/cases/${r.case_id}?questions=1`, test: r.is_test });
  }
}

async function replyItems(db, { add, restricted }) {
  const rows = (await db.query(
    `SELECT t.id, t.kind, t.status, t.created_at, t.assigned_to, p.name, p.preferred_name, c.spill_id, c.id AS case_id,
            COALESCE(c.is_test, ic.is_test, FALSE) AS is_test
       FROM triage_items t LEFT JOIN cases c ON c.id = t.case_id
       LEFT JOIN inbound_messages im ON im.id = t.inbound_id LEFT JOIN cases ic ON ic.id = im.case_id
       LEFT JOIN people p ON p.id = t.assigned_to
      WHERE t.status <> 'resolved' AND t.restricted = $1 ORDER BY t.created_at LIMIT 200`, [restricted])).rows;
  for (const r of rows) {
    add({ key: `reply:${r.id}`, area: "spills", kind: restricted ? "reply.restricted" : "reply", state: "action", ref: r.spill_id || "", test: !!r.is_test,
      owner: named(r.assigned_to, r.name, r.preferred_name), claim: "task", at: iso(r.created_at), lastActionAt: iso(r.created_at), urgent: restricted,
      href: restricted && r.case_id ? `#/leadership/${r.case_id}` : "#/triage" });
  }
}

async function inboundItems(db, { add }) {
  const rows = (await db.query(
    `SELECT i.id, i.received_at, c.spill_id, a.assignment_id, pa.practice_id,
            (i.is_test OR COALESCE(c.is_test, ac.is_test, o.is_test, fp.account_kind = 'fixture', FALSE)) AS is_test
       FROM inbound_messages i
       LEFT JOIN cases c ON c.id = i.case_id LEFT JOIN assignments a ON a.id = i.assignment_id LEFT JOIN cases ac ON ac.id = a.case_id
       LEFT JOIN practice_attempts pa ON pa.id = i.practice_attempt_id
       LEFT JOIN outbound_messages o ON o.id = i.outbound_id LEFT JOIN people fp ON fp.id = i.from_person_id
      WHERE i.status = 'exception' ORDER BY i.received_at LIMIT 200`)).rows;
  for (const r of rows) {
    add({ key: `inbound:${r.id}`, area: "spills", kind: "inbound", state: "action", ref: r.spill_id || r.assignment_id || r.practice_id || "", test: !!r.is_test,
      claim: "task", at: iso(r.received_at), receivedAt: iso(r.received_at), lastActionAt: iso(r.received_at), href: "#/triage" });
  }
}

async function leadershipItems(db, { add, can }) {
  const rows = (await db.query(
    `SELECT l.case_id, l.flagged_at, l.assigned_reviewer, l.version, l.consult_status, l.soc_status, c.spill_id, c.is_test, p.name, p.preferred_name
       FROM leadership_reviews l JOIN cases c ON c.id = l.case_id LEFT JOIN people p ON p.id = l.assigned_reviewer
      WHERE l.closed_at IS NULL ORDER BY l.flagged_at LIMIT 200`)).rows;
  const lastActions = await caseLastActions(db, rows.map((r) => r.case_id));
  for (const r of rows) {
    add({ key: `lead:${r.case_id}`, area: "leadership", kind: "lead.review", state: can("leadership.act") ? "action" : "waiting", waitingOn: "leadership",
      urgent: true, ref: r.spill_id, test: !!r.is_test, owner: named(r.assigned_reviewer, r.name, r.preferred_name), claim: can("leadership.act") ? "lead" : null,
      version: r.version, at: iso(r.flagged_at), lastActionAt: lastActions.get(r.case_id) || null, href: `#/leadership/${r.case_id}` });
  }
}

/* Supporter check-ins waiting after a sensitive SPILL closed (domain/checkins.mjs): one
 * item per Supporter, held by the Coordinator the prompt names. The SPILL is closed, so
 * this is the one piece of work a closed SPILL can still hold — and it blocks nothing:
 * it waits here until someone records the check-in on the SPILL's own page. */
async function checkinItems(db, { add, can }) {
  const rows = await openCheckins(db);
  const mayRecord = can("case.claim") || can("leadership.act");
  for (const r of rows) {
    const flagged = r.case_status === "closed_flagged";
    add({ key: `checkin:${r.id}`, area: flagged ? "leadership" : "spills", kind: "case.checkin",
      state: mayRecord ? "action" : "waiting", waitingOn: "coordinator",
      ref: r.spill_id, vars: { name: r.supporter_preferred || r.supporter_name },
      owner: named(r.coordinator_id, r.coordinator_name, r.coordinator_preferred),
      at: iso(r.created_at), lastActionAt: iso(r.created_at),
      href: flagged ? `#/leadership/${r.case_id}` : `#/cases/${r.case_id}`, test: r.is_test });
  }
}
/* Confidential concerns waiting (domain/concerns.mjs): one item carrying a count, for the
 * people who can read concerns — leadership, and nobody else. The producer above asks for
 * concern.read before this runs, so the count itself reaches no Coordinator: a concern about
 * a Coordinator is not inferable from anyone else's Today. */
async function concernItems(db, { add, can }) {
  const w = await openWaiting(db);
  if (!w.count) return;
  add({ key: "concern:open", area: "leadership", kind: "concern.open",
    state: can("concern.act") ? "action" : "waiting", waitingOn: "leadership",
    vars: { count: String(w.count) }, at: w.latestAt, lastActionAt: w.latestAt, test: w.allTest, href: "#/leadership/concerns" });
}

/* Submitter rights requests waiting (domain/rights.mjs): one item carrying a count, for
 * the people who can read requests — the Associate Directors and Admins, and nobody else.
 * The producer above asks for rights.read before this runs, so the count itself reaches no
 * Coordinator: that a submitter has asked after their records is leadership's knowledge. */
async function rightsItems(db, { add, can }) {
  const w = await rightsOpenWaiting(db);
  if (w.count) {
    add({ key: "rights:open", area: "leadership", kind: "rights.open",
      state: can("rights.act") ? "action" : "waiting", waitingOn: "leadership",
      vars: { count: String(w.count) }, at: w.latestAt, lastActionAt: w.latestAt, test: w.allTest, href: "#/leadership/rights" });
  }
  /* Customised notices waiting for a person's words (design §3.6, D-6): a second item,
   * under its own key, that stays on Today until the notice is sent — the lasting record
   * of a notice that waits, where the pop-up on the rights screen is only a prompt. */
  const n = await rightsNoticesWaiting(db);
  if (!n.count) return;
  add({ key: "rights:notices", area: "leadership", kind: "rights.notices",
    state: can("rights.act") ? "action" : "waiting", waitingOn: "leadership",
    vars: { count: String(n.count) }, at: n.latestAt, lastActionAt: n.latestAt, test: n.allTest, href: "#/leadership/rights" });
}

async function practiceReviewItems(db, { add }) {
  const rows = (await db.query(
    `SELECT a.id, a.practice_id, a.reviewer_id, a.updated_at, t.name AS trainee, t.preferred_name AS trainee_pref, t.account_kind AS trainee_kind, r.name, r.preferred_name,
            (SELECT MAX(x.submitted_at) FROM practice_responses x WHERE x.attempt_id = a.id) AS submitted_at
       FROM practice_attempts a JOIN people t ON t.id = a.person_id LEFT JOIN people r ON r.id = a.reviewer_id
      WHERE a.status = 'submitted' ORDER BY a.updated_at LIMIT 200`)).rows;
  for (const r of rows) {
    add({ key: `practice:${r.id}`, area: "people", kind: "practice.review", state: "action", ref: r.practice_id, test: r.trainee_kind === "fixture",
      vars: { name: r.trainee_pref || r.trainee }, owner: named(r.reviewer_id, r.name, r.preferred_name), at: iso(r.submitted_at || r.updated_at),
      lastActionAt: iso(r.submitted_at || r.updated_at),
      href: `#/practice-review/${r.id}` });
  }
}

/* ---------------------------------------------------------------- People */

async function pipelineItems(db, { add, can }) {
  for (const p of await pipeline(db)) {
    if (p.stage === "awaiting_activation" && can("membership.activate")) {
      // No received time: nothing was received. The card is judged by the person's own last
      // action, which pipeline() already reads (the owner, 3 December 2026: every card on
      // Today carries a time indication, and none is invented).
      add({ key: `person:${p.personId}`, area: "people", kind: "person.activate", state: "action", vars: { name: p.name }, ref: p.ssid || "", test: !!p.isTest,
        claim: "task", href: `#/membership/${p.personId}`, lastActionAt: p.lastActionAt || null });
    }
  }
  // The practice count is the Send list's own set (practice.mjs › readyTrainees), not the
  // pipeline's "ready" stage: the stage also counts people the Send page leaves out (an inactive
  // Connect account cannot be sent a practice SPILL), so the number on Today and on the Practice
  // tabs used to promise trainees the list did not hold.
  if (can("practice.send")) {
    const ready = await readyTrainees(db);
    // A ready trainee's card has no received time either: the work began with their own last
    // step, so their last action is the time the card is judged by (3 December 2026, as above).
    const acted = await personLastActions(db, ready.map((p) => p.personRef));
    for (const p of ready) {
      add({ key: `person:${p.personRef}`, area: "people", kind: "person.practice", state: "action", vars: { name: p.name }, ref: p.ssid || "", test: !!p.isTest,
        claim: "task", href: "#/practice-send", lastActionAt: acted.get(p.personRef) || null });
    }
  }
}

async function applicantItems(db, { add, can, now }) {
  const rows = await progressRows(db, { includeTest: await testingOn(db) });
  const manage = can("applicants.manage");
  const waiting = {};
  const waitingTest = {};
  const sessions = {};
  // An aggregate (a stage's waiting count, a session's attendance) is fictional only when every
  // row it counts is: it also counts real applicants whenever there are any.
  const waitingSince = {};
  const countWaiting = (stage, isTest, createdAt) => { waiting[stage] = (waiting[stage] || 0) + 1; waitingTest[stage] = (waitingTest[stage] !== false) && !!isTest;
    const t = createdAt ? new Date(createdAt).getTime() : NaN;
    if (!Number.isNaN(t) && (waitingSince[stage] === undefined || t < new Date(waitingSince[stage]).getTime())) waitingSince[stage] = createdAt; };
  /* Files a reviewer has not marked checked yet hold their requirement back (forms.mjs ›
   * markFileChecked), and the Files task below names them. A Forms stage whose only missing
   * requirements are held back that way is waiting on the reviewer, not the applicant, so it
   * does not join the stage's "waiting on the applicant" count. */
  const unchecked = manage ? await uncheckedFiles(db) : null;
  const reqsSetting = (await getSetting(db, "membership.new_requirements", {})) || {};
  const neededKinds = FORM_KINDS.filter((k) => reqsSetting[k]);
  const countStage = (r) => {
    if (r.stage === "forms" && unchecked) {
      const missing = neededKinds.filter((k) => !(r.done || {})[k]);
      const blocked = new Set([...(unchecked.blocked.get(r.id) || []), ...(r.person_id ? unchecked.blocked.get(r.person_id) || [] : [])]);
      if (missing.length && missing.every((k) => blocked.has(k))) return;
    }
    countWaiting(r.stage, r.is_test, r.created_at);
  };
  for (const r of rows) {
    /* The review card carries the applicant's sequential number (AP-0142…) as its reference
     * (Nicholas, 21 November 2026). Today decides whether references are drawn through its
     * Show Email IDs checkbox; the random AP code never leaves the Applicants pages. */
    const base = { key: `applicant:${r.id}`, area: "people", vars: { name: r.name }, claim: "task", href: `#/applicants/${r.id}`, test: r.is_test };
    if (r.stage === "review") {
      add({ ...base, kind: "applicant.review", ref: r.display_id || "", state: manage ? "action" : "waiting", waitingOn: "membership", at: iso(r.created_at), lastActionAt: r.lastActionAt || null });
    } else if (["failed", "inactive"].includes(r.connect_status) && ["forms", "connect", "practice"].includes(r.stage)) {
      add({ ...base, kind: "applicant.connect", state: manage ? "action" : "waiting", waitingOn: "membership", blocker: `connect.${r.connect_status}`, at: iso(r.updated_at), lastActionAt: r.lastActionAt || null });
      // They are in that stage's Applicants list too, so the stage's waiting count includes them:
      // it used to skip everyone diverted to the card above, and read lower than the list it
      // links to.
      if (["invited", "no_show", "forms", "connect"].includes(r.stage)) countStage(r);
    } else if (["invited", "no_show", "forms", "connect"].includes(r.stage)) {
      countStage(r);
    }
    // A session that has ended with people still marked "coming": attendance to record.
    const ev = r.training_event;
    if (r.status === "invited" && r.attendance === "rsvp" && ev && r.training_event_id) {
      const end = ev.endUtc || ev.startUtc || (ev.date ? `${ev.date}T23:59:00Z` : null);
      if (end && new Date(end).getTime() < now) {
        const s = (sessions[r.training_event_id] = sessions[r.training_event_id] || { name: ev.name || "", end, count: 0, allTest: true });
        s.count++;
        s.allTest = s.allTest && !!r.is_test;
      }
    }
  }
  for (const [id, s] of Object.entries(sessions)) {
    add({ key: `attendance:${id}`, area: "people", kind: "training.attendance", state: manage ? "action" : "waiting", waitingOn: "membership",
      vars: { session: s.name, count: s.count }, claim: "task", at: iso(s.end), test: !!s.allTest, href: "#/applicants?tab=checkin" });
  }
  for (const [stage, n] of Object.entries(waiting)) {
    // The aggregate's time is its oldest waiting application's arrival: how long the stage
    // has been waiting at its longest (the owner, 3 December 2026: every card a time).
    add({ key: `applicants:${stage}`, area: "people", kind: "applicants.waiting", state: "waiting", waitingOn: "applicants",
      vars: { count: n }, labels: { stage: `status.applicant.${stage}` }, test: !!waitingTest[stage], at: iso(waitingSince[stage]),
      // The stage's list lives in Membership › Onboarding since the combine (3 December 2026);
      // a caller without membership.read follows it to the applicants list instead — the same
      // list, kept there for applicants-only roles.
      href: can("membership.read") ? `#/membership?tab=pipeline&stage=${stage}` : `#/applicants?tab=list&stage=${stage}` });
  }
  if (manage && unchecked && unchecked.count) {
    add({ key: "applicants:files", area: "people", kind: "applicants.files", state: "action", vars: { count: unchecked.count }, claim: "task",
      at: iso(unchecked.since), test: unchecked.allTest, href: "#/applicants?tab=responses" });
  }
}

/* The uploaded files that carry a requirement (Recognize, Respond, Refer, or an agreement) and
 * no reviewer's check yet: how many there are, when the oldest arrived, and whose requirement
 * each one holds back. The form a response was answered on decides which of its questions carry
 * a requirement, so each response's definition is read at its own version, as the response page
 * reads it. Keyed by both the applicant and the person a response can belong to. */
async function uncheckedFiles(db) {
  const rows = (await db.query(
    `SELECT f.created_at, f.question_id, r.form_key, r.forms_version, r.applicant_id, r.person_id, r.is_test
       FROM form_files f JOIN form_responses r ON r.id = f.response_id
      WHERE f.checked_at IS NULL`)).rows;
  const defs = new Map();
  const out = { count: 0, since: null, allTest: true, blocked: new Map() };
  for (const f of rows) {
    const cacheKey = `${f.form_key}:${f.forms_version}`;
    if (!defs.has(cacheKey)) defs.set(cacheKey, await formAt(db, f.form_key, f.forms_version));
    const q = allQuestions(defs.get(cacheKey)).find((x) => x.id === f.question_id);
    if (!q || !FILE_CHECK_KINDS.includes(q.satisfies)) continue;
    out.count++;
    out.allTest = out.allTest && !!f.is_test;
    if (!out.since || new Date(f.created_at).getTime() < new Date(out.since).getTime()) out.since = f.created_at;
    for (const owner of [f.applicant_id, f.person_id]) {
      if (!owner) continue;
      if (!out.blocked.has(owner)) out.blocked.set(owner, new Set());
      out.blocked.get(owner).add(q.satisfies);
    }
  }
  return out;
}

/* Roles SPILL confirms that this person may confirm (roles.mjs › mayConfirm), never their own. */
async function confirmationItems(db, principal, { add }) {
  const mine = confirmableRoles(await capsByRoleNow(db)).filter((r) => mayConfirm(principal, r));
  const rows = (await db.query(
    `SELECT rc.person_id, rc.role, rc.observed_at, p.name, p.preferred_name, p.account_kind FROM role_confirmations rc JOIN people p ON p.id = rc.person_id
      WHERE rc.status = 'pending' AND rc.role = ANY($1) AND rc.person_id <> $2 ORDER BY rc.observed_at LIMIT 100`, [mine, principal.personId])).rows;
  for (const r of rows) {
    add({ key: `role:${r.person_id}:${r.role}`, area: "people", kind: "roles.confirm", state: "action", vars: { name: r.preferred_name || r.name }, test: r.account_kind === "fixture",
      labels: { role: `portal.role.${r.role}` }, claim: "task", at: iso(r.observed_at), href: "#/ops/roles" });
  }
}

/* Supporters paused by a second automatic decline, waiting for a coordinator to clear the
 * pause. The Declines fold in Operations › Settings is the only list of them, and a pause never
 * expires, so the wait is named here for the people who can clear one (applicants.manage, the
 * fold's own gate). Counted by supporter: one entry per person, however many pauses they hold. */
async function pauseItems(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(DISTINCT sp.person_id)::int AS n, MIN(sp.set_at) AS since,
            BOOL_AND(p.account_kind = 'fixture') AS all_test
       FROM supporter_pauses sp JOIN people p ON p.id = sp.person_id
      WHERE sp.cleared_at IS NULL AND sp.coordinator_clear`)).rows[0];
  if (r && r.n) {
    add({ key: "pauses:coordinator", area: "people", kind: "pauses.coordinator", state: "action", vars: { count: r.n }, claim: "task",
      at: iso(r.since), test: !!r.all_test, href: "#/ops/settings?set=ops.declines" });
  }
}

/* ---------------------------------------------------------------- website and operations */

/* Requests from the public Get Involved page, waiting in Membership › Recruitment. Nothing else
 * in the portal names them, so the people who handle them (recruitment.manage, the page's own
 * gate) get the count here, and only while a request is open. */
async function recruitmentRequestItems(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(created_at) AS since, BOOL_AND(is_test) AS all_test
       FROM recruitment_requests WHERE status = 'open'`)).rows[0];
  if (r && r.n) {
    add({ key: "recruitment:requests", area: "people", kind: "recruitment.requests", state: "action", vars: { count: r.n }, claim: "task",
      at: iso(r.since), test: !!r.all_test, href: "#/membership?tab=recruitment" });
  }
}

/* The recruitment automation's approval lapses whenever a covered email or setting changes:
 * the fingerprint no longer matches, automatic recruitment emails are suppressed at send time,
 * and nothing else says so. While recruitment is switched on and the approval does not hold,
 * the people who can renew it (recruitment.approve, the approval's own gate) carry the task. */
async function recruitmentApprovalItems(db, { add }) {
  if ((await getSetting(db, "recruitment.enabled", false)) !== true) return;
  if (await automationReady(db)) return;
  add({ key: "recruitment:approval", area: "ops", kind: "recruitment.approval", state: "action", claim: "task", href: "#/ops/recruitment" });
}

async function opsItems(db, { add }) {
  const broken = (await db.query(
    `SELECT component, last_error_at FROM integration_status WHERE last_error_at IS NOT NULL AND last_error_at > COALESCE(last_success_at, 'epoch'::timestamptz)
      ORDER BY last_error_at`)).rows;
  for (const r of broken) {
    add({ key: `integration:${r.component}`, area: "ops", kind: "ops.integration", state: "action", ref: r.component, blocker: "integration",
      claim: "task", at: iso(r.last_error_at), href: "#/ops/health" });
  }
  const mail = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(updated_at) AS since FROM outbound_messages WHERE status IN ('failed','uncertain') AND NOT is_test`)).rows[0];
  if (mail.n) add({ key: "mail:attention", area: "ops", kind: "ops.mail", state: "action", vars: { count: mail.n }, claim: "task", at: iso(mail.since), href: "#/mail" });
  const drive = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(created_at) AS since FROM form_files WHERE drive_copied_at IS NULL AND drive_attempts >= 5 AND response_id IS NOT NULL AND NOT is_test`)).rows[0];
  // The aggregate's time is its oldest stuck file's arrival (3 December 2026: every card a time).
  if (drive.n) add({ key: "drive:stuck", area: "ops", kind: "ops.drive", state: "action", vars: { count: drive.n }, claim: "task", at: iso(drive.since), href: "#/ops/health" });
}

/* Bug reports filed in the portal. The Bug Reports page is their only home, so the count rides
 * Today for the people who can open it (ops.bugs, the page's own gate). A portal report keeps
 * its sender, so the test flag follows the sender the way the other counts read theirs: the
 * item is test only when every open report's sender is a fixture person (BOOL_AND); a website
 * report names nobody, so it is never test work and keeps the item unmarked. */
async function bugItems(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(b.created_at) AS since,
            BOOL_AND(COALESCE(p.account_kind = 'fixture', FALSE)) AS all_test
       FROM bug_reports b LEFT JOIN people p ON p.id = b.person_id
      WHERE b.status = 'open'`)).rows[0];
  if (r && r.n) {
    add({ key: "ops:bugs", area: "ops", kind: "ops.bugs", state: "action", vars: { count: r.n }, claim: "task",
      at: iso(r.since), test: !!r.all_test, href: "#/ops/bugs" });
  }
}

/* Completed SPILLs whose identity link is still held. Erasing stays a person's act on the Purge
 * page; what was missing is the backlog being named anywhere. The count is the Purge page's own
 * count — purge.preview's selection, blockers already excluded — for the people who may preview
 * a purge (purge.preview, the page's own gate). */
async function purgeItems(db, { add }) {
  const p = await purgePreview(db, {});
  if (p && p.purgeable) {
    // The preview already marks each SPILL (cases.is_test, the Purge page's own pill); the
    // count item reads the same markers the way the other counts read theirs — test only
    // when every purgeable SPILL is a test SPILL.
    const purgeable = p.items.filter((i) => !i.blockers.length);
    add({ key: "ops:purge", area: "ops", kind: "ops.purge", state: "action", vars: { count: p.purgeable }, claim: "task",
      test: purgeable.every((i) => i.test), href: "#/purge" });
  }
}

async function contentItems(db, { add }) {
  // Stored drafts raise no task (the owner, 23 November 2026: "Fix the count in the next SPILL
  // set"). Since the publish-only ruling the editor can neither show nor clear the rows stored
  // in content_drafts, so a task counted from them could never clear itself; Today counts only
  // what the editor can show and clear. The stored rows themselves stay in their table,
  // untouched.
  const t = (await db.query(`SELECT COUNT(*)::int AS n, BOOL_AND(is_test) AS test FROM testimonial_submissions WHERE status = 'pending'`)).rows[0];
  if (t.n) add({ key: "testimonials", area: "website", kind: "content.testimonials", state: "action", vars: { count: t.n }, claim: "task", href: "#/content?tab=feedback", test: !!t.test });
}

/* ---------------------------------------------------------------- one's own work */

async function myAssignmentItems(db, me, { add, now }) {
  const rows = (await db.query(
    `SELECT a.id, a.status, a.decision_due_at, a.response_due_at, a.updated_at, c.spill_id, c.is_test FROM assignments a JOIN cases c ON c.id = a.case_id
      WHERE a.person_id = $1 AND c.status = 'cleared' AND a.status IN ('offered','accepted','revision_requested','submitted') ORDER BY a.updated_at`, [me])).rows;
  const kind = { offered: "mine.offer", accepted: "mine.write", revision_requested: "mine.revise", submitted: "mine.submitted" };
  for (const r of rows) {
    const due = r.status === "offered" ? r.decision_due_at : r.status === "submitted" ? null : r.response_due_at;
    add({ key: `assignment:${r.id}`, area: "mine", kind: kind[r.status], state: r.status === "submitted" ? "waiting" : "action",
      waitingOn: r.status === "submitted" ? "coordinator" : null, ref: r.spill_id, test: !!r.is_test, due: iso(due), overdue: late(due, now), at: iso(r.updated_at),
      lastActionAt: iso(r.updated_at),
      owner: { id: me, name: "" }, href: `#/assignments/${r.id}` });
  }
}

/* Your questions: waiting for an answer, and answered this week. Hidden with the SPILL once it is flagged. */
async function myQuestionItems(db, me, { add, now }) {
  const rows = (await db.query(
    `SELECT q.id, q.status, q.asked_at, q.answered_at, q.assignment_id, c.spill_id, c.is_test FROM case_questions q JOIN cases c ON c.id = q.case_id
      WHERE q.asked_by = $1 AND c.status NOT IN ('flagged','closed_flagged')
        AND (q.status = 'open' OR (q.status = 'answered' AND q.answered_at > $2)) ORDER BY q.asked_at LIMIT 50`, [me, new Date(now - 7 * DAY)])).rows;
  for (const r of rows) {
    if (r.status === "open") {
      add({ key: `myquestion:${r.id}`, area: "mine", kind: "mine.question", state: "waiting", waitingOn: "coordinator", ref: r.spill_id, test: !!r.is_test,
        at: iso(r.asked_at), lastActionAt: iso(r.asked_at), owner: { id: me, name: "" }, href: `#/assignments/${r.assignment_id}` });
    } else {
      add({ key: `done:answer:${r.id}`, area: "mine", kind: "done.answered", state: "done", ref: r.spill_id, test: !!r.is_test, at: iso(r.answered_at), href: `#/assignments/${r.assignment_id}` });
    }
  }
}

async function myPracticeItems(db, me, { add, now, viewerTest }) {
  const rows = (await db.query(
    `SELECT id, practice_id, status, decision_due_at, response_due_at, updated_at FROM practice_attempts
      WHERE person_id = $1 AND status IN ('offered','accepted','revision_requested','submitted') ORDER BY updated_at`, [me])).rows;
  const kind = { offered: "mine.practiceOffer", accepted: "mine.practiceWrite", revision_requested: "mine.practiceRevise", submitted: "mine.practiceSubmitted" };
  for (const r of rows) {
    const due = r.status === "offered" ? r.decision_due_at : r.status === "submitted" ? null : r.response_due_at;
    add({ key: `mypractice:${r.id}`, area: "mine", kind: kind[r.status], state: r.status === "submitted" ? "waiting" : "action",
      waitingOn: r.status === "submitted" ? "coordinator" : null, ref: r.practice_id, test: viewerTest, due: iso(due), overdue: late(due, now), at: iso(r.updated_at),
      lastActionAt: iso(r.updated_at),
      owner: { id: me, name: "" }, href: `#/practice/${r.id}` });
  }
}

/* Your leadership application, while it is yours to act on (advancement.mjs): interest
 * recorded and no application started (start it), or a draft — including one sent back for
 * information — (carry on with it). Once an application is sent the task goes: Your Account's
 * Leadership Opportunities section tracks it from there, and this producer adds nothing.
 * The position's closing day is the deadline, when its window has one. */
async function myAdvancementItems(db, me, { add, viewerTest }) {
  /* One read per table for all positions at once (advancement.mjs: activeInterests,
   * openApplications, lifecycles), where this used to read interest, application,
   * lifecycle and template position by position. Which positions produce an item is
   * decided before any title is read, exactly as the per-position reads decided it. */
  const interests = await activeInterests(db, me);
  if (!interests.size) return;
  const [apps, lcs] = await Promise.all([openApplications(db, me), lifecycles(db)]);
  const live = [];
  for (const position of LEADERSHIP_POSITIONS) {
    const interest = interests.get(position);
    if (!interest) continue;
    const app = apps.get(position) || null;
    if (app && !["draft", "returned"].includes(app.status)) continue;
    const lc = lcs.get(position);
    if (!app && !windowOpen(lc)) continue;
    live.push({ position, interest, app, lc });
  }
  if (!live.length) return;
  const withApps = live.filter((x) => x.app);
  const defs = withApps.length ? await pinnedDefs(db, withApps.map((x) => x.app)) : new Map();
  const currents = live.some((x) => !x.app) ? await currentTemplates(db) : new Map();
  for (const { position, interest, app, lc } of live) {
    const due = lc.window && lc.window.mode === "window" && lc.window.closes
      ? iso(zonedInstant(lc.window.closes, "23:59")) : null;
    const title = app ? defs.get(app.id).title : currents.get(position).def.title;
    const mine = { owner: { id: me, name: "" }, area: "mine", vars: { title }, due, test: viewerTest, href: `#/advancement/apply/${position}` };
    if (!app) {
      add({ ...mine, key: `advancement:${position}`, kind: "advancement.interest", state: "action", at: iso(interest.expressed_at) });
    } else {
      add({ ...mine, key: `advancement:${app.id}`, kind: "advancement.application", state: "action", at: iso(app.updated_at) });
    }
  }
}

/* Leadership Applications waiting on the reviewers (stream 3): one item per position with
 * the count standing on the review line — sent, under review, recommended, or approved and
 * waiting for its appointment to be confirmed. Gated on advancement.read, the review
 * screens' own capability; the item names the position's application by its template's
 * title and lands on that position's review list. */
async function advancementReviewItems(db, { add }) {
  /* The counts for every position in one grouped read, and the titles from the one
   * shared head read, where this used to count and read the template position by
   * position. */
  const { rows } = await db.query(
    `SELECT a.position, COUNT(*)::int AS n, MIN(a.submitted_at) AS oldest, BOOL_AND(p.account_kind = 'fixture') AS test
       FROM leadership_applications a JOIN people p ON p.id = a.person_id
      WHERE a.status IN ('submitted', 'under_review', 'recommended', 'approved') GROUP BY a.position`);
  const counts = new Map(rows.map((r) => [r.position, r]));
  const live = LEADERSHIP_POSITIONS.filter((position) => counts.get(position) && counts.get(position).n);
  if (!live.length) return;
  const templates = await currentTemplates(db);
  for (const position of live) {
    const r = counts.get(position);
    const title = templates.get(position).def.title;
    add({ key: `advancement-review:${position}`, area: "people", kind: "advancement.review",
      state: "action", vars: { count: r.n, title }, claim: "task", at: iso(r.oldest), test: !!r.test,
      href: `#/advancement/review/${position}` });
  }
}

/* Leadership appointments waiting to be activated (stream 5): one item per position with the
 * count standing on it, under the same advancement.read gate as the review items. An appointment
 * waits from its confirmation until its role has landed and been confirmed in SPILL; the item
 * clears itself the moment the last one activates, because Today is computed from state. */
async function advancementActivationItems(db, { add }) {
  /* As the review items above: one grouped read for every position, titles from the
   * one shared head read. */
  const { rows } = await db.query(
    `SELECT a.position, COUNT(*)::int AS n, MIN(a.confirmed_at) AS oldest, BOOL_AND(p.account_kind = 'fixture') AS test
       FROM leadership_appointments a JOIN people p ON p.id = a.person_id
      WHERE a.activated_at IS NULL GROUP BY a.position`);
  const counts = new Map(rows.map((r) => [r.position, r]));
  const live = LEADERSHIP_POSITIONS.filter((position) => counts.get(position) && counts.get(position).n);
  if (!live.length) return;
  const templates = await currentTemplates(db);
  for (const position of live) {
    const r = counts.get(position);
    const title = templates.get(position).def.title;
    add({ key: `advancement-activation:${position}`, area: "people", kind: "advancement.activation",
      state: "action", vars: { count: r.n, title }, claim: "task", at: iso(r.oldest), test: !!r.test,
      href: `#/advancement/review/${position}` });
  }
}

const OWN_FORMS = ["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"];

/* When a person's own onboarding work arrived, and when they last acted on it. The arrival is
 * their application's; a person who never applied (roster, added by hand) arrived when their
 * record was made. The last action is their latest piece of onboarding evidence this year.
 * Both are the person's own times — nothing is read off anyone else's work, and no time is
 * invented (the owner, 3 December 2026: every card carries a time indication). */
async function myOnboardingTimes(db, me, req) {
  const row = (await db.query(
    `SELECT COALESCE((SELECT MAX(created_at) FROM applicants WHERE person_id = $1),
                     (SELECT created_at FROM people WHERE id = $1)) AS arrived`, [me])).rows[0];
  const acted = Object.values(req || {}).map((r) => r && r.at).filter(Boolean)
    .map((d) => new Date(d).getTime()).filter((n) => !Number.isNaN(n));
  return { at: iso(row && row.arrived), lastActionAt: acted.length ? new Date(Math.max(...acted)).toISOString() : null };
}

async function myOnboardingItems(db, me, { add, viewerTest }) {
  const st = await stageFor(db, me);
  const req = st.readiness.requirements;
  const missing = OWN_FORMS.filter((k) => req[k] && req[k].required && !req[k].done);
  const mine = { owner: { id: me, name: "" }, area: "mine", test: viewerTest, ...(await myOnboardingTimes(db, me, req)) };
  if (st.stage === "active") return;
  if (req.training && req.training.required && !req.training.done) add({ ...mine, key: "me:training", kind: "mine.training", state: "waiting", waitingOn: "training", href: null });
  if (missing.length) add({ ...mine, key: "me:forms", kind: "mine.forms", state: "action", vars: { count: missing.length }, href: "#/myforms" });
  if (st.stage === "ready") add({ ...mine, key: "me:practice", kind: "mine.waitPractice", state: "waiting", waitingOn: "coordinator", href: null });
  if (st.stage === "awaiting_activation") add({ ...mine, key: "me:activation", kind: "mine.waitActivation", state: "waiting", waitingOn: "membership", href: null });
}

/* ---------------------------------------------------------------- done in the last week */

async function doneItems(db, me, { add, can }) {
  const since = new Date(Date.now() - 7 * DAY);
  /* One read per kind of finished work, run at the same time like the groups in
   * workFor: each kind collects into its own list and the lists join in the order
   * the kinds have always been added. */
  const blocks = [];
  const block = (run) => {
    const mine = [];
    blocks.push({ mine, run: () => run((it) => mine.push(it)) });
  };
  if (can("case.queue")) block(async (done) => {
    const rows = (await db.query(`SELECT id, spill_id, final_sent_at, is_test FROM cases WHERE final_sent_at > $1 ORDER BY final_sent_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) done({ key: `done:sent:${r.id}`, area: "spills", kind: "done.sent", ref: r.spill_id, test: !!r.is_test, at: iso(r.final_sent_at), href: `#/cases/${r.id}` });
  });
  if (can("case.triage")) block(async (done) => {
    const rows = (await db.query(
      `SELECT t.id, t.resolved_at, c.spill_id, c.is_test FROM triage_items t LEFT JOIN cases c ON c.id = t.case_id
        WHERE t.resolved_at > $1 AND t.resolved_by = $2 AND NOT t.restricted ORDER BY t.resolved_at DESC LIMIT 20`, [since, me])).rows;
    for (const r of rows) done({ key: `done:reply:${r.id}`, area: "spills", kind: "done.reply", ref: r.spill_id || "", test: !!r.is_test, at: iso(r.resolved_at), href: "#/triage" });
  });
  if (can("leadership.read")) block(async (done) => {
    const rows = (await db.query(
      `SELECT l.case_id, l.closed_at, c.spill_id, c.is_test FROM leadership_reviews l JOIN cases c ON c.id = l.case_id WHERE l.closed_at > $1 ORDER BY l.closed_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) done({ key: `done:lead:${r.case_id}`, area: "leadership", kind: "done.lead", ref: r.spill_id, test: !!r.is_test, at: iso(r.closed_at), href: `#/leadership/${r.case_id}` });
  });
  if (can("practice.review")) block(async (done) => {
    const rows = (await db.query(
      `SELECT a.id, a.practice_id, a.approved_at, p.name, p.preferred_name, p.account_kind FROM practice_attempts a JOIN people p ON p.id = a.person_id
        WHERE a.approved_at > $1 ORDER BY a.approved_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) done({ key: `done:practice:${r.id}`, area: "people", kind: "done.practice", ref: r.practice_id, vars: { name: r.preferred_name || r.name }, test: r.account_kind === "fixture",
      at: iso(r.approved_at), href: `#/practice-review/${r.id}` });
  });
  if (can("membership.activate")) block(async (done) => {
    const rows = (await db.query(
      `SELECT y.person_id, y.activated_at, p.name, p.preferred_name, p.account_kind FROM supporter_years y JOIN people p ON p.id = y.person_id
        WHERE y.activated_at > $1 ORDER BY y.activated_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) done({ key: `done:activated:${r.person_id}`, area: "people", kind: "done.activated", vars: { name: r.preferred_name || r.name }, test: r.account_kind === "fixture",
      at: iso(r.activated_at), href: `#/membership/${r.person_id}` });
  });
  if (can("applicants.manage")) block(async (done) => {
    const rows = (await db.query(
      `SELECT id, ref, name, status, decided_at FROM applicants WHERE decided_at > $1 AND status IN ('invited','declined') AND NOT is_test
        ORDER BY decided_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) done({ key: `done:applicant:${r.id}`, area: "people", kind: r.status === "invited" ? "done.invited" : "done.declined", ref: r.ref,
      vars: { name: r.name }, at: iso(r.decided_at), href: `#/applicants/${r.id}` });
  });
  if (can("assignment.own")) block(async (done) => {
    const rows = (await db.query(
      `SELECT DISTINCT ON (a.id) a.id, r.submitted_at, c.spill_id, c.is_test FROM responses r JOIN assignments a ON a.id = r.assignment_id JOIN cases c ON c.id = a.case_id
        WHERE a.person_id = $1 AND r.submitted_at > $2 AND c.status NOT IN ('flagged','closed_flagged') ORDER BY a.id, r.submitted_at DESC LIMIT 20`, [me, since])).rows;
    for (const r of rows) done({ key: `done:mine:${r.id}`, area: "mine", kind: "done.mine", ref: r.spill_id, test: !!r.is_test, at: iso(r.submitted_at), href: `#/assignments/${r.id}` });
  });
  await Promise.all(blocks.map((b) => b.run()));
  for (const b of blocks) for (const it of b.mine) add({ state: "done", ...it });
}

/* ---------------------------------------------------------------- the summary counts, without the build
 *
 * notify.summary is asked for every minute by every open portal tab, and it needs only the
 * counts, the practice counts and a work mark — not Today's items, and not the notification
 * reconcile (that stays on work.today / notify.list, which build the items anyway). This is
 * workFor's counting counterpart: the same producers, the same capability gates, the same
 * claim/owner state change at the end, read with counting and batched queries instead of a
 * build — the per-person stage loop in readyTrainees is read through stagesFor, and a cleared
 * SPILL's stage is worked out from one assignments read for every cleared SPILL at once.
 * What it returns is exactly what counts(items) and the summary's practice filter would
 * return for workFor's items, plus a digest the live marks carry as Today's mark: the lite
 * items' fingerprints (key, kind, state, owner, urgency, deadline, count), so the mark moves
 * when the work moves. Done items never reach the summary counts, so they are not counted
 * here; their fingerprints ride in the digest only. */
export async function summaryCounts(db, principal, { now = Date.now() } = {}) {
  const me = principal.personId;
  const can = (c) => principal.has(c);
  const claims = await claimsByKey(db);
  const testing = await testingOn(db);
  const lite = [];
  const add = (it) => lite.push({ urgent: false, overdue: false, due: null, at: null, varsCount: 0, ownerId: null, claim: null, ...it });
  const groups = [];
  const group = (run) => groups.push(run);
  let optionalLane = Promise.resolve();
  const optional = (fn) => { const p = optionalLane.then(fn); optionalLane = p.catch(() => {}); return p; };

  if (can("case.queue")) group(() => caseCounts(db, { add, can, now }));
  if (can("case.dispatch")) group(() => optional(() => unlessMissing(db, () => questionCounts(db, { add }), null, "case_questions")));
  if (can("case.triage")) group(() => replyCounts(db, { add, restricted: false }));
  if (can("leadership.read")) group(() => replyCounts(db, { add, restricted: true }));
  if (can("inbound.resolve")) group(() => inboundCounts(db, { add }));
  if (can("leadership.read")) group(() => leadershipCounts(db, { add, can }));
  if (can("practice.review")) group(() => practiceReviewCounts(db, { add }));
  if (can("membership.activate") || can("practice.send")) group(() => pipelineCounts(db, { add, can }));
  if (can("applicants.read")) group(() => applicantCounts(db, { add, can, now, testing }));
  if (can("recruitment.manage")) group(() => recruitmentRequestCounts(db, { add }));
  if (can("roles.confirm")) group(() => confirmationCounts(db, principal, { add }));
  // No held-mail count here either (workflow review S2): the summary counts what Today's
  // list carries, and held mail stands on Today only as its card.
  if (can("applicants.manage")) group(() => pauseCounts(db, { add }));
  if (can("recruitment.approve")) group(() => recruitmentApprovalCounts(db, { add }));
  if (can("ops.health")) group(() => opsCounts(db, { add }));
  if (can("ops.bugs")) group(() => bugCounts(db, { add }));
  if (can("purge.preview")) group(() => purgeCounts(db, { add }));
  if (can("content.edit")) group(() => contentCounts(db, { add }));
  if (can("assignment.own")) group(() => myAssignmentCounts(db, me, { add, now }));
  if (can("assignment.own")) group(() => optional(() => unlessMissing(db, () => myQuestionCounts(db, me, { add, now }), null, "case_questions")));
  if (can("practice.own")) group(() => myPracticeCounts(db, me, { add, now }));
  if (can("forms.own") && !principal.master) group(() => myOnboardingCounts(db, me, { add }));
  if (can("advancement.apply")) group(() => myAdvancementCounts(db, me, { add }));
  if (can("advancement.read")) group(() => advancementReviewCounts(db, { add }));
  if (can("advancement.read")) group(() => advancementActivationCounts(db, { add }));
  group(() => doneFingerprints(db, me, { add, can, now }));

  await Promise.all(groups.map((g) => g()));
  for (const it of lite) {
    if (it.state === "done") continue;
    if (it.claim === "task" && !it.ownerId && claims[it.key] && claims[it.key].kind === it.kind) it.ownerId = claims[it.key].owner.id;
    if (it.state === "action" && it.ownerId && it.ownerId !== me) it.state = "waiting";
  }
  const c = { action: 0, waiting: 0, done: 0, urgent: 0 };
  const practice = { send: 0, review: 0 };
  for (const it of lite) {
    c[it.state]++;
    if (it.urgent && it.state === "action") c.urgent++;
    if (it.kind === "person.practice") practice.send++;
    if (it.kind === "practice.review") practice.review++;
  }
  const digest = digestOfLite(lite);
  return { counts: c, practice, nav: navCountsOf(lite), digest };
}

/* The section bar's counts (shell.js's nav badges beside SPILL Queue, Replies &
 * Exceptions and Leadership Review): how much work waits under each, tallied from
 * the same items the summary counts. Built or lite, the items carry the same key,
 * kind and state, so a work.today reply and a notify.summary at the same moment
 * tally alike. Queue counts the open cases — caseCounts' items, one per SPILL in
 * the open statuses. Replies & Exceptions counts the reply and unfiled-mail items
 * the triage page lists (replyCounts and inboundCounts: a restricted reply counts
 * for the people the page shows it to, exactly as there). Leadership Review counts
 * the open reviews (leadershipCounts' items); a closed review is the page's
 * history, not waiting work. Done items never count. */
export function navCountsOf(items) {
  const nav = { queue: 0, triage: 0, flagged: 0 };
  for (const it of items) {
    if (it.state === "done") continue;
    if (it.key && it.key.startsWith("case:")) nav.queue++;
    if (it.kind === "lead.review") nav.flagged++;
    if (it.kind === "reply" || it.kind === "reply.restricted" || it.kind === "inbound") nav.triage++;
  }
  return nav;
}

/* One fingerprint per item, lite or built: the fields the summary counts and the work mark
 * are derived from. summaryCounts' lite items and workFor's built items fingerprint the
 * same way, so the digest of either — for the same state of the work — is the same string:
 * the folded summary in a work.today reply and the minute's notify.summary speak one mark. */
const fingerprint = (key, kind, state, ownerId, urgent, overdue, due, varsCount, at) =>
  [key, kind, state, ownerId || "", urgent ? 1 : 0, overdue ? 1 : 0, due || "", varsCount || 0, at || ""].join("|");
const digestOfLite = (lite) => crypto.createHash("sha1")
  .update(JSON.stringify(lite.map((it) => fingerprint(it.key, it.kind, it.state, it.ownerId, it.urgent, it.overdue, it.due, it.varsCount, it.at)).sort()))
  .digest("base64url").slice(0, 16);
export function digestOfItems(items) {
  return digestOfLite(items.map((it) => ({ key: it.key, kind: it.kind, state: it.state, ownerId: it.owner ? it.owner.id : null,
    urgent: it.urgent, overdue: it.overdue, due: it.due, varsCount: Number(it.vars && it.vars.count) || 0, at: it.at })));
}

/* doneItems, fingerprinted only: the summary counts never reach done work, but its mark
 * must still move when finished work lands, so the lite done rows ride in the digest. */
async function doneFingerprints(db, me, { add, can, now }) {
  const since = new Date(now - 7 * DAY);
  const blocks = [];
  const block = (run) => blocks.push(run);
  if (can("case.queue")) block(async () => {
    const rows = (await db.query(`SELECT id, final_sent_at FROM cases WHERE final_sent_at > $1 ORDER BY final_sent_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) add({ key: `done:sent:${r.id}`, kind: "done.sent", state: "done", at: iso(r.final_sent_at) });
  });
  if (can("case.triage")) block(async () => {
    const rows = (await db.query(
      `SELECT t.id, t.resolved_at FROM triage_items t WHERE t.resolved_at > $1 AND t.resolved_by = $2 AND NOT t.restricted ORDER BY t.resolved_at DESC LIMIT 20`, [since, me])).rows;
    for (const r of rows) add({ key: `done:reply:${r.id}`, kind: "done.reply", state: "done", at: iso(r.resolved_at) });
  });
  if (can("leadership.read")) block(async () => {
    const rows = (await db.query(
      `SELECT l.case_id, l.closed_at FROM leadership_reviews l JOIN cases c ON c.id = l.case_id WHERE l.closed_at > $1 ORDER BY l.closed_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) add({ key: `done:lead:${r.case_id}`, kind: "done.lead", state: "done", at: iso(r.closed_at) });
  });
  if (can("practice.review")) block(async () => {
    const rows = (await db.query(
      `SELECT a.id, a.approved_at FROM practice_attempts a WHERE a.approved_at > $1 ORDER BY a.approved_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) add({ key: `done:practice:${r.id}`, kind: "done.practice", state: "done", at: iso(r.approved_at) });
  });
  if (can("membership.activate")) block(async () => {
    const rows = (await db.query(
      `SELECT y.person_id, y.activated_at FROM supporter_years y WHERE y.activated_at > $1 ORDER BY y.activated_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) add({ key: `done:activated:${r.person_id}`, kind: "done.activated", state: "done", at: iso(r.activated_at) });
  });
  if (can("applicants.manage")) block(async () => {
    const rows = (await db.query(
      `SELECT id, status, decided_at FROM applicants WHERE decided_at > $1 AND status IN ('invited','declined') AND NOT is_test
        ORDER BY decided_at DESC LIMIT 20`, [since])).rows;
    for (const r of rows) add({ key: `done:applicant:${r.id}`, kind: r.status === "invited" ? "done.invited" : "done.declined", state: "done", at: iso(r.decided_at) });
  });
  if (can("assignment.own")) block(async () => {
    const rows = (await db.query(
      `SELECT DISTINCT ON (a.id) a.id, r.submitted_at FROM responses r JOIN assignments a ON a.id = r.assignment_id JOIN cases c ON c.id = a.case_id
        WHERE a.person_id = $1 AND r.submitted_at > $2 AND c.status NOT IN ('flagged','closed_flagged') ORDER BY a.id, r.submitted_at DESC LIMIT 20`, [me, since])).rows;
    for (const r of rows) add({ key: `done:mine:${r.id}`, kind: "done.mine", state: "done", at: iso(r.submitted_at) });
  });
  await Promise.all(blocks.map((b) => b()));
}

/* caseItems, counted: the same canonical case list (case-list.mjs › listCases), so the
 * counts are counted from the same stages the items themselves are drawn from — this
 * function's own copy of the stage rule, which could drift from caseItems', is gone. */
async function caseCounts(db, { add, can, now }) {
  const all = await listCases(db, { now });
  const rows = all.filter((c) => OPEN_CASE_STATUSES.includes(c.status)).slice(0, 300);
  const silents = await silentExpiries(db, rows.map((c) => c.id));
  for (const c of rows) {
    const base = { key: `case:${c.id}`, ownerId: c.current_coordinator, claim: can("case.claim") ? "case" : null, at: iso(c.last_at || c.received_at) };
    if (c.status === "awaiting_screening") { add({ ...base, kind: "case.screen", state: can("case.screen") ? "action" : "waiting", at: iso(c.received_at) }); continue; }
    if (c.status === "delivery_problem") { add({ ...base, kind: "case.delivery", state: can("case.send") ? "action" : "waiting", urgent: true }); continue; }
    if (c.status === "package_approved" || c.status === "sending") { add({ ...base, kind: "case.sending", state: "waiting" }); continue; }
    if (c.pkg === "draft") { add({ ...base, kind: "case.approve", state: can("case.package") ? "action" : "waiting" }); continue; }
    const step = CASE_STEP[c.stage] || CASE_STEP.needs_matches;
    const it = { ...base, kind: step.kind, state: step.waitingOn ? "waiting" : (can(step.need) ? "action" : "waiting") };
    if (step.kind === "case.review") it.varsCount = c.to_review;
    if (step.kind === "case.dispatch") it.varsCount = c.proposed;
    if (step.kind === "case.decisions") it.due = iso(c.decision_due);
    if (step.kind === "case.responses") it.due = iso(c.response_due);
    if (step.waitingOn && late(it.due, now)) {
      it.overdue = true;
      if (can("case.dispatch")) it.state = "action";
    }
    // The caseItems override, counted the same way (the digests must agree): the re-offer task
    // carries a name, not a count, so varsCount is 0 on both sides.
    const silent = silents.get(c.id);
    if (silent && (step.kind === "case.offer" || (step.kind === "case.dispatch" && silent.proposedSuccessor))) {
      it.kind = "case.reoffer";
      it.varsCount = 0;
      it.state = (can("case.dispatch") || can("case.match")) ? "action" : "waiting";
      it.overdue = true;
      it.due = null;
    }
    add(it);
  }
  if ((await getSettings(db, ["completion.rule"]))["completion.rule"] === "manual") {
    const sent = all.filter((c) => c.status === "sent")
      .sort((a, b) => new Date(a.final_sent_at).getTime() - new Date(b.final_sent_at).getTime()).slice(0, 100);
    for (const c of sent) add({ key: `case:${c.id}`, kind: "case.close", state: can("case.close") ? "action" : "waiting",
      ownerId: c.current_coordinator, claim: can("case.claim") ? "case" : null, at: iso(c.final_sent_at) });
  }
}

async function questionCounts(db, { add }) {
  const rows = (await db.query(
    `SELECT q.id, q.asked_at, c.current_coordinator FROM case_questions q JOIN cases c ON c.id = q.case_id
      WHERE q.status = 'open' AND c.status NOT IN ('flagged','closed_flagged') ORDER BY q.asked_at LIMIT 200`)).rows;
  for (const r of rows) add({ key: `question:${r.id}`, kind: "case.question", state: "action", ownerId: r.current_coordinator, at: iso(r.asked_at) });
}

async function replyCounts(db, { add, restricted }) {
  const rows = (await db.query(
    `SELECT t.id, t.assigned_to, t.created_at FROM triage_items t WHERE t.status <> 'resolved' AND t.restricted = $1 ORDER BY t.created_at LIMIT 200`, [restricted])).rows;
  for (const r of rows) add({ key: `reply:${r.id}`, kind: restricted ? "reply.restricted" : "reply", state: "action", ownerId: r.assigned_to, claim: "task", urgent: restricted, at: iso(r.created_at) });
}

async function inboundCounts(db, { add }) {
  const rows = (await db.query(
    `SELECT i.id, i.received_at FROM inbound_messages i WHERE i.status = 'exception' ORDER BY i.received_at LIMIT 200`)).rows;
  for (const r of rows) add({ key: `inbound:${r.id}`, kind: "inbound", state: "action", claim: "task", at: iso(r.received_at) });
}

async function leadershipCounts(db, { add, can }) {
  const rows = (await db.query(
    `SELECT l.case_id, l.assigned_reviewer, l.flagged_at FROM leadership_reviews l JOIN cases c ON c.id = l.case_id
      WHERE l.closed_at IS NULL ORDER BY l.flagged_at LIMIT 200`)).rows;
  for (const r of rows) add({ key: `lead:${r.case_id}`, kind: "lead.review", state: can("leadership.act") ? "action" : "waiting",
    urgent: true, ownerId: r.assigned_reviewer, claim: can("leadership.act") ? "lead" : null, at: iso(r.flagged_at) });
}

async function practiceReviewCounts(db, { add }) {
  const rows = (await db.query(
    `SELECT a.id, a.reviewer_id, a.updated_at, (SELECT MAX(x.submitted_at) FROM practice_responses x WHERE x.attempt_id = a.id) AS submitted_at
       FROM practice_attempts a WHERE a.status = 'submitted' ORDER BY a.updated_at LIMIT 200`)).rows;
  for (const r of rows) add({ key: `practice:${r.id}`, kind: "practice.review", state: "action", ownerId: r.reviewer_id, at: iso(r.submitted_at || r.updated_at) });
}

/* pipelineItems, counted: activation from pipeline() itself (already batched), and the
 * practice-to-send count from stagesFor over readyTrainees' population instead of its
 * per-person stageFor loop. */
async function pipelineCounts(db, { add, can }) {
  if (can("membership.activate")) {
    for (const p of await pipeline(db)) {
      if (p.stage === "awaiting_activation") add({ key: `person:${p.personId}`, kind: "person.activate", state: "action", claim: "task" });
    }
  }
  if (can("practice.send")) {
    const people = (await db.query(
      `SELECT p.id FROM people p WHERE p.intranet_active AND NOT p.removed_from_spill ORDER BY p.name`)).rows;
    const stages = await stagesFor(db, people.map((p) => p.id));
    for (const p of people) {
      if (stages.get(p.id) && stages.get(p.id).stage === "ready") add({ key: `person:${p.id}`, kind: "person.practice", state: "action", claim: "task" });
    }
  }
}

/* applicantItems, counted from the same progressRows the build reads. */
async function applicantCounts(db, { add, can, now, testing }) {
  const rows = await progressRows(db, { includeTest: testing });
  const manage = can("applicants.manage");
  const waitingStages = new Map();
  const waitingSince = new Map();
  const countWaiting = (stage, createdAt) => { waitingStages.set(stage, (waitingStages.get(stage) || 0) + 1);
    const t = createdAt ? new Date(createdAt).getTime() : NaN;
    if (!Number.isNaN(t) && (!waitingSince.has(stage) || t < new Date(waitingSince.get(stage)).getTime())) waitingSince.set(stage, createdAt); };
  /* The same reviewer-blocked exclusion as applicantItems: a Forms stage held back only by
   * files no reviewer has checked yet is not waiting on the applicant. */
  const unchecked = manage ? await uncheckedFiles(db) : null;
  const reqsSetting = (await getSetting(db, "membership.new_requirements", {})) || {};
  const neededKinds = FORM_KINDS.filter((k) => reqsSetting[k]);
  const countStage = (r) => {
    if (r.stage === "forms" && unchecked) {
      const missing = neededKinds.filter((k) => !(r.done || {})[k]);
      const blocked = new Set([...(unchecked.blocked.get(r.id) || []), ...(r.person_id ? unchecked.blocked.get(r.person_id) || [] : [])]);
      if (missing.length && missing.every((k) => blocked.has(k))) return;
    }
    countWaiting(r.stage, r.created_at);
  };
  const sessions = {};
  for (const r of rows) {
    const base = { key: `applicant:${r.id}`, claim: "task", at: null };
    if (r.stage === "review") {
      add({ ...base, kind: "applicant.review", state: manage ? "action" : "waiting", at: iso(r.created_at) });
    } else if (["failed", "inactive"].includes(r.connect_status) && ["forms", "connect", "practice"].includes(r.stage)) {
      add({ ...base, kind: "applicant.connect", state: manage ? "action" : "waiting", at: iso(r.updated_at) });
      if (["invited", "no_show", "forms", "connect"].includes(r.stage)) countStage(r);
    } else if (["invited", "no_show", "forms", "connect"].includes(r.stage)) {
      countStage(r);
    }
    const ev = r.training_event;
    if (r.status === "invited" && r.attendance === "rsvp" && ev && r.training_event_id) {
      const end = ev.endUtc || ev.startUtc || (ev.date ? `${ev.date}T23:59:00Z` : null);
      if (end && new Date(end).getTime() < now) {
        const s = (sessions[r.training_event_id] = sessions[r.training_event_id] || { count: 0, end });
        s.count++;
      }
    }
  }
  for (const [id, s] of Object.entries(sessions)) {
    add({ key: `attendance:${id}`, kind: "training.attendance", state: manage ? "action" : "waiting", varsCount: s.count, claim: "task", at: iso(s.end) });
  }
  for (const [stage, n] of waitingStages) {
    add({ key: `applicants:${stage}`, kind: "applicants.waiting", state: "waiting", varsCount: n, at: iso(waitingSince.get(stage)) });
  }
  if (manage && unchecked && unchecked.count) {
    add({ key: "applicants:files", kind: "applicants.files", state: "action", varsCount: unchecked.count, claim: "task", at: iso(unchecked.since) });
  }
}

async function confirmationCounts(db, principal, { add }) {
  const mine = confirmableRoles(await capsByRoleNow(db)).filter((r) => mayConfirm(principal, r));
  const rows = (await db.query(
    `SELECT rc.person_id, rc.role, rc.observed_at FROM role_confirmations rc
      WHERE rc.status = 'pending' AND rc.role = ANY($1) AND rc.person_id <> $2 ORDER BY rc.observed_at LIMIT 100`, [mine, principal.personId])).rows;
  for (const r of rows) add({ key: `role:${r.person_id}:${r.role}`, kind: "roles.confirm", state: "action", claim: "task", at: iso(r.observed_at) });
}

async function opsCounts(db, { add }) {
  const broken = (await db.query(
    `SELECT component, last_error_at FROM integration_status WHERE last_error_at IS NOT NULL AND last_error_at > COALESCE(last_success_at, 'epoch'::timestamptz)
      ORDER BY last_error_at`)).rows;
  for (const r of broken) add({ key: `integration:${r.component}`, kind: "ops.integration", state: "action", claim: "task", at: iso(r.last_error_at) });
  const mail = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(updated_at) AS since FROM outbound_messages WHERE status IN ('failed','uncertain') AND NOT is_test`)).rows[0];
  if (mail.n) add({ key: "mail:attention", kind: "ops.mail", state: "action", varsCount: mail.n, claim: "task", at: iso(mail.since) });
  const drive = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(created_at) AS since FROM form_files WHERE drive_copied_at IS NULL AND drive_attempts >= 5 AND response_id IS NOT NULL AND NOT is_test`)).rows[0];
  if (drive.n) add({ key: "drive:stuck", kind: "ops.drive", state: "action", varsCount: drive.n, claim: "task", at: iso(drive.since) });
}

async function contentCounts(db, { add }) {
  const t = (await db.query(`SELECT COUNT(*)::int AS n, BOOL_AND(is_test) AS test FROM testimonial_submissions WHERE status = 'pending'`)).rows[0];
  if (t.n) add({ key: "testimonials", kind: "content.testimonials", state: "action", varsCount: t.n, claim: "task", test: !!t.test });
}

async function recruitmentRequestCounts(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(created_at) AS since FROM recruitment_requests WHERE status = 'open'`)).rows[0];
  if (r.n) add({ key: "recruitment:requests", kind: "recruitment.requests", state: "action", varsCount: r.n, claim: "task", at: iso(r.since) });
}

async function pauseCounts(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(DISTINCT person_id)::int AS n, MIN(set_at) AS since FROM supporter_pauses WHERE cleared_at IS NULL AND coordinator_clear`)).rows[0];

  if (r.n) add({ key: "pauses:coordinator", kind: "pauses.coordinator", state: "action", varsCount: r.n, claim: "task", at: iso(r.since) });
}

async function recruitmentApprovalCounts(db, { add }) {
  if ((await getSetting(db, "recruitment.enabled", false)) !== true) return;
  if (await automationReady(db)) return;
  add({ key: "recruitment:approval", kind: "recruitment.approval", state: "action", claim: "task" });
}

async function bugCounts(db, { add }) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(b.created_at) AS since,
            BOOL_AND(COALESCE(p.account_kind = 'fixture', FALSE)) AS all_test
       FROM bug_reports b LEFT JOIN people p ON p.id = b.person_id
      WHERE b.status = 'open'`)).rows[0];
  if (r.n) add({ key: "ops:bugs", kind: "ops.bugs", state: "action", varsCount: r.n, claim: "task", at: iso(r.since), test: !!r.all_test });
}

async function purgeCounts(db, { add }) {
  const p = await purgePreview(db, {});
  if (p && p.purgeable) {
    const purgeable = p.items.filter((i) => !i.blockers.length);
    add({ key: "ops:purge", kind: "ops.purge", state: "action", varsCount: p.purgeable, claim: "task",
      test: purgeable.every((i) => i.test) });
  }
}

async function myAssignmentCounts(db, me, { add, now }) {
  const rows = (await db.query(
    `SELECT a.id, a.status, a.decision_due_at, a.response_due_at, a.updated_at FROM assignments a JOIN cases c ON c.id = a.case_id
      WHERE a.person_id = $1 AND c.status = 'cleared' AND a.status IN ('offered','accepted','revision_requested','submitted') ORDER BY a.updated_at`, [me])).rows;
  const kind = { offered: "mine.offer", accepted: "mine.write", revision_requested: "mine.revise", submitted: "mine.submitted" };
  for (const r of rows) {
    const due = r.status === "offered" ? r.decision_due_at : r.status === "submitted" ? null : r.response_due_at;
    add({ key: `assignment:${r.id}`, kind: kind[r.status], state: r.status === "submitted" ? "waiting" : "action",
      ownerId: me, due: iso(due), overdue: late(due, now), at: iso(r.updated_at) });
  }
}

async function myQuestionCounts(db, me, { add }) {
  const rows = (await db.query(
    `SELECT q.id, q.asked_at FROM case_questions q JOIN cases c ON c.id = q.case_id
      WHERE q.asked_by = $1 AND c.status NOT IN ('flagged','closed_flagged') AND q.status = 'open' ORDER BY q.asked_at LIMIT 50`, [me])).rows;
  for (const r of rows) add({ key: `myquestion:${r.id}`, kind: "mine.question", state: "waiting", ownerId: me, at: iso(r.asked_at) });
}

async function myPracticeCounts(db, me, { add, now }) {
  const rows = (await db.query(
    `SELECT id, status, decision_due_at, response_due_at, updated_at FROM practice_attempts
      WHERE person_id = $1 AND status IN ('offered','accepted','revision_requested','submitted') ORDER BY updated_at`, [me])).rows;
  const kind = { offered: "mine.practiceOffer", accepted: "mine.practiceWrite", revision_requested: "mine.practiceRevise", submitted: "mine.practiceSubmitted" };
  for (const r of rows) {
    const due = r.status === "offered" ? r.decision_due_at : r.status === "submitted" ? null : r.response_due_at;
    add({ key: `mypractice:${r.id}`, kind: kind[r.status], state: r.status === "submitted" ? "waiting" : "action",
      ownerId: me, due: iso(due), overdue: late(due, now), at: iso(r.updated_at) });
  }
}

async function myOnboardingCounts(db, me, { add }) {
  const st = await stageFor(db, me);
  if (st.stage === "active") return;
  const req = st.readiness.requirements;
  const { at } = await myOnboardingTimes(db, me, req);
  const missing = OWN_FORMS.filter((k) => req[k] && req[k].required && !req[k].done);
  if (req.training && req.training.required && !req.training.done) add({ key: "me:training", kind: "mine.training", state: "waiting", ownerId: me, at });
  if (missing.length) add({ key: "me:forms", kind: "mine.forms", state: "action", varsCount: missing.length, ownerId: me, at });
  if (st.stage === "ready") add({ key: "me:practice", kind: "mine.waitPractice", state: "waiting", ownerId: me, at });
  if (st.stage === "awaiting_activation") add({ key: "me:activation", kind: "mine.waitActivation", state: "waiting", ownerId: me, at });
}

/* myAdvancementItems, counted: which positions produce an item is decided exactly as the
 * build decides it; only the titles (read for the item's words) are not read here. */
async function myAdvancementCounts(db, me, { add }) {
  const interests = await activeInterests(db, me);
  if (!interests.size) return;
  const [apps, lcs] = await Promise.all([openApplications(db, me), lifecycles(db)]);
  for (const position of LEADERSHIP_POSITIONS) {
    const interest = interests.get(position);
    if (!interest) continue;
    const app = apps.get(position) || null;
    if (app && !["draft", "returned"].includes(app.status)) continue;
    const lc = lcs.get(position);
    if (!app && !windowOpen(lc)) continue;
    const due = lc.window && lc.window.mode === "window" && lc.window.closes
      ? iso(zonedInstant(lc.window.closes, "23:59")) : null;
    add({ key: app ? `advancement:${app.id}` : `advancement:${position}`, kind: app ? "advancement.application" : "advancement.interest",
      state: "action", ownerId: me, due, at: iso(app ? app.updated_at : interest.expressed_at) });
  }
}

async function advancementReviewCounts(db, { add }) {
  const { rows } = await db.query(
    `SELECT a.position, COUNT(*)::int AS n, MIN(a.submitted_at) AS oldest, BOOL_AND(p.account_kind = 'fixture') AS test
       FROM leadership_applications a JOIN people p ON p.id = a.person_id
      WHERE a.status IN ('submitted', 'under_review', 'recommended', 'approved') GROUP BY a.position`);
  for (const r of rows) {
    if (!LEADERSHIP_POSITIONS.includes(r.position) || !r.n) continue;
    add({ key: `advancement-review:${r.position}`, kind: "advancement.review", state: "action", varsCount: r.n, claim: "task", at: iso(r.oldest), test: !!r.test });
  }
}

async function advancementActivationCounts(db, { add }) {
  const { rows } = await db.query(
    `SELECT a.position, COUNT(*)::int AS n, MIN(a.confirmed_at) AS oldest, BOOL_AND(p.account_kind = 'fixture') AS test
       FROM leadership_appointments a JOIN people p ON p.id = a.person_id
      WHERE a.activated_at IS NULL GROUP BY a.position`);
  for (const r of rows) {
    if (!LEADERSHIP_POSITIONS.includes(r.position) || !r.n) continue;
    add({ key: `advancement-activation:${r.position}`, kind: "advancement.activation", state: "action", varsCount: r.n, claim: "task", at: iso(r.oldest), test: !!r.test });
  }
}

/* The keys a person can see right now: a claim or a notification is only ever accepted for one. */
export async function visibleItem(db, principal, key) {
  return (await workFor(db, principal)).find((it) => it.key === key && it.state !== "done") || null;
}
