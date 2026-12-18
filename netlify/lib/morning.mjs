/* THE MORNING EMAILS' HOUR — one setting for every once-a-day email (the owner, 11 October 2026: automatic emails should
 * go "almost immediately, or be able to change when they get sent out"): what someone is working on (claim-reminders.mjs),
 * held mail (held-mail.mjs) and Membership's new applications (applicants.mjs › dailyDigest). Each goes at the first
 * worker run on or after `mail.morning_hour` in the program zone, once a day. */

import { getSetting } from "./settings.mjs";
import { PROGRAM_TZ } from "../../site/shared/time.mjs";

export const MORNING_HOUR = 9;

/* The day and hour in the program zone (the campus's own zone, from its campus config —
 * multi-campus Phase 1, W3; America/Chicago at UW–Madison, where this was named for Madison). */
export function programTime(now = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(now).reduce((o, x) => ({ ...o, [x.type]: x.value }), {});
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/* { day, hour, at, due }: due once the program zone's hour reaches the setting. */
export async function morning(db, now = new Date()) {
  const at = Number(await getSetting(db, "mail.morning_hour", MORNING_HOUR));
  const m = programTime(now);
  return { ...m, at, due: m.hour >= at };
}
