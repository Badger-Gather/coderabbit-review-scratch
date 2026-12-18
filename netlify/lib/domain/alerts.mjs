/* ALERTS — the owner, 11 October 2026: "I also need a better way to alert a super admin or a coordinator if the mail
 * isn't going out or SPILLs are being submitted but not appearing in the inbox."
 *
 * What SPILL watches, each worked out from the database when it is asked, so there is nothing to keep in step:
 *   mail.stalled      emails due more than STALL_MINUTES ago that the Mail Transport hasn't taken, while sending is on
 *                     and the send pace's batch window has stood open for STALL_MINUTES - mail the pace itself is
 *                     holding is waiting as intended, not stalled (in Test mode, only test emails go, so only they count)
 *   mail.paused       Sending paused (the setting, or SPILL_SENDING_ENABLED off) while emails have waited PAUSED_HOURS
 *   mail.transport    mail has sat due and unsent for SILENT_MINUTES while sending is on, and the Mail Transport hasn't
 *                     checked in successfully since the oldest of it became due: the wake or the transport is broken
 *                     (the transport runs on demand since 13 December 2026, so its silence alone is not a fault).
 *                     It also reads the SPILL mailbox, so replies stop arriving too
 *   intake.failing    the SPILL form refused SPILLs for a reason on our side in the last hour (intake_failures: missing
 *                     configuration, the CAPTCHA service, a server error), or turned people away at the flood limit
 *                     (rate limit intake.global). Missing configuration counts at once; the rest from INTAKE_FAILS
 *   intake.quiet      the form is open and no SPILL has arrived for alerts.quiet_days days (0: never): it may be broken
 *                     in browsers, where the server can't see it
 *   screening.aging   a SPILL has waited in awaiting_screening for alerts.screening_days days (0: never): nobody has
 *                     screened it yet, and nothing else will move it
 *   flagged.aging     a SPILL flagged for leadership review has waited in flagged for alerts.flagged_days days
 *                     (0: never): only a leadership disposition can move it, so it waits until someone looks
 *   cleared.aging     a screened SPILL (cleared, or its package approved) has waited since screening for
 *                     alerts.cleared_days days (0: never): it may never have been matched, or its responses may
 *                     never have been reviewed — the wait between screening and sending had no timer before
 *   delivery.aging    a SPILL has sat in delivery_problem for alerts.delivery_days days (0: never): its final
 *                     send failed or bounced, and it waits until someone retries, abandons or closes it. The
 *                     wait is timed from when it last entered the state (its final_send_failed or final_bounced
 *                     event; the case's updated_at where no event stands, as on a legacy record)
 *   question.aging    a Student Supporter's question on a SPILL still with supporters has waited unanswered for
 *                     alerts.question_days days (0: never): the supporter is mid-response and waiting on a
 *                     coordinator's answer
 *   scheduler.silent  SPILL_SCHEDULER_ENABLED is on but the scheduler hasn't finished a run for longer than the
 *                     send pace in force plus SILENCE_GRACE_MINUTES: the due gate lets a finished run sleep one
 *                     pace, so a gap the gate explains is not silence. Reminders, notices and these alert emails
 *                     wait too
 *   database.behind   the database lacks a table or column a migration makes (lib/schema-check.mjs): a deploy published
 *                     without carrying it, and whatever uses it fails. Even in testing mode
 *   rights.notice     a rights request's customised notice has waited 48 hours for a person's words
 *                     (rights-jobs.mjs): the notice is the only thing standing between the person and
 *                     their answer, and nothing sends it but a handler
 *   rights.deadline   a rights job is unfinished past the seven-day standard the design sets from
 *                     filing: held, waiting on a notice, or failed — the requester is owed an answer
 * Testing mode catches every email in the test mailbox and takes test SPILLs, so none of these apply while it is on.
 *
 * Who hears: everyone who can see Operations › Health (ops.health: the Technical Coordinator, each SPILL Admin, the
 * master admin) and, for everything but the scheduler, the Response Coordinators (case.queue), whose SPILLs and
 * replies depend on it. Where:
 *   - a red line at the top of every portal page while it lasts (me and notify.summary carry alertsFor, so it appears
 *     within a minute of starting);
 *   - an email when it starts and once a day while it lasts, for the SPILL form's alerts and the two alerts about
 *     SPILLs waiting on a person (EMAILED; alertEmails, on the scheduler's runs). An email goes through the mail
 *     queue like every other, so one about mail that isn't going out, or about the scheduler that queues it, could
 *     never arrive: those have the portal line, and
 *   - GET /api/health/alerts, which answers 503 while any alert lasts, for an uptime monitor outside SPILL that can
 *     email or text someone when SPILL itself can't (docs/OPERATING-GUIDE.md › Alerts).
 * An email that waited stands down if its problem has cleared by the time it would go.
 *
 * Nothing here holds or shows a name, an address, a network address or what anyone wrote. */

