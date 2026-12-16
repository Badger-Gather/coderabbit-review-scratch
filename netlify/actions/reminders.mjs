/* reminders.mjs — MEMBER EMAIL REMINDERS (CONNECT-NOTIFICATION-SETTINGS parts 3, 4 and 5).
 *
 * WHAT THIS IS. Report alerts (parts 1 and 2, netlify/actions/reportalerts.mjs) email two fixed addresses when a
 * report arrives. This module is the member half of the same item: members choose which of the offered kinds of
 * email they receive, and Connect prompts them about their own work — a goal that has not been updated, and
 * public profile details that are still missing. Event sign-up email is the third kind a member can choose; the
 * emails themselves are the volunteer ones that already exist (netlify/actions/volunteer.mjs), and this module
 * holds only the member's choice about them (remEventOptOut, below).
 *
 * OFF UNTIL A SUPER ADMIN SWITCHES IT ON. One kv row, `reminders_settings`, holds the switch, which kinds are
 * offered, and how many days a goal or a profile may wait between prompts (goalDays, profileDays, whole days
 * from 1 to 90 — a setting on the screen, never a constant in the sweep). While the switch is off, or a kind is
 * off, nothing is queued for that kind. Saving the settings, and a member saving their own choices, queues
 * nothing and sends nothing.
 *
 * A MEMBER'S CHOICES ARE STATED, NEVER OBSERVED. One kv row per member, `rem_prefs:<username>`: the three kinds
 * as the member set them, and when the last prompt of each kind was queued. No row means every kind is on and
 * no prompt has been sent — nobody is enrolled or unenrolled by anything but their own save. The rows are kept
 * off `people.profile` on purpose (migration 016's C5 lesson: a whole-object read-modify-write loses saves).
 *
 * HOW A PROMPT LEAVES. As a row in mail_outbox, kind `rem_goal` or `rem_profile`, approved when queued, filed
 * under the member's own account and addressed to the address on file (their username), from directors@ like
 * the volunteer, invitation and report alert email. netlify/actions/mail.mjs hands one to the sender only while
 * the switch is on AND the sender runs as directors@ at version 2 or later (invSenderOk); it retries a passing
 * refusal the way it retries those, blanks the body once sent as it does for invitation and hiring email, and
 * keeps these rows out of the Email pane. A failed one is shown on the Email Reminders screen with Try Again.
 *
 * WHEN A PROMPT IS QUEUED. remSweep() runs at the head of remClaimable() — the arrangement volunteer reminders
 * use (volClaimable runs volSweepReminders) — so the sender's ordinary checks drive it and there is no second
 * scheduler. A goal prompt is due when the member's own latest activity on an active goal (the goal's creation,
 * or their own latest update on one) is at least goalDays old, and at least goalDays have passed since the last
 * goal prompt. A profile prompt is due the same way against profileDays while P1's configured details are still
 * missing (profileCompletionMap in netlify/actions/public.mjs — the one copy of that rule). Each prompt is
 * named by its kind, member and due date (dedupe_key rem:<kind>:<username>:<date>), so a sweep that runs twice
 * queues it once. remNextDue() tells the quiet layer when the next prompt falls due by the clock alone.
 *
 * NOTHING INAPPROPRIATE IS SENT. remClaimable() looks again before handing a row over: the switch and the kind
 * still on, the member not opted out since, the account still active, and the condition still true — an active
 * goal remains, the profile details are still missing. A row that fails is taken out with its reason, the way
 * a volunteer email that stopped being true is taken out.
 *
 * WHAT A PROMPT SAYS. The member's own facts only: their name, and every active goal they hold with the day
 * they last updated it (GOAL WORDING, below), or which of their own public profile details are missing — and
 * a link to the screen where the work is done. It names nobody else and carries nothing from any report.
 * Part 5's reference is Badger SPILL's
 * notification discipline — a prompt drawn from the sending system's own records, nothing carried across from
 * another system — so nothing of SPILL's, and in particular none of its confidential case content, is read or
 * sent here; the two codebases share no mail code.
 *
 * HOW A PROMPT IS DRAWN (MAIL-CENTER, 12 November 2026). Through the standard Connect mail frame —
 * the banner, the Baloo 2 heading, the red button, the Resources band and the footer band of
 * netlify/lib/mailtpl.mjs — not the bare private frame it had; and its wording is server text
 * (netlify/lib/srvtext.mjs), editable in Admin › Mail › Email Templates. Both are written out at
 * remFrame and at this module's fmt.
 *
 * GOAL WORDING (12 November 2026). The owner rewrote the goal prompt's words in that editor and found the
 * editor could not carry them: no field's built-in named {name}, and fmtSrv uses a saved wording only when
 * its placeholders are exactly the built-in's, so his greeting naming {name} was passed over without a
 * word; and the drawing named only the one goal waiting longest, with its due date — there was no way to
 * list every goal. The drawing now takes the member's name and every goal with the day it was last updated:
 * srv:rem:goal-first greets {name}, srv:rem:goal-list introduces the list, and srv:rem:goal-item is drawn
 * once per goal with {title} and {when}, the last-updated day. His words are the built-ins, so the email he
 * wrote is the email sent with nothing saved over it. A member with no active goal is never queued a goal
 * prompt (the sweep), and the drawing with an empty list leaves the introduction and the list out rather
 * than promise goals that are not there.
 *
 * Twin: the Mock's myReminderSettings, saveMyReminderSettings, adminReminders, adminSaveReminders,
 * adminRetryReminder and mockRemSweep in repo/assets/js/app.js. ops/suite_reminders.mjs compares the two.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, shortId, shownName } from "../lib/store.mjs";
import { withBeat, beatOf } from "../lib/quiet.mjs";
import { MAIL_SITE, MAIL_TZ, MAIL_COLOR, MAIL_FONT, MAIL_FIXED, MAIL_HEAD_FONT, mailEsc, mailOneLine, mailPic, mailDocument } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME, volLocal } from "../lib/volcore.mjs";
import { invSenderOk } from "./invites.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs): a wording saved in the overrides
   document wins over the built-in as written, placeholders or not, so its email wording is editable in
   Admin › Mail › Email Templates like the word-store families'. Unprimed, fmtSrv answers with the
   built-in — the same words the key-ignoring fmt here always produced. */
