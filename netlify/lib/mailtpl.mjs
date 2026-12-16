/* mailtpl.mjs — WHAT THE INTRANET'S EMAILS SAY, HOW THEY ARE DRAWN, AND WHAT A SUPER ADMIN MAY CHANGE. WELCOME-EMAIL,
 * 8 October 2026.
 *
 * His request of 8 October 2026: an email introducing every new account holder to the intranet, a review pop-up before
 * anything is sent, emails he can leave pending, an announcement he sends to the people he chooses, and "Editable
 * automation settings. Let me change the content, timing, and recipients of automated emails, and pause or resume any
 * email automation." Two emails, then: the WELCOME, queued when an account is made, and the ANNOUNCEMENT, prepared by
 * hand. Each has its own words, pictures, timing and pause; the welcome also has its on switch and the roles it goes
 * to. A test is a copy of either, sent to the super admin who pressed and to nobody else.
 *
 * THE RECORD OF WHAT HE DID BEFORE. The words and the look follow the intranet emails he sent in August 2026
 * (Admin/Projects/Intranet Welcome Email 2026-08-22: the banner, the sign-in box, the numbered first steps, the
 * resources block and the address) and the reminder of 24 September (its two pictures). His Gmail could not be read
 * from the build; those files are the record.
 *
 * NO GAMES. No default, label or picture here names a game, points, coins, the shop or challenges — his instruction
 * of 8 October 2026: games enter an email only after he asks for an email announcing them. ops/suite_mail.mjs reads
 * every default and every rendered email for those words.
 *
 * WHAT DRAWS AN EMAIL STILL TRACKS NOBODY: mailRender's email is the same for everybody who gets it, no per-person
 * link. ONE PICTURE IS ADDED AFTERWARDS, and not here: his ruling of 16 October 2026 (addendum 14) REVERSES "No tracking
 * picture" (commit 5dde8ca) for every email Connect or the newsletter sends from now on. mailOpenPicture() below draws
 * it; mailTransport's claim (netlify/actions/mail.mjs) adds it to each email as it is handed to the sender, so the
 * stored email never carries a code. The boundary is at the top of netlify/actions/opens.mjs.
 *
 * WHAT IS STORED IS WHAT A SUPER ADMIN CHANGED. kv `mail_settings` holds only the settings somebody moved; a Reset
 * takes one out and the default below is drawn instead, so a default improved here reaches every setting nobody chose.
 * A save names what it changes and leaves the rest, as Event Settings does (netlify/lib/evsettings.mjs).
 *
 * ONE COPY, TWO PLACES. Everything between MAILTPL:START and MAILTPL:END is also in repo/assets/js/app.js, character
 * for character once that copy's two-space indent is taken off: the Mock answers with it, and the review pop-up draws
 * the email a person is about to get with the same function the server sends it with. ops/suite_mail.mjs fails if the
 * two copies differ by a byte. So the block is written the way app.js is — var, function, no arrow, no spread — and
 * imports nothing.
 */

/* EMAIL-CONNECT, his message of 9 October 2026: "the autoamtic email should say connect and not intranet". Every default,
 * the button and both pictures' words below say Connect, the name the site has carried since 3 October 2026 (Badger
 * Supports Connect in full, Connect after it, as the site's own title and sign-in page say it). The banner picture was
 * redrawn from the August kit with "Welcome to Connect" as its heading, frame for frame, wave and timing unchanged. A
 * setting a super admin saved before then keeps its own words: the Reset beside it in Admin › Email takes the new one.
 */
/* MAILTPL:START */
/* WHERE THE EMAILS POINT. Every picture and every link is on the live site, because Gmail fetches a picture by its
   address and a link has to work from any inbox. publish.mjs lets .gif and .png through to the CDN. */
var MAIL_SITE = "https://home.badgersupports.org";
var MAIL_HOST = "home.badgersupports.org";
var MAIL_KINDS = ["welcome", "announce"];
/* THE STATES AN EMAIL CAN BE IN. "uncertain" (Q-1309, 13 December 2026) is the settle's verdict when the sender
   looked in the Sent folder and could not find an email it may have sent: not failed, not sent, and in no retry
   path — a person checks it. It is deliberately NOT in MAIL_OPEN below: that list is the contract migration 026's
   partial unique index spells in SQL (one open email of a kind per person), and an unconfirmed email is not one
   somebody still has to send. */
var MAIL_STATES = ["pending", "approved", "sending", "sent", "failed", "uncertain", "removed"];
/* THE OPEN STATES: an email somebody still has to send, hold or remove. A person has at most one open email of each
   kind; migration 026's partial unique index spells the same four out in SQL. */
var MAIL_OPEN = ["pending", "approved", "sending", "failed"];
/* WHO A WELCOME GOES TO, BY ROLE: the role bucket training and goals already use (levelOf in
   netlify/actions/training.mjs), and "none" for somebody the roster gives no role. */
var MAIL_ROLES = ["Director", "Staff", "Volunteer", "Advisor", "none"];
/* The pictures an email may carry, each a file in repo/assets/email/, its size as drawn, and the words a reader
   without pictures gets. Each was checked frame by frame: no member's name, no game. The welcome's banner is `banner`
   and the announcement's is `connect`; one switch (PicBanner) shows or hides whichever the email draws. */
var MAIL_PICTURES = {
  banner: { file: "bss-welcome-banner-still.png", w: 600, h: 160,
            alt: "Badger Supports. Welcome to Connect. People, Training, Resources, Events. home.badgersupports.org" },
  connect: { file: "bss-connect-banner-still.png", w: 600, h: 160,
             alt: "Badger Supports. Badger Supports Connect. People, Training, Resources, Events. home.badgersupports.org" },
  signin: { file: "bss-signin-still.png", w: 520, h: 347,
            alt: "The Connect sign-in page, with a box for your email address and the Sign In button" },
  resources: { file: "bss-resources-search-still.png", w: 520, h: 347,
               alt: "Searching Resources for ride, which finds Emergency Ride Home Program, RoundTrip Ride Matching and Accessible Circulator Shuttle" },
  events: { file: "bss-events-signup-still.png", w: 520, h: 347,
            alt: "The Events page with Sign-Ups Open chosen, showing Navigating Housing #1 at Union South, 6 PM to 8 PM, with a Sign Up button" }
};
/* STILL PICTURES (CON-09, 30 November 2026): the file each picture draws is its first frame as a
   still PNG (the -still.png beside the .gif in repo/assets/email/), because an animated GIF in an
   email cannot be paused by the person reading it. The .gifs stay for the site's own pages. */
/* The words in every email that are not settings: the headings, the labels, and the August email's resources block
   and address, kept as he sent them. */
