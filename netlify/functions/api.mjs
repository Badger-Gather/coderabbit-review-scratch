/* POST /api — the action router.
 *
 * Same JSON contract the Apps Script backend answered: the body is
 * `{ action, ...payload }` and the reply is `{ ok: true, ... }` or
 * `{ ok: false, error, auth? }`. That contract is why this is a migration and not a
 * rewrite: app.js, the Mock inside it, and gates/parity.mjs all survive unchanged.
 *
 * What is different, and deliberately so:
 *
 *   Every action declares its tier in ROUTES below, and membership of that table IS
 *   enforced — an action not in it is refused with "Unknown action."
 *
 *   CLOSED 31 July 2026, and the history is worth keeping because the hole was invisible
 *   for exactly as long as the comment claimed it was shut.
 *
 *   The claim was that an action WITHOUT a tier "is a syntax error here, not a review
 *   miss". It never was. `{ run() {} }` with no tier is a perfectly valid object literal,
 *   and the dispatch below used to treat it as admin-equivalent because it failed every
 *   `!==` test in turn — safe against `public` and `user`, and FAIL-OPEN against the two
 *   strictest tiers. `tier: "supper"` never met the super check; `tier: "aera"` skipped
 *   the directorate scoping entirely. Proved on a running server on 31 July 2026, not
 *   argued from source: one letter changed on `adminSaveEventTaxonomies` and a plain
 *   non-super director saved it, `{"ok":true}`.
 *
 *   Now it IS structural. `assertTiers()` runs once at module load and THROWS if any
 *   route declares a tier outside TIERS, or declares none at all. A misspelt tier stops
 *   the function from starting instead of quietly widening who may call it — the failure
 *   is loud, immediate, and impossible to deploy past, because a deploy that cannot boot
 *   is a deploy that never replaces the working one. Fail to start beats fail open.
 *
 *   The rule this closes, in general form: a check that reports a problem can be skipped,
 *   ignored or read as clean when it did not run. A check that refuses to let the program
 *   exist cannot. Where the cost is one throw at load, prefer the second.
 *
 *   The session is an httpOnly cookie, not a value the page holds. Same origin as the
 *   site, so there is no CORS and nothing to preflight.
 */

import {
  SESSION_COOKIE, LEGACY_SESSION_COOKIE, LOCKOUT_WINDOW_MIN,
  createSession, readSession, endSession, sessionCookie, readCookie,
  verifyPassword, setOwnPassword, makeCredential, sameHash,
  isLockedOut, lockoutCounts, LOCKOUT_FAILURES, LOCKOUT_IP_FAILURES, CAPTCHA_FAILURES,
  logSignin, resolveUsername, aliasesFor, geoFrom, geoGate,
} from "../lib/auth.mjs";
import { verifyCaptcha } from "../lib/captcha.mjs";
import { sql, trackWrites, writesSeen, statementCount, resetStatementCount, asMaintenance, statementsAsked, statementsAnswered } from "../lib/db.mjs";
import { activity, markActivity, assertWithoutDatabase, noteDatabaseAnswered, noteDatabaseDown, websiteWaitMs } from "../lib/quiet.mjs";
/* THE WARM HOLD FOR SHARED READS, 8 December 2026 — netlify/lib/warmhold.mjs holds the
   shared datasets boot composes (and the stamps it checks them against) in one published-
   store note, refreshed at most hourly and emptied by every save, so a page load inside
   the hour after any visit need not wake the database for content everybody shares.
   Personal reads — `me`, and `directory` with its per-reader filtering — are not held and
   stay live; warmhold.mjs's header carries the list and the reasons. */
import { sharedState, sharedRow, sharedStamp } from "../lib/warmhold.mjs";
import { idemKeyFor, firstReply, rememberReply } from "../lib/idem.mjs";
import { deepPrototypeKey, unsafeKeyMessage } from "../lib/safekey.mjs";
import { checkRate, checkCspReport, assertRateExemptions, checkLoginFlood, checkForgetFlood, LOGIN_FLOOD_MSG, serviceBucket, assertServiceBuckets } from "../lib/ratelimit.mjs";
/* The proofs the six server buckets are earned by, asked before the database (XSEC-3; the PROOFS map below). */
import { spillSigned } from "../lib/spill-service.mjs";
import { publicSigned } from "../lib/public-service.mjs";
import * as editlog from "../lib/editlog.mjs";
import { cleanElogRules } from "../lib/elogview.mjs";
import { kvGet, kvSet, kvDel, AREA_IDS, areaOf, randomId, acadYear, shownName, isSuperTier } from "../lib/store.mjs";
import { itemsFor, notesFor } from "../lib/progress.mjs";
import { assertGrants, actionsFor, grantsOf } from "../lib/grants.mjs";
import { PRE_ACCEPTANCE_OK, MUST_CHANGE_OK, accepts, acceptedVersionOf,
         currentNoticeVersion } from "../lib/notice.mjs";
import { contentRoutes } from "../actions/content.mjs";
import { peopleRoutes } from "../actions/people.mjs";
import { filesRoutes } from "../actions/files.mjs";
import { trainingRoutes } from "../actions/training.mjs";
import { eventRoutes } from "../actions/events.mjs";
/* WHO PRESSED WHAT — the four acts his instruction of 16 September 2026 put on the record, and
   the whole of the override to iron rule 5. That file's header carries his words and the line
   the override does not cross. */
import { usageRoutes, rowsFor as usageRowsFor, isConcernOwner, concernOwner,
         CONCERN_KINDS } from "../actions/usage.mjs";
/* THE CREDIT LOG, 8 December 2026 — every firing that can use credits, written down for
   the owner (netlify/lib/creditlog.mjs writes, netlify/actions/creditlog.mjs is the one
   reader). dispatch records at the four points where a firing's cost is known. */
import { recordFiring } from "../lib/creditlog.mjs";
import { creditLogRoutes, isCreditLogOwner } from "../actions/creditlog.mjs";
/* STAFF GOALS — migration 016, 2 October 2026. `goalsSettingsFor` is read by `boot` below, beside
   `module_visibility` and for the same reason: it decides what a member is OFFERED on the page
   being painted right now. That file's header carries the rulings and the line the hidden half
   does not cross. */
import { goalRoutes, goalsSettingsFor } from "../actions/goals.mjs";
import { newsletterRoutes, ingestKeyOk } from "../actions/newsletters.mjs";
/* THE PEOPLE QUIZ — migration 019, 3 October 2026. That file's header carries his ruling that
   widened iron rule 9 for it, and the line it does not cross. */
import { peopleQuizRoutes } from "../actions/peoplequiz.mjs";
import { compassRoutes } from "../actions/compass.mjs";
import { rewardsRoutes } from "../actions/rewards.mjs";
import { recognitionRoutes } from "../actions/recognition.mjs";
import { orgRoutes } from "../actions/org.mjs";
/* ISSUE REPORTS — migration 025, 7 October 2026 (REPORTS-7OCT). That file's header carries his message and answers. */
import { reportRoutes } from "../actions/reports.mjs";
/* RESOURCE SUGGESTIONS — migration 033, 20 October 2026 (SUGGEST-20OCT). That file's header carries his message. */
import { suggestionRoutes } from "../actions/suggestions.mjs";
import { recordsRoutes } from "../actions/records.mjs";
import { reportAlertRoutes } from "../actions/reportalerts.mjs";
import { problemRoutes, recordProblem } from "../actions/problems.mjs";
import { reminderRoutes } from "../actions/reminders.mjs";
/* THE SAFETY EXIT — 12 November 2026 (CONNECT-SAFETY-EXIT). `seDestination` is read by `boot` below, beside
   `goalsSettingsFor` and for the same reason: it decides what the page being painted right now offers — the
   address the header's Safety Exit leaves for. That file's header carries the rules, including the one that
   pressing the exit calls nothing at all. */
import { safetyExitRoutes, seDestination } from "../actions/safetyexit.mjs";
/* THE INTRANET'S EMAIL — migration 026, 8 October 2026 (WELCOME-EMAIL). That file's header carries his request. */
import { mailRoutes, transportKeyOk } from "../actions/mail.mjs";
import { primeSrvText, primeSrvTextQuiet, fmtSrv } from "../lib/srvtext.mjs";
/* Server text a member reads, registered so the copy sheet carries it (the reminders pattern):
   fmt is fmtSrv — a wording saved in the portal wins over the built-in below. */
const fmt = fmtSrv;
/* BADGER SPILL — migration 027, landed 9 October 2026 (SPILL-INTRANET): sign-in through the intranet, the account feed,
   the approved resource export and the SPILL training sessions (netlify/actions/spill.mjs; contract:
   docs/contracts/INTRANET-API.md in the badger-spill repository). Nine of its thirteen actions are server-to-server and
   carry their own lock in netlify/lib/spill-service.mjs. */
import { spillRoutes } from "../actions/spill.mjs";
/* THE PUBLIC WEBSITE — 20 October 2026: badgersupports.org reads the events and resources a director made public,
   server to server, behind its own lock in netlify/lib/public-service.mjs. */
import { publicRoutes, teamPhoto } from "../actions/public.mjs";
/* EMAIL OPEN COUNTS — migration 030, 16 October 2026 (addendum 14): the newsletter's two calls, the Email Opens
   dashboard, the Email Senders list, and the picture itself at /o/. The carve-out from iron rule 5 is written at the top
   of netlify/actions/opens.mjs; it reverses commit 5dde8ca's "No tracking picture". */
import { opensRoutes, openPicture, keyOk as sendsKeyOk } from "../actions/opens.mjs";
/* VOLUNTEER SIGN-UPS — migration 031, 19 October 2026: an event's own sign-up with roles and shifts, its emails from
   directors@badgersupports.org, the staffing view, the backup workbook's door and the count of events per person. That
   file's header carries his request; the rules both halves share are netlify/lib/volcore.mjs. */
import { volunteerRoutes, backupKeyOk as volBackupKeyOk } from "../actions/volunteer.mjs";
/* DROPDOWN OPTIONS — 20 October 2026: the answers a roster field's list offers, kept in one kv key and changed in
   Admin → Dropdown Options. What a list is lives in netlify/lib/choices.mjs. */
import { choicesRoutes } from "../actions/choices.mjs";
/* ACCOUNT INVITATIONS — 21 October 2026 (INVITE-21OCT), and the sending rule of 23 October 2026: a director sends a
   link, the person fills in their own details and chooses a password, and only then is an account made. The rules both
   halves share are netlify/lib/invitecore.mjs; the person's page is repo/invite.html. */
import { inviteRoutes, finishInvite } from "../actions/invites.mjs";
/* EXIT SURVEY — 29 November 2026: the two new account statuses live in netlify/actions/people.mjs
   (adminSetExitStatus); sending, the person's public page actions and the answers live in
   netlify/actions/exitsurvey.mjs; the shared rules are netlify/lib/exitcore.mjs. */
import { exitSurveyRoutes } from "../actions/exitsurvey.mjs";
import { hiringRoutes } from "../actions/hiring.mjs";
import { joiningRoutes } from "../actions/joining.mjs";
import { onboardingRoutes } from "../actions/onboarding.mjs";
import { rrrRoutes } from "../actions/rrr.mjs";
import { formSyncRoutes } from "../actions/formsync.mjs";
/* GOOGLE-FIRST SIGN-IN, 30 October 2026 (QUEUE.md GOOGLE-SIGNIN): signinConfig, googleStart, the Sign-In Settings pane
   and the two signed quote reads; googleCallback answers GET /api/google/callback, the address Google sends the browser
   back to. The rules are netlify/lib/google-auth.mjs. */
import { signinRoutes, googleCallback } from "../actions/signin.mjs";
import { setupRoutes } from "../actions/setup.mjs";
import { centreRoutes } from "../actions/centre.mjs";
import { centreDisabled, centrePinnedKey } from "../lib/centre-service.mjs";
/* The centre door's own actions: exempt from the centre-disable gate below, as the setup work is exempt from the setup gate — reinstatement arrives through this door. */
const CENTRE_ACTIONS = new Set(["centreStatus", "centreDisable", "centreReinstate"]);
import { instanceLive, operatorAccount, namedAccount, SETUP_OK, SETUP_PUBLIC_NAMED, SETUP_PUBLIC_REFUSED, SETUP_NOT_OPEN, CENTRE_DISABLED_OPERATOR_OK, CENTRE_DISABLED_PUBLIC_REFUSED } from "../lib/setup.mjs";
/* NATIVE PASSKEYS, 13 November 2026 (QUEUE.md PASSKEYS): the WebAuthn ceremonies and their
   actions — passkeyRegisterOptions, passkeyRegisterFinish, passkeyAuthOptions, passkeyAuthFinish,
   myPasskeys, passkeyRemove — all POST actions on /api like every other; there is no callback
   address, because the ceremonies never leave Connect's own pages. netlify/actions/passkeys.mjs
   holds them; netlify/lib/webauthn.mjs holds the verification. */
import { passkeyRoutes, queuePasskeyNote, queuePasskeyNoteOrRecord } from "../actions/passkeys.mjs";
/* VIEW AS, 23 November 2026: an admin sees Connect exactly as one member sees it, read-only,
   starting only behind the fresh-proof pop-up (his ruling). netlify/actions/viewas.mjs holds
   the two doors; netlify/lib/viewas.mjs holds the record and the rules; the guard itself is
   in netlify/lib/db.mjs, where every statement passes. The swap is in dispatch() below. */
import { viewAsRoutes } from "../actions/viewas.mjs";
import { liveView, endView as endViewRecord, sessionForPerson, personRow, VIEW_AS_READ_ONLY } from "../lib/viewas.mjs";
/* PUBLIC STATUS AND PRIVATE HEALTH: publicStatus (the signed-out Status page, repo/status.html, answered without the
   database) and adminHealth (Admin › Maintenance › Health). netlify/actions/health.mjs holds the boundary. */
import { healthRoutes } from "../actions/health.mjs";
import { projectRoutes } from "../actions/projects.mjs";
import { queueCountsRoutes } from "../actions/queuecounts.mjs";
import { emailCheckRoutes } from "../actions/emailcheck.mjs";
/* THE POLICY INDEX (POLICY-INDEX, 14 November 2026): the register of our own governing
   documents and the external rules that bind us, under Executive. netlify/actions/policies.mjs
   holds the doors; netlify/lib/policies.mjs holds the one rule set they share. */
import { policyRoutes } from "../actions/policies.mjs";
import { foodOrderRoutes } from "../actions/foodorders.mjs";
/* CALLER IDENTIFICATION, 11 December 2026: which script called, by ID — the log of
   proven timer/service calls (netlify/lib/callerlog.mjs), kept for one account. */
import { callerLogRoutes, isCallerLogOwner } from "../actions/callerlog.mjs";
import { identify as identifyCaller, recordCaller, recordGuardRefusal, SCRIPT_ONLY_DOORS } from "../lib/callerlog.mjs";
/* THE DATABASE-AWAKE GUARD (13 December 2026, netlify/lib/awakeguard.mjs): a guarded
   timer/service caller's budget of database episodes, counted in Blobs and enforced
   below, between the quiet answer and the spending ceiling. */
import { guardedDoor, guardProceed, guardAnswer } from "../lib/awakeguard.mjs";
import { CALLBACK_PATH as GOOGLE_CALLBACK_PATH, googleAvailable } from "../lib/google-auth.mjs";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

/* TWO ADDRESSES, ONE FUNCTION. /api is every action; /o/* is the open-count picture (addendum 14), answered by the GET
   branch at the top of dispatch() before anything reads the request. */
export const config = { path: ["/api", "/o/*", "/p/*", "/api/google/callback"] };

/* ---------- the request id ----------
 * ERR-002, 3 September 2026. A member who sees a failure has nothing to quote and the
 * server log has nothing to search on, so "the site broke" and the line that recorded it
 * are two facts nobody can join up. One short id per request closes that: it goes out on
 * every response as `x-request-id`, the client keeps the last one and prints it under a
 * crash as "Reference: …", and every console.error the router writes carries it in front.
 *
 * AsyncLocalStorage, not a module variable — the same reason lib/db.mjs gives for
 * trackWrites(): one function instance can be handling more than one request, and a module
 * counter would hand request A's id to request B's reply.
 *
 * SIX HEX CHARACTERS. It is quoted out loud and typed into a search box by a person, not
 * parsed by anything, and it only has to be unique among the requests in one log window.
 * Nothing is derived from it: it is not a session, not a token, and carries no account. */
const REQUEST_ID = new AsyncLocalStorage();
const mintRequestId = () => crypto.randomBytes(3).toString("hex");
const requestId = () => REQUEST_ID.getStore() || "";

/* ---------- wording ----------
   Carried across from the retired Apps Script backend verbatim. A migration that changes what the screen says is
   a migration you cannot tell apart from a bug. */
/* CON-04, 30 November 2026 — the CAPTCHA gate's own sentence, kept out of MSG because it is
   registered server text (srv:auth:captcha-failed), read through fmt at the moment of the
   refusal. Until now a refusal at the gate answered badLogin, so a member whose password was
   RIGHT was told it was wrong whenever the check itself failed (a blocked script, Cloudflare
   down, our secret refused). The gate refuses before the password is looked at, so this
   sentence is said knowing nothing about the password: it cannot leak whether the password
   or the account is real — the count that arms the gate is keyed on the address as typed,
   and an address that does not exist reaches the gate on the same schedule (F3 holds). It
   names the staffed way through: a Student Director reset, the route the form's own
   "Forgot your password?" line names. */
const captchaFailedText = () => fmt("srv:auth:captcha-failed", "The verification check didn't go through, so your password wasn't checked. Try the check again, or ask a Student Director to reset your password — email directors@badgersupports.org.");
/* KEYED, 10 December 2026 (Connect audit set F3, gap G-B2). These refusals are among the
   most-read server sentences on the site and stood unkeyed in this table. Each entry is now
   a getter that reads its srv: key through fmt at the moment of the refusal — a getter,
   not a plain fmt call, because this table is evaluated at module load, before
   primeSrvText() has read the saved wordings, and a value captured then could never be
   edited. The built-in wording of every entry is byte-identical to what stood here. */
