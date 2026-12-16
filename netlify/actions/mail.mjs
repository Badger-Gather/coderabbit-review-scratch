/* mail.mjs — THE INTRANET'S EMAIL TO ITS ACCOUNT HOLDERS. WELCOME-EMAIL, 8 October 2026.
 *
 * His request of 8 October 2026: "Build an automated email system that introduces new account holders to the Badger
 * Supports intranet" — a welcome queued when an account is made by the wizard, the full form or a roster import; "a
 * pop-up in each of those workflows so I can review the recipients and email content before sending", with single
 * emails in a batch held back; emails he can leave pending, with "a visible notification alert until it has been
 * successfully sent"; an announcement prepared for the people he chooses; and settings for "the content, timing, and
 * recipients of automated emails", with pause and resume.
 *
 * THE SITE SENDS NOTHING. An email is a row in mail_outbox (migration 026). A Google Apps Script in a Badger Supports
 * Google account (tools/apps-script/mail-sender.gs) asks `mailTransport` for the rows that are due, sends each one with
 * Gmail, and reports what happened — the shape Badger SPILL's mail transport has. No mail service, no password, no cost;
 * the Google account's own daily sending limit applies.
 *
 * NO EMAIL LEAVES WITHOUT A SUPER ADMIN'S PRESS. A queued email is `pending`. Send, pressed in the review pop-up with
 * the recipients and the email on screen, makes it `approved` and writes the subject, the email, its plain-text twin,
 * the reply-to address and the sender's name as they were shown. The sender is handed approved rows only, never one of
 * a paused kind and never one to an account suspended since it was approved.
 * AUTOMATION IS OFF until a super admin turns it on: with the welcome switch off, making an account queues nothing.
 *
 * THE SENDER IS WOKEN, NOT POLLING (12 December 2026). The sender (script version 4) holds no schedule: every
 * point where mail becomes ready — this file's Send press, Try Again and test sends, the invitation Send,
 * queueVolMail, and each family that queues its mail already approved — calls wakeMailSender
 * (netlify/lib/mailwake.mjs) after its write, and one wake runs the sender once. A failed wake loses nothing:
 * the row stands and the failure is laid over the transport facts below from the wake's Blobs beat. The
 * claim-time beats (reminders, policy freshness, knowledge-base alerts, the sweeps) never wake: the run that
 * queues their rows is already there to send them.
 *
 * NEVER TWICE. A claimed email is `sending` under a lease, and a `sending` row is never handed out again. A sender that
 * stopped before reporting leaves it there, and on its next run looks for it in Gmail's Sent folder and reports what it
 * found. Gmail's refusal is `failed`, with its reason, and only a super admin's Try Again sends it again.
 *
 * NOTHING RECORDS A CLICK, and `sent_at` is when Gmail took the email — the sender's act, not the reader's. AN OPEN IS
 * COUNTED, FROM 16 OCTOBER 2026: his ruling (addendum 14) REVERSES commit 5dde8ca's "No tracking picture" for every email
 * Connect or the newsletter sends from now on. Send registers the batch as one send of type `internal`
 * (netlify/actions/opens.mjs), each email it approves carries that send's id — never a code — and mailTransport's
 * claim adds the picture, with a code made for that one email, to the copy it hands the sender and to no stored row.
 * The boundary of what an open records is at the top of opens.mjs.
 *
 * WHO MAY SEND: an account on the Email Senders list (kv `email_owner_accounts`). Send, Send a Test to Me and Prepare an
 * Announcement answer nobody else, whatever their tier — his ruling of 16 October 2026, "Sending as well".
 *
 * TIERS. Every action a person calls is `super`: the list carries members' addresses, and every press can reach
 * members. `mailTransport` is `public` behind MAIL_TRANSPORT_KEY, the shape `ingestNewsletter` has: unset means the
 * door does not exist, and a wrong key gets the answer an unknown action gets.
 *
 * Twin: the Mock's adminMail, adminMailSettings, adminMailQueue, adminMailSend, adminMailSet, adminMailTest, adminMailActivity and adminMailPreview,
 * adminMailHold and adminMailHoldSet, adminMailBurst and adminMailBurstSet and adminVolWordsTest and adminInviteWordsTest in
 * repo/assets/js/app.js, and mockQueueWelcomes beside its adminImportPeople. The words and the drawing are
 * netlify/lib/mailtpl.mjs, one copy in both halves.
 */

import { sql, asMaintenance, asCheckIn } from "../lib/db.mjs";
import { markClean, cleanMark, beat, beatOf, withBeat, earliest } from "../lib/quiet.mjs";
import { kvGet, kvSet, shortId, randomId, shownName } from "../lib/store.mjs";
import { sameHash, pickCredential } from "../lib/auth.mjs";
import { wakeMailSender, wakeMailSenderNow } from "../lib/mailwake.mjs";

import { googleAvailable, allowedGoogleEmail } from "../lib/google-auth.mjs";
import { plain } from "../lib/sanitize.mjs";
import { levelOf } from "./training.mjs";
import { isEmailOwner, ownersView, createSend, pictureFor, countIssued, countSent, OPENS_MSG } from "./opens.mjs";
/* VOLUNTEER SIGN-UPS (migration 031, 19 October 2026): their five emails share this outbox and this sender, and a test
   of any of them shares Send a Test to Me's daily count (adminVolWordsTest); nothing else here. They are left out of
   every count, list and press on the Email pane — Admin › Events › Volunteer Email is where they are seen and handled —
   and they reach the sender only through the gate below, which asks which account the sender runs in.
   netlify/actions/volunteer.mjs holds the rules. */
import { volMailGate, volClaimable, volRenderClaimed, volNextSweepAt, volTestEmail, volWords, VOL_MAX_TRIES,
  MAIL_RETRY_STEP_MIN, MAIL_RETRY_CAP_MIN } from "./volunteer.mjs";
/* ACCOUNT INVITATIONS (migration 034, 21 October 2026): the invitation and its two reminders share this outbox and
   this sender, from directors@ like the volunteer emails. An invitation email holds a live link, so it is left out of
   every count, list and press here exactly as a volunteer email is, and a sent one is cleared from its row.
   netlify/actions/invites.mjs holds the rules. */
import { invClaimable, invSenderOk, invTestEmail, invWords } from "./invites.mjs";
import { exitClaimable, exitTestEmail } from "./exitsurvey.mjs";
import { hiringClaimable, hiringSenderOk, hiringNextDue } from "./hiring.mjs";
/* REPORT ALERTS: approved when queued, from directors@, claimable only while their switch is on and the sender runs as
   directors@ (invSenderOk); kept out of the Email pane as hiring email is. netlify/actions/reportalerts.mjs holds the rules. */
import { rptClaimable, rptRenderOne, rptCheckGate, RPT_KIND } from "./reportalerts.mjs";
import { probClaimable, probSample, probCheckGate, PROB_KIND } from "./problems.mjs";
/* EVENT CANCELLATION (migration 055): approved when a director cancels an event, from
   directors@ like the report alerts, one per member signed up; kept out of the Email pane
   as the other families are. netlify/actions/events.mjs holds the rules. */
import { evClaimable, evCancelSample, evRosterClaimable, evRosterRenderClaimed, evRosterSample, EV_ROSTER_KIND, EV_CANCEL_KIND, evRosterSweep } from "./events.mjs";
import { remClaimable, remNextDue, remRenderGoal, remRenderProfile } from "./reminders.mjs";
import { projClaimable, projNextDue, projMailSample } from "./projects.mjs";
import { kbClaimable, kbNextDue, kbAlertSample, kbCheckGate, KB_ALERT_KIND } from "./content.mjs";
/* POLICY FRESHNESS FLAGS, 15 November 2026: approved as queued, from directors@, claimable while the sender runs as
   directors@ (invSenderOk) — the review queue's arrangement. The monthly check rides this sender's beats:
   polClaimable runs it at its head and polNextDue joins the wake-up times below. netlify/actions/policies.mjs holds the rules. */
import { polClaimable, polNextDue, polAlertSample, polBeat, POL_ALERT_KIND } from "./policies.mjs";
/* PASSKEY NOTES, 13 November 2026: approved as queued, from directors@, claimable while the sender runs as
   directors@ (invSenderOk) — the report alerts' arrangement, with no switch of their own. netlify/actions/passkeys.mjs holds the rules. */
import { passkeyClaimable, passkeyNoteSample, PASSKEY_MAIL_KIND } from "./passkeys.mjs";
import { recordsClaimable, recordsCopySample, recordsNoticeSample, RECORDS_MAIL_KINDS } from "./records.mjs";
import { onboardingClaimable, onbMissingSample, ONB_MISSING_KIND } from "../lib/onboarding.mjs";
import { pubClaimable, pubNotifySample, PUB_NOTIFY_KIND } from "./publicsite.mjs";
import {
  MAIL_KINDS, MAIL_OPEN, MAIL_TEST_DAY_MAX, MAIL_LEASE_MIN, MAIL_CLAIM_MAX, MAIL_BURST_MAX, MAIL_BURST_WINDOW_MIN, MAIL_RETAIN_DAYS, MAIL_TEST_RETAIN_DAYS, MAIL_PAGE, MAIL_ACTIVITY_PAGE,
  mailIsAddress, mailCleanSettings, mailMergeSettings, mailSettingsLog, mailEffective, mailPaused, mailRender, mailSendAfter,
  mailWithPicture, mailWithId, mailIdParse, mailIdOf, MAIL_ID_RE, MAIL_SITE, MAIL_STATES,
} from "../lib/mailtpl.mjs";
import { MAIL_KIND_LIST, mailKindRule, mailKindsWhere, mailKindFamilies, MAIL_REQUEUE_KINDS } from "../lib/mailkinds.mjs";
import { settleDue } from "./recognition.mjs";
import { fmtSrv, beginSrvTextOverrides } from "../lib/srvtext.mjs";
/* THE MAIL CENTER's previews (adminMailPreview below) draw with the families' own renderers and sample
   data — the same functions the words tests draw with — so a preview is the email, not a picture of it. */
import { volMailRender, volSample, volLocal, volAddDays } from "../lib/volcore.mjs";
import { invMailRender, invSample, INV_KINDS } from "../lib/invitecore.mjs";
import { renderHiringMail, HIRING_SETTINGS_DEFAULTS } from "../lib/hiring-lifecycle.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* A row a person may act on is named by an id this file minted, never by anything else. */
const ID_RE = MAIL_ID_RE;
/* HOW LONG A CLAIM MAY GO UNREPORTED BEFORE THE ADMIN LIST SAYS SO. A sender that stopped for a day after claiming has
   stopped; the row is shown as failed with the reason, and Try Again is a super admin's decision. */
const STALL_HOURS = 24;

const MSG = {
  unknown: () => fmt("srv:mail:unknown", "Unknown action."),
  choose: () => fmt("srv:mail:choose", "Unable to Continue. Choose at least one person."),
  none: () => fmt("srv:mail:none", "Unable to Continue. Choose at least one email."),
  nothing: () => fmt("srv:mail:nothing", "Unable to Send. Those emails have already been sent, removed, or are on their way."),
  setTo: () => fmt("srv:mail:set-to", "Unable to Save. Choose Remove, Restore or Hold."),
  requeue: () => fmt("srv:mail:requeue", "Unable to Try Again. That email is no longer waiting to be tried again."),
  kind: () => fmt("srv:mail:kind", "Unable to Send. Choose the welcome or the announcement."),
  testLimit: () => fmt("srv:mail:test-limit", "Unable to Send. The limit is {n} test emails in 24 hours.", { n: MAIL_TEST_DAY_MAX }),
  noAddress: () => fmt("srv:mail:no-address", "Unable to Send. Your account has no email address to send a test to."),
  stalled: () => fmt("srv:mail:stalled", "The sender stopped before saying whether this email went. Check the Sent folder of the account that sends Connect's email before trying again."),
  notFound: () => fmt("srv:mail:not-in-sent", "The sender could not confirm this email was sent, and it is not in the Sent folder."),
  logEnter: () => fmt("srv:mail:log-enter", "Unable to Find. Enter the Email ID from the bottom of the email."),
  logNone: (id) => fmt("srv:mail:log-none", "Unable to Find. No email has the ID {id}. Emails are kept for twelve months, tests for thirty days.", { id }),
  activity: () => fmt("srv:mail:activity-filter", "Unable to Show. Choose a kind of email and a state from the lists."),
  preview: () => fmt("srv:mail:preview-kind", "Unable to Preview. Choose a kind of email from the list."),
  holdStale: () => fmt("srv:mail:hold-stale", "Unable to Save. Somebody changed the sending hold since you opened this screen. Reload and make your change again."),
  holdOn: () => fmt("srv:mail:hold-on", "Unable to Save. Choose On or Off."),
  holdSet: () => fmt("srv:mail:hold-set", "Unable to Save. Choose Hold or Release."),
  burstSet: () => fmt("srv:mail:burst-set", "Unable to Save. Choose Approve or Discard."),
  problem: (p) => ({
    empty: fmt("srv:mail:p-empty", "Unable to Save. Nothing was changed."),
    key: fmt("srv:mail:p-key", "Unable to Save. That is not an email setting."),
    choice: fmt("srv:mail:p-choice", "Unable to Save. Choose one of the options."),
    roles: fmt("srv:mail:p-roles", "Unable to Save. Choose at least one role."),
    address: fmt("srv:mail:p-address", "Unable to Save. Enter one email address."),
    type: fmt("srv:mail:p-type", "Unable to Save. Enter words."),
    long: fmt("srv:mail:p-long", "Unable to Save. That is longer than this setting allows."),
    lines: fmt("srv:mail:p-lines", "Unable to Save. That list has more lines than it allows."),
  }[p] || fmt("srv:mail:p-other", "Unable to Save. Check the settings and try again.")),
};

