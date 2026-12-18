/* COVERAGE — for each day from today to the end of the fourth week (this week, Monday to Sunday, and the next three):
 * how many Student Supporters could take an offer, and who is away (Supporters › Coverage, portal/coverage.js).
 *
 * The count starts from the people matching could offer a SPILL to on some day (assignments.mjs › offerPool: the same
 * rule, with away dates set aside) and takes away, each day, those whose away range covers it. Someone with two ranges
 * that both cover a day is listed once, with the range that starts first. Days are program-zone (the campus's zone) calendar
 * days, both ends included. Read only: it decides nothing and changes nothing. A missing away_dates table fails the read
 * (no unlessMissing): a view that showed everyone in would be wrong. */

import { localDay } from "../../../site/shared/time.mjs";
import { offerPool } from "./assignments.mjs";

export const WEEKS = 4;

const noon = (ymd) => new Date(`${ymd}T12:00:00Z`);
const plusDays = (ymd, n) => new Date(noon(ymd).getTime() + n * 86400000).toISOString().slice(0, 10);
const mondayOf = (ymd) => plusDays(ymd, -((noon(ymd).getUTCDay() + 6) % 7));

/* { today, pool, weeks: [{ start, end, days: [{ day, canTake, away: [{ name, startsOn, endsOn }] }] }] }. The first
 * week starts on its Monday but lists days from today. */
export async function coverage(db, { now = new Date() } = {}) {
  const today = localDay(now);
  const monday = mondayOf(today);
  const last = plusDays(monday, WEEKS * 7 - 1);
  const pool = await offerPool(db);
  const names = new Map(pool.map((p) => [p.personId, p.name]));
  const testById = new Map(pool.map((p) => [p.personId, !!p.isTest]));
  const ranges = pool.length ? (await db.query(
    `SELECT person_id, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn", to_char(ends_on, 'YYYY-MM-DD') AS "endsOn"
       FROM away_dates WHERE person_id = ANY($1::uuid[]) AND starts_on <= $3::date AND ends_on >= $2::date
      ORDER BY starts_on, ends_on`, [[...names.keys()], today, last])).rows : [];
  // Whether anyone is activated, Active and Available this year at all — the empty banner states
  // that as its one cause, so it may show only when it is true. A pool emptied by the forms or
  // account gates instead shows the weeks, at zero.
  const yearRow = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0];
  const activeAvailable = yearRow ? Number((await db.query(
    `SELECT COUNT(*)::int AS n FROM supporter_years WHERE program_year = $1 AND annual_status = 'Active' AND availability = 'Available'`, [yearRow.label])).rows[0].n) : 0;
  const weeks = [];
  for (let w = 0; w < WEEKS; w++) {
    const start = plusDays(monday, w * 7);
    const days = [];
    for (let d = 0; d < 7; d++) {
      const day = plusDays(start, d);
      if (day < today) continue;
      const seen = new Set();
      const away = [];
      for (const r of ranges) {
        if (r.startsOn > day || r.endsOn < day || seen.has(r.person_id)) continue;
        seen.add(r.person_id);
        away.push({ name: names.get(r.person_id), startsOn: r.startsOn, endsOn: r.endsOn, test: !!testById.get(r.person_id) });
      }
      away.sort((a, b) => a.name.localeCompare(b.name));
      days.push({ day, canTake: pool.length - away.length, away });
    }
    weeks.push({ start, end: plusDays(start, 6), days });
  }
  return { today, pool: pool.length, activeAvailable, weeks };
}
