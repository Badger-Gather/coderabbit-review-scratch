/* spill.mjs — BADGER SPILL'S DOOR INTO THE INTRANET. 7 October 2026.
 *
 * Badger SPILL (badgerspill.org, its own site and its own server) signs its Student Supporters in
 * THROUGH this intranet and reads a narrow slice of it. The wire contract is
 * docs/contracts/INTRANET-API.md in the badger-spill repository; the lock is
 * netlify/lib/spill-service.mjs. Seventeen actions:
 *
 *   spillSsoAuthorize         tier user    the member's own session mints a one-time code for SPILL
 *   spillSsoToken             server only  SPILL trades the code (with its PKCE verifier) for a signed assertion
 *   spillAccountStatus        server only  is this account still active, and which SPILL roles does it hold?
 *   spillAccountFeed          server only  everyone in SPILL who changed since a cursor
 *   spillReadinessUpdate      server only  SPILL writes back ONE display field, profile.spillStatus
 *   spillPolicyAcceptance     server only  an agreement to the Badger SPILL AI Policy, made there, recorded here
 *   spillProfileUpdate        server only  an applicant's own profile answers, sent again when a form is finished or corrected after the account exists (23 November 2026)
 *   spillAgreementAcceptance  server only  an agreement to the Badger Supports Volunteer Agreement, made there, recorded here (23 November 2026)
 *   spillPolicyDocument       server only  one revision of the Badger SPILL AI Policy's words, with the current version, hash and order
 *   spillSuspendAccount       server only  SPILL suspends a Student Supporter's account, or lifts the suspension it asked for
 *   spillProfilePhoto         server only  the profile photo of a SPILL member whose photo version moved (16 Oct 2026)
 *   spillSetProfilePhoto      server only  a photo a SPILL member uploaded on SPILL becomes their photo here (17 Oct 2026)
 *   spillResourceExport       server only  the resources Wellness & Support approved for SPILL
 *   spillTrainingEvents       server only  upcoming Student Supporter Training sessions (events marked SPILL)
 *   spillApplicantAccount     server only  make the account for an applicant who finished onboarding (8 Oct 2026)
 *   spillAppointmentUpdate    server only  record an appointment SPILL has made: a title, a directorate, SPILL roles added or removed by name, and the appointment itself (21 Nov 2026)
 *   spillAccountSetupLink     server only  a one-time link for that person to choose their first password
 *   spillAccountSetup         public       the link's page (repo/spill-welcome.html) sets that password
 *   adminSpillPublication     tier admin   read that approval list beside the catalog
 *   adminSaveSpillPublication tier admin   change it (logged like every admin save)
 *
 * "Server only" means tier `public` with its own lock — the shape `ingestNewsletter` and
 * `bootstrap` already use. Without SPILL_SERVICE_KEYS set, or with any signature failure, they
 * answer exactly like an unknown action, so the door does not announce itself.
 *
 * WHAT CROSSES, AND ONLY THIS: an opaque subject, the current address and aliases, the shown name,
 * a preferred first name, pronouns, whether the account is active, and the SPILL role labels, with
 * "SPILL Admin" after them for each account that holds it, two at most (spillLabelsSent, netlify/lib/store.mjs),
 * a version of the member's own profile photo (`photoVersion`, a hash, never the picture), and the member's agreement
 * to the Badger SPILL AI Policy as `spillAiPolicy` (its version, hash and time, or null — his answer of 16 October
 * 2026, "Either site clears both", contract §12). The picture itself, or the link when the photo is one, crosses only
 * through spillProfilePhoto, one member at a time, for an active account holding a SPILL label — his requests of
 * 16 October 2026, "sync Badger Connect profile photos to Badger SPILL", and 17 October 2026, "I need Badger SPILL to
 * be able to read links from Connect for photos", contract §14.
 * Never the tier, the area, payroll, phone, graduation, T-shirt, grants or any other roster
 * column — and nothing about Badger SPILL's cases ever comes the other way.
 *
 * WHAT SPILL WRITES HERE, AND ONLY THIS: an applicant's account (spillApplicantAccount — the address, the name,
 * pronouns, and the applicant's own answers for the roster's own-words fields and the Wiscard number, each only where that field is
 * still blank), the same answers sent again when a form is finished or corrected after the account exists
 * (spillProfileUpdate — there the newer answer replaces the older one), one status line per person (spillReadinessUpdate), an agreement to the Badger SPILL AI Policy
 * made there, as an acceptance row like the one this site's own button writes (spillPolicyAcceptance), an
 * agreement to the Badger Supports Volunteer Agreement made there, as an acceptance row under its own
 * document id (spillAgreementAcceptance), a
 * Student Supporter's on/off switch, only ever as far as the suspension Badger SPILL itself asked for
 * (spillSuspendAccount), and the profile photo a member uploaded on SPILL's Account page, only for an active account
 * holding a SPILL label and only as an uploaded picture, never a link (spillSetProfilePhoto), and an appointment
 * Badger SPILL has recorded for one of its own people — their title, their directorate, SPILL roles added or taken
 * away by name, and the appointment itself as one whole record (spillAppointmentUpdate). Never a tier, and never
 * the member type: an appointment is not a permission change, and paid or volunteer is not SPILL's to set here.
 *
 * WHO IS IN THE FEED: everyone who holds a SPILL role or SPILL Admin now, and anyone SPILL has been
 * told about who holds neither any more (`removedFromSpill`) or whose row is gone (`gone`), so SPILL
 * can switch their access off. `spill_exported_at` (migration 027) is how this site remembers who
 * SPILL knows.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, nickParts, spillRolesOf, spillLabelsSent, SPILL_ROLES, SPILL_SUPPORTER, spillRolesFromWord,
         spillRoleOf, isSpillAdmin, areaOf, areaFromWord, areaId, areaTitle, AREA_FIELD, PHOTO_MAX_CHARS,
         writeProfilePhoto } from "../lib/store.mjs";
import { grantsOf } from "../lib/grants.mjs";
import { orgConfigOf } from "../lib/org.mjs";
import { recordServiceWrite } from "../lib/editlog.mjs";
import { verifySpillCall, spillSigned, ssoSecret, ssoClients, serviceKeys, signAssertion, canonicalJson,
         sha256B64u, codeHash, newCode } from "../lib/spill-service.mjs";
import { cleanMark, markClean, quietNow } from "../lib/quiet.mjs";
import { BUILTIN_RESOURCES } from "../lib/builtin-resources.mjs";
import { readEvents } from "../lib/evstore.mjs";
import { memberSeesEvent } from "../lib/evvalid.mjs";
import { evInstant, wallInstant, TZ } from "../lib/evtime.mjs";
import { resolveUsername, setOwnPassword } from "../lib/auth.mjs";
import { FIELDS, readCell } from "../lib/fields.mjs";
import { socialUrlOf } from "../lib/weburl.mjs";
import { instanceLive, SETUP_NOT_OPEN } from "../lib/setup.mjs";
import { currentNotice, recordSpillAcceptance, latestAcceptances, accepts, noticeStamp,
         SPILL_POLICY_DOC, currentNoticeOrder, noticeRevision, recordSpillEvidence, SPILL_ASSENT_METHOD } from "../lib/notice.mjs";
import crypto from "node:crypto";
import { logSignin, newSigninFlow } from "../lib/auth.mjs";
/* GOOGLE-SIGNIN, 30 October 2026 — whether Connect's Google route is still available when a code minted from a Google
   session is traded. netlify/lib/google-auth.mjs imports nothing from here. */
import { googleAvailable } from "../lib/google-auth.mjs";
import { storeFormSummary, ownFormSummary } from "../lib/spill-form-summary.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { syncOff } from "../lib/sync-off.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
/* H-C2, 21 November 2026 — an alert a director can see, recorded without ever failing the
   answer it rides on. Dynamic import: problems.mjs reaches this file through invites.mjs,
   so a static import would close a cycle. */
async function alertProblem(action, username, detail) {
  try {
    const { recordProblem } = await import("./problems.mjs");
    await recordProblem({ ref: crypto.randomBytes(3).toString("hex"), source: "server",
      username: String(username || ""), action, detail });
  } catch (e) { console.error("sso alert could not be recorded", (e && e.message) || e); }
}
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
/* THE SAME WORDS AS MSG.unknown IN netlify/functions/api.mjs, ON PURPOSE: a failed lock must be
   indistinguishable from an action that does not exist. api.mjs cannot be imported from here (it
   imports this file), so the sentence is repeated once and test/intranet/patched-intranet.test.mjs
   in the badger-spill repository compares the two replies byte for byte. */
export const UNKNOWN = () => ({ ok: false, error: fmt("srv:auth:unknown", "Unknown action.") });

const MSG = {
  notSetUp: () => fmt("srv:spill:not-set-up", "Badger SPILL sign-in isn't set up on the intranet yet. Tell a director."),
  badRequest: () => fmt("srv:spill:bad-request", "That sign-in link is incomplete. Go back to Badger SPILL and press Student Supporter Login again."),
  mustChange: () => fmt("srv:spill:must-change", "Choose your own password first: in Connect, open My Account and choose Create a New Password, then return to Badger SPILL."),
  passwordWanted: () => fmt("srv:spill:password-wanted", "Badger SPILL asked for password sign-in. Sign in with your Badger Supports password to continue."),
  noRole: () => fmt("srv:spill:no-role", "Your intranet account doesn't have a Badger SPILL role. Contact the SPILL Membership Coordinator."),
  refused: () => fmt("srv:spill:refused", "That sign-in could not be completed. Start again from Badger SPILL."),
  stale: () => fmt("srv:spill:stale", "Unable to Save. Somebody else changed the SPILL resource list since you opened it. Reload it and make your change again."),
  unknownIds: (ids) => fmt("srv:spill:unknown-ids", "Unable to Save. These are not resources in the library: {ids}.", { ids }),
  badAccount: () => fmt("srv:spill:bad-account", "That is not an address an account can be made for."),
  setupGone: () => fmt("srv:spill:setup-gone", "This set-up link has expired or was already used. Go back to your Badger SPILL onboarding page and press Set up my account again."),
  setupShort: () => fmt("srv:spill:setup-short", "Passwords must be at least {n} characters.", { n: MIN_PASSWORD_LEN }),
};

const CODE_SECONDS = 60;
const ASSERTION_SECONDS = 300;
const FEED_MAX = 500;
const STATUS_MAX = 200;
const READINESS_MAX = 500;
/* SPILL-AI-POLICY-ACCEPTANCE: how many agreements per call. The one document they may be to is SPILL_POLICY_DOC
   (netlify/lib/notice.mjs). */
const POLICY_MAX = 200;
/* The revision feed for the Badger SPILL AI Policy (contract §12, policy-revisions-v1). One body per answer, at most
   this many UTF-8 bytes; a larger body is refused whole, never cut. */
const POLICY_REVISIONS = "policy-revisions-v1";
const POLICY_BODY_MAX = 262144;
/* How far ahead of this server's clock a delivered agreement's time may be before it is refused. */
const POLICY_FUTURE_SECONDS = 300;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const HEX64 = /^[0-9a-f]{64}$/;
/* CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND, contract §13: at most this many suspension changes per call. */
const SUSPEND_MAX = 100;
/* SPILL-LEADERSHIP-APPOINTMENTS, 21 November 2026: at most this many appointment updates per call. */
const APPOINTMENT_MAX = 100;
/* PHOTO-SPILL, contract §14: at most this many subjects per spillProfilePhoto call. */
const PHOTO_SUBS_MAX = 50;
/* SPILL-PHOTO-UPLOAD-TO-CONNECT, contract §14: at most this many photos per spillSetProfilePhoto call. */
const PHOTO_SETS_MAX = 10;
const PUBLICATION_KEY = "spill_resource_publication";
/* A set-up link is minted when the person presses "Set up my account" on their Badger SPILL
   onboarding page, so it only has to live long enough to be used: two hours, inside the twelve a
   reset code may live (RESET_CODE_TTL_HOURS in netlify/lib/auth.mjs), because it is the same kind of
   thing — the means to set a password on an account. */
const SETUP_LINK_MINUTES = 120;
/* The same floor as `changePassword` (MIN_PASSWORD_LEN in netlify/functions/api.mjs, which this file
   cannot import because that file imports this one). test/intranet/patched-intranet.test.mjs in the
   badger-spill repository checks that the two agree. */
export const MIN_PASSWORD_LEN = 8;

const iso = (d) => (d ? new Date(d).toISOString() : null);

/* training.mjs imports content.mjs, so the training-reward step is reached at call time, as content.mjs reaches it.
   Best effort: syncTrainingRewards swallows its own failure and answers []. */
async function trainingRewardsAfter(username) {
  try { return await (await import("./training.mjs")).syncTrainingRewards(username); } catch { return []; }
}

/* ---------------------------------------------------------------- people, as SPILL sees them */

async function aliasesFor(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return new Map();
  const rows = await sql`SELECT alias, username FROM person_alias WHERE username = ANY(${list}) ORDER BY alias`;
  const out = new Map();
  for (const r of rows) {
    if (!out.has(r.username)) out.set(r.username, []);
    out.get(r.username).push(r.alias);
  }
  return out;
}

