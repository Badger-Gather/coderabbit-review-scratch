/* publicsite.mjs — BADGER SUPPORTS' OWN WEBSITE: ITS STAFF SIGN-IN AND ITS FORMS. 20 October 2026.
 *
 * Nicholas, 20 October 2026: the public website (badgersupports.org) "fully connected to Badger Supports Connect",
 * with "all of the forms working, as well as the staff sign in portion". The public site keeps no staff accounts of
 * its own: a director signs in HERE and the public site is told who, in the shape Badger SPILL already uses
 * (netlify/actions/spill.mjs, sign-in steps 2 and 3). And every answer sent through one of its forms is handed over
 * HERE, once, so directors read them where they already work. Fourteen actions, spread into publicRoutes by public.mjs:
 *
 *   publicSsoAuthorize            tier user    the stand-alone page public-sso.html asks for a one-time code for the
 *                                              person signed in here, and sends the browser back with it
 *   publicSsoToken                server only  the public site's server trades that code for a signed assertion
 *   publicSsoStatus               server only  ...and asks again, later, for somebody still signed in there
 *   publicFormIngest              server only  the public site's server hands over one form answer
 *   publicNotify                  server only  the public site's delivery pass hands over one held form notice;
 *                                              Connect queues the owning team's email (the pub_notify kind)
 *   publicDeliveryDetail          server only  ...and, asked for one form's references, says what Connect holds
 *                                              for each and what happened to its mail (delivery facts only)
 *   publicFormFilePiece           server only  ...and one piece of a PDF that answer said it carries
 *   adminPublicSubmissions        tier admin   Website Forms: the answers this person may read, newest first, with counts
 *   adminPublicSubmission         tier admin   one answer opened in full, with its files, its letters and its invitations
 *   adminPublicFile               tier admin   one PDF that arrived whole, opened (written to Change History like an export)
 *   adminLinkPublicLetter         tier admin   a person confirms, or undoes, that a letter belongs with an application
 *   adminSetPublicSubmission      tier admin   mark one seen, done or archived, with a note (logged like every admin save)
 *   adminPublicSitePermissions    tier admin   who may do what on the website: read by any director
 *   adminSetPublicSitePermissions tier super   ...and changed only by a super admin, versioned
 *
 * THE APPLICATIONS, 24 October 2026. The website sends three hiring forms: the staff application, the volunteer
 * application and a recommendation letter for an applicant (Admin/Handoffs/Exchange, 21 and 23 October 2026). Nicholas:
 * "Only Executive and Super ADMINS" read and approve them, and a super admin may give that to one more named person
 * ("Yes, by a grant"). So those three lines belong to a PERSON, never to a tier: a super admin; a director whose
 * assigned area is Executive (`profile.area`, which only a super admin sets); or a director holding the
 * `applications` grant (netlify/lib/grants.mjs). No tick in the setting below can give them to every director.
 * Approve is netlify/actions/invites.mjs (adminInviteCreate with `application`), behind applicationForInvite here.
 *
 * "Server only" is tier `public` behind the public site's own lock (netlify/lib/public-service.mjs). Without its keys,
 * or with any signature failure, they answer exactly like an unknown action.
 *
 * WHO MAY SIGN IN, AND WHAT THEY CAN DO THERE is a setting, not code (Nicholas, 20 October 2026: "something that can
 * be adjusted in permissions by a super admin, look at how SPILL handles this"). See PUBLIC_SITE_CAPS below. Anyone
 * whose tier is given nothing is refused, and told so. The public site checks the scopes on every request; it never
 * decides them. The same setting decides which forms Website Forms shows here, so the two places never disagree.
 *
 *   PUBLIC_SSO_SECRET   ≥32 characters, shared with the public site only: the assertion's signature. Unset means sign-in
 *                       is not set up, and the page says so.
 *   PUBLIC_SSO_CLIENTS  {"badgersupports-public": {"redirect": ["https://…/api/auth/callback", …]}} — a redirect is
 *                       accepted only by exact match, https or http://localhost.
 *
 * WHAT CROSSES ON SIGN-IN, AND ONLY THIS: the person's opaque subject, the first word of the name they go by (for a
 * greeting, and only while the setting allows it; otherwise an empty name), whether the account is active, and the
 * scopes. Never the address, the area, the photo or anything else.
 * A sign-in is housekeeping, not an edit: nothing here records who opened the public site's staff area (iron rule 5).
 *
 * AN ANONYMOUS FORM STAYS ANONYMOUS. The public site never asks who sent an anonymous form, so nothing arrives that
 * could say; nothing here may add it, and marking one done records the director's change, never the sender.
 */

import { ensureHiringReceipt } from "./hiring.mjs";
import crypto from "node:crypto";
import { logSignin, newSigninFlow } from "../lib/auth.mjs";
import { sql, asMaintenance } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { shownName, kvGet, nickParts, areaOf, isTestProfile, isSuperTier, shortId } from "../lib/store.mjs";
import { grantsOf } from "../lib/grants.mjs";
import { canonicalJson, safeEqual, sha256B64u, newCode } from "../lib/spill-service.mjs";
import { verifyPublicCall, publicKeys } from "../lib/public-service.mjs";
import { agreementsOf, legalOutOfDate, sameAgreements } from "./legaldocs.mjs";
import { chiDay } from "../lib/rewards.mjs";
import { WEBSITE_REPORT_FORMS, websiteReportRow, fileWebsiteReport, WALL_FORM, wallNoteText, fileWallNote } from "./suggestions.mjs";
import { UNKNOWN } from "./spill.mjs";
/* GOOGLE-SIGNIN, 30 October 2026 — Connect's switch decides the website's door; this file only reads it. */
import { googleAvailable } from "../lib/google-auth.mjs";
import { hiringConfig, changeHiringCycle, CYCLE_ID_RE } from "../lib/hiring.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { VOL_SENDER, VOL_FROM_NAME } from "../lib/volcore.mjs";
import { MAIL_COLOR, MAIL_FONT, MAIL_SITE, mailEsc, mailShell } from "../lib/mailtpl.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  notSetUp: () => fmt("srv:publicsite:not-set-up", "Signing in to the Badger Supports website is not set up yet. Ask a super admin to finish setting it up."),
  badRequest: () => fmt("srv:publicsite:bad-request", "That sign-in link is not complete. Go back to the Badger Supports website and press Staff sign-in again."),
  refused: () => fmt("srv:publicsite:refused", "Unable to sign you in to the Badger Supports website. Go back to it and press Staff sign-in again."),
  mustChange: () => fmt("srv:publicsite:must-change", "Choose your own password first: in Connect, open My Account and choose Create a New Password, then sign in to the website."),
  passwordWanted: () => fmt("srv:publicsite:password-wanted", "Sign in with your Badger Supports password to continue to the website."),
  notStaff: () => fmt("srv:publicsite:not-staff", "Your Connect account has not been given access to the staff area of the Badger Supports website. A super admin can change that in Connect, under Website Forms."),
  badAnswer: () => fmt("srv:publicsite:bad-answer", "Unable to Save. That answer from the website was not in the expected shape."),
  stale: () => fmt("srv:publicsite:stale", "Unable to Save. Somebody else changed this answer since you opened it. Reload Website Forms and make your change again."),
  missing: () => fmt("srv:publicsite:missing", "Unable to Save. That answer is no longer here."),
  badOwner: () => fmt("srv:publicsite:bad-owner", "Unable to Save. Choose an owner who can read this form."),
  badDue: () => fmt("srv:publicsite:bad-due", "Unable to Save. Due date must be a date like 2026-12-04."),
  permsStale: () => fmt("srv:publicsite:perms-stale", "Unable to Save. Somebody else changed who may do what on the website since you opened it. Reload Website Forms and make your change again."),
  permsBad: () => fmt("srv:publicsite:perms-bad", "Unable to Save. That list of permissions was not in the expected shape."),
  permsMember: () => fmt("srv:publicsite:perms-member", "Unable to Save. A member cannot be given a form's answers: they hold names, contact details and anonymous feedback."),
  badPiece: () => fmt("srv:publicsite:bad-piece", "That piece of a file was not in the expected shape."),
  fileWanted: () => fmt("srv:publicsite:file-wanted", "That answer did not say it carries that file."),
  fileBroken: () => fmt("srv:publicsite:file-broken", "That file did not arrive whole, so it was thrown away. Send it again from the first piece."),
  fileMissing: () => fmt("srv:publicsite:file-missing", "Unable to Open. That file has not arrived yet."),
  noApprove: () => fmt("srv:publicsite:no-approve", "Unable to Approve. Only a staff or volunteer application can be approved, by someone who may read it."),
  letterBad: () => fmt("srv:publicsite:letter-bad", "Unable to Save. A letter can only be put with a staff or volunteer application."),
  letterCycle: () => fmt("srv:publicsite:letter-cycle", "Unable to Link. Assign both records to the same application cycle first."),
  cycleStale: () => fmt("srv:publicsite:cycle-stale", "Unable to Save. Hiring cycles changed. Reload Hiring and review the changes."),
  cycleBad: () => fmt("srv:publicsite:cycle-bad", "Unable to Save. Choose an application cycle and check its settings."),
  cycleLabel: () => fmt("srv:publicsite:cycle-label", "Unable to Save. Enter a cycle name of at most 120 characters."),
  cycleLinked: () => fmt("srv:publicsite:cycle-linked", "Unable to Move. A linked record belongs to another cycle. Review the confirmed links first."),
  defaultBad: () => fmt("srv:publicsite:default-bad", "Unable to Save. Choose a hiring form and check its settings."),
  defaultProblem: () => fmt("srv:publicsite:default-problem", "This person can no longer read this form, so new answers stay Unassigned."),
};

const CLIENT = "badgersupports-public";
const CODE_SECONDS = 60;
const ASSERTION_SECONDS = 300;
const STATUSES = ["new", "seen", "done", "archived"];
const LIST_MAX = 300;
const ANSWER_MAX = 64 * 1024;

/* The hiring forms (the header above says who reads them). Approve is for the two applications; a letter is only read,
   and put beside the application it supports by a person. */
export const HIRING_FORMS = ["staff-application", "volunteer-application", "recommendation-letter"];
export const APPROVE_FORMS = ["staff-application", "volunteer-application"];
const LETTER_FORM = "recommendation-letter";

/* THE EMAIL LIST'S STATES (PUBLIC-EMAIL-LIST-STATES, 23 October 2026). His answer of 24 October: "Someone adds them".
   The site can only know that a request arrived; a person who manages the Google Group adds the address and records
   what happened here. So `email-list` has its own four, set only by a person (adminSetPublicSubmission), and the
   ingest only ever writes `new`, which this form shows as "Request received". Every other form keeps STATUSES. */
const LIST_STATUSES = ["new", "pending", "subscribed", "not_joined", "archived"];
export const statusesFor = (form) => (form === "email-list" ? LIST_STATUSES : STATUSES);

/* THE FILES AN ANSWER MAY CARRY (APPLICATION-FILES-HANDOVER part 2, widened by RECOMMENDATION-LETTERS part 2): the
   questions each form may send a PDF for, and so the most entries an answer may list. Anything else is dropped from the
   answer, and the answer is kept. The bytes never come with the answer: they come in pieces, through
   publicFormFilePiece, because the router refuses any body over 1 MB (netlify/functions/api.mjs, BODY_MAX_BYTES) and a
   3 MB PDF is 4 MB as base64. */
const FILE_QUESTIONS = {
  "staff-application": ["resume", "cover_letter"],
  "volunteer-application": ["resume"],
  "recommendation-letter": ["letter"],
};
const FILE_MAX = 3 * 1024 * 1024;
const PIECE_MAX = 512 * 1024;
const PIECES_MAX = 64;
const REF_RE = /^[A-Za-z0-9_-]{8,64}$/;
const OPTION_ID_RE = /^(?:[a-z][a-z0-9_]{0,39}|__other)$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{32}$/;
/* `<id>__other` holds the words somebody wrote after picking Other (APPLICATION-FILES-HANDOVER part 1). */
const answerColumn = (k) => String(k).replace(/__other$/, "");

