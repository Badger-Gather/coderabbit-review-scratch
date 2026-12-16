/* The edit log — writing rows into it, and reading them back out.
 *
 * The router calls record() once, after any action that actually modified the database. No
 * handler calls it, and no handler can forget to: see the note on trackWrites() in db.mjs.
 *
 * Two things this file is careful about.
 *
 * SECRETS AND BULK. The request body is the only description of a change that is available
 * generically, and bodies carry passwords, the bootstrap key, whole roster CSVs and base64
 * images. None of that is stored. Redaction is a DENY-BY-SHAPE, not an allow-list of known
 * bad names: anything whose key matches the secret pattern, and anything longer than a
 * sentence, is replaced by a description of itself. A new field with a new name is redacted
 * on the day it is invented, which an allow-list would not do.
 *
 * A NOTE ON THE DATE FILTERS. They are written NULLIF(x,'')::timestamptz rather than the
 * obvious `x = '' OR ts >= x::timestamptz`. Postgres casts the parameter before it decides
 * whether the OR short-circuits, so an empty string reaches the date parser and the whole
 * read fails with "invalid input syntax" — for every caller, not just the ones filtering
 * by date. Found by the suite; it presented as the pane failing to load at all.
 *
 * READABILITY. A log nobody can read is a log nobody checks. Every row carries a plain-words
 * label and a one-line summary, and both are built here from the action name rather than in
 * 33 handlers.
 */

import { sql, writesSeen, writeTables } from "./db.mjs";
import { csvCell } from "./csv.mjs";
import { fmtSrv } from "./srvtext.mjs";

/* Names that never reach the log, matched on the KEY, case-insensitively, anywhere in it.
   `pass` catches password/newPassword/currentPassword/passcode; `secret` catches the build
   key; `hash`, `salt` and `token` catch anything credential-shaped that a future action
   invents. */
const SECRET_KEY = /(pass|secret|token|hash|salt|credential|cookie)/i;

/* Values too big to be a description of themselves. A roster CSV, a base64 photo, a whole
   resource table. Stored as their shape instead. */
const BIG = 400;

/* A key that names a WHOLE UPLOADED FILE — the roster, the training plan, an events or resources
   workbook — is stored as its shape whatever its size. BIG catches a real one; this catches a
   small one, and the small one is the dangerous one. A two-row roster with a Starting password
   column is under 400 characters, and the credential branch in record() cannot see it when the
   row carrying the password was deselected, refused or rejected: nothing was written to
   `credentials`, so the branch stays quiet and the file was stored verbatim, password cell and
   all. Reproduced 7 September 2026 against the router on an in-memory database. Matched on the
   key like SECRET_KEY, so a `planCsv` invented next year is covered the day it is invented.
   Same rule, same pattern, in editRedact() in repo/assets/js/app.js. */
const FILE_KEY = /(csv|xlsx)/i;

/* An array longer than this is stored as its shape. 40 is the general answer and stays the
   general answer: a roster, a resource table, a page of progress is bulk, not a description. */
const ITEMS = 40;

/* EDIT-1b, 16 September 2026 — EXCEPT FOR THE ROWS OF AN EDITABLE LIST, WHICH ARE THE
 * BEFORE-IMAGE THIS TABLE EXISTS TO HOLD.
 *
 * WHAT WAS WRONG. The links registry is 75 rows, so `adminSaveLinks` logged its whole list as
 * `"[75 items — not stored]"` — measured by running the real redact() over the real shipped
 * lists (_run/audit-20260916/wsedit/prove_logredact.mjs), where contacts (14) and workshops (4)
 * came through in full and links did not. Under EDIT-1 a save is merged rather than replaced,
 * so a row that DOES go wrong is recoverable from the log — but only for the two short lists.
 *
 * SO THE CEILING IS RAISED FOR THE KEYS THAT CARRY LIST ROWS AND FOR NOTHING ELSE. `entries`,
 * `contacts` and `remove` are the three save bodies; `added` and `order` are the override map's
 * own arrays, which travel in `_log.prev` and in the `base` a client now sends. 200 is above
 * every one of them — 75 links shipped, 60 the contacts ceiling, 4 workshops — and far below
 * anything that is a payload rather than a list.
 *
 * `items` IS NOT ON THAT LIST AND IS SCOPED INSTEAD, which is why this function knows its
 * value's PARENT key at all. `workshops.items` is four records; `saveProgress`'s own top-level
 * `items` is up to 500 rows of one member's training, which is exactly the bulk the cap is for
 * and is nobody's before-image. Raising `items` generally would have put a page of somebody's
 * progress into the admin log on every module they finish. */
const ROWS_MAX = 200;
const ROWS_KEY = new Set(["entries", "contacts", "added", "order", "remove"]);
const ROWS_UNDER = { workshops: "items", registry: "entries" };
const itemsCap = (key, parent) =>
  (ROWS_KEY.has(String(key)) || ROWS_UNDER[String(parent)] === String(key)) ? ROWS_MAX : ITEMS;

export function redact(value, key = "", parent = "") {
  if (value === null || value === undefined) return value;
  if (SECRET_KEY.test(String(key))) return "[not stored]";
  if (typeof value === "string") {
    if (value.length <= BIG && !FILE_KEY.test(String(key))) return value;
    /* S4-BUNDLE / CONNECT-ADMIN F20, 13 November 2026 — A WORDING KEEPS ITS WORDS.
       The strings under the overrides `text` map are the site's wording, and this log's
       before-image is the only copy of what a paragraph used to say: stored as a length,
       a rewritten paragraph was unrecoverable (the consequence key-aliases.js's header
       has carried since September). A wording is kept whole up to the 20,000 the save
       itself allows — the ceiling adminSaveOverrides slices at — so the log can hold
       anything the editor can write. Bulk under any other parent keeps the shape rule
       below, and the file rule still runs first: this exception is for the `text` map
       and nothing else. Twin: editRedact() in repo/assets/js/app.js. */
    if (parent === "text" && value.length <= 20000 && !FILE_KEY.test(String(key))) return value;
    const lines = value.split("\n").length;
    return `[${value.length} characters${lines > 1 ? `, ${lines} lines` : ""} — not stored]`;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    if (value.length > itemsCap(key, parent)) return `[${value.length} items — not stored]`;
    return value.map((v) => redact(v));
  }
  const out = {};
  for (const k of Object.keys(value)) out[k] = redact(value[k], k, key);
  return out;
}