/* PHOTO-SPILL, contract §14 — his request of 16 October 2026, "sync Badger Connect profile photos to Badger SPILL".
   Two kinds of photo have a version: a picture the member uploaded (a JPEG, PNG or WebP data URL within the photo
   ceiling), and — his request of 17 October 2026, "I need Badger SPILL to be able to read links from Connect for
   photos" — a link, an https address with a host name, at most PHOTO_LINK_MAX characters, exactly as stored. Badger
   SPILL keeps the link and never fetches it: its portal's avatar loads the picture from the link in the staff member's
   own browser, lazily, with no page address sent, and shows initials when the link gives no picture; its public pages
   never show a profile photo (SPILL's contract §14, 17 October 2026). An empty value or anything else is no photo.
   The version is a hash of the stored value, so it moves when the picture or the link does, and it is never either. */
const PHOTO_DATA_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const PHOTO_LINK_MAX = 2048;
/* Exported for the invitation page's optional photo (netlify/actions/invites.mjs), so an upload means one thing. */
export function photoUploadOf(value) {
  const s = typeof value === "string" ? value : "";
  return s && s.length <= PHOTO_MAX_CHARS && PHOTO_DATA_RE.test(s) ? s : null;
}
function photoLinkOf(value) {
  const s = typeof value === "string" ? value : "";
  if (!s || s.length > PHOTO_LINK_MAX || !/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return null;
  try { const u = new URL(s); return u.protocol === "https:" && u.hostname ? s : null; } catch { return null; }
}
export function photoVersionOf(value) {
  const s = photoUploadOf(value) || photoLinkOf(value);
  return s ? "p1-" + sha256Hex(s).slice(0, 32) : null;
}

/* The stored photos of these members, by username, in one read. Archived faces (`photo:<name>:merged:<ts>`, people.mjs)
   are never matched: the keys asked for are exact. */
async function photosFor(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return new Map();
  const rows = await sql`SELECT key, value FROM kv WHERE key = ANY(${list.map((u) => `photo:${u}`)})`;
  return new Map(rows.map((r) => [r.key.slice("photo:".length), r.value]));
}

/* SPILL-AI-POLICY-SHAPE, contract §12 "The other way" — his answer of 16 October 2026, "Either site clears both". The
   member's newest agreement to the Badger SPILL AI Policy, made here or on Badger SPILL, as
   `{ version, sha256, acceptedAt }` when it is to the version current here, and null otherwise. "Current" is decided
   exactly as this site's own requirement decides it (accepts(), by version, as noticeOutstandingFor does), so a member
   this site counts as agreed is never sent to Badger SPILL as not agreed. `version` and `sha256` are the current
   document's, the pair spillPolicyAcceptance checks; after a correction a director marked as not material (the same
   version, a new hash) an earlier agreement still counts here, so it is sent with the corrected hash and the time the
   member agreed. A new version makes the field null at the member's next appearance; nothing is moved for that. */
async function policiesFor(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return new Map();
  const cur = await currentNotice(SPILL_POLICY_DOC);
  const held = await latestAcceptances(list, SPILL_POLICY_DOC);
  const out = new Map();
  if (!/^[0-9a-f]{64}$/.test(String(cur.sha256 || ""))) return out;
  for (const [username, h] of held) {
    if (h.acceptedAt && accepts(h, noticeStamp(SPILL_POLICY_DOC, cur.version))) {
      out.set(username, { version: String(cur.version), sha256: cur.sha256, acceptedAt: h.acceptedAt });
    }
  }
  return out;
}

/* policy-revisions-v1: the member's newest agreement as recorded, and separately whether it satisfies the current
   words. `evidence` is the row's own version, hash and time; a row stored without a hash says null there, never the
   current hash. `current` is the same-version rule policiesFor applies, stated with the version and hash it was
   evaluated against. Sent only to a reader that asks for the capability, so the three-field `spillAiPolicy` keeps
   its meaning for every reader that does not. */
async function policyRevisionsFor(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return new Map();
  const { current: cur, sourceOrder } = await currentNoticeOrder(SPILL_POLICY_DOC);
  const held = await latestAcceptances(list, SPILL_POLICY_DOC);
  const out = new Map();
  for (const [username, h] of held) {
    if (!h.acceptedAt) continue;
    out.set(username, {
      evidence: { docId: SPILL_POLICY_DOC, acceptedVersion: String(h.version || "") || null, acceptedSha256: h.sha256 || null,
                  acceptedAt: h.acceptedAt, provenance: h.assentMethod === "badger-spill:tickbox-and-button" ? "badger-spill"
                    : h.assentMethod === "tickbox-and-button" ? "connect" : "unknown" },
      current: { satisfiesCurrent: accepts(h, noticeStamp(SPILL_POLICY_DOC, cur.version)), evaluatedVersion: cur.version,
                 evaluatedSha256: cur.sha256, sourceOrder, rule: "same-version" },
    });
  }
  return out;
}

/* The one title that carries standing across (contract §4, 21 November 2026, the owner's ruling:
   "Managing Director should grant SPILL Admin"), as the owner narrowed it on 2 December 2026:
   the title produces a grant only for the ONE Managing Director the org configuration names as
   the SPILL Admin designee, and the grant takes effect only once a current SPILL Admin confirms
   it inside SPILL. SPILL matches the title as holdsSpillAdminTitle does - trimmed,
   case-insensitive, the whole title - and reads no other title for anything. */
const SPILL_ADMIN_TITLE = "Managing Director";
const holdsSpillAdminTitle = (title) => !!title && title.trim().toLowerCase() === SPILL_ADMIN_TITLE.toLowerCase();

/* The SPILL Admin designee, read live from the org configuration on every call: the username of
   the one Managing Director whose title produces a (pending) SPILL Admin grant, or "" when
   nobody is designated. Set through adminOrgSave (netlify/actions/org.mjs), which validates
   that the named person holds the title; cleared there or when the title moves away
   (netlify/actions/people.mjs › adminSavePerson). */
async function spillAdminDesigneeName() {
  return orgConfigOf(await kvGet("org_config", {})).spillAdminDesignee || "";
}

/* profile.appointment as it may cross: the facts spillAppointmentUpdate writes — a status, the
   day it takes effect, the position, who authorised it, and when SPILL recorded it — each a
   string, or null when the record holds no appointment this site can stand behind (no object
   there, or no status in it). That action is the only writer and it writes the key whole, so what
   is stored is what was validated; the picking here is the wire's discipline, not a second
   validation. */
function appointmentOf(prof) {
  const a = (prof || {}).appointment;
  if (!a || typeof a !== "object" || Array.isArray(a)) return null;
  const s = (v) => (typeof v === "string" ? v : "");
  if (!s(a.status)) return null;
  return { status: s(a.status), effectiveDate: s(a.effectiveDate), position: s(a.position),
           authority: s(a.authority), at: s(a.at) };
}

/* The ONLY shape a person leaves this site in. Add a field here and it crosses the boundary, so a
   field is added here only with the owner's approval and a matching line in the contract. The
   `spillAdminDesignee` field was added under the owner's ruling of 2 December 2026, with its
   matching line in contract §4. */
function projectPerson(row, aliases, photo, policy, designee = "") {
  const prof = row.profile || {};
  const parts = nickParts(row.name || String(row.username || "").split("@")[0]);
  const shown = parts.shown || "";
  /* The six roles, then SPILL Admin (SPILL-ADMIN, 10 Oct 2026). `removedFromSpill` is true only when the person holds
     neither, so taking SPILL Admin away reaches Badger SPILL exactly as losing a role does. */
  const roles = spillLabelsSent(prof);
  /* The person's title, spelled as Connect's ladder spells it (profile.internalTitle). It crosses
     only when Connect holds one: a record without the field leaves the title SPILL last saw in
     place (contract §4), so it is never sent empty. */
  const title = String(prof.internalTitle || "").trim();
  /* Whether this person is the one SPILL Admin designee: true only for the designated Managing
     Director. The designation crosses on EVERY record (contract §4), so a designation that moved
     reaches SPILL with the next record for either person. A designated Managing Director counts
     as in SPILL for `removedFromSpill`, exactly as a SPILL Admin label holder does - the title
     carries a grant there, and reporting the holder as removed would end it on arrival. A
     Managing Director who is not the designee holds no grant, so with no labels they are
     reported removed like anyone else with no standing. */
  const isDesignee = !!designee && String(row.username || "").toLowerCase() === designee && holdsSpillAdminTitle(title);
  /* The appointment Badger SPILL last recorded here, under the title's own rule: a record without
     one leaves the appointment SPILL last saw in place, so the key is absent rather than empty.
     SPILL reads it back to confirm an appointment landed — the feed's half of "sync is verified,
     never assumed". */
  const appointment = appointmentOf(prof);
  /* The person's exit mark (people.exit_kind, set by adminSetExitStatus - "graduated" or "fired",
     spelled as Connect stores it). Unlike the title above it crosses on every record, "" when the
     person holds no mark: SPILL keeps the mark it last saw, so the empty string is how a lifted
     mark is reported, and a field sent only when set would leave a lifted mark standing on
     SPILL's side. SPILL reads it for one thing - the graduation email an ended account is sent
     (contract section 4; the owner's approval, 3 December 2026). A "fired" mark takes no email of
     its own: it crosses so SPILL's stored mark is the true one, and the removal email carries
     that ending when the record removes the person. */
  const exitKind = String(row.exit_kind || "");
  return {
    sub: row.subject,
    email: row.username,
    aliases: aliases || [],
    name: shown,
    preferredName: shown.split(" ")[0] || "",
    pronouns: String(prof.pronouns || ""),
    active: !!row.active,
    spillRoles: roles,
    spillAdminDesignee: isDesignee,
    removedFromSpill: roles.length === 0 && !isDesignee,
    updatedAt: iso(row.updated_at),
    /* Only for an active account holding a SPILL label, the same rule spillProfilePhoto answers by, so the version the
       feed carries is always one that action will hand over. */
    photoVersion: row.active && roles.length ? photoVersionOf(photo) : null,
    spillAiPolicy: policy || null,
    ...(title ? { title } : {}),
    ...(appointment ? { appointment } : {}),
    exitKind,
  };
}

/* The feed pull as a note key: the cursor it asked from, the page size it
   asked for (the run's own clamp), and the capabilities it named, sorted —
   two pulls share a note exactly when the run would answer them alike. */
const feedNoteKey = (body) => [
  String((body && body.since) || ""),
  Math.min(FEED_MAX, Math.max(1, Number(body && body.limit) || FEED_MAX)),
  (Array.isArray(body && body.capabilities) ? body.capabilities.map(String).sort() : []).join(","),
].join("|");

/* Remember that SPILL now knows this person, so a later loss of role or deletion is reported. No
   `updated_at` change — that would put the person straight back into the feed. */
async function markExported(usernames) {
  const list = [...new Set(usernames)].filter(Boolean);
  if (!list.length) return;
  /* Ask first (11 December 2026, the timer-door audit — the rptGate shape):
     the UPDATE ran on every feed pull that carried anybody, whether or not
     anybody in it was new to SPILL, and a write statement that moves no row
     still counts as a change to the quiet layer, spoiling every note. */
  const fresh = await sql`
    SELECT 1 FROM people WHERE username = ANY(${list}) AND spill_exported_at IS NULL LIMIT 1`;
  if (!fresh.length) return;
  await asMaintenance(() => sql`
    UPDATE people SET spill_exported_at = NOW() WHERE username = ANY(${list}) AND spill_exported_at IS NULL`);
}

/* ---------------------------------------------------------------- resources, as SPILL sees them */

const https = (u) => {
  const s = String(u || "").trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
};
const text = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s : null;
};
const list = (v) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

/* Source record (the 45-column library) -> the contract's PublicResource. Unknown or empty values
   are null: SPILL is told what is known, never a guess.

   EXPLORE-X-SHARED-RESOURCE-IDS, 11 November 2026 — the shared-library contract both consumers
   (the public website through publicResourceExport, SPILL through spillResourceExport) read.
   One approved library, owned here, shared by identifier: `id` is the record's own id, minted
   once and never reused or renamed by an edit (the per-field save cannot touch it — it is
   read-only in the editor's field list). The fields below are ADDITIVE: schema stays 1 and a
   consumer written before this date parses the export exactly as before.
     source          "badger-supports" for the organization's own entries, "uw-kb" for a
                     University KnowledgeBase article held as a row in this same library —
                     there is no second table for a consumer to read.
     publisher       who publishes the source (for a KB row, the KnowledgeBase).
     officialUrl     the source's own address for the entry; for our own rows it falls back
                     to the record's url, which is that address.
     externalId      the source's own identifier (a KB article number); null for our rows.
     reviewedAt      when a person last reviewed the entry; the record's `verified` date
                     until a review stamps its own.
     reviewedByRole  the reviewer's ROLE, never a name — no personal data crosses, and this
                     field is why: a role is all a consumer may know about who reviewed.
     approvalStatus  "approved", "pending" or "retired". Only "approved" records leave
                     Connect: both export actions drop any other status before the
                     publication tick is even consulted, and a record carrying no status
                     is one of the library's own, approved by standing.
     referral        the organization's own referral description, kept separate from the
                     source's summary (`summary`, the record's `what`): for a KB row the
                     summary is the KnowledgeBase's words and the referral is ours. For
                     our own rows the two are the same text until a row carries its own. */