/* ---- the two kv rows ----
   `mail_settings` is what a super admin changed and nothing else (netlify/lib/mailtpl.mjs). `mail_transport` is the
   sender's heartbeat: when it last asked, last sent, and the last thing that went wrong. Both keys are written out
   literally, because ops/p11_siteroll.mjs reads every kvSet's key off the source to decide whether a restore point
   carries it — and it names both as not: a rollback must never switch sending on, and a heartbeat is not content. */
async function storedSettings() {
  return mailCleanSettings(await kvGet("mail_settings", {}));
}
/* ---- THE HOLD ON ALL SENDING (MAIL-FLATTEN, 12 November 2026) ----
   One kv row, `mail_hold`, in the Project Dashboard feature switch's shape (adminProjFeature,
   netlify/actions/projects.mjs): while it is on, mailTransport tells the sender nothing is due
   and hands it nothing, of any kind, while email still queues and each kind's own switch keeps
   its meaning. The row is written out literally, for the reason the two rows above give. */
export function mailHoldView(v) {
  const s = v && typeof v === "object" ? v : {};
  return { on: s.on === true,
           version: Number.isInteger(s.version) && s.version > 0 ? s.version : 0,
           updatedAt: s.updatedAt || null,
           updatedBy: typeof s.updatedBy === "string" ? s.updatedBy : "" };
}
async function readMailHold() { return mailHoldView(await kvGet("mail_hold", null)); }
const transportFacts = (v) => ({ lastCheckAt: v.lastCheckAt || "", lastCheckOkAt: v.lastCheckOkAt || "", lastSendAt: v.lastSendAt || "", lastError: v.lastError || "", lastErrorAt: v.lastErrorAt || "" });
/* As shown: a check answered without the database (netlify/lib/quiet.mjs) leaves its time in Blobs, not in this row,
   and is laid over it, so a sender answered that way is still seen to be running. */
async function transportStatus() {
  const b = await beatOf("mail");
  const t = withBeat((await kvGet("mail_transport", null)) || {}, "lastCheckAt", b);
  if (b && b.details && b.details.checkOk && (!t.lastCheckOkAt || Date.parse(b.at) > Date.parse(t.lastCheckOkAt))) t.lastCheckOkAt = b.at;
  /* A failed wake (netlify/lib/mailwake.mjs) is laid over the same facts, from its Blobs beat: the pane shows
     the wake's failure until a sender fact supersedes it, and no database row is written to say so. A sender
     that has checked in since the failure supersedes it too (13 December 2026): a wake is judged by the
     sender's check-in, not by its own HTTP answer — mailwake.mjs carries the why — so a failure standing
     under a working sender is not painted. */
  const w = await beatOf("mailwake");
  const checkedAt = Math.max(Date.parse(t.lastCheckAt) || 0, Date.parse(t.lastCheckOkAt) || 0);
  if (w && w.details && w.details.ok === false && w.details.error && Date.parse(w.at) > checkedAt && (!t.lastErrorAt || Date.parse(w.at) > Date.parse(t.lastErrorAt))) {
    t.lastError = "Mail wake failed: " + w.details.error; t.lastErrorAt = w.at;
  }
  return transportFacts(t);
}
/* What Admin › Maintenance › Health shows about the sender (netlify/actions/health.mjs): the Email pane's own reads. */
export async function mailHealthFacts() {
  return { keySet: !!process.env.MAIL_TRANSPORT_KEY, transport: await transportStatus(), counts: (await counts()).counts };
}
/* A completed check proves contact, not delivery. An unresolved error or no confirmed send stays unknown publicly;
   an explicit sender-account/version refusal remains a problem. No private evidence leaves in this word. */
async function senderPub(gate) {
  const t = (await kvGet("mail_transport", null)) || {};
  if (gate.on && !gate.accountOk) return "problem";
  return !Number.isFinite(Date.parse(t.lastSendAt)) || (t.lastError && (!t.lastErrorAt || !Number.isFinite(Date.parse(t.lastErrorAt)) ||
    !Number.isFinite(Date.parse(t.lastSendAt)) || Date.parse(t.lastErrorAt) > Date.parse(t.lastSendAt))) ? "unverified" : "";
}
/* A heartbeat, not a change anybody made: written behind asMaintenance, so a check-in never reads as an edit — and a
   plain check behind asCheckIn, so that writing it does not spoil the note that lets the next check skip the database. */
async function stampTransport(patch, checkIn = false) {
  const cur = (await kvGet("mail_transport", null)) || {};
  return (checkIn ? asCheckIn : asMaintenance)(() => kvSet("mail_transport", { ...cur, ...patch }));
}
/* Who the sender says it is, from version 2: the account it runs in, its version, and Gmail's allowance left today. */
function whoOf(body, now) {
  return body.account !== undefined || body.version !== undefined
    ? { account: plain(body.account, 160).toLowerCase(), version: Math.trunc(Number(body.version) || 1),
        ...(isFinite(Number(body.quota)) && body.quota !== null && body.quota !== "" ? { quota: Math.trunc(Number(body.quota)), quotaAt: now } : {}) }
    : { account: "", version: 1 };
}
/* The router asks this too, before the database (XSEC-3, 25 October 2026; netlify/lib/ratelimit.mjs › SERVICE_BUCKETS). */
export function transportKeyOk(body) {
  const key = process.env.MAIL_TRANSPORT_KEY || "";
  return !!key && sameHash(String(body.key || ""), key);
}
/* When a check that found nothing stops being true by the clock alone: the next approved email comes due, the next
   claim's lease runs out, or the next volunteer sign-up comes within reach of its reminder. Everything else that
   changes the answer is a write, and a write spoils the note anyway. */
async function mailNextDue() {
  const r = await sql`
    SELECT (SELECT MIN(send_after) FROM mail_outbox WHERE state = 'approved' AND send_after > NOW()) AS due,
           (SELECT MIN(lease_until) FROM mail_outbox WHERE state = 'sending' AND lease_until >= NOW()) AS lease`;
  return earliest(r[0].due, r[0].lease, await volNextSweepAt(), await hiringNextDue(), await remNextDue(), await kbNextDue(), await projNextDue(), await polNextDue());
}

/* NC-6 — THE CHECK'S ONE AGGREGATE PASS (ruled 21 November 2026). The families whose
   claimable gates are predicates over the outbox and its joined tables are counted here,
   in one statement, each family's gate kept exactly: the same kinds, the same due and
   held tests, the same people test where the family has one, the same cap. The sender
   switches are settled by the families' own gates first (rptCheckGate, probCheckGate,
   kbCheckGate — the same code their claimable passes run), and the roster sweep runs as
   evRosterClaimable runs it. Invitations and exit surveys keep their claimable passes'
   shape in full: the first forty due rows are the window, and only a live invitation or
   an open survey on an account that may still sign in counts — the rest is the claim's
   work, which still runs every family's own pass and still takes the dead rows out.
   The families whose gates are a program per row — volunteer, hiring, reminders,
   projects — are NOT counted here; the check still asks them one by one, because no
   aggregate states their gates exactly, and a family an aggregate states wrong is mail
   counted that will not go, or worse, mail that goes uncounted (the CF-3 lesson). */
async function mailCheckFamilyCounts() {
  const lim = MAIL_CLAIM_MAX;
  const rptOn = await rptCheckGate();
  const probOn = await probCheckGate();
  const kbOn = await kbCheckGate();
  await evRosterSweep();
  const rows = await sql`
    SELECT fam, n FROM (
      SELECT 'inv' AS fam, LEAST(COUNT(*), ${lim})::int AS n FROM (
        SELECT i.state AS istate, i.expires_at, i.links, o.meta, p.active
          FROM mail_outbox o
          LEFT JOIN account_invites i ON i.id = o.ref_invite
          LEFT JOIN people p ON p.username = o.username
         WHERE o.kind = ANY(${INV_KINDS}) AND o.state = 'approved' AND o.held_at IS NULL
           AND COALESCE(o.send_after, o.created_at) <= NOW()
         ORDER BY COALESCE(o.send_after, o.created_at) LIMIT ${lim * 4}
      ) w WHERE w.istate = 'sent' AND w.expires_at > NOW() AND w.meta ->> 'links' = w.links::text AND w.active IS NOT FALSE
      UNION ALL
      SELECT 'exit', LEAST(COUNT(*), ${lim})::int FROM (
        SELECT s.state AS sstate, p.active
          FROM mail_outbox o
          JOIN exit_surveys s ON s.id = o.meta ->> 'survey'
          LEFT JOIN people p ON p.username = o.username
         WHERE o.kind = 'exit_survey' AND o.state = 'approved' AND o.held_at IS NULL
           AND COALESCE(o.send_after, o.created_at) <= NOW()
         ORDER BY COALESCE(o.send_after, o.created_at) LIMIT ${lim * 4}
      ) w WHERE w.sstate = 'sent' AND w.active IS NOT FALSE
      UNION ALL
      SELECT 'rpt', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE ${rptOn} AND o.kind = ${RPT_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'prob', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE ${probOn} AND o.kind = ${PROB_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'kb', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE ${kbOn} AND o.kind = ${KB_ALERT_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'pol', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${POL_ALERT_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'pub', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${PUB_NOTIFY_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'pk', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${PASSKEY_MAIL_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'onb', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${ONB_MISSING_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'ev', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${EV_CANCEL_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'evr', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ${EV_ROSTER_KIND} AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
      UNION ALL
      SELECT 'rec', COUNT(*)::int FROM (
        SELECT 1 FROM mail_outbox o
         WHERE o.kind = ANY(${RECORDS_MAIL_KINDS}) AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
           AND (NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                OR (o.kind = 'rec_notice'
                    AND EXISTS (SELECT 1 FROM records_requests r
                                 WHERE r.kind = 'deletion' AND r.username = o.username
                                   AND r.id::text = o.meta ->> 'request')))
         ORDER BY o.send_after, o.id LIMIT ${lim}
      ) w
    ) s`;
  const out = { inv: 0, exit: 0, rpt: 0, prob: 0, kb: 0, pol: 0, pub: 0, pk: 0, onb: 0, ev: 0, evr: 0, rec: 0, total: 0 };
  for (const r of rows) if (Object.prototype.hasOwnProperty.call(out, r.fam)) { out[r.fam] = r.n; out.total += r.n; }
  return out;
}

const iso = (v) => (v ? new Date(v).toISOString() : null);
function cleanIds(v) {
  const list = Array.isArray(v) ? v.slice(0, 1000) : [];
  return [...new Set(list.map((x) => String(x == null ? "" : x)).filter((x) => ID_RE.test(x)))];
}

/* WHO CAN SIGN IN, asked of the credentials table the way sign-in asks it (pickCredential): an expired reset code is
   not a way in. While Google sign-in is available, an account whose own address or one of its aliases is on a domain
   Google sign-in accepts is a way in too. The Google setting is read once per call, never once per row. */