/* ---------- plain words ----------
   The label is what the row is called in the pane. Derived from the action name so a new
   action is readable the day it ships, then overridden where the derivation reads badly. */
export const LABEL = {
  /* RECORDS-REQUEST, 5 December 2026: a member's own records request and the notice a
     coordinator sends about it, named the way the screens name them. */
  recordsFile: "Records request filed",
  adminRecordsNotice: "Records request notice sent",
  adminRecordsClose: "Records request closed",
  adminSaveLinks: "Links",
  adminSetLinkHidden: "Links",
  adminSaveContacts: "Who to reach out to",
  adminSaveWorkshops: "Workshops",
  adminSaveQuiz: "Quick checks",
  adminSaveResources: "Resources",
  adminSaveResource: "Resource edited",
  adminImportResources: "Resources imported",
  adminRollbackResources: "Resources restored from an earlier version",
  adminPostAnnouncement: "Announcement posted",
  adminDeleteAnnouncement: "Announcement removed",
  adminEditAnnouncement: "Announcement edited",
  adminEditNewsletter: "Newsletter highlights edited",
  adminHideNewsletter: "Newsletter hidden or shown",
  adminSetNewsletterImport: "Newsletter import paused or resumed",
  adminSaveOverrides: "Page wording",
  adminGuideRestore: "Style guide version restored",
  /* L3-A. The derived label would read "Save notice", which is true and says nothing about the
     one thing a reader of this log cares about: whether that save asked the whole organisation
     to agree again. The row's payload carries `material`, so the answer is one column away —
     the label's job is to make somebody look. */
  adminSaveNotice: "The privacy notice and terms",
  /* The deliberate mint (28 November 2026) — same label: the edit log names WHAT
     changed hands, and the payload carries `minted` for the how. */
  adminPublishNoticeVersion: "The privacy notice and terms",
  adminSaveArea: "A directorate page",
  /* PH-2. The derived label would read "Set module visibility", which is the code's word for it
     and not the screen's. The pane is called Training Pages and so is the row. Which page moved,
     and which way, is in the row's target and its prev/next. */
  adminSetModuleVisibility: "Training pages",
  adminSetActive: "Someone paused or restored",
  adminSetExitStatus: "Someone marked graduated or fired, or restored",
  adminSetTest: "A test account marked or unmarked",
  adminSetPublicOff: "Taken off the public website, or put back",
  adminSetSpillAdmin: "SPILL Admin given or removed",
  adminResetPassword: "Password reset",
  adminPasskeyClear: "Passkeys cleared",
  adminImportPeople: "Roster import",
  adminSavePerson: "One person's details",
  adminSetTier: "Permissions",
  adminAddAlias: "A second sign-in address",
  adminRemoveAlias: "A sign-in address removed",
  adminMergePeople: "Two accounts merged",
  adminSaveTrainingPlan: "Training plan",
  adminAssignTraining: "Training assigned",
  adminMarkTraining: "Training marked",
  adminSetTrainingExemption: "Training exemption set or removed",
  adminAddRequirement: "Training added",
  /* R6 · ONE ACTION, TWO OUTCOMES, AND THE LABEL HAS TO BE TRUE OF BOTH. adminDeleteRequirement
     deletes a director's own requirement outright, and only HIDES a built-in for the year — a
     decision somebody is meant to be able to reverse, and one that comes back next July. The
     label is chosen by action name and nothing else (labelFor(), below), so "Training removed"
     wrote every hide into the permanent change log as a removal. Same shape as adminSetActive's
     "Someone paused or restored", which is this map's own precedent for one action with two
     outcomes. `removed` and `hidden` are both on the reply, so the row's payload still says
     which one happened; the label's job is to stop the log ASSERTING the wrong one. */
  adminDeleteRequirement: "Training removed or hidden",
  adminSaveEvent: "An event",
  adminSetEventFull: "An event marked full",
  adminSetEventHighlight: "An event set to stand out",
  adminConcernUsage: "The Concerns tracker, opened",
  adminCallerLog: "The Caller Log, opened",
  /* The credit log read, named the way the client half already names it - the two
     halves are compared word for word, and this table was the one missing it. */
  adminCreditLog: "The Credit Log, opened",
  adminSetConcernOwner: "The Concerns tracker owner",
  adminWithdrawEvent: "An event taken down",
  adminDuplicateEvent: "An event copied",
  adminSaveEventTaxonomies: "Event types and roles",
  adminMarkYearSetup: "Start-of-year step",
  adminMarkYearReview: "Start-of-year access review",
  adminRecordYearApply: "Start-of-year apply",
  /* AUD-001, 3 September 2026 — THE EXPORTS. The derived label would read "Roster export",
     "Edits csv", "Signins ips": true, and none of them says the thing a reader of this log has
     to notice, which is that a copy left the building. The row's payload carries how many rows
     and which filter; the label's job is to make somebody look.
     SIX WHEN THIS WAS WRITTEN, SEVEN SINCE. adminSiteBackup declares the same export flag and
     had no entry here, so the biggest copy this site produces — every person's roster row and
     every consent record, in one file — was the one that logged as a derived "Site backup"
     while the other six said a copy had been taken. (It said "and every sign-in" until
     16 September 2026, REQ-10; readBackup() has read no sign-in row since F1-5 took `signins`
     out of the file on 4 September.) Added 4 September 2026. ops/p5_editlog.mjs now reads
     the flag out of the router itself and fails on the next export that arrives without a row
     here, rather than waiting for somebody to notice a label. */
  adminRosterExport: "The roster, downloaded",
  adminEditsCsv: "The change log, downloaded",
  adminEventsCsv: "The events file, downloaded",
  adminNoticeCsv: "Who has agreed, downloaded",
  adminTrainingCsv: "Training records, downloaded",
  adminSigninsIps: "Sign-in addresses revealed",
  adminSiteBackup: "The whole of Connect, downloaded",

  /* AND THE EIGHTH, 4 September 2026. `adminPreviousBackup` (netlify/actions/content.mjs) hands
     over the copy taken before the last restore — the whole site again, in the same shape
     adminSiteBackup produces — so it declares `_log: { export: true }` like the seven above and
     is owed the same kind of row. It is a READ, and this file's rule is that reads leave no
     trace; that rule is about OPENING A PANE, and ops/p5_editlog.mjs states the distinction in
     its own words beside the READS list ("`adminRoster` is the roster PANE and still leaves
     nothing; `adminRosterExport` hands the file over and now leaves a row"). This is the second
     kind. The derived label would read "Previous backup", which says nothing about a copy of
     every person's roster row leaving the building; the row's payload carries the counts.
     The suite reads the export flag out of the router's own files and fails on any flagged
     action with no entry here, which is how this one was found rather than shipped. */
  adminPreviousBackup: "The copy from before the last restore, downloaded",
  postShoutout: "A shoutout",
  deleteShoutout: "A shoutout removed",
  setPhoto: "A profile photo",
  removePhoto: "A profile photo removed",
  changePassword: "Own password changed",
  /* THE SERVER'S HALF OF `saveMyBio`, 15 September 2026. The action, its Mock and the client's
     own EDIT_LABELS all landed on 15 September; this table did not, so the edit log printed the
     raw action name for every biography anybody wrote about themselves — the exact failure
     LOG-006 was raised for, one week later. gates/p5_editlog.mjs counted 70 labels here and 69
     there and named the gap. Same words as the client's, which is what "word for word" means. */
  saveMyBio: "Your own biography",
  saveMyLinks: "Your own profile links",
  saveMyFields: "Your own details",
  saveMyPublicProfile: "Their line on the public team page",
  adminSavePublicTeamDisplay: "Public team presentation",
  adminSaveAlumniHistory: "Alumni history on the public website",
  adminSaveFormWording: "Wording of a form on the public website",
  adminPublishLegalDocument: "Legal document on the public website",
  savePref: "Own preference",
  savePrefObject: "Own preference",
  "me.focusOutline.set": "Own focus outline",
  adminSaveHomeEvents: "Coming Up settings",
  adminSaveHomeAnns: "Announcements & Newsletters settings on Home",
  complete: "Own progress",
  uncomplete: "Own progress",
  completeRequirement: "Own training marked",

  /* SEVENTEEN ACTIONS THAT WERE READING AS CODE. LOG-006, 7 September 2026.
     Nicholas: "have the log messages also be more user friendly, and more system like."
     Every one of these writes AND reaches record(), so every one of them produced rows, and
     with no entry here labelFor() fell through to derivedLabel() — a de-camelling of the name
     and nothing more. The live log carried "Accept notice", "Save weekly meeting", "Hide
     event", "Snapshot site", "Rollback events", "Tidy roster" and "Add event type": true,
     terse, and written in the code's vocabulary rather than the screen's, which is the exact
     register this map exists to replace.
     THE TWO-OUTCOME RULE APPLIES TO THREE OF THEM. adminHideEvent takes `hidden` and sets it
     either way, so the label says "hidden or shown" rather than asserting one — the same
     reading adminSetActive and adminDeleteRequirement already have. And the three restore
     actions are three different moments of one job, not three names for it: Begin and Part are
     a file arriving, Backup is the site being put back from it, so a log that showed one word
     for all three would hide whether anything was actually replaced.
     EIGHTEEN UNTIL A REVIEW COUNTED THEM. `bootstrap` was the eighteenth and it is gone: it
     writes, but it is a PUBLIC route, so the router never reads a session for it and record()
     returns 0 before it reaches this map. A label for a row that cannot exist is not harmless
     — it is a claim, in a file whose whole job is to be the place somebody checks what the log
     will say. The test for an entry here is not "does this action write", it is "does a row
     for it ever get written". */
  acceptNotice: "Agreed to the privacy notice",
  saveProgress: "Own progress",
  adminSaveWeeklyMeeting: "A weekly meeting",
  adminHideEvent: "An event hidden or shown",
  adminEndCancelEvent: "An event ended or cancelled",
  adminAddEventType: "An event type added",
  adminAddEventRole: "An event role added",
  adminSaveEventRooms: "Event rooms saved",
  adminSaveEventSettings: "Event settings changed",
  adminImportEvents: "Events imported",
  adminPasteEvents: "Events added from pasted rows",
  adminSnapshotSite: "A version saved by hand",
  adminRollbackEvents: "Events restored from an earlier version",
  adminRollbackSite: "The whole site restored from an earlier version",
  adminRestoreBegin: "A file of the whole site, starting to upload",
  adminRestorePart: "A file of the whole site, still uploading",
  adminRestoreBackup: "The site put back from an uploaded file",
  adminSaveSpillDesk: "The Spill desk links",
  adminSetGrants: "Named permissions",
  adminSetPersonArea: "Someone's directorate",
  adminTidyRoster: "The roster tidied",

  /* STAFF GOALS, 2 October 2026. Four writes arrive with this feature and every one of them
     reaches record(), so every one of them needs a line here — the lesson LOG-006 cost, applied
     on the day rather than a week later. derivedLabel() would have printed "Add goals",
     "Edit goal", "Set goals settings" and "Save goal update": true, terse, and in the code's
     vocabulary rather than the screen's.
     THE SETTINGS ROW IS THE ONE THAT MATTERS MOST and it says what it decides rather than what
     it is called, because the one thing a reader of this log has to notice is the moment every
     member on the site could suddenly see their goals. Which way it moved is in the row's
     prev/next, as it is for Training Pages.
     `saveGoalUpdate` IS NOT AN ADMIN ACTION and still belongs here, beside `saveMyBio` and
     `completeRequirement`: it is tier `user`, the owner writes their own and a director may
     write anybody's, so the label has to be true of both and names neither. */
  adminAddGoals: "Goals added",
  adminEditGoal: "A goal edited",
  adminRemoveGoal: "A goal removed",
  adminSetGoalsSettings: "Whether members see goals",
  saveGoalUpdate: "An update on a goal",
  /* An export, so the label says a copy left: the row carries the counts (`_log.next`), never the file. */
  adminGoalsExport: "Goals, downloaded",

  /* WHO'S THAT BADGER? AND THE SHARED REWARDS, 3 October 2026. Answers write NO row here since
     23:20 that day: each is saved the moment it is checked, as maintenance, and the game's own
     tables are the record of play (netlify/actions/peoplequiz.mjs says why). The label stays for
     the rows written before then. An event's details or sign-up link opened writes no row here
     either: the reward ledger is that record (netlify/actions/rewards.mjs, rewardEvent). */
  peopleQuizSubmit: "Who's That Badger? answers",
  peopleQuizBuy: "A Who's That Badger? shop item",
  peopleQuizUse: "A Who's That Badger? power-up used",
  peopleQuizTrail: "A Treasure Trail chest opened",
  adminSetRewardSettings: "Reward amounts and limits",
  adminSetRewardFeatures: "Quiz and reward features switched",
  adminSetQuizShop: "Shop prices, coin rates and titles",
  adminAwardPoints: "Points awarded by hand",
  adminSaveBadges: "Badge definitions saved",
  adminAwardBadge: "A badge awarded",
  buyBadge: "A collectible badge bought",
  joinChallenge: "A challenge joined",
  adminSaveChallenge: "A challenge saved",
  adminResolveChallenge: "A challenge finalized",
  adminRewardAdjust: "A reward correction",
  adminRewardsBackfill: "Training rewards for earlier completions",
  adminRewardsBackpay: "Rewards paid back",
  adminCompassSave: "Badger Compass settings",
  adminCompassReview: "A Badger Compass approval",
  adminCompassReviewBulk: "Badger Compass approvals, together",
  adminOrgSave: "The org chart's structure",
  adminSetEditLogDefaults: "Change History defaults",
  adminSetReport: "An issue report's status",
  adminSetSuggestion: "A resource suggestion's status",
  adminSetWallNote: "A Wall of Support note's status",
  /* WELCOME-EMAIL, 8 October 2026 — the intranet's email (netlify/actions/mail.mjs). A send records how many, never
     whom: the addresses are on the Email pane, not in this log. */
  adminMailSettings: "Email settings",
  adminSaveReportAlerts: "Report alert settings",
  adminRetryReportAlert: "A report alert tried again",
  adminMailRequeue: "A failed email queued to send again",
  adminMailQueue: "An announcement email prepared",
  adminMailSend: "Emails approved to send",
  adminMailSendNow: "Queued email sent now",
  adminMailSet: "Emails removed, restored or held",
  adminMailTest: "A test email to themselves",
  /* EMAIL-OPENS, 16 October 2026 — the open counts and who may send (netlify/actions/opens.mjs). A picture copied is
     recorded by its send, never its code: the body carries only the send's id. */
  adminEmailOwners: "Who Can Send",
  adminEmailSendNew: "A send added to Email Opens",
  adminEmailPicture: "A picture copied for one email",
  adminEmailSendSave: "A send's details in Email Opens",
  adminEmailSendRemove: "A send removed from Email Opens",
  /* SPILL-INTRANET, 9 October 2026 — which resources Badger SPILL may recommend (netlify/actions/spill.mjs). The derived
     label would read "Save spill publication", the code's word for it. */
  adminSaveSpillPublication: "Badger SPILL resource list",
  /* PUBLIC-EVENTS-EXPORT, 20 October 2026 — what the public website may show (netlify/actions/public.mjs). */
  adminSavePublicPublication: "Public website list",
  /* PUBLIC-SITE-FORMS and PUBLIC-SITE-PERMISSIONS, 20 October 2026 (netlify/actions/publicsite.mjs). */
  adminSetPublicSubmission: "A website form answer's status",
  adminSaveHiringCycle: "An application cycle",
  adminActivateHiringCycle: "Application cycle filing",
  adminAssignHiringCycle: "An application cycle assignment",
  adminSetPublicSitePermissions: "Who may do what on the website",
  /* GOOGLE-SIGNIN, 30 October 2026 — Admin › Sign-In Settings (netlify/actions/signin.mjs). */
  adminSetGoogleSignin: "Google sign-in switched on or off",
  adminSetSigninQuotes: "The sign-in quotes",
  /* APPLICATION-FORMS-24OCT, 24 October 2026. Opening an applicant's PDF hands over a copy of a file, so it is logged
     the way an export is (his answer of 24 October 2026); putting a letter with an application, or taking it off, is a
     write. */
  adminPublicFile: "A file opened from a website form answer",
  adminLinkPublicLetter: "A letter put with an application, or taken off",
  /* CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND, 11 October 2026 — written by recordServiceWrite(), below, never by the
     router: Badger SPILL's server has no session. */
  spillSuspendAccount: "Paused or restored at Badger SPILL's request",
  /* SPILL-PHOTO-UPLOAD-TO-CONNECT, 21 October 2026 — recordServiceWrite() as well: a photo a member uploaded on SPILL. */
  spillSetProfilePhoto: "A profile photo from Badger SPILL",
  /* SPILL-LEADERSHIP-APPOINTMENTS, 21 November 2026 — recordServiceWrite() as well: an appointment Badger SPILL
     recorded for one of its own people, and what it changed about their record here. */
  spillAppointmentUpdate: "An appointment recorded from Badger SPILL",
  /* VOLUNTEER-SIGNUPS, 19 October 2026 — an event's own volunteer sign-up (netlify/actions/volunteer.mjs). A member's
     sign-up is an act of theirs, recorded like joining a challenge; a director's message records its count, never the
     addresses. */
  volSignUp: "A volunteer sign-up",
  volCancel: "A volunteer sign-up cancelled by its volunteer",
  adminVolSave: "An event's volunteer schedule",
  adminVolRemove: "Volunteers taken off a shift",
  adminVolState: "Volunteer sign-up opened, closed or cancelled",
  adminVolCsv: "An event's volunteer list downloaded",
  adminVolMessage: "A message to an event's volunteers",
  adminVolMailSet: "Volunteer emails paused, cancelled or retried",
  adminVolPresetSave: "A volunteer sign-up preset",
  adminVolCredit: "A volunteer record added, fixed or voided",
  adminVolSettings: "Volunteer email settings",
  adminVolWords: "Volunteer email words",
  adminVolWordsTest: "A test volunteer email to themselves",
  adminSaveChoice: "A dropdown option added, renamed, hidden or moved",
  adminInviteCreate: "An account invitation sent",
  adminInviteAct: "An account invitation resent, re-linked, cancelled, approved or released",
  adminInviteSettings: "Who lets an invitation email go",
  adminInviteWords: "Invitation email words",
  adminInviteWordsTest: "A test invitation email to themselves",
  adminExitSurveySend: "An exit survey sent",
  adminExitWords: "Exit survey words",
  adminExitWordsTest: "A test exit survey email to themselves",
  inviteFinish: "An invitation finished and the account made",
  policySave: "Policy index entry saved",
  policyReviewed: "Policy marked reviewed",
  policyBulkApply: "Policy index spreadsheet applied",
  policyExport: "Policy index downloaded as a spreadsheet",
  policySyncSettings: "Policy sync settings",
  policySyncFromDoc: "Policy text arrived from the Google Doc",
};