var MAIL_FIXED = {
  greeting: "Hi {first},",
  greetingNoName: "Hello,",
  signInHead: "How to sign in",
  addressLabel: "Address",
  usernameLabel: "Username",
  passwordLabel: "Password",
  button: "Sign In to Connect",
  stepsHead: "First steps",
  usesHead: "What you can do there",
  helpHead: "Running into issues?",
  questions: "Questions or concerns:",
  website: "badgersupports.org",
  resourcesHead: "Resources",
  resourcesIntro: "At Badger Supports, we offer peer-led spaces to connect, listen, and support one another. While we care " +
    "deeply about mental health, we are not a substitute for professional counseling or crisis services. For additional " +
    "help, we encourage you to explore the campus and community resources listed below.",
  resources: [
    { name: "University Health Services", line: "uhs.wisc.edu · 333 East Campus Mall · (608) 265-5600", href: "https://www.uhs.wisc.edu" },
    { name: "988 Suicide & Crisis Lifeline", line: "Call or text 988 · 988lifeline.org", href: "https://988lifeline.org" },
    { name: "Crisis Text Line", line: "Text HOME to 741741", href: "" }
  ],
  orgName: "Badger Supports",
  orgPlace: "Badger Supports at UW-Madison",
  orgAddress: "333 East Campus Mall, Office 38 · Madison, WI 53715",
  orgEmail: "hello@badgersupports.org",
  captionResources: "Resources: searching for “ride”",
  captionEvents: "Events: signing up",
  testPrefix: "[Test] ",
  idLabel: "Email ID"
};
/* EVERY SETTING, its kind and its limit. A `line` is one line, a `text` keeps its paragraphs, a `list` is one item a
   line ("Head: words" draws the head in bold), a `choice` is one of its choices, `roles` is some of MAIL_ROLES.
   `blank` marks a part an email may go without: emptied, it is stored as empty and the email leaves that part out.
   An emptied password line leaves its row out of the sign-in box. Any other setting emptied goes back to its default,
   because an email with no subject, heading or sign-off would not make sense. */
var MAIL_FIELDS = {
  replyTo: { type: "address", max: 120 },
  fromName: { type: "line", max: 80 },
  welcomeOn: { type: "choice", choices: ["off", "on"] },
  welcomeSending: { type: "choice", choices: ["running", "paused"] },
  welcomeTiming: { type: "choice", choices: ["now", "morning"] },
  welcomeRoles: { type: "roles" },
  announceSending: { type: "choice", choices: ["running", "paused"] },
  announceTiming: { type: "choice", choices: ["now", "morning"] },
  /* THE BURST HOLD (MAIL-BURST-HOLD, 12 November 2026): when more than MAIL_BURST_MAX emails would go
     out within MAIL_BURST_WINDOW_MIN minutes, the whole burst waits in Admin › Mail for a super admin
     to approve it instead of going (netlify/actions/mail.mjs). A mail setting like the rest, so it
     rides mail_settings; on unless a super admin turns it off. */
  burstHold: { type: "choice", choices: ["off", "on"] }
};
var MAIL_CONTENT = {
  Subject: { type: "line", max: 150 },
  Heading: { type: "line", max: 80 },
  Intro: { type: "text", max: 1500, blank: true },
  Password: { type: "line", max: 300, blank: true },
  Steps: { type: "list", max: 1500, lines: 6, blank: true },
  Uses: { type: "list", max: 2000, lines: 8, blank: true },
  Help: { type: "text", max: 800, blank: true },
  Thanks: { type: "line", max: 300, blank: true },
  Signoff: { type: "line", max: 120 },
  PicBanner: { type: "choice", choices: ["on", "off"] },
  PicSignin: { type: "choice", choices: ["on", "off"] },
  PicResources: { type: "choice", choices: ["on", "off"] },
  PicEvents: { type: "choice", choices: ["on", "off"] }
};
(function () {
  for (var i = 0; i < MAIL_KINDS.length; i++) {
    for (var k in MAIL_CONTENT) {
      if (Object.prototype.hasOwnProperty.call(MAIL_CONTENT, k)) MAIL_FIELDS[MAIL_KINDS[i] + k] = MAIL_CONTENT[k];
    }
  }
})();
/* THE WELCOME FOR AN ACCOUNT ITS OWNER SET UP (INVITE-21OCT, 21 October 2026; ADM-387). Somebody who finished an
   invitation chose their own password, so the welcome's password line and first steps say so, and a note under the
   button tells anybody who did not set the account up to say so straight away. Welcome only: an announcement goes to
   accounts that already exist. */
MAIL_FIELDS.welcomeChosenPassword = { type: "line", max: 300, blank: true };
MAIL_FIELDS.welcomeChosenSteps = { type: "list", max: 1500, lines: 6, blank: true };
MAIL_FIELDS.welcomeChosenNote = { type: "line", max: 300, blank: true };
/* THE ANNOUNCEMENT FOR AN ACCOUNT SET UP BY INVITATION (EMAIL-TEMPLATES, 13 November 2026): an announcement
   goes to accounts that already exist, and the ones their owners set up through an invitation sign in with the
   password they chose, so the announcement's steps come in the same two kinds as the welcome's — the press
   (netlify/actions/mail.mjs, approveMail) marks an announcement chosen when the address holds a completed
   invitation. Steps only: the announcement's password line stays blank for both kinds, as it is today. */
MAIL_FIELDS.announceChosenSteps = { type: "list", max: 1500, lines: 6, blank: true };
/* THE DEFAULTS. The welcome's and announcement's subject, intro and steps (both kinds of each) are Nicholas's
   supplied texts of 13 November 2026 (EMAIL-TEMPLATES), set line for line; the sign-in instructions come in two
   kinds — NetID accounts and accounts set up by invitation — and each email draws the kind its reader's account
   is. Every sentence was checked against the code that would make it true: the sign-in page takes the
   address first and sends an address Google sign-in accepts to Google, where the person signs in with their NetID,
   and Connect's own page never asks for that password (netlify/actions/signin.mjs, netlify/lib/google-auth.mjs); the
   first sign-in asks for the privacy notice (the notice gate in netlify/functions/api.mjs); training shows what
   is due and when; Events has Sign-Ups Open and Sign Up; searching Resources for "ride" finds SAFEwalk and RoundTrip;
   People is "current team members, roles, and contacts" (repo/modules/registry.json); Report a Bug is at the foot of
   every page. An email goes to the address the person signs in with, so "this email address" is always the right one.
   The welcome is ON unless a super admin turns it off. */