const hmacB64u = (key, s) => crypto.createHmac("sha256", key).update(s).digest("base64url");
const codeHash = (code) => crypto.createHash("sha256").update(`public-sso:${String(code || "")}`).digest("hex");

/* Re-read on every call, so a rotated variable needs no code change. */
export function publicSsoSecret() {
  const s = String(process.env.PUBLIC_SSO_SECRET || "");
  return s.length >= 32 ? s : "";
}
export function publicSsoClients() {
  let parsed = {};
  try { parsed = JSON.parse(process.env.PUBLIC_SSO_CLIENTS || "{}") || {}; } catch { parsed = {}; }
  const out = {};
  for (const [id, v] of Object.entries(parsed)) {
    const list = v && (Array.isArray(v.redirect) ? v.redirect : [v.redirect]);
    const fine = (list || []).map(String).filter((u) => /^https:\/\/[^\s"'<>#]+$/.test(u) || /^http:\/\/localhost(:\d+)?\/[^\s"'<>#]*$/.test(u));
    if (fine.length) out[id] = fine;
  }
  return out;
}
/* H-C6, rebuilt 28 November 2026 — pinned, as the SPILL door's is (netlify/lib/spill-service.mjs,
   SSO_ASSERTION_ALG): HMAC-SHA256 over the canonical assertion under a shared secret, no
   algorithm field, no negotiation. The asymmetric-algorithm move is a coordinated
   three-repo change and is recorded in the CF handoff, not made here. */
export const PUBLIC_ASSERTION_ALG = "HS256";
export const signPublicAssertion = (assertion) => {
  const secret = publicSsoSecret();
  return secret ? hmacB64u(secret, canonicalJson(assertion)) : "";
};

/* ---------------- WHO MAY DO WHAT ON THE WEBSITE: the only place it is decided ----------------
 * SPILL's shape (badger-spill, netlify/lib/permissions.mjs): each tier's defaults live here in code; one setting holds a
 * super admin's changes to them, versioned, with who made each change and why; and the setting is checked when it is
 * saved AND again every time it is applied, so a hand-edited or half-written value can only ever take away (fail
 * closed). Four things never move, whatever the setting says:
 *   - a super admin has everything, and is not in the setting at all, so nobody can lock the last super admin out;
 *   - a member can never read a form's answers: they hold names, contact details and anonymous feedback;
 *   - a line marked `directors` is never a member's: a tick for one is refused, and a stored one is dropped;
 *   - a name the catalog below does not list is dropped, so the setting can never invent a scope.
 * A form the website adds later is read by super admins only, until it gets a line here.
 * A line marked `person` is not a tier's at all (the header, THE APPLICATIONS): no tick stores it, a stored one is
 * dropped, and scopesFrom below gives it to the people it belongs to.
 * The demo carries the same catalog and defaults (app.js, MOCK_WS_CAPS): change both together. */
export const PUBLIC_SITE_CAPS = [
  { id: "forms.read:workshop-request", group: "answers", label: "Read workshop requests", confidential: true },
  { id: "forms.read:programming-feedback", group: "answers", label: "Read programming feedback (anonymous)", confidential: true },
  { id: "forms.read:email-list", group: "answers", label: "Read requests to join the email list", confidential: true },
  { id: "forms.read:program-request", group: "answers", label: "Read program requests", confidential: true },
  { id: "forms.read:resource-request", group: "answers", label: "Read resource requests", confidential: true },
  { id: "forms.read:referral-card-survey", group: "answers", label: "Read referral-card suggestions", confidential: true },
  { id: "forms.read:staff-application", group: "hiring", label: "Read and approve staff applications", confidential: true, person: true },
  { id: "forms.read:volunteer-application", group: "hiring", label: "Read and approve volunteer applications", confidential: true, person: true },
  { id: "forms.read:recommendation-letter", group: "hiring", label: "Read recommendation letters", confidential: true, person: true },
  { id: "site.edit", group: "site", label: "Change words and sections, and add, copy and preview draft pages on the website", confidential: false },
  { id: "site.publish", group: "site", label: "Put pages on the website, move or retire pages and sections, change the menu, and bring back an earlier version", confidential: false },
  /* One line per form the website holds, the files in its content/forms. Opening a form is not reading its answers, and
     reading is not opening. Nothing holds a line until a super admin ticks it. */
  { id: "forms.switch:email-list", group: "switch", label: "Open and close the email list requests", confidential: false },
  { id: "forms.switch:program-request", group: "switch", label: "Open and close program requests", confidential: false },
  { id: "forms.switch:programming-feedback", group: "switch", label: "Open and close programming feedback", confidential: false },
  { id: "forms.switch:recommendation-letter", group: "switch", label: "Open and close recommendation letters", confidential: false },
  { id: "forms.switch:referral-card-survey", group: "switch", label: "Open and close the referral card survey", confidential: false },
  { id: "forms.switch:resource-problem", group: "switch", label: "Open and close resource problem reports", confidential: false },
  { id: "forms.switch:resource-request", group: "switch", label: "Open and close resource requests", confidential: false },
  { id: "forms.switch:resource-suggestion", group: "switch", label: "Open and close resource suggestions", confidential: false },
  { id: "forms.switch:resource-update", group: "switch", label: "Open and close resource updates", confidential: false },
  { id: "forms.switch:staff-application", group: "switch", label: "Open and close staff applications", confidential: false },
  { id: "forms.switch:volunteer-application", group: "switch", label: "Open and close volunteer applications", confidential: false },
  { id: "forms.switch:workshop-request", group: "switch", label: "Open and close workshop requests", confidential: false },
  { id: "forms.switch:wall-note", group: "switch", label: "Open and close Wall of Support notes", confidential: false },
  /* One line per form for its words (netlify/actions/formwords.mjs). `directors`: only the director tier can hold it,
     because what it opens is in Connect's Admin, which a member never reaches. */
  { id: "forms.words:email-list", group: "words", label: "Change the wording of the email list requests", confidential: false, directors: true },
  { id: "forms.words:program-request", group: "words", label: "Change the wording of program requests", confidential: false, directors: true },
  { id: "forms.words:programming-feedback", group: "words", label: "Change the wording of programming feedback", confidential: false, directors: true },
  { id: "forms.words:recommendation-letter", group: "words", label: "Change the wording of recommendation letters", confidential: false, directors: true },
  { id: "forms.words:referral-card-survey", group: "words", label: "Change the wording of the referral card survey", confidential: false, directors: true },
  { id: "forms.words:resource-problem", group: "words", label: "Change the wording of resource problem reports", confidential: false, directors: true },
  { id: "forms.words:resource-request", group: "words", label: "Change the wording of resource requests", confidential: false, directors: true },
  { id: "forms.words:resource-suggestion", group: "words", label: "Change the wording of resource suggestions", confidential: false, directors: true },
  { id: "forms.words:resource-update", group: "words", label: "Change the wording of resource updates", confidential: false, directors: true },
  { id: "forms.words:staff-application", group: "words", label: "Change the wording of staff applications", confidential: false, directors: true },
  { id: "forms.words:volunteer-application", group: "words", label: "Change the wording of volunteer applications", confidential: false, directors: true },
  { id: "forms.words:workshop-request", group: "words", label: "Change the wording of workshop requests", confidential: false, directors: true },
  { id: "forms.words:wall-note", group: "words", label: "Change the wording of Wall of Support notes", confidential: false, directors: true },
];
const SET_TIERS = ["member", "director"];
const PUBLIC_SITE_DEFAULTS = {
  member: [],
  director: ["forms.read:workshop-request", "forms.read:programming-feedback", "forms.read:email-list"],
};
const SUPER_SCOPES = ["forms.read:*", "forms.switch:*", "forms.words:*", "site.edit", "site.publish"];
const PERMS_KEY = "publicsite_permissions";
const PERMS_HISTORY = 10;
const CAP_IDS = PUBLIC_SITE_CAPS.map((c) => c.id);
const CONFIDENTIAL = new Set(PUBLIC_SITE_CAPS.filter((c) => c.confidential).map((c) => c.id));
const PERSON_CAPS = new Set(PUBLIC_SITE_CAPS.filter((c) => c.person).map((c) => c.id));
const DIRECTOR_CAPS = new Set(PUBLIC_SITE_CAPS.filter((c) => c.directors).map((c) => c.id));
export const APPLICATIONS_GRANT = "applications";

/* One tier's stored change, cleaned: only listed names, nothing confidential added to a member, nothing that belongs
   to a person, and nothing that restates a default. Used on the way in and on the way out. */
function cleanTierChange(tier, raw) {
  const base = PUBLIC_SITE_DEFAULTS[tier] || [];
  const list = (v) => [...new Set((Array.isArray(v) ? v : []).map(String))].filter((id) => CAP_IDS.includes(id) && !PERSON_CAPS.has(id));
  return {
    add: list(raw && raw.add).filter((id) => !base.includes(id) && !(tier === "member" && (CONFIDENTIAL.has(id) || DIRECTOR_CAPS.has(id)))),
    remove: list(raw && raw.remove).filter((id) => base.includes(id)),
  };
}

/* What a tier may do, given the setting (or null for the defaults). Catalog order, so two reads compare equal. */
export function publicSiteGrants(tier, setting) {
  if (isSuperTier(tier)) return SUPER_SCOPES.slice();
  if (!SET_TIERS.includes(tier)) return [];
  const change = cleanTierChange(tier, setting && setting.roles && setting.roles[tier]);
  const have = new Set(PUBLIC_SITE_DEFAULTS[tier]);
  change.add.forEach((id) => have.add(id));
  change.remove.forEach((id) => have.delete(id));
  return CAP_IDS.filter((id) => have.has(id));
}

export async function readPublicSitePermissions() {
  const v = await kvGet(PERMS_KEY, null);
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}
const showsFirstName = (setting) => !(setting && setting.firstName === false);
const firstNameOf = (person, setting) => (showsFirstName(setting) ? shownName(person.name || "").split(" ")[0] || "" : "");

/* The note the public site checks (its netlify/lib/connect.mjs, verifyAssertion), for sign-in and for staying signed in
   alike: one shape, so the two can never drift apart. */
/* GOOGLE-SIGNIN, 30 October 2026 — `method` ("password" or "google") says how the Connect session behind a sign-in was
   opened. The website keeps it with its session and sends it back with each status check, so a Google-opened session
   there ends when Connect's Google route does. Signed with the rest; the website's verifier ignores fields it does not
   use, so a website from before this change keeps working. */
function signedNote(req, { nonce, sub, name, active, scopes, method = "password" }) {
  const iat = Math.floor(Date.now() / 1000);
  let issuer = String(process.env.PUBLIC_SSO_ISSUER || "");
  if (!issuer) { try { issuer = new URL(req.url).origin; } catch { issuer = ""; } }
  const assertion = { v: 1, iss: issuer, aud: CLIENT, iat, exp: iat + ASSERTION_SECONDS, nonce, sub, name, active, scopes,
                      method: method === "google" ? "google" : method === "passkey" ? "passkey" : "password" };
  return ok({ assertion, sig: signPublicAssertion(assertion) });
}

/* H-C2, 21 November 2026 — an alert a director can see (Admin > Problem Reports), recorded
   without ever failing the answer it rides on. Dynamic import: problems.mjs reaches this
   file through invites.mjs, so a static import would close a cycle. */
async function alertProblem(action, username, detail) {
  try {
    const { recordProblem } = await import("./problems.mjs");
    await recordProblem({ ref: crypto.randomBytes(3).toString("hex"), source: "server",
      username: String(username || ""), action, detail });
  } catch (e) { console.error("sso alert could not be recorded", (e && e.message) || e); }
}

/* What a tier may do on the public site, from the setting alone. */
export async function publicScopes(tier) {
  return publicSiteGrants(String(tier || ""), await readPublicSitePermissions());
}

/* Whether this PERSON holds the hiring lines: a director whose assigned area is Executive, or who holds the
   `applications` grant. A super admin has the wildcard already; a member never has them (a grant to a member is refused
   when it is saved, netlify/actions/people.mjs, and ignored here as well). */
export const readsApplications = (person) => {
  if (!person || person.tier !== "director") return false;
  return areaOf(person.profile || {}) === "executive" || grantsOf(person).includes(APPLICATIONS_GRANT);
};

/* What a PERSON may do on the public site: their tier's lines, and the hiring lines when they are theirs. `person`
   is a row of people with at least tier and profile. Catalog order, so two reads compare equal. */
export function scopesFrom(person, setting) {
  const tier = String((person && person.tier) || "");
  const base = publicSiteGrants(tier, setting);
  if (isSuperTier(tier) || !readsApplications(person)) return base;
  const have = new Set([...base, ...PERSON_CAPS]);
  return CAP_IDS.filter((id) => have.has(id));
}

/* The forms a signed-in person may read in Website Forms here: null means every form (a super admin, whose
   scope is the wildcard), otherwise the list, which may be empty. The tier is the session's; the area and the
   grants are read from the person's row, now, so a change a super admin makes reaches the next request. */
export async function readableForms(session) {
  const tier = String((session && session.t) || "");
  let profile = {};
  if (tier === "director") {
    const r = await sql`SELECT profile FROM people WHERE username = ${String((session && session.u) || "")}`;
    profile = (r[0] && r[0].profile) || {};
  }
  return formsOfPerson({ tier, profile }, await readPublicSitePermissions());
}
/* The same answer for any person: null for every form, otherwise the list. */
function formsOfPerson(person, setting) {
  const scopes = scopesFrom(person, setting);
  if (scopes.includes("forms.read:*")) return null;
  return scopes.filter((s) => s.startsWith("forms.read:")).map((s) => s.slice("forms.read:".length));
}
/* Who may own an answer on this form: an active, real person who may read it. No setting gives a member a form's answers, so
   a member never qualifies. Twin: mockWsMayOwn. */
const mayOwn = (p, form, setting) => !!p && p.active === true && !isTestProfile(p.profile) && mayRead(formsOfPerson(p, setting), form);
async function ownersOf(form) {
  const setting = await readPublicSitePermissions();
  const rows = await sql`SELECT username, name, tier, active, profile FROM people WHERE active = TRUE AND tier IN ('director', 'super', 'webadmin')`;
  return rows.filter((p) => mayOwn(p, form, setting)).map((p) => ({ username: p.username, name: shownName(p.name || "") }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.username < b.username ? -1 : 1));
}
const mayRead = (only, form) => !only || only.includes(form);
const hiringReader = (only) => !only || HIRING_FORMS.some(f => only.includes(f));
/* Whether this session may read the hiring forms at all — the gate the hiring import and
   the compare view in netlify/actions/hiring.mjs stand behind, the same answer the cycles
   read above gives. */
export async function canReadHiringForm(session) { return hiringReader(await readableForms(session)); }
const cycleProblem = (problem) => problem === "stale" ? MSG.cycleStale()
  : problem === "answer-stale" ? MSG.stale() : problem === "label" ? MSG.cycleLabel() : problem === "linked" ? MSG.cycleLinked()
  : problem === "owner" ? MSG.badOwner() : problem === "form" ? MSG.defaultBad() : MSG.cycleBad();

/* THE DEFAULT OWNER OF A HIRING FORM (HIRING-DEFAULT-OWNER): one stored username per hiring form
   (migration 047; the stored half is hiringConfig's `defaults`). It is applied only to an answer as
   it is filed, and only while that person may still own an answer on the form (mayOwn, the Owner
   picker's rule). A stored name that no longer passes is kept, so the setting can say why it is not
   applied. Twin: mockHiringDefaults in repo/assets/js/app.js. */
async function hiringDefaults(stored) {
  const setting = await readPublicSitePermissions();
  const out = [];
  for (const d of stored) {
    let ownerName = "", problem = "";
    if (d.owner) {
      const who = (await sql`SELECT username, name, tier, active, profile FROM people WHERE username = ${d.owner}`)[0];
      ownerName = who ? shownName(who.name || "") : "";
      if (!mayOwn(who, d.form, setting)) problem = MSG.defaultProblem();
    }
    out.push({ form: d.form, owner: d.owner, ownerName, problem, owners: await ownersOf(d.form) });
  }
  return out;
}
/* The owner a new answer on this form takes as it is filed: the stored default, checked again now,
   or null. Only the ingest calls this, and a retried delivery inserts nothing, so the first filing's
   owner stands. */
async function defaultOwnerFor(form) {
  if (!HIRING_FORMS.includes(form)) return null;
  const row = (await sql`SELECT owner FROM hiring_form_defaults WHERE form = ${form}`)[0];
  if (!row || !row.owner) return null;
  const who = (await sql`SELECT username, tier, active, profile FROM people WHERE username = ${row.owner}`)[0];
  return mayOwn(who, form, await readPublicSitePermissions()) ? row.owner : null;
}
const cycleVersion = (body) => Number.isInteger(body.expectedVersion) && body.expectedVersion >= 0;

/* Approve, asked of netlify/actions/invites.mjs: the application, when this person may read it and it is one of
   the two that can be approved. Anything else is answered as if it were not here, as every read below is. */
export async function applicationForInvite(session, ref) {
  const r = String(ref || "");
  if (!REF_RE.test(r)) return { error: MSG.noApprove() };
  const only = await readableForms(session);
  const row = (await sql`SELECT * FROM public_form_submissions WHERE ref = ${r}`)[0];
  if (!row || !mayRead(only, row.form)) return { error: MSG.missing() };
  /* A test account's answer is never approved into an invitation: answered as not here, like the
     other writes on a test answer (see TEST ANSWERS above). */
  if (await isTestAnswer(row)) return { error: MSG.missing() };
  if (!APPROVE_FORMS.includes(row.form)) return { error: MSG.noApprove() };
  return { row: shapeFull(row) };
}

const capLabel = (id) => (PUBLIC_SITE_CAPS.find((c) => c.id === id) || { label: id }).label;
const tierWord = (t) => (t === "member" ? "Members" : "Directors");

/* One delivered answer, checked for shape. Returns the clean row, or null.
   The three extras (APPLICATION-FILES-HANDOVER part 2) are checked as strictly as the rest, and a bad part of one is
   dropped on its own: the answer is kept. */
const plainObject = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
function cleanOptionIds(raw, known) {
  const out = {};
  for (const [k, v] of Object.entries(plainObject(raw))) {
    if (!known.has(k)) continue;
    if (typeof v === "string") { if (OPTION_ID_RE.test(v)) out[k] = v; continue; }
    if (Array.isArray(v) && v.length <= 50 && v.length && v.every((x) => typeof x === "string" && OPTION_ID_RE.test(x))) out[k] = v.slice();
  }
  return out;
}
function cleanFiles(raw, form, known) {
  const may = FILE_QUESTIONS[form] || [];
  const out = [];
  const seen = new Set();
  for (const f of Array.isArray(raw) ? raw.slice(0, 20) : []) {
    if (out.length >= may.length) break;
    const e = plainObject(f);
    const question = String(e.question || "");
    const fileId = String(e.fileId || "");
    const bytes = e.bytes;
    if (!may.includes(question) || !known.has(question) || seen.has(question)) continue;
    if (!FILE_ID_RE.test(fileId) || out.some((x) => x.fileId === fileId)) continue;
    if (e.type !== "application/pdf" || !Number.isInteger(bytes) || bytes < 1 || bytes > FILE_MAX) continue;
    if (typeof e.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(e.sha256)) continue;
    if (typeof e.name !== "string" || !e.name.trim() || e.name.length > 120) continue;
    seen.add(question);
    out.push({ question, fileId, name: e.name, type: "application/pdf", bytes, sha256: e.sha256 });
  }
  return out;
}
function cleanSubmission(b) {
  const ref = String(b.ref || "");
  const form = String(b.form || "");
  if (!REF_RE.test(ref) || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(form)) return null;
  const at = Date.parse(String(b.receivedAt || ""));
  if (!Number.isFinite(at)) return null;
  const columns = (Array.isArray(b.columns) ? b.columns : []).slice(0, 80)
    .map((c) => {
      const col = { id: String((c && c.id) || "").slice(0, 60), label: String((c && c.label) || "").slice(0, 300) };
      if (c && c.confidential === true) col.confidential = true;
      return col;
    })
    .filter((c) => /^[A-Za-z0-9_-]{1,60}$/.test(c.id) && !/__other$/.test(c.id));
  const known = new Set(columns.map((c) => c.id));
  const answers = {};
  const raw = plainObject(b.answers);
  for (const [k, v] of Object.entries(raw)) {
    if (!known.has(answerColumn(k))) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") answers[k] = String(v).slice(0, 5000);
    else if (Array.isArray(v)) answers[k] = v.slice(0, 50).map((x) => String(x).slice(0, 500));
  }
  const row = { ref, form, formTitle: String(b.formTitle || "").slice(0, 200), version: Math.max(1, Math.floor(Number(b.version) || 1)),
                anonymous: b.anonymous === true, columns, answers, optionIds: cleanOptionIds(b.optionIds, known),
                files: cleanFiles(b.files, form, known), receivedAt: new Date(Math.min(at, Date.now())).toISOString() };
  /* A cycle-specific recommendation link is filing context, never an answer or a person identity.
     Preserve explicit invalid context as empty so it cannot fall back to an unrelated intake period. */
  const context = plainObject(b.context);
  row.context = form === LETTER_FORM && Object.prototype.hasOwnProperty.call(context, "hiringCycleId")
    ? { hiringCycleId: typeof context.hiringCycleId === "string" && CYCLE_ID_RE.test(context.hiringCycleId) ? context.hiringCycleId : "" } : {};
  if (JSON.stringify(row).length > ANSWER_MAX) return null;
  return row;
}

/* A confidential column (work_study and commitments on the staff form) is shown only on the opened answer, marked.
   Every list, the CSV built from a list, and anything else that is handed answers gets them without it, and without
   the words written after Other on it. */
const confidentialIds = (columns) => new Set((columns || []).filter((c) => c && c.confidential).map((c) => c.id));
export function withoutConfidential(columns, answers, optionIds) {
  const hide = confidentialIds(columns);
  const keep = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !hide.has(answerColumn(k))));
  return { columns: (columns || []).filter((c) => !hide.has(c.id)), answers: keep(answers), optionIds: keep(optionIds) };
}
const fileSummary = (files, complete) => (Array.isArray(files) ? files : []).map((f) => ({
  question: f.question, fileId: f.fileId, name: f.name, bytes: f.bytes, complete: !!(complete && complete.has(f.fileId)),
}));