/* "adminSaveEventTaxonomies" -> "Save event taxonomies". Only used when LABEL has no entry,
   which is the case for every action written after this file. */
function derivedLabel(action) {
  const words = String(action).replace(/^admin/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase() : String(action);
}

export function labelFor(action) {
  return LABEL[action] || derivedLabel(action);
}

/* The body's own identifying fields, in the order they are likely to mean something. Named
   once because two things read this list: `target`, below, and the credential redactor, which
   uses it to decide which strings are a name for something rather than possibly a password. */
const ID_KEYS = ["area", "username", "id", "eventId", "key", "step", "moduleId"];

/* What was written, in as few words as possible. */
function targetOf(body = {}) {
  for (const k of ID_KEYS) {
    const v = body[k];
    if (typeof v === "string" && v && v.length <= 80) return v;
  }
  return "";
}

/* ---------- what the row says happened, when the handler does not say ----------
 *
 * Nicholas, 7 September 2026: "I also want the change description to be more descriptive …
 * have the log messages also be more user friendly, and more system like."
 *
 * Most handlers set no `_log.summary`, so most rows carried an empty middle: a label, a target
 * and then a block of JSON. The label says WHAT KIND of thing changed and the target says
 * WHICH ONE; the gap was what about it.
 *
 * FIELD NAMES ONLY, NEVER VALUES. This runs on the request body, which is the thing the rest
 * of this file is careful never to store more of than it must, so it reads the keys and
 * nothing else: no value reaches this string, and a key matching the secret pattern is not
 * named either. That also makes it safe under the credential rule below, which withholds
 * values and leaves the shape.
 * The words are the field's own, de-camelled — `roleLevel` reads "role level" — because a
 * hand-kept dictionary of pretty names is a second list to maintain and would be one entry out
 * of date the first time a field is added. */
const SUMMARY_FIELDS = 3;

/* A field's own name, de-camelled: `roleLevel` reads "role level", `must_change` reads "must
   change". A hand-kept dictionary of pretty names would be a second list to maintain and one
   entry out of date the first time a field is added, so the derivation is the rule and the map
   below is the exception list — the handful of field names that are abbreviations or internal
   words rather than English, where the derivation produces something a director cannot read.
   Add to it only when the de-camelled name is genuinely not a word. */
const FIELD_WORDS = {
  csv: "spreadsheet",
  psg: "peer support groups",
  tabs: "sections",
  v: "version",
  ord: "order",
  ips: "network addresses",
  q: "search",
  cfg: "settings",
};
function fieldWords(key) {
  const k = String(key);
  if (FIELD_WORDS[k]) return FIELD_WORDS[k];
  return k.replace(/[_-]+/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().trim();
}
export function describe(body = {}, opts = {}) {
  /* A PASSWORD ACTION GETS NO DESCRIPTION. Its fields are called `current` and `next`, so the
     sentence would read "Changed current and next" — which names nothing a reader wants and
     draws the eye to exactly the two values this file has just refused to store. The label
     ("Own password changed", "Password reset") and the target already say everything true
     about that row. */
  if (opts.touchedSecret) return "";
  const b = body && typeof body === "object" ? body : {};
  const keys = Object.keys(b).filter((k) => k !== "action" && !SECRET_KEY.test(k) && b[k] !== undefined);
  if (!keys.length) return "";
  /* A body carrying nothing but an identifier is a request to act ON something rather than to
     change values in it — "take this event down" — and "Changed id" would be noise on a row
     whose label already says what happened and whose target says to what. */
  const named = keys.filter((k) => !ID_KEYS.includes(k));
  if (!named.length) return "";
  const shown = named.slice(0, SUMMARY_FIELDS).map(fieldWords);
  const rest = named.length - shown.length;
  const list = rest > 0
    ? `${shown.join(", ")} and ${rest} more`
    : shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
  return `Changed ${list}`;
}

/* ---------- WHAT REALLY CHANGED (AM7-19, amendment 7, 5 Oct 2026) ----------
   "An edit lists only the fields whose SAVED before and after values differ, not every field the form sent." When a
   handler records the record as it stood (`_log.prev`), the row's summary is written from the fields whose value differs
   between that and what was recorded after — the same comparison Change History draws its lines from (elogPlain in
   repo/assets/js/app.js): both sides flattened to paths, a wrapper unwrapped, an empty value equal to a missing one, and
   the bookkeeping stamps (DIFF_SKIP) never counted. A save that changed nothing says so. With no `prev` the summary names
   the fields sent, as before, and the screen says the previous value was not recorded — nothing is invented.
   Twin: editChangedPaths and editChangeSummary in the Mock; ops/p5_editlog.mjs holds the pair equal. */
const DIFF_SKIP = ["updatedAt", "updated_at", "editedAt", "editedBy", "hiddenAt", "hiddenBy", "at", "ts", "rev", "version", "requestKey", "_rk", "startUtc", "endUtc", "hasImage"];
const isPlainObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
function flatPaths(o, pre, out, depth) {
  if (isPlainObj(o) && depth < 4) {
    for (const k of Object.keys(o)) if (!DIFF_SKIP.includes(k)) flatPaths(o[k], pre ? pre + "." + k : k, out, depth + 1);
    if (!Object.keys(o).length && pre) out[pre] = o;
  } else if (pre) out[pre] = o;
  return out;
}
const blankVal = (x) => x === null || x === undefined || x === "";
const sameVal = (a, b) => (blankVal(a) && blankVal(b)) || JSON.stringify(a) === JSON.stringify(b);
/** The paths whose value differs from `prev` to `next`, over the paths `next` holds; null when either is not a record. */
export function changedPaths(prev, next) {
  if (!isPlainObj(prev) || !isPlainObj(next)) return null;
  let a = prev, b = next;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (kb.length === 1 && isPlainObj(b[kb[0]]) && !(kb[0] in a)) b = b[kb[0]];
  else if (ka.length === 1 && isPlainObj(a[ka[0]]) && !(ka[0] in b)) a = a[ka[0]];
  const fa = flatPaths(a, "", {}, 0), fb = flatPaths(b, "", {}, 0);
  return Object.keys(fb).filter((k) => !sameVal(fa[k], fb[k]));
}
/* keyed as the server's messages are (`srv:`), so the copy review lists them; the Mock's twins use the same keys */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
export const NO_CHANGE = fmt("srv:editlog:no-change", "Saved with nothing different from before.");
/** "Changed date", "Changed date, start time and location", "Changed a, b, c and 2 more", or NO_CHANGE. */
export function changeSummary(paths) {
  if (!paths.length) return NO_CHANGE;
  const words = [...new Set(paths.map((k) => fieldWords(String(k).split(".").pop())))];
  const shown = words.slice(0, SUMMARY_FIELDS), rest = words.length - shown.length;
  const list = rest > 0 ? `${shown.join(", ")} and ${rest} more`
    : shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
  return fmt("srv:editlog:changed", "Changed {list}", { list });
}

/* ---------- writing ---------- */

/**
 * Record one administrative change. Called by the router, never by a handler.
 * Returns the row id, or 0 when nothing was written (which is the normal case for reads).
 */
export async function record({ session, action, body = {}, result = {}, ip = "", name = "", tier = "", force = false }) {
  /* `force` is a REFUSAL WORTH RECORDING, and it is the only way past the rule below.
     S1, 11 August 2026: a handler that refuses something has written nothing, so the counter is
     zero and no row is produced — which is right for "you may not open this pane" and wrong for
     "you tried to mint a starting code for a super admin's account". The router passes this only
     when the handler itself asked, by returning `_log: { refused: true }`, so the privacy rule
     is untouched: a read cannot ask, because a read returns no such flag. */
  if (!force && !writesSeen()) return 0;       /* a read changed nothing — never a row */
  if (!session || !session.u) return 0;        /* sign-in and password-forget write, and are
                                                  the sign-in log's job, not this one */
  const detail = result && result._log && typeof result._log === "object" ? result._log : {};

  /* WITHHOLD THE PASSWORD, NOT THE WHOLE ROW. LOG-005, 7 September 2026.
     Nicholas: "if a new password is uploaded all of the other details should get wiped, it
     should just be the password that gets redacted."
     The redaction rule above matches field NAMES, and changePassword's fields are called
     `current` and `next` — two of the most ordinary words in the codebase. Adding them to the
     pattern would redact legitimate fields all over the site and still miss the next action
     that invents its own wording. So the decision is still made from what the action actually
     DID — did it write the credentials table — and that part is unchanged in kind: it covers
     changePassword, adminResetPassword and any password action written next year, on the day
     it ships, with no list to maintain. (The table list itself DID narrow in the same pass;
     the paragraph below it says why.)
     WHAT CHANGED IS THE BLAST RADIUS. It used to replace the entire body with one sentence, so
     a roster import that reset one person's password stored nothing about the import, and
     adminSetTier — which writes the sessions row so a permission change does not wait six
     hours — logged a permission change with no record of whose or to what. It is now applied
     PER VALUE, still by shape and still with no list of known-bad names: a string is a thing a
     password could be, so a string is withheld; a boolean, a number and the structure around
     them are not, so they survive. The exception is the fields the row's own `target` column is
     built from (ID_KEYS) — those name WHICH record was acted on, they are already stored in
     the column beside this one, and withholding them here would only make the row disagree
     with itself.
     WHAT THIS PARAGRAPH USED TO SAY, AND WHY IT WAS WRONG. It claimed that making the write
     counter see restoreWritePeople's CTE (LOG-001) "also made it register `people` and
     `sessions`, so a site restore now trips this branch". Both halves were false, and an
     external review of the commit that introduced them proved it by running the real template
     through db.mjs's own regexes. WRITE_TABLE has no `g` flag and noteStatement() runs one
     `exec` per statement, so that CTE registers `people` and nothing else — the trailing
     `DELETE FROM sessions` is never reached. And a restore writes no credentials at all
     (content.mjs states credentials are not part of a backup), so with the narrowing below it
     could not trip this branch even if it did register both.
     The sentence was written before the narrowing, in the same sitting, and never re-read
     against the code it now sat beside. It is kept here as a correction rather than deleted,
     because a comment that was confidently wrong about the mechanism next to it is worth one
     paragraph of warning to whoever edits this branch next: a claim about what a statement
     registers is checkable in a node one-liner, so check it.
     Found by ops/p5_editlog.mjs: the first version of this file stored `next` verbatim. */
  /* `credentials` ALONE, NOT `sessions` — narrowed 7 September 2026, in the same pass.
     Both tables were listed because changePassword ends the open sessions as well as setting
     the hash, so `sessions` was belt and braces. It is not free: `adminSetTier` updates the
     session row on purpose, so that a permission change does not wait six hours for the old
     session to expire, and `adminSetActive` deletes it — so under the wider test a promotion
     to super logged "Permissions", the person's address, and NOT WHAT THEY WERE PROMOTED TO.
     Every action that sets a password writes `credentials`: changePassword, adminResetPassword
     and bootstrap all do, and any password action written next year must, because that is
     where a password lives. Nothing is lost and two of the site's most consequential rows get
     their contents back. */
  const touchedSecret = writeTables().some((t) => t === "credentials");

  /* Deny by SHAPE, one level of meaning above redact(): that one asks "is this key named like a
     secret", this one asks "could this value BE the credential this action just set". */
  const withholdValues = (value, key = "") => {
    if (value === null || value === undefined) return value;
    if (SECRET_KEY.test(String(key))) return "[not stored]";
    if (typeof value === "string") return ID_KEYS.includes(key) ? redact(value, key) : "[not stored]";
    if (typeof value !== "object") return value;
    if (Array.isArray(value)) {
      /* ITEMS, not the raised list ceiling. This branch only runs when the action wrote the
         credentials table, and no list save ever does — a password change that also carried a
         list would be a body to describe rather than to keep. */
      if (value.length > ITEMS) return `[${value.length} items — not stored]`;
      return value.map((v) => withholdValues(v));
    }
    const out = {};
    for (const k of Object.keys(value)) out[k] = withholdValues(value[k], k);
    return out;
  };

  /* AN EXPORT NEVER STORES WHAT IT EXPORTED. AUD-001, 3 September 2026.
     The six export handlers declare `_log: { export: true, … }` and put a row count and any
     filter in `_log.next`. This line is what makes "never the payload" structural rather than a
     habit: for an export the fallback is NOT the request body, so a handler that opts in and
     forgets to say what to record produces `{ exported: true }` — a row that says a file was
     taken and nothing about what was in it. Without this, `adminNoticeCsv`'s body would put a
     document id in the log and `adminSigninsIps`'s would put a password field there for the
     secret-name rule to catch, which is a rule too many for a value that must never be near
     this table in the first place. */
  const isExport = !!detail.export;
  const payload = detail.next !== undefined ? detail.next
                : (isExport ? { exported: true } : stripAction(body));
  const nextValue = touchedSecret && detail.next === undefined
    ? withholdValues(stripAction(body))
    : redact(payload);

  const rows = await sql`
    INSERT INTO edits (actor, actor_name, tier, action, label, target, summary, prev, next, ip)
    VALUES (
      ${session.u},
      ${String(name || "").slice(0, 120)},
      ${String(tier || session.t || "").slice(0, 20)},
      ${String(action).slice(0, 60)},
      ${labelFor(action).slice(0, 80)},
      ${String(detail.target != null ? detail.target : targetOf(body)).slice(0, 80)},
      ${String(detail.summary || (isExport ? "" : changedSummaryOr(touchedSecret && detail.next === undefined ? undefined : (detail.prev === undefined ? undefined : redact(detail.prev)),
            nextValue, () => describe(stripAction(body), { touchedSecret })))).slice(0, 240)},
      ${detail.prev === undefined ? null : JSON.stringify(redact(detail.prev))}::jsonb,
      ${JSON.stringify(nextValue)}::jsonb,
      ${String(ip || "").slice(0, 60)}
    )
    RETURNING id`;
  return (rows[0] && Number(rows[0].id)) || 0;
}

/* A WRITE NO SESSION MADE. record() needs a session, and a server-to-server call has none, so the router logs nothing
   for one. Where such a call changes something a director must be able to trace — Badger SPILL switching an account off
   or on (spillSuspendAccount, netlify/actions/spill.mjs) — the action writes its own row here: the service as the actor,
   tier `system`, as migration 028's rows are. It is given what changed and nothing else, never a request body, so there
   is nothing in it to redact. */
export async function recordServiceWrite({ actor, name, action, target, summary, prev, next }) {
  const rows = await sql`
    INSERT INTO edits (actor, actor_name, tier, action, label, target, summary, prev, next)
    VALUES (${String(actor).slice(0, 80)}, ${String(name || "").slice(0, 120)}, 'system', ${String(action).slice(0, 60)},
            ${labelFor(action).slice(0, 80)}, ${String(target || "").slice(0, 80)}, ${String(summary || "").slice(0, 240)},
            ${prev === undefined ? null : JSON.stringify(prev)}::jsonb, ${next === undefined ? null : JSON.stringify(next)}::jsonb)
    RETURNING id`;
  return (rows[0] && Number(rows[0].id)) || 0;
}

/* the summary from what really changed when the record as it stood was recorded; otherwise the fields sent (AM7-19) */
function changedSummaryOr(prev, next, otherwise) {
  const paths = prev === undefined || prev === null ? null : changedPaths(prev, next);
  return paths ? changeSummary(paths) : otherwise();
}

function stripAction(body) {
  const out = { ...body };
  delete out.action;
  return out;
}

/* ---------- reading ---------- */

export const PAGE = 50;

/**
 * Newest first, filtered. `who` and `action` are exact; `since`/`until` are ISO dates;
 * `q` is a substring over the readable columns only — never over prev/next, because that
 * would search the values a person is entitled to have summarised rather than indexed.
 * `actions` is several exact action names, comma-separated (PLAT-C4, 25 October 2026): Recognition's own history asked
 * for its eleven actions one call at a time. Twin: the Mock's adminEdits.
 */
export async function list({ who = "", action = "", actions = "", q = "", since = "", until = "", limit = PAGE, offset = 0 } = {}) {
  const lim = Math.max(1, Math.min(500, Number(limit) || PAGE));
  const acts = String(actions || "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 40).join(",");
  const off = Math.max(0, Number(offset) || 0);
  const like = q ? `%${String(q).toLowerCase()}%` : "";
  const rows = await sql`
    SELECT id, ts, actor, actor_name, tier, action, label, target, summary, prev, next
      FROM edits
     WHERE (${who} = '' OR actor = ${who})
       AND (${action} = '' OR action = ${action})
       AND (${acts} = '' OR action = ANY(string_to_array(${acts}, ',')))
       AND (NULLIF(${since}, '')::timestamptz IS NULL OR ts >= NULLIF(${since}, '')::timestamptz)
       AND (NULLIF(${until}, '')::timestamptz IS NULL OR ts <= NULLIF(${until}, '')::timestamptz)
       AND (${like} = '' OR LOWER(actor_name || ' ' || actor || ' ' || label || ' ' || target || ' ' || summary) LIKE ${like})
     ORDER BY ts DESC, id DESC
     LIMIT ${lim} OFFSET ${off}`;
  const total = await sql`
    SELECT COUNT(*)::int AS n FROM edits
     WHERE (${who} = '' OR actor = ${who})
       AND (${action} = '' OR action = ${action})
       AND (${acts} = '' OR action = ANY(string_to_array(${acts}, ',')))
       AND (NULLIF(${since}, '')::timestamptz IS NULL OR ts >= NULLIF(${since}, '')::timestamptz)
       AND (NULLIF(${until}, '')::timestamptz IS NULL OR ts <= NULLIF(${until}, '')::timestamptz)
       AND (${like} = '' OR LOWER(actor_name || ' ' || actor || ' ' || label || ' ' || target || ' ' || summary) LIKE ${like})`;
  return { rows, total: (total[0] && total[0].n) || 0 };
}

/** The distinct actors and actions actually present, so the filters offer what exists. */
export async function facets() {
  const who = await sql`
    SELECT actor, MAX(actor_name) AS name, COUNT(*)::int AS n
      FROM edits GROUP BY actor ORDER BY n DESC LIMIT 60`;
  const what = await sql`
    SELECT action, MAX(label) AS label, COUNT(*)::int AS n
      FROM edits GROUP BY action ORDER BY n DESC LIMIT 60`;
  return { who, what };
}

/* One row per line, the columns a spreadsheet wants. prev/next are JSON in one cell each:
   a change is not a fixed set of columns, and flattening it would invent a schema the log
   deliberately does not have. */
export function csv(rows) {
  /* DATA-005, 28 August 2026 — THE THIRD COPY OF THE QUOTER IS GONE. This one was not even a
     copy: it tested `[",\n]` without the carriage return, so a cell holding a lone CR came out
     unquoted and split the row. What is left here is the one thing this export actually needs
     that the shared quoter does not — a change payload is an object, and the log deliberately
     has no fixed schema, so prev/next are rendered as JSON in one cell each and then quoted by
     the same function every other export uses. The edit log is the export that carries before
     and after values for five thousand changes, so it is the worst one to have got wrong. */
  const cell = (v) => csvCell(v !== null && typeof v === "object" ? JSON.stringify(v) : v);
  const head = ["When", "Who", "Email", "Tier", "What", "Action", "Target", "Summary", "Before", "After"];
  const body = rows.map((r) => [
    new Date(r.ts).toISOString(), r.actor_name, r.actor, r.tier,
    r.label, r.action, r.target, r.summary, r.prev, r.next,
  ].map(cell).join(","));
  return [head.join(","), ...body].join("\n");
}
