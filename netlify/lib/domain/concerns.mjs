/* CONFIDENTIAL CONCERNS — the confidential pathway (Policies draft, Student Supporter Wellbeing and
 * Support Policy, Art. VII.B; the form is Policy Report Appendix G.6).
 *
 * Any Student Supporter or Coordinator may raise a concern about an assignment, a response,
 * program practices, or a person. The concern goes to leadership and nowhere else:
 *
 *   - It is read under concern.read and handled under concern.act. Both sit in the Associate
 *     Director's leadership duty set and nowhere else; permissions.mjs fixes them there, so a
 *     master admin's permission changes can neither give them to another role nor take them
 *     away, and access.mjs counts them confidential, so they wait for the holder's role
 *     confirmation like the rest of the leadership set. A master admin and a confirmed SPILL
 *     Admin hold every staff role, so they hold these the same way. No Coordinator role can
 *     reach a concern by any path: not the list below, not search (portal search reads SPILL
 *     text and responses only), not counts (the Today producer asks for concern.read first),
 *     not notifications (nothing here queues mail or writes a notification), and not exports
 *     (the workbook reports name their tables; concerns is not one of them).
 *   - A platform (centre) session is refused at this door as well (router.mjs), and the Today
 *     producer skips platform principals: the platform's whole-visibility rule stops here,
 *     because the documents name leadership as the route's only audience. The centre operator
 *     who needs a concern uses their own account on this instance, as leadership.
 *   - No email is queued, ever. Held mail is readable under ops.queue and applicants.manage —
 *     Coordinator capabilities — so the route stays inside the portal: recipients see a concern
 *     on Today and on the Leadership Review screen, and nobody else sees anything.
 *   - Nothing is written to the audit log, for a named filing or an anonymous one. That log is
 *     readable under ops.audit, a Coordinator capability; even an actor-less row would name the
 *     moment a concern was filed. Who filed and when is carried on the row itself instead — the
 *     platform's record pattern, as on case_questions (asked_by, asked_at) and the membership
 *     records.
 *
 * The follow-up field is the appendix's one field with three answers: Y, N, or the anonymous
 * option. An anonymous filing stores no identity: filed_by is NULL and follow_up is NULL (there
 * is nobody to follow up with), and migration 086's CHECKs refuse an anonymous row that carries
 * either, so the guarantee holds even against a future code path that files differently. The
 * form names no person concerned, so no recipient is ever excluded from a single concern: the
 * bypass the documents specify is the Coordinator bypass, and that is the one built here.
 *
 * A concern is not a case: it holds no claim, changes no SPILL, and blocks nothing. Handling is
 * one step — mark it handled, which records who and when on the row, like closing a review.
 * There is no note and no reason field, by the standing rule against reason prompts. */

import { SpillError } from "../errors.mjs";
import { testingOn } from "../testing-flag.mjs";

export const MAX_WORDS = 2000;
/* The appendix's first field, in its own words: "Concern about (assignment / response /
 * practice / other)". The stored values were those four words; the owner added "person"
 * on 5 December 2026, and migration 093 widened the database CHECK to match. */
export const ABOUT = ["assignment", "response", "practice", "person", "other"];

const words = (s) => String(s || "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
const nameOf = (p) => (p ? p.preferred_name || p.name || "" : "");
const iso = (d) => (d ? new Date(d).toISOString() : null);

function bounded(text) {
  const w = words(text);
  if (!w) throw new SpillError("concern.no_description", "write the description first");
  if (w.length > MAX_WORDS) throw new SpillError("concern.too_long", `at most ${MAX_WORDS} characters`);
  return w;
}

/* File one concern. `anonymous` is the appendix's anonymous option on the follow-up field: when
 * it is set, the follow-up answer and the filer's identity are both left out of the row —
 * whatever the caller passed for them. */
export async function file(db, principal, { about, description, followUp, anonymous } = {}) {
  if (!ABOUT.includes(about)) throw new SpillError("concern.bad_about", "say what the concern is about");
  const text = bounded(description);
  const anon = anonymous === true;
  const isTest = await testingOn(db);
  await db.query(
    `INSERT INTO concerns (about, description, follow_up, anonymous, filed_by, is_test)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [about, text, anon ? null : followUp === true, anon, anon ? null : principal.personId, isTest]);
  return {};
}

const ROW = `c.id, c.about, c.description, c.follow_up, c.anonymous, c.filed_at, c.status,
  c.handled_at, c.is_test, c.version,
  f.id AS filer_id, f.name AS filer_name, f.preferred_name AS filer_preferred,
  hd.name AS handler_name, hd.preferred_name AS handler_preferred`;

function shape(r) {
  return {
    id: r.id, about: r.about, description: r.description,
    followUp: r.anonymous ? null : r.follow_up,
    anonymous: r.anonymous,
    filedBy: r.anonymous || !r.filer_id ? null : { id: r.filer_id, name: nameOf({ name: r.filer_name, preferred_name: r.filer_preferred }) },
    filedAt: iso(r.filed_at),
    status: r.status,
    handledBy: r.handled_at ? nameOf({ name: r.handler_name, preferred_name: r.handler_preferred }) : null,
    handledAt: iso(r.handled_at),
    isTest: !!r.is_test,
    version: r.version,
  };
}

/* Every concern, open first, newest first within each state. Read under concern.read only; the
 * action declares it and the router refuses everyone else before this runs. */
export async function list(db) {
  const rows = (await db.query(
    `SELECT ${ROW} FROM concerns c
       LEFT JOIN people f ON f.id = c.filed_by
       LEFT JOIN people hd ON hd.id = c.handled_by
      ORDER BY (c.status = 'open') DESC, c.filed_at DESC LIMIT 500`)).rows;
  return rows.map(shape);
}

/* How many concerns are waiting, and when the newest was filed, for the recipients' Today list.
 * The producer in domain/work.mjs asks for concern.read before it calls this, so the count
 * reaches nobody else. */
export async function openWaiting(db) {
  const r = (await db.query(
    `SELECT COUNT(*)::int AS n, MAX(filed_at) AS latest, COUNT(*) FILTER (WHERE is_test)::int AS test_n
       FROM concerns WHERE status = 'open'`)).rows[0];
  return { count: r.n, latestAt: iso(r.latest), allTest: r.n > 0 && r.test_n === r.n };
}

/* Mark one concern handled: who and when, on the row, under a version lock like a leadership
 * review's steps. Nothing else is recorded — no note, no reason. */
export async function markHandled(db, principal, { concernId, version } = {}) {
  // A malformed id is a plain not-found, answered here rather than by the database as a 500.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(concernId || ""))) {
    throw new SpillError("concern.not_found", "not found", { status: 404 });
  }
  const r = await db.query(
    `UPDATE concerns SET status = 'handled', handled_by = $2, handled_at = NOW(), version = version + 1
      WHERE id = $1 AND version = $3 AND status = 'open' RETURNING id`,
    [concernId, principal.personId, Number(version)]);
  if (!r.rows.length) {
    const cur = (await db.query(`SELECT status FROM concerns WHERE id = $1`, [concernId])).rows[0];
    if (!cur) throw new SpillError("concern.not_found", "not found", { status: 404 });
    if (cur.status !== "open") throw new SpillError("concern.handled", "this concern is already handled", { status: 409 });
    throw new SpillError("version.conflict", "someone changed this concern just now; look again", { status: 409 });
  }
  return {};
}
