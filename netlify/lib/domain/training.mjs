/* STUDENT SUPPORTER TRAINING SESSIONS — the homepage's Get involved panel lists the same training
 * sign-ups the intranet shows its members, with the same sign-up form (docs/contracts/INTRANET-API.md
 * §7). The intranet decides which events those are; SPILL keeps the last export and shows the ones not
 * yet over. If the intranet can't be reached, the last export keeps showing (sessions that have ended
 * drop off by date) and the panel's own text and link still work.
 */

import { trainingEvents } from "../providers/training.mjs";
import { markAttempt, markFailure, markSuccess } from "../health.mjs";
import { safeHref } from "../../../site/shared/markup.mjs";
import { PROGRAM_TZ } from "../../../site/shared/time.mjs";

const str = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");
const time = (v) => (/^\d{2}:\d{2}$/.test(String(v || "")) ? String(v) : "");
const instant = (v) => { const d = new Date(String(v || "")); return v && !Number.isNaN(d.getTime()) ? d.toISOString() : null; };

/* Only the fields the contract names, each checked again here: the intranet is trusted to choose the
 * events, not to send markup or a link this site would not show. */
export function cleanEvent(e) {
  const href = safeHref(String((e && e.signupUrl) || ""));
  const out = {
    id: str(e && e.id, 80), name: str(e && e.name, 160), date: day(e && e.date), endDate: day(e && e.endDate) || day(e && e.date),
    start: time(e && e.start), end: time(e && e.end), startUtc: instant(e && e.startUtc), endUtc: instant(e && e.endUtc),
    location: str(e && e.location, 200), whoFor: str(e && e.whoFor, 160), description: str(e && e.description, 600),
    signupUrl: href && /^https:\/\//.test(href) ? href : "", full: !!(e && e.full),
  };
  return out.id && out.name && out.date ? out : null;
}

export async function syncTraining(db) {
  await markAttempt(db, "intranet.training");
  try {
    // The newest snapshot is what the homepage shows; a fictional one (testing mode) is always replaced.
    const newest = (await db.query(`SELECT source_version, fictional FROM training_event_snapshots ORDER BY id DESC LIMIT 1`)).rows[0];
    const cur = newest && !newest.fictional ? newest : null;
    const out = await trainingEvents(db, cur ? cur.source_version : null);
    if (out.unchanged && cur) {
      await markSuccess(db, "intranet.training", { details: { unchanged: true } });
      return { unchanged: true };
    }
    const events = (Array.isArray(out.events) ? out.events : []).map(cleanEvent).filter(Boolean).slice(0, 40);
    await db.query(`INSERT INTO training_event_snapshots (source_version, events) VALUES ($1, $2)`, [String(out.version || ""), JSON.stringify(events)]);
    await db.query(`DELETE FROM training_event_snapshots WHERE id NOT IN (SELECT id FROM training_event_snapshots ORDER BY id DESC LIMIT 5)`);
    await markSuccess(db, "intranet.training", { details: { count: events.length } });
    return { count: events.length };
  } catch (e) {
    await markFailure(db, "intranet.training", e);
    throw e;
  }
}

/* What the homepage shows: the newest export's sessions that have not ended. */
export async function upcomingTraining(db, now = new Date()) {
  const snap = (await db.query(`SELECT events, fetched_at, fictional FROM training_event_snapshots ORDER BY id DESC LIMIT 1`)).rows[0];
  if (!snap) return { events: [], fetchedAt: null };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const nowTime = new Intl.DateTimeFormat("en-GB", { timeZone: PROGRAM_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  // Without an end instant, the end date and time in the program's zone decide: a session whose end
  // time today has passed is over, though its date is still today's (the date alone kept it listed
  // for the whole of its last day).
  const ended = (e) => {
    if (e.endUtc) return new Date(e.endUtc) <= now;
    const endDay = e.endDate || e.date;
    if (endDay !== today) return endDay < today;
    return !!e.end && e.end <= nowTime;
  };
  const events = (snap.events || []).filter((e) => !ended(e));
  return { events, fetchedAt: snap.fetched_at, fictional: snap.fictional };
}

/* Testing mode: the fictional sessions from ops/fixtures.mjs, so the panel can be seen without the
 * intranet. Marked fictional; the next real export replaces them. */
export async function seedFictionalTraining(db, now = new Date()) {
  const { fixtureTrainingEvents } = await import("../../../ops/fixtures.mjs");
  const events = fixtureTrainingEvents(now).map(cleanEvent).filter(Boolean);
  await db.query(`INSERT INTO training_event_snapshots (source_version, events, fictional) VALUES ('fictional', $1, TRUE)`, [JSON.stringify(events)]);
  return events.length;
}
