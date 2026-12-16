/* volcore.mjs — VOLUNTEER SIGN-UPS ON CONNECT: WHAT A SHIFT IS, WHEN IT IS, WHO FITS, WHAT THE EMAILS SAY. 19 October 2026.
 *
 * His request of 19 October 2026: build "Create a Volunteer Signup" into Connect's events — roles, fixed shifts and
 * flexible windows, presets for the event types the OPS sheets already staff, member sign-up with capacity held by the
 * server, confirmation and reminder emails from directors@badgersupports.org, a staffing view, a CSV, a backup workbook
 * and a count of events per person. netlify/actions/volunteer.mjs is the server half; this file is what both halves
 * have to agree on.
 *
 * ONE COPY, TWO PLACES. Everything between VOLCORE:START and VOLCORE:END is also in repo/assets/js/app.js, character for
 * character once that copy's two-space indent is taken off — the MAILTPL rule (netlify/lib/mailtpl.mjs), for the same
 * reason: the Mock answers with it, and the editor previews a preset, a schedule and an email with the same functions
 * the server saves and sends with. ops/suite_volunteer.mjs fails if the two copies differ by a byte. So the block is
 * written the way app.js is — var, function, no arrow, no spread — and it reads only names the MAILTPL block declares,
 * which sit beside it in both files (mailChicago, mailEsc, mailFirstName, mailLinkify, mailOneLine, mailPic, mailText, MAIL_COLOR, MAIL_FONT,
 * MAIL_HEAD_FONT, MAIL_FIXED, MAIL_SITE, MAIL_TZ).
 *
 * WHAT IS DELIBERATELY NOT HERE. No named volunteer, no phone number, no contact person's name, no joke role and no
 * claim about pay: the presets below were drawn from the OPS sign-up sheets of September to November 2026 (the source
 * and every conflict found is in docs/VOLUNTEER-SIGNUPS.md), and only the repeated structure came across. "How long a
 * role is usually billed for" is read as the role's SCHEDULED length and nothing more: nothing here says who is paid.
 */
import {
  MAIL_SITE, MAIL_TZ, MAIL_FIXED, MAIL_COLOR, MAIL_FONT, MAIL_HEAD_FONT,
  mailChicago, mailEsc, mailFirstName, mailLinkify, mailOneLine, mailPic, mailText,
} from "./mailtpl.mjs";

/* VOLCORE:START */
/* THE ONE ADDRESS volunteer email comes from, and the one replies go to (his brief of 19 October 2026). The sender
   script must be running AS this account for any volunteer email to be handed to it: netlify/actions/mail.mjs checks
   the account the script reports, and nothing falls back to anybody's own account. */
var VOL_SENDER = "directors@badgersupports.org";
var VOL_FROM_NAME = "Badger Supports Directors";
/* The five volunteer emails. Each is a row in mail_outbox (migration 031) with its own unique delivery key. */
var VOL_KINDS = ["vol_confirm", "vol_change", "vol_cancel", "vol_remind", "vol_message"];
/* A setup is open (members may sign up), closed (nobody new; existing sign-ups stand), off (the event went back to an
   outside link or none; the records are kept), or cancelled (a director cancelled the event's volunteer sign-up; the
   people on it were taken off and told). */
var VOL_SETUP_STATES = ["open", "closed", "off", "cancelled"];
var VOL_SIGNUP_STATES = ["active", "cancelled", "removed"];
var VOL_LIM = {
  roles: 30, shiftsPerRole: 14, capacity: 500, name: 80, duties: 400, instructions: 1500, eligibility: 300,
  meetAt: 160, shiftLabel: 60, longestShiftMin: 960, minStayMax: 480, days: 14,
  subject: 150, message: 4000, creditTitle: 160
};
/* The reminder: hours before the volunteer's OWN start. 0 is none. Editable for the whole site and for one event. */
var VOL_REMIND_DEFAULT = 24;
var VOL_REMIND_CHOICES = [0, 2, 6, 12, 24, 48, 72];
/* How close to their own start a member may still change or cancel without asking a director. 0: until it starts. */
var VOL_CUTOFF_CHOICES = [0, 1, 2, 6, 12, 24, 48];
/* Flexible times are chosen on a quarter-hour grid. */
var VOL_STEP = 15;
/* At most this many messages from directors to one event's volunteers in 24 hours. */
var VOL_MESSAGE_DAY_MAX = 5;
var VOL_ID_RE = /^[rs][0-9a-z]{6,12}$/;
var VOL_ANCHORS = ["start", "end", "dayEnd", "clock"];

/* ---- dates and times, all in Madison's wall clock ---- */
function volPad(n) { return (n < 10 ? "0" : "") + n; }
function volIsDate(v) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v == null ? "" : v));
  if (!m) return false;
  var t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return t.getUTCFullYear() === Number(m[1]) && t.getUTCMonth() === Number(m[2]) - 1 && t.getUTCDate() === Number(m[3]);
}
/* "HH:MM" to minutes after midnight, or -1. */
function volMin(hhmm) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm == null ? "" : hhmm).trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}
function volHHMM(min) { return volPad(Math.floor(min / 60)) + ":" + volPad(min % 60); }
function volAddDays(ymd, n) {
  var p = String(ymd).split("-").map(Number);
  var t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return t.getUTCFullYear() + "-" + volPad(t.getUTCMonth() + 1) + "-" + volPad(t.getUTCDate());
}
function volDayGap(a, b) {
  var p = String(a).split("-").map(Number), q = String(b).split("-").map(Number);
  return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000);
}
/* A wall-clock date and time in Madison, as an instant: the zone database is asked through mailChicago (MAILTPL), two
   passes because the offset depends on the instant. The same answer as evInstant (netlify/lib/evtime.mjs) — the suite
   compares them across both clock changes. */
function volInstant(ymd, hhmm) {
  var mins = volMin(hhmm);
  if (!volIsDate(ymd) || mins < 0) return "";
  var p = String(ymd).split("-").map(Number);
  var naive = Date.UTC(p[0], p[1] - 1, p[2], Math.floor(mins / 60), mins % 60, 0);
  var off = function (ms) {
    var c = mailChicago(ms);
    return Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi, 0) - Math.floor(ms / 60000) * 60000;
  };
  var ts = naive - off(naive);
  ts = naive - off(ts);
  return isNaN(ts) ? "" : new Date(ts).toISOString();
}
/* An instant read back as Madison's date and time. */
function volLocal(iso) {
  var ms = Date.parse(iso);
  if (isNaN(ms)) return { date: "", time: "" };
  var c = mailChicago(ms);
  return { date: c.y + "-" + volPad(c.mo) + "-" + volPad(c.d), time: volPad(c.h) + ":" + volPad(c.mi) };
}
var VOL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var VOL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
  "November", "December"];
/* "Wednesday, October 14, 2026" */
function volDateWords(ymd) {
  if (!volIsDate(ymd)) return "";
  var p = String(ymd).split("-").map(Number);
  var wd = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  return VOL_DAYS[wd] + ", " + VOL_MONTHS[p[1] - 1] + " " + p[2] + ", " + p[0];
}
/* "5:30 PM" */
function volTimeWords(hhmm) {
  var m = volMin(hhmm);
  if (m < 0) return "";
  var h = Math.floor(m / 60), mi = m % 60, ap = h < 12 ? "AM" : "PM";
  var h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ":" + volPad(mi) + " " + ap;
}
/* "1 hr 30 min", "45 min", "2 hr" */
function volDuration(min) {
  var n = Math.max(0, Math.round(Number(min) || 0)), h = Math.floor(n / 60), m = n % 60;
  if (!h) return m + " min";
  return h + " hr" + (m ? " " + m + " min" : "");
}
/* A span as words: "5:30 PM – 8:00 PM", or with the end's date when it ends on another day. */
function volSpanWords(date, start, endDate, end) {
  var s = volTimeWords(start) + " – " + volTimeWords(end);
  if (endDate && endDate !== date) s += " (" + volDateWords(endDate) + ")";
  return s;
}
function volMinutesBetween(aIso, bIso) {
  var a = Date.parse(aIso), b = Date.parse(bIso);
  return isNaN(a) || isNaN(b) ? 0 : Math.round((b - a) / 60000);
}
/* Whether Madison's clocks change between two instants: a shift through the first Sunday of November or the second of
   March is an hour longer or shorter than its two clock times say, and both the page and the email say so beside them. */