import { config } from "../config.mjs";
import { getSetting } from "../settings.mjs";
import { statusOf } from "../health.mjs";
import { LIMITS } from "../ratelimit.mjs";
import { testingOn, siteOrigin } from "../testing-flag.mjs";
import { migrationsBehind } from "../schema-check.mjs";
import { enqueue, hooks, sendingMode } from "../mail/queue.mjs";
import { cadenceMinutes, lastReleaseAt } from "../mail/cadence.mjs";
import { healthName } from "../mail/transports.mjs";
import { loadPrincipal } from "../people.mjs";
import { capsByRoleNow } from "../permissions.mjs";
import { holdsRoleSql, holdsLabelSql, ADMIN_LABEL } from "../roles.mjs";
import { head, effectiveSite } from "../content.mjs";
import { fill } from "../../../site/shared/markup.mjs";
import { formatLocalShort, PROGRAM_TZ } from "../../../site/shared/time.mjs";

export const STALL_MINUTES = 30;
export const PAUSED_HOURS = 2;
export const SILENT_MINUTES = 30;
/* The grace past one send pace before the scheduler reads as silent (scheduler.silent, below): the
 * worker's five-minute tick may land just after the due moment, and the run itself takes time to
 * finish before its success is recorded. */
export const SILENCE_GRACE_MINUTES = 15;
export const INTAKE_FAILS = 3;
// Where the Mail Transport's check-ins are recorded (actions/service.mjs › mail.claim, every run, sending or not).
export const TRANSPORT = `${healthName([])}.claim`;

const OPS = ["ops.health"];
const SPILLS = ["ops.health", "case.queue"];
export const AUDIENCE = {
  "mail.stalled": SPILLS, "mail.paused": SPILLS, "mail.transport": SPILLS,
  "intake.failing": SPILLS, "intake.quiet": SPILLS, "screening.aging": SPILLS, "flagged.aging": SPILLS,
  "cleared.aging": SPILLS, "delivery.aging": SPILLS, "question.aging": SPILLS,
  "scheduler.silent": OPS, "database.behind": OPS,
  // Rights-request guards (rights-jobs.mjs): a customised notice unwritten 48 hours
  // after its job asked for one, and a job past the seven-day standard. Admin hears
  // both (the design's 48-hour and breach alerts); the handlers' own prompts are the
  // Today item and the rights screen's pop-up.
  "rights.notice": OPS, "rights.deadline": OPS,
};
export const KINDS = Object.keys(AUDIENCE);
// The alerts an email can still reach someone about: the mail queue and the scheduler are working.
export const EMAILED = ["intake.failing", "intake.quiet", "screening.aging", "flagged.aging", "cleared.aging", "delivery.aging", "question.aging"];

const minutesSince = (t, now) => Math.floor((now.getTime() - new Date(t).getTime()) / 60000);

