/* AWAY DATES — the days a Student Supporter will be away (START-HERE S5). Each person adds and removes only their own,
 * under Your Account (actions/staff.mjs › supporter.away.*), with the same permission as the Available switch.
 *
 *   matching   offers nobody a SPILL whose response could fall due on a day they are away: a range that touches the days
 *              from today to the day the longest response window would end (offerHorizon) makes them ineligible, with
 *              the reason "away" (assignments.mjs › ineligibility).
 *   reminders  a reminder sent by hand to someone away today waits until the day after their range ends; they are listed
 *              with the reason and left out of every send (reminders.mjs › holdFor "away"). Automatic reminders about
 *              work someone already holds still go: the work is still theirs until a coordinator reassigns it.
 *
 * Days are program-zone (the campus's zone) calendar days, both ends included. The yearly Available switch is unchanged:
 * Unavailable still means no offers at all. A missing table fails matching and reminders closed (no unlessMissing):
 * offering work to someone who said they are away is the failure this exists to stop. */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { expectedResponseHours } from "../settings.mjs";
import { localDay, addHours } from "../../../site/shared/time.mjs";

export const MAX_RANGES = 20;   // ranges one person keeps that haven't ended
export const MAX_DAYS = 366;    // the longest single range

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noon = (ymd) => new Date(`${ymd}T12:00:00Z`);
// A real calendar day written YYYY-MM-DD (2026-02-30 is refused, not rolled over).
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(noon(s).getTime()) && noon(s).toISOString().slice(0, 10) === s;
const dayCount = (from, to) => Math.round((noon(to) - noon(from)) / 86400000) + 1;
const ROW = `id, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn", to_char(ends_on, 'YYYY-MM-DD') AS "endsOn"`;

/* One person's ranges that haven't ended, earliest first. */
export async function awayOf(db, personId, { now = new Date() } = {}) {
  return (await db.query(`SELECT ${ROW} FROM away_dates WHERE person_id = $1 AND ends_on >= $2::date ORDER BY starts_on, ends_on`,
    [personId, localDay(now)])).rows;
}

function mayOwn(actor) {
  if (!actor.has("availability.own")) throw new SpillError("perm.denied", "only a Student Supporter sets their own away dates", { status: 403 });
}

/** The range rules, shared with the decline flow's "pause my offers until" choice (assignments.mjs). */
export function assertAwayRange(from, to, now = new Date()) {
  if (!isDay(from) || !isDay(to)) throw new SpillError("away.invalid", "dates must be calendar days, YYYY-MM-DD", { status: 400 });
  if (to < from) throw new SpillError("away.order", "the last day is before the first", { status: 400 });
  if (to < localDay(now)) throw new SpillError("away.past", "every day of the range has passed", { status: 400 });
  if (dayCount(from, to) > MAX_DAYS) throw new SpillError("away.too_long", `at most ${MAX_DAYS} days in one range`, { status: 400 });
}

export async function addAway(db, actor, { startsOn, endsOn, now = new Date() } = {}) {
  mayOwn(actor);
  const from = String(startsOn || "").trim();
  const to = String(endsOn || "").trim() || from;
  assertAwayRange(from, to, now);
  // One person's adds are taken one at a time, so two at once can't pass the limit together.
  await db.query(`SELECT id FROM people WHERE id = $1 FOR UPDATE`, [actor.personId]);
  const kept = (await db.query(`SELECT COUNT(*)::int AS n FROM away_dates WHERE person_id = $1 AND ends_on >= $2::date`, [actor.personId, localDay(now)])).rows[0].n;
  if (kept >= MAX_RANGES) throw new SpillError("away.too_many", `at most ${MAX_RANGES} ranges`, { status: 400 });
  const row = (await db.query(`INSERT INTO away_dates (person_id, starts_on, ends_on) VALUES ($1, $2::date, $3::date) RETURNING id`,
    [actor.personId, from, to])).rows[0];
  await audit(db, { actorId: actor.personId, action: "away.add", targetType: "person", targetId: actor.personId, details: { id: row.id, startsOn: from, endsOn: to } });
  return awayOf(db, actor.personId, { now });
}

export async function removeAway(db, actor, { id, now = new Date() } = {}) {
  mayOwn(actor);
  if (typeof id !== "string" || !UUID.test(id)) throw new SpillError("away.not_found", "no such range", { status: 404 });
  const gone = (await db.query(`DELETE FROM away_dates WHERE id = $1 AND person_id = $2 RETURNING ${ROW}`, [id, actor.personId])).rows[0];
  if (!gone) throw new SpillError("away.not_found", "no such range of yours", { status: 404 });
  await audit(db, { actorId: actor.personId, action: "away.remove", targetType: "person", targetId: actor.personId, details: gone });
  return awayOf(db, actor.personId, { now });
}

/* The days an offer made now could fall due in: today, to the day the longest response window would end
 * (settings.mjs › expectedResponseHours: the time to accept plus the longest writing window in the current mode). */
export async function offerHorizon(db, now = new Date()) {
  return { from: localDay(now), to: localDay(addHours(now, await expectedResponseHours(db))) };
}

/* For each person with a range touching the days from..to (YYYY-MM-DD, both included): their earliest such range,
 * as Map personId → { startsOn, endsOn }. */
export async function awayBetween(db, personIds, { from, to }) {
  const ids = [...new Set(personIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = (await db.query(
    `SELECT DISTINCT ON (person_id) person_id, ${ROW} FROM away_dates
      WHERE person_id = ANY($1::uuid[]) AND starts_on <= $3::date AND ends_on >= $2::date
      ORDER BY person_id, starts_on, ends_on`, [ids, from, to])).rows;
  return new Map(rows.map((r) => [r.person_id, { startsOn: r.startsOn, endsOn: r.endsOn }]));
}