/* A list row: never a confidential column. */
/* OWNER AND DUE DATE, read beside every answer. Late is worked out on the read, from Chicago's day, and only while the answer
   is still open. Twin: mockWsOwnerFields in repo/assets/js/app.js. */
const FINISHED_STATUSES = ["done", "archived", "subscribed", "not_joined"];
const ownerFields = (r) => {
  const due = r.due || "";
  return { owner: r.owner || "", ownerName: r.owner_name ? shownName(r.owner_name) : "", due,
           late: !!due && due < chiDay() && !FINISHED_STATUSES.includes(r.status) };
};
/* `due` is text because this statement says so; a driver's Date for `due_on` would land a day early west of Greenwich. */
const readAnswers = (refs) => sql`
  SELECT s.*, to_char(s.due_on, 'YYYY-MM-DD') AS due, s.updated_at::text AS stamp, COALESCE(o.name, '') AS owner_name,
         COALESCE(c.label,'') AS cycle_label
    FROM public_form_submissions s LEFT JOIN people o ON o.username = s.owner
    LEFT JOIN hiring_cycles c ON c.id=s.cycle_id WHERE s.ref = ANY(${refs})`;
const shape = (r, complete, test) => {
  const open = withoutConfidential(r.columns, r.answers, r.option_ids);
  return {
    ref: r.ref, form: r.form, formTitle: r.form_title, version: r.form_version, anonymous: !!r.anonymous,
    columns: open.columns, answers: open.answers, optionIds: open.optionIds, files: fileSummary(r.files, complete),
    receivedAt: new Date(r.received_at).toISOString(),
    status: r.status, note: r.note || "", updatedAt: new Date(r.updated_at).toISOString(), cycleId: r.cycle_id || "", cycleLabel: r.cycle_label || "", cycleSource: r.cycle_source || "unassigned", ...ownerFields(r),
    ...(test ? { test: true } : {}),
  };
};
/* The opened answer: everything, each confidential column still carrying its mark for the screen to show. */
const shapeFull = (r, complete, test) => ({
  ref: r.ref, form: r.form, formTitle: r.form_title, version: r.form_version, anonymous: !!r.anonymous,
  columns: r.columns || [], answers: r.answers || {}, optionIds: r.option_ids || {}, files: fileSummary(r.files, complete),
  receivedAt: new Date(r.received_at).toISOString(),
  status: r.status, note: r.note || "", updatedAt: new Date(r.updated_at).toISOString(), cycleId: r.cycle_id || "", cycleLabel: r.cycle_label || "", cycleSource: r.cycle_source || "unassigned", ...ownerFields(r),
  ...(test ? { test: true } : {}),
});