const fmt = fmtSrv;

export const REM_KEY = "reminders_settings";
export const REM_STATE_KEY = "rem_state";
export const REM_CATEGORIES = ["goals", "events", "profile"];
export const REM_KIND_OF = { goals: "rem_goal", profile: "rem_profile" };
export const REM_DEFAULT_DAYS = 14;
export const REM_MIN_DAYS = 1;
export const REM_MAX_DAYS = 90;
/* How many failed reminders the screen lists. */
const REM_FAILED_MAX = 10;
const REM_ID_RE = /^m-[0-9a-f]{12}$/;
const DAY_MS = 86400000;

const MSG = {
  stale: () => fmt("srv:rem:stale", "Unable to Save. Somebody changed the email reminders since you opened them. Reload and make your change again."),
  on: () => fmt("srv:rem:on", "Unable to Save. Choose On or Off."),
  categories: () => fmt("srv:rem:categories", "Unable to Save. Tick or untick each kind of reminder."),
  goalDays: () => fmt("srv:rem:goal-days", "Unable to Save. Choose a whole number of days from 1 to 90 for goal reminders."),
  profileDays: () => fmt("srv:rem:profile-days", "Unable to Save. Choose a whole number of days from 1 to 90 for profile reminders."),
  retry: () => fmt("srv:rem:retry", "Unable to Try Again. That reminder is no longer waiting to be tried again."),
  prefsStale: () => fmt("srv:rem:prefs-stale", "Unable to Save. Your email choices changed somewhere else. Reload and make your change again."),
  prefsCategories: () => fmt("srv:rem:prefs-categories", "Unable to Save. Tick or untick each kind of email."),
  whyOff: () => fmt("srv:rem:why-off", "Switched off before it was sent."),
  whyDone: () => fmt("srv:rem:why-done", "No longer needed."),
};

/* ---- the settings, as both halves answer them ---- */
const daysOf = (v) => (Number.isInteger(v) && v >= REM_MIN_DAYS && v <= REM_MAX_DAYS ? v : REM_DEFAULT_DAYS);
export function remView(v) {
  const s = v && typeof v === "object" ? v : {};
  const c = s.categories && typeof s.categories === "object" ? s.categories : {};
  return {
    on: s.on === true,
    categories: { goals: c.goals !== false, events: c.events !== false, profile: c.profile !== false },
    goalDays: daysOf(s.goalDays),
    profileDays: daysOf(s.profileDays),
    version: Number.isInteger(s.version) && s.version > 0 ? s.version : 0,
    updatedAt: s.updatedAt || null,
    updatedBy: typeof s.updatedBy === "string" ? s.updatedBy : "",
  };
}
/* A settings save checked in a fixed order, so both halves refuse the same body with the same sentence. */
export function remCheck(body) {
  const b = body || {};
  if (typeof b.on !== "boolean") return { problem: "on" };
  const c = b.categories;
  if (!c || typeof c !== "object" || Array.isArray(c) || REM_CATEGORIES.some((k) => typeof c[k] !== "boolean")) return { problem: "categories" };
  if (!Number.isInteger(b.goalDays) || b.goalDays < REM_MIN_DAYS || b.goalDays > REM_MAX_DAYS) return { problem: "goalDays" };
  if (!Number.isInteger(b.profileDays) || b.profileDays < REM_MIN_DAYS || b.profileDays > REM_MAX_DAYS) return { problem: "profileDays" };
  return { next: { on: b.on, categories: { goals: c.goals, events: c.events, profile: c.profile },
                   goalDays: b.goalDays, profileDays: b.profileDays } };
}

