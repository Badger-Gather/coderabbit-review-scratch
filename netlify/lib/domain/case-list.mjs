/* THE CASE LIST — the one read of "the cases and where each one stands", shared by the two
 * surfaces that list cases: Today (work.mjs › caseItems) and the Case Queue (coord.queue).
 * They used to read the cases separately — two queries, two lateness computations, the stage
 * asked per row in one and in a batch in the other — so the same SPILL could stand at one
 * stage on Today and another in the queue. Here each case is read once, its stage is the
 * shared stage rule (cases.mjs › caseStages), its clocks and lateness are computed once,
 * and each surface projects the shape it has always shown from these same facts. Neither
 * surface's own presentation changes: Today still turns a case into a piece of work with a
 * state for this viewer, and the queue still shows its inventory rows by tab.
 *
 * Lateness here is the queue's: the assignment clocks (an unanswered offer past its decision
 * deadline, an accepted assignment past its response deadline — a test SPILL never counts),
 * plus the two waits on a person rather than a supporter, filled from the aging alerts' own
 * thresholds (alerts.screening_days from when the SPILL arrived, alerts.flagged_days from
 * when it was flagged) when the case carries no assignment clock. Today derives its own
 * overdue flag for its items from the step deadlines, as it always has, and does not read
 * these two fields. */

import { caseStages } from "./cases.mjs";
import { caseLastActions } from "../last-action.mjs";
import { getSetting } from "../settings.mjs";

/* Every status either surface lists: the open workflow, the sent and closed inventory, the
 * flagged pair, and junk. Ordered by when the SPILL arrived, as both surfaces read them. */
const ALL_STATUSES = ["awaiting_screening", "cleared", "package_approved", "sending", "delivery_problem",
  "sent", "closed", "flagged", "closed_flagged", "junk"];

/* The statuses Today's case work covers (work.mjs's open case set). */
export const OPEN_CASE_STATUSES = ["awaiting_screening", "cleared", "package_approved", "sending", "delivery_problem"];

/* What a cleared SPILL needs next, from its stage. need = the capability that does it.
 * The stage vocabulary itself is cases.mjs's (stageFromFacts); this is Today's half of it —
 * the work kind a stage becomes — kept here so the mapping lives beside the list it maps. */
export const CASE_STEP = {
  needs_matches: { kind: "case.offer", need: "case.match", step: "offer" },
  awaiting_dispatch: { kind: "case.dispatch", need: "case.dispatch", step: "offer" },
  awaiting_decisions: { kind: "case.decisions", need: "case.dispatch", step: "track", waitingOn: "supporters" },
  awaiting_responses: { kind: "case.responses", need: "case.dispatch", step: "track", waitingOn: "supporters" },
  awaiting_review: { kind: "case.review", need: "case.review", step: "review" },
  ready_to_compile: { kind: "case.package", need: "case.package", step: "package" },
};

/* The cases, once: each with its stage, its coordinator, its assignment clocks, its
 * lateness, and when it was last acted on. The read itself is deliberately uncapped: the
 * surfaces cap differently (Today takes the oldest 300 open cases; each queue tab takes
 * 300 of its own statuses, the two inventories newest-first; the manual-completion block
 * takes the 100 earliest-sent), so no single capped read can serve them all — a cap here,
 * oldest-first over statuses that only accumulate, would in time push current cases out
 * of every surface at once. The caps live in the projections, where they always lived. */