var MAIL_DEFAULTS = {
  replyTo: "admin@badgersupports.org",
  fromName: "Badger Supports",
  welcomeOn: "on",
  welcomeSending: "running",
  welcomeTiming: "now",
  welcomeRoles: ["Director", "Staff", "Volunteer", "Advisor", "none"],
  announceSending: "running",
  announceTiming: "now",
  burstHold: "on",
  welcomeSubject: "Welcome to Badger Supports Connect",
  welcomeHeading: "Welcome to Connect",
  welcomeIntro: "Your account on Badger Supports Connect is ready. Connect is Badger Supports internal " +
    "workspace: your training, our events, campus resources and the people you work with, in one " +
    "place.",
  welcomePassword: "",
  welcomeSteps: "Go to home.badgersupports.org, enter this email address, and select Sign In. When Google " +
    "prompts you, sign in with your UW–Madison NetID. Enter your NetID password only on the UW–Madison " +
    "sign-in page.",
  welcomeUses: "Training: What your role needs to complete, and when each item is due.\n" +
    "Events: What is coming up, with sign-ups where they are open.\n" +
    "Resources: Campus and community resources to share with a peer. Try searching “ride”.\n" +
    "People: The current team, their roles and how to reach them.",
  welcomeHelp: "If you have trouble signing in, email admin@badgersupports.org. If something on the Intranet is " +
    "incorrect or hard to understand, press Report a Bug at the bottom of any page.",
  welcomeThanks: "Thank you for all the work you do to support your peers.",
  welcomeSignoff: "Badger Supports Operations",
  welcomePicBanner: "on",
  welcomePicSignin: "on",
  welcomePicResources: "on",
  welcomePicEvents: "on",
  welcomeChosenPassword: "The one you chose when you set up your account.",
  welcomeChosenSteps: "Go to home.badgersupports.org, enter this email address, and use the password you chose " +
    "during setup. If you didn’t set up this account, email admin@badgersupports.org right away.\n" +
    "On your first sign-in, review and agree to the privacy notice. For sign-in help, email " +
    "admin@badgersupports.org.",
  welcomeChosenNote: "",
  announceSubject: "An update from Badger Supports Connect",
  announceHeading: "An Update from Badger Supports Connect",
  announceIntro: "Badger Supports Connect has gone passwordless. You can now sign in with your UW-Madison NetID, " +
    "so there is one less password to remember or reset.\n\nYour NetID password and Duo code are only " +
    "seen by the UW-Madison Login page. Connect gets back one thing: which wisc.edu account signed " +
    "in. We never see your password.\n\nConnect will never ask for your NetID password on its own page " +
    "or by email.",
  announcePassword: "",
  announceSteps: "Sign in: Go to home.badgersupports.org, enter this email address and press Sign In.\nUse your " +
    "NetID: Sign in with your NetID when asked. Connect never asks for your NetID password on its " +
    "own page or by email.",
  announceChosenSteps: "Go to home.badgersupports.org, enter this email address, and use the password you chose " +
    "during setup. If you didn’t set up this account, email admin@badgersupports.org right away.\n" +
    "On your first sign-in, review and agree to the privacy notice. For sign-in help, email " +
    "admin@badgersupports.org.",
  announceUses: "Training & Goals: What your role needs to complete, and when each item is due.\nEvents: What is " +
    "coming up, with sign-ups where they are open.\nResources: Campus and community resources to " +
    "share with a peer.\nPeople: The current team, their roles and how to reach them.",
  announceHelp: "Questions or Concerns? Reply to this email and we'll help.",
  announceThanks: "Thank you for all the work you do to support your peers.",
  announceSignoff: "Badger Supports Operations",
  announcePicBanner: "on",
  announcePicSignin: "on",
  announcePicResources: "off",
  announcePicEvents: "on"
};
/* HOW MANY TRIES, HOW LONG A CLAIM LASTS, HOW LONG A RECORD IS KEPT, HOW MANY TESTS A DAY. A claimed email the sender
   has not reported within MAIL_LEASE_MIN is one nobody can say was sent, so it is never handed out again: the sender
   looks for it in Gmail's Sent folder and reports what it finds (tools/apps-script/mail-sender.gs). */
var MAIL_LEASE_MIN = 10;
var MAIL_CLAIM_MAX = 10;
/* THE BURST HOLD'S NUMBERS, his figures of 12 November 2026: more than this many emails out within
   this many minutes is a burst, and a burst waits for approval. Settings carry the switch, never the
   numbers. */
var MAIL_BURST_MAX = 10;
var MAIL_BURST_WINDOW_MIN = 5;
var MAIL_RETAIN_DAYS = 365;
var MAIL_TEST_RETAIN_DAYS = 30;
var MAIL_TEST_DAY_MAX = 20;
var MAIL_PAGE = 500;
/* MAIL CENTER ACTIVITY is a reading list, not the sender's claim page: it shows one short page of the
   newest rows at a time and pages from there, so the first screen is the recent mail an admin came for. */
var MAIL_ACTIVITY_PAGE = 25;
/* The morning a "morning" email waits for: 9:00 on the next weekday, Madison time. */
var MAIL_MORNING_HOUR = 9;
var MAIL_TZ = "America/Chicago";

function mailIsObj(v) { return !!v && typeof v === "object" && Object.prototype.toString.call(v) !== "[object Array]"; }
function mailOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
/* An address the site will send to: one @, a dot after it, nothing that is not part of an address. The same shape the
   roster upload accepts for a username. */