const MSG = {
  get badLogin()   { return fmt("srv:auth:bad-login", "Incorrect email or password."); },
  get inactive()   { return fmt("srv:auth:inactive", "This account is inactive. Contact a director."); },
  get sessionEnd() { return fmt("srv:auth:session-end", "Your session ended. Sign in to continue."); },
  get directors()  { return fmt("srv:auth:directors-only", "This page is for directors."); },
  get superOnly()  { return fmt("srv:auth:super-only", "This is a super admin job."); },
  get unknown()    { return fmt("srv:auth:unknown", "Unknown action."); },
  get failed()     { return fmt("srv:auth:failed", "Something went wrong. Try again."); },
  get wrongNow()   { return fmt("srv:auth:wrong-now", "Current password is incorrect."); },
  get locked()     { return fmt("srv:auth:locked", "Too many sign-in attempts. Wait {n} minutes and try again.", { n: LOCKOUT_WINDOW_MIN }); },
  /* SEC-002 — the network's ceiling, not the address's. Same shape as `locked` above and a
     different sentence, because they are different refusals with different ways out: this one
     is about everybody behind one address and lifts in under a minute. Declared in
     netlify/lib/ratelimit.mjs beside the number it enforces. */
  /* the flood sentence is keyed at its source (netlify/lib/ratelimit.mjs, srv:auth:net-flood);
     this entry keeps the delegation so the two readers can never drift apart */
  get netFlood()   { return fmt("srv:auth:net-flood", LOGIN_FLOOD_MSG); },
  get geo()        { return fmt("srv:auth:geo-us-only", "Sign-in is available only from within the United States. If you're traveling, contact a director."); },
  get accept()     { return fmt("srv:auth:accept-notice", "Please read and agree to the privacy notice and terms before continuing."); },
  /* SEC-003 — see BODY_MAX_BYTES below. Failed action, then the way out, and it names the one
     thing a member is realistically holding when they meet it. */
  get tooBig()     { return fmt("srv:auth:too-big", "That was too large to send. If you were adding a photo, try a smaller one."); },
  /* SEC-CSRF — see fromAnotherSite() below. Almost nobody will read this: a page on another
     site cannot read this reply, because nothing here sends a CORS header. It is written for
     the one person who WILL — somebody whose browser or extension has rewritten the headers
     on a request they made themselves. */
  get crossSite()  { return fmt("srv:auth:cross-site", "That did not come from this site, so nothing was done. Open Connect and try again."); },
  /* SETUP (multi-organisation Phase 3) — a closed instance's refusal, declared in
     netlify/lib/setup.mjs beside the gate that gives it, so the sentence and the rule
     cannot drift apart. Carries the `setup: true` flag, like the notice gate's
     `accept: true`, so the client can send the operator to the setup pane. */
  /* keyed at its source (netlify/lib/setup.mjs, srv:setup:not-open); delegated as above */
  get notOpen()    { return fmt("srv:setup:not-open", SETUP_NOT_OPEN); },
};

/* ---------- what a content-policy report is allowed to write ----------
 *
 * R-11 — see the branch in `dispatch` for why this exists at all. Two wire shapes, because two
 * generations of the standard are in the field and a site that reads only one silently keeps
 * half the reports out of its own log:
 *   `application/csp-report`      { "csp-report": { "violated-directive", "blocked-uri", … } }
 *   `application/reports+json`    [ { "type": "csp-violation", "body": { "effectiveDirective",
 *                                    "blockedURL", "documentURL" }, … } ]
 * A body that is neither, or is not JSON at all, produces ONE line saying so and nothing off the
 * body — a malformed report is still worth knowing about and is not worth quoting.
 *
 * TWO KILOBYTES, AND IT IS THE LINE THAT IS CAPPED, not the body. A blocked URI can be a data:
 * URL the length of an image, and a log line that long is a log nobody can read. Truncated, with
 * an ellipsis, so a reader can see that it was.
 *
 * AT MOST FIVE LINES from one request. The reports+json shape is an ARRAY, and a page that
 * violates a policy in a loop can put hundreds in one POST.
 *
 * AND NOBODY CAN FORGE A LINE — R-11b, 4 September 2026, contract rule 10, the preflight
 * review's finding 19. This branch sits before any route or tier lookup and `fromAnotherSite()`
 * allows a request that sends neither Origin nor Sec-Fetch-Site, which is exactly the curl case,
 * so ANY unauthenticated caller reaches it. The three values below come straight off that body
 * and were interpolated raw, one `console.error` per line, into the log netlify.toml tells
 * operators to read ("deploy, leave it a week, read the reports"). Reproduced before the fix:
 *
 *   curl -H 'Content-Type: application/csp-report' --data-binary
 *     '[{"csp-report":{"blocked-uri":"x\ncsp: directive=script-src blocked=https://evil.example
 *      page=https://home.badgersupports.org/"}}]'
 *
 * printed TWO lines, the second indistinguishable from a genuine report. So every value is now
 * both ESCAPED and SHAPED, and the two do different jobs:
 *
 *   escaped   every C0 and C1 control character, DEL, and U+2028/U+2029 — the two Unicode
 *             characters a log viewer or a JS parser also treats as line terminators — become a
 *             visible `\n`, `\t` or `\uXXXX`. A value can no longer contain a line ending, so a
 *             report can no longer become two entries. Backslash and quote are escaped too, or
 *             the escaping itself could be escaped out of.
 *   shaped    each value is wrapped in quotes, so text that LOOKS like a log prefix is visibly
 *             inside a value rather than at the start of an entry. `directive="…"
 *             blocked="…" page="…"` — three quoted fields, always, and gates/security.mjs
 *             asserts that exact shape against a body carrying a forged prefix.
 *
 * CAPPED PER FIELD, NOT ONLY PER LINE, and the cap is applied while the escaped text is being
 * BUILT rather than by slicing it afterwards: a slice can cut an escape in half and leave a
 * dangling backslash that eats the closing quote. 600 characters each — three fields plus their
 * labels and quotes is at most 1,831, so the line cap below is a backstop that the field caps
 * already make unreachable, and it is kept because the day somebody adds a fourth field is the
 * day it stops being unreachable. */
const POLICY_LINE_MAX = 2048;
const POLICY_REPORTS_MAX = 5;
const POLICY_FIELD_MAX = 600;
const LOG_ESCAPES = { "\\": "\\\\", "\"": "\\\"", "\n": "\\n", "\r": "\\r", "\t": "\\t" };
/* Every C0 control (\u0000-\u001F, which is where \n and \r live), DEL and the C1 block, and the
   two Unicode line separators — written as escapes, because a literal control character in a
   source file is invisible to the person reading it. */
const LOG_CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;
function logValue(v) {
  const raw = v === null || v === undefined ? "" : String(v);
  let out = "";
  let cut = false;
  /* By code point, so a surrogate pair is never split in half by the cap. */
  for (const ch of raw) {
    const piece = LOG_ESCAPES[ch] ||
      (LOG_CONTROL.test(ch) ? "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0") : ch);
    if (out.length + piece.length > POLICY_FIELD_MAX) { cut = true; break; }
    out += piece;
  }
  return "\"" + out + (cut ? "\u2026" : "") + "\"";
}
function policyReportLines(raw) {
  let parsed;
  try { parsed = JSON.parse(String(raw || "")); } catch { return ["unreadable report body"]; }
  const rows = Array.isArray(parsed) ? parsed
    : (parsed && parsed["csp-report"]) ? [parsed]
    : [parsed];
  const out = [];
  for (const row of rows.slice(0, POLICY_REPORTS_MAX)) {
    const r = (row && (row["csp-report"] || row.body)) || row || {};
    const directive = r["violated-directive"] || r["effective-directive"] || r.effectiveDirective || "";
    const blocked = r["blocked-uri"] || r.blockedURL || "";
    const where = r["document-uri"] || r.documentURL || "";
    const line = `directive=${logValue(directive)} blocked=${logValue(blocked)} page=${logValue(where)}`;
    out.push(line.length > POLICY_LINE_MAX ? line.slice(0, POLICY_LINE_MAX - 1) + "\u2026" : line);
  }
  return out.length ? out : ["report carried no violation"];
}

/* ---------- a request from another site ----------
 *
 * SEC-CSRF, 3 September 2026. `/api` takes `text/plain`, which is one of the three content
 * types a form can post cross-site without a preflight, and it checked neither `Origin` nor
 * `Sec-Fetch-Site`. The session cookie is `SameSite=Lax`, which already stops a browser
 * attaching it to a cross-site POST — so this was not an open door, and this is the second
 * lock rather than the first. Locks that depend on one browser behaviour are worth doubling:
 * Lax has carve-outs, it is enforced by the client, and a member on an old or unusual browser
 * gets whatever that browser decided.
 *
 * TWO HEADERS, AND ABSENCE MEANS ALLOW. Every browser in use sends `Sec-Fetch-Site` on every
 * request it makes, so a browser that omits it is not the vector this closes. What omits both
 * headers is a script: ops/dev.mjs, the eleven suites, curl, anything on a server. Refusing
 * those would break every test on this project to close nothing, so absence is allowed and
 * that limit is stated rather than hidden.
 *
 * THIS SITE'S ORIGIN IS READ OFF THE REQUEST, not configured. `new URL(req.url).origin` is the
 * address this function was actually reached at, so it is right on the deployed site, on a
 * deploy preview and on the local rig without three copies of an address to keep in step.
 *
 * IT APPLIES TO EVERY ACTION, READS INCLUDED, and that is a decision rather than an oversight.
 * A list of "the read-only ones" is exactly the kind of list this repository has paid for five
 * times — the day somebody adds a write to a read, the list is silently wrong. And nothing is
 * lost by covering reads: no response here carries a CORS header, so a page on another site
 * can never read one word of a reply. The only thing a cross-site request can buy is its side
 * effect, which is the thing being refused. */