/* TEST ANSWERS (3 December 2026 — Nicholas's ask on all three sites; SPILL's Form Answers option is the
   pattern). An answer belongs to a test account when the address it was sent from is a test account's
   username or one of its other addresses (person_alias) — the same match form sync makes when it files
   an answer to a person (netlify/lib/formsync.mjs, personByEmail). A form with no email question can
   never carry a test answer. Test answers are kept out of Website Forms unless the reader turns on
   "Include test accounts": out of the list and its counts, answered as not here when one is opened —
   or its file is opened — without the option, and refused by every write on an answer (the status save,
   the letter link, the cycle assignment and Approve through applicationForInvite), because an opened
   test answer is read-only. The way back is to unmark the account (adminSetTest), never to act on the
   answer here. The list and count queries below carry the same test as SQL (a NOT EXISTS over the same
   two matches); the tile count in netlify/actions/queuecounts.mjs carries it too, and the Mock twin is
   mockWsIsTest in repo/assets/js/app.js. */
const testEmailOf = (r) => String((r && r.answers && r.answers.email) || "").trim().toLowerCase();
async function testRefs(rows) {
  const emails = [...new Set((rows || []).map(testEmailOf).filter(Boolean))];
  if (!emails.length) return new Set();
  const hits = await sql`
    SELECT username AS hit FROM people WHERE COALESCE(profile->>'test', '') = 'true' AND username = ANY(${emails})
    UNION
    SELECT a.alias AS hit FROM person_alias a JOIN people p ON p.username = a.username
     WHERE COALESCE(p.profile->>'test', '') = 'true' AND a.alias = ANY(${emails})`;
  const marked = new Set(hits.map((h) => h.hit));
  return new Set((rows || []).filter((r) => marked.has(testEmailOf(r))).map((r) => r.ref));
}
const isTestAnswer = async (row) => !!row && (await testRefs([row])).has(row.ref);

/* Which listed files have arrived whole, for a set of answers. */
async function completeFiles(refs) {
  if (!refs.length) return new Set();
  const rows = await sql`SELECT ref, file_id FROM public_form_files WHERE ref = ANY(${refs})`;
  return new Set(rows.map((r) => r.file_id));
}

/* For a letter and an application to be suggested as belonging together: the applicant's name as written in each,
   with accents, case and spacing taken away. Only a suggestion: nothing links until a person confirms it. */
const nameKey = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const appName = (r) => nameKey((r.answers || {}).name);
const letterFor = (r) => nameKey((r.answers || {}).applicant);

/* ---------------- THE TEAM NOTICE (PUBLIC-SITE-WORKSHOP-NOTIFY, ruled 11 November 2026;
 * built in the second Connect pass, 15 November 2026) ----------------
 * Programs ruled that each workshop request emails Programs as it arrives. The website's
 * half is built: the form carries workflow.notify, and its outbox holds one mail.notify row
 * per submission until a verified sender releases it; releasing hands the row to the
 * publicNotify action below. The call names NO recipient — Connect addresses the notice to
 * the team that owns the form's queue, from the route table here. Programs has no mailbox of
 * its own in either codebase, so the workshop queue's address of record is the directorate's
 * shared mailbox, directors@badgersupports.org — the same mailbox the notice is sent from.
 * If a programs@ mailbox is ever made, this one table is where its address goes.
 *
 * The notice is an ordinary registered kind (pub_notify, migration 064): queued approved,
 * drawn here from the stored submission, and carried by the mail sender under the registry's
 * rules — the bulk-send hold at claim counts it with every other family's mail, and the
 * global hold stops it like any kind. One dedupe key, mail.notify:<ref>, one email: a call
 * repeated after a lost reply is answered with the first email's id and queues nothing. */
export const PUB_NOTIFY_KIND = "pub_notify";
const PUB_NOTIFY_ROUTES = {
  "workshop-request": { queue: "programs.workshop-requests", to: VOL_SENDER },
};
/* What one notice says, drawn once here: the Templates screen previews this same drawing
   (pubNotifySample) with fictional facts. The words are server text. The answers are drawn
   without any column the form marks confidential — the same cut every list gets
   (withoutConfidential); the full answer is read in Website Forms. */
function pubNotifyDraw(sub) {
  const title = sub.form_title || "Workshop request";
  const subject = fmt("srv:pub:notify-subject", "New website form answer: {title} ({ref})",
    { title, ref: sub.ref });
  const intro = fmt("srv:pub:notify-body",
    "A new answer arrived through the website form {title}. It is filed in Connect under Website Forms, reference {ref}. The answers, without any the form marks confidential:",
    { title, ref: sub.ref });
  const view = withoutConfidential(sub.columns || [], sub.answers || {}, sub.option_ids || {});
  const lines = [];
  for (const c of view.columns) {
    const v = view.answers[c.id];
    if (v === undefined || v === "") continue;
    lines.push((c.label || c.id) + ": " + (Array.isArray(v) ? v.join(", ") : String(v)));
  }
  /* WF265-64: a link line to the Website Forms queue under the intro. */
  const queueLink = MAIL_SITE + "/#/admin/webforms";
  const queueWords = fmt("srv:pub:notify-link", "Open Website Forms");
  const text = intro + "\n\n" + queueWords + ": " + queueLink + "\n\n" + (lines.length ? lines.join("\n") : "(No answers recorded.)");
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs) — this notice used to go out as unstyled paragraphs under no
     frame at all. The words are the same srv:pub: text and the same answer lines, and the
     plain-text half is unchanged. */
  const P = 'style="margin:0 0 12px 0;font-family:' + MAIL_FONT + ';font-size:15px;line-height:22px;color:' + MAIL_COLOR.ink + ';"';
  const html = mailShell(subject, "<p " + P + ">" + mailEsc(intro) + "</p>" +
    "<p " + P + ">" + '<a href="' + mailEsc(queueLink) + '" style="color:' + MAIL_COLOR.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(queueWords) + "</a></p>" +
    (lines.length ? lines.map((l) => "<p " + P + ">" + mailEsc(l) + "</p>").join("") : "<p " + P + ">(No answers recorded.)</p>"), "", false);
  return { subject, text, html };
}
export function pubNotifySample() {
  return pubNotifyDraw({ ref: "sample-ref", form_title: "Workshop request",
    columns: [{ id: "name", label: "Your name" }, { id: "org", label: "Group" }, { id: "topic", label: "Workshop topic" }],
    answers: { name: "Fictional Person", org: "Fictional Group", topic: "Fictional topic" }, option_ids: {} });
}
/* The notices that may go: approved pub_notify rows, due and unheld — polClaimable's shape. */
export async function pubClaimable(max) {
  const rows = await sql`SELECT id FROM mail_outbox WHERE kind = ${PUB_NOTIFY_KIND} AND state = 'approved'
                         AND held_at IS NULL AND send_after <= NOW() ORDER BY send_after, id
                         LIMIT ${Math.max(0, Math.trunc(Number(max) || 0))}`;
  return rows.map((r) => r.id);
}

/* Q-1052 (13 December 2026) — the handoff's sign-in evidence leaves the answer path where
   the platform allows it. logSignin never throws (a failed write cannot block a sign-in;
   auth.mjs), so the only question is WHEN the write runs: where the function context
   offers waitUntil (Netlify), the write is registered there and finishes after the answer
   is sent; where it does not (the local rig, the suites), the caller awaits it exactly as
   before. What is given up, stated: the record no longer provably exists before the
   answer — a deferred write that fails leaves no handoff row, the same best-effort terms
   the write already had. Handoff entries only: Connect's own sign-in logging is untouched. */
function handoffRecord(context, write) {
  if (context && typeof context.waitUntil === "function") {
    context.waitUntil(write());
    return Promise.resolve();
  }
  return write();
}

