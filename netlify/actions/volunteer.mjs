/* volunteer.mjs — VOLUNTEER SIGN-UPS ON CONNECT. 19 October 2026.
 *
 * His request of 19 October 2026: "Create a Volunteer Signup" on an event, beside the outside link and No Sign-Up —
 * roles, fixed shifts and flexible windows, presets, members signing up with the place held by the server, emails that
 * confirm, remind and say what changed, sent from directors@badgersupports.org, a staffing view with a CSV, a one-way
 * backup workbook, and a count of the events each person took part in. The rules both halves share are in
 * netlify/lib/volcore.mjs; the schema is migration 031; the Mock's twin of every action here is in
 * repo/assets/js/app.js under the same names.
 *
 * THE DATABASE IS THE RECORD. A sign-up is a row in vol_signups and nothing else: an email that cannot go, a backup
 * workbook that is behind, a sender that is switched off — none of them can stop a sign-up or undo one, and each says
 * so separately on the screen that shows it.
 *
 * THE PLACE IS HELD BY vol_place() (migration 031) under a lock on the event's setup row, so the last place goes to one
 * person however many press at once. Capacity is "the most people present at once", the rule written beside volPeak in
 * volcore.mjs.
 *
 * WHO SEES WHAT. A member sees each role, its times, how many places are left, and the NAMES of the people signed up —
 * never an address, never a director's note, never the history. Their own sign-ups carry the id they change them by.
 * A director sees the addresses, the history, the emails and the audit trail. The identity of a sign-up is always the
 * session's own: no action here takes a username for "me" from the body.
 *
 * THE EMAILS go through mail_outbox and the Apps Script sender (netlify/actions/mail.mjs), and only when three things
 * hold: a super admin on the Email Senders list switched volunteer email on (kv `vol_settings`), the event's own
 * emails are not paused, and the sender reports that it runs AS directors@badgersupports.org, version 2 or later.
 * Anything else waits, with the reason on Admin › Events › Volunteer Email; nothing falls back to anybody's own
 * account. Confirmation, change and reminder emails are drawn when the sender takes them, from the sign-up as it stands
 * then, so an email never describes a shift that has since moved. No open-count picture is added to these emails: the
 * question is his, and it is asked rather than assumed (docs/VOLUNTEER-SIGNUPS.md).
 *
 * THE BACKUP WORKBOOK (tools/apps-script/volunteer-backup.gs) reads `volBackup`, behind VOL_BACKUP_KEY, the shape
 * mailTransport has: unset, the door does not exist. It is told what changed since the last number it confirmed, and
 * nothing it writes ever comes back.
 */

