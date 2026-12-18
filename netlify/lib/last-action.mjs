/* Days since last action (the owner, 20 October 2026: "Across the SPILL website from SPILLs to supporters, I want a little
 * piece of text somewhere, doesn't have to be a new column, that's days since last action"). When someone last did
 * something on a record, for the lists that show it (site/assets/js/portal/ui.js › sinceAction). Reminders SPILL sends by
 * itself, looking at a record and access ending on its own are not actions; the rest of a record's history is. Sign-ins
 * don't count. One query a list (or a few for people), never one a row. */

// A SPILL's history entries that aren't someone acting on it.
export const CASE_NOT_ACTIONS = ["reminder_sent", "case_viewed", "submitter_email_viewed", "submitter_email_revealed", "soc_form_opened", "identity_purged",
  "supporter_access_ended", "coordinator_access_ended", "leadership_reviewer_access_ended"];

const iso = (d) => (d ? new Date(d).toISOString() : null);
const latest = (...ds) => ds.filter(Boolean).map((d) => new Date(d)).sort((a, b) => b - a)[0] || null;

/* Each SPILL's last action: its latest history entry that is one, or when it arrived. */
export async function caseLastActions(db, caseIds) {
  const ids = [...new Set(caseIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = (await db.query(
    `SELECT c.id, GREATEST(c.received_at, (SELECT MAX(e.at) FROM case_events e WHERE e.case_id = c.id AND e.event <> ALL($2::text[]))) AS at
       FROM cases c WHERE c.id = ANY($1::uuid[])`, [ids, CASE_NOT_ACTIONS])).rows;
  return new Map(rows.map((r) => [r.id, iso(r.at)]));
}

/* Each person's last action: what they did on a SPILL (accepting, declining, responding, coordinating), their onboarding
 * evidence, their practice SPILL and their activation. */
export async function personLastActions(db, personIds) {
  const ids = [...new Set(personIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const out = new Map();
  const add = (rows) => { for (const r of rows) out.set(r.id, latest(out.get(r.id), r.at)); };
  add((await db.query(`SELECT actor_id AS id, MAX(at) AS at FROM case_events WHERE actor_id = ANY($1::uuid[]) AND event <> ALL($2::text[]) GROUP BY actor_id`, [ids, CASE_NOT_ACTIONS])).rows);
  add((await db.query(`SELECT person_id AS id, MAX(occurred_at) AS at FROM readiness_events WHERE person_id = ANY($1::uuid[]) GROUP BY person_id`, [ids])).rows);
  add((await db.query(`SELECT person_id AS id, MAX(updated_at) AS at FROM practice_attempts WHERE person_id = ANY($1::uuid[]) GROUP BY person_id`, [ids])).rows);
  add((await db.query(`SELECT person_id AS id, MAX(activated_at) AS at FROM supporter_years WHERE person_id = ANY($1::uuid[]) GROUP BY person_id`, [ids])).rows);
  add((await db.query(`SELECT person_id AS id, activated_at AS at FROM supporters WHERE person_id = ANY($1::uuid[])`, [ids])).rows);
  return new Map([...out].map(([k, v]) => [k, iso(v)]));
}

/* An application's last action, from what progressRows already read: its history (reminders aside), its forms, its arrival. */
export const APPLICANT_LAST_EVENT = `(SELECT MAX(e.at) FROM applicant_events e WHERE e.applicant_id = a.id AND e.kind NOT LIKE '%reminder%')`;
export const applicantLastAction = (a) => iso(latest(a.last_event_at, a.last_form_at, a.created_at));
