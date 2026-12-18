/* REMINDERS BY HAND — the owner, 11 October 2026: "there also should be an option to send reminder emails, have a
 * button on someone's individual page, and also an option somewhere to send a reminder email to anyone who needs
 * one, show what type of reminder emails they are." And 16 October 2026: "a more obvious button to mass send
 * reminders during the application, onboarding and the spill response process. The reminders should be smart, and
 * not send more than one reminder than necessary."
 *
 * Who needs one is read from where each person is, never stored:
 *
 *   application
 *     choose_session    an application (waiting for review or invited) with no training session  → application_reminder
 *     training          invited to a session that hasn't started                                   → training_reminder
 *     missed            marked as having missed training, no new session chosen                    → training_missed
 *   onboarding
 *     forms             came to training, onboarding forms still to do                             → forms_reminder
 *     connect           Connect account made, never signed in to the portal                        → connect_reminder
 *     practice_offer    a practice SPILL offered, not yet accepted or declined                     → practice_decision_reminder
 *     practice_response a practice SPILL accepted (or sent back), response not yet in               → practice_response_reminder
 *     requirements      a returning or onboarding Student Supporter with steps left this year
 *                       (not an applicant still on their way: Applicants covers them)              → requirements_reminder
 *   response
 *     spill_offer       a SPILL offered to a Student Supporter, not yet accepted or declined       → decision_reminder
 *     spill_response    a SPILL accepted (or sent back for revision), response not yet in          → response_reminder
 *
 * Smart: someone who needs a reminder still gets none while they are away (their away dates, away.mjs), when one like
 * it went in the last `reminders.gap_hours`
 * (automatic or by hand; lib/mail/reminder-gap.mjs), when an automatic one is already booked (whenever it goes),
 * or, for a SPILL or practice SPILL, when they were asked less than two hours ago. They are listed with the reason and
 * left out of every send. Each send goes through enqueue(); each email's own pre-send check still stands it down if
 * the step was done before it goes, and the queue stands down a second reminder inside the gap.
 *
 * Again, anyway: one person's page keeps its reminder button when they were reminded recently, greyed, and pressing it
 * (after the preview) sends one more (the owner, 16 October 2026: "if it's a reminder it should be greyed out but still
 * pressable if a reminder was sent less than 24 hours"). Only for a single person, never a process's button or ticked
 * rows, and never a SPILL's (its own page's rule stands). Its dedupe key carries ":again:" and the minute, so a double
 * press sends one, and the queue's gap check lets it through; each email's own pre-send check still applies.
 *
 * Applicants' reminders need applicants.manage, Student Supporters' membership.year, practice SPILLs' practice.send
 * and SPILLs' case.dispatch; the server re-reads who needs which reminder when it sends, so a stale screen can't send
 * one that no longer fits. */

import { getSetting, currentYear } from "../settings.mjs";
import { enqueue, hooks } from "../mail/queue.mjs";
import { gapHours } from "../mail/reminder-gap.mjs";
import { holdsRoleSql } from "../roles.mjs";
import { loadPrincipal } from "../people.mjs";
import { testingOn, siteOrigin } from "../testing-flag.mjs";
import { head, effectiveSite } from "../content.mjs";
import { audit } from "../audit.mjs";
import { SpillError } from "../errors.mjs";
import { progressRows, remindApplicant } from "./applicants.mjs";
import { remind as remindAssignment, firstName } from "./assignments.mjs";
import { stagesFor } from "./readiness.mjs";
import { awayBetween } from "./away.mjs";
import { sessionStart } from "../../../site/shared/forms.mjs";
import { formatLocal, formatLocalShort, PROGRAM_TZ } from "../../../site/shared/time.mjs";

