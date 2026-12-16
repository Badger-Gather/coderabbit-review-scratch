/* invitecore.mjs — ACCOUNT INVITATIONS: WHO MAY INVITE WHOM, HOW LONG A LINK WORKS, WHAT THE EMAILS SAY. 21 October 2026.
 *
 * His request of 21 October 2026 (INVITE-21OCT): "I want in the add person on Badger Supports Connect to have the
 * staff member fill out an onboarding link, the director fills out permission information and sends the staff member
 * either a link or an automated email to fill out the forms to make the intranet account." netlify/actions/invites.mjs
 * is the server half, repo/invite.html the person's page, and migration 034 the table; this file is what the server,
 * the Mock and the director's screens have to agree on.
 *
 * ONE COPY, TWO PLACES. Everything between INVITECORE:START and INVITECORE:END is also in repo/assets/js/app.js,
 * character for character once that copy's two-space indent is taken off — the MAILTPL and VOLCORE rule, for the same
 * reason: the Mock answers with it, and the word editor previews an invitation with the function the server sends
 * with. ops/suite_invite.mjs fails if the two copies differ by a byte. So the block is written the way app.js is —
 * var, function, no arrow, no spread — and it reads only names the MAILTPL and VOLCORE blocks declare, which sit
 * before it in both files.
 *
 * WHAT IS DELIBERATELY NOT HERE. No token is made or kept here: the server makes it, keeps only its hash, and hands
 * the link to exactly two places, the director's screen and the invitation email's button. There is no 'opened'
 * state, because opening a link is being shown something (CLAUDE.md rule 5). No super admin is ever invited, and
 * nothing here names the Badger SPILL role: that stays a super admin's to give, after the account exists.
 */
import {
  MAIL_SITE, MAIL_FIXED, MAIL_COLOR, MAIL_FONT, MAIL_HEAD_FONT,
  mailEsc, mailFirstName, mailOneLine, mailItem, mailPic, mailRule, mailParas, mailLinkify,
} from "./mailtpl.mjs";
import { volLocal, volInstant, volAddDays, volDateWords } from "./volcore.mjs";

/* INVITECORE:START */
/* A LINK WORKS FOR FOURTEEN DAYS, counted in Madison's calendar: it stops at the midnight that begins the fifteenth
   day after the day it was made. An emailed invitation is reminded at most twice, on days 4 and 11, and never after
   the person finishes, a director cancels it, or a new link takes its place. */
var INV_DAYS = 14;
var INV_REMIND_DAYS = [4, 11];
/* The permissions an invitation can give. Nobody is invited as a super admin. */
var INV_TIERS = ["member", "director"];
/* sent: the link works. held: the person finished, but whoever invited them can no longer give that permission, so
   nothing was made and a super admin decides. completed, cancelled, expired: closed. */
var INV_STATES = ["sent", "held", "completed", "cancelled", "expired"];
var INV_OPEN = ["sent", "held"];
/* How the director handed the link on: copied it, or had Connect email it. */
var INV_HOW = ["link", "email"];
var INV_KINDS = ["inv_invite", "inv_remind"];
var INV_SOURCES = ["add_account", "volunteer_application", "staff_application"];
var INV_PAGE = "/invite.html";
/* 32 random bytes, written URL-safe: 43 characters, nothing else. */
var INV_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
var INV_PASSWORD_MIN = 8;
/* WHO FILLS IN WHAT. The director sets the account, the role, the program, the payroll and the access; the person
   fills in everything written in their own voice, and their Workday ID, which a director can correct afterwards.
   Active is implied: an invitation makes an active account. */
var INV_DIRECTOR_FIELDS = ["name", "tier", "memberType", "status", "internalTitle", "directorate", "roleLevel", "gssfTitle",
  "psgSlot", "peerFacilitator", "payrollSlot", "minHrs", "maxHrs"];
var INV_PERSON_FIELDS = ["pronouns", "phone", "expectedGrad", "tshirt", "majors", "instagram", "linkedin", "funFact",
  "favProgram", "bio", "workdayId"];
/* A volunteer is not on payroll, so a volunteer's page does not ask for a Workday ID (the website session's correction
   of 21 October 2026 to the onboarding item's part 4). Finishing takes only these keys, so one sent anyway is not kept. */
