/* The roster: who is here, what they can do, and what they have finished.
 *
 * The single biggest change from Apps Script is what "the roster" means. It used to mean
 * whatever table a header scan found first in a spreadsheet — which is how a 39-row hiring
 * list beat the real 83-row member table and left people signing in as "unknown user". Here
 * the roster is the `people` table. There is nothing to find.
 */

import { sql, isLocal } from "../lib/db.mjs";
import { GRANTS, knownGrant, grantsOf, directorsOnlyGrant } from "../lib/grants.mjs";
import { kvGet, kvSet, kvDel, kvPrefix, acadYear, shownName, rosterNameOf, nameKey, nameMatchKeys, isTestProfile, sixDigitCode,
         AREA_IDS, AREA_FIELD, AREA_TITLE_LIST, areaId, areaOf, areaFromWord,
         areaTitle, wouldEmptySuper, SPILL_ROLES, spillRolesFromWord, spillRolesOf, spillRoleOf,
         spillRolesJoin, spillRolesDiff, spillCellSaysNone, SPILL_SUPPORTER, SPILL_ADMIN, SPILL_ADMIN_LIMIT, isSpillAdmin,
         WEB_ADMIN_TIER, WEB_ADMIN_ACCOUNT, isSuperTier,
         PROF_DEV_TAGS, profDevTagsFromWord } from "../lib/store.mjs";
import { signinActivity, makeCredential, aliasesFor, resetCodeExpiry } from "../lib/auth.mjs";
import { orgConfigOf } from "../lib/org.mjs";
/* DATA-003 — the one function that moves a consent record's NAME across a merge. Nothing else
   here reads netlify/lib/notice.mjs, and nothing there reads this file, so this is a one-way
   edge and not a cycle. */
import { carryAcceptancesForward } from "../lib/notice.mjs";
import { bagForYear } from "../lib/progress.mjs";
import { parseCsv } from "./content.mjs";
import { readCsvCell } from "../lib/csv.mjs";
import { plain } from "../lib/sanitize.mjs";
import { socialUrlOf } from "../lib/weburl.mjs";
/* WELCOME-EMAIL, 8 October 2026 — a welcome queued for each account the upload creates (netlify/actions/mail.mjs). */
import { queueWelcomes } from "./mail.mjs";
/* NATIVE PASSKEYS, 13 November 2026 — adminPasskeyClear below emails the member whose passkeys it
   removed (queuePasskeyNote, netlify/actions/passkeys.mjs). passkeys.mjs imports nothing from here,
   so this edge is one-way. */
import { queuePasskeyNote, queuePasskeyNoteOrRecord } from "./passkeys.mjs";
import { concernOwner } from "./usage.mjs";
/* S4-BUNDLE / F19 — the PSG join and the weekly list, for the save-point warning below.
   events.mjs imports neither this file nor its importers, so the circle does not close. */
import { readWeekly, psgStaffing } from "./events.mjs";
/* DROPDOWN-20OCT — a fixed or closed field takes one of its list's choices; see netlify/lib/choices.mjs */
import { CHOICE_KEY, choiceList, choiceMatch, choiceClosed } from "../lib/choices.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

/* fmt(key, tpl, vars) — the same helper netlify/actions/content.mjs carries, and here for the
   same reason its own header gives: a sentence this file returns is copy, gates/coverage.mjs
   counts every unkeyed one, and its baseline may only ever come down. The key is not read at
   runtime; it is an anchor for the copy export, matching the `srv:*` keys the Mock already uses
   for the same sentences so both halves reach the sheet under one name rather than two. */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

/* The team-photo notes (netlify/actions/public.mjs) are reached by a dynamic import at call
   time, for the reason content.mjs's noteTeamPhotoAfter gives: public.mjs stands in a static
   loop (public → formwords → publicsite → hiring → invites → public), and a static import
   from here lets evaluation reach formwords before publicsite has initialised. The notes
   themselves never throw; a missed one is bounded by the website's freshness window. */
async function noteTeamPhotoAfter(username) {
  try { await (await import("./public.mjs")).noteTeamPhoto(username); } catch { /* as above */ }
}
async function noteTeamPhotoGoneAfter(row) {
  try { await (await import("./public.mjs")).noteTeamPhotoGone(row); } catch { /* as above */ }
}

/* WHAT A STORED CELL SAYS, for comparing with what a save or an upload carries. A SPILL role cell is
   read as the roles it holds (spillRoleOf), so a label saved before 9 October 2026 matches its role's
   new name and is not counted as a change — or as a director's refused edit — on every save. Twin:
   storedCell in repo/assets/js/app.js. */
function storedCell(f, prof) {
  return f.type === "spill" ? spillRoleOf(prof) : String(((prof || {})[f.key]) || "");
}

/* Messages this file sends more than once, defined once. Six copies of "No matching account."
   is six places to edit when the wording changes and six chances to leave one behind — and
   gates/coverage.mjs counts every OCCURRENCE, so a repeated sentence is repeatedly unkeyed.
   Hoisted 31 July 2026 with Q24: adding two new actions would otherwise have pushed the
   uncovered count up, and that baseline is a ratchet that may only ever come down. */
const MSG_NO_ACCOUNT = "No matching account.";

/* THE MANAGING DIRECTOR TITLE, as the SPILL doors read it (netlify/actions/spill.mjs ›
   holdsSpillAdminTitle): the exact title, trimmed and case-insensitive. The org configuration
   caps how many people may hold it — 1, or 2 when a super admin sets it (the owner,
   2 December 2026; netlify/lib/org.mjs › orgConfigOf) — and the cap is enforced at the two
   doors that assign the title: the one-person editor and the roster import, below. */
const isManagingDirectorTitle = (t) => String(t || "").trim().toLowerCase() === "managing director";

/* Whether giving `username` the title their post-save profile would hold breaks the Managing
   Director limit: "" when it holds, the refusal sentence when it does not. Only a change that
   gives the title to somebody who does not already hold it can break it — a holder's own save
   is never refused, and neither is a save that moves the title away. */
async function mdLimitRefusal(username, nextProfile) {
  if (!isManagingDirectorTitle(nextProfile && nextProfile.internalTitle)) return "";
  const rows = await sql`SELECT username, active, profile FROM people`;
  /* A person who already holds the title — active or not — is never the one a save adds, so
     their own save is never refused; the count itself is of active holders, as the org save's
     designee validation counts them. */
  if (rows.some((r) => r.username === username && isManagingDirectorTitle(r.profile && r.profile.internalTitle))) return "";
  const limit = orgConfigOf(await kvGet("org_config", {})).mdLimit;
  const holders = rows.filter((r) => r.active && r.username !== username && isManagingDirectorTitle(r.profile && r.profile.internalTitle)).length;
  return holders >= limit
    ? fmt("srv:people:md-limit", "Unable to Save. The Managing Director limit is {limit}, and {n} already hold the title.", { limit: String(limit), n: String(holders) })
    : "";
}
const MSG_SAVED = "Saved.";
const MSG_GRANT_DIRECTORS = fmt("srv:people:grant-directors", "Unable to Save. Read and approve applications can only be given to a director.");
/* The grants only a director may hold, by id. A member never holds one: adminSetGrants writes one only while the stored
   tier is above member, and every write that makes somebody a member (adminSetTier, the roster upload) takes them off in
   the same statement that writes the tier, so neither order of the two leaves one on a member. */
const DIRECTORS_ONLY = GRANTS.map((g) => g.id).filter(directorsOnlyGrant);
/* Said by adminSetTier one person at a time, by adminSetActive, by adminSavePerson, by
   adminMergePeople, and by the roster upload, which can do it to forty at once. ONE sentence,
   deliberately: every path refuses the same thing and there is no reading of the refusal that
   tells you which door you came through. */
const MSG_LAST_SUPER = "That is the last super admin. Promote someone else first.";
/* S1. A director resets passwords — that is the job this action exists for — but not a super
   admin's, because a starting code for a super admin's account IS the super tier, handed over
   in a reply. Its own sentence rather than the router's "This is a super admin job.": the
   action is not a super admin's job, one of its targets is. */
const MSG_SUPER_RESET = fmt("srv:auth:super-reset-is-supers", "Only a super admin can reset a super admin's password.");
/* AUTH-001, 28 August 2026. The same sentence one tier down, and it needed its own words rather
   than MSG_SUPER_RESET's: a director told "only a super admin can reset a super admin's password"
   while aiming at a fellow DIRECTOR would read it as a bug and try again.
   IT DOES NOT OFFER SELF-SERVICE, and that was checked rather than assumed: `forget` is
   sign-out, and the sign-in screen's own help (app.js "Contact a Student Director to reset your
   intranet password") says the recovery path on this site is to ask somebody. There is no
   self-service reset to point at, so this sentence points at the person who can. */
const MSG_PEER_RESET = fmt("srv:auth:director-reset-is-supers",
  "Only a super admin can reset another director's password.");
/* THE WEB ADMINISTRATOR (Nicholas's direction, 14 November 2026; the constants and isSuperTier
   live in store.mjs). Four sentences, one per rule, said identically at every door:
   - a super admin's tier or status is changed by a web administrator, not by another super admin;
   - the web administrator tier is granted or taken away by the pinned account alone;
   - a web administrator's tier or status is changed by the pinned account alone;
   - the pinned account's own tier and status do not move at all. */
const MSG_SUPER_CHANGE = fmt("srv:people:super-change-is-webadmin",
  "Only a Web Administrator can change a super admin's role or access.");
const MSG_WEBADMIN_PIN = fmt("srv:people:webadmin-designation-is-pinned",
  "Only sinn@badgersupports.org can make somebody a Web Administrator, or take the role away.");
const MSG_WEBADMIN_TARGET = fmt("srv:people:webadmin-change-is-pinned",
  "Only sinn@badgersupports.org can change a Web Administrator's role or access.");
const MSG_WEBADMIN_FIXED = fmt("srv:people:webadmin-own-fixed",
  "The Web Administrator's own role and access cannot be changed.");
const MSG_WEBADMIN_RESET = fmt("srv:auth:webadmin-reset-is-pinned",
  "Only sinn@badgersupports.org can reset a Web Administrator's password.");

/* WHO MAY MOVE A TIER OR AN ACTIVE FLAG — the one predicate every door that writes tier or
   active asks (adminSetTier, adminSetActive, adminSavePerson, adminMergePeople for its absorb
   side, and the roster upload row by row). `target` is the stored row; `next` is the tier and
   active flag the write would leave. A write that moves neither is not an attempt and answers
   "". Self is not special here except where a rule says so: a super admin may still demote or
   suspend THEMSELF (the last-super rule then guards the ladder's top), and the pinned account
   may not move even its own tier or flag — rule one below is asked before the self question
   can arise. Twin: mockTierStatusRefusal in repo/assets/js/app.js. */
function tierStatusRefusal(session, target, next) {
  const actor = String((session && session.u) || "");
  const actorTier = String((session && session.t) || "");
  const u = String((target && target.username) || "");
  const fromTier = String((target && target.tier) || "member");
  const fromActive = !!(target && target.active);
  const toTier = String(next && next.tier != null ? next.tier : fromTier);
  const toActive = next && next.active != null ? !!next.active : fromActive;
  if (toTier === fromTier && toActive === fromActive) return "";
  /* The pinned account's own tier and status are fixed — for every caller, itself included.
     The one door left open is the account restoring ITSELF to (web administrator, active):
     a state the migration and every writer keep it in, so the door exists only so a row
     found out of that state can be put back by the one account the tier is pinned to. */
  if (u === WEB_ADMIN_ACCOUNT) {
    if (fromTier === WEB_ADMIN_TIER && fromActive) return MSG_WEBADMIN_FIXED;
    if (actor === WEB_ADMIN_ACCOUNT && toTier === WEB_ADMIN_TIER && toActive) return "";
    return MSG_WEBADMIN_FIXED;
  }
  /* Granting the tier, and any move on a web administrator's row, belong to the pinned
     account alone — not to the tier, so a second web administrator cannot do either. */
  if (toTier === WEB_ADMIN_TIER && fromTier !== WEB_ADMIN_TIER) {
    return actor === WEB_ADMIN_ACCOUNT ? "" : MSG_WEBADMIN_PIN;
  }
  if (fromTier === WEB_ADMIN_TIER) {
    return actor === WEB_ADMIN_ACCOUNT ? "" : MSG_WEBADMIN_TARGET;
  }
  /* A super admin's tier or status moves only at a web administrator's hand. */
  if (fromTier === "super" && actor !== u) {
    return actorTier === WEB_ADMIN_TIER ? "" : MSG_SUPER_CHANGE;
  }
  return "";
}
/* INVITE-21OCT. Said to the person an invitation is for when their address gained an account before they finished:
   by finishInvite (netlify/actions/invites.mjs) before anything is written, and by the import below if one arrives
   between its review and its write. One sentence, so the two can never say different things. */
export function msgInviteExists() {
  return fmt("srv:inv:exists", "This address already has an account. Sign in instead.");
}

/* THE RIG'S OVERLAP SEAM. A write to one person that carries `_rigOverlap: { key, turn }` waits after its read until a
   second request with the same key has also read; then the turn-1 request writes, and the turn-2 request waits until
   it has. ops/suite_safety.mjs uses it to overlap two writes to one person in a fixed order. It acts only while
   isLocal() is true, the switch that also replaces the real database with an empty in-memory one, so a published
   request carrying the field is served exactly as one without it. A partner that never arrives frees the wait after
   RIG_WAIT_MS, so the rig cannot hang. Returns the function the caller runs once it has written. */
const RIG_WAIT_MS = 3000;
const rigMeets = new Map();
export async function rigOverlap(body) {
  const o = isLocal() && body && body._rigOverlap;
  if (!o || typeof o !== "object") return () => {};
  const key = String(o.key || ""), first = Number(o.turn) === 1;
  let m = rigMeets.get(key);
  if (!m) {
    m = { arrived: 0 };
    m.met = new Promise((r) => { m.meet = r; });
    m.wrote = new Promise((r) => { m.write = r; });
    rigMeets.set(key, m);
  }
  if (++m.arrived === 2) { rigMeets.delete(key); m.meet(); }
  const capped = (p) => Promise.race([p, new Promise((r) => { const t = setTimeout(r, RIG_WAIT_MS); if (t.unref) t.unref(); })]);
  await capped(m.met);
  if (!first) await capped(m.wrote);
  return first ? m.write : () => {};
}

/* THE RIG'S FAULT SEAM. A write of a person's tier that carries `_rigFault: "sessions"` hands its sessions write a tier
   the sessions_tier_known constraint refuses, so that write fails after the person's own row has been written.
   ops/suite_safety.mjs uses it to prove the person and their sessions change together or not at all. Like rigOverlap
   it acts only while isLocal() is true, so a published request carrying the field writes exactly the tier it names. */
function rigSessionTier(body, tier) {
  return isLocal() && body && body._rigFault === "sessions" ? "rig-fault" : tier;
}

/* Said to the second of two saves that moved the same field of one person at once; the first one keeps. The in-place
   editor keeps what was typed open on a refusal, so Save again writes it over the first. Twin: the same key in the
   Mock's adminSavePerson in repo/assets/js/app.js. */
export function msgRoleStale() {
  return fmt("srv:people:role-stale", "Unable to Save. This person's record changed after this list opened. No changes were made. Close this list and open it again.");
}

export function msgSaveConflict() {
  return fmt("srv:people:save-conflict", "Unable to Save. Somebody else changed this person at the same time. Save again to keep your change.");
}

/* Said by adminMergePeople, before it writes anything, when both accounts entered the same challenge: one person holds
   one entry in a challenge, and the merge cannot choose between two. Twin: the same key in the Mock's adminMergePeople
   in repo/assets/js/app.js. */
export function msgMergeSameChallenge(title) {
  return fmt("srv:people:merge-same-challenge",
    "Unable to Merge. Both accounts entered the challenge {title}. Ask the site's technical administrator to remove one of the two entries, then merge again.",
    { title });
}

/* WHAT A WRITE TO ONE PERSON'S PROFILE MOVES, key by key: the keys it sets, the keys it removes, and what each of those
   held when it was read (`expect`, null for a key that was absent). A writer applies only these keys, and only while
   each still holds its `expect` value, so a key this write did not move is left as the row holds it at the write. */
function profilePatch(was, now) {
  const a = was || {}, b = now || {};
  const set = {}, drop = [], expect = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
    expect[k] = a[k] === undefined ? null : a[k];
    if (b[k] === undefined) drop.push(k); else set[k] = b[k];
  }
  return { set, drop, keys: Object.keys(expect), expect };
}

/* A PROFILE-ONLY WRITE of what `now` moved from `was`, under the same check adminSavePerson's write makes. Returns ""
   when it wrote, or the sentence to refuse with: the conflict sentence when another write moved one of the same keys
   first, and nothing of this write is stored. My Account's own saves (saveMyBio, saveMyLinks in
   netlify/actions/content.mjs) use it with rigOverlap, through a dynamic import at call time: this file imports
   content.mjs, so a static import back would be a cycle. */
export async function writeProfilePatch(username, was, now) {
  const patch = profilePatch(was, now);
  const wrote = await sql`
    UPDATE people
       SET profile = (COALESCE(profile, '{}'::jsonb) - ${patch.drop}::text[]) || ${JSON.stringify(patch.set)}::jsonb,
           updated_at = NOW()
     WHERE username = ${username}
       AND (SELECT COALESCE(jsonb_object_agg(t.k, profile -> t.k), '{}'::jsonb) FROM unnest(${patch.keys}::text[]) AS t(k))
           = ${JSON.stringify(patch.expect)}::jsonb
     RETURNING username`;
  if (wrote.length) return "";
  const still = await sql`SELECT username FROM people WHERE username = ${username}`;
  return still.length ? msgSaveConflict() : MSG_NO_ACCOUNT;
}
/* AUTH-001, THE SECOND DOOR · 29 August 2026 — THE RULE, ONCE, FOR EVERY WRITER OF A
   CREDENTIAL. This backend has two: `adminResetPassword` below, and `adminImportPeople`'s
   Starting password column. W0-4 wrote the target rule into the first and left the second
   holding the older, narrower guard (`was.tier === "super"`), so the door it closed stayed
   open one file down: a plain director uploaded `Email,Starting password` for a FELLOW
   DIRECTOR and had their account — reproduced three times by the branch's reviewers, and again
   here on the rig before this function existed.
   Worse than the first door in one respect: the import's write deletes the target's `starter`
   AND `reset` rows before inserting, so the same request also killed a code a super admin had
   just issued and read to somebody over the phone. That is why the answer is a shared
   predicate rather than a second copy of the condition — a rule with two homes is a rule that
   is fixed in one of them.
   Returns the sentence the caller is refused with, or "" when they may. */
/* SPILL-1'S OTHER HALF · 29 August 2026 — A `tone: "core"` FIELD IS A SUPER ADMIN'S TO SET.
 *
 * `spillDesk`'s only gate is whether `profile.spillRole` reads "Response Coordinator", and that
 * column is written by `adminSavePerson` (tier admin) and by the roster import, for whatever
 * username the caller names — themselves included. So any director put themselves on the SPILL
 * coordinator desk in one request, against the ruling of 24 August that the desk is for the
 * Response Coordinator and nobody else. Reproduced on the rig: a director saved their own
 * record and `spillDesk` answered them `{ok:true}`.
 *
 * The registry already SAID this. `spillRole` carries `tone: "core"` and the comment beside it
 * reads "like `area`, only a super admin may set it" — but `area` has a super-only setter
 * (`adminSetPersonArea`) and this had none, and both write loops skip only `f.core`, which
 * `spillRole` is not. The sentence was true about the intent and false about the code.
 *
 * WHY THE TONE AND NOT THE ONE FIELD. `tone` is what the registry uses to say what KIND of
 * value this is; a second core-toned field added next July would otherwise arrive with this
 * hole already in it. One predicate, asked by both writers.
 *
 * IGNORE AND REPORT, NOT REFUSE — see REPORT-W01 §2. The People pane posts a person's whole
 * record back on every save, so a director's ordinary save always carries this field at its
 * stored value; refusing the request would break the pane for every director on every save to
 * stop something the reply can simply decline to do. An UNCHANGED value is therefore not an
 * attempt and is not reported: only a value that would actually move is dropped and named. */
function coreTonedBlocked(callerTier, field) {
  return field.tone === "core" && !isSuperTier(callerTier);
}

/* THE THREE ID NUMBERS (his ruling of 23 November 2026, closed here 24 November 2026).
   The Wiscard number is core-toned and the predicate above already holds it; the Payroll
   and Workday IDs are money-toned, so the tone alone let both through the save loop and
   out of the export and the one-person read. The roster table already names the set —
   ROSTER_TABLE_CONFIDENTIAL — so this asks that one list rather than keeping a second
   copy of it. Same shape as coreTonedBlocked, and asked at the same place: only when a
   value would really move. resolvePayroll is not a way around it — it only ever moves a
   STORED value into the sibling field when that field is empty, and a blocked value
   never reaches the profile it reads. */
function idFieldBlocked(callerTier, field) {
  return ROSTER_TABLE_CONFIDENTIAL.includes(field.key) && !isSuperTier(callerTier);
}

/* DROPDOWN-20OCT, his report of 20 October 2026 · A FIXED OR CLOSED FIELD TAKES ONE OF ITS CHOICES. Level → Volunteer
   saved and the person stayed under Staff, because Member type and Role level were free text and nothing tied a
   word to what the directory reads. The list is netlify/lib/choices.mjs's; this is the sentence a refusal says and
   the store it is checked against, read once per request. Asked only when a value would really MOVE — a record
   that already holds a retired or older spelling keeps it through every save that leaves it alone.
   Twin: mockChoiceRefusal in repo/assets/js/app.js. */
async function choiceStore() {
  const stored = await kvGet(CHOICE_KEY, {});
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}
function choiceRefusal(field, stored) {
  const choices = choiceList(field, stored).filter((c) => !c.off).map((c) => c.l).join(", ");
  return fmt("srv:people:choice-refused", "Unable to Save. Choose {label} from its list: {choices}.", { label: field.label, choices });
}
/* Both writers say it the same way, and deliberately the same shape as the Permission and
   Starting password lines the import already prints. */
const coreTonedLine = (label, where) =>
  `The ${label} column was left as it is on ${where}. Only a super admin can set it — ask one to make the change.`;

function credentialTargetRefusal(callerTier, targetTier, callerUser) {
  const target = String(targetTier || "member");
  /* A member's password is what both doors exist for, and any director still sets one. */
  if (target === "member") return "";
  /* A web administrator's credentials belong to the pinned account alone (the tier/status
     half of the same rule is tierStatusRefusal; this is the password and passkey half). */
  if (target === WEB_ADMIN_TIER) {
    return String(callerUser || "") === WEB_ADMIN_ACCOUNT ? "" : MSG_WEBADMIN_RESET;
  }
  if (isSuperTier(callerTier)) return "";
  return target === "super" ? MSG_SUPER_RESET : MSG_PEER_RESET;
}
/* What a change of `profile.area` is CALLED where a person reads it — the edit log when a super
   sets one by hand, and the upload's before-and-after when a Directorate cell sets one. The two
   are the same event and get the same words; written once so they cannot drift into two names
   for one field. */
const AREA_LABEL = fmt("srv:area:label", "Directorate page");