export const PROCESSES = {
  application: ["choose_session", "training", "missed"],
  onboarding: ["forms", "connect", "practice_offer", "practice_response", "requirements"],
  response: ["spill_offer", "spill_response"],
};
export const APPLICANT_TYPES = ["choose_session", "training", "missed", "forms", "connect"];
export const TYPES = Object.values(PROCESSES).flat();
export const MAIL_KIND = { choose_session: "application_reminder", training: "training_reminder", missed: "training_missed", forms: "forms_reminder",
  connect: "connect_reminder", practice_offer: "practice_decision_reminder", practice_response: "practice_response_reminder",
  requirements: "requirements_reminder", spill_offer: "decision_reminder", spill_response: "response_reminder" };
const CAP = (type) => (APPLICANT_TYPES.includes(type) ? "applicants.manage" : type === "requirements" ? "membership.year"
  : type.startsWith("practice_") ? "practice.send" : "case.dispatch");
export const REMIND_CAPS = ["applicants.manage", "membership.year", "practice.send", "case.dispatch"];
export const WHO = ["applicant", "supporter", "practice", "assignment"];
const MAX_SEND = 300;
const JUST_ASKED_HOURS = 2;   // a SPILL or practice SPILL offered or accepted this recently needs no reminder yet

const programDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const may = (principal, type) => principal.has(CAP(type));

/* The reminder an application needs now, from its progressRows() row, or null. */
export function applicantType(r, { signedIn = new Set(), now = new Date() } = {}) {
  if (!["applied", "invited"].includes(r.status)) return null;
  if (!r.training_event_id && !r.attended) return "choose_session";
  if (r.status === "applied") return null;   // waiting for Membership, not for them
  if (r.stage === "no_show") return "missed";
  if (r.stage === "invited") {
    const start = sessionStart(r.training_event);
    return start && start > now ? "training" : null;   // a session that's over: attendance is Membership's to record
  }
  if (r.stage === "forms") return "forms";
  if (["connect", "practice"].includes(r.stage) && ["created", "existing", "test"].includes(r.connect_status) && !(r.person_id && signedIn.has(r.person_id))) return "connect";
  return null;
}

async function signedInSet(db, personIds) {
  if (!personIds.length) return new Set();
  return new Set((await db.query(`SELECT DISTINCT person_id FROM staff_sessions WHERE person_id = ANY($1)`, [personIds])).rows.map((r) => r.person_id));
}

/* What each reminder is about, as the mail queue records it (reminder-gap.mjs › SAME). */
const aboutKey = (kind, recipientKind, ref, assignmentId = "", practiceId = "") => `${kind}|${recipientKind}|${ref}|${assignmentId || ""}|${practiceId || ""}`;
function aboutOf(x) {
  const kind = MAIL_KIND[x.type];
  if (x.who === "applicant") return aboutKey(kind, "applicant", x.id);
  if (x.who === "supporter") return aboutKey(kind, "person", x.id);
  if (x.who === "practice") return aboutKey(kind, "person", x.personId, "", x.id);
  return aboutKey(kind, "person", x.personId, x.id);
}

/* For every reminder kind: when the last one about each thing went (or was queued or held to go now; one scheduled
 * for later hasn't reminded anyone yet), and when the next one waiting goes. */
async function mailAbout(db) {
  const rows = (await db.query(
    `SELECT kind, recipient_kind, recipient_ref, assignment_id, practice_attempt_id,
            MAX(COALESCE(sent_at, created_at)) FILTER (WHERE status IN ('sent','uncertain')
              OR (status IN ('queued','claimed','held') AND not_before <= NOW())) AS last_at,
            MIN(not_before) FILTER (WHERE status IN ('queued','claimed','held')) AS next_at
       FROM outbound_messages WHERE kind = ANY($1)
      GROUP BY kind, recipient_kind, recipient_ref, assignment_id, practice_attempt_id`, [Object.values(MAIL_KIND)])).rows;
  return new Map(rows.map((r) => [aboutKey(r.kind, r.recipient_kind, r.recipient_ref, r.assignment_id, r.practice_attempt_id),
    { last: r.last_at ? new Date(r.last_at) : null, next: r.next_at ? new Date(r.next_at) : null }]));
}