/* The SPILL form refused a SPILL: recorded when the reason is ours (config, captcha, server), never the SPILLer's. */
export async function noteIntakeFailure(db, reason) {
  await db.query(`INSERT INTO intake_failures (reason) VALUES ($1)`, [reason]);
}

/* Every alert in force now: [{ kind, vars, since }]. */
export async function alertsNow(db, now = new Date()) {
  if (config().maintenance) return [];
  const behind = await migrationsBehind(db, now.getTime());
  const schema = behind.length ? [{ kind: "database.behind", vars: { n: behind.length, names: behind.map((b) => b.migration).join(", ") }, since: null }] : [];
  if (await testingOn(db)) return schema;
  const out = [...schema];
  const mode = (await sendingMode(db)).effective;

  if (mode === "live" || mode === "test") {
    /* The send pace (mail/cadence.mjs) holds due mail behind its batch window on purpose, so an
     * email counts as stalled only once the window has stood open for STALL_MINUTES with the
     * email already due and still untaken. With no release on record the window has stood open
     * from the start. */
    const released = await lastReleaseAt(db);
    const openSince = released ? released.getTime() + (await cadenceMinutes(db)) * 60000 : null;
    const windowOpen = openSince === null || minutesSince(new Date(openSince), now) >= STALL_MINUTES;
    const stalled = windowOpen ? (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(not_before) AS since FROM outbound_messages
        WHERE status = 'queued' AND not_before < $1::timestamptz - make_interval(mins => $2) AND ($3 OR is_test)`,
      [now, STALL_MINUTES, mode === "live"])).rows[0] : { n: 0, since: null };
    if (stalled.n) out.push({ kind: "mail.stalled", vars: { n: stalled.n, minutes: STALL_MINUTES }, since: stalled.since });
    // Only where the Apps Script transport is the one that sends (a laptop's sink has no check-ins).
    if (config().mailTransport === "apps_script") {
      /* On demand (13 December 2026): the transport has no timer — it runs only when the site
       * wakes it (mail/wake.mjs) — so a quiet transport is normal while no mail waits. This
       * alert now means the wake path or the transport itself is broken: mail has sat due and
       * unsent for SILENT_MINUTES and the transport has not checked in successfully since the
       * oldest of it became due. (mail.stalled above covers mail that waits while the
       * transport does run.) */
      const st = await statusOf(db, TRANSPORT);
      const last = st && st.last_success_at;
      const waiting = (await db.query(
        `SELECT MIN(not_before) AS since FROM outbound_messages
          WHERE status = 'queued' AND not_before < $1::timestamptz - make_interval(mins => $2) AND ($3 OR is_test)`,
        [now, SILENT_MINUTES, mode === "live"])).rows[0];
      if (waiting.since && (!last || new Date(last).getTime() <= new Date(waiting.since).getTime())) {
        out.push({ kind: "mail.transport", vars: {}, since: last || null });
      }
    }
  } else if (mode === "paused") {
    const waiting = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(not_before) AS since FROM outbound_messages
        WHERE status = 'queued' AND not_before < $1::timestamptz - make_interval(hours => $2)`, [now, PAUSED_HOURS])).rows[0];
    if (waiting.n) out.push({ kind: "mail.paused", vars: { n: waiting.n, hours: PAUSED_HOURS }, since: waiting.since });
  }

  const fails = (await db.query(
    `SELECT reason, COUNT(*)::int AS n, MIN(at) AS since FROM intake_failures WHERE at > $1::timestamptz - INTERVAL '1 hour' GROUP BY reason`, [now])).rows;
  const busy = (await db.query(
    `SELECT COALESCE(SUM(GREATEST(count - $2, 0)), 0)::int AS n, MIN(window_start) AS since FROM rate_buckets
      WHERE bucket = 'intake.global:all' AND window_start > $1::timestamptz - INTERVAL '1 hour' AND count > $2`, [now, LIMITS["intake.global"].max])).rows[0];
  const by = Object.fromEntries(fails.map((r) => [r.reason, r.n]));
  const total = fails.reduce((a, r) => a + r.n, 0) + busy.n;
  if (by.config || total >= INTAKE_FAILS) {
    // The commonest reason names the alert; config first, as it never mends itself.
    const reason = by.config ? "config" : [...fails.map((r) => [r.reason, r.n]), ["busy", busy.n]].sort((a, b) => b[1] - a[1])[0][0];
    const since = [...fails.map((r) => r.since), busy.n ? busy.since : null].filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] || null;
    out.push({ kind: "intake.failing", vars: { n: total, reason }, since });
  }

  const quietDays = Number(await getSetting(db, "alerts.quiet_days", 3)) || 0;
  const open = config().intakeEnabledEnv && (await getSetting(db, "intake.enabled", false)) === true && (await getSetting(db, "intake.break", false)) !== true;
  if (quietDays > 0 && open) {
    // From the latest of: the last real SPILL, and the form opening or coming back from a break.
    const last = (await db.query(
      `SELECT GREATEST((SELECT MAX(received_at) FROM cases WHERE NOT is_test),
                       (SELECT MAX(updated_at) FROM settings WHERE key IN ('intake.enabled', 'intake.break'))) AS at`)).rows[0].at;
    if (last && now.getTime() - new Date(last).getTime() >= quietDays * 86400000) {
      out.push({ kind: "intake.quiet", vars: { days: quietDays }, since: last });
    }
  }

  // The queues where a SPILL waits on a person. A test SPILL never counts: testing mode has already
  // returned above, and these are the live queues' waits. `since` is the oldest one's wait start.
  const screeningDays = Number(await getSetting(db, "alerts.screening_days", 1)) || 0;
  if (screeningDays > 0) {
    const waiting = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(received_at) AS since FROM cases
        WHERE status = 'awaiting_screening' AND NOT is_test AND received_at < $1::timestamptz - make_interval(days => $2)`,
      [now, screeningDays])).rows[0];
    if (waiting.n) out.push({ kind: "screening.aging", vars: { n: waiting.n, days: screeningDays }, since: waiting.since });
  }

  const flaggedDays = Number(await getSetting(db, "alerts.flagged_days", 2)) || 0;
  if (flaggedDays > 0) {
    const flagged = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(flagged_at) AS since FROM cases
        WHERE status = 'flagged' AND NOT is_test AND flagged_at < $1::timestamptz - make_interval(days => $2)`,
      [now, flaggedDays])).rows[0];
    if (flagged.n) out.push({ kind: "flagged.aging", vars: { n: flagged.n, days: flaggedDays }, since: flagged.since });
  }

  // The waits between screening and sending (gap N2, 2 December 2026). A cleared SPILL's per-assignment
  // deadlines and reminders cover the supporter steps, but nothing timed the case itself: one never matched,
  // or whose responses are never reviewed, waited in silence. The clock is the screening itself — a case
  // still unfinished this long after it was screened is stalled somewhere in that span, package_approved
  // included (approved, and nobody has pressed Send).
  const clearedDays = Number(await getSetting(db, "alerts.cleared_days", 2)) || 0;
  if (clearedDays > 0) {
    const stalled = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(screened_at) AS since FROM cases
        WHERE status IN ('cleared', 'package_approved') AND NOT is_test AND screened_at < $1::timestamptz - make_interval(days => $2)`,
      [now, clearedDays])).rows[0];
    if (stalled.n) out.push({ kind: "cleared.aging", vars: { n: stalled.n, days: clearedDays }, since: stalled.since });
  }

  // A failed delivery: the send failed after retries, or the sent email bounced. The case then waits on a
  // person — retry, abandon, or close — and nothing timed that wait either (mail.stalled covers mail still
  // queued, not a case parked here). The wait starts when the case last entered the state.
  const deliveryDays = Number(await getSetting(db, "alerts.delivery_days", 1)) || 0;
  if (deliveryDays > 0) {
    const parked = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(parked.since) AS since FROM (
         SELECT COALESCE((SELECT MAX(e.at) FROM case_events e
                           WHERE e.case_id = c.id AND e.event IN ('final_send_failed', 'final_bounced')), c.updated_at) AS since
           FROM cases c WHERE c.status = 'delivery_problem' AND NOT c.is_test
       ) parked
        WHERE parked.since < $1::timestamptz - make_interval(days => $2)`,
      [now, deliveryDays])).rows[0];
    if (parked.n) out.push({ kind: "delivery.aging", vars: { n: parked.n, days: deliveryDays }, since: parked.since });
  }

  // A supporter's unanswered question (domain/questions.mjs). Only questions someone can still answer are
  // timed: the SPILL is still with supporters (cleared or package_approved). A flagged SPILL's questions
  // wait on the leadership review the flagged.aging alert already times, and a finished SPILL's work is done.
  const questionDays = Number(await getSetting(db, "alerts.question_days", 1)) || 0;
  if (questionDays > 0) {
    const unanswered = (await db.query(
      `SELECT COUNT(*)::int AS n, MIN(q.asked_at) AS since FROM case_questions q
         JOIN cases c ON c.id = q.case_id
        WHERE q.status = 'open' AND NOT c.is_test AND c.status IN ('cleared', 'package_approved')
          AND q.asked_at < $1::timestamptz - make_interval(days => $2)`,
      [now, questionDays])).rows[0];
    if (unanswered.n) out.push({ kind: "question.aging", vars: { n: unanswered.n, days: questionDays }, since: unanswered.since });
  }

  // Rights-request jobs (rights-jobs.mjs): a customised notice that has waited 48 hours
  // for a person's words, and any job unfinished past its seven-day deadline. Fixed
  // thresholds, not settings — the standard is the design's, not a preference.
  const noticeWaiting = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(COALESCE((steps->'notice'->>'since')::timestamptz, updated_at)) AS since FROM rights_jobs
      WHERE state = 'notice_pending' AND NOT is_test
        AND COALESCE((steps->'notice'->>'since')::timestamptz, updated_at) < $1::timestamptz - INTERVAL '48 hours'`, [now])).rows[0];
  if (noticeWaiting.n) out.push({ kind: "rights.notice", vars: { n: noticeWaiting.n, hours: 48 }, since: noticeWaiting.since });
  const breached = (await db.query(
    `SELECT COUNT(*)::int AS n, MIN(deadline_at) AS since FROM rights_jobs
      WHERE state NOT IN ('complete', 'failed') AND NOT is_test AND deadline_at < $1::timestamptz`, [now])).rows[0];
  if (breached.n) out.push({ kind: "rights.deadline", vars: { n: breached.n, days: 7 }, since: breached.since });

  if (config().schedulerEnabled) {
    const st = await statusOf(db, "worker");
    const last = st && st.last_success_at;
    /* The due gate (NC-1, domain/worker.mjs) lets a finished run sleep until its next piece of
     * work - never sooner than one send pace later - so a healthy scheduler's runs stand a pace
     * apart, plus the tick and the run's own length. Silence is a gap longer than the pace in
     * force plus the grace, not a gap the gate itself made. */
    const silentAfter = (await cadenceMinutes(db)) + SILENCE_GRACE_MINUTES;
    if (!last || minutesSince(last, now) >= silentAfter) out.push({ kind: "scheduler.silent", vars: {}, since: last || null });
  }
  return out;
}

const hears = (principal, kind) => AUDIENCE[kind].some((c) => principal.has(c));

/* The alerts this person hears about; nothing at all is worked out for someone who hears none. */
export async function alertsFor(db, principal, now = new Date()) {
  if (!SPILLS.some((c) => principal.has(c))) return [];
  return (await alertsNow(db, now)).filter((a) => hears(principal, a.kind)).map((a) => ({ ...a, key: alertKey(a), since: a.since ? new Date(a.since).toISOString() : null }));
}

/* ---------- the emails ---------- */

/* The sentence for an alert: the Mail Transport or the scheduler that has never run has no "since". */
export const alertKey = (a) => (["mail.transport", "scheduler.silent"].includes(a.kind) && !a.since ? `portal.alert.${a.kind}.never` : `portal.alert.${a.kind}`);

function programDay(now) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/* One alert in words, from the portal's own copy (Content › portal.alert.*), for the email. */
export function alertWords(a, copy) {
  const vars = Object.fromEntries(Object.entries(a.vars || {}).map(([k, v]) => [k, String(v)]));
  if (a.vars && a.vars.reason) vars.reason = copy[`portal.alert.reason.${a.vars.reason}`] || a.vars.reason;
  vars.section = copy["portal.nav.leadership"] || "";
  if (a.since) vars.since = formatLocalShort(a.since);
  const key = alertKey(a);
  return { title: fill(copy[`portal.alert.${a.kind}.title`] || a.kind, vars), text: fill(copy[key] || "", vars), detail: fill(copy[`portal.alert.${a.kind}.detail`] || "", vars) };
}

/* Everyone with an intranet account holding any of the given capabilities, by the roles as they stand
 * now (as changed by a master admin), plus the SPILL Admin label. */
async function audienceWith(db, wanted) {
  const caps = await capsByRoleNow(db);
  const roles = Object.keys(caps).filter((r) => wanted.some((c) => (caps[r] || []).includes(c)));
  const holds = [...roles.map((r) => holdsRoleSql("intranet_roles", r)), holdsLabelSql("intranet_roles", ADMIN_LABEL)].join(" OR ");
  return (await db.query(
    `SELECT id FROM people WHERE account_kind = 'intranet' AND intranet_active AND NOT removed_from_spill AND (${holds})`)).rows.map((r) => r.id);
}

/* Everyone who may hear about something: ops.health or case.queue. Each is then checked as themselves. */
const audience = (db) => audienceWith(db, SPILLS);

/* Everyone who runs Operations: the people who can see Operations › Health (ops.health). Exported for
 * one-off alerts a person raises by hand (domain/packages.mjs › alertOperations). */
export const operationsAudience = (db) => audienceWith(db, OPS);

/* On each scheduler run: an email to each person about each EMAILED alert they hear about, at most once a day each (the
 * dedupe key holds the day in Madison). */
export async function alertEmails(db, now = new Date()) {
  const alerts = (await alertsNow(db, now)).filter((a) => EMAILED.includes(a.kind));
  if (!alerts.length) return { sent: 0 };
  const day = programDay(now);
  const copy = effectiveSite((await head(db, "site")).data);
  const origin = await siteOrigin(db);
  let sent = 0;
  for (const id of await audience(db)) {
    const principal = await loadPrincipal(db, id);
    if (!principal || !principal.has("portal.access")) continue;
    for (const a of alerts.filter((x) => hears(principal, x.kind))) {
      const w = alertWords(a, copy);
      const r = await enqueue(db, {
        kind: "ops_alert", dedupeKey: `ops_alert:${a.kind}:${id}:${day}`, recipient: { kind: "person", ref: id },
        vars: { first_name: String(principal.name || "").split(/\s+/)[0], alert_title: w.title, alert_text: w.text, alert_detail: w.detail,
          portal_link: `${origin}/portal/#/${principal.has("ops.health") ? "ops" : ""}` },
        data: { alert: a.kind },
      });
      if (r.created) sent++;
    }
  }
  return { sent };
}

/* An alert email that waited stands down once its problem has cleared. */
hooks.preSend.ops_alert = async (db, msg) => {
  const kind = msg.render_spec && msg.render_spec.data && msg.render_spec.data.alert;
  if (!kind) return { suppress: "no alert" };
  return (await alertsNow(db)).some((a) => a.kind === kind) ? null : { suppress: "alert cleared" };
};