function volClockChanges(aIso, bIso) {
  var a = Date.parse(aIso), b = Date.parse(bIso);
  if (isNaN(a) || isNaN(b)) return false;
  var off = function (ms) { var c = mailChicago(ms); return Date.UTC(c.y, c.mo - 1, c.d, c.h, c.mi, 0) - Math.floor(ms / 60000) * 60000; };
  return off(a) !== off(b);
}

/* ---- where a shift is in time ----
   A point is { at, min, day, clock }:
     at "start"   the event's start time, on the event's first date
     at "end"     the event's end time, on the event's last date (endDate, or the date)
     at "dayEnd"  the event's end time, on the event's first date — a daily schedule on a multi-day event
     at "clock"   a clock time, `clock`, on the event's first date
   then `day` whole days later and `min` minutes later (negative is earlier). Wall-clock arithmetic: "30 minutes before
   a 5:30 PM start" is 5:00 PM on the clock, whatever the season. A preset is written in points, so applying it to an
   event's real date and times is this function and nothing else; a director's own clock times are points too. */
function volPointOf(raw) {
  var r = raw && typeof raw === "object" ? raw : {};
  var at = VOL_ANCHORS.indexOf(r.at) !== -1 ? r.at : "start";
  var min = Math.round(Number(r.min) || 0), day = Math.round(Number(r.day) || 0);
  var clock = at === "clock" && volMin(r.clock) >= 0 ? volHHMM(volMin(r.clock)) : "";
  return { at: at, min: Math.max(-1440, Math.min(1440, min)), day: Math.max(0, Math.min(VOL_LIM.days, day)), clock: clock };
}
function volEventTimes(ev) {
  var e = ev || {};
  return { date: volIsDate(e.date) ? e.date : "", start: volMin(e.start) >= 0 ? volHHMM(volMin(e.start)) : "",
           endDate: volIsDate(e.endDate) ? e.endDate : "", end: volMin(e.end) >= 0 ? volHHMM(volMin(e.end)) : "" };
}
/* A point resolved against an event: { date, time } or { problem }. */
function volResolvePoint(raw, ev) {
  var p = volPointOf(raw), t = volEventTimes(ev);
  if (!t.date) return { problem: "no-date" };
  var base = t.date, mins;
  if (p.at === "clock") {
    if (!p.clock) return { problem: "clock" };
    mins = volMin(p.clock);
  } else if (p.at === "start") {
    if (!t.start) return { problem: "no-start" };
    mins = volMin(t.start);
  } else {
    if (!t.end) return { problem: "no-end" };
    mins = volMin(t.end);
    if (p.at === "end") {
      base = t.endDate && t.endDate > t.date ? t.endDate : t.date;
      /* An event that ends after midnight with no end date written: its end is on the next day. */
      if (base === t.date && t.start && volMin(t.end) <= volMin(t.start)) base = volAddDays(t.date, 1);
    }
  }
  mins += p.min + p.day * 1440;
  var days = Math.floor(mins / 1440);
  mins -= days * 1440;
  return { date: volAddDays(base, days), time: volHHMM(mins) };
}
/* A shift resolved: its local start and end, the two instants, and its length in minutes; or { problem }. */
function volResolveShift(sh, ev) {
  var a = volResolvePoint(sh && sh.from, ev), b = volResolvePoint(sh && sh.to, ev);
  if (a.problem) return { problem: a.problem };
  if (b.problem) return { problem: b.problem };
  var s = volInstant(a.date, a.time), e = volInstant(b.date, b.time);
  if (!s || !e) return { problem: "time" };
  var minutes = volMinutesBetween(s, e);
  if (minutes <= 0) return { problem: "order" };
  if (minutes > VOL_LIM.longestShiftMin) return { problem: "long" };
  return { date: a.date, start: a.time, endDate: b.date, end: b.time, startsAt: s, endsAt: e, minutes: minutes };
}

/* ---- cleaning what an editor sends ----
   One function for a preset and an event's setup, so a preset cannot hold a role an event could not. `mint(prefix)`
   makes a new id where a role or shift arrives without one ("r" or "s"); ids that arrive are kept, so a sign-up names
   its shift across every later edit. Answers { roles } or { problem, role, shift } with indexes from 0. */
function volCleanRoles(raw, mint) {
  var list = Object.prototype.toString.call(raw) === "[object Array]" ? raw : [];
  if (list.length > VOL_LIM.roles) return { problem: "too-many-roles" };
  var out = [], seen = {};
  for (var i = 0; i < list.length; i++) {
    var r = list[i] && typeof list[i] === "object" ? list[i] : {};
    var name = mailOneLine(r.name).slice(0, VOL_LIM.name);
    if (!name) return { problem: "role-name", role: i };
    var rid = VOL_ID_RE.test(String(r.id || "")) && String(r.id).charAt(0) === "r" ? String(r.id) : mint("r");
    if (seen[rid]) return { problem: "duplicate-id", role: i };
    seen[rid] = 1;
    var shifts = Object.prototype.toString.call(r.shifts) === "[object Array]" ? r.shifts : [];
    if (!shifts.length) return { problem: "no-shifts", role: i };
    if (shifts.length > VOL_LIM.shiftsPerRole) return { problem: "too-many-shifts", role: i };
    var outS = [];
    for (var j = 0; j < shifts.length; j++) {
      var s = shifts[j] && typeof shifts[j] === "object" ? shifts[j] : {};
      var sid = VOL_ID_RE.test(String(s.id || "")) && String(s.id).charAt(0) === "s" ? String(s.id) : mint("s");
      if (seen[sid]) return { problem: "duplicate-id", role: i, shift: j };
      seen[sid] = 1;
      var kind = s.kind === "flex" ? "flex" : "fixed";
      var cap = s.capacity === null || s.capacity === "" || s.capacity === undefined || s.capacity === "unlimited" ? null
        : Math.round(Number(s.capacity));
      if (cap !== null && (!isFinite(cap) || cap < 1 || cap > VOL_LIM.capacity)) return { problem: "capacity", role: i, shift: j };
      var stay = kind === "flex" ? Math.round(Number(s.minStay) || 0) : 0;
      if (stay < 0 || stay > VOL_LIM.minStayMax || stay % VOL_STEP) return { problem: "min-stay", role: i, shift: j };
      outS.push({ id: sid, kind: kind, label: mailOneLine(s.label).slice(0, VOL_LIM.shiftLabel),
                  from: volPointOf(s.from), to: volPointOf(s.to), capacity: cap, minStay: stay });
    }
    out.push({ id: rid, name: name, duties: mailText(r.duties).slice(0, VOL_LIM.duties),
               instructions: mailText(r.instructions).slice(0, VOL_LIM.instructions),
               eligibility: mailText(r.eligibility).slice(0, VOL_LIM.eligibility), shifts: outS });
  }
  return { roles: out };
}
/* Every shift checked against a real event's times: { problem, role, shift } for the first that cannot be, or null. A
   flexible window must be long enough for its shortest stay. */