export async function listCases(db, { now = Date.now() } = {}) {
  const rows = (await db.query(
    `SELECT c.id, c.spill_id, c.status, c.received_at, c.flagged_at, c.updated_at, c.final_sent_at, c.version, c.is_test,
            c.current_coordinator, p.name AS coordinator_name, p.preferred_name AS coordinator_pref, c.junk_reason,
            (SELECT MIN(a.decision_due_at) FROM assignments a WHERE a.case_id = c.id AND a.status = 'offered') AS decision_due,
            (SELECT MIN(a.response_due_at) FROM assignments a WHERE a.case_id = c.id AND a.status IN ('accepted','revision_requested')) AS response_due,
            (SELECT MIN(LEAST(COALESCE(a.decision_due_at, 'infinity'), COALESCE(a.response_due_at, 'infinity'))) FROM assignments a
              WHERE a.case_id = c.id AND a.status IN ('offered','accepted','revision_requested')) AS next_due,
            (SELECT COUNT(*) FROM assignments a WHERE a.case_id = c.id AND NOT c.is_test AND ((a.status = 'offered' AND a.decision_due_at < NOW()) OR (a.status = 'accepted' AND a.response_due_at < NOW())))::int AS overdue,
            (SELECT MIN(CASE a.status WHEN 'offered' THEN a.decision_due_at WHEN 'accepted' THEN a.response_due_at END) FROM assignments a WHERE a.case_id = c.id AND NOT c.is_test AND ((a.status = 'offered' AND a.decision_due_at < NOW()) OR (a.status = 'accepted' AND a.response_due_at < NOW()))) AS overdue_since,
            (SELECT COUNT(*) FROM assignments a WHERE a.case_id = c.id AND a.status = 'submitted')::int AS to_review,
            (SELECT COUNT(*) FROM assignments a WHERE a.case_id = c.id AND a.status = 'proposed')::int AS proposed,
            (SELECT fp.status FROM final_packages fp WHERE fp.case_id = c.id AND fp.status IN ('draft','approved','queued') ORDER BY fp.version DESC LIMIT 1) AS pkg,
            (SELECT e.actor_id FROM case_events e WHERE e.case_id = c.id AND e.event <> 'case_viewed' ORDER BY e.id DESC LIMIT 1) AS actor,
            (SELECT MAX(e.at) FROM case_events e WHERE e.case_id = c.id AND e.event <> 'case_viewed') AS last_at
       FROM cases c LEFT JOIN people p ON p.id = c.current_coordinator
      WHERE c.status = ANY($1) ORDER BY c.received_at`, [ALL_STATUSES])).rows;
  /* The stages in one batch (cases.mjs › caseStages: the setting once, every SPILL's
   * assignments in one query, the draft packages in one query), where the queue used to
   * ask the same rule once per row. */
  const stages = await caseStages(db, rows);
  const last = await caseLastActions(db, rows.map((r) => r.id));
  /* The two waits on a person rather than a supporter carry no assignment clock, so their
   * rows would show no deadline at all. Their deadline is the aging alert's (alerts.mjs):
   * screening waits from when the SPILL arrived, a flag waits from when it was flagged —
   * same settings, same defaults, same scope (a test SPILL never counts; a setting of 0
   * turns the wait off). Worked out here, at read time, for the display only; nothing
   * about the alerts changes. */
  const screeningDays = Number(await getSetting(db, "alerts.screening_days", 1)) || 0;
  const flaggedDays = Number(await getSetting(db, "alerts.flagged_days", 2)) || 0;
  return rows.map((r) => {
    const c = { ...r, stage: stages.get(r.id), last_action_at: last.get(r.id) || null,
      next_due: r.next_due && String(r.next_due) !== "Infinity" ? r.next_due : null,
      overdue_since: r.overdue_since ? new Date(r.overdue_since).toISOString() : null };
    if (!c.next_due && !r.is_test) {
      const wait = r.status === "awaiting_screening" && screeningDays > 0 ? { from: r.received_at, days: screeningDays }
        : r.status === "flagged" && flaggedDays > 0 ? { from: r.flagged_at, days: flaggedDays } : null;
      if (wait && wait.from) {
        const due = new Date(new Date(wait.from).getTime() + wait.days * 86400000);
        c.next_due = due.toISOString();
        if (now > due.getTime()) {
          c.overdue += 1;
          // The wait's lateness began when the wait crossed its threshold — the same
          // moment the wait half counts from. Keep whichever moment came first.
          if (!c.overdue_since || due.getTime() < new Date(c.overdue_since).getTime()) c.overdue_since = due.toISOString();
        }
      }
    }
    return c;
  });
}

/* The Case Queue's tabs: the statuses each one lists. Final Responses and Overdue narrow
 * further, on the stage and the lateness, in queueRows below. */
export const QUEUE_TAB_STATUSES = {
  screening: ["awaiting_screening"], active: ["cleared"], final: ["package_approved", "sending", "delivery_problem", "cleared"],
  done: ["sent", "closed"], flagged: ["flagged", "closed_flagged"],
  overdue: ["cleared", "awaiting_screening", "flagged", "package_approved", "sending", "delivery_problem"], junk: ["junk"],
};

/* One queue row, in the shape the queue has always sent. */
function queueRow(c) {
  return { id: c.id, spill_id: c.spill_id, status: c.status, received_at: c.received_at, flagged_at: c.flagged_at,
    updated_at: c.updated_at, is_test: c.is_test, version: c.version, coordinator: c.coordinator_name, junk_reason: c.junk_reason,
    next_due: c.next_due, overdue: c.overdue, overdue_since: c.overdue_since, stage: c.stage, last_action_at: c.last_action_at };
}

/* The queue's rows for one tab, from the canonical list: the tab's statuses, oldest first
 * (newest first for the two inventories that read backwards), the queue's own cap, then the
 * two narrowings that read the stage and the lateness rather than the stored status —
 * applied after the cap, as they were when the queue read its own rows. */
export function queueRows(cases, tab) {
  const statuses = QUEUE_TAB_STATUSES[tab] || ["cleared"];
  const dir = tab === "done" || tab === "junk" ? -1 : 1;
  const rows = cases.filter((c) => statuses.includes(c.status)).map(queueRow)
    .sort((a, b) => dir * (new Date(a.received_at).getTime() - new Date(b.received_at).getTime()))
    .slice(0, 300);
  return rows.filter((r) => {
    // Final Responses is the stage's tab, not only the status's: a cleared SPILL whose final
    // package is drafted, or whose approved responses are ready to compile, is final-response
    // work wherever its stored status sits, and used to sit in In Progress instead.
    if (tab === "final" && r.status === "cleared" && !["final_ready", "ready_to_compile"].includes(r.stage)) return false;
    // Overdue is every late clock this page itself counts — a screening or flagged wait past
    // its deadline, and late assignments on a case already in its final stages included. It
    // used to fetch cleared SPILLs only, so the waits its own rows mark overdue never appeared.
    if (tab === "overdue" && !r.overdue) return false;
    return true;
  });
}

/* The queue's tabs, in the rail's order (the client's own TABS names the same seven). */
export const QUEUE_TABS = ["screening", "active", "final", "overdue", "flagged", "done", "junk"];

/* Every tab's count, from the same canonical list the rows project from: each tab
 * counted by its own projection (queueRows — the same statuses, the same cap, the
 * same Final Responses / Overdue narrowings), so a tab's number is always the number
 * of SPILLs its list holds. The queue's reply carries these beside its rows, so the
 * rail's badges and the lists can never disagree. */
export function queueCounts(cases) {
  const out = {};
  for (const tab of QUEUE_TABS) out[tab] = queueRows(cases, tab).length;
  return out;
}
