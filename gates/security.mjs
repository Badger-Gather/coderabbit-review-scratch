/* SECURITY GATE — the thirteen invariants that must not weaken without somebody saying so.
   =============================================================================
   Asked for by Nicholas on 14 August 2026 ("I will also be adding to that shortly through some
   security analysis and other fail-safe measures") and ruled on again on 22 August, when the
   answer to "are all the security issues fixed" turned out to be that nothing in this build
   looks for them: the `safety` dimension held exactly one check, portready, whose whole scope
   is a real address or a credential reaching repo/. That is a disclosure check, not a security
   check, and a green run said nothing at all about sign-in, sessions, passwords or deletion.

   WHAT THIS IS FOR. Not finding new holes — a gate cannot do that. Every guard below records a
   property that is TRUE TODAY, measured, and fires the day it stops being true. Each one is a
   silent failure: nothing else in the suite notices, the site keeps working, and the weakening
   is invisible in a diff nobody reads closely. That is the whole class this gate exists for.

   SOURCE ONLY. No database, no browser, no network — so it belongs in the run that happens on
   every change rather than in the audit pass somebody remembers to run.

   THE THIRTEEN, and the incident behind each:

     1  public-surface          the set of actions callable signed-out is exactly the five that
                                are meant to be. This build has already shipped an ungated
                                `contacts` read past every green gate; a sixth public action is
                                the same defect, and it arrives as one word in a diff.
     2  cookie-flags            the session cookie keeps HttpOnly, Secure and a SameSite that is
                                not None. Losing HttpOnly hands the session to any script on the
                                page; losing SameSite is the only thing standing between this
                                backend and a cross-site POST, because /api accepts text/plain,
                                which a browser sends cross-origin with no preflight.
     3  password-cost           PBKDF2 stays at 210,000 iterations of SHA-256 or more. A
                                downgrade changes one number and nothing observable.
     4  session-not-stored      the sessions table gets the SHA-256 of the token, never the
                                token. If it ever gets the token, a database read is a login.
     5  lockout-floors          five failures per address in fifteen minutes, fifty per network.
                                Raising these is how a lockout quietly stops being one.
     6  sql-shape               every query is the tagged template. The call form and an
                                interpolation inside a quoted string are the two ways this
                                codebase could start building SQL out of strings.
     7  error-text              no exception text is returned to the client. A stack trace in a
                                reply is a map of the backend.
     8  secret-logged           no credential, secret, hash or salt reaches a console call.
                                Netlify keeps function logs.
     9  validate-before-delete  `bootstrap` checks the password BEFORE its five DELETEs. Until
                                22 August it did not: a re-seed with a short password deleted
                                the account and then refused, leaving neither the old one nor a
                                new one. This guard is that fix, held.
    11  headers                 netlify.toml's site-wide block sends Permissions-Policy (denying camera, microphone,
                                geolocation, payment, USB and fullscreen, never the clipboard), Cross-Origin-Opener-
                                Policy and Cross-Origin-Resource-Policy, both same-origin. PT-4, 5 Oct 2026: the
                                pentest found all three missing, and a header is one deleted line with nothing
                                observable — so this is the guard that stops them going quietly.
    10  log-forgery             a content-policy report cannot forge a line in the function log.
                                Contract rule 10. That branch is reachable by any unauthenticated
                                caller and put three values off the request body into the log raw,
                                so one POST carrying a newline wrote two entries and the second
                                read like a genuine report. This guard and 12 RUN the code rather
                                than only reading it.
    12  prototype-keys          the router refuses `__proto__`, `constructor` and `prototype` as a key ANYWHERE in a
                                request body, after JSON.parse and before any action is looked up, and the demo
                                dispatcher does the same on its first line. SWP-4, 5 Oct 2026: a census found 148
                                computed-key writes, 96 with no guard of their own nearby, so one refusal in front of
                                all of them is the guard, and the walk is run here on a body that buries the name
                                past 300,000 objects so a count cap cannot creep back in and fail open.
    13  service-buckets         a server's action (SPILL, the public website, the four scripts) is proved by the
                                function its handler uses — derived off the router's PROOFS map and its imports —
                                after the action lookup and before the database and the count, and the limiter's
                                own rateKey(), RUN here, never puts an unproven call in that server's bucket.
                                XSEC-3, 25 Oct 2026: the bucket was chosen by the action's name, so unsigned calls
                                at sixty a minute shut the real server out.

   WHAT IT DOES NOT CHECK, said plainly so a green run is not read as more than it is: it does
   not test the running server, it does not attempt any attack, it does not check the database
   grants, the Netlify environment, the dependency tree, or anything about the client. It reads
   ten facts out of four files — nine of them by reading, and the tenth by lifting the policy
   report's line builder out of api.mjs and running it over a hostile body. A clean run means
   those ten facts are unchanged — nothing more.

   Prints findings and exits 0 — read stdout, never the exit code.

   BSI_ROOT overrides the package root, which is how gates/cal_security.mjs breaks each guard
   in a COPY under the system temp directory and never touches the working tree. That is
   deliberate: a calibration that mutates the real tree and restores it on the next line has
   already, in this project, been interrupted mid-run and left the damage behind as a baseline. */

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, "..");

const F = [];
/* GATES-14 · THE CORPUS. This gate printed four lines and none of them was a number: "no
   findings — the ten invariants are unchanged", and nothing else. A clean run and a run that
   examined nothing produced output that differed only in whether the files were findable. Every
   tier-1 sibling prints one — parity names its three action counts, portready its file and image
   counts, render its per-width totals — and this is the gate Nicholas asked for by name. These
   counters are filled by the invariants as they run, so the line is a measurement of THIS run. */
let sqlFiles = 0, sqlTemplates = 0, sqlHoles = 0;
let errorKeyMatches = 0, gatedErrorReplies = 0, errorTextStored = 0;
let serviceActions = 0, serviceBuckets = 0;
const find = (sev, code, what, detail = "") => F.push({ sev, code, what, detail });

const read = (rel) => {
  const p = join(ROOT, rel);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
};

/* Comments are not code. The tier scan below counted a SIXTH public action on 22 August because
   the paragraph above ROUTES explains the tiers and contains the string `tier: "public"`. */
const stripComments = (s) => s
  /* Blanked, NOT deleted. Deleting a block comment shortens the file and every line number
     reported after it is wrong — this gate's first run sent a reader to db.mjs:108 for a
     finding that is at :171. A line number in a finding is a promise. */
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
  .replace(/^[ \t]*\/\/.*$/gm, "");