function fromAnotherSite(req) {
  const site = String(req.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (site === "cross-site") return true;
  const origin = String(req.headers.get("origin") || "").trim();
  if (!origin) return false;
  let here = "";
  try { here = new URL(req.url).origin; } catch { here = ""; }
  return origin !== here;
}

/* ---------- how much this endpoint will read ----------
 *
 * SEC-003, 3 September 2026. `dispatch` parsed `await req.text()` with no ceiling at all: a
 * caller could hand this function any number of megabytes and the function would read every
 * byte into memory and then hand them to JSON.parse — the two most expensive things it can
 * do — before it had decided whether the caller was even signed in.
 *
 * ONE MEGABYTE, and the number comes from what the site actually sends. The largest legitimate
 * body is one of two things: a roster CSV, which is a few hundred rows of text, or a picture,
 * which netlify/lib/store.mjs caps at IMG_MAX_CHARS = 260,000 base64 characters (about 190 KB
 * of image). A megabyte is roughly four times the largest picture this site will store and far
 * more than any roster it has seen, so nothing real is near it.
 *
 * THE PLATFORM'S OWN CAP IS 6 MB. Netlify refuses a request body larger than that at the edge,
 * with a platform error page rather than anything this site wrote — so above 6 MB nobody ever
 * sees a sentence from here. That is the reason this ceiling is worth having and not a reason
 * to set it at 6 MB: between 260 KB and 6 MB the function was doing all the work.
 *
 * CHECKED TWICE, AND NEITHER CHECK PARSES. `content-length` is what a browser and every
 * ordinary client sends, and testing it costs nothing and happens before a single byte is
 * read. A chunked request carries no `content-length`, so the same ceiling is applied to the
 * text once it has been read — still before JSON.parse, which is where the real cost is. */
const BODY_MAX_BYTES = 1024 * 1024;

const MIN_PASSWORD_LEN = 8;

/* ---------- helpers carried across ---------- */

/* Academic year: July starts a new one, at Chicago midnight, and the reason 1 July resets
   progress without anybody running anything.
   IT USED TO BE WRITTEN OUT AGAIN HERE. DATA-008, 3 September 2026: this file carried its own
   copy of the rule, byte for byte the same as netlify/lib/store.mjs's, and `sessionPayload` and
   `me` answered from it while every progress read and write answered from the other one. Two
   copies of a rule are two rules, and this pair would have disagreed for five hours on 1 July —
   the payload saying one year and the bag being keyed by the other. There is one now, and it is
   the one every other reader already used.
 */

/* "Firstname (Nickname) Lastname" -> shown "Nickname Lastname", roster kept.
   Identical rules to nickParts in app.js: only a parenthesised
   run with a name on each side counts, at most two words, no slash/digit/comma — because a
   wrong guess renames a person on their own profile. */
function nickParts(raw) {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  const m = /^(.+?)\s*\(([^()]{1,40})\)\s*(.+)$/.exec(t);
  if (!m) return { shown: t, roster: "" };
  const nick = m[2].trim();
  if (!nick || nick.split(" ").length > 2 || /[/,0-9.@]/.test(nick)) return { shown: t, roster: "" };
  return { shown: `${nick} ${m[3].trim()}`.replace(/\s+/g, " ").trim(), roster: t };
}

function clientIp(req) {
  return req.headers.get("x-nf-client-connection-ip")
      || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim()
      || "";
}

/* ---------- the signed-in payload ----------
   Field for field what the retired backend's login and resume returned, so the client cannot tell
   which backend answered. `token` is a placeholder, not a credential: the real session is
   the httpOnly cookie set alongside this reply. app.js only ever echoes this value back,
   and the server ignores it. */
async function sessionPayload(person, rememberToken = "", method = "password") {
  const parts = nickParts(person.name || person.username.split("@")[0]);
  const prefs = await sql`SELECT value FROM prefs WHERE username = ${person.username}`;
  const admin = person.tier !== "member";
  const ownRows = await sql`
    SELECT 1 FROM credentials WHERE username = ${person.username} AND kind = 'own'`;
  return {
    token: "cookie",
    remember: rememberToken,
    prefs: (prefs[0] && prefs[0].value) || {},
    user: {
      username: person.username,
      name: parts.shown,
      rosterName: parts.roster,
      admin,
      tier: person.tier,
      /* GOOGLE-SIGNIN — a Google session is not asked to choose a Connect password: the gate exists because a
         starting or reset password was typed by somebody else, and a Google sign-in typed none. The password route
         keeps the gate exactly as it was. `method` tells the page which of the two this session is.
         PASSKEYS, 13 November 2026 — a passkey session typed no Connect password either, so it stands with
         Google's in both lines below. */
      mustChange: (method === "google" || method === "passkey") ? false : (!ownRows.length || !!person.must_change),
      method: method === "google" ? "google" : method === "passkey" ? "passkey" : "password",
      /* L2 · the version of the privacy notice and terms this account has agreed to, "" when it
         has agreed to none. THE SECOND OF THE TWO GUARDS, and it guards a different thing from
         the first: the router's refusal stops a request that should not have been made, and
         this is what lets the client know not to make it — the screen decides from this and
         `noticeVersion` below. Remove the router check and every action is reachable; remove
         this and the site works but nobody is ever shown the notice, because the client has
         nothing to compare. Neither one covers for the other, which is why both exist.

         A QUERY HERE IS NOT A PER-REQUEST COST. sessionPayload runs on `login` and `resume`
         only — twice a visit at most — and there is no session at that point for readSession()
         to have carried the value on. Every AUTHENTICATED request gets it free, inside the
         SELECT readSession was already making. */
      acceptedVersion: await acceptedVersionOf(person.username),
      /* L3-A · WHICH VERSION IS CURRENT, ACCORDING TO THE STORE.
         The client carries its own build-time NOTICE_VERSION, and before L3 that was always
         the right thing to compare against because the version could only move on a deploy. A
         director can now mint 1.1 at runtime, and a client comparing a freshly-agreed "1.1"
         against its shipped "1.0" would show the notice screen to somebody who had just agreed
         to it — the screen then corrects itself from `noticeState`, so it is a flash rather
         than a trap, but it is a flash every member would see after every material change.
         Sending the store's answer removes it. The client still falls back to its own constant
         when this is absent, which is what keeps the Mock and a blank API_URL working. */
      noticeVersion: await currentNoticeVersion(),
      profile: person.profile || {},
      /* THE FOCUS OUTLINE CHOICE (migration 078, 30 November 2026): the drawn focus box is
         off unless the person turned it on in My Account, so the session carries the choice
         from the first answer and the shell can stand the body class before `boot` lands.
         `person` here is the whole row, so the column rides without a second statement. */
      focusOutline: !!person.focus_outline,
      photo: (await kvGet(`photo:${person.username}`, "")) || "",
    },
    year: acadYear(),
    items: await itemsFor(person.username),
    itemNotes: await notesFor(person.username),
    aliases: await aliasesFor(person.username),
  };
}

/* ---------- keep me signed in ----------
   A separate, longer-lived token from the session, stored only as its SHA-256 and rotated
   every time it is used. Rotation alone is not the bound it reads as: whoever presents a
   token first gets the next one, so a copied token used quietly would renew itself for
   ever and the owner would never know (CF-40, 21 November 2026). The row therefore carries
   the chain's FIRST issue time (`iat`), every rotation keeps it, and no rotation extends
   the chain past thirty days from that first issue — at the horizon the member signs in
   again, once, and a fresh chain starts. A row written before the stamp existed takes its
   horizon from its stored expiry, so no standing chain gains time from the change. */
const REMEMBER_DAYS = 30;
const remKey = (tok) => `rem:${crypto.createHash("sha256").update(String(tok)).digest("hex")}`;

/* GOOGLE-SIGNIN — a device remembered through a Google sign-in carries `m: "google"`, so the session it resumes is a
   Google session (the password gate skipped, ended by switching Google off), and switching Google off forgets it
   (adminSetGoogleSignin deletes every such row). A row without `m` is a password one, as every row before was. */
async function issueRemember(username, method = "password", iat = 0) {
  const tok = randomId(48);
  const first = iat || Date.now();
  const exp = Math.min(Date.now() + REMEMBER_DAYS * 864e5, first + REMEMBER_DAYS * 864e5);
  await kvSet(remKey(tok), { u: username, exp, iat: first, ...(method === "google" ? { m: "google" } : method === "passkey" ? { m: "passkey" } : {}) });
  return tok;
}

async function useRemember(tok) {
  const row = await useRememberRow(tok);
  return row ? row.u : null;
}
async function useRememberRow(tok) {
  /* A remember token is 96 hex (issueRemember); anything else names no row and asks nothing
     (burn hunt round 3). The spend is one statement — delete and return — where a read and a
     delete ran whether or not a row stood there. */
  if (!/^[0-9a-f]{96}$/.test(String(tok || ""))) return null;
  const spent = await sql`DELETE FROM kv WHERE key = ${remKey(tok)} RETURNING value`;
  const row = spent.length ? spent[0].value : null;
  if (!row || Number(row.exp || 0) < Date.now()) return null;
  /* CF-40 — the chain's horizon: thirty days from its first issue, rotations included.
     A pre-stamp row's expiry was set thirty days after its last rotation, so exp minus
     thirty days understates its age and the chain still ends within thirty days of this
     build — never later than the row's own expiry already promised. */
  const iat = Number(row.iat || 0) || (Number(row.exp || 0) - REMEMBER_DAYS * 864e5);
  if (Date.now() >= iat + REMEMBER_DAYS * 864e5) return null;
  return { u: row.u, m: row.m === "google" ? "google" : row.m === "passkey" ? "passkey" : "password", iat };
}

/* Who a remember token belongs to, WITHOUT spending it. AUTH-002, 28 August 2026: `resume` now
   refuses a country before it touches the token, and a refusal has to be able to name the
   account in the sign-in log. Spending the token to write a log line would mean anyone abroad
   could switch off a member's remembered device just by failing, which is a denial of service
   dressed as a security check. Nothing else may use this — one use, always, still applies to
   every path that actually issues a session. */
async function rememberOwner(tok) {
  if (!/^[0-9a-f]{96}$/.test(String(tok || ""))) return "";
  const row = await kvGet(remKey(tok), null);
  return row && Number(row.exp || 0) >= Date.now() ? String(row.u || "") : "";
}

/* ---------- actions ----------
   Every entry declares tier: "public" | "user" | "admin" | "area" | "super".
   `area` was missing from this line until 31 July 2026 while being real, used, and the tier
   whose misspelling silently removed the directorate scoping — so the comment a reviewer
   would have checked against was the one that omitted it.
   The router refuses to dispatch an action that is not in this table, and `assertTiers()`
   below refuses to let the backend START if any entry's tier is missing or misspelt. */

/* WHAT `boot` COMPOSES, DECLARED ONCE AND DERIVED FROM THE CALLS — AUTHZ-8, 16 September 2026.
 *
 * `boot` calls `ROUTES[name].run(ctx)` directly, so a composed handler never passes the tier
 * gate in dispatch(). Its own comment below states the rule that makes that safe — "boot may
 * only ever compose `user`", because a batching action that reached anything stricter than its
 * weakest member would be a way to launder a tier — and that rule was a COMMENT while the three
 * sibling rules in this file all throw at load. The rule held; the enforcement did not exist.
 * `assertBoot()` below is that enforcement, and it is stated in the same terms as assertTiers,
 * assertGrants and assertRateExemptions: fail to start beats fail open.
 *
 * THE LIST IS DERIVED, NOT TYPED OUT A SECOND TIME. `BOOT_SETS` is the table `boot` already
 * walked — the four datasets that are conditional on a kv stamp, each with the key its stamp
 * lives under and the field it replies as — and `BOOT_DIRECT` is the four it asks for every
 * time. Both were inside the handler; they moved out so that the thing asserted at load and the
 * thing called at request time are one declaration rather than two that can drift. A composed
 * call somebody adds later has to be added here to be made at all, and the moment it is, this
 * assertion reads its tier. */
const BOOT_SETS = [
  ["linkRegistry", "links_ov",    "registry"],
  ["resources",    "resources",   "resources"],
  ["quiz",         "quizov",      "quiz"],
  ["contacts",     "contacts_ov", "contacts"],
];
const BOOT_DIRECT = ["me", "directory", "fieldRegistry", "overrides"];
export const BOOT_COMPOSES = [...BOOT_SETS.map((s) => s[0]), ...BOOT_DIRECT];

const ROUTES = {
  login: {
    tier: "public",
    shape(body) {
      return !String(body.username || "").trim() || !String(body.password || "")
        ? { ok: false, error: MSG.badLogin } : null;
    },
    async run({ body, req, context, setCookie }) {
      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");
      const ip = clientIp(req);
      /* Netlify's own answer about where this request entered the network, resolved at the
         edge. Every row this action writes carries it — the successes as much as the
         refusals, because "signed in from Chicago at 3am" is the thing a director is actually
         looking for and a log that only located the failures could never show it. */
      const geo = geoFrom(context);
      const record = (succeeded, note) => logSignin(username, succeeded, note, ip, geo,
        { kind: "authentication", destination: "connect", method: "password", sessionUse: "new", stage: "authentication" });
      const generic = { ok: false, error: MSG.badLogin };
      if (!username || !password) return generic;

      /* SEC-002 — THE NETWORK'S CEILING, FIRST OF EVERYTHING AND BEFORE THE LOCKOUT.
         First because it is the only refusal here that costs one statement: everything below
         reads the sign-in log twice, resolves an alias, reads a person and a credential, and
         writes a row. It refuses a correct password as readily as a wrong one, and
         netlify/lib/ratelimit.mjs says why. It writes NOTHING to the sign-in log — a refusal
         that logged would restore the very cost it exists to remove, and would let an attacker
         fill the table on demand. The server log carries it with the request id instead. */
      const flood = await checkLoginFlood(ip);
      if (flood) {
        console.warn(requestId(), "sign-in flood:", flood.count, "attempts in a minute from one network");
        return { ok: false, error: MSG.netFlood, retryAfter: flood.retryAfter };
      }

      /* Sign-in from outside the United States is refused. The rule itself, which country is
         consulted first, and what happens when nobody can say, are all stated once in
         `geoGate` (netlify/lib/auth.mjs) — moved there 28 August 2026 because `resume` is the
         other door into a session and never had this test at all (AUTH-002). */
      const gate = geoGate(geo, body.geo);
      if (gate.refused) {
        await record(false, gate.note);
        return { ok: false, error: MSG.geo };
      }

      /* The lockout is checked BEFORE the account is looked up, and it is keyed on the
         address as typed. An address that does not exist locks out exactly like one that
         does, so a lockout tells an attacker nothing. */
      const counts = await lockoutCounts(username, ip);
      if (counts.userFails >= LOCKOUT_FAILURES || counts.ipFails >= LOCKOUT_IP_FAILURES) {
        await record(false, "locked");
        return { ok: false, error: MSG.locked };
      }

      /* CAPTCHA-GATE, 13 November 2026 — AFTER THE LOCKOUT, BEFORE THE PASSWORD. From the
         third attempt (CAPTCHA_FAILURES in netlify/lib/auth.mjs, counted by the lockout's
         own count above) the attempt must carry a Turnstile token the server verifies
         (netlify/lib/captcha.mjs) before any password is checked — so every guess past the
         second costs a freshly solved challenge, and the tokens being single-use is what
         makes that per-guess rather than per-session.
         A REFUSAL HERE WRITES NOTHING to the sign-in log, like the flood refusal above: a
         missing or failed challenge is not a password failure, and logging it would let an
         attacker push a member toward the lockout by knocking without a token. The function
         log carries it, with the request id.
         THE REPLY (changed 30 November 2026, audit CON-04): a refusal AT THE GATE now
         carries its own sentence (captchaFailedText()) plus the flag and a `captchaFailed`
         marker, where before it carried the generic sentence plus the flag. The old
         reasoning — never a new sentence, lest it leak — does not hold on this path: the
         gate refuses before the password is looked at, so the sentence reports only that
         the CHECK failed, and it is set on the same schedule for an address that does not
         exist, so F3's discipline — one answer whether or not the account is real — is
         untouched. What the old shape cost was real: a member with the right password was
         told it was wrong whenever the check itself failed, and no way out was offered.
         Failures that pass the gate keep the generic sentence, and carry the flag when
         THIS failure is the one that reaches the threshold, so the form can draw the
         widget for the next attempt. */
      if (counts.userFails >= CAPTCHA_FAILURES) {
        let host = "";
        try { host = new URL(req.url).hostname; } catch { host = ""; }
        const verdict = await verifyCaptcha(String(body.captchaToken || ""), ip, { hostname: host });
        if (!verdict.ok) {
          console.warn(requestId(), "sign-in captcha:", verdict.reason);
          return { ok: false, error: captchaFailedText(), captchaRequired: true, captchaFailed: true };
        }
      }
      const genericNext = counts.userFails + 1 >= CAPTCHA_FAILURES
        ? { ok: false, error: MSG.badLogin, captchaRequired: true } : generic;

      /* An alias is resolved to the account it belongs to BEFORE the lookup — but AFTER the
         lockout check above, which is deliberately keyed on the address as typed so that a
         guessed address tells an attacker nothing about whether it exists. */
      const account = await resolveUsername(username);
      const rows = await sql`SELECT * FROM people WHERE username = ${account}`;
      const person = rows[0];
      if (!person) { await record(false, "unknown user"); return genericNext; }
      /* Everything below uses the ACCOUNT, never the address that was typed: the password, the
         session, the remember token and the payload all belong to one record. The sign-in log
         keeps the typed address, because "which address did they use" is the question that log
         exists to answer. */
      const signedInAs = username;
      void signedInAs;
      /* SEC-AUDIT F3, 13 November 2026 — THE PASSWORD IS PROVED BEFORE THE ACCOUNT'S STATE
         IS SPOKEN OF. The inactive check used to sit above this one, so the answers
         differed: a wrong password against a paused account said "inactive", while the
         same wrong password against an address with no account said the generic sentence —
         and anybody could test addresses and learn which ones are former members. The
         Mock's login has always asked the password first; the server had drifted from its
         own twin. Now a wrong password hears the generic sentence whoever it belongs to,
         and the inactive sentence is said only to somebody who has proved the password is
         theirs to use. The lockout is unaffected: both answers are failures in the log. */
      const check = await verifyPassword(account, password);
      if (!check.ok) { await record(false, "bad password"); return genericNext; }

      if (!person.active) {
        await record(false, "inactive");
        return { ok: false, error: MSG.inactive };
      }

      await record(true, check.how);
      const token = await createSession(account, person.tier);
      setCookie(sessionCookie(token));
      const rem = body.remember ? await issueRemember(account) : "";
      return { ok: true, ...(await sessionPayload(person, rem)) };
    },
  },

  /* Coming back to a device that was told to remember you. Public, because by definition
     there is no session yet — the remember token is the credential. */
  resume: {
    tier: "public",
    shape(body) {
      return /^[0-9a-f]{96}$/.test(String(body.remember || ""))
        ? null : { ok: false, error: fmt("srv:auth:sign-in-expired", "That sign-in has expired.") };
    },
    async run({ body, req, context, setCookie }) {
      const geo = geoFrom(context);
      /* AUTH-002, 28 August 2026 — THE SAME RULE AS `login`, FROM THE SAME FUNCTION.
         This action issues a full session and a fresh thirty-day token, and until today it
         asked nothing about where the request came from: a member refused at the sign-in form
         from abroad got in through this door on the same trip. Reproduced on the rig.
         BEFORE THE TOKEN IS SPENT, on purpose. `useRemember` deletes the row it reads, so
         checking after it would mean a refused attempt from abroad destroyed the member's
         remembered device — the refusal would cost the person more than the attacker. */
      const gate = geoGate(geo, body.geo);
      if (gate.refused) {
        await logSignin(await rememberOwner(String(body.remember || "")), false, gate.note, "", geo,
          { kind: "authentication", destination: "connect", sessionUse: "remembered", stage: "authentication" });
        return { ok: false, error: MSG.geo };
      }
      const remembered = await useRememberRow(String(body.remember || ""));
      /* GOOGLE-SIGNIN — a device remembered through Google resumes only while Google is still available: switching it
         off, or removing its configuration, must not leave a door it opened. The token is already spent.
         PASSKEYS, 13 November 2026 — a device remembered through a passkey has no such condition: there
         is no switch and no outside configuration for the native route to lose, so a passkey remember
         row lives and dies by its own expiry and the member's removals (passkeyRemove retires them).
         STEP-UP, 13 November 2026 — the session minted below carries no auth_at ({ resumed: true }
         above): spending a remember token is not an authentication, so a resumed session is never
         fresh to the step-up that guards adding and removing a passkey (auth.mjs's sessionFresh).
         Its holder is asked to sign in again for that change, and for nothing else. */
      const method = remembered ? remembered.m : "password";
      const googleGone = !!remembered && method === "google" && !(await googleAvailable());
      if (!remembered || googleGone) return { ok: false, error: fmt("srv:auth:sign-in-expired", "That sign-in has expired.") };
      const username = remembered.u;
      const rows = await sql`SELECT * FROM people WHERE username = ${username}`;
      const person = rows[0];
      if (!person || !person.active) return { ok: false, error: fmt("srv:auth:account-not-active", "That account is not active.") };
      const token = await createSession(username, person.tier, method, { resumed: true });
      setCookie(sessionCookie(token));
      /* A remembered device is a sign-in and belongs in the log with a location like any
         other, so the geo goes on.
         THE NETWORK ADDRESS IS DELIBERATELY LEFT AS IT WAS — empty. Adding one here would be
         storing something new about people to serve a screen, and this task was asked to
         REVEAL what is already kept, not to keep more. A row with no address renders as
         "Not recorded" rather than as a blank, so the gap reads as a fact instead of as the
         reveal being broken. If that address is ever wanted, it is Nicholas's call and a
         line in the privacy notice, not a spare argument. */
      await logSignin(username, true, method === "google" ? "resumed-google" : method === "passkey" ? "resumed-passkey" : "resumed", "", geo,
        { kind: "authentication", destination: "connect", method, sessionUse: "remembered", stage: "authentication" });
      void req;
      return { ok: true, ...(await sessionPayload(person, await issueRemember(username, method, remembered.iat), method)) };
    },
  },

  me: {
    tier: "user",
    async run({ session }) {
      /* THE STORED PROFILE, read in the statement that reads the preferences, so `boot`, which
         composes this action, makes no extra trip for it. My Account draws from this rather than
         from the copy the session took at sign-in; the Mock's `me` answers the same field. */
      const rows = await sql`
        SELECT p.profile, p.focus_outline, f.value AS prefs
          FROM people p LEFT JOIN prefs f ON f.username = p.username
         WHERE p.username = ${session.u}`;
      const row = rows[0] || {};
      /* `prefs` is here because the Mock returns it and the live backend did not — the kind
         of gap that works in the preview and reads `undefined` in production. */
      return { ok: true, year: acadYear(), items: await itemsFor(session.u),
               itemNotes: await notesFor(session.u),
               prefs: row.prefs || {}, profile: row.profile || {},
               /* THE FOCUS OUTLINE CHOICE, read in the same statement: off unless the person
                  turned it on (migration 078). My Account's switch reads it from here, so
                  the page never paints the choice from the session's older copy. */
               focusOutline: !!row.focus_outline };
    },
  },

  /* THE FOCUS OUTLINE CHOICE (30 November 2026): My Account's switch writes it on the
     person's own row; `me` reads it back as focusOutline, and the shell draws its 3px focus
     box only while it is on. Off is the default (migration 078) and what a person who never
     touches the switch gets. The row is the caller's own: there is no username parameter. */
  "me.focusOutline.set": {
    tier: "user",
    async run({ body, session }) {
      const on = !!(body && body.on);
      await sql`UPDATE people SET focus_outline = ${on} WHERE username = ${session.u}`;
      return { ok: true, focusOutline: on };
    },
  },

  /* Q21 · A174 + A175. Everything a page load used to ask for, in one request.
   *
   * `boot` REPLACES seven separate calls — me, linkRegistry, contacts, resources, quiz,
   * directory, fieldRegistry — which between them re-validated the same session seven times
   * and re-sent four datasets that change a few times a term. Measured 1 August 2026 on the
   * local rig: 7 requests, 43 statements. This is one request, and 5 statements when nothing
   * has changed.
   *
   * TWO THINGS MAKE IT SAFE TO ADD.
   *
   * It calls the EXISTING handlers rather than reimplementing their reads. `ROUTES.x.run(ctx)`
   * is deliberate: rule 3 has been paid for three times in this repo, and a `boot` that
   * inlined five queries would be a fourth copy that drifts the first time somebody edits
   * `directory`. Anything true of those actions stays true here by construction, including
   * their shapes — which is what lets the client keep one parser.
   *
   * And it is tier `user`, the same tier as every action it composes. A batching action that
   * reached anything stricter than its weakest member would be a way to launder a tier, so
   * the rule is: `boot` may only ever compose `user`. Adding an `admin` read here is the
   * defect, not the shortcut — the admin panel asks for its own.
   *
   * THE CONDITIONAL PART is `kv.updated_at`, which already existed and nothing consulted. The
   * client sends the stamps it holds; anything unchanged is simply absent from the reply and
   * the client keeps its cached copy. `null` in `stamps` means "no such row yet", which is
   * distinct from a missing key meaning "you did not ask" — a client that has cached an empty
   * dataset must not be told it changed on every load.
   *
   * `directory` is deliberately NOT conditional. It derives from the people table and the
   * photo keys, neither of which carries a stamp, and inventing one would mean writing the
   * same fact in two places on every roster edit — the exact trade this file keeps refusing.
   * It costs two statements. That is stated rather than hidden. */
  boot: {
    tier: "user",
    async run(ctx) {
      const want = (ctx.body && ctx.body.stamps) || {};
      /* action name -> [kv key it is stored under, the field name that action REPLIES with].
         Written out rather than inferred: `linkRegistry` replies under `registry`, and a
         clever fallback that guessed it would go quiet the day a fifth dataset is added
         with a third naming habit. */
      /* DATA-002, 3 September 2026 — the links and contacts rows moved from a wholesale copy
         (`linkRegistry`, `contacts_list`) to a per-row override map under its own key, so the
         STAMP has to follow: a stamp read from a key nothing writes any more never changes,
         and a client would keep a stale copy for ever. What each action REPLIES with is
         unchanged — `registry` and `contacts` — because that name is what every caller and
         both halves already use; only the value's shape moved, and the client merges it over
         the shipped file. */
      /* BOOT_SETS and BOOT_DIRECT are declared above ROUTES, beside BOOT_COMPOSES, so the list
         `assertBoot()` checks at load is the same object this handler walks at request time.
         AUTHZ-8 — see the comment there. */
      const names = BOOT_SETS.map((s) => s[1]);

      /* THE WARM HOLD, fetched once for the whole answer (8 December 2026). The note is
         put on ctx because the handlers composed below receive this same object: the
         four sets, the wording, module_visibility, goals_settings and the safety exit
         all read from it when it stands, and read live when it does not — sharedState()
         returns null then, and every one of those reads takes its old path unchanged.
         `me` and `directory` never look at it: personal, and per-reader, by design. */
      const shared = await sharedState();
      ctx.shared = shared;

      /* One statement for all four stamps — or none, while the note stands: the note
         carries each row's stamp beside the row, taken in the same pass that read the
         datasets, so a stamp and the dataset it stamps cannot come from different
         moments. A key with no entry in the note has no row, and stays absent from the
         map, which is this handler's `null` — "no such row yet" — exactly as the
         statement's missing row meant it. */
      const at = new Map();
      if (shared) {
        for (const key of names) { const st = sharedStamp(shared, key); if (st !== undefined) at.set(key, st); }
      } else {
        const rows = await sql`SELECT key, updated_at FROM kv WHERE key = ANY(${names})`;
        for (const r of rows) at.set(r.key, r.updated_at ? new Date(r.updated_at).toISOString() : "");
      }

      const stamps = {}, changed = {};
      for (const [action, key, field] of BOOT_SETS) {
        const now = at.has(key) ? at.get(key) : null;
        stamps[action] = now;
        /* Absent from `want` = the client holds nothing = always send. */
        if (!Object.prototype.hasOwnProperty.call(want, action) || want[action] !== now) {
          const res = await ROUTES[action].run(ctx);
          if (res && res.ok) changed[action] = res[field];
        }
      }

      /* THE FOUR THAT ARE ASKED EVERY TIME, walked out of BOOT_DIRECT rather than named again
         here — AUTHZ-8. The constant's order is the order these four calls were written in
         before this loop replaced them, and they stay sequential rather than becoming a
         Promise.all: this handler's whole claim is that it is FIVE statements when nothing has
         changed, and reordering the reads is a change nobody asked for.
         P1-A3's and PH-2's reasoning, which used to sit on the two lines below, is kept below —
         the calls moved into the loop; the arguments for making them did not change. */
      const got = {};
      for (const a of BOOT_DIRECT) got[a] = await ROUTES[a].run(ctx);
      const me = got.me, dir = got.directory, reg = got.fieldRegistry, ovr = got.overrides;
      /* P1-A3, 5 August 2026 · THE SAVED WORDING RIDES HERE — `overrides`, the last name in
         BOOT_DIRECT, composed by the loop above. Every heading, label, link and
         image a director has overridden, in this answer rather than in a second round trip
         behind it. The client asked for it TWICE on every signed-in load — editor.js's own
         loader and the sign-in chain's loadOverrides() — and both asks were queued after this
         call, so a page drew its built-in wording, waited out this round trip, waited out
         another, and only then repainted with what the organisation had actually written.

         SAME TIER, AND THAT IS THE WHOLE PERMISSION ARGUMENT. `overrides` is tier `user`, this
         action is tier `user`, and the rule stated above — boot may only ever compose `user` —
         is unchanged. Nobody can read one byte here they could not read by calling `overrides`
         directly a moment later, and a signed-out caller gets neither.

         NOT CONDITIONAL on a stamp, deliberately. The four sets above are datasets that change
         a few times a term and a client that keeps them between visits loses nothing by being
         told they are unchanged. This is the wording of the page being painted right now, and a
         client that skipped it would paint the built-in text — the exact defect this closes. */
      /* PH-2, 3 September 2026 · WHICH TRAINING PAGES MEMBERS CAN SEE, RIDING HERE.
         The same argument the saved wording above makes, for the same reason: this decides what a
         member is OFFERED on the page being painted right now, so a client that had to ask for it
         separately would draw every listing from the file's own `hidden` flag and correct it a
         round trip later — a whole page appearing or disappearing after load.

         SAME TIER, so boot's own rule — it may only ever compose `user` — is unchanged. This field
         is `user` because `boot` is `user` and because of what the store IS: one object saying which
         training pages are listed to members. It carries no roster, no progress and no wording; it
         decides what the person reading this reply is offered, which is the same thing every other
         field here does. A signed-out caller gets no boot answer at all, exactly as before.

         READ DIRECTLY, not through a composed handler, unlike the four SETS above: those are
         conditional on a stamp and go through their own handlers because a stamp has to line up
         with the field each one replies under. This is one kv row with no stamp and nothing to
         unwrap, and the store name is the same literal adminSetModuleVisibility and SITE_STORES use.
         There is no standalone read action to compose: one existed for a day and was removed from
         both halves when this field landed here, because an action nobody calls is a second way to
         ask one question. netlify/actions/content.mjs records that above the write action. */
      const modvis = (shared ? sharedRow(shared, "module_visibility") : await kvGet("module_visibility", {})) || {};
      /* STAFF GOALS, 2 October 2026 · WHETHER MEMBERS ARE SHOWN GOALS AT ALL, RIDING HERE.
         The same argument the two fields above make. This one decides whether a whole band
         appears on the Training page, whether the top navigation says Training or Goals, and
         which card sits in the middle of Home — so a client that had to ask for it separately
         would paint the page as it is today and then rearrange it a round trip later. A hidden
         feature must never flash on and then vanish, and the reverse is worse.

         SAME TIER, so boot's own rule — it may only ever compose `user` — is unchanged. The
         reply is four values: shown or hidden, how many goals a member sees at once, which role
         groups have goals, and `on` — whether the person reading this reply has them (GOALS-ROLE,
         8 Oct 2026). It carries no roster, no goal and no name: the people turned on or off by
         name stay in netlify/actions/goals.mjs. It says what the person reading this reply is
         offered, which is the same thing every other field here does. While goals are shown it
         costs one more statement, the reader's own profile, unless they are named in a list.

         READ THROUGH goalsSettingsFor() rather than kvGet, unlike the line above, and that is not
         an inconsistency: `module_visibility` is handed over raw because an id with no entry
         means the file's own flag answers, so there is nothing to default. This row HAS
         defaults — absent is hidden, five shown — and they are written once, in
         netlify/actions/goals.mjs, rather than here and again in the Mock and again in the
         renderer. A default in three places is a feature that unveils itself by accident. */
      const goalset = await goalsSettingsFor(ctx.session.u, shared ? sharedRow(shared, "goals_settings") : undefined);
      /* CONNECT-SAFETY-EXIT, 12 November 2026 · WHERE THE SAFETY EXIT GOES, RIDING HERE.
         The same argument the two fields above make. The header is drawn from this answer, and a
         button corrected a round trip later could be pressed in between at the wrong address.
         READ THROUGH seDestination() rather than kvGet, unlike module_visibility above, and for
         goalsSettingsFor's reason: this row HAS a default — absent or not an https address is the
         Google — and it is written once, in netlify/actions/safetyexit.mjs. The reply is one
         address, the one every visitor's browser would be sent to; it names no person and carries
         nothing about the reader. The signed-out sign-in page asks safetyExitConfig instead,
         there being no boot to ride before a session exists. */
      const seDest = await seDestination(shared ? sharedRow(shared, "safety_exit_settings") : undefined);
      /* THE CALLER LOG'S OWNER rides boot for the pane list's sake (11 December 2026):
         the entry itself is hidden from other super admins, not only the data, so the
         answer must land before the list is drawn. Asked only for a super-tier reader —
         below that tier the pane's superOnly mark already refuses, and boot's statement
         count is not spent on an answer nobody can use. One boolean about the reader
         themself; it names no other person and carries nothing of the log. */
      const callerLogOwner = isSuperTier(ctx.session && ctx.session.t)
        ? await isCallerLogOwner(ctx.session.u) : false;
      /* THE CREDIT LOG'S OWNER, 8 December 2026 · WHETHER THE PERSON READING THIS REPLY
         IS THE ONE ACCOUNT THE LOG IS KEPT FOR, RIDING HERE.
         The same argument the fields above make, sharpened by his ruling of the same
         evening: the log's Admin entry is not drawn for anybody else — not greyed, not
         refused on opening, ABSENT — so the client has to know before it draws the pane
         list, and a client that had to ask separately would paint the entry and take it
         away a round trip later. A shown entry that vanishes is the worse flash (the
         goals reasoning, above), so the client's flag starts false and only this answer
         raises it.

         THE TEST IS THE ACTION'S OWN — isCreditLogOwner, imported from the action's
         module rather than re-derived here, resolved through people.username only
         (AUTHZ-3), so the entry and the door it leads to can never disagree. Asked
         only for a super-tier reader: everybody below that tier is kept from the pane
         by its superOnly mark whatever this field says, and boot's statement count —
         five when nothing has changed — is not spent on an answer nobody can use.

         SAME TIER, so boot's rule — it may only ever compose `user` — is unchanged.
         The reply is one boolean about the reader themself; it names no other person
         and carries nothing of the log's contents. */
      const creditLogOwner = isSuperTier(ctx.session && ctx.session.t) ? await isCreditLogOwner(ctx.session.u) : false;

      return {
        ok: true,
        overrides: (ovr && ovr.ok) ? ovr.overrides : null,
        module_visibility: modvis,
        goals_settings: goalset,
        safety_exit: seDest,
        caller_log_owner: callerLogOwner,
        credit_log_owner: creditLogOwner,
        /* `itemNotes` travels with `items` and always did in `me`. It was left out of this
           reply while nothing called the action, so the first client to use `boot` in place of
           `me` would have silently dropped every note a member had written against a completed
           item — a partial answer that looks like a whole one. Added 2 August 2026, in the same
           edit as the client call. */
        year: me.year, items: me.items, itemNotes: me.itemNotes, prefs: me.prefs,
        /* THE FOCUS OUTLINE CHOICE rides boot with prefs, for the same reason: the shell
           stands the body class from this answer, and a choice corrected a round trip later
           would flash the box at a person who turned it off. Composed from `me`, as every
           field here is, so the two answers cannot disagree. */
        focusOutline: me.focusOutline,
        people: dir.people,
        fields: reg.fields, templateCsv: reg.templateCsv,
        changed, stamps,
      };
    },
  },

  changePassword: {
    tier: "user",
    async run({ body, session, setCookie }) {
      const current = String(body.current || "");
      const next = String(body.next || "");
      if (next.length < MIN_PASSWORD_LEN) {
        return { ok: false, error: `Passwords must be at least ${MIN_PASSWORD_LEN} characters.` };
      }
      const check = await verifyPassword(session.u, current);
      if (!check.ok) return { ok: false, error: MSG.wrongNow };

      /* V-25, 13 November 2026 — read BEFORE the set clears it: this set COMPLETES a
         password reset when must_change stood (an admin issued a code and the member is
         now choosing their own password). Read after, the flag is already FALSE and the
         completion is indistinguishable from an ordinary change. */
      const preRows = await sql`SELECT must_change FROM people WHERE username = ${session.u}`;
      const wasReset = !!(preRows[0] && preRows[0].must_change);
      await setOwnPassword(session.u, next);
      /* setOwnPassword ends every session, including this one — otherwise a password change
         leaves the old door open on whatever device is still holding a cookie. Issue a
         fresh one so the person who just changed it is not thrown out mid-visit. */
      const rows = await sql`SELECT tier FROM people WHERE username = ${session.u}`;
      setCookie(sessionCookie(await createSession(session.u, rows[0].tier)));
      /* …and a completed reset on an account holding passkeys tells the member their
         passkeys survived it (the passkey_note family's reset variant, queued from
         netlify/actions/passkeys.mjs) and names the count in this reply, so the screen
         can say so too. An ordinary change — no reset in flight — sends nothing and
         answers as it always has. The note never failing the change is queuePasskeyNote's
         own contract. */
      if (wasReset) {
        const pkRows = await sql`SELECT COUNT(*)::int AS n FROM passkey_credentials WHERE username = ${session.u}`;
        const pkCount = Number((pkRows[0] || {}).n || 0);
        if (pkCount > 0) {
          await queuePasskeyNoteOrRecord({ username: session.u, change: "reset", actor: session.u });
          return { ok: true, passkeys: pkCount };
        }
      }
      return { ok: true };
    },
  },

  /* Beyond P1's three, and here is why: the session is now a cookie, so signing out has to
     end it server-side. app.js already calls this action on sign-out. Without it the cookie
     stays valid for six hours after someone signs out — a defect, not a scope saving. */
  forget: {
    tier: "public",
    /* Nothing presented, nothing to end or revoke — but the call is still COUNTED
       (set-20 fix, 12 December 2026). Burn hunt round 3 answered this case here,
       before any counting, to keep the flood counter's upsert off a call that
       presented nothing; the answer never counted the call at all, so a flood of
       bare sign-outs was never refused and SWP-1's ceiling silently stopped
       applying to exactly the calls a flood would use. The count now rides the
       quiet store where it answers (checkForgetFlood in ratelimit.mjs), so the
       call still wakes no database, and past the ceiling this shape refuses in
       the ceiling's own words, as SWP-1 put them. The shape is async for this
       one route; the dispatch awaits every shape for it. */
    async shape(body, req, token) {
      if (token || body.remember) return null;
      const bare = await checkForgetFlood(clientIp(req));
      if (bare) { console.warn(requestId(), "forget flood:", bare.count, "in a minute from one network"); return { ok: false, error: MSG.netFlood, retryAfter: bare.retryAfter }; }
      return { ok: true };
    },
    async run({ body, token, setCookie, req }) {
      /* THE CALLER'S OWN SESSION ENDS FIRST, BEFORE THE FLOOD CEILING BELOW — Nicholas's ruling,
         30 November 2026. The ceiling used to sit ahead of `endSession`, so on a network whose
         minute's budget was already spent, sign-out was refused before the session row was
         deleted: the reply was discarded by the client and that session stayed live to its own
         expiry, silently — the exact hole the unconditional `forget` call in app.js was made to
         close. Ending the session cannot wait on a budget meant for sign-in attempts.
         THIS IS SAFE TO RUN UNGATED, and the reason is where `token` comes from: the router
         reads it from THIS caller's own session cookie, and no body field can name a session,
         so the delete can only ever reach the session the caller themselves presented — holding
         that token is already holding the session. It is one statement keyed by the token's
         hash, cheaper than the ceiling's own counter bump, and it grants nothing: it only ever
         takes a session away. The cleared cookie is set here too, because the router sends the
         cookie on every reply, refused or not — so even the refusal below leaves the browser
         signed out rather than holding a cookie for a row that no longer exists. */
      await endSession(token);
      setCookie(sessionCookie(""));
      /* SWP-1 (SEC-7, addendum 9 Batch 1, 5 Oct 2026) — exempt from the spending limiter like `login`, and so given
         login's per-network ceiling: the same counter, so the three exempt actions share one network budget a minute.
         The Mock has no network, so this half is the server's alone, as sign-in's is.
         THE CEILING STILL GATES WHAT IS LEFT: the remember-token revocation. A remember token
         IS a credential presented in the body — anybody holding a string can present it — so
         revoking on presentation stays behind the ceiling exactly as SWP-1 put it, and the
         refusal's words and shape are unchanged. What a full bucket now costs a signing-out
         member is only the revocation: their remembered device survives to its own expiry or
         their next sign-out, and their session — the credential that signs straight back in —
         is already gone. */
      const flood = await checkLoginFlood(clientIp(req));
      if (flood) { console.warn(requestId(), "forget flood:", flood.count, "in a minute from one network"); return { ok: false, error: MSG.netFlood, retryAfter: flood.retryAfter }; }
      if (body.remember) await useRemember(String(body.remember));   // revokes it
      return { ok: true };
    },
  },

  /* The first account.
   *
   * Nothing is ever seeded from a repository — no roster file, no password file, no seed
   * script that ships with the code. So the very first account has to be created through
   * the running site, and this is the smallest thing that can do it. The roster importer
   * replaces it; every account after the first arrives by CSV.
   *
   * Two locks, and the second one is the real one:
   *   - BOOTSTRAP_SECRET must be set as an environment variable and must match exactly.
   *     Unset means this action does not exist.
   *   - It refuses once TWO accounts exist — the ceiling below, not one account. Once the
   *     roster is at or above it this action can never do anything again, even to someone
   *     holding the secret. Shut by construction rather than by remembering to remove it.
   *     BELOW THAT CEILING, `replace` DELETES: five rows for the named account, before the
   *     insert. So on a fresh or nearly-empty database — which is exactly the state a recovery
   *     starts in — this action is destructive, and that is what the ceiling, not the count of
   *     one, is protecting. Corrected 16 September 2026 (CONT-13): this bullet said "refuses
   *     the moment there is a single person" and docs/RUNBOOK-backend.md said the same. On a
   *     live roster the ceiling makes it harmless, which is why the sentence survived; the harm
   *     was to the reader, because it is the sentence somebody quotes when they decide it is
   *     safe to leave BOOTSTRAP_SECRET set "since it can't do anything now".
   */
  bootstrap: {
    tier: "public",
    async run({ body, req, context }) {
      /* SWP-1 — the same per-network ceiling, ahead of the secret check, so guessing the secret costs a minute per sixty */
      const flood = await checkLoginFlood(clientIp(req));
      if (flood) { console.warn(requestId(), "bootstrap flood:", flood.count, "in a minute from one network"); return { ok: false, error: MSG.netFlood, retryAfter: flood.retryAfter }; }
      const secret = process.env.BOOTSTRAP_SECRET || "";
      const refuse = { ok: false, error: MSG.unknown };
      if (!secret || !sameHash(String(body.secret || ""), secret)) return refuse;
      /* CENTRE DISABLE (Phase 5 fix round 2): bootstrap is a public action
       * the router's centre gate does not reach — it is in none of the
       * gate's named sets and carries no service bucket — so the handler
       * refuses for itself while a centre disable stands: creating or
       * replacing an account is exactly what a disable closes. The answer
       * is this action's own refusal, the same one a wrong secret gets,
       * so the reply does not say which check failed. With no centre key
       * pinned, centreDisabled() is false without a database read. */
      if (await centreDisabled()) return refuse;

      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");

      /* REFUSE BEFORE DESTROYING. `replace` deletes five rows for the target account, and
         until 22 August 2026 this pair of tests sat BELOW those deletes: a re-seed carrying a
         short password deleted the build account and then refused, leaving neither the old
         account nor a new one. Reproduced against a real database (3 passed, 2 failed) and the
         same probe is what proves this line. Every guard that can refuse a destructive action
         belongs above the first write, not between the write and the reply. */
      if (!username || password.length < MIN_PASSWORD_LEN) {
        return { ok: false, error: `Passwords must be at least ${MIN_PASSWORD_LEN} characters.` };
      }

      let existing = await sql`SELECT username FROM people`;

      /* Two accounts is the ceiling: the person who runs the organisation, and one
         fictional account to build and test against. Everyone else arrives by roster
         import, and the moment that has happened this action can do nothing at all —
         even for someone holding the key. That is the second lock, and it is the one
         that still works after the key leaks. */
      const CEILING = 2;

      if (body.replace) {
        /* Re-seeding a build account. Only reachable below the ceiling, so it can never
           reach into a real roster. */
        if (existing.length > CEILING) return refuse;
        const target = String(body.replace === true ? username : body.replace).trim().toLowerCase();
        await sql`DELETE FROM credentials WHERE username = ${target}`;
        await sql`DELETE FROM sessions WHERE username = ${target}`;
        await sql`DELETE FROM progress WHERE username = ${target}`;
        await sql`DELETE FROM prefs WHERE username = ${target}`;
        await sql`DELETE FROM people WHERE username = ${target}`;
        existing = await sql`SELECT username FROM people`;
      }
      if (existing.length >= CEILING) return refuse;

      const tier = ["member", "director", "super", "webadmin"].includes(body.tier) ? body.tier : "super";

      await sql`
        INSERT INTO people (username, name, tier, active, must_change)
        VALUES (${username}, ${String(body.name || "")}, ${tier}, TRUE, TRUE)`;
      const c = await makeCredential(password);
      await sql`
        INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
        VALUES (${username}, 'starter', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
      await logSignin(username, true, "bootstrap", clientIp(req), geoFrom(context),
        { kind: "account-setup", destination: "connect", stage: "account-setup" });
      return { ok: true, username, tier };
    },
  },

  /* ---------- the edit log ----------
     Reads, both of them. They execute no INSERT, UPDATE or DELETE, so opening this pane
     leaves no trace in the table it is showing you — which is the property that keeps this
     an edit log and not a record of what an admin looked at. */

  adminEdits: {
    tier: "admin",
    async run({ body }) {
      const page = await editlog.list({
        who: String(body.who || ""), action: String(body.what || ""), actions: String(body.whats || ""),
        q: String(body.q || ""), since: String(body.since || ""), until: String(body.until || ""),
        limit: Number(body.limit) || editlog.PAGE, offset: Number(body.offset) || 0,
      });
      const f = await editlog.facets();
      /* THE RECORD A ROW IS ABOUT, BY NAME — MR-5, 4 October 2026, widened to events
         16 November 2026: "Added Response Coordinator to Alex's roles" needs Alex, and a row
         stores the address; a row about an event stores its id, and the reader needs the
         event's name. Read at display time rather than written into the row, so a renamed
         person or event reads by its current name and the log stores nothing it did not
         already hold. ONE batched lookup for the whole page: the page's distinct targets
         go into a single statement — addresses to the roster, everything else to the events
         table — and a target that matches neither keeps no name and the client falls back
         to the id, as before. Twin: the Mock's adminEdits. */
      const targets = [...new Set(page.rows.map((r) => String(r.target || "")).filter(Boolean))];
      const who = targets.filter((t) => t.includes("@"));
      const ids = targets.filter((t) => !t.includes("@"));
      const named = targets.length ? await sql`
        SELECT key, name, is_person FROM (
          SELECT username AS key, name, true AS is_person FROM people WHERE username = ANY(${who})
          UNION ALL
          SELECT id AS key, data->>'name' AS name, false AS is_person FROM events WHERE id = ANY(${ids})
        ) AS names` : [];
      const nameOf = new Map(named.filter((r) => r.name).map((r) => [r.key, r.is_person ? shownName(r.name) : String(r.name)]));
      const edits = page.rows.map((r) => (nameOf.has(r.target) ? { ...r, target_name: nameOf.get(r.target) } : r));
      /* CH-4 — the organization's default view, for a viewer who has not chosen their own. */
      const defaults = (await kvGet("editlog_defaults", null)) || null;
      return { ok: true, edits, total: page.total, offset: Number(body.offset) || 0, defaults, ...f };
    },
  },

  adminEditsCsv: {
    tier: "admin",
    async run({ body }) {
      /* The export honours the filters on screen. A director who has narrowed to one person
         and hands over "the whole log" would otherwise hand over everything. */
      const page = await editlog.list({
        who: String(body.who || ""), action: String(body.what || ""),
        q: String(body.q || ""), since: String(body.since || ""), until: String(body.until || ""),
        limit: 5000, offset: 0,
      });
      /* AUD-001 — this hands over a copy of the change log, so it records that it did. The
         filters that were on screen go in the row because "who narrowed to one person" and
         "who took everything" are different acts; the file itself never does. */
      return { ok: true, csv: editlog.csv(page.rows), rows: page.rows.length, capped: page.total > page.rows.length, total: page.total,
               _log: { export: true, summary: `${page.rows.length} of ${page.total} changes`,
                       next: { rows: page.rows.length, total: page.total,
                               filters: { who: String(body.who || ""), action: String(body.what || ""),
                                          q: String(body.q || ""), since: String(body.since || ""),
                                          until: String(body.until || "") } } } };
    },
  },

  /* ---------- CHANGE HISTORY'S ORGANIZATION DEFAULT · tier `super` ----------
     CH-4, his addendum of 4 October 2026: "Authorized admins can set organization-wide defaults,
     separately from personal views. A personal change never alters the organization defaults."
     It writes one kv row, the rules Important applies for anybody who has not chosen their own; it
     never touches the log itself. `rules: null` clears it back to the shipped behaviour.
     Twin: the Mock's adminSetEditLogDefaults in repo/assets/js/app.js. */
  adminSetEditLogDefaults: {
    tier: "super",
    async run({ body }) {
      const was = (await kvGet("editlog_defaults", null)) || null;
      const rules = body.rules && typeof body.rules === "object" ? cleanElogRules(body.rules) : null;
      await kvSet("editlog_defaults", rules);
      return { ok: true, defaults: rules, _log: { prev: { rules: was }, next: { rules } } };
    },
  },

  /* ---------- the network addresses behind the sign-in log ----------
   *
   * Nicholas, 3 August 2026: "Only super ADMINs should see it, and it should be locked behind
   * their password."
   *
   * Both halves of that sentence are here, and the second one is the harder one to get right,
   * because "type your password again" is a password prompt an attacker also gets to use.
   * Four properties keep it from becoming a quieter door than the front one:
   *
   *   1. THE LOCKOUT RUNS FIRST, before a single hash is computed. Otherwise this action would
   *      be a password oracle with none of the front door's limits — the same guesses, the
   *      same account, and nothing counting them. It is the SAME lockout, keyed the same way,
   *      so attempts here and attempts at sign-in share one budget rather than getting one
   *      each.
   *   2. A WRONG ATTEMPT IS RECORDED, as a failure, through the same table the lockout counts.
   *      A refusal that leaves no trace is a free guess. The note says which door was tried.
   *   3. IT VERIFIES THE CALLER'S OWN STORED HASH, through the same verifyPassword() the front
   *      door uses — not a second comparison written for this screen, and never somebody
   *      else's credential.
   *   4. IT LIVES IN api.mjs RATHER THAN BESIDE adminSignins in actions/people.mjs, because
   *      everything it needs — clientIp, the lockout, verifyPassword, MSG — is already in
   *      scope here, and reaching for them from an actions file would mean importing api.mjs
   *      back into a file api.mjs imports. A circular import to save one file's worth of
   *      proximity is a bad trade.
   *
   * The reply is a map from row id to address and nothing else: no names, no timestamps, no
   * second copy of the log. The client already holds the rows; this fills one column in them,
   * in memory, for as long as that screen is open. */
  adminSigninsIps: {
    tier: "super",
    async run({ body, req, context, session }) {
      const ip = clientIp(req);
      if (await isLockedOut(session.u, ip)) {
        await logSignin(session.u, false, "locked", ip, geoFrom(context),
          { kind: "password-check", destination: "connect", method: "password", sessionUse: "existing", stage: "password-check" });
        return { ok: false, error: MSG.locked };
      }
      const check = await verifyPassword(session.u, String(body.password || ""));
      if (!check.ok) {
        await logSignin(session.u, false, "ip-reveal-refused", ip, geoFrom(context),
          { kind: "password-check", destination: "connect", method: "password", sessionUse: "existing", stage: "password-check" });
        return { ok: false, error: MSG.wrongNow };
      }
      /* THE SAME WINDOW adminSignins serves — same table, same order, the whole log either
         way — so a row on the screen and a row in this reply are the same row. A different
         limit here would silently leave the oldest rows unrevealable and look like missing
         data. */
      const rows = await sql`SELECT id, ip FROM signins ORDER BY ts DESC, id DESC`;
      const ips = {};
      for (const r of rows) ips[String(r.id)] = String(r.ip || "");
      /* AUD-001 — revealing the addresses is the most sensitive of the six and the only one
         that already wrote a row for its REFUSALS. Now it records the successes too: a count,
         and nothing else. The reply is a map of addresses, and no part of it goes in the log. */
      return { ok: true, ips,
               _log: { export: true, summary: `${rows.length} sign-in addresses revealed`,
                       next: { rows: rows.length } } };
    },
  },

  /* ---------- WHO PRESSED CONCERNS, behind the caller's own password ----------
   *
   * 16 September 2026. It sits HERE, directly under `adminSigninsIps`, because it is the same
   * gate on the same class of read and the four properties above are load-bearing for both —
   * the lockout before the first hash, the refusal recorded as a failure, the caller's own
   * stored hash through the same verifyPassword() the front door uses, and clientIp/MSG in
   * scope without importing api.mjs back into a file it imports. Everything else about this
   * action lives in netlify/actions/usage.mjs, including his instruction and the reason the
   * override to iron rule 5 goes no further than four acts.
   *
   * THE THIRD GATE IS THE OWNER, and it is the one this action has that adminSigninsIps does
   * not. Tier `super` already stops four other super admins at the door of the tier; the owner
   * test is his instruction that this is kept for ONE named account, and it is checked before
   * any password is compared so a super admin who is not the owner never becomes a way to make
   * guesses against the owner's credential.
   *
   * THE READ IS LOGGED. This is the most sensitive list the site holds — who approached the
   * concerns path — so opening it leaves a row, exactly as revealing sign-in addresses does.
   * A count and a window, never the names it returned. */
  adminConcernUsage: {
    tier: "super",
    async run({ body, req, context, session }) {
      if (!(await isConcernOwner(session.u))) {
        return { ok: false,
                 error: `This is kept for ${await concernOwner()}. You are signed in as ${session.u}.` };
      }
      const ip = clientIp(req);
      if (await isLockedOut(session.u, ip)) {
        await logSignin(session.u, false, "locked", ip, geoFrom(context),
          { kind: "password-check", destination: "connect", method: "password", sessionUse: "existing", stage: "password-check" });
        return { ok: false, error: MSG.locked };
      }
      const check = await verifyPassword(session.u, String(body.password || ""));
      if (!check.ok) {
        await logSignin(session.u, false, "concerns-refused", ip, geoFrom(context),
          { kind: "password-check", destination: "connect", method: "password", sessionUse: "existing", stage: "password-check" });
        return { ok: false, error: MSG.wrongNow };
      }
      const out = await usageRowsFor(CONCERN_KINDS, body.days);
      return { ok: true, ...out,
               _log: { export: true,
                       summary: `${out.rows.length} concern presses read, last ${out.since} days`,
                       next: { rows: out.rows.length, days: out.since } } };
    },
  },

  ...contentRoutes,
  ...peopleRoutes,
  ...filesRoutes,
  ...trainingRoutes,
  ...eventRoutes,
  ...usageRoutes,
  ...creditLogRoutes,
  ...goalRoutes,
  ...newsletterRoutes,
  ...peopleQuizRoutes,
  ...compassRoutes,
  ...orgRoutes,
  ...rewardsRoutes,
  ...recognitionRoutes,
  ...reportRoutes,
  ...suggestionRoutes,
  ...recordsRoutes,
  ...reportAlertRoutes,
  ...problemRoutes,
  ...reminderRoutes,
  ...safetyExitRoutes,
  ...mailRoutes,
  ...spillRoutes,
  ...publicRoutes,
  ...opensRoutes,
  ...volunteerRoutes,
  ...choicesRoutes,
  ...inviteRoutes,
  ...exitSurveyRoutes,
  ...hiringRoutes,
  ...joiningRoutes,
  ...onboardingRoutes,
  ...rrrRoutes,
  ...formSyncRoutes,
  ...signinRoutes,
  ...setupRoutes,
  ...centreRoutes,
  ...passkeyRoutes,
  ...viewAsRoutes,
  ...healthRoutes,
  ...projectRoutes,
  ...queueCountsRoutes,
  ...emailCheckRoutes,
  ...policyRoutes,
  ...foodOrderRoutes,
  ...callerLogRoutes,

  /* GOOGLE-SIGNIN, 30 October 2026 — THE PAGE AFTER GOOGLE. The callback (netlify/actions/signin.mjs) opens the session
     as a cookie and sends the browser back to the form it came from; the page then asks for this, the same payload
     `login` and `resume` answer, built by the same sessionPayload so the three doors cannot differ. `user` and not
     `public`: it reads the session the callback set, and nothing else. On PRE_ACCEPTANCE_OK (netlify/lib/notice.mjs)
     because, like `login`, it is how somebody who has not yet agreed reaches the screen that asks them to.
     "Keep me signed in" was ticked before Google: the callback left a ten-minute note bound to THIS session, and the
     remembered device is minted here, once, with the session's own method. */
  signinFinish: {
    tier: "user",
    async run({ session, token }) {
      const rows = await sql`SELECT * FROM people WHERE username = ${session.u}`;
      const person = rows[0];
      if (!person || !person.active) return { ok: false, error: MSG.inactive };
      const method = session.m === "google" ? "google" : session.m === "passkey" ? "passkey" : "password";
      const hash = crypto.createHash("sha256").update(String(token || "")).digest("hex");
      /* PASSKEYS, 13 November 2026 — a passkey sign-in leaves its remember note under `pfin:`, beside
         Google's `gfin:`; either note is spent by the read, and only the session's own route can have
         left the one that is there. (`afin:` was the retired Auth0 route's prefix; its switch was
         never on, so no such note was ever written in production.) */
      let note = await sql`DELETE FROM kv WHERE key = ${`gfin:${hash}`} RETURNING value`;
      if (!note.length) note = await sql`DELETE FROM kv WHERE key = ${`pfin:${hash}`} RETURNING value`;
      const wants = note.length && note[0].value && note[0].value.remember === true && Number(note[0].value.exp || 0) > Date.now();
      const rem = wants ? await issueRemember(session.u, method) : "";
      return { ok: true, ...(await sessionPayload(person, rem, method)) };
    },
  },

  /* THE PERSON FINISHING AN INVITATION. Public, because they have no account until this succeeds; the 256-bit token in
     their link is the credential. The same network ceiling and the same country rule as `login`, first, then
     finishInvite (netlify/actions/invites.mjs) makes the account, and this opens the session a sign-in would. */
  inviteFinish: {
    tier: "public",
    async run({ body, req, context, setCookie }) {
      const ip = clientIp(req);
      const geo = geoFrom(context);
      const flood = await checkLoginFlood(ip);
      if (flood) {
        console.warn(requestId(), "sign-in flood:", flood.count, "attempts in a minute from one network");
        return { ok: false, error: MSG.netFlood, retryAfter: flood.retryAfter };
      }
      const gate = geoGate(geo, body.geo);
      if (gate.refused) return { ok: false, error: MSG.geo };
      const userAgent = req && req.headers && req.headers.get ? (req.headers.get("user-agent") || "") : "";
      const done = await finishInvite({ token: body.token, password: body.password, fields: body.fields, photo: body.photo, portrait: body.portrait,
        ip, userAgent });
      if (!done.ok) return done;
      const token = await createSession(done.username, done.person.tier);
      setCookie(sessionCookie(token));
      await logSignin(done.username, true, "invite", ip, geo,
        { kind: "account-setup", destination: "connect", method: "password", sessionUse: "new", stage: "account-setup" });
      return { ok: true, ...(await sessionPayload(done.person)) };
    },
  },
};

/* The five tiers, in one place, so the router and the check below cannot drift apart.
   `area` is the one a reviewer's eye slides over: it is real, it is used, and until this
   ran a misspelling of it silently removed the directorate scoping. */
export const TIERS = ["public", "user", "admin", "area", "super"];

/* Runs ONCE at module load, before the first request, and throws rather than reports.
   A gate that prints a finding can be skipped, unread, or dead — three of the gates in
   this project were exactly that on 31 July 2026. A throw at import time cannot: the
   function does not start, the deploy does not publish, and the last working version
   stays up. That is the correct failure for this class, because the alternative is an
   action quietly reachable by more people than its author meant.
   Kept exported so a test can call it against a fabricated table without deploying. */
export function assertTiers(routes) {
  const bad = [];
  for (const name of Object.keys(routes)) {
    const t = routes[name] && routes[name].tier;
    if (t === undefined || t === null || t === "") bad.push(`${name}: declares no tier`);
    else if (typeof t !== "string") bad.push(`${name}: tier is ${typeof t}, not a string`);
    else if (!TIERS.includes(t)) bad.push(`${name}: tier "${t}" is not one of ${TIERS.join(", ")}`);
  }
  if (bad.length) {
    throw new Error(
      "This backend refuses to start because " + bad.length + " action" + (bad.length === 1 ? "" : "s") +
      " " + (bad.length === 1 ? "does" : "do") + " not declare who may call " +
      (bad.length === 1 ? "it" : "them") + ":\n  " + bad.join("\n  ") +
      "\nAn action with a missing or misspelt tier used to be dispatched at an admin-equivalent " +
      "default, which is fail-open against `super` and `area`. Fix the declaration; do not " +
      "remove this check."
    );
  }
  return Object.keys(routes).length;
}
/* Exported so `ops/p7_tiers.mjs` can report the count without re-deriving it, and so a
   reader can see at a glance that the assertion ran rather than assuming it did. */
export const ROUTES_TIER_REPORT = { total: assertTiers(ROUTES), tiers: TIERS };
/* Runs at module load beside assertTiers, and throws for the same reason: a grant that names a
   super-only action would turn "one specific thing" into a route to everything, one grant at a
   time. Refusing to start is the only kind of check that cannot be skipped, unread or dead. */
export const GRANTS_REPORT = { total: assertGrants(ROUTES) };
/* Runs at module load beside the two above, and throws for the same reason. MAINT-001,
   3 September 2026: the limiter's never-refuse list named `logout`, and the action is
   `forget` — an exemption for an action that does not exist protects nothing and reads as
   though it does. The list and its rule live in netlify/lib/ratelimit.mjs; this is the line
   that makes a dead name stop the backend rather than sit there. */
export const RATE_EXEMPT_REPORT = { total: assertRateExemptions(ROUTES) };
/* A ROUTE ANSWERED WITHOUT THE DATABASE is dispatched ahead of the session, the notice and the spending ceiling. Only a
   public route may say so (netlify/lib/quiet.mjs › assertWithoutDatabase); checked at module load, and it throws. */
export const WITHOUT_DATABASE_REPORT = { total: assertWithoutDatabase(ROUTES) };
/* XSEC-3, 25 October 2026 — WHAT EACH SERVER BUCKET IS EARNED BY. One proof per bucket of SERVICE_BUCKETS
   (netlify/lib/ratelimit.mjs, which says why), each the same function the handler itself calls, none of them reading
   the database: the signature over the bytes for SPILL and the public website, the key for the four scripts. Checked at
   module load and it throws, beside the three above: a bucket with no proof would be a door believed locked. */
const PROOFS = Object.freeze({
  __spill: (req, text) => !!spillSigned(req, text),
  __public: (req, text) => !!publicSigned(req, text),
  __mail: (req, text, b) => ingestKeyOk(b),
  __send: (req, text, b) => transportKeyOk(b),
  __sends: (req, text, b) => sendsKeyOk(b.key),
  __backup: (req, text, b) => volBackupKeyOk(b),
});
export const SERVICE_BUCKET_REPORT = { total: assertServiceBuckets(ROUTES, PROOFS) };

/* AUTHZ-8, 16 September 2026 — AND THE FOURTH RULE NOW THROWS TOO.
   `boot` composes by calling `ROUTES[name].run(ctx)` directly, so a composed handler never
   passes the tier gate in dispatch(). Its comment states the rule that makes that safe — boot
   may only ever compose `user` — and the rule HELD, verified by deriving the composed set from
   the source. What was missing was the enforcement the same file demands three times above:
   there was no assertBoot, and the day somebody adds an `admin` read here for one more round
   trip saved, every signed-in member would get it and nothing would say so. `boot` is tier
   `user`, so no tier check fires and no gate compares its contents.
   Same shape as the three above, and exported for the same reason assertTiers is: a test can
   call it against a fabricated table without deploying. */
export function assertBoot(routes) {
  const bad = [];
  for (const name of BOOT_COMPOSES) {
    const r = routes[name];
    if (!r) { bad.push(`${name}: boot composes it and it is not an action`); continue; }
    if (r.tier !== "user") bad.push(`${name}: tier "${r.tier}", and boot may only compose user`);
  }
  if (bad.length) {
    /* A TEMPLATE LITERAL, LIKE THE TWO SIBLING REFUSALS, AND NOT BY ACCIDENT. This sentence is
       read in a deploy log by whoever broke the build; it is not copy anybody translates or
       edits, and the copy export has no business carrying it. assertGrants and
       assertRateExemptions say the same thing the same way, in netlify/lib/, which is a
       directory gates/coverage.mjs does not scan for exactly that reason. assertTiers above is
       the odd one out — its message is concatenated string literals inside a scanned file, so
       two fragments of it sit in that gate's uncovered count today. That is a pre-existing
       inconsistency in the corpus, named here rather than copied. */
    throw new Error(
      `This backend refuses to start because \`boot\` composes ${bad.length} action` +
      `${bad.length === 1 ? "" : "s"} it may not:\n  ${bad.join("\n  ")}\n` +
      `\`boot\` calls each composed handler directly, so a composed action never passes the ` +
      `tier gate — reaching anything stricter than boot's own tier is a way to launder it, and ` +
      `every signed-in member would get the answer. Ask for it from the pane that needs it; do ` +
      `not remove this check.`
    );
  }
  return BOOT_COMPOSES.length;
}
export const BOOT_REPORT = { total: assertBoot(ROUTES), composes: BOOT_COMPOSES };

/* ---------- the router ---------- */

/* THE SECOND ARGUMENT IS NEW, 3 August 2026, and it is the whole geo fix.
 *
 * Netlify Functions v2 calls `handler(request, context)`, and `context.geo` is the location the
 * edge resolved before the request arrived. This file only ever declared the first parameter,
 * so the second was being handed over on every request and dropped on the floor — which is why
 * `netlify/actions/people.mjs` had nothing to return but three empty strings.
 *
 * `context` is optional here on purpose. Everything local — ops/dev.mjs, the eleven suites,
 * anything that imports this file and calls it directly — passes one argument, and a geo that
 * is simply absent has to mean "nobody knows", not a crash. `geoFrom()` in lib/auth.mjs is the
 * one place that reads its shape. */
export default async function handler(req, context) {
  /* One id for this request and everything it prints or returns — see REQUEST_ID above. */
  return REQUEST_ID.run(mintRequestId(), () => watchedDispatch(req, context));
}

/* After a failure, one statement of the plainest kind says whether the failure was the database's or the action's own.
   Bounded, because a database that does not answer may not fail either. */
async function databaseFailed() {
  let timer;
  try {
    await Promise.race([sql`SELECT 1`, new Promise((_, no) => { timer = setTimeout(() => no(new Error("no answer")), websiteWaitMs()); })]);
    return false;
  } catch { return true; } finally { clearTimeout(timer); }
}

/* WHAT THE WEBSITE PART OF THE STATUS PAGE READS (netlify/lib/quiet.mjs): every request is watched here, so the session
   read, the notice and the action are all covered by one rule. An exception that leaves dispatch is rethrown unchanged,
   so what a caller receives does not depend on any of this. A note that cannot be written is not this request's failure. */
async function watchedDispatch(req, context) {
  const asked = statementsAsked(), answered = statementsAnswered();
  /* A database that hangs throws nothing here until the platform ends the function, which writes nothing. */
  const waiting = setTimeout(() => {
    if (statementsAsked() > asked && statementsAnswered() === answered) noteDatabaseDown().catch(() => {});
  }, websiteWaitMs());
  try {
    const res = await dispatch(req, context);
    if (statementsAnswered() > answered) await noteDatabaseAnswered().catch(() => {});
    return res;
  } catch (e) {
    if (await databaseFailed()) await noteDatabaseDown().catch(() => {});
    throw e;
  } finally {
    clearTimeout(waiting);
  }
}

/* THE CREDIT LOG'S SOURCE CLASSES (netlify/lib/creditlog.mjs). What set a firing off,
   decided from what dispatch itself proved about the call — never from a header the
   caller chose:
     timer    the Apps Script timers, whose buckets ratelimit.mjs names (the mail
              transport, the sends ledger, the newsletter feeder, the volunteer backup);
     service  a signature-proved call from Badger SPILL or the public site, or one of
              the script-only doors below, whose only legitimate caller is a script
              (form sync from SPILL, policy sync from its document poller);
     person   a signed-in member's own request;  visitor — a public call with neither. */
const CREDIT_SCRIPT_DOORS = new Set(["formSyncPush", "policySyncMappings", "policySyncFromDoc"]);
function firingSource(action, bucketName, sess) {
  if (bucketName === "__spill" || bucketName === "__public") return "service";
  if (bucketName) return "timer";
  if (CREDIT_SCRIPT_DOORS.has(action)) return "service";
  return sess ? "person" : "visitor";
}

async function dispatch(req, context) {
  /* Q21's before-and-after number. Zero cost unless BSI_COUNT_SQL=1 — see db.mjs. */
  resetStatementCount();
  /* GOOGLE-SIGNIN, 30 October 2026 — the one GET that signs somebody in: Google sends the browser back here
     (netlify/actions/signin.mjs, googleCallback), and it is answered with a 303 and nothing else. Kept apart from the
     open-count picture below, which reads its path and nothing more and is checked for exactly that. */
  if (req.method === "GET" && new URL(req.url).pathname === GOOGLE_CALLBACK_PATH) {
    try { return await googleCallback(req, context); }
    catch (e) {
      console.error(requestId(), "google callback failed:", e && e.message);
      return new Response(null, { status: 303, headers: { location: "/?google=failed#/signin", "cache-control": "no-store" } });
    }
  }
  /* THE OPEN-COUNT PICTURE (addendum 14). A GET or HEAD under /o/ is handed its PATH and nothing else — no header, no
     address, no cookie is read here or there — and always gets the 43-byte picture with status 200. The boundary is at
     the top of netlify/actions/opens.mjs. */
  if (req.method === "GET" || req.method === "HEAD") {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/o/")) return openPicture(path, req.method);
    if (path.startsWith("/p/")) return teamPhoto(path, req.method);
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: MSG.unknown }, 405);
  }

  /* SEC-CSRF — refused before the body is read, because a request from another site is not a
     request this endpoint is going to answer whatever it says. See fromAnotherSite() above. */
  if (fromAnotherSite(req)) {
    return json({ ok: false, error: MSG.crossSite }, 403);
  }

  /* SEC-003 — the ceiling, before the body is read. See BODY_MAX_BYTES above. */
  const declared = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > BODY_MAX_BYTES) {
    return json({ ok: false, error: MSG.tooBig }, 413);
  }

  let body = {};
  let text = "";
  try {
    text = (await req.text()) || "{}";
  } catch {
    return json({ ok: false, error: MSG.unknown });
  }
  /* The same ceiling for a request that declared no length. Still before JSON.parse, and
     measured in BYTES like the header it stands in for — `text.length` counts UTF-16 units,
     which is a different number for every character outside ASCII. */
  if (Buffer.byteLength(text, "utf8") > BODY_MAX_BYTES) {
    return json({ ok: false, error: MSG.tooBig }, 413);
  }
  /* ---------- R-11 · A CONTENT-POLICY REPORT ----------
   *
   * 3 September 2026. netlify.toml carries a report-ONLY content policy and, until today, named
   * no endpoint: every violation went to the reporting member's own console and nowhere else,
   * so the instruction beside the header — "deploy, leave it a week, read the reports" — was one
   * nobody could carry out. The reports were on forty laptops.
   *
   * A BRANCH IN THIS ROUTER, NOT A SECOND FUNCTION. The architecture allows one function; that
   * is the constraint, and a report is a POST to the same origin, so it costs one content-type
   * test on a path that already reads the body.
   *
   * WHAT IS KEPT: the request id, the directive that was violated, what was blocked, and the
   * page it happened on. ONE LINE. Nothing else off the report — a report body carries the
   * referrer, the source file, the line and column, a sample of the script and the full original
   * policy, and none of that is worth writing about every member's browser extensions into a log
   * this project keeps.
   *
   * 204 AND NO BODY, whatever happens below. A browser is not a caller: it cannot act on an
   * error, it will not retry usefully, and a reporting endpoint that answers with a document is
   * a reporting endpoint that costs bandwidth on every violation.
   *
   * COUNTED, AND AGAINST ITS OWN BUCKET — SEC-6 / AUTHZ-10, 16 September 2026. It is an
   * unauthenticated POST anybody can make, so it is counted; but it used to be counted into the
   * field named "anon", which is the one `resume` and `noticeDoc` are measured against, so a
   * browser reporting in a loop could stop every signed-out member coming back to a remembered
   * device. checkRate() now keys this action to `__csp`. Over the ceiling the report is DROPPED
   * rather than refused: the answer is still 204, the line is simply not written. The ceiling is
   * on how much this can write to the log, not on whether a browser is allowed to report.
   *
   * IT IS BELOW THE CROSS-SITE CHECK AND THE SIZE CEILING ON PURPOSE. The report-uri is
   * same-origin, so a real browser report is never refused as cross-site; one that IS cross-site
   * is somebody else's page posting fabricated reports at this log. */
  const contentType = String(req.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/csp-report") || contentType.includes("application/reports+json")) {
    let quiet = false;
    /* Counted in the note store, not the database (ratelimit.mjs › checkCspReport):
       a report's product is a log line, and the minute upsert woke the database for it. */
    try { quiet = !!(await checkCspReport()); }
    catch (e) { console.error(requestId(), "rate limiter unavailable on a policy report:", e && e.message); }
    if (!quiet) for (const line of policyReportLines(text)) console.error(requestId(), "csp:", line);
    return new Response(null, { status: 204, headers: { "x-request-id": requestId() } });
  }

  try {
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: MSG.unknown });
  }
  /* SWP-4 — A PROTOTYPE NAME IS REFUSED HERE, ONCE, for every action: before this, each computed-key write had to remember
     isSafeKey on its own, and a census of today's tree found 96 without one nearby. JSON.parse keeps `__proto__` as an
     own key, which is exactly how SEC-001 reached Object.prototype; nothing this site sends carries one (ids are minted
     away from the three names). The sentence is the one every per-site refusal already gives. */
  const protoKey = deepPrototypeKey(body);
  if (protoKey) return json({ ok: false, error: unsafeKeyMessage(protoKey) });

  const route = Object.prototype.hasOwnProperty.call(ROUTES, String(body.action))
    ? ROUTES[String(body.action)]
    : null;
  if (!route) return json({ ok: false, error: MSG.unknown });
  /* A CLOSED CENTRE CHANNEL ANSWERS HERE, BEFORE ANYTHING THAT WAKES THE DATABASE
     (burn hunt round 2, 11 December 2026). With no centre key pinned — the home
     instance — the three centre actions answer exactly like an unknown action
     (netlify/actions/centre.mjs), but that refusal used to sit in the handler,
     behind the wording prime's SELECT and the spending ceiling's minute upsert:
     naming centreStatus every few minutes held the database awake for a door
     that does not exist here. The answer is the same words, at no statement and
     counted nowhere, like the unknown action above. With a key pinned nothing
     changes: the signed door proceeds exactly as before. */
  if (CENTRE_ACTIONS.has(String(body.action)) && !centrePinnedKey()) {
    return json({ ok: false, error: MSG.unknown });
  }
  /* THE CREDIT LOG's before-number: how many statements this firing asks the database
     for, measured at its end (statementsAsked is the always-on counter the status page
     already reads). The refusals above this line — an unknown action, a failed service
     proof — are counted nowhere, on the XSEC-3 rule stated below, and the log follows
     it; the withoutDatabase answer below is not recorded either, because it writes
     nothing anywhere by its own contract and its hold bounds what it can cost. */
  const asked0 = statementsAsked();
  /* XSEC-3, 25 October 2026 — A SERVER'S ACTION IS PROVED BEFORE IT IS COUNTED OR ANSWERED. Its signature or key is
     checked here, without the database, by the function its handler uses (PROOFS above). A call that fails gets
     "Unknown action." — what its handler answers, and what an action that does not exist gets — and, like one, is
     counted nowhere: it used to be counted in the real server's own bucket, so a flood of unsigned calls shut that
     server out.
     No header the caller chooses (User-Agent, From, a forwarding header) is read for this. */
  const bucket = serviceBucket(String(body.action));
  const proven = bucket ? !!PROOFS[bucket](req, text, body) : false;
  if (bucket && !proven) return json({ ok: false, error: MSG.unknown });
  /* CALLER IDENTIFICATION (11 December 2026, netlify/lib/callerlog.mjs): a proven
     server call is identified here — stated caller ID, proof fingerprint, user-agent,
     known or unknown against the registry — into a Blobs day note, never the database,
     so a quiet answer below still runs no statement. Recorded once, at the proof, so
     a refusal further down (centre disabled, the ceiling) is still a call that happened
     and is named. An unproven call was refused above and is recorded nowhere, exactly
     as it is counted nowhere. The three script-only doors have no bucket and prove
     themselves in their handlers; they are recorded where their proof is known — the
     quiet answer and the successful run, below. recordCaller never throws. */
  /* The proven caller's identity, identified once here and reused by the
     awake guard below (netlify/lib/awakeguard.mjs), so the guard counts the
     same caller the log names. */
  const callerIdentity = bucket && proven
    ? identifyCaller({ action: String(body.action), bucket, req, body }) : null;
  if (callerIdentity) {
    await recordCaller(callerIdentity);
  }

  /* A PUBLIC ROUTE THAT NEVER READS THE DATABASE (assertWithoutDatabase) answers here, before anything that would wake
     it, and is counted nowhere: its own hold bounds what a flood can cost. It is given nothing but the body. */
  if (route.withoutDatabase === true) {
    try { return json(await route.run({ body }), 200); }
    catch (e) {
      console.error(requestId(), "answer without the database failed:", String(body.action), e && e.message);
      return json({ ok: false, error: MSG.failed }, 200);
    }
  }

  /* ---- SETUP — THE PUBLIC SIDE OF A CLOSED INSTANCE (multi-organisation Phase 3) ----
   * A fresh instance (content profile "empty") is closed until its own operator opens it
   * (netlify/lib/setup.mjs). While closed, the public sign-in family is the operator's
   * alone: an action that names an account proceeds only for the account the config names
   * as operator, and the refused set (invitations, the notice, the Google door) is refused
   * outright — nobody is invited before go-live, the notice is not served before it is the
   * organisation's own, and the Google callback would otherwise mint a session this gate
   * never saw. Everything else public is untouched: signinConfig (which is how the sign-in
   * page learns the instance is closed), bootstrap, and the server doors, whose proofs
   * above already governed them. On the home instance instanceLive() is true without a
   * database read, so this block costs it nothing and changes nothing. */
  if (route.tier === "public" && !(await instanceLive())) {
    const actionName = String(body.action);
    if (SETUP_PUBLIC_REFUSED.has(actionName)) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
    if (SETUP_PUBLIC_NAMED.has(actionName) && namedAccount(actionName, body) !== operatorAccount()) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
  }

  /* ---- CENTRE DISABLE — THE PUBLIC SIDE (multi-organisation Phase 5;
   * completed by the fix round after the fresh-context security review) ----
   * While a centre disable stands (netlify/lib/centre-service.mjs), the
   * public side closes in full, with the same closed answer the setup gate
   * gives a not-live instance:
   *   · the setup gate's refused set is refused outright, as before;
   *   · the named sign-in family proceeds only for the config-named
   *     operator, as before — and `resume`, which names its account by its
   *     remember token rather than in the body, is refused unless the
   *     token's owner (read without spending it, rememberOwner above) is
   *     the operator, so a remembered device cannot complete a sign-in the
   *     gate never saw; passkeyAuthFinish is gated where its account is
   *     known, inside its handler, on the same rule;
   *   · every signed server door refuses: the service buckets above proved
   *     the caller before this point (an unproven call already answered as
   *     an unknown action), so a proven door gets the doors' own
   *     closed-instance refusal — the shape the SPILL and public doors give
   *     a not-live instance inside their handlers. The two signed doors
   *     with no bucket (formSyncPush, the policy sync pair) are refused
   *     inside their handlers on the same rule, after their own key check;
   *   · the public member submissions that are not sign-ins refuse
   *     (CENTRE_DISABLED_PUBLIC_REFUSED, netlify/lib/setup.mjs).
   * The centre's own three actions are untouched — the door keeps
   * answering, because reinstatement comes through it. With no centre key
   * pinned, centreDisabled() is false without a database read, so the home
   * instance's path is unchanged. */
  if (route.tier === "public" && !CENTRE_ACTIONS.has(String(body.action)) && (await centreDisabled())) {
    const actionName = String(body.action);
    if (SETUP_PUBLIC_REFUSED.has(actionName) || CENTRE_DISABLED_PUBLIC_REFUSED.has(actionName)) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
    if (bucket && proven) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
    if (actionName === "resume" && (await rememberOwner(String(body.remember || ""))) !== operatorAccount()) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
    if (SETUP_PUBLIC_NAMED.has(actionName) && namedAccount(actionName, body) !== operatorAccount()) {
      return json({ ok: false, error: MSG.notOpen, setup: true }, 200);
    }
  }

  /* SERVER TEXT (netlify/lib/srvtext.mjs): the saved wordings are read before any action in this
     request runs, so everything it renders — an email above all — is drawn with the same copy.
     Ten-second cache; a failed read keeps the last good copy, and the built-in wordings carry the
     request either way.
     A ROUTE WITH A QUIET HANDLER IS PRIMED FROM THE NOTE, NEVER THE DATABASE (11 December 2026,
     the timer-door audit): this prime used to run ahead of the quiet answer below, and its
     ten-second cache is shorter than every timer's cadence, so each quiet-answered call still ran
     its SELECT — the mail sender's five-minute check alone held the database awake against its
     five-minute suspend. A quiet call the note does not answer is primed from the database before
     its run, inside the dispatch below, exactly as before. */
  /* Every route primes from the note here (burn hunt round 3, 11 December 2026): this prime
     exists for the refusals below — a session that has ended, a tier that may not, a shape that
     cannot be answered — and a refusal must not wake the database to word itself. The saved
     wording reaches those sentences through the note a save writes; a call that goes on to run
     is primed from the database before its run, exactly as before. */
  await primeSrvTextQuiet();

  /* H-C5 — the session cookie is set under its __Host- name; the pre-rename name is read
     as a fallback until those cookies expire (auth.mjs, LEGACY_SESSION_COOKIE). */
  const token = readCookie(req.headers, SESSION_COOKIE) || readCookie(req.headers, LEGACY_SESSION_COOKIE);
  let cookie = "";
  const setCookie = (v) => { cookie = v; };

  /* A shape that cannot be answered is refused here, before the ceiling's upsert and before
     any handler read (burn hunt round 3, 11 December 2026): naming a known public action with
     an empty or malformed body — no token where a token is the credential, no address where an
     address is the question — paid the prime and the ceiling and woke the database for a
     refusal the handler's own first check was always going to give. Each open public route
     declares that first check as `shape`, beside its handler, answering the handler's own
     words; a well-formed call is untouched. */
  if (route.tier === "public" && typeof route.shape === "function") {
    /* Awaited, though every shape but one is synchronous: `forget`'s shape counts
       the bare call on the quiet store before answering it (set-20 fix, above). */
    const refused = await route.shape(body, req, token);
    if (refused) return json(refused, 200, cookie);
  }
  let session = null;
  /* VIEW AS — the live view on this session, if any, and the admin's own session kept
     beside the swapped one. Filled in below, inside the session block; declared out here
     because the guard, the edit log and the reply all read them after that block ends. */
  let viewAs = null, adminSession = null;
  if (route.tier !== "public") {
    /* No cookie, or a cookie that is not a session token's shape (64 hex, auth.mjs), is a
       session that has ended without asking the database (burn hunt round 3): naming any
       member action signed out paid the prime and, with a made-up cookie, the session read. */
    if (!/^[0-9a-f]{64}$/.test(String(token || ""))) {
      return json({ ok: false, error: MSG.sessionEnd, auth: true }, 200, cookie);
    }
    session = await readSession(token);
    if (!session) return json({ ok: false, error: MSG.sessionEnd, auth: true }, 200, cookie);

    /* ---- VIEW AS — THE SWAP ----
     * A live view on this session (netlify/lib/viewas.mjs) replaces the session the rest of
     * this dispatch authorises from: the member's username, the member's tier, the member's
     * notice acceptance. Every check below and every handler therefore renders the member's
     * Connect with no handler knowing a view exists — which is what "exactly as the member
     * sees it" has to mean mechanically. The admin's own session is kept in `adminSession`
     * for the two places that are the admin's acts rather than the member's: the notice
     * gate on the end action, and that action's Change History row.
     * The record is revalidated here, on every request: the caller is still an admin, the
     * record is theirs, and the target still qualifies (sessionForPerson answers null when
     * it does not). Any failure ends the view quietly and the admin sees their own Connect —
     * never the member's by accident, and never a banner over a view that no longer stands. */
    {
      /* Only an admin can hold a view, so only an admin's request pays the record's read
         (burn hunt round 3): every member action read the view record from kv to learn there
         was none. A demoted admin's record simply never applies — session.a is false at every
         request until the record expires — where before it was deleted on sight. */
      const view = session.a ? await liveView(token) : null;
      if (view) {
        const asTarget = session.a && view.admin === session.u
          ? await sessionForPerson(view.target, session.m) : null;
        if (asTarget) { adminSession = session; session = asTarget; viewAs = view; }
        else await endViewRecord(token);
      }
    }

    /* ---- SETUP — THE SESSION SIDE OF A CLOSED INSTANCE (multi-organisation Phase 3) ----
     * While the instance is closed, a session that is not the operator's is refused
     * everything, and the operator's own session reaches only the setup work (SETUP_OK in
     * netlify/lib/setup.mjs) — and is excused the notice gate below for it, because the
     * notice it would be asked to accept is the very thing being set up. The actor is the
     * admin behind a live view when there is one, as the notice gate's own end-action rule
     * reads it. On the home instance this block never runs: instanceLive() is true there
     * without a database read. */
    let setupExcused = false;
    if (!(await instanceLive())) {
      const actor = adminSession ? adminSession.u : session.u;
      if (String(actor || "").toLowerCase() !== operatorAccount() || !SETUP_OK.has(String(body.action))) {
        return json({ ok: false, error: MSG.notOpen, setup: true }, 200, cookie);
      }
      setupExcused = true;
    }

    /* ---- CENTRE DISABLE — THE SESSION SIDE (multi-organisation Phase 5;
     * narrowed by the fix round after the fresh-context security review) ----
     * While a centre disable stands, a session that is not the operator's is
     * refused everything, and the operator's own session reaches only the
     * while-disabled operator set (CENTRE_DISABLED_OPERATOR_OK in
     * netlify/lib/setup.mjs): sign-in and reads — the surface the disable
     * state is read from — with every mutating setup action refused, where
     * the first build admitted the whole setup set. Excused the notice gate
     * for it, as the setup gate excuses it. The centre door itself is
     * public-tier and never reaches this block. On an instance with no
     * centre key pinned this block never runs. */
    if (!setupExcused && (await centreDisabled())) {
      const actor = adminSession ? adminSession.u : session.u;
      if (String(actor || "").toLowerCase() !== operatorAccount() || !CENTRE_DISABLED_OPERATOR_OK.has(String(body.action))) {
        return json({ ok: false, error: MSG.notOpen, setup: true }, 200, cookie);
      }
      setupExcused = true;
    }

    /* ---- L2 · the privacy notice and terms, agreed to ----
     *
     * THE GATE IS HERE, IN THE ROUTER, NOT IN A SCREEN. Hiding the rest of the site from
     * somebody who has not agreed is presentation; this is the gate. A member who types an
     * action into the console, restores a tab, presses Back, or arrives on a direct hash gets
     * the same answer, because the answer is given before the action is dispatched.
     *
     * WHERE IT SITS, AND WHY EXACTLY HERE.
     *   · Inside `if (route.tier !== "public")`, so `login`, `resume`, `forget` and `bootstrap`
     *     never reach it. Signing in, coming back to a remembered device and signing out are
     *     exempt BY STRUCTURE rather than by name — they are not on the allowlist and must not
     *     be, because a name in the allowlist would suggest removing it would do something.
     *   · AFTER the `if (!session)` return above, because "your session ended" is the truer
     *     answer to somebody with no session, and a request that was going to be refused for
     *     authentication should be refused for authentication.
     *   · BEFORE the tier and grant checks below, because those cost a query and because
     *     "agree first" is the right answer to a member and to a super admin alike. Nobody is
     *     exempt by rank. A director and a super admin who HAVE agreed reach everything they
     *     reached before; one who has not agreed reaches the same three actions a member does.
     *
     * `session.c` is the version this account has agreed to, read inside the SELECT
     * readSession() was already making, so that half of the comparison costs no statement.
     *
     * THE OTHER HALF NOW COSTS ONE, AND IT IS DELIBERATE — L3-A, 4 August 2026. Before L3 the
     * current version could only move on a deploy, so the build-time constant WAS the current
     * version and the comparison was free. A director can now mint a version at runtime, so
     * "which version is current" is a fact in the database and the gate has to read it. One
     * indexed single-row lookup per gated request, measured at +1 statement on the local rig.
     *
     * A CACHE WAS CONSIDERED AND REJECTED. A TTL cache would make this free and would mean a
     * material change did not re-prompt anybody until the TTL expired — on every function
     * instance except the one that took the save. "Everybody is re-prompted at their next
     * request" would quietly become "at their next request, probably". For a consent gate the
     * statement is worth more than the saving.
     *
     * THE LOOKUP IS INSIDE THE ALLOWLIST CHECK, not before it, so the three actions somebody
     * who has not agreed is allowed to call pay nothing for a comparison that cannot refuse
     * them anyway.
     *
     * THE ALLOWLIST IS ONE SET IN ONE FILE — PRE_ACCEPTANCE_OK in netlify/lib/notice.mjs, which
     * carries the justification for each of its three members. It is read here and nowhere
     * else; there is no per-route flag and no second `if (action === …)`, so the exceptions can
     * be counted by reading three lines.
     *
     * `accept: true` is the flag the client keys on, alongside the existing `auth: true` and
     * `rateLimited: true`. A distinct flag rather than reusing `auth: true`: the client turns
     * `auth: true` into signOut(), and signing somebody out because they have not agreed yet
     * would clear their remember-me token and send them back to a password box — the same
     * regression ops/_probe_remembered.mjs exists to catch. */
    if (!setupExcused && !PRE_ACCEPTANCE_OK.has(String(body.action))) {
      const currentVersion = await currentNoticeVersion();
      /* VIEW AS — for the end action alone, the gate reads the ADMIN's acceptance: ending a
         view is the admin's act, and a member who has not agreed must not be able to trap a
         view open by never agreeing. Every other action in a view reads the member's own
         standing, so one who has not agreed meets the agreement screen inside the view
         exactly as they meet it themselves — and agreeing is a write, which the guard
         refuses there, so the view shows the screen and cannot answer it. */
      const gateC = viewAs && String(body.action) === "viewAsEnd" && adminSession ? adminSession.c : session.c;
      if (!accepts(gateC, currentVersion)) {
        return json(viewAs
          ? { ok: false, error: MSG.accept, accept: true, version: currentVersion, viewAs: { name: viewAs.name, username: viewAs.target } }
          : { ok: false, error: MSG.accept, accept: true, version: currentVersion }, 200, cookie);
      }
    }

    /* ---- CF-5 · the must-change gate, beside the notice gate ----
       While must_change stands on a PASSWORD-method session, only the remedy and the
       notice pair run (MUST_CHANGE_OK, netlify/lib/notice.mjs). Before this gate the
       condition was enforced only by the client prompt, whose Not Now left the whole
       site open on a password somebody else chose. `session.mc` is read inside
       readSession's own statement, so this costs no query. Google and passkey sessions
       are exempt by their method, exactly as sessionPayload exempts them. Service-key
       actions (tier public / service, answered before this point or outside a user
       session) never meet this gate. A View As view is exempt: the person acting is the
       admin, not the member the flag stands on, and viewAsEnd must always answer.
       `mustChange: true` is the flag the client keys on, beside `accept: true` above. */
    if (!viewAs && session.m === "password" && session.mc && !MUST_CHANGE_OK.has(String(body.action))) {
      return json({ ok: false, error: fmt("srv:auth:choose-your-own-password-first", "Choose your own password first: open My Account and choose Create a New Password."), mustChange: true }, 200, cookie);
    }

    /* ---- the tier check, then the grant ----
       A GRANT ONLY EVER WIDENS. It is read after the tier has already refused, and it can turn
       a refusal into an allow — never the other way round. So a bug here fails as "the grant
       does not work", not as "a director lost their own directorate", and clearing every grant
       on the roster restores exactly the behaviour that existed before grants did.

       Nothing reaches `super`: that check stays below and is never consulted against a grant,
       and `assertGrants()` refuses to let the backend start if a grant names a super action.
       Belt and braces on purpose — this is the rule whose failure is worst. */
    let granted = null, grantProfile = null;
    const mayByGrant = async () => {
      if (granted === null) {
        const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
        grantProfile = (rows[0] || {}).profile;
        granted = actionsFor(grantsOf(rows[0] || {}));
      }
      return granted.has(String(body.action));
    };
    if (route.tier !== "user" && !session.a) {
      if (!(await mayByGrant())) return json({ ok: false, error: MSG.directors });
    }
    if (route.tier === "super" && !isSuperTier(session.t)) return json({ ok: false, error: MSG.superOnly });

    /* The directorate-scoped tier. A director writes inside their own directorate and
       nowhere else, and the area is resolved from THEIR OWN record — never from the id the
       request carries, which only names which area is being written. A super admin writes
       any of them.

       S2, 11 August 2026 — AND THE RECORD IT IS RESOLVED FROM IS NO LONGER ONE THE CALLER MAY
       WRITE. This read `profile.directorate` through a substring match, and `directorate` is an
       ordinary roster cell that `adminSavePerson` (tier admin) and the roster import both
       write, so a director could grant themselves this tier in one request and did, on the
       running router. It now reads `profile.area`, which exactly one action writes and that
       action is tier super. `areaOf()` in netlify/lib/store.mjs is the only place that decision
       is made, for every reader. */
    if (route.tier === "area") {
      const wanted = String(body.area || "");
      if (!AREA_IDS.includes(wanted)) return json({ ok: false, error: fmt("srv:admin:not-an-area", "That is not an area.") });
      if (!isSuperTier(session.t)) {
        /* The grant check above already read this profile on the same request (burn hunt
           round 3); read it again only when that check never ran. */
        const profile = grantProfile !== null ? grantProfile
          : ((await sql`SELECT profile FROM people WHERE username = ${session.u}`)[0] || {}).profile;
        const mine = areaOf(profile);
        if (!mine) return json({ ok: false, error: fmt("srv:admin:directorate-not-set", "Your directorate is not set, so there is no page to edit. A super admin can set it.") });
        if (mine !== wanted) return json({ ok: false, error: fmt("srv:admin:directorate-others", "You can edit your own directorate's page. Ask a super admin for the others.") });
      }
    }
  }

  /* A TIMER'S CALL THAT WOULD FIND NOTHING IS ANSWERED WITHOUT THE DATABASE (20 October 2026; netlify/lib/quiet.mjs).
     Only a route with a `quiet` function, and only when that function has proved the caller's key and holds a note
     still good for this call; anything else returns null and goes on down. A wrong key never gets here: it was refused
     above, before the database (XSEC-3). Above the spending ceiling on purpose: the ceiling counts in the database, which is the
     thing this exists not to wake, and a caller that proved the key is the timer the ceiling would let through.
     The request and its exact text ride along for the one door whose key is a signature over them — the form sync's
     (netlify/lib/form-sync-service.mjs): its proof reads the headers and the raw body, never the database, and the
     four body-key callers simply do not take them (CONNECT-HARDENING, 9 December 2026). */
  const deploy = (context && context.deploy && context.deploy.id) || process.env.DEPLOY_ID || "";
  let quietToken;
  if (route.quiet) {
    quietToken = await activity();
    if (quietToken !== undefined) {
      let answer = null;
      try { answer = await route.quiet({ body, req, rawBody: text, deploy, token: quietToken }); } catch (e) { console.error(requestId(), "quiet answer failed:", String(body.action), e && e.message); }
      if (answer) {
        /* A quiet answer from a script-only door is its proof (callerlog.mjs): the
           key was proved against the note before the answer was given. */
        if (SCRIPT_ONLY_DOORS.includes(String(body.action))) {
          await recordCaller(identifyCaller({ action: String(body.action), req, body }));
        }
        /* CREDIT LOG — a quiet answer is a firing that cost no database wake, and its
           row goes to the note store, never the database (netlify/lib/creditlog.mjs):
           recording it here must not become the wake it exists to report the absence of. */
        await recordFiring({ action: String(body.action), source: firingSource(String(body.action), bucket, session), db: false });
        return json(answer, 200, cookie);
      }
    }
  }

  /* THE DATABASE-AWAKE GUARD (13 December 2026; netlify/lib/awakeguard.mjs).
     The quiet answer above did not answer this call, so it is about to proceed
     to the database — the ceiling's upsert first of all. A guarded
     timer/service caller passes the guard here, before any statement: its
     episode is counted in Blobs, and a caller over its hourly episode budget
     is answered the door's quiet/no-work answer instead, recorded in the
     Caller Log and the credit log, at no statement. A signed-in member's
     request never reaches this block — no session action is a guarded door —
     and the script-only doors are identified here from what they presented
     (the policy doors' fingerprint is a hash of the key itself, the form
     sync's of its key id, so a wrong key counts against nobody but its own
     fingerprint). The guard never throws and cannot tell without Blobs, in
     which case the call proceeds exactly as before. */
  if (guardedDoor(String(body.action))) {
    const guardId = callerIdentity || identifyCaller({ action: String(body.action), req, body });
    const verdict = await guardProceed(guardId);
    if (!verdict.allowed) {
      console.error(requestId(), "awake guard refusal:", String(body.action),
        guardId.callerId || guardId.fingerprint || "no-id", "episodes", verdict.episodes);
      await recordGuardRefusal(guardId, verdict.episodes);
      await recordFiring({ action: String(body.action), source: firingSource(String(body.action), bucket, session), db: false });
      return json(guardAnswer(String(body.action), body), 200, cookie);
    }
  }

  /* THE SPENDING CEILING, checked after the tier gate and before the work.
     After, because a request that was going to be refused for permission should be refused for
     permission — a 429 on something you were never allowed to call sends you to the wrong
     problem. Before the work, because the work is what costs.
     It is best-effort: if the counter itself fails, the request PROCEEDS. A limiter that takes
     the site down when its own bookkeeping breaks has turned a billing guard into an outage. */
  try {
    const limited = await checkRate({ action: String(body.action), username: session && session.u, ip: clientIp(req), proven });
    if (limited) {
      console.warn("rate limit:", limited.ceiling, limited.count, String(body.action), (session && session.u) || "anon");
      /* CREDIT LOG — a refused firing still fired, and a flood is the rogue usage this
         log exists to expose, so the refusal is recorded like any other firing. */
      await recordFiring({ action: String(body.action), source: firingSource(String(body.action), bucket, session), db: statementsAsked() > asked0 });
      return json({ ok: false, error: limited.error, rateLimited: true, retryAfter: limited.retryAfter }, 200, cookie);
    }
  } catch (e) { console.error(requestId(), "rate limiter unavailable, allowing the request:", e && e.message); }

  try {
    /* THE EDIT LOG HAPPENS HERE, and only here.
     *
     * Wrapping the dispatch rather than editing 33 handlers is the whole design. A handler
     * cannot forget to log, because it is not asked to; a new action written next year is
     * logged on the day it ships. And `writesSeen()` is zero for anything read-only, so a
     * pane an admin merely OPENS can never produce a row — the privacy rule is enforced by
     * the mechanism instead of by everyone remembering it.
     *
     * A handler that wants the row to read well returns `_log: { summary, prev, next, target }`.
     * It is stripped before the reply so the contract app.js sees is unchanged.
     *
     * The log is written after the action succeeded and never inside its transaction: a
     * failure to log must not undo a change a director watched succeed. It is best-effort and
     * says so in the server log if it fails.
     */
    const span = {};
    /* VIEW AS — the guard's other half. While a view is live the span is marked, and
       netlify/lib/db.mjs refuses a real write before it runs (noteStatement there). The end
       action is exempt: ending a view IS a write — the record's deletion — and it is the one
       change a view is allowed to make. */
    if (viewAs && String(body.action) !== "viewAsEnd") span.viewGuard = true;
    const out = await trackWrites(async () => {
      /* ONE PRESS, ONE ROW. DATA-006, 3 September 2026 — see netlify/lib/idem.mjs for the
         whole mechanism and for why it is a kv row rather than a table.
         HERE, IN THE ROUTER, for the same reason the edit log is: a rule written into four
         handlers is a rule the fifth one forgets. The four creates are named in idem.mjs and
         nowhere else, an EDIT is excluded by the predicate there, and a call with no
         `requestKey` — every existing client, script and suite — gets no key back and reaches
         the handler exactly as it always did.
         `asMaintenance` on both reads and writes: the bookkeeping this does must never count
         as an edit, or a replayed create would put a second row in the edit log for a write
         that never happened. */
      const idemKey = idemKeyFor(String(body.action), body, session && session.u);
      if (idemKey) {
        const already = await asMaintenance(() => firstReply(idemKey));
        if (already) return already;
      }
      /* `rawBody` — the exact text read above, for the one kind of action that must check a
         signature over the bytes it was sent (Badger SPILL's, netlify/lib/spill-service.mjs). */
      /* PLAT-C2 Build 2 — server messages read the overrides document through srvtext's
         cache; priming here (ten-second TTL, so usually no read at all) is what lets a
         saved srv: wording reach the reply this request is about to build. The
         withoutDatabase branch above is deliberately not primed: waking the database is
         the thing it exists to avoid. */
      await primeSrvText();
      const res = await route.run({ body, req, context, session, token, setCookie, rawBody: text, quiet: { token: quietToken, deploy } });
      /* A REFUSAL THE HANDLER ASKED TO HAVE RECORDED. S1, 11 August 2026.
         `writesSeen()` is zero for a refusal — nothing was written — so the rule above could
         never produce a row for one, and the most interesting thing that can happen on a
         permission check went unrecorded while its successes were logged. A handler declares
         the exception by returning `_log: { refused: true, … }`; it is still the router that
         writes the row, and a read cannot ask for one because a read returns no such flag. */
      const refused = !!(res && res._log && res._log.refused);
      /* AN EXPORT IS AN ACT, NOT A LOOK. AUD-001, 3 September 2026.
         `writesSeen()` is zero for a read, which is the rule that stops this log becoming a
         record of which panes an admin opened — and six actions hand a whole file over: the
         roster, the edit log, the events file, the notice acceptances, the training records and
         the sign-in addresses. Downloading the roster is not looking at a screen; it is taking a
         copy of everybody's details out of the building, and it left no trace at all.
         DECLARED BY THE HANDLER, exactly as `refused` is, and for the same reason: a read cannot
         opt in by accident, because a read that returns no flag gets no row. What the handler
         puts in `_log.next` is what is recorded — a count and any filter — and the payload is
         never one of them. */
      const exported = !!(res && res.ok && res._log && res._log.export);
      /* ONE ROW PER ITEM, WHEN A HANDLER ASKS (BC-15, 5 October 2026). A bulk action that applies several single
         actions' work — Approve Selected in Badger Compass — returns `_logs`, each entry the action, body and result a
         single call would have had, and each is written as that single call's row would be: same action, same shape.
         Still only after a write, and still here, in the router; the bulk call itself writes no row of its own. */
      const many = res && res.ok && Array.isArray(res._logs) ? res._logs : null;
      /* VIEW AS — the end action's row names the ADMIN. Inside a view `session` is the
         member's, so a row written from it would name the person who was looked at as the
         person who acted. For this one action the log is written from the admin's kept
         session instead. No other row can arise inside a view — the guard refuses every
         other write before it runs — so this is the only place the swap reaches the log. */
      const logSession = viewAs && String(body.action) === "viewAsEnd" && adminSession ? adminSession : session;
      if (many && writesSeen() && session) {
        try {
          /* The name and tier ride the session read (burn hunt round 3); a view's end is the
             admin's act, and the admin session carries their own. */
          const who = [{ name: logSession.name || "", tier: logSession.t || "" }];
          for (const e of many) {
            await editlog.record({
              session: logSession, action: String(e.action || body.action), body: e.body || body, result: e.result || {}, ip: clientIp(req),
              name: (who[0] || {}).name || "", tier: (who[0] || {}).tier || "",
            });
          }
        } catch (e) { console.error(requestId(), "edit log write failed:", body.action, e); }
      } else if (res && ((res.ok && writesSeen()) || refused || exported) && session) {
        try {
          const who = [{ name: logSession.name || "", tier: logSession.t || "" }];
          await editlog.record({
            session: logSession, action: String(body.action), body, result: res, ip: clientIp(req),
            name: (who[0] || {}).name || "", tier: (who[0] || {}).tier || "",
            force: refused || exported,
          });
        } catch (e) { console.error(requestId(), "edit log write failed:", body.action, e); }
      }
      /* SWP-13 (API-10) — EVERY REFUSAL REACHES THE FUNCTION LOG under this request's reference, so "it did not save" has
         something to search on: the action and the sentence the member was shown, never the body they sent. */
      if (res && res.ok === false) console.warn(requestId(), "refused:", String(body.action), String(res.error || "").slice(0, 160));
      /* Remembered AFTER the log row, so the reply that is handed back on a repeat is the one
         that was actually recorded. Only an `ok` reply: a refusal wrote nothing, and a member
         who corrects what was wrong and presses again must reach the handler. */
      if (idemKey && res && res.ok) await asMaintenance(() => rememberReply(idemKey, res));
      return res;
    }, span);
    /* Anything that wrote, housekeeping included and check-ins excepted (db.mjs › asCheckIn), spoils every quiet note,
       before the reply goes out, so the next timer call cannot be answered from a note older than this write. */
    if (span.all > 0) await markActivity(String(body.action));
    /* A successful run of a script-only door is its proof (callerlog.mjs), recorded
       after trackWrites closes so the identification can neither spoil a quiet note
       nor count as the call's own activity. A refusal records nothing: the key was
       not proved, and an unproven call is recorded nowhere. */
    if (out && out.ok && SCRIPT_ONLY_DOORS.includes(String(body.action))) {
      await recordCaller(identifyCaller({ action: String(body.action), req, body }));
    }
    if (out && Object.prototype.hasOwnProperty.call(out, "_log")) delete out._log;
    if (out && Object.prototype.hasOwnProperty.call(out, "_logs")) delete out._logs;
    /* VIEW AS — every answer inside a view carries the word that a view is live, so the page
       can keep the banner up on every screen the member's Connect shows. The end action's
       answer does not carry it: the view is over, and the page reloads into the admin's own
       Connect, whose answers carry no such word. */
    if (viewAs && String(body.action) !== "viewAsEnd" && out && typeof out === "object") {
      out.viewAs = { name: viewAs.name, username: viewAs.target };
    }
    /* VIEW AS — THE IDENTITY HAND-OFF. The client keeps who it is signed in as in its own
       store (loadSession in app.js) and a reload restores that store, so a view that only
       swapped the server's answers would leave the member's data wearing the admin's name
       in the header and on My Account. The start and end replies therefore carry the
       session payload's `user` (and the person's prefs) for who the client is about to
       become — the member on a start, the admin back again on an end — built by the same
       sessionPayload the sign-in doors answer with, so the shape cannot drift from a real
       sign-in. For the member's payload the method is read as a password sign-in: their
       own credential state decides the flags, not the admin's door. */
    if (out && out.ok && String(body.action) === "adminViewAsStart" && out.viewAs && out.viewAs.username) {
      const p = await personRow(out.viewAs.username);
      if (p) { const payload = await sessionPayload(p, "", "password"); out.user = payload.user; out.prefs = payload.prefs; }
    }
    if (out && out.ok && String(body.action) === "viewAsEnd" && adminSession) {
      const p = await personRow(adminSession.u);
      if (p) { const payload = await sessionPayload(p, "", adminSession.m); out.user = payload.user; out.prefs = payload.prefs; }
    }
    /* CREDIT LOG — the firing ran. Recorded here, after trackWrites has closed, so the
       row is outside the write span: it cannot spoil a quiet note, enter the edit log,
       or count as the firing's own activity. Whether it touched the database is the
       statement delta, not the span — a check-in write wakes the database exactly as
       much as any other statement, and the log's question is what the firing cost. */
    await recordFiring({ action: String(body.action), source: firingSource(String(body.action), bucket, session), db: statementsAsked() > asked0 });
    return json(out, 200, cookie);
  } catch (err) {
    /* CREDIT LOG — a firing that failed still fired, and may have written half of what
       it meant to. Recorded first, before the problem machinery below adds statements
       of its own, so the delta is the firing's and not the recording's. */
    await recordFiring({ action: String(body.action), source: firingSource(String(body.action), serviceBucket(String(body.action)), session), db: statementsAsked() > asked0 });
    /* VIEW AS — a write refused by the guard is not a failure. Nothing was written, nobody
       needs a problem report, and the answer is the read-only sentence with the banner's
       word attached so the page keeps it up. It is answered here, before the failure
       machinery below, for exactly that reason. */
    if (err && err.viewAsRefusal && viewAs) {
      return json({ ok: false, error: VIEW_AS_READ_ONLY.replace("{name}", viewAs.name),
                    viewAs: { name: viewAs.name, username: viewAs.target } }, 200, cookie);
    }
    console.error(requestId(), "action failed:", body.action, err);
    /* PROBLEM REPORTS, 14 November 2026 — THE FAILURE IS RECORDED, under this request's own reference,
       with who was signed in and the action they were running: the record Admin › Problem Reports reads,
       and the count the burst alert email is sent on (netlify/actions/problems.mjs). recordProblem never
       throws, and the reply below is the one it always was. */
    const problemDetail = String((err && (err.stack || err.message)) || err || "");
    const problem = { ref: requestId(), source: "server", username: (session && session.u) || "",
                      action: String(body.action || ""), detail: problemDetail };
    await recordProblem(problem);
    /* A failure may have written half of what it meant to, so it spoils the quiet notes too. */
    await markActivity("failed");
    if (await databaseFailed()) await noteDatabaseDown().catch(() => {});
    /* Nobody sees the reason but a caller holding the build key. A stack trace on a public
       endpoint is a map of the backend; a generic message with no way to see the real one is
       a day lost to guessing. This is the middle. */
    const key = process.env.BOOTSTRAP_SECRET || "";
    const detail = key && sameHash(String(body.secret || ""), key)
      ? { detail: String((err && err.stack) || err).slice(0, 900) }
      : {};
    /* SWP-13 — `failed` marks the one reply a member cannot act on, so the page can show this request's reference
       beside it; the line above already carries the same id in the function log. */
    return json({ ok: false, error: MSG.failed, failed: true, ...detail }, 200, cookie);
  }
}

function json(obj, status = 200, cookie = "") {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (cookie) headers["set-cookie"] = cookie;
  /* ERR-002 — THE ID GOES ON THE RESPONSE, NEVER IN THE BODY. Every reply this router sends
     is built here, so one line covers all of them, and no action's JSON shape changes — which
     is what keeps gates/parity.mjs, the Mock and app.js out of it entirely. */
  const rid = requestId();
  if (rid) headers["x-request-id"] = rid;
  /* Measurement only, and only when the flag is on. It reports how many statements THIS
     request cost, which is the number Q21 is about — not a running total. */
  if (process.env.BSI_COUNT_SQL === "1") headers["x-sql-count"] = String(statementCount());
  return new Response(JSON.stringify(obj), { status, headers });
}

/* Exported for the tier table check in gates/parity.mjs and for the seed script. */
export { ROUTES, acadYear, nickParts, makeCredential };