function volCheckAgainst(roles, ev) {
  for (var i = 0; i < roles.length; i++) {
    for (var j = 0; j < roles[i].shifts.length; j++) {
      var sh = roles[i].shifts[j], r = volResolveShift(sh, ev);
      if (r.problem) return { problem: r.problem, role: i, shift: j };
      if (sh.kind === "flex" && sh.minStay > r.minutes) return { problem: "min-stay-long", role: i, shift: j };
    }
  }
  return null;
}
/* An event's whole setup as it is stored: the words for everybody, the contact, when sign-ups open and close, the
   change cut-off, the reminder, the pause, the roles, and where it came from. `contact` is an account the server
   resolved; this keeps its shape only. */
function volCleanSetup(raw, mint) {
  var r = raw && typeof raw === "object" ? raw : {};
  var roles = volCleanRoles(r.roles, mint);
  if (roles.problem) return roles;
  if (!roles.roles.length) return { problem: "no-roles" };
  var opens = r.opensDate && volIsDate(r.opensDate) ? { date: r.opensDate, time: volMin(r.opensTime) >= 0 ? volHHMM(volMin(r.opensTime)) : "00:00" } : null;
  var closeRule = ["start", "end", "clock"].indexOf(r.closeRule) !== -1 ? r.closeRule : "end";
  var closes = closeRule === "clock" ? (volIsDate(r.closesDate) && volMin(r.closesTime) >= 0
    ? { date: r.closesDate, time: volHHMM(volMin(r.closesTime)) } : null) : null;
  if (closeRule === "clock" && !closes) return { problem: "closes" };
  var remind = r.reminderHours === null || r.reminderHours === undefined || r.reminderHours === "" ? null : Number(r.reminderHours);
  if (remind !== null && VOL_REMIND_CHOICES.indexOf(remind) === -1) return { problem: "remind" };
  var cutoff = Number(r.cutoffHours || 0);
  if (VOL_CUTOFF_CHOICES.indexOf(cutoff) === -1) return { problem: "cutoff" };
  var preset = r.preset && typeof r.preset === "object" && r.preset.id
    ? { id: String(r.preset.id).slice(0, 40), version: Math.max(1, Math.round(Number(r.preset.version) || 1)),
        name: mailOneLine(r.preset.name).slice(0, VOL_LIM.name) } : null;
  return {
    setup: {
      instructions: mailText(r.instructions).slice(0, VOL_LIM.instructions),
      meetAt: mailOneLine(r.meetAt).slice(0, VOL_LIM.meetAt),
      contact: mailOneLine(r.contact).toLowerCase().slice(0, 160),
      opensDate: opens ? opens.date : "", opensTime: opens ? opens.time : "",
      closeRule: closeRule, closesDate: closes ? closes.date : "", closesTime: closes ? closes.time : "",
      cutoffHours: cutoff, reminderHours: remind, mailPaused: r.mailPaused === true,
      preset: preset, roles: roles.roles
    }
  };
}

/* ---- when sign-ups are open ---- */
function volOpensAt(setup) { return setup.opensDate ? volInstant(setup.opensDate, setup.opensTime || "00:00") : ""; }
function volClosesAt(setup, ev) {
  var t = volEventTimes(ev);
  if (setup.closeRule === "clock") return volInstant(setup.closesDate, setup.closesTime);
  if (setup.closeRule === "start") return t.start ? volInstant(t.date, t.start) : volInstant(t.date, "00:00");
  var endDay = t.endDate || t.date;
  if (!t.end) return volInstant(volAddDays(endDay, 1), "00:00");
  var e = volResolvePoint({ at: "end", min: 0 }, ev);
  return e.problem ? "" : volInstant(e.date, e.time);
}
/* "open" | "closed" | "not-yet" | "ended" for a setup at an instant. */
function volWindow(state, setup, ev, nowIso) {
  if (state !== "open") return state === "off" ? "off" : "closed";
  var o = volOpensAt(setup), c = volClosesAt(setup, ev);
  if (o && nowIso < o) return "not-yet";
  if (c && nowIso >= c) return "ended";
  return "open";
}
/* The latest moment a member may still change or cancel their own sign-up themselves. */
function volCutoffAt(setup, startsAt) {
  var h = Number(setup.cutoffHours || 0), ms = Date.parse(startsAt);
  return isNaN(ms) ? "" : new Date(ms - h * 3600000).toISOString();
}

/* ---- capacity ----
   HOW A PARTIAL STAY USES A PLACE: a shift's capacity is the most people present AT ONCE. A flexible sign-up holds a
   place from its own start to its own end and nowhere else, so two people who each stay half a window share one
   place, and a third who wants the whole window needs a place free at every moment of it. The count only rises at
   somebody's start, so the busiest moment in [s, e) is at s or at one of the starts inside it. A fixed shift is the
   same rule with everybody's interval equal to the shift's. The server holds the same rule in SQL, under a lock on the
   event's setup row (migration 031, vol_place); the suite runs the two over the same cases. */
function volPeak(list, s, e, exceptId) {
  var pts = [s], i, best = 0;
  for (i = 0; i < list.length; i++) {
    var x = list[i];
    if (x.id === exceptId) continue;
    if (x.startsAt > s && x.startsAt < e) pts.push(x.startsAt);
  }
  for (var k = 0; k < pts.length; k++) {
    var n = 0, t = pts[k];
    for (i = 0; i < list.length; i++) {
      var y = list[i];
      if (y.id !== exceptId && y.startsAt <= t && y.endsAt > t) n++;
    }
    if (n > best) best = n;
  }
  return best;
}
/* The places free at each moment of a window, as segments [{ from, to, taken }] — what a member sees before choosing a
   flexible time, and what the staffing view draws. */
function volSegments(list, s, e) {
  var cuts = [s, e], i;
  for (i = 0; i < list.length; i++) {
    if (list[i].startsAt > s && list[i].startsAt < e) cuts.push(list[i].startsAt);
    if (list[i].endsAt > s && list[i].endsAt < e) cuts.push(list[i].endsAt);
  }
  cuts.sort();
  var out = [];
  for (i = 0; i + 1 < cuts.length; i++) {
    if (cuts[i] === cuts[i + 1]) continue;
    var n = 0;
    for (var j = 0; j < list.length; j++) if (list[j].startsAt <= cuts[i] && list[j].endsAt > cuts[i]) n++;
    if (out.length && out[out.length - 1].taken === n) out[out.length - 1].to = cuts[i + 1];
    else out.push({ from: cuts[i], to: cuts[i + 1], taken: n });
  }
  return out;
}
/* Whether a member's chosen [s, e) fits a resolved shift: "" or the reason. */
function volFitProblem(sh, res, s, e) {
  if (!s || !e || e <= s) return "order";
  if (sh.kind === "fixed") return s === res.startsAt && e === res.endsAt ? "" : "fixed";
  if (s < res.startsAt || e > res.endsAt) return "outside";
  var mins = volMinutesBetween(s, e);
  if (mins % VOL_STEP || volMinutesBetween(res.startsAt, s) % VOL_STEP) return "step";
  if (mins < (sh.minStay || VOL_STEP)) return "short";
  return "";
}
/* Two of one person's commitments that overlap in time: [{ a, b }] by id. Shown, never hidden, never refused. */
function volOverlaps(mine) {
  var out = [];
  for (var i = 0; i < mine.length; i++) {
    for (var j = i + 1; j < mine.length; j++) {
      if (mine[i].startsAt < mine[j].endsAt && mine[j].startsAt < mine[i].endsAt) out.push({ a: mine[i].id, b: mine[j].id });
    }
  }
  return out;
}

/* ---- when an event's times or a shift's rule change ----
   Where an existing sign-up goes. A fixed shift's volunteers take the shift's new times. A flexible volunteer keeps the
   same place inside the window — moved by as much as the window's start moved — and is cut to the new window when it
   no longer fits. Nobody is dropped: a sign-up that cannot keep its shortest stay is moved anyway and marked, and the
   preview names it before anybody presses Apply. Answers { startsAt, endsAt, date, start, endDate, end, changed,
   squeezed }. */