/* ---- a member's choices, as both halves answer them ----
   Absent fields mean the member never chose: every kind on, no prompt sent, version 0. */
export function remPrefsView(v) {
  const p = v && typeof v === "object" ? v : {};
  return {
    events: p.events !== false,
    goals: p.goals !== false,
    profile: p.profile !== false,
    lastGoalAt: typeof p.lastGoalAt === "string" && p.lastGoalAt ? p.lastGoalAt : null,
    lastProfileAt: typeof p.lastProfileAt === "string" && p.lastProfileAt ? p.lastProfileAt : null,
    version: Number.isInteger(p.version) && p.version > 0 ? p.version : 0,
  };
}
export function remCheckPrefs(body) {
  const b = body || {};
  if (REM_CATEGORIES.some((k) => typeof b[k] !== "boolean")) return { problem: "prefsCategories" };
  return { next: { events: b.events, goals: b.goals, profile: b.profile } };
}
const prefsOfReply = (p) => ({ events: p.events, goals: p.goals, profile: p.profile });

const prefsKey = (username) => "rem_prefs:" + username;
async function readSettings() { return remView(await kvGet(REM_KEY, null)); }
async function readPrefs(username) { return remPrefsView(await kvGet(prefsKey(username), null)); }
/* Every stored choice at once, by username, for the sweep: one read, not one per member. */
async function readAllPrefs() {
  const rows = await sql`SELECT key, value FROM kv WHERE starts_with(key, 'rem_prefs:')`;
  const out = new Map();
  for (const r of rows) out.set(String(r.key).slice("rem_prefs:".length), remPrefsView(r.value));
  return out;
}
/* One member's stored opt-out of event sign-up email, read by netlify/actions/volunteer.mjs at the one funnel
   every volunteer email passes through: true only when the member saved Events off themselves. No stored
   choice is not an opt-out, so sign-up email behaves exactly as it did before this choice existed. */
export async function remEventOptOut(username) {
  const raw = await kvGet(prefsKey(String(username || "")), null);
  return !!raw && typeof raw === "object" && raw.events === false;
}

/* ---- when a prompt falls due, and its name ----
   Due once the later of the last activity and the last prompt is `days` old. Both halves compute it from the
   same three numbers, so the suite can hold them to the same answer. */
export function remDueMs(activityMs, lastPromptMs, days) {
  return Math.max(Number(activityMs) || 0, Number(lastPromptMs) || 0) + days * DAY_MS;
}
export function remKeyFor(category, username, dueMs) {
  return "rem:" + category + ":" + username + ":" + volLocal(new Date(dueMs).toISOString()).date;
}

/* ---- what a prompt says ---- */
/* THE FRAME A PROMPT IS DRAWN IN (MAIL-CENTER, 12 November 2026): the standard Connect mail frame —
   the banner, the Baloo 2 heading, the red button, the Resources band and the footer band that
   mailRender draws for the welcome and announcement emails and invMailRender for the invitations
   (netlify/lib/mailtpl.mjs) — in place of the bare private frame this module used to draw (a white
   card, a small heading and a muted footer, in no other email's look). The words are unchanged: the
   heading, the fact lines, the button's label and the footer's sentence are the same srv:rem: strings,
   in the same order; what changed is the drawing around them. The plain-text half carries the frame's
   own tail, as mailRender's does: the footer sentence, then the Resources band and the organisation's
   lines. The Email ID is not drawn here: mail.mjs adds it to the claimed copy, as it does for every
   kind (mailWithId). */