async function signInMap(usernames) {
  const out = new Map();
  if (!usernames.length) return out;
  const rows = await sql`SELECT username, kind, expires_at FROM credentials WHERE username = ANY(${usernames})`;
  const by = new Map();
  for (const r of rows) { if (!by.has(r.username)) by.set(r.username, []); by.get(r.username).push(r); }
  const google = new Set();
  if (await googleAvailable()) {
    for (const u of usernames) if (allowedGoogleEmail(u)) google.add(u);
    const al = await sql`SELECT alias, username FROM person_alias WHERE username = ANY(${usernames})`;
    for (const a of al) if (allowedGoogleEmail(a.alias)) google.add(a.username);
  }
  for (const u of usernames) out.set(u, !!pickCredential(by.get(u) || []) || google.has(u));
  return out;
}

/* One row as both halves answer it. The frozen email itself is only in the reply that asks for one row. */
function shape(r, canSignIn) {
  return {
    id: r.id, kind: r.kind, username: r.username, to: r.to_addr, name: r.name ? shownName(r.name) : "",
    role: levelOf(r.profile || {}) || "none", active: r.active !== false, canSignIn: r.active !== false && !!canSignIn,
    state: r.state, subject: r.subject || "", batch: r.batch || "",
    createdBy: r.created_by || "", createdByName: r.created_by_name ? shownName(r.created_by_name) : "",
    createdAt: iso(r.created_at), approvedBy: r.approved_by || "",
    approvedByName: r.approved_by_name ? shownName(r.approved_by_name) : "", approvedAt: iso(r.approved_at),
    sendAfter: iso(r.send_after), tries: Number(r.tries || 0), sentAt: iso(r.sent_at), error: r.error || "",
    closedAt: iso(r.closed_at), chosen: !!(r.meta && r.meta.chosen),
  };
}
/* One row of the Email Log, as both halves answer it: every kind, and never the email itself. An invitation's row is
   filed under the person who sent it (migration 034: the invitee has no account yet), so it names nobody and the
   address it went to stands alone. */
function logShape(r) {
  const inv = String(r.kind).slice(0, 4) === "inv_";
  return {
    id: r.id, kind: r.kind, username: r.username, to: r.to_addr, name: !inv && r.name ? shownName(r.name) : "",
    subject: r.subject || "", state: r.state, sentAt: iso(r.sent_at), error: r.error || "",
  };
}

/* THE MAIL CENTER (12 November 2026): every kind in the outbox, and the families the Activity
   screen can filter by as one. MAIL-KIND-REGISTRY (13 November 2026): both are read from the one
   registry (netlify/lib/mailkinds.mjs), and so are the Email pane's and the Email Log's kind sets
   below — the pane acts on the kinds whose registry pane is Email, and the Log shows the kinds
   whose entry says it does. No kind list is kept by hand in this file any more. */
const MC_KINDS = MAIL_KIND_LIST;
const MC_FAMILIES = mailKindFamilies();
const MAIL_PANE_KINDS = mailKindsWhere("pane", "email");
const MAIL_LOG_KINDS = MAIL_KIND_LIST.filter((k) => mailKindRule(k).inLog);
/* The fictional people the Mail Center's previews are drawn for. No real member's facts ever stand in
   a preview, and nothing drawn here is queued or sent. */
const MC_SAMPLE_PERSON = { name: "Fictional Member", address: "fictional@example.org" };
const MC_SAMPLE_APP = { answers: { name: "Fictional Applicant", email: "fictional@example.org" },
  form_title: "Fictional Application", ref: "APP-000000", cycle_label: "Fictional Cycle" };
const MC_SAMPLE_EVENT = { name: "Fictional Training Session", date: "2026-12-05", start: "10:00", end: "12:00", where: "Fictional Room" };
const MC_SAMPLE_LINK = MAIL_SITE + "/application-status.html#t=" + "A".repeat(43);
/* One row of the Activity screen, as both halves answer it: the Email Log's row with the email's ID as
   it is printed (code), its tries and its times. Never the email itself — the reply that finds one row
   by its ID adds the words, under the same withholding the Log keeps. */
function activityShape(r) {
  const inv = String(r.kind).slice(0, 4) === "inv_";
  return {
    id: r.id, code: mailIdOf(r.id), kind: r.kind, username: r.username, to: r.to_addr,
    name: !inv && r.name ? shownName(r.name) : "",
    subject: r.subject || "", state: r.state, tries: Number(r.tries || 0), error: r.error || "",
    createdAt: iso(r.created_at), sendAfter: iso(r.send_after), sentAt: iso(r.sent_at),
    /* A held email keeps its state; the hold is a pair beside it (migration 051), the way Badger
       SPILL's queue carries one. heldByName is the holder's, an admin's, shown only on this
       super-only screen. */
    held: !!r.held_at, heldAt: iso(r.held_at), heldBy: r.held_by || "",
    heldByName: r.held_by_name ? shownName(r.held_by_name) : "",
    rule: mailKindRule(r.kind),
  };
}

/* THE EMAIL PANE'S OWN COUNTS — and their population is the pane's (C-12, 13 November 2026,
   REPORTING-ACCURACY R-10): only the kinds this pane manages, welcome, announce and kb_alert.
   Volunteer, invitation, hiring, report-alert and reminder email belong to their own screens
   and are counted there. The Email Log below totals a WIDER population under the same word
   "sent" — every sent email except the three families it leaves to their own screens — so
   the two totals are not expected to agree. Neither query moved; what C-12 added is each
   surface stating its population in words where the number is printed (app:mla:counts-note
   here, app:mla:log-note on the Log). Aligning either query to the other would make one
   surface's total disagree with its own list, which is the worse inaccuracy. */
async function counts() {
  const rows = await sql`SELECT state, COUNT(*)::int AS n FROM mail_outbox WHERE kind = ANY(${MAIL_PANE_KINDS}) AND kind <> 'test' GROUP BY state`;
  const c = { pending: 0, approved: 0, sending: 0, sent: 0, failed: 0, uncertain: 0, removed: 0 };
  for (const r of rows) c[r.state] = r.n;
  return { counts: c, waiting: c.pending + c.approved + c.sending + c.failed };
}

/* Rows inserted together, one statement, as `pending`. ON CONFLICT DO NOTHING is the partial unique index of
   migration 026 at work: somebody who already has an open email of this kind is not queued a second. */
async function queueRows(kind, usernames, batch, actor, meta) {
  if (!usernames.length) return 0;
  const ids = usernames.map(() => "m-" + shortId(12));
  const rows = await sql`
    INSERT INTO mail_outbox (id, kind, username, to_addr, batch, created_by, meta)
    SELECT x.id, ${kind}, x.u, x.u, ${batch}, ${actor}, ${JSON.stringify(meta || {})}::jsonb
      FROM unnest(${ids}::text[], ${usernames}::text[]) AS x(id, u)
    ON CONFLICT DO NOTHING
    RETURNING id`;
  return rows.length;
}
/* The emails of this kind still to be sent for these people: what a review pop-up shows. */
async function sendableIds(kind, usernames) {
  if (!usernames.length) return [];
  const rows = await sql`
    SELECT id FROM mail_outbox
     WHERE kind = ${kind} AND username = ANY(${usernames}) AND state IN ('pending', 'failed')
     ORDER BY created_at, id`;
  return rows.map((r) => r.id);
}

/* ---------- THE WELCOME, queued by the roster upload ----------
   Called by adminImportPeople (netlify/actions/people.mjs) with the people it has just CREATED — the wizard and the
   full form send their one person through that same upload, so this is every way an account is made. Nothing is
   queued while the welcome switch is off, for a person who cannot be emailed or is not active, or for a role the
   settings leave out. The reply names the batch, so the screen that made the accounts can open the review pop-up on
   exactly those emails. Twin: mockQueueWelcomes in repo/assets/js/app.js.
   `meta` {chosen: true} marks a welcome for an account its person made through an invitation: its password row says
   they chose it (MAIL_FIELDS.welcomeChosenPassword), because there is no starting password to tell them about. */
export async function queueWelcomes(created, actor, meta) {
  const list = Array.isArray(created) ? created : [];
  const eff = mailEffective(await kvGet("mail_settings", {}));
  const on = eff.welcomeOn === "on";
  if (!on || !list.length) return { on, queued: 0, batch: "", ids: [], skipped: on ? 0 : list.length };
  const want = [...new Set(list.filter((p) => p && p.active !== false && mailIsAddress(p.username) &&
    eff.welcomeRoles.indexOf(levelOf(p.profile || {}) || "none") !== -1).map((p) => p.username))];
  const batch = "b-" + shortId(10);
  const queued = await queueRows("welcome", want, batch, actor || "", meta);
  return { on, queued, batch, ids: await sendableIds("welcome", want), skipped: list.length - want.length };
}

/* ---------- THE BURST HOLD (MAIL-BURST-HOLD, 12 November 2026) ----------
   His rule: "if there are about to be more than 10 emails then ALL of them go to the queue." More than
   MAIL_BURST_MAX emails out within MAIL_BURST_WINDOW_MIN minutes is a burst, and the whole burst waits
   for a super admin's approval instead of going. The count is made BEFORE anything goes out, at the two
   places a set of sends comes together: a press of Send (approveMail below), a batch by hand; and the
   sender's claim (mailTransport), where every automated kind's batch — a reminder run, a bulk send — is
   handed over. Sends that arrive one at a time are held from the moment the limit would be crossed, at
   that same claim; an email already sent cannot be pulled back, and counting the batches first is what
   keeps that the rare case rather than the rule.
   A burst-held email is an approved row carrying the hold pair of migration 051, with held_by set to
   BURST_BY — a marker, not an address, so the Held for Approval queue can tell the guard's holds from a
   person's (adminMailHoldSet). Every claim path already leaves a held row where it is. Approving one in
   the queue clears the pair and marks the row's meta `burstOk`: an approved burst goes out on the
   sender's next runs and the guard never holds it again, though its sends still count in the window for
   whatever comes after. Turning the switch off stops new holds and releases nothing by itself: what is
   in the queue stays until it is approved or discarded there. The switch is the mail setting `burstHold`
   (netlify/lib/mailtpl.mjs), on by default; the numbers are not settings.
   THE EXEMPTION (13 December 2026, Nicholas's ruling: "Exempt wake-fired sends from the burst
   hold"): at the claim, a run the site itself woke — a batch firing, the fifteen minutes passing,
   or a Send Now press — sends its set whole. The burst he directed the batching for ("If there
   are 50 messages in 5 minutes being queued to send, I want those sent") is the site's own queue
   emptying on the wake the site fired for it; the guard was written against a set surprising a
   person, and a woken run is the opposite of a surprise. The claim still counts the set, and a
   count that would have held is beaten where the wake's beats live (hb/mailburst) and answered
   in the claim itself, so the bypass is on the record, never silent. The press above and a hand
   run of the sender keep the hold exactly as they are. The sender says which run it is from
   version 5 (via: "wake" / "hand", set by the wake's own door in the script); a sender that
   says nothing is treated as a hand run, and the hold stands. */
const BURST_BY = "burst-hold";
/* What has gone out, or is going out, inside the window: sent within it, or claimed under a lease that
   still stands — a claimed email is on its way even before the sender reports it. */