function invPersonKeys(payload) {
  var volunteer = String((payload && payload.memberType) || "").trim().toLowerCase() === "volunteer";
  return INV_PERSON_FIELDS.filter(function (k) { return !(volunteer && k === "workdayId"); });
}

/* AN APPROVED APPLICATION (APPLICATION-FORMS-24OCT, 24 October 2026): what Approve fills, and nothing else, as the
   website session's items of 21 and 23 October 2026 set it out. A volunteer answer is invited as a Volunteer at role
   level Volunteer. A staff answer is approved as Staff or as Volunteer, the director choosing, since staff applicants
   are also considered for volunteering; as Staff, Directorate is the applicant's first choice and Max hours their
   total, both for the director to confirm or change. Pronouns and phone are the person's own, shown already filled in
   on their page for them to keep or change. Permission is always Member. No other answer is copied. */
var INV_APP_SOURCES = { "staff-application": "staff_application", "volunteer-application": "volunteer_application" };
var INV_APP_AS = ["Staff", "Volunteer"];
/* Which of the two an approval is. A volunteer answer is always a Volunteer; a staff answer is what the director
   chose, `asked`, and Staff before they have chosen anything. The server passes what it was sent, so a staff answer
   sent with no choice stays blank and is refused. */
function invAppAs(form, asked) {
  if (form === "volunteer-application") return "Volunteer";
  return asked === undefined ? "Staff" : String(asked || "");
}
var INV_APP_DIRECTORATES = { engagement: "Engagement", programs: "Programs", wellness_support: "Wellness & Support",
  business_development: "Business Development" };
var INV_APP_PREFILL = { pronouns: 400, phone: 40 };
function invFromApplication(form, as, answers, optionIds) {
  var a = answers || {};
  var ids = optionIds || {};
  var staff = form === "staff-application" && as === "Staff";
  var fields = { name: String(a.name || "").trim().slice(0, 200), memberType: staff ? "Staff" : "Volunteer" };
  if (!staff) fields.roleLevel = "Volunteer";
  var rank = Array.isArray(ids.directorate_rank) ? ids.directorate_rank : [];
  if (staff && INV_APP_DIRECTORATES[rank[0]]) fields.directorate = INV_APP_DIRECTORATES[rank[0]];
  var hours = String(a.total_hours == null ? "" : a.total_hours).trim();
  if (staff && /^[0-9]{1,2}$/.test(hours) && +hours >= 1 && +hours <= 40) fields.maxHrs = String(+hours);
  var prefill = {};
  Object.keys(INV_APP_PREFILL).forEach(function (k) {
    var v = String(a[k] == null ? "" : a[k]).trim().slice(0, INV_APP_PREFILL[k]);
    if (v) prefill[k] = v;
  });
  return { source: INV_APP_SOURCES[form] || "", address: String(a.email || "").trim().toLowerCase(), fields: fields,
    prefill: prefill, firstChoice: !!fields.directorate };
}

/* WHO LETS AN INVITATION EMAIL GO (INVITE-EMAIL-SETTING, his "build this as a setting" of 23 October 2026). A super
   admin chooses, in kv `invite_settings`: "director", it sends as soon as the director presses Email the Invite; "super",
   it waits in a super admin's review. Until one has chosen it is "super". What follows an invitation goes the way the
   invitation went: once its email has gone, its reminders and the welcome send without another review. The director
   sees the sentence for the choice in force on the Email the Invite step. */
var INV_SEND = ["director", "super"];
var INV_SEND_DEFAULT = "super";
var INV_SEND_WORDS = {
  director: "This email sends as soon as you press Email the Invite.",
  super: "A super admin approves this email before it sends. Copy the Link works now."
};
function invSendOf(raw) {
  var s = raw && typeof raw === "object" ? raw.send : raw;
  return INV_SEND.indexOf(s) === -1 ? INV_SEND_DEFAULT : s;
}

/* WHO MAY INVITE WHOM: a director invites a member; a super admin a member or a director; nobody a super admin.
   Asked when the invitation is made and again when the person finishes, so a permission lost in between stops it. */
