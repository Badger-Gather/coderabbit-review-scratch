/* evtime.mjs — one rule for what a time is, and one way to turn a wall-clock time into an
 * instant. Both used to live inside netlify/actions/events.mjs, and both had a second copy
 * somewhere else that had already drifted.
 *
 * WHY THIS FILE EXISTS, in two defects it closes:
 *
 *   1. THE TIME FORMAT WAS WRITTEN THREE TIMES AND MEANT TWO THINGS. `cleanEvent` accepted
 *      only /^\d{2}:\d{2}$/, `evInstant` tested the same thing again, and the client's
 *      validateEvent accepted /^\d{1,2}:\d{2}$/. So `9:00` — which the client accepts, and
 *      which a spreadsheet writes by default — was stored as "" by the server and rendered as
 *      midnight: a nine-hour error nothing complained about. `adminSaveEvent` never checked a
 *      time at all. One definition here, called from every path, is the only version of this
 *      fix that stays fixed.
 *
 *   2. THE DAYLIGHT-SAVING RULE TOOK A DATE AND NO HOUR. The old evInstant computed the
 *      Central offset from the DATE — CDT from the second Sunday in March to the first Sunday
 *      in November — but the real switch happens at 02:00 local, not at midnight. Measured
 *      against Intl ground truth: 12 wrong instants out of 9,882 across 2026–2028, every one
 *      of them between 00:00 and 02:00 on a transition day, each an hour out. Invisible on the
 *      page (the card formats the authored strings) and visible in the calendar file somebody
 *      downloads. It also blocks recurrence: a rule that expands occurrences across a DST
 *      change would put half a year of them an hour out.
 *
 * The zone database is asked rather than re-implemented. `Intl` with a named zone is correct
 * by definition, it is already on the runtime (full ICU, checked), and when Congress next
 * moves the DST dates this needs no code change and no deploy.
 *
 * TIMEZONE-INDEPENDENT ON PURPOSE. Netlify runs UTC; a developer's machine does not. Nothing
 * here reads the host clock's zone: no `new Date(y, m, d, …)`, no `getHours()`, no bare
 * `new Date(string)` without an offset. The old function had that property and the replacement
 * keeps it — ops/_probe_evtime.mjs proves the output is byte-identical under three TZ values.
 */

import { INSTANCE } from "./instance.generated.mjs";

/* The zone is the instance's own fact, from the organisation config (generated into
 * instance.generated.mjs): the day boundaries turn over at midnight in the
 * organisation's zone, never on the host's clock. Multi-organisation Phase 1. */
export const TZ = INSTANCE.year.timezone;

/* A time is one or two digits, a colon, then exactly two. `9:5` is not a time — the client
   refuses it too, and a server that accepted it would be a second, looser editor. */
/* ===== EVENTS REBUILD — spreadsheet times, 19 August 2026 ===== */
/* SECONDS ARE ACCEPTED AND DROPPED, added 19 Aug 2026. A spreadsheet writes a
   time cell as HH:MM:SS and this refused every one of them, which on the import
   path is the commonest shape there is. Seconds are not stored on an event, so
   normaliseTime below keeps hours and minutes and lets the rest go. `9:5`,
   `25:00` and `half four` are refused exactly as before. */
const TIME_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

/* Shape AND range. `25:00` matches the shape, and the arithmetic below would happily roll it
   into the next day instead of refusing it — which is how a typo becomes a real event on the
   wrong date. */
export function isTime(value) {
  const m = TIME_RE.exec(String(value == null ? "" : value).trim());
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

/* Zero-padded on the way in, so the stored value has one shape whatever was typed or
   uploaded: 9:00 and 09:00 are the same time and become the same string. Not a time at all
   becomes "", which is what an event with no time has always been. */
export function normaliseTime(value) {
  const s = String(value == null ? "" : value).trim();
  if (!isTime(s)) return "";
  const m = TIME_RE.exec(s);
  return `${String(Number(m[1])).padStart(2, "0")}:${m[2]}`;
}

/* The named error. A blank is not a problem — an event may have no time — but a value that
   was meant to be a time and is not gets said out loud rather than dropped. */
export function timeProblem(value, label) {
  const s = String(value == null ? "" : value).trim();
  if (s === "" || isTime(s)) return "";
  return `"${s}" is not a ${label}. Write a time as 9:00 or 17:30.`;
}

const EV_DTF = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hour12: false,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/* How far Central is from UTC at a given instant, asked of the zone database. */
function tzOffsetMs(utcMs) {
  const p = {};
  for (const part of EV_DTF.formatToParts(new Date(utcMs))) p[part.type] = part.value;
  let hour = Number(p.hour);
  if (hour === 24) hour = 0;                       // some ICU builds render midnight as 24
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day),
                  hour, Number(p.minute), Number(p.second)) - utcMs;
}

/* The site runs on one campus in one time zone, and an event is written in local wall-clock
   time. Resolving it here rather than in the browser means everybody sees the same instant. */
export function evInstant(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return "";
  const t = isTime(time) ? normaliseTime(time) : "00:00";
  const [y, m, d] = String(date).split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  const naive = Date.UTC(y, m - 1, d, h, mi, 0);
  /* The offset depends on the instant and the instant depends on the offset. One pass is
     wrong for exactly the boundary hours the old rule got wrong; two passes converge. */
  let ts = naive - tzOffsetMs(naive);
  ts = naive - tzOffsetMs(ts);
  return Number.isNaN(ts) ? "" : new Date(ts).toISOString();
}

/* A WALL TIME THE CLOCK SKIPS HAS NO INSTANT. On the spring-forward night Central goes from 01:59
   to 03:00, so 02:30 that day never happens, and evInstant above lands it an hour early (07:30Z,
   which reads back as 01:30). The test is the round trip: the instant, moved back into Central,
   must be the wall time that was asked for. A repeated hour (the fall-back night) round-trips,
   and evInstant resolves it to the EARLIER occurrence, the one still on daylight time.
   A blank or malformed time is not a skipped one: it answers false here and is evInstant's or
   timeProblem's to handle. Twin: mockWallSkipped in repo/assets/js/app.js. */
export function wallTimeSkipped(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) || !isTime(time)) return false;
  const [y, m, d] = String(date).split("-").map(Number);
  const [h, mi] = normaliseTime(time).split(":").map(Number);
  const naive = Date.UTC(y, m - 1, d, h, mi, 0);
  const ts = Date.parse(evInstant(date, time));
  return !Number.isNaN(ts) && ts + tzOffsetMs(ts) !== naive;
}

/* evInstant for anything that leaves this site: no instant at all for a skipped wall time, rather
   than an invented one. A reader then shows the authored strings and offers no calendar entry. */
export function wallInstant(date, time) {
  return wallTimeSkipped(date, time) ? "" : evInstant(date, time);
}
