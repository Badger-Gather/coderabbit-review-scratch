/* PARITY GATE — the Mock and the backend implement the same actions.
   =============================================================================
   Iron rule 2 says every backend change lands in BOTH `assets/js/app.js`'s Mock and
   `apps-script/Code.gs`, with identical request and response shapes. Nothing enforced it,
   and the consequence is already on the record: the three permission tiers were documented,
   worked perfectly in the demo, and **existed only in the browser** — every super-admin pane
   was unreachable on the deployed site. A green gate proves the Mock, not the backend, so a
   suite that only drives the demo can never catch this class of defect. This one reads both
   halves and compares them.

   Three checks, in the order they bite:

     1. AN ACTION THE CLIENT CALLS THAT ONE HALF DOES NOT IMPLEMENT. The client is the
        evidence of what must exist: every `api("name", …)` call site is a contract. A name
        the Mock answers and Code.gs does not works in the preview and 404s in production —
        the tier bug exactly.

     2. AN ADMIN ACTION WITH NO SERVER-SIDE TIER CHECK. Hiding a control from a member is
        presentation; `withAdmin_` / `withSuper_` is the gate. An admin action dispatched
        through `withUser_` is reachable by any signed-in member who can type.

     3. AN ACTION IMPLEMENTED IN A HALF NOBODY CALLS. Dead on both sides, or renamed on one —
        reported, never failed, because a backend may legitimately carry more than this
        client uses.

   This is the gate Phase 5 deferred and Phase 6 owes: proof that an edit-in-place control
   cannot accept what the panel refuses, because both are the same action and both are
   checked in the same place.

   WHAT CHECK 2 DOES NOT SEE, said plainly so a green run is not read as more than it is: it
   detects the PRESENCE of a privilege check in a wrapper, not its CORRECTNESS. A wrapper that
   checks the wrong thing, or checks one of the two things it should, reads as gated here — a
   calibration case proved exactly that by half-removing withArea_'s guard and being missed.
   Whether a scope is right is a behavioural question and is answered where behaviour is
   driven: verify_v8 signs in as a director and requires the backend to refuse another area.

   Run:  node gates/parity.mjs        Calibrated by gates/cal_parity.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                          */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, readdirSync, existsSync } from 'fs';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });

const app = readFileSync(join(REPO, 'assets/js/app.js'), 'utf8');

/* THE CLIENT IS NOT ONE FILE. `app.js` is the Mock and most of the client, but a page may
   live beside it — `assets/js/pages/events.js` is 175 KB of the events feature and holds
   sixteen `api(...)` call sites. Reading only app.js excluded every one of them, so fourteen
   event actions were reported as "called by nobody" and were covered by NONE of the three
   comparisons below: not the both-halves contract, not the tier check. A gate that silently
   stops seeing a feature reports a clean run, which is the failure mode this whole file
   exists to close. The directory is read rather than a path listed, because a list kept in
   step with another list is how this stopped working the first time. `gates/inplace.mjs`
   names the same folder. */
const PAGES_DIR = join(REPO, 'assets/js/pages');
const pageFiles = existsSync(PAGES_DIR)
  ? readdirSync(PAGES_DIR).filter(f => f.endsWith('.js')).sort()
  : [];
const pages = pageFiles.map(f => readFileSync(join(PAGES_DIR, f), 'utf8')).join('\n');

/* Every call site, wherever it is written. The Mock and the tier scan below stay on app.js
   alone and MUST: the Mock's tiers are read off POSITION in that one dispatcher, so text
   concatenated onto it would be scored against gates it never passes through. If a page
   file ever starts answering actions itself, that assumption is dead — so it is checked
   rather than assumed, three lines down. */
const client = app + '\n' + pages;

/* WHICH BACKEND IS THIS? The Netlify function if it exists, Apps Script otherwise. Written
   as a lookup rather than a constant because both existed at once for one day, and a gate
   that measures the wrong half reports a P0 about a file nobody calls. */
const NETLIFY_DIR = [join(ROOT, 'netlify'), join(ROOT, 'site', 'netlify')]
  .find(d => existsSync(join(d, 'functions/api.mjs'))) || join(ROOT, 'netlify');
const LIVE_NETLIFY = existsSync(join(NETLIFY_DIR, 'functions/api.mjs'));
const BACKEND = LIVE_NETLIFY ? 'the Netlify function' : 'no backend';

const backendSrc = [];
if (LIVE_NETLIFY) {
  backendSrc.push(readFileSync(join(NETLIFY_DIR, 'functions/api.mjs'), 'utf8'));
  const actionsDir = join(NETLIFY_DIR, 'actions');
  if (existsSync(actionsDir)) {
    for (const f of readdirSync(actionsDir)) {
      if (f.endsWith('.mjs')) backendSrc.push(readFileSync(join(actionsDir, f), 'utf8'));
    }
  }
} else {
  /* THE APPS SCRIPT LIMB IS GONE, AND SO IS ITS FOLDER. `repo/apps-script/` was deleted with
     the backend on 20 August 2026; the line here used to read `Code.gs` from it, so the day
     `netlify/functions/api.mjs` is renamed this gate stops with ENOENT on a path that has not
     existed for months — a crash where a finding belongs. There is one backend now. Say that,
     and leave the branch reachable so the sentence is what gets read, not a stack trace. */
  find('P0', 'parity', 'no backend found to compare the Mock against',
    'expected netlify/functions/api.mjs — every check below is comparing the Mock to nothing');
}
const back = backendSrc.join('\n');