function mailIsAddress(s) {
  s = String(s == null ? "" : s);
  return s.length <= 254 && /^[^@\s<>"(),;:]+@[^@\s<>"(),;:]+\.[^@\s<>"(),;:]+$/.test(s);
}
/* The first name a greeting uses, from the name the roster shows ("Katherine (Katie) Bell" arrives here as
   "Katie Bell"): its first word, if it is a word. Anything else greets with Hello. */
function mailFirstName(shown) {
  var w = String(shown == null ? "" : shown).trim().split(/\s+/)[0] || "";
  return /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’.-]{0,39}$/.test(w) ? w : "";
}
function mailOneLine(v) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim();
}
function mailText(v) {
  return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]+/g, " ")
    .split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }).join("\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}
/* One setting's value as it would be stored, or { problem }. */
function mailCleanValue(key, v) {
  var f = MAIL_FIELDS[key];
  if (f.type === "choice") return f.choices.indexOf(v) !== -1 ? { value: v } : { problem: "choice" };
  if (f.type === "roles") {
    if (Object.prototype.toString.call(v) !== "[object Array]") return { problem: "roles" };
    var out = [];
    for (var i = 0; i < v.length; i++) if (MAIL_ROLES.indexOf(v[i]) === -1) return { problem: "roles" };
    for (var j = 0; j < MAIL_ROLES.length; j++) if (v.indexOf(MAIL_ROLES[j]) !== -1) out.push(MAIL_ROLES[j]);
    return out.length ? { value: out } : { problem: "roles" };
  }
  if (typeof v !== "string") return { problem: "type" };
  if (f.type === "address") {
    var a = mailOneLine(v).toLowerCase();
    if (!a) return { value: "" };
    return mailIsAddress(a) && a.length <= f.max ? { value: a } : { problem: "address" };
  }
  var t = f.type === "line" ? mailOneLine(v) : mailText(v);
  if (f.type === "list") {
    t = t.split("\n").filter(function (l) { return l !== ""; }).join("\n");
    if (t.split("\n").length > f.lines) return { problem: "lines" };
  }
  if (t.length > f.max) return { problem: "long" };
  return { value: t };
}
/* A stored row, read back: only settings this build has, each a value that setting may hold, and empty only where
   the setting may be. Anything else is left out, so a row written by another build draws as the defaults. Ordered as
   MAIL_FIELDS, so two rows compare as text. */
function mailCleanSettings(raw) {
  var r = mailIsObj(raw) ? raw : {}, out = {};
  for (var k in MAIL_FIELDS) {
    if (!mailOwn(MAIL_FIELDS, k) || !mailOwn(r, k) || r[k] == null) continue;
    var c = mailCleanValue(k, r[k]);
    if (!c.problem && (c.value !== "" || MAIL_FIELDS[k].blank)) out[k] = c.value;
  }
  return out;
}
/* A save applied to what is stored. null puts a setting back to its default, and so does "" unless the setting may be
   empty. Answers { settings } or { problem }, and a problem changes nothing:
     "empty"    nothing was named;      "key"      a setting this build does not have;
     "choice"   not one of the choices; "roles"    not roles, or none of them;
     "address"  not an email address;   "type"     not words;
     "long"     longer than the setting allows; "lines" more items than a list allows. */
function mailMergeSettings(stored, change) {
  if (!mailIsObj(change)) return { problem: "empty" };
  var keys = Object.keys(change);
  if (!keys.length) return { problem: "empty" };
  var next = mailCleanSettings(stored);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i], v = change[k];
    if (!mailOwn(MAIL_FIELDS, k)) return { problem: "key" };
    if (v == null || (v === "" && !MAIL_FIELDS[k].blank)) { delete next[k]; continue; }
    var c = mailCleanValue(k, v);
    if (c.problem) return { problem: c.problem };
    if ((c.value === "" && !MAIL_FIELDS[k].blank) || JSON.stringify(c.value) === JSON.stringify(MAIL_DEFAULTS[k])) delete next[k];
    else next[k] = c.value;
  }
  return { settings: mailCleanSettings(next) };
}
/* What Change History is told: each setting the save named, before and after, null for the default. */
function mailSettingsLog(was, now, change) {
  var prev = {}, next = {};
  Object.keys(change).forEach(function (k) {
    prev[k] = mailOwn(was, k) ? was[k] : null;
    next[k] = mailOwn(now, k) ? now[k] : null;
  });
  return { prev: prev, next: next };
}
/* Every setting as the emails use it: what was stored, and the default for the rest. */
function mailEffective(stored) {
  var s = mailCleanSettings(stored), out = {};
  for (var k in MAIL_FIELDS) if (mailOwn(MAIL_FIELDS, k)) out[k] = mailOwn(s, k) ? s[k] : MAIL_DEFAULTS[k];
  return out;
}
/* Is this kind of email paused? A test is never paused: it is one press, to the person who pressed. */
function mailPaused(eff, kind) {
  return kind === "welcome" ? eff.welcomeSending === "paused" : kind === "announce" ? eff.announceSending === "paused" : false;
}

/* ---- drawing an email ---- */
function mailEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/* Words with their addresses made links: an email address becomes a mailto link, and the site's own name becomes a
   link to the site. Nothing else is ever a link, so no setting can point a reader somewhere new. */
function mailLinkify(s, color) {
  var out = "", re = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})|(home\.badgersupports\.org)/g, last = 0, m;
  var st = ' style="color:' + color + ';font-weight:700;text-decoration:underline;"';
  while ((m = re.exec(s))) {
    out += mailEsc(s.slice(last, m.index));
    if (m[1]) out += '<a href="mailto:' + mailEsc(m[1]) + '"' + st + ">" + mailEsc(m[1]) + "</a>";
    else out += '<a href="' + MAIL_SITE + '"' + st + ">" + mailEsc(m[2]) + "</a>";
    last = m.index + m[0].length;
  }
  return out + mailEsc(s.slice(last));
}
/* A list line split into its bold head and its words: "Head: words". A line with no such head is all words. */
function mailItem(line) {
  var i = line.indexOf(": ");
  return i > 0 && i <= 60 ? { head: line.slice(0, i), words: line.slice(i + 2) } : { head: "", words: line };
}
function mailParas(s) { return String(s || "").split(/\n+/).filter(function (p) { return p !== ""; }); }
function mailPic(key) {
  var p = MAIL_PICTURES[key];
  return { src: MAIL_SITE + "/assets/email/" + p.file, w: p.w, h: p.h, alt: p.alt };
}
/* WHICH BANNER AN EMAIL DRAWS: the announcement's is `connect`, the welcome's `banner`. The email and Admin › Email's
   editor both ask here, so the two never disagree. */
function mailBannerKey(kind) { return kind === "announce" ? "connect" : "banner"; }

/* THE EMAIL'S COLOURS, declared once and drawn by name. An email cannot use the site's colour tokens: mail readers,
   Gmail among them, do not read CSS variables, and many drop a <style> block, so each colour is written into the style
   it colours. All but the picture border are the colours of the intranet emails of August 2026. gates/drift.mjs reads
   this block as a declaration, as it reads window.EDIT_TOKENS, and only while it holds nothing but names and colours:
   a colour written anywhere else in the email still counts. */
var MAIL_COLOR = {
  ink: "#1B1A18",      /* headings, paragraphs and the two rules */
  muted: "#6B6459",    /* labels, captions and the second line of an item */
  link: "#8F0208",     /* a link on white */
  page: "#DDD5C7",     /* behind the email */
  white: "#FFFFFF",    /* the email itself, and the bold words on red */
  box: "#F7F3EC",      /* the sign-in box */
  edge: "#E5DED2",     /* the border round a picture */
  accent: "#C5050C",   /* the sign-in box's edge, the button and the step numbers */
  band: "#B60000",     /* the Resources band */
  pale: "#FFD9D9",     /* the other words on red */
  divider: "#CC4444",  /* the line between two resources */
  foot: "#7E0206"      /* the footer band */
};
var MAIL_FONT = "Montserrat,Arial,Helvetica,sans-serif";
var MAIL_HEAD_FONT = "'Baloo 2',Arial,Helvetica,sans-serif";
function mailRule(title) {
  var C = MAIL_COLOR;
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td style="border-top:2px solid ' + C.ink + ';padding:26px 0 0 0;">' +
    '<h2 style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:12px;line-height:16px;letter-spacing:.15em;' +
    'text-transform:uppercase;font-weight:700;color:' + C.ink + ';">' + mailEsc(title) + "</h2></td></tr></table>";
}
function mailPicRow(key, caption) {
  var p = mailPic(key), C = MAIL_COLOR;
  return '<tr><td style="padding:6px 40px 22px 40px;">' +
    '<img src="' + mailEsc(p.src) + '" width="' + p.w + '" height="' + p.h + '" alt="' + mailEsc(p.alt) + '" ' +
    'style="display:block;width:100%;max-width:' + p.w + 'px;height:auto;border:1px solid ' + C.edge + ';">' +
    (caption ? '<p style="margin:8px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:18px;' +
      'color:' + C.muted + ';">' + mailEsc(caption) + "</p>" : "") + "</td></tr>";
}