const API = "netlify/functions/api.mjs";
const AUTH = "netlify/lib/auth.mjs";

const api = read(API);
const auth = read(AUTH);

if (api === null) find("P0", "missing", `${API} is not where this gate expects it`);
if (auth === null) find("P0", "missing", `${AUTH} is not where this gate expects it`);

/* ---- 1. THE PUBLIC SURFACE -------------------------------------------------------------- */
/* `ingestNewsletter`, 3 October 2026 — the leaders mailing list feeder. A caller with no session
   by construction (Apps Script in directors@badgersupports.org), locked the way `bootstrap` is:
   NEWSLETTER_INGEST_KEY must be set and must match under sameHash(), and a wrong key gets the same
   "Unknown action." as an action that does not exist. netlify/actions/newsletters.mjs. */
/* `mailTransport`, 8 October 2026 — the intranet's email sender (WELCOME-EMAIL). Apps Script in a Badger Supports Google
   account, so it has no session either, and it is locked the same way: MAIL_TRANSPORT_KEY must be set and must match
   under sameHash(), and a wrong key gets "Unknown action.". It hands out only emails a super admin approved, and takes
   back only what became of them. netlify/actions/mail.mjs. */
/* The ten Badger SPILL server actions, landed 9 October 2026 (SPILL-INTRANET; netlify/actions/spill.mjs). Called by
   Badger SPILL's server, which has no session here by construction, and locked by a signature over the request bytes
   with a key from SPILL_SERVICE_KEYS, a five-minute timestamp window and a one-use nonce (netlify/lib/spill-service.mjs).
   Any failure — or the variable unset — answers "Unknown action.", exactly like an action that does not exist.
   And `spillAccountSetup`: the page a new member opens from their Badger SPILL onboarding page to choose their first
   password. Signed out by definition — the account has never had a password — and locked by its token instead: 256
   random bits, stored only as a hash, two hours to live, only for an account Badger SPILL made and that has no password
   of its own yet, spent in the statement that sets the password. */
/* `registerEmailSend` and `markEmailSent`, 16 October 2026 — the Prof Dev Newsletter's open counts (EMAIL-OPENS). Apps
   Script in nicholas@badgersupports.org, so no session, and locked the way `ingestNewsletter` is: EMAIL_SENDS_KEY must be
   set and must match under sameHash(), and a wrong key gets "Unknown action.". The first makes one send row and returns
   its id; the second sets that row's sent time and count. Neither takes or returns an address, a name or an open code.
   netlify/actions/opens.mjs. */
/* `volBackup`, 19 October 2026 — the volunteer sign-up backup workbook (VOLUNTEER SIGN-UPS). Apps Script bound to a
   workbook in directors@badgersupports.org, so no session, and locked the way `mailTransport` is: VOL_BACKUP_KEY must
   be set and must match under sameHash(), and a wrong key gets "Unknown action.". It reads sign-ups changed after a
   number it names, and writes only its own bookkeeping (when it last pulled and confirmed, and a problem it met) —
   never a sign-up. netlify/actions/volunteer.mjs. */
/* `publicEvents` and `publicResourceExport`, 20 October 2026 — badgersupports.org's build reading the events and the
   resources a director made public (PUBLIC-EVENTS-EXPORT, PUBLIC-RESOURCES-AND-WALL; netlify/actions/public.mjs). A
   server with no session, locked the way Badger SPILL's door is — a signature over the request bytes with a key from
   PUBLIC_SITE_SERVICE_KEYS, a five-minute window and a one-use nonce (netlify/lib/public-service.mjs) — and any
   failure, or the variable unset, answers "Unknown action.". */
/* `publicFormIngest` and `publicSsoToken`, 20 October 2026 — badgersupports.org's server handing over a form somebody
   filled in there, and trading a staff member's one-use sign-in code for a signed assertion (netlify/actions/publicsite.mjs). Locked by the
   same signature, verifyPublicCall(); `publicSsoToken` also answers "Unknown action." while its signing secret is
   unset. Declared here 21 October 2026: the commit that added them left this gate reporting them as a P0.
   `publicFormFilePiece`, 24 October 2026 (APPLICATION-FORMS-24OCT) — one piece of a PDF that answer said it carries,
   behind the same signature; a piece for a file no answer named is refused before anything is stored.
   `publicSsoStatus`, 25 October 2026 (SIGNIN-PARITY item 4) — the same server asking again about somebody still signed
   in there, behind the same signature and the same secret; it reads one row and writes nothing. */
/* `policySyncMappings` and `policySyncFromDoc`, 15 November 2026 (POLICY-SYNC-DOC-MASTER) — the governing
   Doc poller's two calls (netlify/actions/policies.mjs). Public because the poller is an Apps Script with no
   Connect session; the shared key it presents is its credential, checked under sameHash(), and a wrong key
   gets "Unknown action.". Mappings reads only which register entries the Doc's tabs map to; FromDoc applies
   one section's text to the entry that maps to it — the Doc is the master (his ruling, 15 November 2026),
   and nothing the pair carries runs the other way. Declared here in the second Connect pass: the doc-master
   build left this gate reporting both as a P0, the same miss the 21 October 2026 note above records.
   `publicNotify`, 15 November 2026 (PUBLIC-SITE-WORKSHOP-NOTIFY) — the public website's delivery pass
   handing over one held form notice, behind the same signature as publicFormIngest (verifyPublicCall);
   Connect queues the owning team's email and the call names no recipient. */
/* `inviteOpen` and `inviteFinish`, 21 October 2026 (INVITE-21OCT) — the page a person opens from an account invitation
   (repo/invite.html). Public because they have no account until they finish; the 256-bit token in the link is the
   credential, and only its hash is stored (netlify/actions/invites.mjs). */
/* `publicStatus` — the public Status page's one read (repo/status.html). Public
   because the page must open when sign-in does not; it takes nothing from the request, is answered from the timers'
   check-ins without the database, and says only the overall state, each broad part's state and the time
   (netlify/actions/health.mjs). */
/* `signinConfig`, `googleStart`, `spillSigninQuotes` and `publicSigninQuotes`, 30 October 2026 (GOOGLE-SIGNIN;
   netlify/actions/signin.mjs). signinConfig tells a sign-in form whether Google is its route and hands it the shared
   quotes: it names nobody and reads two settings. googleStart is one press of Sign In with Google on: public because
   there is no session yet, behind login's network ceiling, its country rule and its lockout; it makes no account and
   says nothing about whether an address exists, and the Google callback (a GET, not an action) does the verifying. The
   two quote reads are the other sites' servers, behind their own signatures, answering "Unknown action." otherwise. */