import { sql, asMaintenance, asCheckIn } from "../lib/db.mjs";
import { markClean, cleanMark, beat, beatOf, withBeat, earliest, problemCurrent, EVERY_MIN, OVERDUE_TURNS } from "../lib/quiet.mjs";
import { kvGet, kvSet, shortId, shownName, YEAR_BOUNDARY, acadYear } from "../lib/store.mjs";
import { sameHash } from "../lib/auth.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { plain } from "../lib/sanitize.mjs";
import { toCsv } from "../lib/csv.mjs";
import { readEventOne, readEvents } from "../lib/evstore.mjs";
import { memberSeesEvent } from "../lib/evvalid.mjs";
import { isEmailOwner } from "./opens.mjs";
import { mailIsAddress, mailOneLine, mailText } from "../lib/mailtpl.mjs";
import { remEventOptOut } from "./reminders.mjs";
import {
  VOL_SENDER, VOL_FROM_NAME, VOL_LIM, VOL_REMIND_DEFAULT, VOL_REMIND_CHOICES, VOL_STEP, VOL_MESSAGE_DAY_MAX,
  VOL_CSV_COLS, VOL_TZ,
  volIsDate, volAddDays, volDayGap, volLocal, volDuration, volMinutesBetween, volEventTimes, volResolveShift,
  volCheckAgainst, volCleanSetup, volCleanRoles, volOpensAt, volClosesAt, volWindow, volCutoffAt, volPeak, volSegments,
  volFitProblem, volOverlaps, volRealign, volPresetList, volTally, volYearRange, volCsvRows, volMailRender,
  volDateWords, volTimeWords, volSpanWords, VOL_KINDS, VOL_TEXT, volCleanWords, volMergeWords, volWordsLog, volSample,
} from "../lib/volcore.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { syncOff } from "../lib/sync-off.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* A volunteer email that Gmail refused for a reason that may pass (a busy minute, the day's limit) is tried again,
   later each time, this many times in all; then it is `failed` and a director's Try Again is the next step. A refusal
   naming the address is never retried, and neither is an email the sender could not find in its Sent folder — that
   one may have gone, and twice is worse than late. */
export const VOL_MAX_TRIES = 3;
/* PLAT-C3, his decision of 24 Oct 2026: a refusal that may pass is tried again within half an hour, with nobody
   visiting. The wait after try n is n × MAIL_RETRY_STEP_MIN minutes and never more than MAIL_RETRY_CAP_MIN, and the
   sender's timer (EVERY_MINUTES in tools/apps-script/mail-sender.gs) adds at most one tick on top, so every try leaves
   within 30 minutes of the refusal before it. An invitation email keeps the same schedule (netlify/actions/mail.mjs);
   ops/suite_volunteer.mjs measures every stage against both numbers and the tick. */
export const MAIL_RETRY_STEP_MIN = 10;
export const MAIL_RETRY_CAP_MIN = 25;
/* The backup workbook is only handed a change once it is this old (migration 031, chg_at). */
const BACKUP_LAG_SECONDS = 30;
/* Reminders are written into the queue this far ahead of the shift, so Admin can see them as Scheduled. */
const REMIND_HORIZON_DAYS = 8;
/* A reminder that could only go within this many minutes of the start is not sent at all. */
const REMIND_TOO_LATE_MIN = 60;

const SIGNUP_ID_RE = /^vs-[0-9a-f]{12}$/;
const CREDIT_ID_RE = /^vc-[0-9a-f]{12}$/;
const MAIL_ID_RE = /^m-[0-9a-f]{12}$/;
const REQ_KEY_RE = /^[A-Za-z0-9_-]{8,48}$/;
const PRESET_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

const MSG = {
  unknown: () => fmt("srv:vol:unknown", "Unknown action."),
  noEvent: () => fmt("srv:vol:no-event", "Unable to Continue. That event is not on the site."),
  noSignup: () => fmt("srv:vol:no-signup", "This event does not take sign-ups on Connect."),
  closed: () => fmt("srv:vol:closed", "Sign-ups for this event are closed."),
  cancelled: () => fmt("srv:vol:cancelled", "This event's volunteer sign-up was cancelled."),
  notYet: (when) => fmt("srv:vol:not-yet", "Sign-ups for this event open {when}.", { when }),
  ended: () => fmt("srv:vol:ended", "Sign-ups for this event have closed."),
  moving: () => fmt("srv:vol:moving", "This event's times have just changed. Sign-ups reopen when a director confirms the new schedule."),
  noShift: () => fmt("srv:vol:no-shift", "That time is no longer offered. Reload the page and choose again."),
  started: () => fmt("srv:vol:started", "Unable to Sign Up. That time has already started."),
  fixed: () => fmt("srv:vol:fixed", "Unable to Sign Up. This shift has set times."),
  outside: (from, to) => fmt("srv:vol:outside", "Unable to Sign Up. Choose a time between {from} and {to}.", { from, to }),
  step: () => fmt("srv:vol:step", "Unable to Sign Up. Choose times on the quarter hour."),
  short: (stay) => fmt("srv:vol:short", "Unable to Sign Up. The shortest stay for this role is {stay}.", { stay }),
  order: () => fmt("srv:vol:order", "Unable to Sign Up. The end has to be after the start."),
  full: () => fmt("srv:vol:full", "Unable to Sign Up. That time is full for part or all of what you chose. Choose another time or role."),
  duplicate: () => fmt("srv:vol:duplicate", "You are already signed up for this shift at that time."),
  gone: () => fmt("srv:vol:gone", "That sign-up was already cancelled or changed. Reload the page."),
  changed: () => fmt("srv:vol:changed", "A director changed this event's sign-up while you were choosing. Reload the page and choose again."),
  overlap: () => fmt("srv:vol:overlap", "This overlaps another time you are signed up for. Confirm to sign up for both."),
  cutoff: (who) => fmt("srv:vol:cutoff", "Please reach out to {who}", { who }),
  begun: () => fmt("srv:vol:begun", "Unable to Change. Your shift has already started."),
  setupGone: () => fmt("srv:vol:setup-gone", "That event's sign-up is no longer on the site."),
  problem: (p, role) => ({
    "too-many-roles": fmt("srv:vol:p-too-many-roles", "Unable to Save. An event can have at most {n} roles.", { n: VOL_LIM.roles }),
    "role-name": fmt("srv:vol:p-role-name", "Unable to Save. Every role needs a name."),
    "duplicate-id": fmt("srv:vol:p-duplicate-id", "Unable to Save. Two roles or times are the same. Reload the page and try again."),
    "no-shifts": fmt("srv:vol:p-no-shifts", "Unable to Save. {role} needs at least one time.", { role }),
    "too-many-shifts": fmt("srv:vol:p-too-many-shifts", "Unable to Save. {role} can have at most {n} times.", { role, n: VOL_LIM.shiftsPerRole }),
    capacity: fmt("srv:vol:p-capacity", "Unable to Save. {role}: the number of volunteers has to be between 1 and {n}, or Unlimited.", { role, n: VOL_LIM.capacity }),
    "min-stay": fmt("srv:vol:p-min-stay", "Unable to Save. {role}: the shortest stay has to be in quarter hours, up to 8 hours.", { role }),
    "min-stay-long": fmt("srv:vol:p-min-stay-long", "Unable to Save. {role}: the shortest stay is longer than the time offered.", { role }),
    "no-roles": fmt("srv:vol:p-no-roles", "Unable to Save. Add at least one role."),
    closes: fmt("srv:vol:p-closes", "Unable to Save. Choose the date and time sign-ups close."),
    remind: fmt("srv:vol:p-remind", "Unable to Save. Choose one of the reminder times."),
    cutoff: fmt("srv:vol:p-cutoff", "Unable to Save. Choose one of the change deadlines."),
    "no-date": fmt("srv:vol:p-no-date", "Unable to Save. Give the event a date before adding volunteer times."),
    "no-start": fmt("srv:vol:p-no-start", "Unable to Save. {role} is timed from the event's start, and the event has no start time.", { role }),
    "no-end": fmt("srv:vol:p-no-end", "Unable to Save. {role} is timed from the event's end, and the event has no end time.", { role }),
    clock: fmt("srv:vol:p-clock", "Unable to Save. {role}: enter a time of day.", { role }),
    time: fmt("srv:vol:p-time", "Unable to Save. {role}: that time does not exist on that date.", { role }),
    order: fmt("srv:vol:p-order", "Unable to Save. {role}: a time ends before it starts.", { role }),
    long: fmt("srv:vol:p-long", "Unable to Save. {role}: one time can be at most 16 hours.", { role }),
  }[p] || fmt("srv:vol:p-other", "Unable to Save. Check the volunteer roles and try again.")),
  contact: () => fmt("srv:vol:contact", "Unable to Save. The primary contact has to be somebody with an active Connect account."),
  inUse: (role, n) => fmt("srv:vol:in-use", "Unable to Save. {role} has {n} signed up for a time this save removes. Remove them from the staffing view first, or keep that time.", { role, n }),
  offInUse: (n) => fmt("srv:vol:off-in-use", "Unable to Save. {n} signed up on Connect. Cancel the event's volunteer sign-up first, or keep it.", { n }),
  stale: () => fmt("srv:vol:stale", "The sign-ups changed while you were looking. Check the changes again before saving."),
  confirmMove: () => fmt("srv:vol:confirm-move", "Saving this moves or squeezes volunteers who have already signed up. Check the changes, then save again to confirm."),
  state: () => fmt("srv:vol:state", "Unable to Save. Choose Open, Closed or Cancel the Sign-Up."),
  confirmCancel: () => fmt("srv:vol:confirm-cancel", "Confirm to cancel this event's volunteer sign-up. Everybody signed up is taken off."),
  removeNone: () => fmt("srv:vol:remove-none", "Unable to Remove. Those sign-ups were already cancelled or removed."),
  choose: () => fmt("srv:vol:choose", "Unable to Continue. Choose at least one sign-up."),
  mailSet: () => fmt("srv:vol:mail-set", "Unable to Save. Choose Cancel, Try Again, Pause or Resume."),
  mailNone: () => fmt("srv:vol:mail-none", "Unable to Continue. Those emails have already gone or were cancelled."),
  messageWho: () => fmt("srv:vol:message-who", "Unable to Send. Only an Email Sender, or someone an Email Sender chose, can message an event's volunteers."),
  mailOff: () => fmt("srv:vol:mail-off", "Unable to Send. Volunteer email is switched off. An Email Sender can switch it on in Admin › Events › Volunteer Email › Email Setup and Delivery."),
  nobody: () => fmt("srv:vol:nobody", "Unable to Send. Nobody signed up matches."),
  subject: () => fmt("srv:vol:subject", "Unable to Send. Enter a subject."),
  body: () => fmt("srv:vol:body", "Unable to Send. Enter a message."),
  messageLimit: () => fmt("srv:vol:message-limit", "Unable to Send. At most {n} messages a day go to one event's volunteers.", { n: VOL_MESSAGE_DAY_MAX }),
  presetName: () => fmt("srv:vol:preset-name", "Unable to Save. Give the preset a name."),
  presetGone: () => fmt("srv:vol:preset-gone", "That preset is no longer on the site."),
  presetStale: () => fmt("srv:vol:preset-stale", "Somebody else saved this preset while you had it open. Look at theirs first."),
  person: () => fmt("srv:vol:person", "Unable to Save. Choose somebody with a Connect account."),
  creditTitle: () => fmt("srv:vol:credit-title", "Unable to Save. Describe what they took part in."),
  creditDate: () => fmt("srv:vol:credit-date", "Unable to Save. Choose the date."),
  creditDup: () => fmt("srv:vol:credit-dup", "Unable to Save. That is already on their record."),
  creditGone: () => fmt("srv:vol:credit-gone", "That entry was already corrected or removed."),
  creditOp: () => fmt("srv:vol:credit-op", "Unable to Save. Choose Add, Correct or Remove."),
  range: () => fmt("srv:vol:range", "Unable to Show. Choose a school year or two dates."),
  owner: () => fmt("srv:vol:owner", "Unable to Save. Only an Email Sender can switch volunteer email on or choose who may message volunteers."),
  settingsRemind: () => fmt("srv:vol:settings-remind", "Unable to Save. Choose one of the reminder times."),
  messagers: () => fmt("srv:vol:messagers", "Unable to Save. Choose directors or super admins with active accounts."),
  fullSwitch: () => fmt("srv:vol:full-switch", "This event's sign-up counts its own places, so it shows Full by itself."),
  /* What Admin says when volunteer email is waiting on the sender. Each names the one thing to do. */
  gateOff: () => fmt("srv:vol:gate-off", "Volunteer email is switched off, so nothing is being sent."),
  gateNever: () => fmt("srv:vol:gate-never", "The email sender has not checked in. Volunteer emails wait until it runs in directors@badgersupports.org."),
  gateVersion: (v) => fmt("srv:vol:gate-version", "The email sender is version {v}. Volunteer emails wait for version 2, which says which account it runs in. Install the new sender in directors@badgersupports.org.", { v }),
  gateAccount: (who) => fmt("srv:vol:gate-account", "The email sender runs as {who}. Volunteer emails only go from directors@badgersupports.org, so they wait. Install the sender in that account.", { who }),
  /* Why an email did not go — written on the row so the email list can say it. */
  whyCancelled: () => fmt("srv:vol:why-cancelled", "Not sent: the sign-up was cancelled."),
  whyStarted: () => fmt("srv:vol:why-started", "Not sent: the shift had already started."),
  whyMoved: () => fmt("srv:vol:why-moved", "Not sent: the shift moved, and a new reminder replaced this one."),
  whyLate: () => fmt("srv:vol:why-late", "Not sent: too close to the start to be useful."),
  whyNoEvent: () => fmt("srv:vol:why-no-event", "Not sent: the event is no longer on the site."),
  whyNoLonger: () => fmt("srv:vol:why-no-longer", "Not sent: they are no longer signed up for this event."),
  whyEventClosed: () => fmt("srv:vol:why-event-closed", "Not sent: the event was cancelled or ended."),
  whyReplaced: () => fmt("srv:vol:why-replaced", "Not sent: a newer change notice replaced it."),
  whyBy: (name) => fmt("srv:vol:why-by", "Cancelled by {name}.", { name }),
  /* The words of the volunteer emails, refused: volMergeWords's problem, the part's limit and the fill-in. */
  words: (p, n, tag) => ({
    empty: fmt("srv:vol:w-empty", "Unable to Save. Nothing was changed."),
    key: fmt("srv:vol:w-key", "Unable to Save. That is not part of a volunteer email."),
    type: fmt("srv:vol:w-type", "Unable to Save. Enter words."),
    long: fmt("srv:vol:w-long", "Unable to Save. That part can be at most {n} characters.", { n }),
    var: fmt("srv:vol:w-var", "Unable to Save. {tag} cannot be filled in there.", { tag }),
    need: fmt("srv:vol:w-need", "Unable to Save. That part has to keep {tag}.", { tag }),
  }[p] || fmt("srv:vol:w-other", "Unable to Save. Check the email words and try again.")),
  wordsKind: () => fmt("srv:vol:words-kind", "Unable to Send. Choose one of the volunteer emails."),
};

/* ---------- small things ---------- */
const iso = (v) => (v ? new Date(v).toISOString() : "");
const mint = (p) => p + shortId(8);
const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: VOL_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const today = () => DAY_FMT.format(new Date());
function listOf(v, re, max = 200) {
  const list = Array.isArray(v) ? v.slice(0, max) : [];
  return [...new Set(list.map((x) => String(x == null ? "" : x)).filter((x) => re.test(x)))];
}
function idsOf(v, max = 60) {
  const list = Array.isArray(v) ? v.slice(0, max) : [];
  return [...new Set(list.map((x) => String(x == null ? "" : x)).filter((x) => /^[rs][0-9a-z]{6,12}$/.test(x)))];
}
async function nameMap(usernames) {
  const want = [...new Set(usernames.filter(Boolean))];
  const out = new Map();
  if (!want.length) return out;
  for (const r of await sql`SELECT username, name FROM people WHERE username = ANY(${want})`) out.set(r.username, shownName(r.name || ""));
  return out;
}
async function eventNames(ids) {
  const want = [...new Set(ids.filter(Boolean))];
  const out = new Map();
  if (!want.length) return out;
  for (const r of await sql`SELECT id, data FROM events WHERE id = ANY(${want})`) out.set(r.id, r.data || {});
  return out;
}

/* ---------- the words: kv `vol_mail_words` ----------
   Only the parts of the volunteer emails a super admin changed; volcore's VOL_WORDS is every other part. The key is
   written out literally for ops/p11_siteroll.mjs, which must never carry it in a restore point: a rollback must not
   change what the emails say. */
export async function volWords() { return volCleanWords(await kvGet("vol_mail_words", null)); }
function wordsProblem(m) { return MSG.words(m.problem, VOL_TEXT[m.key] ? VOL_TEXT[m.key].max : 0, "{" + m.name + "}"); }
/* A TEST of one volunteer email, for adminVolWordsTest in mail.mjs to put in the outbox: volSample's sign-up, drawn
   with the words as saved or, from the editor, with its unsaved changes over them. `me` is { name, address }, the
   person who pressed, as both the reader and the contact. Answers { mail, replyTo, fromName } or { error }. */
export async function volTestEmail(body, me) {
  const kind = String(body.kind == null ? "" : body.kind);
  if (VOL_KINDS.indexOf(kind) === -1) return { error: MSG.wordsKind() };
  let words = await volWords();
  if (body.words && typeof body.words === "object" && Object.keys(body.words).length) {
    const m = volMergeWords(words, body.words);
    if (m.problem) return { error: wordsProblem(m) };
    words = m.words;
  }
  const mail = volMailRender(kind, volSample(kind, today(), me, String(body.reason == null ? "" : body.reason)), { words, test: true });
  return { mail, replyTo: VOL_SENDER, fromName: VOL_FROM_NAME };
}

/* ---------- the settings: kv `vol_settings` ----------
   mailOn      volunteer email at all; off until an Email Sender switches it on
   remindHours the site's reminder, hours before each volunteer's own start (an event may choose its own)
   messagers   the directors, beyond the Email Senders, who may message an event's volunteers
   The key is written out literally for ops/p11_siteroll.mjs, which must never carry it in a restore point: a
   rollback must not switch sending on. */
export async function volSettings() {
  const v = (await kvGet("vol_settings", null)) || {};
  return {
    mailOn: v.mailOn === true,
    remindHours: VOL_REMIND_CHOICES.indexOf(Number(v.remindHours)) !== -1 && v.remindHours !== null && v.remindHours !== ""
      ? Number(v.remindHours) : VOL_REMIND_DEFAULT,
    messagers: Array.isArray(v.messagers)
      ? [...new Set(v.messagers.map((x) => String(x == null ? "" : x).trim().toLowerCase()).filter(Boolean))].slice(0, 50) : [],
    changedBy: String(v.changedBy || ""), changedAt: String(v.changedAt || ""),
  };
}

/* ---------- the setup row ---------- */
function rowSetup(r) {
  return { eventId: r.event_id, state: r.state, config: r.config || {}, rev: Number(r.rev), srev: Number(r.srev),
           updatedBy: r.updated_by || "", updatedAt: iso(r.updated_at) };
}
async function setupRow(eventId) {
  const rows = await sql`SELECT * FROM vol_setups WHERE event_id = ${String(eventId || "")}`;
  return rows.length ? rowSetup(rows[0]) : null;
}
/* THE SHIFTS ARE PLACED AGAINST THE TIMES THEY WERE SAVED WITH — the setup's `anchor` — so the sign-ups already made
   and the shifts offered always agree. When the event's own times differ from the anchor (a file import or a restore
   moved them, which saves no setup), the setup is MOVING: nobody new may sign up, reminders wait, and the staffing
   view shows the move and asks for Apply. */
function anchored(ev, setup) {
  const a = setup && setup.config && setup.config.anchor;
  return a ? { ...(ev || {}), date: a.date, start: a.start, endDate: a.endDate, end: a.end } : (ev || {});
}
function isMoving(ev, setup) {
  const a = setup && setup.config && setup.config.anchor;
  if (!a || !ev) return false;
  const t = volEventTimes(ev);
  return a.date !== t.date || a.start !== t.start || a.endDate !== t.endDate || a.end !== t.end;
}

function rowSignup(r) {
  return {
    id: r.id, eventId: r.event_id, roleId: r.role_id, shiftId: r.shift_id, roleName: r.role_name, username: r.username,
    status: r.status, date: r.date, start: r.start_time, endDate: r.end_date, end: r.end_time,
    startsAt: iso(r.starts_at), endsAt: iso(r.ends_at), timedAt: iso(r.timed_at),
    minutes: volMinutesBetween(iso(r.starts_at), iso(r.ends_at)),
    createdAt: iso(r.created_at), createdBy: r.created_by || "", updatedAt: iso(r.updated_at), updatedBy: r.updated_by || "",
    endedAt: iso(r.ended_at), endedBy: r.ended_by || "", endReason: r.end_reason || "", chg: Number(r.chg || 0),
  };
}
async function signupsOf(eventId, activeOnly) {
  const rows = activeOnly
    ? await sql`SELECT * FROM vol_signups WHERE event_id = ${eventId} AND status = 'active' ORDER BY starts_at, created_at, id`
    : await sql`SELECT * FROM vol_signups WHERE event_id = ${eventId} ORDER BY starts_at, created_at, id`;
  return rows.map(rowSignup);
}
function findShift(config, roleId, shiftId) {
  for (const r of (config && config.roles) || []) {
    if (roleId && r.id !== roleId) continue;
    for (const sh of r.shifts || []) if (sh.id === shiftId) return { role: r, shift: sh };
  }
  return null;
}
/* Whether somebody new could still sign up for a shift: a fixed one has a place free; a flexible one has a stretch at
   least its shortest stay long with a place free at every moment of it. */
function hasRoom(sh, res, here) {
  if (sh.capacity === null) return true;
  if (sh.kind === "fixed") return volPeak(here, res.startsAt, res.endsAt, "") < sh.capacity;
  const need = Math.max(sh.minStay || 0, VOL_STEP);
  let run = 0;
  for (const g of volSegments(here, res.startsAt, res.endsAt)) {
    if (g.taken < sh.capacity) { run += volMinutesBetween(g.from, g.to); if (run >= need) return true; }
    else run = 0;
  }
  return false;
}
/* THE CONTACT a member is told to ask: the setup's own, or else the event's. An address that is an account is shown with
   that person's name; anything else is shown as it was typed. */
async function contactOf(setup, ev) {
  const raw = String((setup && setup.config && setup.config.contact) || (ev && ev.contact) || "").trim().toLowerCase();
  if (!raw) return { name: "", address: "" };
  if (!mailIsAddress(raw)) return { name: mailOneLine((setup && setup.config && setup.config.contact) || (ev && ev.contact)), address: "" };
  const rows = await sql`SELECT name FROM people WHERE username = ${raw}`;
  return { name: rows.length ? shownName(rows[0].name || "") : "", address: raw };
}

/* ---------- THE LAYOUT: roles, their times, who is there ----------
   `admin` adds each person's address and sign-up id; otherwise a person carries their name and times only, and the
   viewer's own entries carry their id so they can be changed. */
function layout(setup, ev, active, names, viewer, admin) {
  const aev = anchored(ev, setup);
  return ((setup.config && setup.config.roles) || []).map((r) => ({
    id: r.id, name: r.name, duties: r.duties || "", instructions: r.instructions || "", eligibility: r.eligibility || "",
    shifts: (r.shifts || []).map((sh) => {
      const res = volResolveShift(sh, aev);
      const here = active.filter((g) => g.shiftId === sh.id);
      const base = { id: sh.id, kind: sh.kind, label: sh.label || "", capacity: sh.capacity, minStay: sh.minStay || 0,
                     from: sh.from, to: sh.to };
      const people = here.map((g) => ({
        name: names.get(g.username) || "", date: g.date, start: g.start, endDate: g.endDate, end: g.end,
        startsAt: g.startsAt, endsAt: g.endsAt, minutes: g.minutes, mine: g.username === viewer,
        ...(admin ? { id: g.id, username: g.username, createdAt: g.createdAt } : g.username === viewer ? { id: g.id } : {}),
      }));
      if (res.problem) return { ...base, problem: res.problem, people, taken: here.length, left: null, room: false, segments: [] };
      const taken = volPeak(here, res.startsAt, res.endsAt, "");
      return { ...base, problem: "", date: res.date, start: res.start, endDate: res.endDate, end: res.end,
               startsAt: res.startsAt, endsAt: res.endsAt, minutes: res.minutes, taken,
               left: sh.capacity === null ? null : Math.max(0, sh.capacity - taken), room: hasRoom(sh, res, here),
               segments: sh.kind === "flex" ? volSegments(here, res.startsAt, res.endsAt) : [], people };
    }),
  }));
}
function effectiveRemind(setup, settings) {
  const h = setup && setup.config ? setup.config.reminderHours : null;
  return h === null || h === undefined ? settings.remindHours : Number(h);
}
function windowOf(setup, ev, nowIso) {
  if (setup.state === "cancelled") return "cancelled";
  if (setup.state === "off") return "off";
  if (isMoving(ev, setup)) return "moving";
  return volWindow(setup.state, setup.config, anchored(ev, setup), nowIso);
}
function windowRefusal(win, setup, ev) {
  if (win === "open") return "";
  if (win === "cancelled") return MSG.cancelled();
  if (win === "off") return MSG.noSignup();
  if (win === "moving") return MSG.moving();
  if (win === "not-yet") {
    const l = volLocal(volOpensAt(setup.config));
    return MSG.notYet(volDateWords(l.date) + " at " + volTimeWords(l.time));
  }
  if (win === "ended") return MSG.ended();
  return MSG.closed();
}

/* ---------- WHAT A MEMBER SEES ---------- */
async function memberPayload(ev, setup, session) {
  const now = new Date().toISOString();
  const settings = await volSettings();
  const active = await signupsOf(ev.id, true);
  const contact = await contactOf(setup, ev);
  const names = await nameMap(active.map((g) => g.username));
  const roles = layout(setup, ev, active, names, session.u, false);
  const mine = active.filter((g) => g.username === session.u).map((g) => mineShape(g, setup, now, roles));
  /* THE MEMBER'S OTHER COMMITMENTS AT THE SAME TIME, on other events: an overlap is shown, never hidden and never
     refused. Bounded by this event's own span. */
  const spans = roles.flatMap((r) => r.shifts).filter((s) => s.startsAt);
  let elsewhere = [];
  if (spans.length) {
    const from = spans.reduce((a, s) => (s.startsAt < a ? s.startsAt : a), spans[0].startsAt);
    const to = spans.reduce((a, s) => (s.endsAt > a ? s.endsAt : a), spans[0].endsAt);
    const rows = (await sql`
      SELECT * FROM vol_signups
       WHERE username = ${session.u} AND status = 'active' AND event_id <> ${ev.id}
         AND starts_at < ${to}::timestamptz AND ends_at > ${from}::timestamptz
       ORDER BY starts_at`).map(rowSignup);
    const evs = await eventNames(rows.map((g) => g.eventId));
    elsewhere = rows.map((g) => ({ id: g.id, eventId: g.eventId, eventName: (evs.get(g.eventId) || {}).name || "",
                                   roleName: g.roleName, date: g.date, start: g.start, endDate: g.endDate, end: g.end,
                                   startsAt: g.startsAt, endsAt: g.endsAt }));
  }
  const win = windowOf(setup, ev, now);
  return {
    event: { id: ev.id, name: ev.name || "", date: ev.date || "", endDate: ev.endDate || "", start: ev.start || "",
             end: ev.end || "", location: ev.location || "" },
    setup: {
      state: setup.state, window: win, rev: setup.rev, opensAt: volOpensAt(setup.config),
      closesAt: volClosesAt(setup.config, anchored(ev, setup)), instructions: setup.config.instructions || "",
      meetAt: setup.config.meetAt || "", contactName: contact.name, contactAddress: contact.address,
      cutoffHours: Number(setup.config.cutoffHours || 0), reminderHours: effectiveRemind(setup, settings),
    },
    roles, mine, elsewhere, overlaps: volOverlaps(mine.concat(elsewhere)),
    mail: { on: settings.mailOn }, now,
  };
}
function mineShape(g, setup, now, roles) {
  let label = "";
  for (const r of roles || []) for (const s of r.shifts) if (s.id === g.shiftId) label = s.label;
  const cutoffAt = volCutoffAt(setup.config, g.startsAt);
  return { id: g.id, roleId: g.roleId, shiftId: g.shiftId, roleName: g.roleName, shiftLabel: label, date: g.date,
           start: g.start, endDate: g.endDate, end: g.end, startsAt: g.startsAt, endsAt: g.endsAt, minutes: g.minutes,
           cutoffAt, canChange: setup.state !== "cancelled" && now < cutoffAt && now < g.startsAt };
}
/* The event a member may act on: on the site and shown to members, or any event for a director. */
async function visibleEvent(id, session) {
  const ev = await readEventOne(String(id || ""));
  if (!ev) return null;
  if (!session.a && !memberSeesEvent(ev, today())) return null;
  return ev;
}

/* ================================================================== THE EMAILS ==================================== */

/* Each volunteer email is a row in mail_outbox, `approved` from the start — the switch is the approval, as the welcome
   switch is — with the event and the sign-up it is about, and a delivery key that is unique: the same email is never
   queued twice, whoever presses what. A row the SYSTEM removed (a reminder whose shift moved) can come back if the same
   key is wanted again; a row a director cancelled cannot. */
async function queueVolMail(kind, o) {
  if (!mailIsAddress(o.username)) return false;
  /* THE MEMBER'S OWN CHOICE (CONNECT-NOTIFICATION-SETTINGS part 3): a member who saved Volunteer Sign-Up Emails
     off under Account, Email Reminders gets no confirmation and no reminder for their own sign-ups. A change and
     a cancellation always go — they report what a director did to the sign-up. No saved choice is not an opt-out,
     so without one this line changes nothing. netlify/actions/reminders.mjs holds the choice. */
  if ((kind === "vol_confirm" || kind === "vol_remind") && (await remEventOptOut(o.username))) return false;
  const id = "m-" + shortId(12);
  const meta = JSON.stringify(o.meta || {});
  const rows = await sql`
    INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_at, send_after, ref_event,
                             ref_signup, meta, dedupe_key, reply_to, from_name, subject, html, body)
    VALUES (${id}, ${kind}, ${o.username}, ${o.username}, 'approved', ${o.actor || ""}, NOW(),
            COALESCE(${o.sendAfter || null}::timestamptz, NOW()), ${o.eventId}, ${o.signupId || ""}, ${meta}::jsonb,
            ${o.dedupe}, ${VOL_SENDER}, ${VOL_FROM_NAME}, ${o.subject || ""}, ${o.html || ""}, ${o.text || ""})
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO UPDATE
       SET state = 'approved', send_after = EXCLUDED.send_after, closed_at = NULL, error = '', meta = EXCLUDED.meta,
           tries = 0
     WHERE mail_outbox.state = 'removed' AND mail_outbox.meta->>'removedBy' = 'system'
    RETURNING id`;
  if (rows.length) await wakeMailSender(rows.length);
  return rows.length > 0;
}
async function dropVolMail(signupId, kinds, why) {
  return sql`
    UPDATE mail_outbox
       SET state = 'removed', closed_at = NOW(), error = ${why}, meta = meta || '{"removedBy":"system"}'::jsonb
     WHERE ref_signup = ${signupId} AND kind = ANY(${kinds}) AND state = 'approved'
    RETURNING id, kind, meta`;
}
/* CF-2 — AN EVENT THAT CLOSED TAKES ITS WAITING VOLUNTEER EMAIL WITH IT. Called by
   setEventClosed (netlify/actions/events.mjs) in the same move that closes the event: every
   waiting vol_* row for the event — confirmations, change notices, sign-up cancellations,
   reminders and director messages still at approved — is removed with the one reason, so
   nobody is later told a cancelled or ended event is coming up. Rows already claimed
   (sending) or gone are not this function's: eligibility() below is the gate that stops
   those, with the same sentence. */
export async function volDropEventMail(eventId) {
  return asMaintenance(async () => {
    const rows = await sql`
      UPDATE mail_outbox
         SET state = 'removed', closed_at = NOW(), error = ${MSG.whyEventClosed()},
             meta = meta || '{"removedBy":"system"}'::jsonb
       WHERE ref_event = ${String(eventId || "")} AND left(kind, 4) = 'vol_' AND state = 'approved'
       RETURNING id`;
    return rows.length;
  });
}
function was(g) {
  return { roleName: g.roleName, date: g.date, start: g.start, endDate: g.endDate, end: g.end };
}
const sameWas = (a, b) => !!a && !!b && a.roleName === b.roleName && a.date === b.date && a.start === b.start &&
  a.endDate === b.endDate && a.end === b.end;

/* A NEW SIGN-UP: its confirmation. */
async function mailConfirm(g, actor) {
  const st = await volSettings();
  if (!st.mailOn) return "off";
  await queueVolMail("vol_confirm", { username: g.username, eventId: g.eventId, signupId: g.id, dedupe: "vc:" + g.id, actor });
  await volSweepReminders(g.eventId);
  return "queued";
}
/* A CHANGED SIGN-UP. A confirmation still waiting is drawn when it goes, from the sign-up as it is then, so it already
   says the new thing: no change notice. Otherwise any change notice still waiting is replaced by this one, which keeps
   the oldest "before" — what the person was last actually told. A change that ends where it started sends nothing. */
async function mailChange(g, before, actor) {
  const st = await volSettings();
  if (!st.mailOn) return "off";
  const confirm = await sql`
    SELECT 1 FROM mail_outbox WHERE ref_signup = ${g.id} AND kind = 'vol_confirm' AND state = 'approved'`;
  if (confirm.length) { await volSweepReminders(g.eventId); return "queued"; }
  const older = await dropVolMail(g.id, ["vol_change"], MSG.whyReplaced());
  const told = older.length && older[0].meta && older[0].meta.was ? older[0].meta.was : before;
  if (!sameWas(told, was(g))) {
    await queueVolMail("vol_change", { username: g.username, eventId: g.eventId, signupId: g.id, actor,
                                       dedupe: "vx:" + g.id + ":" + g.chg, meta: { was: told } });
  }
  await volSweepReminders(g.eventId);
  return "queued";
}
/* A SIGN-UP THAT ENDED. Whatever was waiting for it is taken out. A member who cancelled their own before its
   confirmation went is not emailed at all — they did it themselves, on the page that showed it. Anybody taken off by a
   director, or by the event's sign-up being cancelled, is always told, confirmation or not: they believe they are on. */
async function mailCancel(g, reason, actor) {
  const st = await volSettings();
  if (!st.mailOn) return "off";
  const confirm = await dropVolMail(g.id, ["vol_confirm"], MSG.whyCancelled());
  await dropVolMail(g.id, ["vol_change", "vol_remind"], MSG.whyCancelled());
  if (confirm.length && reason === "self") return "queued";
  if (g.startsAt && g.startsAt <= new Date().toISOString()) return "queued";
  await queueVolMail("vol_cancel", { username: g.username, eventId: g.eventId, signupId: g.id, actor,
                                     dedupe: "vk:" + g.id, meta: { reason } });
  return "queued";
}
/* Never lets an email problem undo or refuse a sign-up: the sign-up is already saved when this runs. */
async function safely(fn) {
  try { return await fn(); } catch (e) { console.error("volunteer email", e && e.message); return "error"; }
}

/* THE REMINDERS, written into the queue and kept true by this sweep: one per active sign-up whose shift starts within
   REMIND_HORIZON_DAYS, due `hours` before that person's own start. None for a sign-up made after its reminder time
   would have been (it would say what the confirmation just said), none at 0 hours, none within REMIND_TOO_LATE_MIN of
   the start. A reminder for a start that has moved is taken out and a new one written for the new start. Run after
   every write that touches sign-ups, on every staffing view, and on every check by the sender. Housekeeping: nobody
   pressed anything, so it is never an edit. */
export async function volSweepReminders(eventId = "") {
  const st = await volSettings();
  if (!st.mailOn) return 0;
  return asMaintenance(async () => {
    const rows = eventId
      ? await sql`
          SELECT g.id, g.event_id, g.username, g.starts_at, g.timed_at, s.config->'reminderHours' AS rh
            FROM vol_signups g JOIN vol_setups s ON s.event_id = g.event_id
           WHERE g.status = 'active' AND g.event_id = ${eventId} AND g.starts_at > NOW()
             AND g.starts_at < NOW() + (${REMIND_HORIZON_DAYS} || ' days')::interval`
      : await sql`
          SELECT g.id, g.event_id, g.username, g.starts_at, g.timed_at, s.config->'reminderHours' AS rh
            FROM vol_signups g JOIN vol_setups s ON s.event_id = g.event_id
           WHERE g.status = 'active' AND g.starts_at > NOW()
             AND g.starts_at < NOW() + (${REMIND_HORIZON_DAYS} || ' days')::interval`;
    if (!rows.length) return 0;
    /* CF-2 — A CANCELLED OR ENDED EVENT GETS NO REMINDER, EVER. This sweep runs after the
       close-time removal in setEventClosed and would otherwise write the reminder straight
       back: the sign-ups stay active on a closed event by design. */
    const evs = await eventNames(rows.map((r) => r.event_id));
    const live = rows.filter((r) => {
      const st = (evs.get(r.event_id) || {}).status;
      return st !== "cancelled" && st !== "ended";
    });
    if (!live.length) return 0;
    const have = await sql`
      SELECT id, ref_signup, state, send_after, dedupe_key FROM mail_outbox
       WHERE kind = 'vol_remind' AND ref_signup = ANY(${live.map((r) => r.id)})`;
    const nowMs = Date.now();
    let n = 0;
    for (const r of live) {
      const start = iso(r.starts_at);
      const hours = r.rh === null || r.rh === undefined || r.rh === "" ? st.remindHours : Number(r.rh);
      const key = "vr:" + r.id + ":" + start;
      const mineRows = have.filter((h) => h.ref_signup === r.id);
      for (const h of mineRows) {
        if (h.state === "approved" && h.dedupe_key !== key) {
          await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${MSG.whyMoved()},
                           meta = meta || '{"removedBy":"system"}'::jsonb
                     WHERE id = ${h.id} AND state = 'approved'`;
          n++;
        }
      }
      const wantMs = Date.parse(start) - hours * 3600000;
      const fits = hours > 0 && wantMs > Date.parse(iso(r.timed_at)) &&
        Date.parse(start) - Math.max(wantMs, nowMs) >= REMIND_TOO_LATE_MIN * 60000;
      const same = mineRows.find((h) => h.dedupe_key === key);
      if (!fits) {
        if (same && same.state === "approved") {
          await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${MSG.whyLate()},
                           meta = meta || '{"removedBy":"system"}'::jsonb
                     WHERE id = ${same.id} AND state = 'approved'`;
          n++;
        }
        continue;
      }
      const at = new Date(Math.max(wantMs, nowMs)).toISOString();
      if (same && same.state === "approved") {
        if (iso(same.send_after) !== at && Math.abs(Date.parse(iso(same.send_after)) - wantMs) > 60000) {
          await sql`UPDATE mail_outbox SET send_after = ${at}::timestamptz WHERE id = ${same.id} AND state = 'approved'`;
          n++;
        }
        continue;
      }
      if (same && same.state !== "removed") continue;
      if (await queueVolMail("vol_remind", { username: r.username, eventId: r.event_id, signupId: r.id, dedupe: key,
                                             sendAfter: at, meta: { startUtc: start, hours } })) n++;
    }
    return n;
  });
}

/* When the sweep above would next find something by the clock alone: the first active sign-up to come within
   REMIND_HORIZON_DAYS of its start, as milliseconds. Null with volunteer email off. A note that lets the sender's
   check skip the database is never trusted past it (mail.mjs › mailNextDue, netlify/lib/quiet.mjs). */
export async function volNextSweepAt() {
  const st = await volSettings();
  if (!st.mailOn) return null;
  const r = await sql`
    SELECT MIN(starts_at) AS at FROM vol_signups
     WHERE status = 'active' AND starts_at >= NOW() + (${REMIND_HORIZON_DAYS} || ' days')::interval`;
  return r[0] && r[0].at ? Date.parse(iso(r[0].at)) - REMIND_HORIZON_DAYS * 86400000 : null;
}

/* ---------- THE SENDER'S SIDE (called from mailTransport in netlify/actions/mail.mjs) ---------- */

/* Whether volunteer email may be handed to the sender that is asking, and if not, the one sentence that says what to
   do. The sender says which account it runs in (version 2 of tools/apps-script/mail-sender.gs); a sender that does
   not say is not trusted with these. */
export async function volMailGate(body) {
  const st = await volSettings();
  const account = String((body && body.account) || "").trim().toLowerCase();
  const version = Math.trunc(Number((body && body.version) || 1)) || 1;
  if (!st.mailOn) return { on: false, accountOk: false, account, version, reason: MSG.gateOff() };
  if (version < 2) return { on: true, accountOk: false, account, version, reason: MSG.gateVersion(version) };
  if (account !== VOL_SENDER) return { on: true, accountOk: false, account, version, reason: MSG.gateAccount(account || "an unknown account") };
  return { on: true, accountOk: true, account, version, reason: "" };
}
/* The same answer from the heartbeat the sender last left, for the Admin screens — with a check answered without the
   database laid over it (netlify/lib/quiet.mjs), so the account and the time are the latest the sender gave. */
async function gateFromHeartbeat() {
  const st = await volSettings();
  const hb = withBeat((await kvGet("mail_transport", null)) || {}, "lastCheckAt", await beatOf("mail"));
  if (!st.mailOn) return { on: false, sending: false, reason: MSG.gateOff(), account: hb.account || "", version: hb.version || 0, lastCheckAt: hb.lastCheckAt || "" };
  if (!hb.lastCheckAt) return { on: true, sending: false, reason: MSG.gateNever(), account: "", version: 0, lastCheckAt: "" };
  const g = await volMailGate({ account: hb.account, version: hb.version });
  return { on: true, sending: g.accountOk, reason: g.reason, account: hb.account || "", version: hb.version || 1,
           lastCheckAt: hb.lastCheckAt || "", quota: hb.quota === undefined ? null : hb.quota };
}

/* WHETHER ONE WAITING VOLUNTEER EMAIL MAY GO NOW: "" yes, "wait" not yet (the event's emails are paused, the event is
   hidden, or its times are being moved), or the reason it never will. */
function eligibility(o, g, setup, ev, nowIso, othersActive) {
  if (!setup) return MSG.whyNoEvent();
  if (!ev) return MSG.whyNoEvent();
  if (setup.config && setup.config.mailPaused) return "wait";
  if (ev.status === "withdrawn") return "wait";
  /* CF-2 — a cancelled or ended event never sends volunteer email of any kind. The close
     removes the waiting rows (volDropEventMail); this is the gate for a row queued any
     other way, or claimed in the same moment as the close. */
  if (ev.status === "cancelled" || ev.status === "ended") return MSG.whyEventClosed();
  const k = o.kind;
  if (k === "vol_message") return othersActive ? "" : MSG.whyNoLonger();
  if (!g) return MSG.whyCancelled();
  if (k === "vol_cancel") return g.startsAt > nowIso ? "" : MSG.whyStarted();
  if (isMoving(ev, setup)) return "wait";
  if (g.status !== "active") return MSG.whyCancelled();
  if (g.startsAt <= nowIso) return MSG.whyStarted();
  if (k === "vol_remind" && (o.meta || {}).startUtc !== g.startsAt) return MSG.whyMoved();
  return "";
}
async function contextFor(rows) {
  const sids = [...new Set(rows.map((o) => o.ref_signup).filter(Boolean))];
  const eids = [...new Set(rows.map((o) => o.ref_event).filter(Boolean))];
  const signups = new Map();
  if (sids.length) for (const r of await sql`SELECT * FROM vol_signups WHERE id = ANY(${sids})`) signups.set(r.id, rowSignup(r));
  const setups = new Map();
  if (eids.length) for (const r of await sql`SELECT * FROM vol_setups WHERE event_id = ANY(${eids})`) setups.set(r.event_id, rowSetup(r));
  const events = await eventNames(eids);
  const holders = new Set();
  if (eids.length) {
    for (const r of await sql`SELECT DISTINCT event_id, username FROM vol_signups WHERE status = 'active' AND event_id = ANY(${eids})`) {
      holders.add(r.event_id + "\u0000" + r.username);
    }
  }
  return { signups, setups, events, holders };
}
async function removeWithReason(id, why, lease) {
  return lease
    ? sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                 meta = meta || '{"removedBy":"system"}'::jsonb
           WHERE id = ${id} AND lease = ${lease} AND state = 'sending'`
    : sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                 meta = meta || '{"removedBy":"system"}'::jsonb
           WHERE id = ${id} AND state = 'approved'`;
}
/* The waiting volunteer emails that may go now, up to `max`, their ids. Those that never will are taken out on the way,
   each with its reason. Called by the sender's check and claim, never by a person. */
export async function volClaimable(max) {
  await volSweepReminders();
  return asMaintenance(async () => {
    const rows = await sql`
      SELECT id, kind, username, ref_event, ref_signup, meta FROM mail_outbox
       WHERE state = 'approved' AND send_after <= NOW() AND left(kind, 4) = 'vol_' AND held_at IS NULL
       ORDER BY send_after, id
       LIMIT ${Math.max(1, max) * 5}`;
    if (!rows.length) return [];
    const ctx = await contextFor(rows);
    const nowIso = new Date().toISOString();
    const out = [];
    for (const o of rows) {
      const why = eligibility(o, ctx.signups.get(o.ref_signup), ctx.setups.get(o.ref_event), ctx.events.get(o.ref_event),
                              nowIso, ctx.holders.has(o.ref_event + "\u0000" + o.username));
      if (why === "wait") continue;
      if (why) { await removeWithReason(o.id, why, ""); continue; }
      if (out.length < max) out.push(o.id);
    }
    return out;
  });
}
/* The data an email is drawn from, as things stand. */
async function mailData(o, ctx, names, contacts) {
  const g = ctx.signups.get(o.ref_signup) || null;
  const setup = ctx.setups.get(o.ref_event) || null;
  const ev = ctx.events.get(o.ref_event) || {};
  const hit = g && setup ? findShift(setup.config, g.roleId, g.shiftId) : null;
  const role = hit ? hit.role : { name: g ? g.roleName : "" };
  const contact = contacts.get(o.ref_event) || { name: "", address: "" };
  return {
    person: { name: names.get(o.username) || "" },
    event: { id: o.ref_event, name: ev.name || "", date: ev.date || "", endDate: ev.endDate || "", location: ev.location || "" },
    role: { name: role.name || "", duties: role.duties || "", instructions: role.instructions || "", eligibility: role.eligibility || "" },
    slot: g ? { date: g.date, start: g.start, endDate: g.endDate, end: g.end, minutes: g.minutes, label: hit ? hit.shift.label : "",
                startsAt: g.startsAt, endsAt: g.endsAt } : {},
    setup: { instructions: setup ? setup.config.instructions || "" : "", meetAt: setup ? setup.config.meetAt || "" : "",
             contactName: contact.name, contactAddress: contact.address },
    was: (o.meta || {}).was || null, reason: (o.meta || {}).reason || "", remindHours: (o.meta || {}).hours,
  };
}
/* THE CLAIMED VOLUNTEER EMAILS, DRAWN. A confirmation, change, cancellation or reminder is drawn now, from the sign-up
   as it stands, and the words are written onto the row under the claim's lease — so what Admin shows, and what the
   sender looks for in its Sent folder if a run stops, is exactly what went. A director's message was drawn and frozen
   when it was sent and is handed over as it is. One that has stopped being true since it was chosen is taken out.
   Answers a Map of id -> { subject, html, body } for every row that may go. */
export async function volRenderClaimed(rows, lease) {
  const out = new Map();
  if (!rows.length) return out;
  const ctx = await contextFor(rows);
  const names = await nameMap(rows.map((o) => o.username));
  const contacts = new Map();
  for (const eid of new Set(rows.map((o) => o.ref_event))) contacts.set(eid, await contactOf(ctx.setups.get(eid), ctx.events.get(eid)));
  const words = await volWords();
  const nowIso = new Date().toISOString();
  for (const o of rows) {
    const why = eligibility(o, ctx.signups.get(o.ref_signup), ctx.setups.get(o.ref_event), ctx.events.get(o.ref_event),
                            nowIso, ctx.holders.has(o.ref_event + "\u0000" + o.username));
    if (why) {
      if (why === "wait") {
        await sql`UPDATE mail_outbox SET state = 'approved', lease = '', lease_until = NULL, tries = GREATEST(tries - 1, 0)
                   WHERE id = ${o.id} AND lease = ${lease} AND state = 'sending'`;
      } else {
        await removeWithReason(o.id, why, lease);
      }
      continue;
    }
    if (o.kind === "vol_message") { out.set(o.id, { subject: o.subject, html: o.html, body: o.body }); continue; }
    const m = volMailRender(o.kind, await mailData(o, ctx, names, contacts), { words });
    await sql`UPDATE mail_outbox SET subject = ${m.subject}, html = ${m.html}, body = ${m.text}
               WHERE id = ${o.id} AND lease = ${lease}`;
    out.set(o.id, { subject: m.subject, html: m.html, body: m.text });
  }
  return out;
}
/* What a waiting or sent volunteer email says: the stored words once it has been drawn, otherwise drawn now. */
async function mailPreview(o) {
  if (o.html) return { subject: o.subject, html: o.html, text: o.body };
  const ctx = await contextFor([o]);
  const names = await nameMap([o.username]);
  const contacts = new Map([[o.ref_event, await contactOf(ctx.setups.get(o.ref_event), ctx.events.get(o.ref_event))]]);
  return volMailRender(o.kind, await mailData(o, ctx, names, contacts), { words: await volWords() });
}
/* The five states Admin shows, from the outbox's six. */
function mailStatus(o, nowIso) {
  if (o.state === "approved") return iso(o.send_after) > nowIso ? "scheduled" : "queued";
  if (o.state === "sending") return o.error || (o.lease_until && iso(o.lease_until) < nowIso) ? "uncertain" : "sending";
  if (o.state === "sent") return "sent";
  if (o.state === "failed") return "failed";
  return "cancelled";
}
function mailShape(o, nowIso, names) {
  return { id: o.id, kind: o.kind, signupId: o.ref_signup || "", eventId: o.ref_event || "", name: names.get(o.username) || "",
           to: o.username, status: mailStatus(o, nowIso), subject: o.subject || "", sendAfter: iso(o.send_after),
           sentAt: iso(o.sent_at), tries: Number(o.tries || 0), error: o.error || "", createdAt: iso(o.created_at) };
}

/* ================================================================== SAVING A SETUP ================================ */

/* WHAT A SAVE WOULD DO, before anything is written. `ev` is the event as it will be after the save; `current` the setup
   row (or null); `draft` the setup the editor sent (or null to keep the current one and only follow the event's new
   times). Answers { problem } | { confirm, preview } | { plan }. Nothing is ever dropped: a time that still has people
   on it cannot be removed here, a sign-up whose time moves is moved and named, and a lower limit leaves everybody
   where they are and lets nobody new in until there is room. */
async function planSetup(ev, current, draft, active, opts) {
  let config;
  if (draft) {
    const c = volCleanSetup(draft, mint);
    if (c.problem) return { problem: problemWords(c, draft.roles) };
    config = c.setup;
    if (config.contact) {
      const rows = await sql`SELECT 1 FROM people WHERE username = ${config.contact} AND active`;
      if (!rows.length) return { problem: MSG.contact() };
    }
  } else {
    config = { ...current.config };
  }
  const bad = volCheckAgainst(config.roles, ev);
  if (bad) return { problem: problemWords(bad, config.roles) };
  config.anchor = volEventTimes(ev);
  const before = current ? anchored(ev, current) : null;
  const moves = [], over = [];
  const byShift = new Map();
  for (const g of active) {
    const now = findShift(config, g.roleId, g.shiftId) || findShift(config, "", g.shiftId);
    if (!now) {
      const was = current ? findShift(current.config, g.roleId, g.shiftId) : null;
      const n = active.filter((x) => x.shiftId === g.shiftId).length;
      return { problem: MSG.inUse(was ? was.role.name : g.roleName, n === 1 ? "1 person" : n + " people") };
    }
    const oldHit = current ? findShift(current.config, g.roleId, g.shiftId) : null;
    const oldRes = oldHit ? volResolveShift(oldHit.shift, before) : null;
    const newRes = volResolveShift(now.shift, ev);
    let next = { startsAt: g.startsAt, endsAt: g.endsAt, date: g.date, start: g.start, endDate: g.endDate, end: g.end, changed: false, squeezed: false };
    const shapeChanged = !oldRes || oldRes.problem || oldRes.startsAt !== newRes.startsAt || oldRes.endsAt !== newRes.endsAt ||
      (oldHit && oldHit.shift.kind !== now.shift.kind);
    if (shapeChanged || volFitProblem(now.shift, newRes, g.startsAt, g.endsAt)) {
      next = volRealign(now.shift, oldRes && !oldRes.problem ? oldRes : newRes, newRes, g);
    }
    const roleChanged = now.role.name !== g.roleName || now.role.id !== g.roleId;
    if (next.changed || roleChanged || next.squeezed) {
      moves.push({ id: g.id, username: g.username, roleId: now.role.id, roleName: now.role.name, shiftId: now.shift.id,
                   from: was(g), to: { roleName: now.role.name, date: next.date, start: next.start, endDate: next.endDate, end: next.end },
                   startsAt: next.startsAt, endsAt: next.endsAt, squeezed: next.squeezed, timesChanged: next.changed });
    }
    if (!byShift.has(now.shift.id)) byShift.set(now.shift.id, { hit: now, res: newRes, list: [] });
    byShift.get(now.shift.id).list.push({ id: g.id, startsAt: next.startsAt, endsAt: next.endsAt });
  }
  const limits = [];
  for (const r of config.roles) {
    for (const sh of r.shifts) {
      const old = current ? findShift(current.config, r.id, sh.id) : null;
      if (old && old.shift.capacity !== sh.capacity) limits.push({ roleName: r.name, shiftId: sh.id, label: sh.label, from: old.shift.capacity, to: sh.capacity });
      const b = byShift.get(sh.id);
      if (!b || sh.capacity === null) continue;
      const peak = volPeak(b.list, b.res.startsAt, b.res.endsAt, "");
      if (peak > sh.capacity) over.push({ roleName: r.name, label: sh.label, capacity: sh.capacity, peak });
    }
  }
  /* A cancelled sign-up stays cancelled through an edit of its event; only Open in the staffing view reopens it. */
  const state = opts.state || (!current || current.state === "off" ? "open" : current.state);
  const plan = { config, state, moves, over, limits };
  const needs = moves.length > 0 || over.length > 0;
  if (needs && !opts.confirm) return { confirm: true, preview: await previewOf(plan, current) };
  if (needs && current && Number(opts.baseSrev) !== current.srev) return { confirm: true, stale: true, preview: await previewOf(plan, current) };
  return { plan };
}
async function previewOf(plan, current) {
  const names = await nameMap(plan.moves.map((m) => m.username));
  return {
    baseSrev: current ? current.srev : 0,
    moves: plan.moves.map((m) => ({ id: m.id, name: names.get(m.username) || "", from: m.from, to: m.to, squeezed: m.squeezed })),
    over: plan.over,
  };
}
function problemWords(p, roles) {
  const r = Array.isArray(roles) && p.role !== undefined && roles[p.role] ? mailOneLine(roles[p.role].name) : "";
  return MSG.problem(p.problem, r || fmt("srv:vol:a-role", "A role"));
}
/* WRITE IT, in one statement: the setup (only if nobody saved it, and nobody signed up or left, since it was read),
   every moved sign-up, and the audit lines. Answers { ok, rev, srev, moved: [sign-up rows] } or { stale }. */
async function commitSetup(eventId, current, plan, actor) {
  const audit = [];
  if (!current) audit.push({ s: "", a: "setup", d: { roles: plan.config.roles.length, preset: plan.config.preset } });
  else audit.push({ s: "", a: "setup", d: { roles: plan.config.roles.length, state: plan.state, was: current.state } });
  for (const l of plan.limits) audit.push({ s: "", a: "limit", d: l });
  for (const m of plan.moves) audit.push({ s: m.id, a: "move", d: { from: m.from, to: m.to, squeezed: m.squeezed } });
  const moves = plan.moves.map((m) => {
    const a = volLocal(m.startsAt), b = volLocal(m.endsAt);
    return { id: m.id, role: m.roleId, rn: m.roleName, sh: m.shiftId, s: m.startsAt, e: m.endsAt, d: a.date, st: a.time, ed: b.date, et: b.time };
  });
  const cfg = JSON.stringify(plan.config);
  if (!current) {
    const rows = await sql`
      WITH s AS (INSERT INTO vol_setups (event_id, state, config, created_by, updated_by)
                 VALUES (${eventId}, ${plan.state}, ${cfg}::jsonb, ${actor}, ${actor})
                 ON CONFLICT (event_id) DO NOTHING
                 RETURNING rev, srev),
           a AS (INSERT INTO vol_audit (event_id, signup_id, actor, action, detail)
                 SELECT ${eventId}, x.s, ${actor}, x.a, x.d
                   FROM jsonb_to_recordset(${JSON.stringify(audit)}::jsonb) AS x(s text, a text, d jsonb)
                  WHERE EXISTS (SELECT 1 FROM s)
                 RETURNING 1)
      SELECT rev, srev FROM s`;
    return rows.length ? { ok: true, rev: Number(rows[0].rev), srev: Number(rows[0].srev), moved: [] } : { stale: true };
  }
  const rows = await sql`
    WITH s AS (UPDATE vol_setups
                  SET config = ${cfg}::jsonb, state = ${plan.state}, rev = rev + 1,
                      srev = srev + ${moves.length ? 1 : 0}, updated_by = ${actor}, updated_at = NOW()
                WHERE event_id = ${eventId} AND rev = ${current.rev} AND srev = ${current.srev}
                RETURNING rev, srev),
         m AS (UPDATE vol_signups g
                  SET role_id = x.role, role_name = x.rn, shift_id = x.sh, starts_at = x.s, ends_at = x.e, date = x.d,
                      start_time = x.st, end_date = x.ed, end_time = x.et,
                      timed_at = CASE WHEN g.starts_at = x.s THEN g.timed_at ELSE NOW() END,
                      updated_by = ${actor}, updated_at = NOW()
                 FROM jsonb_to_recordset(${JSON.stringify(moves)}::jsonb)
                      AS x(id text, role text, rn text, sh text, s timestamptz, e timestamptz, d text, st text, ed text, et text)
                WHERE g.id = x.id AND g.status = 'active' AND EXISTS (SELECT 1 FROM s)
                RETURNING g.*),
         a AS (INSERT INTO vol_audit (event_id, signup_id, actor, action, detail)
               SELECT ${eventId}, x.s, ${actor}, x.a, x.d
                 FROM jsonb_to_recordset(${JSON.stringify(audit)}::jsonb) AS x(s text, a text, d jsonb)
                WHERE EXISTS (SELECT 1 FROM s)
               RETURNING 1)
    SELECT (SELECT rev FROM s) AS rev, (SELECT srev FROM s) AS srev,
           COALESCE((SELECT json_agg(m.*) FROM m), '[]'::json) AS moved`;
  const r = rows[0] || {};
  if (r.rev === null || r.rev === undefined) return { stale: true };
  const moved = (typeof r.moved === "string" ? JSON.parse(r.moved) : r.moved || []).map((x) => rowSignup(x));
  return { ok: true, rev: Number(r.rev), srev: Number(r.srev), moved };
}
async function afterCommit(eventId, plan, moved, actor) {
  const byId = new Map(plan.moves.map((m) => [m.id, m]));
  let mail = "none";
  for (const g of moved) {
    const m = byId.get(g.id);
    mail = await safely(() => mailChange(g, m ? m.from : was(g), actor));
  }
  await safely(() => volSweepReminders(eventId));
  return mail;
}

/* ---------- THE EVENT EDITOR'S HALF (called from adminSaveEvent in netlify/actions/events.mjs) ----------
   `vol` is what the editor sent about sign-ups: { mode: "volunteer" | "link" | "none", setup, confirm, baseSrev } or
   nothing (an editor or a script that only knows the event — its times may still have moved somebody). Checked BEFORE
   the event is saved, so a refusal or a question saves nothing at all. Answers { refuse } or { plan, current, mode }. */
export async function volBeforeSave(saved, existing, vol) {
  const current = existing ? await setupRow(saved.id) : null;
  const v = vol && typeof vol === "object" ? vol : null;
  const mode = v ? (v.mode === "volunteer" ? "volunteer" : v.mode === "link" || v.mode === "none" ? "other" : "") : "";
  const live = current && current.state !== "off";
  if (mode === "other" || (!mode && !live)) {
    if (live && current.state !== "cancelled") {
      const n = (await sql`SELECT COUNT(*)::int AS n FROM vol_signups WHERE event_id = ${saved.id} AND status = 'active'`)[0].n;
      if (n) return { refuse: no(MSG.offInUse(n === 1 ? "1 person is" : n + " people are")) };
    }
    return { mode: live ? "off" : "", current };
  }
  const active = current ? await signupsOf(saved.id, true) : [];
  const draft = mode === "volunteer" ? (v.setup || {}) : null;
  const p = await planSetup(saved, current, draft, active, { confirm: !!(v && v.confirm), baseSrev: v ? v.baseSrev : -1 });
  if (p.problem) return { refuse: no(p.problem) };
  if (p.confirm) return { refuse: no(p.stale ? MSG.stale() : MSG.confirmMove(), { volConfirm: p.preview }) };
  return { mode: "volunteer", current, plan: p.plan };
}
/* After the event is saved. A save the sign-ups raced is reported, and the setup shows as Moving until a director
   applies the new times from the staffing view — the event is never left half-saved without saying so. */
export async function volAfterSave(saved, before, actor) {
  if (!before || !before.mode) return {};
  if (before.mode === "off") {
    await sql`
      WITH s AS (UPDATE vol_setups SET state = 'off', rev = rev + 1, updated_by = ${actor}, updated_at = NOW()
                  WHERE event_id = ${saved.id} AND state <> 'off' RETURNING event_id)
      INSERT INTO vol_audit (event_id, actor, action, detail)
      SELECT event_id, ${actor}, 'state', '{"to":"off"}'::jsonb FROM s`;
    return {};
  }
  const res = await commitSetup(saved.id, before.current, before.plan, actor);
  if (res.stale) return { volWarning: MSG.stale() };
  await afterCommit(saved.id, before.plan, res.moved, actor);
  return {};
}

/* ---------- WHOLE-LIST REPLACES: THE SIGN-UPS FOLLOW (C-6, his ruling of 13 November 2026) ----------
   `replaceAllEvents` writes the whole events list in one statement and knows nothing of vol_setups —
   that silence was the defect: a file import, an events rollback, a whole-site rollback or a backup
   restore moved an event's times and left its setup anchored where it was, so the event read as
   MOVING, the member's own view kept the old time, new sign-ups were refused and nobody was told
   (audit rows R2 and C17, both PROVEN in a rig). The single-event save was never broken: it plans
   through volBeforeSave above. What follows is the same planning, run by the four whole-list writers
   after their write, beside their hiringEventChanged loop:
     · volReplaceImpact(before, after) — READ-ONLY. What a replace WOULD do to sign-ups, for the
       Bulk Add and rollback previews: which events' sign-ups follow to the new times, which cannot
       follow on their own and stay paused (Moving) until a director applies the new times in
       Staffing, and which events leave the list with people still signed up.
     · volReconcileAfterReplace(actor) — THE WRITE. Re-reads the list as it now stands and settles
       every setup against it: follow where the plan applies, retire where the event is gone, and
       leave Moving — reported, never silent — where the plan cannot be applied automatically.
   A follow NEVER changes a setup's state: planSetup is always handed the state the setup already
   has, so a switched-off or cancelled setup is re-anchored as it stands and nothing reopens.
   A setup nobody can feel (cancelled or off, with nobody signed up) is still re-anchored or
   retired, so the record stays honest; it is only the REPORT that leaves it out, because a
   preview line about a change nobody experiences teaches people to skip the lines that matter. */
async function setupsAll() {
  return (await sql`SELECT * FROM vol_setups ORDER BY event_id`).map(rowSetup);
}
function volFelt(setup, active) {
  return active.length > 0 || setup.state === "open" || setup.state === "closed";
}

export async function volReplaceImpact(before, after) {
  const follows = [], pauses = [], removed = [];
  const setups = await setupsAll();
  if (!setups.length) return { follows, pauses, removed };
  const wasById = new Map((before || []).map((e) => [String(e.id), e]));
  const isById = new Map((after || []).map((e) => [String(e.id), e]));
  for (const s of setups) {
    const ev = isById.get(String(s.eventId));
    const active = await signupsOf(s.eventId, true);
    if (!ev) {
      if ((s.state !== "cancelled" || active.length) && volFelt(s, active)) {
        removed.push({ id: s.eventId, name: (wasById.get(String(s.eventId)) || {}).name || s.eventId, people: active.length });
      }
      continue;
    }
    if (!isMoving(ev, s)) continue;
    const p = await planSetup(ev, s, null, active, { confirm: true, baseSrev: s.srev, state: s.state });
    if (!volFelt(s, active)) continue;
    if (p.plan) follows.push({ id: s.eventId, name: ev.name || s.eventId, people: active.length, moved: p.plan.moves.length });
    else pauses.push({ id: s.eventId, name: ev.name || s.eventId, people: active.length });
  }
  return { follows, pauses, removed };
}

export async function volReconcileAfterReplace(actor) {
  const events = await readEvents();
  const byId = new Map((events || []).map((e) => [String(e.id), e]));
  const followed = [], paused = [], retired = [];
  for (const s of await setupsAll()) {
    const ev = byId.get(String(s.eventId));
    const active = await signupsOf(s.eventId, true);
    if (!ev) {
      /* THE EVENT IS GONE: the setup is retired exactly as adminVolState's cancel retires one —
         the setup cancelled, every active sign-up removed with the event as the reason, one audit
         line, and each person told. A setup already cancelled with nobody on it is left alone. */
      if (s.state === "cancelled" && !active.length) continue;
      const done = await sql`
        WITH t AS (UPDATE vol_setups SET state = 'cancelled', rev = rev + 1, srev = srev + 1, updated_by = ${actor},
                          updated_at = NOW()
                    WHERE event_id = ${s.eventId} RETURNING event_id),
             g AS (UPDATE vol_signups
                      SET status = 'removed', ended_by = ${actor}, ended_at = NOW(), end_reason = 'event',
                          updated_by = ${actor}, updated_at = NOW()
                    WHERE event_id = ${s.eventId} AND status = 'active' AND EXISTS (SELECT 1 FROM t)
                    RETURNING *),
             a AS (INSERT INTO vol_audit (event_id, actor, action, detail)
                   SELECT event_id, ${actor}, 'state',
                          jsonb_build_object('from', ${s.state}::text, 'to', 'cancelled', 'removed', (SELECT COUNT(*) FROM g))
                     FROM t RETURNING 1)
        SELECT * FROM g`;
      for (const r of done) await safely(() => mailCancel(rowSignup(r), "event", actor));
      if (volFelt(s, active)) retired.push({ id: s.eventId, name: s.eventId, removed: done.length });
      continue;
    }
    if (!isMoving(ev, s)) continue;
    const p = await planSetup(ev, s, null, active, { confirm: true, baseSrev: s.srev, state: s.state });
    if (!p.plan) {
      /* The shifts cannot be placed against the new times on their own (planSetup's problem), or
         the plan could not be formed: the setup stays MOVING — the deliberate freeze, resolved by
         a director applying the new times in Staffing — and the caller reports it. */
      if (volFelt(s, active)) paused.push({ id: s.eventId, name: ev.name || s.eventId, people: active.length });
      continue;
    }
    const res = await commitSetup(s.eventId, s, p.plan, actor);
    if (res.stale) {
      if (volFelt(s, active)) paused.push({ id: s.eventId, name: ev.name || s.eventId, people: active.length });
      continue;
    }
    await afterCommit(s.eventId, p.plan, res.moved, actor);
    if (volFelt(s, active)) followed.push({ id: s.eventId, name: ev.name || s.eventId, moved: res.moved.length });
  }
  return { followed, paused, retired };
}
/* A COPY OF AN EVENT takes its volunteer roles and times, placed against the copy's own date, and none of its sign-ups.
   Dates written as dates (when sign-ups open or close) move by as many days as the event did. */
export async function volCopySetup(src, copy, actor) {
  const s = await setupRow(src.id);
  if (!s || s.state === "off" || s.state === "cancelled") return;
  const gap = volIsDate(src.date) && volIsDate(copy.date) ? volDayGap(src.date, copy.date) : 0;
  const config = { ...s.config, anchor: volEventTimes(copy), mailPaused: false };
  /* A copy's shifts get ids of their own: a sign-up names one event's shift. Twin: mockVolCopySetup. */
  config.roles = (config.roles || []).map((r) => ({ ...r, shifts: (r.shifts || []).map((sh) => ({ ...sh, id: mint("s") })) }));
  if (config.opensDate) config.opensDate = volAddDays(config.opensDate, gap);
  if (config.closesDate) config.closesDate = volAddDays(config.closesDate, gap);
  await sql`
    WITH s AS (INSERT INTO vol_setups (event_id, state, config, created_by, updated_by)
               VALUES (${copy.id}, 'open', ${JSON.stringify(config)}::jsonb, ${actor}, ${actor})
               ON CONFLICT (event_id) DO NOTHING RETURNING event_id)
    INSERT INTO vol_audit (event_id, actor, action, detail)
    SELECT event_id, ${actor}, 'setup', ${JSON.stringify({ copiedFrom: src.id })}::jsonb FROM s`;
}
/* Whether an event takes its own sign-ups (Sign-Ups Full is then the sign-ups' to say). */
export async function volIsLive(eventId) {
  const s = await setupRow(eventId);
  return !!s && s.state !== "off";
}
/* A LINE PER EVENT for the events list: what its card says. Only events with their own sign-up get one. */
export async function volSummaries(events, username) {
  const ids = (events || []).map((e) => e.id);
  const out = {};
  if (!ids.length) return out;
  const setups = (await sql`SELECT * FROM vol_setups WHERE event_id = ANY(${ids}) AND state <> 'off'`).map(rowSetup);
  if (!setups.length) return out;
  const act = (await sql`
    SELECT * FROM vol_signups WHERE status = 'active' AND event_id = ANY(${setups.map((s) => s.eventId)})`).map(rowSignup);
  const byEvent = new Map(events.map((e) => [e.id, e]));
  const nowIso = new Date().toISOString();
  for (const s of setups) {
    const ev = byEvent.get(s.eventId);
    const here = act.filter((g) => g.eventId === s.eventId);
    const aev = anchored(ev, s);
    let room = false, places = 0, unlimited = false;
    for (const r of s.config.roles || []) {
      for (const sh of r.shifts || []) {
        const res = volResolveShift(sh, aev);
        if (res.problem) continue;
        const list = here.filter((g) => g.shiftId === sh.id);
        if (hasRoom(sh, res, list)) room = true;
        if (sh.capacity === null) unlimited = true;
        else places += Math.max(0, sh.capacity - volPeak(list, res.startsAt, res.endsAt, ""));
      }
    }
    out[s.eventId] = { state: s.state, window: windowOf(s, ev, nowIso), room, left: unlimited ? null : places,
                       mine: here.filter((g) => g.username === username).length };
  }
  return out;
}

/* ================================================================== THE STAFFING VIEW ============================= */

async function staffingPayload(eventId, session) {
  const setup = await setupRow(eventId);
  if (!setup) return no(MSG.noSignup());
  await safely(() => volSweepReminders(eventId));
  const ev = (await readEventOne(eventId)) || null;
  const all = await signupsOf(eventId, false);
  const active = all.filter((g) => g.status === "active");
  const contact = await contactOf(setup, ev);
  const names = await nameMap(all.map((g) => g.username).concat(all.map((g) => g.endedBy)));
  const settings = await volSettings();
  const nowIso = new Date().toISOString();
  const roles = layout(setup, ev || {}, active, names, session.u, true);
  const auditRows = await sql`
    SELECT a.*, COALESCE(p.name, '') AS who FROM vol_audit a LEFT JOIN people p ON p.username = a.actor
     WHERE a.event_id = ${eventId} ORDER BY a.at DESC, a.id DESC LIMIT 200`;
  const mailRows = await sql`
    SELECT id, kind, username, ref_event, ref_signup, state, subject, send_after, sent_at, tries, error, lease_until, created_at
      FROM mail_outbox WHERE ref_event = ${eventId} ORDER BY created_at DESC, id LIMIT 500`;
  const mailNames = await nameMap(mailRows.map((o) => o.username));
  let move = null;
  if (ev && isMoving(ev, setup)) {
    const p = await planSetup(ev, setup, null, active, { confirm: false });
    move = p.problem ? { problem: p.problem } : { preview: p.preview || { baseSrev: setup.srev, moves: [], over: [] } };
  }
  return ok({
    event: ev ? { id: ev.id, name: ev.name || "", date: ev.date || "", endDate: ev.endDate || "", start: ev.start || "",
                  end: ev.end || "", location: ev.location || "", status: ev.status || "" } : { id: eventId, name: "", gone: true },
    setup: { ...setup.config, state: setup.state, rev: setup.rev, srev: setup.srev, window: ev ? windowOf(setup, ev, nowIso) : "closed",
             contactName: contact.name, contactAddress: contact.address,
             reminderEffective: effectiveRemind(setup, settings), opensAt: volOpensAt(setup.config),
             closesAt: ev ? volClosesAt(setup.config, anchored(ev, setup)) : "" },
    roles, move,
    ended: all.filter((g) => g.status !== "active").map((g) => ({
      id: g.id, name: names.get(g.username) || "", username: g.username, roleName: g.roleName, date: g.date, start: g.start,
      endDate: g.endDate, end: g.end, minutes: g.minutes, status: g.status, endedAt: g.endedAt,
      endedByName: names.get(g.endedBy) || "", endReason: g.endReason })),
    audit: auditRows.map((a) => ({ id: Number(a.id), signupId: a.signup_id, who: shownName(a.who || "") || a.actor,
                                   action: a.action, detail: a.detail || {}, at: iso(a.at) })),
    emails: mailRows.map((o) => mailShape(o, nowIso, mailNames)),
    gate: await gateFromHeartbeat(), backup: await backupStatus(),
    canMessage: await mayMessage(session.u, settings), now: nowIso,
  });
}
async function mayMessage(username, settings) {
  return (await isEmailOwner(username)) || settings.messagers.indexOf(String(username || "").toLowerCase()) !== -1;
}
/* As shown: a pull answered without the database (netlify/lib/quiet.mjs) leaves its time in Blobs, not in this row,
   and is laid over it, so a workbook answered that way is still seen to be running. */
async function backupStatus() {
  const v = withBeat((await kvGet("vol_backup", null)) || {}, "lastPullAt", await beatOf("backup"));
  const top = await sql`SELECT GREATEST((SELECT COALESCE(MAX(chg), 0) FROM vol_signups), (SELECT COALESCE(MAX(chg), 0) FROM vol_setups)) AS n`;
  const latest = Number((top[0] || {}).n || 0);
  const acked = Number(v.ackedUpTo || 0);
  /* `off` (sync-off.mjs, 10 December 2026): the panes read it and say the backup is
   * off — the word the setup view already prints for this state is "off" itself. */
  return { keySet: !!process.env.VOL_BACKUP_KEY, lastPullAt: v.lastPullAt || "", lastAckAt: v.lastAckAt || "",
           lastError: v.lastError || "", lastErrorAt: v.lastErrorAt || "", behind: Math.max(0, latest - acked) > 0,
           latest, acked, off: syncOff("backup") };
}
/* What Admin › Maintenance › Health shows about the workbook and the sender's account (netlify/actions/health.mjs): the
   Volunteer Email setup view's own reads. */
export async function backupHealthFacts() {
  return { backup: await backupStatus(), gate: await gateFromHeartbeat() };
}
/* The word the public Status page takes from a pull (netlify/lib/quiet.mjs › beat): a problem while the workbook's last
   reported problem stands (an acknowledgement clears it), or while changes wait and its last acknowledgement is older
   than OVERDUE_TURNS of its turns. */
async function workbookPub() {
  const b = await backupStatus();
  const late = b.behind && !!b.lastAckAt && Date.now() - Date.parse(b.lastAckAt) > OVERDUE_TURNS * EVERY_MIN.backup * 60000;
  return problemCurrent(b.lastError, b.lastErrorAt, b.lastAckAt) || late ? "problem" : "";
}
/* The router asks this too, before the database (XSEC-3, 25 October 2026; netlify/lib/ratelimit.mjs › SERVICE_BUCKETS). */
export function backupKeyOk(body) {
  const key = process.env.VOL_BACKUP_KEY || "";
  return !!key && sameHash(String(body.key || ""), key);
}
/* The page a pull asks for, the same whether it is answered from the database or from the note. */
function pullPage(body) {
  return { after: Math.max(0, Math.trunc(Number(body.after) || 0)),
           max: Math.max(1, Math.min(500, Math.trunc(Number(body.max) || 200))) };
}

/* THE WORKBOOK'S PICTURE OF AN EVENT — its Dashboard row and the top of its tab: the details, whether sign-up is open,
   the instructions, and the staffing counted the way the staffing view counts it (layout(), one copy): for each time,
   its places, how many are taken at the busiest moment, and how many are left. A place left is a staffing gap; a time
   with no limit has none. `ids` null is every setup, the most recently changed first, at most 500.
   `seen`, when given, collects the moments at which an open setup's window opens or closes: the only part of this
   picture that changes by the clock alone, so a note of it is never trusted past the next one (volBackup › events). */
/* WHY A SIGN-UP ENDED, in words, for the backup workbook's Reason Ended column. The three codes are the three
   statements that end one: volCancel ('self'), adminVolRemove ('director') and adminVolState's cancel ('event'). */
const ENDED_WORDS = { self: "Cancelled it themselves", director: "Taken off by a director",
                      event: "The event's sign-up was cancelled" };
async function backupEvents(ids, seen = null) {
  const when = (d, s, ed, e) => !volIsDate(d) ? "" : volDateWords(d) + (s ? ", " + volSpanWords(d, s, ed, e) : "");
  const rows = ids
    ? await sql`SELECT * FROM vol_setups WHERE event_id = ANY(${ids})`
    : await sql`SELECT * FROM vol_setups ORDER BY chg DESC LIMIT 500`;
  const setups = rows.map(rowSetup);
  const want = setups.map((s) => s.eventId);
  if (!want.length) return [];
  const evs = await eventNames(want);
  const all = (await sql`SELECT * FROM vol_signups WHERE event_id = ANY(${want})`).map(rowSignup);
  const nowIso = new Date().toISOString();
  const noNames = new Map();
  return setups.map((s) => {
    const ev = evs.get(s.eventId) || null;
    if (seen && ev && s.state === "open" && !isMoving(ev, s)) seen.push(volOpensAt(s.config || {}), volClosesAt(s.config || {}, anchored(ev, s)));
    const mine = all.filter((g) => g.eventId === s.eventId);
    const active = mine.filter((g) => g.status === "active");
    let places = 0, filled = 0, open = 0, unlimited = false;
    const staffing = layout(s, ev || {}, active, noNames, "", false).map((r) => ({
      name: r.name, eligibility: r.eligibility,
      times: r.shifts.map((sh) => {
        if (sh.capacity === null) unlimited = true;
        else if (!sh.problem) { places += sh.capacity; filled += Math.min(sh.capacity, sh.taken); open += sh.left; }
        return { label: sh.label, when: when(sh.date, sh.start, sh.endDate, sh.end),
                 date: sh.date || "", start: sh.start || "", endDate: sh.endDate || "", end: sh.end || "",
                 capacity: sh.capacity, taken: sh.taken, left: sh.left, problem: sh.problem ? String(sh.problem) : "" };
      }),
    }));
    const c = s.config || {};
    return { eventId: s.eventId, name: (ev && ev.name) || "", date: (ev && ev.date) || "", endDate: (ev && ev.endDate) || "",
             start: (ev && ev.start) || "", end: (ev && ev.end) || "", location: (ev && ev.location) || "",
             when: ev ? when(ev.date, ev.start, ev.endDate || ev.date, ev.end) : "", state: s.state, window: ev ? windowOf(s, ev, nowIso) : "gone", onSite: !!ev,
             instructions: c.instructions || "", meetAt: c.meetAt || "", contact: c.contact || "",
             signedUp: active.length, people: new Set(active.map((g) => g.username)).size,
             cancelled: mine.filter((g) => g.status === "cancelled").length,
             removed: mine.filter((g) => g.status === "removed").length,
             places, filled, open, unlimited, staffing, updatedAt: s.updatedAt };
  });
}

/* ================================================================== THE ROUTES ==================================== */

/* One place, under the lock (migration 031's vol_place), and its audit line in the same statement. */
async function place(o) {
  const detail = JSON.stringify({ roleId: o.roleId, shiftId: o.shiftId, roleName: o.roleName, startsAt: o.s, endsAt: o.e,
                                  ...(o.replace ? { replaced: o.replace } : {}) });
  const a = volLocal(o.s), b = volLocal(o.e);
  const rows = await sql`
    WITH p AS (SELECT * FROM vol_place(${o.eventId}::text, ${o.rev}::int, ${o.id}::text, ${o.replace}::text,
                                       ${o.roleId}::text, ${o.roleName}::text, ${o.shiftId}::text, ${o.cap}::int,
                                       ${o.user}::text, ${o.actor}::text, ${a.date}::text, ${a.time}::text,
                                       ${b.date}::text, ${b.time}::text, ${o.s}::timestamptz, ${o.e}::timestamptz,
                                       ${o.key}::text)),
         a AS (INSERT INTO vol_audit (event_id, signup_id, actor, action, detail)
               SELECT ${o.eventId}, p.signup_id, ${o.actor}, ${o.replace ? "change" : "signup"},
                      ${detail}::jsonb || jsonb_build_object('was', p.was)
                 FROM p WHERE p.status = 'ok'
               RETURNING 1)
    SELECT p.status, p.signup_id, p.srev, p.peak, p.was FROM p`;
  return rows[0] || { status: "closed" };
}

export const volunteerRoutes = {
  /* ---------- volEvent · tier `user` ----------
     One event's sign-up as a member sees it: the roles, each time with its places left, the names of the people on it,
     the member's own sign-ups with when they can still change them, and their other sign-ups at the same time. */
  volEvent: {
    tier: "user",
    async run({ body, session }) {
      const ev = await visibleEvent(body.id, session);
      if (!ev) return no(MSG.noEvent());
      const setup = await setupRow(ev.id);
      if (!setup || setup.state === "off") return no(MSG.noSignup());
      return ok(await memberPayload(ev, setup, session));
    },
  },

  /* ---------- volSignUp · tier `user` ----------
     Take a place, or move one's own (`replaceId`). The person is the session's; the times are the shift's (fixed) or
     the member's choice inside the window on the quarter hour (flexible). An overlap with another of their own
     sign-ups is answered `needConfirm: "overlap"` until they confirm; the same shift twice at once is refused. A second
     press with the same `key` is the first press. If a director saved the setup in between, it is read again once. */
  volSignUp: {
    tier: "user",
    async run({ body, session }) {
      const key = REQ_KEY_RE.test(String(body.key || "")) ? String(body.key) : "";
      const replace = SIGNUP_ID_RE.test(String(body.replaceId || "")) ? String(body.replaceId) : "";
      for (let attempt = 0; attempt < 2; attempt++) {
        const ev = await visibleEvent(body.id, session);
        if (!ev) return no(MSG.noEvent());
        const setup = await setupRow(ev.id);
        if (!setup || setup.state === "off") return no(MSG.noSignup());
        const nowIso = new Date().toISOString();
        const win = windowOf(setup, ev, nowIso);
        if (win !== "open") return no(windowRefusal(win, setup, ev));
        const hit = findShift(setup.config, String(body.roleId || ""), String(body.shiftId || ""));
        if (!hit) return no(MSG.noShift());
        const res = volResolveShift(hit.shift, anchored(ev, setup));
        if (res.problem) return no(MSG.noShift());
        let s = res.startsAt, e = res.endsAt;
        if (hit.shift.kind === "flex") {
          const a = Date.parse(String(body.startsAt || "")), b = Date.parse(String(body.endsAt || ""));
          s = isNaN(a) ? "" : new Date(a).toISOString(); e = isNaN(b) ? "" : new Date(b).toISOString();
        }
        const fit = volFitProblem(hit.shift, res, s, e);
        if (fit === "order") return no(MSG.order());
        if (fit === "fixed") return no(MSG.fixed());
        if (fit === "outside") return no(MSG.outside(volTimeWords(res.start), volTimeWords(res.end)));
        if (fit === "step") return no(MSG.step());
        if (fit === "short") return no(MSG.short(volDuration(hit.shift.minStay || VOL_STEP)));
        if (s <= nowIso) return no(MSG.started());
        let before = null;
        if (replace) {
          const rows = await sql`SELECT * FROM vol_signups WHERE id = ${replace}`;
          const old = rows.length ? rowSignup(rows[0]) : null;
          if (!old || old.username !== session.u || old.status !== "active" || old.eventId !== ev.id) return no(MSG.gone());
          if (old.startsAt <= nowIso) return no(MSG.begun());
          if (nowIso >= volCutoffAt(setup.config, old.startsAt)) return no(MSG.cutoff((await contactOf(setup, ev)).name || "the volunteer contact"));
          before = was(old);
        }
        if (!body.acceptOverlap) {
          const clash = (await sql`
            SELECT * FROM vol_signups
             WHERE username = ${session.u} AND status = 'active' AND id <> ${replace}
               AND starts_at < ${e}::timestamptz AND ends_at > ${s}::timestamptz
               AND NOT (event_id = ${ev.id} AND shift_id = ${hit.shift.id})`).map(rowSignup);
          if (clash.length) {
            const evs = await eventNames(clash.map((g) => g.eventId));
            return no(MSG.overlap(), { needConfirm: "overlap", overlaps: clash.map((g) => ({
              eventName: (evs.get(g.eventId) || {}).name || "", roleName: g.roleName, date: g.date, start: g.start,
              endDate: g.endDate, end: g.end })) });
          }
        }
        const r = await place({ eventId: ev.id, rev: setup.rev, id: "vs-" + shortId(12), replace, roleId: hit.role.id,
                                roleName: hit.role.name, shiftId: hit.shift.id, cap: hit.shift.capacity, user: session.u,
                                actor: session.u, s, e, key });
        if (r.status === "changed" && attempt === 0) continue;
        if (r.status === "changed") return no(MSG.changed());
        if (r.status === "closed") return no(MSG.closed());
        if (r.status === "gone") return no(MSG.gone());
        if (r.status === "duplicate") return no(MSG.duplicate());
        if (r.status === "full") return no(MSG.full(), { full: true });
        const g = rowSignup((await sql`SELECT * FROM vol_signups WHERE id = ${r.signup_id}`)[0]);
        let mail = "none";
        if (r.status === "ok") mail = await safely(() => (replace ? mailChange(g, before, session.u) : mailConfirm(g, session.u)));
        const out = await memberPayload(ev, await setupRow(ev.id), session);
        return ok({ ...out, signedUp: g.id, repeated: r.status === "repeat", mail, backup: (await backupStatus()).keySet ? "on" : "off",
                    _log: { target: ev.id, next: { role: g.roleName, date: g.date, start: g.start, end: g.end, ...(replace ? { replaced: replace } : {}) } } });
      }
      return no(MSG.changed());
    },
  },

  /* ---------- volCancel · tier `user` ----------
     Give up one's own place, up to the event's change deadline before the shift. Kept as `cancelled`, never deleted. */
  volCancel: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.signupId || "");
      if (!SIGNUP_ID_RE.test(id)) return no(MSG.gone());
      const rows = await sql`SELECT * FROM vol_signups WHERE id = ${id}`;
      const g = rows.length ? rowSignup(rows[0]) : null;
      if (!g || g.username !== session.u || g.status !== "active") return no(MSG.gone());
      const setup = await setupRow(g.eventId);
      const nowIso = new Date().toISOString();
      if (g.startsAt <= nowIso) return no(MSG.begun());
      if (setup && nowIso >= volCutoffAt(setup.config, g.startsAt)) {
        const contact = await contactOf(setup, await readEventOne(g.eventId));
        return no(MSG.cutoff(contact.name || "the volunteer contact"));
      }
      const done = await sql`
        WITH s AS (UPDATE vol_signups
                      SET status = 'cancelled', ended_by = ${session.u}, ended_at = NOW(), end_reason = 'self',
                          updated_by = ${session.u}, updated_at = NOW()
                    WHERE id = ${id} AND username = ${session.u} AND status = 'active'
                    RETURNING *),
             b AS (UPDATE vol_setups SET srev = srev + 1 WHERE event_id IN (SELECT event_id FROM s) RETURNING 1),
             a AS (INSERT INTO vol_audit (event_id, signup_id, actor, action, detail)
                   SELECT s.event_id, s.id, ${session.u}, 'cancel',
                          jsonb_build_object('roleName', s.role_name, 'date', s.date, 'start', s.start_time, 'end', s.end_time)
                     FROM s RETURNING 1)
        SELECT * FROM s`;
      if (!done.length) return no(MSG.gone());
      const ended = rowSignup(done[0]);
      const mail = await safely(() => mailCancel(ended, "self", session.u));
      const ev = await visibleEvent(g.eventId, session);
      const payload = ev && setup ? await memberPayload(ev, await setupRow(g.eventId), session) : {};
      return ok({ ...payload, cancelled: id, mail,
                  _log: { target: g.eventId, next: { cancelled: g.roleName, date: g.date, start: g.start } } });
    },
  },

  /* ---------- adminVolEvents · tier `admin` ----------
     Every event with its own sign-up, newest first: how full, whether it is moving, and what its emails are doing. */
  adminVolEvents: {
    tier: "admin",
    async run() {
      const setups = (await sql`SELECT * FROM vol_setups WHERE state <> 'off'`).map(rowSetup);
      const evs = await eventNames(setups.map((s) => s.eventId));
      const counts = new Map();
      if (setups.length) {
        for (const r of await sql`
          SELECT event_id, COUNT(*)::int AS n, COUNT(DISTINCT username)::int AS people
            FROM vol_signups WHERE status = 'active' AND event_id = ANY(${setups.map((s) => s.eventId)})
           GROUP BY event_id`) counts.set(r.event_id, r);
      }
      const mail = new Map();
      if (setups.length) {
        for (const r of await sql`
          SELECT ref_event, state, COUNT(*)::int AS n FROM mail_outbox
           WHERE left(kind, 4) = 'vol_' AND ref_event = ANY(${setups.map((s) => s.eventId)}) AND state IN ('approved', 'failed', 'sending')
           GROUP BY ref_event, state`) {
          const m = mail.get(r.ref_event) || { waiting: 0, failed: 0 };
          if (r.state === "failed") m.failed += r.n; else m.waiting += r.n;
          mail.set(r.ref_event, m);
        }
      }
      const nowIso = new Date().toISOString();
      const list = setups.map((s) => {
        const ev = evs.get(s.eventId) || null;
        let places = 0, unlimited = false;
        for (const r of s.config.roles || []) for (const sh of r.shifts || []) { if (sh.capacity === null) unlimited = true; else places += sh.capacity; }
        const c = counts.get(s.eventId) || { n: 0, people: 0 };
        return { eventId: s.eventId, name: ev ? ev.name || "" : "", date: ev ? ev.date || "" : "", gone: !ev,
                 hidden: !!ev && ev.status === "withdrawn", state: s.state, window: ev ? windowOf(s, ev, nowIso) : "closed",
                 moving: !!ev && isMoving(ev, s), signups: c.n, people: c.people, places: unlimited ? null : places,
                 mail: mail.get(s.eventId) || { waiting: 0, failed: 0 }, paused: !!s.config.mailPaused };
      }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name < b.name ? -1 : 1));
      return ok({ events: list, gate: await gateFromHeartbeat(), backup: await backupStatus(), settings: await volSettings() });
    },
  },

  /* ---------- adminVolEvent · tier `admin` ----------
     The staffing view of one event: every role and time with who is on it (names and addresses), who left and how, the
     emails and what each is doing, the audit trail, and — when the event's times moved without its sign-up — the move,
     ready to apply. */
  adminVolEvent: {
    tier: "admin",
    async run({ body, session }) {
      return staffingPayload(String(body.id || ""), session);
    },
  },

  /* ---------- adminVolSave · tier `admin` ----------
     Change an event's sign-up from the staffing view: a limit, Unlimited, the words, the deadlines — the whole setup,
     checked exactly as the event editor checks it — or, with `applyMove`, place everything at the event's current
     times. A save that would move or squeeze anybody, or leave more people on a time than its new limit, answers
     `needConfirm` with the list, and saves only when sent again with `confirm` and the `baseSrev` it was shown. */
  adminVolSave: {
    tier: "admin",
    async run({ body, session }) {
      const eventId = String(body.id || "");
      const ev = await readEventOne(eventId);
      if (!ev) return no(MSG.noEvent());
      const current = await setupRow(eventId);
      if (!current || current.state === "off") return no(MSG.noSignup());
      if (body.baseRev !== undefined && Number(body.baseRev) !== current.rev) return no(MSG.stale(), { stale: true });
      const active = await signupsOf(eventId, true);
      const draft = body.applyMove ? null : (body.setup || null);
      const p = await planSetup(ev, current, draft, active, { confirm: !!body.confirm, baseSrev: body.baseSrev });
      if (p.problem) return no(p.problem);
      if (p.confirm) return no(p.stale ? MSG.stale() : MSG.confirmMove(), { needConfirm: "move", preview: p.preview });
      const res = await commitSetup(eventId, current, p.plan, session.u);
      if (res.stale) return no(MSG.stale(), { stale: true });
      await afterCommit(eventId, p.plan, res.moved, session.u);
      const out = await staffingPayload(eventId, session);
      return { ...out, _log: { target: eventId, prev: { rev: current.rev }, next: { rev: res.rev, moved: res.moved.length, limits: p.plan.limits.length } } };
    },
  },

  /* ---------- adminVolRemove · tier `admin` ----------
     Take people off. Each is kept as `removed`, with who and when, and told by email unless `notify` is false.
     The member's email says a director took them off. */
  adminVolRemove: {
    tier: "admin",
    async run({ body, session }) {
      const eventId = String(body.id || "");
      const ids = listOf(body.signupIds, SIGNUP_ID_RE);
      if (!ids.length) return no(MSG.choose());
      const done = await sql`
        WITH s AS (UPDATE vol_signups
                      SET status = 'removed', ended_by = ${session.u}, ended_at = NOW(), end_reason = 'director',
                          updated_by = ${session.u}, updated_at = NOW()
                    WHERE id = ANY(${ids}) AND event_id = ${eventId} AND status = 'active'
                    RETURNING *),
             b AS (UPDATE vol_setups SET srev = srev + 1 WHERE event_id = ${eventId} AND EXISTS (SELECT 1 FROM s) RETURNING 1),
             a AS (INSERT INTO vol_audit (event_id, signup_id, actor, action, detail)
                   SELECT s.event_id, s.id, ${session.u}, 'remove',
                          jsonb_build_object('roleName', s.role_name, 'date', s.date, 'start', s.start_time,
                                             'end', s.end_time, 'username', s.username)
                     FROM s RETURNING 1)
        SELECT * FROM s`;
      if (!done.length) return no(MSG.removeNone());
      if (body.notify !== false) for (const r of done) await safely(() => mailCancel(rowSignup(r), "director", session.u));
      const out = await staffingPayload(eventId, session);
      return { ...out, removed: done.length, _log: { target: eventId, next: { removed: done.length, notified: body.notify !== false } } };
    },
  },

  /* ---------- adminVolState · tier `admin` ----------
     Open or close new sign-ups (everybody already on stays on), or CANCEL the event's volunteer sign-up: every active
     sign-up is removed with the event as the reason and each person is told, unless `notify` is false. Cancelling asks
     for `confirm`. A cancelled sign-up can be opened again; the people taken off stay off. */
  adminVolState: {
    tier: "admin",
    async run({ body, session }) {
      const eventId = String(body.id || "");
      const to = String(body.state || "");
      if (["open", "closed", "cancelled"].indexOf(to) === -1) return no(MSG.state());
      const current = await setupRow(eventId);
      if (!current || current.state === "off") return no(MSG.noSignup());
      if (to !== "cancelled") {
        await sql`
          WITH s AS (UPDATE vol_setups SET state = ${to}, rev = rev + 1, updated_by = ${session.u}, updated_at = NOW()
                      WHERE event_id = ${eventId} AND state IN ('open', 'closed', 'cancelled') RETURNING event_id)
          INSERT INTO vol_audit (event_id, actor, action, detail)
          SELECT event_id, ${session.u}, 'state', ${JSON.stringify({ from: current.state, to })}::jsonb FROM s`;
        const out = await staffingPayload(eventId, session);
        return { ...out, _log: { target: eventId, prev: { state: current.state }, next: { state: to } } };
      }
      if (!body.confirm) return no(MSG.confirmCancel(), { needConfirm: "cancel" });
      const done = await sql`
        WITH t AS (UPDATE vol_setups SET state = 'cancelled', rev = rev + 1, srev = srev + 1, updated_by = ${session.u},
                          updated_at = NOW()
                    WHERE event_id = ${eventId} RETURNING event_id),
             s AS (UPDATE vol_signups
                      SET status = 'removed', ended_by = ${session.u}, ended_at = NOW(), end_reason = 'event',
                          updated_by = ${session.u}, updated_at = NOW()
                    WHERE event_id = ${eventId} AND status = 'active' AND EXISTS (SELECT 1 FROM t)
                    RETURNING *),
             a AS (INSERT INTO vol_audit (event_id, actor, action, detail)
                   SELECT event_id, ${session.u}, 'state',
                          jsonb_build_object('from', ${current.state}::text, 'to', 'cancelled', 'removed', (SELECT COUNT(*) FROM s))
                     FROM t RETURNING 1)
        SELECT * FROM s`;
      if (body.notify !== false) for (const r of done) await safely(() => mailCancel(rowSignup(r), "event", session.u));
      const out = await staffingPayload(eventId, session);
      return { ...out, removed: done.length, _log: { target: eventId, prev: { state: current.state }, next: { state: "cancelled", removed: done.length } } };
    },
  },

  /* ---------- adminVolCsv · tier `admin` ----------
     One event's sign-ups as a file: everybody who ever signed up, with their status. Separate from the events file
     (which describes events, and is super-only); this one names people, so it is recorded in Change History as an
     export with the count. Every value goes through csvCell, which defuses one that starts like a formula. */
  adminVolCsv: {
    tier: "admin",
    async run({ body }) {
      const eventId = String(body.id || "");
      const setup = await setupRow(eventId);
      if (!setup) return no(MSG.noSignup());
      const ev = (await readEventOne(eventId)) || {};
      const all = await signupsOf(eventId, false);
      const names = await nameMap(all.map((g) => g.username).concat(all.map((g) => g.endedBy)));
      const rows = volCsvRows(all.map((g) => {
        const hit = findShift(setup.config, g.roleId, g.shiftId);
        return { ...g, name: names.get(g.username) || "", shiftLabel: hit ? hit.shift.label : "",
                 endedByName: g.endedBy ? names.get(g.endedBy) || g.endedBy : "" };
      }));
      const csv = toCsv(VOL_CSV_COLS, rows, (rec, c) => rec[VOL_CSV_COLS.indexOf(c)]);
      const slug = String(ev.name || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "event";
      return ok({ csv, filename: "volunteers-" + slug + "-" + (ev.date || eventId) + ".csv", columns: VOL_CSV_COLS,
                  _log: { export: true, target: eventId, summary: rows.length + " volunteer sign-ups", next: { rows: rows.length } } });
    },
  },

  /* ---------- adminVolMessage · tier `admin` ----------
     A message to one event's volunteers, optionally only some roles or times. `preview` answers how many people, their
     names, and the email exactly as the first of them will get it (each person's greeting is their own); `send` queues
     one email per person — the same words, frozen as previewed — to people who are still signed up when it goes. The
     sender of a message is somebody on the Email Senders list or a director or super admin an Email Sender chose; at most
     VOL_MESSAGE_DAY_MAX messages a day per event. No address is ever in the reply. */
  adminVolMessage: {
    tier: "admin",
    async run({ body, session }) {
      const eventId = String(body.id || "");
      const setup = await setupRow(eventId);
      if (!setup || setup.state === "off") return no(MSG.noSignup());
      const ev = await readEventOne(eventId);
      if (!ev) return no(MSG.noEvent());
      const subject = mailOneLine(body.subject).slice(0, VOL_LIM.subject);
      const text = mailText(body.body).slice(0, VOL_LIM.message);
      if (!subject) return no(MSG.subject());
      if (!text) return no(MSG.body());
      const roles = idsOf(body.roles), shifts = idsOf(body.shifts);
      const active = (await signupsOf(eventId, true)).filter((g) =>
        (!roles.length || roles.indexOf(g.roleId) !== -1) && (!shifts.length || shifts.indexOf(g.shiftId) !== -1));
      const people = [...new Set(active.map((g) => g.username))].filter((u) => mailIsAddress(u));
      if (!people.length) return no(MSG.nobody());
      const names = await nameMap(people.concat([session.u]));
      people.sort((a, b) => ((names.get(a) || a) < (names.get(b) || b) ? -1 : 1));
      const contact = await contactOf(setup, ev);
      const words = await volWords();
      const draw = (u) => {
        const g = active.find((x) => x.username === u) || null;
        const hit = g ? findShift(setup.config, g.roleId, g.shiftId) : null;
        const role = hit ? hit.role : { name: g ? g.roleName : "" };
        return volMailRender("vol_message", {
          person: { name: names.get(u) || "" },
          event: { id: ev.id, name: ev.name || "", date: ev.date || "", endDate: ev.endDate || "", location: ev.location || "" },
          role: { name: role.name || "", duties: role.duties || "", instructions: role.instructions || "", eligibility: role.eligibility || "" },
          slot: g ? { date: g.date, start: g.start, endDate: g.endDate, end: g.end, minutes: g.minutes, label: hit ? hit.shift.label : "",
                      startsAt: g.startsAt, endsAt: g.endsAt } : {},
          setup: { meetAt: setup.config.meetAt || "", contactName: contact.name, contactAddress: contact.address },
          message: { subject, body: text, fromName: names.get(session.u) || "" },
        }, { words });
      };
      const settings = await volSettings();
      const may = await mayMessage(session.u, settings);
      if (body.op !== "send") {
        const sample = draw(people[0]);
        return ok({ count: people.length, names: people.map((u) => names.get(u) || ""), canSend: may && settings.mailOn,
                    blocked: !settings.mailOn ? MSG.mailOff() : !may ? MSG.messageWho() : "",
                    sample: { name: names.get(people[0]) || "", subject: sample.subject, html: sample.html, text: sample.text } });
      }
      if (!may) return no(MSG.messageWho());
      if (!settings.mailOn) return no(MSG.mailOff());
      const msgKey = REQ_KEY_RE.test(String(body.key || "")) ? String(body.key) : "vm" + shortId(10);
      const sent = await sql`
        SELECT COUNT(DISTINCT meta->>'msg')::int AS n FROM mail_outbox
         WHERE kind = 'vol_message' AND ref_event = ${eventId} AND created_at > NOW() - INTERVAL '1 day'
           AND meta->>'msg' <> ${msgKey}`;
      if (sent[0].n >= VOL_MESSAGE_DAY_MAX) return no(MSG.messageLimit());
      let queued = 0;
      for (const u of people) {
        const m = draw(u);
        if (await queueVolMail("vol_message", { username: u, eventId, dedupe: "vm:" + msgKey + ":" + u, actor: session.u,
                                                meta: { msg: msgKey, roles, shifts }, subject: m.subject, html: m.html, text: m.text })) queued++;
      }
      await sql`INSERT INTO vol_audit (event_id, actor, action, detail)
                VALUES (${eventId}, ${session.u}, 'message', ${JSON.stringify({ subject, recipients: people.length, roles, shifts })}::jsonb)`;
      return ok({ queued, count: people.length, _log: { target: eventId, next: { subject, recipients: people.length } } });
    },
  },

  /* ---------- adminVolMail · tier `admin` ----------
     The volunteer emails: with `emailId`, one of them as it was or will be sent; with `id`, one event's; otherwise the
     whole picture — how many are scheduled, waiting, failed or uncertain, and, when nothing can go, the one sentence
     that says what to set up. */
  adminVolMail: {
    tier: "admin",
    async run({ body }) {
      const nowIso = new Date().toISOString();
      const one = String(body.emailId || "");
      if (one) {
        if (!MAIL_ID_RE.test(one)) return no(MSG.mailNone());
        const rows = await sql`SELECT * FROM mail_outbox WHERE id = ${one} AND left(kind, 4) = 'vol_'`;
        if (!rows.length) return no(MSG.mailNone());
        const o = rows[0];
        const names = await nameMap([o.username]);
        const m = await mailPreview(o);
        return ok({ email: { ...mailShape(o, nowIso, names), subject: m.subject, html: m.html, text: m.text } });
      }
      const eventId = String(body.id || "");
      const rows = eventId
        ? await sql`SELECT * FROM mail_outbox WHERE left(kind, 4) = 'vol_' AND ref_event = ${eventId} ORDER BY created_at DESC, id LIMIT 500`
        : await sql`SELECT * FROM mail_outbox WHERE left(kind, 4) = 'vol_'
                     ORDER BY (state IN ('approved', 'sending', 'failed')) DESC, created_at DESC, id LIMIT 300`;
      const names = await nameMap(rows.map((o) => o.username));
      const counts = { scheduled: 0, queued: 0, sending: 0, sent: 0, failed: 0, uncertain: 0, cancelled: 0 };
      const all = await sql`
        SELECT state, send_after, error, lease_until FROM mail_outbox
         WHERE left(kind, 4) = 'vol_' AND (state <> 'sent' OR sent_at > NOW() - INTERVAL '30 days')
           AND (state <> 'removed' OR closed_at > NOW() - INTERVAL '30 days')`;
      for (const o of all) counts[mailStatus(o, nowIso)]++;
      const evs = await eventNames(rows.map((o) => o.ref_event));
      return ok({ counts, gate: await gateFromHeartbeat(), settings: await volSettings(), maxTries: VOL_MAX_TRIES,
                  emails: rows.map((o) => ({ ...mailShape(o, nowIso, names), eventName: (evs.get(o.ref_event) || {}).name || "" })) });
    },
  },

  /* ---------- adminVolMailSet · tier `admin` ----------
     cancel  take waiting or failed volunteer emails out; kept, closed, with who
     retry   send failed ones again on the sender's next run (an uncertain one is the sender's to settle first)
     pause / resume   hold or release one event's emails; nothing is lost while paused */
  adminVolMailSet: {
    tier: "admin",
    async run({ body, session }) {
      const op = String(body.op || "");
      if (op === "pause" || op === "resume") {
        const eventId = String(body.id || "");
        const rows = await sql`
          WITH s AS (UPDATE vol_setups
                        SET config = jsonb_set(config, '{mailPaused}', ${op === "pause" ? "true" : "false"}::jsonb),
                            rev = rev + 1, updated_by = ${session.u}, updated_at = NOW()
                      WHERE event_id = ${eventId} AND state <> 'off' RETURNING event_id)
          INSERT INTO vol_audit (event_id, actor, action, detail)
          SELECT event_id, ${session.u}, ${op === "pause" ? "mail-pause" : "mail-resume"}, '{}'::jsonb FROM s
          RETURNING event_id`;
        if (!rows.length) return no(MSG.noSignup());
        return ok({ paused: op === "pause", _log: { target: eventId, next: { mail: op } } });
      }
      const ids = listOf(body.ids, MAIL_ID_RE, 500);
      if (!ids.length) return no(MSG.mailNone());
      const names = await nameMap([session.u]);
      let rows;
      if (op === "cancel") {
        rows = await sql`
          UPDATE mail_outbox
             SET state = 'removed', closed_at = NOW(), error = ${MSG.whyBy(names.get(session.u) || session.u)},
                 meta = meta || jsonb_build_object('removedBy', ${session.u}::text)
           WHERE id = ANY(${ids}) AND left(kind, 4) = 'vol_' AND state IN ('approved', 'failed')
          RETURNING id`;
      } else if (op === "retry") {
        rows = await sql`
          UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', closed_at = NULL
           WHERE id = ANY(${ids}) AND left(kind, 4) = 'vol_' AND state = 'failed'
          RETURNING id`;
      } else return no(MSG.mailSet());
      if (!rows.length) return no(MSG.mailNone());
      if (op === "retry") await wakeMailSender(rows.length);
      return ok({ changed: rows.length, _log: { target: "vol_mail", next: { op, changed: rows.length } } });
    },
  },

  /* ---------- adminVolPresets · tier `admin` ----------
     The presets an editor offers, the retired ones too, each marked built-in or made here, edited or not. */
  adminVolPresets: {
    tier: "admin",
    async run() {
      const rows = await sql`SELECT * FROM vol_presets ORDER BY name, id`;
      return ok({ presets: volPresetList(rows.map((r) => ({ id: r.id, name: r.name, version: Number(r.version), retired: !!r.retired, data: r.data || {} })), true), words: await volWords() });
    },
  },

  /* ---------- adminVolPresetSave · tier `admin` ----------
     `op` save: a preset's name, words and roles (a built-in one saved here becomes its edited copy under the same id;
     no id makes a new one — Duplicate is a save with no id). `baseVersion` is the version the editor opened; a save
     over somebody else's newer one is refused. retire / restore: out of the list or back, never deleted. An event
     that already used a preset keeps its own copy whatever happens here. */
  adminVolPresetSave: {
    tier: "admin",
    async run({ body, session }) {
      const op = String(body.op || "save");
      const rows = await sql`SELECT * FROM vol_presets ORDER BY name, id`;
      const list = volPresetList(rows.map((r) => ({ id: r.id, name: r.name, version: Number(r.version), retired: !!r.retired, data: r.data || {} })), true);
      if (op === "retire" || op === "restore") {
        const id = String(body.id || "");
        const p = list.find((x) => x.id === id);
        if (!p) return no(MSG.presetGone());
        const data = JSON.stringify({ daily: p.daily, instructions: p.instructions, meetAt: p.meetAt, roles: p.roles });
        await sql`
          INSERT INTO vol_presets (id, name, version, data, retired, created_by, updated_by)
          VALUES (${id}, ${p.name}, ${p.version}, ${data}::jsonb, ${op === "retire"}, ${session.u}, ${session.u})
          ON CONFLICT (id) DO UPDATE SET retired = EXCLUDED.retired, updated_by = EXCLUDED.updated_by, updated_at = NOW()`;
        return ok({ presets: (await adminPresetsAgain()), _log: { target: id, next: { retired: op === "retire" } } });
      }
      const inc = body.preset && typeof body.preset === "object" ? body.preset : {};
      const name = mailOneLine(inc.name).slice(0, VOL_LIM.name);
      if (!name) return no(MSG.presetName());
      const roles = volCleanRoles(inc.roles, mint);
      if (roles.problem) return no(problemWords(roles, inc.roles));
      if (!roles.roles.length) return no(MSG.problem("no-roles"));
      const data = { daily: inc.daily === true, instructions: mailText(inc.instructions).slice(0, VOL_LIM.instructions),
                     meetAt: mailOneLine(inc.meetAt).slice(0, VOL_LIM.meetAt), roles: roles.roles };
      const id = String(inc.id || "");
      const existing = id ? list.find((x) => x.id === id) : null;
      if (id && !existing) return no(MSG.presetGone());
      if (existing) {
        if (inc.baseVersion !== undefined && Number(inc.baseVersion) !== existing.version) return no(MSG.presetStale());
        await sql`
          INSERT INTO vol_presets (id, name, version, data, retired, created_by, updated_by)
          VALUES (${id}, ${name}, ${existing.version + 1}, ${JSON.stringify(data)}::jsonb, ${existing.retired}, ${session.u}, ${session.u})
          ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, version = EXCLUDED.version, data = EXCLUDED.data,
                                         updated_by = EXCLUDED.updated_by, updated_at = NOW()`;
        return ok({ presets: await adminPresetsAgain(), saved: id,
                    _log: { target: id, prev: { name: existing.name, version: existing.version }, next: { name, version: existing.version + 1 } } });
      }
      let newId = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "preset";
      if (!PRESET_ID_RE.test(newId) || list.some((x) => x.id === newId)) newId = (newId.slice(0, 26) || "preset") + "-" + shortId(6);
      await sql`
        INSERT INTO vol_presets (id, name, version, data, created_by, updated_by)
        VALUES (${newId}, ${name}, 1, ${JSON.stringify(data)}::jsonb, ${session.u}, ${session.u})`;
      return ok({ presets: await adminPresetsAgain(), saved: newId, _log: { target: newId, next: { name, version: 1 } } });
    },
  },

  /* ---------- adminVolRecords · tier `admin` ----------
     THE COUNT OF EVENTS PER PERSON over a school year (from 1 July) or two dates: Signed Up, Manually Added, and
     Recorded — the distinct union, an event counted once however many roles. A sign-up counts while it is active and
     its event's sign-up was not cancelled; an event that is hidden is left out unless `includeHidden`. With `username`,
     one person's events and entries, and every correction with who made it and why. A sign-up is not proof that
     anybody came, and the screen says so. */
  adminVolRecords: {
    tier: "admin",
    async run({ body }) {
      let from = "", to = "";
      if (body.year !== undefined && body.year !== null && body.year !== "") {
        const y = Math.trunc(Number(body.year));
        if (!isFinite(y) || y < 2000 || y > 2100) return no(MSG.range());
        const r = volYearRange(y, YEAR_BOUNDARY.month, YEAR_BOUNDARY.day);
        from = r.from; to = r.to;
      } else {
        from = volIsDate(body.from) ? String(body.from) : "";
        to = volIsDate(body.to) ? String(body.to) : "";
      }
      const withHidden = body.includeHidden === true;
      const sRows = await sql`
        SELECT g.id, g.username, g.event_id, g.status, g.date, g.role_name, g.start_time, g.end_time, g.starts_at, g.ends_at,
               s.state AS setup_state
          FROM vol_signups g JOIN vol_setups s ON s.event_id = g.event_id
         ORDER BY g.starts_at, g.created_at, g.id`;
      const evs = await eventNames(sRows.map((r) => r.event_id));
      const signups = [];
      for (const r of sRows) {
        const ev = evs.get(r.event_id);
        if (ev && ev.status === "withdrawn" && !withHidden) continue;
        signups.push({ id: r.id, username: r.username, eventId: r.event_id, eventDate: (ev && ev.date) || r.date,
                       status: r.status, cancelled: r.setup_state === "cancelled", roleName: r.role_name, date: r.date,
                       start: r.start_time, end: r.end_time,
                       minutes: volMinutesBetween(iso(r.starts_at), iso(r.ends_at)), eventName: (ev && ev.name) || "" });
      }
      const cRows = await sql`
        SELECT c.*, COALESCE(a.name, '') AS by_name, COALESCE(v.name, '') AS void_name
          FROM vol_credits c LEFT JOIN people a ON a.username = c.created_by LEFT JOIN people v ON v.username = c.voided_by
         ORDER BY c.created_at`;
      const credits = cRows.map((c) => ({ id: c.id, username: c.username, eventId: c.event_id || "", title: c.title,
                                          date: c.date, state: c.state, supersedes: c.supersedes || "",
                                          createdBy: shownName(c.by_name || "") || c.created_by, createdAt: iso(c.created_at),
                                          voidedBy: c.voided_by ? shownName(c.void_name || "") || c.voided_by : "",
                                          voidedAt: iso(c.voided_at) }));
      const who = String(body.username || "").trim().toLowerCase();
      if (who) {
        const p = await sql`SELECT username, name FROM people WHERE username = ${who}`;
        if (!p.length) return no(MSG.person());
        const inRange = (d) => (!from || d >= from) && (!to || d <= to);
        const mine = signups.filter((s) => s.username === who && inRange(s.eventDate));
        const tally = volTally(signups.filter((s) => s.username === who), credits.filter((c) => c.username === who), from, to)[0] ||
          { username: who, signedUp: 0, manual: 0, recorded: 0 };
        return ok({ from, to, person: { username: who, name: shownName(p[0].name || "") }, tally,
                    signups: mine.map((s) => ({ ...s, counts: s.status === "active" && !s.cancelled })),
                    credits: credits.filter((c) => c.username === who) });
      }
      const rows = volTally(signups, credits, from, to);
      const names = await nameMap(rows.map((r) => r.username));
      const years = new Set();
      for (const s of signups) if (s.eventDate) years.add(acadYear(new Date(volInstantNoon(s.eventDate))));
      for (const c of credits) if (c.date) years.add(acadYear(new Date(volInstantNoon(c.date))));
      return ok({ from, to, includeHidden: withHidden, years: [...years].sort().reverse(), current: acadYear(),
                  rows: rows.map((r) => ({ ...r, name: names.get(r.username) || "" })),
                  totals: { people: rows.length, recorded: rows.reduce((a, r) => a + r.recorded, 0) } });
    },
  },

  /* ---------- adminVolCredit · tier `admin` ----------
     A MANUAL ENTRY ON SOMEBODY'S RECORD. `op` add | fix | void. An entry may name an event on the site (then
     the event's name and date are used) or describe one (a title and a date). A correction never overwrites: the old
     entry is voided with who and when, and the new one names it — in one statement, so the record is never briefly
     double or empty. The same event, or the same title on the same day, cannot be on somebody's record twice. An entry
     never makes a sign-up, never sends an email, and never takes a place. */
  adminVolCredit: {
    tier: "admin",
    async run({ body, session }) {
      const op = String(body.op || "add");
      if (op === "void") {
        const id = String(body.id || "");
        if (!CREDIT_ID_RE.test(id)) return no(MSG.creditGone());
        const rows = await sql`
          UPDATE vol_credits SET state = 'void', voided_by = ${session.u}, voided_at = NOW()
           WHERE id = ${id} AND state = 'active' RETURNING id, username`;
        if (!rows.length) return no(MSG.creditGone());
        return ok({ voided: id, _log: { target: rows[0].username, next: { voided: id } } });
      }
      if (op !== "add" && op !== "fix") return no(MSG.creditOp());
      let title = mailOneLine(body.title).slice(0, VOL_LIM.creditTitle);
      let date = volIsDate(body.date) ? String(body.date) : "";
      const eventId = String(body.eventId || "");
      if (eventId) {
        const ev = await readEventOne(eventId);
        if (!ev) return no(MSG.noEvent());
        title = mailOneLine(ev.name).slice(0, VOL_LIM.creditTitle);
        date = volIsDate(ev.date) ? ev.date : date;
      }
      if (!title) return no(MSG.creditTitle());
      if (!date) return no(MSG.creditDate());
      const newId = "vc-" + shortId(12);
      try {
        if (op === "add") {
          const who = String(body.username || "").trim().toLowerCase();
          const p = await sql`SELECT 1 FROM people WHERE username = ${who}`;
          if (!who || !p.length) return no(MSG.person());
          await sql`
            INSERT INTO vol_credits (id, username, event_id, title, date, created_by)
            VALUES (${newId}, ${who}, ${eventId}, ${title}, ${date}, ${session.u})`;
          return ok({ added: newId, _log: { target: who, next: { title, date } } });
        }
        const id = String(body.id || "");
        if (!CREDIT_ID_RE.test(id)) return no(MSG.creditGone());
        const rows = await sql`
          WITH v AS (UPDATE vol_credits SET state = 'void', voided_by = ${session.u}, voided_at = NOW()
                      WHERE id = ${id} AND state = 'active'
                      RETURNING id, username, title, date)
          INSERT INTO vol_credits (id, username, event_id, title, date, supersedes, created_by)
          SELECT ${newId}, v.username, ${eventId}, ${title}, ${date}, v.id, ${session.u} FROM v
          RETURNING id, username`;
        if (!rows.length) return no(MSG.creditGone());
        return ok({ added: newId, replaced: id, _log: { target: rows[0].username, next: { replaced: id, title, date } } });
      } catch (e) {
        if (String(e && (e.code || e.message)).match(/23505|unique|duplicate/i)) return no(MSG.creditDup());
        throw e;
      }
    },
  },

  /* ---------- adminVolSettings · tier `super` ----------
     Volunteer email on or off, the site's reminder time, and who besides the Email Senders may message an event's
     volunteers. Switching email on and choosing who may message are an Email Sender's to do; the reminder time is any
     super admin's. Reminders are re-timed at once when it changes. */
  adminVolSettings: {
    tier: "super",
    async run({ body, session }) {
      const was = await volSettings();
      const inc = body.settings && typeof body.settings === "object" ? body.settings : null;
      const owner = await isEmailOwner(session.u);
      if (!inc) {
        return ok({ settings: was, canSwitch: owner, gate: await gateFromHeartbeat(), backup: await backupStatus(),
                    choices: VOL_REMIND_CHOICES, sender: VOL_SENDER, words: await volWords() });
      }
      const next = { ...was };
      if (inc.mailOn !== undefined) {
        if (!owner && (inc.mailOn === true) !== was.mailOn) return no(MSG.owner());
        next.mailOn = inc.mailOn === true;
      }
      if (inc.remindHours !== undefined) {
        const h = Number(inc.remindHours);
        if (VOL_REMIND_CHOICES.indexOf(h) === -1) return no(MSG.settingsRemind());
        next.remindHours = h;
      }
      if (inc.messagers !== undefined) {
        if (!owner) return no(MSG.owner());
        const want = [...new Set((Array.isArray(inc.messagers) ? inc.messagers.slice(0, 50) : [])
          .map((x) => String(x == null ? "" : x).trim().toLowerCase()).filter(Boolean))];
        if (want.length) {
          const rows = await sql`SELECT username FROM people WHERE username = ANY(${want}) AND active AND tier <> 'member'`;
          if (rows.length !== want.length) return no(MSG.messagers());
        }
        next.messagers = want.sort();
      }
      next.changedBy = session.u; next.changedAt = new Date().toISOString();
      await kvSet("vol_settings", { mailOn: next.mailOn, remindHours: next.remindHours, messagers: next.messagers,
                                    changedBy: next.changedBy, changedAt: next.changedAt });
      if (next.mailOn && (!was.mailOn || next.remindHours !== was.remindHours)) await safely(() => volSweepReminders());
      return ok({ settings: next, canSwitch: owner, gate: await gateFromHeartbeat(),
                  _log: { target: "vol_settings",
                          prev: { mailOn: was.mailOn, remindHours: was.remindHours, messagers: was.messagers.length },
                          next: { mailOn: next.mailOn, remindHours: next.remindHours, messagers: next.messagers.length } } });
    },
  },

  /* ---------- adminVolWords · tier `super` ----------
     The words of the five volunteer emails, the welcome email's way: a save names the parts it changes, and null or
     "" puts one back to its default. Any super admin, as the welcome email's words are. Recorded in Change History
     with each named part before and after; null there is the default. Send a Test to Me is adminVolWordsTest in
     mail.mjs, beside the welcome email's. */
  adminVolWords: {
    tier: "super",
    async run({ body }) {
      const was = await volWords();
      const m = volMergeWords(was, body.words);
      if (m.problem) return no(wordsProblem(m));
      await kvSet("vol_mail_words", m.words);
      const log = volWordsLog(was, m.words, body.words);
      return ok({ stored: m.words, _log: { target: "vol_mail_words", prev: log.prev, next: log.next } });
    },
  },

  /* ---------- volBackup · tier `public`, behind VOL_BACKUP_KEY ----------
     THE BACKUP WORKBOOK'S DOOR (tools/apps-script/volunteer-backup.gs). Four operations, one key:
       pull    the sign-ups and setups changed after the number `after`, oldest change first, at most `max`, and
               `upTo`, the number the workbook may save as its checkpoint once — and only once — it has written them
       ack     the workbook wrote everything up to `upTo`: shown in Admin as when the backup was last confirmed
       report  a problem the workbook met, shown in Admin
       status  what Admin shows, for the workbook's own Dashboard
       events  every event with a sign-up, as backupEvents() draws it: the Dashboard is redrawn from this on each run,
               so a renamed or moved event, or a place filled, shows there even when no sign-up of its own changed
     Read-only towards the sign-ups: nothing the workbook sends changes one.
     A pull that finds nothing changed, and the events picture, each leave a note, and the same calls after them are
     answered from it without waking the database until something is written or a sign-up window opens or closes
     (netlify/lib/quiet.mjs). The events note holds what this door already hands the workbook, and nothing else. */
  volBackup: {
    tier: "public",
    async quiet({ body, deploy, token }) {
      if (!backupKeyOk(body)) return null;
      /* OFF (sync-off.mjs): the door's own refusal, before any note is read. The
       * events answer is never an empty list here — an empty events answer would
       * have the workbook redraw its Dashboard empty; a refusal stops its run
       * with the copy it has, which is what an off backup must leave behind. */
      if (syncOff("backup")) return no(MSG.unknown());
      const op = String(body.op || "");
      if (op === "pull") {
        const { after, max } = pullPage(body);
        const mark = await cleanMark("vol-pull", after + "|" + max, deploy, token);
        if (!mark || !mark.reply) return null;
        await beat("backup", {}, mark.pub);
        return ok(mark.reply);
      }
      if (op === "events") {
        const mark = await cleanMark("vol-events", "all", deploy, token);
        return mark && mark.reply ? ok(mark.reply) : null;
      }
      return null;
    },
    async run({ body, quiet }) {
      if (!backupKeyOk(body)) return no(MSG.unknown());
      /* OFF (sync-off.mjs): first, before any stamp or read — a pull refused at
       * its first call stops the workbook's run cleanly, and an ack or a report
       * is refused the same way rather than stamped. */
      if (syncOff("backup")) return no(MSG.unknown());
      const op = String(body.op || "");
      const now = new Date().toISOString();
      /* A pull's time is a check-in (asCheckIn), so writing it does not spoil the note the next pull is answered from;
         an ack or a problem is housekeeping (asMaintenance), a change the next call must see. */
      const stamp = async (patch, checkIn = false) => (checkIn ? asCheckIn : asMaintenance)(async () => {
        const cur = (await kvGet("vol_backup", null)) || {};
        return kvSet("vol_backup", { ...cur, ...patch });
      });
      if (op === "pull") {
        const { after, max } = pullPage(body);
        const sg = await sql`
          SELECT g.*, COALESCE(p.name, '') AS person_name, COALESCE(b.name, '') AS ended_name
            FROM vol_signups g LEFT JOIN people p ON p.username = g.username LEFT JOIN people b ON b.username = g.ended_by
           WHERE g.chg > ${after} AND g.chg_at < NOW() - (${BACKUP_LAG_SECONDS} || ' seconds')::interval
           ORDER BY g.chg LIMIT ${max}`;
        const su = await sql`
          SELECT * FROM vol_setups
           WHERE chg > ${after} AND chg_at < NOW() - (${BACKUP_LAG_SECONDS} || ' seconds')::interval
           ORDER BY chg LIMIT ${max}`;
        const merged = sg.map((r) => ({ t: "signup", r })).concat(su.map((r) => ({ t: "setup", r })))
          .sort((a, b) => Number(a.r.chg) - Number(b.r.chg)).slice(0, max);
        const upTo = merged.length ? Number(merged[merged.length - 1].r.chg) : after;
        const setupIds = [...new Set(merged.map((x) => x.r.event_id))];
        const configs = new Map();
        if (setupIds.length) for (const r of await sql`SELECT event_id, state, config FROM vol_setups WHERE event_id = ANY(${setupIds})`) configs.set(r.event_id, r);
        const shapes = new Map((await backupEvents(setupIds)).map((e) => [e.eventId, e]));
        const evShape = (id) => shapes.get(id) || { eventId: id };
        const signups = [], setups = [];
        for (const x of merged) {
          if (x.t === "setup") { setups.push({ ...evShape(x.r.event_id), chg: Number(x.r.chg) }); continue; }
          const g = rowSignup(x.r);
          const cfg = (configs.get(g.eventId) || {}).config || {};
          const hit = findShift(cfg, g.roleId, g.shiftId);
          signups.push({ id: g.id, eventId: g.eventId, name: shownName(x.r.person_name || ""), email: g.username,
                         roleName: g.roleName, shiftLabel: hit ? hit.shift.label : "", date: g.date, start: g.start,
                         endDate: g.endDate, end: g.end, minutes: g.minutes, status: g.status, createdAt: g.createdAt,
                         updatedAt: g.updatedAt, endedAt: g.endedAt, endedBy: shownName(x.r.ended_name || "") || g.endedBy,
                         endReason: g.endReason, endedWhy: g.endReason ? ENDED_WORDS[g.endReason] || g.endReason : "", chg: g.chg,
                         /* the cells the volunteer CSV has for this sign-up, so the workbook writes them as the file does */
                         row: volCsvRows([{ ...g, name: shownName(x.r.person_name || ""), shiftLabel: hit ? hit.shift.label : "",
                                            endedByName: g.endedBy ? shownName(x.r.ended_name || "") || g.endedBy : "" }])[0] });
        }
        for (const id of setupIds) if (!setups.some((s) => s.eventId === id)) setups.push({ ...evShape(id), chg: 0 });
        await stamp({ lastPullAt: now }, true);
        const reply = { after, upTo, more: merged.length === max, signups, setups, columns: VOL_CSV_COLS };
        /* a pull answered here checks in too, so the public Status page sees every pull, not only the quiet ones */
        const pub = await workbookPub();
        await beat("backup", {}, pub);
        /* Noted only when nothing at all has changed since `after`: a change younger than BACKUP_LAG_SECONDS is not
           handed over yet, and a note taken then would hide it once it is old enough. */
        if (!merged.length && quiet && quiet.token !== undefined) {
          const w = await sql`SELECT EXISTS (SELECT 1 FROM vol_signups WHERE chg > ${after})
                                  OR EXISTS (SELECT 1 FROM vol_setups WHERE chg > ${after}) AS waiting`;
          if (!w[0].waiting) await markClean("vol-pull", after + "|" + max, quiet.token, quiet.deploy, { reply, pub });
        }
        return ok(reply);
      }
      if (op === "ack") {
        const upTo = Math.max(0, Math.trunc(Number(body.upTo) || 0));
        await stamp({ lastAckAt: now, ackedUpTo: upTo, lastError: "", lastErrorAt: "" });
        return ok({ ackedUpTo: upTo });
      }
      if (op === "report") {
        await stamp({ lastError: plain(body.error, 500), lastErrorAt: now });
        return ok();
      }
      if (op === "status") return ok({ status: await backupStatus() });
      if (op === "events") {
        const seen = [];
        const events = await backupEvents(null, seen);
        if (quiet && quiet.token !== undefined) {
          const t = Date.parse(now);
          await markClean("vol-events", "all", quiet.token, quiet.deploy,
                          { reply: { events }, nextDue: earliest(...seen.filter((m) => m && Date.parse(m) > t)) });
        }
        return ok({ events });
      }
      return no(MSG.unknown());
    },
  },
};

async function adminPresetsAgain() {
  const rows = await sql`SELECT * FROM vol_presets ORDER BY name, id`;
  return volPresetList(rows.map((r) => ({ id: r.id, name: r.name, version: Number(r.version), retired: !!r.retired, data: r.data || {} })), true);
}
/* Noon in Madison on a date, for asking which school year it falls in. */
function volInstantNoon(ymd) { return String(ymd) + "T18:00:00.000Z"; }

export { MSG as VOL_MSG };
/* THE ROSTER'S READS (migration 067): the event sign-up roster in netlify/actions/events.mjs
   is drawn from the same sign-ups, the same layout and the same contact rule as everything
   above — exported rather than copied, so the roster an admin reads and the roster a contact
   is emailed can never come apart. */
export { signupsOf as volSignupsOf, contactOf as volContactOf, layout as volLayout, nameMap as volNameMap };