/* S5, 11 August 2026 — ONE PREDICATE, FIVE DOORS.
 *
 * Four are here — `adminSetTier`, `adminSetActive`, `adminSavePerson` and the roster import —
 * and the fifth is the whole-site restore in netlify/actions/content.mjs. The count was written
 * as THREE and stayed three after `adminSavePerson` learned to write `active`, which is how that
 * door came to be the one writer of `people.active` that never asked — a plain director emptied
 * the super tier through it with the request the People pane makes on every save (AUTHZ-1,
 * 16 September 2026, reproduced). adminMergePeople asks it too, for the account a merge takes
 * away. Count the calls, not this sentence: `grep -rn wouldEmptySuper netlify/` lists them, and
 * the roster import asks twice — once in the preview and once at the write — as does the restore.
 *
 * THE PREDICATE ITSELF MOVED to netlify/lib/store.mjs the day the fifth door was added, because
 * content.mjs cannot import this file: this file already imports content.mjs for `parseCsv`, and
 * a cycle to save a copy is not a trade this backend makes. The reasoning below stays here,
 * where the doors are.
 *
 * `adminSetTier` refused to demote the last super admin and the roster import refused to demote
 * OR deactivate them, each with its own copy of the reasoning. `adminSetActive` had neither,
 * though deactivating the last super empties the tier exactly as thoroughly: proved on the
 * running router before this existed — `adminSetActive {username: <the only super>, active:
 * false}` answered `{"ok":true}`, the table was left with zero active supers, and because
 * deactivation also deletes sessions, the request that did it locked its own author out of
 * every super pane in the same breath. Nobody could promote anybody; the way back is database
 * access.
 *
 * `changes` is the state each named person would be LEFT IN — tier and active together, because
 * either one alone empties the tier — so a caller passes what it is about to write rather than
 * what it is doing, and one demotion cancelled by one promotion in the same file is not a
 * refusal. An organisation already at zero supers is not blocked: the guard protects the last
 * one, it does not invent one.
 */

/* THE SAME RULE, ASKED AGAIN INSIDE THE WRITE. wouldEmptySuper() reads the roster in one statement and the write is
 * another, so two requests that each read before either writes both pass it. Every writer of a tier, of Active or of a
 * person's row therefore asks again in the statement that writes, and writes nothing when the answer is no:
 *
 *   supers  locks every active super admin's row, in username order, before the write touches any row, so a second
 *           writer waits for the first to finish and then sees what it wrote. It locks nothing when the write cannot
 *           take a super admin away, which the caller says in the leading boolean.
 *   keeps   is true when the person written is not one of them, or another one remains.
 *
 * One statement is the only transaction this backend has (netlify/lib/db.mjs runs each statement on its own), so the
 * person's row and their sessions are written in that same statement too: either both change or neither does. The
 * statement shape is repeated by adminSetTier, adminSetActive, adminSavePerson, the roster upload and adminMergePeople
 * here, and by restoreWritePeople in netlify/actions/content.mjs; a change to the rule changes every one. The rig's
 * database runs one statement at a time, so it proves the answer is taken at the write, not that the lock waits. */

/* S2 · THE FIELD REGISTRY MAY NOT GROW A WAY TO WRITE THIS ONE.
 *
 * `profile.area` is the area tier, and both roster writers build their profile object by
 * iterating FIELDS — so the day somebody adds an `area` field to the registry for a roster
 * column, tier-`admin` accounts can write the permission again and every check below stays
 * green. Refusing to start is the only kind of check that cannot be skipped, unread or dead;
 * this is the same argument assertTiers() and assertGrants() are already made of, applied to
 * the one field name that must never be on that list.
 *
 * The message is one terse line rather than the paragraph this comment is, and that is not
 * laziness: a thrown string never reaches a member — the router replaces it with "Something
 * went wrong" — but gates/coverage.mjs cannot tell a diagnostic from a sentence, and its
 * uncovered baseline may only ever come down. The reasoning lives here, where a reader who
 * hits the throw will look, and costs the copy export nothing. */
if (FIELDS.some((f) => f.key === AREA_FIELD)) {
  throw new Error(`people.mjs: FIELDS declares ${AREA_FIELD} — see AREA_FIELD in netlify/lib/store.mjs`);
}

import { FIELDS, fieldForHeader, templateCsv, readTier, isTruthy, isFalsy,
         readCell, isBlank, resolvePayroll, spillMemberHeader, spillMemberYes } from "../lib/fields.mjs";
/* This file no longer reads or writes `progress` at all. It did, from four spreadsheet
   columns — the C1 note below says what went and why. */
import { SHEETS, SHEET_IDS, REVIEW_ITEMS, REVIEW_IDS } from "../lib/yearsetup.mjs";

/* ---------- THE TRAINING THE ROSTER USED TO CARRY, AND WHY THIS FILE NO LONGER CARRIES IT ----
 *
 * RELEASE C1. Two functions stood here — `ensureRosterTraining()`, which created four
 * requirements assigned to `{ everyone: true }` and marked `fromRoster: true` the first time a
 * roster was uploaded, and `applyTraining()`, which wrote the `drop` lists and the `req:`
 * progress rows straight from four spreadsheet cells. Both are gone, and so are the four field
 * registry entries that fed them (netlify/lib/fields.mjs carries the ruling in full).
 *
 * NOTHING REPLACES THEM, ON PURPOSE. The four columns are DISCARDED: `fieldForHeader()` does
 * not recognise them, so the header scan in adminImportPeople below adds each one to `unknown`
 * and the existing sentence — "The column X is not a field this site knows, so it was ignored."
 * — names all four on the review screen. The file is still ACCEPTED; every column this site
 * does know is read exactly as before.
 *
 * THE ROWS THOSE FUNCTIONS ALREADY WROTE. `req:` completions stay: they are real records of
 * things people really did, and they are not this release's to delete. The PLAN rows are
 * removed on the first read of the plan after deploy, by ensureBuiltInTraining() in
 * netlify/actions/training.mjs, which every read of `training_plan` already goes through — a
 * repair nobody has to remember to run.
 */


/* ---------- C-9 · THE ACCESS REVIEW, READ LIVE ----------
 * The five items are named in netlify/lib/yearsetup.mjs (REVIEW_ITEMS); what each one
 * holds is read here, off the roster and the code, every time the screen opens — this
 * function stores nothing, so the review can never drift from the lists it points at.
 *
 * Holders are listed the way each list's own rule counts them. SPILL Admin counts
 * every mark, as adminSetSpillAdmin's cap does. A grant counts on whoever holds it,
 * stepped down or not — that survival is the creep this review exists to surface.
 * Super admins are counted ACTIVE, because the standing rule (runbook, Who owns
 * what) is about who can reach everything now; the inactive ones are listed beside
 * the count so the review sees them too. The Concerns holder is the live owner
 * from netlify/actions/usage.mjs — the concern_owner setting, with the built-in
 * list as its fallback (the S4 bundle's setting supersedes this review's first
 * read of the code constant) — resolved against the roster for a name when the
 * account is there. Ownership carries nobody: see REVIEW_ITEMS. */
async function yearReview(year) {
  const stored = (await kvGet(`yearsetup_review_${year}`, {})) || {};
  const rows = await sql`SELECT username, name, tier, active, profile FROM people ORDER BY name, username`;
  /* Raw names, as the roster replies carry them; the screen shows shownName() of them. */
  const who = (r) => ({ username: r.username, name: r.name || "", active: !!r.active });
  /* The top of the ladder: super admins and the web administrator, who holds everything
     a super admin holds (14 November 2026). The review item keeps its "Super admins" name;
     the count is of everyone who can reach everything. */
  const supers = rows.filter((r) => isSuperTier(r.tier));
  const grantLabels = Object.fromEntries(GRANTS.map((g) => [g.id, g.label]));
  const held = {
    supers: { count: supers.filter((r) => r.active).length, people: supers.map(who) },
    grants: { holders: rows.filter((r) => grantsOf(r).length).map((r) => ({
                ...who(r), tier: r.tier,
                grants: grantsOf(r).map((id) => grantLabels[id] || id) })) },
    spill: { limit: SPILL_ADMIN_LIMIT,
             holders: rows.filter((r) => isSpillAdmin(r.profile || {})).map(who) },
    concerns: { holders: [await concernOwner()].map((u) => {
                  const r = rows.find((x) => x.username === String(u).toLowerCase());
                  return r ? who(r) : { username: String(u), name: "", active: false };
                }) },
    ownership: {},
  };
  return {
    items: REVIEW_ITEMS.map((i) => ({ id: i.id, title: i.title, ...held[i.id] })),
    ticks: stored.ticks || {},
    signed: stored.signed || null,
  };
}

/* One person's export-shaped row: the stored name, the tier and the active flag, and every
   non-core registry field as a string, plus the grants list. adminRosterExport returns these
   as they are; adminRosterTable reads the same rows into its columns, so the downloaded file
   and the on-screen table can never disagree about a value. */
function rosterExportRow(p) {
  const prof = p.profile || {};
  const row = { username: p.username, name: p.name || "", tier: p.tier, active: p.active };
  for (const f of FIELDS) if (!f.core) row[f.key] = prof[f.key] == null ? "" : String(prof[f.key]);
  /* AND THE ONE PERMISSION THAT IS NOT A REGISTRY FIELD. `grants` lives on the profile
     beside the registry's own keys (netlify/lib/grants.mjs) and the loop above cannot
     see it, so an export of "every one of this person's fields" was silently missing the
     narrow permissions a super admin handed out. Named here, as an ARRAY rather than a
     joined string, because the row is JSON and the reader is a screen or a script.
     NOT A CSV COLUMN, and that is deliberate: rosterCSV() in repo/assets/js/app.js builds
     its columns from the field registry, so the downloadable file keeps exactly the
     shape the importer matches its header against and a file that comes out of here still
     goes back in unchanged. */
  row.grants = grantsOf(p);
  return row;
}

/* THE ROSTER TABLE'S COLUMNS (23 November 2026): the workbook Roster tab's own columns, in
   its groups, over the registry fields they name. Three are read-only by construction: the
   email is the account's key, and the two onboarding columns are read off the person's
   onboarding answers — the OB Timestamp is the day the newest one arrived, OB Complete
   whether one is on file at all. Wiscard #, Payroll ID and Workday ID are top-admin only:
   a lesser admin's read carries them as null under a confidential flag, never as a value. */
const ROSTER_TABLE_COLUMNS = [
  { key: "email", label: "Email", group: "Assignment", editable: false },
  { key: "directorate", label: "Directorate", group: "Assignment" },
  { key: "roleLevel", label: "Role / Level", group: "Assignment" },
  { key: "spillRole", label: "SPILL Role", group: "Assignment" },
  { key: "psgSlot", label: "PSG Slot", group: "Assignment" },
  { key: "peerFacilitator", label: "Peer Facilitator", group: "Assignment" },
  { key: "status", label: "Status", group: "Employment" },
  { key: "gssfTitle", label: "GSSF Title", group: "Employment" },
  { key: "minHrs", label: "Min Hours", group: "Employment" },
  { key: "maxHrs", label: "Max Hours", group: "Employment" },
  { key: "payrollSlot", label: "Payroll ID", group: "Employment" },
  { key: "workdayId", label: "Workday ID", group: "Employment" },
  { key: "wiscard", label: "Wiscard #", group: "Employment" },
  { key: "obTimestamp", label: "OB Timestamp", group: "Training & Onboarding", editable: false },
  { key: "obComplete", label: "OB Complete", group: "Training & Onboarding", editable: false },
  { key: "phone", label: "Phone", group: "Contact & Personal" },
  { key: "pronouns", label: "Pronouns", group: "Contact & Personal" },
  { key: "expectedGrad", label: "Expected Grad", group: "Contact & Personal" },
  { key: "funFact", label: "Fun Fact", group: "Contact & Personal" },
];
const ROSTER_TABLE_CONFIDENTIAL = ["wiscard", "payrollSlot", "workdayId"];