async function burstWindowCount() {
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM mail_outbox
     WHERE (state = 'sent' AND sent_at > NOW() - (${MAIL_BURST_WINDOW_MIN} || ' minutes')::interval)
        OR (state = 'sending' AND lease_until >= NOW())`;
  return rows[0].n;
}

/* ---------- THE PRESS ITSELF ----------
   Each pending or failed welcome or announcement named is drawn from the settings as they stand, to the address the
   person signs in with now, and frozen as `approved` under `actor`. adminMailSend is the press; the other caller is an
   invitation whose own email has gone (netlify/actions/invites.mjs), whose welcome then goes the way the invitation
   went, without a second review (INVITE-EMAIL-SETTING, 23 October 2026). Answers { approved, skipped }. */
export async function approveMail(ids, actor) {
  const list = cleanIds(ids);
  const skipped = { gone: 0, state: 0, inactive: 0 };
  if (!list.length) return { approved: 0, skipped };
  const rows = await sql`
    SELECT o.id, o.kind, o.username, o.state, o.meta, COALESCE(p.name, '') AS name, p.active
      FROM mail_outbox o LEFT JOIN people p ON p.username = o.username
     WHERE o.id = ANY(${list})`;
  const eff = mailEffective(await kvGet("mail_settings", {}));
  /* WHICH ANNOUNCEMENTS DRAW THE CHOSEN STEPS (EMAIL-TEMPLATES, 13 November 2026): an announcement to an
     account its owner set up through an invitation — the address holds a completed invitation — is drawn
     with the invitation sign-in instructions, the way its welcome was; every other announcement draws the
     NetID instructions. A welcome keeps its own mark, the `chosen` its queueing set in its meta. */
  const announceAddr = [...new Set(rows.filter((r) => r.kind === "announce").map((r) => r.username))];
  const chosenAddr = new Set(announceAddr.length
    ? (await sql`SELECT username FROM account_invites WHERE username = ANY(${announceAddr}) AND state = 'completed'`).map((r) => r.username)
    : []);
  const now = Date.now();
  let approved = 0, held = 0, sendAfter = null;
  skipped.gone = list.length - rows.length;
  /* THE BURST HOLD AT THE PRESS: the rows this press makes due at once are its burst, counted before
     any of them is approved. A row whose timing sends it later is not in the burst — the claim's own
     guard meets it when its time comes. A burst is still drawn, frozen and approved exactly as an
     unheld press leaves it, and then held, so what the queue approves is what was reviewed here. */
  const holdIds = new Set();
  if (eff.burstHold !== "off") {
    const dueNow = rows.filter((r) => MAIL_KINDS.indexOf(r.kind) !== -1 && (r.state === "pending" || r.state === "failed") &&
      r.active !== false && mailIsAddress(r.username) && mailSendAfter(eff[r.kind + "Timing"], now) <= now);
    if (dueNow.length && (await burstWindowCount()) + dueNow.length > MAIL_BURST_MAX) {
      for (const r of dueNow) holdIds.add(r.id);
    }
  }
  /* ONE SEND PER KIND THIS PRESS LETS GO (addendum 14), type `internal`, labelled with its subject — made when its
     first email is approved, so a press that approves nothing of a kind registers nothing. The email row carries the
     send's id; the picture and its code are added at claim, never here. */
  const sendOf = {};
  for (const r of rows) {
    if (MAIL_KINDS.indexOf(r.kind) === -1 || (r.state !== "pending" && r.state !== "failed")) { skipped.state++; continue; }
    if (r.active === false || !mailIsAddress(r.username)) { skipped.inactive++; continue; }
    const out = mailRender(r.kind, eff, { address: r.username, name: shownName(r.name) },
      { chosen: r.kind === "welcome" ? !!(r.meta && r.meta.chosen) : chosenAddr.has(r.username) });
    const after = new Date(mailSendAfter(eff[r.kind + "Timing"], now)).toISOString();
    if (!sendOf[r.kind]) {
      sendOf[r.kind] = await createSend({ type: "internal", label: out.subject, source: "admin-email", createdBy: actor });
    }
    const done = await sql`
      UPDATE mail_outbox
         SET state = 'approved', to_addr = ${r.username}, subject = ${out.subject}, html = ${out.html}, body = ${out.text},
             reply_to = ${eff.replyTo}, from_name = ${eff.fromName}, approved_by = ${actor}, approved_at = NOW(),
             send_after = ${after}, error = '', closed_at = NULL, send_id = ${sendOf[r.kind]}
       WHERE id = ${r.id} AND state IN ('pending', 'failed')
      RETURNING id`;
    if (done.length) {
      approved++;
      if (!sendAfter || after < sendAfter) sendAfter = after;
      if (holdIds.has(r.id)) {
        const stamped = await sql`
          UPDATE mail_outbox SET held_at = NOW(), held_by = ${BURST_BY}
           WHERE id = ${r.id} AND held_at IS NULL
          RETURNING id`;
        if (stamped.length) held++;
      }
    } else skipped.state++;
  }
  return { approved, skipped, held, sendAfter };
}

/* How much mail the burst guard is holding right now — adminMailBurst's own held-for-approval
 * filter, counted for the admin tile's red circle (queuecounts.mjs). */
/* How many pane-kind emails sit failed right now — the Email pane's own failed count,
   for the admin tile (queuecounts.mjs, WF265-70). */
export async function mailFailedCount() {
  const rows = await sql`SELECT count(*)::int AS n FROM mail_outbox
    WHERE kind = ANY(${MAIL_PANE_KINDS}) AND kind <> 'test' AND state = 'failed'`;
  return rows[0] ? Number(rows[0].n) || 0 : 0;
}

export async function burstHeldCount() {
  const rows = await sql`SELECT count(*)::int AS n FROM mail_outbox
    WHERE held_by = ${BURST_BY} AND held_at IS NOT NULL AND state = 'approved'`;
  return rows[0] ? Number(rows[0].n) || 0 : 0;
}

export const mailRoutes = {
  /* ---------- adminMail · tier `super` ----------
     The Email pane and the review pop-up. `brief` is the Admin tab's count alone. `id` is one email, with the email
     itself when it has been approved. `ids` or `batch` narrows the list to the emails a review is about. Otherwise:
     the newest MAIL_PAGE, still-to-send first.
     HOUSEKEEPING FIRST, behind asMaintenance so it is not a change anybody made: a sent or removed email is deleted
     twelve months after it closed, a test after thirty days, and a claim nobody reported for a day is marked failed
     with the reason. */
  adminMail: {
    tier: "super",
    async run({ body, session }) {
      if (body.brief === true) return ok(await counts());
      const id = String(body.id || "");
      if (id) {
        if (!ID_RE.test(id)) return no(MSG.none());
        const rows = await sql`
          SELECT o.*, COALESCE(p.name, '') AS name, p.profile, p.active,
                 COALESCE(c.name, '') AS created_by_name, COALESCE(a.name, '') AS approved_by_name
            FROM mail_outbox o
            LEFT JOIN people p ON p.username = o.username
            LEFT JOIN people c ON c.username = o.created_by
            LEFT JOIN people a ON a.username = o.approved_by
           WHERE o.id = ${id} AND o.kind = ANY(${MAIL_PANE_KINDS})`;
        if (!rows.length) return no(MSG.none());
        const r = rows[0];
        const may = await signInMap([r.username]);
        return ok({ email: { ...shape(r, may.get(r.username)), html: r.html || "", body: r.body || "",
                             replyTo: r.reply_to || "", fromName: r.from_name || "" } });
      }
      await asMaintenance(async () => {
        await sql`
          DELETE FROM mail_outbox
           WHERE kind <> 'test' AND state IN ('sent', 'removed')
             AND closed_at < NOW() - (${MAIL_RETAIN_DAYS} || ' days')::interval`;
        await sql`
          DELETE FROM mail_outbox
           WHERE kind = 'test' AND created_at < NOW() - (${MAIL_TEST_RETAIN_DAYS} || ' days')::interval`;
        await sql`
          UPDATE mail_outbox SET state = 'failed', error = ${MSG.stalled()}
           WHERE state = 'sending' AND lease_until < NOW() - (${STALL_HOURS} || ' hours')::interval`;
      });
      const ids = cleanIds(body.ids);
      const batch = String(body.batch || "").slice(0, 40);
      const rows = ids.length
        ? await sql`
            SELECT o.*, COALESCE(p.name, '') AS name, p.profile, p.active,
                   COALESCE(c.name, '') AS created_by_name, COALESCE(a.name, '') AS approved_by_name
              FROM mail_outbox o
              LEFT JOIN people p ON p.username = o.username
              LEFT JOIN people c ON c.username = o.created_by
              LEFT JOIN people a ON a.username = o.approved_by
             WHERE o.id = ANY(${ids}) AND o.kind = ANY(${MAIL_PANE_KINDS})
             ORDER BY o.created_at, o.id`
        : batch
          ? await sql`
              SELECT o.*, COALESCE(p.name, '') AS name, p.profile, p.active,
                     COALESCE(c.name, '') AS created_by_name, COALESCE(a.name, '') AS approved_by_name
                FROM mail_outbox o
                LEFT JOIN people p ON p.username = o.username
                LEFT JOIN people c ON c.username = o.created_by
                LEFT JOIN people a ON a.username = o.approved_by
               WHERE o.batch = ${batch} AND o.kind = ANY(${MAIL_PANE_KINDS})
               ORDER BY o.created_at, o.id`
          : await sql`
              SELECT o.*, COALESCE(p.name, '') AS name, p.profile, p.active,
                     COALESCE(c.name, '') AS created_by_name, COALESCE(a.name, '') AS approved_by_name
                FROM mail_outbox o
                LEFT JOIN people p ON p.username = o.username
                LEFT JOIN people c ON c.username = o.created_by
                LEFT JOIN people a ON a.username = o.approved_by
               WHERE o.kind = ANY(${MAIL_PANE_KINDS})
               ORDER BY (o.state = ANY(${MAIL_OPEN})) DESC, o.created_at DESC, o.id
               LIMIT ${MAIL_PAGE}`;
      const may = await signInMap([...new Set(rows.map((r) => r.username))]);
      /* The frozen email stays on the server: a list row carries its subject, and `id` above fetches the rest. */
      return ok({
        ...(await counts()),
        senders: await ownersView(),
        canSend: await isEmailOwner(session.u),
        stored: await storedSettings(),
        transport: await transportStatus(),
        keySet: !!process.env.MAIL_TRANSPORT_KEY,
        page: MAIL_PAGE,
        emails: rows.map((r) => shape(r, may.get(r.username))),
      });
    },
  },

  /* ---------- adminMailLog · tier `super` ----------
     THE EMAIL LOG — his request of 24 October 2026, "I should be able to see what emaisl were sent". Every email the
     sender reported sent, of every kind (the welcome, the announcement, a test, a volunteer email, an invitation),
     newest first, the latest MAIL_PAGE of them, with how many there are. A sent email is kept twelve months and a test
     thirty days (adminMail's housekeeping), so that is as far back as it goes. `find` is an Email ID as an email printed
     it (mailIdParse) and answers that one email in whatever state it is, with what it said; never an invitation's
     words, which hold its link until it has gone and are not kept after (migration 034). Reads only.
     ITS TOTAL'S POPULATION (C-12, 13 November 2026): every sent email except the hir_, rpt_ and rem_
     families — volunteer, invitation and test sends ARE in it, which is why this total runs larger
     than the Email pane's Sent count above; the pane counts only the kinds it manages. Both surfaces
     state their population in words where the number prints (app:mla:log-note here). */
  adminMailLog: {
    tier: "super",
    async run({ body }) {
      if (body.find != null) {
        const typed = plain(body.find, 40);
        if (!typed) return no(MSG.logEnter());
        const id = mailIdParse(typed);
        const rows = id ? await sql`
          SELECT o.*, COALESCE(p.name, '') AS name FROM mail_outbox o LEFT JOIN people p ON p.username = o.username
           WHERE o.id = ${id} AND o.kind = ANY(${MAIL_LOG_KINDS})` : [];
        if (!rows.length) return no(MSG.logNone(typed));
        const r = rows[0], inv = String(r.kind).slice(0, 4) === "inv_";
        return ok({ email: { ...logShape(r), html: inv ? "" : r.html || "", body: inv ? "" : r.body || "" } });
      }
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE state = 'sent' AND kind = ANY(${MAIL_LOG_KINDS})`;
      const rows = await sql`
        SELECT o.id, o.kind, o.username, o.to_addr, o.subject, o.state, o.sent_at, o.error, COALESCE(p.name, '') AS name
          FROM mail_outbox o LEFT JOIN people p ON p.username = o.username
         WHERE o.state = 'sent' AND o.kind = ANY(${MAIL_LOG_KINDS})
         ORDER BY o.sent_at DESC NULLS LAST, o.id
         LIMIT ${MAIL_PAGE}`;
      return ok({ total: n, page: MAIL_PAGE, emails: rows.map(logShape) });
    },
  },

  /* ---------- adminMailActivity · tier `super` ---------- */
  /* EMAIL ACTIVITY — the Mail Center's one view of the whole outbox (MAIL-CENTER, 12 November 2026;
     his words: email activity "is spread into so many different sections"). Every kind, every state,
     newest first, a page at a time, filterable by one kind (or one of the registry's families) and by
     state. `find` is an Email ID as an email printed it and answers that one email in whatever state
     it is, with what it said — except where a family's words are held: an invitation's are never
     shown (they hold its link), and a hiring, report-alert or reminder email's words stay on the
     screen that handles them, so this screen shows those rows' facts (wordsHeld says so) and the
     family's own pane remains the place their content is read. The Email pane and the Email Log
     above keep their narrower lists, unchanged. Reads only. */
  adminMailActivity: {
    tier: "super",
    async run({ body }) {
      const b = body || {};
      if (b.find != null) {
        const typed = plain(b.find, 40);
        if (!typed) return no(MSG.logEnter());
        const id = mailIdParse(typed);
        const rows = id ? await sql`
          SELECT o.*, COALESCE(p.name, '') AS name, COALESCE(hb.name, '') AS held_by_name FROM mail_outbox o
            LEFT JOIN people p ON p.username = o.username LEFT JOIN people hb ON hb.username = o.held_by
           WHERE o.id = ${id}` : [];
        if (!rows.length) return no(MSG.logNone(typed));
        const r = rows[0], rule = mailKindRule(r.kind);
        const held = !!(rule && rule.wordsHeld);
        return ok({ email: { ...activityShape(r), html: held ? "" : r.html || "", body: held ? "" : r.body || "", wordsHeld: held } });
      }
      const kind = String(b.kind || ""), fam = MC_FAMILIES.indexOf(kind) !== -1 ? kind : "";
      const exact = MC_KINDS.indexOf(kind) !== -1 ? kind : "";
      if (kind && !fam && !exact) return no(MSG.activity());
      /* `held` is a filter of its own, not a state: a held email keeps the state it had (migration 051). */
      const state = String(b.state || "");
      if (state && state !== "held" && MAIL_STATES.indexOf(state) === -1) return no(MSG.activity());
      const stateExact = state === "held" ? "" : state, heldOnly = state === "held";
      const offset = Math.max(0, Math.trunc(Number(b.offset) || 0));
      const [{ n }] = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox o
         WHERE (${exact} = '' OR o.kind = ${exact}) AND (${fam} = '' OR starts_with(o.kind, ${fam}))
           AND (${stateExact} = '' OR o.state = ${stateExact})
           AND (${heldOnly} = FALSE OR (o.held_at IS NOT NULL AND o.state IN ('pending', 'approved', 'failed')))`;
      const rows = await sql`
        SELECT o.*, COALESCE(p.name, '') AS name, COALESCE(hb.name, '') AS held_by_name FROM mail_outbox o
          LEFT JOIN people p ON p.username = o.username LEFT JOIN people hb ON hb.username = o.held_by
         WHERE (${exact} = '' OR o.kind = ${exact}) AND (${fam} = '' OR starts_with(o.kind, ${fam}))
           AND (${stateExact} = '' OR o.state = ${stateExact})
           AND (${heldOnly} = FALSE OR (o.held_at IS NOT NULL AND o.state IN ('pending', 'approved', 'failed')))
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT ${MAIL_ACTIVITY_PAGE} OFFSET ${offset}`;
      return ok({ total: n, page: MAIL_ACTIVITY_PAGE, offset, emails: rows.map(activityShape) });
    },
  },

  /* ---------- adminMailPreview · tier `super` ---------- */
  /* ONE EMAIL, DRAWN AND NOT SENT — the Mail Center's Email Templates screen previews every kind the
     way SPILL's editor previews its templates: drawn by the family's own renderer, with the family's
     stored words and fictional sample facts, so what is previewed is what would be sent. The hiring
     kinds are drawn with the default cycle words a new cycle starts with — a live cycle's own words
     are per cycle and are edited, previewed and approved in Admin › Hiring, as they were. Queues
     nothing, sends nothing, writes nothing. The reply carries the kind's registry entry
     (netlify/lib/mailkinds.mjs) as `rule`, so the screen states the rule beside the drawing. */
  adminMailPreview: {
    tier: "super",
    async run({ body }) {
      const kind = String((body || {}).kind || "");
      if (MC_KINDS.indexOf(kind) === -1) return no(MSG.preview());
      /* WF200-139 — the words on screen in the template editor ride along as `preview`
         and are drawn instead of the saved words; nothing is stored. */
      const pv = (body || {}).preview && typeof (body || {}).preview === "object" ? (body || {}).preview : {};
      const srvRestore = pv.text ? beginSrvTextOverrides(pv.text) : null;
      let mail;
      if (kind === "welcome" || kind === "announce" || kind === "test") {
        const storedMail = await kvGet("mail_settings", {});
        const mm = pv.settings && typeof pv.settings === "object" ? mailMergeSettings(storedMail, pv.settings) : null;
        const eff = mailEffective(mm && !mm.problem ? mm.settings : storedMail);
        mail = kind === "test" ? mailRender("welcome", eff, MC_SAMPLE_PERSON, { test: true })
          : mailRender(kind, eff, MC_SAMPLE_PERSON, {});
      } else if (kind.slice(0, 4) === "vol_") {
        mail = volMailRender(kind, volSample(kind, volLocal(new Date().toISOString()).date, MC_SAMPLE_PERSON, "self"),
          { words: Object.assign({}, await volWords(), pv.words && typeof pv.words === "object" ? pv.words : {}) });
      } else if (kind.slice(0, 4) === "inv_") {
        mail = invMailRender(kind, invSample(kind, MC_SAMPLE_PERSON, Date.now()), { words: Object.assign({}, await invWords(), pv.words && typeof pv.words === "object" ? pv.words : {}) });
      } else if (kind.slice(0, 4) === "hir_") {
        mail = renderHiringMail(kind, HIRING_SETTINGS_DEFAULTS, MC_SAMPLE_APP, { link: MC_SAMPLE_LINK, event: MC_SAMPLE_EVENT,
          recommendation: { show: true, deadline: "2027-01-15", url: "https://example.org/recommendation-letter" } });
      } else if (kind === "rpt_alert") {
        mail = rptRenderOne("resource", "", "Fictional Resource");
      } else if (kind === "rem_goal") {
        mail = remRenderGoal({ name: "Fictional Member", goals: [{ title: "Fictional Goal", ymd: volAddDays(volLocal(new Date().toISOString()).date, -20) }, { title: "Second Fictional Goal", ymd: volAddDays(volLocal(new Date().toISOString()).date, -6) }] });
      } else if (kind === "rem_profile") {
        mail = remRenderProfile({ labels: ["Bio", "Public contact"] });
      } else if (kind.slice(0, 5) === "proj_") {
        mail = projMailSample(kind);
      } else if (kind === "passkey_note") {
        mail = passkeyNoteSample();
      } else if (kind === "rec_copy") {
        mail = recordsCopySample();
      } else if (kind === "rec_notice") {
        mail = recordsNoticeSample();
      } else if (kind === "onb_missing") {
        /* The onboarding form's missing-information email: server text like the passkey
           note's, drawn from the form's own words (netlify/lib/onboarding.mjs). */
        mail = await onbMissingSample();
      } else if (kind === "ev_cancel") {
        mail = evCancelSample();
      } else if (kind === "ev_roster") {
        mail = evRosterSample();
      } else if (kind === "prob_alert") {
        mail = probSample();
      } else if (kind === "pol_alert") {
        mail = polAlertSample();
      } else if (kind === "pub_notify") {
        mail = pubNotifySample();
      } else {
        mail = kbAlertSample();
      }
      /* S4-BUNDLE / CONNECT-ADMIN F3, 13 November 2026 — A HIRING PREVIEW SAYS WHAT IT
         IS. The hiring kinds are drawn from HIRING_SETTINGS_DEFAULTS — the words a NEW
         cycle starts with, never a live cycle's own (those are edited and approved in
         Admin › Hiring). The flag rides the reply so the screen labels the preview
         instead of letting it be mistaken for the mail an applicant would receive. */
      if (srvRestore) srvRestore();
      return ok({ kind, subject: mail.subject, html: mail.html, text: mail.text, rule: mailKindRule(kind),
                  ...(kind.slice(0, 4) === "hir_" ? { defaultsOnly: true } : {}) });
    },
  },

  /* ---------- adminMailSettings · tier `super` ----------
     A save names the settings it changes; null or "" puts one back to its default. Recorded in Change History with
     each named setting before and after. */
  adminMailSettings: {
    tier: "super",
    async run({ body }) {
      const was = await storedSettings();
      const m = mailMergeSettings(was, body.settings);
      if (m.problem) return no(MSG.problem(m.problem));
      await kvSet("mail_settings", m.settings);
      const log = mailSettingsLog(was, m.settings, body.settings);
      return ok({ stored: m.settings, _log: { target: "mail_settings", prev: log.prev, next: log.next } });
    },
  },

  /* ---------- adminMailQueue · tier `super` ----------
     THE ANNOUNCEMENT. The people a super admin chose, queued as `pending` in one batch; the reply names the emails to
     review, including any announcement those people already had waiting. Never filtered by whether or when somebody
     signed in — that would be a record of behaviour put to use (iron rule 5); the super admin chooses. Change History
     gets the count, never the list of addresses. */
  adminMailQueue: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const want = [...new Set((Array.isArray(body.usernames) ? body.usernames.slice(0, 2000) : [])
        .map((u) => String(u == null ? "" : u).trim().toLowerCase()).filter(Boolean))];
      if (!want.length) return no(MSG.choose());
      const people = await sql`SELECT username, active FROM people WHERE username = ANY(${want})`;
      const live = people.filter((p) => p.active !== false && mailIsAddress(p.username)).map((p) => p.username);
      const batch = "b-" + shortId(10);
      const queued = await queueRows("announce", live, batch, session.u);
      const ids = await sendableIds("announce", live);
      return ok({
        batch, queued, ids,
        skipped: { missing: want.length - people.length, inactive: people.length - live.length, open: live.length - queued },
        _log: { target: "announce", next: { queued, chosen: want.length } },
      });
    },
  },

  /* ---------- adminMailSend · tier `super` ----------
     THE PRESS. Each pending or failed email named is drawn from the settings as they stand, to the address the person
     signs in with now, and frozen as `approved`; it leaves on the sender's next run, or at 9:00 on the next weekday
     when its timing says morning. A test is never sent from here (adminMailTest is), and nobody inactive is sent to. */
  adminMailSend: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const ids = cleanIds(body.ids);
      if (!ids.length) return no(MSG.none());
      const { approved, skipped, held, sendAfter } = await approveMail(ids, session.u);
      if (!approved) return no(MSG.nothing());
      await wakeMailSender(approved);
      return ok({ approved, skipped, held, sendAfter, _log: { target: "mail", next: { approved, held } } });
    },
  },

  /* ---------- adminMailSendNow · tier `super` ----------
     SEND NOW (13 December 2026, Nicholas's direction): the Email pane's press for staff who should
     not wait out the wake's batching window. It fires the wake at once — closing any open batch,
     whose messages the same wake sends — and that is all it does: nothing is approved here, nothing
     is drawn or frozen; the sender takes what is already approved and due, under its own checks.
     The press is an email owner's, like the Send press it stands beside, and Change History records
     who pressed and when, never why. The wake's own manners hold: an unanswered sender is a fact in
     the answer (`woke`), never a failure of the press, and the queued rows stand either way. */
  adminMailSendNow: {
    tier: "super",
    async run({ session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const woke = await wakeMailSenderNow();
      return ok({ woke, _log: { target: "mail", next: { sendNow: true, woke } } });
    },
  },

  /* ---------- adminMailSet · tier `super` ----------
     REMOVE takes a pending, approved or failed email out of the queue; it is kept, closed, for the twelve months.
     `to: "pending"` is RESTORE for a removed one and HOLD for an approved one the sender has not taken yet: either way
     it waits for the review again, drawn afresh. A restore that would give somebody a second open email of the same
     kind is skipped and counted. */
  adminMailSet: {
    tier: "super",
    async run({ body }) {
      const to = String(body.to || "");
      if (to !== "removed" && to !== "pending") return no(MSG.setTo());
      const ids = cleanIds(body.ids);
      if (!ids.length) return no(MSG.none());
      let changed = 0;
      if (to === "removed") {
        const rows = await sql`
          UPDATE mail_outbox SET state = 'removed', closed_at = NOW()
           WHERE id = ANY(${ids}) AND state IN ('pending', 'approved', 'failed') AND kind = ANY(${MAIL_PANE_KINDS})
          RETURNING id`;
        changed = rows.length;
      } else {
        for (const id of ids) {
          const rows = await sql`
            UPDATE mail_outbox o
               SET state = 'pending', subject = '', html = '', body = '', reply_to = '', from_name = '',
                   approved_by = '', approved_at = NULL, send_after = NULL, closed_at = NULL, error = '', send_id = NULL
             WHERE o.id = ${id} AND o.kind <> 'test' AND o.kind = ANY(${MAIL_PANE_KINDS}) AND o.state IN ('approved', 'removed', 'failed')
               AND NOT EXISTS (SELECT 1 FROM mail_outbox q
                                WHERE q.username = o.username AND q.kind = o.kind AND q.id <> o.id
                                  AND q.state IN ('pending', 'approved', 'sending', 'failed'))
            RETURNING id`;
          changed += rows.length;
        }
      }
      return ok({ changed, skipped: ids.length - changed, _log: { target: "mail", next: { to, changed } } });
    },
  },

  /* ---------- adminMailHold · tier `super` ----------
     THE HOLD ON ALL SENDING, read and set (MAIL-FLATTEN, 12 November 2026) — the Project Dashboard's
     master switch (adminProjFeature) in mail's shape: one kv row, a version the screen reads first
     and sends back, and Change History told the switch went on or off, never more. Setting it queues
     nothing and sends nothing; mailTransport does the holding. A call with no `on` only reads. */
  /* ---------- adminMailRequeue · tier `super` ----------
     CF-37 — TRY AGAIN for the families the pane's own press path does not carry: the policy
     freshness alerts, the passkey notes and the project assignment, review, decision and
     request mail (MAIL_REQUEUE_KINDS, netlify/lib/mailkinds.mjs). Their failed rows show in
     Mail Activity, whose Try Again used to route through adminMailSet/adminMailSend — both
     filtered to MAIL_PANE_KINDS, so the press silently did nothing for exactly the families
     with no other way back. This is adminRetryReportAlert's shape, opened to those kinds:
     a failed row goes back in the queue, due now, with its tries counted afresh. */
  adminMailRequeue: {
    tier: "super",
    async run({ body }) {
      const id = String(body.id || "");
      const rows = ID_RE.test(id) ? await sql`
        UPDATE mail_outbox SET state = 'approved', send_after = NOW(), error = '', tries = 0, closed_at = NULL
         WHERE id = ${id} AND kind = ANY(${MAIL_REQUEUE_KINDS}) AND state = 'failed'
        RETURNING id` : [];
      if (!rows.length) return no(MSG.requeue());
      await wakeMailSender(rows.length);
      return ok({ id, _log: { target: id, next: { state: "approved" } } });
    },
  },

  adminMailHold: {
    tier: "super",
    async run({ body, session }) {
      const b = body || {};
      if (b.on === undefined) {
        const hold = await readMailHold();
        const by = hold.updatedBy ? await sql`SELECT name FROM people WHERE username = ${hold.updatedBy}` : [];
        return ok({ hold, updatedByName: by.length && by[0].name ? shownName(by[0].name) : "" });
      }
      if (typeof b.on !== "boolean") return no(MSG.holdOn());
      const was = await readMailHold();
      if (Number(b.expectedVersion) !== was.version) return no(MSG.holdStale());
      const next = { on: b.on, version: was.version + 1, updatedAt: new Date().toISOString(), updatedBy: session.u };
      await kvSet("mail_hold", next);
      return ok({ hold: mailHoldView(next), _log: { target: "mail_hold", prev: { on: was.on }, next: { on: next.on } } });
    },
  },

  /* ---------- adminMailHoldSet · tier `super` ----------
     HOLDING ONE EMAIL, AND LETTING IT GO (MAIL-FLATTEN, 12 November 2026) — Badger SPILL's held mail,
     in Connect's outbox: `hold: true` stamps held_at and the holder on a pending, approved or failed
     email of ANY kind, family kinds included, which no family's pane could do before; every claim
     path leaves a held row where it is. `hold: false` clears the pair and changes nothing else, so a
     released email is re-checked by its family's own rules when the sender next asks, exactly as
     SPILL's release leaves its pre-send checks to run at claim. Sent, sending and removed emails
     cannot be held or released: one already claimed is the sender's to report, and a closed one is
     history. */
  adminMailHoldSet: {
    tier: "super",
    async run({ body, session }) {
      const b = body || {};
      if (typeof b.hold !== "boolean") return no(MSG.holdSet());
      const ids = cleanIds(b.ids);
      if (!ids.length) return no(MSG.none());
      const rows = b.hold
        ? await sql`
            UPDATE mail_outbox SET held_at = NOW(), held_by = ${session.u}
             WHERE id = ANY(${ids}) AND held_at IS NULL AND state IN ('pending', 'approved', 'failed')
            RETURNING id`
        : await sql`
            UPDATE mail_outbox SET held_at = NULL, held_by = ''
             WHERE id = ANY(${ids}) AND held_at IS NOT NULL AND state IN ('pending', 'approved', 'failed')
            RETURNING id`;
      return ok({ changed: rows.length, skipped: ids.length - rows.length,
                  _log: { target: "mail", next: { held: b.hold, changed: rows.length } } });
    },
  },

  /* ---------- adminMailBurst · tier `super` ----------
     THE HELD FOR APPROVAL QUEUE (MAIL-BURST-HOLD, 12 November 2026): the emails the burst hold is
     keeping. held_by is the guard's marker, never a person's address, so a hold a person set by hand
     (adminMailHoldSet) is never in this list and never approved from here. Oldest held first — the
     order they were stopped in. A row carries the facts the decision needs and never the email
     itself; the row's own view on this screen shows the words. */
  adminMailBurst: {
    tier: "super",
    async run() {
      const rows = await sql`
        SELECT o.*, COALESCE(p.name, '') AS name FROM mail_outbox o LEFT JOIN people p ON p.username = o.username
         WHERE o.held_by = ${BURST_BY} AND o.held_at IS NOT NULL AND o.state = 'approved'
         ORDER BY o.held_at, o.id
         LIMIT ${MAIL_PAGE}`;
      /* CF-30 — the total is the queue's own count, not the page's: past MAIL_PAGE held emails the
         page still shows the first page, but the number at its head counts every row waiting. */
      const counted = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox
         WHERE held_by = ${BURST_BY} AND held_at IS NOT NULL AND state = 'approved'`;
      return ok({ total: counted[0].n, emails: rows.map((r) => ({
        id: r.id, code: mailIdOf(r.id), kind: r.kind, username: r.username, to: r.to_addr,
        name: r.name ? shownName(r.name) : "", subject: r.subject || "", state: r.state, heldAt: iso(r.held_at),
      })) });
    },
  },

  /* ---------- adminMailBurstSet · tier `super` ----------
     THE QUEUE'S TWO PRESSES. Approve lets the named emails go: the hold pair is cleared and the row
     is marked `burstOk`, so the sender takes it on its next runs and the guard never holds it again.
     Discard takes them out for good — state `removed`, closed, kept for the twelve months a removed
     email is kept, and never sent. `all: true` names the whole queue at once. An email that left the
     queue between the reading and the press — approved, discarded, or set back for review from the
     Email pane — is skipped and counted, never forced. */
  adminMailBurstSet: {
    tier: "super",
    async run({ body }) {
      const b = body || {};
      const to = String(b.to || "");
      if (to !== "approve" && to !== "discard") return no(MSG.burstSet());
      let ids = cleanIds(b.ids);
      if (b.all === true) {
        const all = await sql`
          SELECT id FROM mail_outbox
           WHERE held_by = ${BURST_BY} AND held_at IS NOT NULL AND state = 'approved'`;
        ids = all.map((r) => r.id);
      }
      if (!ids.length) return no(MSG.none());
      const rows = to === "approve"
        ? await sql`
            UPDATE mail_outbox
               SET held_at = NULL, held_by = '', meta = meta || ${JSON.stringify({ burstOk: true })}::jsonb
             WHERE id = ANY(${ids}) AND held_by = ${BURST_BY} AND held_at IS NOT NULL AND state = 'approved'
            RETURNING id`
        : await sql`
            UPDATE mail_outbox
               SET state = 'removed', closed_at = NOW(), held_at = NULL, held_by = ''
             WHERE id = ANY(${ids}) AND held_by = ${BURST_BY} AND held_at IS NOT NULL AND state = 'approved'
            RETURNING id`;
      return ok({ changed: rows.length, skipped: ids.length - rows.length,
                  _log: { target: "mail", next: { burst: to, changed: rows.length } } });
    },
  },

  /* ---------- adminMailTest · tier `super` ----------
     A TEST GOES TO THE SUPER ADMIN WHO PRESSED, AND TO NOBODY ELSE — the address is the session's own, never one from
     the body. It is the welcome or the announcement exactly as a member would get it, "[Test]" in front of the subject,
     drawn from the settings as saved or, from a settings pop-up, with its unsaved changes over them. Approved at once:
     the press is the review. At most MAIL_TEST_DAY_MAX a day. */
  adminMailTest: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const kind = String(body.kind == null ? "" : body.kind);
      if (MAIL_KINDS.indexOf(kind) === -1) return no(MSG.kind());
      let stored = await storedSettings();
      if (body.settings && typeof body.settings === "object" && Object.keys(body.settings).length) {
        const m = mailMergeSettings(stored, body.settings);
        if (m.problem) return no(MSG.problem(m.problem));
        stored = m.settings;
      }
      const eff = mailEffective(stored);
      const today = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox
         WHERE kind = 'test' AND batch IN ('test-welcome', 'test-announce') AND created_by = ${session.u} AND created_at > NOW() - INTERVAL '1 day'`;
      if (today[0].n >= MAIL_TEST_DAY_MAX) return no(MSG.testLimit());
      const me = (await sql`SELECT username, name FROM people WHERE username = ${session.u}`)[0];
      if (!me || !mailIsAddress(me.username)) return no(MSG.noAddress());
      const out = mailRender(kind, eff, { address: me.username, name: shownName(me.name) }, { test: true });
      const id = "m-" + shortId(12);
      await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, html, body, reply_to, from_name, batch,
                                 created_by, approved_by, approved_at, send_after)
        VALUES (${id}, 'test', ${me.username}, ${me.username}, 'approved', ${out.subject}, ${out.html}, ${out.text},
                ${eff.replyTo}, ${eff.fromName}, ${"test-" + kind}, ${session.u}, ${session.u}, NOW(), NOW())`;
      await wakeMailSender();
      return ok({ id, to: me.username, _log: { target: me.username, next: { kind } } });
    },
  },

  /* ---------- adminVolWordsTest · tier `super` ----------
     A TEST OF ONE VOLUNTEER EMAIL, to the person who pressed and nobody else, adminMailTest's rules and its daily
     count: drawn from a made-up sign-up (volSample) with the words as saved or as the editor has them. It goes as a
     test, from the sender's own account with the directors' address to reply to, and is never a volunteer row. */
  adminVolWordsTest: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const today = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox
         WHERE kind = 'test' AND batch LIKE 'test-vol%' AND created_by = ${session.u} AND created_at > NOW() - INTERVAL '1 day'`;
      if (today[0].n >= MAIL_TEST_DAY_MAX) return no(MSG.testLimit());
      const me = (await sql`SELECT username, name FROM people WHERE username = ${session.u}`)[0];
      if (!me || !mailIsAddress(me.username)) return no(MSG.noAddress());
      const t = await volTestEmail(body, { name: shownName(me.name), address: me.username });
      if (t.error) return no(t.error);
      const kind = String(body.kind);
      const id = "m-" + shortId(12);
      await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, html, body, reply_to, from_name, batch,
                                 created_by, approved_by, approved_at, send_after)
        VALUES (${id}, 'test', ${me.username}, ${me.username}, 'approved', ${t.mail.subject}, ${t.mail.html}, ${t.mail.text},
                ${t.replyTo}, ${t.fromName}, ${"test-" + kind}, ${session.u}, ${session.u}, NOW(), NOW())`;
      await wakeMailSender();
      return ok({ id, to: me.username, _log: { target: me.username, next: { kind } } });
    },
  },

  /* ---------- adminInviteWordsTest · tier `super` ----------
     A TEST OF THE INVITATION OR ITS REMINDER, adminVolWordsTest's rules and its daily count: drawn from a made-up
     invitation (invSample) with the words as saved or as the editor has them, and a button that goes to the
     invitation page with no invitation in it, so a test can never set up an account. Never an invitation row. */
  adminInviteWordsTest: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const today = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox
         WHERE kind = 'test' AND batch LIKE 'test-inv%' AND created_by = ${session.u} AND created_at > NOW() - INTERVAL '1 day'`;
      if (today[0].n >= MAIL_TEST_DAY_MAX) return no(MSG.testLimit());
      const me = (await sql`SELECT username, name FROM people WHERE username = ${session.u}`)[0];
      if (!me || !mailIsAddress(me.username)) return no(MSG.noAddress());
      const t = await invTestEmail(body, { name: shownName(me.name), address: me.username });
      if (t.error) return no(t.error);
      const kind = String(body.kind);
      const id = "m-" + shortId(12);
      await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, html, body, reply_to, from_name, batch,
                                 created_by, approved_by, approved_at, send_after)
        VALUES (${id}, 'test', ${me.username}, ${me.username}, 'approved', ${t.mail.subject}, ${t.mail.html}, ${t.mail.text},
                ${t.replyTo}, ${t.fromName}, ${"test-" + kind}, ${session.u}, ${session.u}, NOW(), NOW())`;
      await wakeMailSender();
      return ok({ id, to: me.username, _log: { target: me.username, next: { kind } } });
    },
  },

  /* ---------- adminExitWordsTest · tier `super` ----------
     A TEST OF THE EXIT SURVEY EMAIL, adminInviteWordsTest's rules and its daily count: drawn from
     the sample in exitcore with the words as saved or as the editor has them, and a button whose
     link carries no survey, so a test can never answer one. Never a survey row. */
  adminExitWordsTest: {
    tier: "super",
    async run({ body, session }) {
      if (!(await isEmailOwner(session.u))) return no(OPENS_MSG.ownerSend());
      const today = await sql`
        SELECT COUNT(*)::int AS n FROM mail_outbox
         WHERE kind = 'test' AND batch = 'test-exit_survey' AND created_by = ${session.u} AND created_at > NOW() - INTERVAL '1 day'`;
      if (today[0].n >= MAIL_TEST_DAY_MAX) return no(MSG.testLimit());
      const me = (await sql`SELECT username, name FROM people WHERE username = ${session.u}`)[0];
      if (!me || !mailIsAddress(me.username)) return no(MSG.noAddress());
      const t = await exitTestEmail(body, { name: shownName(me.name), address: me.username });
      if (t.error) return no(t.error);
      const id = "m-" + shortId(12);
      await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, html, body, reply_to, from_name, batch,
                                 created_by, approved_by, approved_at, send_after)
        VALUES (${id}, 'test', ${me.username}, ${me.username}, 'approved', ${t.mail.subject}, ${t.mail.html}, ${t.mail.text},
                ${t.replyTo}, ${t.fromName}, 'test-exit_survey', ${session.u}, ${session.u}, NOW(), NOW())`;
      await wakeMailSender();
      return ok({ id, to: me.username, _log: { target: me.username, next: { kind: "exit_survey" } } });
    },
  },

  /* ---------- mailTransport · tier `public`, behind MAIL_TRANSPORT_KEY ----------
     THE SENDER'S DOOR. Five operations, one key:
       check      a check-in: which kinds are paused, how many are due, how many claims are unsettled
       claim      up to MAIL_CLAIM_MAX due emails, each now `sending` under one lease; paused kinds are left where
                  they are, and a test is never paused; an email to an account suspended after it was approved waits
                  too, and goes if the account is restored; while the sending hold is on (adminMailHold), or for one
                  email its own hold (adminMailHoldSet), the claim is handed nothing of that kind or that email;
                  and a set that would put more than MAIL_BURST_MAX emails out within MAIL_BURST_WINDOW_MIN
                  minutes is held whole for approval before any of it is handed over (the burst hold, below) —
                  unless the run was woken by the site (via: "wake", sender version 5), when the set is
                  handed over whole and the bypass is beaten and answered (the burst exemption, below)
       result     one email: `sent`, `failed` with Gmail's reason, or `uncertain` — Gmail threw after it may have sent,
                  so the row stays `sending` until the sender has looked in its Sent folder
       unsettled  the claims whose lease ran out without a report, for that look
       report     a failure the sender met, shown on the Email pane
     Every operation stamps lastCheckAt, so a sender that stopped running shows as a check-in getting old. From version
     2 the sender also says which Google account it runs in, its version and Gmail's allowance left today; they are kept
     with the heartbeat, and the account decides whether volunteer email may be handed to it (volMailGate).
     A check that finds nothing due and nothing unsettled leaves a note, and the checks after it are answered from
     that note without waking the database until something is written or comes due (netlify/lib/quiet.mjs). */
  mailTransport: {
    tier: "public",
    async quiet({ body, deploy, token }) {
      if (!transportKeyOk(body) || String(body.op || "") !== "check") return null;
      const who = whoOf(body, new Date().toISOString());
      const mark = await cleanMark("mail-check", who.account + "|" + who.version, deploy, token);
      if (!mark || !mark.reply) return null;
      /* The due count rides the beat (0 here by construction — a check that can rest found nothing due),
         so the wake's drain (netlify/lib/mailwake.mjs) reads one shape from either path. */
      await beat("mail", { ...who, checkOk: true, due: Number(mark.reply.due) || 0 }, mark.pub);
      return ok(mark.reply);
    },
    async run({ body, quiet }) {
      if (!transportKeyOk(body)) return no(MSG.unknown());
      const op = String(body.op || "");
      const now = new Date().toISOString();
      const who = whoOf(body, now);
      const gate = await volMailGate(who);

      if (op === "check") {
        await stampTransport({ lastCheckAt: now, ...who }, true);
        const eff = mailEffective(await kvGet("mail_settings", {}));
        /* THE HOLD (MAIL-FLATTEN): the counts still run — the families' sweeps ride them, so the
           queue stays current while held — but a held check answers that nothing is due, and its
           quiet note carries no nextDue: releasing the hold is a write, and a write spoils the
           note, so nothing needs waking by the clock while the hold stands. */
        const hold = await readMailHold();
        const kinds = mailKindsWhere("mode", "press").filter((k) => k === "test" || !mailPaused(eff, k));
        const due = await sql`
          SELECT COUNT(*)::int AS n FROM mail_outbox o
           WHERE o.state = 'approved' AND o.send_after <= NOW() AND o.kind = ANY(${kinds}) AND o.held_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)`;
        const vol = gate.accountOk ? (await volClaimable(MAIL_CLAIM_MAX)).length : 0;
        const hir = hiringSenderOk(who) ? (await hiringClaimable(MAIL_CLAIM_MAX)).length : 0;
        const rem = invSenderOk(who) ? (await remClaimable(MAIL_CLAIM_MAX)).length : 0;
        const proj = invSenderOk(who) ? (await projClaimable(MAIL_CLAIM_MAX)).length : 0;
        /* CF-19: the freshness BEAT runs on any authenticated sender check-in,
           not only when the sender runs as an approved account — the monthly
           check must not silently stop because the transport's account changed.
           The CLAIM below stays gated: only an approved sender is handed rows. */
        await polBeat();
        /* NC-6: the predicate-gated families are counted in the one aggregate pass
           (mailCheckFamilyCounts above) instead of eleven claimable passes of their own. */
        const fam = invSenderOk(who) ? await mailCheckFamilyCounts()
          : { inv: 0, exit: 0, rpt: 0, prob: 0, kb: 0, pol: 0, pub: 0, pk: 0, onb: 0, ev: 0, evr: 0, rec: 0, total: 0 };
        const open = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE state = 'sending' AND lease_until < NOW()`;
        const reply = { paused: { welcome: mailPaused(eff, "welcome"), announce: mailPaused(eff, "announce") },
                        due: hold.on ? 0 : due[0].n + vol + hir + rem + proj + fam.total, unsettled: open[0].n, held: hold.on,
                        volunteer: { on: gate.on, sending: gate.accountOk, problem: gate.reason } };
        /* a check answered here checks in too, so the public Status page sees every check, not only the quiet ones;
           the due count rides the beat, so the wake's drain (netlify/lib/mailwake.mjs) can stop on a short
           claim by reading Blobs alone — no database statement of its own. */
        const pub = await senderPub(gate);
        const canRest = !reply.due && !reply.unsettled && quiet && quiet.token !== undefined;
        const nextDue = canRest ? (hold.on ? null : await mailNextDue()) : null;
        await stampTransport({ lastCheckAt: now, lastCheckOkAt: now, ...who }, true);
        await beat("mail", { ...who, checkOk: true, due: reply.due }, pub);
        if (canRest) {
          await markClean("mail-check", who.account + "|" + who.version, quiet.token, quiet.deploy, { reply, nextDue, pub });
        }
        return ok(reply);
      }
      if (op === "report") {
        const previous = await transportStatus();
        await stampTransport({ lastCheckAt: now, lastCheckOkAt: previous.lastCheckOkAt, ...who, lastError: plain(body.error, 500), lastErrorAt: now });
        await beat("mail", { ...who, checkOk: false }, "problem");
        return ok();
      }
      if (op === "claim") {
        await stampTransport({ lastCheckAt: now, ...who });
        /* CF-18 — automatic challenge winners settle on this beat, the timer that already runs:
           a challenge whose rule nobody has to run by hand no longer waits for a screen to open. */
        await settleDue();
        const eff = mailEffective(await kvGet("mail_settings", {}));
        const kinds = mailKindsWhere("mode", "press").filter((k) => k === "test" || !mailPaused(eff, k));
        const max = Math.max(0, Math.min(MAIL_CLAIM_MAX, Math.trunc(Number(body.max) || 0)));
        if (!max) return ok({ emails: [] });
        /* THE HOLD (MAIL-FLATTEN): a claim while the hold stands is handed nothing, of any kind —
           Badger SPILL's paused mode, at the one door every kind leaves by. */
        if ((await readMailHold()).on) return ok({ lease: "", emails: [], held: true });
        /* THE BURST HOLD (MAIL-BURST-HOLD, 12 November 2026): with the guard on, the families are
           asked for every email that may go, not just this claim's worth, because the set about to go
           out is the burst to count — a reminder run's whole round, not the first claim of it. With
           the guard off, the asking is exactly what it was. */
        const burst = eff.burstHold !== "off";
        const ask = burst ? 200 : max;
        /* THE BURST EXEMPTION (13 December 2026): whether this run is one the site woke. The word
           is the sender's own, behind the same key as the claim itself — the door already trusts
           that key with the mail; what the exemption adds is a record, so a hold set aside is
           never silent. Anything but the exact word — a hand run's "hand", an older sender's
           silence — leaves the hold standing. */
        const wakeFired = String(body.via || "") === "wake";
        let burstBypassed = 0;
        /* THE VOLUNTEER EMAILS THAT MAY GO, by id: none at all unless the sender runs as directors@ (volMailGate). */
        const volIds = gate.accountOk ? await volClaimable(ask) : [];
        /* THE INVITATION EMAILS THAT MAY GO: from directors@ too, whatever the volunteer switch says (invSenderOk). */
        const invIds = invSenderOk(who) ? await invClaimable(ask) : [];
        const hirIds = hiringSenderOk(who) ? await hiringClaimable(ask) : [];
        const rptIds = invSenderOk(who) ? await rptClaimable(ask) : [];
        const remIds = invSenderOk(who) ? await remClaimable(ask) : [];
        const kbIds = invSenderOk(who) ? await kbClaimable(ask) : [];
        const projIds = invSenderOk(who) ? await projClaimable(ask) : [];
        const pkIds = invSenderOk(who) ? await passkeyClaimable(ask) : [];
        /* THE RECORDS EMAILS THAT MAY GO: from directors@ too; recordsClaimable admits an inactive
           account for exactly one thing, its own deletion notice (the husk rule). */
        const recIds = invSenderOk(who) ? await recordsClaimable(ask) : [];
        const onbIds = invSenderOk(who) ? await onboardingClaimable(ask) : [];
        const evIds = invSenderOk(who) ? await evClaimable(ask) : [];
        const evrIds = invSenderOk(who) ? await evRosterClaimable(ask) : [];
        const probIds = invSenderOk(who) ? await probClaimable(ask) : [];
        await polBeat();
        const polIds = invSenderOk(who) ? await polClaimable(ask) : [];
        const pubIds = invSenderOk(who) ? await pubClaimable(ask) : [];
        /* THE EXIT SURVEY EMAILS THAT MAY GO: from directors@ too, and only while their survey is still open (exitClaimable). */
        const extIds = invSenderOk(who) ? await exitClaimable(ask) : [];
        if (burst) {
          /* THE COUNT, BEFORE ANYTHING GOES OUT: the set this sender may take right now — the Email
             pane's kinds, due and unheld, with the families' own lists — less the emails an approval
             in the queue already let go (meta `burstOk`: they are handed over below, whatever the
             count says). If the set and the window together pass the limit, the whole set is held
             where it stands, each row complete and unchanged, and this claim is handed what is
             left: the approved emails, or nothing. */
          const famIds = [...volIds, ...invIds, ...hirIds, ...rptIds, ...remIds, ...kbIds, ...projIds, ...pkIds, ...onbIds, ...evIds, ...evrIds, ...probIds, ...polIds, ...pubIds, ...extIds, ...recIds];
          const pool = await sql`
            SELECT o.id, o.meta FROM mail_outbox o
             WHERE o.state = 'approved' AND o.send_after <= NOW() AND o.held_at IS NULL
               AND (o.kind = ANY(${kinds}) OR o.id = ANY(${famIds}))
               AND (NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                    OR o.id = ANY(${recIds}))`;
          const fresh = pool.filter((r) => !(r.meta && r.meta.burstOk));
          const window = await burstWindowCount();
          if (fresh.length && window + fresh.length > MAIL_BURST_MAX) {
            if (wakeFired) {
              /* SET ASIDE, AND SAID SO: the whole set is handed over below, and the bypass is
                 beaten (hb/mailburst) and carried in this claim's answer, where the sender's
                 own run log names it. The sends themselves still count in the window for
                 whatever a later, unwoken claim meets — the exemption is from the holding,
                 not from the counting. */
              burstBypassed = fresh.length;
              await beat("mailburst", { bypassed: fresh.length, window, via: "wake" });
            } else {
              const ids = fresh.map((r) => r.id);
              await sql`
                UPDATE mail_outbox SET held_at = NOW(), held_by = ${BURST_BY}
                 WHERE id = ANY(${ids}) AND held_at IS NULL`;
            }
          }
        }
        const lease = randomId(16);
        const rows = await sql`
          UPDATE mail_outbox
             SET state = 'sending', lease = ${lease}, tries = tries + 1,
                 lease_until = NOW() + (${MAIL_LEASE_MIN} || ' minutes')::interval
           WHERE id IN (SELECT o.id FROM mail_outbox o
                         WHERE o.state = 'approved' AND o.send_after <= NOW() AND o.held_at IS NULL
                           AND (o.kind = ANY(${kinds}) OR o.id = ANY(${volIds}) OR o.id = ANY(${invIds}) OR o.id = ANY(${hirIds}) OR o.id = ANY(${rptIds}) OR o.id = ANY(${remIds}) OR o.id = ANY(${kbIds}) OR o.id = ANY(${projIds}) OR o.id = ANY(${pkIds}) OR o.id = ANY(${onbIds}) OR o.id = ANY(${evIds}) OR o.id = ANY(${evrIds}) OR o.id = ANY(${probIds}) OR o.id = ANY(${polIds}) OR o.id = ANY(${pubIds}) OR o.id = ANY(${extIds}) OR o.id = ANY(${recIds}))
                           AND (NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
                                OR o.id = ANY(${recIds}))
                         ORDER BY o.send_after, o.approved_at, o.id
                         LIMIT ${max}
                         FOR UPDATE OF o SKIP LOCKED)
             AND state = 'approved'
          RETURNING id, kind, username, to_addr, subject, html, body, reply_to, from_name, send_id, ref_event, ref_signup, ref_invite, meta`;
        /* A PRESS-KIND EMAIL IS RE-ADDRESSED BEFORE IT IS HANDED OVER: its row's username is the
           person's sign-in address as it stands now, so an address changed between approval and
           this claim — a "morning" send is where the gap lives — is followed, not the address
           frozen at the press. */
        const reAddr = rows.filter((r) => kinds.indexOf(r.kind) !== -1 && r.username && r.username !== r.to_addr && mailIsAddress(r.username));
        if (reAddr.length) {
          await sql`UPDATE mail_outbox SET to_addr = username WHERE id = ANY(${reAddr.map((r) => r.id)})`;
          for (const r of reAddr) r.to_addr = r.username;
        }
        /* A volunteer email is drawn now, from the sign-up as it stands, and one that stopped being true is taken out. */
        const drawn = await volRenderClaimed(rows.filter((r) => String(r.kind).slice(0, 4) === "vol_"), lease);
        /* A roster email the same: drawn now, from the event's sign-ups as they stand. */
        const drawnR = await evRosterRenderClaimed(rows.filter((r) => r.kind === EV_ROSTER_KIND), lease);
        /* THE PICTURE IS ADDED HERE, AND ONLY HERE — addendum 14, his ruling of 16 October 2026, which REVERSES commit
           5dde8ca ("No tracking picture") for every email Connect sends from now on. Each email of a registered send
           gets a code made for it alone, in the copy handed to the sender: the stored row above keeps the email as it
           was approved, so no row ever holds an address beside a code. A test has no send and no picture. */
        const sendIds = [...new Set(rows.map((r) => r.send_id).filter(Boolean))];
        const types = new Map(sendIds.length
          ? (await sql`SELECT id, type FROM email_sends WHERE id = ANY(${sendIds})`).map((x) => [x.id, x.type]) : []);
        const issued = {};
        const emails = rows.filter((r) => (String(r.kind).slice(0, 4) !== "vol_" || drawn.has(r.id)) && (r.kind !== EV_ROSTER_KIND || drawnR.has(r.id))).map((r) => {
          const type = r.send_id ? types.get(r.send_id) : null;
          if (type) issued[r.send_id] = (issued[r.send_id] || 0) + 1;
          const v = drawn.get(r.id) || drawnR.get(r.id);
          /* Every kind carries its Email ID, in this copy only, like the picture (mailWithId). */
          const w = v ? mailWithId(v.html, v.body, r.id) : mailWithId(r.html, r.body, r.id);
          /* `from` only on a volunteer or invitation email: the sender (version 2) sends it from that account and no
             alias. Neither carries the open-count picture (docs/VOLUNTEER-SIGNUPS.md asks the question for both). */
          if (v) return { id: r.id, lease, to: r.to_addr, subject: v.subject, html: w.html, body: w.body,
                          replyTo: r.reply_to, fromName: r.from_name, from: r.reply_to, claimedAt: now };
          if (["inv_", "hir_", "rpt_", "rem_", "ev_", "pub_", "prob"].includes(String(r.kind).slice(0, 4))) return { id: r.id, lease, to: r.to_addr, subject: r.subject, html: w.html,
                          body: w.body, replyTo: r.reply_to, fromName: r.from_name, from: r.reply_to, claimedAt: now };
          return { id: r.id, lease, to: r.to_addr, subject: r.subject,
                   html: type ? mailWithPicture(w.html, pictureFor(type, r.send_id)) : w.html, body: w.body,
                   replyTo: r.reply_to, fromName: r.from_name, claimedAt: now };
        });
        await countIssued(issued);
        return ok({ lease, emails, ...(burstBypassed ? { burstBypassed } : {}) });
      }
      if (op === "result") {
        await stampTransport({ lastCheckAt: now, ...who });
        const id = String(body.id || "");
        const lease = String(body.lease || "").slice(0, 64);
        const outcome = String(body.outcome || "");
        if (!ID_RE.test(id) || !lease) return no(MSG.none());
        if (outcome === "sent") {
          /* A SEND LANDS WHATEVER HAS HAPPENED TO THE ROW SINCE, so long as the lease is the one it was claimed under:
             the email went, and the list has to say so even if a stalled claim was marked failed meanwhile. */
          const rows = await sql`
            UPDATE mail_outbox SET state = 'sent', sent_at = COALESCE(sent_at, NOW()), closed_at = NOW(), error = '',
                   html = CASE WHEN left(kind, 4) IN ('inv_', 'hir_', 'rem_') THEN '' ELSE html END,
                   body = CASE WHEN left(kind, 4) IN ('inv_', 'hir_', 'rem_') THEN '' ELSE body END
             WHERE id = ${id} AND lease = ${lease} AND state <> 'sent'
            RETURNING id, send_id`;
          /* One more person the send reached (addendum 14): counted once, on the report that first marks it sent. */
          if (rows.length) await countSent(rows[0].send_id);
          /* Keep the last reported error as dated history. Only an accepted send result supersedes delivery uncertainty;
             a repeated result changes neither the successful-send time nor the error history. */
          if (rows.length) await stampTransport({ lastSendAt: now, ...who });
          return ok({ recorded: rows.length > 0 });
        }
        if (outcome === "failed") {
          const raw = plain(body.error, 500);
          const why = raw || MSG.notFound();
          /* AN EMAIL GMAIL REFUSED FOR A REASON THAT MAY PASS goes back in the queue, a little later per try and
             due again within half an hour every time (MAIL_RETRY_STEP_MIN, MAIL_RETRY_CAP_MIN; PLAT-C3), until
             VOL_MAX_TRIES — for EVERY family (CF-37, 21 November 2026). The rule used to name seven prefixes,
             and the families outside it — the policy freshness alerts, the passkey notes and the project
             assignment, review and decision mail — had a failed send as final: no retry, no re-queue (their
             dedupe keys and one-time acts saw to that), and no screen offering a way back. A refusal about the
             address, or one the sender could not find in its Sent folder (no reason given: it may have gone),
             still stays failed for a person to decide, and adminMailRequeue above is that person's way back
             for the families the pane's own press path does not carry. */
          const retry = !!raw && !/invalid|not a valid|no recipient|address/i.test(raw);
          const rows = await sql`
            UPDATE mail_outbox
               SET state = CASE WHEN ${retry} AND tries < ${VOL_MAX_TRIES} THEN 'approved' ELSE 'failed' END,
                   send_after = CASE WHEN ${retry} AND tries < ${VOL_MAX_TRIES}
                                     THEN NOW() + make_interval(mins => LEAST(tries * ${MAIL_RETRY_STEP_MIN}::int, ${MAIL_RETRY_CAP_MIN}::int)) ELSE send_after END,
                   error = ${why}
             WHERE id = ${id} AND lease = ${lease} AND state = 'sending'
            RETURNING id`;
          return ok({ recorded: rows.length > 0 });
        }
        if (outcome === "uncertain") {
          /* TWO REPORTS WEAR THIS WORD, and the lease tells them apart (Q-1309, 13 December 2026). One comes
             straight from send_(): Gmail threw something that was not a refusal, the email may have gone, and the
             claim still stands — the row stays `sending` with the reason, and the settle below resolves it. The
             other is the settle's own verdict (sender version 5): the lease has already run out, the sender
             looked in the Sent folder and did not find the email — but a search that misses is not proof the
             email did not go, so the row is NOT failed (a failed row is offered Try Again, and a second send is
             the harm). It moves to its own state, `uncertain`, with the not-in-sent words a failed settle used
             to carry: out of the claim, out of the unsettled list, out of every retry — a person checks it.
             A `sent` report under the same lease still lands on an uncertain row, so the truth can arrive late. */
          const raw = plain(body.error, 500);
          const rows = await sql`
            UPDATE mail_outbox
               SET state = CASE WHEN lease_until < NOW() THEN 'uncertain' ELSE state END,
                   error = CASE WHEN lease_until < NOW() THEN ${raw || MSG.notFound()} ELSE ${raw} END
             WHERE id = ${id} AND lease = ${lease} AND state = 'sending'
            RETURNING id`;
          return ok({ recorded: rows.length > 0 });
        }
        return no(MSG.unknown());
      }
      if (op === "unsettled") {
        await stampTransport({ lastCheckAt: now, ...who });
        const rows = await sql`
          SELECT id, lease, to_addr, subject, lease_until FROM mail_outbox
           WHERE state = 'sending' AND lease_until < NOW() AND (left(kind,4) <> 'hir_' OR ${hiringSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'rpt_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'rem_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'ev_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'prob' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'kb_a' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'proj' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'pol_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'pub_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'onb_' OR ${invSenderOk(who)}::boolean)
             AND (left(kind,4) <> 'exit' OR ${invSenderOk(who)}::boolean)
           ORDER BY lease_until, id
           LIMIT 20`;
        return ok({ emails: rows.map((r) => ({
          id: r.id, lease: r.lease, to: r.to_addr, subject: r.subject,
          claimedAt: new Date(new Date(r.lease_until).getTime() - MAIL_LEASE_MIN * 60000).toISOString() })) });
      }
      return no(MSG.unknown());
    },
  },
};