export function projectResource(it) {
  return {
    id: String(it.id),
    name: text(it.name),
    aka: text(it.aka),
    summary: text(it.what),
    bestFor: text(it.best),
    nextStep: text(it.step),
    limitations: text(it.limits),
    action: { label: text(it.actLabel), channel: text(it.actChan), url: https(it.actUrl) },
    url: https(it.url),
    contact: { phone: text(it.phone), email: text(it.email), text: text(it.text), booking: https(it.book) },
    location: { where: text(it.where), campus: text(it.campus) },
    hours: text(it.hours),
    afterHours: text(it.afterHours),
    cost: { code: text(it.cost), note: text(it.costNote) },
    eligibility: text(it.eligibility),
    languages: text(it.languages),
    accessibility: text(it.accessibility),
    categories: list(it.cats),
    primaryCategory: text(it.cat),
    modality: list(it.modality),
    audience: list(it.audience),
    /* SPILL-RESOURCE-AVAILABILITY, 19 October 2026 — the library's `avail` codes as they stand (24_7, weekdays,
       evenings, weekends, …), for the Availability filter on SPILL's public Resources page; [] when the row has none. */
    availability: list(it.avail),
    verifiedAt: text(it.verified),
    /* EXPLORE-X — the shared-library fields above. Additive; see the contract note. */
    source: text(it.source) === "uw-kb" ? "uw-kb" : "badger-supports",
    publisher: text(it.publisher),
    officialUrl: https(it.officialUrl) || https(it.url),
    externalId: text(it.externalId),
    reviewedAt: text(it.reviewedAt) || text(it.verified),
    reviewedByRole: text(it.reviewedByRole),
    approvalStatus: text(it.approvalStatus) || "approved",
    referral: text(it.referral) || text(it.what),
  };
}

/* THE EFFECTIVE CATALOG — the same answer the site's own Resources page gives: the runtime
   replacement a director saved, otherwise the library the site ships. */
export async function effectiveCatalog() {
  const rows = await sql`SELECT value, updated_at FROM kv WHERE key = 'resources'`;
  const runtime = rows[0] && rows[0].value;
  if (runtime && Array.isArray(runtime.items)) {
    return { items: runtime.items, sourceUpdatedAt: iso(rows[0].updated_at), source: "runtime" };
  }
  return { items: BUILTIN_RESOURCES.items, sourceUpdatedAt: BUILTIN_RESOURCES.sourceDate ? iso(`${BUILTIN_RESOURCES.sourceDate}T00:00:00Z`) : null, source: "shipped" };
}

async function publication() {
  const v = (await kvGet(PUBLICATION_KEY, null)) || {};
  return {
    approvedIds: Array.isArray(v.approvedIds) ? v.approvedIds.map(String) : [],
    version: Number(v.version) || 0,
    updatedAt: v.updatedAt || null,
    updatedBy: v.updatedBy || "",
  };
}

export const sha256Hex = (s) => crypto.createHash("sha256").update(s).digest("hex");

/* ---------------------------------------------------------------- the feed cursor
   `<microsecond UTC timestamp>|<p:username or t:subject>` — a total order over both people rows
   and deletion tombstones, at the database's own precision, so a page boundary can never skip a
   row that shares a millisecond with the one before it. */
const TS = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;
function parseCursor(raw) {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)\|([pt]:.{1,320})$/.exec(String(raw || ""));
  return m ? { ts: m[1], key: m[2] } : { ts: "1970-01-01T00:00:00.000000Z", key: "" };
}

/* ---------------- Student Supporter Training sessions ----------------
 *
 * Badger SPILL's "Get involved" panel lists the same training sign-ups members see here, with the same
 * sign-up form. WHICH EVENTS: marked SPILL (`spill`, set by evmark.mjs's normaliseSpill — a Student
 * Supporter Training category or an explicit tick), visible to members today (memberSeesEvent: published,
 * and its publish date has come), and not yet over. WHAT CROSSES: the name, the days and times, the
 * place, who it is for, the description as plain text, the sign-up link and whether it is marked full.
 * Never the contact, the author, the editors, the team, the image or anything about who is interested. */