export const publicSiteRoutes = {
  /* ---------------- sign-in, step 2: a director signed in here asks for a one-time code ---------------- */
  publicSsoAuthorize: {
    tier: "user",
    async run({ body, session, context }) {
      const clients = publicSsoClients();
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!publicSsoSecret() || !Object.keys(publicKeys()).length || client !== CLIENT || !clients[client]) return no(MSG.notSetUp());
      if (!clients[client].includes(redirect)) return no(MSG.badRequest());
      const state = String(body.state || "");
      const challenge = String(body.challenge || "");
      const nonce = String(body.nonce || "");
      if (!/^[A-Za-z0-9_-]{16,200}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
          (nonce && !/^[A-Za-z0-9_-]{8,128}$/.test(nonce))) return no(MSG.badRequest());

      /* Q-1052 fix 1 — the person and the website-permissions setting do not depend on
         each other; they used to be read one after the other. Same reads, same decisions,
         in the same order below. */
      const [rows, setting] = await Promise.all([
        sql`SELECT username, subject, tier, active, must_change, profile FROM people WHERE username = ${session.u}`,
        readPublicSitePermissions(),
      ]);
      const p = rows[0];
      if (!p) return no(MSG.refused());
      const flow = newSigninFlow();
      const record = (succeeded, note) => handoffRecord(context, () => logSignin(p.username, succeeded, note, "", null,
        { kind: "handoff", destination: "public", method: session.m, sessionUse: "existing", stage: "prepared", flow }));
      const refused = async (note, error, extra) => { await record(false, note); return no(error, extra); };
      if (!p.active) return refused("sso:inactive", MSG.refused());
      /* GOOGLE-SIGNIN — the door asks for passwords after a press of its logo (`provider: "password"`); a session Connect
         opened through Google is not reused for that request. A Google session skips the password-only gate. */
      /* CF-4, 21 November 2026 — a passkey session is carried as "passkey": it typed no
         Connect password, so it stands with Google's in the provider rule and the gate. */
      const method = session.m === "google" ? "google" : session.m === "passkey" ? "passkey" : "password";
      if (method !== "password" && String(body.provider || "") === "password") return refused("sso:password-required", MSG.passwordWanted(), { auth: true, password: true });
      if (p.must_change && method === "password") return refused("sso:own-password-required", MSG.mustChange(), { mustChange: true });
      if (!scopesFrom(p, setting).length) return refused("sso:not-staff", MSG.notStaff(), { notStaff: true });

      const code = newCode();
      /* HOUSEKEEPING, NOT AN EDIT: the edit log must not become a record of who opened the public site's staff area. */
      /* Q-1052 fix 2 — the expired-code trim no longer rides this call. Nothing in this
         codebase runs on a schedule; sweeps ride a successful Connect sign-in instead, and
         the trim now rides that same daily sweep in logSignin (auth.mjs), on the same
         condition (expired more than a day). A code row that lingers is read by nothing:
         the exchange spends only an unused row and refuses it on its own expiry. */
      await asMaintenance(async () => {
        await sql`
          INSERT INTO public_sso_codes (code_hash, username, subject, client, redirect, challenge, nonce, expires_at, method, activity_flow, activity_method)
          VALUES (${codeHash(code)}, ${p.username}, ${p.subject}, ${client}, ${redirect}, ${challenge}, ${nonce},
                  NOW() + (${CODE_SECONDS} * INTERVAL '1 second'), ${method}, ${flow}, ${["password", "google", "passkey"].includes(session.m) ? session.m : ""})`;
      });
      await record(true, "sso:prepared");
      /* H-C3, 30 November 2026 — the code goes back by form_post, never in an address: the
         door page builds a hidden form and POSTs code + state to the registered callback, so
         the code stays out of URLs, history and logs. The public site's callback accepts the
         POST return and still accepts the GET return, and its state cookie carries the
         SameSite treatment the cross-site POST needs, so this door and the website may
         publish in either order. The same shape as SPILL's door (spill.mjs), which made the
         switch on 28 November 2026. */
      return ok({ formPost: { action: redirect, fields: { code, state } } });
    },
  },

  /* ---------------- sign-in, step 3: the public site's server trades the code for a signed assertion ---------------- */
  publicSsoToken: {
    tier: "public",
    async run({ body, req, rawBody, context }) {
      if (!(await verifyPublicCall(req, rawBody)) || !publicSsoSecret()) return UNKNOWN();
      const code = String(body.code || "");
      const verifier = String(body.verifier || "");
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!code || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return no(MSG.refused());
      /* Spent in the same statement that reads it: two racing exchanges cannot both win. */
      const spent = await asMaintenance(() => sql`
        UPDATE public_sso_codes SET used_at = NOW() WHERE code_hash = ${codeHash(code)} AND used_at IS NULL RETURNING *`);
      const c = spent[0];
      if (!c) {
        /* H-C2 — reuse is denied and alerted, as the SPILL door's: the kept code row is the
           tombstone, the assertion from the first use is short-lived and stateless (there
           is no session or assertion id here to invalidate), and no code value is recorded. */
        const seen = await sql`SELECT username, used_at FROM public_sso_codes WHERE code_hash = ${codeHash(code)}`;
        if (seen.length && seen[0].used_at) {
          await alertProblem("publicSsoToken", seen[0].username,
            "A public-website sign-in code was presented a second time and refused. Any assertion from its first use is short-lived and expires on its own; no new assertion was minted.");
        }
        return no(MSG.refused());
      }
      const record = (succeeded, note) => handoffRecord(context, () => logSignin(c.username, succeeded, note, "", null,
        { kind: "handoff", destination: "public", method: c.activity_method, sessionUse: "existing", stage: "exchanged", flow: c.activity_flow }));
      const refused = async (note) => { await record(false, note); return no(MSG.refused()); };
      if (c.client !== client || c.redirect !== redirect ||
          !safeEqual(sha256B64u(verifier), c.challenge)) return refused("sso:request-mismatch");
      if (new Date(c.expires_at) <= new Date()) return refused("sso:expired");
      /* GOOGLE-SIGNIN — a code minted from a Google session skips the password-only gate, and is worth nothing once
         Connect's Google route is switched off. CF-4 — a passkey code stands with Google's here too. */
      const method = c.method === "google" ? "google" : c.method === "passkey" ? "passkey" : "password";
      if (method === "google" && !(await googleAvailable())) return refused("sso:google-disabled");
      /* Q-1052 fix 1 — the person and the website-permissions setting, read side by side
         (they used to be read one after the other); the decisions below are unchanged. */
      const [rows, setting] = await Promise.all([
        sql`SELECT username, subject, name, tier, active, must_change, profile FROM people WHERE username = ${c.username}`,
        readPublicSitePermissions(),
      ]);
      const p = rows[0];
      if (!p || p.subject !== c.subject || !p.active || (p.must_change && method === "password")) return refused("sso:account-unavailable");
      const scopes = scopesFrom(p, setting);
      if (!scopes.length) return refused("sso:not-staff");
      await record(true, "sso:exchanged");
      return signedNote(req, { nonce: c.nonce || "", sub: p.subject, name: firstNameOf(p, setting), active: true, scopes, method });
    },
  },

  /* ---------------- staying signed in: the public site's server asks again about somebody signed in there ----------------
   * SIGNIN-PARITY item 4, 25 October 2026 (his answer of 24 October, "Build Connect's part too"). The public site keeps
   * a session for up to eight hours (its docs/ARCHITECTURE.md, "Staying signed in"). With its CONNECT_SESSION_STATUS on,
   * it asks this ten minutes after the last answer, for one subject, with a fresh nonce, and checks the note exactly as
   * it checks the sign-in one, except that `active` may be false. The answer is the person's row and the setting NOW:
   *   - active, with their scopes, when they could sign in again this minute;
   *   - `active: false`, no scopes and no name otherwise: switched off, waiting to choose a password, given nothing on
   *     the website any more (a tier change, a grant or a tick taken away), or no such subject. An unknown subject gets
   *     the same answer as a switched-off one, so the answer cannot be used to learn whether an account exists.
   * The public site only ever NARROWS a session with it (its `narrower`), so a wider answer opens nothing until somebody
   * signs in again; and when no good answer comes for thirty minutes it fails closed. That half is the public site's
   * and is read here, never edited. Housekeeping, not an edit: nothing is written, nothing records who was asked about. */
  publicSsoStatus: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody)) || !publicSsoSecret()) return UNKNOWN();
      const client = String(body.client || "");
      const sub = typeof body.sub === "string" ? body.sub : "";
      const nonce = typeof body.nonce === "string" ? body.nonce : "";
      if (client !== CLIENT || !sub || sub.length > 200 || !/^[A-Za-z0-9_-]{8,128}$/.test(nonce)) return no(MSG.refused());
      /* GOOGLE-SIGNIN — the website says which route its session came by (`method`, from the sign-in note it was given).
         A Google one is not held to the password-only gate, and is switched off with Connect's Google route; a session
         that says nothing is a password one, as every session before this change was. */
      const method = body.method === "google" ? "google" : body.method === "passkey" ? "passkey" : "password";
      const rows = await sql`SELECT subject, name, tier, active, must_change, profile FROM people WHERE subject = ${sub}`;
      const p = rows[0];
      const setting = await readPublicSitePermissions();
      const routeOpen = method !== "google" || (await googleAvailable());
      const scopes = p && p.active && routeOpen && (method !== "password" || !p.must_change) ? scopesFrom(p, setting) : [];
      if (!scopes.length) return signedNote(req, { nonce, sub, name: "", active: false, scopes: [], method });
      return signedNote(req, { nonce, sub, name: firstNameOf(p, setting), active: true, scopes, method });
    },
  },

  /* ---------------- a form answer, handed over once ---------------- */
  publicFormIngest: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const s = cleanSubmission(body);
      if (!s) return no(MSG.badAnswer());
      /* Agreements name the legal wording the person saw (legaldocs.mjs). Absent, the delivery is handled as it always
         was. Any not current refuses the whole delivery and records nothing, unless this ref is already stored with
         exactly these agreements: a retry after a lost reply is answered as the first delivery was. They are kept in the
         row's `context.agreements` as sent; a resource report and a Wall note are checked the same way but keep nothing
         beside their words. */
      const agreed = await agreementsOf(body.agreements);
      if (agreed.bad) return no(MSG.badAnswer());
      if (agreed.stale) {
        const had = (await sql`SELECT context FROM public_form_submissions WHERE ref = ${s.ref}`)[0];
        if (!had || !sameAgreements((had.context || {}).agreements, body.agreements)) return legalOutOfDate(agreed.current);
      }
      if (agreed.list) s.context = { ...s.context, agreements: agreed.list };
      /* The three resource reports go to Admin › Resource Suggestions, not Website Forms. */
      if (WEBSITE_REPORT_FORMS.includes(s.form)) {
        const report = websiteReportRow(s.form, s.answers, plainObject(body.optionIds));
        if (!report) return no(MSG.badAnswer());
        return ok({ ref: s.ref, stored: await fileWebsiteReport(s.ref, report), files: [] });
      }
      /* A Wall of Support note waits for a director, in its own store, with nothing beside its words. */
      if (s.form === WALL_FORM) {
        const note = wallNoteText(s.answers);
        if (!note) return no(MSG.badAnswer());
        return ok({ ref: s.ref, stored: await fileWallNote(s.ref, note), files: [] });
      }
      /* A new answer on a hiring form takes that form's default owner, checked again now
         (defaultOwnerFor); every other form files with no owner, as before. */
      const fileOwner = await defaultOwnerFor(s.form);
      /* A delivery retried after a lost reply finds its row and is told so: stored once, answered the same way. */
      const put = await sql`
        INSERT INTO public_form_submissions (ref, form, form_title, form_version, anonymous, columns, answers, option_ids, files, received_at, context, owner)
        VALUES (${s.ref}, ${s.form}, ${s.formTitle}, ${s.version}, ${s.anonymous}, ${JSON.stringify(s.columns)}::jsonb,
                ${JSON.stringify(s.answers)}::jsonb, ${JSON.stringify(s.optionIds)}::jsonb, ${JSON.stringify(s.files)}::jsonb,
                ${s.receivedAt}, ${JSON.stringify(s.context)}::jsonb, ${fileOwner})
        ON CONFLICT (ref) DO NOTHING RETURNING ref`;
      /* The site sends each listed file next, in pieces: it is told which ones were kept, so it never sends one that
         was dropped. A retried delivery is told what the first one kept. */
      const kept = put.length ? s.files : ((await sql`SELECT files FROM public_form_submissions WHERE ref = ${s.ref}`)[0] || {}).files || [];
      await ensureHiringReceipt(s.ref);
      return ok({ ref: s.ref, stored: put.length ? "new" : "already", files: kept.map((f) => f.fileId) });
    },
  },

  publicReceipt: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const ref = String(body.ref || ""), form = String(body.form || "");
      if (!REF_RE.test(ref) || !APPROVE_FORMS.includes(form)) return no(MSG.badAnswer());
      const row = (await sql`SELECT form,answers FROM public_form_submissions WHERE ref=${ref}`)[0];
      if (!row || row.form !== form) return no(MSG.missing());
      const address = String((row.answers || {}).email || "").trim().toLowerCase();
      if (typeof body.to !== "string" || body.to.trim().toLowerCase() !== address) return no(MSG.badAnswer());
      await ensureHiringReceipt(ref);
      /* The website's own template name is kept beside the receipt's words version, once: a later call never
         replaces it. Nothing is kept while no receipt is queued. */
      const template = typeof body.template === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(body.template) ? body.template : "";
      if (template) await sql`UPDATE mail_outbox SET meta = meta || jsonb_build_object('websiteTemplate', ${template}::text)
        WHERE dedupe_key = ${`hir:${ref}:receipt`} AND meta->>'websiteTemplate' IS NULL`;
      return ok({ ref, stored: "handled" });
    },
  },

  /* ---------------- ...and each PDF it said it carries, one piece per call (APPLICATION-FILES-HANDOVER part 4) ----------------
   * { ref, fileId, piece, pieces, data }: `piece` counts from 0, `data` is base64 of at most 512 KiB. Every answer says
   * `complete: true` or lists the pieces still `wanted`. A piece already here is answered the same way again and stores
   * nothing new, so a call can be repeated after a lost reply. When the last piece is in, the pieces are joined and the
   * length, the SHA-256 and the first five bytes (%PDF-) are checked; if any fails, every piece of that file is thrown
   * away and the answer says `restart: true`. Nothing a person does is recorded here: it is a delivery. */

