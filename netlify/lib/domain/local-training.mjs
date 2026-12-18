/* LOCAL TRAINING SESSIONS, kept by the campus's own coordinators (multi-campus Phase 2, W5).
 *
 * A standalone instance runs its own training: these sessions are what the homepage's
 * Get involved panel lists (through the training provider's export), and attendance at
 * one is recorded as readiness evidence — a training_attendance event in SPILL's own
 * records (domain/readiness.mjs › ingestEvents, source 'local'), so the requirements
 * and the gate read it exactly as they read a workbook's. Recording is idempotent: the
 * event's source id names the session and the person, so recording twice records once.
 * Nothing here activates anyone: activation stays Membership's decision.
 *
 * Under Connect none of this runs: the actions refuse as not set up, and training stays
 * Connect's export and the workbooks' evidence.
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { randomToken } from "../crypto.mjs";
import { providerKind } from "../providers/index.mjs";
import { ingestEvents } from "./readiness.mjs";

export function localTrainingAvailable() { return providerKind("training") === "standalone"; }
export function requireLocalTraining() {
  if (!localTrainingAvailable()) throw new SpillError("config.missing", "training is Connect's on this instance", { status: 503 });
}

const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");
const time = (v) => (/^\d{2}:\d{2}$/.test(String(v || "")) ? String(v) : "");
const instant = (v) => { const d = new Date(String(v || "")); return v && !Number.isNaN(d.getTime()) ? d.toISOString() : null };

function cleanSession(body = {}) {
  const name = text(body.name, 160);
  const date = day(body.date);
  if (!name) throw new SpillError("training.name", "a session needs a name", { status: 400 });
  if (!date) throw new SpillError("training.date", "a session needs a date", { status: 400 });
  const signupUrl = text(body.signupUrl, 500);
  if (signupUrl && !/^https:\/\//i.test(signupUrl)) throw new SpillError("training.url", "a sign-up address must start with https://", { status: 400 });
  return { name, date, endDate: day(body.endDate) || date, start: time(body.start), end: time(body.end),
    startUtc: instant(body.startUtc), endUtc: instant(body.endUtc), location: text(body.location, 200),
    whoFor: text(body.whoFor, 160), description: text(body.description, 600), signupUrl, full: !!body.full };
}

const dstr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || "").slice(0, 10));
const view = (r) => ({ id: r.session_id, name: r.name, date: dstr(r.date), endDate: dstr(r.end_date || r.date),
  start: r.start_time || "", end: r.end_time || "", location: r.location || "", whoFor: r.who_for || "",
  description: r.description || "", signupUrl: r.signup_url || "", full: !!r.is_full });

export async function listSessions(db) {
  const rows = (await db.query(`SELECT * FROM local_training_sessions ORDER BY date DESC, start_time, session_id`)).rows;
  const sessions = rows.map(view);
  /* Who is recorded as attending each session (the workflow review, 3 December 2026): a local
   * attendance event names its session and its person in its source id, so the page can show
   * the recorded names under the session they belong to. */
  const ev = (await db.query(
    `SELECT e.source_event_id, e.person_id, p.name, p.email
       FROM readiness_events e JOIN people p ON p.id = e.person_id
      WHERE e.kind = 'training_attendance' AND e.source = 'local' AND e.value = TRUE
      ORDER BY p.name`)).rows;
  const bySession = new Map(sessions.map((s) => [s.id, []]));
  for (const r of ev) {
    const sid = String(r.source_event_id || "").split(":")[1];
    if (bySession.has(sid)) bySession.get(sid).push({ id: r.person_id, name: r.name, email: r.email });
  }
  for (const s of sessions) s.attendees = bySession.get(s.id) || [];
  return { sessions };
}

export async function createSession(db, actor, body) {
  const s = cleanSession(body);
  const id = `trn-${randomToken(9)}`;
  const r = (await db.query(
    `INSERT INTO local_training_sessions (session_id, name, date, end_date, start_time, end_time, start_utc, end_utc, location, who_for, description, signup_url, is_full, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [id, s.name, s.date, s.endDate, s.start, s.end, s.startUtc, s.endUtc, s.location, s.whoFor, s.description, s.signupUrl, s.full, actor.personId])).rows[0];
  await audit(db, { actorId: actor.personId, action: "training.session_created", targetType: "training_session", targetId: id, details: { name: s.name, date: s.date } });
  return { session: view(r) };
}

export async function updateSession(db, actor, id, body) {
  const s = cleanSession(body);
  const r = (await db.query(
    `UPDATE local_training_sessions SET name=$2, date=$3, end_date=$4, start_time=$5, end_time=$6, start_utc=$7, end_utc=$8,
            location=$9, who_for=$10, description=$11, signup_url=$12, is_full=$13, updated_at=NOW()
      WHERE session_id=$1 RETURNING *`,
    [String(id || ""), s.name, s.date, s.endDate, s.start, s.end, s.startUtc, s.endUtc, s.location, s.whoFor, s.description, s.signupUrl, s.full])).rows[0];
  if (!r) throw new SpillError("resources.not_found", "no such session here");
  await audit(db, { actorId: actor.personId, action: "training.session_updated", targetType: "training_session", targetId: r.session_id, details: { name: s.name, date: s.date } });
  return { session: view(r) };
}

export async function removeSession(db, actor, id) {
  const r = (await db.query(`DELETE FROM local_training_sessions WHERE session_id = $1 RETURNING session_id, name`, [String(id || "")])).rows[0];
  if (!r) throw new SpillError("resources.not_found", "no such session here");
  await audit(db, { actorId: actor.personId, action: "training.session_removed", targetType: "training_session", targetId: r.session_id, details: { name: r.name } });
  return { removed: true };
}

/* Record that a person attended a session: one readiness event, named for the session
 * and the person, at the session's date. The gate reads it from there. */
export async function recordAttendance(db, actor, { sessionId, personId } = {}) {
  const s = (await db.query(`SELECT * FROM local_training_sessions WHERE session_id = $1`, [String(sessionId || "")])).rows[0];
  if (!s) throw new SpillError("resources.not_found", "no such session here");
  const p = (await db.query(`SELECT id, email FROM people WHERE id = $1`, [String(personId || "")])).rows[0];
  if (!p) throw new SpillError("not_found", "no such person");
  const at = s.start_utc ? new Date(s.start_utc) : new Date(`${dstr(s.date)}T12:00:00.000Z`);
  const [res] = await ingestEvents(db, [{ sourceEventId: `local-att:${s.session_id}:${p.id}`, kind: "training_attendance",
    email: p.email, occurredAt: at.toISOString(), value: true, detail: { session: s.name } }], { source: "local" });
  await audit(db, { actorId: actor.personId, action: "training.attendance_recorded", targetType: "person", targetId: p.id,
    details: { session: s.session_id, name: s.name, status: res ? res.status : "unknown" } });
  return { recorded: res ? res.status : "unknown" };
}