const plainText = (html, max) => String(html || "")
  .replace(/<\s*(br|\/p|\/li|\/div|\/h[1-6])[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max);
const EVENTS_MAX = 40;
export const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export function projectTrainingEvent(e) {
  const date = String(e.date || "");
  const endDate = String(e.endDate || "") || date;
  return {
    id: String(e.id || ""), name: (text(e.name) || "").slice(0, 160), date, endDate,
    start: String(e.start || ""), end: String(e.end || ""),
    startUtc: wallInstant(date, e.start) || null, endUtc: e.end ? (wallInstant(endDate, e.end) || null) : null,
    location: (text(e.location) || "").slice(0, 200), whoFor: (text(e.whoFor) || "").slice(0, 160),
    description: plainText(e.description, 600), signupUrl: https(e.signupUrl) || "",
    full: !!(e.fullat || e.fullAt),
  };
}

/* ---------------- accounts Badger SPILL makes for its applicants ----------------
 *
 * Owner's request, 8 October 2026: make the Connect account automatically once an applicant has
 * filled in their onboarding forms. SPILL asks; this site decides. WHAT IT MAKES: a `member`, active,
 * with the SPILL role SPILL Student Supporter, their pronouns and their own onboarding answers (applicantAnswers,
 * below), NO password of any kind, and `must_change` set — so
 * the account cannot be signed in to until the person chooses a password through a set-up link, and
 * the first thing a director sees is an ordinary new member in the roster. WHAT IT NEVER DOES: make a
 * director or super, switch a deactivated account back on (that answers `inactive` and a director
 * decides), touch an existing account's password, or change any role an existing account already
 * holds — it adds SPILL Student Supporter only to an active account that holds no SPILL role at all.
 * SPILL Student Supporter and never Trainee: his ruling of 9 October 2026 that the six SPILL roles are the
 * only labels this site holds. In Badger SPILL's terms a trainee is a Student Supporter not yet activated.
 * `spill_accounts_made` (migration 027) records which accounts SPILL made and for which application;
 * only those can be given a set-up link. */
const clean = (v, max) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
async function personRow(username) {
  return (await sql`SELECT username, subject, name, active, must_change, profile, exit_kind, updated_at FROM people WHERE username = ${username}`)[0] || null;
}

/* SPILL-PROFILE (contract 2026-10-09.2 §8, asked 9 October 2026) — THE APPLICANT'S OWN ANSWERS. SPILL's onboarding form
   asks what the roster's own-words fields hold and sends the answers in `profile`: these keys, each a plain string
   of at most 2,000 characters, and nothing else in the object is read. Each is tidied by the roster upload's own reader
   (readCell), so a phone, a graduation term and a link arrive as an upload of that column would leave them, and a
   value the field does not take is skipped rather than stored half right. A link is kept only when it names a profile
   on Instagram's or LinkedIn's own host, and kept as typed, as the upload keeps it (socialUrlOf). Written only where
   the person's own field is still blank, and a link never once the member has set their own (`linksSelfAt`,
   saveMyLinks), so nothing a member or a director set is replaced. An older SPILL sends no `profile`: nothing changes.
   THE WISCARD ANSWER JOINS THE KEYS with the onboarding port (23 November 2026, Nicholas's ruling): SPILL's
   onboarding form has always collected the first six digits on the back of the card; until now they were read by
   nobody here. The field is core-toned — a door credential a super admin sets — and this door writes it the same
   way it writes the rest of the person's own answers: it is the person's own current answer, sent by the site
   that collected it, and it is never read back out through this door. */
const APPLICANT_FIELDS = ["phone", "expectedGrad", "tshirt", "majors", "favProgram", "funFact", "bio", "instagram", "linkedin", "wiscard"]
  .map((key) => FIELDS.find((f) => f.key === key)).filter(Boolean);
const LINK_KEYS = ["instagram", "linkedin"];
function applicantAnswers(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const f of APPLICANT_FIELDS) {
    const cell = Object.prototype.hasOwnProperty.call(raw, f.key) ? raw[f.key] : null;
    if (typeof cell !== "string" || cell.length > 2000) continue;
    const v = readCell(f, cell).value;
    if (v && (!LINK_KEYS.includes(f.key) || socialUrlOf(f.key, v))) out[f.key] = v;
  }
  return out;
}
function blankAnswers(stored, answers) {
  const have = stored || {};
  const out = {};
  for (const [k, v] of Object.entries(answers)) {
    if (String(have[k] == null ? "" : have[k]).trim()) continue;
    if (LINK_KEYS.includes(k) && have.linksSelfAt) continue;
    out[k] = v;
  }
  return out;
}
/* Adds these keys to one person's profile and touches no other; false when there was nothing to add. */
async function addToProfile(username, patch) {
  if (!Object.keys(patch).length) return false;
  await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${JSON.stringify(patch)}::jsonb, updated_at = NOW()
             WHERE username = ${username}`;
  return true;
}

/* SPILL-PROFILE-UPDATE (the onboarding port, 23 November 2026, Nicholas's ruling) — THE SAME ANSWERS,
   SENT AGAIN. Account creation fills blanks and never replaces (blankAnswers, above); a form finished
   or corrected AFTER the account exists is a different act: the person has given a newer answer, and
   the newer answer replaces the older one here. Two guards survive from the creation rule, because
   they are not about newness: a link the member set themselves in Connect (`linksSelfAt`) is never
   replaced by SPILL's copy, and an answer the field does not take is skipped, as at creation. The
   Wiscard answer rides the same rule — it is the person's own current door number. Pronouns ride
   beside `profile`, as they do at creation: SPILL holds them as a person fact, not a form answer. */
function newestAnswers(stored, answers) {
  const have = stored || {};
  const out = {};
  for (const [k, v] of Object.entries(answers)) {
    if (LINK_KEYS.includes(k) && have.linksSelfAt) continue;
    if (String(have[k] == null ? "" : have[k]) === v) continue;
    out[k] = v;
  }
  return out;
}
async function applyProfileUpdate(x) {
  const sub = String((x && x.sub) || "").slice(0, 200);
  const email = clean(x && x.email, 254).toLowerCase();
  const row = sub ? (await sql`SELECT username, subject, name, active, must_change, profile, updated_at FROM people WHERE subject = ${sub}`)[0]
    : email ? await personRow(email) : null;
  if (!row) return { outcome: "unknown" };
  if (!row.active) return { outcome: "inactive" };
  const answers = applicantAnswers(x && x.profile);
  const pronouns = clean(x && x.pronouns, 200);
  if (pronouns) {
    const f = FIELDS.find((g) => g.key === "pronouns");
    const v = f ? readCell(f, pronouns).value : "";
    if (v) answers.pronouns = v;
  }
  const patch = newestAnswers(row.profile, answers);
  if (!Object.keys(patch).length) return { outcome: "current" };
  await addToProfile(row.username, patch);
  await recordServiceWrite({ ...SPILL_ACTOR, action: "spillProfileUpdate", target: row.username,
    summary: "Profile answers updated from a Badger SPILL form." });
  return { outcome: "updated" };
}

/* THE VOLUNTEER AGREEMENT, RECORDED HERE (the onboarding port, 23 November 2026, Nicholas's ruling:
   every agreement is recorded in Connect as a dated acceptance). The agreement is Badger Supports'
   own Volunteer Agreement, agreed on Badger SPILL, whose portal owns and edits its words — so,
   unlike the Badger SPILL AI Policy, Connect holds no copy of the text and cannot check a version
   against its own. The row records exactly what SPILL attests: the person, the forms version they
   agreed under, the SHA-256 of the words as SPILL showed them, and the time, under the document id
   `spill-volunteer-agreement`, with SPILL's own response ref as the origin ref — the
   recordSpillEvidence shape (netlify/lib/notice.mjs), so the same ref with the same facts answers
   `existing` and the same ref with different facts is refused rather than written. */
export const SPILL_AGREEMENT_DOC = "spill-volunteer-agreement";
async function applyAgreementAcceptance(x) {
  const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
  const sub = String((x && x.sub) || "").slice(0, 200);
  const email = clean(x && x.email, 254).toLowerCase();
  const row = sub ? (await sql`SELECT username FROM people WHERE subject = ${sub}`)[0]
    : email ? (await sql`SELECT username FROM people WHERE username = ${email}`)[0] : null;
  if (!ref) return { outcome: "refused", reason: "ref-missing" };
  if (!row) return { outcome: "unknown" };
  const version = x.version;
  if (typeof version !== "string" || !version || version.length > 20) return { outcome: "refused", reason: "version-invalid" };
  if (typeof x.sha256 !== "string" || !HEX64.test(x.sha256)) return { outcome: "refused", reason: "sha256-invalid" };
  const at = typeof x.acceptedAt === "string" && ISO_UTC.test(x.acceptedAt) ? Date.parse(x.acceptedAt) : NaN;
  if (!Number.isFinite(at)) return { outcome: "refused", reason: "accepted-at-invalid" };
  if (at > Date.now() + POLICY_FUTURE_SECONDS * 1000) return { outcome: "refused", reason: "accepted-at-future" };
  const acceptedAt = new Date(at).toISOString();
  const rows = await sql`
    INSERT INTO acceptances (username, doc_id, version, text_sha256, accepted_at, ip, user_agent, assent_method, origin_ref)
    VALUES (${row.username}, ${SPILL_AGREEMENT_DOC}, ${version}, ${x.sha256}, ${acceptedAt}::timestamptz, '', '', ${SPILL_ASSENT_METHOD}, ${ref})
    ON CONFLICT (username, doc_id, assent_method, origin_ref) WHERE origin_ref IS NOT NULL DO NOTHING
    RETURNING id`;
  if (rows.length) {
    await recordServiceWrite({ ...SPILL_ACTOR, action: "spillAgreementAcceptance", target: row.username,
      summary: "Volunteer Agreement acceptance recorded from Badger SPILL." });
    return { outcome: "recorded" };
  }
  const held = (await sql`SELECT version, text_sha256, accepted_at FROM acceptances
    WHERE username = ${row.username} AND doc_id = ${SPILL_AGREEMENT_DOC} AND assent_method = ${SPILL_ASSENT_METHOD} AND origin_ref = ${ref} LIMIT 1`)[0];
  const same = held && held.version === version && held.text_sha256 === x.sha256 &&
    new Date(held.accepted_at).getTime() === at;
  return same ? { outcome: "existing" } : { outcome: "refused", reason: "ref-reused" };
}

/* Where the set-up page sends someone afterwards: the portal of a Badger SPILL site this intranet
   already trusts (an origin from SPILL_SSO_CLIENTS), never anywhere else. */
function spillPortal(returnTo) {
  let want;
  try { want = new URL(String(returnTo || "")); } catch { return ""; }
  for (const list of Object.values(ssoClients())) {
    for (const r of list) {
      try { if (new URL(r).origin === want.origin) return `${want.origin}/portal/`; } catch { /* skip */ }
    }
  }
  return "";
}

const setupHash = (token) => sha256Hex(`spill-setup:${String(token || "")}`);

/* ---------------- a suspension Badger SPILL asks for (spillSuspendAccount, below) ----------------
 *
 * WHO BADGER SPILL MAY NOT SWITCH OFF — the question the exchange item left to this site, settled here. Only an account
 * whose one Badger Supports role is SPILL Student Supporter: a `member`, holding that SPILL role and no other, with no
 * SPILL Admin, no named grant, and no directorate but Badger SPILL, whether assigned (`area`) or, with no assignment,
 * named exactly in the Directorate cell. Anything else answers `refused`: switching the whole account off over SPILL
 * would shut them out of their other work here too, and SPILL's own suspension still holds on SPILL. Badger SPILL itself
 * only suspends someone whose one SPILL role is Student Supporter, so this is the backstop for an account that does
 * more here than SPILL knows, never a second judgement of SPILL's. A lift is never refused. */
function spillMayNotSuspend(row) {
  const prof = row.profile || {};
  const roles = spillRolesOf(prof);
  if (roles.length !== 1 || roles[0] !== SPILL_SUPPORTER) return true;
  if (row.tier !== "member" || grantsOf(row).length || isSpillAdmin(prof)) return true;
  const area = areaOf(prof) || areaFromWord(prof.directorate);
  return !!area && area !== "spill";
}
const SPILL_ACTOR = { actor: "service:badger-spill", name: "Badger SPILL" };
/* profile.spillSuspension is replaced whole, as one key, so migration 029's trigger sees Badger SPILL's own write
   change it and leaves `held` as written here. */
const suspensionPatch = (mark) => JSON.stringify({ spillSuspension: mark });
async function noteSuspension(username, mark) {
  await asMaintenance(() => sql`
    UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || ${suspensionPatch(mark)}::jsonb WHERE username = ${username}`);
}
/* One change, carried out. Returns its outcome. */
async function suspendOne(x) {
  const sub = String((x && x.sub) || "");
  const row = sub ? (await sql`SELECT username, tier, active, profile FROM people WHERE subject = ${sub}`)[0] : null;
  if (!row) return "unknown";
  const atMs = Date.parse(x.at);
  if (typeof x.suspended !== "boolean" || !Number.isFinite(atMs)) return "refused";
  const at = new Date(Math.min(atMs, Date.now())).toISOString();
  const was = (row.profile || {}).spillSuspension;
  const wasAt = was && Date.parse(was.at);
  /* A change older than the one held, or that same change again, is already answered. */
  if (Number.isFinite(wasAt) && Date.parse(at) <= wasAt) return "existing";
  const held = !!(was && was.held === true) && !row.active;

  if (x.suspended) {
    if (spillMayNotSuspend(row)) return "refused";
    /* Already off: Badger SPILL's suspension stays SPILL's, and a director's stays the director's. */
    if (!row.active) { await noteSuspension(row.username, { suspended: true, at, held }); return "existing"; }
    const off = await sql`
      UPDATE people SET active = FALSE, updated_at = NOW(),
                        profile = COALESCE(profile, '{}'::jsonb) || ${suspensionPatch({ suspended: true, at, held: true })}::jsonb
       WHERE username = ${row.username} AND active = TRUE RETURNING username`;
    if (!off.length) return "existing";
    /* As adminSetActive does: a suspension ends the sessions now, not when they expire. */
    await sql`DELETE FROM sessions WHERE username = ${row.username}`;
    await recordServiceWrite({ ...SPILL_ACTOR, action: "spillSuspendAccount", target: row.username,
      summary: "Suspended at Badger SPILL's request. Sign-in access is disabled.",
      prev: { active: true }, next: { active: false } });
    return "recorded";
  }

  /* A lift: only while the account is off because Badger SPILL asked. */
  if (!held) { await noteSuspension(row.username, { suspended: false, at, held: false }); return "existing"; }
  const on = await sql`
    UPDATE people SET active = TRUE, updated_at = NOW(),
                      profile = COALESCE(profile, '{}'::jsonb) || ${suspensionPatch({ suspended: false, at, held: false })}::jsonb
     WHERE username = ${row.username} AND active = FALSE AND profile->'spillSuspension'->>'held' = 'true' RETURNING username`;
  if (!on.length) return "existing";
  await recordServiceWrite({ ...SPILL_ACTOR, action: "spillSuspendAccount", target: row.username,
    summary: "Badger SPILL lifted the suspension it asked for. Sign-in access is restored.",
    prev: { active: false }, next: { active: true } });
  return "recorded";
}

/* ---------------- a photo a member uploaded on Badger SPILL (spillSetProfilePhoto, below) ----------------
 *
 * SPILL-PHOTO-UPLOAD-TO-CONNECT, contract §14 — his request of 17 October 2026, "I also want an option to upload a
 * profile photo yourself on the SPILL portal and have it sync with connect." One entry, one answer:
 *   notOurs   the subject is not an active account holding a SPILL label now (switched off, removed from SPILL,
 *             unknown) — the same rule spillProfilePhoto answers by, so SPILL never sets a photo it could not read back
 *   refused   the value is not an uploaded photo as this file defines one (photoUploadOf: a JPEG, PNG or WebP data URL
 *             within PHOTO_MAX_CHARS) — a link, an SVG or anything larger is never stored from here
 *   saved     stored as `photo:<username>`, the key the member's own upload writes (setPhoto, netlify/actions/content.mjs),
 *             replacing whatever photo they had, upload or link; `people.updated_at` moves as setPhoto's does, so the
 *             feed carries the new version; and the answer's `photoVersion` is the one the feed and spillProfilePhoto
 *             will now carry. One row in the change history, without the picture, so a director can see where it came from.
 * Nothing is written for refused or notOurs, and nothing but the one member's photo for saved. */
async function setSpillPhoto(x) {
  const sub = String((x && x.sub) || "").slice(0, 200);
  const row = sub ? (await sql`SELECT username, active, profile FROM people WHERE subject = ${sub}`)[0] : null;
  if (!row || !row.active || !spillLabelsSent(row.profile || {}).length) return { outcome: "notOurs", photoVersion: null };
  const dataUrl = photoUploadOf(x && x.dataUrl);
  if (!dataUrl) return { outcome: "refused", photoVersion: null };
  await writeProfilePhoto(row.username, dataUrl);
  await asMaintenance(() => sql`UPDATE people SET updated_at = NOW() WHERE username = ${row.username}`);
  /* The public website keeps its own copy of this photo; tell it the copy is stale. A dynamic
     import: public.mjs already reaches this file, so a static one would cycle. */
  try { const { noteTeamPhoto } = await import("./public.mjs"); await noteTeamPhoto(row.username); } catch { /* the photo is saved; the website's freshness window bounds the rest */ }
  await recordServiceWrite({ ...SPILL_ACTOR, action: "spillSetProfilePhoto", target: row.username,
    summary: "Profile photo uploaded on Badger SPILL." });
  return { outcome: "saved", photoVersion: photoVersionOf(dataUrl) };
}

/* ---------------- an appointment Badger SPILL has recorded (spillAppointmentUpdate, below) ----------------
 *
 * SPILL-LEADERSHIP-APPOINTMENTS, 21 November 2026 — his decision of that day to build the Connect half of
 * SPILL's Leadership Applications with the feature. When an appointment is confirmed on Badger SPILL, its
 * sync asks this site to record what the appointment changed about the person here. Roles are Connect
 * labels and stay Connect's (the architecture brief's §(c)): this action is the one signed door allowed to
 * move them for an existing person, and it moves only what an appointment is —
 *   · `title` — profile.internalTitle, the person's title as this site spells it;
 *   · `area` — a directorate id from the closed set; the Directorate label is derived from it (areaTitle),
 *     so the two are written together and can never disagree;
 *   · `roles` — an ADDITIVE delta, { add, remove } naming SPILL roles from the closed set: the same
 *     semantics as adminSavePerson's roles.spillRole delta, so an appointment confers the role it names
 *     and can never silently erase a second role the person holds;
 *   · `appointment` — the appointment itself, { status, effectiveDate, position, authority }, stored as
 *     ONE profile key replaced whole (the spillSuspension pattern), with `at`, the time SPILL recorded
 *     it, kept beside them for the staleness rule below.
 * It never writes `tier` — an appointment is not a permission change, and tier stays with adminSetTier —
 * and never `memberType`: paid or volunteer follows the appointment and the University's own approvals,
 * not this sync. It never makes a person: a subject nobody holds answers `unknown`, and account-making
 * stays with spillApplicantAccount.
 *
 * WHO IS OUT OF REMIT (spillMayNotAppoint) — the spillMayNotSuspend precedent, asked of an appointment:
 * this site's own administrators (super, webadmin) are never re-titled by a service; a person Badger SPILL
 * has never been told about — no SPILL label, no SPILL Admin, no Managing Director title, never exported —
 * is not SPILL's to appoint; and a person whose assigned directorate is another area is not SPILL's to
 * move, however real their SPILL work is: a director settles that record by hand. A director-tier person
 * whose work is SPILL's (their area is Badger SPILL, or unassigned) is exactly who senior SPILL
 * appointments name, so tier alone refuses nothing here. An account switched off is appointed the same:
 * the record lands, and the feed carries `active` back beside it, so SPILL sees the account is off.
 *
 * PER UPDATE, ONE ANSWER: `applied` (written, with `updated_at` moved, so the feed carries the new title,
 * labels and appointment back — sync is verified from that echo, never assumed); `existing` (every part
 * asked already stands as asked: nothing written, no history row); `unknown` (no person holds the
 * subject); `stale` (the appointment sent was recorded on SPILL before the one already held: nothing
 * written); `refused`, with a reason (a part named something this site does not hold — a title that is
 * not text, an area outside the closed set, a SPILL role outside the six, an appointment without a
 * status, a position or a real effective date — or the person is out of remit, or the update asked for
 * nothing). A refused update writes nothing at all: a half-applied appointment is the bug
 * adminSavePerson's refusals answer, and this door keeps the same discipline. Each applied update writes
 * one Change History row with Badger SPILL as the actor (recordServiceWrite), so a director can see where
 * an appointment came from. */
function spillMayNotAppoint(row) {
  if (row.tier === "super" || row.tier === "webadmin") return true;
  const prof = row.profile || {};
  const known = spillLabelsSent(prof).length > 0
    || holdsSpillAdminTitle(String(prof.internalTitle || "").trim()) || !!row.spill_exported_at;
  if (!known) return true;
  const area = areaOf(prof) || areaFromWord(prof.directorate);
  return !!area && area !== "spill";
}

/* The appointment as SPILL sent it, tidied to the facts this site stores, or null when what was sent is
   not an appointment this site can record: a status and a position that are text, and an effective date
   that is a real day, spelled YYYY-MM-DD. `authority` may be empty — who authorised it is SPILL's record
   to keep, and an empty one is stored as sent rather than invented here. */
function appointmentSent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const status = typeof raw.status === "string" ? clean(raw.status, 40) : "";
  const position = typeof raw.position === "string" ? clean(raw.position, 200) : "";
  const authority = typeof raw.authority === "string" ? clean(raw.authority, 200) : "";
  const day = typeof raw.effectiveDate === "string" ? raw.effectiveDate.trim() : "";
  if (!status || !position || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day) return null;
  return { status, effectiveDate: day, position, authority };
}

const refusedAppt = (reason) => ({ outcome: "refused", reason });
/* One appointment update, carried out. Returns its outcome, and a reason beside a refusal. */
async function appointOne(x) {
  const sub = String((x && x.sub) || "").slice(0, 200);
  const row = sub ? (await sql`SELECT username, subject, tier, active, spill_exported_at, profile
                                 FROM people WHERE subject = ${sub}`)[0] : null;
  if (!row) return { outcome: "unknown" };
  const prof = row.profile || {};

  /* Every part is read, and the update refused whole, before anything is written. */
  const set = {}, drop = [], prev = {}, next = {};
  let asked = false;
  if (x.title != null) {
    if (typeof x.title !== "string") return refusedAppt("title-not-text");
    const title = clean(x.title, 200);
    if (!title) return refusedAppt("title-empty");
    asked = true;
    if (title !== String(prof.internalTitle || "")) {
      /* THE MANAGING DIRECTOR LIMIT (the owner, 2 December 2026) binds this door too, as it
         binds the editor and the roster import: an appointment that would give the title to
         somebody new past the limit is refused whole, like every other refusal here. */
      if (holdsSpillAdminTitle(title) && !holdsSpillAdminTitle(prof.internalTitle)) {
        const limit = orgConfigOf(await kvGet("org_config", {})).mdLimit;
        const holders = (await sql`SELECT username FROM people WHERE active = TRUE AND username <> ${row.username}
                                    AND lower(trim(profile ->> 'internalTitle')) = 'managing director'`).length;
        if (holders >= limit) return refusedAppt("md-limit");
      }
      set.internalTitle = title; prev.internalTitle = String(prof.internalTitle || ""); next.internalTitle = title;
    }
  }
  if (x.area != null) {
    const area = areaId(x.area);
    if (!area) return refusedAppt("area-unknown");
    asked = true;
    if (area !== areaOf(prof)) { set[AREA_FIELD] = area; prev[AREA_FIELD] = areaOf(prof); next[AREA_FIELD] = area; }
    const label = areaTitle(area);
    if (label !== String(prof.directorate || "")) {
      set.directorate = label; prev.directorate = String(prof.directorate || ""); next.directorate = label;
    }
  }
  if (x.roles != null) {
    if (typeof x.roles !== "object" || Array.isArray(x.roles)) return refusedAppt("roles-not-a-delta");
    const named = (list) => spillRolesFromWord([].concat(list == null ? [] : list).map(String).join(", "));
    const add = named(x.roles.add), remove = named(x.roles.remove);
    if (add === null || remove === null) return refusedAppt("role-unknown");
    if (add.length || remove.length) {
      asked = true;
      const now = SPILL_ROLES.filter((r) => (spillRolesOf(prof).includes(r) || add.includes(r)) && !remove.includes(r)).join(", ");
      if (now !== spillRoleOf(prof)) {
        if (now) set.spillRole = now; else drop.push("spillRole");
        prev.spillRole = spillRoleOf(prof); next.spillRole = now;
      }
    }
  }
  let appt = null;
  if (x.appointment != null) {
    appt = appointmentSent(x.appointment);
    if (!appt) return refusedAppt("appointment-invalid");
    asked = true;
  }
  if (!asked) return refusedAppt("empty");
  if (x.at != null && !Number.isFinite(Date.parse(x.at))) return refusedAppt("at-invalid");
  if (spillMayNotAppoint(row)) return refusedAppt("out-of-remit");

  if (appt) {
    const held = appointmentOf(prof);
    const atMs = x.at != null ? Date.parse(x.at) : NaN;
    /* An appointment recorded on SPILL before the one already held is not applied over it. */
    if (held && held.at && Number.isFinite(atMs) && atMs < Date.parse(held.at)) return { outcome: "stale" };
    const at = Number.isFinite(atMs) ? new Date(Math.min(atMs, Date.now())).toISOString()
                                     : (held && held.at) || new Date().toISOString();
    const candidate = { ...appt, at };
    if (!held || JSON.stringify(candidate) !== JSON.stringify(held)) {
      set.appointment = candidate; prev.appointment = held; next.appointment = candidate;
    }
  }
  if (!Object.keys(set).length && !drop.length) return { outcome: "existing" };
  await sql`
    UPDATE people SET profile = (COALESCE(profile, '{}'::jsonb) - ${drop}::text[]) || ${JSON.stringify(set)}::jsonb,
                      updated_at = NOW()
     WHERE username = ${row.username}`;
  /* THE DESIGNATION FOLLOWS THE TITLE, at this door too: an appointment that moved the
     Managing Director title away from the person named as the SPILL Admin designee clears the
     designation, as the one-person editor's save does (netlify/actions/people.mjs). */
  if (set.internalTitle !== undefined && !holdsSpillAdminTitle(set.internalTitle)) {
    const rawCfg = (await kvGet("org_config", {})) || {};
    if (orgConfigOf(rawCfg).spillAdminDesignee === row.username) {
      await kvSet("org_config", { ...rawCfg, spillAdminDesignee: "" });
    }
  }
  await recordServiceWrite({ ...SPILL_ACTOR, action: "spillAppointmentUpdate", target: row.username,
    summary: appt ? `Appointment recorded from Badger SPILL: ${appt.position}, from ${appt.effectiveDate}.`
                  : "Title, directorate or SPILL roles updated from Badger SPILL.",
    prev, next });
  return { outcome: "applied" };
}

export const spillRoutes = {
  /* ---------------- sign-in, step 2: the member's own session mints a one-time code ---------------- */
  spillSsoAuthorize: {
    tier: "user",
    async run({ body, session }) {
      const clients = ssoClients();
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!ssoSecret() || !Object.keys(serviceKeys()).length || !clients[client]) return no(MSG.notSetUp());
      if (!clients[client].includes(redirect)) return no(MSG.badRequest());
      const state = String(body.state || "");
      const challenge = String(body.challenge || "");
      const nonce = String(body.nonce || "");
      if (!/^[A-Za-z0-9_-]{16,200}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
          (nonce && !/^[A-Za-z0-9_-]{8,128}$/.test(nonce))) return no(MSG.badRequest());

      const rows = await sql`SELECT username, subject, active, must_change, profile FROM people WHERE username = ${session.u}`;
      const p = rows[0];
      if (!p) return no(MSG.refused());
      const flow = newSigninFlow();
      const record = (succeeded, note) => logSignin(p.username, succeeded, note, "", null,
        { kind: "handoff", destination: "spill", method: session.m, sessionUse: "existing", stage: "prepared", flow });
      const refused = async (note, error, extra) => { await record(false, note); return no(error, extra); };
      if (!p.active) return refused("sso:inactive", MSG.refused());
      /* Generic Connect requests can reuse either eligible session. An explicit or legacy password request
         cannot reuse Google. This mode grants no account, role or confidential access. */
      /* CF-4, 21 November 2026 — a passkey session is carried as "passkey", as Connect's own
         payload carries it: it typed no Connect password, so it stands with Google's in the
         provider rule and in the must-change gate below. */
      const method = session.m === "google" ? "google" : session.m === "passkey" ? "passkey" : "password";
      if (method === "google" && !["google", "connect"].includes(String(body.provider || ""))) return refused("sso:password-required", MSG.passwordWanted(), { auth: true, password: true });
      if (method === "passkey" && String(body.provider || "") === "password") return refused("sso:password-required", MSG.passwordWanted(), { auth: true, password: true });
      /* A starting or reset password was typed by somebody else; it does not open Badger SPILL. A Google or
         passkey sign-in typed no password, so the gate is the password route's alone. */
      if (p.must_change && method === "password") return refused("sso:own-password-required", MSG.mustChange(), { mustChange: true });
      /* A SPILL role or SPILL Admin: the labels Badger SPILL receives, so an account it is handed always carries one.
         The one exception is the designated Managing Director (contract §4, the owner's ruling of
         2 December 2026): her standing on SPILL's side begins with the title and the designation,
         so she is handed over carrying both and no label - refusing her here would leave the
         ruled grant unable to sign in at all, even to see that it waits for confirmation, while
         the feed and the token exchange below use the same predicate. A Managing Director who is
         not the designee holds no grant and is refused here like anyone with no role. */
      const designee = await spillAdminDesigneeName();
      if (!spillLabelsSent(p.profile).length && !(holdsSpillAdminTitle((p.profile || {}).internalTitle) && p.username === designee))
        return refused("sso:no-role", MSG.noRole(), { noSpillRole: true });

      const code = newCode();
      /* HOUSEKEEPING, NOT AN EDIT. A sign-in is not a change a director made, and the edit log
         must not become a record of who opened Badger SPILL (iron rule 5). */
      await asMaintenance(async () => {
        await sql`DELETE FROM spill_sso_codes WHERE expires_at < NOW() - INTERVAL '1 day'`;
        await sql`
          INSERT INTO spill_sso_codes (code_hash, username, subject, client, redirect, challenge, nonce, expires_at, method, activity_flow, activity_method)
          VALUES (${codeHash(code)}, ${p.username}, ${p.subject}, ${client}, ${redirect}, ${challenge}, ${nonce},
                  NOW() + (${CODE_SECONDS} * INTERVAL '1 second'), ${method}, ${flow}, ${["password", "google", "passkey"].includes(session.m) ? session.m : ""})`;
      });
      await record(true, "sso:prepared");
      /* H-C3 (the Connect half of SPILL's H-S2), rebuilt 28 November 2026 — the code goes
         back by form_post, never in an address: the door page builds a hidden form and POSTs
         code + state to the registered callback, so the code stays out of URLs, history and
         logs. SPILL's callback has accepted the POST return since the 23 November 2026
         hardening set, and still accepts the GET return for its standalone provider. The
         public door made the same switch on 30 November 2026, once the public site's
         callback accepted the POST return too. */
      return ok({ formPost: { action: redirect, fields: { code, state } } });
    },
  },

  /* ---------------- sign-in, step 3: SPILL's server trades the code for a signed assertion ---------------- */
  spillSsoToken: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody)) || !ssoSecret()) return UNKNOWN();
      const code = String(body.code || "");
      const verifier = String(body.verifier || "");
      const client = String(body.client || "");
      const redirect = String(body.redirect || "");
      if (!code || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return no(MSG.refused());
      /* Spent in the same statement that reads it: two racing exchanges cannot both win. */
      const spent = await asMaintenance(() => sql`
        UPDATE spill_sso_codes SET used_at = NOW() WHERE code_hash = ${codeHash(code)} AND used_at IS NULL RETURNING *`);
      const c = spent[0];
      if (!c) {
        /* H-C2 — a code presented a second time is denied and raises an alert. The code row
           itself is the tombstone: rows are kept until a day past expiry (the authorize
           housekeeping), so a spent hash is recognisable as reuse rather than as unknown.
           REVOCATION, HONESTLY: the assertion minted from the first use is short-lived
           (ASSERTION_SECONDS) and stateless — Connect holds no session or assertion id for
           it, so there is nothing here to invalidate; revocation is this denial, the alert
           a director sees, and the first assertion's own five-minute expiry. No code value
           is logged or recorded — the alert names the account and the door, never the code. */
        const seen = await sql`SELECT username, used_at FROM spill_sso_codes WHERE code_hash = ${codeHash(code)}`;
        if (seen.length && seen[0].used_at) {
          console.warn("spill sso: a sign-in code was presented a second time and refused");
          await alertProblem("spillSsoToken", seen[0].username,
            "A Badger SPILL sign-in code was presented a second time and refused. Any assertion from its first use is short-lived and expires on its own; no new assertion was minted.");
        }
        return no(MSG.refused());
      }
      const record = (succeeded, note) => logSignin(c.username, succeeded, note, "", null,
        { kind: "handoff", destination: "spill", method: c.activity_method, sessionUse: "existing", stage: "exchanged", flow: c.activity_flow });
      const refused = async (note) => { await record(false, note); return no(MSG.refused()); };
      if (c.client !== client || c.redirect !== redirect ||
          sha256B64u(verifier) !== c.challenge) return refused("sso:request-mismatch");
      if (new Date(c.expires_at) <= new Date()) return refused("sso:expired");
      /* GOOGLE-SIGNIN — a code minted from a Google session is worth nothing once Google is switched off.
         CF-4 — a passkey code is carried as "passkey" into the assertion, like Google's. */
      const method = c.method === "google" ? "google" : c.method === "passkey" ? "passkey" : "password";
      if (method === "google" && !(await googleAvailable())) return refused("sso:google-disabled");
      const rows = await sql`SELECT username, subject, name, active, must_change, profile, exit_kind, updated_at FROM people WHERE username = ${c.username}`;
      const p = rows[0];
      if (!p || p.subject !== c.subject) return refused("sso:account-unavailable");
      /* CF-6, 21 November 2026 — the person is re-checked at the trade, as the public door
         has always re-checked: an account deactivated, put under must-change on the
         password route, or stripped of its SPILL standing since the code was minted gets
         no assertion, however fresh the code is. The standing predicate is the authorize
         step's own (labels, or the designated Managing Director's title). */
      if (!p.active) return refused("sso:inactive");
      if (p.must_change && method === "password") return refused("sso:own-password-required");
      const designee = await spillAdminDesigneeName();
      if (!spillLabelsSent(p.profile).length && !(holdsSpillAdminTitle((p.profile || {}).internalTitle) && p.username === designee))
        return refused("sso:no-role");
      const person = projectPerson(p, (await aliasesFor([p.username])).get(p.username), (await photosFor([p.username])).get(p.username),
                                   (await policiesFor([p.username])).get(p.username), designee);
      const iat = Math.floor(Date.now() / 1000);
      let issuer = String(process.env.SPILL_SSO_ISSUER || "");
      if (!issuer) { try { issuer = new URL(req.url).origin; } catch { issuer = ""; } }
      const assertion = {
        v: 1, iss: issuer, aud: client, iat, exp: iat + ASSERTION_SECONDS, nonce: c.nonce || "",
        sub: person.sub, email: person.email, aliases: person.aliases, name: person.name,
        preferredName: person.preferredName, pronouns: person.pronouns, active: person.active,
        spillRoles: person.spillRoles, profileVersion: person.updatedAt, photoVersion: person.photoVersion,
        spillAiPolicy: person.spillAiPolicy, spillAdminDesignee: person.spillAdminDesignee === true,
        ...(person.title ? { title: person.title } : {}),
        ...(person.exitKind ? { exitKind: person.exitKind } : {}),
        ...(person.appointment ? { appointment: person.appointment } : {}),
        // The actual session method is signed; the generic request mode is never an assertion method.
        method,
      };
      if (person.spillRoles.length || person.spillAdminDesignee) await markExported([p.username]);
      await record(true, "sso:exchanged");
      return ok({ assertion, sig: signAssertion(assertion) });
    },
  },

  /* ---------------- revalidation: is this account still active? ---------------- */
  spillAccountStatus: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const subjects = [...new Set((Array.isArray(body.subjects) ? body.subjects : []).map(String))].slice(0, STATUS_MAX);
      const rows = subjects.length
        ? await sql`SELECT username, subject, name, active, profile, exit_kind, updated_at FROM people WHERE subject = ANY(${subjects})`
        : [];
      const aliases = await aliasesFor(rows.map((r) => r.username));
      const photos = await photosFor(rows.map((r) => r.username));
      const policies = await policiesFor(rows.map((r) => r.username));
      const designee = await spillAdminDesigneeName();
      const bySub = new Map(rows.map((r) => [r.subject, projectPerson(r, aliases.get(r.username), photos.get(r.username),
                                                                     policies.get(r.username), designee)]));
      const people = subjects.map((s) => {
        const p = bySub.get(s);
        if (!p) return { sub: s, active: false, gone: true, removedFromSpill: true, spillRoles: [], photoVersion: null,
                         spillAiPolicy: null, spillAdminDesignee: false };
        return { sub: p.sub, active: p.active, email: p.email, aliases: p.aliases, name: p.name,
                 preferredName: p.preferredName, pronouns: p.pronouns, spillRoles: p.spillRoles,
                 spillAdminDesignee: p.spillAdminDesignee === true,
                 removedFromSpill: p.removedFromSpill, profileVersion: p.updatedAt, photoVersion: p.photoVersion,
                 spillAiPolicy: p.spillAiPolicy, ...(p.title ? { title: p.title } : {}),
                 ...(p.appointment ? { appointment: p.appointment } : {}),
                 ...(p.exitKind ? { exitKind: p.exitKind } : {}) };
      });
      return ok({ asOf: new Date().toISOString(), people });
    },
  },

  /* ---------------- the account feed: one roster, read by SPILL, never uploaded twice ---------------- */
  spillAccountFeed: {
    tier: "public",
    /* THE HOURLY PULL, ANSWERED QUIETLY (11 December 2026, the timer-door audit),
       and refused quietly while its sync is off (10 December 2026, sync-off.mjs).
       SPILL's worker pulls this feed at most hourly (its freshness gate), and this
       door had no quiet handler: every pull paid the spending ceiling's minute
       upsert in dispatch, spent its nonce in the database, and read the roster,
       changed or not — an hourly wake with writes in it. The signature is proved
       first (spillSigned, which spends nothing); while the sync is off the refusal
       answers ahead of the ceiling, whose minute count is itself a database upsert.
       While the sync is on, a note keyed by the cursor, the page size and the
       capabilities asked for — left only by a pull that found nobody to hand over —
       answers the same pull again ahead of the ceiling, its nonce unspent, exactly
       as the form sync's settled batch is. Any write anywhere spoils it, so a
       changed roster always reads live; a pull that hands people over leaves no
       note, so a retry of that cursor reads live too. */
    async quiet({ body, req, rawBody, deploy, token }) {
      if (!body || !req || rawBody == null || !spillSigned(req, rawBody)) return null;
      if (syncOff("identity")) return UNKNOWN();
      const mark = await cleanMark("spill-feed", feedNoteKey(body), deploy, token);
      return mark && mark.reply ? ok(mark.reply) : null;
    },
    async run({ body, req, rawBody, quiet }) {
      /* OFF (sync-off.mjs, 10 December 2026): answered exactly as an unverified
       * caller is, and first, before the caller's nonce is spent: spending it is
       * a database write, and a sync that is off makes none. SPILL keeps the
       * roster it already has. The doors around this one stay open: sign-in reads
       * the roster live at the moment a person signs in, spillAccountStatus
       * revalidates a person signing in, and the write-backs move only when a
       * person in SPILL does something. */
      if (syncOff("identity")) return UNKNOWN();
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const limit = Math.min(FEED_MAX, Math.max(1, Number(body.limit) || FEED_MAX));
      const cur = parseCursor(body.since);
      /* SPILL Admin is not in the role cell (SPILL-ADMIN), so the query asks for its holder by its own key.
         A Managing Director is asked for by title for the same reason (contract §4): the title puts
         them among the candidates, and the per-row filter below decides — only the designated one
         is SPILL's business by title, plus anyone SPILL was already told about. */
      const live = await sql`
        SELECT username, subject, name, active, profile, exit_kind, updated_at, spill_exported_at,
               to_char(updated_at AT TIME ZONE 'UTC', ${TS.slice(1, -1)}) AS ts
          FROM people
         WHERE ((COALESCE(profile ->> 'spillRole', '') <> '') OR (profile ->> 'spillAdmin') = 'true'
                OR lower(trim(profile ->> 'internalTitle')) = 'managing director'
                OR spill_exported_at IS NOT NULL)
           AND (updated_at, 'p:' || username) > (${cur.ts}::timestamptz, ${cur.key})
         ORDER BY updated_at, username
         LIMIT ${limit + 1}`;
      const gone = await sql`
        SELECT subject, username, deleted_at, to_char(deleted_at AT TIME ZONE 'UTC', ${TS.slice(1, -1)}) AS ts
          FROM spill_subject_tombstones
         WHERE (deleted_at, 't:' || subject) > (${cur.ts}::timestamptz, ${cur.key})
         ORDER BY deleted_at, subject
         LIMIT ${limit + 1}`;
      const aliases = await aliasesFor(live.map((r) => r.username));
      const photos = await photosFor(live.map((r) => r.username));
      const policies = await policiesFor(live.map((r) => r.username));
      const designee = await spillAdminDesigneeName();
      const revisions = Array.isArray(body.capabilities) && body.capabilities.includes(POLICY_REVISIONS)
        ? await policyRevisionsFor(live.map((r) => r.username)) : null;
      const merged = [
        ...live.map((r) => ({ ts: r.ts, key: `p:${r.username}`, row: r })),
        ...gone.map((g) => ({ ts: g.ts, key: `t:${g.subject}`, gone: g })),
      ].sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      const page = merged.slice(0, limit);
      const people = [];
      const exported = [];
      for (const e of page) {
        if (e.gone) {
          people.push({ sub: e.gone.subject, email: e.gone.username, aliases: [], name: "", preferredName: "", pronouns: "",
                        active: false, gone: true, spillRoles: [], updatedAt: iso(e.gone.deleted_at), removedFromSpill: true,
                        photoVersion: null, spillAiPolicy: null, spillAdminDesignee: false });
          continue;
        }
        const p = projectPerson(e.row, aliases.get(e.row.username), photos.get(e.row.username), policies.get(e.row.username), designee);
        /* A cell that names no role SPILL recognises, on somebody SPILL has never been told about,
           is not SPILL's business. The designated Managing Director with neither is SPILL's
           business by the designation (contract §4), and is marked exported like a role holder,
           so a later loss of the title or the designation is reported the way a loss of role
           is. A Managing Director who is not the designee and holds no label is not exported —
           but one SPILL already knows (exported earlier, when designated) still crosses, so the
           record that ends the designation reaches SPILL. */
        if (!p.spillRoles.length && !e.row.spill_exported_at && !p.spillAdminDesignee) continue;
        if (p.spillRoles.length || p.spillAdminDesignee) exported.push(e.row.username);
        people.push(revisions ? { ...p, spillAiPolicyRevision: revisions.get(e.row.username) || null } : p);
      }
      await markExported(exported);
      const last = page[page.length - 1];
      const reply = { schema: 1, cursor: last ? `${last.ts}|${last.key}` : String(body.since || ""), more: merged.length > limit, people };
      if (!people.length && quiet && quiet.token !== undefined) {
        await markClean("spill-feed", feedNoteKey(body), quiet.token, quiet.deploy, { reply });
      }
      return ok(reply);
    },
  },

  /* Own checklist only: the authenticated current account selects its permanent subject. */
  spillOwnForms: {
    tier: "user",
    async run({ body, session }) {
      if (Object.keys(body || {}).some((k) => k !== "action" && k !== "token")) return no(fmt("srv:spill:forms-own-only", "Open your own SPILL forms from your account."));
      return ok(await ownFormSummary(session.u));
    },
  },

  /* ---------------- readiness write-back and separate private own-forms metadata ---------------- */
  spillReadinessUpdate: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const updates = (Array.isArray(body.updates) ? body.updates : []).slice(0, READINESS_MAX);
      let applied = 0;
      const unknown = [];
      const forms = { applied: 0, refused: 0, stale: 0, older: 0, unknown: 0 };
      for (const u of updates) {
        const sub = String((u && u.sub) || "");
        const status = String((u && u.status) || "");
        if (!sub || !/^[a-z_]{1,40}$/.test(status)) { if (sub) unknown.push(sub); continue; }
        if (Object.hasOwn(u, "formsSummary")) {
          const outcome = await storeFormSummary(sub, u.formsSummary);
          forms[outcome]++;
        }
        const value = {
          status,
          label: String(u.label || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 120),
          programYear: /^\d{4}-\d{2}$/.test(String(u.programYear || "")) ? String(u.programYear) : "",
          /* SPILL-STATUS — the permanent supporter ID (contract 2026-10-09.2, §5): "`#` and four to six digits, or `null`
             until SPILL activates them … Anything else in the field is stored as `null`." Shown read-only, never typed here. */
          ssid: /^#\d{4,6}$/.test(String(u.ssid || "")) ? String(u.ssid) : null,
          updatedAt: Number.isFinite(Date.parse(u.updatedAt)) ? new Date(u.updatedAt).toISOString() : new Date().toISOString(),
        };
        /* No `updated_at` bump: this field is display only, and bumping it would feed the person
           straight back to SPILL. It never creates a row and touches no other key — but one: the
           first "active" takes `spillUnlisted` off an account SPILL made, so they appear on People
           from then on (isSpillUnlisted, netlify/lib/store.mjs). Only the first: any later status,
           "inactive" and "none" included, leaves them where they are, which is Badger SPILL's own
           preference in the exchange item and the simpler rule. Removing a key nobody holds is no
           change. */
        const r = await asMaintenance(() => sql`
          UPDATE people SET profile = jsonb_set(COALESCE(profile, '{}'::jsonb), '{spillStatus}', ${JSON.stringify(value)}::jsonb, true)
                                      - ${status === "active" ? ["spillUnlisted"] : []}::text[]
           WHERE subject = ${sub} RETURNING username`);
        if (r.length) applied++; else unknown.push(sub);
      }
      return ok({ applied, unknown, forms });
    },
  },

  /* ---------------- an agreement to the Badger SPILL AI Policy, made on Badger SPILL ----------------
     SPILL-AI-POLICY-ACCEPTANCE, 10 October 2026, contract §12: "set it up where if you agree on SPILL it also clears it
     on the intranet". One document only. Any other id answers `refused` before anything is read, so Badger SPILL can
     never sign the privacy notice or the AI Use Policy for anyone. The member is found by their opaque subject
     (`unknown` when nobody holds it); the version and the hash must be the ones current here (`stale` otherwise); then
     recordSpillAcceptance() writes the acceptance row (netlify/lib/notice.mjs), or answers `existing` when the member
     already holds that agreement. Their Badger SPILL AI Policy requirement then reads done through its own
     `completeFrom: { notice: "spill-ai-use" }`, and its training points are paid at once, dated the day they agreed
     there — his answer of 16 Oct 2026, "Pay as soon as it arrives": the same reward step Connect's own button runs
     (syncTrainingRewards, netlify/actions/training.mjs), best effort, so a reward that fails never fails the
     agreement. Nothing else is written or granted: no role, no account.
     `acceptedAt` is kept as sent, never later than now; one that is missing or unreadable is recorded as now. */
  spillPolicyAcceptance: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const items = (Array.isArray(body.acceptances) ? body.acceptances : []).slice(0, POLICY_MAX);
      const ours = items.filter((x) => x && x.docId === SPILL_POLICY_DOC);
      const subs = [...new Set(ours.map((x) => String(x.sub || "")).filter(Boolean))];
      const rows = subs.length ? await sql`SELECT username, subject FROM people WHERE subject = ANY(${subs})` : [];
      const userOf = new Map(rows.map((r) => [r.subject, r.username]));
      const current = userOf.size ? await currentNotice(SPILL_POLICY_DOC) : null;
      const results = [];
      for (const x of items) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        const sub = String((x && x.sub) || "");
        let outcome, reason = "";
        if (!x || x.docId !== SPILL_POLICY_DOC) outcome = "refused";
        else if (!userOf.has(sub)) outcome = "unknown";
        else if (x.kind === "recorded-evidence") {
          /* An agreement SPILL already recorded, delivered with its original facts (recordSpillEvidence). Every fact is
             checked as sent and none is replaced: a time is refused, not clamped. */
          const at = typeof x.acceptedAt === "string" && ISO_UTC.test(x.acceptedAt) ? Date.parse(x.acceptedAt) : NaN;
          if (!ref) [outcome, reason] = ["refused", "ref-missing"];
          else if (typeof x.version !== "string" || !x.version || x.version.length > 20) [outcome, reason] = ["refused", "version-invalid"];
          else if (typeof x.sha256 !== "string" || !HEX64.test(x.sha256)) [outcome, reason] = ["refused", "sha256-invalid"];
          else if (!Number.isFinite(at)) [outcome, reason] = ["refused", "accepted-at-invalid"];
          else if (at > Date.now() + POLICY_FUTURE_SECONDS * 1000) [outcome, reason] = ["refused", "accepted-at-future"];
          else {
            outcome = await recordSpillEvidence({ username: userOf.get(sub), version: x.version, sha256: x.sha256,
                                                  acceptedAt: new Date(at).toISOString(), ref });
            if (outcome === "ref-reused") [outcome, reason] = ["refused", "ref-reused"];
            if (outcome === "recorded") await trainingRewardsAfter(userOf.get(sub));
          }
        } else {
          const at = Date.parse(x.acceptedAt);
          const acceptedAt = new Date(Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now()).toISOString();
          outcome = await recordSpillAcceptance({ username: userOf.get(sub), docId: SPILL_POLICY_DOC,
                                                  version: x.version, sha256: x.sha256, acceptedAt, current });
          if (outcome === "recorded") await trainingRewardsAfter(userOf.get(sub));
        }
        results.push(reason ? { ref, outcome, reason } : { ref, outcome });
      }
      return ok({ results });
    },
  },

  /* ---------------- an applicant's profile answers, sent again after the account exists ----------------
     SPILL-PROFILE-UPDATE, 23 November 2026 (the onboarding port; Nicholas's ruling that a form finished
     or corrected after the account exists re-sends, and the newer answer replaces the older one here).
     The same answers account creation carries (applicantAnswers — the nine own-words keys and, from
     this build, the Wiscard answer), plus pronouns beside them as at creation. applyProfileUpdate,
     above, holds the rule: newest wins, a link the member set themselves is never replaced, an
     inactive account is answered `inactive` and written nothing. */
  spillProfileUpdate: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const results = [];
      for (const x of (Array.isArray(body.updates) ? body.updates : []).slice(0, POLICY_MAX)) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        results.push({ ref, ...(await applyProfileUpdate(x)) });
      }
      return ok({ results });
    },
  },

  /* ---------------- the Volunteer Agreement, agreed on Badger SPILL, recorded here ----------------
     23 November 2026 (the onboarding port; his ruling that every agreement is recorded in Connect as
     a dated acceptance). applyAgreementAcceptance, above, holds the rule and says why this document
     is not checked against words held here: SPILL's portal owns the agreement's text. One document
     only — the id is fixed in this file and cannot be named by the caller. */
  spillAgreementAcceptance: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const results = [];
      for (const x of (Array.isArray(body.acceptances) ? body.acceptances : []).slice(0, POLICY_MAX)) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        results.push({ ref, ...(await applyAgreementAcceptance(x)) });
      }
      return ok({ results });
    },
  },

  /* ---------------- the Badger SPILL AI Policy's words, one revision at a time (contract §12, policy-revisions-v1) ----------------
     Badger SPILL asks for the current revision, or for one it already knows by its hash. The answer carries the stored body
     exactly as saved here, its SHA-256 over those UTF-8 bytes, the version, when it was saved and whether it was marked
     material, and the current version, hash and order beside it, so SPILL can tell whether what it holds is behind.
     Only `spill-ai-use`; no other document can be named. `adoption` is `unknown` because nothing here records one. A
     revision this site does not hold answers `unknownRevision` — the words a same-version correction replaced are
     not held either, because an ordinary save under the 28 November 2026 ruling writes over them; a body over the
     limit is refused whole. Writes nothing but the order record, which a read may advance (currentNoticeOrder). */
  spillPolicyDocument: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      if (body.docId != null && body.docId !== SPILL_POLICY_DOC) return no(fmt("srv:spill:policy-doc", "Unable to Load. Only the Badger SPILL AI Policy can be asked for."));
      if (body.revision != null && !(typeof body.revision === "string" && HEX64.test(body.revision))) {
        return no(fmt("srv:spill:policy-revision", "Unable to Load. A revision is a 64-character SHA-256."));
      }
      const { current, sourceOrder } = await currentNoticeOrder(SPILL_POLICY_DOC);
      const want = body.revision || current.sha256;
      let rev = await noticeRevision(SPILL_POLICY_DOC, want);
      /* The current words before anything was ever saved come from the shipped copy, which has no row yet. */
      if (!rev && want === current.sha256) rev = { version: current.version, body: current.body, material: null, mintedAt: null,
        sha256: crypto.createHash("sha256").update(current.body, "utf8").digest("hex"), storedSha256: current.sha256 };
      if (!rev) return { ok: false, unknownRevision: true, revision: want, error: fmt("srv:spill:policy-unknown", "Unable to Load. That revision is not held here.") };
      if (rev.sha256 !== rev.storedSha256) return no(fmt("srv:spill:policy-integrity", "Unable to Load. The stored words do not match their hash."));
      if (Buffer.byteLength(rev.body, "utf8") > POLICY_BODY_MAX) return no(fmt("srv:spill:policy-large", "Unable to Load. The policy is larger than the feed allows."));
      return ok({ schema: 1, capability: POLICY_REVISIONS, bodyFormat: "connect-notice-json-v1", docId: SPILL_POLICY_DOC,
        revisionId: rev.sha256, version: rev.version, body: rev.body, sha256: rev.sha256,
        mintedAt: rev.mintedAt, material: rev.material,
        current: { version: current.version, sha256: current.sha256, sourceOrder },
        adoption: { status: "unknown" } });
    },
  },

  /* ---------------- a Student Supporter suspended on Badger SPILL, or that suspension lifted ----------------
     CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11, contract §13. The owner, 11 October 2026: suspending someone's
     Student Supporter account "will suspend their intranet account". Membership suspends on Badger SPILL, which ends the
     person's access there at once and sends the change here with its five-minute sync.
     `suspended: true` switches the account off exactly as a director's Suspend does — the same `active`, every session
     ended — and marks it as asked for by Badger SPILL: profile.spillSuspension = { suspended, at, held: true }.
     `suspended: false` switches it back on only while that mark says the suspension is SPILL's. A director who has since
     reactivated the account, or pressed Suspend on it, has made it theirs (migration 029's trigger, and adminSetActive),
     and SPILL's lift then answers `existing` and changes nothing.
     Per change: `unknown` when nobody holds the subject; `refused` when `suspended` is not true or false, `at` is not a
     time, or a suspension names an account that does more here than SPILL manages (spillMayNotSuspend, above);
     `existing` when that change or a later one is already held, or the account is already as asked; otherwise
     `recorded`. SPILL marks only `recorded` and `existing` done and sends the rest again with the next sync.
     It never creates a person and never changes a role. `at` is kept as sent, never later than now. A recorded change
     bumps `updated_at`, so the account feed (§4) carries the new `active` back to SPILL, and writes one Change History
     row with Badger SPILL as the actor. The reason SPILL holds never crosses. */
  spillSuspendAccount: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const changes = (Array.isArray(body.changes) ? body.changes : []).slice(0, SUSPEND_MAX);
      const results = [];
      for (const x of changes) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        results.push({ ref, outcome: await suspendOne(x) });
      }
      return ok({ results });
    },
  },

  /* ---------------- an appointment Badger SPILL has recorded for one of its own people ----------------
     SPILL-LEADERSHIP-APPOINTMENTS, 21 November 2026. `updates: [{ ref, sub, title?, area?, roles?,
     appointment?, at? }]`, at most APPOINTMENT_MAX, each answered `{ ref, outcome }` in the order sent,
     with a `reason` beside a refusal (appointOne, above, says what each part may carry and what each
     outcome means). SPILL marks only `applied` and `existing` done; an `unknown`, `stale` or `refused`
     answer is information its sync surfaces, never a change half made here. */
  spillAppointmentUpdate: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const updates = (Array.isArray(body.updates) ? body.updates : []).slice(0, APPOINTMENT_MAX);
      const results = [];
      for (const x of updates) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        const r = await appointOne(x);
        results.push(r.reason ? { ref, outcome: r.outcome, reason: r.reason } : { ref, outcome: r.outcome });
      }
      return ok({ results });
    },
  },

  /* ---------------- a SPILL member's profile photo, asked for when its version moved ----------------
     PHOTO-SPILL, contract §14 — his request of 16 October 2026, "sync Badger Connect profile photos to Badger SPILL".
     At most PHOTO_SUBS_MAX subjects; one answer for each subject asked, in the order asked: `{ sub, version, dataUrl,
     url }`. `version` is the value the feed carries (photoVersionOf, above). For an uploaded photo `dataUrl` is the
     stored picture exactly as this site holds it and `url` is null; for a photo added as a link (his request of
     17 October 2026, "I need Badger SPILL to be able to read links from Connect for photos") `url` is the link exactly
     as stored and `dataUrl` is null; Badger SPILL keeps that link and never fetches it, and its portal shows the
     picture straight from the link in the staff member's browser (photoLinkOf, above). All three are null when the member has no
     photo, when the stored value is neither kind, or when the subject is not an active account holding a SPILL label
     now (inactive, removed from SPILL, unknown), so it never hands over anyone else's picture or link.
     It reads the people row and the photo, and writes nothing — not even `spill_exported_at`. */
  spillProfilePhoto: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const subs = [...new Set((Array.isArray(body.subs) ? body.subs : []).map((x) => String(x).slice(0, 200)))]
        .slice(0, PHOTO_SUBS_MAX);
      const rows = subs.length
        ? await sql`SELECT username, subject, active, profile FROM people WHERE subject = ANY(${subs})`
        : [];
      const held = rows.filter((r) => r.active && spillLabelsSent(r.profile || {}).length);
      const photos = await photosFor(held.map((r) => r.username));
      const bySub = new Map(held.map((r) => [r.subject, photos.get(r.username)]));
      const out = subs.map((sub) => {
        const value = bySub.get(sub);
        const version = photoVersionOf(value);
        const url = version ? photoLinkOf(value) : null;
        return { sub, version, dataUrl: version && !url ? value : null, url };
      });
      return ok({ photos: out });
    },
  },

  /* ---------------- a photo a member uploaded on Badger SPILL, made their photo here ----------------
     SPILL-PHOTO-UPLOAD-TO-CONNECT, contract §14. `photos: [{ ref, sub, dataUrl }]`, at most PHOTO_SETS_MAX, each
     answered `{ ref, outcome, photoVersion }` in the order sent (setSpillPhoto, above, says what each outcome means). */
  spillSetProfilePhoto: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const results = [];
      for (const x of (Array.isArray(body.photos) ? body.photos : []).slice(0, PHOTO_SETS_MAX)) {
        const ref = String((x && x.ref != null) ? x.ref : "").slice(0, 100);
        results.push({ ref, ...(await setSpillPhoto(x)) });
      }
      return ok({ results });
    },
  },

  /* ---------------- the approved resource catalog ---------------- */
  spillResourceExport: {
    tier: "public",
    /* Answered quietly when SPILL already holds this catalogue (11 December
       2026, the timer-door audit): the hourly refresh names the version it
       holds, and a run leaves the unchanged answer noted under that version,
       so the same refresh again costs no statement and spends no nonce. A
       catalogue change is a write and spoils the note, so a changed
       catalogue always reads live. */
    async quiet({ body, req, rawBody, deploy, token }) {
      if (!body || !body.since || !req || rawBody == null || !spillSigned(req, rawBody)) return null;
      const mark = await cleanMark("spill-resources", String(body.since), deploy, token);
      return mark && mark.reply ? ok(mark.reply) : null;
    },
    async run({ body, req, rawBody, quiet }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      /* SETUP (Phase 3): a closed instance serves nothing to the paired sites — gated
       * here, after the signature check, so an unverified caller still gets the parity
       * answer and only a verified one learns the instance is not open. */
      if (!(await instanceLive())) return no(fmt("srv:setup:not-open", SETUP_NOT_OPEN), { setup: true });
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      /* `hidden` is a DISPLAY flag on this site, not an approval: a hidden record is never exported,
         and an unlisted one is never exported either. Both are dropped BEFORE anything is counted. */
      const resources = [];
      for (const it of cat.items || []) {
        if (!it || !approved.has(String(it.id)) || it.hidden) continue;
        /* EXPLORE-X: only an approved record leaves, whatever the publication says — a
           pending or retired row is dropped here even if its id was ticked. */
        if (it.approvalStatus && it.approvalStatus !== "approved") continue;
        const r = projectResource(it);
        if (!r.name) continue;
        r.revision = sha256Hex(canonicalJson(r));
        resources.push(r);
      }
      resources.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const catalogVersion = sha256Hex(canonicalJson(resources));
      const unchanged = !!body.since && String(body.since) === catalogVersion;
      const reply = {
        schema: 1, catalogVersion, sourceUpdatedAt: cat.sourceUpdatedAt,
        publication: { version: pub.version, updatedAt: pub.updatedAt, updatedBy: pub.updatedBy, count: resources.length, approved: pub.approvedIds.length },
        unchanged,
        ...(unchanged ? {} : { resources }),
      };
      if (quiet && quiet.token !== undefined) {
        await markClean("spill-resources", catalogVersion, quiet.token, quiet.deploy,
                        { reply: { ...reply, unchanged: true, resources: undefined } });
      }
      return ok(reply);
    },
  },

  spillTrainingEvents: {
    tier: "public",
    /* Answered quietly when SPILL already holds this list, as the resource
       export above is (11 December 2026, the timer-door audit). The note is
       never trusted past Madison midnight: the list and the reply's own
       `today` turn on the date alone, with no write to spoil the note. */
    async quiet({ body, req, rawBody, deploy, token }) {
      if (!body || !body.since || !req || rawBody == null || !spillSigned(req, rawBody)) return null;
      const mark = await cleanMark("spill-training", String(body.since), deploy, token);
      return mark && mark.reply ? ok(mark.reply) : null;
    },
    async run({ body, req, rawBody, quiet }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const today = DAY_FMT.format(new Date());
      const events = [];
      for (const e of await readEvents()) {
        if (!e || e.spill !== true || !memberSeesEvent(e, today)) continue;
        if (String(e.endDate || e.date || "") < today) continue;
        const p = projectTrainingEvent(e);
        if (p.id && p.name && p.date) events.push(p);
      }
      const at = (x) => `${x.date} ${x.start || "00:00"}`;
      events.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : a.id < b.id ? -1 : 1));
      const list = events.slice(0, EVENTS_MAX);
      const version = sha256Hex(canonicalJson(list));
      const unchanged = !!body.since && String(body.since) === version;
      const reply = { schema: 1, version, tz: TZ, today, unchanged, ...(unchanged ? {} : { events: list }) };
      if (quiet && quiet.token !== undefined) {
        const [y, m, d] = today.split("-").map(Number);
        const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
        const midnight = Date.parse(evInstant(tomorrow, "00:00"));
        await markClean("spill-training", version, quiet.token, quiet.deploy,
                        { reply: { ...reply, unchanged: true, events: undefined },
                          /* On the notes' clock, as cleanMark reads it: the span
                             until Madison midnight, from the moment noted. */
                          nextDue: Number.isFinite(midnight) ? quietNow() + (midnight - Date.now()) : null });
      }
      return ok(reply);
    },
  },

  /* ---------------- an account for an applicant who finished onboarding ---------------- */
  spillApplicantAccount: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      /* SETUP (Phase 3): no account is created on a closed instance, by a door or
       * otherwise — the first roster is the operator's import, inside. Gated after the
       * signature check, for the parity reason at spillResourceExport. */
      if (!(await instanceLive())) return no(fmt("srv:setup:not-open", SETUP_NOT_OPEN), { setup: true });
      const email = String(body.email || "").trim().toLowerCase();
      if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return no(MSG.badAccount());
      const name = clean(body.name, 120);
      const pronouns = clean(body.pronouns, 40);
      const applicant = /^AP-[A-Z0-9]{4,16}$/.test(String(body.applicant || "")) ? String(body.applicant) : "";
      const answers = applicantAnswers(body.profile);

      /* An alias is the same account (resolveUsername, netlify/lib/auth.mjs): one person, one record. */
      let p = await personRow(await resolveUsername(email));
      if (p && !p.active) return ok({ outcome: "inactive" });
      if (p) {
        const patch = blankAnswers(p.profile, answers);
        if (!spillRolesOf(p.profile).length) patch.spillRole = SPILL_SUPPORTER;
        if (await addToProfile(p.username, patch)) p = await personRow(p.username);
        await markExported([p.username]);
        return ok({ outcome: "existing", person: projectPerson(p, (await aliasesFor([p.username])).get(p.username),
                                                               (await photosFor([p.username])).get(p.username),
                                                               (await policiesFor([p.username])).get(p.username),
                                                               await spillAdminDesigneeName()) });
      }
      /* THIS SITE'S OWN DEFAULTS FOR A NEW SUPPORTER, on `created` only. The owner, 11 October 2026 (exchange item
         CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11): "Level: Volunteer, Role: SPILL Student Supporter,
         Directorate: Badger SPILL". Each is a value the roster already takes (netlify/lib/fields.mjs): Role level
         "Volunteer"; Internal title, which the person page shows as Role, "SPILL Student Supporter"; and Directorate
         "Badger SPILL", with the assignment the roster upload makes for that exact title and migration 028 gave every
         supporter already on the roster (`area`: it grants a member nothing, and the training rule reads it). An existing
         account keeps its own, as it keeps its roles. `spillUnlisted` keeps the account off People until Badger SPILL
         activates them, and nothing else (isSpillUnlisted, netlify/lib/store.mjs). */
      const profile = { ...answers, spillRole: SPILL_SUPPORTER, ...(pronouns ? { pronouns } : {}),
                        roleLevel: "Volunteer", internalTitle: SPILL_SUPPORTER, directorate: areaTitle("spill"),
                        [AREA_FIELD]: "spill", spillUnlisted: true };
      const made = await sql`
        INSERT INTO people (username, name, tier, active, must_change, profile, updated_at)
        VALUES (${email}, ${name}, 'member', TRUE, TRUE, ${JSON.stringify(profile)}::jsonb, NOW())
        ON CONFLICT (username) DO NOTHING RETURNING username`;
      if (!made.length) {
        /* Made a moment ago by a second request for the same person: answer as for an existing one. */
        p = await personRow(email);
        if (!p || !p.active) return ok({ outcome: "inactive" });
        if (await addToProfile(p.username, blankAnswers(p.profile, answers))) p = await personRow(email);
        return ok({ outcome: "existing", person: projectPerson(p, [], undefined, undefined, await spillAdminDesigneeName()) });
      }
      await sql`INSERT INTO spill_accounts_made (username, applicant) VALUES (${email}, ${applicant}) ON CONFLICT (username) DO NOTHING`;
      await markExported([email]);
      return ok({ outcome: "created", person: projectPerson(await personRow(email), [], undefined, undefined, await spillAdminDesigneeName()) });
    },
  },

  /* ---------------- a one-time link to choose the first password ---------------- */
  spillAccountSetupLink: {
    tier: "public",
    async run({ body, req, rawBody }) {
      if (!(await verifySpillCall(req, rawBody))) return UNKNOWN();
      const sub = String(body.sub || "");
      const rows = sub ? await sql`
        SELECT p.username, p.active, m.username AS made
          FROM people p LEFT JOIN spill_accounts_made m ON m.username = p.username
         WHERE p.subject = ${sub}` : [];
      const p = rows[0];
      if (!p || !p.active || !p.made) return ok({ notOurs: true });
      const own = await sql`SELECT 1 FROM credentials WHERE username = ${p.username} AND kind = 'own' LIMIT 1`;
      if (own.length) return ok({ ready: true });
      const portal = spillPortal(body.returnTo);
      const token = newCode();
      await asMaintenance(async () => {
        await sql`DELETE FROM spill_setup_links WHERE expires_at < NOW() - INTERVAL '1 day'`;
        await sql`
          INSERT INTO spill_setup_links (token_hash, username, return_to, expires_at)
          VALUES (${setupHash(token)}, ${p.username}, ${portal}, NOW() + (${SETUP_LINK_MINUTES} * INTERVAL '1 minute'))`;
      });
      let origin = String(process.env.SPILL_SSO_ISSUER || "");
      if (!origin) { try { origin = new URL(req.url).origin; } catch { origin = ""; } }
      /* The token rides in the FRAGMENT, which never reaches a server log or a Referer header. */
      return ok({ url: `${origin}/spill-welcome.html#t=${token}`, expiresAt: new Date(Date.now() + SETUP_LINK_MINUTES * 60000).toISOString() });
    },
  },

  /* ---------------- the set-up page: who is this for, then the password ----------------
     Called by repo/spill-welcome.html with no session (the person has never signed in). The token is
     the whole credential: 256 random bits, stored only as a hash, two hours to live, spent in the
     statement that sets the password. Every failure is the same sentence. */
  spillAccountSetup: {
    tier: "public",
    shape(body) {
      return /^[A-Za-z0-9_-]{43,64}$/.test(String(body.token || "")) ? null : no(MSG.setupGone());
    },
    async run({ body }) {
      const token = String(body.token || "");
      if (!/^[A-Za-z0-9_-]{43,64}$/.test(token)) return no(MSG.setupGone());
      const rows = await sql`
        SELECT l.username, l.return_to, l.expires_at, p.name, p.active
          FROM spill_setup_links l JOIN people p ON p.username = l.username
         WHERE l.token_hash = ${setupHash(token)} AND l.used_at IS NULL AND l.expires_at > NOW()`;
      const link = rows[0];
      if (!link || !link.active) return no(MSG.setupGone());
      const own = await sql`SELECT 1 FROM credentials WHERE username = ${link.username} AND kind = 'own' LIMIT 1`;
      if (own.length) return no(MSG.setupGone());
      if (body.password === undefined) {
        return ok({ email: link.username, name: nickParts(link.name || link.username.split("@")[0]).shown, next: link.return_to, expiresAt: link.expires_at ? new Date(link.expires_at).toISOString() : null });
      }
      const password = String(body.password || "");
      if (password.length < MIN_PASSWORD_LEN) return no(MSG.setupShort());
      const spent = await asMaintenance(() => sql`
        UPDATE spill_setup_links SET used_at = NOW() WHERE token_hash = ${setupHash(token)} AND used_at IS NULL RETURNING username`);
      if (!spent.length) return no(MSG.setupGone());
      /* The person's OWN password: it retires any starter or reset code, clears must_change and ends
         every session (setOwnPassword, netlify/lib/auth.mjs). Every other link for them goes too. */
      await setOwnPassword(link.username, password);
      await asMaintenance(() => sql`UPDATE spill_setup_links SET used_at = NOW() WHERE username = ${link.username} AND used_at IS NULL`);
      return ok({ next: link.return_to });
    },
  },

  /* ---------------- the approval list, for directors ---------------- */
  adminSpillPublication: {
    tier: "admin",
    async run() {
      const cat = await effectiveCatalog();
      const pub = await publication();
      const approved = new Set(pub.approvedIds);
      return ok({
        publication: pub, source: cat.source,
        catalog: (cat.items || []).map((it) => ({ id: String(it.id), name: String(it.name || ""), hidden: !!it.hidden, approved: approved.has(String(it.id)) })),
      });
    },
  },

  adminSaveSpillPublication: {
    tier: "admin",
    async run({ body, session }) {
      const cur = await publication();
      if (Number(body.expectedVersion) !== cur.version) return no(MSG.stale());
      const ids = [...new Set((Array.isArray(body.approvedIds) ? body.approvedIds : []).map((x) => String(x).trim()).filter(Boolean))].slice(0, 400);
      const cat = await effectiveCatalog();
      const known = new Set((cat.items || []).map((it) => String(it.id)));
      const missing = ids.filter((id) => !known.has(id));
      if (missing.length) return no(MSG.unknownIds(missing.slice(0, 10).join(", ")));
      const me = await sql`SELECT name FROM people WHERE username = ${session.u}`;
      const next = { approvedIds: ids, version: cur.version + 1, updatedAt: new Date().toISOString(),
                     updatedBy: nickParts((me[0] && me[0].name) || session.u.split("@")[0]).shown };
      await kvSet("spill_resource_publication", next);
      const hidden = (cat.items || []).filter((it) => it.hidden && ids.includes(String(it.id))).map((it) => String(it.id));
      return ok({ publication: next, hiddenButApproved: hidden,
                  _log: { summary: fmt("srv:spill:log-save", "Badger SPILL resource list: {n} approved (version {v})", { n: ids.length, v: next.version }),
                          target: "spill_resource_publication",
                          prev: { count: cur.approvedIds.length, version: cur.version },
                          next: { count: ids.length, version: next.version } } });
    },
  },
};