/* THE FRAME THE OTHER EMAILS ARE SENT IN (EMAIL-STYLE, 15 November 2026). His instruction of
   15 November 2026: every email Connect sends is stylized with an image, the way Badger SPILL's
   are — one shell, the organisation's picture at its head, whatever the kind. The welcome and the
   announcement are drawn whole by mailRender below, and the invitations and the member reminders
   draw this same frame in their own files; the families that came later each drew a bare private
   frame of their own (a white card, a small heading and a muted foot — the reminders' note of
   12 November 2026 names the shape) or no frame at all: the hiring emails went out as unstyled
   paragraphs, and the review-queue, policy and website-form alerts as a single paragraph each.
   mailShell states the frame once, in the welcome's own pieces: the page colour, the white card,
   the banner picture, a Baloo 2 heading, the email's own body, its own foot line where it has
   one, and the footer band the welcome ends with. `full` adds the Resources band, for the emails
   a member or an applicant reads; the internal alerts leave it off — the two weights Badger
   SPILL draws its formats in, in Connect's furniture. Only the drawing is shared. A family's
   words stay its own — heading, body and foot line arrive as the family wrote them — and its
   plain-text half is drawn by the family, unchanged: the frame is in the HTML alone. The Email
   ID line is not drawn here: the sender's claim adds it under the card (mailWithId), as it does
   for the welcome, and this frame ends with the same tables mailRender's does, so the claim
   finds its place. */
/* THE WHOLE DOCUMENT (CON-09, 30 November 2026): an email's HTML part is a document, not a bare
   table fragment — it declares its language and carries a title (the heading, or the subject where
   the drawer has one). A fragment that already is a document is left as it stands. */