/* ---------- publicNotify · tier `public` ----------
   * { dedupeKey, ref, form, template, sender }: the website's delivery pass hands over one
   * held mail.notify row (see the block above). The call is accepted only in the exact shape
   * the pass sends: the form is a routed one, the template is that form's notify template,
   * the sender is the verified sender of record (directors@badgersupports.org, the mailbox
   * the pass releases under), and the dedupe key is the row's own, mail.notify:<ref>. The
   * notice is drawn from the stored submission — the call carries no answers. Answers
   * { ok, messageId, sent }: "new" when this call queued the email, "already" when the key
   * had one — a repeat never queues a second. */
  publicNotify: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const ref = String(body.ref || ""), form = String(body.form || "");
      const route = PUB_NOTIFY_ROUTES[form];
      const key = String(body.dedupeKey || "");
      if (!route || !REF_RE.test(ref) || key !== "mail.notify:" + ref) return no(MSG.badAnswer());
      if (String(body.template || "") !== "public." + form + ".notify") return no(MSG.badAnswer());
      if (String(body.sender || "") !== VOL_SENDER) return no(MSG.badAnswer());
      const sub = (await sql`SELECT ref, form, form_title, columns, answers, option_ids
                                FROM public_form_submissions WHERE ref = ${ref}`)[0];
      if (!sub || sub.form !== form) return no(MSG.missing());
      const prior = (await sql`SELECT id FROM mail_outbox WHERE dedupe_key = ${key}`)[0];
      if (prior) return ok({ messageId: prior.id, sent: "already" });
      const mail = pubNotifyDraw(sub);
      const id = "m-" + shortId(12);
      const ins = await sql`
        INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                 meta, dedupe_key, reply_to, from_name, subject, html, body)
        VALUES (${id}, ${PUB_NOTIFY_KIND}, ${VOL_SENDER}, ${route.to}, 'approved', ${VOL_SENDER}, ${VOL_SENDER},
                NOW(), NOW(),
                ${JSON.stringify({ form, ref, queue: route.queue, websiteTemplate: String(body.template) })}::jsonb, ${key},
                ${VOL_SENDER}, ${VOL_FROM_NAME}, ${mail.subject}, ${mail.html}, ${mail.text})
        ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
      if (!ins.length) {
        const raced = (await sql`SELECT id FROM mail_outbox WHERE dedupe_key = ${key}`)[0];
        if (raced) return ok({ messageId: raced.id, sent: "already" });
        return no(MSG.badAnswer());
      }
      await wakeMailSender();
      return ok({ messageId: id, sent: "new" });
    },
  },

  /* ---------- publicDeliveryDetail · tier `public` ----------
   * { form, refs }: the website asks what Connect holds for answers it sent, so its staff page can
   * show a delivery failure's details in a pop-up where the failure is seen (Nicholas, 3 December
   * 2026: "working in Connect doesn't make sense, have Public talk to Connect"). Per reference,
   * only delivery facts cross: whether Connect holds the answer, its state here and when it last
   * changed, how many of its files arrived whole and how many are still on their way, and
   * the state of the mail Connect queued for it (the pub_notify notice and the hiring receipt),
   * with the failure reason the mailer recorded, word for word. Answer content never crosses —
   * the website holds no right to read an answer back, and this read changes nothing: no ingest,
   * no outbox touch, no log. A reference Connect never stored answers held: false in the same
   * shape as any other: ingest refuses some answers (stale agreements) without recording them,
   * and a missing row is the honest answer for those. At most fifty references a call. */
  publicDeliveryDetail: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const form = String(body.form || "");
      if (!PUBLIC_SITE_CAPS.some((c) => c.id === "forms.read:" + form) || !Array.isArray(body.refs)) return no(MSG.badAnswer());
      const refs = [...new Set(body.refs.filter((r) => typeof r === "string" && REF_RE.test(r)))].slice(0, 50);
      const answers = [];
      for (const ref of refs) {
        const sub = (await sql`SELECT status, received_at, updated_at, files FROM public_form_submissions
                                WHERE ref = ${ref} AND form = ${form}`)[0];
        if (!sub) { answers.push({ ref, held: false }); continue; }
        const listed = Array.isArray(sub.files) ? sub.files.length : 0;
        const arrived = (await sql`SELECT count(*)::int AS n FROM public_form_files WHERE ref = ${ref}`)[0].n;
        const arriving = (await sql`SELECT count(*)::int AS n FROM (SELECT DISTINCT file_id FROM public_form_file_pieces pp
                                      WHERE pp.ref = ${ref} AND NOT EXISTS (SELECT 1 FROM public_form_files f
                                        WHERE f.ref = pp.ref AND f.file_id = pp.file_id)) still`)[0].n;
        const mail = await sql`SELECT kind, state, tries, error, sent_at, held_at FROM mail_outbox
                                 WHERE dedupe_key IN (${"mail.notify:" + ref}, ${"hir:" + ref + ":receipt"})
                                 ORDER BY kind`;
        answers.push({
          ref, held: true, status: sub.status,
          receivedAt: new Date(sub.received_at).toISOString(), updatedAt: new Date(sub.updated_at).toISOString(),
          files: { listed, arrived, arriving },
          mail: mail.map((m) => ({
            kind: m.kind === PUB_NOTIFY_KIND ? "notice" : "receipt",
            state: m.state, tries: m.tries,
            ...(m.error ? { error: m.error } : {}),
            ...(m.sent_at ? { sentAt: new Date(m.sent_at).toISOString() } : {}),
            ...(m.held_at ? { heldAt: new Date(m.held_at).toISOString() } : {}),
          })),
        });
      }
      return ok({ form, answers });
    },
  },

  publicFormFilePiece: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifyPublicCall(req, rawBody))) return UNKNOWN();
      const ref = String(body.ref || "");
      const fileId = String(body.fileId || "");
      const piece = body.piece, pieces = body.pieces;
      const data = typeof body.data === "string" ? body.data : "";
      if (!REF_RE.test(ref) || !FILE_ID_RE.test(fileId) || !Number.isInteger(pieces) || pieces < 1 || pieces > PIECES_MAX ||
          !Number.isInteger(piece) || piece < 0 || piece >= pieces || !data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) ||
          data.length % 4 !== 0) return no(MSG.badPiece());
      const bytes = Buffer.from(data, "base64");
      if (!bytes.length || bytes.length > PIECE_MAX) return no(MSG.badPiece());
      const row = (await sql`SELECT files FROM public_form_submissions WHERE ref = ${ref}`)[0];
      const entry = row && (Array.isArray(row.files) ? row.files : []).find((f) => f && f.fileId === fileId);
      if (!entry) return no(MSG.fileWanted());
      if ((await sql`SELECT 1 FROM public_form_files WHERE ref = ${ref} AND file_id = ${fileId}`).length) {
        await ensureHiringReceipt(ref);
        return ok({ ref, fileId, complete: true });
      }
      /* A count that could never add up to the file's length is refused before anything is stored. */
      if (pieces > entry.bytes || pieces * PIECE_MAX < entry.bytes) return no(MSG.badPiece());

      const throwAway = async () => { await sql`DELETE FROM public_form_file_pieces WHERE ref = ${ref} AND file_id = ${fileId}`; };
      /* Pieces already here for another count belong to an attempt the site gave up on: start again. */
      const other = await sql`SELECT 1 FROM public_form_file_pieces WHERE ref = ${ref} AND file_id = ${fileId} AND pieces <> ${pieces} LIMIT 1`;
      if (other.length) { await throwAway(); return no(MSG.fileBroken(), { ref, fileId, restart: true }); }
      await sql`
        INSERT INTO public_form_file_pieces (ref, file_id, piece, pieces, data)
        VALUES (${ref}, ${fileId}, ${piece}, ${pieces}, ${data})
        ON CONFLICT (ref, file_id, piece) DO NOTHING`;
      const have = await sql`SELECT piece, data FROM public_form_file_pieces WHERE ref = ${ref} AND file_id = ${fileId} ORDER BY piece`;
      const total = have.reduce((n, r) => n + Buffer.from(r.data, "base64").length, 0);
      if (total > entry.bytes) { await throwAway(); return no(MSG.fileBroken(), { ref, fileId, restart: true }); }
      const got = new Set(have.map((r) => r.piece));
      const wanted = [];
      for (let i = 0; i < pieces; i++) if (!got.has(i)) wanted.push(i);
      if (wanted.length) return ok({ ref, fileId, complete: false, wanted });

      const whole = Buffer.concat(have.map((r) => Buffer.from(r.data, "base64")));
      const sound = whole.length === entry.bytes &&
        crypto.createHash("sha256").update(whole).digest("hex") === entry.sha256 &&
        whole.subarray(0, 5).toString("latin1") === "%PDF-";
      if (!sound) { await throwAway(); return no(MSG.fileBroken(), { ref, fileId, restart: true }); }
      await sql`
        INSERT INTO public_form_files (ref, file_id, data) VALUES (${ref}, ${fileId}, ${whole.toString("base64")})
        ON CONFLICT (ref, file_id) DO NOTHING`;
      await throwAway();
      await ensureHiringReceipt(ref);
      return ok({ ref, fileId, complete: true });
    },
  },

  /* ---------------- Website Forms: what arrived ---------------- */
  adminPublicSubmissions: {
    tier: "admin",
    async run({ body, session }) {
      const form = String(body.form || "");
      const status = String(body.status || "");
      /* Only the forms this tier may read, by the same setting the website obeys. */
      const only = await readableForms(session);
      if (only && !only.length) return ok({ forms: [], submissions: [], max: LIST_MAX, noAccess: true, allowedForms: [] });
      const cycle = typeof body.cycleId === "string" ? body.cycleId : "";
      if (cycle && (!HIRING_FORMS.includes(form) || !mayRead(only, form) || (cycle !== "unassigned" && !CYCLE_ID_RE.test(cycle)))) return no(MSG.missing());
      /* Test accounts' answers stay out of the list and its counts unless the reader turned them on
         (see TEST ANSWERS above; this NOT EXISTS is that test in SQL). */
      const includeTest = body.includeTest === true;
      const every = !only;
      const allowed = only || [""];
      const counts = await sql`
        SELECT form, MAX(form_title) AS title, COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE status = 'new')::int AS fresh, MAX(received_at) AS latest
          FROM public_form_submissions WHERE (${every}::boolean OR form = ANY(${allowed}))
           AND (${cycle}::text = '' OR (${cycle}::text = 'unassigned' AND cycle_id IS NULL) OR cycle_id=${cycle})
           AND (${includeTest}::boolean OR NOT EXISTS (SELECT 1 FROM people tp WHERE COALESCE(tp.profile->>'test', '') = 'true'
                  AND (tp.username = lower(btrim(public_form_submissions.answers->>'email'))
                       OR EXISTS (SELECT 1 FROM person_alias ta WHERE ta.username = tp.username AND ta.alias = lower(btrim(public_form_submissions.answers->>'email'))))))
         GROUP BY form ORDER BY MAX(received_at) DESC,form`;
      /* Assigned to Me is one more condition on the same read, so an owner who has lost a form's read gets nothing from it. */
      const mine = body.mine === true;
      const oldest = body.oldest === true;
      const rows = body.summary === true ? [] : await sql`
        SELECT s.*, to_char(s.due_on, 'YYYY-MM-DD') AS due, COALESCE(o.name, '') AS owner_name, COALESCE(c.label,'') AS cycle_label
          FROM public_form_submissions s LEFT JOIN people o ON o.username = s.owner
          LEFT JOIN hiring_cycles c ON c.id=s.cycle_id
         WHERE (${every}::boolean OR s.form = ANY(${allowed}))
           AND (${form}::text = '' OR s.form = ${form})
           AND (${status}::text = '' OR s.status = ${status})
           AND (${status}::text = 'archived' OR s.status <> 'archived')
           AND (NOT ${mine}::boolean OR s.owner = ${String((session && session.u) || "")})
           AND (${cycle}::text = '' OR (${cycle}::text = 'unassigned' AND s.cycle_id IS NULL) OR s.cycle_id=${cycle})
           AND (${includeTest}::boolean OR NOT EXISTS (SELECT 1 FROM people tp WHERE COALESCE(tp.profile->>'test', '') = 'true'
                  AND (tp.username = lower(btrim(s.answers->>'email'))
                       OR EXISTS (SELECT 1 FROM person_alias ta WHERE ta.username = tp.username AND ta.alias = lower(btrim(s.answers->>'email'))))))
         ORDER BY CASE WHEN ${oldest} THEN s.received_at END ASC,
                  CASE WHEN NOT ${oldest} THEN s.received_at END DESC,s.ref LIMIT ${LIST_MAX}`;
      const complete = await completeFiles(rows.filter((r) => Array.isArray(r.files) && r.files.length).map((r) => r.ref));
      const tests = includeTest ? await testRefs(rows) : new Set();
      return ok({
        forms: counts.map((r) => ({ form: r.form, title: r.title || r.form, total: r.total, fresh: r.fresh,
                                    latest: r.latest ? new Date(r.latest).toISOString() : null,
                                    statuses: statusesFor(r.form), canApprove: APPROVE_FORMS.includes(r.form) })),
        submissions: rows.map((r) => shape(r, complete, tests.has(r.ref))), max: LIST_MAX, allowedForms: only,
      });
    },
  },

  /* ---------------- one answer, opened in full ----------------
   * Only here does a confidential column appear, marked. Opening one is a read: it is not logged and sets no status
   * (iron rule 5: write when somebody acts, never when something is shown). An application also lists the letters a
   * person put with it and, for a reader of letters, the letters whose `applicant` matches its name; a letter lists
   * the applications it was put with and the ones that match. And the invitations Approve made from it. */
  adminPublicSubmission: {
    tier: "admin",
    async run({ body, session }) {
      const ref = String(body.ref || "");
      if (!REF_RE.test(ref)) return no(MSG.missing());
      const only = await readableForms(session);
      const r = (await readAnswers([ref]))[0];
      if (!r || !mayRead(only, r.form)) return no(MSG.missing());
      /* A test answer opens only for a reader who turned test answers on; without the option it is
         answered as if it were not here, the same answer an unreadable answer gets. With the option
         it is marked test, and the screen shows it read-only. */
      const includeTest = body.includeTest === true;
      const test = await isTestAnswer(r);
      if (test && !includeTest) return no(MSG.missing());
      const complete = await completeFiles([ref]);
      const out = { submission: shapeFull(r, complete, test), statuses: statusesFor(r.form), canApprove: APPROVE_FORMS.includes(r.form), owners: await ownersOf(r.form) };

      out.canManageCycles = isSuperTier(session?.t);
      const brief = (x, linked, test) => ({ ref: x.ref, form: x.form, formTitle: x.form_title, name: String((x.answers || {}).name || ""),
                                      applicant: String((x.answers || {}).applicant || ""), receivedAt: new Date(x.received_at).toISOString(), cycleId: x.cycle_id || "", linked, ...(test ? { test: true } : {}) });
      if (APPROVE_FORMS.includes(r.form)) {
        out.invites = (await sql`
          SELECT id, username, tier, state, expires_at, created_at, completed_at FROM account_invites
           WHERE source_ref = ${ref} ORDER BY created_at DESC LIMIT 20`)
          .map((i) => ({ id: i.id, username: i.username, tier: i.tier,
                         state: i.state === "sent" && new Date(i.expires_at).getTime() <= Date.now() ? "expired" : i.state,
                         createdAt: new Date(i.created_at).toISOString(), completedAt: i.completed_at ? new Date(i.completed_at).toISOString() : null }));
        if (mayRead(only, LETTER_FORM)) {
          const linked = await sql`
            SELECT s.* FROM public_form_letter_links l JOIN public_form_submissions s ON s.ref = l.letter_ref
             WHERE l.application_ref = ${ref} ORDER BY s.received_at,s.ref`;
          const key = appName(r);
          const near = key && r.cycle_id ? (await sql`SELECT * FROM public_form_submissions WHERE form = ${LETTER_FORM} AND cycle_id=${r.cycle_id} ORDER BY received_at DESC,ref LIMIT ${LIST_MAX}`)
            .filter((x) => letterFor(x) === key && !linked.some((y) => y.ref === x.ref)) : [];
          const tests = await testRefs([...linked, ...near]);
          const hidden = includeTest ? new Set() : tests;
          out.letters = linked.filter((x) => !hidden.has(x.ref)).map((x) => brief(x, true, tests.has(x.ref)));
          out.suggested = near.filter((x) => !hidden.has(x.ref)).map((x) => brief(x, false, tests.has(x.ref)));
        }
      } else if (r.form === LETTER_FORM) {
        const apps = only ? APPROVE_FORMS.filter((f) => only.includes(f)) : APPROVE_FORMS.slice();
        const linked = apps.length ? await sql`
          SELECT s.* FROM public_form_letter_links l JOIN public_form_submissions s ON s.ref = l.application_ref
           WHERE l.letter_ref = ${ref} AND s.form = ANY(${apps}) ORDER BY s.received_at,s.ref` : [];
        const key = letterFor(r);
        const near = key && apps.length && r.cycle_id ? (await sql`SELECT * FROM public_form_submissions WHERE form = ANY(${apps}) AND cycle_id=${r.cycle_id} ORDER BY received_at DESC,ref LIMIT ${LIST_MAX}`)
          .filter((x) => appName(x) === key && !linked.some((y) => y.ref === x.ref)) : [];
        const tests = await testRefs([...linked, ...near]);
        const hidden = includeTest ? new Set() : tests;
        out.applications = linked.filter((x) => !hidden.has(x.ref)).map((x) => brief(x, true, tests.has(x.ref)));
        out.suggested = near.filter((x) => !hidden.has(x.ref)).map((x) => brief(x, false, tests.has(x.ref)));
      }
      return ok(out);
    },
  },

  /* ---------------- one PDF, opened ----------------
   * The bytes go to the person who asked, and the opening is written to Change History the way an export is: who,
   * which answer and which question. Never the file's name, never its contents. */
  adminPublicFile: {
    tier: "admin",
    async run({ body, session }) {
      const ref = String(body.ref || "");
      const fileId = String(body.fileId || "");
      if (!REF_RE.test(ref) || !FILE_ID_RE.test(fileId)) return no(MSG.missing());
      const only = await readableForms(session);
      const r = (await sql`SELECT ref, form, form_title, files, answers FROM public_form_submissions WHERE ref = ${ref}`)[0];
      if (!r || !mayRead(only, r.form)) return no(MSG.missing());
      /* A test answer's file opens only for a reader who turned test answers on. */
      if (body.includeTest !== true && await isTestAnswer(r)) return no(MSG.missing());
      const entry = (Array.isArray(r.files) ? r.files : []).find((f) => f && f.fileId === fileId);
      if (!entry) return no(MSG.missing());
      const got = (await sql`SELECT data FROM public_form_files WHERE ref = ${ref} AND file_id = ${fileId}`)[0];
      if (!got) return no(MSG.fileMissing());
      return ok({ ref, fileId, name: entry.name, type: "application/pdf", bytes: entry.bytes, data: got.data,
        _log: { export: true, target: `public_form:${ref}`,
                summary: fmt("srv:publicsite:log-file", "Opened a file on website form answer {ref} ({form}): {question}",
                             { ref, form: r.form_title || r.form, question: entry.question }),
                next: { question: entry.question } } });
    },
  },

  /* ---------------- a letter put with an application, by a person, or taken away again ----------------
   * Nothing links itself (RECOMMENDATION-LETTERS part 3): a matching name is only ever a suggestion. Both answers must
   * be ones this person may read, and an answer they may not read is answered as if it were not here. */
  adminLinkPublicLetter: {
    tier: "admin",
    async run({ body, session }) {
      const letter = String(body.letter || "");
      const application = String(body.application || "");
      if (!REF_RE.test(letter) || !REF_RE.test(application) || typeof body.linked !== "boolean") return no(MSG.letterBad());
      const only = await readableForms(session);
      const rows = await sql`SELECT ref, form, form_title, cycle_id, answers FROM public_form_submissions WHERE ref = ANY(${[letter, application]})`;
      const l = rows.find((x) => x.ref === letter), a = rows.find((x) => x.ref === application);
      if (!l || !a || !mayRead(only, l.form) || !mayRead(only, a.form)) return no(MSG.missing());
      /* A letter is never put with — or taken off — a test account's answer. */
      if ((await testRefs(rows)).size) return no(MSG.missing());
      if (l.form !== LETTER_FORM || !APPROVE_FORMS.includes(a.form)) return no(MSG.letterBad());
      if (body.linked && (!l.cycle_id || l.cycle_id !== a.cycle_id)) return no(MSG.letterCycle());
      const was = (await sql`SELECT 1 FROM public_form_letter_links WHERE letter_ref = ${letter} AND application_ref = ${application}`).length > 0;
      if (body.linked) {
        try {
          await sql`
            INSERT INTO public_form_letter_links (letter_ref, application_ref, linked_by) VALUES (${letter}, ${application}, ${session.u})
            ON CONFLICT (letter_ref, application_ref) DO NOTHING`;
        } catch (e) { if (e.code === "P0001" && String(e.message).includes("hiring.cycle-mismatch")) return no(MSG.letterCycle()); throw e; }
      } else {
        await sql`DELETE FROM public_form_letter_links WHERE letter_ref = ${letter} AND application_ref = ${application}`;
      }
      return ok({ letter, application, linked: body.linked,
        _log: { summary: body.linked
                  ? fmt("srv:publicsite:log-letter-on", "Letter {letter} put with application {application}", { letter, application })
                  : fmt("srv:publicsite:log-letter-off", "Letter {letter} taken off application {application}", { letter, application }),
                target: `public_form:${application}`,
                prev: { letter, linked: was }, next: { letter, linked: body.linked } } });
    },
  },

  adminSetPublicSubmission: {
    tier: "admin",
    async run({ body, session }) {
      const ref = String(body.ref || "");
      const status = String(body.status || "");
      const note = String(body.note == null ? "" : body.note).slice(0, 1000);
      if (!REF_RE.test(ref) || !LIST_STATUSES.concat(STATUSES).includes(status)) return no(MSG.badAnswer());
      const cur = (await readAnswers([ref]))[0];
      const only = await readableForms(session);
      /* For the two application forms the note is no longer written here (23 November 2026):
         their notes live in the hiring note list, and this save leaves the stored note as it
         stands — it is the carry-over source the note list reads on first open. */
      const noteKept = !!cur && APPROVE_FORMS.includes(cur.form);
      /* An answer this tier may not read is answered as if it were not here: nothing about it is confirmed. */
      if (!cur || !mayRead(only, cur.form)) return no(MSG.missing());
      /* A test account's answer is read-only here: its status, note, owner and due date are not saved. */
      if (await isTestAnswer(cur)) return no(MSG.missing());
      /* Each form's own states: the email list's are set here, by a person, and never by the ingest. */
      if (!statusesFor(cur.form).includes(status)) return no(MSG.badAnswer());
      if (body.expectedUpdatedAt && String(body.expectedUpdatedAt) !== new Date(cur.updated_at).toISOString()) return no(MSG.stale());
      /* An owner and a due date change only when the save names them, so a save of the status alone leaves both. */
      const was = ownerFields(cur);
      const ownerNamed = Object.prototype.hasOwnProperty.call(body, "owner"), dueNamed = Object.prototype.hasOwnProperty.call(body, "due");
      const owner = ownerNamed ? String(body.owner == null ? "" : body.owner).trim().toLowerCase() : was.owner;
      const due = dueNamed ? String(body.due == null ? "" : body.due).trim() : was.due;
      if (ownerNamed && owner) {
        const who = (await sql`SELECT username, tier, active, profile FROM people WHERE username = ${owner}`)[0];
        if (!mayOwn(who, cur.form, await readPublicSitePermissions())) return no(MSG.badOwner());
      }
      if (dueNamed && due && !(/^20\d{2}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(`${due}T12:00:00Z`)) && new Date(`${due}T12:00:00Z`).toISOString().slice(0, 10) === due)) {
        return no(MSG.badDue());
      }
      /* The check above is on a read; this one is in the write, so two saves that overlap cannot both land, and the second
         cannot put back the owner or date it read before the first one changed them. */
      /* The owner is written only when the save names one (SESSION3-AFTER line 16): a status-only save that overlaps a
         merge or a removal must not put back the owner it read, or write an owner who no longer exists. */
      const noteOut = noteKept ? (cur.note || "") : note;
      const wrote = ownerNamed
        ? await sql`
            UPDATE public_form_submissions SET status = ${status}, note = ${noteOut}, owner = ${owner || null}, due_on = ${due || null}::date, updated_at = NOW()
             WHERE ref = ${ref} AND updated_at = ${cur.stamp}::timestamptz RETURNING ref`
        : await sql`
            UPDATE public_form_submissions SET status = ${status}, note = ${noteOut}, due_on = ${due || null}::date, updated_at = NOW()
             WHERE ref = ${ref} AND updated_at = ${cur.stamp}::timestamptz RETURNING ref`;
      if (!wrote.length) return no(MSG.stale());
      const saved = (await readAnswers([ref]))[0];
      return ok({ submission: shape(saved, await completeFiles([ref])),
        _log: { summary: fmt("srv:publicsite:log-set", "Website form answer {ref} ({form}): {status}", { ref, form: cur.form_title || cur.form, status }),
                target: `public_form:${ref}`,
                prev: { status: cur.status, note: cur.note ? "(a note)" : "", owner: was.owner, due: was.due, form: cur.form_title || cur.form },
                next: { status, note: noteOut ? "(a note)" : "", owner, due, form: cur.form_title || cur.form } } });
    },
  },

  adminHiringCycles: {
    tier: "admin",
    async run({ session }) {
      if (!hiringReader(await readableForms(session))) return no(MSG.missing());
      const config = await hiringConfig();
      return ok({ ...config, defaults: await hiringDefaults(config.defaults), canManage: isSuperTier(session?.t), forms: HIRING_FORMS });
    },
  },
  adminSetHiringDefaultOwner: {
    tier: "super",
    async run({ body, session }) {
      if (!isSuperTier(session?.t)) return no(fmt("srv:auth:this-is-a-super-admin", "This is a super admin job."));
      if (!cycleVersion(body)) return no(MSG.cycleStale());
      const form = typeof body.form === "string" ? body.form : "";
      if (!HIRING_FORMS.includes(form)) return no(MSG.defaultBad());
      const owner = String(body.owner == null ? "" : body.owner).trim().toLowerCase();
      if (owner) {
        const who = (await sql`SELECT username, tier, active, profile FROM people WHERE username = ${owner}`)[0];
        if (!mayOwn(who, form, await readPublicSitePermissions())) return no(MSG.badOwner());
      }
      const changed = await changeHiringCycle("default", { form, owner, expectedVersion: body.expectedVersion }, session.u);
      if (!changed.ok) return no(cycleProblem(changed.problem));
      const config = await hiringConfig();
      return ok({ ...config, defaults: await hiringDefaults(config.defaults),
        _log: { target: form, summary: fmt("srv:publicsite:default-saved", "Default owner saved"),
          prev: { form, owner: (changed.previous && changed.previous.owner) || "", version: changed.version - 1 },
          next: { form, owner, version: changed.version } } });
    },
  },
  adminSaveHiringCycle: {
    tier: "super",
    async run({ body, session }) {
      if (!isSuperTier(session?.t)) return no(fmt("srv:auth:this-is-a-super-admin", "This is a super admin job."));
      if (!cycleVersion(body)) return no(MSG.cycleStale());
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (!label || label.length > 120) return no(MSG.cycleLabel());
      const create = !body.cycleId, cycleId = create ? `hc-${crypto.randomBytes(6).toString("hex")}` : String(body.cycleId);
      if (!CYCLE_ID_RE.test(cycleId)) return no(MSG.cycleBad());
      const changed = await changeHiringCycle("save", { cycleId, create, label, expectedVersion: body.expectedVersion }, session.u);
      if (!changed.ok) return no(cycleProblem(changed.problem));
      return ok({ ...await hiringConfig(), saved: cycleId,
        _log: { target: cycleId, summary: fmt("srv:publicsite:cycle-saved", "Application cycle saved"),
          prev: { existing: !!changed.previous?.label, version: changed.version - 1 }, next: { version: changed.version } } });
    },
  },
  adminActivateHiringCycle: {
    tier: "super",
    async run({ body, session }) {
      if (!isSuperTier(session?.t)) return no(fmt("srv:auth:this-is-a-super-admin", "This is a super admin job."));
      const label = typeof body.newLabel === "string" ? body.newLabel.trim() : "";
      const createCycle = !!label, cycleId = createCycle ? `hc-${crypto.randomBytes(6).toString("hex")}` : body.cycleId == null ? "" : String(body.cycleId);
      if (label.length > 120 || (createCycle && body.cycleId)) return no(MSG.cycleLabel());
      if (!cycleVersion(body)) return no(MSG.cycleStale());
      const forms = Array.isArray(body.forms) ? [...new Set(body.forms)] : [];
      if ((cycleId && !CYCLE_ID_RE.test(cycleId)) || !forms.length || forms.some(f => !HIRING_FORMS.includes(f)) || forms.length !== body.forms.length) return no(MSG.cycleBad());
      const changed = await changeHiringCycle("activate", { cycleId, createCycle, label, forms, expectedVersion: body.expectedVersion,
        windowId: `hw-${crypto.randomBytes(6).toString("hex")}` }, session.u);
      if (!changed.ok) return no(cycleProblem(changed.problem));
      return ok({ ...await hiringConfig(),
        _log: { target: "hiring_cycles", summary: fmt("srv:publicsite:cycle-activated", "Application cycle intake mapping changed"),
          prev: changed.previous, next: { ...changed.next, version: changed.version } } });
    },
  },
  adminAssignHiringCycle: {
    tier: "super",
    async run({ body, session }) {
      if (!isSuperTier(session?.t)) return no(fmt("srv:auth:this-is-a-super-admin", "This is a super admin job."));
      const ref = String(body.ref || ""), cycleId = body.cycleId == null ? "" : String(body.cycleId);
      if (!REF_RE.test(ref) || (cycleId && !CYCLE_ID_RE.test(cycleId))) return no(MSG.missing());
      const row = (await readAnswers([ref]))[0];
      if (!row || !HIRING_FORMS.includes(row.form)) return no(MSG.missing());
      /* A test account's answer is not assigned a cycle here either. */
      if (await isTestAnswer(row)) return no(MSG.missing());
      if (!body.expectedUpdatedAt || String(body.expectedUpdatedAt) !== new Date(row.updated_at).toISOString()) return no(MSG.stale());
      const changed = await changeHiringCycle("assign", { ref, cycleId, stamp: row.stamp }, session.u);
      if (!changed.ok) return no(cycleProblem(changed.problem));
      return ok({ submission: shape((await readAnswers([ref]))[0], await completeFiles([ref])),
        _log: { target: `public_form:${ref}`, summary: fmt("srv:publicsite:cycle-assigned", "Application cycle assignment changed"),
          prev: changed.previous, next: { ...changed.next } } });
    },
  },

  /* ---------------- who may do what on the website: read by any director, so they can see why ---------------- */
  adminPublicSitePermissions: {
    tier: "admin",
    async run({ session }) {
      const setting = await readPublicSitePermissions();
      const grants = { super: CAP_IDS.slice() };
      for (const t of SET_TIERS) grants[t] = publicSiteGrants(t, setting);
      return ok({
        caps: PUBLIC_SITE_CAPS, tiers: [...SET_TIERS, "super"], grants, defaults: PUBLIC_SITE_DEFAULTS,
        firstName: showsFirstName(setting), version: (setting && Math.max(0, Math.floor(Number(setting.version) || 0))) || 0,
        updatedAt: (setting && setting.updatedAt) || null, updatedBy: (setting && setting.updatedBy) || "",
        history: ((setting && Array.isArray(setting.history)) ? setting.history : []).slice(0, PERMS_HISTORY),
        canEdit: isSuperTier(session && session.t),
      });
    },
  },

  /* ---------------- ...and changed only by a super admin (the router refuses anyone else first) ----------------
   * The screen sends what each tier should be able to do, as ticks; this stores only the difference from the defaults,
   * so a later change to a default reaches every tier that never chose otherwise. Saved only if nobody else saved in
   * between (the version, compared and set in one statement). */
  adminSetPublicSitePermissions: {
    tier: "super",
    async run({ body, session }) {
      const want = body.grants && typeof body.grants === "object" && !Array.isArray(body.grants) ? body.grants : null;
      if (!want || typeof body.firstName !== "boolean") return no(MSG.permsBad());
      const roles = {};
      for (const t of SET_TIERS) {
        const ticks = [...new Set((Array.isArray(want[t]) ? want[t] : []).map(String))];
        /* The hiring lines belong to a person (scopesFrom), never to a tier: a tick for one is refused, not dropped. */
        if (ticks.some((id) => !CAP_IDS.includes(id) || PERSON_CAPS.has(id) || (t === "member" && DIRECTOR_CAPS.has(id)))) return no(MSG.permsBad());
        if (t === "member" && ticks.some((id) => CONFIDENTIAL.has(id))) return no(MSG.permsMember());
        const base = PUBLIC_SITE_DEFAULTS[t];
        roles[t] = cleanTierChange(t, { add: ticks.filter((id) => !base.includes(id)), remove: base.filter((id) => !ticks.includes(id)) });
      }
      const cur = await readPublicSitePermissions();
      const curVersion = (cur && Math.max(0, Math.floor(Number(cur.version) || 0))) || 0;
      if (Number(body.expectedVersion) !== curVersion) return no(MSG.permsStale());

      const changes = [];
      for (const t of SET_TIERS) {
        const was = publicSiteGrants(t, cur), now = publicSiteGrants(t, { roles });
        const plus = now.filter((id) => !was.includes(id)).map((id) => "+ " + capLabel(id));
        const minus = was.filter((id) => !now.includes(id)).map((id) => "− " + capLabel(id));
        if (plus.length || minus.length) changes.push(`${tierWord(t)}: ${[...plus, ...minus].join("; ")}`);
      }
      if (showsFirstName(cur) !== body.firstName) changes.push(body.firstName ? "First names shown" : "First names hidden");
      const summary = changes.join(" · ") || "No change";
      const me = await sql`SELECT name FROM people WHERE username = ${session.u}`;
      const by = nickParts((me[0] && me[0].name) || String(session.u || "").split("@")[0]).shown;
      const at = new Date().toISOString();
      const next = {
        version: curVersion + 1, roles, firstName: body.firstName, updatedAt: at, updatedBy: by,
        history: [{ version: curVersion + 1, at, by, summary },
                  ...((cur && Array.isArray(cur.history)) ? cur.history : [])].slice(0, PERMS_HISTORY),
      };
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${PERMS_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE COALESCE((kv.value->>'version')::int, 0) = ${curVersion}::int
        RETURNING key`;
      if (!saved.length) return no(MSG.permsStale());
      const grants = { super: CAP_IDS.slice() };
      for (const t of SET_TIERS) grants[t] = publicSiteGrants(t, next);
      return ok({ version: next.version, grants, firstName: next.firstName, history: next.history,
        _log: { summary: fmt("srv:publicsite:log-perms", "Who may do what on the website (version {v}): {what}", { v: next.version, what: summary }),
                target: PERMS_KEY,
                prev: { version: curVersion, member: publicSiteGrants("member", cur), director: publicSiteGrants("director", cur), firstName: showsFirstName(cur) },
                next: { version: next.version, member: grants.member, director: grants.director, firstName: next.firstName } } });
    },
  },
};