/* Hiring intake/status, 5 November 2026 (netlify/actions/publicsite.mjs and hiring.mjs):
   publicReceipt is the public site's signed server handoff, protected by verifyPublicCall's
   request HMAC, timestamp and one-use nonce. It uses the canonical stored applicant recipient,
   all declared PDF readiness and one receipt dedupe; caller-supplied sender/template is not authority.
   applicantHiringRequestAccess acknowledges generically, mails only a matching stored applicant,
   and bounds requests by dedupe and a per-application daily ceiling. applicantHiringRedeem spends
   the stored hash of a one-use mailbox token atomically and sets a short Secure/HttpOnly/Strict cookie.
   applicantHiringProgress reads only that hashed cookie session, never a body ref/email selector,
   and returns the caller's minimal outcome/checklist/session projection without answers, PDFs,
   reviewer notes or recommender content. (A change-my-session action stood here briefly on
   23 November 2026 and was removed the same day under Nicholas's one-session ruling: a cycle
   runs one training session, so there is no session choice for an applicant to change, and
   this surface is read-only again.) applicantHiringEndSession revokes/clears only that scoped
   session. These are intentionally reachable without a staff account; they create no People row.
   ops/hiring-lifecycle.test.mjs holds token/session/projection boundaries; suite_matrix.mjs holds
   the signed-door refusals. Adding these exact names does not permit any undeclared public action. */
/* `passkeyAuthOptions` and `passkeyAuthFinish`, 13 November 2026 (NATIVE PASSKEYS;
   netlify/actions/passkeys.mjs). They replace `passkeyConfig` and `passkeyStart` of the retired
   Auth0 route (declared here 12 November 2026, and removed from the list with that route).
   passkeyAuthOptions is the sign-in form asking for a passkey challenge: public because there is
   no session yet, behind login's network ceiling, its country rule and its lockout, all keyed
   without naming anybody; an unknown, inactive or passkey-less address is answered with the one
   generic refusal, and the call writes nothing but a hashed, single-use challenge that lives
   five minutes and is bound to the account it was minted for. passkeyAuthFinish is the answer
   to that challenge: it spends the challenge as it reads it, verifies the device's signature
   against the stored public key, and only then opens a session, with the same payload the
   Google return takes; every refusal is the same generic sentence, and a failed or cancelled
   attempt is never counted toward the password lockout. Binding or removing a passkey is not
   public: both stand behind a signed-in session and a sign-in from the last few minutes.
   `signinLookup`, 12 November 2026 (the identifier-first ladder; netlify/actions/signin.mjs):
   the sign-in form's one account-shaped question — which rungs (passkey, Google, password) an
   address's ladder holds. Public because there is no session yet; behind login's network
   ceiling and its lockout, both keyed without naming anybody; it writes nothing and counts
   toward nothing, and it answers in one constant shape in which an address nobody holds is
   offered the password rung and fails there exactly as a wrong password does.
   `reportProblem`, 14 November 2026 (the crash screen's own report; netlify/actions/problems.mjs):
   public because a crash can happen signed out — the sign-in page is a page. It accepts only a
   reference in the server-issued shape, answers a reference the server already holds a row for
   without writing a second row, reads the username from the call's own token rather than the
   body, and replies with one boolean. It reads nothing back and names nobody. */
/* `formSyncPush`, 15 November 2026 (FORM-SYNC; netlify/actions/formsync.mjs) — the EXEC workbook
   Apps Script's signed delivery of form responses. Public because the script holds no Connect
   session; its credential is the form-sync keyring's HMAC signature (FORM_SYNC_SERVICE_KEYS — the
   SPILL/public scheme byte for byte, nonces spent under the form-sync: prefix, a key under 32
   characters ignored), and an unset keyring answers exactly like an unknown action. A refused
   delivery stages nothing; a genuine one only stages the batch — the sync's own run applies
   nothing an admin has not allowed in the sync settings, and every other sync action is
   admin-gated. Declared here in the third Connect pass: the form-sync build left this gate
   reporting it as a P0, the same miss the 21 October 2026 note above records. */
/* THE LEADERSHIP ONBOARDING FORM'S PUBLIC DOORS (the onboarding port, 23 November 2026).
   applicantOnboardingForm / applicantOnboardingSubmit are the applicant-session door, the
   same public door as the applicantHiring* actions: the applicant token in the cookie names
   the person, and nothing else is read from the request. spillProfileUpdate and
   spillAgreementAcceptance are Badger SPILL's server writing behind SPILL_SERVICE_KEYS,
   like the spill* doors around them. The form's member and admin doors (onboardingForm,
   onboardingSubmit, adminOnboarding*) are not public and stay out of this list. */
/* THE EXIT SURVEY'S PUBLIC DOORS (29 November 2026). exitSurveyOpen / exitSurveySubmit are
   the surveyed person's doors: the person has left and holds no Connect session, so the
   survey page and its one submission stand open, and the link's token is the credential —
   a 256-bit value kept in the database only as its SHA-256, naming the one survey row it
   was sent for. Open reads that row and nothing else; Submit writes that row's one answer,
   and a second submission is refused. Neither door reads or names anybody the token did
   not already name. */
/* The centre console's three doors (netlify/actions/centre.mjs, multi-organisation Phase 5,
   2 December 2026): centreStatus, centreDisable, centreReinstate. Public in this list's sense
   only: the caller is the centre console, which holds no Connect session, and the credential
   is the centre's Ed25519 signature over the instruction, verified against the public key
   this instance's own config pins. An instance whose config pins no key answers all three
   exactly like an unknown action, so on such an instance there is no surface here at all;
   on a pinned one, a wrong key, a spent id, an expired instruction or a reason other than
   safety/abuse is refused and the refusal is recorded. The doors carry operations data only:
   a status read, an instance-wide disable, and its reinstatement. */
/* THE STANDALONE PAGES' WORDING READ (the editability fix, 3 December 2026). publicCopyText
   is the five standalone pages' and the accessibility panel's door into the copy system:
   it takes no input beyond its name and answers only the saved wordings under those pages'
   six key prefixes (appstatus:, invite:, onb:, formfile:, exit:, a11y:) out of the overrides
   document. Those pages are public and their built-in words already ship in readable script,
   so a saved wording for them is no more secret than the page itself; nothing else — no
   other prefix, no links, icons, styles or blocks — is in its answer. netlify/actions/
   content.mjs, beside the overrides action it reads the same document as. */