/* Why someone who needs a reminder gets none right now, or null: { hold, at, until }. */
function holdFor(x, mail, { gap, now }) {
  const m = mail.get(aboutOf(x)) || {};
  const gapMs = gap * 3600 * 1000;
  if (m.next) return { hold: "scheduled", at: m.next };   // one like it is already booked: that one will do
  if (gap && m.last && now.getTime() - m.last.getTime() < gapMs) return { hold: "recent", at: m.last, until: new Date(m.last.getTime() + gapMs) };
  if (x.askedAt && now.getTime() - new Date(x.askedAt).getTime() < JUST_ASKED_HOURS * 3600 * 1000) {
    return { hold: "just_asked", at: new Date(x.askedAt), until: new Date(new Date(x.askedAt).getTime() + JUST_ASKED_HOURS * 3600 * 1000) };
  }
  return null;
}

async function applicantsDue(db, { testing, now, id = null }) {
  const rows = id ? await progressRows(db, { id }) : await progressRows(db, { includeTest: testing });
  const open = rows.filter((r) => ["applied", "invited"].includes(r.status) && (testing || !r.is_test));
  const signedIn = await signedInSet(db, [...new Set(open.filter((r) => r.person_id).map((r) => r.person_id))]);
  const out = [];
  for (const r of open) {
    const type = applicantType(r, { signedIn, now });
    if (!type) continue;
    out.push({ who: "applicant", id: r.id, ref: r.ref, name: r.name, type, isTest: r.is_test, session: r.training_event || null,
      formsDone: r.formsDone, formsNeeded: r.formsNeeded, row: r });
  }
  return out;
}

