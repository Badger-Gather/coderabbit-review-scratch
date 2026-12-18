/* Pages that keep themselves current (the owner, 20 October 2026: "Be sure that the auto refresh is working"; "Pages update
 * themselves, but I also don't want to be burning throuhg alot of database credits on Netlify"). The minute's counts
 * (actions/work.mjs › notify.summary) carry a mark for each kind of record a list page shows; a page redraws itself only
 * when one of its marks moved (portal/app.js › live). Each mark is a few index reads that ride on the call the portal
 * already makes, never a call of its own, and each is worked out only for someone who can open a page that watches it. */

import crypto from "node:crypto";

const has = (principal, caps) => caps.some((c) => principal.has(c));

export const MARK_CAPS = {
  cases: ["case.queue", "leadership.read"],
  people: ["applicants.read", "membership.read", "applicants.manage", "membership.year", "practice.send", "case.dispatch"],
  practice: ["practice.review", "practice.send"],
  mail: ["ops.queue", "applicants.manage", "membership.year"],
  // A supporter's own pages (WF-31): a coordinator's deadline change or cancellation moves an
  // assignment row, and the supporter's open page redraws instead of writing against stale state.
  assignments: ["assignment.own"],
};

const one = async (db, sql) => {
  const r = (await db.query(sql)).rows[0] || {};
  return Object.values(r).map((v) => (v instanceof Date ? v.toISOString() : v === null ? "" : String(v))).join(":");
};

/* The marks besides Today's own, each a few index reads over the records its pages show. */
async function stamps(db, principal, work) {
  const marks = { work };
  // A recorded view (case_viewed) is left out: one person reading a SPILL is not a change the other pages redraw for.
  if (has(principal, MARK_CAPS.cases)) marks.cases = await one(db, `SELECT MAX(id) AS e FROM case_events WHERE event <> 'case_viewed'`);
  if (has(principal, MARK_CAPS.people)) {
    marks.people = await one(db, `SELECT (SELECT MAX(id) FROM applicant_events) AS a, (SELECT MAX(seq) FROM sync_outbox) AS s, (SELECT COUNT(*) FROM applicants) AS n`);
  }
  if (has(principal, MARK_CAPS.practice)) marks.practice = await one(db, `SELECT MAX(updated_at) AS u, COUNT(*) AS n FROM practice_attempts`);
  if (has(principal, MARK_CAPS.assignments)) marks.assignments = await one(db, `SELECT MAX(updated_at) AS u, COUNT(*) AS n FROM assignments`);
  if (has(principal, MARK_CAPS.mail)) {
    marks.mail = await one(db, `SELECT (SELECT MAX(id) FROM outbound_attempts) AS a, (SELECT MAX(created_at) FROM outbound_messages) AS c,
      (SELECT string_agg(status || '=' || n, ',' ORDER BY status) FROM (SELECT status, COUNT(*) AS n FROM outbound_messages
        WHERE status IN ('queued','claimed','held','failed','uncertain') GROUP BY status) w) AS w`);
  }
  return marks;
}

/* `items`: Today's, already worked out for the counts, so Today's mark costs nothing more. */
export async function liveMarks(db, principal, items) {
  return stamps(db, principal, crypto.createHash("sha1").update(JSON.stringify(items)).digest("base64url").slice(0, 16));
}

/* The summary path (work.mjs › summaryCounts) builds no items: its work mark is the digest of
 * the lite items it counted, so the mark still moves when the work moves, and every other
 * mark is the same stamp as above. */
export async function liveMarksDigest(db, principal, digest) {
  return stamps(db, principal, digest);
}