function invCanInvite(actorTier, tier) {
  if (INV_TIERS.indexOf(tier) === -1) return false;
  if (actorTier === "super" || actorTier === "webadmin") return true;
  return actorTier === "director" && tier === "member";
}
/* The address as the person's page shows it, so a forwarded link does not hand over the whole address:
   "jo•••@wisc.edu". One letter is kept when the part before the @ is two letters or fewer. */
function invMaskAddress(addr) {
  var s = String(addr == null ? "" : addr), at = s.lastIndexOf("@");
  if (at < 1) return "";
  var local = s.slice(0, at);
  return local.slice(0, local.length <= 2 ? 1 : 2) + "•••" + s.slice(at);
}
function invInviteLink(token, site) {
  return (site || MAIL_SITE) + INV_PAGE + "#t=" + String(token || "");
}
/* When a link made at `fromMs` stops working, as an instant. */
function invExpiresAt(fromMs) {
  var day = volLocal(new Date(fromMs).toISOString()).date;
  return volInstant(volAddDays(day, INV_DAYS + 1), "00:00");
}
/* The last day it works, as words: "Wednesday, November 4, 2026". */
function invUntilWords(expiresIso) {
  var ms = Date.parse(expiresIso);
  return isNaN(ms) ? "" : volDateWords(volLocal(new Date(ms - 1).toISOString()).date);
}
/* When the reminder `days` after a link was made may go: 9:00 that morning, Madison time. */
function invRemindAt(linkIso, days) {
  var day = volLocal(linkIso).date;
  return day ? volInstant(volAddDays(day, days), "09:00") : "";
}

/* THE TWO EMAILS' WORDS. Every one may be changed by a super admin (kv `invite_mail_words`), the way the welcome's and
   the volunteer emails' are: only what was changed is stored, and every part not changed is INV_WORDS. `first` is the
   invitee's first name, `inviter` the name of whoever invited them, `expires` the last day the link works. A subject
   with a first name has a twin for an invitee whose name gives none. */
/* The subjects, both introductions, the setup instructions and the closing are Nicholas's supplied texts of
   13 November 2026 (EMAIL-TEMPLATES), set line for line: his setup instructions are one paragraph, so they stand
   as the first step and the second and third steps are blank (a blank step is left out of the drawing). The
   heads, the box labels, the button and the sign-off are unchanged. */
var INV_WORDS = {
  inviteSubject: "Set up your Badger Supports Connect account",
  inviteSubjectNoName: "Set up your Badger Supports Connect account",
  inviteHead: "You're invited to Connect",
  inviteIntro: "{inviter} invited you to Connect. Use your personal invitation link to set up your account.",
  remindSubject: "Reminder to set up your Badger Supports Connect account",
  remindSubjectNoName: "Reminder to set up your Badger Supports Connect account",
  remindHead: "Your invitation is waiting",
  remindIntro: "Your invitation from {inviter} is still open. Complete setup by {expires}.",
  labelAddress: "Email",
  labelExpires: "Works until",
  labelInviter: "Invited by",
  button: "Set Up My Account",
  pasteLine: "Or copy this link into your browser:",
  stepsHead: "What happens next",
  step1: "Open your personal invitation link. Your role is already filled in. Review your details, add any " +
    "optional profile information you’d like to share, and choose a password.",
  step2: "",
  step3: "",
  closing: "Keep your invitation link private. If it expires, reply to this email and we will ask {inviter} " +
    "for a new one. If you weren’t " +
    "expecting this invitation, you can ignore it.",
  inviterNoName: "Badger Supports",
  signoff: "Badger Supports Operations"
};
/* Each part's limit and the placeholders it may carry. `need` is the one it must keep: the closing always says who
   to ask. `blank` marks a part an email can go without. */