export const peopleRoutes = {

  adminRoster: {
    tier: "admin",
    async run() {
      const year = acadYear();
      /* Q-1336 (deep credit audit C-F6) — a ceiling, not a trim: the roster screen shows
         every person, so the limit sits far above any roster this organisation carries; it
         exists so the read stops growing without bound. */
      const rows = await sql`SELECT * FROM people ORDER BY username LIMIT 10000`;
      const bag = await bagForYear(year);
      const own = new Set((await sql`SELECT username FROM credentials WHERE kind = 'own'`).map((r) => r.username));
      const last = new Map((await sql`
        SELECT DISTINCT ON (username) username, ts FROM signins
         WHERE ok = TRUE AND COALESCE(activity->>'kind', '') <> 'handoff' ORDER BY username, ts DESC`).map((r) => [r.username, r.ts]));
      /* WF200-47 — each person's passkey count, so the roster's Clear passkeys confirm can state
         how many will be removed (the count adminPasskeyClear already writes to Change History).
         A count only, for the same admin tier that may clear them. Twin: the Mock's adminRoster. */
      const pkCounts = new Map((await sql`
        SELECT username, COUNT(*)::int AS n FROM passkey_credentials GROUP BY username`).map((r) => [r.username, Number(r.n || 0)]));

      const roster = rows.map((p) => {
        const prof = p.profile || {};
        return {
          username: p.username,
          name: shownName(p.name || p.username.split("@")[0]),
          rosterName: rosterNameOf(p.name || p.username.split("@")[0]),
          admin: p.tier !== "member",
          /* Present because the permissions pane builds its dropdown from it. The retired Apps Script backend left it
             out while the Mock returned it, so live the pane showed no current selection for
             anyone — a divergence the preview could never reveal. */
          tier: p.tier,
          active: p.active,
          /* THE EXIT MARK (29 November 2026, migration 074) — the roster's mark and its Restore
             read it, as the one-person screen reads person.exit_kind from adminPerson. */
          exitKind: p.exit_kind || "",
          mustChange: !own.has(p.username) || !!p.must_change,
          items: [...(bag.get(p.username) || [])],
          lastSignin: last.get(p.username) || "",
          title: prof.internalTitle || "",
          directorate: prof.directorate || "",
          roleLevel: prof.roleLevel || "",
          /* memberType JOINS THE PAYLOAD, 12 September 2026. The client's titleRank() and
             levelOf() both read it now, and a field the deciding half cannot see is a field
             that decides nothing: without this line a Volunteer whose title says "SPILL
             Coordinator" would still have been grouped by the word "Coordinator" on the one
             screen members actually read. Iron rule 2 — the Mock carries the same key. */
          memberType: prof.memberType || "",
          expectedGrad: prof.expectedGrad || "",
          /* AM7-2 — labelled "Test" everywhere in Admin */
          test: prof.test === true,
          /* SPILL-STATUS — SPILL's permanent supporter ID, read-only (contract 2026-10-09.2, §5: shown "with the person's
             SPILL status on their page and in the roster"). Twin: the Mock's adminRoster, repo/assets/js/app.js. */
          ssid: prof.spillStatus && /^#\d{4,6}$/.test(String(prof.spillStatus.ssid || "")) ? String(prof.spillStatus.ssid) : "",
          /* GRANTS-LIST, 10 October 2026 — the Additional Permissions this person holds, as ids, so People's Role filter
             can list everyone who holds one and say which (his pick, "Permissions filter"). adminPerson already hands the
             same list to the same tier, so nobody reads more than they could. Twin: the Mock's adminRoster. */
          grants: grantsOf(p),
          /* WF200-47 — the passkey count above. Twin: the Mock's adminRoster. */
          passkeys: pkCounts.get(p.username) || 0,
        };
      }).sort((a, b) => nameKey(a.rosterName || a.name).localeCompare(nameKey(b.rosterName || b.name)) || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
      /* AUDIT-AFTER line 10 — tied names fall to the address, in both halves, so the order is defined. */

      /* The catalogue's labels travel with the roster for adminPerson's reason: the screen names a permission in the
         words of the list the server honours, never a copy of its own. */
      return ok({ year, roster, grantCatalogue: GRANTS.map((g) => ({ id: g.id, label: g.label })) });
    },
  },

  /* ------------------------------------------- the roster, in the shape the upload wants it --
     Added 25 August 2026. Export roster wrote nine headers typed by hand — name, roster_name,
     email, title, directorate, role_level, active, admin, last_sign_in — and three of those
     match no column the importer knows. A role level edited in the exported file was dropped in
     silence on the way back in, and eighteen fields never left the site at all. His instruction:
     "make it compatible with import the roster."

     WHY IT IS ITS OWN ACTION RATHER THAN A WIDER adminRoster. adminRoster returns four profile
     fields and runs on every visit to the People pane; the other seventeen include phone
     numbers and payroll numbers. Those travel when somebody presses Export, and at no other
     time. Same tier as adminRoster, and nothing here is new to the tier — adminPerson already
     shows a director every one of these fields, one person at a time.

     IT RETURNS ROWS, NOT A FILE. The browser writes the CSV from its own copy of the field
     registry, which is the same list the importer matches its header against, so the two
     halves of the round trip cannot drift into two ideas of what a column is called.

     `name` IS THE STORED NAME, brackets and all. shownName() would hand back "Katie Bell" for
     "Katherine (Katie) Bell", and re-importing that file would then erase the real name — the
     exact class of loss this action exists to close. */
  adminRosterExport: {
    tier: "admin",
    async run({ body, session }) {
      /* A caller may name the set on screen (the People view's current filter, sent as
         usernames by downloadRosterCsv); absent that, the whole roster, as before. The
         set is intersected with the roster read here, so a name that is not on the
         roster exports nothing extra. */
      const only = Array.isArray(body && body.usernames) ? new Set(body.usernames.map((u) => String(u).toLowerCase())) : null;
      const allRows = await sql`SELECT username, name, tier, active, profile FROM people`;
      const rows = only ? allRows.filter((p) => only.has(String(p.username).toLowerCase())) : allRows;
      /* THE THREE ID NUMBERS, HELD TO THE TABLE'S RULE (24 November 2026). The table
         beside this export masks them for a lesser admin and the export handed them over
         whole. A lesser admin's rows now carry them blank — blanked, not dropped, because
         the CSV the browser builds from these rows reads the registry's shape. */
      const showIds = isSuperTier(session?.t);
      const out = rows.map((p) => { const row = rosterExportRow(p); if (!showIds) for (const k of ROSTER_TABLE_CONFIDENTIAL) row[k] = ""; return row; });
      out.sort((a, b) => nameKey(rosterNameOf(a.name || a.username)).localeCompare(nameKey(rosterNameOf(b.name || b.username))) || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
      /* AUD-001, 3 September 2026 — AN EXPORT IS AN ACT, NOT A LOOK. This hands over every
         person's every field; a read leaves no row by design, and that rule is right for
         opening a pane and wrong for taking a copy of the roster out of the building. The row
         records who and how many, and never a name, an address or a field. */
      return ok({ rows: out,
                  _log: { export: true, summary: `${out.length} people`, next: { rows: out.length } } });
    },
  },

  /* THE ROSTER AS A TABLE (23 November 2026): the People pane's second view, the workbook's
     Roster tab on the screen. A plain read — it logs nothing, unlike the export it shares its
     rows with, because nothing leaves the building. A cell edit on the screen saves through
     adminSavePerson, one field at a time, so the registry's rules (closed lists, core-tone
     fields, per-field change logging) are the table's rules too; there is no second write
     path to keep in step. */
  adminRosterTable: {
    tier: "admin",
    async run({ session }) {
      const isSuper = isSuperTier(session?.t);
      const rows = await sql`SELECT username, name, tier, active, profile FROM people`;
      const base = rows.map((p) => rosterExportRow(p));
      base.sort((a, b) => nameKey(rosterNameOf(a.name || a.username)).localeCompare(nameKey(rosterNameOf(b.name || b.username))) || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
      const ob = new Map();
      for (const r of await sql`SELECT lower(answers->>'email') AS email, max(received_at) AS at FROM public_form_submissions WHERE form='onboarding' GROUP BY 1`)
        if (r.email) ob.set(r.email, new Date(r.at).toISOString());
      const columns = ROSTER_TABLE_COLUMNS.map((c) => {
        const f = FIELDS.find((x) => x.key === c.key);
        return { key: c.key, label: c.label, group: c.group, editable: c.editable !== false,
                 confidential: ROSTER_TABLE_CONFIDENTIAL.includes(c.key),
                 pick: f ? f.pick || "open" : "open", choices: f ? f.choices || [] : [], type: f ? f.type : "text" };
      });
      const out = base.map((row) => {
        const values = {};
        for (const c of ROSTER_TABLE_COLUMNS) {
          if (c.key === "email") values[c.key] = row.username;
          else if (c.key === "obTimestamp") values[c.key] = ob.get(row.username) || "";
          else if (c.key === "obComplete") values[c.key] = ob.has(row.username) ? "Yes" : "No";
          else values[c.key] = ROSTER_TABLE_CONFIDENTIAL.includes(c.key) && !isSuper ? null : (row[c.key] == null ? "" : String(row[c.key]));
        }
        return { username: row.username, name: row.name || "", active: row.active, values };
      });
      return ok({ columns, rows: out });
    },
  },

  adminSetActive: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      /* Read before write, which this did not do at all — it went straight to an UPDATE …
         RETURNING and learned whether the account existed from the row count. The guard below
         needs to know what tier is being paused, so the read has to happen first anyway. */
      const rows = await sql`SELECT tier, active FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      /* AUTHZ-4, 16 September 2026 — THE TARGET'S TIER, AT THIS DOOR TOO. AUTH-001 closed this
         class for the two doors that write a credential and stopped there, and this one reads
         the target's tier already — for the count below — and had never used it to decide who
         may act. Reproduced: a plain director paused a super admin and a peer director, which
         ends their sessions and refuses their sign-in. It is authority inverted, the tier that
         cannot change a super admin's permissions removing their access.
         AUTH-001's own rule, unchanged and from the same predicate: a member's account is what
         a director acts on here, and anything above member needs a super. */
      /* THE WEB ADMINISTRATOR RULES AT THIS DOOR (14 November 2026), and the order they are
         asked in. A web administrator target is asked the TIER rule first, by every caller:
         this door moves status, not a credential, so its refusals are the tier rule's
         sentences (the pinned account's row cannot be changed; a web administrator's row
         belongs to the pinned account) rather than the password sentence the credential
         predicate would give. Any other target keeps AUTHZ-4's order and answers exactly:
         the credential predicate first, then the tier rule for a super-tier caller — which
         is where a super admin pausing ANOTHER super admin is refused. */
      let msg = "";
      if (rows[0].tier === WEB_ADMIN_TIER) {
        msg = tierStatusRefusal(session,
          { username: u, tier: rows[0].tier, active: rows[0].active },
          { tier: rows[0].tier, active: !!body.active });
      }
      if (!msg) msg = credentialTargetRefusal(session && session.t, rows[0].tier, session && session.u);
      if (!msg && isSuperTier(session && session.t)) {
        msg = tierStatusRefusal(session,
          { username: u, tier: rows[0].tier, active: rows[0].active },
          { tier: rows[0].tier, active: !!body.active });
      }
      if (msg) {
        return { ...no(msg),
                 _log: { refused: true, target: u, summary: `Refused — ${msg}` } };
      }
      /* S5 — the same refusal adminSetTier and the roster upload give, in the same words and
         from the same predicate. Pausing the last super admin empties the tier, and it does it
         while deleting their sessions, so the account that did it is signed out of the panes it
         would need to undo it. */
      if (await wouldEmptySuper([{ username: u, tier: rows[0].tier, active: !!body.active }])) {
        return no(MSG_LAST_SUPER);
      }
      /* A DIRECTOR'S PRESS MAKES THE SUSPENSION THEIRS (spillSuspendAccount, netlify/actions/spill.mjs): Badger SPILL may
         lift only a suspension it asked for, and `held` says which one that is. Migration 029's trigger clears it whenever
         `active` really moves; this clears it for the press that moves nothing, Suspend on an account SPILL had already
         switched off, so a later lift from SPILL cannot undo what a director just chose. */
      /* The last-super rule again inside the write (THE SAME RULE, ASKED AGAIN INSIDE THE WRITE, above), and a
         deactivation ends the person's sessions in the same statement rather than in six hours. */
      /* SEC-AUDIT F2, 13 November 2026 — THE SAME STATEMENT NOW FORGETS THE REMEMBERED DEVICES
         TOO (`forgot` below). A `rem:` row is not a session, so `ended` never reached it. It
         did no harm while the account was off — readSession and resume both re-check
         `active` — but the row survived, and a deactivate then reactivate cycle brought every
         remembered device back with the account, including any the pause was meant to cut
         off. The security audit of 12 November 2026 resumed one across exactly that cycle
         on the rig. Swept by the account named inside the row, as the merge sweeps it, and
         gated on a deactivation exactly as `ended` is. */
      const rigWrote = await rigOverlap(body);
      let put;
      try {
        put = await sql`
          WITH supers AS MATERIALIZED (
            SELECT username FROM people WHERE ${!body.active}::boolean AND tier = 'super' AND active
             ORDER BY username FOR UPDATE
          ),
          keeps AS (
            SELECT COUNT(*) FILTER (WHERE username = ${u}) = 0 OR COUNT(*) FILTER (WHERE username <> ${u}) > 0 AS ok
              FROM supers
          ),
          person AS (
            UPDATE people SET active = ${!!body.active}::boolean, exit_kind = '', updated_at = NOW(),
                              profile = CASE WHEN profile->'spillSuspension'->>'held' = 'true'
                                             THEN jsonb_set(profile, '{spillSuspension,held}', 'false'::jsonb) ELSE profile END
             WHERE username = ${u} AND (SELECT ok FROM keeps)
             RETURNING username
          ),
          ended AS (
            DELETE FROM sessions WHERE ${!body.active}::boolean AND username IN (SELECT username FROM person) RETURNING 1
          ),
          forgot AS (
            DELETE FROM kv WHERE ${!body.active}::boolean AND key LIKE 'rem:%' AND value ->> 'u' IN (SELECT username FROM person) RETURNING 1
          )
          SELECT (SELECT ok FROM keeps) AS ok, (SELECT COUNT(*) FROM person)::int AS wrote`;
      } finally { rigWrote(); }
      if (!put[0].ok) return no(MSG_LAST_SUPER);
      if (!put[0].wrote) return no(MSG_NO_ACCOUNT);
      /* THE VALUE BEFORE THE WRITE, for Change History (AD4OCT-9, his brief of 4 October 2026): the
         router records `_log.prev` beside the request, so the entry reads "changed the X from A to B"
         instead of "Previous value unavailable". Same field names as the request, so the two line up. */
      return ok({ _log: { target: u, prev: { username: u, active: rows[0].active !== false } } });
    },
  },

  /* ---------- adminSetExitStatus · tier `admin` ----------
     29 November 2026, his direction: beside Suspend, an admin can mark a member Graduated or
     Fired. Either mark ends access exactly as a suspension does — sign-in reads `active` alone,
     live sessions and remembered devices end in the same statement — and the mark is its own
     status (`people.exit_kind`, migration 074), shown wherever Suspended is shown. Restoring
     (kind "") brings the person back to Active and clears the mark. This is adminSetActive's
     door with the mark added: the same guards, in the same order, for the same reasons —
     AUTHZ-4's tier rule, the web administrator rules, and the last-super rule asked twice,
     once before and once inside the write. adminSetActive's own write now clears the mark too,
     so the two doors can never leave an account both suspended and graduated. No reason is
     asked for, here or anywhere on this path. The exit survey that follows a marking is
     netlify/actions/exitsurvey.mjs; marking offers it, it does not send it — sending always
     asks for its own confirmation there. */
  adminSetExitStatus: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      const kind = String(body.kind || "");
      if (["", "graduated", "fired"].indexOf(kind) === -1) {
        return no(fmt("srv:people:exit-kind", "Unable to Save. Choose Graduated, Fired, or Restore to Active."));
      }
      const targetActive = kind === "";
      const rows = await sql`SELECT tier, active, exit_kind FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      let msg = "";
      if (rows[0].tier === WEB_ADMIN_TIER) {
        msg = tierStatusRefusal(session,
          { username: u, tier: rows[0].tier, active: rows[0].active },
          { tier: rows[0].tier, active: targetActive });
      }
      if (!msg) msg = credentialTargetRefusal(session && session.t, rows[0].tier, session && session.u);
      if (!msg && isSuperTier(session && session.t)) {
        msg = tierStatusRefusal(session,
          { username: u, tier: rows[0].tier, active: rows[0].active },
          { tier: rows[0].tier, active: targetActive });
      }
      if (msg) {
        return { ...no(msg),
                 _log: { refused: true, target: u, summary: `Refused — ${msg}` } };
      }
      if (await wouldEmptySuper([{ username: u, tier: rows[0].tier, active: targetActive }])) {
        return no(MSG_LAST_SUPER);
      }
      const rigWrote = await rigOverlap(body);
      let put;
      try {
        put = await sql`
          WITH supers AS MATERIALIZED (
            SELECT username FROM people WHERE ${!targetActive}::boolean AND tier = 'super' AND active
             ORDER BY username FOR UPDATE
          ),
          keeps AS (
            SELECT COUNT(*) FILTER (WHERE username = ${u}) = 0 OR COUNT(*) FILTER (WHERE username <> ${u}) > 0 AS ok
              FROM supers
          ),
          person AS (
            UPDATE people SET active = ${targetActive}::boolean, exit_kind = ${kind}, updated_at = NOW(),
                              profile = CASE WHEN profile->'spillSuspension'->>'held' = 'true'
                                             THEN jsonb_set(profile, '{spillSuspension,held}', 'false'::jsonb) ELSE profile END
             WHERE username = ${u} AND (SELECT ok FROM keeps)
             RETURNING username
          ),
          ended AS (
            DELETE FROM sessions WHERE ${!targetActive}::boolean AND username IN (SELECT username FROM person) RETURNING 1
          ),
          forgot AS (
            DELETE FROM kv WHERE ${!targetActive}::boolean AND key LIKE 'rem:%' AND value ->> 'u' IN (SELECT username FROM person) RETURNING 1
          )
          SELECT (SELECT ok FROM keeps) AS ok, (SELECT COUNT(*) FROM person)::int AS wrote`;
      } finally { rigWrote(); }
      if (!put[0].ok) return no(MSG_LAST_SUPER);
      if (!put[0].wrote) return no(MSG_NO_ACCOUNT);
      return ok({ _log: { target: u,
        summary: kind === "graduated" ? "marked graduated" : kind === "fired" ? "marked fired" : "restored to active",
        prev: { username: u, active: rows[0].active !== false, exitKind: rows[0].exit_kind || "" },
        next: { exitKind: kind, active: targetActive } } });
    },
  },

  /* ---------- adminSetTest · tier `super` ----------
     AM7-2. Mark an account as a test account, or unmark it. A super admin's act and nothing else's: no account is ever a
     test account by inference. Stored on the profile (`test: true`), so it travels with the person through a backup and a
     restore; unmarking removes the key and the account is ordinary again everywhere at the next read. */
  adminSetTest: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT profile FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const was = (rows[0].profile || {}).test === true, on = body.test === true;
      /* Only the `test` key is written, so an overlapping write to any other field of this person keeps. */
      await sql`UPDATE people SET profile = (COALESCE(profile, '{}'::jsonb) - 'test'::text) || ${JSON.stringify(on ? { test: true } : {})}::jsonb,
                                  updated_at = NOW() WHERE username = ${u}`;
      return ok({ username: u, test: on, _log: { target: u, prev: { username: u, test: was } } });
    },
  },

  /* ---------- adminSetPublicOff · tier `super` ----------
     PUBLIC-PAGE REMOVAL, his ruling of 12 November 2026 (17:34): being shown on the public website is an
     admin's call — "if someone reaches out and doesn't want to be shown on the public website, the admin
     can make that call". A super admin takes a person off the public Team page entirely (name, photo, bio —
     teamEntry in netlify/actions/public.mjs reads the flag) or puts them back, from the person's screen in
     Admin, beside the test-account mark it mirrors. Stored as the profile flag `publicOff`, written as a
     profile patch like the member's own public-page saves; the flag the member's retired switch once wrote
     means this now, and a value a member set under the old switch simply stands as the current state until
     an admin changes it. Twin: adminSetPublicOff in the Mock. */
  adminSetPublicOff: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT profile FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const was = rows[0].profile || {}, profile = { ...was };
      const on = body.publicOff === true;
      if (on) profile.publicOff = true; else delete profile.publicOff;
      const refused = await writeProfilePatch(u, was, profile);
      if (refused) return no(refused);
      await noteTeamPhotoAfter(u);
      return ok({ username: u, publicOff: on, _log: { target: u, prev: { username: u, publicOff: was.publicOff === true }, next: { username: u, publicOff: on } } });
    },
  },

  /* ---------- adminSetSpillAdmin · tier `super` ----------
     SPILL-ADMIN, his message of 10 October 2026: "a unique role of SPILL Admin, but don't give it the SPILL tag, in order to
     have it be connectable to the SPILL website". Gives an account SPILL Admin or takes it away. A super admin's act and
     nothing else's, like the test-account mark above, and stored the same way: on the profile (`spillAdmin: true`), so it
     travels through a backup and a restore, and never in the SPILL role cell, so it is not membership (SPILL_ADMIN in
     netlify/lib/store.mjs says what reads it). TWO ACCOUNTS AT MOST (SPILL-ADMIN-TWO, 11 October 2026; SPILL_ADMIN_LIMIT
     there carries his words): giving it to a third is refused, naming the two who hold it, until it is taken off one of
     them. Until that day it was one account at a time. The write counts again in the same statement, so a holder who
     appears between the question and the write is refused too. Taking it away is never refused. Twin: adminSetSpillAdmin
     in the Mock, which names the holders in the same order. */
  adminSetSpillAdmin: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT profile FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const was = isSpillAdmin(rows[0].profile || {}), on = body.spillAdmin === true;
      /* the holders by address, byte for byte (COLLATE "C"), which is the order the Mock's sort() gives */
      const full = async () => {
        const h = await sql`SELECT username, name FROM people WHERE profile ->> 'spillAdmin' = 'true' AND username <> ${u} ORDER BY username COLLATE "C"`;
        return h.length >= SPILL_ADMIN_LIMIT
          ? no(fmt("srv:people:spill-admin-full", "Unable to Save. {names} hold {label}, the limit of {n} accounts. Remove it from one of them first.",
              { names: h.map((r) => shownName(r.name || r.username.split("@")[0])).join(" and "), label: SPILL_ADMIN, n: SPILL_ADMIN_LIMIT }))
          : null;
      };
      if (on && !was) { const refused = await full(); if (refused) return refused; }
      /* Only the `spillAdmin` key is written, so an overlapping write to any other field of this person keeps. */
      const wrote = on
        ? await sql`
            UPDATE people SET profile = (COALESCE(profile, '{}'::jsonb) - 'spillAdmin'::text) || '{"spillAdmin": true}'::jsonb, updated_at = NOW()
             WHERE username = ${u}
               AND (SELECT COUNT(*) FROM people o WHERE o.profile ->> 'spillAdmin' = 'true' AND o.username <> ${u}) < ${SPILL_ADMIN_LIMIT}::int
             RETURNING username`
        : await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) - 'spillAdmin'::text, updated_at = NOW() WHERE username = ${u} RETURNING username`;
      if (!wrote.length) return (await full()) || no(MSG_NO_ACCOUNT);
      return ok({ username: u, spillAdmin: on, _log: { target: u, prev: { username: u, spillAdmin: was } } });
    },
  },

  adminSetTier: {
    tier: "super",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      const tier = ["member", "director", "super", "webadmin"].includes(body.tier) ? body.tier : "";
      if (!tier) return no("That is not a tier.");
      const target = await sql`SELECT tier, active, profile FROM people WHERE username = ${u}`;
      if (!target.length) return no(MSG_NO_ACCOUNT);
      /* WHAT A ROLE CHANGE TAKES OFF WITH IT, named by the preview in Admin (roleChangeOpen in repo/assets/js/app.js), each
         only as what to remove. It goes in the one statement below with the tier, so a refusal changes nothing, and a
         person changing their own role is not stopped halfway by the role they just left. */
      const asked = body.remove && typeof body.remove === "object" && !Array.isArray(body.remove) ? body.remove : {};
      const goneGrants = (Array.isArray(asked.grants) ? asked.grants : []).map(String).filter(knownGrant);
      const goneRoles = Array.isArray(asked.spillRoles) ? spillRolesFromWord(asked.spillRoles.map(String).join(", ")) : [];
      if (goneRoles === null) {
        return no(fmt("srv:people:not-a-spill-role", "Unable to Save. Name a SPILL role: {roles}.", { roles: SPILL_ROLES.join(", ") }));
      }
      const heldProfile = target[0].profile || {};
      /* THE LIST THIS SAVE WAS MADE FROM. A preview names the role and the directorate it showed, because the role is what this
         writes and its Remove drops whatever directorate is stored. A save from a list that no longer holds changes nothing. The
         same two are asked again inside the write. */
      const listed = body.listed && typeof body.listed === "object" && !Array.isArray(body.listed) ? body.listed : null;
      const heldArea = heldProfile[AREA_FIELD] == null ? null : String(heldProfile[AREA_FIELD]);
      if (listed && (String(listed.tier || "") !== target[0].tier || String(listed.area || "") !== String(heldArea || areaOf(heldProfile) || ""))) {
        return no(msgRoleStale());
      }
      const rolesAsked = goneRoles.length > 0;
      const rolesNow = SPILL_ROLES.filter((r) => spillRolesOf(heldProfile).includes(r) && !goneRoles.includes(r)).join(", ");
      const dropKeys = [...(asked.area === true ? [AREA_FIELD] : []), ...(asked.spillAdmin === true ? ["spillAdmin"] : []), ...(rolesAsked && !rolesNow ? ["spillRole"] : [])];
      const setKeys = rolesAsked && rolesNow ? { spillRole: rolesNow } : {};
      const goneNow = [...new Set([...goneGrants, ...(tier === "member" ? DIRECTORS_ONLY : [])])];
      /* THE WEB ADMINISTRATOR RULES AT THIS DOOR (14 November 2026), from the one predicate:
         a super admin does not move another super admin, the web administrator tier is
         granted and taken away by the pinned account alone, and the pinned account's own
         tier does not move. A save that leaves the tier where it is but strips grants, an
         area or SPILL roles off ANOTHER super admin is a change to that account in the same
         sense, so it is asked the same question with the tier held. */
      {
        const guard = tierStatusRefusal(session,
          { username: u, tier: target[0].tier, active: target[0].active },
          { tier, active: target[0].active });
        /* The same question for a save that holds the tier but takes something off the
           account — grants, the area, SPILL roles — where the target sits at the top of
           the ladder: those removals ride this door, so they take the tier rule's answer. */
        const strips = goneNow.length > 0 || dropKeys.length > 0 || rolesAsked;
        let heldGuard = "";
        if (!guard && strips && tier === target[0].tier) {
          if (target[0].tier === WEB_ADMIN_TIER && String((session && session.u) || "") !== WEB_ADMIN_ACCOUNT) {
            heldGuard = MSG_WEBADMIN_TARGET;
          } else if (target[0].tier === "super" && String((session && session.u) || "") !== u
                     && String((session && session.t) || "") !== WEB_ADMIN_TIER) {
            heldGuard = MSG_SUPER_CHANGE;
          }
        }
        if (guard || heldGuard) {
          const said = guard || heldGuard;
          return { ...no(said),
                   _log: { refused: true, target: u, summary: `Refused — ${said}` } };
        }
      }
      /* The last super admin cannot demote themselves. Nobody could then promote anybody,
         and the only way back would be somebody with database access. S5 moved the counting
         into wouldEmptySuper() so that this door, adminSetActive and the roster upload cannot
         drift into three slightly different ideas of "the last one". */
      if (await wouldEmptySuper([{ username: u, tier, active: target[0].active }])) {
        return no(MSG_LAST_SUPER);
      }
      /* Apps Script could not reach into an issued session to change what it said, so this
         took effect at next sign-in. A session here is a row, so it CAN be updated, and it is,
         by `issued` below: a permission change that waits six hours is a permission change
         somebody has to remember.
         A4, 20 August 2026 — AND THE SENTENCE HAD NOT MOVED WITH THE CODE. The reply still
         said "the next time they sign in", which stopped being true the day the session UPDATE was
         written, and it was the one sentence a director read before deciding whether they still
         had to telephone somebody. The key is retired rather than reused: an override stored
         against the old key is a director's rewording of a sentence that is FALSE, and reusing
         the key would keep it on the screen.
         ONE STATEMENT: the last-super rule again inside the write (THE SAME RULE, ASKED AGAIN INSIDE THE WRITE, above),
         the person's tier and every issued session's tier. A failure anywhere in it writes none of them, so a session
         never holds a tier its person no longer has, and the reply is the router's failure. A demotion to member takes
         the directors-only grants off the profile in the same write (DIRECTORS_ONLY, above); every other grant stays. */
      const rigWrote = await rigOverlap(body);
      let put;
      try {
        put = await sql`
          WITH supers AS MATERIALIZED (
            SELECT username FROM people WHERE ${tier !== "super"}::boolean AND tier = 'super' AND active
             ORDER BY username FOR UPDATE
          ),
          keeps AS (
            SELECT COUNT(*) FILTER (WHERE username = ${u}) = 0 OR COUNT(*) FILTER (WHERE username <> ${u}) > 0 AS ok
              FROM supers
          ),
          person AS (
            UPDATE people SET tier = ${tier}, updated_at = NOW(),
                              profile = ((CASE WHEN cardinality(${goneNow}::text[]) > 0 AND jsonb_typeof(profile -> 'grants') = 'array'
                                             THEN (profile - 'grants') || COALESCE(NULLIF(
                                                    jsonb_build_object('grants', (profile -> 'grants') - ${goneNow}::text[]),
                                                    '{"grants": []}'::jsonb), '{}'::jsonb)
                                             ELSE profile END) - ${dropKeys}::text[]) || ${JSON.stringify(setKeys)}::jsonb
             WHERE username = ${u} AND (SELECT ok FROM keeps)
               AND (NOT ${rolesAsked}::boolean OR (profile ->> 'spillRole') IS NOT DISTINCT FROM ${heldProfile.spillRole == null ? null : String(heldProfile.spillRole)}::text)
               AND (NOT ${!!listed}::boolean OR (tier = ${target[0].tier} AND (profile ->> ${AREA_FIELD}::text) IS NOT DISTINCT FROM ${heldArea}::text))
             RETURNING username
          ),
          issued AS (
            UPDATE sessions SET tier = ${rigSessionTier(body, tier)} WHERE username IN (SELECT username FROM person) RETURNING 1
          )
          SELECT (SELECT ok FROM keeps) AS ok, (SELECT COUNT(*) FROM person)::int AS wrote`;
      } finally { rigWrote(); }
      if (!put[0].ok) return no(MSG_LAST_SUPER);
      /* A person's SPILL roles moved after this request read them: nothing was written, so nothing is half done. */
      if (!put[0].wrote) {
        /* A save from a list whose person was deleted or merged between the read and this write wrote nothing because
           there is nobody to write to; saying the list is out of date sends the reader to reopen a list the person is
           not on (SESSION3-AFTER line 18). */
        if (listed && !(await sql`SELECT username FROM people WHERE username = ${u}`).length) return no(MSG_NO_ACCOUNT);
        return no(listed ? msgRoleStale() : rolesAsked ? msgSaveConflict() : MSG_NO_ACCOUNT);
      }
      /* THE STORED ROW, read after the write, for the preview to compare with what it listed. It is read here, not asked for
         afterwards, because someone who has just given up Super Admin cannot ask. */
      const stored = (await sql`SELECT tier, active, profile FROM people WHERE username = ${u}`)[0];
      /* the tier before the write, for Change History (AD4OCT-9) */
      return ok({ note: "Saved. It takes effect now, including for anyone already signed in.",
                  person: stored, grants: grantsOf(stored), area: areaOf(stored.profile),
                  _log: { target: u, prev: { username: u, tier: target[0].tier, grants: grantsOf(target[0]), area: areaOf(heldProfile),
                                             spillRole: spillRoleOf(heldProfile), spillAdmin: isSpillAdmin(heldProfile) },
                          next: { username: u, tier: stored.tier, grants: grantsOf(stored), area: areaOf(stored.profile),
                                  spillRole: spillRoleOf(stored.profile), spillAdmin: isSpillAdmin(stored.profile) } } });
    },
  },

  /* ---- one specific thing one specific person may do ----
     Q24, and a deliberate narrow unlock of "no roles beyond member/director/super". A grant
     sits ON TOP of a role; it is not a fourth role. Super only, because handing out permission
     is the thing the super tier is FOR — and because a director who could grant would be able
     to grant themselves whatever a grant unlocks.

     The whole list is sent every time and replaces what is stored, rather than add/remove
     messages. Two directors saving from two screens then produce a last-writer-wins result a
     person can see and correct, instead of a merge nobody can reconstruct. */
  adminSetGrants: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT username, tier, profile FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const asked = Array.isArray(body.grants) ? body.grants.map((g) => String(g || "")) : [];
      const unknown = asked.filter((g) => !knownGrant(g));
      const keep = asked.filter(knownGrant);
      const directors = keep.some(directorsOnlyGrant);
      if (rows[0].tier === "member" && directors) return no(MSG_GRANT_DIRECTORS);
      /* Only the `grants` key is written, so a write to any other field of this person that overlaps this one keeps. A
         directors-only grant is written only while the stored tier is above member, asked in the write itself, so a
         demotion that lands between the read above and this write refuses the whole list in the same sentence. */
      const rigWrote = await rigOverlap(body);
      let put;
      try {
        put = await sql`
          UPDATE people SET profile = (COALESCE(profile, '{}'::jsonb) - 'grants'::text) || ${JSON.stringify(keep.length ? { grants: keep } : {})}::jsonb,
                            updated_at = NOW()
           WHERE username = ${u} AND (tier <> 'member' OR NOT ${directors}::boolean)
           RETURNING tier`;
      } finally { rigWrote(); }
      if (!put.length) return (await sql`SELECT 1 FROM people WHERE username = ${u}`).length ? no(MSG_GRANT_DIRECTORS) : no(MSG_NO_ACCOUNT);
      /* A grant on a super admin changes nothing — they could already do all of it — and
         saying so is more use than storing it silently and letting somebody believe it mattered. */
      const note = put[0].tier === "super"
        ? "Saved. A super admin can already do all of these, so it changes nothing for them."
        : put[0].tier === WEB_ADMIN_TIER
          ? "Saved. A Web Administrator can already do all of these, so it changes nothing for them."
          : (keep.length ? MSG_SAVED : "Saved. They now have only what their role gives them.");
      /* the grants before the write, for Change History (AD4OCT-9) */
      return ok({ grants: keep, note, ignored: unknown,
                  _log: { target: u, prev: { username: u, grants: (rows[0].profile || {}).grants || [] } } });
    },
  },

  /* ---- which directorate's page this person may edit ----
     S2, 11 August 2026. The `area` tier used to resolve from `profile.directorate`, a roster
     cell any director could write, matched by substring. It now resolves from `profile.area`,
     and this is the only action that writes it.

     SUPER ONLY, for the same reason adminSetTier and adminSetGrants are: handing out permission
     is what the super tier is for, and a director who could set their own area would be back
     where S2 started, one request from any directorate's page.

     STORED AS AN ID, NEVER AS A TITLE. `areaId()` refuses anything outside the closed set, so
     the value in the column is always one of five strings or absent — a page cannot be handed
     over by a typo, and a renamed area title changes nothing about who may edit it.

     "" CLEARS IT, and clearing is a real decision: somebody who moves off a directorate should
     stop being able to edit its page that afternoon, not at the next roster upload. */
  adminSetPersonArea: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT username, profile FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const asked = String(body.area || "").trim().toLowerCase();
      if (asked && !areaId(asked)) return no(fmt("srv:general:that-is-not-an-area", "That is not an area."));
      const before = areaOf(rows[0].profile || {});
      /* Only the area key is written, so an overlapping write to any other field of this person keeps. */
      await sql`UPDATE people SET profile = (COALESCE(profile, '{}'::jsonb) - ${AREA_FIELD}::text) || ${JSON.stringify(asked ? { [AREA_FIELD]: asked } : {})}::jsonb,
                                  updated_at = NOW()
                WHERE username = ${u}`;
      /* The catalogue is NOT echoed here. adminPerson carries it (`areaCatalogue`) and one list
         in one reply is one list; a save that also hands back the options is a second place for
         them to drift. */
      return ok({
        area: asked,
        note: asked ? MSG_SAVED : fmt("srv:area:cleared", "Saved. They no longer edit a directorate page."),
        _log: { target: u, summary: `${AREA_LABEL}: ${before || "none"} → ${asked || "none"}` },
      });
    },
  },

  /* ---------- ONE ACCOUNT, TWO ADDRESSES ----------
     Nicholas, 1 August 2026: "I want to have one account where I can sign in with either
     nicholas or sinn @badgersupports.org ... it's okay if you purge the access of one of them
     for example, provide me a new starting password."

     An alias is NOT a second account. It resolves to the kept account's username before
     anything is looked up, so the password, the training history, the permissions and the
     record are all one thing whichever address was typed. See netlify/lib/auth.mjs.

     Super only, all three. Adding an address that signs somebody in is the widest thing on
     this site: it is the sign-in surface itself, not a page inside it. */

  adminAddAlias: {
    tier: "super",
    async run({ body }) {
      const u = String(body.username || "").trim().toLowerCase();
      const alias = String(body.alias || "").trim().toLowerCase();
      if (!alias || alias.indexOf("@") === -1) return no("That does not look like an email address.");
      const who = await sql`SELECT username FROM people WHERE username = ${u}`;
      if (!who.length) return no(MSG_NO_ACCOUNT);
      /* THE THREE REFUSALS, and each one is a real way to lock somebody out.
         1. an address that is already an ACCOUNT would be shadowed by nothing — resolution
            prefers the real row — so the alias would silently never work
         2. an address already aliased to somebody ELSE would mean two accounts claim it
         3. an address aliased to this same account twice is a no-op worth saying out loud */
      const isAccount = await sql`SELECT username FROM people WHERE username = ${alias}`;
      if (isAccount.length) {
        return no("That address is its own account already. Merge it into this one instead, which keeps the training history.");
      }
      const taken = await sql`SELECT username FROM person_alias WHERE alias = ${alias}`;
      if (taken.length && taken[0].username !== u) return no("Another account already signs in with that address.");
      if (taken.length) return ok({ aliases: await aliasesFor(u), note: "That address already signs in to this account." });
      await sql`INSERT INTO person_alias (alias, username, note) VALUES (${alias}, ${u}, ${String(body.note || "")})`;
      /* an added address had no value before it (AD4OCT-9): "from blank to the address" */
      return ok({ aliases: await aliasesFor(u), note: "Saved. They can sign in with either address, using the same password.",
                  _log: { target: u, prev: { username: u, alias: "" } } });
    },
  },

  adminRemoveAlias: {
    tier: "super",
    async run({ body }) {
      const alias = String(body.alias || "").trim().toLowerCase();
      const rows = await sql`DELETE FROM person_alias WHERE alias = ${alias} RETURNING username`;
      if (!rows.length) return no("Nothing signs in with that address.");
      /* a removed address reads "from the address to blank" (AD4OCT-9) — the request names only the
         address, so `next` is said rather than left to be the request */
      return ok({ aliases: await aliasesFor(rows[0].username), note: "Removed. That address no longer signs in.",
                  _log: { target: rows[0].username, prev: { alias }, next: { alias: "" } } });
    },
  },

  /* MERGE. Two accounts become one, and the absorbed address keeps working as an alias.

     WHAT MOVES AND WHAT DOES NOT, each decided rather than defaulted. A person-linked table
     missing from this account is a defect, not a default: docs/ARCHITECTURE.md (Tables) holds
     the classification rule a new table must satisfy before its migration ships (C-D1,
     13 November 2026), and the migration states its merge treatment in its own header.
       · progress — moved, but only where the kept account does not already have that item.
         A tick is a tick; the kept account's own record wins a collision because it is the one
         the person has been looking at.
       · the typed acknowledgement name — carried with its progress row, same rule.
       · prefs — moved only if the kept account has none. Merging two sets of preferences means
         choosing between them silently, and there is nothing to choose between.
       · grants — the UNION, because a named grant only ever widens (see lib/grants.mjs) and
         dropping one silently takes away a job somebody was doing.
       · profile fields — filled in from the absorbed account only where the kept one is BLANK.
         Never overwritten: the kept account is the one the person chose to keep.
       · credentials, sessions, remember tokens — NOT moved. They go with the row, and a merge
         that leaves two live passwords has not merged anything. The kept account's own password is
         the one left, and nothing below replaces it.
       · passkey credentials — MOVED (migration 053, C-D1): they are the same person's key, not
         a password, so they follow the person like google_identities do. A credential id the
         kept account already holds stays the kept account's. Passkey CHALLENGES are not moved:
         five-minute ceremony state, gone with the row by cascade.
       · the sign-in log — left alone. It is a record of what happened, and rewriting history
         to make it tidier is the one thing a log must never do.

     NO RESET — MERGE-KEEP-PASSWORD, his ruling of 10 October 2026: "when merge accounts happen, the
     password should not reset. It should just use the password of the current account". The absorbed
     account's password stops working with its row; the kept account's own password is untouched, and it
     is the one both addresses now sign in with. A merge used to offer a temporary password (`reset: true`,
     ticked by default on the person page) that replaced the kept account's own; a `reset` sent by an
     older page is now ignored. Somebody who wants a fresh code has Reset Password on the same page
     (adminResetPassword below), now the one writer of a reset code. */
  adminMergePeople: {
    tier: "super",
    async run({ body, session }) {
      const keep = String(body.keep || "").trim().toLowerCase();
      const absorb = String(body.absorb || "").trim().toLowerCase();
      if (!keep || !absorb) return no("Name both accounts.");
      if (keep === absorb) return no("Those are the same account.");
      const a = await sql`SELECT username, name, tier, profile, subject, spill_exported_at FROM people WHERE username = ${keep}`;
      const b = await sql`SELECT username, name, tier, active, profile, subject, spill_exported_at FROM people WHERE username = ${absorb}`;
      if (!a.length || !b.length) return no(MSG_NO_ACCOUNT);
      /* BADGER SPILL, 7 October 2026 — REFUSED BEFORE ANYTHING IS WRITTEN. Both accounts are known to
         Badger SPILL, each with its own permanent supporter record there; merging them here would
         leave SPILL two people for one. Which SPILL record survives is SPILL's decision, made there
         first (integrations/intranet/README.md in the badger-spill repository). */
      if (a[0].spill_exported_at && b[0].spill_exported_at) {
        return no(fmt("srv:people:merge-both-in-spill",
          "Both accounts are linked to Badger SPILL. Ask the SPILL technical administrator to combine the SPILL records first, then merge here."));
      }
      /* You cannot absorb the account you are signed in with: the merge deletes it, and the
         session would be deleted underneath the request that asked for it. */
      if (absorb === session.u) return no("That is the account you are signed in with. Sign in as the one you are keeping first.");
      /* THE WEB ADMINISTRATOR RULES AT THIS DOOR (14 November 2026). A merge deletes the
         absorbed account, which is a change of its tier and status in the strongest form:
         the predicate is asked with the state a deletion leaves (no tier, not active), so
         absorbing a super admin takes a web administrator, absorbing a web administrator
         takes the pinned account, and the pinned account cannot be absorbed at all. */
      {
        const guard = tierStatusRefusal(session,
          { username: absorb, tier: b[0].tier, active: b[0].active },
          { tier: "member", active: false });
        if (guard) return no(guard);
      }
      /* A CATEGORY THE MERGE CANNOT SETTLE IS REFUSED HERE, BEFORE ANYTHING IS WRITTEN, so both accounts stay as they
         were. A challenge holds one entry per person, and two entries in one challenge are two different answers. */
      const sameChallenge = await sql`
        SELECT c.title FROM challenge_entries a
          JOIN challenge_entries k ON k.challenge = a.challenge AND k.username = ${keep}
          JOIN challenges c ON c.id = a.challenge
         WHERE a.username = ${absorb} ORDER BY c.title LIMIT 1`;
      if (sameChallenge.length) return no(msgMergeSameChallenge(sameChallenge[0].title));
      /* Taking the absorbed account away must leave an active super admin, asked before anything is written and again
         by the delete below (THE SAME RULE, ASKED AGAIN INSIDE THE WRITE, above). */
      if (await wouldEmptySuper([{ username: absorb, tier: "member", active: false }])) return no(MSG_LAST_SUPER);
      const rigWrote = await rigOverlap(body);

      const moved = { progress: 0, prefs: 0, grants: 0, fields: [], acceptances: 0, photo: "", remembered: 0, passkeys: 0,
                      challenges: 0, goals: 0, goalUpdates: 0, points: 0, badges: 0, quiz: 0, purchases: 0, items: 0,
                      daily: 0, trail: 0, compass: 0, ratings: 0, usage: 0 };
      /* THE FIRST WRITE: it is the one the check above guards, so an entry made in the meantime fails the merge here,
         on its unique key, while nothing else has been written. */
      moved.challenges = (await sql`UPDATE challenge_entries SET username = ${keep} WHERE username = ${absorb} RETURNING challenge`).length;

      /* EVERY STEP BELOW IS A MOVE, so a merge stopped partway — refused at its delete, or failed — and pressed again ends
         exactly where one uninterrupted merge would: a row is re-pointed, or taken off the absorbed account and written to
         the kept one in the same statement, and a second run finds nothing left to take. A step that only reads the
         absorbed account (the profile, the agreements) writes the same result however often it runs. */
      /* a training mark the kept account already holds for the same item stands; the absorbed one goes with it */
      moved.progress = (await sql`
        WITH gone AS (DELETE FROM progress WHERE username = ${absorb} RETURNING year, module_id, item_id, done, note)
        INSERT INTO progress (year, username, module_id, item_id, done, note, updated_at)
        SELECT year, ${keep}, module_id, item_id, done, note, NOW() FROM gone
        ON CONFLICT (year, username, module_id, item_id) DO NOTHING RETURNING item_id`).length;

      /* the kept account's own settings stand; the absorbed account's move only to a kept account that has none */
      moved.prefs = (await sql`
        WITH gone AS (
          DELETE FROM prefs WHERE username = ${absorb} AND NOT EXISTS (SELECT 1 FROM prefs WHERE username = ${keep}) RETURNING value
        )
        INSERT INTO prefs (username, value, updated_at) SELECT ${keep}, value, NOW() FROM gone
        ON CONFLICT (username) DO NOTHING RETURNING username`).length;

      const keepProf = { ...(a[0].profile || {}) };
      const gone = b[0].profile || {};
      const union = Array.from(new Set([...(keepProf.grants || []), ...(gone.grants || [])])).filter(knownGrant);
      moved.grants = union.length - (keepProf.grants || []).length;
      if (union.length) keepProf.grants = union;
      for (const f of FIELDS) {
        /* `f.core`, NOT `!f.profile` — found 4 October 2026 (MR-2). The registry in
           netlify/lib/fields.mjs sets `profile` only on the five core fields (to false) and leaves
           it undefined everywhere else, so `!f.profile` skipped EVERY field: on the live site a
           merge has never carried a phone number, a graduation term or a SPILL role across, while
           the Mock — which walks the profile's own keys — always did. The trap adminFieldValues'
           note below names, in a second place. */
        if (f.core) continue;
        const have = keepProf[f.key];
        const theirValue = gone[f.key];
        if (f.type === "spill") {
          /* MR-2 — BOTH ACCOUNTS' ROLES ARE KEPT. "Keep what the kept account has" is right for a
             phone number and wrong for a set: a Student Supporter merged with their own
             Response Coordinator address used to come out holding one role. Each account is read
             as the roles it holds, so a label saved before 9 October 2026 counts and a general
             "Coordinator" adds nothing. Twin in the Mock. */
          const mine = spillRoleOf(keepProf);
          const both = spillRolesJoin(mine, spillRoleOf(gone));
          if (theirValue && both !== mine) { keepProf[f.key] = both; moved.fields.push(f.label); }
        } else if ((have === undefined || have === null || have === "") && theirValue) {
          keepProf[f.key] = theirValue;
          moved.fields.push(f.label);
        }
      }
      /* SPILL-ADMIN — the absorbed account may hold SPILL Admin, and the person still does. It is not a roster field, so the
         loop above never sees it. A merge never adds a holder, so it never passes SPILL_ADMIN_LIMIT: the absorbed row is
         deleted below, and two holders merged become one. Twin: the Mock's merge, which walks every key of the absorbed
         profile and so carries it too. */
      if (isSpillAdmin(gone) && !isSpillAdmin(keepProf)) { keepProf.spillAdmin = true; moved.fields.push(SPILL_ADMIN); }
      if (!keepProf.publicDisplay && gone.publicDisplay) { keepProf.publicDisplay = gone.publicDisplay; moved.fields.push(fmt("srv:people:public-team-display", "Public Team Display")); }
      await sql`UPDATE people SET profile = ${JSON.stringify(keepProf)}::jsonb, updated_at = NOW() WHERE username = ${keep}`;

      /* The absorbed address, and anything that already signed in to it, now sign in here.
         Re-pointed rather than deleted, so nobody's working address stops working. */
      await sql`UPDATE person_alias SET username = ${keep} WHERE username = ${absorb}`;
      await sql`DELETE FROM person_alias WHERE alias = ${keep}`;
      await sql`INSERT INTO person_alias (alias, username, note)
                VALUES (${absorb}, ${keep}, 'merged')
                ON CONFLICT (alias) DO UPDATE SET username = ${keep}`;
      /* CF-41 — the form sync's open questions follow the person too. An item left naming the
       * absorbed account could never be settled by a writing choice: its write matched no
       * record, and the provenance insert that followed failed on its foreign key, so the
       * item errored on every genuine resolution and only dismissal could close it. */
      await sql`UPDATE form_sync_queue SET username = ${keep} WHERE username = ${absorb} AND status = 'open'`;
      /* GOOGLE-SIGNIN, 30 October 2026 — a Google account bound to the absorbed person belongs to the same person now.
         Binding grants nothing by itself: every Google sign-in still has to resolve both addresses to this account. */
      await sql`UPDATE google_identities SET username = ${keep} WHERE username = ${absorb}`;
      /* NATIVE PASSKEYS, 13 November 2026 (053, C-D1) — the absorbed account's passkeys move to the
         kept account, as its Google identities do above: they are the same person's keys. One the
         kept account already holds (the same credential id on both) stays the kept account's; the
         absorbed copy is swept by the delete, and would cascade with the row regardless. */
      moved.passkeys = (await sql`
        UPDATE passkey_credentials SET username = ${keep} WHERE username = ${absorb}
          AND credential_id NOT IN (SELECT credential_id FROM passkey_credentials WHERE username = ${keep})
          RETURNING credential_id`).length;
      await sql`DELETE FROM passkey_credentials WHERE username = ${absorb}`;

      /* DATA-003, 3 September 2026 — THE AGREEMENT COMES ACROSS TOO.
         Somebody who agreed to the privacy notice under the absorbed address was held at the
         notice screen for ever afterwards, because the router's gate reads one username and
         only the director's pane resolved the alias — so the pane said "agreed" and the site
         said "agree first". The newest acceptance is copied forward under the surviving name,
         with the original version, hash and timestamp; the row it came from stays where it is,
         because `acceptances` is append-only by trigger. See carryAcceptancesForward in
         netlify/lib/notice.mjs for why this is a row and not a third reader of `person_alias`.
         BEFORE the delete, with everything else that moves across. */
      moved.acceptances = await carryAcceptancesForward(absorb, keep);

      /* DATA-004, 3 September 2026 — THE TWO THINGS IN `kv` THAT NO CASCADE REACHES.
       *
       * `kv` has no foreign key to `people` — it cannot have one, it is a key/value table whose
       * keys are strings — so a merge left two kinds of row behind naming an account that no
       * longer exists.
       *
       * THE PHOTO. `photo:<absorbed>` was orphaned: unreachable, because every reader keys on
       * `people.username`, and never swept, because nothing sweeps kv by name. It is up to
       * 24,000 characters of somebody's face sitting in the database under a name the site no
       * longer knows. It MOVES to the kept account when that account has none — the merge
       * already fills empty fields from the absorbed record and a photo is one more of them —
       * and is deleted otherwise, because a second face for one person is not a fallback.
       *
       * THE REMEMBER TOKENS. `rem:<hash>` is a remembered device, and the value names the
       * account it belongs to. The `people` row is deleted below, so `resume` would answer
       * "That account is not active" — they were already dead, and a dead credential that
       * survives is still a credential. Swept by the account named INSIDE the row, because the
       * key is a hash of the token and nothing about it can be matched on.
       *
       * THE COMMENT BELOW USED TO SAY CASCADES TOOK THE REMEMBER TOKENS. They are not rows in
       * `sessions`; they never cascaded, and the sentence read as though the job was done. */
      const keepPhoto = String((await kvGet(`photo:${keep}`, "")) || "");
      const gonePhoto = String((await kvGet(`photo:${absorb}`, "")) || "");
      if (gonePhoto) {
        if (!keepPhoto) { await kvSet(`photo:${keep}`, gonePhoto); moved.photo = "moved"; }
        else moved.photo = "archived";
        /* EDIT-5, 16 September 2026 · ARCHIVED, NEVER DELETED — his standing rule, and this was
           the one place on the merge path that broke it. `kvDel` took the absorbed account's
           face outright whenever the kept account already had one, and a merge run against the
           wrong pair of addresses could not be undone. The row moves to its own key instead,
           stamped so two merges of the same address cannot write over each other, and it stays
           in the site backup like every other kv row.
           IT IS STILL UNDER `photo:` — the shape this brief asked for — and the one reader that
           scans that prefix, `directory` in netlify/actions/content.mjs, skips the archive shape
           `:merged:<digits>` rather than mapping an archived face to a member.
           CORRECTED 16 September 2026 by review (R3). This said the skip was "belt as well as
           braces" because "an address has no colon" — which is not what this codebase's rule
           says. `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` (line 869 below) permits exactly one, so a local
           part spelled `we:ird` imports as `create`, and the wide skip took that member's face
           out of the directory. It is not belt and braces in the other direction either: a tail
           like `a@b.c:merged:1` satisfies the same rule, so the skip does real work. What it
           says is that `photo:<name>` means a member's face and nothing else may claim to. */
        /* SWP-6 (R3 residual 2, addendum 9 Batch 1, 5 Oct 2026) — ARCHIVED UNDER ITS OWN PREFIX, `photoarch:<absorb>:<ts>`.
           Under `photo:` every archived face was returned by the `photo:` scan `boot` and `directory` make on every
           signed-in page load — one more base64 picture per merge, forever. Still archived, never deleted (EDIT-5); still in
           the site backup like every kv row; only no longer read on each page. A face archived the old way moves across the
           next time a merge runs, so the scan stops growing without a migration over live rows. */
        await kvSet(`photoarch:${absorb}:${Date.now()}`, gonePhoto);
        await kvDel(`photo:${absorb}`);
      }
      for (const r of await kvPrefix("photo:")) {
        const m = /^(.*):merged:(\d+)$/.exec(r.key.slice(6));
        if (m) { await kvSet(`photoarch:${m[1]}:${m[2]}`, r.value); await kvDel(r.key); }
      }
      const keepPortrait = await kvGet(`portrait:${keep}`, ""), gonePortrait = await kvGet(`portrait:${absorb}`, "");
      if (!keepPhoto && gonePhoto) {
        if (keepPortrait) await kvSet(`portraitarch:${keep}:${Date.now()}`, keepPortrait);
        if (gonePortrait) await kvSet(`portrait:${keep}`, gonePortrait); else await kvDel(`portrait:${keep}`);
      }
      if (gonePortrait) { await kvSet(`portraitarch:${absorb}:${Date.now()}`, gonePortrait); await kvDel(`portrait:${absorb}`); }
      const remGone = await sql`
        DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${absorb} RETURNING key`;
      moved.remembered = remGone.length;

      /* REPORTS-7OCT, 7 October 2026 — AN ISSUE REPORT IS OPEN WORK, NOT THE ABSORBED ACCOUNT'S ALONE. Without this the
         cascade below would delete every report the absorbed account sent, fixed or not, and leave its name on every
         report it closed pointing at nobody. Both move to the kept account. */
      await sql`UPDATE issue_reports SET username = ${keep} WHERE username = ${absorb}`;
      await sql`UPDATE issue_reports SET status_by = ${keep} WHERE status_by = ${absorb}`;
      /* SUGGEST-20OCT, 20 October 2026 — A RESOURCE SUGGESTION IS OPEN WORK TOO, moved for the same reason. */
      await sql`UPDATE resource_suggestions SET username = ${keep} WHERE username = ${absorb}`;
      await sql`UPDATE resource_suggestions SET status_by = ${keep} WHERE status_by = ${absorb}`;
      /* WELCOME-EMAIL, 8 October 2026 — AN EMAIL TO THE ABSORBED ADDRESS IS THE KEPT PERSON'S. Kept as history, moved to
         the kept account, so the cascade below does not take it. One the kept account already has open of the same kind
         is the one that stands, and the absorbed one is removed (one open email of a kind a person, migration 026); an
         approved one goes back to pending, because it was drawn for the address that is going. */
      await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW()
                 WHERE username = ${absorb} AND kind <> 'test' AND left(kind, 4) NOT IN ('vol_', 'inv_', 'hir_', 'rpt_')
                   AND state IN ('pending', 'approved', 'sending', 'failed')
                   AND kind IN (SELECT kind FROM mail_outbox WHERE username = ${keep} AND state IN ('pending', 'approved', 'sending', 'failed'))`;
      await sql`UPDATE mail_outbox SET state = 'pending', subject = '', html = '', body = '', reply_to = '', from_name = '',
                       approved_by = '', approved_at = NULL, send_after = NULL
                 WHERE username = ${absorb} AND kind <> 'test' AND left(kind, 4) NOT IN ('vol_', 'inv_', 'hir_', 'rpt_') AND state = 'approved'`;
      /* VOLUNTEER-SIGNUPS, 19 October 2026 — A VOLUNTEER EMAIL IS ABOUT A SIGN-UP, and the sign-up moves below, so a waiting
         one stays waiting and goes to the kept address: it is drawn when the sender takes it, from the sign-up as it is
         then. Several may be open at once, one per sign-up, so none is removed for the kept account having its own. */
      await sql`UPDATE mail_outbox SET to_addr = ${keep} WHERE username = ${absorb} AND left(kind, 4) = 'vol_' AND state = 'approved'`;
      /* INVITE-21OCT, 21 October 2026 — AN INVITATION EMAIL'S `username` IS THE DIRECTOR WHO SENT IT, never the person it
         goes to, so it moves with the director like any row they made and is left out of the two statements above: it
         stands or falls with its invitation (netlify/actions/invites.mjs), not with the kept account's own emails. The
         invitations a director made, cancelled or released move too, so their list and the record follow the person. */
      await sql`UPDATE account_invites SET created_by = ${keep} WHERE created_by = ${absorb}`;
      await sql`UPDATE account_invites SET cancelled_by = ${keep} WHERE cancelled_by = ${absorb}`;
      await sql`UPDATE account_invites SET released_by = ${keep} WHERE released_by = ${absorb}`;
      /* APPLICATION-FORMS-24OCT, 24 October 2026 — a letter a person confirmed beside an application stays theirs
         (migration 035): the record of who linked it follows the person, as the invitations above do. */
      await sql`UPDATE public_form_letter_links SET linked_by = ${keep} WHERE linked_by = ${absorb}`;
      await sql`UPDATE hiring_application_state SET account_username = ${keep},revision=revision+1,updated_at=NOW() WHERE account_username = ${absorb}`;
      await sql`UPDATE public_form_submissions SET owner = ${keep}, updated_at = NOW() WHERE owner = ${absorb}`;
      await sql`UPDATE mail_outbox SET username = ${keep} WHERE username = ${absorb}`;
      await sql`UPDATE mail_outbox SET created_by = ${keep} WHERE created_by = ${absorb}`;
      await sql`UPDATE mail_outbox SET approved_by = ${keep} WHERE approved_by = ${absorb}`;
      /* VOLUNTEER-SIGNUPS, 19 October 2026 — A SIGN-UP AND A MANUAL ENTRY ON SOMEBODY'S RECORD ARE THE PERSON'S, so they
         move rather than going with the cascade below (migration 031 ties both to people). An entry the kept account already
         holds for the same event, or the same title on the same day, is voided on the absorbed side with the reason, so the
         record counts it once; a press key the kept account already used is cleared, so the move cannot collide. */
      await sql`UPDATE vol_credits a SET state = 'void', voided_by = ${session.u}, voided_at = NOW(),
                       void_reason = 'Merged into ' || ${keep} || ', which already had this entry.'
                 WHERE a.username = ${absorb} AND a.state = 'active'
                   AND EXISTS (SELECT 1 FROM vol_credits k WHERE k.username = ${keep} AND k.state = 'active'
                                 AND ((a.event_id <> '' AND k.event_id = a.event_id)
                                   OR (a.event_id = '' AND k.event_id = '' AND lower(k.title) = lower(a.title) AND k.date = a.date)))`;
      await sql`UPDATE vol_credits SET username = ${keep} WHERE username = ${absorb}`;
      await sql`UPDATE vol_signups SET request_key = '' WHERE username = ${absorb} AND request_key <> ''
                   AND request_key IN (SELECT request_key FROM vol_signups WHERE username = ${keep})`;
      await sql`UPDATE vol_signups SET username = ${keep} WHERE username = ${absorb}`;
      await sql`UPDATE vol_signups SET ended_by = ${keep} WHERE ended_by = ${absorb}`;
      await sql`UPDATE vol_audit SET actor = ${keep} WHERE actor = ${absorb}`;

      /* EVERY OTHER RECORD THE ABSORBED ACCOUNT HOLDS MOVES BEFORE THE DELETE BELOW, whose cascade would take it. A row
         keyed only by its own id moves whole; a row keyed by the person and something else meets the kept account's own
         row for the same thing, and the kept row stands. Where both rows hold coins, the absorbed row's coins are added
         to the kept row, so the coin wallet after the merge is the two wallets added together. A third member's row is
         never moved: a purchase keeps its owner, and only the buyer or the owner that is the absorbed account changes. */
      const count = async (q) => (await q).length;
      moved.goals = await count(sql`UPDATE goals SET username = ${keep} WHERE username = ${absorb} RETURNING id`);
      moved.goalUpdates = await count(sql`UPDATE goal_updates SET author = ${keep} WHERE author = ${absorb} RETURNING id`);
      /* a ledger row's `dkey` names the act and stays as it is: it is unique across every account already */
      moved.points = await count(sql`UPDATE rewards SET username = ${keep} WHERE username = ${absorb} RETURNING id`);
      /* one award of a badge per person: the kept award stands and takes the absorbed award's cost, and the absorbed award
         of the same badge goes in the same statement */
      await sql`
        WITH gone AS (
          DELETE FROM badge_awards a WHERE a.username = ${absorb}
             AND a.badge IN (SELECT badge FROM badge_awards WHERE username = ${keep})
          RETURNING a.badge, a.cost
        )
        UPDATE badge_awards k SET cost = k.cost + g.cost FROM gone g
         WHERE k.username = ${keep} AND k.badge = g.badge AND g.cost > 0`;
      moved.badges = await count(sql`
        UPDATE badge_awards SET username = ${keep} WHERE username = ${absorb}
           AND badge NOT IN (SELECT badge FROM badge_awards WHERE username = ${keep}) RETURNING id`);
      /* `qid` only stops one answer being saved twice; an answer whose id the kept account already used keeps its row
         and loses the id */
      await sql`UPDATE people_quiz a SET qid = NULL WHERE a.player = ${absorb} AND a.qid IS NOT NULL
                   AND EXISTS (SELECT 1 FROM people_quiz k WHERE k.player = ${keep} AND k.qid = a.qid)`;
      moved.quiz = await count(sql`UPDATE people_quiz SET player = ${keep} WHERE player = ${absorb} RETURNING id`);
      /* a third member's answer about the absorbed face now names the kept account, the same person */
      await sql`UPDATE people_quiz SET subject = ${keep} WHERE subject = ${absorb}`;
      moved.purchases = await count(sql`UPDATE people_quiz_items SET buyer = ${keep} WHERE buyer = ${absorb} RETURNING id`);
      moved.items = await count(sql`UPDATE people_quiz_items SET owner = ${keep} WHERE owner = ${absorb} RETURNING id`);
      moved.daily = await count(sql`
        WITH gone AS (DELETE FROM people_quiz_daily WHERE player = ${absorb} RETURNING day, coins)
        INSERT INTO people_quiz_daily (player, day, coins)
        SELECT ${keep}, day, coins FROM gone
        ON CONFLICT (player, day) DO UPDATE SET coins = people_quiz_daily.coins + EXCLUDED.coins RETURNING day`);
      moved.trail = await count(sql`
        WITH gone AS (DELETE FROM people_quiz_trail WHERE player = ${absorb} RETURNING week, stop, choice, coins, at)
        INSERT INTO people_quiz_trail (player, week, stop, choice, coins, at)
        SELECT ${keep}, week, stop, choice, coins, at FROM gone
        ON CONFLICT (player, week, stop) DO UPDATE SET coins = people_quiz_trail.coins + EXCLUDED.coins RETURNING stop`);
      /* an attempt id is unique per player; an absorbed attempt whose id the kept account already used takes its row id */
      await sql`UPDATE compass_attempts a SET aid = a.aid || '-' || a.id WHERE a.player = ${absorb}
                   AND EXISTS (SELECT 1 FROM compass_attempts k WHERE k.player = ${keep} AND k.aid = a.aid)`;
      moved.compass = await count(sql`UPDATE compass_attempts SET player = ${keep} WHERE player = ${absorb} RETURNING id`);
      moved.ratings = await count(sql`
        WITH gone AS (DELETE FROM compass_self WHERE username = ${absorb} RETURNING rid, fam, exp, disc_at, at)
        INSERT INTO compass_self (username, rid, fam, exp, disc_at, at)
        SELECT ${keep}, rid, fam, exp, disc_at, at FROM gone
        ON CONFLICT (username, rid) DO NOTHING RETURNING rid`);
      /* a day's answer allowance counts both accounts' answers: the absorbed slots follow the kept account's highest */
      await sql`
        WITH gone AS (DELETE FROM compass_slots WHERE username = ${absorb} RETURNING day, slot, aid)
        INSERT INTO compass_slots (username, day, slot, aid)
        SELECT ${keep}, g.day, g.slot + COALESCE((SELECT MAX(k.slot) FROM compass_slots k WHERE k.username = ${keep} AND k.day = g.day), 0), g.aid
          FROM gone g
        ON CONFLICT DO NOTHING`;
      await sql`
        WITH gone AS (DELETE FROM compass_pairs WHERE username = ${absorb} RETURNING day, pair, aid)
        INSERT INTO compass_pairs (username, day, pair, aid)
        SELECT ${keep}, day, pair, aid FROM gone
        ON CONFLICT DO NOTHING`;
      moved.usage = await count(sql`UPDATE usage SET username = ${keep} WHERE username = ${absorb} RETURNING id`);
      await sql`UPDATE spill_accounts_made SET username = ${keep} WHERE username = ${absorb}
                   AND NOT EXISTS (SELECT 1 FROM spill_accounts_made m WHERE m.username = ${keep})`;
      /* Cascades take credentials, sessions and sign-in codes, and the absorbed rows the kept account's own stood for.
         Refused when it would take the last active super admin away: then the absorbed account stays, holding only what
         the steps above did not move, and the same merge pressed again once another super admin exists finishes it. */
      let taken;
      try {
        taken = await sql`
          WITH supers AS MATERIALIZED (
            SELECT username FROM people WHERE tier = 'super' AND active ORDER BY username FOR UPDATE
          ),
          keeps AS (
            SELECT COUNT(*) FILTER (WHERE username = ${absorb}) = 0 OR COUNT(*) FILTER (WHERE username <> ${absorb}) > 0 AS ok
              FROM supers
          ),
          removed AS (
            DELETE FROM people WHERE username = ${absorb} AND (SELECT ok FROM keeps) RETURNING username
          )
          SELECT (SELECT ok FROM keeps) AS ok`;
      } finally { rigWrote(); }
      if (!taken[0].ok) return no(MSG_LAST_SUPER);

      /* BADGER SPILL — THE SUBJECT FOLLOWS THE PERSON. When only the absorbed account was known to
         SPILL, the kept account takes its subject, so SPILL sees one person whose address changed —
         same supporter ID, same history — instead of a stranger. The kept account's own subject was
         never sent anywhere and is retired. migration 027's trigger (027_spill_integration) allows exactly this move, and
         only with the audit row written first; the deletion's tombstone is withdrawn, because the
         person was not deleted. */
      if (b[0].spill_exported_at && !a[0].spill_exported_at) {
        await sql`INSERT INTO spill_subject_moves (subject, from_username, to_username, retired_subject)
                  VALUES (${b[0].subject}, ${absorb}, ${keep}, ${a[0].subject})`;
        await sql`UPDATE people SET subject = ${b[0].subject}, spill_exported_at = ${b[0].spill_exported_at}, updated_at = NOW()
                   WHERE username = ${keep}`;
        await sql`DELETE FROM spill_subject_tombstones WHERE subject = ${b[0].subject}`;
        moved.spillSubject = "carried";
      }

      /* The kept account may have gained the absorbed account's photo — and, when the SPILL
         subject carried across above, its team id too — while the absorbed person is gone
         from the page entirely: tell the public website, beside the return. When the subject
         carried, the kept account's own note already speaks for the id the two now share, so
         no gone note is sent for it. */
      await noteTeamPhotoAfter(keep);
      if (!(b[0].spill_exported_at && !a[0].spill_exported_at)) await noteTeamPhotoGoneAfter(b[0]);
      return ok({
        keep, absorbed: absorb,
        aliases: await aliasesFor(keep),
        moved,
        note: `Merged. ${absorb} now signs in to ${keep}, with one password and one training record.`,
        /* EDIT-5 · THE ROW THAT WAS DELETED, KEPT. This action hard-deletes the absorbed
           person and declared no `_log` at all, so the log named the two addresses and nothing
           else — and profile fields are filled forward only where the kept record is BLANK, so
           every field the kept account already had a value for went with the row. `b[0]` is
           that row, read at the top of this handler for the checks above, and it is the only
           copy of it that survives. Two accounts merged in error still cannot be UNmerged, but
           the record of what was in the one that went is now in the table that exists to
           answer exactly that. redact() runs over it like any other value. */
        _log: { target: absorb, prev: b[0] },
      });
    },
  },

  /* S1, 11 August 2026 — THE TIER IS STILL `admin`, AND THE TARGET IS NOT.
   *
   * Resetting passwords is a director's ordinary job; raising the door to `super` would break
   * it for the forty people it exists for. What could not stand is the TARGET: this action
   * deletes every credential on an account, issues a code, and RETURNS THE CODE. Aimed at a
   * super admin's account by a director, that is not a password reset — it is the super tier,
   * handed over in a reply, reaching exactly what `adminSetTier: "super"` exists to prevent.
   * Proved on the running router before this check existed: a plain director posted
   * `{username: <the super>}`, got `{"ok":true,"starter":"243864"}`, and signed straight in as
   * them with `tier: "super"` in the payload.
   *
   * `session.t` is the tier on the SESSION ROW — the same value the router itself gates on, not
   * a tier read back out of the request.
   *
   * THE REFUSAL IS RECORDED. A refusal writes nothing, and the edit log is written by the
   * router only for actions that wrote — so `_log.refused` is the flag that says "this one is
   * worth a row anyway" (netlify/functions/api.mjs, netlify/lib/editlog.mjs). Somebody
   * attempting this is the single most interesting thing that can happen on this endpoint, and
   * a security check whose successes are logged and whose refusals are not is a log that gets
   * quieter the more it is attacked. */
  adminResetPassword: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT username, tier FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      /* AUTH-001, 28 August 2026 · THE TARGET'S TIER, NOT ONLY THE SUPER TIER.
         This branch used to refuse a super target alone, so a plain director could reset ANOTHER
         DIRECTOR and read the code out of the reply — reproduced on the rig — and with it take
         that colleague's directorate page and every grant they hold. The reasoning S1 already
         wrote about a super target is the same reasoning one tier down: a starting code for an
         account IS that account, handed over in a reply.
         A MEMBER'S password is what this action exists for, and a director still resets one.
         Anything above member needs a super, or the person's own sign-in.
         29 August 2026: the condition moved into `credentialTargetRefusal` above, unchanged,
         because the roster import writes the same credential and had its own older copy. */
      const msg = credentialTargetRefusal(session && session.t, rows[0].tier, session && session.u);
      if (msg) {
        return { ...no(msg),
                 _log: { refused: true, target: u, summary: `Refused — ${msg}` } };
      }
      const code = sixDigitCode();
      const c = await makeCredential(code);
      /* A reset retires their own password and their starter, and issues a code that sits
         second in the order. Their sessions end — a reset that leaves them signed in
         somewhere has not reset anything. AUTH-001: and the code now stops working — see
         RESET_CODE_TTL_HOURS in netlify/lib/auth.mjs for the window and why it is that number. */
      await sql`DELETE FROM credentials WHERE username = ${u}`;
      await sql`
        INSERT INTO credentials (username, kind, algo, hash, salt, iterations, expires_at)
        VALUES (${u}, 'reset', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations}, ${resetCodeExpiry()})`;
      await sql`UPDATE people SET must_change = TRUE, updated_at = NOW() WHERE username = ${u}`;
      await sql`DELETE FROM sessions WHERE username = ${u}`;
      /* SEC-AUDIT F1, 13 November 2026 — AND THE REMEMBERED DEVICES. A `rem:` row is a
         thirty-day door `resume` opens with no password, and it is not a session, so the
         sweep above never reached it: reset a password to end somebody's access and their
         remembered device opened a fresh session anyway, never entering the code and
         never setting a new password. Reproduced on the rig by the security audit of
         12 November 2026. Swept by the account named inside the row, as the merge sweeps
         it below, and as setOwnPassword now sweeps it for a change of one's own. */
      await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${u}`;
      /* V-25, 13 November 2026 — the reset does not touch the member's passkeys, and the
         reply says how many stand, so the director handing over the code can say so too:
         a reset that silently left a passkey working reads, to the member, like one that
         killed it. The member hears it from the note family as well when they complete
         the reset (changePassword in netlify/functions/api.mjs). */
      const pkCount = (await sql`SELECT COUNT(*)::int AS n FROM passkey_credentials WHERE username = ${u}`)[0].n;
      return ok({ starter: code, passkeys: Number(pkCount || 0) });
    },
  },

  /* NATIVE PASSKEYS, 13 November 2026 — CLEAR A MEMBER'S PASSKEYS: the lost-device case, and the
     answer to a passkey note the member says was not them. Modelled on adminResetPassword above,
     deliberately: the same tier (`admin`), the same target rule (credentialTargetRefusal — a
     member's credentials are what this exists for; anything above member needs a super), and the
     same recorded refusal. What it sweeps is the passkey half of what a reset sweeps: every
     credential, the sessions those credentials opened, and the devices remembered through a
     passkey. The member's password, Google link and other sessions are untouched — clearing a
     lost phone's key must not sign the member out of the laptop in front of them. The member is
     emailed (passkey_note, by an admin) so the clear is never silent. */
  adminPasskeyClear: {
    tier: "admin",
    async run({ body, session }) {
      const u = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT username, tier FROM people WHERE username = ${u}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      const msg = credentialTargetRefusal(session && session.t, rows[0].tier, session && session.u);
      if (msg) {
        return { ...no(msg),
                 _log: { refused: true, target: u, summary: `Refused — ${msg}` } };
      }
      const gone = await sql`DELETE FROM passkey_credentials WHERE username = ${u} RETURNING credential_id`;
      if (!gone.length) return no(fmt("srv:passkey:none", "This member has no passkeys on Connect."));
      await sql`DELETE FROM sessions WHERE username = ${u} AND method = 'passkey'`;
      await sql`DELETE FROM kv WHERE key LIKE 'rem:%' AND value ->> 'u' = ${u} AND value ->> 'm' = 'passkey'`;
      await queuePasskeyNoteOrRecord({ username: u, change: "removed", byAdmin: true, actor: session.u });
      return ok({ cleared: gone.length,
                  _log: { summary: fmt("srv:passkey:log-clear", "Passkeys cleared for {who}: {n} removed", { who: u, n: gone.length }),
                          target: "passkey_credentials", prev: { credentials: gone.length }, next: { credentials: 0 } } });
    },
  },

  /* Every sign-in attempt, newest first, for any director.
   *
   * THE THREE CONSTANTS THAT USED TO BE HERE — `country: "", region: "", city: ""` — were the
   * whole of Nicholas's "the sign in log location tracking doesn't work" (3 August 2026). The
   * screen had a Where column, the Mock filled it from the browser, and this filled it with
   * nothing, so the preview looked finished and the deployed site said Unknown for every row
   * that has ever existed. The columns are real now (migration 006) and are written by
   * logSignin() from Netlify's own edge geo. Rows older than that migration read empty and
   * render as "Unknown", which is the truth about them.
   *
   * `id` is returned because adminSigninsIps answers with a map keyed on it — the client has
   * to be able to put an address against the row it belongs to without matching on a
   * timestamp.
   *
   * THE WHOLE LOG IS SERVED — Nicholas, 23 November 2026: remove the latest-100 cap; the
   * list holds every entry, and the page still shows 25 at a time. The read below once
   * carried `LIMIT 100`. What bounds the reply now is the retention the write side keeps —
   * twelve months, trimmed inside logSignin — and the screen pages over what it is given.
   * adminSigninsIps in netlify/functions/api.mjs serves the same window, as it must.
   *
   * `ip` IS STILL READ AND STILL NOT RETURNED, and that is the point rather than an oversight:
   * a director sees the log, and only a super admin who re-enters their password gets the
   * addresses, through adminSigninsIps in netlify/functions/api.mjs. Widening this reply would
   * hand every director what that whole action exists to gate. */
  adminSignins: {
    tier: "admin",
    async run() {
      const rows = await sql`
        SELECT id, username, ok, note, ts, city, region, country, activity FROM signins ORDER BY ts DESC, id DESC`;
      return ok({
        signins: rows.map((r) => ({
          id: String(r.id),
          ts: r.ts instanceof Date ? r.ts.toISOString() : String(r.ts),
          username: r.username, ok: r.ok, note: r.note, activity: signinActivity(r.activity, r.ok),
          country: r.country || "", region: r.region || "", city: r.city || "",
        })),
      });
    },
  },

  /* The field registry, so the screen and the parser cannot disagree about what a field is.
     The template is generated here too and handed over as text, which is what makes "the
     downloaded template imports cleanly" true by construction rather than by testing. */
  fieldRegistry: {
    tier: "user",
    async run() {
      return ok({
        fields: FIELDS.map((f) => ({
          key: f.key, label: f.label, type: f.type || "text",
          required: !!f.required, core: !!f.core,
          profile: f.profile !== false, tone: f.tone || "info",
          aliases: f.aliases || [], takes: f.takes || "",
          /* what an editor draws and what a save accepts — see `pick` in netlify/lib/fields.mjs */
          ...(f.pick ? { pick: f.pick, choices: f.choices || [] } : {}),
        })),
        templateCsv: templateCsv(),
      });
    },
  },

  /* The roster import.
   *
   * Dry run by default. Nothing is written until apply is true, and the dry run names every
   * row — what it will create, what it will change and which fields, what it will leave
   * alone, and what it refuses and why, each with its row number.
   *
   * "Leave alone" is a state of its own on purpose. Re-importing the same file must be
   * visibly a no-op; without that state every row reads as an update and nobody can tell a
   * repeat run from a real change.
   *
   * THE PERMISSION COLUMN IS NOT AN ADMIN'S TO WRITE, and until 11 August 2026 it was.
   * Changing somebody's tier is declared `tier: "super"` on adminSetTier and refused to a
   * director by the router; this action is `tier: "admin"` because uploading the roster is a
   * director's ordinary job, and it wrote people.tier with no check at all. Proved on the
   * running router: a plain director uploads two columns — an email and `Permission: super` —
   * signs out, signs back in, and holds the tier the front door had just refused them. The
   * same file could demote the last super admin to member and lock every super pane on the
   * site behind an `{"ok":true}`.
   *
   * Raising this action to `tier: "super"` would close it and break the job it exists for, so
   * the guard is on the COLUMN rather than on the door: a caller who is not a super admin
   * uploads the roster exactly as before, and the Permission column is read, reported and not
   * applied. Existing people keep the tier they have; a brand-new person starts at member,
   * which is where a new person starts anyway. A super's upload behaves as it always has.
   *
   * The last-super-admin guard applies to every caller, super included — and it counts the
   * Active column too, because deactivating the last super empties the tier just as
   * thoroughly as demoting them. */
  adminImportPeople: {
    tier: "admin",
    /* `invite` is never passed by the router: only finishInvite (netlify/actions/invites.mjs) passes it, when the person
       an invitation is for presses Agree and Create My Account. `insertOnly` makes this one row a new account or
       nothing, and `chosen` tells the welcome that the person chose their own password (INVITE-21OCT). */
    async run({ body, session, invite }) {
      /* The caller's tier as the router read it off their person row when this request began,
         never a tier read back out of the uploaded file or off the person record mid-request. */
      /* A web administrator's upload behaves as a super admin's (14 November 2026): the tier
         inherits every super capability, and the finer rules — whose rows even a super-tier
         upload may not move — are asked row by row further down. */
      const bySuper = isSuperTier(session && session.t);
      /* MR-2 — A SINGLE-ROLE FILE NEVER ERASES ANOTHER ROLE. His addendum of 4 October 2026: "A
         later single-role import never silently erases other roles. The import preview shows
         what it would add and what it would remove." So the SPILL role column ADDS to what each
         person holds, by default; `spillMode: "replace"` makes the file's roles the whole set,
         and then the preview names every role it would take away. SOY-SPILL-ROLES, his pick of
         10 October 2026: the Start of Year Wizard's People sheet always replaces, and in a
         replace the word None takes every role off (spillCellSaysNone). */
      const spillReplace = String(body.spillMode || "") === "replace";
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no("That file has no rows under its header.");

      /* ---- the header ---- */
      const header = grid[0].map((h) => String(h).trim());
      const cols = new Map();          // field key -> column index
      const unknown = [];
      header.forEach((h, i) => {
        if (spillMemberHeader(h)) { if (!cols.has("spillMember")) cols.set("spillMember", i); return; }
        const f = fieldForHeader(h);
        if (!f) { if (h) unknown.push(h); return; }
        if (!cols.has(f.key)) cols.set(f.key, i);
      });
      /* SOCIAL-LINKS, his answer of 9 Oct 2026: "I want you to edit the database to upload the profile buttons" — and his
         links sheet has names, no email. A file with no Email column, a Name column and an Instagram or LinkedIn column
         matches each row to the ONE account of that name (nameMatchKeys, test accounts left out) and writes those two
         links and nothing else: no row of it can create an account, the name it was matched by is never written over the
         stored one, a name that reaches nobody or more than one account is refused and named on the dry run, and every
         other column it carries is left out and named, so a looser match never moves a title, a directorate, a permission
         or a password. Any other file with no Email column is refused in the words it always was (ops/p2_accept.mjs).
         The upload is still a director's, reviewed row by row. Twin: `byName` in the Mock's adminImportPeople. */
      const LINK_KEYS = ["instagram", "linkedin"];
      const byName = !cols.has("username") && cols.has("name") && LINK_KEYS.some((k) => cols.has(k));
      if (!cols.has("username") && !byName) {
        return no(fmt("srv:import:no-email-column", "The header is missing an email column. Download the file again and edit that copy."));
      }
      const byNameLeft = byName ? [...cols.keys()].filter((k) => k !== "name" && !LINK_KEYS.includes(k)) : [];
      const byNameLeftCols = byNameLeft.map((k) => header[cols.get(k)]);
      byNameLeft.forEach((k) => cols.delete(k));
      if (cols.has("spillMember") && !cols.has("spillRole")) cols.set("spillRole", -1);

      const problems = unknown.map((h) => `The column "${h}" is not a field this site knows, so it was ignored.`);
      for (const h of byNameLeftCols) {
        problems.push(fmt("srv:import:by-name-column", "The column \"{col}\" was left out: a file matched by name updates Instagram and LinkedIn only.", { col: h }));
      }

      /* ---- the rows ---- */
      const existing = new Map((await sql`SELECT username, name, tier, active, profile FROM people`)
        .map((r) => [r.username, r]));
      /* THE MANAGING DIRECTOR LIMIT (the owner, 2 December 2026), as the plan stands: the
         holders now, followed row by row below — a row that gives the title to somebody new
         takes a place, a row that moves a holder off the title frees one. */
      const mdLimit = orgConfigOf(await kvGet("org_config", {})).mdLimit;
      const mdHolders = new Set([...existing.values()]
        .filter((p) => p.active && isManagingDirectorTitle((p.profile || {}).internalTitle))
        .map((p) => p.username));
      /* Rows whose Title cell moves a holder off the title, remembered for the designation
         clearing after the apply (below). */
      const mdTitleRemoved = new Set();
      const choices = await choiceStore();
      const byNameIndex = new Map();               // a name key -> every account it reaches
      if (byName) {
        for (const p of existing.values()) {
          if (isTestProfile(p.profile)) continue;
          for (const k of nameMatchKeys(p.name)) byNameIndex.set(k, [...new Set([...(byNameIndex.get(k) || []), p.username])]);
        }
      }
      const rows = [];
      const seen = new Map();
      /* Every row whose Permission cell asked for something this caller may not grant. Counted
         and NAMED BY ROW rather than dropped in silence: somebody who edited that column has
         to be told it did nothing, or they will believe the site did what the file said. */
      const tierIgnoredRows = [];
      /* H15 — every row whose Starting password cell was refused because the account it names
         is a super admin and the uploader is not. Same treatment as the Permission column, one
         column over, for the same reason: a cell that did nothing has to say so, or the person
         who typed it believes the site did what the file said. */
      const superPwIgnoredRows = [];
      /* AUTH-001, the second door · 29 August 2026 — and every row whose Starting password cell
         was refused because the account it names is ANOTHER DIRECTOR. Its own list rather than
         a wider `superPwIgnoredRows`, because the two get different sentences: a director told
         "only a super admin can reset a super admin's password" while aiming at a colleague
         reads it as a bug and uploads again. Same reason MSG_PEER_RESET is its own constant. */
      const peerPwIgnoredRows = [];
      /* THE WEB ADMINISTRATOR RULES (14 November 2026) — rows whose Permission or Active cell
         the upload left as it was because the tier rules reserve the move: the pinned
         account's own row, a web administrator's row, a grant of the web administrator tier,
         and a super admin's row in anyone but a web administrator's upload. Each gets its own
         list and its own sentence below, for the same reason as the password lists above. */
      const pinnedHeldRows = [];
      const webadminHeldRows = [];
      const webadminGrantRows = [];
      const superHeldRows = [];
      const webadminPwIgnoredRows = [];
      /* SPILL-1's other half · 29 August 2026 — every row whose `tone: "core"` cell asked for a
         change this caller may not make, by the field's LABEL, because there could be more than
         one such column in a file and they are two different sentences to read. */
      const coreTonedIgnored = new Map();
      const linksKeptRows = [], linksBadRows = [], fieldsKeptRows = [];
      /* S2, AS NICHOLAS SETTLED IT ON 11 AUGUST 2026. C's wave left an imported person with no
         `profile.area` at all until a super set one by hand. He chose the other option, in the
         words it was put to him in: "The upload sets the team when the directorate column
         matches one of the five exactly. Faster onboarding, but a typo silently leaves someone
         with no team, which looks like a bug rather than a missing step."
         So the Directorate cell assigns the area again — but on an EXACT match against the five
         ids and the five titles (netlify/lib/store.mjs `areaFromWord`), never the substring
         match that was the escalation, and only for a super (below).

         He took the trade-off knowingly; he did not take it invisibly. Two lists, because two
         different things happen and one sentence cannot say both:
           areaNotSetRows   the cell named something that is not one of the five — a typo, most
                            likely — so nothing was assigned from it. Reported by COUNT and by
                            row, outside `problems`.
           areaIgnoredRows  the cell WOULD have assigned one, and the caller is not a super, so
                            it did not. That is a thing the person uploading can act on, so it
                            goes in `problems` beside the Permission column's line. */
      const areaNotSetRows = [];
      const areaIgnoredRows = [];

      grid.slice(1).forEach((r, n) => {
        const rowNo = n + 2;                       // 1 is the header, and people count from 1
        /* csvUncell: the roster export is the file most likely to arrive back here, and this
           reader is what the columns the registry does NOT own go through — the email address,
           the name, the Permission cell, the Starting password. See netlify/lib/csv.mjs. */
        const cell = (key) => (cols.has(key) ? readCsvCell(r[cols.get(key)]) : "");
        let username = cell("username").toLowerCase();
        const reject = (reason, extra = {}) => rows.push({ row: rowNo, username, state: "reject", reason, ...extra });

        if (!username && r.every((c) => String(c || "").trim() === "")) return;   // a blank line
        if (byName) {
          const typed = plain(cell("name"), Infinity);
          if (!typed) return reject(fmt("srv:import:no-name", "Name Required. This row cannot be matched to an account."));
          const hits = [...new Set(nameMatchKeys(typed).flatMap((k) => byNameIndex.get(k) || []))];
          if (!hits.length) return reject(fmt("srv:import:name-none", "No account is named \"{name}\". Check the spelling against the roster.", { name: typed }));
          if (hits.length > 1) return reject(fmt("srv:import:name-many", "More than one account is named \"{name}\". Match this row by email instead.", { name: typed }));
          username = hits[0];
        }
        if (!username) return reject("No email address, so there is nothing to attach this row to.");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(username)) return reject(`"${username}" is not an email address.`);
        if (seen.has(username)) return reject(`${username} is also on row ${seen.get(username)}. Keep one of them.`);
        seen.set(username, rowNo);

        const was = existing.get(username) || null;
        if (was && invite && invite.insertOnly) return reject(msgInviteExists());
        if (was && body.createOnly === true) return reject(fmt("srv:people:create-exists", "Account Already Exists. Open the account to make changes."), { alreadyExists: true });
        const membership = cell("spillMember");
        if (!isBlank(membership) && !isTruthy(membership) && !isFalsy(membership)) {
          return reject(fmt("srv:import:spill-member-invalid", "SPILL member must be Yes or No. Check this cell before applying the row."));
        }
        const profile = {};
        const tidied = [];
        /* C1 — THERE IS NO TRAINING BRANCH IN THIS LOOP ANY MORE. It read a `type: "training"`
           column into a requirement state; the four fields that carried that type are gone, so
           their headers never reach this loop at all — they were counted as unknown columns by
           the header scan above and named on the review screen. */
        for (const f of FIELDS) {
          if (f.core || !cols.has(f.key)) continue;
          /* Explicit membership fills only an empty role cell, retaining roles already held. The normal
             core-field permission check below still applies; a directorate never implies membership. */
          const defaultMember = f.type === "spill" && spillMemberYes(cell("spillMember")) && !cell(f.key).trim();
          const raw = defaultMember ? spillRoleOf(was && was.profile) || SPILL_SUPPORTER : cell(f.key);
          /* SOY-SPILL-ROLES — None, in an upload that replaces, takes every SPILL role off a person already here. A
             value, not a blank: the super-admin rule below, the review's "Removes" and the write read it like a role. */
          const clears = f.type === "spill" && spillReplace && !!was && spillCellSaysNone(raw);
          const read = clears ? { value: "", tidied: "" } : readCell(f, raw);
          if (read.tidied) tidied.push(`${f.label}: ${read.tidied}`);
          if (read.value === "" && !clears) continue;
          /* MR-2 — added to what is held, unless this upload replaces (see spillReplace). */
          if (f.type === "spill" && !spillReplace && was) {
            read.value = spillRolesJoin(spillRoleOf(was.profile), read.value);
          }
          /* SPILL-1's other half — the same rule the one-person editor asks, at the other
             writer of this column. Compared against what is STORED, so re-uploading a roster
             export (which carries every column on every row) does not read as forty refusals
             — the same reason the Directorate column only names rows that asked for a change. */
          if (coreTonedBlocked(session && session.t, f)
              && read.value !== storedCell(f, was && was.profile)) {
            if (!coreTonedIgnored.has(f.label)) coreTonedIgnored.set(f.label, []);
            coreTonedIgnored.get(f.label).push(rowNo);
            continue;
          }
          if (defaultMember && !spillRoleOf(was && was.profile)) {
            tidied.push(fmt("srv:import:spill-member-default", "SPILL member: {role}.", { role: SPILL_SUPPORTER }));
          }
          /* DROPDOWN-20OCT — a cell a fixed or closed list does not hold is left out and named on the review, as an
             unreadable term is; one that names a choice in another spelling is stored in the list's. A cell equal to what
             is stored stays, so re-uploading an export never reads as a refusal. */
          if (choiceClosed(f) && read.value !== storedCell(f, was && was.profile)) {
            const hit = choiceMatch(f, read.value, choices);
            if (hit === null) {
              tidied.push(fmt("srv:import:not-on-list", "{label}: \"{value}\" is not on its list, so it was left out.", { label: f.label, value: read.value }));
              continue;
            }
            read.value = hit;
          }
          /* MY ACCOUNT VARIANT 2 — a member's own details (the registry's tone "you"; the biography and the two links
             aside — the links have AM7-16 below) are never written over by an upload once the member has set them
             (`fieldsSelfAt`, saveMyFields in netlify/actions/content.mjs), compared as stored. The row is named on
             the review, as a kept link is. Twin: the same guard in the Mock's adminImportPeople. */
          if (f.tone === "you" && f.key !== "bio" && f.key !== "instagram" && f.key !== "linkedin"
              && was && (was.profile || {}).fieldsSelfAt && read.value !== storedCell(f, was && was.profile)) {
            if (fieldsKeptRows.indexOf(rowNo) === -1) fieldsKeptRows.push(rowNo);
            continue;
          }
          /* AM7-16 — a link only if it is a profile on Instagram's or LinkedIn's own host, anything else named and left out;
             kept as typed (a handle stays a handle, so an exported roster comes back unchanged), served only as the
             profile's own address (socialUrlOf, in the directory) — and never over a link the member set themselves
             (`linksSelfAt`), compared as the profile each one names */
          if (f.key === "instagram" || f.key === "linkedin") {
            const u = socialUrlOf(f.key, read.value);
            if (!u) { if (linksBadRows.indexOf(rowNo) === -1) linksBadRows.push(rowNo); continue; }
            if (was && (was.profile || {}).linksSelfAt && u !== socialUrlOf(f.key, (was.profile || {})[f.key])) {
              if (linksKeptRows.indexOf(rowNo) === -1) linksKeptRows.push(rowNo);
              continue;
            }
          }
          profile[f.key] = read.value;
        }

        /* THE MANAGING DIRECTOR LIMIT, at this door: a row whose Title cell would give the
           title to somebody new past the limit has that one cell left out and named on the
           review, as a cell a closed list does not hold is above; the rest of the row stands. */
        if ("internalTitle" in profile) {
          const gives = isManagingDirectorTitle(profile.internalTitle);
          const held = !!was && isManagingDirectorTitle((was.profile || {}).internalTitle);
          if (gives && !held && mdHolders.size >= mdLimit) {
            const cellValue = profile.internalTitle;
            delete profile.internalTitle;
            tidied.push(fmt("srv:import:md-limit", "Title: \"{value}\" was left out — the Managing Director limit is {limit}.", { value: cellValue, limit: String(mdLimit) }));
          } else {
            if (gives && !held) mdHolders.add(username);
            if (!gives && held) { mdHolders.delete(username); mdTitleRemoved.add(username); }
          }
        }

        /* THE TIDY RUNS ON THE UPLOAD, not only from its own screen. His instruction,
           1 August 2026: "The tidy the roaster should be autoamtic from the CSV".

           WHAT WAS ALREADY TRUE AND WHAT WAS NOT, because the difference is the whole fix. The
           importer already ran readCell over every column THE FILE CARRIED, so an uploaded
           graduation term or phone number arrived tidy. What it did not do was touch a field
           the file left out — so a value that had been stored untidily by an earlier upload
           stayed untidy forever, and the only thing that would fix it was somebody
           remembering to open a separate super-admin screen. That is the gap he hit.

           So: after the file's own columns are read, every REMAINING tidyable field on the
           existing profile is read through the same readCell. Same function, same rules, one
           definition of what tidy means — the standalone screen keeps working and becomes a
           backstop for rows nobody has re-uploaded rather than a step somebody has to know
           about. What it changes is reported in `tidied`, exactly like the rest, so the
           preview still shows every alteration before anything is written. */
        /* FIXED 14 August 2026, and the loop above described what this one was supposed to do
           for two weeks without doing it. `profile` at this point holds ONLY the columns the
           FILE carried, so `f.key in profile` was false for exactly the fields this loop
           exists to reach — the guard `cols.has(f.key)` had already skipped every key that
           could have satisfied it. It read the file twice and the stored record never. The
           class is the one this repo keeps paying for: a wired step that is a no-op, passing
           every green suite because nothing asserted it ever fired.
           It now reads `was.profile`, which is the roster as it stands. A value stored untidily
           by an earlier upload is proposed for correction on the next import even when the
           file leaves that column out, and the proposal lands in `profile` so the diff below
           shows it OLD BESIDE NEW with a tick box — reviewed, never silent.
           A normalisation that reads as BLANK is reported and NOT applied: an upload tops a
           roster up and never empties one, and a value nobody can parse is a review decision,
           not a deletion. */
        const storedProfile = was ? (was.profile || {}) : {};
        for (const f of FIELDS) {
          /* SOCIAL-LINKS — a file matched by name writes its two links and nothing else, so it proposes no tidy */
          if (byName || f.core || cols.has(f.key)) continue;
          if (!["term", "phone", "slot"].includes(f.type)) continue;
          const before = String(storedProfile[f.key] == null ? "" : storedProfile[f.key]).trim();
          if (!before) continue;
          const read = readCell(f, before);
          if (read.value === before) continue;
          if (read.value === "") { tidied.push(`${f.label}: "${before}" does not read as a value — left as it is`); continue; }
          tidied.push(`${f.label}: ${read.tidied || `"${before}" → "${read.value}"`}`);
          profile[f.key] = read.value;
        }
        /* The two payroll numbers are filed by the SHAPE of the value, not by the column it
           arrived in, and this stays scoped to the FILE's own columns. Relocating a stored one
           would have to write a blank into the field it leaves, and an upload tops a roster up
           — it never empties one. The stored-value reach above already covers the payroll
           slot's FORMAT (field type "slot"); re-filing a stored, mis-shaped payroll number is
           the standalone Review Roster Format screen's job and stays there. */
        for (const m of resolvePayroll(profile)) tidied.push(`Payroll: ${m}`);

        const tierCell = cell("tier");
        /* The one place a tier is decided. For a super, unchanged: the cell wins, an
           unreadable cell refuses the row. For anyone else the column is inert — the stored
           tier stands, a new person starts at the lowest one, and the row is listed as
           ignored rather than quietly reinterpreted. */
        const held = was ? was.tier : "member";
        let tier = held;
        let tierIgnored = false;
        if (bySuper) {
          if (tierCell && !readTier(tierCell)) {
            return reject(`"${tierCell}" is not a permission. Use member, director, super or web administrator.`);
          }
          tier = readTier(tierCell) || held;
        } else if (tierCell && readTier(tierCell) !== held) {
          /* Includes a cell that is not a permission at all: it asked for something, and
             something is not what it got. A cell that agrees with the stored tier changes
             nothing and is not worth reporting — re-uploading the roster export, which
             carries this column on every row, must not read as forty refusals. */
          tierIgnored = true;
          tierIgnoredRows.push(rowNo);
        }
        const activeCell = cell("active");
        if (activeCell && !isTruthy(activeCell) && !isFalsy(activeCell)) {
          return reject(`"${activeCell}" is not TRUE or FALSE in the Active column.`);
        }
        let active = activeCell === "" ? (was ? was.active : true) : isTruthy(activeCell);
        /* THE WEB ADMINISTRATOR RULES IN THE UPLOAD (14 November 2026). The single-edit doors
           ask tierStatusRefusal; a file asks the same question row by row and answers it the
           upload's way — the protected value is left as it is and the row is NAMED in the
           reply, rather than the file refused: the rest of the row still lands. Four cases,
           in the order they are asked: the pinned account's own row never moves (the one
           exception mirrors the predicate: the pinned account's own upload restoring its
           row to web administrator and active); a web administrator's row moves only in the
           pinned account's upload; a Permission cell naming the web administrator tier is
           granted only by the pinned account (a new person starts at member instead); and a
           super admin's Permission or Active cells move only in a web administrator's
           upload — a super admin's own upload leaves a fellow super admin's row as it is.
           The last case is also what a DIRECTOR's upload meets: the Permission column is
           inert for them above, but the Active column is not, and it stops here. */
        if (was) {
          const actor = String((session && session.u) || "");
          const moves = tier !== was.tier || active !== was.active;
          if (was.username === WEB_ADMIN_ACCOUNT) {
            if (moves && !(actor === WEB_ADMIN_ACCOUNT && tier === WEB_ADMIN_TIER && active)) {
              tier = was.tier; active = was.active; pinnedHeldRows.push(rowNo);
            }
          } else if (was.tier === WEB_ADMIN_TIER && moves && actor !== WEB_ADMIN_ACCOUNT) {
            tier = was.tier; active = was.active; webadminHeldRows.push(rowNo);
          } else if (tier === WEB_ADMIN_TIER && was.tier !== WEB_ADMIN_TIER && actor !== WEB_ADMIN_ACCOUNT) {
            tier = was.tier; webadminGrantRows.push(rowNo);
          } else if (was.tier === "super" && moves && String((session && session.t) || "") !== WEB_ADMIN_TIER) {
            tier = was.tier; active = was.active; superHeldRows.push(rowNo);
          }
        } else if (tier === WEB_ADMIN_TIER && String((session && session.u) || "") !== WEB_ADMIN_ACCOUNT) {
          tier = "member"; webadminGrantRows.push(rowNo);
        }
        const name = byName ? was.name : (plain(cell("name"), Infinity) || (was ? was.name : ""));
        /* H15, 20 August 2026 — A SPREADSHEET IS NOT A WAY TO SET A SUPER ADMIN'S PASSWORD.
           adminResetPassword already refuses exactly this and says so in MSG_SUPER_RESET; the
           import was a second, unguarded credential writer for the same table, and it was
           reproduced end to end: a director uploaded two columns, planted a starting password
           on a super admin's row, and signed in as them. The starting password beats nothing —
           `own` still wins the password order — but the account being attacked is the one with
           nothing above it, and a super who has never set their own password has only a
           starter, which this would replace.
           REFUSED WHERE THE ROW IS BUILT, not at the write, so the PREVIEW says so too. At the
           write it would be a silent skip behind an ok:true, and the screen would have shown
           the row as an ordinary update on the way in.
           `was.tier`, not the file's `tier` cell: the question is who the account IS, not what
           the spreadsheet asked for. A director cannot change that cell anyway — that is what
           tierIgnoredRows above is — so reading the file here would let a demotion the site
           refused decide that the password may land. */
        let password = cell("startingPassword");
        /* AUTH-001, the second door · 29 August 2026 — AND EVERY TIER ABOVE MEMBER, NOT ONLY
           THE TOP ONE. This read `was.tier === "super"`, so the whole middle tier was open: a
           director planted a starting password on a fellow director and signed in as them. The
           condition is `credentialTargetRefusal` now, which is the same function the reset
           button asks, so the two doors cannot drift apart again.
           The two refusals are counted separately because they are two different sentences to
           the person who uploaded the file — "ask a super admin" reads as a bug to a director
           aiming at a colleague if it names the wrong tier. */
        if (password && was) {
          const refusal = credentialTargetRefusal(session && session.t, was.tier, session && session.u);
          if (refusal) {
            (refusal === MSG_SUPER_RESET ? superPwIgnoredRows
              : refusal === MSG_WEBADMIN_RESET ? webadminPwIgnoredRows
              : peerPwIgnoredRows).push(rowNo);
            password = "";
          }
        }

        /* What would actually change. A field left blank in the file never clears one that is
           already there — an import is how a roster is topped up, not how it is emptied.

           `diff` carries the old value beside the new one, because the usual reason for a
           second upload is that somebody edited the spreadsheet and wants to push just those
           edits. "Phone changed" is not enough to approve; "(608) 751-6168 → (608) 555-0100"
           is. `changes` stays as the list of labels, because several screens read it. */
        const changes = [];
        const diff = [];
        const mark = (label, from, to, key) => {
          changes.push(label);
          const d = { label, from: String(from == null ? "" : from), to: String(to == null ? "" : to) };
          /* MR-2 — a role cell says what it ADDS and what it REMOVES, not only old beside new */
          if (key === "spillRole") { const rd = spillRolesDiff(d.from, d.to); d.adds = rd.adds; d.removes = rd.removes; }
          diff.push(d);
        };
        if (was) {
          if (name !== was.name) mark("Name", was.name, name);
          if (tier !== was.tier) mark("Permission", was.tier, tier);
          if (active !== was.active) mark("Active", was.active ? "Yes" : "No", active ? "Yes" : "No");
          const oldProfile = was.profile || {};
          for (const [k, v] of Object.entries(profile)) {
            const fk = FIELDS.find((f) => f.key === k) || { key: k };
            const held = storedCell(fk, oldProfile);
            if (held !== String(v)) mark(fk.label || k, held, v, k);
          }
          /* A starting password is the one change whose before and after cannot be shown, and
             saying so is more use than leaving the row looking unchanged. */
          if (password) mark("Starting password", "", "a new one");
        }

        /* ---- the directorate cell, and what it assigns ----
           AFTER the diff loop above and never inside it, deliberately. That loop walks
           `profile` and labels each key from FIELDS; `area` is not a FIELD and never will be
           (this file refuses to start if one is declared), so a key added before it would be
           reported under its raw name. It is marked here instead, in the words the edit log
           uses for the same event.

           IT HAS TO BE A `mark()`, not a quiet write. A row with no other change is state
           "nochange", and a "nochange" row is skipped entirely at the write below — so an
           assignment that did not count as a change would never land, and every person carried
           over from before this rule would need their spreadsheet edited to gain one.

           `bySuper` IS THE SAME GUARD THE PERMISSION COLUMN SITS BEHIND, for the same reason.
           adminImportPeople is `tier: "admin"` because uploading the roster is a director's
           ordinary job; assigning an area is not, and adminSetPersonArea is `tier: "super"`.
           If a director's upload could set this, a two-column CSV would hand its author any
           directorate's pages — which is S2, exactly, with the substring swapped for a
           spelling. The tier is read off the SESSION ROW, never out of the file.

           A NON-MATCH NEVER CLEARS. An import tops a roster up; it does not empty one. */
        const heldArea = areaOf(was ? was.profile : null);
        const wantArea = cols.has("directorate") ? areaFromWord(profile.directorate) : "";
        if (wantArea && wantArea !== heldArea) {
          if (bySuper) {
            profile[AREA_FIELD] = wantArea;
            mark(AREA_LABEL, areaTitle(heldArea), areaTitle(wantArea));
          } else {
            areaIgnoredRows.push(rowNo);
          }
        }
        if (cols.has("directorate") && String(profile.directorate || "") && !wantArea) {
          areaNotSetRows.push(rowNo);
        }

        /* C1 — a "Training (n)" change used to be counted here, from the four columns this
           site no longer reads. Nothing counts one now, so no row claims a training change and
           an upload carrying those columns cannot read as though the site acted on them. */

        rows.push({
          row: rowNo, username, name, tier, active, profile,
          hasPassword: !!password,
          password,                                 // stripped before this leaves the function
          state: !was ? "create" : (changes.length ? "update" : "nochange"),
          changes, diff, tidied, tierIgnored,
        });
      });

      const counts = {
        created: rows.filter((x) => x.state === "create").length,
        updated: rows.filter((x) => x.state === "update").length,
        unchanged: rows.filter((x) => x.state === "nochange").length,
        rejected: rows.filter((x) => x.state === "reject").length,
      };
      /* By count AND by row, in the list the upload screen already prints, so it is read by
         the person who edited the column rather than found later in a payload. Three sentences
         name rows now, so the phrase is built once — `mockRowsPhrase()` in repo/assets/js/app.js
         is this half's mirror and must answer identically. */
      const rowsPhrase = (rws) => (rws.length === 1 ? `row ${rws[0]}` : `rows ${rws.join(", ")}`);
      if (tierIgnoredRows.length) {
        problems.push(`The Permission column was left as it is on ${rowsPhrase(tierIgnoredRows)}. Only a super admin can change what somebody may do — send them the file, or ask one to make the change.`);
      }
      /* H15 — the same sentence shape, and deliberately the same second half as MSG_SUPER_RESET
         says at the other door: only a super admin can set a super admin's password. */
      if (superPwIgnoredRows.length) {
        problems.push(`The Starting password column was left as it is on ${rowsPhrase(superPwIgnoredRows)}. Only a super admin can reset a super admin's password — ask one to make the change.`);
      }
      /* AUTH-001, the second door — the same sentence one tier down, and deliberately the same
         second half MSG_PEER_RESET says at the other door, exactly as the line above mirrors
         MSG_SUPER_RESET. Written out rather than derived from the constant because that is the
         convention every sentence in this block follows and the copy sheet reads them whole. */
      if (peerPwIgnoredRows.length) {
        problems.push(`The Starting password column was left as it is on ${rowsPhrase(peerPwIgnoredRows)}. Only a super admin can reset another director's password — ask one to make the change.`);
      }
      /* THE WEB ADMINISTRATOR RULES (14 November 2026) — the same sentence shape, one line per
         case, mirroring the sentences tierStatusRefusal says at the single-edit doors. */
      if (pinnedHeldRows.length) {
        problems.push(`The Permission and Active columns were left as they are on ${rowsPhrase(pinnedHeldRows)}. The Web Administrator's own role and access cannot be changed.`);
      }
      if (webadminHeldRows.length) {
        problems.push(`The Permission and Active columns were left as they are on ${rowsPhrase(webadminHeldRows)}. Only sinn@badgersupports.org can change a Web Administrator's role or access.`);
      }
      if (webadminGrantRows.length) {
        problems.push(`The Permission column was left as it is on ${rowsPhrase(webadminGrantRows)}. Only sinn@badgersupports.org can make somebody a Web Administrator.`);
      }
      if (superHeldRows.length) {
        problems.push(`The Permission and Active columns were left as they are on ${rowsPhrase(superHeldRows)}. Only a Web Administrator can change a super admin's role or access.`);
      }
      if (webadminPwIgnoredRows.length) {
        problems.push(`The Starting password column was left as it is on ${rowsPhrase(webadminPwIgnoredRows)}. Only sinn@badgersupports.org can reset a Web Administrator's password.`);
      }
      /* SPILL-1's other half — one line per core-toned column the file tried to move. */
      for (const [label, rws] of coreTonedIgnored) problems.push(coreTonedLine(label, rowsPhrase(rws)));
      if (linksBadRows.length) problems.push(fmt("srv:import:links-bad", "The Instagram or LinkedIn column on {rows} is not a profile on either site, so it was left out.", { rows: rowsPhrase(linksBadRows) }));
      if (linksKeptRows.length) problems.push(fmt("srv:import:links-kept", "The Instagram and LinkedIn columns were left as they are on {rows}: those members set their own links.", { rows: rowsPhrase(linksKeptRows) }));
      if (fieldsKeptRows.length) problems.push(fmt("srv:import:fields-kept", "The personal details columns were left as they are on {rows}: those members set their own details.", { rows: rowsPhrase(fieldsKeptRows) }));
      /* THE SAME SHAPE, FOR THE SAME REASON, ONE COLUMN OVER. A Directorate cell that names one
         of the five exactly assigns that directorate — but only on a super's upload, because
         assigning one is what adminSetPersonArea is `tier: "super"` for. A director's upload
         still stores the label; what it does not do is act on it, and it says so here rather
         than leaving a file that looks applied and was not. Only rows where the cell asked for
         something DIFFERENT from what is stored are named, so re-uploading the roster export —
         which carries this column on every row — does not read as forty refusals. */
      if (areaIgnoredRows.length) {
        problems.push(fmt("srv:import:area-ignored",
          "The Directorate column was stored as a label on {where}. Only a super admin can assign somebody to a directorate — send them the file, or ask one to make the change.",
          { where: rowsPhrase(areaIgnoredRows) }));
      }
      /* ITS OWN FIELD, NOT `problems`, AND THE DISTINCTION IS THE POINT. `problems` is what is
         wrong with the FILE — a column nobody recognises, a cell that asked for something only
         a super admin may do — and every line in it is something the person uploading can fix
         by editing the spreadsheet or handing it on. This is not that: the Directorate cell was
         read and stored exactly as asked, and the file is not wrong for carrying a directorate
         this site has never heard of. Put in `problems` it would read as a fault on a file that
         has none, on every upload of a roster whose Directorate column is free text — which is
         how a warning stops being read. It would also fail ops/p2_accept.mjs's "the filled-in
         template is understood with no edits beyond the filling in", correctly: a clean file
         has no problems.

         COUNT FIRST, because the count is the thing somebody notices. Nicholas asked for it in
         those words — "4 people have no team yet" — when he took the trade-off that produces
         it. The five names come from the closed set so they cannot drift from what the upload
         actually matches against, and the rows are named so a typo is one glance from being
         found. */
      const areaNotSetNote = areaNotSetRows.length
        ? fmt("srv:import:area-not-set",
              "{who} no directorate set from this upload. The Directorate cell sets one only when it matches {names} exactly — check {where}.",
              { who: areaNotSetRows.length === 1 ? "1 person has" : `${areaNotSetRows.length} people have`,
                names: AREA_TITLE_LIST,
                where: rowsPhrase(areaNotSetRows) })
        : "";
      const ignoredCounts = {
        superPasswordsIgnored: superPwIgnoredRows.length, superPasswordsIgnoredRows: superPwIgnoredRows,
        peerPasswordsIgnored: peerPwIgnoredRows.length, peerPasswordsIgnoredRows: peerPwIgnoredRows,
        webadminPasswordsIgnored: webadminPwIgnoredRows.length, webadminPasswordsIgnoredRows: webadminPwIgnoredRows,
        permissionsIgnored: tierIgnoredRows.length, permissionsIgnoredRows: tierIgnoredRows,
        pinnedHeld: pinnedHeldRows.length, pinnedHeldRows,
        webadminHeld: webadminHeldRows.length, webadminHeldRows,
        webadminGrantsHeld: webadminGrantRows.length, webadminGrantRows,
        superHeld: superHeldRows.length, superHeldRows,
        areaIgnored: areaIgnoredRows.length, areaIgnoredRows,
        areaNotSet: areaNotSetRows.length, areaNotSetRows, areaNotSetNote,
      };
      /* The uploaded passwords never leave this function in either direction — not in the
         preview, not in the reply, not in a log. */
      const forClient = rows.map(({ password, profile, ...rest }) => ({
        ...rest, fields: Object.keys(profile || {}).length }));

      /* WOULD THIS FILE LEAVE NOBODY ABLE TO HAND OUT PERMISSIONS? adminSetTier refuses that
         one person at a time and this path used to walk straight past it. S5 moved the counting
         itself into wouldEmptySuper() above — this half stays here because it is the part only
         an import knows: WHICH rows would actually be written. Only the rows that would really
         land are offered, so a demotion cancelled by a promotion in the same file is not a
         refusal, and a file that only demotes is. */
      const wouldWrite = (chosen) => rows
        .filter((p) => p.state !== "reject" && p.state !== "nochange")
        .filter((p) => !chosen || chosen.has(p.username))
        .map((p) => ({ username: p.username, tier: p.tier, active: p.active }));

      if (!body.apply) {
        /* Said in the preview as well as at the write. The refusal below is the thing that
           protects the roster; this is so nobody has to click Apply to find out. */
        if (await wouldEmptySuper(wouldWrite(null))) problems.push(MSG_LAST_SUPER);
        return ok({ preview: true, rows: forClient, ...counts, ...ignoredCounts, problems,
                    columns: [...cols.keys()], unknownColumns: unknown });
      }

      /* Applying part of a file is the normal case, not the exception. Somebody edits the
         spreadsheet, uploads the whole thing again, and wants three of the forty rows to land.
         `only` is that list. Absent means everything, so an older client still works. */
      const only = Array.isArray(body.only)
        ? new Set(body.only.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean))
        : null;
      if (await wouldEmptySuper(wouldWrite(only))) return no(MSG_LAST_SUPER);
      const rigWrote = await rigOverlap(body);
      let skipped = 0;
      /* Rows this apply actually wrote whose Title cell moved the holder off the title. */
      const mdRemovedWritten = new Set();

      let written = 0;
      /* WELCOME-EMAIL — the people this upload CREATES, in the file's order, for the welcome below. */
      const created = [];
      /* Rows that leave somebody an active super admin are written first, so a file that demotes one and promotes another
         never passes through a moment with none, and the rule asked again inside each row's write never refuses what
         the check above allowed. It refuses only a row another request emptied the tier for in the meantime. */
      const leavesSuper = (p) => p.tier === "super" && p.active;
      let refusedLastSuper = false;
      for (const p of [...rows.filter(leavesSuper), ...rows.filter((p) => !leavesSuper(p))]) {
        if (p.state === "reject" || p.state === "nochange") continue;
        if (only && !only.has(p.username)) { skipped++; continue; }
        /* An invitation's one row is a new account or nothing: an account made for that address between the review
           above and this write is left exactly as it is. A new account has no session to bring level. */
        if ((invite && invite.insertOnly) || body.createOnly === true) {
          const put = await sql`
            INSERT INTO people (username, name, tier, active, profile, must_change, updated_at)
            VALUES (${p.username}, ${p.name}, ${p.tier}, ${p.active}, ${JSON.stringify(p.profile)}::jsonb, TRUE, NOW())
            ON CONFLICT (username) DO NOTHING
            RETURNING username`;
          if (!put.length) return invite && invite.insertOnly ? no(msgInviteExists())
            : { ...no(fmt("srv:people:create-exists", "Account Already Exists. Open the account to make changes.")),
                alreadyExists: true, username: p.username };
        } else {
          /* A4, 20 August 2026 — AND THE SESSIONS THAT ARE ALREADY OPEN, which `issued` brings level: a session here
             is a row, so a permission change CAN reach one, and a permission change that waits for the next sign-in is
             a permission change somebody has to remember. Without it a super admin demoted by upload kept the super
             surface for as long as their session lasted — up to twelve hours, long enough to promote another account,
             which was reproduced. Unconditional on purpose: `tier = EXCLUDED.tier` writes the tier on every row this
             loop reaches, so every row it reaches needs its sessions brought level.
             ONE STATEMENT, as adminSetTier's is: the last-super rule again inside the write (THE SAME RULE, ASKED
             AGAIN INSIDE THE WRITE, above), the person and their sessions, so a failure anywhere in it writes none. A row
             that makes somebody a member takes the directors-only grants off in this write too (DIRECTORS_ONLY, above). */
          const put = await sql`
            WITH supers AS MATERIALIZED (
              SELECT username FROM people WHERE ${!leavesSuper(p)}::boolean AND tier = 'super' AND active
               ORDER BY username FOR UPDATE
            ),
            keeps AS (
              SELECT COUNT(*) FILTER (WHERE username = ${p.username}) = 0 OR COUNT(*) FILTER (WHERE username <> ${p.username}) > 0 AS ok
                FROM supers
            ),
            person AS (
              INSERT INTO people (username, name, tier, active, profile, must_change, updated_at)
              SELECT ${p.username}::text, ${p.name}::text, ${p.tier}::text, ${p.active}::boolean, ${JSON.stringify(p.profile)}::jsonb,
                     TRUE, NOW()
               WHERE (SELECT ok FROM keeps)
              ON CONFLICT (username) DO UPDATE
                SET name = CASE WHEN EXCLUDED.name <> '' THEN EXCLUDED.name ELSE people.name END,
                    tier = EXCLUDED.tier,
                    active = EXCLUDED.active,
                    profile = CASE WHEN EXCLUDED.tier = 'member' AND jsonb_typeof(people.profile -> 'grants') = 'array'
                                   THEN (people.profile - 'grants') || COALESCE(NULLIF(
                                          jsonb_build_object('grants', (people.profile -> 'grants') - ${DIRECTORS_ONLY}::text[]),
                                          '{"grants": []}'::jsonb), '{}'::jsonb)
                                   ELSE people.profile END || EXCLUDED.profile,
                    updated_at = NOW()
              RETURNING username
            ),
            issued AS (
              UPDATE sessions SET tier = ${rigSessionTier(body, p.tier)} WHERE username IN (SELECT username FROM person) RETURNING 1
            )
            SELECT (SELECT ok FROM keeps) AS ok`;
          if (!put[0].ok) { refusedLastSuper = true; continue; }
        }
        if (p.password) {
          /* Hashed on arrival. The text is not stored in a column, not echoed back, and not
             written to the sign-in log — nobody can read a starting password afterwards,
             including whoever uploaded the file. */
          const c = await makeCredential(p.password);
          await sql`DELETE FROM credentials WHERE username = ${p.username} AND kind IN ('starter','reset')`;
          await sql`
            INSERT INTO credentials (username, kind, algo, hash, salt, iterations)
            VALUES (${p.username}, 'starter', ${c.algo}, ${c.hash}, ${c.salt}, ${c.iterations})`;
          /* H15 · THE OTHER HALF — must_change belongs to somebody who has no password of their
             own, not to everybody in the file. This was unconditional, so re-uploading the
             roster export — which carries this column on every row — sent the whole
             organisation, super admins included, through the change-password screen on a
             password that still works, and the starting password it was pushing them off is
             not even the one they use: `own` wins the password order, so an account with its
             own password never sees the starter this row just wrote.
             Asked of the credentials table rather than remembered: `own` is what the order
             calls a password somebody chose. */
          const mine = await sql`SELECT 1 FROM credentials WHERE username = ${p.username} AND kind = 'own' LIMIT 1`;
          if (!mine.length) await sql`UPDATE people SET must_change = TRUE WHERE username = ${p.username}`;
        }
        /* C1 — an upload wrote requirements, `drop` lists and `req:` rows here, from four
           spreadsheet cells. It writes none of them now: the roster upload touches `people`
           and `credentials` and nothing in the training plan or the progress table. */
        if (p.state === "create") created.push(p);
        if (mdTitleRemoved.has(p.username)) mdRemovedWritten.add(p.username);
        written++;
      }
      rigWrote();
      /* A row refused that way is said in the last-super sentence: as the refusal when nothing was written, and among
         the problems beside what was. */
      if (refusedLastSuper && !written) return no(MSG_LAST_SUPER);
      if (refusedLastSuper) problems.push(MSG_LAST_SUPER);
      /* THE DESIGNATION FOLLOWS THE TITLE, at this door too (the owner, 2 December 2026): if
         this upload moved the Managing Director title away from the person named as the SPILL
         Admin designee, the designation is cleared with the same apply, as the one-person
         editor clears it in the same save — so giving the title back later cannot silently
         revive it. Only rows this apply actually wrote count. */
      if (mdRemovedWritten.size) {
        const rawCfg = (await kvGet("org_config", {})) || {};
        const designeeNow = orgConfigOf(rawCfg).spillAdminDesignee;
        if (designeeNow && mdRemovedWritten.has(designeeNow)) {
          await kvSet("org_config", { ...rawCfg, spillAdminDesignee: "" });
        }
      }
      created.sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
      /* WELCOME-EMAIL, his request of 8 October 2026: "Queue an intranet introduction whenever an account is created
         through the wizard, the full form, or a roster import" — the wizard and the full form send their one person
         through this same upload, so this is all three. QUEUED, NEVER SENT: each is `pending` until a super admin
         presses Send in the review pop-up the screen opens on `welcomes.batch`, and nothing is queued while the welcome
         switch is off (netlify/actions/mail.mjs). THE ACCOUNTS ARE MADE EITHER WAY: they were written above, so a fault
         in the email queue is reported beside them (`failed`) and never turns this reply into an error that invites a
         second upload. */
      let welcomes;
      try {
        welcomes = await queueWelcomes(created, session && session.u, invite && invite.chosen ? { chosen: true } : undefined);
      } catch (e) {
        console.error("adminImportPeople: the welcome emails were not queued:", e && e.message);
        welcomes = { on: true, queued: 0, batch: "", ids: [], skipped: created.length, failed: true };
      }
      return ok({ imported: written, skipped, rows: forClient, ...counts, ...ignoredCounts, problems, welcomes });
    },
  },

  /* ---- the start-of-year checklist ----
     Guides, never acts. Ticks are stored against the academic year, so 1 July hands the new
     team a blank list without anybody clearing anything, and last year's ticks stay readable.
     Super admin only, because every step it points at is. */
  yearSetup: {
    tier: "super",
    async run() {
      const year = acadYear();
      const done = (await kvGet(`yearsetup_${year}`, {})) || {};
      return ok({
        /* SOY-6 - sheets, not steps, and no groups: the screen is three numbered steps of
           its own and the six areas are a flat list inside the first of them. `done` is the
           same store it always was, keyed by area id now rather than step id. */
        year, sheets: SHEETS, done,
        remaining: SHEETS.filter((s) => !done[s.id]).length,
        total: SHEETS.length,
        /* C-9 — the rest of the pass rides in the same reply: the access review, read
           live by yearReview(), and the last apply this screen recorded, which is
           what the undo offers. */
        review: await yearReview(year),
        lastApply: (await kvGet(`yearsetup_apply_${year}`, null)) || null,
      });
    },
  },

  adminMarkYearSetup: {
    tier: "super",
    async run({ body, session }) {
      const id = String(body.sheet || body.step || "");
      /* An id that is not an area would sit in the store forever and count towards nothing.
         Refused by name so a renamed area is noticed rather than silently orphaned.
         SOY-6 - `body.step` is still read because the parameter name is the wire, not the
         concept, and a caller mid-flight should not get a refusal for spelling. */
      if (!SHEET_IDS.has(id)) return no("That is not one of the sheets.");
      const year = acadYear();
      const key = `yearsetup_${year}`;
      const done = (await kvGet(key, {})) || {};
      const wasDone = !!done[id];
      if (body.done) done[id] = { by: session.u, at: new Date().toISOString() };
      else delete done[id];
      await kvSet(key, done);
      /* whether the sheet was marked done before, for Change History (AD4OCT-9) */
      return ok({ year, done, remaining: SHEETS.filter((s) => !done[s.id]).length, total: SHEETS.length,
                  _log: { target: id, prev: { sheet: id, done: wasDone }, next: { sheet: id, done: !!body.done } } });
    },
  },

  /* ---- C-9 · the access review: tick an item, then sign the set off ----
     The ticks and the sign-off are the record; the lists themselves are read live by
     yearReview() above and stored nowhere. Unticking an item after a sign-off takes
     the sign-off back: a changed review is not the review that was signed. Signing
     stores what the items held at that moment, so a later reader sees what was
     signed off, not merely that something was. Super only, as the whole pane is. */
  adminMarkYearReview: {
    tier: "super",
    async run({ body, session }) {
      const year = acadYear();
      const key = `yearsetup_review_${year}`;
      const stored = (await kvGet(key, {})) || {};
      const ticks = { ...(stored.ticks || {}) };
      const item = String(body.item || "");
      if (item === "signoff") {
        if (!body.done) {
          const was = !!stored.signed;
          await kvSet(key, { ticks, signed: null });
          return ok({ year, review: await yearReview(year),
                      _log: { target: "signoff", prev: { item: "signoff", done: was },
                              next: { item: "signoff", done: false } } });
        }
        if (REVIEW_ITEMS.some((i) => !ticks[i.id])) return no("Check every item before signing off.");
        const live = await yearReview(year);
        const byId = Object.fromEntries(live.items.map((i) => [i.id, i]));
        const snapshot = {
          supers: byId.supers.count,
          grantHolders: byId.grants.holders.length,
          spillAdmins: byId.spill.holders.length,
          concerns: byId.concerns.holders.map((h) => h.username),
        };
        await kvSet(key, { ticks, signed: { by: session.u, at: new Date().toISOString(), snapshot } });
        return ok({ year, review: await yearReview(year),
                    _log: { target: "signoff", prev: { item: "signoff", done: false },
                            next: { item: "signoff", done: true } } });
      }
      if (!REVIEW_IDS.has(item)) return no("That is not one of the review items.");
      const wasDone = !!ticks[item];
      if (body.done) ticks[item] = { by: session.u, at: new Date().toISOString() };
      else delete ticks[item];
      const signed = body.done ? (stored.signed || null) : null;
      await kvSet(key, { ticks, signed });
      return ok({ year, review: await yearReview(year),
                  _log: { target: item, prev: { item, done: wasDone },
                          next: { item, done: !!body.done } } });
    },
  },

  /* ---- C-9 · the last apply this screen made, and the restore point it took ----
     Written by the screen after an apply and read back by yearSetup, so the undo is
     still on offer after a reload. It records a fact the screen already knows; the
     undo itself is adminRollbackSite, which refuses a version no longer stored. */
  adminRecordYearApply: {
    tier: "super",
    async run({ body, session }) {
      const year = acadYear();
      const key = `yearsetup_apply_${year}`;
      const was = (await kvGet(key, null)) || null;
      if (body.clear) {
        await kvDel(key);
        return ok({ year, lastApply: null,
                    _log: { target: "apply", prev: { recorded: !!was }, next: { recorded: false } } });
      }
      const version = Number(body.version || 0);
      const sheets = Array.isArray(body.sheets) ? body.sheets.filter((s) => SHEET_IDS.has(s)) : [];
      if (!version || !sheets.length) return no("There is no apply to record.");
      const rec = { version, sheets, by: session.u, at: new Date().toISOString() };
      await kvSet(key, rec);
      return ok({ year, lastApply: rec,
                  _log: { target: "apply", prev: { recorded: !!was },
                          next: { recorded: true, version } } });
    },
  },


  /* ---- correct one person ----
     After an upload of forty rows there is always one that is wrong, and re-uploading the
     whole file to fix a phone number is not a repair, it is a risk. Same registry, same
     tidying, same validation — the difference is that it touches exactly one person and says
     what it changed.

     Permissions are not editable here on purpose: changing a tier is a super admin's job and
     has its own screen, with the guard that stops the last super admin locking everyone out. */
  adminSavePerson: {
    tier: "admin",
    async run({ body, session }) {
      const username = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT * FROM people WHERE username = ${username}`;
      const person = rows[0];
      if (!person) return no(MSG_NO_ACCOUNT);

      const incoming = body.fields && typeof body.fields === "object" ? body.fields : {};
      const profile = { ...(person.profile || {}) };
      const changes = [];
      const tidied = [];
      /* SPILL-1's other half — the fields this caller may not move, named back so the screen
         can say so rather than silently doing nothing. Empty for a super admin, and empty for
         a director who did not try to change one. */
      const ignored = [];

      /* C1 — no training branch here either. The one-person editor wrote `req:` rows and
         `drop` lists from four fields; those fields no longer exist, so this screen edits the
         profile and nothing else. */
      /* EDIT-4, 16 September 2026 · WHAT EACH CHANGED FIELD USED TO SAY. Only the fields that
         really moved — the People pane posts the whole record back, so every save carries every
         field at its stored value and recording all of them would be the roster in a log row
         that claims to describe a change. A field CLEARED on purpose is recorded as the empty
         string it became from, which is the difference between "somebody removed a phone
         number" and "there was never one". */
      const wasValue = {};
      const choices = await choiceStore();
      for (const f of FIELDS) {
        if (f.core || !(f.key in incoming)) continue;
        const raw = incoming[f.key];
        /* A SPILL ROLE NAMED WRONGLY REFUSES THE SAVE, as the additive form below does: read as nothing, it would remove the
           roles the person holds and report success. Blank and None are how a role is cleared. A caller who may not change
           the field meets the rule below instead. Twin: the Mock's adminSavePerson. */
        if (f.type === "spill" && !coreTonedBlocked(session && session.t, f) && !spillCellSaysNone(raw) && spillRolesFromWord(raw) === null) {
          return no(fmt("srv:people:not-a-spill-role", "Unable to Save. Name a SPILL role: {roles}.", { roles: SPILL_ROLES.join(", ") }));
        }
        /* A PROF DEV TAG NAMED WRONGLY REFUSES THE SAVE, for the same reason: read as nothing,
           it would clear the tags the person holds and report success, and a code stored as
           typed would be an interest the newsletter cannot match. Blank is how the set is
           cleared. The editor draws one checkbox per tag, so this is the API-level rule the
           checkboxes cannot express. Twin: the Mock's adminSavePerson. */
        if (f.type === "tags" && !isBlank(raw) && profDevTagsFromWord(raw) === null) {
          return no(fmt("srv:people:not-a-prof-dev-tag", "Unable to Save. Name a Prof Dev Interest: {tags}.", { tags: PROF_DEV_TAGS.join(", ") }));
        }
        const read = readCell(f, raw);
        if (read.tidied) tidied.push(`${f.label}: ${read.tidied}`);
        const before = storedCell(f, profile);
        if (before === read.value) continue;
        /* DROPDOWN-20OCT — a value a fixed or closed list does not hold refuses the save, whole, before anything is
           written: a half-applied edit is the bug this answers. One that names a choice in another spelling is stored
           in the list's, and then asked again whether it moved. */
        if (choiceClosed(f) && read.value !== "") {
          const hit = choiceMatch(f, read.value, choices);
          if (hit === null) return no(choiceRefusal(f, choices));
          read.value = hit;
          if (before === read.value) continue;
        }
        /* SPILL-1's other half — AFTER the unchanged test on purpose. The People pane posts the
           whole record back, so a director's every save carries this field at its stored value;
           reaching here means the value would really move. Dropped and named, never refused. */
        if (coreTonedBlocked(session && session.t, f) || idFieldBlocked(session && session.t, f)) { ignored.push(f.label); continue; }
        /* A field cleared on purpose is a real edit — this is the screen where somebody
           removes a phone number they should not have. An import never clears; this does. */
        if (read.value === "") delete profile[f.key]; else profile[f.key] = read.value;
        /* An edit to the hours removes their old spelling, which the directory still reads when it is all there is, so a
           cleared value stays cleared. Twin: the Mock's adminSavePerson. */
        if (f.key === "minHrs") delete profile.minHours;
        if (f.key === "maxHrs") delete profile.maxHours;
        wasValue[f.key] = before;
        changes.push(f.label);
      }

      /* ADD OR REMOVE ONE ROLE, NOT THE WHOLE SET — MR-2, his addendum of 4 October 2026: "The
         API distinguishes add a role from replace the full set." `fields.spillRole` above
         REPLACES the set, which is right for an editor that shows every role and sends every
         role. `roles.spillRole.add` and `.remove` change only what they name, on top of whatever
         the fields did, so a caller that knows about one role cannot erase another. Same tier
         rule as the field (it is core-toned: a super admin's), dropped and named, never refused.
         Twin: the same block in the Mock's adminSavePerson, repo/assets/js/app.js. */
      const roleDelta = body.roles && typeof body.roles === "object" ? body.roles.spillRole : null;
      if (roleDelta && typeof roleDelta === "object") {
        const named = (list) => spillRolesFromWord([].concat(list == null ? [] : list).map(String).join(", "));
        const add = named(roleDelta.add), remove = named(roleDelta.remove);
        if (add === null || remove === null) {
          return no(fmt("srv:people:not-a-spill-role", "Unable to Save. Name a SPILL role: {roles}.",
            { roles: SPILL_ROLES.join(", ") }));
        }
        const spillField = FIELDS.find((x) => x.key === "spillRole");
        const before = spillRoleOf(profile);
        const now = SPILL_ROLES.filter((r) => (spillRolesOf(profile).includes(r) || add.includes(r)) && !remove.includes(r)).join(", ");
        if (now !== before) {
          if (coreTonedBlocked(session && session.t, spillField)) {
            if (!ignored.includes(spillField.label)) ignored.push(spillField.label);
          } else {
            if (now) profile.spillRole = now; else delete profile.spillRole;
            if (!("spillRole" in wasValue)) wasValue.spillRole = spillRoleOf(person.profile);
            if (!changes.includes(spillField.label)) changes.push(spillField.label);
          }
        }
      }

      for (const m of resolvePayroll(profile)) { tidied.push(`Payroll: ${m}`); if (!changes.includes("Payroll slot")) changes.push("Payroll slot"); }

      /* PT-2 — a name is plain text, as the roster upload's is (plain(), no cap) */
      const name = "name" in incoming ? plain(String(incoming.name || ""), Infinity) : person.name;
      if (name !== person.name) { changes.push("Name"); wasValue.name = person.name; }
      const active = "active" in incoming ? !!incoming.active : person.active;
      if (active !== person.active) { changes.push("Active"); wasValue.active = person.active; }

      /* THE MANAGING DIRECTOR LIMIT (the owner, 2 December 2026): asked of the post-save
         profile, once, here — refused whole, before anything is written, like the choice
         refusal in the loop above. Twin: the Mock's adminSavePerson. */
      const mdRefusal = await mdLimitRefusal(username, profile);
      if (mdRefusal) return no(mdRefusal);

      /* `ignored` rides on both replies. A save whose ONLY content was a field this caller may
         not set has nothing to change and must still say why, or the screen reports "Nothing to
         change" over an edit somebody deliberately made. */
      /* WF265-21 — THE STORED VALUE RIDES THE REPLY. The server canonicalises as it
         stores (choice spelling, SPILL role names, payroll-slot moves), so a caller
         painting a cell from what was typed can show a spelling the record does not
         hold. `stored` names the stored value for every field this save moved — and,
         on the nothing-to-change answer, for every field it was sent. */
      const storedFor = (keys) => {
        const out = {};
        for (const k of keys) {
          if (k === "name") out.name = name;
          else if (k === "active") out.active = active;
          else { const f = FIELDS.find((x) => x.key === k); if (f) out[k] = storedCell(f, profile); }
        }
        return out;
      };
      if (!changes.length) return ok({ changed: [], tidied, ignored, note: "Nothing to change.", stored: storedFor(Object.keys(incoming)) });

      /* AUTHZ-4 — the same target-tier rule adminSetActive now applies, because pausing an
         account through this screen is the same act through another door. Asked only when
         `active` would really move: the People pane posts the whole record back, so a
         director's every save of somebody's phone number carries this field at its stored
         value, and refusing on that would refuse the edits this screen exists for. */
      if (active !== person.active) {
        /* THE WEB ADMINISTRATOR RULES AT THIS DOOR (14 November 2026), in adminSetActive's
           order: a web administrator target is asked the tier rule first, any other target
           keeps AUTHZ-4's answer and then the tier rule for a super-tier caller. Asked only
           when the flag would really move — this screen posts the whole record back on
           every save. */
        let msg = "";
        if (person.tier === WEB_ADMIN_TIER) {
          msg = tierStatusRefusal(session,
            { username, tier: person.tier, active: person.active },
            { tier: person.tier, active });
        }
        if (!msg) msg = credentialTargetRefusal(session && session.t, person.tier, session && session.u);
        if (!msg && isSuperTier(session && session.t)) {
          msg = tierStatusRefusal(session,
            { username, tier: person.tier, active: person.active },
            { tier: person.tier, active });
        }
        if (msg) {
          return { ...no(msg),
                   _log: { refused: true, target: username, summary: `Refused — ${msg}` } };
        }
      }

      /* S5 — THE FOURTH DOOR, and the one that did not ask. This screen posts the whole record
         back on every save, so `active` is already in the body of an ordinary edit; writing it
         here unguarded let one director empty the super tier with the request the People pane
         makes anyway. Same predicate, same sentence, same reasoning as adminSetActive,
         adminSetTier and the roster upload. Asked only when the value would really move: an
         unchanged `active` riding along on every save is not a change to refuse. */
      if (active !== person.active &&
          await wouldEmptySuper([{ username, tier: person.tier, active }])) return no(MSG_LAST_SUPER);

      /* THE WRITE MOVES ONLY WHAT THIS SAVE MOVED, and only while each of those still holds what this save read. A
         profile key, the name or Active that this save left alone is not written, so an overlapping write to any of
         them keeps, and a save that was not about Active never reactivates or suspends anybody. When another write
         moved one of the same keys first, no row matches, nothing of this save is written, and the editor is told. */
      const patch = profilePatch(person.profile, profile);
      const nameMoves = name !== person.name, activeMoves = active !== person.active;
      /* A save that suspends asks the last-super rule again inside the write (THE SAME RULE, ASKED AGAIN INSIDE THE
         WRITE, above), and ends the person's sessions in the same statement; any other save locks nothing. */
      const rigWrote = await rigOverlap(body);
      const put = await sql`
        WITH supers AS MATERIALIZED (
          SELECT username FROM people WHERE ${activeMoves && !active}::boolean AND tier = 'super' AND active
           ORDER BY username FOR UPDATE
        ),
        keeps AS (
          SELECT COUNT(*) FILTER (WHERE username = ${username}) = 0 OR COUNT(*) FILTER (WHERE username <> ${username}) > 0 AS ok
            FROM supers
        ),
        saved AS (
          UPDATE people
             SET profile = (COALESCE(profile, '{}'::jsonb) - ${patch.drop}::text[]) || ${JSON.stringify(patch.set)}::jsonb,
                 name = CASE WHEN ${nameMoves}::boolean THEN ${name} ELSE name END,
                 active = CASE WHEN ${activeMoves}::boolean THEN ${active}::boolean ELSE active END,
                 updated_at = NOW()
           WHERE username = ${username}
             AND (SELECT COALESCE(jsonb_object_agg(t.k, profile -> t.k), '{}'::jsonb) FROM unnest(${patch.keys}::text[]) AS t(k))
                 = ${JSON.stringify(patch.expect)}::jsonb
             AND (NOT ${nameMoves}::boolean OR name IS NOT DISTINCT FROM ${person.name})
             AND (NOT ${activeMoves}::boolean OR active IS NOT DISTINCT FROM ${person.active}::boolean)
             AND (SELECT ok FROM keeps)
           RETURNING username
        ),
        ended AS (
          DELETE FROM sessions WHERE ${!active}::boolean AND username IN (SELECT username FROM saved) RETURNING 1
        )
        SELECT (SELECT ok FROM keeps) AS ok, (SELECT COUNT(*) FROM saved)::int AS wrote`;
      rigWrote();
      if (!put[0].ok) return no(MSG_LAST_SUPER);
      if (!put[0].wrote) {
        const still = await sql`SELECT username FROM people WHERE username = ${username}`;
        return no(still.length ? msgSaveConflict() : MSG_NO_ACCOUNT);
      }
      /* THE AFTER-VALUE IS WHAT CHANGED, beside what it was — MR-5 / CH-7, 4 October 2026. The
         router stored the request as the after-value, and the People pane posts the whole record
         back, so a phone-number edit was recorded as every field of the person against a before
         that held only the phone number, and Change History read each other field as changed
         "from blank". Now both sides name the same fields, and a record that was never the
         subject of the change is not copied into the log. */
      const nowValue = {};
      for (const k of Object.keys(wasValue)) {
        nowValue[k] = k === "name" ? name : k === "active" ? active : String(profile[k] == null ? "" : profile[k]);
      }
      /* S4-BUNDLE / CONNECT-ADMIN F19, 13 November 2026 — THE ROSTER SAVE POINT WARNS.
         The other edit that can strand a person: a PSG slot typed here is free text, and a
         slot matching no weekly group files the person under nothing — visible until now
         only at the bottom of the Events page's Weekly Meetings list. When THIS save moved
         the slot (wasValue holds only fields that really moved) and the new slot resolves
         to no group, the mismatch rides the reply and the screen says so. Asked of the one
         person, through the same join the payload uses, so the two can never disagree.
         A warning, never a refusal: the slot is saved exactly as typed. Twin: the Mock. */
      let psgUnresolved = null;
      if ("psgSlot" in wasValue) {
        const { unresolved } = psgStaffing(await readWeekly(), [
          { username, name, psgSlot: profile.psgSlot || profile.psgslot || "" }]);
        if (unresolved.length) psgUnresolved = unresolved;
      }
      /* THE DESIGNATION FOLLOWS THE TITLE (the owner, 2 December 2026): if this save moved the
         Managing Director title away from the person the org configuration names as the SPILL
         Admin designee, the designation is cleared in the same save, so giving the title back
         later cannot silently revive it. The write above already resurfaced this person in the
         SPILL account feed, and the SPILL doors read the designation live, so SPILL sees the
         grant end with this save. The org save that later names a new designee is what Change
         History records designations by. */
      if ("internalTitle" in wasValue && !isManagingDirectorTitle(profile.internalTitle)) {
        const rawCfg = (await kvGet("org_config", {})) || {};
        if (orgConfigOf(rawCfg).spillAdminDesignee === username) {
          await kvSet("org_config", { ...rawCfg, spillAdminDesignee: "" });
        }
      }
      return ok({ changed: changes, tidied, ignored, stored: storedFor(Object.keys(wasValue)),
                  ...(psgUnresolved ? { psgUnresolved } : {}),
                  _log: { target: username, prev: wasValue, next: nowValue } });
    },
  },

  /* One person's full record, for the screen that edits it. Admin-tier, and it carries no
     credential of any kind — there is nothing here to read a password back from. */
  adminPerson: {
    tier: "admin",
    async run({ body, session }) {
      const username = String(body.username || "").trim().toLowerCase();
      const rows = await sql`SELECT username, name, tier, active, exit_kind, profile FROM people WHERE username = ${username}`;
      if (!rows.length) return no(MSG_NO_ACCOUNT);
      /* C1 — a `training` map used to come back with this record: the four roster columns'
         done/todo/excused state, built from TRAINING_FROM_ROSTER. Those four are gone and the
         key goes with them. Nothing on the one-person screen read it — the training table
         there is drawn from `trainingPlan`, which is the one answer about what somebody owes
         (repo/assets/js/app.js's refreshPersonPlan). Removed in BOTH halves in this edit. */
      /* The catalogue travels with the record, so the one-person screen needs one request and
         cannot draw a grant list that has drifted from what the server will actually honour.
         Same reasoning as the field registry: the client renders what the server declares. */
      /* THE THREE ID NUMBERS, AT THIS DOOR TOO (24 November 2026). This reply carried the
         full stored profile to any admin while the table and the export masked the same
         three numbers. A lesser admin's copy carries them blank; the reply is a copy, and
         the stored record is not touched. */
      const person = { ...rows[0], profile: { ...(rows[0].profile || {}) } };
      if (!isSuperTier(session?.t)) for (const k of ROSTER_TABLE_CONFIDENTIAL) if (k in person.profile) person.profile[k] = "";
      return ok({
        person,
        /* S2 — the area travels with the record, and the closed set travels with it, for the
           same reason the grant catalogue does: one request, and no screen drawing a list of
           areas that has drifted from the five the server will actually accept. */
        area: areaOf(rows[0].profile),
        areaCatalogue: AREA_IDS,
        grants: grantsOf(rows[0]),
        /* The addresses that reach this account travel with the record for the same reason the
           grant catalogue does: one request, and no screen drawing a list that has drifted. */
        aliases: await aliasesFor(rows[0].username),
        grantCatalogue: GRANTS.map((g) => ({ id: g.id, label: g.label, note: g.note, actions: g.actions.length, directors: g.directors === true })),
      });
    },
  },

  /* ---- tidy what is already on the roster ----
     Added 31 July 2026, with the bare-year rule. Fixing how an UPLOAD reads a cell does
     nothing for the rows already stored, and those are the rows the dashboard counts. A
     roster that has been topped up for three years holds "2027" beside "Spring 2027" and
     "6085550134" beside "(608) 555-0134" — one graduation under two names, one phone under
     two shapes, and every tally quietly wrong.

     Same shape as an import, deliberately: a dry run that shows old beside new, tick boxes,
     and `only` on apply. Nothing is written until somebody has looked at it, because this
     rewrites data nobody re-typed. Super only — it can touch every row at once.

     It reads the SAME readCell the importer does, so there is no second definition of what
     tidy means. A field whose type has no rule is not touched at all. */
  adminTidyRoster: {
    tier: "super",
    async run({ body }) {
      const people = await sql`SELECT username, name, profile FROM people ORDER BY username`;
      const rows = [];
      for (const p of people) {
        const profile = { ...(p.profile || {}) };
        const changes = [];
        for (const f of FIELDS) {
          if (f.core || !(f.key in profile)) continue;
          if (!["term", "phone", "slot"].includes(f.type)) continue;
          const before = String(profile[f.key] == null ? "" : profile[f.key]);
          const read = readCell(f, before);
          if (read.value === before) continue;
          changes.push({ key: f.key, label: f.label, from: before, to: read.value });
          if (read.value === "") delete profile[f.key]; else profile[f.key] = read.value;
        }
        if (changes.length) rows.push({ username: p.username, name: p.name, changes, profile });
      }

      if (!body.apply) {
        return ok({
          preview: true, people: people.length,
          rows: rows.map(({ profile, ...r }) => r),
        });
      }

      const only = Array.isArray(body.only)
        ? new Set(body.only.map((u) => String(u || "").trim().toLowerCase()).filter(Boolean))
        : null;
      let written = 0, skipped = 0;
      for (const r of rows) {
        if (only && !only.has(r.username)) { skipped++; continue; }
        /* The whole profile is replaced rather than merged, because a tidy can REMOVE a key —
           "N/A" in a graduation column reads as blank, and a merge would leave it behind. */
        await sql`UPDATE people SET profile = ${JSON.stringify(r.profile)}::jsonb, updated_at = NOW()
                  WHERE username = ${r.username}`;
        written++;
      }
      return ok({ tidied: written, skipped, rows: rows.map(({ profile, ...r }) => r), people: people.length });
    },
  },

  /* ------------------------------------------ what other people have, per field ------------
     Added 24 August 2026 for the Add an Account wizard's dropdowns.

     WHY IT EXISTS AT ALL. adminRoster returns four profile fields — internalTitle, directorate,
     roleLevel, expectedGrad. The other seventeen live inside `profile` and never reach the
     browser, so the dropdowns could not be built from what the roster already sends. This is the
     case bss-intranet-wizards rule 0 names: the backend gets the small honest addition rather
     than the wizard getting a front-end workaround.

     ONE RULE, AND IT RUNS HERE RATHER THAN IN THE BROWSER: a field is offered only if at least
     one of its values REPEATS. A vocabulary is words people reuse — Staff, Director, Spring
     2027, M. A Workday number, a phone number and a fun fact never repeat, so those fields are
     dropped whole and their values are not in the response at all. Filtering client-side would
     have meant sending every person's phone number to every director's browser so the browser
     could decide not to show it.

     What DOES travel is the whole vocabulary of a field that has one, singletons included — a
     rare job title beside the common ones — because a list missing its uncommon answers invites
     somebody to retype one that already exists, which is the duplicate this is here to prevent.
     Everything in it is already visible to this tier on each person's own page (adminPerson,
     tier admin), so nothing crosses a boundary it was not already on.

     It is a READ. It writes nothing, so it needs no entry in EDIT_LABELS. */
  adminFieldValues: {
    tier: "admin",
    async run() {
      const rows = await sql`SELECT profile FROM people WHERE active = TRUE`;
      const counts = new Map();
      for (const r of rows) {
        const prof = r.profile || {};
        for (const f of FIELDS) {
          /* `!f.core`, NOT `f.profile`. The registry in netlify/lib/fields.mjs sets `profile`
             only on the five core fields (to false); every other entry leaves it undefined.
             The COPY generated into app.js is normalised and does carry `profile: true`, so a
             predicate written against it works in the Mock and silently matches nothing here —
             which is what happened, and which gates/parity.mjs cannot see because it compares
             shapes and tiers, not behaviour. A non-core field IS a profile field; that is what
             regFields("profile") means and it is the test both halves now use. */
          if (f.core) continue;
          if (isBlank(prof[f.key])) continue;
          const v = String(prof[f.key]).trim();
          if (!counts.has(f.key)) counts.set(f.key, new Map());
          const m = counts.get(f.key);
          m.set(v, (m.get(v) || 0) + 1);
        }
      }
      const values = {};
      for (const [key, m] of counts) {
        const list = [...m.entries()].map(([v, n]) => ({ v, n }));
        if (!list.some((x) => x.n > 1)) continue;          /* an identifier, not a vocabulary */
        list.sort((a, b) => b.n - a.n || a.v.localeCompare(b.v));
        values[key] = list;
      }
      return ok({ values });
    },
  },
};
