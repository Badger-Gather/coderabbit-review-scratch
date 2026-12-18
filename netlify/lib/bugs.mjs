/* REPORT A BUG — from any page of the website, and from the portal (the owner, 16 October 2026: "an option on the spill
 * website to report a bug both publicly and on the portal, look at how connect does this"). Connect's is the model
 * (its netlify/actions/reports.mjs): a box to describe what is wrong, Send Report, a list an admin reads with Open,
 * Fixed and Dismissed, and Copy, which copies every open report as one block.
 *
 * THE BOUNDARY:
 *   · A WEBSITE REPORT NAMES NOBODY. The form is anonymous whoever opens it, a signed-in staff member included; the row
 *     holds the words, the page's path and the time, and the table refuses a person on it (migration 028). Nothing
 *     about the request is kept: no network address (the rate limit keeps its own two-day code, as every public form's
 *     does), browser or cookie.
 *   · A PORTAL REPORT KEEPS ITS SENDER, as Connect's does: a report nobody can follow up is a report nobody can fix.
 *   · A PAGE IS ITS PATH. A website page's query and the part after # are dropped (the private pages carry their link
 *     there); the portal keeps its screen, up to its query.
 *   · THE TECHNICAL COORDINATOR READS THEM, AND ADMINS WITH THEM (`ops.bugs`: master-only until
 *     the owner's ruling of 7 December 2026 gave it to the Technical Coordinator - the
 *     site_reports duty in roles.mjs - superseding his ruling of 16 October 2026). Their words
 *     are never written to the audit log; a status change is, without them.
 *   · Kept while open; deleted BUG_KEEP_DAYS after being closed (worker housekeeping). */

import { SpillError } from "./errors.mjs";

export const BUG_MAX = 2000;
export const BUG_MIN = 10;
export const BUG_KEEP_DAYS = 365;
export const BUG_DAY_MAX = 30;      // per staff member a day: the obvious-abuse line, as Connect's REPORT_DAY_MAX
export const BUG_LIST_MAX = 500;
export const BUG_STATUS = ["open", "fixed", "dismissed"];

const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, n);

/* The page a report came from, as it is kept. */
export function bugPage(source, page) {
  const p = String(page ?? "");
  if (source === "portal") {
    const route = p.startsWith("#/") ? p.split("?")[0] : "";
    return /^#\/[A-Za-z0-9/_.-]{0,120}$/.test(route) ? route : "";
  }
  const path = p.split(/[?#]/)[0];
  return /^\/[A-Za-z0-9/_.-]{0,120}$/.test(path) ? path : "";
}

export function bugWords(words) {
  const w = clean(words, BUG_MAX + 1);
  if (w.length < BUG_MIN) throw new SpillError("bug.describe", "describe the problem in a few words");
  if (w.length > BUG_MAX) throw new SpillError("bug.too_long", "at most 2000 characters");
  return w;
}

export async function recordBug(db, { source, personId = null, page, words }) {
  if (!["site", "portal"].includes(source)) throw new SpillError("request.invalid", "unknown source");
  const w = bugWords(words);
  if (source === "portal") {
    const n = (await db.query(`SELECT COUNT(*)::int AS n FROM bug_reports WHERE person_id = $1 AND created_at > NOW() - INTERVAL '1 day'`, [personId])).rows[0].n;
    if (n >= BUG_DAY_MAX) throw new SpillError("bug.limit", "the limit is 30 reports a day", { status: 429 });
  }
  const r = await db.query(`INSERT INTO bug_reports (source, person_id, page, words) VALUES ($1, $2, $3, $4) RETURNING id`,
    [source, source === "portal" ? personId : null, bugPage(source, page), w]);
  return { id: Number(r.rows[0].id) };
}

/* The admin's list: open first, newest first; closed ones as long as they are kept. */
export async function listBugs(db) {
  const rows = (await db.query(
    `SELECT b.id, b.source, b.page, b.words, b.status, b.created_at, b.status_at,
            p.name AS person_name, p.email AS person_email, s.name AS status_name
       FROM bug_reports b LEFT JOIN people p ON p.id = b.person_id LEFT JOIN people s ON s.id = b.status_by
      ORDER BY (b.status = 'open') DESC, b.created_at DESC LIMIT $1`, [BUG_LIST_MAX])).rows;
  const counts = Object.fromEntries(BUG_STATUS.map((s) => [s, 0]));
  for (const r of (await db.query(`SELECT status, COUNT(*)::int AS n FROM bug_reports GROUP BY status`)).rows) counts[r.status] = r.n;
  return { reports: rows.map((r) => ({ ...r, id: Number(r.id) })), counts, keepDays: BUG_KEEP_DAYS };
}

export async function setBugStatus(db, { id, status, actorId }) {
  if (!BUG_STATUS.includes(status)) throw new SpillError("request.invalid", "choose Open, Fixed or Dismissed");
  const r = await db.query(
    `UPDATE bug_reports SET status = $2, status_by = $3, status_at = CASE WHEN $2 = 'open' THEN NULL ELSE NOW() END
      WHERE id = $1 RETURNING id`, [Number(id) || 0, status, actorId]);
  if (!r.rows.length) throw new SpillError("not_found", "that report no longer exists", { status: 404 });
}

export async function sweepBugs(db) {
  await db.query(`DELETE FROM bug_reports WHERE status <> 'open' AND status_at < NOW() - ($1 * INTERVAL '1 day')`, [BUG_KEEP_DAYS]);
}