const DECLARED_PUBLIC = ["applicantHiringEndSession", "applicantHiringProgress", "applicantHiringRedeem", "applicantHiringRequestAccess", "applicantOnboardingForm", "applicantOnboardingSubmit", "bootstrap", "centreDisable", "centreReinstate", "centreStatus", "exitSurveyOpen", "exitSurveySubmit", "forget", "formSyncPush", "googleStart", "ingestNewsletter", "inviteFinish", "inviteOpen", "login", "mailTransport", "markEmailSent", "noticeDoc", "passkeyAuthFinish", "passkeyAuthOptions",
  "policySyncFromDoc", "policySyncMappings", "publicAlumniHistory", "publicCopyText", "publicDeliveryDetail", "publicEvents", "publicFormDefinitions", "publicFormFilePiece", "publicFormIngest", "publicFormWording", "publicSaveFormWording", "publicLegalDocuments", "publicNotify", "publicReceipt", "publicResourceExport", "publicSigninQuotes", "publicWallNotes", "publicSsoStatus", "publicSsoToken", "publicStatus", "publicTeam", "registerEmailSend", "reportProblem", "resume",
  "safetyExitConfig", "signinConfig", "signinLookup", "spillAccountFeed", "spillAccountSetup", "spillAccountSetupLink", "spillAccountStatus", "spillAgreementAcceptance", "spillApplicantAccount", "spillAppointmentUpdate",
  "spillPolicyAcceptance", "spillPolicyDocument", "spillProfilePhoto", "spillProfileUpdate", "spillReadinessUpdate", "spillSetProfilePhoto", "spillResourceExport", "spillSigninQuotes", "spillSsoToken", "spillSuspendAccount",
  "spillTrainingEvents", "volBackup"];