var INV_VARS = ["first", "inviter", "expires"];
var INV_TEXT = {
  inviteSubject: { max: 150, vars: ["first"] },
  inviteSubjectNoName: { max: 150 },
  inviteHead: { max: 80 },
  inviteIntro: { max: 600, vars: INV_VARS, blank: true },
  remindSubject: { max: 150, vars: ["first"] },
  remindSubjectNoName: { max: 150 },
  remindHead: { max: 80 },
  remindIntro: { max: 600, vars: INV_VARS, blank: true },
  labelAddress: { max: 30 }, labelExpires: { max: 30 }, labelInviter: { max: 30 },
  button: { max: 40 },
  pasteLine: { max: 120 },
  stepsHead: { max: 40 },
  step1: { max: 300, vars: INV_VARS, blank: true },
  step2: { max: 300, vars: INV_VARS, blank: true },
  step3: { max: 300, vars: INV_VARS, blank: true },
  closing: { max: 400, vars: INV_VARS, need: ["inviter"] },
  inviterNoName: { max: 60 },
  signoff: { max: 120 }
};
function invFill(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
}
function invOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
/* The placeholders some words use, each once, in the order they first appear. */
function invWordVars(s) {
  var out = [], re = /\{(\w+)\}/g, m;
  while ((m = re.exec(String(s)))) if (out.indexOf(m[1]) === -1) out.push(m[1]);
  return out;
}
/* One part as it would be stored, or { problem, name }: "type" not words, "long" over its limit, "var" a placeholder
   this part cannot fill, "need" the placeholder it has to keep. */
function invCleanWord(key, v) {
  var f = INV_TEXT[key];
  if (typeof v !== "string") return { problem: "type", name: "" };
  var t = mailOneLine(v);
  if (t.length > f.max) return { problem: "long", name: "" };
  var used = invWordVars(t), may = f.vars || [], need = f.need || [];
  for (var i = 0; i < used.length; i++) if (may.indexOf(used[i]) === -1) return { problem: "var", name: used[i] };
  if (t === "") return { value: t };
  for (var j = 0; j < need.length; j++) if (used.indexOf(need[j]) === -1) return { problem: "need", name: need[j] };
  return { value: t };
}
/* A stored row, read back: only parts this build has, each one it may hold, and none equal to its default. */
function invCleanWords(raw) {
  var r = raw && typeof raw === "object" && Object.prototype.toString.call(raw) !== "[object Array]" ? raw : {}, out = {};
  for (var k in INV_TEXT) {
    if (!invOwn(INV_TEXT, k) || !invOwn(r, k) || r[k] == null) continue;
    var c = invCleanWord(k, r[k]);
    if (!c.problem && (c.value !== "" || INV_TEXT[k].blank) && c.value !== INV_WORDS[k]) out[k] = c.value;
  }
  return out;
}
/* A save applied to what is stored, as volMergeWords: null puts a part back, and so does "" unless the part may be
   empty. Answers { words } or { problem, key, name }, and a problem changes nothing. */
function invMergeWords(stored, change) {
  if (!change || typeof change !== "object" || Object.prototype.toString.call(change) === "[object Array]") return { problem: "empty", key: "", name: "" };
  var keys = Object.keys(change);
  if (!keys.length) return { problem: "empty", key: "", name: "" };
  var next = invCleanWords(stored);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i], v = change[k];
    if (!invOwn(INV_TEXT, k)) return { problem: "key", key: k, name: "" };
    if (v == null || (v === "" && !INV_TEXT[k].blank)) { delete next[k]; continue; }
    var c = invCleanWord(k, v);
    if (c.problem) return { problem: c.problem, key: k, name: c.name };
    if ((c.value === "" && !INV_TEXT[k].blank) || c.value === INV_WORDS[k]) delete next[k];
    else next[k] = c.value;
  }
  return { words: invCleanWords(next) };
}
/* What Change History is told: each part the save named, before and after, null for the default. */
function invWordsLog(was, now, change) {
  var prev = {}, next = {};
  Object.keys(change).forEach(function (k) {
    prev[k] = invOwn(was, k) ? was[k] : null;
    next[k] = invOwn(now, k) ? now[k] : null;
  });
  return { prev: prev, next: next };
}
/* Every word as the emails use it: what was stored, and INV_WORDS for the rest. */
function invEffectiveWords(stored) {
  var s = invCleanWords(stored), out = {};
  for (var k in INV_WORDS) if (invOwn(INV_WORDS, k)) out[k] = invOwn(s, k) ? s[k] : INV_WORDS[k];
  return out;
}
/* THE SAMPLE the word editor previews and a test is drawn from: the person looking at it as both the invitee and the
   inviter, a link made at `nowMs`, and a button that goes to the invitation page with no invitation in it, so a test
   email can never set up an account. */