/* what the client actually asks for */
const called = new Set();
for (const m of client.matchAll(/\bapi\(\s*["']([a-zA-Z_][\w]*)["']/g)) called.add(m[1]);
/* A literal first argument is all the line above can see, and one call site is a ternary:
   api(making ? "complete" : "uncomplete", …). Both names were reported as unused in BOTH
   halves for that reason alone. Harvest the ternary form too rather than explaining the
   false positive in a comment every time somebody reads the output. */
for (const m of client.matchAll(/\bapi\([^)]*?\?\s*["']([a-zA-Z_][\w]*)["']\s*:\s*["']([a-zA-Z_][\w]*)["']/g)) {
  called.add(m[1]); called.add(m[2]);
}

/* THE ASSUMPTION ABOVE, CHECKED. The Mock scan and the tier scan read app.js alone. That is
   correct only while every `action === "…"` handler lives there. A handler written into a
   page file would join neither `inMock` nor `mockTier`, and the gate would answer "clean"
   about an action it cannot see — the exact shape of the defect this edit fixes. Say so
   instead of discovering it twice. */
for (const f of pageFiles) {
  const src = readFileSync(join(PAGES_DIR, f), 'utf8');
  const n = [...src.matchAll(/action\s*===\s*["'][a-zA-Z_][\w]*["']/g)].length;
  if (n) find('P1', 'parity', 'assets/js/pages/' + f + ' answers ' + n + ' action(s) itself',
    'the Mock and tier scans read app.js only, so those actions are invisible to checks 1-3 — move them, or widen both scans');
}

/* what each half answers */
const inMock = new Set();
for (const m of app.matchAll(/action\s*===\s*["']([a-zA-Z_][\w]*)["']/g)) inMock.add(m[1]);

const inGs = new Set();
const gsTier = new Map();
if (LIVE_NETLIFY) {
  /* The new backend declares a tier per action in a table, so this is a read rather than an
     inference: `name: { tier: "admin", …`.
     CORRECTED 31 July 2026: this used to say an action with no tier "cannot be dispatched at
     all". It can — the router defaults it to admin-equivalent (api.mjs, and see the note
     there). Worse for this gate: an untiered action does not match the pattern below, so it
     never joins `inGs` and the untiered check further down can never fire. Closing that is
     Q17's, not this edit's; what this edit removes is the false reassurance.
     CLOSED 12 November 2026 (V37 — Q17's residue, carried in BLK-ROUTES): the route-table
     scan below now collects every declared action key, tiered or not, and the untiered
     check reads that set, so it can fire. Proven by planting an untiered action in a copy
     of one table and watching this gate name it, then removing the plant. */
  for (const m of back.matchAll(/^\s{2,}([a-zA-Z_][\w]*):\s*\{\s*\n?\s*tier:\s*["'](public|user|admin|super|area)["']/gm)) {
    inGs.add(m[1]); gsTier.set(m[1], m[2]);
  }
}

/* EVERY declared action key, tiered or not — the set the untiered check reads. The route
   tables are the declaration: each netlify/actions file exports one `*Routes` object and
   api.mjs keeps its own ROUTES, and a table's depth-1 keys are its actions. Read by a
   brace-counting scan of each table; braces inside strings or comments are not tracked,
   the same limit the lifts elsewhere in this repository accept — which is why the check
   below asserts every tiered action was found by this scan, so a miscount reports itself
   as a finding here rather than passing in silence. */
const inGsAll = new Set();
if (LIVE_NETLIFY) {
  for (const m of back.matchAll(/(?:export const \w+Routes|const ROUTES) = \{/g)) {
    let depth = 0, i = m.index + m[0].length - 1, lineStart = true;
    for (; i < back.length; i++) {
      const c = back[i];
      if (c === "\n") { lineStart = true; continue; }
      /* A key counts only at a line start. Between entries stand comments, and two of them
         carry the `name: {` shape in prose (formwords.mjs's `slots: {`, spill.mjs's
         `completeFrom: {`) — read mid-line, both were collected as actions and reported
         untiered on the first run of this scan. An entry is written at a line start; a
         mention is not. */
      if (depth === 1 && lineStart && /[a-zA-Z_]/.test(c)) {
        const k = /^[a-zA-Z_][\w]*(?=\s*:\s*\{)/.exec(back.slice(i, i + 80));
        if (k) { inGsAll.add(k[0]); i += k[0].length - 1; }
      }
      if (c !== " " && c !== "\t" && c !== "\r") lineStart = false;
      if (c === "{") { depth++; continue; }
      if (c === "}") { depth--; if (depth === 0) break; continue; }
    }
  }
}

/* THE MOCK'S TIERS, READ OFF ITS SHAPE. Position is the permission in that dispatcher: an
   action handled above the session gate is public, one above the admin gate is member-level,
   one below it is director-level, and a super check is written inline. That is a property
   of the file rather than a declaration, so it is measured here instead of trusted — this is
   the comparison whose absence let an ungated `contacts` pass every green run. */
const mockTier = new Map();
{
  const gateSession = app.indexOf('error: fmt("srv:auth:your-session-ended-sign-in"');
  const gateAdmin = app.indexOf('if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors"');
  for (const m of app.matchAll(/action\s*===\s*["']([a-zA-Z_][\w]*)["']/g)) {
    const at = m.index;
    let tier = 'public';
    if (gateSession !== -1 && at > gateSession) tier = 'user';
    if (gateAdmin !== -1 && at > gateAdmin) tier = 'admin';
    /* The handler's own text, bounded by where the next one starts rather than by a
       character count. A fixed window is wrong in both directions and was, in turn: at 600
       it stopped before adminSaveArea's directorate check and read it as super; at 1400 it
       ran past two shoutout handlers into a neighbour and read those as super too. */
    const nextAt = app.slice(at + 10).search(/action\s*===\s*["'][a-zA-Z_]/);
    const near = app.slice(at, nextAt === -1 ? at + 1400 : at + 10 + nextAt);
    /* Any mention of the super tier inside the handler counts. Three exact spellings were
       listed here and a fourth, written a fortnight later, read as director-level — a check
       that only recognises the phrasings its author happened to think of is a check that
       silently narrows. Presence, not correctness: that caveat is in the header. */
    /* Order matters. A directorate-scoped handler necessarily mentions the super tier too,
       because a super admin writes any area — so read the narrower signal first, or every
       area-scoped action reports as super. */
    if (/dirArea|AREA_IDS|areaOf|areaFor/.test(near)) tier = 'area';
    /* The refusal, not the word. A handler that merely LETS a super do something extra —
       "your own, or a super admin's call" — mentions the tier without requiring it, and
       matching on the bare word read those as super-only. The message a super-only refusal
       actually sends is the signal that it IS one — and there is more than one wording, so
       this matches the phrase rather than a specific sentence. Two super-only handlers here
       refuse with different words. */
    else if (/super admin/i.test(near)) tier = 'super';
    if (!mockTier.has(m[1])) mockTier.set(m[1], tier);
  }
}

/* ACTIONS THIS CODEBASE GATES. Read from the DECLARED TIER, not from the name.
   AUTHZ-6, 16 September 2026. It was `/^admin[A-Z]/`, justified by the sentence "everything
   this codebase gates starts `admin`". That sentence is false for five live actions —
   rateStatus[admin], siteVersions[super], resourceVersions[admin], yearSetup[super],
   eventVersions[admin] — so eleven of the eighty-four gated actions were outside the two tier
   P0s entirely, and the Mock's tiers are set by POSITION in one if-chain (app.js:8081-8085:
   "POSITION IS THE PERMISSION ... parity.mjs caught it; nothing else would have"). For those
   eleven, nothing would have.
   The router declares a tier per action; that declaration is the list, and a new gated action
   is covered the moment it is written.

   BOTH SIGNALS, NOT ONE. The declared tier alone is not enough, and cal_parity's second case
   proves it: that case demotes `adminSaveLinks` from `admin` to `user` and requires the gate to
   notice. A predicate that reads only the declared tier reads the demotion as the answer and
   goes quiet — it cannot catch a downgrade of the very field it consults. Swapping the name
   rule for the tier rule therefore traded one blind spot for another, and the calibration
   caught it: 3/4, `MISSED an admin action loses its server-side tier check`. So this asks
   "should this be gated?" and takes either piece of evidence — the declared tier says gated,
   OR the name says admin. Wider than both, blind to neither. */
const GATED_TIERS = ['admin', 'area', 'super'];
const isAdminAction = a => GATED_TIERS.includes(gsTier.get(a)) || /^admin[A-Z]/.test(a);
const SYMDIFF = { mockOnly: [], serverOnly: [] };

/* ------------------------------------------------------------------------ 1. both halves
   API-7 / AUTHZ-7, 16 September 2026. EVERY COMPARISON IN THIS FILE USED TO BE FILTERED
   THROUGH `called`, so the one automated enforcement of iron rule 2 could not see an action
   implemented in one half and missing from the other unless a client call site named it. The
   two halves each held 125 actions and the headline printed "125 · 125" over two sets that
   DIFFER: `completeRequirementGuard` is in the Mock and nowhere else, `bootstrap` is a server
   route and not in the Mock, and the counts matched because the two cancelled out. Iron rule 3
   names this exactly — count until the grep is exhausted, not until the count matches.
   The set comparison is now over the WHOLE of each half. An action the client calls keeps its
   old severity; a one-half action nobody calls is a P1 in its own right, not a P2 orphan among
   fourteen legitimate ones. */
{
  const onlyMock = [...inMock].filter(a => !inGs.has(a)).sort();
  const onlyGs = [...inGs].filter(a => !inMock.has(a)).sort();
  const missingGs = onlyMock.filter(a => called.has(a));
  const missingMock = onlyGs.filter(a => called.has(a));
  const quietOnlyMock = onlyMock.filter(a => !called.has(a));
  /* ONE-HALF-BY-DESIGN, declared with its reason, never inferred. `bootstrap` mints the very first
     super admin on an EMPTY live database behind BOOTSTRAP_SECRET (api.mjs); the demo ships seeded,
     has no empty-database state and no secret, so there is nothing for a Mock half to do. A name
     here is exempt from the server-only P1 below and nothing else — it is still counted in the
     totals and still printed in the symmetric difference, so the headline never reads as parity
     when it is not. Add a row only with a sentence beside it that says why the demo CANNOT hold
     the action, and the gate prints how many rows this list carries. */
  const SERVER_ONLY_BY_DESIGN = new Map([
    ['bootstrap', 'first-super setup on an empty live database behind BOOTSTRAP_SECRET; the demo is seeded and has no such state'],
    ['ingestNewsletter', 'the leaders and staff mailing list feeder (Apps Script in directors@) posting one email behind NEWSLETTER_INGEST_KEY; the demo has no mailbox, no feeder and no key, and ships one fictional entry per list instead'],
    /* EMAIL-OPENS, 16 October 2026 (netlify/actions/opens.mjs): the Prof Dev newsletter's Apps Script registering an issue
       and reporting it sent, behind EMAIL_SENDS_KEY. The demo has no newsletter script and no key. */
    ['registerEmailSend', "the newsletter script (Apps Script in the EXEC_ Administration workbook) registering an issue's send behind EMAIL_SENDS_KEY; the demo has no newsletter script and no key, so its Email Opens screen lists only what Admin › Email and New Send made"],
    ['markEmailSent', 'the same newsletter script reporting how many emails it sent, behind EMAIL_SENDS_KEY; no browser calls it'],
    /* VOLUNTEER-SIGNUPS, 19 October 2026 (netlify/actions/volunteer.mjs): the backup workbook's script, behind
       VOL_BACKUP_KEY. The demo has no workbook, no script and no key. */
    ['volBackup', "the volunteer backup workbook's Apps Script (in directors@badgersupports.org) reading changed sign-ups and confirming what it wrote, behind VOL_BACKUP_KEY; the demo has no workbook, no script and no key, so its staffing view says no backup has run"],
    ['mailTransport', 'the intranet email sender (Apps Script in a Badger Supports Google account) claiming approved emails behind MAIL_TRANSPORT_KEY; the demo has no Gmail, no sender and no key, so an approved email there waits, as it would with the sender switched off'],
    /* BADGER SPILL (netlify/actions/spill.mjs), landed 9 October 2026 (SPILL-INTRANET). Ten are called only by
       SPILL's server, signed with SPILL_SERVICE_KEYS; the other two only by the stand-alone pages repo/spill-sso.html
       and repo/spill-welcome.html, outside app.js. The demo has no second site, no keys and no SPILL, so there is
       nothing for a Mock half to answer. */
    ['spillSsoAuthorize', 'called only by repo/spill-sso.html (not app.js) to hand Badger SPILL a one-time sign-in code; the demo has no SPILL site to return to and no SPILL_SSO_SECRET'],
    ['spillSsoToken', "Badger SPILL's server trading that code for a signed assertion behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillAccountStatus', "Badger SPILL's server revalidating a session behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillAccountFeed', "Badger SPILL's server reading the one shared roster behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillReadinessUpdate', "Badger SPILL's server writing profile.spillStatus behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillResourceExport', "Badger SPILL's server reading the approved resource list behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillTrainingEvents', "Badger SPILL's server reading the upcoming Student Supporter Training sessions behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillApplicantAccount', "Badger SPILL's server making the account for an applicant who finished onboarding, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillAccountSetupLink', "Badger SPILL's server asking for that person's one-time set-up link behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillPolicyAcceptance', "Badger SPILL's server recording an agreement to the Badger SPILL AI Policy made there, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillProfileUpdate', "Badger SPILL's server sending an applicant's own profile answers again when a form is finished or corrected after the account exists, behind SPILL_SERVICE_KEYS; no browser calls it (the onboarding port, 23 November 2026)"],
    ['spillAgreementAcceptance', "Badger SPILL's server recording an agreement to the Badger Supports Volunteer Agreement made there, behind SPILL_SERVICE_KEYS; no browser calls it (the onboarding port, 23 November 2026)"],
    ['spillPolicyDocument', "Badger SPILL's server reading one revision of the Badger SPILL AI Policy's words, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillSuspendAccount', "Badger SPILL's server suspending a Student Supporter's account, or lifting the suspension it asked for, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillAppointmentUpdate', "Badger SPILL's server recording an appointment it has made — a title, a directorate, SPILL roles added or removed by name, and the appointment itself — behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillProfilePhoto', "Badger SPILL's server reading the profile photo of a SPILL member whose photo version moved, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillSetProfilePhoto', "Badger SPILL's server making a photo a SPILL member uploaded there their photo here, behind SPILL_SERVICE_KEYS; no browser calls it"],
    ['spillAccountSetup', 'called only by repo/spill-welcome.html (not app.js), the page a new member opens from Badger SPILL to choose their first password; the demo has no SPILL and no accounts SPILL made'],
    /* THE PUBLIC WEBSITE (netlify/actions/public.mjs), 20 October 2026: badgersupports.org's build, signed with
       PUBLIC_SITE_SERVICE_KEYS. The demo has no second site and no key. The two admin actions that choose what it
       may read have their Mock half like every admin action. */
    ['publicEvents', "the public website's build reading the events of the types a director made public, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicResourceExport', "the public website's build reading the resources a director approved for it, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicTeam', "the public website's build reading the team page's list, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicWallNotes', "the public website's build reading the Wall of Support notes a director approved, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicAlumniHistory', "the public website's build reading the alumni history a super admin saved, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicFormDefinitions', "the public website's server sending its forms' wording slots, the base Form Wording edits against, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicFormWording', "the public website's server reading the form words changed in Form Wording, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicLegalDocuments', "the public website's server reading the legal documents a super admin published, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    /* The website's staff sign-in and its forms (netlify/actions/publicsite.mjs), 20 October 2026. The same split as
       Badger SPILL's: one called only by a stand-alone page, two only by the website's server. Website Forms, the
       admin screen that reads what arrives, has its Mock half. */
    ['publicSsoAuthorize', 'called only by repo/public-sso.html (not app.js) to hand the public website a one-time sign-in code; the demo has no website to return to and no PUBLIC_SSO_SECRET'],
    ['publicSsoToken', "the public website's server trading that code for a signed note of who signed in, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['publicSsoStatus', "the public website's server asking again whether somebody signed in there still may be, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it"],
    ['spillSigninQuotes', "Badger SPILL's server reading the shared sign-in quotes and Connect's Google availability, behind SPILL_SERVICE_KEYS; no browser calls it (GOOGLE-SIGNIN)"],
    ['publicSigninQuotes', "the public website's server reading the shared sign-in quotes, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it (GOOGLE-SIGNIN)"],
    ['publicReceipt', 'the public website outbox handing a signed application receipt to the canonical hiring mail queue; the demo has no signed service or mailbox'],
    ['publicNotify', "the public website's delivery pass handing over one held form notice, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it, and the demo's Website Forms ships fictional answers instead"],
    ['applicantHiringRedeem', 'the standalone applicant status page exchanging a one-time emailed link for a restricted cookie; the demo has no mailbox or applicant credential store'],
    ['applicantHiringProgress', 'the standalone applicant status page reading only its cookie-scoped application progress; the demo has no applicant cookies'],
    ['applicantHiringRequestAccess', 'the standalone applicant status page requesting a private mailbox link; the demo has no outbound mail transport'],
    ['applicantHiringEndSession', 'the standalone applicant status page revoking its applicant-only cookie; the demo has no applicant cookies'],
    /* THE LEADERSHIP ONBOARDING FORM (netlify/actions/onboarding.mjs), 23 November 2026: every door is
       called only by the standalone form page, repo/onboarding.html (not app.js) — the applicant pair
       through the applicant cookie, the member pair through the member session, and the editor's three
       through an admin session. The demo has no onboarding form page. */
    ['applicantOnboardingForm', 'called only by repo/onboarding.html (not app.js) to show an applicant the questions they have not answered; the demo has no applicant cookies'],
    ['applicantOnboardingSubmit', 'called only by repo/onboarding.html (not app.js) to file an applicant\'s answers; the demo has no applicant cookies'],
    ['onboardingForm', 'called only by repo/onboarding.html (not app.js) to show a member the questions they have not answered; the demo has no onboarding form page'],
    ['onboardingSubmit', 'called only by repo/onboarding.html (not app.js) to file a member\'s answers; the demo has no onboarding form page'],
    ['adminOnboardingForm', 'called only by repo/onboarding.html (not app.js), the form editor a director opens; the demo has no onboarding form page'],
    ['adminOnboardingSaveForm', 'called only by repo/onboarding.html (not app.js), the form editor a director opens; the demo has no onboarding form page'],
    ['adminOnboardingRemind', 'called only by repo/onboarding.html (not app.js), the form editor a director opens; the demo has no onboarding form page'],
    ['publicFormIngest', "the public website's server delivering one form answer, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it, and the demo's Website Forms ships fictional answers instead"],
    ['publicFormFilePiece', "the public website's server delivering one piece of a PDF that answer carries, behind PUBLIC_SITE_SERVICE_KEYS; no browser calls it, and the demo's Website Forms ships its two fictional PDFs whole"],
    /* ACCOUNT INVITATIONS (netlify/actions/invites.mjs), 21 October 2026: the two actions of the person's page,
       repo/invite.html, outside app.js, as spill-welcome.html's is. The director's side — making, listing and acting on
       invitations — has its Mock half like every admin action. */
    ['inviteOpen', 'called only by repo/invite.html (not app.js) to show the person what their invitation holds; the demo has no server to keep an invitation token and no page outside app.js to open one'],
    ['inviteFinish', 'called only by repo/invite.html (not app.js), the page where an invited person fills in their details and chooses a password; the demo has no server to make an account on'],
    /* THE EXIT SURVEY (netlify/actions/exitsurvey.mjs), 29 November 2026: the two actions of the person's page,
       repo/exit-survey.html, outside app.js, as the invitation's are. The admin's side — marking, sending, listing
       and reading — has its Mock half like every admin action. */
    ['exitSurveyOpen', 'called only by repo/exit-survey.html (not app.js) to show the person their survey; the demo has no server to keep a survey token and no page outside app.js to open one'],
    ['exitSurveySubmit', 'called only by repo/exit-survey.html (not app.js), the page where a person who has left answers the survey; the demo has no server to store an answer on'],
  ]);
  const quietOnlyGs = onlyGs.filter(a => !called.has(a) && !SERVER_ONLY_BY_DESIGN.has(a));
  const declaredOnlyGs = onlyGs.filter(a => SERVER_ONLY_BY_DESIGN.has(a));
  const staleDeclared = [...SERVER_ONLY_BY_DESIGN.keys()].filter(a => !inGs.has(a) || inMock.has(a));
  if (staleDeclared.length) {
    find('P1', 'parity', staleDeclared.length + ' SERVER_ONLY_BY_DESIGN row(s) describe an action that is no longer server-only',
      staleDeclared.join(' ') + '  — a declaration that matches nothing exempts nothing (Observation 326); delete the row or restore the shape it names.');
  }
  console.log('server-only by design: ' + declaredOnlyGs.length + ' of ' + SERVER_ONLY_BY_DESIGN.size + ' declared row(s) match — ' +
    (declaredOnlyGs.map(a => a + ' (' + SERVER_ONLY_BY_DESIGN.get(a) + ')').join('; ') || 'none'));
  const missingBoth = [...called].filter(a => !inGs.has(a) && !inMock.has(a)).sort();

  if (missingGs.length) {
    find('P0', 'parity', missingGs.length + ' action(s) the client calls are in the Mock and NOT in ' + BACKEND,
      missingGs.join(' ') + '  — these work in the preview and fail on the deployed site');
  }
  if (missingMock.length) {
    find('P1', 'parity', missingMock.length + ' action(s) the client calls are in ' + BACKEND + ' and NOT in the Mock',
      missingMock.join(' ') + '  — the demo cannot exercise these, so no gate covers them');
  }
  if (quietOnlyMock.length) {
    find('P1', 'parity', quietOnlyMock.length + ' action(s) exist in the Mock ONLY, and no client call site names them',
      quietOnlyMock.join(' ') + '  — iron rule 2 is both halves, whether or not anything calls it today. ' +
      'A Mock-only action answers in the preview and returns "Unknown action." on the deployed site the ' +
      'day something does call it. Delete it, or implement it in ' + BACKEND + '.');
  }
  if (quietOnlyGs.length) {
    find('P1', 'parity', quietOnlyGs.length + ' action(s) exist in ' + BACKEND + ' ONLY, and no client call site names them',
      quietOnlyGs.join(' ') + '  — no gate here or in the demo covers these, because the demo cannot reach them.');
  }
  if (missingBoth.length) {
    find('P0', 'parity', missingBoth.length + ' action(s) the client calls are implemented nowhere',
      missingBoth.join(' '));
  }
  /* Printed beside the totals below, so the headline stops reading as parity when it is not. */
  SYMDIFF.mockOnly = onlyMock;
  SYMDIFF.serverOnly = onlyGs;
}

/* ------------------------------------------------------------- 2. server-side tier checks */
{
  /* WHICH WRAPPERS COUNT AS GATED IS DERIVED, NOT LISTED. This used to be the literal
     /withAdmin_|withSuper_/, and the first wrapper added after it — withArea_, which is
     withAdmin_ plus a directorate scope, so STRICTER than either — was reported as having no
     tier check at all. A hardcoded list of the safe names fails in the one direction that
     matters: it calls a tightening a defect, which trains people to wave the gate through.
     So read the wrappers out of Code.gs and treat one as gated when its own body performs an
     admin or super check. withUser_ has no such check and is still correctly rejected. */
  const GATED = new Set();
  if (LIVE_NETLIFY) {
    /* The new backend declares a tier per action, and the declaration is what this gate
       reads — there is no wrapper to go looking for. It does NOT refuse an untiered action;
       see the correction above and in api.mjs. */
    ['admin', 'super', 'area'].forEach(t => GATED.add(t));
  } else {
    for (const m of gs.matchAll(/function\s+(with[A-Za-z]+_)\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/g)) {
      if (/!s\.a\b|isSuperTier_|\bs\.a\b/.test(m[2])) GATED.add(m[1]);
    }
  }
  if (!GATED.size) {
    find('P1', 'tier', 'no gated tier could be read out of ' + BACKEND + ', so the tier check did not run',
      'a check that cannot find its own reference set is not a pass');
  }
  /* AUTHZ-6: over EVERY gated action the router declares, not over the ones the client
     happens to call today. Eleven of eighty-four were outside this test. */
  const weak = [...inGs].filter(a => isAdminAction(a) &&
    !GATED.has(gsTier.get(a) || ''));
  if (weak.length) {
    find('P0', 'tier', weak.length + ' admin action(s) reach ' + BACKEND + ' without a server-side tier check',
      weak.map(a => a + ' → ' + (gsTier.get(a) || 'no wrapper found')).join(' · ') +
      '  — hiding the control is presentation; a wrapper that checks s.a or isSuperTier_ is the gate. Gated wrappers found: ' +
      [...GATED].sort().join(' '));
  }
  const mockWeak = [...inMock].filter(a => isAdminAction(a) &&
    !new RegExp('action === "' + a + '"[\\s\\S]{0,400}?(rec\\.admin|isSuper|withAdmin|tier)').test(app) &&
    !/if \(!rec\.admin\) return done/.test(app.slice(0, app.indexOf('action === "' + a + '"'))));
  if (mockWeak.length) {
    find('P1', 'tier', mockWeak.length + ' admin action(s) in the Mock have no visible tier check',
      mockWeak.join(' ') + '  — the Mock must enforce what the server enforces, or the demo teaches the wrong thing');
  }
}

/* ----------------------------------------------- 2b. the two halves agree on WHO may call */
{
  /* The gap this closes, in one sentence: check 1 compares the two halves' action LISTS and
     check 2 asks whether an admin-NAMED action is wrapped, so an action that is neither
     missing nor named `admin*` could be public on one side and gated on the other and no
     check would say a word. `contacts` was exactly that for weeks.

     Only tiers that mean different things are compared. The Mock has no notion of a
     directorate scope, so `area` is read as `admin` there — the scope itself is behavioural
     and is proven by signing in as a director, not by reading source. */
  const same = (a, b) => a === b || (a === 'area' && b === 'admin') || (a === 'admin' && b === 'area');
  const mismatched = [...inGs]
    .filter(a => mockTier.has(a))
    .filter(a => !same(gsTier.get(a), mockTier.get(a)))
    .map(a => a + ': ' + BACKEND + ' says ' + gsTier.get(a) + ', the Mock says ' + mockTier.get(a));
  if (mismatched.length) {
    find('P0', 'tier', mismatched.length + ' action(s) are gated differently in the two halves',
      mismatched.join(' · ') +
      '  — the demo and the deployed site disagree about who may call these, so a green gate proves nothing about the one that matters');
  }
  const unscanned = [...inGs].filter(a => !inGsAll.has(a));
  if (unscanned.length) {
    find('P1', 'tier', unscanned.length + ' tiered action(s) were not found by the route-table scan',
      unscanned.join(' ') + '  — the scan is missing a table or miscounting braces, so the untiered list below cannot be trusted until the scan is repaired');
  }
  const untiered = [...inGsAll].filter(a => !gsTier.has(a));
  if (untiered.length) {
    find('P0', 'tier', untiered.length + ' action(s) reach ' + BACKEND + ' with no tier declared',
      untiered.join(' ') + '  — an action with no declared tier is a public action');
  }
}

/* ------------------------------------------------- 2b. the shared CSV column list, as SETS
   RES_COLS lives twice — once in netlify/actions/content.mjs and once as RES_COLS_M inside the
   Mock — because the two halves cannot import each other. A comment saying "keep these in
   step" is worth less than nothing: it reads as coverage. So they are compared here, as sets,
   and BOTH ARE REQUIRED TO BE NON-EMPTY — an emptied list compares equal to another emptied
   list, which is the failure that makes a drift check look green while it proves nothing.

   Why it matters: these columns are what a director's spreadsheet round trip preserves. A
   column present on the export side and missing on the import side is a field that survives
   Download and dies on Upload, silently, on 304 rows at once. */
{
  const grab = (src, name) => {
    const at = src.indexOf('const ' + name) >= 0 ? src.indexOf('const ' + name) : src.indexOf('var ' + name);
    if (at < 0) return null;
    const open = src.indexOf('[', at);
    if (open < 0) return null;
    let depth = 0, end = -1;
    for (let i = open; i < src.length; i++) {
      if (src[i] === '[') depth++;
      else if (src[i] === ']') { depth--; if (!depth) { end = i; break; } }
    }
    if (end < 0) return null;
    return [...src.slice(open, end).matchAll(/"([a-zA-Z_][a-zA-Z0-9_]*)"/g)].map(m => m[1]);
  };
  const serverCols = grab(back, 'RES_COLS =');
  const mockCols = grab(app, 'RES_COLS_M =');
  if (!serverCols || !serverCols.length) {
    find('P0', 'rescols', 'RES_COLS could not be read from ' + BACKEND + ', or is empty',
      'an empty column list exports an empty file and imports nothing, and it compares EQUAL to any other empty list');
  } else if (!mockCols || !mockCols.length) {
    find('P0', 'rescols', "RES_COLS_M could not be read from the Mock, or is empty",
      'same reason: an empty list is not agreement');
  } else {
    const a = new Set(serverCols), b = new Set(mockCols);
    const onlyServer = [...a].filter(x => !b.has(x));
    const onlyMock = [...b].filter(x => !a.has(x));
    if (onlyServer.length || onlyMock.length) {
      find('P0', 'rescols', 'the two resource CSV column lists disagree',
        (onlyServer.length ? 'only in ' + BACKEND + ': ' + onlyServer.join(' ') + '  ' : '') +
        (onlyMock.length ? 'only in the Mock: ' + onlyMock.join(' ') : '') +
        '  — a column on one side only survives a download and dies on the upload');
    } else {
      console.log('resource CSV columns agree: ' + a.size + ' in both halves');
    }
  }

  /* 2c — AND THE EVENTS FILE'S FOUR SHEETS, compared IN ORDER (EVENTS-FILE-HUE, 11 October 2026). Each sheet's
     column list lives twice too — netlify/actions/events.mjs and its `_M` twin in the Mock — and the Mock's copies
     promise "same columns, same order", because a list is the order its sheet is written in. Nothing compared them:
     `hue` joined both list sheets on the server on 16 September 2026 and neither Mock list, so the preview's file
     went out without the column its help tab describes. Same rule as above: an empty list is not agreement. */
  const agreed = [];
  for (const [name, sheet] of [['EV_COLS', 'events'], ['WK_COLS', 'weekly meetings'], ['TX_COLS', 'event types'],
                               ['RL_COLS', 'event roles']]) {
    const s = grab(back, name + ' ='), m = grab(app, name + '_M =');
    if (!s || !s.length || !m || !m.length) {
      find('P0', 'evcols', name + ' or ' + name + '_M could not be read, or is empty', 'an empty list is not agreement');
    } else if (s.join(',') !== m.join(',')) {
      const onlyS = s.filter(c => !m.includes(c)), onlyM = m.filter(c => !s.includes(c));
      find('P0', 'evcols', 'the ' + sheet + ' sheet\'s two column lists disagree',
        (onlyS.length ? 'only in ' + BACKEND + ': ' + onlyS.join(' ') + '  ' : '') +
        (onlyM.length ? 'only in the Mock: ' + onlyM.join(' ') + '  ' : '') +
        (onlyS.length || onlyM.length ? '' : 'the same names in another order  ') +
        '— a column on one side only is written by one half and dropped by the other');
    } else agreed.push(name + ' ' + s.length);
  }
  if (agreed.length) console.log('events file columns agree, in order: ' + agreed.join(' · '));
}

/* ------------------------------------------- 2d. the events import reads what the server reads
   EVENTS-FILE-MOCK, 11 October 2026. The server's adminImportEvents took four sheets from one upload and the Mock's
   took the events sheet alone, so in the preview a weekly meeting, a type or a role edited in the workbook came back
   from the check step as no change, and 2c above stayed green: it compares the columns each half WRITES, not what
   each half reads back. Three things, each the server handler's own text against the Mock's branch and the
   EVENTS-FILE-MOCK block it calls: (a) every `body.X` the handler reads is read as `p.X` in the branch; (b) every
   srv: key the handler refuses with is in one or the other; (c) every sentence the handler writes inline into a
   refusal is too, matched on its words before the first value. A slice that cannot be found is a P0, never a pass. */
{
  const sAt = back.indexOf('\n  adminImportEvents: {');
  const sEnd = sAt < 0 ? -1 : back.indexOf('\n  },', sAt);
  const srv = sAt < 0 || sEnd < 0 ? '' : back.slice(sAt, sEnd);
  const bAt = app.indexOf('if (action === "adminImportEvents" || action === "adminRollbackEvents") {');
  const bEnd = bAt < 0 ? -1 : app.indexOf('\n        }\n', bAt);
  const branch = bAt < 0 || bEnd < 0 ? '' : app.slice(bAt, bEnd);
  const kAt = app.indexOf('/* ===== EVENTS-FILE-MOCK,');
  const kFn = kAt < 0 ? -1 : app.indexOf('var evSheetsM = function (p, ctx) {', kAt);
  const kEnd = kFn < 0 ? -1 : app.indexOf('\n        };\n', kFn);
  const block = kAt < 0 || kEnd < 0 ? '' : app.slice(kAt, kEnd);
  if (!srv.includes('async run(') || !srv.includes('replaceAllEvents(')) {
    find('P0', 'evimport', "the server's adminImportEvents could not be read from " + BACKEND,
      'looked for "  adminImportEvents: {" up to the next "  }," — the comparison below would be against nothing');
  } else if (!branch.includes('record("events"') || !branch.includes('put(s)')) {
    find('P0', 'evimport', "the Mock's events import branch could not be read",
      'looked for the adminImportEvents / adminRollbackEvents branch up to its closing brace');
  } else if (branch.includes('evSheetsM(') && (!block.includes('var efMintM') || !block.includes('var efCsvToWeeklyM'))) {
    find('P0', 'evimport', 'the branch calls evSheetsM and the EVENTS-FILE-MOCK block could not be read from the Mock',
      'looked from its heading to the end of evSheetsM');
  } else {
    const flat = (t) => t.replace(/\s+/g, ' ');
    const mock = flat(branch + '\n' + block);
    const fields = [...new Set([...srv.matchAll(/\bbody\.([A-Za-z_]\w*)/g)].map((m) => m[1]))];
    const unread = fields.filter((f) => !new RegExp('\\bp\\.' + f + '\\b').test(branch));
    const keys = [...new Set([...srv.matchAll(/\bfmt\(\s*"(srv:[^"]+)"/g)].map((m) => m[1]))];
    const unkeyed = keys.filter((k) => !mock.includes('"' + k + '"'));
    const said = [...srv.matchAll(/\bno\(\s*(?:`([^`]*)`|"([^"]*)"|'([^']*)')/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    const stems = said.map((t) => flat(t.split('${')[0].split('{')[0]).trim()).filter((t) => t.length >= 8);
    const unsaid = stems.filter((t) => !mock.includes(t));
    if (!fields.length || !keys.length) {
      find('P0', 'evimport', "nothing was read from the server's adminImportEvents",
        fields.length + ' fields, ' + keys.length + ' keys — an empty list is not agreement');
    }
    if (unread.length) {
      find('P0', 'evimport', "the Mock's events import ignores " + unread.length + ' field(s) the server reads',
        unread.map((f) => 'body.' + f).join(' ') + '  — an upload carrying it changes the site and not the preview');
    }
    if (unkeyed.length) {
      find('P0', 'evimport', "the Mock's events import never refuses with " + unkeyed.length + " of the server's message(s)",
        unkeyed.join(' ') + '  — the site refuses that file and the preview applies it');
    }
    if (unsaid.length) {
      find('P0', 'evimport', "the Mock's events import never says " + unsaid.length + ' sentence(s) the server refuses with',
        unsaid.map((t) => JSON.stringify(t)).join(' · '));
    }
    if (fields.length && keys.length && !unread.length && !unkeyed.length && !unsaid.length) {
      console.log('events import reads what the server reads: ' + fields.length + ' fields, ' + keys.length +
        ' keys, ' + stems.length + ' inline sentences');
    }
  }
}

/* ------------------------------------------------------------------ 3. implemented, unused */
{
  /* One copy of any fact (rule 3): an action already reported above as existing in one half
     only is not also listed here as an orphan. An orphan is an action BOTH halves implement
     and no call site reaches — which is a maintenance note, not a parity break. */
  const orphanMock = [...inMock].filter(a => !called.has(a) && inGs.has(a)).sort();
  const orphanGs = [...inGs].filter(a => !called.has(a) && inMock.has(a)).sort();
  if (orphanMock.length) find('P2', 'orphan', orphanMock.length + ' Mock action(s) no client call site reaches', orphanMock.join(' '));
  if (orphanGs.length) find('P2', 'orphan', orphanGs.length + ' ' + BACKEND + ' action(s) no client call site reaches', orphanGs.join(' '));
}

const shared = [...inMock].filter(a => inGs.has(a)).length;
console.log('client calls ' + called.size + ' actions across ' + (1 + pageFiles.length) +
  ' file(s) · Mock implements ' + inMock.size + ' · ' + BACKEND + ' implements ' + inGs.size +
  ' · ' + shared + ' in both');
/* TWO EQUAL COUNTS ARE THE MOST PERSUASIVE WRONG ANSWER AVAILABLE (API-7). The line above read
   "125 · 125" over two sets that differed by one name each way, and the counts matched because
   the two cancelled out. The difference is printed whether or not it is empty, so a reader
   knows it was measured. */
console.log(SYMDIFF.mockOnly.length || SYMDIFF.serverOnly.length
  ? 'the two halves DIFFER — Mock only: ' + (SYMDIFF.mockOnly.join(' ') || 'none') +
    '  ·  ' + BACKEND + ' only: ' + (SYMDIFF.serverOnly.join(' ') || 'none')
  : 'the two halves implement the same ' + shared + ' actions — the symmetric difference is empty');
if (!F.length) console.log('no findings');
const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '\n     — ' + f.detail : '')));
console.log('\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P0').length + ' P0, ' +
  F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');
