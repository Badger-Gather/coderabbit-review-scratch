import { PROGRAM_TZ } from "../../../site/shared/time.mjs";

/* Service metrics (SPILL-REV-053; the owner, 6 December 2026: "an admin only view of all of
 * the metrics, something that can be exported, retain all data"). Aggregate service totals:
 * the ops.metrics capability left MASTER_ONLY_CAPS (netlify/lib/roles.mjs) on the owner's
 * ruling of 6 December 2026, which gave it to the Operations Coordinator (the workload duty),
 * and his ruling of 7 December 2026 gave it to the Response Coordinator as well; it is an
 * ordinary grantable permission, and the master account and SPILL Admin standing hold it
 * through those sets. The Associate Director holds it through the same workload duty, as it
 * holds every coordinator area.
 * Every figure is a count, or a time taken over many SPILLs; nothing here reads a SPILL's
 * content, and nothing names or singles out a person.
 *
 * The figures are computed from the live tables each time the view opens. Nothing is
 * stored, trimmed or deleted: the record is kept whole (the owner's retention ruling C-1,
 * 5 December 2026).
 *
 * Each period row is a cohort — the SPILLs received in that period, and what became of
 * them: how many were sent, completed, closed flagged or marked as junk, how many of their
 * offers expired or were cancelled, and how long the first response and the sending took.
 * Helpfulness is the one figure not tied to a cohort: a rating is stored by month and is
 * never linked to a SPILL (netlify/actions/feedback.mjs), so a month row shows that
 * month's ratings, and a program-year row shows the ratings of the months inside that
 * year. SPILLs per active supporter is a program-year figure only: supporter standing is
 * kept by program year (supporter_years), so no honest monthly figure exists.
 *
 * Small periods: a median, a 90th percentile or an average over fewer than FLOOR SPILLs
 * (or ratings) could point at one person's SPILL, so those figures are withheld below the
 * floor — the floor the Email Opens view uses (netlify/lib/mail/opens.mjs). Counts are
 * always shown. */
export const METRICS_FLOOR = 5;

const OPEN_STATUSES = ["awaiting_screening", "cleared", "flagged", "package_approved", "sending", "delivery_problem"];

const round1 = (n) => (n == null ? null : Math.round(Number(n) * 10) / 10);

/* A duration summary over one cohort: how many SPILLs reached the milestone, and the
 * median and 90th-percentile hours it took. Withheld below the floor. */
function durations(row) {
  const n = Number(row && row.n) || 0;
  if (n < METRICS_FLOOR) return { n, withheld: true, medianHours: null, p90Hours: null };
  return { n, withheld: false, medianHours: round1(row.median), p90Hours: round1(row.p90) };
}

const byPeriod = (rows) => new Map(rows.map((r) => [r.period, r]));