/* Returning and onboarding Student Supporters with steps left before practice this program year. */
async function supportersDue(db, { testing, id = null }) {
  const year = (await currentYear(db)).label;
  const people = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.account_kind, s.ssid FROM people p LEFT JOIN supporters s ON s.person_id = p.id
      WHERE NOT p.removed_from_spill AND p.intranet_active AND p.account_kind IN ('intranet','fixture') AND ($1 OR p.account_kind = 'intranet')
        AND ($3::uuid IS NULL OR p.id = $3)
        AND (EXISTS (SELECT 1 FROM supporter_years y WHERE y.person_id = p.id AND y.program_year = $2 AND y.annual_status IN ('Onboarding','Renewal Required'))
             OR (NOT EXISTS (SELECT 1 FROM supporter_years y WHERE y.person_id = p.id AND y.program_year = $2) AND ${holdsRoleSql("p.intranet_roles", "supporter")}))
        AND NOT EXISTS (SELECT 1 FROM applicants a WHERE a.person_id = p.id AND a.program_year = $2 AND a.status IN ('applied','invited'))
      ORDER BY p.name`, [!!testing, year, id])).rows;
  const stages = await stagesFor(db, people.map((p) => p.id), year);
  const out = [];
  for (const p of people) {
    const rd = stages.get(p.id).readiness;
    if (!["Onboarding", "Renewal Required"].includes(rd.annualStatus)) continue;
    const missing = rd.missing.filter((r) => r !== "practice");
    if (!missing.length) continue;
    out.push({ who: "supporter", id: p.id, ref: p.ssid || "", name: p.preferred_name || p.name, type: "requirements", isTest: p.account_kind === "fixture",
      missing, status: rd.annualStatus, year });
  }
  return out;
}

/* Practice SPILLs waiting on the Student Supporter (onboarding). Practice SPILL is Admin-only (the
 * owner's ruling of 24 November 2026), so an attempt is listed only while its person can still open
 * Practice; everyone else's attempts stay in the records but draw no reminders. */
async function practiceDue(db, { testing, now, id = null }) {
  const rows = (await db.query(
    `SELECT a.*, p.preferred_name, p.name, p.account_kind FROM practice_attempts a JOIN people p ON p.id = a.person_id
      WHERE ((a.status = 'offered' AND a.decision_due_at > $1) OR (a.status IN ('accepted','revision_requested') AND a.response_due_at > $1))
        AND p.intranet_active AND NOT p.removed_from_spill AND ($2 OR p.account_kind = 'intranet') AND ($3::uuid IS NULL OR a.id = $3)
      ORDER BY a.decision_due_at`, [now, !!testing, id])).rows;
  const access = new Map();
  const open = [];
  for (const a of rows) {
    if (!access.has(a.person_id)) access.set(a.person_id, (await loadPrincipal(db, a.person_id)).has("practice.own"));
    if (access.get(a.person_id)) open.push(a);
  }
  return open.map((a) => {
    const offer = a.status === "offered";
    return { who: "practice", id: a.id, personId: a.person_id, ref: a.practice_id, name: a.preferred_name || a.name, type: offer ? "practice_offer" : "practice_response",
      isTest: a.account_kind === "fixture", due: offer ? a.decision_due_at : a.response_due_at, askedAt: offer ? a.offer_sent_at : a.accepted_at, row: a };
  });
}

/* SPILLs waiting on the Student Supporter they were offered to (the response process). */
async function spillsDue(db, { testing, now, id = null }) {
  const rows = (await db.query(
    `SELECT a.id, a.assignment_id, a.status, a.person_id, a.decision_due_at, a.response_due_at, a.offer_sent_at, a.accepted_at,
            c.id AS case_id, c.spill_id, c.is_test, p.preferred_name, p.name
       FROM assignments a JOIN cases c ON c.id = a.case_id JOIN people p ON p.id = a.person_id
      WHERE c.status = 'cleared' AND ((a.status = 'offered' AND a.decision_due_at > $1) OR (a.status IN ('accepted','revision_requested') AND a.response_due_at > $1))
        AND ($2 OR NOT c.is_test) AND ($3::uuid IS NULL OR a.id = $3)
      ORDER BY COALESCE(a.decision_due_at, a.response_due_at)`, [now, !!testing, id])).rows;
  return rows.map((a) => {
    const offer = a.status === "offered";
    return { who: "assignment", id: a.id, personId: a.person_id, ref: a.assignment_id, name: a.preferred_name || a.name, type: offer ? "spill_offer" : "spill_response",
      isTest: a.is_test, spillId: a.spill_id, caseId: a.case_id, due: offer ? a.decision_due_at : a.response_due_at, askedAt: offer ? a.offer_sent_at : a.accepted_at };
  });
}

async function due(db, principal, { now = new Date(), only = null } = {}) {
  const testing = await testingOn(db);
  const wants = (who, type) => (!only || only.who === who) && may(principal, type);
  const id = only ? only.id : null;
  const list = [];
  if (wants("applicant", "forms")) list.push(...await applicantsDue(db, { testing, now, id }));
  if (wants("supporter", "requirements")) list.push(...await supportersDue(db, { testing, id }));
  if (wants("practice", "practice_offer")) list.push(...await practiceDue(db, { testing, now, id }));
  if (wants("assignment", "spill_offer")) list.push(...await spillsDue(db, { testing, now, id }));
  return list;
}

/* Who needs a reminder, each with the reason they get none right now (if any). Someone away today (away.mjs) waits
 * until the day after their range ends, before every other reason, and no press sends them one meanwhile. */
const personOf = (x) => (x.who === "applicant" ? null : x.who === "supporter" ? x.id : x.personId);
async function withHolds(db, list, now) {
  const today = programDay(now);
  const [mail, gap] = await Promise.all([mailAbout(db), gapHours(db)]);
  const away = await awayBetween(db, list.map(personOf), { from: today, to: today });
  return list.map((x) => {
    const m = mail.get(aboutOf(x)) || {};
    const a = personOf(x) && away.get(personOf(x));
    return { ...x, lastAt: m.last || null, ...((a ? { hold: "away", at: a.startsOn, until: a.endsOn } : holdFor(x, mail, { gap, now })) || {}) };
  });
}

const shown = (x, day) => ({ who: x.who, id: x.id, ref: x.ref, name: x.name, isTest: x.isTest, session: x.session || null, formsDone: x.formsDone,
  formsNeeded: x.formsNeeded, missing: x.missing || null, status: x.status || null, spillId: x.spillId || null, due: x.due || null,
  caseId: x.caseId || null, personId: x.personId || null,
  lastAt: x.lastAt, today: !!x.lastAt && programDay(new Date(x.lastAt)) === day, hold: x.hold || null, holdAt: x.at || null, holdUntil: x.until || null });

/* More › Reminders: everyone who needs one, by process and type, with when each was last reminded and why anyone
 * is left out. */
export async function remindersView(db, principal, { now = new Date() } = {}) {
  const list = await withHolds(db, await due(db, principal, { now }), now);
  const day = programDay(now);
  const processes = Object.entries(PROCESSES).map(([process, types]) => ({
    process,
    types: types.filter((type) => may(principal, type)).map((type) => ({ type, kind: MAIL_KIND[type], people: list.filter((x) => x.type === type).map((x) => shown(x, day)) })),
  })).filter((p) => p.types.length);
  return { processes, types: processes.flatMap((p) => p.types), gapHours: await gapHours(db), nudgeDays: Number(await getSetting(db, "applications.nudge_days", 7)) };
}

/* The counts behind each process page's Send Reminders button: { application: { ready, held }, ... }. */
export async function remindersSummary(db, principal, { now = new Date() } = {}) {
  const list = await withHolds(db, await due(db, principal, { now }), now);
  const out = {};
  for (const [process, types] of Object.entries(PROCESSES)) {
    if (!types.some((type) => may(principal, type))) continue;
    const mine = list.filter((x) => types.includes(x.type));
    out[process] = { ready: mine.filter((x) => !x.hold).length, held: mine.filter((x) => x.hold).length };
  }
  return { processes: out, gapHours: await gapHours(db) };
}

/* The one reminder a person's page offers, or null. */
export async function reminderFor(db, principal, who, id, { now = new Date() } = {}) {
  if (!WHO.includes(who)) return null;
  const [x] = await withHolds(db, await due(db, principal, { now, only: { who, id } }), now);
  if (!x) return null;
  const s = shown(x, programDay(now));
  return { type: x.type, kind: MAIL_KIND[x.type], lastAt: s.lastAt, today: s.today, missing: x.missing || null, hold: s.hold, holdAt: s.holdAt, holdUntil: s.holdUntil };
}

/* "- RRR Complete", one line per step still to do, in the portal's own words for them. */
function missingLines(missing, copy) {
  return missing.map((r) => `- ${copy[`portal.home.readiness.${r}`] || r}`).join("\n");
}

async function sendOne(db, principal, x, { day, origin, copy, again = "" }) {
  // `again`: ":again:<minute>" for a press of a greyed button (see the top of this file), else "".
  if (x.who === "applicant") {
    return remindApplicant(db, x.row, MAIL_KIND[x.type], { dedupeKey: `manual_reminder:${x.type}:${x.id}:${day}${again}`, createdBy: principal.personId });
  }
  if (x.who === "supporter") {
    return enqueue(db, {
      kind: "requirements_reminder", dedupeKey: `manual_reminder:requirements:${x.id}:${day}${again}`, recipient: { kind: "person", ref: x.id }, isTest: x.isTest,
      createdBy: principal.personId,
      vars: { first_name: String(x.name || "").split(/\s+/)[0] || "there", program_year: x.year, missing_list: missingLines(x.missing, copy),
        portal_link: `${origin}/portal/#/myforms` },
      data: { missing: x.missing, year: x.year },
    });
  }
  if (x.who === "practice") {
    const a = x.row;
    const kind = MAIL_KIND[x.type];
    return enqueue(db, {
      kind, dedupeKey: `${kind}:${a.id}:manual:${day}${again}`, practiceAttemptId: a.id, createdBy: principal.personId,
      recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
      vars: { first_name: firstName(a), practice_id: a.practice_id, decision_due_local: formatLocal(a.decision_due_at),
        response_due_local: formatLocal(a.response_due_at), response_due_local_short: formatLocalShort(a.response_due_at),
        practice_link: `${origin}/portal/#/practice/${a.id}` },
      data: { dueIso: new Date(x.due).toISOString() },
    });
  }
  // A SPILL: the same reminder the SPILL's own page sends (assignments.mjs › remind), noted on the SPILL.
  try { const r = await remindAssignment(db, principal, { assignmentId: x.id }); return { created: !!r.queued }; }
  catch (e) { if (["assignment.reminded_recently", "assignment.wrong_state"].includes(e.code)) return { created: false }; throw e; }
}