function volRealign(sh, oldRes, newRes, signup) {
  var out = { startsAt: signup.startsAt, endsAt: signup.endsAt, changed: false, squeezed: false };
  if (sh.kind === "fixed") {
    out.startsAt = newRes.startsAt; out.endsAt = newRes.endsAt;
  } else {
    var delta = oldRes && oldRes.startsAt ? Date.parse(newRes.startsAt) - Date.parse(oldRes.startsAt) : 0;
    var s = new Date(Date.parse(signup.startsAt) + delta).toISOString();
    var e = new Date(Date.parse(signup.endsAt) + delta).toISOString();
    if (s < newRes.startsAt) s = newRes.startsAt;
    if (e > newRes.endsAt) e = newRes.endsAt;
    if (e <= s || volMinutesBetween(s, e) < (sh.minStay || VOL_STEP)) {
      out.squeezed = true;
      if (e <= s) { s = newRes.startsAt; e = newRes.endsAt; }
    }
    out.startsAt = s; out.endsAt = e;
  }
  out.changed = out.startsAt !== signup.startsAt || out.endsAt !== signup.endsAt;
  var a = volLocal(out.startsAt), b = volLocal(out.endsAt);
  out.date = a.date; out.start = a.time; out.endDate = b.date; out.end = b.time;
  return out;
}

/* ---- presets ----
   THE FIVE, drawn from the OPS sign-up sheets (docs/VOLUNTEER-SIGNUPS.md lists the sheets, what repeated, and every
   conflict). Times are points measured from the event's own start and end, so one preset fits any date. Applying one
   makes the event's own copy: a later edit to the preset never reaches an event that already used it. Capacities are
   the number of rows the sheets most often offered. Eligibility notes are kept as words a member reads; none of them is
   enforced, because the sheets do not say which are still current. */
function volP(at, min, day) { return { at: at, min: min, day: day || 0, clock: "" }; }
function volS(kind, from, to, cap, stay, label) {
  return { kind: kind, from: from, to: to, capacity: cap, minStay: stay || 0, label: label || "" };
}
var VOL_PRESETS = [
  { id: "craft-night", name: "Craft Night", version: 1, daily: false,
    instructions: "If you can only come for part of the time, choose the part you can be there for.",
    meetAt: "",
    roles: [
      { name: "Photographer", duties: "Take photos during the event.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", 0), volP("end", 0), 1, 30)] },
      { name: "Set Up", duties: "Assist with set up.", instructions: "Find the directors near the Student Mental Health Hub or the event room.",
        eligibility: "", shifts: [volS("fixed", volP("start", -30), volP("start", 15), 5, 0)] },
      { name: "Check-In Table", duties: "Help participants check in, give out name tags and share directions.",
        instructions: "", eligibility: "", shifts: [volS("flex", volP("start", -15), volP("end", 0), 2, 30)] },
      { name: "Peer Facilitator", duties: "Have conversations and assist artistically shy peers.", instructions: "",
        eligibility: "", shifts: [volS("flex", volP("start", 0), volP("end", 0), 8, 30)] }
    ] },
  { id: "dogs-on-call", name: "Dogs on Call", version: 1, daily: false,
    instructions: "If you can only come for part of the time, choose the part you can be there for.",
    meetAt: "Student Mental Health Hub",
    roles: [
      { name: "Photographer", duties: "Take photos during the event.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", 0), volP("end", 0), 1, 30)] },
      { name: "Set Up", duties: "Assist with set up.", instructions: "Meet at the Student Mental Health Hub.", eligibility: "",
        shifts: [volS("fixed", volP("start", -15), volP("start", 15), 2, 0)] },
      { name: "Dogs on Call Primary Contact", duties: "Be the event's contact for the therapy animal teams.", instructions: "",
        eligibility: "Authorized employees only.", shifts: [volS("fixed", volP("start", -15), volP("end", 15), 1, 0)] },
      { name: "Check-In Table", duties: "Help participants check in and moderate the number of participants entering the room.",
        instructions: "", eligibility: "", shifts: [volS("flex", volP("start", -15), volP("end", 15), 2, 30)] },
      { name: "Peer Facilitator", duties: "Have conversations and moderate the number of participants around each therapy animal team.",
        instructions: "", eligibility: "", shifts: [volS("flex", volP("start", 0), volP("end", 0), 2, 30)] }
    ] },
  { id: "navigating-housing", name: "Navigating Housing", version: 1, daily: false,
    instructions: "", meetAt: "",
    roles: [
      { name: "Photographer", duties: "Take photos during the event.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", 0), volP("end", 0), 1, 30)] },
      { name: "Food Pickup & Set Up", duties: "Pick up the food and set it up.", instructions: "", eligibility: "",
        shifts: [volS("fixed", volP("start", -30), volP("start", 15), 1, 0)] },
      { name: "Set Up", duties: "Help transport supplies and set up.", instructions: "Meet at the Student Mental Health Hub.",
        eligibility: "", shifts: [volS("fixed", volP("start", -30), volP("start", 30), 3, 0)] },
      { name: "Check-In Table", duties: "Help participants check in.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", -15), volP("start", 30), 2, 30)] },
      { name: "Presenter", duties: "Give the 45-minute presentation.", instructions: "",
        eligibility: "Public speaking skills and familiarity with the Navigating Housing content required. Contact the event's primary contact if you are interested.",
        shifts: [volS("fixed", volP("start", -15), volP("start", 60), 1, 0)] },
      { name: "Panel Moderator", duties: "Moderate the student panel using Canva Live questions.", instructions: "",
        eligibility: "Public speaking skills and familiarity with the Navigating Housing content required. Contact the event's primary contact if you are interested.",
        shifts: [volS("fixed", volP("start", -15), volP("end", 15), 1, 0)] },
      { name: "Student Panelist", duties: "Answer moderated questions about your experience with off-campus housing.",
        instructions: "You do not need to know the workshop content ahead of time. Sample questions and answers will be provided.",
        eligibility: "", shifts: [volS("fixed", volP("start", 0), volP("end", 0), 3, 0)] },
      { name: "Navigating Housing Helper", duties: "Assist with check-in, food and handing out materials.",
        instructions: "No public speaking is required for this role.", eligibility: "",
        shifts: [volS("flex", volP("start", -15), volP("end", 30), 2, 30)] }
    ] },
  { id: "tabling", name: "Tabling / Organization Fair", version: 1, daily: true,
    instructions: "", meetAt: "Student Mental Health Hub",
    roles: [
      { name: "Set Up", duties: "Bring the table supplies and set up.", instructions: "Meet at the Student Mental Health Hub, and be at the table by the start time.",
        eligibility: "", shifts: [volS("fixed", volP("start", -45), volP("start", 0), 2, 0)] },
      { name: "Tabling", duties: "Staff the table and talk with students who stop by.", instructions: "", eligibility: "",
        shifts: [volS("fixed", volP("start", 0), volP("start", 90), 2, 0, "Shift 1"),
                 volS("fixed", volP("start", 90), volP("start", 150), 2, 0, "Shift 2"),
                 volS("fixed", volP("start", 150), volP("dayEnd", 30), 2, 0, "Shift 3 and clean-up")] }
    ] },
  { id: "open-house", name: "Open House / General Event", version: 1, daily: false,
    instructions: "Choose the times you can be there. You can sign up for more than one block.", meetAt: "",
    roles: [
      { name: "Photographer", duties: "Take photos during the event.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", 0), volP("end", 0), 1, 30)] },
      { name: "Set Up", duties: "Assist with set up.", instructions: "Meet at the Student Mental Health Hub.", eligibility: "",
        shifts: [volS("fixed", volP("start", -60), volP("start", 0), 4, 0)] },
      { name: "Event Helper", duties: "Help run the event wherever you are needed.", instructions: "", eligibility: "",
        shifts: [volS("flex", volP("start", 0), volP("end", 0), null, 30)] }
    ] }
];
/* A preset applied to an event: the event's own copy, ids made fresh, and on a multi-day event with a daily preset
   each shift repeated for every day ("end" read as that day's end). Answers the setup an editor starts from. */
