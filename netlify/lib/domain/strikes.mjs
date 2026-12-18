/* STRIKES — the draft Procedure's strike system, built behind a switch (G10; owner ruling, 2 December 2026,
 * which governs over the gap analysis's narrower recommendation). The ruling, exactly:
 *
 *   - matching.strikes_enabled turns the system on or off. It ships OFF: while off, this module records
 *     nothing and sends nothing — the system is inert until leadership turns it on.
 *   - While on, a supporter who accepts a SPILL, misses the response deadline and does not notify earns
 *     one strike. The record is who and when (and which SPILL and assignment, so a coordinator can find
 *     the work) — never a reason: reason prompts are banned on all three sites, and this table has no
 *     column that could hold one.
 *   - matching.strikes_alert_at is the count that alerts: when a supporter's strikes this program year
 *     reach it, coordinators who can manage offers (case.match, the audience coordinatorNotices uses) are
 *     emailed the supporter's name and the count (kind strike_threshold_alert). THE ALERT IS ALL THAT
 *     HAPPENS. Nothing here suspends, pauses or restricts anyone: suspension stays the manual act on the
 *     supporter's record (domain/suspension.mjs), and this module never calls it, never touches
 *     supporter_years, and never writes a pause.
 *   - A strike belongs to its SPILL's program year and expires at year end the way the draft says:
 *     counts and the record read the current year only; an older year's rows stay as history and are
 *     never counted again.
 *   - Test SPILLs count only for fictional supporters (ruling D9, 24 November 2026 — the decline-pause
 *     rule in pauses.mjs, kept the same here): a fixture supporter's strikes on test SPILLs count, so the
 *     system can be practised in Development Mode; a real person's never do.
 *
 * "Does not notify" is read from records that already exist, at the moment the deadline expiry is
 * recorded (assignments.mjs › expireAssignment, the one caller): the supporter made contact about the
 * assignment after accepting if they asked a question from it (case_questions) or emailed about it
 * (inbound_messages matched to the assignment). A coordinator's recorded extension of the response
 * deadline (assignments.deadline_changes) also counts as contact: the extension is a coordinator's
 * act and the record does not say who asked for it, so where the record is ambiguous the strike is
 * not earned. Any one of the three means no strike.
 *
 * Two edges, stated rather than hidden. The alert fires when a strike brings the year's count to
 * the setting's number: lowering the number afterwards does not alert for strikes already recorded
 * (the count has already passed it), and raising it lets the supporter alert again at the new
 * number. And a strike is recorded under its SPILL's program year: an assignment accepted in one
 * year and expiring just after the rollover is recorded under the old year, so it is already
 * expired off the current year's count and record — the year-end rule applied at the boundary. */

import { getSetting, currentYear } from "../settings.mjs";
import { enqueue } from "../mail/queue.mjs";
import { audit } from "../audit.mjs";
import { holdersOf } from "../access.mjs";
import { siteOrigin } from "../testing-flag.mjs";

export async function strikesEnabled(db) {
  return (await getSetting(db, "matching.strikes_enabled", false)) === true;
}

export async function strikeAlertAt(db) {
  return Number(await getSetting(db, "matching.strikes_alert_at", 3)) || 0;
}

/** This program year's strike count for one supporter. Older years' strikes have expired (see header). */
export async function strikeCount(db, personId, yearLabel) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n FROM supporter_strikes WHERE person_id = $1 AND program_year = $2`,
    [personId, yearLabel])).rows[0];
  return r.n;
}

/** What the supporter's record shows a coordinator: this year's strikes, each with its SPILL and when
 *  it was earned. Nothing else is stored, so nothing else can be shown. */
export async function strikeState(db, personId) {
  const yearLabel = (await currentYear(db)).label;
  const rows = (await db.query(
    `SELECT s.id, s.earned_at, c.spill_id FROM supporter_strikes s JOIN cases c ON c.id = s.case_id
      WHERE s.person_id = $1 AND s.program_year = $2 ORDER BY s.earned_at`, [personId, yearLabel])).rows;
  return {
    year: yearLabel,
    enabled: await strikesEnabled(db),
    alertAt: await strikeAlertAt(db),
    count: rows.length,
    strikes: rows.map((r) => ({ id: r.id, spillId: r.spill_id, at: r.earned_at })),
  };
}

function deadlineChanges(a) {
  const raw = a.deadline_changes;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw) { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } }
  return [];
}

/* Did the supporter make contact about this assignment after accepting it? Any one recorded channel
 * counts (see header). The acceptance itself never counts: contact is read strictly after accepted_at,
 * and an email acceptance is what set accepted_at. */
export async function supporterNotified(db, a) {
  if (deadlineChanges(a).some((ch) => ch && ch.which === "response")) return true;
  const q = (await db.query(
    `SELECT 1 FROM case_questions WHERE assignment_id = $1 AND asked_by = $2 AND asked_at > $3 LIMIT 1`,
    [a.id, a.person_id, a.accepted_at])).rows;
  if (q.length) return true;
  const m = (await db.query(
    `SELECT 1 FROM inbound_messages WHERE assignment_id = $1 AND from_person_id = $2 AND received_at > $3 LIMIT 1`,
    [a.id, a.person_id, a.accepted_at])).rows;
  return m.length > 0;
}

/* Record the strike an accepted-then-silent expiry earned, and send the threshold alert when the
 * year's count reaches it. Called only from expireAssignment's response-deadline branch. Returns the
 * strike row, or null when nothing was recorded (switch off, contact made, a test SPILL for a real
 * person, or a strike already recorded for this assignment — the unique index is the backstop, so a
 * second expiry pass can never double-count). */
export async function maybeRecordStrike(db, a, c) {
  if (!c || !(await strikesEnabled(db))) return null;
  const person = (await db.query(`SELECT name, preferred_name, account_kind FROM people WHERE id = $1`, [a.person_id])).rows[0];
  if (!person) return null;
  if (c.is_test && person.account_kind !== "fixture") return null;
  if (await supporterNotified(db, a)) return null;
  const yearLabel = c.program_year;
  const row = (await db.query(
    `INSERT INTO supporter_strikes (person_id, case_id, assignment_id, program_year) VALUES ($1, $2, $3, $4)
       ON CONFLICT (assignment_id) DO NOTHING RETURNING *`,
    [a.person_id, a.case_id, a.id, yearLabel])).rows[0];
  if (!row) return null;
  await audit(db, {
    actorKind: "system", action: "member.strike_recorded", targetType: "person", targetId: a.person_id,
    details: { year: yearLabel, assignment: a.assignment_id, spill: c.spill_id },
  });
  const count = await strikeCount(db, a.person_id, yearLabel);
  const alertAt = await strikeAlertAt(db);
  if (alertAt > 0 && count === alertAt) {
    const origin = await siteOrigin(db);
    const name = person.preferred_name || person.name;
    for (const holder of await holdersOf(db, "case.match")) {
      await enqueue(db, {
        kind: "strike_threshold_alert", dedupeKey: `strike_threshold_alert:${a.person_id}:${yearLabel}:${count}:${holder.id}`,
        assignmentId: a.id, isTest: !!c.is_test,
        recipient: { kind: "person", ref: holder.id },
        vars: { name, count: String(count), portal_link: `${origin}/portal/#/membership/${a.person_id}` },
      });
    }
  }
  return row;
}