/* Send: `targets` [{who, id}] (a person's page, or ticked rows), every person of the `types` given, or everyone in
 * the `processes` given. Who needs which reminder is read again here; anyone who no longer needs one, or is held back
 * (away, reminded recently, an automatic one on its way, just asked), is counted as skipped, with the reason. */
export async function sendReminders(db, principal, { targets = null, types = null, processes = null, again = false, now = new Date() } = {}) {
  const fromProcesses = Array.isArray(processes) ? processes.filter((p) => PROCESSES[p]).flatMap((p) => PROCESSES[p]) : [];
  const wantTypes = Array.isArray(types) || fromProcesses.length ? [...new Set([...(Array.isArray(types) ? types : []), ...fromProcesses])].filter((t) => TYPES.includes(t)) : null;
  const wantTargets = Array.isArray(targets) ? targets.slice(0, MAX_SEND).map((t) => `${t && t.who}:${t && t.id}`) : null;
  if (!wantTargets && !(wantTypes && wantTypes.length)) throw new SpillError("request.invalid", "who should be reminded?", { status: 400 });
  const all = (await due(db, principal, { now }))
    .filter((x) => (!wantTypes || wantTypes.includes(x.type)) && (!wantTargets || wantTargets.includes(`${x.who}:${x.id}`)));
  const list = (await withHolds(db, all, now)).slice(0, MAX_SEND);
  // Again, anyway: one person, by hand, and not a SPILL.
  const once = again === true && wantTargets && wantTargets.length === 1 && list.length === 1 && list[0].who !== "assignment"
    ? `:again:${now.toISOString().slice(0, 16)}` : "";
  const day = programDay(now);
  const origin = await siteOrigin(db);
  const copy = list.some((x) => x.who === "supporter") ? effectiveSite((await head(db, "site")).data) : null;
  let queued = 0;
  const byType = {}, held = {};
  for (const x of list) {
    if (x.hold && (!once || x.hold === "away")) { held[x.hold] = (held[x.hold] || 0) + 1; continue; }
    const r = await sendOne(db, principal, x, { day, origin, copy, again: once });
    if (r && r.created) { queued++; byType[x.type] = (byType[x.type] || 0) + 1; }
  }
  const skipped = (wantTargets ? wantTargets.length : list.length) - queued;
  await audit(db, { actorId: principal.personId, action: "reminders.send", details: { queued, skipped, types: byType, held, ...(once ? { again: true } : {}) } });
  return { queued, skipped: Math.max(0, skipped), types: byType, held };
}

/* A requirements reminder that waited (Sending paused) stands down once nothing before practice is left, or they're
 * no longer onboarding this year. */
hooks.preSend.requirements_reminder = async (db, msg) => {
  const st = (await stagesFor(db, [msg.recipient_ref])).get(msg.recipient_ref);
  if (!st) return { suppress: "person missing" };
  if (!["Onboarding", "Renewal Required"].includes(st.readiness.annualStatus)) return { suppress: "no longer onboarding" };
  return st.readiness.missing.some((r) => r !== "practice") ? null : { suppress: "steps done" };
};