function volFromPreset(p, ev, mint) {
  var t = volEventTimes(ev);
  var days = p.daily && t.endDate && t.endDate > t.date ? Math.min(VOL_LIM.days, volDayGap(t.date, t.endDate)) + 1 : 1;
  var roles = [];
  for (var i = 0; i < p.roles.length; i++) {
    var r = p.roles[i], shifts = [];
    for (var d = 0; d < days; d++) {
      for (var j = 0; j < r.shifts.length; j++) {
        var s = r.shifts[j];
        var fix = function (pt) {
          var q = volPointOf(pt);
          if (days > 1) { if (q.at === "end") q.at = "dayEnd"; q.day += d; }
          return q;
        };
        shifts.push({ id: mint("s"), kind: s.kind, label: s.label || "", from: fix(s.from), to: fix(s.to),
                      capacity: s.capacity, minStay: s.minStay || 0 });
      }
    }
    roles.push({ id: mint("r"), name: r.name, duties: r.duties, instructions: r.instructions, eligibility: r.eligibility,
                 shifts: shifts });
  }
  return { instructions: p.instructions || "", meetAt: p.meetAt || "", contact: "", opensDate: "", opensTime: "",
           closeRule: "end", closesDate: "", closesTime: "", cutoffHours: 0, reminderHours: null, mailPaused: false,
           preset: { id: p.id, version: p.version || 1, name: p.name }, roles: roles };
}
/* The presets as the editor offers them: the five above, each replaced by the edited copy a director saved under its
   id, plus the ones made from scratch; a retired one is left out unless `withRetired`. `stored` is the vol_presets
   rows as { id, name, version, retired, daily, data }. */
function volPresetList(stored, withRetired) {
  var byId = {}, out = [], i;
  var rows = Object.prototype.toString.call(stored) === "[object Array]" ? stored : [];
  for (i = 0; i < rows.length; i++) byId[rows[i].id] = rows[i];
  var take = function (p, builtin) {
    var row = byId[p.id];
    var q = row ? { id: row.id, name: row.name, version: row.version, daily: !!(row.data && row.data.daily),
                    instructions: (row.data && row.data.instructions) || "", meetAt: (row.data && row.data.meetAt) || "",
                    roles: (row.data && row.data.roles) || [], retired: !!row.retired, builtin: builtin,
                    edited: builtin && Number(row.version) > (p.version || 1) }
      : { id: p.id, name: p.name, version: p.version, daily: !!p.daily, instructions: p.instructions, meetAt: p.meetAt,
          roles: p.roles, retired: false, builtin: builtin, edited: false };
    if (withRetired || !q.retired) out.push(q);
  };
  for (i = 0; i < VOL_PRESETS.length; i++) take(VOL_PRESETS[i], true);
  for (i = 0; i < rows.length; i++) {
    var isBuilt = false;
    for (var k = 0; k < VOL_PRESETS.length; k++) if (VOL_PRESETS[k].id === rows[i].id) isBuilt = true;
    if (!isBuilt) take(rows[i], false);
  }
  return out;
}

/* ---- the count of events per person ----
   RECORDED EVENTS is the distinct union of the events a person signed up for and the entries a director added by hand,
   an entry linked to an event counted once with that event. A sign-up counts while it is active and its event was not
   cancelled; several roles or shifts at one event are one event. A sign-up is not proof anybody came, and the figures
   are named for what they are: Signed Up, Manually Added, Recorded. `signups` are { username, eventId, eventDate,
   status, cancelled }, `credits` are { id, username, eventId, date, state }; `from` and `to` bound the dates, each
   inclusive, either may be "". Answers rows sorted by Recorded, most first. */
function volTally(signups, credits, from, to) {
  var by = {}, i;
  var inRange = function (d) { return (!from || d >= from) && (!to || d <= to); };
  var row = function (u) {
    if (!by[u]) by[u] = { username: u, signedUp: {}, manual: {}, recorded: {} };
    return by[u];
  };
  for (i = 0; i < signups.length; i++) {
    var s = signups[i];
    if (s.status !== "active" || s.cancelled || !inRange(s.eventDate)) continue;
    var r = row(s.username);
    r.signedUp[s.eventId] = s.eventDate;
    r.recorded["e:" + s.eventId] = s.eventDate;
  }
  for (i = 0; i < credits.length; i++) {
    var c = credits[i];
    if (c.state !== "active" || !inRange(c.date)) continue;
    var q = row(c.username);
    q.manual[c.id] = c.date;
    q.recorded[c.eventId ? "e:" + c.eventId : "c:" + c.id] = c.date;
  }
  var out = [];
  for (var u in by) {
    if (!Object.prototype.hasOwnProperty.call(by, u)) continue;
    out.push({ username: u, signedUp: Object.keys(by[u].signedUp).length, manual: Object.keys(by[u].manual).length,
               recorded: Object.keys(by[u].recorded).length });
  }
  out.sort(function (a, b) { return b.recorded - a.recorded || (a.username < b.username ? -1 : 1); });
  return out;
}
/* The dates of an academic year that starts on `month`/`day` of `year`. */
function volYearRange(year, month, day) {
  var y = Math.round(Number(year));
  var start = y + "-" + volPad(month) + "-" + volPad(day);
  return { from: start, to: volAddDays((y + 1) + "-" + volPad(month) + "-" + volPad(day), -1) };
}

/* ---- the CSV of one event's sign-ups ----
   The columns and one row per sign-up, values only. Each half writes them out with its own quoter (csvCell in
   netlify/lib/csv.mjs, csvFileCell in app.js), which is where a value beginning = + - @ is defused. Separate from the
   events file: that one describes events, this one says who signed up for one. */
var VOL_CSV_COLS = ["Sign-Up ID", "Name", "Email", "Role", "Shift", "Date", "Start", "End Date", "End", "Minutes",
  "Duration", "Status", "Signed Up At", "Changed At", "Ended At", "Ended By"];
function volCsvRows(signups) {
  var out = [];
  for (var i = 0; i < signups.length; i++) {
    var s = signups[i];
    out.push([s.id, s.name, s.username, s.roleName, s.shiftLabel || "", s.date, volTimeWords(s.start), s.endDate,
              volTimeWords(s.end), String(s.minutes), volDuration(s.minutes),
              s.status === "active" ? "Signed Up" : s.status === "cancelled" ? "Cancelled" : "Removed",
              s.createdAt || "", s.updatedAt || "", s.endedAt || "", s.endedByName || ""]);
  }
  return out;
}

/* ---- the emails ----
   Drawn the way the SPILL emails are (info card, instructions callout, a button that is text, inline styles in a
   table, 600px wide and full width on a phone, fallback fonts, a plain-text twin), in Connect's colours (MAIL_COLOR).
   No picture at all, so there is nothing to describe and nothing to block; the brand is a line of words. The link is
   the event's own page, the same for every reader. `d` is:
     person    { name }
     event     { id, name, date, endDate, location }
     role      { name, duties, instructions, eligibility }        (not for vol_message)
     slot      { date, start, endDate, end, minutes, label, startsAt, endsAt } (not for vol_message)
     setup     { instructions, meetAt, contactName, contactAddress }
     was       { roleName, date, start, endDate, end }               (vol_change: what it said before)
     reason    "self" | "director" | "event" | "shift"               (vol_cancel)
     message   { subject, body, fromName }                           (vol_message)
     remindHours, test
   Answers { subject, html, text }. Preview and send call this one function. */
