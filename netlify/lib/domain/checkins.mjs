/* Supporter check-ins after sensitive SPILLs: when a SPILL on a sensitive topic closes,
 * the Coordinator who held it is prompted to check in with each Supporter who handled
 * it, and recording that the check-in happened is all the platform asks. The prompt is
 * raised by the close itself, after the close: it never holds the SPILL, which is
 * already closed when the prompt appears, and it never blocks any later work.
 *
 * A row is the prompt and its record in one: raised at the close, done when someone
 * records the check-in. Who it is for, who holds it, who recorded it and when —
 * nothing else is stored: no note, no reason. "Handled it" means the Supporter
 * accepted the SPILL (accepted_at set): an offer that was declined or never answered
 * raises nothing, and a Supporter who accepted and was later held by a flag still
 * counts — they saw the SPILL.
 *
 * Which topics are sensitive is the cases.sensitive_topics setting (topic keys), so
 * the list can change in Settings without a code change. */

import { SpillError, errTag } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { getSetting } from "../settings.mjs";

export const DEFAULT_SENSITIVE_TOPICS = ["suicide", "self-harm", "violence", "abuse", "sexual-assault"];

export async function sensitiveTopics(db) {
  const v = await getSetting(db, "cases.sensitive_topics", DEFAULT_SENSITIVE_TOPICS);
  return Array.isArray(v) ? v : DEFAULT_SENSITIVE_TOPICS;
}

export async function caseIsSensitive(db, c) {
  if (!c) return false;
  const topics = await sensitiveTopics(db);
  return topics.includes(c.primary_topic)
    || (!!c.secondary_topic && c.secondary_topic !== "none" && topics.includes(c.secondary_topic));
}

/* Raise the prompts for a SPILL that has just closed; the caller passes the case row as
 * it stood at the close (its topics and, for the prompt's holder, its coordinator).
 * Runs inside the closing transaction. A close repeated somehow raises nothing twice:
 * the unique (case, supporter) pair sees to it.
 *
 * The prompt is advisory, so raising it must never undo the close that triggered it:
 * the work runs behind a savepoint, the way db.mjs guards its optional reads, and any
 * failure — the table not there yet on a publish whose migrations have not run, or
 * anything else — is logged and the close stands. A lost prompt loses nothing the
 * practice depends on; a rolled-back close, or a final email sent twice because its
 * send rolled back, would. */
let raiseSavepoints = 0;
export async function raiseCheckins(db, c, { coordinatorId = null } = {}) {
  const sp = db && db.inTx ? `spill_checkin_${++raiseSavepoints}` : null;
  if (sp) await db.query(`SAVEPOINT ${sp}`);
  try {
    const created = await raise(db, c, coordinatorId);
    if (sp) await db.query(`RELEASE SAVEPOINT ${sp}`);
    return created;
  } catch (err) {
    if (sp) await db.query(`ROLLBACK TO SAVEPOINT ${sp}`);
    console.error("check-in prompts not raised:", errTag(err));
    return 0;
  }
}

async function raise(db, c, coordinatorId) {
  if (!await caseIsSensitive(db, c)) return 0;
  const supporters = (await db.query(
    `SELECT DISTINCT person_id FROM assignments WHERE case_id = $1 AND accepted_at IS NOT NULL ORDER BY person_id`, [c.id])).rows;
  let created = 0;
  for (const s of supporters) {
    const r = await db.query(
      `INSERT INTO case_checkins (case_id, supporter_id, coordinator_id) VALUES ($1, $2, $3)
       ON CONFLICT (case_id, supporter_id) DO NOTHING RETURNING id`,
      [c.id, s.person_id, coordinatorId]);
    created += r.rows.length;
  }
  if (created) await caseEvent(db, c.id, "supporter_checkin_prompted", { actorKind: "system", details: { count: created } });
  return created;
}

const ROW = `SELECT k.id, k.case_id, k.created_at, k.done_at,
    s.name AS supporter_name, s.preferred_name AS supporter_preferred,
    co.name AS coordinator_name, co.preferred_name AS coordinator_preferred,
    dp.name AS done_by_name, dp.preferred_name AS done_by_preferred
  FROM case_checkins k
  JOIN people s ON s.id = k.supporter_id
  LEFT JOIN people co ON co.id = k.coordinator_id
  LEFT JOIN people dp ON dp.id = k.done_by`;

const shape = (r) => ({ id: r.id, caseId: r.case_id,
  supporter: r.supporter_preferred || r.supporter_name,
  coordinator: r.coordinator_name ? (r.coordinator_preferred || r.coordinator_name) : null,
  createdAt: r.created_at, doneAt: r.done_at,
  doneBy: r.done_at ? (r.done_by_preferred || r.done_by_name) : null });

/* A SPILL's check-ins, open first, for its case page and its leadership review page. */
export async function forCase(db, caseId) {
  const rows = (await db.query(`${ROW} WHERE k.case_id = $1 ORDER BY k.done_at NULLS FIRST, k.created_at`, [caseId])).rows;
  return rows.map(shape);
}

/* Open prompts, for Today's list (work.mjs): the SPILL's reference and state, the
 * Supporter to check in with, and who holds the prompt. No SPILL text, ever. */
export async function openCheckins(db) {
  return (await db.query(
    `SELECT k.id, k.case_id, k.coordinator_id, k.created_at,
       c.spill_id, c.status AS case_status, c.is_test,
       s.name AS supporter_name, s.preferred_name AS supporter_preferred,
       co.name AS coordinator_name, co.preferred_name AS coordinator_preferred
     FROM case_checkins k
     JOIN cases c ON c.id = k.case_id
     JOIN people s ON s.id = k.supporter_id
     LEFT JOIN people co ON co.id = k.coordinator_id
     WHERE k.done_at IS NULL ORDER BY k.created_at LIMIT 200`)).rows;
}

/* Record that the check-in happened: who and when only — the action takes no note and
 * no reason, by rule. Whoever the router lets call this may record it, whichever
 * Coordinator the prompt names: cover is the point of a prompt that outlives the close. */
export async function recordCheckin(db, actor, { checkinId }) {
  const row = (await db.query(`SELECT * FROM case_checkins WHERE id = $1 FOR UPDATE`, [checkinId])).rows[0];
  if (!row) throw new SpillError("checkin.not_found", "not found", { status: 404 });
  if (row.done_at) throw new SpillError("checkin.already_recorded", "this check-in is already recorded");
  await db.query(`UPDATE case_checkins SET done_at = NOW(), done_by = $2 WHERE id = $1`, [row.id, actor.personId]);
  await caseEvent(db, row.case_id, "supporter_checkin_recorded", { actorId: actor.personId, details: { supporter: row.supporter_id } });
  return { id: row.id, caseId: row.case_id };
}