function remFrame(heading, rows, text, foot) {
  const C = MAIL_COLOR, F = MAIL_FIXED;
  const P = 'style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:16px;line-height:26px;color:' + C.ink + ';"';
  const h = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  const b = mailPic("banner");
  h.push('<tr><td style="padding:0;"><img src="' + mailEsc(b.src) + '" width="' + b.w + '" height="' + b.h + '" alt="' +
    mailEsc(b.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  h.push('<tr><td style="padding:34px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">');
  h.push('<h1 style="margin:0 0 18px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:33px;line-height:41px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(heading) + "</h1>");
  rows.forEach((r) => {
    if (r.link) {
      h.push('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 10px 0;"><tr>' +
        '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;padding:15px 30px;">' +
        '<a href="' + mailEsc(r.link) + '" style="font-family:' + MAIL_FONT + ';font-size:15px;line-height:18px;font-weight:700;' +
        'color:' + C.white + ';text-decoration:none;display:inline-block;">' + mailEsc(r.words) + " &#8250;</a></td></tr></table>");
    } else {
      h.push("<p " + P + ">" + mailEsc(r.words) + "</p>");
    }
  });
  h.push("</td></tr>");
  h.push('<tr><td style="padding:8px 40px 34px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
    '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(foot) + "</p>" +
    "</td></tr></table></td></tr>");
  h.push('<tr><td bgcolor="' + C.band + '" style="background-color:' + C.band + ';padding:34px 40px 28px 40px;' +
    'font-family:' + MAIL_FONT + ';">' +
    '<p style="margin:0 0 14px 0;padding:0 0 8px 0;border-bottom:2px solid ' + C.white + ';font-size:12px;line-height:16px;' +
    'letter-spacing:.2em;text-transform:uppercase;font-weight:700;color:' + C.white + ';">' + mailEsc(F.resourcesHead) + "</p>" +
    '<p style="margin:0 0 16px 0;font-size:13.5px;line-height:21px;color:' + C.pale + ';">' + mailEsc(F.resourcesIntro) + "</p>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
  F.resources.forEach((r, i) => {
    h.push('<tr><td style="padding:10px 0;' + (i ? "border-top:1px solid " + C.divider + ";" : "") +
      'font-family:' + MAIL_FONT + ';">' +
      '<p style="margin:0;font-size:14px;line-height:20px;font-weight:700;color:' + C.white + ';">' +
      (r.href ? '<a href="' + mailEsc(r.href) + '" style="color:' + C.white + ';text-decoration:none;">' + mailEsc(r.name) + "</a>"
        : mailEsc(r.name)) + "</p>" +
      '<p style="margin:2px 0 0 0;font-size:13.5px;line-height:20px;color:' + C.pale + ';">' + mailEsc(r.line) + "</p></td></tr>");
  });
  h.push("</table></td></tr>");
  h.push('<tr><td bgcolor="' + C.foot + '" align="center" style="background-color:' + C.foot + ';padding:22px 40px;' +
    'font-family:' + MAIL_FONT + ';font-size:12px;line-height:19px;color:' + C.pale + ';text-align:center;">' +
    '<p style="margin:0 0 4px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:18px;line-height:24px;font-weight:700;' +
    'color:' + C.white + ';">' + mailEsc(F.orgName) + "</p>" +
    '<p style="margin:0;">' + mailEsc(F.orgAddress) + "</p>" +
    '<p style="margin:0;"><a href="mailto:' + mailEsc(F.orgEmail) + '" style="color:' + C.pale + ';text-decoration:underline;">' +
    mailEsc(F.orgEmail) + "</a></p></td></tr>");
  h.push("</table></td></tr></table>");
  const t = [heading, ""].concat(text, ["", foot, "", "---", "", F.resourcesHead.toUpperCase(), F.resourcesIntro, ""]);
  F.resources.forEach((r) => { t.push(r.name + " - " + r.line); });
  t.push("", F.orgPlace, F.orgAddress, F.orgEmail);
  return { html: mailDocument(heading, h.join("")), text: t.join("\n") };
}
const dayWords = (ymd) => {
  const p = String(ymd).split("-").map(Number);
  const opts = { timeZone: MAIL_TZ, weekday: "long", month: "long", day: "numeric" };
  if (p[0] !== Number(new Date().toLocaleDateString("en-US", { timeZone: MAIL_TZ, year: "numeric" }))) opts.year = "numeric";
  return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString("en-US", opts);
};
/* A goal prompt: a greeting naming the member, the list's introduction, and one line per active goal with
   the day that goal was last updated — least recently updated first, the order goalPositions returns them.
   The First Line's own line breaks are paragraph breaks, in the HTML and the text alike. With no goals the
   introduction and the list are left out: the sweep never queues a goal prompt for a member with none, and
   a drawing that promised a list it does not have would be wrong in a way a shorter email is not. */
export function remRenderGoal({ name, goals }) {
  const subject = fmt("srv:rem:subject-goal", "Reminder to Update your Goals on Connect");
  const link = MAIL_SITE + "/#/training";
  const rows = [], text = [];
  const first = fmt("srv:rem:goal-first", "Hello {name},\nThis is a friendly reminder to update your goals on Badger Supports Connect.",
                    { name: mailOneLine(name || "").slice(0, 120) });
  for (const line of first.split("\n")) {
    const words = line.trim();
    if (words) { rows.push({ words }); text.push(words); }
  }
  const list = (goals || []).filter((g) => g && g.title && /^\d{4}-\d{2}-\d{2}$/.test(g.ymd || ""));
  if (list.length) {
    const intro = fmt("srv:rem:goal-list", "Here are your goals, and when they were last updated.");
    rows.push({ words: intro }); text.push(intro);
    for (const g of list) {
      const line = fmt("srv:rem:goal-item", "{title}, last updated {when}", { title: mailOneLine(g.title).slice(0, 200), when: dayWords(g.ymd) });
      rows.push({ words: line }); text.push(line);
    }
  }
  const go = fmt("srv:rem:goal-link", "Update Your Goals");
  rows.push({ words: go, link }); text.push(go + ": " + link);
  const acct = fmt("srv:rem:goal-account-link", "Account Settings");
  const acctLink = MAIL_SITE + "/#/account";
  rows.push({ words: acct, link: acctLink }); text.push(acct + ": " + acctLink);
  const foot = fmt("srv:rem:foot-goal", "You are receiving this notification because you have goals on Badger Supports Connect. You can manage email reminders in your account settings.");
  return { subject, ...remFrame(subject, rows, text, foot) };
}
/* A profile prompt: which of the member's own configured details are missing, by their field labels.
   The words are Nicholas's supplied text of 13 November 2026 (EMAIL-TEMPLATES item 19): the introduction,
   one line per missing field's label, the direction to My Account (and to a director for a field the member
   cannot edit), and the reminders footer. The labels come from the configured public team-profile fields,
   as they always have (netlify/actions/reminders.mjs, completionMap). */
export function remRenderProfile({ labels }) {
  const subject = fmt("srv:rem:subject-profile", "Complete your Badger Supports website profile");
  const link = MAIL_SITE + "/#/account";
  const intro = fmt("srv:rem:profile-intro", "Your profile on the Badger Supports website is missing these details.");
  const list = (labels || []).map((l) => mailOneLine(l).slice(0, 120)).filter(Boolean);
  const help = fmt("srv:rem:profile-help", "Open My Account in Connect to review your profile. If you need help updating a field, contact a Badger Supports director, or reply to this email.");
  const go = fmt("srv:rem:profile-link", "Open My Account");
  const foot = fmt("srv:rem:foot-profile", "You can manage email reminders in your account settings.");
  const rows = [{ words: intro }, ...list.map((words) => ({ words })), { words: help }, { words: go, link }];
  const text = [intro, ...list, help, go + ": " + link];
  return { subject, ...remFrame(subject, rows, text, foot) };
}

/* ---- the queue ---- */
async function queueReminder({ category, username, dueMs, nowMs, mail }) {
  const rows = await sql`
    INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                             meta, dedupe_key, reply_to, from_name, subject, html, body)
    VALUES (${"m-" + shortId(12)}, ${REM_KIND_OF[category]}, ${username}, ${username}, 'approved', ${username}, ${username},
            NOW(), ${new Date(Math.max(dueMs, nowMs)).toISOString()}::timestamptz, ${JSON.stringify({ category })}::jsonb,
            ${remKeyFor(category, username, dueMs)}, ${VOL_SENDER}, ${VOL_FROM_NAME}, ${mail.subject}, ${mail.html}, ${mail.text})
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
  return rows.length === 1;
}
/* The prompt was queued: remember when, on the member's own row, leaving their choices and version untouched. */
async function stampPrompt(username, field, nowMs) {
  const cur = await readPrefs(username);
  const next = { ...cur, [field]: new Date(nowMs).toISOString() };
  await sql`
    INSERT INTO kv (key, value, updated_at) VALUES (${prefsKey(username)}, ${JSON.stringify(next)}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
}

/* One member's goal position: how many active goals they hold, when they last acted on one themselves, and
   every goal with the day it was last updated — a goal's last activity being its creation or the member's
   own latest update on it, whichever is later. The list is ordered least recently updated first, the order
   the prompt lists them in. Null when they hold no active goal. */
async function goalPositions(usernames, today) {
  const out = new Map();
  if (!usernames.length) return out;
  const rows = await sql`
    SELECT g.username AS username, g.title AS title, g.created_at AS created_at,
           (SELECT MAX(u.at) FROM goal_updates u WHERE u.goal_id = g.id AND u.author = g.username) AS last_update
      FROM goals g
     WHERE g.username = ANY(${usernames}) AND g.state = 'active' AND g.due >= ${today}::date
     ORDER BY g.username, g.created_at, g.id`;
  for (const r of rows) {
    const activity = Math.max(Date.parse(r.created_at), r.last_update ? Date.parse(r.last_update) : 0);
    const item = { title: r.title, ymd: volLocal(new Date(activity).toISOString()).date, ms: activity };
    const cur = out.get(r.username);
    if (!cur) { out.set(r.username, { count: 1, activityMs: activity, goals: [item] }); continue; }
    cur.count++;
    if (activity > cur.activityMs) cur.activityMs = activity;
    cur.goals.push(item);
  }
  for (const pos of out.values()) pos.goals = pos.goals.sort((a, b) => a.ms - b.ms).map(({ title, ymd }) => ({ title, ymd }));
  return out;
}

/* THE SWEEP. Every member the conditions fit gets at most one prompt per kind per configured interval; a
   member who never chose is treated as having every kind on. Returns how many prompts were queued. Housekeeping:
   nobody pressed anything, so it runs as maintenance and is never an edit in the change log. */
/* The one read of the goals settings lives behind a dynamic import, as content.mjs reads training.mjs:
   goals.mjs takes LEVELS from training.mjs at the top level, and training.mjs's own graph reaches this
   module (through content, hiring and mail), so a plain import here closes a circle that leaves LEVELS
   uninitialised for whoever enters at training.mjs first. */
/* The public-profile completion rule is read the same way, for the same reason: public.mjs reaches
   formwords.mjs, which takes PUBLIC_SITE_CAPS from publicsite.mjs at the top level, and publicsite.mjs's
   own graph reaches this module first (through hiring, invites and mail) — a plain import here would run
   formwords while publicsite is still mid-evaluation. The rule still lives only in public.mjs. */
async function completionMap(usernames) {
  const { profileCompletionMap } = await import("./public.mjs");
  return profileCompletionMap(usernames);
}

async function goalsOnFor(username) {
  const { goalsSettingsFor } = await import("./goals.mjs");
  return (await goalsSettingsFor(username)).on === true;
}

export async function remSweep(nowMs = Date.now()) {
  const st = await readSettings();
  if (!st.on) { await setNextDue(null); return 0; }
  return asMaintenance(async () => {
    const people = await sql`SELECT username, name FROM people WHERE active = TRUE ORDER BY username`;
    const nameOf = new Map(people.map((p) => [p.username, shownName(p.name)]));
    const prefs = await readAllPrefs();
    const prefsFor = (u) => prefs.get(u) || remPrefsView(null);
    let queued = 0, nextDue = null;
    const consider = (dueMs) => { if (nextDue === null || dueMs < nextDue) nextDue = dueMs; };

    if (st.categories.goals) {
      const candidates = [];
      for (const p of people) {
        if (!prefsFor(p.username).goals) continue;
        if (await goalsOnFor(p.username)) candidates.push(p.username);
      }
      const positions = await goalPositions(candidates, volLocal(new Date(nowMs).toISOString()).date);
      for (const u of candidates) {
        const pos = positions.get(u);
        if (!pos) continue;
        const dueMs = remDueMs(pos.activityMs, prefsFor(u).lastGoalAt ? Date.parse(prefsFor(u).lastGoalAt) : 0, st.goalDays);
        if (nowMs < dueMs) { consider(dueMs); continue; }
        if (await queueReminder({ category: "goals", username: u, dueMs, nowMs, mail: remRenderGoal({ name: nameOf.get(u), goals: pos.goals }) })) {
          await stampPrompt(u, "lastGoalAt", nowMs);
          queued++;
        }
      }
    }

    if (st.categories.profile) {
      const candidates = people.map((p) => p.username).filter((u) => prefsFor(u).profile);
      const completions = await completionMap(candidates);
      for (const u of candidates) {
        const c = completions.get(u);
        if (!c || !c.eligible || !c.missing.length) continue;
        const dueMs = remDueMs(0, prefsFor(u).lastProfileAt ? Date.parse(prefsFor(u).lastProfileAt) : 0, st.profileDays);
        if (nowMs < dueMs) { consider(dueMs); continue; }
        const labels = c.fields.filter((f) => c.missing.includes(f.id)).map((f) => f.label);
        if (await queueReminder({ category: "profile", username: u, dueMs, nowMs, mail: remRenderProfile({ labels }) })) {
          await stampPrompt(u, "lastProfileAt", nowMs);
          queued++;
        }
      }
    }

    await setNextDue(nextDue);
    return queued;
  });
}
async function setNextDue(ms) {
  const nextDueAt = ms ? new Date(ms).toISOString() : null;
  /* Ask first (CONNECT-HARDENING, 9 December 2026 — the rptGate shape): the stamp is
   * written only when the moment it names has actually changed. The value also carries
   * lastSweepAt, which nothing reads — remNextDue reads nextDueAt alone — so a sweep
   * that computes the same next-due as the last one used to rewrite the row on every
   * pass for a timestamp's sake: a counted write that would spoil the quiet note the
   * sender's check rests on every five minutes the day reminders are switched on,
   * restoring the awake fault in miniature. A row that does not stand yet is written
   * once, so remNextDue always has it to read. */
  const cur = await kvGet(REM_STATE_KEY, null);
  if (cur && typeof cur === "object" && (cur.nextDueAt ?? null) === nextDueAt) return;
  const value = JSON.stringify({ nextDueAt, lastSweepAt: new Date().toISOString() });
  await sql`
    INSERT INTO kv (key, value, updated_at) VALUES (${REM_STATE_KEY}, ${value}::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
}
/* When the sweep would next find a prompt by the clock alone, as milliseconds; null while switched off or when
   nothing is pending. A note that lets the sender's check skip the database is never trusted past it
   (netlify/actions/mail.mjs › mailNextDue, netlify/lib/quiet.mjs). */
export async function remNextDue() {
  const st = await readSettings();
  if (!st.on) return null;
  const state = await kvGet(REM_STATE_KEY, null);
  const at = state && typeof state === "object" ? Date.parse(state.nextDueAt || "") : NaN;
  return Number.isFinite(at) ? at : null;
}

/* ---- the sender's side (called from mailTransport in netlify/actions/mail.mjs) ---- */
async function removeReminder(id, why) {
  await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                   meta = meta || '{"removedBy":"system"}'::jsonb
             WHERE id = ${id} AND state = 'approved'`;
}
/* The waiting reminders that may go now, up to `max`, their ids — each looked at again as it stands, and one
   that stopped being true taken out with its reason. mail.mjs asks only for a sender running as directors@. */
export async function remClaimable(max) {
  const st = await readSettings();
  if (!st.on) return [];
  await remSweep();
  return asMaintenance(async () => {
    const lim = Math.max(1, Math.trunc(Number(max) || 1));
    const rows = await sql`
      SELECT o.id, o.kind, o.username, o.meta FROM mail_outbox o
       WHERE left(o.kind, 4) = 'rem_' AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
         AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
       ORDER BY o.send_after, o.id LIMIT ${lim * 5}`;
    if (!rows.length) return [];
    const prefs = await readAllPrefs();
    const today = volLocal(new Date().toISOString()).date;
    const goalPos = await goalPositions([...new Set(rows.filter((r) => r.kind === "rem_goal").map((r) => r.username))], today);
    const profileMap = await completionMap([...new Set(rows.filter((r) => r.kind === "rem_profile").map((r) => r.username))]);
    const out = [];
    for (const r of rows) {
      const category = r.kind === "rem_goal" ? "goals" : "profile";
      const pref = prefs.get(r.username) || remPrefsView(null);
      if (!st.categories[category] || !pref[category]) { await removeReminder(r.id, MSG.whyOff()); continue; }
      if (category === "goals" && !goalPos.has(r.username)) { await removeReminder(r.id, MSG.whyDone()); continue; }
      if (category === "profile") {
        const c = profileMap.get(r.username);
        if (!c || !c.eligible || !c.missing.length) { await removeReminder(r.id, MSG.whyDone()); continue; }
      }
      if (out.length < lim) out.push(r.id);
    }
    return out;
  });
}

const iso = (v) => (v ? new Date(v).toISOString() : null);
const rowShape = (r) => ({ id: r.id, kind: r.kind, to: r.to_addr, subject: r.subject || "", state: r.state, tries: Number(r.tries || 0),
  error: r.error || "", sendAfter: iso(r.send_after), sentAt: iso(r.sent_at) });

export const reminderRoutes = {
  /* ---------- adminReminders · tier `super` ----------
     The settings, whether the sender runs where reminders can go, the last reminder sent, how many wait, and
     the failed ones. */
  adminReminders: {
    tier: "super",
    async run() {
      const settings = await readSettings();
      const hb = withBeat((await kvGet("mail_transport", null)) || {}, "lastCheckAt", await beatOf("mail"));
      const last = await sql`SELECT * FROM mail_outbox WHERE left(kind, 4) = 'rem_' AND state = 'sent' ORDER BY sent_at DESC NULLS LAST, id LIMIT 1`;
      const failed = await sql`SELECT * FROM mail_outbox WHERE left(kind, 4) = 'rem_' AND state = 'failed' ORDER BY created_at DESC, id LIMIT ${REM_FAILED_MAX}`;
      const [{ n: failedTotal }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE left(kind, 4) = 'rem_' AND state = 'failed'`;
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE left(kind, 4) = 'rem_' AND state IN ('approved', 'sending')`;
      const waitingRows = await sql`SELECT kind, COUNT(*)::int AS n FROM mail_outbox WHERE left(kind, 4) = 'rem_' AND state IN ('approved', 'sending') GROUP BY kind`;
      const waitingByKind = {};
      waitingRows.forEach((w) => { waitingByKind[w.kind] = w.n; });
      const by = settings.updatedBy ? await sql`SELECT name FROM people WHERE username = ${settings.updatedBy}` : [];
      return ok({
        settings, updatedByName: by.length && by[0].name ? shownName(by[0].name) : "",
        senderOk: invSenderOk({ account: hb.account, version: hb.version }),
        last: last.length ? rowShape(last[0]) : null, waiting: n, waitingByKind, failedTotal, failed: failed.map(rowShape),
      });
    },
  },

  /* ---------- adminSaveReminders · tier `super` ----------
     The whole setting at once, against the version the screen read. Queues nothing and sends nothing. */
  adminSaveReminders: {
    tier: "super",
    async run({ body, session }) {
      const was = await readSettings();
      if (Number(body.expectedVersion) !== was.version) return no(MSG.stale());
      const c = remCheck(body);
      if (c.problem) return no(MSG[c.problem]());
      const next = { ...c.next, version: was.version + 1, updatedAt: new Date().toISOString(), updatedBy: session.u };
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${REM_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE COALESCE((kv.value->>'version')::int, 0) = ${was.version}::int
        RETURNING key`;
      if (saved.length !== 1) return no(MSG.stale());
      const brief = (s) => ({ on: s.on, categories: s.categories, goalDays: s.goalDays, profileDays: s.profileDays, version: s.version });
      return ok({ settings: remView(next), _log: { target: REM_KEY, prev: brief(was), next: brief(next) } });
    },
  },

  /* ---------- adminRetryReminder · tier `super` ----------
     TRY AGAIN: a failed reminder goes back in the queue, due now, with its tries counted afresh. */
  adminRetryReminder: {
    tier: "super",
    async run({ body }) {
      const id = String(body.id || "");
      const rows = REM_ID_RE.test(id) ? await sql`
        UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', tries = 0, closed_at = NULL
         WHERE id = ${id} AND left(kind, 4) = 'rem_' AND state = 'failed'
        RETURNING id` : [];
      if (!rows.length) return no(MSG.retry());
      return ok({ id, _log: { target: id, next: { state: "approved" } } });
    },
  },

  /* ---------- myReminderSettings · tier `user` ----------
     The member's own choices, and which kinds are offered at all: a kind is offered while the reminders are
     switched on and the kind is ticked in the settings. */
  myReminderSettings: {
    tier: "user",
    async run({ session }) {
      const st = await readSettings();
      const prefs = await readPrefs(session.u);
      return ok({
        on: st.on,
        offered: { goals: st.on && st.categories.goals, events: st.on && st.categories.events, profile: st.on && st.categories.profile },
        prefs: prefsOfReply(prefs), version: prefs.version,
        lastGoalAt: prefs.lastGoalAt, lastProfileAt: prefs.lastProfileAt,
      });
    },
  },

  /* ---------- saveMyReminderSettings · tier `user` ----------
     The member's three choices at once, against the version they read. The prompt stamps on the same row are
     the system's, and a save here leaves them exactly as they stand. Queues nothing and sends nothing. */
  saveMyReminderSettings: {
    tier: "user",
    async run({ body, session }) {
      const was = await readPrefs(session.u);
      if (Number(body.expectedVersion) !== was.version) return no(MSG.prefsStale());
      const c = remCheckPrefs(body);
      if (c.problem) return no(MSG[c.problem]());
      const next = { ...was, ...c.next, version: was.version + 1 };
      const raw = await kvGet(prefsKey(session.u), null);
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${prefsKey(session.u)}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE kv.value IS NOT DISTINCT FROM ${JSON.stringify(raw)}::jsonb
        RETURNING key`;
      if (saved.length !== 1) return no(MSG.prefsStale());
      return ok({ prefs: prefsOfReply(remPrefsView(next)), version: next.version,
                  _log: { target: prefsKey(session.u), prev: prefsOfReply(was), next: prefsOfReply(remPrefsView(next)) } });
    },
  },
};