/* The subjects, the confirmation's and change's and reminder's first lines, the four cancellation sentences and
   the message heading are Nicholas's supplied texts of 13 November 2026 (EMAIL-TEMPLATES), set line for line —
   his spelling included ("canceled" in the cancellation words). The heads, labels, buttons and the rest of the
   frame are unchanged. */
var VOL_WORDS = {
  brand: "Badger Supports Connect",
  confirmSubject: "Volunteer sign-up confirmed for {event}, {date}",
  confirmHead: "You're signed up",
  confirmIntro: "Thank you for volunteering. Please review your shift details and any instructions below.",
  changeSubject: "Your volunteer sign-up changed for {event}, {date}",
  changeHead: "Your sign-up has changed",
  changeIntro: "The details of your sign-up have changed.",
  cancelSubject: "Volunteer sign-up canceled for {event}, {date}",
  cancelHead: "Your sign-up is cancelled",
  cancelSelf: "You canceled your shift. No further action is needed.",
  cancelDirector: "A Badger Supports director canceled your shift. If this was unexpected, please reply to this email.",
  cancelEvent: "Volunteer sign-ups for this event have been canceled. Thank you for offering your time.",
  cancelShift: "This shift is no longer available, and your sign-up was canceled. Please reply if you have questions.",
  remindSubject: "Volunteer reminder for {event}, {date} at {time}",
  remindHead: "See you soon",
  remindIntro: "Please check your shift time, meeting location, and any instructions below.",
  messageHead: "Message about {event}",
  labelEvent: "Event", labelDate: "Date", labelTime: "Time", labelLength: "Length", labelWhere: "Where",
  labelMeet: "Meet at", labelRole: "Role", labelDuties: "What you'll do", labelBefore: "Before",
  clockChange: "The clocks change during this shift.",
  eligibility: "Who this role is for",
  instructionsHead: "Instructions",
  contactHead: "Questions",
  contactLine: "Reply to this email, or contact {name}.",
  contactNoName: "Reply to this email.",
  button: "View or Change Your Sign-Up",
  buttonCancelled: "See the Event",
  foot: "You are getting this email because you signed up to volunteer on Badger Supports Connect. " +
    "You can turn confirmation and reminder emails off in My Account.",
  footMessage: "You are getting this email because you are signed up to volunteer for this event. " +
    "You can turn confirmation and reminder emails off in My Account.",
  testPrefix: "[Test] "
};
function volFill(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
}
function volShortDate(ymd) {
  if (!volIsDate(ymd)) return "";
  var p = String(ymd).split("-").map(Number);
  var wd = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  var s = VOL_DAYS[wd].slice(0, 3) + " " + VOL_MONTHS[p[1] - 1].slice(0, 3) + " " + p[2];
  if (p[0] !== Number(new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", year: "numeric" }))) s += ", " + p[0];
  return s;
}
/* AN EVENT'S OWN ADDRESS ON THE LIVE SITE — the link a volunteer email carries and the one the Share button hands
   on (his request of 20 October 2026). It keeps its place through sign-in, so somebody who follows it signed out
   lands on the event once signed in. */
function volEventLink(id) {
  return MAIL_SITE + "/#/events/" + encodeURIComponent(String(id || ""));
}
/* ---- the words a super admin may change ----
   His request of 20 October 2026: "I need to be able to edit the volunteer emails the same way as the welcome to the
   intranet emails". Only what was changed is stored (kv `vol_mail_words`), and every part not changed is VOL_WORDS,
   so a default improved here reaches every email nobody rewrote. Each part has a limit and the placeholders it may
   carry; `need` is the one it must keep, Badger SPILL's rule for its own templates, so no subject can lose the event's
   name and no contact line the contact. `blank` marks an intro an email can go without. The test prefix is not one of
   them: a test always says it is a test. */
var VOL_EVENT_VARS = ["event", "date", "time"];
var VOL_TEXT = {
  brand: { max: 60 },
  confirmSubject: { max: 150, vars: VOL_EVENT_VARS, need: ["event"] },
  confirmHead: { max: 80, vars: VOL_EVENT_VARS },
  confirmIntro: { max: 600, vars: VOL_EVENT_VARS, blank: true },
  changeSubject: { max: 150, vars: VOL_EVENT_VARS, need: ["event"] },
  changeHead: { max: 80, vars: VOL_EVENT_VARS },
  changeIntro: { max: 600, vars: VOL_EVENT_VARS, blank: true },
  cancelSubject: { max: 150, vars: VOL_EVENT_VARS, need: ["event"] },
  cancelHead: { max: 80, vars: VOL_EVENT_VARS },
  cancelSelf: { max: 600, vars: VOL_EVENT_VARS },
  cancelDirector: { max: 600, vars: VOL_EVENT_VARS },
  cancelEvent: { max: 600, vars: VOL_EVENT_VARS },
  cancelShift: { max: 600, vars: VOL_EVENT_VARS },
  remindSubject: { max: 150, vars: VOL_EVENT_VARS, need: ["event"] },
  remindHead: { max: 80, vars: VOL_EVENT_VARS },
  remindIntro: { max: 600, vars: VOL_EVENT_VARS, blank: true },
  messageHead: { max: 80, vars: ["event", "date"] },
  labelEvent: { max: 30 }, labelDate: { max: 30 }, labelTime: { max: 30 }, labelLength: { max: 30 },
  labelWhere: { max: 30 }, labelMeet: { max: 30 }, labelRole: { max: 30 }, labelDuties: { max: 30 },
  labelBefore: { max: 30 },
  clockChange: { max: 150 },
  eligibility: { max: 60 },
  instructionsHead: { max: 40 },
  contactHead: { max: 40 },
  contactLine: { max: 200, vars: ["name"], need: ["name"] },
  contactNoName: { max: 200 },
  button: { max: 40 },
  buttonCancelled: { max: 40 },
  foot: { max: 300 },
  footMessage: { max: 300 }
};
function volOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
/* The placeholders some words use, each once, in the order they first appear. */
function volWordVars(s) {
  var out = [], re = /\{(\w+)\}/g, m;
  while ((m = re.exec(String(s)))) if (out.indexOf(m[1]) === -1) out.push(m[1]);
  return out;
}
/* One part as it would be stored, or { problem, name }: "type" not words, "long" over its limit, "var" a placeholder
   this part cannot fill, "need" the placeholder it has to keep. `name` is the placeholder. */
function volCleanWord(key, v) {
  var f = VOL_TEXT[key];
  if (typeof v !== "string") return { problem: "type", name: "" };
  var t = mailOneLine(v);
  if (t.length > f.max) return { problem: "long", name: "" };
  var used = volWordVars(t), may = f.vars || [], need = f.need || [];
  for (var i = 0; i < used.length; i++) if (may.indexOf(used[i]) === -1) return { problem: "var", name: used[i] };
  if (t === "") return { value: t };
  for (var j = 0; j < need.length; j++) if (used.indexOf(need[j]) === -1) return { problem: "need", name: need[j] };
  return { value: t };
}
/* A stored row, read back: only parts this build has, each one it may hold, and none equal to its default — so two
   rows compare as text, and a row written by another build draws as the defaults wherever it no longer fits. */
function volCleanWords(raw) {
  var r = raw && typeof raw === "object" && Object.prototype.toString.call(raw) !== "[object Array]" ? raw : {}, out = {};
  for (var k in VOL_TEXT) {
    if (!volOwn(VOL_TEXT, k) || !volOwn(r, k) || r[k] == null) continue;
    var c = volCleanWord(k, r[k]);
    if (!c.problem && (c.value !== "" || VOL_TEXT[k].blank) && c.value !== VOL_WORDS[k]) out[k] = c.value;
  }
  return out;
}
/* A save applied to what is stored. null puts a part back to its default, and so does "" unless the part may be
   empty. Answers { words } or { problem, key, name }, and a problem changes nothing: "empty" nothing was named,
   "key" a part this build does not have, and volCleanWord's four. */
function volMergeWords(stored, change) {
  if (!change || typeof change !== "object" || Object.prototype.toString.call(change) === "[object Array]") return { problem: "empty", key: "", name: "" };
  var keys = Object.keys(change);
  if (!keys.length) return { problem: "empty", key: "", name: "" };
  var next = volCleanWords(stored);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i], v = change[k];
    if (!volOwn(VOL_TEXT, k)) return { problem: "key", key: k, name: "" };
    if (v == null || (v === "" && !VOL_TEXT[k].blank)) { delete next[k]; continue; }
    var c = volCleanWord(k, v);
    if (c.problem) return { problem: c.problem, key: k, name: c.name };
    if ((c.value === "" && !VOL_TEXT[k].blank) || c.value === VOL_WORDS[k]) delete next[k];
    else next[k] = c.value;
  }
  return { words: volCleanWords(next) };
}
/* What Change History is told: each part the save named, before and after, null for the default. */
function volWordsLog(was, now, change) {
  var prev = {}, next = {};
  Object.keys(change).forEach(function (k) {
    prev[k] = volOwn(was, k) ? was[k] : null;
    next[k] = volOwn(now, k) ? now[k] : null;
  });
  return { prev: prev, next: next };
}
/* Every word as the emails use it: what was stored, and VOL_WORDS for the rest. */
function volEffectiveWords(stored) {
  var s = volCleanWords(stored), out = {};
  for (var k in VOL_WORDS) if (volOwn(VOL_WORDS, k)) out[k] = volOwn(s, k) ? s[k] : VOL_WORDS[k];
  return out;
}
/* THE SAMPLE SIGN-UP the word editor previews and a test is drawn from: nobody's, at no real event, a week after
   `today`, with the person looking at it as both the reader and the contact. `reason` picks a cancellation's
   sentence. The same sample on the server and in the editor, so the test that arrives is the email that was shown. */