export async function serviceMetrics(db) {
  const tz = PROGRAM_TZ;
  const monthOf = (col) => `to_char(date_trunc('month', ${col} AT TIME ZONE $1), 'YYYY-MM')`;

  const caseCols = `
      COUNT(*)::int AS received,
      COUNT(*) FILTER (WHERE c.final_sent_at IS NOT NULL)::int AS sent,
      COUNT(*) FILTER (WHERE c.closed_at IS NOT NULL AND c.final_sent_at IS NOT NULL)::int AS completed,
      COUNT(*) FILTER (WHERE c.status = 'closed_flagged')::int AS closed_flagged,
      COUNT(*) FILTER (WHERE c.junked_at IS NOT NULL)::int AS junked`;
  const yearCases = byPeriod((await db.query(
    `SELECT c.program_year AS period, ${caseCols} FROM cases c WHERE NOT c.is_test GROUP BY c.program_year`)).rows);
  const monthCases = byPeriod((await db.query(
    `SELECT ${monthOf("c.received_at")} AS period, ${caseCols} FROM cases c WHERE NOT c.is_test GROUP BY period`, [tz])).rows);

  const firstResponseSql = (periodExpr) => `
    WITH first_response AS (
      SELECT a.case_id AS case_id, MIN(r.submitted_at) AS first_at
      FROM responses r JOIN assignments a ON a.id = r.assignment_id
      GROUP BY a.case_id)
    SELECT ${periodExpr} AS period, COUNT(fr.first_at)::int AS n,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (fr.first_at - c.received_at)) / 3600.0) AS median,
      percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (fr.first_at - c.received_at)) / 3600.0) AS p90
    FROM cases c LEFT JOIN first_response fr ON fr.case_id = c.id
    WHERE NOT c.is_test GROUP BY period`;
  const yearFirst = byPeriod((await db.query(firstResponseSql("c.program_year"))).rows);
  const monthFirst = byPeriod((await db.query(firstResponseSql(monthOf("c.received_at")), [tz])).rows);

  const toSendSql = (periodExpr) => `
    SELECT ${periodExpr} AS period, COUNT(*)::int AS n,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (c.final_sent_at - c.received_at)) / 3600.0) AS median,
      percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (c.final_sent_at - c.received_at)) / 3600.0) AS p90
    FROM cases c WHERE NOT c.is_test AND c.final_sent_at IS NOT NULL GROUP BY period`;
  const yearSend = byPeriod((await db.query(toSendSql("c.program_year"))).rows);
  const monthSend = byPeriod((await db.query(toSendSql(monthOf("c.received_at")), [tz])).rows);

  const offerRows = (await db.query(
    `SELECT c.program_year AS year_period, ${monthOf("c.received_at")} AS month_period,
       COUNT(*) FILTER (WHERE a.status = 'expired')::int AS expired,
       COUNT(*) FILTER (WHERE a.status = 'cancelled')::int AS cancelled
     FROM assignments a JOIN cases c ON c.id = a.case_id
     WHERE a.status IN ('expired', 'cancelled') AND NOT c.is_test
     GROUP BY c.program_year, month_period`, [tz])).rows;
  const yearOffers = new Map(), monthOffers = new Map();
  for (const r of offerRows) {
    const add = (map, key) => { const cur = map.get(key) || { expired: 0, cancelled: 0 }; cur.expired += r.expired; cur.cancelled += r.cancelled; map.set(key, cur); };
    add(yearOffers, r.year_period); add(monthOffers, r.month_period);
  }

  /* Ratings: stored by month (a database-time month), never tied to a SPILL. */
  const ratingRows = (await db.query(
    `SELECT to_char(month, 'YYYY-MM') AS period, COUNT(*)::int AS n, AVG(rating)::float AS average
     FROM experience_ratings WHERE NOT is_test GROUP BY month ORDER BY month`)).rows;
  const monthRatings = byPeriod(ratingRows);

  const supporterRows = (await db.query(
    `SELECT program_year AS period, COUNT(*)::int AS n FROM supporter_years WHERE annual_status = 'Active' GROUP BY program_year`)).rows;
  const supportersByYear = byPeriod(supporterRows);

  const programYears = (await db.query(
    `SELECT label, ${monthOf("starts_at")} AS start_month, is_current FROM program_years ORDER BY starts_at`, [tz])).rows;

  /* A program year's ratings are the ratings of the months inside its span. */
  const yearRatings = new Map();
  programYears.forEach((y, i) => {
    const next = programYears[i + 1];
    let n = 0, sum = 0;
    for (const r of ratingRows) {
      if (r.period >= y.start_month && (!next || r.period < next.start_month)) { n += r.n; sum += r.average * r.n; }
    }
    yearRatings.set(y.label, { n, average: n ? sum / n : null });
  });

  const ratingsFigure = (r) => {
    const n = Number(r && r.n) || 0;
    return { n, average: n >= METRICS_FLOOR ? round1(r.average) : null, withheld: n > 0 && n < METRICS_FLOOR };
  };

  const buildRow = (period, cases, first, send, offers, ratings, supporters) => {
    const received = cases ? cases.received : 0;
    const activeSupporters = supporters == null ? null : (supporters.n || 0);
    return {
      period, received,
      sent: cases ? cases.sent : 0,
      completed: cases ? cases.completed : 0,
      closedFlagged: cases ? cases.closed_flagged : 0,
      junked: cases ? cases.junked : 0,
      expired: offers ? offers.expired : 0,
      cancelled: offers ? offers.cancelled : 0,
      firstResponse: durations(first),
      toSend: durations(send),
      ratings: ratingsFigure(ratings),
      activeSupporters,
      perSupporter: activeSupporters ? round1(received / activeSupporters) : null,
    };
  };

  const yearPeriods = [...programYears].reverse().map((y) => y.label);
  for (const p of yearCases.keys()) if (!yearPeriods.includes(p)) yearPeriods.push(p);
  const years = yearPeriods.map((p) => buildRow(p, yearCases.get(p), yearFirst.get(p), yearSend.get(p),
    yearOffers.get(p), yearRatings.get(p), supportersByYear.get(p)));

  const monthPeriods = [...new Set([...monthCases.keys(), ...monthRatings.keys()])].sort().reverse();
  const months = monthPeriods.map((p) => buildRow(p, monthCases.get(p), monthFirst.get(p), monthSend.get(p),
    monthOffers.get(p), monthRatings.get(p), null));

  /* Right now: the SPILLs still open, and the supporters carrying them. */
  const openRows = (await db.query(
    `SELECT status, COUNT(*)::int AS n FROM cases WHERE NOT is_test AND status = ANY($1) GROUP BY status`, [OPEN_STATUSES])).rows;
  const openBy = Object.fromEntries(openRows.map((r) => [r.status, r.n]));
  const openTotal = openRows.reduce((s, r) => s + r.n, 0);
  const currentYear = programYears.find((y) => y.is_current);
  const activeNow = currentYear ? (supportersByYear.get(currentYear.label) || { n: 0 }).n : 0;

  return {
    floor: METRICS_FLOOR,
    now: {
      year: currentYear ? currentYear.label : null,
      openTotal,
      waiting: openBy.awaiting_screening || 0,
      leadership: openBy.flagged || 0,
      inProgress: openTotal - (openBy.awaiting_screening || 0) - (openBy.flagged || 0),
      activeSupporters: activeNow,
      openPerSupporter: activeNow ? round1(openTotal / activeNow) : null,
    },
    years, months,
  };
}
