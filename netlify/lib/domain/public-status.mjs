/* THE PUBLIC STATUS PAGE (site/status/, GET /api/status) — the owner, 16 October 2026: "I also want a more styled API
 * health check that people can access, look at what the indstury standard is https://status.claude.com I won't need to
 * record incidents just the current status of things. This will be for a public and student supporter audience, so
 * keep it broad".
 *
 * Five broad parts, each worked out now from what SPILL already watches (alerts.mjs, health.mjs), nothing kept:
 *   website    the site and SPILL's server: answering ("maintenance" while SPILL_MAINTENANCE is on, for every part)
 *   spill      sending a SPILL: "paused" while the program has the form closed or on a break; "degraded" while the
 *              form is refusing SPILLs for a reason on our side (intake.failing)
 *   responses  reading responses through a private link
 *   email      emails and reminders: "paused" while sending isn't live; "degraded" (delayed) while emails wait past
 *              their time, the Mail Transport is silent or the scheduler is (mail.stalled, mail.transport,
 *              scheduler.silent)
 *   portal     the Student Supporter portal and sign-in: "degraded" while the intranet's account sync keeps failing,
 *              the database lacks a migration (database.behind), or Connect sign-ins are being refused with none
 *              succeeding — the sign-in path itself (intranet.sso health plus the sign-in log), watched since the
 *              outage of 1 December 2026, when this page showed green while every sign-in was refused
 * A database that can't be reached is an outage of every part but the website.
 *
 * What leaves: each part's state, the overall state and when it was checked. No counts, no error text, no alert
 * names, no settings beyond what the homepage already shows (whether it takes SPILLs). */

import { config } from "../config.mjs";
import { getSetting } from "../settings.mjs";
import { statusOf } from "../health.mjs";
import { testingOn } from "../testing-flag.mjs";
import { sendingMode } from "../mail/queue.mjs";
import { alertsNow } from "./alerts.mjs";

export const PARTS = ["website", "spill", "responses", "email", "portal"];
export const STATES = ["operational", "paused", "maintenance", "degraded", "outage"];
// How bad each is for the overall line. Paused is the program's choice, so it doesn't count against it.
const RANK = { operational: 0, paused: 0, maintenance: 1, degraded: 2, outage: 3 };
// The account sync runs every half hour from 09:00 to 21:00 Madison; failing for this long counts.
export const SYNC_MINUTES = 30;
// The window the sign-in watch looks over: refusals inside it, with no success, while the SSO
// checker is failing mean sign-in is down now, not at some point in the past.
export const SSO_WINDOW_MINUTES = 30;

export function overallOf(states) {
  return Object.values(states).reduce((worst, s) => (RANK[s] > RANK[worst] ? s : worst), "operational");
}

const answer = (states, now) => ({ overall: overallOf(states), parts: PARTS.map((id) => ({ id, state: states[id] })), checkedAt: now.toISOString() });

export function maintenanceStatus(now = new Date()) {
  return answer(Object.fromEntries(PARTS.map((p) => [p, "maintenance"])), now);
}

export async function publicStatus(db, now = new Date()) {
  const s = Object.fromEntries(PARTS.map((p) => [p, "operational"]));
  let kinds, testing, mode, intakeOpen, sync, sso, signins;
  try {
    kinds = new Set((await alertsNow(db, now)).map((a) => a.kind));
    testing = await testingOn(db);
    mode = (await sendingMode(db)).effective;
    sso = await statusOf(db, "intranet.sso");
    signins = (await db.query(
      `SELECT COUNT(*) FILTER (WHERE outcome = 'ok') AS ok, COUNT(*) FILTER (WHERE outcome = 'refused') AS refused
         FROM signin_log
        WHERE method IN ('connect', 'backup', 'admin-connect') AND at > $1`,
      [new Date(now.getTime() - SSO_WINDOW_MINUTES * 60000)])).rows[0];
    // While testing is on, the form carries the break notice and takes no SPILLs (actions/public.mjs),
    // so the status page says paused, not open.
    intakeOpen = !testing && config().intakeEnabledEnv && (await getSetting(db, "intake.enabled", false)) === true
      && (await getSetting(db, "intake.break", false)) !== true;
    sync = await statusOf(db, "intranet.accounts");
  } catch {
    for (const p of PARTS) if (p !== "website") s[p] = "outage";
    return answer(s, now);
  }
  if (!intakeOpen) s.spill = "paused";
  if (kinds.has("intake.failing")) s.spill = "degraded";
  if (!testing && mode !== "live") s.email = "paused";
  if (["mail.stalled", "mail.transport", "scheduler.silent"].some((k) => kinds.has(k))) s.email = "degraded";
  const failingSince = sync && sync.last_error_at && (!sync.last_success_at || new Date(sync.last_error_at) > new Date(sync.last_success_at));
  const lastGood = sync && sync.last_success_at ? new Date(sync.last_success_at).getTime() : 0;
  if (failingSince && now.getTime() - lastGood >= SYNC_MINUTES * 60000) s.portal = "degraded";
  // The sign-in path itself: the SSO checker (health.mjs, marked by the callback on every round
  // trip) is in a failing state and the sign-in log shows refusals with not one success in the
  // window. Either half alone can be a blip — a stale health row, one person's expired attempt —
  // so both are required before the page says sign-in is partly working.
  const ssoFailing = sso && sso.last_error_at && (!sso.last_success_at || new Date(sso.last_error_at) > new Date(sso.last_success_at));
  if (ssoFailing && signins && Number(signins.refused) > 0 && Number(signins.ok) === 0) s.portal = "degraded";
  if (kinds.has("database.behind")) s.portal = "degraded";
  return answer(s, now);
}