function invSample(kind, me, nowMs) {
  var who = me || {};
  var at = new Date(nowMs).toISOString();
  return {
    person: { name: who.name || "", address: who.address || "" },
    inviter: { name: who.name || "" },
    link: MAIL_SITE + INV_PAGE,
    linkAt: at,
    expiresAt: invExpiresAt(nowMs),
    replyTo: ""
  };
}
/* THE EMAIL, drawn in the welcome's look: the banner, the Baloo 2 heading, the cream box with the red edge, the red
   button, the numbered steps. `kind` is inv_invite or inv_remind; `d` is { person: { name, address }, inviter: { name },
   link, expiresAt, replyTo }; `opts.words` the stored words, `opts.test` marks the subject. The link is written only
   into the button and the line under it, never through mailLinkify, which links nothing but addresses and the site's
   own name. Answers { subject, html, text }. */
function invMailRender(kind, d, opts) {
  var o = opts || {}, W = o.words ? invEffectiveWords(o.words) : INV_WORDS, C = MAIL_COLOR, F = MAIL_FIXED;
  var remind = kind === "inv_remind";
  var person = d.person || {}, addr = mailOneLine(person.address), link = String(d.link || "");
  var first = mailFirstName(person.name);
  var inviter = mailOneLine(d.inviter && d.inviter.name) || W.inviterNoName;
  var vars = { first: first, inviter: inviter, expires: invUntilWords(d.expiresAt) };
  var greet = first ? F.greeting.replace("{first}", first) : F.greetingNoName;
  var subject = first ? (remind ? W.remindSubject : W.inviteSubject) : (remind ? W.remindSubjectNoName : W.inviteSubjectNoName);
  subject = (o.test ? F.testPrefix : "") + invFill(subject, vars);
  var head = remind ? W.remindHead : W.inviteHead;
  var intro = mailParas(invFill(remind ? W.remindIntro : W.inviteIntro, vars));
  var steps = [W.step1, W.step2, W.step3].filter(function (s) { return s !== ""; })
    .map(function (s) { return mailItem(invFill(s, vars)); });
  var closing = invFill(W.closing, vars);
  var replyTo = mailOneLine(d.replyTo);
  var P = 'style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:16px;line-height:26px;color:' + C.ink + ';"';
  var h = [], t = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  var b = mailPic("banner");
  h.push('<tr><td style="padding:0;"><img src="' + mailEsc(b.src) + '" width="' + b.w + '" height="' + b.h + '" alt="' +
    mailEsc(b.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  h.push('<tr><td style="padding:34px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">');
  h.push('<h1 style="margin:0 0 18px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:33px;line-height:41px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(head) + "</h1>");
  h.push("<p " + P + ">" + mailEsc(greet) + "</p>");
  t.push(greet, "");
  intro.forEach(function (p) { h.push("<p " + P + ">" + mailLinkify(p, C.link) + "</p>"); t.push(p, ""); });
  /* THE BOX: the address the account will be, the last day the link works, and who sent it. */
  var lab = 'width="96" valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:11px;line-height:20px;' +
    'letter-spacing:.08em;text-transform:uppercase;color:' + C.muted + ';"';
  var val = 'valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:20px;' +
    'color:' + C.ink + ';"';
  var rows = [[W.labelAddress, addr], [W.labelExpires, vars.expires], [W.labelInviter, inviter]];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.box + '" ' +
    'style="background-color:' + C.box + ';border-left:4px solid ' + C.accent + ';margin:4px 0 0 0;"><tr>' +
    '<td style="padding:14px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
  rows.forEach(function (r) {
    if (!r[1]) return;
    h.push("<tr><td " + lab + ">" + mailEsc(r[0]) + "</td><td " + val + ">" + mailEsc(r[1]) + "</td></tr>");
    t.push(r[0] + ": " + r[1]);
  });
  h.push("</table></td></tr></table>");
  t.push("");
  h.push('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 10px 0;"><tr>' +
    '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;padding:15px 30px;">' +
    '<a href="' + mailEsc(link) + '" style="font-family:' + MAIL_FONT + ';font-size:15px;line-height:18px;font-weight:700;' +
    'color:' + C.white + ';text-decoration:none;display:inline-block;">' + mailEsc(W.button) + " &#8250;</a></td></tr></table>");
  h.push('<p style="margin:0 0 4px 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(W.pasteLine) + "</p>" +
    '<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;word-break:break-all;">' +
    '<a href="' + mailEsc(link) + '" style="color:' + C.link + ';text-decoration:underline;">' + mailEsc(link) + "</a></p>");
  t.push(W.button + ": " + link, "");
  h.push("</td></tr>");
  if (steps.length) {
    h.push('<tr><td style="padding:4px 40px 4px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      mailRule(W.stepsHead) + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
    t.push(W.stepsHead.toUpperCase());
    steps.forEach(function (s, i) {
      h.push('<tr><td width="46" valign="top" style="padding:0 0 14px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:31px;' +
        'line-height:34px;font-weight:700;color:' + C.accent + ';">' + (i + 1) + "</td>" +
        '<td valign="top" style="padding:5px 0 14px 0;">' +
        (s.head ? '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;font-weight:700;' +
          'color:' + C.ink + ';">' + mailEsc(s.head) + "</p>" : "") +
        '<p style="margin:' + (s.head ? "2px" : "0") + ' 0 0 0;font-family:' + MAIL_FONT + ';font-size:14.5px;line-height:22px;' +
        'color:' + C.muted + ';">' + mailLinkify(s.words, C.link) + "</p></td></tr>");
      if (s.head) t.push((i + 1) + ". " + s.head, "   " + s.words); else t.push((i + 1) + ". " + s.words);
    });
    h.push("</table></td></tr>");
    t.push("");
  }
  h.push('<tr><td style="padding:4px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
    '<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:24px;color:' + C.ink + ';">' +
    mailLinkify(closing, C.link) + "</p></td></tr>");
  t.push(closing, "");
  h.push('<tr><td style="padding:8px 40px 34px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
    '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:14px;line-height:22px;font-weight:700;color:' + C.ink + ';">' +
    mailEsc(W.signoff) + "</p>" +
    '<p style="margin:6px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(F.questions) + " " + (replyTo ? mailLinkify(replyTo, C.link) + " &middot; " : "") +
    '<a href="https://badgersupports.org" style="color:' + C.link + ';text-decoration:underline;">' +
    mailEsc(F.website) + "</a></p>" +
    "</td></tr></table></td></tr>");
  t.push(W.signoff);
  if (replyTo) t.push(F.questions + " " + replyTo);
  t.push(F.website, "");
  h.push('<tr><td bgcolor="' + C.foot + '" align="center" style="background-color:' + C.foot + ';padding:22px 40px;' +
    'font-family:' + MAIL_FONT + ';font-size:12px;line-height:19px;color:' + C.pale + ';text-align:center;">' +
    '<p style="margin:0 0 4px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:18px;line-height:24px;font-weight:700;' +
    'color:' + C.white + ';">' + mailEsc(F.orgName) + "</p>" +
    '<p style="margin:0;">' + mailEsc(F.orgAddress) + "</p>" +
    '<p style="margin:0;"><a href="mailto:' + mailEsc(F.orgEmail) + '" style="color:' + C.pale + ';text-decoration:underline;">' +
    mailEsc(F.orgEmail) + "</a></p></td></tr>");
  h.push("</table></td></tr></table>");
  t.push("---", "", F.orgPlace, F.orgAddress, F.orgEmail);
  return { subject: subject, html: h.join(""), text: t.join("\n") };
}
/* INVITECORE:END */

export {
  INV_DAYS, INV_REMIND_DAYS, INV_TIERS, INV_STATES, INV_OPEN, INV_HOW, INV_KINDS, INV_SOURCES, INV_PAGE, INV_TOKEN_RE,
  INV_PASSWORD_MIN, INV_DIRECTOR_FIELDS, INV_PERSON_FIELDS, invPersonKeys, INV_APP_SOURCES, INV_APP_AS, invAppAs, INV_APP_DIRECTORATES,
  INV_APP_PREFILL, invFromApplication, INV_WORDS, INV_VARS, INV_TEXT,
  INV_SEND, INV_SEND_DEFAULT, INV_SEND_WORDS, invSendOf,
  invCanInvite, invMaskAddress, invInviteLink, invExpiresAt, invUntilWords, invRemindAt,
  invFill, invWordVars, invCleanWord, invCleanWords, invMergeWords, invWordsLog, invEffectiveWords, invSample, invMailRender,
};