function mailDocument(title, fragment) {
  var f = String(fragment == null ? "" : fragment);
  if (/^\s*<!doctype/i.test(f)) return f;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + mailEsc(title || "") +
    "</title></head><body>" + f + "</body></html>";
}
function mailShell(heading, body, foot, full) {
  var C = MAIL_COLOR, F = MAIL_FIXED, b = mailPic("banner");
  var h = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  h.push('<tr><td style="padding:0;"><img src="' + mailEsc(b.src) + '" width="' + b.w + '" height="' + b.h + '" alt="' +
    mailEsc(b.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  if (full) {
    h.push('<tr><td style="padding:34px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      '<h1 style="margin:0 0 18px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:33px;line-height:41px;font-weight:700;' +
      'color:' + C.ink + ';">' + mailEsc(heading) + "</h1>" + body + "</td></tr>");
    if (foot) {
      h.push('<tr><td style="padding:8px 40px 34px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
        'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
        '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
        mailEsc(foot) + "</p></td></tr></table></td></tr>");
    }
    h.push('<tr><td bgcolor="' + C.band + '" style="background-color:' + C.band + ';padding:34px 40px 28px 40px;' +
      'font-family:' + MAIL_FONT + ';">' +
      '<p style="margin:0 0 14px 0;padding:0 0 8px 0;border-bottom:2px solid ' + C.white + ';font-size:12px;line-height:16px;' +
      'letter-spacing:.2em;text-transform:uppercase;font-weight:700;color:' + C.white + ';">' + mailEsc(F.resourcesHead) + "</p>" +
      '<p style="margin:0 0 16px 0;font-size:13.5px;line-height:21px;color:' + C.pale + ';">' + mailEsc(F.resourcesIntro) + "</p>" +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
    F.resources.forEach(function (r, i) {
      h.push('<tr><td style="padding:10px 0;' + (i ? "border-top:1px solid " + C.divider + ";" : "") +
        'font-family:' + MAIL_FONT + ';">' +
        '<p style="margin:0;font-size:14px;line-height:20px;font-weight:700;color:' + C.white + ';">' +
        (r.href ? '<a href="' + mailEsc(r.href) + '" style="color:' + C.white + ';text-decoration:none;">' + mailEsc(r.name) + "</a>"
          : mailEsc(r.name)) + "</p>" +
        '<p style="margin:2px 0 0 0;font-size:13.5px;line-height:20px;color:' + C.pale + ';">' + mailEsc(r.line) + "</p></td></tr>");
    });
    h.push("</table></td></tr>");
  } else {
    h.push('<tr><td style="padding:28px 40px 30px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      '<h1 style="margin:0 0 16px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:24px;line-height:30px;font-weight:700;' +
      'color:' + C.ink + ';">' + mailEsc(heading) + "</h1>" + body +
      (foot ? '<p style="margin:20px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:18px;color:' +
        C.muted + ';">' + mailEsc(foot) + "</p>" : "") + "</td></tr>");
  }
  h.push('<tr><td bgcolor="' + C.foot + '" align="center" style="background-color:' + C.foot + ';padding:22px 40px;' +
    'font-family:' + MAIL_FONT + ';font-size:12px;line-height:19px;color:' + C.pale + ';text-align:center;">' +
    '<p style="margin:0 0 4px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:18px;line-height:24px;font-weight:700;' +
    'color:' + C.white + ';">' + mailEsc(F.orgName) + "</p>" +
    '<p style="margin:0;">' + mailEsc(F.orgAddress) + "</p>" +
    '<p style="margin:0;"><a href="mailto:' + mailEsc(F.orgEmail) + '" style="color:' + C.pale + ';text-decoration:underline;">' +
    mailEsc(F.orgEmail) + "</a></p></td></tr>");
  h.push("</table></td></tr></table>");
  return mailDocument(heading, h.join(""));
}

/* THE SECURITY NOTE'S FRAME (EMAIL-STYLE, 15 November 2026): the passkey note's own shell —
   the slim brand band of the design research's Direction 2, which Nicholas picked the same
   evening after rejecting both the notice weight and the full frame for this kind. The house
   card and the footer band stay; in place of the banner picture — a welcome headline and
   marketing pills over a security notice, the research's diagnosis — a slim text band in the
   footer red names the product and the kind of message, and there is no Resources band: a
   security notice carries one event and nothing unrelated. The body arrives as the family
   drew it, its action block already set apart in the house box tint; the foot line sits in
   the bordered foot section the full frame uses. Only passkey_note draws this shell. */
function mailShellBand(heading, body, foot) {
  var C = MAIL_COLOR, F = MAIL_FIXED;
  var h = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  h.push('<tr><td bgcolor="' + C.foot + '" style="background-color:' + C.foot + ';padding:17px 40px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td style="font-family:' + MAIL_HEAD_FONT + ';font-size:20px;line-height:25px;font-weight:700;color:' + C.white + ';">' +
    mailEsc(F.orgName) + ' <span style="font-family:' + MAIL_FONT + ';font-size:14px;font-weight:400;color:' + C.pale + ';">Connect</span></td>' +
    '<td align="right" style="font-family:' + MAIL_FONT + ';font-size:11px;line-height:15px;letter-spacing:.18em;' +
    'text-transform:uppercase;font-weight:700;color:' + C.pale + ';">Security notification</td>' +
    "</tr></table></td></tr>");
  h.push('<tr><td style="padding:30px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
    '<h1 style="margin:0 0 16px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:28px;line-height:36px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(heading) + "</h1>" + body + "</td></tr>");
  if (foot) {
    h.push('<tr><td style="padding:8px 40px 30px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
      'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
      '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
      mailEsc(foot) + "</p></td></tr></table></td></tr>");
  }
  h.push('<tr><td bgcolor="' + C.foot + '" align="center" style="background-color:' + C.foot + ';padding:22px 40px;' +
    'font-family:' + MAIL_FONT + ';font-size:12px;line-height:19px;color:' + C.pale + ';text-align:center;">' +
    '<p style="margin:0 0 4px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:18px;line-height:24px;font-weight:700;' +
    'color:' + C.white + ';">' + mailEsc(F.orgName) + "</p>" +
    '<p style="margin:0;">' + mailEsc(F.orgAddress) + "</p>" +
    '<p style="margin:0;"><a href="mailto:' + mailEsc(F.orgEmail) + '" style="color:' + C.pale + ';text-decoration:underline;">' +
    mailEsc(F.orgEmail) + "</a></p></td></tr>");
  h.push("</table></td></tr></table>");
  return mailDocument(heading, h.join(""));
}

/* THE EMAIL, drawn. `kind` is welcome or announce; `eff` is mailEffective(); `person` is { address, name } with the
   name as the roster shows it. `opts.test` marks the subject; `opts.chosen` marks a welcome to somebody who chose
   their own password, which swaps the password line and the first steps and adds the note under the button, and
   an announcement to such an account, which swaps the announcement's steps for the chosen ones.
   Answers { subject, html, text }: the HTML for Gmail, and the same email as plain text for any reader that does
   not show HTML. */
function mailRender(kind, eff, person, opts) {
  var K = kind === "announce" ? "announce" : "welcome", o = opts || {}, F = MAIL_FIXED, C = MAIL_COLOR;
  var get = function (k) { return eff[K + k]; };
  var addr = String((person && person.address) || "");
  var first = mailFirstName(person && person.name);
  var greet = first ? F.greeting.replace("{first}", first) : F.greetingNoName;
  var subject = (o.test ? F.testPrefix : "") + get("Subject");
  var intro = mailParas(get("Intro")), help = mailParas(get("Help"));
  var chosen = K === "welcome" && !!o.chosen;
  /* An announcement to an account set up by invitation draws the chosen steps instead of the NetID ones
     (EMAIL-TEMPLATES, 13 November 2026); its password line and note stay the announcement's own. */
  var chosenSteps = K === "announce" && !!o.chosen;
  var pwLine = chosen ? eff.welcomeChosenPassword : get("Password"), note = chosen ? eff.welcomeChosenNote : "";
  var steps = mailParas(chosen ? eff.welcomeChosenSteps : chosenSteps ? eff.announceChosenSteps : get("Steps")).map(mailItem), uses = mailParas(get("Uses")).map(mailItem);
  var replyTo = eff.replyTo || "";
  var P = 'style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:16px;line-height:26px;color:' + C.ink + ';"';
  var h = [];
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.page + '" ' +
    'style="background-color:' + C.page + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.white + '" ' +
    'style="width:100%;max-width:600px;background-color:' + C.white + ';">');
  if (get("PicBanner") === "on") {
    var b = mailPic(mailBannerKey(K));
    h.push('<tr><td style="padding:0;"><img src="' + mailEsc(b.src) + '" width="' + b.w + '" height="' + b.h + '" alt="' +
      mailEsc(b.alt) + '" style="display:block;width:100%;max-width:100%;height:auto;border:0;"></td></tr>');
  }
  h.push('<tr><td style="padding:34px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">');
  h.push('<h1 style="margin:0 0 18px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:33px;line-height:41px;font-weight:700;' +
    'color:' + C.ink + ';">' + mailEsc(get("Heading")) + "</h1>");
  h.push("<p " + P + ">" + mailEsc(greet) + "</p>");
  intro.forEach(function (p) { h.push("<p " + P + ">" + mailLinkify(p, C.link) + "</p>"); });
  h.push(mailRule(F.signInHead));
  var lab = 'width="96" valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:11px;line-height:20px;' +
    'letter-spacing:.08em;text-transform:uppercase;color:' + C.muted + ';"';
  var val = 'valign="top" style="padding:5px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:20px;' +
    'color:' + C.ink + ';"';
  h.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.box + '" ' +
    'style="background-color:' + C.box + ';border-left:4px solid ' + C.accent + ';"><tr><td style="padding:14px 20px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
    "<tr><td " + lab + ">" + mailEsc(F.addressLabel) + "</td><td " + val + '><a href="' + MAIL_SITE + '" ' +
    'style="color:' + C.link + ';font-weight:700;text-decoration:underline;">' + MAIL_HOST + "</a></td></tr>" +
    "<tr><td " + lab + ">" + mailEsc(F.usernameLabel) + "</td><td " + val + ">" + mailEsc(addr) + "</td></tr>" +
    (pwLine ? "<tr><td " + lab + ">" + mailEsc(F.passwordLabel) + "</td><td " + val + ">" + mailLinkify(pwLine, C.link) +
      "</td></tr>" : "") + "</table></td></tr></table>");
  h.push('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 10px 0;"><tr>' +
    '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border-radius:4px;padding:15px 30px;">' +
    '<a href="' + MAIL_SITE + '" style="font-family:' + MAIL_FONT + ';font-size:15px;line-height:18px;font-weight:700;' +
    'color:' + C.white + ';text-decoration:none;display:inline-block;">' + mailEsc(F.button) + " &#8250;</a></td></tr></table>");
  if (note) {
    h.push('<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:14px;line-height:22px;color:' + C.muted + ';">' +
      mailLinkify(note, C.link) + "</p>");
  }
  h.push("</td></tr>");
  if (get("PicSignin") === "on") h.push(mailPicRow("signin", ""));
  if (steps.length) {
    h.push('<tr><td style="padding:4px 40px 4px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      mailRule(F.stepsHead) + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
    steps.forEach(function (s, i) {
      h.push('<tr><td width="46" valign="top" style="padding:0 0 14px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:31px;' +
        'line-height:34px;font-weight:700;color:' + C.accent + ';">' + (i + 1) + "</td>" +
        '<td valign="top" style="padding:5px 0 14px 0;">' +
        (s.head ? '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;font-weight:700;' +
          'color:' + C.ink + ';">' + mailEsc(s.head) + "</p>" : "") +
        '<p style="margin:' + (s.head ? "2px" : "0") + ' 0 0 0;font-family:' + MAIL_FONT + ';font-size:14.5px;line-height:22px;' +
        'color:' + C.muted + ';">' + mailLinkify(s.words, C.link) + "</p></td></tr>");
    });
    h.push("</table></td></tr>");
  }
  if (uses.length) {
    h.push('<tr><td style="padding:4px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      mailRule(F.usesHead));
    uses.forEach(function (u) {
      h.push('<p style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:23px;color:' + C.ink + ';">' +
        (u.head ? "<strong>" + mailEsc(u.head) + "</strong><br>" : "") +
        '<span style="color:' + C.muted + ';font-size:14.5px;">' + mailLinkify(u.words, C.link) + "</span></p>");
    });
    h.push("</td></tr>");
  }
  if (get("PicResources") === "on") h.push(mailPicRow("resources", F.captionResources));
  if (get("PicEvents") === "on") h.push(mailPicRow("events", F.captionEvents));
  if (help.length) {
    h.push('<tr><td style="padding:4px 40px 8px 40px;font-family:' + MAIL_FONT + ';color:' + C.ink + ';">' +
      mailRule(F.helpHead));
    help.forEach(function (p) {
      h.push('<p style="margin:0 0 14px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:24px;color:' + C.ink + ';">' +
        mailLinkify(p, C.link) + "</p>");
    });
    h.push("</td></tr>");
  }
  h.push('<tr><td style="padding:8px 40px 34px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'border="0"><tr><td style="border-top:2px solid ' + C.ink + ';padding:22px 0 0 0;font-family:' + MAIL_FONT + ';">' +
    (get("Thanks") ? '<p style="margin:0 0 12px 0;font-family:' + MAIL_HEAD_FONT + ';font-size:19px;line-height:30px;' +
      'font-weight:600;color:' + C.ink + ';">' + mailEsc(get("Thanks")) + "</p>" : "") +
    '<p style="margin:0;font-family:' + MAIL_FONT + ';font-size:14px;line-height:22px;font-weight:700;color:' + C.ink + ';">' +
    mailEsc(get("Signoff")) + "</p>" +
    '<p style="margin:6px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12.5px;line-height:19px;color:' + C.muted + ';">' +
    mailEsc(F.questions) + " " + (replyTo ? mailLinkify(replyTo, C.link) + " &middot; " : "") +
    '<a href="https://badgersupports.org" style="color:' + C.link + ';text-decoration:underline;">' +
    mailEsc(F.website) + "</a></p>" +
    "</td></tr></table></td></tr>");
  h.push('<tr><td bgcolor="' + C.band + '" style="background-color:' + C.band + ';padding:34px 40px 28px 40px;' +
    'font-family:' + MAIL_FONT + ';">' +
    '<p style="margin:0 0 14px 0;padding:0 0 8px 0;border-bottom:2px solid ' + C.white + ';font-size:12px;line-height:16px;' +
    'letter-spacing:.2em;text-transform:uppercase;font-weight:700;color:' + C.white + ';">' + mailEsc(F.resourcesHead) + "</p>" +
    '<p style="margin:0 0 16px 0;font-size:13.5px;line-height:21px;color:' + C.pale + ';">' + mailEsc(F.resourcesIntro) + "</p>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">');
  F.resources.forEach(function (r, i) {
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

  var t = [greet, ""];
  intro.forEach(function (p) { t.push(p, ""); });
  t.push(F.signInHead.toUpperCase(), F.addressLabel + ":  " + MAIL_SITE, F.usernameLabel + ": " + addr);
  if (pwLine) t.push(F.passwordLabel + ": " + pwLine);
  t.push("");
  if (note) t.push(note, "");
  if (steps.length) {
    t.push(F.stepsHead.toUpperCase());
    steps.forEach(function (s, i) {
      if (s.head) t.push((i + 1) + ". " + s.head, "   " + s.words); else t.push((i + 1) + ". " + s.words);
    });
    t.push("");
  }
  if (uses.length) {
    t.push(F.usesHead.toUpperCase());
    uses.forEach(function (u) { t.push("- " + (u.head ? u.head + ": " : "") + u.words); });
    t.push("");
  }
  if (help.length) { t.push(F.helpHead.toUpperCase()); help.forEach(function (p) { t.push(p); }); t.push(""); }
  if (get("Thanks")) t.push(get("Thanks"), "");
  t.push(get("Signoff"));
  if (replyTo) t.push(F.questions + " " + replyTo);
  t.push(F.website, "", "---", "", F.resourcesHead.toUpperCase(), F.resourcesIntro, "");
  /* WF200 item 135: a resource's web address on its own line under its name in the text part,
     as the HTML part already carries it as the name's link. */
  F.resources.forEach(function (r) { t.push(r.name + " - " + r.line); if (r.href) t.push(r.href); });
  t.push("", F.orgPlace, F.orgAddress, F.orgEmail);
  return { subject: subject, html: mailDocument(subject, h.join("")), text: t.join("\n") };
}

/* WHEN AN APPROVED EMAIL MAY LEAVE. "now": at once — the sender's next run, within five minutes. "morning": 9:00 on
   the next weekday, Madison time, or today at 9:00 when it is a weekday before then. */
function mailChicago(ms) {
  var parts = new Intl.DateTimeFormat("en-US", { timeZone: MAIL_TZ, hourCycle: "h23", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(new Date(ms));
  var o = {};
  parts.forEach(function (p) { o[p.type] = p.value; });
  return { y: Number(o.year), mo: Number(o.month), d: Number(o.day), h: Number(o.hour) % 24, mi: Number(o.minute),
           wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday) };
}
function mailChicagoAt(y, mo, d, hour) {
  for (var off = 4; off <= 7; off++) {
    var ms = Date.UTC(y, mo - 1, d, hour + off, 0, 0);
    var c = mailChicago(ms);
    if (c.h === hour && c.d === d) return ms;
  }
  return Date.UTC(y, mo - 1, d, hour + 6, 0, 0);
}
function mailSendAfter(timing, nowMs) {
  if (timing !== "morning") return nowMs;
  /* Calendar days from today's Madison date, each read at 17:00 UTC — late morning in Madison in either season — so a
     clock change can neither skip a day nor count one twice. */
  var c0 = mailChicago(nowMs);
  for (var i = 0; i < 8; i++) {
    var c = mailChicago(Date.UTC(c0.y, c0.mo - 1, c0.d + i, 17, 0, 0));
    if (c.wd === 0 || c.wd === 6) continue;
    var at = mailChicagoAt(c.y, c.mo, c.d, MAIL_MORNING_HOUR);
    if (at > nowMs) return at;
  }
  return nowMs;
}
/* THE OPEN-COUNT PICTURE — addendum 14, his ruling of 16 October 2026, which REVERSES "No tracking picture" (commit
   5dde8ca, 9 October 2026) for every email Connect or the newsletter sends from now on. One transparent 1×1 GIF on the
   live site, whose address names the kind of email, the send it belongs to and a random code tied to no one;
   netlify/actions/opens.mjs counts each fetch, and the boundary of what it records is written at the top of that file.
   Three kinds, in his words: internal newsletters, external newsletters, and emails he sends himself. */
var EMAIL_TYPES = ["internal", "external", "personal"];
var EMAIL_SEND_RE = /^s-[0-9a-f]{12}$/;
/* A code is at least 16 random bytes written URL-safe: 22 characters from Connect, 64 from the newsletter script (two
   of Apps Script's random ids). Nothing else fits the address. */
var EMAIL_CODE_RE = /^[A-Za-z0-9_-]{22,64}$/;
function mailOpenAddress(type, sendId, code) {
  return MAIL_SITE + "/o/" + type + "/" + sendId + "/" + code + ".gif";
}
function mailOpenPicture(type, sendId, code) {
  return '<img src="' + mailEsc(mailOpenAddress(type, sendId, code)) + '" width="1" height="1" alt="" ' +
    'style="display:block;width:1px;height:1px;border:0;margin:0;padding:0;">';
}
/* An email with its picture added at the very end, after everything a reader sees. */
function mailWithPicture(html, picture) {
  return String(html == null ? "" : html) + picture;
}
/* THE EMAIL ID — his request of 24 October 2026, "email IDs similar to Badger SPILL". Every email Connect sends says,
   under its card, the ID of the one row in the outbox it came from, so an email somebody forwards or quotes can be
   found again in Admin › Email › Email Log. It is that row's own id written for a person to read — CM-, then twelve
   letters and numbers — and it is never in a link or a picture, so nothing ever fetches it. Added by the sender's
   claim, as the picture is: the stored row keeps the email as it was approved. */
var MAIL_ID_RE = /^m-[0-9a-f]{12}$/;
var MAIL_ID_PREFIX = "CM-";
function mailIdOf(id) {
  return MAIL_ID_RE.test(String(id || "")) ? MAIL_ID_PREFIX + String(id).slice(2).toUpperCase() : "";
}
/* What somebody typed or pasted, read back to a row id: CM-3F9A…, cm3f9a…, "Email ID: CM-3F9A…" or the row id
   itself. Anything else is "". */
function mailIdParse(v) {
  var s = String(v == null ? "" : v).toLowerCase().replace(/[\s\-‐-―]+/g, "").replace(/^emailid:?/, "");
  var m = /^(?:cm|m)?([0-9a-f]{12})$/.exec(s);
  return m ? "m-" + m[1] : "";
}
/* The email with its ID: a line on the page colour under the card, and the last line of the words-only copy. */
function mailWithId(html, body, id) {
  var code = mailIdOf(id), F = MAIL_FIXED, C = MAIL_COLOR;
  html = String(html == null ? "" : html); body = String(body == null ? "" : body);
  if (!code) return { html: html, body: body };
  var line = '<p style="margin:12px 0 0 0;font-family:' + MAIL_FONT + ';font-size:12px;line-height:18px;color:' + C.ink +
    ';text-align:center;">' + mailEsc(F.idLabel + ": " + code) + "</p>";
  var suffix = "</body></html>", wrapped = html.slice(-suffix.length) === suffix;
  if (wrapped) html = html.slice(0, -suffix.length);
  var end = "</table></td></tr></table>", at = html.lastIndexOf(end);
  html = at !== -1 && at + end.length === html.length ? html.slice(0, at) + "</table>" + line + "</td></tr></table>" : html + line;
  return { html: html + (wrapped ? suffix : ""), body: body + (body ? "\n\n" : "") + F.idLabel + ": " + code };
}
/* MAILTPL:END */

export {
  MAIL_SITE, MAIL_HOST, MAIL_KINDS, MAIL_STATES, MAIL_OPEN, MAIL_ROLES, MAIL_PICTURES, MAIL_FIXED, MAIL_FIELDS, MAIL_CONTENT,
  MAIL_DEFAULTS, MAIL_LEASE_MIN, MAIL_CLAIM_MAX, MAIL_BURST_MAX, MAIL_BURST_WINDOW_MIN, MAIL_RETAIN_DAYS, MAIL_TEST_RETAIN_DAYS, MAIL_TEST_DAY_MAX, MAIL_PAGE, MAIL_ACTIVITY_PAGE,
  MAIL_MORNING_HOUR, MAIL_TZ, EMAIL_TYPES, EMAIL_SEND_RE, EMAIL_CODE_RE,
  mailIsAddress, mailFirstName, mailCleanValue, mailCleanSettings, mailMergeSettings, mailSettingsLog, mailEffective,
  mailPaused, mailEsc, mailLinkify, mailItem, mailParas, mailPic, mailBannerKey, mailRule, mailDocument, mailShell, mailShellBand, mailRender, mailChicago, mailSendAfter,
  mailOpenAddress, mailOpenPicture, mailWithPicture, MAIL_ID_RE, MAIL_ID_PREFIX, mailIdOf, mailIdParse, mailWithId,
  MAIL_COLOR, MAIL_FONT, MAIL_HEAD_FONT, mailOneLine, mailText,
};

/* MULTI-ORGANISATION (Phase 3) — the site address inside the shared block above is the
   home instance's, written there because the block is duplicated character-for-character
   in the client (repo/assets/js/app.js) and the two copies must not differ. The SERVER's
   copy is rebound here, after the block, from this instance's own configuration: on the
   home instance the derived values are the literals exactly, and on any other instance
   its mail and its links name its own domain. The client's copy keeps the coded defaults —
   it learns the instance's facts at run time, and wiring the member domain into its mail
   preview is a later phase's work, recorded in docs/DECISIONS.md. */
import { INSTANCE } from "./instance.generated.mjs";
MAIL_SITE = "https://" + INSTANCE.web.memberDomain;
MAIL_HOST = INSTANCE.web.memberDomain;
