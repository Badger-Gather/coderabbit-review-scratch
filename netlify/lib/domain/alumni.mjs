/* ALUMNI — the public Alumni page and Membership › Alumni (the owner, 9 October 2026: "feature alumni and
 * people can filter by academic year … have it automatically update as the years go by").
 *
 * Who is on the page, for each academic year that has ended:
 *   · the alumni table: earlier cohorts the Membership Coordinator uploaded;
 *   · SPILL's own Student Supporters who were Active that year (supporter_years). Nothing to upload: when a
 *     program year ends on 1 July, its supporters appear.
 * Hidden people (alumni.hidden, people.alumni_hidden) never appear. The page shows a name and a role, never
 * a supporter ID, an address or anything else. Testing mode shows fictional people only while it is on.
 *
 * The page's form keeps alumni who want updates (alumni_signups). Only Membership sees them; SPILL sends them
 * nothing by itself. */

import crypto from "node:crypto";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { getSetting } from "../settings.mjs";
import { programYearLabel } from "../../../site/shared/time.mjs";
import { startYearOf, cleanRole, MAX_ALUMNI_ROWS } from "../../../site/shared/alumni.mjs";
import { EMAIL_RE } from "../../../site/shared/forms.mjs";

/* The academic year now under way, by its start: 2026 from 1 July 2026 to 30 June 2027 (Madison). */
export const currentStartYear = (now = new Date()) => Number(programYearLabel(now).slice(0, 4));

const key = (name, year) => `${String(name).trim().toLowerCase()}|${year}`;

/* Everyone who served in each year, both sources, hidden people included and marked: for Membership. */
async function everyone(db, { testing }) {
  const uploaded = (await db.query(
    `SELECT id, name, role, start_year, hidden, is_test FROM alumni WHERE is_test = FALSE OR $1 ORDER BY start_year, lower(name)`, [!!testing])).rows
    .map((r) => ({ kind: "alumni", id: r.id, name: r.name, role: r.role, year: r.start_year, hidden: r.hidden, isTest: !!r.is_test }));
  const own = (await db.query(
    `SELECT p.id, COALESCE(NULLIF(p.name, ''), p.preferred_name) AS name, p.alumni_hidden, p.account_kind, sy.program_year
       FROM supporter_years sy JOIN people p ON p.id = sy.person_id
      WHERE sy.annual_status = 'Active' AND (p.account_kind = 'intranet' OR ($1 AND p.account_kind = 'fixture'))
        AND COALESCE(NULLIF(p.name, ''), p.preferred_name, '') <> ''`, [!!testing])).rows
    .map((r) => ({ kind: "person", id: r.id, name: r.name, role: "", year: Number(String(r.program_year).slice(0, 4)), hidden: r.alumni_hidden, isTest: r.account_kind === "fixture" }));
  // One entry per name and year: an uploaded row (it has a role) wins over SPILL's own record of the same person.
  const seen = new Set(uploaded.map((r) => key(r.name, r.year)));
  return [...uploaded, ...own.filter((r) => Number.isInteger(r.year) && !seen.has(key(r.name, r.year)))];
}

/* The public page: years that have ended, newest first, each with its people by name. Fictional
 * rows never reach it, whatever the mode: the endpoint passes the testing flag in for the rest
 * of its answer, but a fictional alumnus on the public page would read as a real one (the page
 * carries no mark), so the list is built with testing off here. */
export async function publicAlumni(db, { testing = false, now = new Date() } = {}) {
  const current = currentStartYear(now);
  const byYear = new Map();
  for (const r of await everyone(db, { testing: false })) {
    if (r.hidden || r.year >= current) continue;
    if (!byYear.has(r.year)) byYear.set(r.year, []);
    byYear.get(r.year).push({ name: r.name, role: r.role });
  }
  const years = [...byYear.keys()].sort((a, b) => b - a).map((year) => ({
    year, people: byYear.get(year).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" })),
  }));
  return { current, years };
}

/* Membership › Alumni: every year (the current one too, marked as not shown yet), and the sign-ups. */
export async function staffView(db, { testing = false, now = new Date() } = {}) {
  const current = currentStartYear(now);
  const people = await everyone(db, { testing });
  const signups = (await db.query(
    `SELECT id, name, email, years, created_at, updated_at FROM alumni_signups WHERE is_test = $1 ORDER BY updated_at DESC`, [!!testing])).rows
    .map((r) => ({ id: r.id, name: r.name, email: r.email, years: r.years, at: r.updated_at }));
  return { current, people, signups };
}

/* Membership › Program Year: who will move to Alumni when the current year ends — SPILL's own
 * Student Supporters who are Active in the year now under way. The rows come from everyone()
 * above, so this list and the Alumni tab's group for this year cannot disagree. Uploaded rows
 * are already alumni entries; they do not "move", so they are not listed here. */