if (api !== null) {
  const files = [API, ...readdirSync(join(ROOT, "netlify", "actions"))
    .filter((f) => f.endsWith(".mjs")).map((f) => `netlify/actions/${f}`)];
  const found = [];
  for (const rel of files) {
    const lines = stripComments(read(rel) || "").split("\n");
    lines.forEach((l, i) => {
      if (!/tier:\s*"public"/.test(l)) return;
      for (let j = i; j >= Math.max(0, i - 8); j--) {
        const m = /^\s{2,4}([A-Za-z][A-Za-z0-9_]*):\s*\{\s*$/.exec(lines[j]);
        if (m) { found.push(m[1]); return; }
      }
      found.push(`unnamed@${rel}:${i + 1}`);
    });
  }
  const set = [...new Set(found)].sort();
  const extra = set.filter((n) => !DECLARED_PUBLIC.includes(n));
  const gone = DECLARED_PUBLIC.filter((n) => !set.includes(n));
  if (extra.length)
    find("P0", "public-surface", `${extra.length} action(s) are callable signed out and are not declared: ${extra.join(", ")}`,
      "if that is deliberate, add the name to DECLARED_PUBLIC in this file, in a commit that says why it is safe signed out");
  if (gone.length)
    find("P1", "public-surface", `declared public but no longer found: ${gone.join(", ")}`,
      "the declaration is stale — remove the name so the list keeps meaning something");
}

/* ---- 2. THE SESSION COOKIE -------------------------------------------------------------- */
if (auth !== null) {
  const line = (stripComments(auth).split("\n").find((l) => /\$\{SESSION_COOKIE\}=|SESSION_COOKIE \+ "="/.test(l) && /Path=\//.test(l))) || "";
  if (!line) find("P0", "cookie-flags", "the session cookie is not built where this gate looks for it",
    `expected one line in ${AUTH} carrying SESSION_COOKIE and Path=/`);
  else {
    for (const flag of ["HttpOnly", "Secure"])
      if (!new RegExp(flag, "i").test(line)) find("P0", "cookie-flags", `the session cookie no longer sets ${flag}`, line.trim().slice(0, 120));
    const ss = /SameSite=(\w+)/i.exec(line);
    if (!ss) find("P0", "cookie-flags", "the session cookie no longer sets SameSite", line.trim().slice(0, 120));
    else if (/^none$/i.test(ss[1])) find("P0", "cookie-flags", "the session cookie is SameSite=None, so it is sent on cross-site requests",
      "/api accepts text/plain, which needs no preflight — SameSite is the CSRF defence here");
  }
}

/* ---- 3. PASSWORD COST ------------------------------------------------------------------- */
if (auth !== null) {
  const it = /PBKDF2_ITERATIONS\s*=\s*(\d+)/.exec(auth);
  const algo = /PBKDF2_ALGO\s*=\s*"([^"]+)"/.exec(auth);
  if (!it) find("P0", "password-cost", "PBKDF2_ITERATIONS is not declared where this gate looks");
  else if (Number(it[1]) < 210000) find("P0", "password-cost", `PBKDF2 is down to ${it[1]} iterations, from 210000`);
  if (!algo) find("P0", "password-cost", "PBKDF2_ALGO is not declared where this gate looks");
  else if (!/sha256/i.test(algo[1])) find("P0", "password-cost", `the password hash is ${algo[1]}, not SHA-256`);
  if (!/pbkdf2\(/.test(auth)) find("P0", "password-cost", "nothing in auth.mjs calls pbkdf2 any more");
}

/* ---- 4. THE SESSION TOKEN IS NEVER STORED ----------------------------------------------- */
if (auth !== null) {
  const a = stripComments(auth);
  if (!/createHash\("sha256"\)/.test(a))
    find("P0", "session-not-stored", "auth.mjs no longer hashes the session token with SHA-256");
  if (!/INSERT INTO sessions\s*\(token_hash/.test(a))
    find("P0", "session-not-stored", "the sessions insert no longer writes token_hash as its first column",
      "if the column list moved, update this guard in the same commit — do not let it go quiet");
  if (/INSERT INTO sessions\s*\(\s*token\b/.test(a))
    find("P0", "session-not-stored", "the sessions table is being given the token itself",
      "a database read then equals a login for every signed-in member");
}

/* ---- 5. LOCKOUT FLOORS ------------------------------------------------------------------ */
if (auth !== null) {
  const num = (name) => { const m = new RegExp(name + "\\s*=\\s*(\\d+)").exec(auth); return m ? Number(m[1]) : null; };
  const checks = [
    ["LOCKOUT_FAILURES", 5, (v) => v > 5, "wrong tries allowed at one address"],
    ["LOCKOUT_IP_FAILURES", 50, (v) => v > 50, "wrong tries allowed from one network"],
    ["LOCKOUT_WINDOW_MIN", 15, (v) => v < 15, "minutes the count is kept for"],
  ];
  for (const [name, was, weaker, what] of checks) {
    const v = num(name);
    if (v === null) find("P0", "lockout-floors", `${name} is not declared where this gate looks`);
    else if (weaker(v)) find("P0", "lockout-floors", `${name} has weakened: ${v} ${what}, from ${was}`);
  }
}

/* ---- 6. THE SHAPE OF EVERY QUERY -------------------------------------------------------- */
{
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : (e.name.endsWith(".mjs") ? [`${dir}/${e.name}`] : []));
  const files = existsSync(join(ROOT, "netlify")) ? walk("netlify") : [];
  /* DECLARED, never inferred — portready's lesson. db.mjs is where the tagged template is
     implemented (`export function sql(strings, ...values)`), so it is the one file that calls
     sql() legitimately. Exempting the file rather than the line keeps the exemption readable;
     if a second query ever appears in db.mjs it is exempt too, which is the cost. */
  const SQL_DEFINITION = "netlify/lib/db.mjs";
  for (const rel of files) {
    const body = stripComments(read(rel) || "");
    body.split("\n").forEach((l, i) => {
      if (/\bsql\s*\(/.test(l) && rel !== SQL_DEFINITION)
        find("P0", "sql-shape", `${rel}:${i + 1} calls sql() instead of using the tagged template`,
          "the tagged template is what parameterises — the call form does not");
    });
    /* THE WHOLE TEMPLATE, NOT ITS FIRST LINE. SEC-12, 16 September 2026. The quoted-interpolation
       test was `/sql`[^`]*['"]\$\{/` applied LINE BY LINE, so it required the backtick and the
       interpolation to be on the same line — and most of this backend's statements are
       multi-line, which is the shape it could not see:
           const a = await sql`SELECT * FROM kv WHERE key = '${bad}'`;     <- flagged
           const b = await sql`SELECT * FROM kv                            <- missed
                                WHERE key = '${bad}'`;                     <- missed
       Every tagged template is now extracted whole and tested whole. 189 of them carry 321
       interpolations in this backend and every one is in a value position today (WS-SEC scanned
       them all), so this closes a blind spot rather than a defect — but the invariant's sentence
       is about the shape of every query and now it is true of every query. */
    for (const m of body.matchAll(/\bsql`/g)) {
      const start = m.index + m[0].length;
      let end = start;
      while (end < body.length) {
        if (body[end] === "\\") { end += 2; continue; }
        if (body[end] === "`") break;
        end++;
      }
      const tpl = body.slice(start, end);
      if (/['"]\$\{/.test(tpl)) {
        const line = body.slice(0, m.index).split("\n").length;
        find("P0", "sql-shape", `${rel}:${line} interpolates inside a quoted string in a query`,
          "a value inside quotes is pasted into the SQL text, not bound — read the whole template, it may span lines");
      }
      sqlTemplates++;
      sqlHoles += (tpl.match(/\$\{/g) || []).length;
    }
  }
  sqlFiles = files.length;
}

/* ---- 7. NO EXCEPTION TEXT IN A REPLY ---------------------------------------------------- */
{
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : (e.name.endsWith(".mjs") ? [`${dir}/${e.name}`] : []));
  const files = existsSync(join(ROOT, "netlify")) ? walk("netlify") : [];
  /* THE KEY IS NOT ALWAYS `error`. AUTHZ-9, 16 September 2026. This matched `error:` alone,
     and netlify/functions/api.mjs:1242 returns a stack trace under `detail:`. That particular
     reply is deliberate and gated — see the assertion below — but the invariant's own title is
     "NO EXCEPTION TEXT IN A REPLY", and a future `detail:`, `reason:` or `message:` carrying
     err.stack on an UNGATED path would have passed identically. A gate should protect the
     gating, not the absence. */
  const KEYS = /\b(error|detail|reason|message):\s*(String\()?\s*\(?\s*\b(e|err|ex|error)\b\s*(\)|&&|\|\||\.(message|stack))/;
  /* DECLARED, never inferred — the same rule as SQL_DEFINITION above. The generated module
     netlify/lib/builtin-appscripts.mjs is data, not code: ops/build_public.mjs writes it, and
     it holds the application's own browser scripts as string constants for the one function
     that serves them after sign-in (exposure fix 1, 30 November 2026). It makes no reply of
     its own, so there is no reply in it for this invariant to judge; the serving function,
     netlify/functions/app-scripts.mjs, is scanned like everything else. */
  const GENERATED_DATA = "netlify/lib/builtin-appscripts.mjs";
  /* DECLARED STORED RECORDS, 13 December 2026 (connect-set-21). Two lines in the mail
     stack carry exception text into a STORED RECORD and nowhere else: the wake helper's
     { kind: "failed", error: … } result is consumed inside the backend, and its caller
     writes it into the owner-visible hb/mail beat; the stranded-mail sweep writes its
     { ok: false, error: … } straight into its own Blobs beat. Neither is a reply — no
     browser caller ever sees either — and the set-21 tier-2 mail review read both beats
     and verified they carry no key and no credential. They are declared here, by file
     and by the line's own shape, and counted with the stored records below rather than
     flagged: if a declared line's shape changes, its anchor stops matching and the P0
     returns — the declaration fails closed. A third site is not added by analogy; it is
     declared the same way, on its own verification. */
  const DECLARED_STORED_RECORD = [
    { file: "netlify/lib/mailwake.mjs", anchor: /kind: "failed", error: String\(\(e && e\.message\)/ },
    { file: "netlify/lib/mailsweep.mjs", anchor: /beat\(BEAT_COMPONENT, \{ ok: false, error: String/ },
  ];
  const replyFiles = files.filter((rel) => rel !== GENERATED_DATA);
  for (const rel of replyFiles) {
    const lines = stripComments(read(rel) || "").split("\n");
    lines.forEach((l, i) => {
      if (!KEYS.test(l)) return;
      errorKeyMatches++;
      /* THE GATE IS RARELY ON THE SAME LINE. api.mjs spells it over three:
             const detail = key && sameHash(String(body.secret || ""), key)
               ? { detail: String((err && err.stack) || err).slice(0, 900) }
               : {};
         so the window is the four lines above the reply and the line itself. Narrow on purpose
         — a sameHash twenty lines away is not this reply's gate. */
      const window = lines.slice(Math.max(0, i - 4), i + 1).join("\n");
      if (/sameHash\s*\(/.test(window)) { gatedErrorReplies++; return; }
      /* IN A REPLY, which is what this invariant's title says and what its severity is for.
         The exclusion is written as narrowly as it can be, and the calibration is why: the first
         version asked "is there a reply verb near this line", and gates/cal_security.mjs's own
         break — `const _cal2 = (e) => ({ ok: false, error: e.message });` — has no reply verb in
         it, so the widened invariant stopped catching the case it already caught (12 passed ->
         11 passed, 1 failed). It now excludes only an object literal ASSIGNED and not returned,
         which is the one shape actually seen.
         Widening the key set to `message:` found netlify/actions/content.mjs:3371, which is NOT
         a reply: `job.failed = { …, message: String((e && e.message) || e).slice(0, 300) }` is
         written into a restore-job record in the kv store, and the reply two lines below it is
         the fixed sentence fmt("srv:backup:stopped", …). Exception text in a stored record is a
         real question and it is not this invariant's — inventing a second rule here would be a
         new check wearing this one's name (Observation 325). It is COUNTED and printed in the
         corpus instead, so it is visible rather than silently dropped, and WS-SEC can rule on it
         with a number in front of it. */
      const opensAssignedLiteral = lines.slice(Math.max(0, i - 4), i + 1)
        .some(l => /^\s*(const |let |var )?[\w.$]+\s*=\s*\{\s*$|^\s*[\w.$]+\s*=\s*\{[^}]*$/.test(l));
      const returned = /\breturn\b/.test(window);
      if (opensAssignedLiteral && !returned) { errorTextStored++; return; }
      /* The declared stored records (DECLARED_STORED_RECORD, above): exception text on
         its way into a Blobs beat, counted here with the stored records rather than
         flagged as a reply. The anchor is the line's own shape, so a line that stops
         being that exact stored-record write stops being exempt. */
      if (DECLARED_STORED_RECORD.some((d) => d.file === rel && d.anchor.test(l))) { errorTextStored++; return; }
      /* The one reply this backend makes deliberately: the bootstrap handler hands the stack
         back only to a caller who already proved they hold BOOTSTRAP_SECRET. The gating is what
         makes it safe, so the gating is what is asserted — a line that carries the exception
         text AND the sameHash check on the same expression is the declared case, and anything
         else is the finding. */
      find("P0", "error-text", `${rel}:${i + 1} returns the exception text to the caller`,
        "reply with one of the fixed messages; the detail belongs in the function log, not the response");
    });
  }
  /* AND THE GATING ITSELF IS THE ASSERTION. If the `detail:` branch at api.mjs stops being
     behind sameHash(body.secret, BOOTSTRAP_SECRET), the line above stops being exempt and fires
     as a P0 — but if the branch is DELETED the exemption quietly stops mattering and nothing
     says whether it was removed or merely moved. So the count is printed in the corpus, and a
     gated reply with no sameHash anywhere in its file is its own finding. */
  for (const rel of replyFiles) {
    const src = stripComments(read(rel) || "");
    if (/\b(detail|reason|message):\s*(String\()?\s*\b(e|err|ex|error)\b\s*(\)|\.(message|stack))/.test(src)
        && !/sameHash\s*\(/.test(src))
      find("P0", "error-text", `${rel} returns exception text under a non-error key with no sameHash gate in the file`,
        "the only declared exception-text reply in this backend is the bootstrap handler's, and it is behind sameHash(body.secret, BOOTSTRAP_SECRET)");
  }
}

/* ---- 8. NOTHING SECRET REACHES A LOG ---------------------------------------------------- */
{
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : (e.name.endsWith(".mjs") ? [`${dir}/${e.name}`] : []));
  const files = existsSync(join(ROOT, "netlify")) ? walk("netlify") : [];
  const SECRETS = /(SECRET|DATABASE_URL|\bpassword\b|\btoken\b|\bhash\b|\bsalt\b)/i;
  for (const rel of files) {
    stripComments(read(rel) || "").split("\n").forEach((l, i) => {
      const m = /console\.(log|error|warn|info)\(([^)]*)\)/.exec(l);
      if (m && SECRETS.test(m[2]))
        find("P0", "secret-logged", `${rel}:${i + 1} puts something credential-shaped into a log line`,
          `Netlify keeps function logs — ${m[2].trim().slice(0, 80)}`);
    });
  }
}

/* ---- 9. BOOTSTRAP REFUSES BEFORE IT DESTROYS -------------------------------------------- */
if (api !== null) {
  const start = api.indexOf("bootstrap: {");
  if (start < 0) find("P1", "validate-before-delete", "the bootstrap action is not where this gate looks for it");
  else {
    const body = api.slice(start, start + 4000);
    const guard = body.search(/password\.length\s*<\s*MIN_PASSWORD_LEN/);
    const del = body.search(/DELETE FROM/);
    if (guard < 0) find("P0", "validate-before-delete", "bootstrap no longer checks the password length at all");
    else if (del >= 0 && guard > del)
      find("P0", "validate-before-delete", "bootstrap deletes the account before it checks the password",
        "a re-seed with a short password removes the account and then refuses, leaving neither the old one nor a new one");
  }
}

/* ---- 10. NOBODY CAN FORGE A LINE IN THE FUNCTION LOG ------------------------------------ */
/* CONTRACT RULE 10, added 4 September 2026 with the fix for the preflight review's finding 19.
   Guard 8 above asks what MAY NOT go into a log; this one asks what happens to what does. The
   content-policy report branch in api.mjs sits before any route or tier lookup, and
   fromAnotherSite() allows a caller that sends neither Origin nor Sec-Fetch-Site — the curl
   case — so any stranger on the internet can put three values from their own request body into
   the log netlify.toml tells operators to read. Raw, they carried newlines, and one POST wrote
   two log lines of which the second was indistinguishable from a genuine report.

   LIFTED AND RUN, NOT READ, which is the ops/p16-p18 idiom and the only honest way to check
   this: the property is what the function DOES to a hostile value, and a regex over the source
   would pass any escaper that is spelt the way the regex expects. The corpus is the review's
   own payload plus the two line endings a source-level reading would miss — CRLF, and U+2028,
   which is a line terminator to a JS parser and to some log viewers and is not in anybody's
   idea of "control characters". The ceilings are written down HERE, by hand, from the
   contract — never read out of the file under test, which would pass whatever that file says. */
if (api !== null) {
  const start = api.indexOf("const POLICY_LINE_MAX");
  const fn = api.indexOf("function policyReportLines", start);
  let src = null;
  if (start >= 0 && fn > start) {
    let depth = 0;
    for (let i = api.indexOf("{", fn); i >= 0 && i < api.length; i++) {
      if (api[i] === "{") depth++;
      else if (api[i] === "}" && --depth === 0) { src = api.slice(start, i + 1); break; }
    }
  }
  let build = null;
  if (!src) {
    find("P0", "log-forgery", "the content-policy report's line builder is not where this gate looks for it",
      `${API} no longer declares POLICY_LINE_MAX followed by policyReportLines() — this guard is asserting nothing`);
  } else {
    try { build = new Function(`${src}\nreturn policyReportLines;`)(); }
    catch (e) {
      find("P0", "log-forgery", "the content-policy report's line builder no longer loads on its own",
        `it reaches for something outside itself: ${String((e && e.message) || e).slice(0, 100)}`);
    }
  }
  if (build) {
    /* The declared ceilings, by hand: at most five lines from one request, at most 2,048
       characters each. api.mjs's own header states both. */
    const LINES_MAX = 5;
    const CHARS_MAX = 2048;
    const CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;
    /* Three quoted fields, always, with no unescaped quote inside any of them — so text that
       reads like a log prefix is visibly INSIDE a value and cannot be mistaken for an entry. */
    const SHAPE = /^directive="(?:[^"\\]|\\.)*" blocked="(?:[^"\\]|\\.)*" page="(?:[^"\\]|\\.)*"$/;
    const forged = JSON.stringify([{ "csp-report": {
      "blocked-uri": "x\ncsp: directive=script-src blocked=https://evil.example page=https://home.badgersupports.org/",
      "document-uri": "y\r\nreq-0000 csp: directive=img-src",
      "violated-directive": "a\u2028b\u2029c\td",
    } }]);
    const got = build(forged);
    const leaky = got.find((l) => CONTROL.test(l));
    if (leaky) find("P0", "log-forgery",
      "a content-policy report from any unauthenticated caller can put a line ending into the function log",
      `one POST becomes ${leaky.split(/[\r\n\u2028\u2029]/).length} log entries — ${JSON.stringify(leaky).slice(0, 120)}`);
    const shapeless = got.find((l) => !SHAPE.test(l));
    if (shapeless) find("P0", "log-forgery",
      "a content-policy report's values are not each written as one quoted field, so a forged prefix cannot be told from a real entry",
      shapeless.slice(0, 140));
    const huge = build(JSON.stringify([{ "csp-report": { "blocked-uri": `data:,${"z".repeat(60000)}` } }]));
    const over = huge.find((l) => l.length > CHARS_MAX);
    if (over) find("P0", "log-forgery", `a single report can write a log line of ${over.length} characters, over the declared ${CHARS_MAX}`,
      "a blocked URI can be a data: URL the length of an image; the cap is what keeps the log readable");
    const many = build(JSON.stringify(Array.from({ length: 200 }, () => ({ "csp-report": { "blocked-uri": "https://x" } }))));
    if (many.length > LINES_MAX) find("P0", "log-forgery",
      `one request can write ${many.length} log lines, over the declared ${LINES_MAX}`,
      "the reports+json shape is an array, and a page that violates a policy in a loop puts hundreds in one POST");
  }
}

/* ---- 11 · headers (PT-4) ----------------------------------------------------------------- */
{
  const toml = read("netlify.toml");
  if (toml === null) find("P0", "headers", "netlify.toml is not where this gate expects it");
  else {
    /* the site-wide block only: the header lines that sit under `for = "/*"`, up to the next [[headers]] */
    const at = toml.indexOf('for = "/*"'), end = at < 0 ? -1 : toml.indexOf("[[headers]]", at);
    const block = at < 0 ? "" : toml.slice(at, end < 0 ? undefined : end).split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
    const val = (name) => { const m = new RegExp("^\\s*" + name + '\\s*=\\s*"([^"]*)"', "m").exec(block); return m ? m[1] : null; };
    const pp = val("Permissions-Policy");
    if (pp === null) find("P0", "headers", "the site-wide header block sends no Permissions-Policy");
    else {
      const off = ["camera", "microphone", "geolocation", "payment", "usb", "fullscreen"].filter((f) => !new RegExp("(^|,)\\s*" + f + "=\\(\\)").test(pp));
      if (off.length) find("P0", "headers", `Permissions-Policy no longer denies ${off.join(", ")}`, pp);
      if (/clipboard/.test(pp)) find("P0", "headers", "Permissions-Policy names the clipboard, which Copy uses", pp);
    }
    for (const h of ["Cross-Origin-Opener-Policy", "Cross-Origin-Resource-Policy"]) {
      const v = val(h);
      if (v !== "same-origin") find("P0", "headers", `${h} is ${v === null ? "not sent" : `"${v}"`} in the site-wide block, not "same-origin"`);
    }
  }
}

/* ---- 12 · prototype-keys (SWP-4) ----------------------------------------------------------- */
{
  const code = api === null ? "" : stripComments(api);
  const parsed = code.indexOf("JSON.parse(text)");
  const walked = code.search(/deepPrototypeKey\(body\)/);
  const routed = code.indexOf("hasOwnProperty.call(ROUTES");
  if (walked < 0) find("P0", "prototype-keys", "the router no longer walks the request body for a prototype name");
  else if (!(parsed >= 0 && parsed < walked && (routed < 0 || walked < routed)))
    find("P0", "prototype-keys", "the router's prototype-name walk is no longer between JSON.parse and the action lookup");
  const app = read("repo/assets/js/app.js");
  const at = app === null ? -1 : app.indexOf("function mockDispatch(action, payload) {");
  const head = at < 0 ? "" : stripComments(app.slice(at, at + 1200));
  if (!/deepPrototypeKey\(p\)/.test(head)) find("P0", "prototype-keys", "the demo dispatcher no longer refuses a prototype name before its handlers run");
  try {
    const { deepPrototypeKey } = await import(join(ROOT, "netlify/lib/safekey.mjs"));
    /* FIRST in the array: the walk pops the last child first, so a name placed last is found at once and proves nothing */
    const buried = JSON.parse('[{"a":[{"__proto__":1}]},' + Array(300000).fill("{}").join(",") + "]");
    if (deepPrototypeKey(buried) !== "__proto__") find("P0", "prototype-keys", "the body walk misses a name buried past 300,000 objects, so a large body slips past it");
    if (deepPrototypeKey({ a: { b: ["prototype"] }, c: "constructor" }) !== "") find("P0", "prototype-keys", "the body walk refuses a name that is only a value, not a key");
  } catch (e) { find("P0", "prototype-keys", "netlify/lib/safekey.mjs could not be run", String(e && e.message)); }
}

/* ---- 13 · service-buckets (XSEC-3) ------------------------------------------------------- */
{
  const code = api === null ? "" : stripComments(api);
  const routed = code.indexOf("hasOwnProperty.call(ROUTES");
  const refused = code.indexOf("if (bucket && !proven) return json({ ok: false, error: MSG.unknown });");
  const quiet = code.indexOf("route.quiet");
  /* the count that matters is the one carrying `proven`: the policy-report branch has its own, above the lookup */
  const counted = code.search(/checkRate\(\{[^}]*\bproven\b[^}]*\}\)/);
  if (refused < 0) find("P0", "service-buckets", "the router no longer refuses a server's action whose proof failed, so an unsigned flood is counted in that server's bucket again");
  else if (!(routed >= 0 && routed < refused && (quiet < 0 || refused < quiet) && (counted < 0 || refused < counted)))
    find("P0", "service-buckets", "the router's proof check is no longer between the action lookup and the database and the count");
  if (counted < 0) find("P0", "service-buckets", "the router no longer tells the limiter which calls proved themselves");
  /* Each bucket's proof is the function its handlers call, so the early question and the handler's cannot drift apart.
     Derived, never listed: the proof's name off the PROOFS map, its source off api.mjs's own import of it, and the
     handler off that source — an action file calls it, or a library's verify function calls it and an action file
     calls that. */
  const pm = /const PROOFS = Object\.freeze\(\{([\s\S]*?)\}\);/.exec(code);
  const proofs = pm ? [...pm[1].matchAll(/\b(__\w+):\s*\([^)]*\)\s*=>\s*!*\s*(\w+)\(/g)].map((m) => [m[1], m[2]]) : [];
  if (!pm) find("P0", "service-buckets", "the router no longer has a PROOFS map naming what each server bucket is earned by");
  const actionFiles = (() => { try { return readdirSync(join(ROOT, "netlify/actions")).filter((f) => f.endsWith(".mjs")); } catch { return []; } })();
  const callsIn = (rel, fn) => { const t = read(rel); return t !== null && new RegExp("(?<!function )\\b" + fn + "\\(").test(stripComments(t)); };
  const callers = (fn) => actionFiles.filter((f) => callsIn("netlify/actions/" + f, fn));
  for (const [bucket, local] of proofs) {
    const im = new RegExp("import \\{[^}]*?\\b(?:(\\w+) as )?" + local + "\\b[^}]*\\} from \"\\.\\./([\\w/.-]+)\"").exec(code);
    if (!im) { find("P0", "service-buckets", `the router's proof for ${bucket}, ${local}(), is not imported from a handler's own file`); continue; }
    const orig = im[1] || local, rel = "netlify/" + im[2];
    if (rel.startsWith("netlify/actions/")) {
      if (!callsIn(rel, orig)) find("P0", "service-buckets", `${rel} no longer asks ${orig}(), so the router's early proof for ${bucket} is not the question its handler asks`);
      continue;
    }
    const lib = read(rel);
    const verify = lib === null ? null : new RegExp("export async function (\\w+)\\((?:[^()]|\\([^()]*\\))*\\) \\{[^}]*?\\b" + orig + "\\(").exec(stripComments(lib));
    if (!verify) find("P0", "service-buckets", `no verify function in ${rel} asks ${orig}(), so the router's early proof for ${bucket} is not its handlers' question`);
    else if (!callers(verify[1]).length) find("P0", "service-buckets", `no action file calls ${verify[1]}(), so the router's early proof for ${bucket} guards nothing a handler checks`);
  }
  /* and RUN the one copy of who is counted: no unproven call to a server's action lands in that server's bucket */
  try {
    const { SERVICE_BUCKETS, rateKey } = await import(join(ROOT, "netlify/lib/ratelimit.mjs"));
    const names = Object.keys(SERVICE_BUCKETS);
    const leaked = names.filter((a) => rateKey({ action: a, ip: "192.0.2.1" }).minute !== "ip:192.0.2.1");
    if (leaked.length) find("P0", "service-buckets", "an unproven call to a server's action is counted in that server's bucket", leaked.join(", "));
    const lost = names.filter((a) => rateKey({ action: a, ip: "192.0.2.1", proven: true }).who !== SERVICE_BUCKETS[a]);
    if (lost.length) find("P1", "service-buckets", "a proven server call is not counted in its own bucket", lost.join(", "));
    const buckets = [...new Set(Object.values(SERVICE_BUCKETS))];
    const unproved = buckets.filter((b) => !proofs.some(([k]) => k === b));
    if (unproved.length) find("P0", "service-buckets", "a server bucket has no proof in the router's PROOFS map", unproved.join(", "));
    serviceActions = names.length; serviceBuckets = buckets.length;
  } catch (e) { find("P0", "service-buckets", "netlify/lib/ratelimit.mjs could not be run", String(e && e.message)); }
}

/* ---- the report ------------------------------------------------------------------------- */
console.log("corpus: " + sqlFiles + " backend files read · " + sqlTemplates +
  " tagged SQL template(s) extracted whole, carrying " + sqlHoles + " interpolation(s) · " +
  errorKeyMatches + " line(s) matched the exception-text shape (" + gatedErrorReplies +
  " gated by sameHash, " + errorTextStored + " written into a stored record rather than a reply, " +
  "which is outside invariant 7's scope and is named here rather than dropped) · " + serviceActions +
  " server action(s) in " + serviceBuckets + " bucket(s), each proved before it is counted · 13 invariants, all reachable");
if (!F.length) console.log("no findings — the thirteen invariants are unchanged");
const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
F.forEach((f) => console.log(f.sev + " [" + f.code + "] " + f.what + (f.detail ? "\n     — " + f.detail : "")));
console.log("\n" + F.length + " findings (" + F.filter((f) => f.sev === "P0").length + " P0, " +
  F.filter((f) => f.sev === "P1").length + " P1, " + F.filter((f) => f.sev === "P2").length + " P2)");
