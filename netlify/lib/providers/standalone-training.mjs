/* The standalone training provider (multi-campus Phase 2, W5): training sessions are
 * this instance's own (lib/domain/local-training.mjs keeps them; migration 049),
 * exported in the same shape Connect sends, so domain/training.mjs snapshots and shows
 * them the same way. Requirements, completion records and the gate are readiness's —
 * SPILL's own records on every instance — and are not the provider's business. */

import { sha256Hex, canonicalJson } from "../crypto.mjs";
import { PROGRAM_TZ } from "../../../site/shared/time.mjs";

export async function trainingEvents(db, sinceVersion) {
  const rows = (await db.query(`SELECT * FROM local_training_sessions ORDER BY date, start_time, session_id`)).rows;
  const dstr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || "").slice(0, 10));
  const events = rows.map((r) => ({
    id: r.session_id, name: r.name,
    date: dstr(r.date), endDate: dstr(r.end_date || r.date),
    start: r.start_time || "", end: r.end_time || "",
    startUtc: r.start_utc ? new Date(r.start_utc).toISOString() : null,
    endUtc: r.end_utc ? new Date(r.end_utc).toISOString() : null,
    location: r.location || "", whoFor: r.who_for || "", description: r.description || "",
    signupUrl: r.signup_url || "", full: !!r.is_full,
  }));
  const version = `local-${sha256Hex(canonicalJson(events)).slice(0, 24)}`;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (sinceVersion && sinceVersion === version) return { schema: 1, version, tz: PROGRAM_TZ, today, unchanged: true };
  return { schema: 1, version, tz: PROGRAM_TZ, today, events };
}