export async function leavingThisYear(db, { testing = false, now = new Date() } = {}) {
  const current = currentStartYear(now);
  return (await everyone(db, { testing }))
    .filter((r) => r.kind === "person" && r.year === current)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/* ---------- upload ---------- */

export const alumniHash = (rows) => crypto.createHash("sha256").update(JSON.stringify(rows.map((r) => [r.name, r.role, r.year]))).digest("hex");

/* What each row would do: { rows: [{ line, name, role, year, action, problems }], counts, hash }. */
export async function preview(db, rawRows, { testing = false, now = new Date() } = {}) {
  if (!Array.isArray(rawRows) || !rawRows.length) throw new SpillError("alumni.empty", "no rows");
  if (rawRows.length > MAX_ALUMNI_ROWS) throw new SpillError("alumni.too_many", "too many rows", { extra: { max: MAX_ALUMNI_ROWS } });
  const current = currentStartYear(now);
  const existing = new Map((await db.query(`SELECT lower(name) AS n, start_year, role FROM alumni WHERE is_test = $1`, [!!testing])).rows
    .map((r) => [`${r.n}|${r.start_year}`, r.role]));
  const inFile = new Set();
  const rows = rawRows.map((x, i) => {
    const name = String(x && x.name || "").replace(/\s+/g, " ").trim().slice(0, 121);
    const role = cleanRole(x && x.role);
    const year = startYearOf(x && x.year);
    const problems = [];
    if (!name) problems.push("name_missing");
    else if (name.length > 120) problems.push("name_long");
    if (year === null) problems.push("year_invalid");
    else if (year > current) problems.push("year_future");
    const k = name && year !== null ? key(name, year) : "";
    if (k && inFile.has(k)) problems.push("duplicate_row");
    if (k) inFile.add(k);
    const before = k ? existing.get(k) : undefined;
    const action = problems.length ? "skip" : before === undefined ? "add" : before === role || !role ? "same" : "update";
    return { line: Number(x && x.line) || i + 2, name, role, year, action, problems, shownFrom: year !== null && year >= current ? year + 1 : null };
  });
  const counts = { add: 0, update: 0, same: 0, skip: 0 };
  for (const r of rows) counts[r.action] += 1;
  return { rows, counts, current, hash: alumniHash(rows.filter((r) => r.action === "add" || r.action === "update")) };
}

export async function importAlumni(db, actor, { rows: rawRows, hash, testing = false, now = new Date() }) {
  const p = await preview(db, rawRows, { testing, now });
  const doing = p.rows.filter((r) => r.action === "add" || r.action === "update");
  if (alumniHash(doing) !== String(hash || "")) throw new SpillError("alumni.preview_stale", "the alumni changed since the preview", { status: 409 });
  for (const r of doing) {
    await db.query(
      `INSERT INTO alumni (name, role, start_year, is_test, added_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (lower(name), start_year, is_test) DO UPDATE SET role = EXCLUDED.role, updated_at = NOW()`,
      [r.name, r.role, r.year, !!testing, actor.personId]);
  }
  await audit(db, { actorId: actor.personId, action: "membership.alumni_import",
    details: { testing: !!testing, rows: p.rows.length, added: p.counts.add, updated: p.counts.update, same: p.counts.same, skipped: p.counts.skip } });
  return { added: p.counts.add, updated: p.counts.update, same: p.counts.same, skipped: p.counts.skip, results: p.rows };
}

/* Leave someone off the page, or put them back. `kind` is "alumni" (an uploaded row) or "person". */
export async function setHidden(db, actor, { kind, id, hidden }) {
  const on = hidden === true;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) throw new SpillError("alumni.not_found", "no such alumni entry", { status: 404 });
  const r = kind === "alumni"
    ? await db.query(`UPDATE alumni SET hidden = $2, updated_at = NOW() WHERE id = $1 RETURNING id`, [id, on])
    : kind === "person"
      ? await db.query(`UPDATE people SET alumni_hidden = $2, updated_at = NOW() WHERE id = $1 AND account_kind IN ('intranet', 'fixture') RETURNING id`, [id, on])
      : { rows: [] };
  if (!r.rows.length) throw new SpillError("alumni.not_found", "no such alumni entry", { status: 404 });
  await audit(db, { actorId: actor.personId, action: "membership.alumni_hidden", details: { kind, hidden: on } });
  return { hidden: on };
}

/* ---------- the page's form ---------- */

export function checkSignup(body) {
  const name = String(body.name || "").replace(/\s+/g, " ").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const years = String(body.years || "").replace(/\s+/g, " ").trim();
  const errors = [];
  if (!name) errors.push({ field: "name", code: "alumni.name_missing" });
  else if (name.length > 120) errors.push({ field: "name", code: "alumni.name_long" });
  if (!email) errors.push({ field: "email", code: "alumni.email_missing" });
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors.push({ field: "email", code: "alumni.email_invalid" });
  if (years.length > 120) errors.push({ field: "years", code: "alumni.years_long" });
  return { name, email, years, errors };
}

/* One row per address: signing up again updates it. The answer is the same either way. */
export async function signup(db, { name, email, years }, { testing = false } = {}) {
  // Alumni Sign-Ups wizard: while sign-ups are closed the form is refused here, on the server,
  // however the request arrives — the public page also stops showing it.
  if ((await getSetting(db, "alumni.signups_open", true)) !== true) throw new SpillError("alumni.closed", "alumni update sign-ups are closed");
  await db.query(
    `INSERT INTO alumni_signups (name, email, years, is_test) VALUES ($1, $2, $3, $4)
     ON CONFLICT (lower(email), is_test) DO UPDATE SET name = EXCLUDED.name, years = EXCLUDED.years, updated_at = NOW()`,
    [name, email, years, !!testing]);
  await audit(db, { actorKind: "system", action: "alumni.signup", details: { testing: !!testing } });
}
