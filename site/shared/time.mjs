/* Time rules, shared by the server, the portal and the email renderer.
 *
 * Deadlines are ELAPSED hours from an instant (timestamps are UTC instants), so a deadline that
 * crosses a daylight-saving change is still exactly N hours later. Only the DISPLAY is local:
 * every date a person reads is formatted in the program time zone with the zone named.
 *
 * The program zone is the campus's own, from its campus config (multi-campus Phase 1, W3):
 * America/Chicago at UW–Madison, as it was when the zone stood here as a literal.
 */

import { CAMPUS } from "./campus.generated.mjs";

export const PROGRAM_TZ = CAMPUS.timeZone;

/* Hour of day 0–23 in the given zone. */
export function localHour(instant, tz = PROGRAM_TZ) {
  const d = instant instanceof Date ? instant : new Date(instant);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).formatToParts(d);
  const h = parts.find((p) => p.type === "hour");
  return Number(h ? h.value : 0) % 24;
}

/* Which response window applies to an offer dispatched at `instant`.
 * Finals mode takes precedence; otherwise overnight is [start, end) local hours. */
export function selectWindow(policy, instant, mode = "standard") {
  if (mode === "finals") return { kind: "finals", hours: policy.finals_hours };
  const h = localHour(instant, policy.time_zone || PROGRAM_TZ);
  const s = Number(policy.overnight_start), e = Number(policy.overnight_end);
  const overnight = s <= e ? h >= s && h < e : h >= s || h < e;
  return overnight ? { kind: "overnight", hours: policy.overnight_hours } : { kind: "standard", hours: policy.standard_hours };
}

export function addHours(instant, hours) {
  const t = (instant instanceof Date ? instant : new Date(instant)).getTime();
  return new Date(t + Number(hours) * 3600 * 1000);
}

/* How far past a moment `since` the instant `now` is, in the whole units the queue's Late
 * badge speaks in: whole days once a full day has passed, whole hours before that, and
 * "under" inside the first hour. Floored, never rounded up — the badge never claims more
 * lateness than there is. Null when `since` is not in the past at all. */
export function lateBy(since, now = new Date()) {
  const t = (since instanceof Date ? since : new Date(since)).getTime();
  const n = (now instanceof Date ? now : new Date(now)).getTime();
  if (!Number.isFinite(t) || !Number.isFinite(n) || n <= t) return null;
  const hours = Math.floor((n - t) / 3600000);
  if (hours < 1) return { amount: 0, unit: "under" };
  if (hours < 24) return { amount: hours, unit: "hour" };
  return { amount: Math.floor(hours / 24), unit: "day" };
}