function volSample(kind, today, me, reason) {
  var day = volIsDate(today) ? volAddDays(today, 7) : "";
  var who = me || {};
  var d = {
    person: { name: who.name || "" },
    event: { id: "", name: "Fall Resource Fair", date: day, endDate: day, location: "Union South" },
    role: { name: "Welcome Table", duties: "Greet people as they arrive and point them to the right table.",
            instructions: "", eligibility: "Open to every member." },
    slot: { date: day, start: "10:00", endDate: day, end: "12:00", minutes: 120, label: "",
            startsAt: volInstant(day, "10:00"), endsAt: volInstant(day, "12:00") },
    setup: { instructions: "Wear your Badger Supports shirt if you have one.", meetAt: "The front desk",
             contactName: who.name || "", contactAddress: who.address || "" },
    was: null, reason: "", remindHours: 24
  };
  if (kind === "vol_change") d.was = { roleName: "Welcome Table", date: day, start: "09:00", endDate: day, end: "11:00" };
  if (kind === "vol_cancel") d.reason = reason === "director" || reason === "event" || reason === "shift" ? reason : "self";
  if (kind === "vol_message") {
    d.message = { subject: "Parking for Saturday",
                  body: "Thank you for signing up. Park in Lot 17 and come in by the front doors.", fromName: who.name || "" };
  }
  return d;
}
function volMailRender(kind, d, opts) {
  var o = opts || {}, W = o.words ? volEffectiveWords(o.words) : VOL_WORDS, C = MAIL_COLOR, F = MAIL_FIXED;
  var ev = d.event || {}, role = d.role || {}, slot = d.slot || {}, setup = d.setup || {};
  var first = mailFirstName(d.person && d.person.name);
  var greet = first ? F.greeting.replace("{first}", first) : F.greetingNoName;
  var dateKey = slot.date || ev.date;
  var vars = { event: mailOneLine(ev.name), date: volShortDate(dateKey), time: volTimeWords(slot.start) };
  var subject, head, intro;
  if (kind === "vol_confirm") { subject = W.confirmSubject; head = W.confirmHead; intro = W.confirmIntro; }
  else if (kind === "vol_change") { subject = W.changeSubject; head = W.changeHead; intro = W.changeIntro; }
  else if (kind === "vol_cancel") {
    subject = W.cancelSubject; head = W.cancelHead;
    intro = d.reason === "director" ? W.cancelDirector : d.reason === "event" ? W.cancelEvent : d.reason === "shift" ? W.cancelShift : W.cancelSelf;
  } else if (kind === "vol_remind") { subject = W.remindSubject; head = W.remindHead; intro = W.remindIntro; }
  else {
    subject = mailOneLine(d.message && d.message.subject).slice(0, VOL_LIM.subject);
    head = volFill(W.messageHead, vars); intro = "";
  }
  subject = (o.test ? W.testPrefix : "") + volFill(subject, vars);
  head = volFill(head, vars);
  intro = volFill(intro, vars);
  /* WF265-73: the reminder names its own lead time and says it is the only one, so a
     member who gets it days out knows no second reminder is coming. */
  var rh = Number(d.remindHours);
  if (kind === "vol_remind" && rh > 0) {
    var leadLine = "This reminder is set for " + rh + (rh === 1 ? " hour" : " hours") +
      " before your shift; it is the only reminder email for this shift.";
    intro = intro ? intro + " " + leadLine : leadLine;
  }
  var link = volEventLink(ev.id);
  var P = 'style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:16px;line-height:25px;color:' + C.ink + ';"';
  var h = [], t = [];
  var row = function (label, value) {
    if (!value) return;
    h.push('<tr><td valign="top" width="120" style="padding:6px 12px 6px 0;font-family:' + MAIL_FONT + ';font-size:12px;' +
      'line-height:20px;letter-spacing:.06em;text-transform:uppercase;color:' + C.muted + ';">' + mailEsc(label) + "</td>" +
      '<td valign="top" style="padding:6px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:21px;color:' + C.ink + ';">' +
      mailEsc(value).replace(/\n/g, "<br>") + "</td></tr>");
    t.push(label + ": " + value);
  };
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:20px 10px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';border-top:4px solid ' + C.accent + ';">');
  /* THE BANNER (his ruling, 15 November 2026, later the same day as the restyle): the standard
     banner picture at the head of the card, the same row mailShell draws at the head of every
     other email. The restyle that morning built this row and took it out again under this
     family's standing no-picture rule — kept since 19 October 2026 so that no picture of any
     kind rides in a volunteer email, the guard that keeps an open-count picture out of the
     family for good. He overruled it for the banner: the banner is a picture the reader is
     shown, not one that reports back, and the open-count picture stays where it has always
     been, on the welcome and the announcement alone. The suite's check now holds the banner
     present at the head — and still the only picture in the email. Everything else about this
     shell is as it was. */
  var ban = mailPic("banner");
  h.push('<tr><td style="padding:0;"><img src="' + mailEsc(ban.src) + '" width="' + ban.w + '" height="' + ban.h + '" alt="' +
    mailEsc(ban.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  h.push('<tr><td style="padding:22px 32px 0 32px;font-family:' + MAIL_FONT + ';font-size:12px;line-height:16px;' +
    'letter-spacing:.15em;text-transform:uppercase;font-weight:700;color:' + C.accent + ';">' + mailEsc(W.brand) + "</td></tr>");
  h.push('<tr><td style="padding:12px 32px 4px 32px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">');
  h.push('<h1 style="margin:0 0 14px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:28px;line-height:35px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(head) + "</h1>");
  h.push("<p " + P + ">" + mailEsc(greet) + "</p>");
  t.push(greet, "");
  if (intro) { h.push("<p " + P + ">" + mailEsc(intro) + "</p>"); t.push(intro, ""); }
  if (kind === "vol_message") {
    var paras = String(mailText(d.message && d.message.body)).split(/\n\n+/);
    for (var i = 0; i < paras.length; i++) {
      if (!paras[i]) continue;
      /* WF200 item 134: the director's words linkified the way the announcement path linkifies
         (mailLinkify — addresses and the site's name become links, nothing else can), before breaks. */
      h.push("<p " + P + ">" + mailLinkify(paras[i], C.link).replace(/\n/g, "<br>") + "</p>");
      t.push(paras[i], "");
    }
    if (d.message && d.message.fromName) {
      h.push('<p style="margin:0 0 18px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;font-weight:700;color:' +
        C.ink + ';">' + mailEsc(mailOneLine(d.message.fromName)) + "</p>");
      t.push(mailOneLine(d.message.fromName), "");
    }
  }
  /* THE CARD: what, when, where, which role. */
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.box + '" ' +
    'style="background-color:' + C.box + ';border-left:4px solid ' + C.accent + ';margin:4px 0 18px 0;"><tr>' +
    '<td style="padding:14px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
  row(W.labelEvent, mailOneLine(ev.name));
  if (kind === "vol_message") {
    row(W.labelDate, volDateWords(ev.date));
    row(W.labelTime, volSpanWords(slot.date, slot.start, slot.endDate, slot.end) +
      (volClockChanges(slot.startsAt, slot.endsAt) ? "\n" + W.clockChange : ""));
    row(W.labelLength, slot.minutes ? volDuration(slot.minutes) : "");
    row(W.labelRole, mailOneLine(role.name) + (slot.label ? " · " + mailOneLine(slot.label) : ""));
  } else {
    row(W.labelDate, volDateWords(slot.date));
    row(W.labelTime, volSpanWords(slot.date, slot.start, slot.endDate, slot.end) +
      (volClockChanges(slot.startsAt, slot.endsAt) ? "\n" + W.clockChange : ""));
    row(W.labelLength, slot.minutes ? volDuration(slot.minutes) : "");
    row(W.labelRole, mailOneLine(role.name) + (slot.label ? " · " + mailOneLine(slot.label) : ""));
    if (kind !== "vol_cancel") row(W.labelDuties, mailText(role.duties));
  }
  row(W.labelWhere, mailOneLine(ev.location));
  if (kind !== "vol_cancel") row(W.labelMeet, mailOneLine(setup.meetAt));
  if (kind === "vol_change" && d.was) {
    row(W.labelBefore, mailOneLine(d.was.roleName) + ", " + volDateWords(d.was.date) + ", " +
      volSpanWords(d.was.date, d.was.start, d.was.endDate, d.was.end));
  }
  h.push("</table></td></tr></table>");
  t.push("");
  /* THE CALLOUT: the event's instructions, then the role's, then who the role is for. */
  var notes = [];
  if (kind !== "vol_cancel" && kind !== "vol_message") {
    if (mailText(setup.instructions)) notes.push({ head: "", words: mailText(setup.instructions) });
    if (mailText(role.instructions)) notes.push({ head: mailOneLine(role.name), words: mailText(role.instructions) });
    if (mailText(role.eligibility)) notes.push({ head: W.eligibility, words: mailText(role.eligibility) });
  }
  if (notes.length) {
    h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">' +
      '<tr><td style="border:2px dotted ' + C.ink + ';padding:14px 18px 4px 18px;font-family:' + MAIL_FONT + ';">' +
      '<p style="margin:0 0 10px 0;font-size:12px;line-height:16px;letter-spacing:.15em;text-transform:uppercase;font-weight:700;' +
      'color:' + C.ink + ';">' + mailEsc(W.instructionsHead) + "</p>");
    t.push(W.instructionsHead.toUpperCase());
    for (var n = 0; n < notes.length; n++) {
      h.push('<p style="margin:0 0 10px 0;font-size:15px;line-height:22px;color:' + C.ink + ';">' +
        (notes[n].head ? "<strong>" + mailEsc(notes[n].head) + ":</strong> " : "") +
        mailEsc(notes[n].words).replace(/\n/g, "<br>") + "</p>");
      t.push((notes[n].head ? notes[n].head + ": " : "") + notes[n].words);
    }
    h.push("</td></tr></table>");
    t.push("");
  }
  /* THE BUTTON: words on red, at least 44 pixels tall, the same link for everybody. */
  var label = kind === "vol_cancel" ? W.buttonCancelled : W.button;
  h.push('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px 0;"><tr>' +
    '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;">' +
    '<a href="' + mailEsc(link) + '" style="display:inline-block;padding:14px 24px;font-family:' + MAIL_FONT + ';font-size:15px;' +
    'line-height:18px;font-weight:700;color:' + C.white + ';text-decoration:none;">' + mailEsc(label) + "</a></td></tr></table>");
  t.push(label + ": " + link, "");
  var who = mailOneLine(setup.contactName);
  var contact = who ? volFill(W.contactLine, { name: who + (setup.contactAddress ? " (" + setup.contactAddress + ")" : "") }) : W.contactNoName;
  h.push('<p style="margin:0 0 6px 0;font-family:' + MAIL_FONT + ';font-size:12px;line-height:16px;letter-spacing:.15em;' +
    'text-transform:uppercase;font-weight:700;color:' + C.ink + ';">' + mailEsc(W.contactHead) + "</p>");
  h.push('<p style="margin:0 0 22px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + C.ink + ';">' +
    mailEsc(contact) + "</p>");
  t.push(W.contactHead.toUpperCase(), contact, "");
  h.push("</td></tr>");
  var foot = kind === "vol_message" ? W.footMessage : W.foot;
  h.push('<tr><td bgcolor="' + C.box + '" style="background-color:' + C.box + ';padding:16px 32px;font-family:' + MAIL_FONT + ';' +
    'font-size:12.5px;line-height:19px;color:' + C.muted + ';">' + mailEsc(foot) + "<br>" + mailEsc(F.orgPlace) + " · " +
    mailEsc(F.orgAddress) + "</td></tr>");
  h.push("</table></td></tr></table>");
  t.push("---", foot, F.orgPlace, F.orgAddress);
  return { subject: subject, html: h.join(""), text: t.join("\n") };
}
/* VOLCORE:END */

export {
  VOL_SENDER, VOL_FROM_NAME, VOL_KINDS, VOL_SETUP_STATES, VOL_SIGNUP_STATES, VOL_LIM, VOL_REMIND_DEFAULT,
  VOL_REMIND_CHOICES, VOL_CUTOFF_CHOICES, VOL_STEP, VOL_MESSAGE_DAY_MAX, VOL_ID_RE, VOL_ANCHORS, VOL_PRESETS,
  VOL_CSV_COLS, VOL_WORDS, VOL_TEXT, VOL_EVENT_VARS,
  volIsDate, volMin, volHHMM, volAddDays, volDayGap, volInstant, volLocal, volDateWords, volTimeWords, volDuration,
  volSpanWords, volMinutesBetween, volClockChanges, volPointOf, volEventTimes, volResolvePoint, volResolveShift, volCleanRoles,
  volCheckAgainst, volCleanSetup, volOpensAt, volClosesAt, volWindow, volCutoffAt, volPeak, volSegments, volFitProblem,
  volOverlaps, volRealign, volFromPreset, volPresetList, volTally, volYearRange, volCsvRows, volMailRender, volShortDate, volEventLink,
  volWordVars, volCleanWord, volCleanWords, volMergeWords, volWordsLog, volEffectiveWords, volSample,
  MAIL_TZ as VOL_TZ,
};