/* A "YYYY-MM-DD" day moved by whole calendar days (pure date arithmetic; no zone is involved). */
function shiftDay(ymd, days) {
  const [y, mo, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d) + days * 86400000);
  const p2 = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`;
}

/* Whether an instant falls inside the policy's overnight window [start, end) local hours — the
 * same window selectWindow uses. A window whose start is after its end wraps past midnight. */
function inOvernightWindow(instant, s, e, tz) {
  const h = localHour(instant, tz);
  return s <= e ? h >= s && h < e : h >= s || h < e;
}

/* The end of the overnight window an instant falls inside, as a wall-clock time: on the instant's
 * own local day, except that a wrapping window's late part (the instant after the start hour) ends
 * the next day, and an end of 24 is the next midnight. Null when the wall-clock time cannot be
 * resolved. The caller checks the instant is inside the window first. */
function overnightWindowEnd(instant, s, e, tz) {
  let endDay = localDay(instant, tz);
  if (e === 24 || (s > e && localHour(instant, tz) >= s)) endDay = shiftDay(endDay, 1);
  return zonedInstant(endDay, e === 24 ? "00:00" : `${String(e).padStart(2, "0")}:00`, tz);
}

/* When an offer's decision deadline falls. The plain deadline is the policy's decision window
 * (12 hours under the current policy) of elapsed time from the moment the offer was sent; when
 * that instant lands inside the policy's overnight window, the deadline moves to the window's
 * end (8:00 AM under the current policy) — the decision window gets the same overnight treatment
 * the response window has always had, so an offer sent in the afternoon or evening no longer
 * expires in the small hours (gap G7, ruled by Nicholas 2 December 2026). The move only ever
 * extends the window, never shortens it, and a policy that cannot be read leaves the plain
 * deadline standing. */
export function decisionDueAt(sentAt, hours, policy) {
  const due = addHours(sentAt, hours);
  if (!policy) return due;
  const tz = policy.time_zone || PROGRAM_TZ;
  const s = Number(policy.overnight_start), e = Number(policy.overnight_end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return due;
  if (!inOvernightWindow(due, s, e, tz)) return due;
  const end = overnightWindowEnd(due, s, e, tz);
  return end && end > due ? end : due;
}

/* When a decision reminder goes out. The plain time is the deadline minus the reminder offset; when
 * that lands inside the policy's overnight window (the same window selectWindow uses), the reminder
 * moves out of the small hours: to the window's end (8:00 AM under the current policy) when that is
 * still before the deadline, otherwise to 20:00 on the evening before the deadline's local day.
 * When the evening time would be no later than the moment the offer was sent (a very short
 * decision window), the plain time stands: a reminder in the small hours is better than none. */
export function decisionReminderAt(sendAt, due, start, policy) {
  const raw = sendAt instanceof Date ? new Date(sendAt.getTime()) : new Date(sendAt);
  if (!policy) return raw;
  const tz = policy.time_zone || PROGRAM_TZ;
  const s = Number(policy.overnight_start), e = Number(policy.overnight_end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return raw;
  if (!inOvernightWindow(raw, s, e, tz)) return raw;
  const end = overnightWindowEnd(raw, s, e, tz);
  if (end && end < new Date(due)) return end;
  const evening = zonedInstant(shiftDay(localDay(due, tz), -1), "20:00", tz);
  if (evening && evening > new Date(start)) return evening;
  return raw;
}

/* "Thursday, October 8, 2026 at 9:15 PM CDT" — the zone abbreviation is always shown. */
export function formatLocal(instant, tz = PROGRAM_TZ, opts = {}) {
  if (!instant) return "";
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return "";
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, weekday: opts.short ? "short" : "long", month: opts.short ? "short" : "long",
    day: "numeric", year: "numeric",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(d);
  return `${date} at ${time}`;
}

export function formatLocalShort(instant, tz = PROGRAM_TZ) {
  return formatLocal(instant, tz, { short: true });
}

/* "Fri, Nov 27 · 9:12 PM" — the at-a-glance form for the coordinator's assignments table: no year
 * and no zone label, and the weekday gives way to the day's name when the day is today or tomorrow
 * on the program's clock: "today, Nov 25 · 9:12 PM", "tomorrow, Nov 26 · 9:12 AM". */
export function formatLocalDay(instant, tz = PROGRAM_TZ, now = new Date()) {
  if (!instant) return "";
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return "";
  const date = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
  const day = localDay(d, tz), today = localDay(now, tz);
  const head = day === today ? "today" : day === shiftDay(today, 1) ? "tomorrow"
    : new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  return `${head}, ${date} · ${time}`;
}

/* "Fri, Nov 27 · 9:12 PM" — the Treatment B at-a-glance form (Nicholas, 25 November 2026): no year
 * and no zone label. When the day is today, tomorrow or yesterday on the program's clock, the
 * day's name leads and the date follows it: "today, Nov 25 · 9:12 PM", "tomorrow, Nov 26 · 9:12 AM",
 * "yesterday, Nov 24 · 9:12 PM" — the relative day keeps the date (his ruling, 25 November 2026),
 * the same shape as the Assignments table's formatLocalDay. For lists and cells a person scans,
 * where the exact full date stays one press away (the email viewer, the record views that keep
 * formatLocal). */
export function formatLocalBrief(instant, tz = PROGRAM_TZ, now = new Date()) {
  if (!instant) return "";
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return "";
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
  const day = localDay(d, tz), today = localDay(now, tz);
  const date = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d);
  if (day === today) return `today, ${date} · ${time}`;
  if (day === shiftDay(today, 1)) return `tomorrow, ${date} · ${time}`;
  if (day === shiftDay(today, -1)) return `yesterday, ${date} · ${time}`;
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  return `${weekday}, ${date} · ${time}`;
}

/* Program-year label for an instant, at the campus's academic-year boundary (the campus config's
 * academicYearStart month; July at UW–Madison) in the program zone: 2026-07-01 → "2026-27". */
export function programYearLabel(instant, tz = PROGRAM_TZ) {
  const d = instant instanceof Date ? instant : new Date(instant);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric" }).formatToParts(d);
  const y = Number(parts.find((p) => p.type === "year").value);
  const m = Number(parts.find((p) => p.type === "month").value);
  const startMonth = Number(CAMPUS.academicYearStart.slice(0, 2)) || 7;
  const start = m >= startMonth ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/* The calendar day an instant falls on in the program zone, "YYYY-MM-DD" (a day away, a reminder's day). */
export function localDay(instant, tz = PROGRAM_TZ) {
  const d = instant instanceof Date ? instant : new Date(instant);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/* A calendar day as people read it: "2026-12-01" → "Tue, Dec 1, 2026". It names a day, not an instant, so no zone. */
export function formatDay(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return "";
  const d = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(d);
}

export function hoursBetween(a, b) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
}

/* The instant a wall-clock date and time in a zone means: "2026-10-14", "18:00" in the program
 * zone → 2026-10-14T23:00:00Z. Daylight saving is the zone's own. Null if either part is malformed. */
export function zonedInstant(ymd, hm, tz = PROGRAM_TZ) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || "")) || !/^\d{2}:\d{2}$/.test(String(hm || ""))) return null;
  const [y, mo, d] = ymd.split("-").map(Number);
  const [hh, mm] = hm.split(":").map(Number);
  const wall = Date.UTC(y, mo - 1, d, hh, mm);
  if (Number.isNaN(wall)) return null;
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  // Read the guess back in the zone and correct by the difference; twice, so a guess on the far
  // side of a daylight-saving change settles.
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).filter((x) => x.type !== "literal").map((x) => [x.type, Number(x.value)]));
    t += wall - Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute);
  }
  return new Date(t);
}
